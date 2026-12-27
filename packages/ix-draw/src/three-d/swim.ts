// The swing of a fish: the copies on the points of a Flock bend along the way they swim, whatever model they are. The card does it, corner by corner, after the
// copy was put in its place. So it needs no bones, and a model of several meshes (a body and its fins) bends as one.
// The bend goes into the material that the thing already has: as a twin of it, so that the same material on a thing that does not swim stays as it is.
import * as THREE from 'three';

/** How a body moves. *Stiff* bends nothing: birds, lights, boats. */
export const BODIES = ['Fish', 'Eel', 'Stiff'] as const;
/** For each copy: its middle, and its way of moving (whole) with how far its wave is (the rest) · to its head, divided by its length, and how much it swings · to its right side, and how it is bent by a turn. */
export const ROW = 12;
const NAMES = ['ixSwimA', 'ixSwimB', 'ixSwimC'] as const;

/** `x`: along the body, −0.5 the tail, 0.5 the head. The nose of a fish swings by 0.02 of its length, its middle by 0.01, its tail by 0.1, and one and a quarter waves lie on it (after Videler, "Fish Swimming", 1993). */
const PARS = `attribute vec4 ixSwimA; attribute vec4 ixSwimB; attribute vec4 ixSwimC;
vec2 ixSwing(float x) { // how far to the side, in lengths, and how steep
  float eel = step(0.5, ixSwimA.w * 0.5), k = mix(1.25, 1.6, eel), b = min(x - 0.1, 0.0), f = max(x - 0.1, 0.0), wide = mix(0.01 + 0.25 * b * b + 0.0625 * f * f, 0.065 - 0.07 * x, eel), grows = mix(0.5 * b + 0.125 * f, -0.07, eel);
  float a = 6.283185307 * (ixSwimA.w + k * x); return vec2(ixSwimB.w * wide * sin(a) + ixSwimC.w * x * x, ixSwimB.w * (grows * sin(a) + wide * 6.283185307 * k * cos(a)) + 2.0 * ixSwimC.w * x);
}
vec3 ixTurn(vec3 n, vec3 at) { vec3 h = ixSwimB.xyz; float l = dot(h, h); if (l < 1e-20) return n; h /= sqrt(l); vec3 s = ixSwimC.xyz; float x = clamp(dot(at - ixSwimA.xyz, ixSwimB.xyz), -0.6, 0.6), t = ixSwing(x).y, c = 1.0 / sqrt(1.0 + t * t), q = t * c, u = dot(n, h), v = dot(n, s); return n + h * (u * c - v * q - u) + s * (u * q + v * c - v); }
vec4 ixSwim(vec4 p) { float l = dot(ixSwimB.xyz, ixSwimB.xyz); if (l < 1e-20) return p; l = 1.0 / sqrt(l); vec3 h = ixSwimB.xyz * l, s = ixSwimC.xyz, d = p.xyz - ixSwimA.xyz; float x = clamp(dot(d, ixSwimB.xyz), -0.6, 0.6), z = dot(d, s); vec2 w = ixSwing(x); float c = 1.0 / sqrt(1.0 + w.y * w.y); p.xyz += s * (w.x * l + z * (c - 1.0)) - h * (z * w.y * c); return p; }
`;
const chunk = (name: 'defaultnormal_vertex' | 'project_vertex' | 'worldpos_vertex'): string => THREE.ShaderChunk[name];
function bend(s: { vertexShader: string }): void {
  s.vertexShader = s.vertexShader.replace('void main() {', () => `#ifdef USE_INSTANCING\n${PARS}#endif\nvoid main() {`)
    .replace('#include <defaultnormal_vertex>', () => chunk('defaultnormal_vertex').replace('transformedNormal = im * transformedNormal;', 'vec3 ixAt3 = (instanceMatrix * vec4(position, 1.0)).xyz; transformedNormal = ixTurn(im * transformedNormal, ixAt3);').replace('transformedTangent = im * transformedTangent;', 'transformedTangent = ixTurn(im * transformedTangent, ixAt3);'))
    .replace('#include <project_vertex>', () => chunk('project_vertex').replace('mvPosition = instanceMatrix * mvPosition;', 'vec4 ixBent = ixSwim(instanceMatrix * mvPosition); mvPosition = ixBent;'))
    .replace('#include <worldpos_vertex>', () => chunk('worldpos_vertex').replace('worldPosition = instanceMatrix * worldPosition;', 'worldPosition = ixBent;'));
}

