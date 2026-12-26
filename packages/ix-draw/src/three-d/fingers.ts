// The fingers on one Touchable. A tap counts when the finger leaves the thing it came down on, as in 2D, and has not pulled: a pull may turn a camera.
import type { Point } from '@artlux/ix-contracts';
import type { Ctx, Finger } from '../api.ts';

/** Who hears of fingers on what stands below it. `part`: the names of the piece of a model, from the outside in. */
export interface Hears {
  down(finger: number, which: number, at?: Point, part?: readonly string[]): void; move(finger: number, at?: Point): void;
  /** `over`: what is under it now; −1: something else, or it has pulled. `at`: only when it was lifted there. */
  up(finger: number, over: number, at?: Point, part?: readonly string[]): void;
  drop(): void;
  /** Somebody has tapped the same picture, but nothing below it. */ beside?(finger: number, at?: Point): void; /** A finger came down somewhere in the picture. */ begin?(finger: number, at?: Point): void;
}
export class Fingers implements Hears {
  private readonly held = new Map<number, number>();
  private readonly ctx: Ctx;
  /** The finger that At follows (two-d/layer.ts says why): the last one that came down, and after it nobody. */
  private first: number | null = null;
  constructor(ctx: Ctx) { this.ctx = ctx; }
  down(finger: number, which: number, at?: Point): void { this.held.set(finger, which); this.first = finger; this.ctx.out('Which', which); this.ctx.out('Down', true); this.move(finger, at); }
  move(finger: number, at?: Point): void { if (at && finger === this.first) this.ctx.out('At', { x: at.x, y: at.y }); }
  up(finger: number, over: number, at?: Point): void {
    const was = this.held.get(finger);
    if (was === undefined) return;
    this.move(finger, at); if (finger === this.first) this.first = null;
    this.held.delete(finger); this.ctx.out('Down', this.held.size > 0);
    if (over === was) { this.ctx.out('Which', was); this.ctx.emit('Tapped'); }
  }
  drop(): void { if (this.held.size) { this.held.clear(); this.first = null; this.ctx.out('Down', false); } }
}

export interface Hits { holds: { fingers: Hears; which: number; part?: readonly string[] }[] }
/** What a finger came down on, and how far it went. */
export interface Held extends Hits { from?: Point; far: boolean }
/** A finger keeps what it came down on. `slack`: farther than this it pulls, and taps nothing. `all`: those who also want to know of a tap beside them. */
export function finger3(held: Map<number, Held>, kind: Finger, finger: number, at: Point | undefined, find: () => Hits | null, slack: number, all: ReadonlySet<Hears> = new Set()): boolean {
  // Its up was lost: what it held is let go, or it would stay down for ever.
  if (kind === 'down') { for (const x of held.get(finger)?.holds ?? []) x.fingers.up(finger, -1); held.delete(finger); const h = find(); for (const f of all) f.begin?.(finger, at); if (!h && !all.size) return false; held.set(finger, { holds: h?.holds ?? [], far: false, ...(at && { from: { x: at.x, y: at.y } }) }); for (const x of h?.holds ?? []) x.fingers.down(finger, x.which, at, x.part); return true; }
  const h = held.get(finger);
  if (!h) return false;
  if (at && h.from && Math.hypot(at.x - h.from.x, at.y - h.from.y) > slack) h.far = true;
  if (kind === 'move') { for (const x of h.holds) x.fingers.move(finger, at); return true; }
  held.delete(finger);
  const now = kind === 'up' && !h.far ? find() : null;
  for (const x of h.holds) { const o = now?.holds.find(y => y.fingers === x.fingers); x.fingers.up(finger, o?.which ?? -1, kind === 'up' ? at : undefined, o?.part); }
  if (kind === 'up' && !h.far) for (const f of all) if (![...h.holds, ...now?.holds ?? []].some(x => x.fingers === f)) f.beside?.(finger, at);
  return true;
}
