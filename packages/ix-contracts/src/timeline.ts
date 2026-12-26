// What stands in the editor of a *Timeline* node: tracks on one ruler, as in ArtLux Show. Kept in its setting `Tracks`, as JSON.
// THREE RULES of the owner hold here:
//   - the path to a content stays outside: a clip names an INPUT of the node, never a file and never a sender;
//   - only time moves the head: an event starts it, a puck never pulls it. The author's mouse in the editor is the one exception;
//   - several timelines play at the same time, each with its own head.
import { SAYS_FILM, SAYS_MOMENT, SAYS_TRACK } from './says.ts';
import type { Colour, Id, Ms, Value } from './values.ts';
import type { Pins, PinSpec } from './nodes.ts';

/** The names and the shapes are those of ArtLux Show (src/renderer/services/automation.ts). Absent: linear. It is the way FROM this key to the next. */
export const EASES = ['linear', 'hold', ...['Sine', 'Quad', 'Cubic', 'Quart', 'Quint', 'Expo', 'Circ', 'Back', 'Elastic', 'Bounce'].flatMap(n => [`easeIn${n}`, `easeOut${n}`, `easeInOut${n}`])];

/** All times in ms from the start of the timeline. Two clips of a track may touch, never overlap: a crossfade is two tracks. */
export interface Clip {
  id: Id;
  /** The input that brings its content: a film, an image, a live feed, or any other picture. */
  in: string;
  start: Ms;
  length: Ms;
  /** Where in the film it begins. Means nothing for an image or a live feed. */
  from?: Ms;
  /** The film is shorter than the clip: it begins again (at `from`). Absent: its last picture stays. */
  again?: true;
  /** With `again`: how long the whole film is, written by the editor, which knows the file. It plays from `from` to here, then again. Absent: it plays once, and the check says so. */
  span?: Ms;
  /** Also of its sound. */
  fadeIn?: Ms;
  fadeOut?: Ms;
  /** Of the sound of the film, beside *Volume*: 0 to 1. Absent: 1. */
  volume?: number;
  /** One does not hear this clip. Absent: one does, when the setting *Sound* is on. */
  silent?: true;
}
interface Named { id: Id; /** Unique in the node: for a value, a colour or events it is also the name of the output. */ name: string; /** Only for the editor: it cannot be changed by the mouse. */ locked?: true }
export type Track =
  /** `hidden`: it shows nothing, and its films stay ready. */
  | Named & { kind: 'pictures'; clips: Clip[]; hidden?: true }
  | Named & { kind: 'value'; keys: Key<number>[]; min: number; max: number; unit?: string }
  | Named & { kind: 'colour'; keys: Key<Colour>[] }
  /** Each mark fires the event output of the track ONCE when the head passes it: in order, at its exact time, also when several lie between two frames; in a loop, once each round. Moved by the author's mouse, the head fires nothing. */
  | Named & { kind: 'events'; marks: { id: Id; t: Ms }[] };
export interface Key<T> { id: Id; t: Ms; v: T; ease?: string }
/** The FIRST track is in front, as in Show. All tracks of pictures together are the output `Picture`: what is transparent, faded or empty lets the ones below be seen. */
export interface Tracks { /** The inputs that bring contents, in their order on the node. One may be there before a clip uses it, and several clips may use one. */ inputs: string[]; tracks: Track[] }

export const TIMELINE = 'artlux/timeline@1', MAX_TRACKS = 32, MAX_CLIPS = 1000;
const rec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v), good = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && v === v.trim();
const IN = ['Start', 'Ends After'], OUT = ['Picture', 'Position', 'Finished'];

