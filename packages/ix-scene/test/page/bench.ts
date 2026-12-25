// The risks of the 3D scene, measured before the host was written (scene-host.md §10). Three ways to fade, on the same scene.
import * as THREE from 'three';
import { Fader } from '../../src/fade.ts';

const W = 1660, H = 934, PX = [3840, 2160] as const;
type Way = 'copies' | 'hash' | 'grain';
const canvas = document.body.appendChild(document.createElement('canvas'));
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(...PX, false); renderer.shadowMap.enabled = true;
const gl = renderer.getContext() as WebGL2RenderingContext, timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
const scene = new THREE.Scene(), D = H / 2 / Math.tan(Math.PI * 7.5 / 180), camera = new THREE.PerspectiveCamera(15, W / H, D * 0.1, D * 1.5);
camera.position.set(W / 2, D, H / 2); camera.up.set(0, 0, -1); camera.lookAt(W / 2, 0, H / 2);
const sun = new THREE.DirectionalLight(0xfff0dd, 3); sun.position.set(W / 2 - 500, 700, H / 2 - 300); sun.target.position.set(W / 2, 0, H / 2);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -1000, right: 1000, top: 1000, bottom: -1000, near: 10, far: 2500 }); sun.shadow.bias = -0.0005;
const water = new THREE.MeshStandardMaterial({ color: 0x2f7fa0, roughness: 0.35 }), clock = { value: 0 };
// Waves in the shader of a lit material, so it also receives the shadows.
water.onBeforeCompile = s => {
  s.uniforms.uT = clock;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vP; uniform float uT; float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
float sea(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*nn(p+uT*(.2+.1*float(i)));p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}`)
    .replace('#include <normal_fragment_maps>', 'float s0=sea(vP*.03);vec2 g=vec2(sea(vP*.03+vec2(.03,0.))-s0,sea(vP*.03+vec2(0.,.03))-s0)*18.;normal=normalize((viewMatrix*vec4(normalize(vec3(-g.x,1.,-g.y)),0.)).xyz);')
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= .6 + .9 * sea(vP*.012);');
};
const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2).translate(W / 2, 0, H / 2), water); ground.receiveShadow = true;
scene.add(ground, sun, new THREE.HemisphereLight(0xbfd8ff, 0x203040, 1.2));

let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
interface L { group: THREE.Group; fader: Fader; copies: Map<THREE.Material, THREE.Material>; hash: Map<THREE.Material, THREE.Material> }
const layers: L[] = [];
const shapes = [new THREE.TorusKnotGeometry(16, 6, 96, 12), new THREE.IcosahedronGeometry(24, 3), new THREE.BoxGeometry(34, 60, 34), new THREE.ConeGeometry(22, 60, 24)];
for (let l = 0; l < 3; l++) {
  const group = new THREE.Group(), hue = [0.06, 0.55, 0.3][l]!;
  for (let i = 0; i < 100; i++) {
    const glass = i % 4 === 3, m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(hue + rnd() * 0.05, 0.6, 0.55), roughness: 0.6, transparent: glass, opacity: glass ? 0.45 : 1 });
    const o = new THREE.Mesh(shapes[i % 4]!, m);
    // Close pairs, one above the other in the picture: that is where fades go wrong.
    o.position.set(60 + rnd() * (W - 120), 30 + (i % 3) * 25, 60 + rnd() * (H - 120)); o.rotation.set(rnd() * 3, rnd() * 3, 0); o.castShadow = !glass; o.receiveShadow = true;
    group.add(o);
  }
  scene.add(group); layers.push({ group, fader: new Fader(), copies: new Map(), hash: new Map() });
}

function draw(way: Way, weights: number[], t: number): void {
  clock.value = t;
  const undo: (() => void)[] = []; let from = 0;
  layers.forEach((l, i) => {
    const w = weights[i] ?? 0; l.group.visible = w > 0;
    if (w <= 0 || w >= 1) return;
    if (way === 'grain') { l.fader.on(l.group, { from, to: from + w }); from += w; undo.push(() => l.fader.off()); return; }
    const made = way === 'hash' ? l.hash : l.copies;
    l.group.traverse(x => {
      const o = x as THREE.Mesh; if (!o.isMesh) return; const m = o.material as THREE.Material;
      let c = made.get(m); if (!c) { c = m.clone(); if (way === 'copies') c.transparent = true; else { c.transparent = false; c.alphaHash = true; } made.set(m, c); }
      c.opacity = m.opacity * w; o.material = c; undo.push(() => { o.material = m; });
    });
  });
  renderer.render(scene, camera);
  for (const u of undo) u();
}
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return { median: +(s[s.length >> 1] ?? NaN).toFixed(2), worst: +(s.at(-1) ?? NaN).toFixed(2) }; };
const next = () => new Promise<void>(r => setTimeout(r, 0));
async function measure(way: Way, weights: number[] | 'moving', images = 120) {
  const cpu: number[] = [], gpu: number[] = [], whole: number[] = [];
  for (let i = 0; i < images + 10; i++) {
    const w = weights === 'moving' ? [0.05 + 0.9 * (i % 60) / 60, 0.95 - 0.9 * (i % 60) / 60, 0.5] : weights;
    const q = timer ? gl.createQuery() : null, a = performance.now();
    if (q) gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
    draw(way, w, i / 60);
    const b = performance.now();
    if (q) gl.endQuery(timer.TIME_ELAPSED_EXT);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); // Waits until the card is done.
    const c = performance.now();
    if (q) { for (let k = 0; k < 50 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); k++) await next(); if (i >= 10 && !gl.getParameter(timer.GPU_DISJOINT_EXT)) gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
    if (i >= 10) { cpu.push(b - a); whole.push(c - a); }
  }
  return { cpu: med(cpu), gpu: med(gpu), whole: med(whole), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
}
function pixels(way: Way, weights: number[]): Uint8Array { draw(way, weights, 2); const p = new Uint8Array(PX[0] * PX[1] * 4); gl.readPixels(0, 0, PX[0], PX[1], gl.RGBA, gl.UNSIGNED_BYTE, p); return p; }
/**
 * The truth is the pictures of each layer alone, mixed: what a film editor would do, at three times the price. Compared after
 * a blur of 8 × 8 pixels (3 mm), because the eye does the same with the grain.
 */
function truth(way: Way, weights: number[]) {
  const n = PX[0] * PX[1] * 4, want = new Float32Array(n), rest = 1 - weights.reduce((a, b) => a + b, 0);
  for (const [w, p] of [[rest, pixels('grain', [0, 0, 0])] as const, ...weights.map((w, i) => [w, w ? pixels('grain', weights.map((_, j) => j === i ? 1 : 0)) : null] as const)]) if (p && w) for (let i = 0; i < n; i++) want[i]! += w * p[i]!;
  const got = pixels(way, weights); let sum = 0, worst = 0, cells = 0;
  for (let y = 0; y < PX[1]; y += 8) for (let x = 0; x < PX[0]; x += 8) for (let c = 0; c < 3; c++) {
    let d = 0; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const k = ((y + j) * PX[0] + x + i) * 4 + c; d += got[k]! - want[k]!; }
    d = Math.abs(d / 64); sum += d; cells++; if (d > worst) worst = d;
  }
  return { mean: +(sum / cells).toFixed(2), worst: +worst.toFixed(1) };
}
/** A part of the picture, `zoom` screen pixels for each. */
function shot(way: Way, weights: number[], x = 0, y = 0, w = 3840, h = 2160, zoom = 0.4): string {
  draw(way, weights, 2);
  const c = document.createElement('canvas'); c.width = w * zoom; c.height = h * zoom; const g = c.getContext('2d')!; g.imageSmoothingEnabled = zoom < 1; g.imageSmoothingQuality = 'high'; g.drawImage(canvas, x, y, w, h, 0, 0, c.width, c.height); return c.toDataURL('image/png');
}
Object.assign(window, { ready: true, bench: { measure, truth, shot, timer: !!timer } });
