// What a node of the shelf 3D gives: a description, never a three.js object. A thing of three.js has one parent, but a wire can go to two
// renderers, or twice into one. So each renderer hangs its own thin copy (stage.ts) on the same shapes and materials.
import * as THREE from 'three';
import type { LandNow, Point, Transform, Value, Wave } from '@artlux/ix-contracts';
import type { Finger, Surface, Texture } from '../api.ts';
import type { HdrSky } from '../core/hdr.ts';
import type { Crowd } from './crowd.ts';
import type { Hears } from './fingers.ts';
import type { DotLook } from './particle-node.ts';
import type { Swarm } from './particles.ts';
import type { Points } from './points.ts';

let clock = 0;
/** Another number for each change: who remembers it knows whether it has the newest. */
export const stamp = (): number => ++clock;

/** One shape with one material, `count` times. */
export interface Part3 {
  geometry: THREE.BufferGeometry; surface: Surface;
  /** 16 numbers for each copy, column by column. */ m: Float32Array; count: number;
  /** Which copy of the node each is; absent: they are in order. */ ids?: Uint32Array;
  /** Turns to who looks, around its middle. */ faces?: true;
  /** It only shows the author where something will be: never on an output. */ hint?: true;
  /** Its geometry is only the box in which a ray walks (sdf/thing.ts): there is no surface to lay points on. */ walks?: true;
  skin?: THREE.SkinnedMesh; /** How much of each form (morph) is seen. */ forms?: THREE.Mesh;
  /** The same mesh as it was made: without its movement. */ rest?: THREE.Mesh; /** Its places on a picture count v down, as in a glb. */ down?: true;
  /** Of a *Quad*: a finger on the picture that it shows, `at`: −0.5 to 0.5 of its width and height, y down. False: nothing in it wants one. */ tap?(at: Point, kind: Finger, finger: number): boolean;
  /** Of a model: the names of this piece and of what it belongs to, from the outside in. */ names?: readonly string[];
}
export interface Shape { is: 'shape'; stamp: number; parts: Part3[]; copies: number; shadow: boolean; /** Made around its middle: CopyToPoints lifts it, so that it stands on its foot. */ middle?: true }
export interface Group { is: 'group'; stamp: number; kids: Entity[]; m: Float32Array | null; count: number }
/** What *CopyToPoints* makes. Each set is some things at some of the points; `ids`: the numbers of these points, which choose from the lists of a material and are what a finger learns. */
export interface Copies { is: 'copies'; stamp: number; sets: { kids: Entity[]; m: Float32Array; count: number; ids: Uint32Array; /** Red, green, blue of each, as light. */ tint: Float32Array | null; /** The same places told in a few numbers, for the graphics card. Then `m` is counted only when it is read. */ crowd?: Crowd; /** They bend as they swim: a row for each (swim.ts). */ swim?: Float32Array }[]; /** One more than the highest number. */ size: number }
export interface Touchable { is: 'touch'; stamp: number; kids: Entity[]; on: Hears | null }
export interface Lamp { kind: 'sun' | 'point' | 'spot'; colour: THREE.Color; intensity: number; at: THREE.Vector3; to: THREE.Vector3; angle: number; soft: number; radius: number }
export interface Lamps { is: 'lamps'; stamp: number; lamps: Lamp[]; shadow: boolean; picture: Texture | null; /** Of a sun: a larger picture of its shadow; how soft; and how far around its target it reaches, 0 is everywhere. */ fine?: boolean; blur?: number; area?: number }
export interface Fill { is: 'fill'; stamp: number; sky: THREE.Color; ground: THREE.Color; intensity: number }
export interface Sky { is: 'sky'; stamp: number; picture: Texture | null; intensity: number; turn: number; background: boolean; blur: number; /** Of a .hdr: it shines as a lamp, if the scene has no sun of its own. */ sun: HdrSky['sun']; low: HdrSky['low'] | null; /** Up to three skies of files, and the two that are seen: `share` of the second. Their light is mixed, not computed anew. */ mixed: { all: SkyPart[]; a: SkyPart; b: SkyPart; share: number } | null }
export interface SkyPart { picture: Texture; low: HdrSky['low']; sun: HdrSky['sun']; turn: number }
export interface Mist { is: 'mist'; stamp: number; colour: THREE.Color; near: number; far: number; /** In the colour that the sky has at the horizon. */ sky: boolean }
/** The water of the scene. It is changed in its place: nothing hangs, it is read when the picture is drawn. `clear`: after so many units the water covers most of what is behind it. */
export interface Sea { is: 'sea'; level: number; cut: number; left: number; right: number; waves: Wave[]; height: number; scale: number; tick: number; colour: THREE.Vector3; deep: THREE.Vector3; sky: THREE.Vector3; clear: number; rich: number; line: number; bend: number; rays: number; net: number; foam: number; specks: number; dark: number; /** As on a photograph, not as a drawing. */ real: boolean; ripples: number; drops: number; time: number; wind: number }
/** Foam that lies on the Sea of the scene. As the Sea it is changed in its place, and read when the picture is drawn. `kind`: 0 around a thing, 1 behind a boat, 2 a patch. `rows`: three sizes and how much, for each. */
export interface Foam { is: 'foam'; stamp: number; kind: number; count: number; m: Float32Array; rows: Float32Array }
/** Dust, snow, a stream. They are drawn after the scene (particle-dots.ts), so nothing hangs for them. `points`: the same ones, for things that stand on them. */
export interface Particles { is: 'particles'; stamp: number; swarm: Swarm; /** Null: no dots are to be seen. */ look: DotLook | null; points: Points; /** Its programs are there. */ ready: boolean }
/** A land without an edge (sdf/world.ts). A scene has one. `gone`: its node is no more. */
export interface World { is: 'world'; stamp: number; now: LandNow; haze: number; sky: boolean; shadow: boolean; fast: boolean; gone: boolean }
export type Entity = World | Shape | Group | Copies | Touchable | Lamps | Fill | Sky | Mist | Sea | Foam | Particles | THREE.Object3D;
export const isObject = (e: Entity): e is THREE.Object3D => (e as THREE.Object3D).isObject3D === true;

