// Fingers on the scene: who has each one, and what is a tap. Pure: the host says what lies under a finger.
import { HAND } from '@artlux/ix-contracts';
import type { Ms, Point, TableEvent } from '@artlux/ix-contracts';

export type FingerEvent = Extract<TableEvent, { kind: 'finger' }>;
interface Finger<T> { on: T | null; down: Point; at: Point; since: Ms; far: boolean }
export type Touched<T> = { kind: 'down' | 'move' | 'up' | 'cancel' | 'tap'; id: number; at: Point; on: T };

/** `T`: what was touched. It keeps the finger until it lifts, wherever the finger goes. */
export class Fingers<T> {
  private readonly held = new Map<number, Finger<T>>();

  /** `mm`: how many units of `at` are one millimetre of the hand. What a tap is stands in ix-contracts, for all. */
  event(e: FingerEvent, t: Ms, find: (at: Point) => T | null, mm = 1): Touched<T>[] {
    const out: Touched<T>[] = [], f = this.held.get(e.id), say = (kind: Touched<T>['kind'], on: T | null, at = e.at) => { if (on !== null) out.push({ kind, id: e.id, at, on }); };
    if (e.phase === 'down') {
      if (f) say('cancel', f.on, f.at); // Its end was lost on the way: every down has one.
      const on = find(e.at);
      this.held.set(e.id, { on, down: e.at, at: e.at, since: t, far: false });
      say('down', on);
      return out;
    }
    if (!f) return out;
    f.at = e.at;
    // A finger that went away and came back drew something: that is no tap.
    if (Math.hypot(e.at.x - f.down.x, e.at.y - f.down.y) > HAND.tap * mm) f.far = true;
    if (e.phase === 'move') { say('move', f.on); return out; }
    this.held.delete(e.id);
    say(e.phase, f.on);
    // What was under the finger when it came DOWN: a thing that moves is not missed.
    if (e.phase === 'up' && !f.far && t - f.since <= HAND.tapMs) say('tap', f.on);
    return out;
  }
  /** What was touched goes away: its fingers are cancelled, and belong to nobody until they lift. */
  drop(gone: (on: T) => boolean): Touched<T>[] {
    const out: Touched<T>[] = [];
    for (const [id, f] of this.held) if (f.on !== null && gone(f.on)) { out.push({ kind: 'cancel', id, at: f.at, on: f.on }); f.on = null; }
    return out;
  }
}
