// What test/sdf-real.cjs asks: SDF things in a real scene of ours, and the distance and the walk of the card beside those of the processor.
import * as THREE from 'three';
import type { Value } from '@artlux/ix-contracts';
import { createDrawer, type Maker } from '../../src/index.ts';
import type { Tree } from '../../src/sdf/api.ts';
import { Field } from '../../src/sdf/measure.ts';
import { List } from '../../src/sdf/list.ts';
import { CELLS, bareText } from '../../src/sdf/march.ts';
import { Sdf, type SdfThing } from '../../src/sdf/thing.ts';
import { chance, garden, group, leaf, many, place } from './sdf-trees.ts';
import { key, n, rgb, tree, wire, type Node } from './kit.ts';

const canvas = document.createElement('canvas'); canvas.width = 1920; canvas.height = 1080;
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false }), gl = renderer.getContext() as WebGL2RenderingContext; renderer.setPixelRatio(1); renderer.setClearAlpha(0);
const sdf = new Sdf(), trees = new Map<string, (t: number) => Tree | null>(), live: SdfThing[] = []; let all = false, shade = 0.7, cpu: number[] = [], rough = 0.42, metal = 0;
const maker: Maker<SdfThing> = {
  use: 'test/sdf@1', moves: true, make: () => { const t = sdf.thing(); live.push(t); return t; }, gives: s => s.entity, free: s => { live.splice(live.indexOf(s), 1); s.dispose(); },
  update(ctx, s, i) { const a = performance.now(); s.all = all; s.shade.x = shade; for (const m of s.materials) { m.roughness = rough; m.metalness = metal; } const p = i.Places as number[] | undefined; s.set(trees.get(String(i.Tree))!(Number(i.Time)), p ? places(p) : null); if (!s.ready(ctx.renderer)) ctx.wait(); cpu.push(performance.now() - a); },
};
const kept = new Map<number[], Float32Array>(), places = (p: number[]) => { let f = kept.get(p); if (!f) kept.set(p, f = Float32Array.from(p)); return f; };
const drawer = createDrawer({ renderer, ownCanvas: true, makers: [maker], read: async () => { throw new Error('There is no such file.'); } }), wait = (ms: number) => new Promise(q => setTimeout(q, ms));
let id = 0; const thing = (t: string, time: number, at?: number[]): Node => ({ run: 0, node: `sdf${id++}`, use: 'test/sdf@1', in: { Tree: t, Time: time, ...(at && { Places: at }) }, set: {}, since: 0, with: [] });
/** Into a pin with many wires, whatever the contract knows of it. */
const wires = (l: Node[]): Value => l.map(x => x.use === 'test/sdf@1' ? { kind: 'ref', of: 'entity', run: 0, node: x.node } : wire(x)) as Value;
const T = (at: readonly [number, number, number], size = 1, turn: readonly [number, number, number] = [0, 0, 0]): Value => ({ kind: 'transform', m: place(at, size, turn) });

