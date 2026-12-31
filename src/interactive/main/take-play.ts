// A TAKE in the door's process (hears.worker.ts): what is written of one image of the sensor, and a take that stands in its place.
// Pure, with the time given. The files are the main process's (takes.ts).
import { frameAt } from './osc.js';
import type { TakeFrame } from './osc.js';
import type { TrackingSnapshot } from '@artlux/ix-puck';

/** 4 places are a tenth of a millimetre; a sender's 32 bit numbers written whole would take twice the room. */
const short = (v: number) => Math.round(v * 1e4) / 1e4;

/** One image as a take keeps it: the dots before any tracking. `updatedAt` and `heard` in ms from the start of the take, so that playing it gives every dot the same age
 *  and every surface the same last word as they had: a hand that was lifted taps again, one that was lost does not. ArtLux Show reads the file and ignores `heard`.
 *  `ago`: ms since the take began; `clock`: the door's time now. */
export function takeFrame(snap: TrackingSnapshot | null, heard: (surface: string) => number | undefined, ago: number, clock: number): TakeFrame {
  const rel = (t: number) => Math.round(ago - (clock - t));
  return { t: Math.max(0, ago) / 1000, snap: { surfaces: (snap?.surfaces ?? []).map(s => ({ surface: s.surface, scaleX: short(s.scaleX), scaleY: short(s.scaleY), heard: rel(heard(s.surface) ?? clock),
    blobs: s.blobs.map(b => ({ slot: b.slot, id: b.id, tx: short(b.tx), ty: short(b.ty), u: short(b.u), v: short(b.v), updatedAt: rel(b.updatedAt) })) })) } };
}

/** A take that runs over and over. `frames` as takes.ts has checked them: at least one, in order, every number finite. */
export function createPlayer(frames: TakeFrame[], now: number) {
  // Shorter than this it would be all beginnings.
  const length = Math.max(500, frames.at(-1)!.t * 1000);
  const take = { version: 1 as const, id: '', name: '', duration: length / 1000, frames };
  /** At first nothing too: who was there live is not lifted by the take. */
  let base = now, jumped = true, was: unknown = null, is: TrackingSnapshot | null = null, news = 0, last = new Map<string, number>(), said = new Map<string, number | undefined>();
  return {
    /** Jumped to `seconds`: the next look gives nothing, so that nobody is carried over from another moment. */
    seek(seconds: number, now: number) { base = now - Math.min(length, Math.max(0, seconds * 1000)); jumped = true; },
    step(now: number): void {
      // Round again: whoever was there is lost, not lifted.
      if (now - base >= length) { base = now; jumped = true; }
      const s = jumped ? null : frameAt(take, (now - base) / 1000);
      jumped = false;
      if (s === was) return;
      was = s; news++;
      // The same rule for what is a dot as for the live ones (hears.worker.ts), for a take that another program has written.
      const surfaces = (s?.surfaces ?? []).filter(x => x.scaleX > 0 && x.scaleY > 0).map(x => ({ surface: x.surface, scaleX: x.scaleX, scaleY: x.scaleY,
        blobs: x.blobs.filter(b => Math.abs(b.tx) <= x.scaleX * 0.75 && Math.abs(b.ty) <= x.scaleY * 0.75).slice(0, 200).map(b => ({ ...b, updatedAt: base + b.updatedAt })) }));
      // A surface that has spoken since the last image speaks now: after whatever was seen before, as it did live, so a hand that was lifted taps here too.
      last = new Map((s?.surfaces ?? []).map(x => [x.surface, said.get(x.surface) === x.heard && last.get(x.surface) !== undefined ? last.get(x.surface)! : now]));
      said = new Map((s?.surfaces ?? []).map(x => [x.surface, x.heard]));
      is = surfaces.length ? { surfaces } : null;
    },
    /** As the gate of the live sensor: what there is now, what counts up, and when a surface last spoke. */
    get snap() { return is; }, get news() { return news; }, heard: (surface: string) => last.get(surface),
    /** Seconds from the start. */ at: (now: number) => Math.min(length, Math.max(0, now - base)) / 1000,
  };
}
