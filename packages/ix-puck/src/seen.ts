// THE ENTRY for people: whoever sees them gives a `TrackingSnapshot` for each image, as ArtLux Show knows it (dots in metres, by the name of the area).
// Today that is the simulated floor. A door on the network or a take gives the same, and nothing after it changes: one tracker, the same facts for the piece.
import { inside, motionOf, MOST_AREAS, MOST_PEOPLE } from '@artlux/ix-contracts';
import type { AreaMap, Ms, PeopleArea, PeopleFacts, PersonPose, RoomArea } from '@artlux/ix-contracts';
import { clusterAndTrack, configureMotion, ingestMotion, newMotionState, newPeopleState, tickMotion } from './track.js';
import type { TrackingSnapshot } from './track.d.ts';

export type { TrackingSnapshot };
/** One area of the room, ready to be asked: how its dots count, and where they are in its picture. `map` null: its marks say no place. */
export interface SeenArea extends Pick<RoomArea, 'name' | 'from' | 'join' | 'smooth' | 'ahead' | 'edgeIn' | 'edgeOut'> { /** A wall for hands: what is told of it says so (`PeopleArea.touch`). */ touch?: true; map: Pick<AreaMap, 'to' | 'metres'> | null; /** For the author, while something is heard. */ says?: string }
/** What a source says for one image. */
export interface Seen {
  /** Null: the source is silent now. An empty area (`blobs: []`) is no silence: it says that nobody is there. */
  snap: TrackingSnapshot | null;
  /** Dots this near count as one person, in metres. 0: each dot is a person. */ near?: number;
  /** From 0 to 1, against trembling. */ smoothing?: number;
  /** Places are told so far ahead, against the delay of the room. */ predictMs?: number;
  /** The areas of the room: then people are told by area and in its picture, and each area has its own tracker. A silent source is silent at once. */ areas?: readonly SeenArea[];
  /** With areas, while silent: why, when it is more than silence. */ why?: string;
}
/** Asked once for each image, with the time of the visit. Undefined: there is no source at all. */
export type PeopleSource = (t: Ms) => Seen | undefined;

export const HOW = { near: 0.8, smoothing: 0.6, predictMs: 50 } as const;
/** So long after its last word a source counts as silent. Until then the last word stands. */
const SILENT_MS = 1200;
/** Somebody is a person after two images and a tenth of a second: soon enough for a step, too long for a flicker. */
const SURE = { hits: 2, ms: 100 };

type Surface = TrackingSnapshot['surfaces'][number];
const track = () => ({ tracker: newPeopleState(), motion: newMotionState(), there: new Set<number>(), way: new Map<number, number>() });
const r = (v: number, by: number) => Math.round(v * by) / by + 0;