interface Look { tree?: string; t?: number; width?: number; height?: number; edges?: string; sea?: boolean; sun?: boolean; lamps?: boolean; ground?: boolean; mesh?: boolean; camera?: Record<string, Value>; places?: number[]; shadow?: boolean; fog?: boolean; effects?: Record<string, Value>; opacity?: number; /** A ball and a rounded box, as SDF or as meshes, and a mesh that cuts through both. */ twin?: 'sdf' | 'mesh' }
export function scene(o: Look = {}): Node {
  const l: Node[] = [], pbr = (c: string, r = 0.6, m = 0) => n('pbr-material', { Colour: rgb(c), Roughness: r, Metalness: m }), sea = o.sea ?? true;
  if (o.sun !== false) l.push(n('directional-light', { X: -700, Y: 900, Z: 620, 'Target Y': 40, Colour: rgb('#fff0dc'), Intensity: 1.9, Shadow: o.shadow ?? true }));
  if (o.lamps) l.push(n('spot-light', { X: 420, Y: 520, Z: 420, 'Target Y': 40, Colour: rgb('#ffb070'), Intensity: 1.2, Shadow: true }), n('point-light', { X: -300, Y: 160, Z: 260, Colour: rgb('#70a0ff'), Intensity: 0.8, Shadow: true }));
  l.push(n('skybox-light', { Picture: n('noise-fx', { Scale: 4, Detail: 7, 'Colour A': rgb('#eef3f6'), 'Colour B': rgb('#7fa9cc'), Width: 2048, Height: 1024 }), Background: true, Intensity: 0.75 }));
  if (o.twin) l.push(...(o.twin === 'sdf' ? [thing('twin', 0)] : [n('sphere', { Radius: 80, Detail: 256, Transform: T([-70, 70, 0]), Material: pbr('#f3c74f', 0.42) }), n('box', { 'Size X': 120, 'Size Y': 120, 'Size Z': 120, Round: 12, Transform: T([120, 60, -40], 1, [0, 35, 0]), Material: pbr('#f3c74f', 0.42) })]), n('box', { 'Size X': 420, 'Size Y': 30, 'Size Z': 30, Transform: T([20, 90, 40], 1, [0, 14, 8]), Material: pbr('#2f7f86') }));
  else l.push(thing(o.tree ?? 'garden', o.t ?? 0, o.places));
  if (o.mesh !== false && !o.twin) l.push(n('sphere', { Radius: 60, Detail: 96, Transform: T([-330, 60, 0]), Material: pbr('#f3c74f', 0.42) }), n('sphere', { Radius: 34, Detail: 64, Transform: T([42, 92, -8]), Material: pbr('#e8e8ec', 0.12, 1) }), n('cylinder', { Radius: 5, Top: 5, Height: 300, Transform: T([-60, 130, -70], 1, [0, 0, -14]), Material: pbr('#2a2c30', 0.4) }), n('box', { 'Size X': 46, 'Size Y': 46, 'Size Z': 46, Round: 4, Transform: T([70, 10, 142], 1, [12, 30, 0]), Material: pbr('#b8442f', 0.5) }));
  if (o.ground !== false) l.push(n('box', { 'Size X': 9000, 'Size Y': 20, 'Size Z': 9000, Transform: T([0, sea ? -190 : -70, -2000]), Material: pbr(sea ? '#b9a67c' : '#cfc8ba', 0.95) }));
  if (o.fog) l.push(n('fog', { Near: 700, Far: 1500 }));
  if (sea) l.push(n('sea-3d', { Level: -22, 'Wave Height': 9, Scale: 210, Cut: 30000, Right: 100000, Time: 3 + (o.t ?? 0), Look: 'Real', Clear: 420 }));
  const x = n('renderer-3d', { Camera: n('camera', { X: 150, Y: 300, Z: 1000, 'Target X': 12, 'Target Y': 74, Angle: 32, ...o.camera }), Width: o.width ?? 1280, Height: o.height ?? 720, Edges: o.edges ?? 'Automatic', Background: rgb('#cfd8dd'), Opacity: o.opacity ?? 1, ...(o.effects && { Effects: n('effects', o.effects) }) });
  x.in.Scene = wires(l); x.with.push(...l); return x;
}
trees.set('garden', garden); for (const k of [10, 32, 60, 120, 250, 256]) trees.set(`many ${k}`, t => many(k, t)); trees.set('none', () => null); trees.set('twin', () => group([leaf('sphere', [80, 0, 0, 0], [-70, 70, 0], { colour: '#f3c74f' }), leaf('box', [60, 60, 60, 12], [120, 60, -40], { turn: [0, 35, 0], colour: '#f3c74f' })]));
/** Every shader that ever was, by its key: the quick one goes with its thing, so counting those that live says nothing. three.js numbers the text of a picture shader anew each time: there the text itself is the key. */
const seen = new Set<string>(), forget = (x: Node) => { for (const p of renderer.info.programs! as unknown as { cacheKey: string; name: string; fragmentShader: WebGLShader }[]) seen.add(/^\d+,\d+,/.test(p.cacheKey) ? gl.getShaderSource(p.fragmentShader)! : p.cacheKey); drawer.tell([], tree(x).map(key)); };
async function draw(x: Node, t = 0) { const one = (dt: number) => drawer.pictures([key(x)], { t, dt, seed: 1 }).get(key(x)); drawer.tell(tree(x), []); let p = one(16); for (let i = 0; i < 6000 && drawer.waiting().length; i++) { await wait(10); p = one(0); } return p!; }
function pixels(p: NonNullable<Awaited<ReturnType<typeof draw>>>) {
  if (canvas.width < p.width || canvas.height < p.height) renderer.setSize(p.width, p.height, false); drawer.show(p, 0, 0, p.width, p.height);
  const w = p.width, h = p.height, row = w * 4, data = new Uint8ClampedArray(h * row), up = new Uint8ClampedArray(h * row); gl.readPixels(0, canvas.height - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
  for (let y = 0; y < h; y++) up.set(data.subarray((h - 1 - y) * row, (h - y) * row), y * row); return { width: w, height: h, data: up };
}
type Img = ReturnType<typeof pixels>;
const url = (i: Img, type = 'image/png') => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d')!.putImageData(new ImageData(i.data, i.width, i.height), 0, 0); return c.toDataURL(type, 0.93); };
const look = async (o: Look & { all?: boolean; shade?: number; rough?: number; metal?: number } = {}): Promise<Img> => { all = !!o.all; shade = o.shade ?? 0.7; rough = o.rough ?? 0.42; metal = o.metal ?? 0; const x = scene(o), i = pixels(await draw(x, (o.t ?? 0) * 1000)); forget(x); return i; };
const see = async (o: Parameters<typeof look>[0] = {}) => { const a = performance.now(), i = await look(o), s = drawer.said(); return { url: url(i), said: s.problems.map(p => p.text), ms: Math.round(performance.now() - a) }; };

// ── The card beside the processor ──
const bare = bareText(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), SIDE = 64;
const run = (m: THREE.ShaderMaterial, w: number, h: number): Float32Array => { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), out = new Float32Array(w * h * 4); q.frustumCulled = false; s.add(q); renderer.setRenderTarget(t); renderer.render(s, eye); renderer.readRenderTargetPixels(t, 0, 0, w, h, out); renderer.setRenderTarget(null); t.dispose(); q.geometry.dispose(); return out; };
const uniforms = (l: List, c: ReturnType<typeof sdf.cells.room>) => ({ ixsList: { value: l.texture }, ixsCellA: { value: c.target.textures[0]! }, ixsCellB: { value: c.target.textures[1]! }, ixsAir: { value: c.target.textures[2]! }, ixsMany: { value: l.shapes }, ixsMid: { value: l.mid }, ixsHalf: { value: l.half }, ixsLies: { value: l.lies }, ixsShade: { value: new THREE.Vector2() }, ixsSamples: { value: false } });
const asks = new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform highp sampler2D spots; ${bare.distance} void main() { ixsInk = true; vec3 p = texelFetch(spots, ivec2(gl_FragCoord.xy), 0).xyz; float d = ixsMap(p); ivec3 c = clamp(ivec3((p - ixsMid + ixsHalf) / ixsHalf * ${CELLS / 2}.0), 0, ${CELLS - 1}); uvec4 a = texelFetch(ixsCellA, ivec2(c.x + c.z * ${CELLS}, c.y), 0), b = texelFetch(ixsCellB, ivec2(c.x + c.z * ${CELLS}, c.y), 0); int n = 0; for (int i = 0; i < 4; i++) for (int k = 0; k < 32; k++) n += int((a[i] >> k) & 1u) + int((b[i] >> k) & 1u); gl_FragColor = vec4(d, ixsColour.r, float(n), ixsLie); }`, blending: THREE.NoBlending, depthTest: false, uniforms: { spots: { value: null }, ...uniforms(new List(), sdf.cells.room()) } });
/** The distance at places in the box, on the card with cells and without, and on the processor. */
async function distances(seeds: number[], most: number) {
  const out: { seed: number; shapes: number; groups: number; lies: number; kept: number; card: number; cells: number; ink: number; said: string[]; at?: string }[] = [], spots = new THREE.DataTexture(new Float32Array(SIDE * SIDE * 4), SIDE, SIDE, THREE.RGBAFormat, THREE.FloatType); while (!sdf.cells.ready(renderer)) await wait(10);
  for (const seed of seeds) {
    const t = chance(seed, most), l = new List(), c = sdf.cells.room(), f = new Field(t, 1e6), p = spots.image.data as unknown as Float32Array; l.write(t);
    for (let i = 0; i < SIDE * SIDE; i++) for (let k = 0; k < 3; k++) p[i * 4 + k] = l.mid.getComponent(k) + l.half.getComponent(k) * (Math.random() * 2 - 1); spots.needsUpdate = true;
    Object.assign(asks.uniforms, uniforms(l, c)); asks.uniforms.spots!.value = spots; asks.uniformsNeedUpdate = true;
    sdf.cells.run(renderer, l, c); const cut = run(asks, SIDE, SIDE); sdf.cells.run(renderer, l, c, true); const whole = run(asks, SIDE, SIDE); let card = 0, cells = 0, ink = 0, kept = 0, at = '';
    for (let i = 0; i < SIDE * SIDE; i++) { const a = f.distance(p[i * 4]!, p[i * 4 + 1]!, p[i * 4 + 2]!), d = Math.abs(whole[i * 4]! - a), e = Math.abs(cut[i * 4]! - whole[i * 4]!); kept += cut[i * 4 + 2]!; if (d > card) { card = d; at = `${[...p.subarray(i * 4, i * 4 + 3)].map(v => v.toFixed(3))}: ${whole[i * 4]} and ${a}`; } cells = Math.max(cells, e); ink = Math.max(ink, Math.abs(cut[i * 4 + 1]! - whole[i * 4 + 1]!)); }
    out.push({ seed, shapes: l.shapes, groups: l.groups, lies: +l.lies.toFixed(2), kept: +(kept / SIDE / SIDE).toFixed(1), card, cells, ink, said: [...l.said], at }); l.dispose(); c.target.dispose();
  }
  return out;
}
const walks = (main: string) => new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: `${bare.vertex} void main() { ixsRay(); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, fragmentShader: `${bare.distance}${bare.walk} void main() { ${main} }`, blending: THREE.NoBlending, depthTest: false, uniforms: uniforms(new List(), sdf.cells.room()) });
const walk = walks('ixsWalk(false); float t = ixsHit; gl_FragColor = vec4(t, ixsCover, t < 0.0 ? 0.0 : ixsMap(ixsO + ixsD * t) / ixsWide(t), ixsFall());');
const small = walks('ixsBegin(); float t = ixsT0, was = t, r = -1.0; bool in_ = ixsNear && ixsMap(ixsO + ixsD * t) < 0.0; for (int i = 0; i <= 2000; i++) { t = mix(ixsT0, ixsT1, float(i) / 2000.0); float d = ixsMap(ixsO + ixsD * t); /* A ray less than half a pixel deep is an edge, not a wall. */ bool b = d < -0.55 * ixsWide(t); if (in_) in_ = d < 0.0; else if (b) { r = t; break; } was = t; } gl_FragColor = vec4(r, was, ixsWide(r), ixsLong);');
/** Rays through things made by chance: does the walk of the card ever go through what very small steps find? Seen from outside, from inside the box, flat, and pushed aside. */
async function rays(seeds: number[], most: number) {
  const out: unknown[] = [], W = 96; while (!sdf.cells.ready(renderer)) await wait(10);
  for (const seed of seeds) {
    const l = new List(), c = sdf.cells.room(); l.write(chance(seed, most)); sdf.cells.run(renderer, l, c); const far = l.half.length(), kind = ['outside', 'inside', 'flat', 'aside'][seed % 4]!, a = seed * 2.4;
    const cam = kind === 'flat' ? new THREE.OrthographicCamera(-far, far, far, -far, 0.01, far * 6) : new THREE.PerspectiveCamera(40, 1, 0.01, far * 8); cam.position.set(Math.cos(a), 0.4, Math.sin(a)).multiplyScalar(kind === 'inside' ? l.half.y * 0.6 : far * 1.7).add(l.mid); cam.lookAt(l.mid); if (kind === 'aside') (cam as THREE.PerspectiveCamera).setViewOffset(W, W, 14, -9, W, W); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const s = new THREE.Scene(), m = new THREE.Mesh(sdf.geometry, walk), t = new THREE.WebGLRenderTarget(W, W, { type: THREE.FloatType, depthBuffer: false }); m.position.copy(l.mid); m.scale.copy(l.half); m.frustumCulled = false; s.add(m);
    const one = (x: THREE.ShaderMaterial, all = false) => { sdf.cells.run(renderer, l, c, all); Object.assign(x.uniforms, uniforms(l, c)); x.uniformsNeedUpdate = true; m.material = x; const o = new Float32Array(W * W * 4); renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, cam); renderer.readRenderTargetPixels(t, 0, 0, W, W, o); renderer.setRenderTarget(null); return o; };
    const g = one(walk), h = one(walk, true), w = one(small, true); let hits = 0, through = 0, early = 0, shadow = 0, other = 0, worst = 0;
    for (let i = 0; i < W * W * 4; i += 4) {
      if (!w[i + 3]) continue; const step = w[i]! - w[i + 1]! + 1e-4;
      if (w[i]! >= 0) { hits++; const late = g[i]! < 0 ? 9 : g[i]! - w[i]!; if (late > step) { through++; worst = Math.max(worst, late); } if (g[i + 3]! < 0 || g[i + 3]! - w[i]! > step) shadow++; }
      if (g[i]! >= 0 && Math.abs(g[i + 2]!) > 1) early++;
      const there = (x: Float32Array) => x[i]! >= 0 || x[i + 1]! > 0.6, apart = Math.abs(g[i]! - h[i]!); if (there(g) !== there(h) && Math.abs(g[i + 1]! - h[i + 1]!) > 0.2 || g[i]! >= 0 && h[i]! >= 0 && apart > 5e-3 && Math.max(g[i + 1]!, h[i + 1]!) < 0.6 /* A wall thinner than a pixel is an edge for one and a wall for the other. */) other++;;
    }
    out.push({ seed, kind, shapes: l.shapes, lies: +l.lies.toFixed(1), hits, through, worst: +worst.toFixed(4), early, shadow, cellsChange: other }); l.dispose(); c.target.dispose(); t.dispose();
  }
  return out;
}
/** How often a ray asks for the distance, and how many shapes answer in all: over the pixels where the box is. */
async function asked(name: string) {
  const l = new List(), c = sdf.cells.room(), W = 480, H = 270; while (!sdf.cells.ready(renderer)) await wait(10); l.write(trees.get(name)!(1)); sdf.cells.run(renderer, l, c);
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: walk.vertexShader, fragmentShader: `float many = 0.0, shapes = 0.0; ${bare.distance.replace('float v = ixsOne(i, h, p);', 'shapes++; float v = ixsOne(i, h, p);')}${bare.walk.split('float ixsFall()')[0]!.replace('float d = ixsMap(p);', 'many++; float d = ixsMap(p);')} void main() { ixsWalk(true); gl_FragColor = vec4(many, shapes, ixsHit, 1.0); }`, blending: THREE.NoBlending, depthTest: false, uniforms: uniforms(l, c) });
  const cam = new THREE.PerspectiveCamera(33, W / H, 1, 5000), s = new THREE.Scene(), b = new THREE.Mesh(sdf.geometry, m), t = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType }), o = new Float32Array(W * H * 4); cam.position.set(150, 250, 760); cam.lookAt(20, 84, 0); b.position.copy(l.mid); b.scale.copy(l.half); s.add(b); renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, cam); renderer.readRenderTargetPixels(t, 0, 0, W, H, o); renderer.setRenderTarget(null);
  const n: number[] = [], k: number[] = [], miss: number[] = []; for (let i = 0; i < o.length; i += 4) if (o[i + 3]) { n.push(o[i]!); k.push(o[i + 1]!); if (o[i + 2]! < 0) miss.push(o[i]!); } const say = (x: number[]) => { x.sort((p, q) => p - q); return { mean: +(x.reduce((p, q) => p + q, 0) / x.length).toFixed(1), half: x[x.length >> 1], most: x.at(-1), p95: x[Math.floor(x.length * 0.95)] }; }; return { name, part: +(n.length / W / H).toFixed(2), asks: say(n), shapes: say(k), miss: say(miss) };
}
/** The walk alone on the clock, with a piece of its text changed: what is it that costs? */
async function piece(name: string, swaps: [string, string][], main = 'ixsWalk(true); gl_FragColor = vec4(ixsHit, ixsOutward[0].x + ixsInks[0].x, 0.0, 1.0);') {
  const tq = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number }, l = new List(), c = sdf.cells.room(), W = 1920, H = 1080; while (!sdf.cells.ready(renderer)) await wait(10); l.write(trees.get(name)!(1)); sdf.cells.run(renderer, l, c);
  let text = `${bare.distance}${bare.walk.split('float ixsFall()')[0]!}`; const lost: string[] = []; for (const [a, b] of swaps) { if (!new RegExp(a).test(text)) lost.push(a); text = text.replace(new RegExp(a), b); }
  const u = uniforms(l, c); u.ixsShade.value.set(0.7, 40); const m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: walk.vertexShader, fragmentShader: `${text} void main() { ${main} }`, blending: THREE.NoBlending, depthTest: false, uniforms: u });
  const cam = new THREE.PerspectiveCamera(33, W / H, 1, 5000), s = new THREE.Scene(), b = new THREE.Mesh(sdf.geometry, m), t = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType }); cam.position.set(150, 250, 760); cam.lookAt(20, 84, 0); b.position.copy(l.mid); b.scale.copy(l.half); s.add(b); const a = performance.now(); renderer.setRenderTarget(t); renderer.render(s, cam); gl.finish(); const built = Math.round(performance.now() - a), ms: number[] = [];
  for (let i = 0; i < 20; i++) { const q = gl.createQuery()!; gl.beginQuery(tq.TIME_ELAPSED_EXT, q); renderer.render(s, cam); gl.endQuery(tq.TIME_ELAPSED_EXT); gl.flush(); for (let k = 0; k < 500; k++) { await wait(1); if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { ms.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); break; } } if (ms.at(-1)! > 60) break; }
  renderer.setRenderTarget(null); t.dispose(); m.dispose(); return { gpu: +ms.sort((p, q) => p - q)[ms.length >> 1]!.toFixed(2), built, lost };
}
/** What it costs, with every shape moving: the card itself says it. */
async function cost(o: Look & { shade?: number; still?: boolean }, rounds = 12) {
  shade = o.shade ?? 0.7;
  const tq = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null, x = scene(o), a = performance.now(); cpu = []; await draw(x); const first = performance.now() - a, ms: number[] = [], js: number[] = [], d = tree(x).find(q => q.use === 'test/sdf@1')!; cpu = [];
  // A plain list is measured with its quick shader.
  const s0 = live.at(-1)!; for (let i = 0; i < 1500 && s0.list.plain && s0.list.shapes && s0.surface.material === s0.materials[0]; i++) { drawer.tell([{ ...d, in: { ...d.in, Time: i / 60 } }], []); drawer.pictures([key(x)], { t: i, dt: 16, seed: 1 }); gl.finish(); await wait(5); }
  // The card sleeps between pictures: first some without a pause.
  for (let i = 0; i < 12 && rounds > 1; i++) { drawer.tell([{ ...d, in: { ...d.in, Time: i / 60 } }], []); drawer.pictures([key(x)], { t: i, dt: 16, seed: 1 }); } gl.finish(); cpu = [];
  for (let i = 0; i < rounds; i++) {
    const q = tq && gl.createQuery(); drawer.tell([{ ...d, in: { ...d.in, Time: o.still ? 1 : 1 + i / 60 } }], []); if (q) gl.beginQuery(tq!.TIME_ELAPSED_EXT, q); const s = performance.now(); try { drawer.pictures([key(x)], { t: 100 + i * 16, dt: 16, seed: 1 }); } finally { if (q) gl.endQuery(tq!.TIME_ELAPSED_EXT); } js.push(performance.now() - s); gl.flush();
    if (q) for (let k = 0; k < 500; k++) { await wait(2); if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { ms.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); break; } } if ((ms.at(-1) ?? 0) > 100) break;
  }
  forget(x); drawer.said(); const mid = (l: number[]) => +(l.sort((p, q) => p - q)[l.length >> 1] ?? NaN).toFixed(2); return { first: Math.round(first), gpu: mid(ms), js: mid(js), sdf: mid(cpu), quick: s0.surface.material === s0.materials[1] };
}
/** The quick shader of a plain list: it comes beside the picture, gives the same picture, and a list that gets a bend goes on without waiting. `slow`: the longest image meanwhile, in ms. */
async function quick(o: Look = {}) {
  const x = scene(o), a = pixels(await draw(x, 1000)), s = live.at(-1)!, d = tree(x).find(q => q.use === 'test/sdf@1')!, began = performance.now(), is = () => s.surface.material === s.materials[1]; let slow = 0, waits = 0, i = 0; const was = is();
  // A slow card leaves images out by itself: so it is asked until it has drawn.
  const one = async (Tree?: string) => { drawer.tell([{ ...d, in: { ...d.in, ...(Tree && { Tree }) } }], []); for (let k = 0; ; k++) { const t = performance.now(), p = drawer.pictures([key(x)], { t: 1000 + ++i * 16, dt: 16, seed: 1 }).get(key(x))!; gl.finish(); slow = Math.max(slow, performance.now() - t); if (!drawer.waiting().length || k > 500) return p; waits++; await wait(8); } };
  while (i < 4000 && !is()) { await one(); await wait(8); } const came = Math.round(performance.now() - began), there = is(); await one(); const b = pixels(await one()), slowest = Math.round(slow); slow = waits = 0; const c = pixels(await one('garden')), full = !is(); await one(); const again = is();
  forget(x); return { a, b, c, was, there, came, slowest, change: Math.round(slow), waits, full, again, programs: programs() };
}
/** How long the driver needs for each program: a new text each time, or it would remember it. */
async function builds() {
  const out: Record<string, number> = {}, t = sdf.thing(), cam = new THREE.PerspectiveCamera(), s = new THREE.Scene(), sun = new THREE.DirectionalLight(); sun.castShadow = true; s.add(sun); renderer.shadowMap.enabled = true;
  const shifts = (m: THREE.Material): THREE.Material => { const was = m.onBeforeCompile, no = `\n// ${Math.random()}\nconst float ixsNo = ${Math.random()};\n`; m.onBeforeCompile = (x, r) => { was.call(m, x, r); x.fragmentShader = x.fragmentShader.replace('#include <common>', `#include <common>${no}`); if (!/include <common>/.test(x.fragmentShader)) x.fragmentShader = no + x.fragmentShader; }; m.customProgramCacheKey = () => no; return m; };
  for (const [k, m] of Object.entries({ plain: new THREE.MeshStandardMaterial(), distance: asks, walk, shadow: t.surface.depth!, surface: t.materials[0]! })) { const mesh = new THREE.Mesh(sdf.geometry, shifts(m as THREE.Material)); mesh.receiveShadow = true; s.add(mesh); const a = performance.now(); renderer.compile(s, cam); const p = (renderer.properties.get(m) as { currentProgram: { isReady(): boolean } }).currentProgram; while (!p.isReady()) await wait(5); out[k] = Math.round(performance.now() - a); s.remove(mesh); }
  const a = performance.now(); (sdf.cells as unknown as { material: THREE.Material }).material.needsUpdate = true; while (!sdf.cells.ready(renderer)) await wait(5); out.cells = Math.round(performance.now() - a); return out;
}
const programs = () => renderer.info.programs!.length, card = () => { const x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) as string : ''; };
(window as unknown as { sdf: unknown; ready: Promise<void> }).sdf = { look, see, url, distances, rays, cost, quick, builds, asked, piece, programs, seen, card, chance, trees, many, wait, draw, scene, forget, drawer, renderer };
(window as unknown as { ready: Promise<void> }).ready = Promise.resolve();