export interface Eye { at: THREE.Vector3; to: THREE.Vector3; angle: number; flat: boolean; roll: number; /** How far the picture is cut out beside the middle: in widths and in heights of the picture, to the right and up. */ shift: { x: number; y: number } }
export interface Look { exposure: number; bloom: number; from: number; focus: number; blur: number; vignette: number; grain: number; contrast: number; saturation: number; /** As on a film: bright light becomes white slowly. */ film: boolean; warmth: number; /** Darker where things come close to each other, and from how far. */ shade: number; reach: number; /** The blur takes clear things for what they are and not for what lies behind them. */ clear: boolean }

// ── Matrices, as plain numbers: 50,000 of them must cost next to nothing ──
const ONE = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
export const one = (): Float32Array => ONE.slice();
/** Copy `i` of a Transform pin. Null: nothing arrives, or it is none. */
export function placed(v: Value | undefined, i: number): readonly number[] | null {
  const t = (Array.isArray(v) ? v.length ? v[i % v.length] : null : v) as Transform | null | undefined, m = t && typeof t === 'object' && t.kind === 'transform' ? t.m : null;
  if (m?.length !== 16) return null;
  let z = 0; for (let k = 0; k < 16; k++) z += m[k]! * 0; // Infinite × 0 is no number.
  return z === 0 ? m : null;
}
/** a × b into out[at…]. Only places, turns and sizes: the last row is 0 0 0 1. */
export function times(out: Float32Array, at: number, a: ArrayLike<number>, ai: number, b: ArrayLike<number>, bi: number): void {
  for (let c = 0; c < 16; c += 4) {
    const x = b[bi + c]!, y = b[bi + c + 1]!, z = b[bi + c + 2]!, w = c === 12 ? 1 : 0;
    out[at + c] = a[ai]! * x + a[ai + 4]! * y + a[ai + 8]! * z + a[ai + 12]! * w;
    out[at + c + 1] = a[ai + 1]! * x + a[ai + 5]! * y + a[ai + 9]! * z + a[ai + 13]! * w;
    out[at + c + 2] = a[ai + 2]! * x + a[ai + 6]! * y + a[ai + 10]! * z + a[ai + 14]! * w;
    out[at + c + 3] = w;
  }
}
/** Transform × size, into out[at…]. */
export function sized(out: Float32Array, at: number, t: readonly number[] | null, x: number, y: number, z: number): void {
  const m = t ?? ONE;
  // A size of 0 leaves no direction for the light: it stays a hair thick, which nobody sees.
  const s = [x || 1e-4, y || 1e-4, z || 1e-4];
  for (let c = 0; c < 3; c++) { for (let r = 0; r < 3; r++) out[at + c * 4 + r] = m[c * 4 + r]! * s[c]!; out[at + c * 4 + 3] = 0; }
  out[at + 12] = m[12]!; out[at + 13] = m[13]!; out[at + 14] = m[14]!; out[at + 15] = 1;
}
/** Colours of pins are those of a screen; light is counted linear. */
export const light = (c: { r: number; g: number; b: number }, to = new THREE.Color()): THREE.Color => to.setRGB(c.r, c.g, c.b, THREE.SRGBColorSpace);
