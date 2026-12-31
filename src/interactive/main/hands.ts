// HANDS on a wall that a sensor watches: its dots become hands that come once and go once. Pure, with the time given. It runs in the process of the door (hears.worker.ts),
// at its own pace: a window that is busy for a moment gets each coming and going later, and loses none.
// Not the tracker of the people (packages/tracking): that one bridges 0.7 s, so a tap would never end in time.
import type { TrackingSnapshot } from '@artlux/ix-puck';
import type { Hand, HandsAt } from '../preload/hears.ts';

/** Metres: so near to where a hand was, a dot is that hand. Seen twice this far apart in time, ms, it is there. Gone for so long, ms, it has gone: a shorter gap is the sensor's. */
const GATE_M = 0.4, TWICE_MS = 10, GONE_MS = 100;
/** A hand that stays this near to where it came down has not moved: the trembling of a sensor, metres. So a tap is a tap for every node. */
export const HAND_SLACK_M = 0.06;
/** A surface that says nothing for so long has not lifted anybody: it is lost (as ArtLux Show, and the door). */
const SILENT_MS = 1200;
/** For each surface, and moments that wait for a window that does not take them. */
const MOST_HANDS = 32, MOST_MOMENTS = 200;

interface One { n: number; surface: string; /** The dot, soft. */ x: number; y: number; /** Where it came down. */ from: { x: number; y: number; many: number }; moved: boolean; /** When its dot was told first and last, by the door's clock. */ first: number; stamp: number; seen: number; there: boolean }

/** `base`: the first number. Of this process, so that no two processes ever give the same. */
export function createHands(base = Date.now() * 1000) {
  let next = base, all: One[] = [], waiting: (HandsAt & { moveOnly: boolean })[] = [], last = '';
  const add = (hands: Hand[], ups: number[]) => {
    const who = hands.map(h => h.n).sort().join(), moveOnly = !ups.length && who === last, was = waiting.at(-1);
    last = who;
    // Only places have changed since the moment that still waits: the newest places are enough.
    if (moveOnly && was?.moveOnly) was.hands = hands; else waiting.push({ hands, ups, moveOnly });
    if (waiting.length > MOST_MOMENTS) waiting.shift();
  };
  let told = '[]';
  return {
    /** `heard`: when a surface last said something. `snap` null: the sensor is silent. */
    step(now: number, snap: TrackingSnapshot | null, heard: (surface: string) => number | undefined): void {
      const ups: number[] = [];
      if (!snap) all = [];
      else {
        const free = new Set(all);
        for (const s of snap.surfaces) {
          const pairs: { d: number; o: One; i: number }[] = [], used = new Set<number>();
          for (const o of all) if (o.surface === s.surface) s.blobs.forEach((b, i) => { const d = Math.hypot(b.tx - o.x, b.ty - o.y); if (d <= GATE_M) pairs.push({ d, o, i }); });
          for (const { o, i } of pairs.sort((a, b) => a.d - b.d)) {
            if (!free.has(o) || used.has(i)) continue;
            free.delete(o); used.add(i);
            const b = s.blobs[i]!; o.seen = now;
            // Told again is not told anew: the door gives the same dots until the sensor speaks.
            if (b.updatedAt === o.stamp) continue;
            o.stamp = b.updatedAt; o.x += (b.tx - o.x) / 2; o.y += (b.ty - o.y) / 2;
            if (!o.there && b.updatedAt - o.first >= TWICE_MS && all.filter(x => x.there && x.surface === o.surface).length < MOST_HANDS) o.there = true;
            if (o.moved) continue;
            if (Math.hypot(o.x - o.from.x, o.y - o.from.y) > HAND_SLACK_M) o.moved = true;
            else if (o.from.many < 4 && !o.there) { o.from.many++; o.from.x += (b.tx - o.from.x) / o.from.many; o.from.y += (b.ty - o.from.y) / o.from.many; }
          }
          s.blobs.forEach((b, i) => { if (!used.has(i) && all.length < 4 * MOST_HANDS) all.push({ n: next++, surface: s.surface, x: b.tx, y: b.ty, from: { x: b.tx, y: b.ty, many: 1 }, moved: false, first: b.updatedAt, stamp: b.updatedAt, seen: now, there: false }); });
        }
        all = all.filter(o => {
          if (!free.has(o) || now - o.seen < GONE_MS) return true;
          if (!o.there) return false;
          // Lifted only while its surface still speaks: else it is lost, which is no tap.
          if ((heard(o.surface) ?? -Infinity) > o.seen) { ups.push(o.n); return false; }
          return now - o.seen < SILENT_MS;
        });
      }
      const hands = all.filter(o => o.there).map((o): Hand => ({ n: o.n, surface: o.surface, x: round(o.moved ? o.x : o.from.x), y: round(o.moved ? o.y : o.from.y) }));
      const text = JSON.stringify(hands);
      if (text === told && !ups.length) return;
      told = text; add(hands, ups);
    },
    get waits() { return waiting.length > 0; },
    /** All that has happened since the last word, in order. */
    take(): HandsAt[] { const l = waiting.map(({ hands, ups }) => ({ hands, ups })); waiting = []; return l; },
    /** A new window: who is there is told to it as new. */
    again(): void { waiting = []; last = ''; told = ''; },
  };
}
const round = (v: number) => Math.round(v * 1000) / 1000;