/** Dots become people. One for each running piece, and only one caller, once for each image. */
export function createSeeing() {
  let facts: PeopleFacts = {}, key = '', heardAt = -Infinity, last = -Infinity;
  /** The next number of a tracker. One row for all of them, so that no two ever give the same. */
  let ids = 1;
  const plain = track(), byArea = new Map<string, ReturnType<typeof track>>();
  /** The dots of these surfaces as people who stay, soft and a little ahead. */
  function people(st: ReturnType<typeof track>, surfaces: Surface[], how: { near: number; smoothing: number; predictMs: number }, t: Ms) {
    st.tracker.nextPersonId = ids;
    const l = clusterAndTrack(st.tracker, { surfaces }, how.near, t, SURE).surfaces; ids = st.tracker.nextPersonId;
    configureMotion(st.motion, { smoothing: how.smoothing, predictMs: how.predictMs }); ingestMotion(st.motion, l.flatMap(s => s.blobs.map(blob => ({ surface: s.surface, blob }))), t);
    const soft = new Map(tickMotion(st.motion, t).map(m => [m.id, m]));
    return l.map(({ surface, scaleX: W, scaleY: H, blobs }) => ({ surface, W, H, l: blobs.map(b => {
      const m = soft.get(b.id)!, speed = Math.hypot(m.vu * W, m.vv * H);
      // From the middle, y UP, as the sender has it.
      return { id: b.id, x: (m.u - 0.5) * W, y: (m.v - 0.5) * H, speed: speed < 0.1 ? 0 : r(speed, 100), heading: b.headingValid ? b.heading! : null };
    }) }));
  }
  function inArea(a: SeenArea, surfaces: Surface[], t: Ms): PeopleArea {
    const s = a.from ? surfaces.find(x => x.surface === a.from) : surfaces[0], was = facts[a.name];
    if (!s || !a.map) { byArea.delete(a.name); return { width: was?.width ?? 4, height: was?.height ?? 3, heard: false, people: [], ...(a.touch && { touch: a.touch }), says: !a.map ? (a.says ?? 'the marks of the floor say no place: Outputs ▸ Sensor') : `the sensor sends no surface "${a.from}"` }; }
    let st = byArea.get(a.name); if (!st) byArea.set(a.name, st = track());
    const [{ W, H, l }] = people(st, [s], { near: a.join ?? HOW.near, smoothing: a.smooth ?? HOW.smoothing, predictMs: a.ahead ?? HOW.predictMs }, t) as [ReturnType<typeof people>[number]];
    const map = a.map, there = new Set<number>(), ways = new Map<number, number>(), found: PersonPose[] = [];
    for (const p of l) {
      if (!inside(st.there.has(p.id), map.metres(p.x, p.y), a)) continue;
      // The way is the one that the tracker holds: who stands keeps the last one. Turned by the area, it is a way in the picture.
      const way = p.heading === null ? st.way.get(p.id) ?? 0 : Math.round(motionOf(map, p.x, p.y, Math.cos(p.heading), Math.sin(p.heading)).direction) % 360, [u, v] = map.to(p.x, p.y);
      there.add(p.id); ways.set(p.id, way);
      if (found.length < MOST_PEOPLE) found.push({ id: p.id, x: r(p.x, 1000), y: r(-p.y, 1000), at: { x: r(u, 10), y: r(v, 10) }, speed: p.speed, direction: way });
    }
    st.there = there; st.way = ways;
    return { width: W, height: H, heard: true, people: found, ...(a.touch && { touch: a.touch }), ...(a.says && { says: a.says }) };
  }
  return {
    /** The same object as long as nothing changes. Empty: there is no source. */
    step(t: Ms, seen: Seen | undefined): PeopleFacts {
      if (!seen) { if (key) { facts = {}; key = ''; } return facts; }
      if (t === last) return facts;
      last = t; let areas: Record<string, PeopleArea>;
      const mine = seen.areas?.slice(0, MOST_AREAS);
      // A sender tells the size of an area on its own. Until then nobody can say where a dot is.
      const sized = seen.snap?.surfaces.filter(s => s.scaleX > 0 && s.scaleY > 0);
      if (mine) {
        for (const name of byArea.keys()) if (!mine.some(a => a.name === name)) byArea.delete(name);
        // Heard again after silence, they are new persons.
        if (!sized) byArea.clear();
        areas = Object.fromEntries(mine.map(a => [a.name, sized ? inArea(a, sized, t) : { width: facts[a.name]?.width ?? 4, height: facts[a.name]?.height ?? 3, heard: false, people: [], ...(a.touch && { touch: a.touch }), ...(seen.why && { says: seen.why }) }]));
      } else if (!sized) {
        if (t - heardAt < SILENT_MS) return facts;
        areas = Object.fromEntries(Object.entries(facts).map(([name, a]) => [name, { ...a, heard: false, people: [] }]));
      } else {
        heardAt = t;
        const l = people(plain, sized.slice(0, MOST_AREAS), { near: seen.near ?? HOW.near, smoothing: seen.smoothing ?? HOW.smoothing, predictMs: seen.predictMs ?? HOW.predictMs }, t);
        areas = Object.fromEntries(l.map(({ surface, W, H, l }) => [surface, { width: W, height: H, heard: true, all: true as const, people: l.slice(0, MOST_PEOPLE).map(p => ({ id: p.id, x: r(p.x, 1000), y: r(-p.y, 1000), speed: p.speed, direction: p.heading === null ? 0 : Math.round((450 - p.heading * 180 / Math.PI) % 360) % 360 })) }]));
      }
      const now = JSON.stringify(areas); if (now !== key) { key = now; facts = areas; }
      return facts;
    },
  };
}
