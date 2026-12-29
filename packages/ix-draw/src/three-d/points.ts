// Points on things, and things on points: *Scatter* and *CopyToPoints*. What goes on the wire between them is `Points`: places that only the page
// knows, because only here a model is loaded. The counting itself is in scatter.ts.
import * as THREE from 'three';
import { isRef, MAX_COPIES, MAX_POINTS, type Point, type Value } from '@artlux/ix-contracts';
import type { Ctx, Maker, Texture } from '../api.ts';
import { num, tint } from '../core/copies.ts';
import { isObject, light, one, placed, stamp, times, type Copies, type Entity, type Group, type Part3, type Particles, type Shape } from './entity.ts';
import { placesOf, seatsNow, seatsOf, type Crowd, type Move, type Seats } from './crowd.ts';
import { MOST_KINDS, type Swarm } from './particles.ts';
import { atRest, cornerOf } from './rest.ts';
import { begin, next, Scatter, type Batch, type Form } from './scatter.ts';
import { ROW, rowOf } from './swim.ts';

/** Never changed after it was given: other points are another object, so whoever holds it is told. */
export interface Points { is: 'points'; count: number; /** 16 numbers for each: y stands on the surface. */ m: Float32Array; ids: Uint32Array; /** Red, green, blue of each, as light. */ tint: Float32Array | null; /** On what they are, for who looks at the wire. */ on: Entity[];
  /** As they were laid: what the graphics card keeps. Since then all went together to `over`, and each moves by itself. `m` is counted only when somebody asks for it. */ base?: Float32Array; over?: Float32Array | null; moves?: readonly Move[];
  /** Of a Flock: how each swims, four numbers (swim.ts): kind and wave, swing, bend, length. x of its place goes to the head. */ swim?: Float32Array | null;
  /** Particles: only the card knows where they are. `m` is empty; for so many things there are so many rows of places. */ live?: Swarm }
class Placed implements Points {
  readonly is = 'points'; readonly count: number; readonly base: Float32Array; readonly ids: Uint32Array; readonly tint: Float32Array | null; readonly on: Entity[]; readonly over: Float32Array | null; readonly moves: readonly Move[]; readonly swim: Float32Array | null; readonly live?: Swarm; private now: Float32Array | null = null;
  constructor(count: number, base: Float32Array, ids: Uint32Array, tint: Float32Array | null, on: Entity[], over: Float32Array | null = null, moves: readonly Move[] = [], swim: Float32Array | null = null, live?: Swarm) { this.live = live; this.count = count; this.base = base; this.ids = ids; this.tint = tint; this.on = on; this.over = over; this.moves = moves; this.swim = swim; }
  get m(): Float32Array { return this.live ? this.base : this.now ??= this.over || this.moves.length ? seatsNow(asLaid(this), this.over, this.moves) : this.base; }
}
const laid = new WeakMap<Float32Array, Seats>(), asLaid = (p: Placed): Seats => { let x = laid.get(p.base); if (!x || x.count !== p.count) laid.set(p.base, x = seatsOf(p.base, p.ids, null, 0, null, p.count)); return x; };
/** The same points with one more movement. */
export const moving = (p: Points, m: Move): Points => new Placed(p.count, p.base ?? p.m, p.ids, p.tint, p.on, p.over ?? null, [...p.moves ?? [], m], p.swim ?? null, p.live);
/** Those of a Flock: laid anew in each image. */
export const flying = (count: number, m: Float32Array, ids: Uint32Array, tint: Float32Array | null, swim: Float32Array | null): Points => new Placed(count, m, ids, tint, [], null, [], swim);
/** The particles of a node, as they are now. */
export const living = (s: Swarm): Points => ({ is: 'points', get count() { return s.count; }, m: new Float32Array(0), base: new Float32Array(0), ids: new Uint32Array(0), tint: null, on: [], live: s });
const NONE: Points = new Placed(0, new Float32Array(0), new Uint32Array(0), null, []);
/** So many things in one node are still quick to count. More are cut, and that is said. */
const MOST_THINGS = 300_000;