/** All or nothing, as for *Layer*: one fault, and it is said. `null` without `wrong`: nothing written yet, and the node is the simple one, with Film 1 and Film 2. */
export function readTracks(text: unknown): { tracks: Tracks | null; wrong: string | null } {
  const bad = (wrong: string) => ({ tracks: null, wrong: `The tracks cannot be used: ${wrong}` });
  if (text === undefined || text === null || text === '') return { tracks: null, wrong: null };
  let j: unknown;
  try { j = JSON.parse(String(text)); } catch { return bad('they are not JSON'); }
  if (!rec(j) || !Array.isArray(j.inputs) || !Array.isArray(j.tracks)) return bad('they must be { "inputs": [ … ], "tracks": [ … ] }');
  const ins = new Set(IN), outs = new Set(OUT), ids = new Set<string>(), names = new Set<string>();
  const id = (x: Record<string, unknown>) => { if (typeof x.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(x.id) || ids.has(x.id)) return false; ids.add(x.id); return true; };
  const span = (v: unknown) => v === undefined || num(v) && v >= 0;
  for (const n of j.inputs as unknown[]) { if (!good(n)) return bad('an input has no name'); if (ins.has(n)) return bad(`the input "${n}" is there twice, or is one that every Timeline has`); ins.add(n); }
  if (j.tracks.length > MAX_TRACKS) return bad(`there are more than ${MAX_TRACKS}`);
  for (const t of j.tracks as unknown[]) {
    if (!rec(t) || !good(t.name)) return bad('a track has no name');
    const name = t.name;
    if (!id(t)) return bad(`the id of the track "${name}" is missing, wrong or there twice`);
    if (names.has(name)) return bad(`the track "${name}" is there twice`);
    names.add(name);
    if (t.kind !== 'pictures') { if (outs.has(name)) return bad(`"${name}" is the name of an output that every Timeline has`); }
    const list = t.kind === 'pictures' ? t.clips : t.kind === 'events' ? t.marks : t.kind === 'value' || t.kind === 'colour' ? t.keys : null;
    if (list === null) return bad(`the kind of "${name}" can be pictures, value, colour or events`);
    if (!Array.isArray(list) || !list.every(x => rec(x) && id(x))) return bad(`something on "${name}" has no id of its own`);
    if (list.length > MAX_CLIPS) return bad(`"${name}" holds more than ${MAX_CLIPS} things`);
    if (t.kind === 'pictures') {
      for (const c of list as Record<string, unknown>[]) {
        if (typeof c.in !== 'string' || !ins.has(c.in) || IN.includes(c.in)) return bad(`a clip on "${name}" names no input of this node`);
        if (!num(c.start) || c.start < 0 || !num(c.length) || c.length <= 0 || !span(c.from) || !span(c.span) || !span(c.fadeIn) || !span(c.fadeOut)) return bad(`the times of a clip on "${name}" are not good`);
        if (c.volume !== undefined && !(num(c.volume) && c.volume >= 0 && c.volume <= 1) || c.silent !== undefined && typeof c.silent !== 'boolean') return bad(`the sound of a clip on "${name}" is not good: volume goes from 0 to 1, silent is true or absent`);
        if ((c.fadeIn as number ?? 0) + (c.fadeOut as number ?? 0) > c.length + 0.001) return bad(`the fades of a clip on "${name}" are longer than the clip`);
      }
      const row = [...list as unknown as Clip[]].sort((a, b) => a.start - b.start);
      for (let i = 1; i < row.length; i++) if (row[i - 1]!.start + row[i - 1]!.length > row[i]!.start + 0.001) return bad(`two clips on "${name}" lie over each other`);
    } else {
      const at = (list as Record<string, unknown>[]).map(k => k.t);
      if (!at.every(x => num(x) && x >= 0)) return bad(`the times on "${name}" are not good`);
      if (t.kind === 'value') { if (!num(t.min) || !num(t.max) || t.min >= t.max) return bad(`the limits of "${name}" are not two numbers in order`); if (!(list as Record<string, unknown>[]).every(k => num(k.v))) return bad(`a key on "${name}" is no number`); }
      if (t.kind === 'colour' && !(list as Record<string, unknown>[]).every(k => rec(k.v) && [k.v.r, k.v.g, k.v.b].every(num))) return bad(`a key on "${name}" is no colour`);
      if (t.kind !== 'events' && !(list as Record<string, unknown>[]).every(k => k.ease === undefined || EASES.includes(k.ease as string))) return bad(`a key on "${name}" has an ease that does not exist`);
    }
  }
  return { tracks: { inputs: j.inputs as string[], tracks: j.tracks as unknown as Track[] }, wrong: null };
}
export const writeTracks = (t: Tracks): Value => JSON.stringify(t);

/** What the simple node plays, as tracks: Film 1, then Film 2, each for its part of Length. The editor opens on this, and the first change writes it. So nothing jumps, and an older project needs no change. */
export function simpleTracks(length: Ms, wired: (pin: string) => boolean): Tracks {
  const all = ['Film 1', 'Film 2'], on = all.filter(wired), part = length / Math.max(1, on.length);
  return { inputs: all, tracks: [{ id: 'pictures', name: 'Pictures', kind: 'pictures', clips: on.map((n, i): Clip => ({ id: `clip${i + 1}`, in: n, start: i * part, length: part })) }] };
}

/** An input for a content takes a file OR a picture (an image, a live feed, a moved picture, another Timeline). */
export function timelinePins(base: Pins, set: Record<string, Value>): Pins {
  const { tracks: t } = readTracks(set.Tracks);
  if (!t) return base;
  const out = t.tracks.flatMap((k): PinSpec[] => k.kind === 'pictures' ? [] : [k.kind === 'events' ? { name: k.name, kind: 'event', about: SAYS_MOMENT } : k.kind === 'colour' ? { name: k.name, kind: 'colour', value: k.keys[0]?.v ?? { r: 0, g: 0, b: 0 }, about: SAYS_TRACK } : { name: k.name, kind: 'number', value: k.keys[0]?.v ?? k.min, min: k.min, max: k.max, ...(k.unit && { unit: k.unit }), about: SAYS_TRACK }]);
  // *Volume* and *Level* came later than the tracks: a project that has a film or a track with such a name keeps its own.
  const free = (l: PinSpec[], taken: readonly string[]) => l.filter(p => !taken.includes(p.name));
  return { ...base, in: [base.in[0]!, ...t.inputs.map((name): PinSpec => ({ name, kind: 'content', also: ['picture'], value: null, about: SAYS_FILM })), ...free(base.in.slice(3), t.inputs)], out: [...free(base.out, out.map(p => p.name)), ...out] };
}
