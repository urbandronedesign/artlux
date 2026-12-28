// TouchPlaces: where on a thing of a 3D scene a finger or a puck is, seen by the camera of the picture. The finger is on a flat glass, the thing is somewhere
// behind it: so a line goes from the eye through the finger, and where it meets the thing is the place. All that stands on the thing is looked through:
// a finger in a meadow means the ground, not a blade. The places go to the graph as a list, for MovePoints or for anything that takes a Transform.
import type * as THREE from 'three';
import { PICTURE_UNITS, pictureOf } from '@artlux/ix-contracts';
import type { Point, Value } from '@artlux/ix-contracts';
import type { Ctx, Finger, Maker } from '../api.ts';
import { isObject, stamp, type Entity, type Touchable } from './entity.ts';
import type { Hears } from './fingers.ts';

/** A place on the thing and the way out of it, both as the thing itself counts: a Group around it changes nothing. */
export interface Met { at: THREE.Vector3; out: THREE.Vector3 }
/** From a place of the picture (units, from its middle) or of the table (mm) to the thing. */
export type Cast = (at: Point) => Met | null;
interface One { source: string; id: number; at: Point; met: Met | null }
const MOST = 16, round = (v: number): number => Math.round(v * 100) / 100 + 0;
/** The newest change in it: as long as it is the same, and the camera too, every finger that rests is still on its place. */
const newest = (e: Entity, deep = 0): number => isObject(e) || deep > 40 || e.is === 'sea' ? 0 : e.is === 'group' || e.is === 'touch' ? e.kids.reduce((n, k) => Math.max(n, newest(k, deep + 1)), e.stamp) : e.stamp;

/** It is held as a Touchable is, so that the table finds it; but what it hears comes with a line of sight, not with a thing. */
export class Ground implements Hears {
  readonly ground = true; readonly e: Touchable; fingers = true; points: readonly Point[] = []; /** They are mm of the table, which is so large. */ table: { width: number; height: number } | null = null;
  private all: One[] = []; private wired: (Met | null)[] = []; private seen = new Map<string, string>(); private asked: readonly Point[] = []; private readonly ctx: Ctx;
  constructor(ctx: Ctx) { this.ctx = ctx; this.e = { is: 'touch', stamp: stamp(), kids: [], on: this }; }
  down(): void {} move(): void {} up(): void {} drop(): void {}
  /** True: it came down on the thing. A finger that slides onto it later counts from then on. */
  finger(source: string, kind: Finger, id: number, at: Point | undefined, cast: Cast): boolean {
    const k = this.all.findIndex(o => o.source === source && o.id === id);
    if (kind === 'up' || kind === 'cancel') { if (k >= 0) { this.all.splice(k, 1); this.tell(); } return k >= 0; }
    if (!at || kind === 'move' && k < 0) return false;
    let o = this.all[k]; if (!o) this.all.push(o = { source, id, at, met: null });
    o.at = { x: at.x, y: at.y }; o.met = this.fingers ? cast(o.at) : null; this.tell(); return !!o.met;
  }
  /** Each time that it is drawn: the camera may go while a finger rests. `sign`: where who looks is. `own`: the view of the author, which says nothing about the picture on the table. */
  look(source: string, sign: string, own: boolean, cast: Cast, mm: boolean): void {
    const s = `${sign} ${newest(this.e)} ${this.fingers}`, other = this.seen.get(source) !== s; if (other) this.seen.set(source, s);
    if (other) for (const o of this.all) if (o.source === source) o.met = this.fingers ? cast(o.at) : null;
    if (!own && (other || this.asked !== this.points)) { this.asked = this.points; this.wired = this.points.slice(0, MOST).map(p => cast(this.turned(p, mm))); } else if (!other) return;
    this.tell();
  }
  /** Places of the table for a picture that fills it, and places of a picture for the table. */
  private turned(p: Point, mm: boolean): Point { const t = this.table; if (mm === !!t) return p; const { to, back } = pictureOf(t ?? undefined); return mm ? back(p) : to(p); }
  get held(): boolean { return this.all.length > 0; }
  /** Switched off: nobody is there any more. */
  rest(): void { this.all = []; this.wired = []; this.asked = []; this.seen.clear(); this.tell(); }
  leave(source: string): void { this.seen.delete(source); const n = this.all.length; this.all = this.all.filter(o => o.source !== source); if (n !== this.all.length) this.tell(); }
  tell(): void {
    const all = [...this.all.map(o => o.met), ...this.wired].filter(m => m !== null).slice(0, MOST), first = all[0]?.at;
    this.ctx.out('Places', all.map(m => ({ kind: 'transform', m: standing(m) })) as unknown as Value); this.ctx.out('Count', all.length);
    // They stay where the last one was, as At of Touches does.
    if (first) for (const [k, v] of [['X', first.x], ['Y', first.y], ['Z', first.z]] as const) this.ctx.out(k, round(v));
  }
}
/** Its y goes out of the surface, and its x as far to the right as that allows. */
function standing({ at, out }: Met): number[] {
  const y = [out.x, out.y, out.z], near = Math.abs(y[0]!) > 0.9 ? [0, 0, 1] : [1, 0, 0], d = near[0]! * y[0]! + near[2]! * y[2]!; let x = near.map((v, k) => v - y[k]! * d); const l = Math.hypot(...x); x = x.map(v => v / l);
  if (Math.abs(y[0]!) > 0.9) { const z = x; x = [y[1]! * z[2]! - y[2]! * z[1]!, y[2]! * z[0]! - y[0]! * z[2]!, y[0]! * z[1]! - y[1]! * z[0]!]; }
  const z = [x[1]! * y[2]! - x[2]! * y[1]!, x[2]! * y[0]! - x[0]! * y[2]!, x[0]! * y[1]! - x[1]! * y[0]!], f = (v: number) => Math.round(v * 1e4) / 1e4 + 0;
  return [...x.map(f), 0, ...y.map(f), 0, ...z.map(f), 0, round(at.x), round(at.y), round(at.z), 1];
}
export const touchPlaces: Maker<Ground> = {
  use: 'artlux/touch-places@1', offToo: true, make: ctx => new Ground(ctx), gives: s => s.e, free: s => { s.points = []; },
  update(ctx, s, i) {
    s.e.kids = ctx.all<Entity>(i.Entities); s.e.stamp = stamp(); s.e.on = i.Enabled === false ? null : s; s.fingers = i.Enabled !== false && i.Fingers !== false;
    const l = i.Points, t = i['#table'] as unknown as number[] | undefined; s.points = i.Enabled === false || l == null ? [] : (Array.isArray(l) ? l : [l]).filter(p => typeof p === 'object' && p !== null && Number.isFinite((p as unknown as Point).x) && Number.isFinite((p as unknown as Point).y)) as unknown as Point[];
    s.table = i.Units === PICTURE_UNITS ? null : { width: t?.[0] ?? 1660, height: t?.[1] ?? 934 }; if (i.Enabled === false) s.rest();
  },
};