let ids = 0;
/** The same material, and it stays the same: what somebody changes in the first is seen in the twin. Only its shader is another, and what three.js notes of it. */
export function swimming<M extends THREE.Material>(of: M): M {
  const t = Object.create(of) as M, own: { version: number; side?: THREE.Side } = { version: 0 }, set = (k: string, d: PropertyDescriptor) => Object.defineProperty(t, k, { configurable: true, enumerable: true, ...d });
  set('id', { value: 0x40000000 + ++ids }); set('uuid', { value: `${of.uuid} swims ${ids}` }); set('_listeners', { value: undefined, writable: true });
  // three.js counts it up for itself too, for example for things with two sides that one sees through.
  set('version', { get: () => of.version + own.version, set: (v: number) => { own.version = v - of.version; } });
  set('side', { get: () => own.side ?? of.side, set: (v: THREE.Side) => { if (v === of.side) delete own.side; else own.side = v; } });
  set('onBeforeCompile', { value: (s: THREE.WebGLProgramParametersWithUniforms, r: THREE.WebGLRenderer) => { of.onBeforeCompile.call(of, s, r); bend(s); } }); set('customProgramCacheKey', { value: () => `${of.customProgramCacheKey.call(of)} swims` });
  return t;
}

/** The numbers of all copies, as one block: three inputs of the shader. */
export function rowsOf(room: number): { data: THREE.InstancedInterleavedBuffer; put(g: THREE.BufferGeometry): void } {
  const data = new THREE.InstancedInterleavedBuffer(new Float32Array(room * ROW), ROW); data.setUsage(THREE.DynamicDrawUsage);
  return { data, put: g => { NAMES.forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(data, 4, k * 4))); } };
}
/** One row from its place (a matrix whose x goes to its head) and from what a Flock says: kind and wave, swing, bend, and its length before the place makes it larger. */
export function rowOf(out: Float32Array, at: number, m: ArrayLike<number>, i: number, s: ArrayLike<number>, k: number): void {
  const L = s[k + 3]!, x = Math.hypot(m[i]!, m[i + 1]!, m[i + 2]!) || 1, z = Math.hypot(m[i + 8]!, m[i + 9]!, m[i + 10]!) || 1, on = L > 0 ? 1 : 0;
  for (let c = 0; c < 3; c++) { out[at + c] = m[i + 12 + c]!; out[at + 4 + c] = on * m[i + c]! / (x * x * (L || 1)); out[at + 8 + c] = m[i + 8 + c]! / z; } out[at + 3] = s[k]!; out[at + 7] = s[k + 1]!; out[at + 11] = s[k + 2]!;
}
/** The rows, moved with what is around them: once for each of its places. */
export function moved(rows: Float32Array, m: Float32Array, count: number): Float32Array {
  const n = rows.length / ROW, out = new Float32Array(count * rows.length);
  for (let a = 0, at = 0; a < count; a++) for (let k = 0; k < n; k++, at += ROW) {
    const i = a * 16, r = k * ROW, go = (o: number, w: number): void => { const x = rows[r + o]!, y = rows[r + o + 1]!, z = rows[r + o + 2]!; for (let c = 0; c < 3; c++) out[at + o + c] = m[i + c]! * x + m[i + 4 + c]! * y + m[i + 8 + c]! * z + m[i + 12 + c]! * w; }, long = (o: number) => Math.hypot(out[at + o]!, out[at + o + 1]!, out[at + o + 2]!);
    go(0, 1); go(4, 0); go(8, 0); const was = Math.hypot(rows[r + 4]!, rows[r + 5]!, rows[r + 6]!), l = long(4), s = long(8) || 1; for (let c = 0; c < 3; c++) { if (l > 0) out[at + 4 + c]! *= was * was / (l * l); out[at + 8 + c]! /= s; } for (const c of [3, 7, 11]) out[at + c] = rows[r + c]!;
  }
  return out;
}
