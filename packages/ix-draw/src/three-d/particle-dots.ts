// Draws particles as soft dots or small pictures. They come after the scene, its water and its lens, and read the depth of the scene: so one step hides what is
// behind a thing, lets a dot fade into the surface that it touches, and takes from it what fog and water lie before it.
import * as THREE from 'three';
import type { Ctx } from '../api.ts';
import { CODING } from '../core/pass.ts';
import type { Look, Particles, Sea } from './entity.ts';
import { MOST_COLOURS } from './particle-node.ts';
import { CHANCE, SEEN } from './particles.ts';

/** One of them in the scene, as often as the groups around it say. */
export interface Hanging { of: Particles; m: Float32Array | null; count: number }
const VERTEX = `precision highp int; attribute vec4 s0, s1, s2; uniform mat4 over, eye, lens; uniform float size, scale, rest, opacity, soft, high, turn, time, focus, blur, exposure; uniform bool flatEye, through, film; uniform int many, frames; uniform vec3 colours[${MOST_COLOURS}]; uniform vec2 wide;
uniform vec4 fog; uniform vec3 fogColour; uniform bool sea, light; /** Its level, its cut, how clear, how rich. */ uniform vec4 water; uniform vec3 lack, look, ahead; uniform float night;
varying vec2 vAt; varying vec4 vColour; varying float vZ, vR, vEdge; varying vec2 vCell;
${CHANCE}
${SEEN}
/** How much of its light comes through the water before it. */
vec3 wet(vec3 p) {
  if (!sea) return vec3(1.0); vec3 from = flatEye ? p - ahead * 1e5 : look, way = p - from; float all = length(way), t = 0.0; bool under = p.y < water.x && p.z < water.y;
  if (from.z > water.y) { if (p.z >= water.y) return vec3(1.0); t = (water.y - from.z) / way.z; }
  vec3 g = from + way * t; bool inside = g.y < water.x; if (!inside && !under) return vec3(1.0);
  // From the water into the air nothing is seen; from the air into the water only what lies close under the surface.
  float top = 1.0; if (inside != under) { if (inside) return vec3(0.0); t += (water.x - g.y) / (p.y - g.y) * (1.0 - t); top = 0.55 * exp(-(1.0 - t) * all / (water.z * 0.09)); }
  float dim = (1.0 - t) * all / water.z; return top * exp(-dim * (0.7 + 0.3 * dim + 1.1 * lack * water.w)) * exp(-night * 5.0 / water.z * max(water.x - p.y, 0.0));
}
void main() {
  slot = uint(gl_InstanceID); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vAt = position.xy; vColour = vec4(0.0); vZ = vR = vEdge = 1.0; vCell = vec2(0.0);
  float n = s1.w, lived = n < 0.5 ? -1.0 : s0.w; if (lived < 0.0) return; vec3 at = s0.xyz + s2.xyz * rest; float a = shown(lived, at) * opacity; if (a <= 0.0) return;
  vec4 p = over * vec4(at, 1.0), c = eye * p; float z = -c.z; if (!flatEye && z <= 1e-3) return;
  // From here on in pixels of the picture.
  float r = 0.5 * size * scale * large(lived, n), one = high * 0.5 * lens[1][1] / (flatEye ? 1.0 : z), R = r * one;
  // A dot that would cover the picture is only in the way.
  if (!flatEye) a *= 1.0 - smoothstep(0.2, 0.6, R / high);
  // Out of focus it is larger and thinner; smaller than a pixel it gets fainter, not smaller.
  float lost = clamp(abs(1.0 - focus / z) * 1.6, 0.0, 1.0) * blur * high, S = max(sqrt(R * R + lost * lost), 0.75); a *= R * R / (S * S); if (a < 1e-3) return;
  vec3 lit = colours[0]; if (many > 1) { if (through) { float k = clamp(lived, 0.0, 0.9999) * float(many - 1); int i = int(k); lit = mix(colours[i], colours[i + 1], k - float(i)); } else lit = colours[min(int(dice(25u, n).x * float(many)), many - 1)]; }
  vec3 left = wet(p.xyz); float mean = dot(left, vec3(0.3333)); if (mean < 1e-3) return; lit *= exposure;
  // What stands in the fog has its colour; what gives light is only weaker.
  float f = fog.z * smoothstep(fog.x, fog.y, z); if (light) a *= 1.0 - f; else lit = mix(lit, fogColour, f);
  vColour = vec4(lit * left / mean, a * mean); vZ = z; vR = r * S / max(R, 1e-6); vEdge = max(soft, (1.5 + lost) / S);
  if (frames > 1) { int k = film ? int(clamp(lived, 0.0, 0.9999) * float(frames)) : min(int(dice(26u, n).x * float(frames)), frames - 1), w = int(wide.x); vCell = vec2(float(k % w), float(k / w)); }
  vec2 q = position.xy; if (turn != 0.0) { vec3 d = dice(27u, n); float b = d.x * 6.2831853 + time * turn * (0.5 + d.y) * (d.z < 0.5 ? -1.0 : 1.0), co = cos(b), si = sin(b); q = mat2(co, si, -si, co) * q; }
  // Its depth is compared by hand: so also what is nearer than the camera begins to see, or farther than it ends, is there.
  gl_Position = lens * c; gl_Position.xy += q * S * 2.0 / vec2(high * lens[1][1] / lens[0][0], high) * gl_Position.w; gl_Position.z = 0.0;
}`;
const FRAGMENT = `${CODING} uniform sampler2D deep, map; uniform vec2 px, wide; uniform float nearZ, farZ; uniform bool flatEye, picture, light; varying vec2 vAt; varying vec4 vColour; varying float vZ, vR, vEdge; varying vec2 vCell;
void main() {
  float d = texture2D(deep, gl_FragCoord.xy * px).r, there = d >= 1.0 ? 1e9 : flatEye ? mix(nearZ, farZ, d) : nearZ * farZ / (farZ - d * (farZ - nearZ)), r = length(vAt), a = vColour.a; vec3 c = vColour.rgb;
  vec2 dx = dFdx(vAt) * 0.5 / wide, dy = dFdy(vAt) * 0.5 / wide;
  if (picture) { vec2 uv = vec2(vAt.x, -vAt.y) * 0.5 + 0.5, e = wide / vec2(textureSize(map, 0)) * 0.5; uv = (vCell + clamp(uv, e, 1.0 - e)) / wide; vec4 t = textureGrad(map, vec2(uv.x, 1.0 - uv.y), dx, dy); if (t.a <= 0.0) discard; c *= toLight(min(t.rgb / t.a, 1.0)); a *= t.a; r = 0.0; }
  else { if (r >= 1.0) discard; a *= 1.0 - smoothstep(1.0 - min(vEdge, 1.0), 1.0, r); }
  // It is as thick as a ball: a surface that goes through it leaves the part before it.
  float thick = vR * sqrt(max(1.0 - r * r, 0.01)); a *= clamp((there - vZ + thick) / (2.0 * thick), 0.0, 1.0);
  if (a < 5e-4) discard; gl_FragColor = vec4(c * a, light ? a * min(1.0, max(c.r, max(c.g, c.b))) : a);
}`;
const FRUSTUM = new THREE.Frustum(), ANY = new THREE.Vector3(), M = new THREE.Matrix4(), N = new THREE.Matrix4(), B = new THREE.Box3();

