// How long each node takes, measured only while somebody asks. The package may not read a clock: it is handed in.
import type { Ms, Probe } from '@artlux/ix-contracts';

export interface Timed { /** For one image, in ms: what the node took itself, without the nodes that it asked. */ ms: number; /** How often it was worked out in one image: in a frame, once for each run. */ runs: number }
export interface Collector extends Probe {
  /** Before each image. */
  image(): void;
  /** Means over the last second, by the keys of `evaluate.ts`; the same object until it changes, twice a second. Null: nothing is measured long enough. A node that is not in it was not worked out. */
  read(): ReadonlyMap<string, Timed> | null;
}
/** Half of what is read: so the numbers change twice a second. */
const HALF_MS = 500;
interface Bucket { since: Ms; images: number; sums: Map<string, Timed> }

export function createProbe(now: () => Ms): Collector {
  // For each node that is open: when it began, and what the nodes that it asked took. Kept as long as the collector, so measuring makes nothing new.
  const began: Ms[] = [], inner: Ms[] = [], done: Bucket[] = [];
  let deep = 0, cur: Bucket | null = null, told: ReadonlyMap<string, Timed> | null = null;
  return {
    image() {
      const t = now(); deep = 0;
      if (cur && t - cur.since >= HALF_MS) {
        done.push(cur); if (done.length > 2) done.shift();
        cur = null; told = null;
      }
      cur ??= { since: t, images: 0, sums: new Map() };
      cur.images++;
    },
    enter() { began[deep] = now(); inner[deep] = 0; deep++; },
    leave(key, again) {
      if (!deep) return;
      deep--;
      const took = now() - began[deep]!;
      if (deep) inner[deep - 1]! += took;
      if (!cur) return;
      // Not below zero: a clock of coarse steps can give the parts more than the whole, once.
      const own = took - inner[deep]!, had = cur.sums.get(key);
      if (had) { had.ms += own; if (!again) had.runs++; } else cur.sums.set(key, { ms: own, runs: again ? 0 : 1 });
    },
    read() {
      if (!done.length) return null;
      if (told) return told;
      const all = new Map<string, Timed>(), images = done.reduce((a, b) => a + b.images, 0);
      for (const b of done) for (const [k, x] of b.sums) { const had = all.get(k); if (had) { had.ms += x.ms; had.runs += x.runs; } else all.set(k, { ...x }); }
      for (const x of all.values()) { x.ms = Math.max(0, x.ms / images); x.runs /= images; }
      return (told = all);
    },
  };
}
