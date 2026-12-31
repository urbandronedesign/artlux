// THE ENTRY for people: whoever sees them gives a `TrackingSnapshot` for each image, as ArtLux Show knows it (dots in metres, by the name of the area).
// Today that is the simulated floor. A door on the network or a take gives the same, and nothing after it changes: one tracker, the same facts for the piece.
import { MOST_AREAS, MOST_PEOPLE } from '@artlux/ix-contracts';
import type { Ms, PeopleArea, PeopleFacts } from '@artlux/ix-contracts';
import { clusterAndTrack, configureMotion, ingestMotion, newMotionState, newPeopleState, tickMotion } from './track.js';
import type { TrackingSnapshot } from './track.d.ts';

export type { TrackingSnapshot };
/** What a source says for one image. */
export interface Seen {
  /** Null: the source is silent now. An empty area (`blobs: []`) is no silence: it says that nobody is there. */
  snap: TrackingSnapshot | null;
  /** Dots this near count as one person, in metres. 0: each dot is a person. */ near?: number;
  /** From 0 to 1, against trembling. */ smoothing?: number;
  /** Places are told so far ahead, against the delay of the room. */ predictMs?: number;
}
/** Asked once for each image, with the time of the visit. Undefined: there is no source at all. */
export type PeopleSource = (t: Ms) => Seen | undefined;

export const HOW = { near: 0.8, smoothing: 0.6, predictMs: 50 } as const;
/** So long after its last word a source counts as silent. Until then the last word stands. */
const SILENT_MS = 1200;
/** Somebody is a person after two images and a tenth of a second: soon enough for a step, too long for a flicker. */
const SURE = { hits: 2, ms: 100 };

/** Dots become people. One for each running piece, and only one caller, once for each image. */
export function createSeeing() {
  const tracker = newPeopleState(), motion = newMotionState(); let facts: PeopleFacts = {}, key = '', heardAt = -Infinity, last = -Infinity;
  const r = (v: number, by: number) => Math.round(v * by) / by + 0;
  return {
    /** The same object as long as nothing changes. Empty: there is no source. */
    step(t: Ms, seen: Seen | undefined): PeopleFacts {
      if (!seen) { if (key) { facts = {}; key = ''; } return facts; }
      if (t === last) return facts;
      last = t; let areas: Record<string, PeopleArea>;
      if (!seen.snap) {
        if (t - heardAt < SILENT_MS) return facts;
        areas = Object.fromEntries(Object.entries(facts).map(([name, a]) => [name, { ...a, heard: false, people: [] }]));
      } else {
        heardAt = t;
        // A sender tells the size of an area on its own. Until then nobody can say where a dot is.
        const l = clusterAndTrack(tracker, { surfaces: seen.snap.surfaces.filter(s => s.scaleX > 0 && s.scaleY > 0).slice(0, MOST_AREAS) }, seen.near ?? HOW.near, t, SURE).surfaces;
        configureMotion(motion, { smoothing: seen.smoothing ?? HOW.smoothing, predictMs: seen.predictMs ?? HOW.predictMs }); ingestMotion(motion, l.flatMap(s => s.blobs.map(blob => ({ surface: s.surface, blob }))), t);
        const soft = new Map(tickMotion(motion, t).map(m => [m.id, m]));
        areas = Object.fromEntries(l.map(({ surface, scaleX: W, scaleY: H, blobs }) => [surface, { width: W, height: H, heard: true, people: blobs.slice(0, MOST_PEOPLE).map(b => {
          const m = soft.get(b.id)!, speed = Math.hypot(m.vu * W, m.vv * H);
          return { id: b.id, x: r((m.u - 0.5) * W, 1000), y: r((0.5 - m.v) * H, 1000), speed: speed < 0.1 ? 0 : r(speed, 100), direction: b.headingValid ? Math.round((450 - b.heading! * 180 / Math.PI) % 360) % 360 : 0 };
        }) }]));
      }
      const now = JSON.stringify(areas); if (now !== key) { key = now; facts = areas; }
      return facts;
    },
  };
}