export class Dots {
  private readonly scene = new THREE.Scene(); private readonly eye = new THREE.Camera(); private readonly empty = new THREE.BufferGeometry(); private readonly mesh: THREE.Mesh; private begun = false; /** How often something was drawn, for tests. */ drawn = 0;
  private readonly m = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...Object.fromEntries(['size', 'scale', 'rest', 'opacity', 'soft', 'high', 'turn', 'time', 'focus', 'blur', 'exposure', 'many', 'frames', 'night', 'fade', 'density', 'endSize', 'spread', 'seed', 'nearZ', 'farZ'].map(k => [k, { value: 0 }])), ...Object.fromEntries(['flatEye', 'through', 'film', 'sea', 'light', 'stays', 'picture'].map(k => [k, { value: false }])), ...Object.fromEntries(['over', 'eye', 'lens'].map(k => [k, { value: new THREE.Matrix4() }])), ...Object.fromEntries(['fogColour', 'lack', 'look', 'ahead', 'mid', 'room'].map(k => [k, { value: new THREE.Vector3() }])),
      wide: { value: new THREE.Vector2(1, 1) }, px: { value: new THREE.Vector2() }, fog: { value: new THREE.Vector4() }, water: { value: new THREE.Vector4() }, colours: { value: Array.from({ length: MOST_COLOURS }, () => new THREE.Vector3()) }, deep: { value: null }, map: { value: null } } as Record<string, THREE.IUniform> });
  constructor() { this.mesh = new THREE.Mesh(this.empty, this.m); this.mesh.frustumCulled = false; this.scene.add(this.mesh); this.scene.matrixWorldAutoUpdate = false; }
  /** The driver makes the shader beside us; the old picture stays meanwhile. */
  ready(ctx: Ctx): boolean {
    const r = ctx.renderer; if (!this.begun) { this.begun = true; const was = r.getRenderTarget(); r.setRenderTarget(ctx.step(16, 16, { half: true })); try { r.compile(this.scene, this.eye); } finally { r.setRenderTarget(was); } }
    return (r.properties.get(this.m) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() ?? true;
  }
  /** Over `into`, which holds the picture so far. */
  run(ctx: Ctx, all: readonly Hanging[], into: THREE.WebGLRenderTarget, deep: THREE.Texture, camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, look: Look, focus: number, sea: Sea | null, fog: THREE.Fog | null, exposure: number): void {
    const r = ctx.renderer, u = this.m.uniforms, w = into.width, h = into.height, set = (o: Record<string, unknown>) => { for (const [k, v] of Object.entries(o)) u[k]!.value = v; };
    set({ deep, nearZ: camera.near, farZ: camera.far, flatEye: (camera as THREE.OrthographicCamera).isOrthographicCamera === true, high: h, exposure: Math.abs(exposure), blur: look.blur * 0.035, focus: look.focus || focus, sea: !!sea, night: sea?.dark ?? 0, time: ctx.now.t / 1000 % 86_400, eye: camera.matrixWorldInverse, lens: camera.projectionMatrix });
    (u.px!.value as THREE.Vector2).set(1 / w, 1 / h); (u.look!.value as THREE.Vector3).setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(u.ahead!.value as THREE.Vector3); (u.fog!.value as THREE.Vector4).set(fog?.near ?? 0, fog?.far ?? 1, fog ? 1 : 0, 0); if (fog) (u.fogColour!.value as THREE.Vector3).set(fog.color.r, fog.color.g, fog.color.b);
    if (sea) { const c = sea.colour, most = Math.max(c.x, c.y, c.z, 1e-3); (u.water!.value as THREE.Vector4).set(sea.level, sea.cut, sea.clear, 0.3 + 0.7 * sea.rich); (u.lack!.value as THREE.Vector3).set(1 - c.x / most, 1 - c.y / most, 1 - c.z / most); }
    const was = r.getRenderTarget(), auto = r.autoClear; r.autoClear = false; r.setRenderTarget(into); M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    try {
      for (const { of, m, count } of all) {
        const l = of.look, g = l && of.swarm.shape; if (!l || !g || !g.instanceCount) continue; const s = of.swarm.shown;
        set({ ...s, mid: (u.mid!.value as THREE.Vector3).set(...s.mid), room: (u.room!.value as THREE.Vector3).set(...s.room), rest: of.swarm.since, size: l.size, opacity: l.opacity, soft: l.soft, light: l.light, many: l.colours.length, through: l.through, picture: !!l.picture, map: l.picture?.texture ?? null, frames: l.picture ? l.columns * l.rows : 1, film: l.film, turn: l.turn });
        (u.wide!.value as THREE.Vector2).set(l.columns, l.rows); l.colours.forEach((c, k) => (u.colours!.value as THREE.Vector3[])[k]!.set(c.r, c.g, c.b)); this.m.blendDst = l.light ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor; this.mesh.geometry = g;
        for (let k = 0; k < count; k++) {
          const over = u.over!.value as THREE.Matrix4; if (m) over.fromArray(m, k * 16); else over.identity(); u.scale!.value = Math.cbrt(Math.abs(over.determinant()));
          // Nothing of it is in the picture, to its four sides: near and far of the camera come from the solid things and say nothing about dots. One that is out of focus is seen farther than its edge.
          FRUSTUM.setFromProjectionMatrix(N.multiplyMatrices(M, over)); for (const k of [4, 5]) FRUSTUM.planes[k]!.set(ANY, 1); if (!look.blur && !FRUSTUM.intersectsBox(B.copy(of.swarm.box).expandByScalar(l.size * (1 + s.spread) * Math.max(1, s.endSize)))) continue;
          r.render(this.scene, this.eye); this.drawn++;
        }
      }
    } finally { r.setRenderTarget(was); r.autoClear = auto; u.deep!.value = u.map!.value = null; this.mesh.geometry = this.empty; }
  }
  dispose(): void { this.m.dispose(); this.empty.dispose(); this.begun = false; }
}