// ── A thing as surfaces ──
const forms = new WeakMap<THREE.BufferGeometry, Form>(), rests = new WeakMap<THREE.Mesh, Form>();
/** Its numbers as they lie there; packed ones are unpacked, once. */
function plain(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined, size: number): ArrayLike<number> | null {
  if (!a) return null;
  if (!(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && !a.normalized && a.itemSize === size) return a.array;
  const out = new Float32Array(a.count * size); for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
  return out;
}
function formOf(g: THREE.BufferGeometry, down: boolean): Form | null {
  const p = g.attributes.position; if (!p) return null;
  const all = g.index?.count ?? p.count, start = Math.min(all, g.drawRange.start), count = Math.max(0, Math.min(all - start, g.drawRange.count)); let f = forms.get(g);
  if (!f || f.start !== start || f.count !== count || !!f.down !== down) forms.set(g, f = { p: f?.p ?? plain(p, 3)!, n: f?.n ?? plain(g.attributes.normal, 3), uv: f?.uv ?? plain(g.attributes.uv, 2), index: g.index?.array ?? null, start, count, ...(down && { down }) });
  return f;
}
function restForm(rest: THREE.Mesh, g: THREE.BufferGeometry, down: boolean): Form | null {
  let f = rests.get(rest); if (!f) { const of = formOf(g, down); if (!of) return null; rests.set(rest, f = { ...of, p: atRest(rest), n: null }); }
  return f;
}
/** Every surface below these things, each with all its places. */
function surfaces(all: Entity[]): Batch[] {
  const out: Batch[] = [], put = (form: Form | null, m: Float32Array, count: number, over: Carried | null, now?: Batch['now']) => {
    if (!form || !count || over && !over.count) return;
    let all = m; if (over) { all = new Float32Array(count * over.count * 16); for (let a = 0; a < over.count; a++) for (let b = 0; b < count; b++) times(all, (a * count + b) * 16, over.m, a * 16, m, b * 16); }
    out.push({ form, m: all, count: count * (over?.count ?? 1), ...(now && { now }) });
  };
  const carry = (over: Carried | null, m: Float32Array, count: number): Carried => { if (!over) return { m, count }; const all = new Float32Array(over.count * count * 16); for (let a = 0; a < over.count; a++) for (let b = 0; b < count; b++) times(all, (a * count + b) * 16, over.m, a * 16, m, b * 16); return { m: all, count: over.count * count }; };
  const walk = (e: Entity, over: Carried | null, deep: number): void => {
    if (deep > 40) return;
    if (isObject(e)) { e.updateMatrixWorld(true); const back = e.matrixWorld.clone().invert().premultiply(e.matrix); e.traverse(o => { const x = o as THREE.Mesh; if (x.isMesh && x.visible) put(formOf(x.geometry, false), new Float32Array(new THREE.Matrix4().multiplyMatrices(back, x.matrixWorld).elements), 1, over); }); return; }
    if (e.is === 'shape') for (const p of e.parts) { if (p.surface.none || p.walks) continue; if (p.rest) put(restForm(p.rest, p.geometry, !!p.down), p.m, p.count, over, cornerOf(p.skin ?? p.forms!)); else put(formOf(p.geometry, !!p.down), p.m, p.count, over); }
    else if (e.is === 'touch') for (const k of e.kids) walk(k, over, deep + 1);
    else if (e.is === 'group') { const to = e.m ? carry(over, e.m, e.count) : over; for (const k of e.kids) walk(k, to, deep + 1); }
    else if (e.is === 'copies') for (const s of e.sets) { if (s.crowd?.seats.live) continue; const to = carry(over, s.m, s.count); for (const k of s.kids) walk(k, to, deep + 1); }
  };
  for (const e of all) walk(e, null, 0);
  return out;
}
interface Carried { m: Float32Array; count: number }
const walks = (e: Entity): boolean => !isObject(e) && e.is === 'shape' && e.parts.some(p => p.walks);
const lights = (e: Entity): boolean => !isObject(e) && ['lamps', 'fill', 'sky', 'mist', 'particles'].includes(e.is);

// ── How bright a picture is, as numbers ──
const SEEN = 256;
class Bright { private of: Texture | null = null; private version = -1; private px = new Uint8Array(0); private w = 0; private h = 0;
  /** True: it is another picture now. */
  look(ctx: Ctx, p: Texture | null): boolean {
    if (p === this.of && (!p || p.version !== undefined && p.version === this.version)) return false;
    this.of = p; this.version = p?.version ?? -1; if (!p) return true;
    const k = Math.min(1, SEEN / Math.max(p.width, p.height)), w = this.w = Math.max(1, Math.round(p.width * k)), h = this.h = Math.max(1, Math.round(p.height * k)), t = ctx.step(w, h), px = new Uint8Array(w * h * 4);
    ctx.copy(p.texture, t); ctx.renderer.readRenderTargetPixels(t, 0, 0, w, h, px);
    const same = px.length === this.px.length && px.every((v, i) => v === this.px[i]); this.px = px; return !same;
  }
  readonly at = (u: number, v: number): number => { const x = Math.min(this.w - 1, Math.floor((u - Math.floor(u)) * this.w)), y = Math.min(this.h - 1, Math.floor((v - Math.floor(v)) * this.h)), o = (y * this.w + x) * 4; return (this.px[o]! * 0.2126 + this.px[o + 1]! * 0.7152 + this.px[o + 2]! * 0.0722) / 255; };
}

interface Scattered { points: Points; row: Scatter; bright: Bright; /** What the points were made of, and where that was in the last image. */ of: { batches: Batch[]; m: Float32Array[]; seen: Float32Array[]; rest: unknown[] } | null; said: string | null }
export const scatter: Maker<Scattered> = {
  // The things below are changed in their place. It copies their places: so it looks again each time that one of them changed.
  use: 'artlux/scatter@1', copies: true, offToo: true, make: () => ({ points: NONE, row: new Scatter(), bright: new Bright(), of: null, said: null }), gives: s => s.points,
  update(ctx, s, i) {
    const off = i.Enabled === false, all = off ? [] : ctx.all<Entity>(i.Entities), batches = surfaces(all), many = Math.min(MAX_POINTS, Math.max(0, Math.round(num(i.Count, 0, 100)))), seed = num(i.Seed, 0, 0), apart = Math.max(0, num(i.Distance, 0, 0)), slope = Math.min(180, Math.max(0, num(i.Slope, 0, 180)));
    const picture = i.Density == null || off ? null : ctx.picture(i.Density), hidden = i.Density != null && !picture, other = s.bright.look(ctx, picture), rest = [many, seed, apart, slope, !!picture, hidden, i.Size, i.Colour, all.length, ...all];
    const alike = !other && s.of && s.of.rest.length === rest.length && s.of.rest.every((x, k) => x === rest[k]) && s.of.batches.length === batches.length && batches.every((b, k) => { const o = s.of!.batches[k]!; return !b.now && !o.now && b.form === o.form && b.m.length === s.of!.m[k]!.length; });
    const same = alike && batches.every((b, k) => { const m = s.of!.seen[k]!; for (let j = 0; j < m.length; j++) if (b.m[j] !== m[j]) return false; return true; }), went = alike && !same ? together(s.of!.m, batches, slope < 180) : null;
    if (went) { const p = s.points; if (p.count) s.points = new Placed(p.count, p.base!, p.ids, p.tint, p.on, went); s.of!.seen = batches.map(b => b.m); }
    else if (!same) {
      s.row.on(batches, seed, apart);
      const g = hidden ? { count: 0, m: NONE.m, ids: NONE.ids, full: false } : s.row.give(many, slope, picture ? s.bright.at : null), sizes = i.Size === undefined || i.Size === 1 ? null : i.Size, none = [i.Size, i.Colour].some(v => Array.isArray(v) && !v.length);
      // Lists go by the number of a point, not by its place in the row: so nobody changes its colour when another one is hidden.
      if (sizes !== null) for (let k = 0; k < g.count; k++) { const f = Math.max(0, num(sizes, g.ids[k]!, 1)) || 1e-4; for (let j = 0; j < 12; j++) g.m[k * 16 + j]! *= f; }
      s.points = none || !g.count ? new Placed(0, NONE.m, NONE.ids, null, all) : new Placed(g.count, g.m, g.ids, tints(i.Colour, g.ids), all);
      const m = batches.map(b => b.m); s.of = { batches, m, seen: m, rest };
      s.said = none || hidden || off || g.count >= many ? null : !all.length ? null : all.some(e => !isObject(e) && e.is === 'world') ? 'A World has no end, so no points are thrown on it. Give places (RandomSpread) to a WorldPoint, and its Transform to CopyToPoints.' : all.every(walks) ? 'An SDFThing is a formula and no mesh, so no points are laid on it. A Scatter takes shapes of the shelf 3D and models.' : all.every(lights) ? 'A light has no surface: wire a shape, a model or a Group to Entities.' : !batches.length || !g.full ? null
        : g.count === 0 ? 'No surface is left for a point: Slope or Density hides all of it.' : apart > 0 ? null /* To fill a surface until nothing fits is how one uses Distance: Found says how many. */ : `Only ${g.count} of ${many} points were found: Slope or Density leaves very little of the surface.`;
    }
    if (s.said) ctx.problem(s.said);
    const p = s.points; ctx.out('Found', p.count);
    // The point with this number, or the next one that is there; after the last it begins again.
    let k = 0; if (p.count) { const last = p.ids[p.count - 1]! + 1, want = ((Math.floor(num(i.Index, 0, 0)) % last) + last) % last; let a = 0, b = p.count - 1; while (a < b) { const m = a + b >> 1; if (p.ids[m]! >= want) b = m; else a = m + 1; } k = a * 16; }
    const a = p.base!, g = p.over; for (const [j, name] of ['X', 'Y', 'Z'].entries()) ctx.out(name, p.count ? Math.round((g ? g[j]! * a[k + 12]! + g[4 + j]! * a[k + 13]! + g[8 + j]! * a[k + 14]! + g[12 + j]! : a[k + 12 + j]!) * 1000) / 1000 + 0 : 0);
  },
};
/** All surfaces went the same way, without a change of size: then nobody lays points again, the way is told. `level`: and nothing tilted, because Slope would hide others. */
function together(from: Float32Array[], to: Batch[], level: boolean): Float32Array | null {
  const a = from[0], b = to[0]?.m; if (!a || !b) return null;
  const back = new THREE.Matrix4().fromArray(a); if (!(Math.abs(back.determinant()) > 1e-9)) return null; const d = new THREE.Matrix4().fromArray(b).multiply(back.invert()).elements;
  for (let c = 0; c < 3; c++) for (let e = c; e < 3; e++) if (!(Math.abs(d[c * 4]! * d[e * 4]! + d[c * 4 + 1]! * d[e * 4 + 1]! + d[c * 4 + 2]! * d[e * 4 + 2]! - +(c === e)) < 1e-4)) return null;
  if (d[0]! * (d[5]! * d[10]! - d[6]! * d[9]!) - d[1]! * (d[4]! * d[10]! - d[6]! * d[8]!) + d[2]! * (d[4]! * d[9]! - d[5]! * d[8]!) < 0 || level && !(Math.abs(d[1]!) + Math.abs(d[9]!) + Math.abs(d[5]! - 1) < 1e-5)) return null;
  const out = new Float32Array(d); out[3] = out[7] = out[11] = 0; out[15] = 1;
  if (!to.every((x, j) => { const m = from[j]!; for (let o = 0; o < m.length; o += 16) for (let c = 0; c < 16; c += 4) { const w = c === 12 ? 1 : 0, size = 1 + Math.abs(m[o + c]!) + Math.abs(m[o + c + 1]!) + Math.abs(m[o + c + 2]!) + (w ? Math.abs(x.m[o + 12]!) + Math.abs(x.m[o + 13]!) + Math.abs(x.m[o + 14]!) : 0); for (let r = 0; r < 3; r++) if (!(Math.abs(out[r]! * m[o + c]! + out[4 + r]! * m[o + c + 1]! + out[8 + r]! * m[o + c + 2]! + out[12 + r]! * w - x.m[o + c + r]!) <= 1e-4 * size)) return false; } return true; })) return null;
  return out;
}
const WHITE = { r: 1, g: 1, b: 1 };
/** A colour for each point; null: all are white, so nothing is tinted. */
function tints(v: Value | undefined, ids: Uint32Array): Float32Array | null {
  const list = Array.isArray(v) ? v.map((_, k) => light(tint(v, k, WHITE), new THREE.Color())) : [light(tint(v, 0, WHITE), new THREE.Color())]; if (list.every(c => c.r === 1 && c.g === 1 && c.b === 1)) return null;
  const out = new Float32Array(ids.length * 3); ids.forEach((id, k) => { const c = list[id % list.length]!; out[k * 3] = c.r; out[k * 3 + 1] = c.g; out[k * 3 + 2] = c.b; }); return out;
}

// ── Points from whatever is on the wire ──
const ONLY = (who: string): string => `${who} cannot be the Points of a ParticleSystem: only the graphics card knows where these are. Wire them to CopyToPoints.`;
export const given = (ctx: Ctx, v: Value | undefined): Points | null => { const x = ctx.get<Points | Particles>(v); return x?.is === 'particles' ? x.points : x; };
/** For who must know where each of them is. */
export const known = (ctx: Ctx, v: Value | undefined, who: string): Points | null => { const p = given(ctx, v); if (p?.live) { ctx.problem(ONLY(who)); return null; } return p; };
/** *LookUp* gives a place without a size for a name that nobody has: what stands there is not seen, and nobody goes there. */
export const found = (m: ArrayLike<number>, k = 0): boolean => { for (let j = k * 16; j < k * 16 + 11; j++) if (Math.abs(m[j]!) > 1e-9) return true; return false; };
const laidLists = new WeakMap<object, Points>(), lists = new WeakMap<Points, Value[]>();
export const isPoints = (v: unknown): v is Points => typeof v === 'object' && v !== null && (v as Points).is === 'points';
const spot = (v: unknown): Point | null => { const p = v as Point | null; return typeof p === 'object' && p !== null && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null; };
/** Those of a Scatter, a list of Transforms, or flat places as *GridSpread* gives them: these lie on the ground, as on the table. Null: nothing is wired. */
export function pointsOf(ctx: Ctx, v: Value | undefined): Points | null {
  if (v == null) return null;
  if (isRef(v) || isPoints(v)) { const p = isRef(v) ? given(ctx, v) : v as unknown as Points; return isPoints(p) ? p : NONE; }
  const all = Array.isArray(v) ? v : [v], old = laidLists.get(all); if (old) return old;
  const held = all.some(x => isRef(x) || isPoints(x)), parts = held ? all.flatMap(x => pointsOf(ctx, x) ?? []) : null, m = new Float32Array(Math.min(MAX_COPIES, all.length) * 16); let n = 0;
  if (parts?.length === 1) return parts[0]!; if (parts?.some(p => p.live)) ctx.problem(ONLY('Together with others they')); if (parts) return joined(parts.filter(p => !p.live));
  for (const x of all) { if (n * 16 >= m.length) break; const t = placed(x, 0), p = t ? null : spot(x); if (t) m.set(t, n * 16); else { m.set(ONE, n * 16); if (p) { m[n * 16 + 12] = p.x; m[n * 16 + 14] = p.y; } } n++; }
  const p: Points = new Placed(n, m, Uint32Array.from({ length: n }, (_, k) => k), null, []);
  if (Array.isArray(v)) laidLists.set(v, p);
  return p;
}
/** Several one after the other: their numbers go on. */
function joined(all: Points[]): Points {
  if (all.length === 1) return all[0]!;
  const count = Math.min(MAX_POINTS, all.reduce((n, p) => n + p.count, 0)), m = new Float32Array(count * 16), ids = new Uint32Array(count), color = all.some(p => p.tint) ? new Float32Array(count * 3).fill(1) : null, swim = all.some(p => p.swim) ? new Float32Array(count * 4) : null; let n = 0, from = 0;
  for (const p of all) { const some = Math.min(p.count, count - n); m.set(p.m.subarray(0, some * 16), n * 16); for (let k = 0; k < some; k++) ids[n + k] = from + p.ids[k]!; if (color && p.tint) color.set(p.tint.subarray(0, some * 3), n * 3); if (swim && p.swim) swim.set(p.swim.subarray(0, some * 4), n * 4); n += some; from += p.count ? p.ids[p.count - 1]! + 1 : 0; }
  return new Placed(count, m, ids, color, all.flatMap(p => p.on), null, [], swim);
}
const ONE = one();
/** So that points may go where a list of Transforms goes: every node of the shelf 3D gets a list. */
export function withPoints<S>(m: Maker<S>): Maker<S> {
  const some = (v: Value | undefined): boolean => isRef(v) || isPoints(v) || Array.isArray(v) && (isRef(v[0]) || isPoints(v[0]));
  return { ...m, update: (ctx, s, i) => { if (!some(i.Transform)) return m.update(ctx, s, i); let p = pointsOf(ctx, i.Transform) ?? NONE; if (p.live) { ctx.problem(ONLY('Transform')); p = NONE; } let l = lists.get(p); if (p.count > MAX_COPIES) ctx.problem(`Only the first ${MAX_COPIES} of ${p.count} points are used here. CopyToPoints takes all of them.`); if (!l) { l = Array.from({ length: Math.min(MAX_COPIES, p.count) }, (_, k) => ({ kind: 'transform' as const, m: Array.from(p.m.subarray(k * 16, k * 16 + 16)) })); lists.set(p, l); } m.update(ctx, s, { ...i, Transform: l }); } };
}

// ── A thing on each point ──
const feet = new WeakMap<Part3['geometry'], { key: string; y: number }>();
/** How far the lowest corner lies below the middle of a shape, as it is turned and sized. A model, a Group and several copies stand as they were made: their ground is at 0. */
function foot(e: Entity): number {
  if (isObject(e) || e.is !== 'shape' || !e.middle || e.copies !== 1) return 0;
  let low = Infinity;
  for (const p of e.parts) {
    const { m } = p, key = `${m[1]} ${m[5]} ${m[9]}`; let f = feet.get(p.geometry);
    if (f?.key !== key) { const q = p.geometry.attributes.position!; let y = Infinity; for (let k = 0; k < q.count; k++) y = Math.min(y, m[1]! * q.getX(k) + m[5]! * q.getY(k) + m[9]! * q.getZ(k)); feet.set(p.geometry, f = { key, y }); }
    low = Math.min(low, f!.y);
  }
  return Number.isFinite(low) ? low : 0;
}
/** How many matrices one copy of it needs. */
function weight(e: Entity, deep = 0): number { if (deep > 40 || isObject(e)) return 1; switch (e.is) { case 'shape': return e.parts.reduce((n, p) => n + p.count, 0); case 'group': return (e.m ? e.count : 1) * e.kids.reduce((n, k) => n + weight(k, deep + 1), 0); case 'touch': return e.kids.reduce((n, k) => n + weight(k, deep + 1), 0); case 'copies': return e.sets.reduce((n, s) => n + s.count * s.kids.reduce((n, k) => n + weight(k, deep + 1), 0), 0); default: return 1; } }

/** Which thing stands on which point, and the points of each. Only other points, another seed or another number of things change it. */
interface Shared { base: Float32Array; ids: Uint32Array; tint: Float32Array | null; seed: number; turned: boolean; many: number; count: number; seats: Seats[]; /** Of each set: its points; null: all of them. */ which: Uint32Array[] | null }
interface Lists { of: unknown[]; seats: Seats; own: Float32Array; most: number; far: number }
interface Copier { e: Copies; whole: Group; out: Entity; shared: Shared | null; lists: (Lists | undefined)[] }
function share(old: Shared | null, p: Points, count: number, many: number, seed: number, turned: boolean): Shared {
  const base = p.base ?? p.m; if (old && old.base === base && old.ids === p.ids && old.tint === p.tint && old.seed === seed && old.turned === turned && old.many === many && old.count === count) return old;
  let which: Uint32Array[] | null = null;
  if (many > 1) { const of = new Uint16Array(count), n = new Uint32Array(many); for (let k = 0; k < count; k++) { const id = p.ids[k]!; begin(seed + 0x5bd1, id); const w = turned ? id % many : Math.floor(next() * many); of[k] = w; n[w]!++; } which = Array.from(n, c => new Uint32Array(c)); n.fill(0); for (let k = 0; k < count; k++) { const w = of[k]!; which[w]![n[w]!++] = k; } }
  return { base, ids: p.ids, tint: p.tint, seed, turned, many, count, which, seats: Array.from({ length: many }, (_, w) => seatsOf(base, p.ids, p.tint, seed, which?.[w] ?? null, count)) };
}
/** Lists on Size, Turn and Offset, by the number of the point. */
function listed(old: Lists | undefined, seats: Seats, size: Value | undefined, turn: Value | undefined, offset: Value | undefined): Lists {
  const of = [size, turn, offset]; if (old && old.seats === seats && old.of.every((x, k) => x === of[k])) return old;
  const own = new Float32Array(seats.count * 3); let most = 0, far = 0; for (let k = 0; k < seats.count; k++) { const id = seats.ids[k]!, a = Math.max(0, num(size, id, 1)), b = num(offset, id, 0); own[k * 3] = a; own[k * 3 + 1] = num(turn, id, 0) * Math.PI / 180; own[k * 3 + 2] = b; most = Math.max(most, a); far = Math.max(far, Math.abs(b)); }
  return { of, seats, own, most, far };
}
export const copyToPoints: Maker<Copier> = {
  use: 'artlux/copy-to-points@1', copies: true, gives: s => s.out,
  make: () => { const e: Copies = { is: 'copies', stamp: stamp(), sets: [], size: 0 }; return { e, whole: { is: 'group', stamp: stamp(), kids: [e], m: null, count: 1 }, out: e, shared: null, lists: [] }; },
  update(ctx, s, i) {
    const all = ctx.all<Entity>(i.Entities), p = pointsOf(ctx, i.Points) ?? CENTRE, seed = num(i.Seed, 0, 0), turned = i.Choose === 'In turn', upright = i.Upright === true, stands = i['On Foot'] !== false, pins = ['Size', 'Turn', 'Offset'];
    const vary = Math.min(1, Math.max(0, num(i['Random Size'], 0, 0))), spin = Math.min(1, Math.max(0, num(i['Random Turn'], 0, 0))), empty = pins.some(k => Array.isArray(i[k]) && !(i[k] as Value[]).length), wired = pins.some(k => Array.isArray(i[k]));
    const heavy = Math.max(1, ...all.map(e => weight(e))), have = p.live?.count ?? p.count, count = empty || !all.length ? 0 : Math.min(have, Math.floor(MOST_THINGS / heavy)); if (count < have && count) ctx.problem(`These things have ${heavy} parts each: only the first ${count} of ${have} points get one.`);
    if (p.live && all.length > MOST_KINDS) ctx.problem(`Particles can be ${MOST_KINDS} different things: the others are left out.`);
    const shared = p.live ? count ? { seats: p.live.seats(all.length).map((x, _, l) => count < have ? { ...x, count: Math.ceil(count / l.length) } : x), which: null } : null : s.shared = count ? share(s.shared, p, count, all.length, seed, turned) : null, size = Math.max(0, num(i.Size, 0, 1)), offset = num(i.Offset, 0, 0);
    // Who places them, the card or the processor, is decided where they are drawn (stage.ts): `m` is there for the processor, and counted only when it is asked for.
    s.e.sets = !shared ? [] : shared.seats.flatMap((seats, w) => {
      if (!seats.count) return []; const l = wired ? s.lists[w] = listed(s.lists[w], seats, i.Size, i.Turn, i.Offset) : null; let m: Float32Array | null = null;
      const crowd: Crowd = { seats, over: p.over ?? null, own: l?.own ?? null, size, turn: num(i.Turn, 0, 0) * Math.PI / 180, offset, most: l?.most ?? size, far: l?.far ?? offset, vary, spin, upright, lift: stands ? -foot(all[w]!) : 0, moves: p.moves ? [...p.moves] : [] };
      let swim: Float32Array | null = null; if (p.swim) { const at = p.over || p.moves?.length ? seatsNow(seats, p.over ?? null, p.moves ?? []) : seats.a, of = shared.which?.[w]; swim = new Float32Array(seats.count * ROW); for (let k = 0; k < seats.count; k++) rowOf(swim, k * ROW, at, k * 16, p.swim, (of ? of[k]! : k) * 4); }
      return [{ kids: [all[w]!], count: seats.count, ids: seats.ids, tint: seats.tint, crowd, ...(swim && { swim }), get m() { return m ??= seats.live ? new Float32Array(0) : placesOf(crowd); } }];
    });
    s.e.size = !count ? 0 : p.live ? count : p.ids[count - 1]! + 1; s.e.stamp = stamp(); ctx.copies(count);
    // Moved as a whole, or several times.
    const t = i.Transform, many = Array.isArray(t) ? Math.min(MAX_COPIES, t.length, Math.max(1, Math.floor(MOST_THINGS / Math.max(1, count * heavy)))) : 1;
    if (Array.isArray(t) || placed(t, 0)) { const w = s.whole; w.m = new Float32Array(many * 16); w.count = many; for (let k = 0; k < many; k++) w.m.set(placed(t, k) ?? ONE, k * 16); w.stamp = stamp(); s.out = w; if (Array.isArray(t) && many < t.length) ctx.problem(`Only the first ${many} of ${t.length} copies of all this are drawn.`); } else s.out = s.e;
  },
};
const CENTRE: Points = new Placed(1, ONE, new Uint32Array(1), null, []);

// ── Seen alone, on a wire ──
/** A small pin at each point: where it is, and which way is out. The thing that carries them stands there too. */
export function pins(p: Points, disc: Omit<Part3, 'm' | 'count'>, stick: Omit<Part3, 'm' | 'count'>): Entity[] {
  const n = Math.min(MAX_COPIES, p.count); if (!n) return p.on;
  const box = new THREE.Box3(), V = new THREE.Vector3(); for (let k = 0; k < n; k++) box.expandByPoint(V.fromArray(p.m, k * 16 + 12));
  // As large as the room between them allows, so that a thousand are still single points.
  const wide = box.getSize(V).length() || 100, r = Math.max(wide / 160, Math.min(wide / 45, wide / 4 / Math.sqrt(n))), at = (x: number, y: number, z: number) => { const m = one(); m[0] = x; m[5] = y; m[10] = z; return m; };
  const mark: Shape = { is: 'shape', stamp: stamp(), copies: 1, shadow: false, parts: [{ ...disc, m: at(r, r, r), count: 1 }, { ...stick, m: at(r * 0.3, r * 5, r * 0.3), count: 1 }] };
  const m = p.m.slice(0, n * 16); for (let k = 0; k < n * 16; k += 4) if (k % 16 !== 12) { const l = Math.hypot(m[k]!, m[k + 1]!, m[k + 2]!) || 1; m[k]! /= l; m[k + 1]! /= l; m[k + 2]! /= l; }
  return [...p.on, { is: 'copies', stamp: stamp(), size: 0, sets: [{ kids: [mark], m, count: n, ids: p.ids.subarray(0, n), tint: p.tint }] }];
}
