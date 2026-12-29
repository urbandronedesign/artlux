// The sky that a World brings: counted from air alone (light that is scattered once, by air and by haze, and what ozone takes away), with thin clouds that never move.
// It follows the sun of the scene, and gives that sun its colour: white when it stands high, red when it is low, nothing when it is down.
// Our own code. The physics is that of Nishita and others (1993) with the phase function of Cornette and Shanks (1992); the numbers of the air are measured ones, as used by Bruneton and by Hillaire. `mix32` is by Chris Wellons, public domain.
import * as THREE from 'three';
import type { Texture } from '../api.ts';
import { pass } from '../core/pass.ts';

type V = readonly [number, number, number];
const R = 6360e3, TOP = 6420e3, RAY: V = [5.8e-6, 13.5e-6, 33.1e-6], OZ: V = [0.65e-6, 1.88e-6, 0.085e-6], HAZE = 4e-6, STEPS = 20, LIGHT = 6, UP = 800;
/** As bright as goes with a sun of Intensity 1. */ const POWER = 3.2;
const hit = (o: V, d: V, r: number): number => { const b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], c = o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - r * r, q = b * b - c; return q < 0 ? -1 : -b + Math.sqrt(q); };
/** What the air takes away on the way from here to the sun. */
function depth(p: V, d: V, n: number): V { const s = hit(p, d, TOP) / n; let r = 0, m = 0, z = 0; for (let i = 0; i < n; i++) { const t = (i + 0.5) * s, y = Math.hypot(p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t) - R; if (y < 0) return [60, 60, 60]; r += Math.exp(-y / 8000) * s; m += Math.exp(-y / 1200) * s; z += Math.max(0, 1 - Math.abs(y - 25e3) / 15e3) * s; } return [0, 1, 2].map(k => RAY[k]! * r + HAZE * 1.1 * m + OZ[k]! * z) as unknown as V; }
function look(d: V, sun: V): V {
  const p: V = [0, R + UP, 0], far = hit(p, d, TOP), out = [0, 0, 0], c = d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2], pr = 3 / (16 * Math.PI) * (1 + c * c), g = 0.76, pm = 3 / (8 * Math.PI) * (1 - g * g) * (1 + c * c) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * c, 1.5)); let r = 0, m = 0, z = 0, was = 0;
  for (let i = 0; i < STEPS; i++) {
    const end = far * ((i + 1) / STEPS) ** 2, s = end - was, t = was + s / 2; was = end; const q: V = [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t], y = Math.max(0, Math.hypot(...q) - R), dr = Math.exp(-y / 8000) * s, dm = Math.exp(-y / 1200) * s; r += dr; m += dm; z += Math.max(0, 1 - Math.abs(y - 25e3) / 15e3) * s; const l = depth(q, sun, LIGHT);
    for (let k = 0; k < 3; k++) { const a = RAY[k]!; out[k]! += POWER * (Math.exp(-(a * r + HAZE * 1.1 * m + OZ[k]! * z + l[k]!)) * (a * dr * pr + HAZE * dm * pm) + 0.075 * Math.exp(-0.35 * (a * r + HAZE * m) - 0.3 * l[k]! - OZ[k]! * z) * (a * dr + HAZE * dm)); }
  }
  return out.map((x, k) => x + NIGHT[k]!) as unknown as V;
}
/** What is left of the light at night: enough to see where the land ends. */ const NIGHT: V = [0.004, 0.0075, 0.016];
const vec = (v: V): string => `vec3(${v.map(x => x.toExponential(4)).join()})`;
const FIRST: V = [0, R + UP, 0], sharp = (x: number, a: number, b: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const HIGH = depth(FIRST, [Math.cos(0.9), Math.sin(0.9), 0], 40).map(x => Math.exp(-x));
/** The colour of the light of a sun that stands there; white from some 50 degrees on. It goes down softly behind the horizon. */
export function sunlight(way: THREE.Vector3, to: THREE.Color): THREE.Color { const y = Math.max(way.y, 0.004), l = Math.hypot(way.x, way.z) || 1, f = Math.sqrt(1 - Math.min(1, y * y)), t = depth(FIRST, [way.x / l * f, y, way.z / l * f], 40), down = sharp(way.y, -0.03, 0.05); return to.setRGB(...t.map((x, k) => Math.min(1.05, Math.exp(-x) / HIGH[k]!) * down) as [number, number, number]); }

const WIDE = 1024, SMALL = 256, soft = { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, colorSpace: THREE.LinearSRGBColorSpace } as const;
export class LandAir {
  /** The colours close above the horizon, as of a .hdr: for the haze. */ low: THREE.Color[] = [];
  private readonly air = new THREE.WebGLRenderTarget(SMALL, SMALL / 2, soft); private readonly all = new THREE.WebGLRenderTarget(WIDE, WIDE / 2, soft); private readonly sun = new THREE.Vector3(0, -2, 0); private version = 0;
  /** The air alone is soft: a small picture of it is enough. */
  private readonly far = pass(`varying vec2 vUv; uniform vec3 sun; const float R = ${R}.0, TOP = ${TOP}.0; const vec3 RAY = ${vec(RAY)}, OZ = ${vec(OZ)}; const float HAZE = ${HAZE.toExponential(4)};
float hit(vec3 o, vec3 d, float r) { float b = dot(o, d), c = (length(o) - r) * (length(o) + r); return -b + sqrt(max(0.0, b * b - c)); }
vec3 depth(vec3 p, vec3 d) { float s = hit(p, d, TOP) / ${LIGHT}.0; vec3 a = vec3(0.0); for (int i = 0; i < ${LIGHT}; i++) { float y = length(p + d * (float(i) + 0.5) * s) - R; if (y < 0.0) return vec3(60.0); a += vec3(exp(-y / 8000.0), exp(-y / 1200.0), max(0.0, 1.0 - abs(y - 25e3) / 15e3)) * s; } return RAY * a.x + HAZE * 1.1 * a.y + OZ * a.z; }
void main() {
  float u = (vUv.x - 0.5) * 6.2831853, v = max((vUv.y - 0.5) * 3.14159265, 0.002); vec3 d = vec3(cos(u) * cos(v), sin(v), sin(u) * cos(v)), p = vec3(0.0, R + ${UP}.0, 0.0), o = vec3(0.0), a = vec3(0.0);
  float far = hit(p, d, TOP), c = dot(d, sun), pr = 0.0596831 * (1.0 + c * c), g = 0.76, pm = 0.1193662 * (1.0 - g * g) * (1.0 + c * c) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * c, 1.5)), was = 0.0;
  for (int i = 0; i < ${STEPS}; i++) { float k = float(i + 1) / ${STEPS}.0, end = far * k * k, s = end - was; vec3 q = p + d * (was + s * 0.5); was = end; float y = max(0.0, length(q) - R); vec3 e = vec3(exp(-y / 8000.0), exp(-y / 1200.0), max(0.0, 1.0 - abs(y - 25e3) / 15e3)) * s; a += e; vec3 l = depth(q, sun);
    o += exp(-(RAY * a.x + HAZE * 1.1 * a.y + OZ * a.z + l)) * (RAY * e.x * pr + HAZE * e.y * pm) + 0.075 * exp(-0.35 * (RAY * a.x + HAZE * a.y) - 0.3 * l - OZ * a.z) * (RAY * e.x + HAZE * e.y); }
  gl_FragColor = vec4(o * ${POWER.toFixed(2)} + ${vec(NIGHT)}, 1.0);
}`, { sun: { value: new THREE.Vector3() } });
  private readonly near = pass(`varying vec2 vUv; uniform sampler2D air; uniform vec3 sun, light;
uint mix32(uint h) { h = (h ^ (h >> 16)) * 0x7feb352du; h = (h ^ (h >> 15)) * 0x846ca68bu; return h ^ (h >> 16); }
float dice(ivec2 c) { return float(mix32((uint(c.x) * 1597334677u) ^ (uint(c.y) * 3812015801u)) >> 8) / 16777216.0; }
float soft(vec2 p) { vec2 b = floor(p), f = p - b; ivec2 c = ivec2(b); f = f * f * (3.0 - 2.0 * f); return mix(mix(dice(c), dice(c + ivec2(1, 0)), f.x), mix(dice(c + ivec2(0, 1)), dice(c + 1), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, m = 0.5; for (int k = 0; k < 6; k++) { s += m * soft(p); p = mat2(1.55, 1.31, -1.31, 1.55) * p; m *= 0.5; } return s; }
void main() {
  float u = (vUv.x - 0.5) * 6.2831853, v = (vUv.y - 0.5) * 3.14159265; vec3 d = vec3(cos(u) * cos(v), sin(v), sin(u) * cos(v)), c = texture2D(air, vec2(vUv.x, max(vUv.y, 0.5 + 0.5 / ${SMALL / 2}.0))).rgb;
  if (v > 0.0) { float s = 1.0 / max(0.03, sin(v)); vec2 p = vec2(d.x, d.z) * s; float n = fbm(vec2(p.x * 0.55 + 7.0 + 0.8 * fbm(vec2(p.x * 0.3, p.y * 0.9 + 4.0)), p.y * 1.3 + 3.0)), m = clamp((n - 0.52) * 3.2, 0.0, 1.0) * min(1.0, v * 5.0) * 0.75; c = mix(c, light * (0.2 + 0.25 * pow(max(0.0, dot(d, sun)), 8.0)) + c * 0.6, m); }
  // Below the horizon: dim earth, so that the light from there is not that of a sky.
  c *= 1.0 - 0.75 * clamp((-v - 0.02) * 6.0, 0.0, 1.0); gl_FragColor = vec4(c, 1.0);
}`, { air: { value: null }, sun: { value: new THREE.Vector3() }, light: { value: new THREE.Color() } });
  get materials(): THREE.Material[] { return [this.far, this.near]; }
  /** The picture for a sun that stands there. A sun that wanders asks for another one at each third of a degree: nobody sees that step. */
  at(way: THREE.Vector3, run: (m: THREE.Material, into: THREE.WebGLRenderTarget) => void): Texture {
    if (this.sun.distanceToSquared(way) > 3.4e-5) {
      this.sun.copy(way); this.version++; const f = this.far.uniforms, n = this.near.uniforms; (f.sun!.value as THREE.Vector3).copy(way); run(this.far, this.air); n.air!.value = this.air.texture; (n.sun!.value as THREE.Vector3).copy(way); sunlight(way, n.light!.value as THREE.Color).multiplyScalar(POWER); run(this.near, this.all);
      this.low = Array.from({ length: 16 }, (_, k) => { const a = ((k + 0.5) / 16 - 0.5) * 2 * Math.PI, e = 0.05; return new THREE.Color(...look([Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], [way.x, way.y, way.z]) as [number, number, number]); });
    }
    return { texture: this.all.texture, width: WIDE, height: WIDE / 2, opaque: true, light: true, ours: true, version: this.version };
  }
  dispose(): void { this.air.dispose(); this.all.dispose(); this.far.dispose(); this.near.dispose(); }
}
