// The tracks of a Timeline as an assistant reads and writes them: plain objects, never a text with escaped quotes in it, and no id to invent.
import { readTracks, TIMELINE, writeTracks } from '@artlux/ix-contracts';
import type { GraphNode, Id, Project, Track, Tracks } from '@artlux/ix-contracts';
import { graphAt, tracksOf } from '@artlux/ix-project';
import { json, quote } from './text.ts';

type Loose = Record<string, any>;
const obj = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v), list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const LIST = { pictures: 'clips', value: 'keys', colour: 'keys', events: 'marks' } as const;
const things = (t: Loose): Loose[] => list(t[Object.hasOwn(LIST, t.kind) ? LIST[t.kind as Track['kind']] : '']).filter(obj);

/** One line for each track, in front first, as `setTracks` takes it. */
export function trackLines(node: GraphNode): string[] {
  if (node.use !== TIMELINE) return [];
  const { tracks: t, wrong } = readTracks(node.set?.Tracks);
  if (wrong) return [`tracks: ${quote(wrong, 300)}`];
  if (!t) return ['tracks: none, so it plays Film 1 then Film 2. setTracks writes them'];
  return [`tracks, the first in front; times in ms; setTracks writes them all again: inputs ${json(t.inputs)}`, ...t.tracks.map(x => `  ${json(x)}`)];
}
/** Beside `trackLines` nobody needs the same thing once more as an escaped text. */
export const withoutTracks = (node: GraphNode): GraphNode => (node.use === TIMELINE && node.set?.Tracks ? { ...node, set: { ...node.set, Tracks: '(see tracks)' } } : node);
export function trackCount(text: unknown): string {
  const { tracks: t, wrong } = readTracks(text);
  return wrong ? 'broken' : t ? `${t.tracks.length} (look at the node)` : 'none';
}

/**
 * {"do": "setTracks"} as the one edit there is for it. An id is found for whatever has none: that of the thing which stood at the same place
 * on the track of that name, so a film that plays goes on when it writes the tracks again. What is wrong stays wrong, for `applyEdits` to say.
 */
export function asSetting(p: Project, e: Loose): Loose {
  const known = typeof e.graph === 'string' && typeof e.id === 'string' && graphAt(p, e.graph) ? tracksOf(p, e.graph, e.id) : null, was = known?.tracks ?? null;
  const taken = new Set<string>(list(e.tracks).filter(obj).flatMap(t => [t.id, ...things(t).map(x => x.id)]).filter(x => typeof x === 'string'));
  const fresh = (base: string, wish?: Id): Id => { if (wish !== undefined && !taken.has(wish)) { taken.add(wish); return wish; } let n = 1; while (taken.has(`${base}${n}`) || was?.tracks.some(t => t.id === `${base}${n}` || things(t).some(x => x.id === `${base}${n}`))) n++; taken.add(`${base}${n}`); return `${base}${n}`; };
  const tracks = list(e.tracks).map(t => {
    if (!obj(t)) return t;
    const old = was?.tracks.find(x => (t.id !== undefined ? x.id === t.id : x.name === t.name && x.kind === t.kind)), key = Object.hasOwn(LIST, t.kind) ? LIST[t.kind as Track['kind']] : null;
    const at = (x: Loose) => (key === 'clips' ? x.start : x.t);
    // A mark may be just its time.
    const all = key ? list(t[key] ?? []).map(x => (key === 'marks' && typeof x === 'number' ? { t: x } : x)).map(x => (!obj(x) || x.id !== undefined ? x : { id: fresh(key.slice(0, -1), old && things(old).find(y => at(y) === at(x) && y.in === x.in)?.id), ...x })) : [];
    return { ...t, id: t.id ?? fresh('track', old?.id), ...(t.kind === 'value' && { min: t.min ?? 0, max: t.max ?? 1 }), ...(key && { [key]: all }) };
  });
  // The inputs that are there stay, but for Film 1 and Film 2 when the simple node never used them.
  const used = tracks.flatMap(t => (obj(t) && t.kind === 'pictures' ? things(t).map(c => c.in) : [])), keep = !was ? [] : known!.simple ? was.inputs.filter(n => was.tracks.some(t => t.kind === 'pictures' && t.clips.some(c => c.in === n))) : was.inputs;
  const inputs = Array.isArray(e.inputs) ? e.inputs : [...new Set([...keep, ...used])];
  return { do: 'setSetting', graph: e.graph, id: e.id, name: 'Tracks', value: Array.isArray(e.tracks) ? writeTracks({ inputs, tracks } as Tracks) : (e.tracks ?? null) === null ? '' : String(e.tracks) };
}
