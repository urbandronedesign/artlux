// Mappings that are kept by name: how every screen of a room lies on the real thing, to go back to it or to take it to another project. Pure, and it needs only the two rooms,
// so that one mapping can also lie on the rooms of several projects (plans/artlux-interactive/show-control.md, "The room").
import { inputOf } from '@artlux/ix-contracts';
import type { Id, Output, Piece, Project, Room, RoomArea, SavedMapping, SavedScreen } from '@artlux/ix-contracts';
import { get, graphs, isId, isObj, nodeName, same, sorted } from './core.ts';

type Screen = Extract<Output, { kind: 'screen' }>;
type Outputs = Room['outputs'];
const FIELDS = ['width', 'height', 'mapping', 'pieces', 'picture', 'calibrated'] as const;
const screensOf = (outputs: Outputs): [Id, Screen][] => sorted(outputs).flatMap((id): [Id, Screen][] => { const o = outputs[id]!; return o.kind === 'screen' ? [[id, o]] : []; });
const laid = (o: SavedScreen) => Object.fromEntries(FIELDS.flatMap(k => (o[k] === undefined ? [] : [[k, o[k]]]))) as Omit<SavedScreen, 'name'>;
/** `Main Wall` and `main  wall` are one name for a person. */
const loose = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

type Areas = NonNullable<Room['areas']>;
const freeKey = (taken: object, key: Id): Id => { let to = key; for (let n = 2; Object.hasOwn(taken, to); n++) to = `${key}-${n}`; return to; };
/** Which of these areas is which one here: by name, else by id. A node asks for its area by what it is here, so the one here keeps its name. */
function pairAreas(saved: Areas, here: Areas): Map<Id, Id> {
  const on = new Map<Id, Id>(), free = new Set(sorted(here));
  for (const fits of [(a: Id, b: Id) => loose(saved[a]!.name) === loose(here[b]!.name), (a: Id, b: Id) => a === b]) for (const id of sorted(saved)) {
    if (on.has(id)) continue;
    const to = [...free].find(k => fits(id, k));
    if (to !== undefined) { on.set(id, to); free.delete(to); }
  }
  return on;
}
/** What the room is now. Null: it has no screen, so there is nothing to keep. */
export function takeMapping(room: Pick<Room, 'outputs' | 'areas'>, as: { id: Id; name: string; at: string }): SavedMapping | null {
  const all = screensOf(room.outputs), screens = new Set(all.map(([id]) => id));
  // An area goes along when the screens it lies on are all here: without one of them its marks say nothing.
  const areas = Object.entries(room.areas ?? {}).filter(([, a]) => a.screens.length && a.screens.every(s => screens.has(s)));
  return all.length ? { format: 1, id: as.id, name: as.name, at: as.at, screens: Object.fromEntries(all.map(([id, o]) => [id, { name: o.name, ...laid(o) }])), ...areas.length && { areas: Object.fromEntries(areas) } } : null;
}
/** The same over one that is there. Its screens that this room does not have stay in it: a room with less must not throw away what was laid elsewhere. `stay`: their names. */
export function keepMapping(p: Project, as: { id: Id; name: string; at: string }, old?: SavedMapping): { mapping: SavedMapping; stay: string[] } | null {
  const now = takeMapping(p.room, as); if (!now || !old) return now && { mapping: now, stay: [] };
  // By name, and not by `mapped.on`: an id of a screen that was removed may belong to a new one, and a name too much in the list is no loss.
  const pairs = pairScreens(old, p.room.outputs), stay = Object.entries(old.screens).filter(([id]) => get(pairs, id) === undefined), screens = { ...now.screens };
  const moved = new Map<Id, Id>(Object.entries(pairs));
  for (const [id, s] of stay) { const to = freeKey(screens, id); screens[to] = s; moved.set(id, to); }
  // And the areas on those screens, unless this room has one of that name by now.
  const areas: Areas = { ...now.areas };
  for (const [id, a] of Object.entries(old.areas ?? {})) if (a.screens.some(s => stay.some(([k]) => k === s)) && !Object.values(areas).some(x => loose(x.name) === loose(a.name))) areas[freeKey(areas, id)] = { ...a, screens: a.screens.map(s => moved.get(s)!) };
  return { mapping: { ...now, screens, ...Object.keys(areas).length && { areas } }, stay: stay.map(([, s]) => s.name) };
}
/** Which of its screens lies on which one here: by name, exactly first, then as a person reads it. Of two with one name the same id wins. Tables and strips never take part. */
export function pairScreens(saved: Pick<SavedMapping, 'screens'>, outputs: Outputs): Record<Id, Id> {
  const free = new Map(screensOf(outputs)), on: Record<Id, Id> = {};
  for (const fits of [(a: string, b: string) => a === b, (a: string, b: string) => loose(a) === loose(b)]) for (const id of sorted(saved.screens)) {
    if (get(on, id) !== undefined) continue;
    const name = saved.screens[id]!.name, all = [...free].filter(([, o]) => fits(o.name, name)).map(([k]) => k), to = all.includes(id) ? id : all[0];
    if (to !== undefined) { on[id] = to; free.delete(to); }
  }
  return on;
}
/** THE ROOM WITH THIS MAPPING ON IT. Names, monitors, tables, strips, and screens that it does not know, stay as they are. The same room when nothing changes. */
export function putMapping<R extends Pick<Room, 'outputs' | 'areas'>>(saved: Pick<SavedMapping, 'screens' | 'areas'>, room: R, on: Record<Id, Id> = pairScreens(saved, room.outputs)): R {
  let outputs = room.outputs;
  for (const [from, to] of Object.entries(on)) {
    const s = get(saved.screens, from), o = get(outputs, to);
    if (!s || o?.kind !== 'screen' || same(laid(s), laid(o))) continue;
    const { mapping: _m, pieces: _p, picture: _s, calibrated: _c, ...rest } = o;
    outputs = { ...outputs, [to]: { ...rest, ...laid(s) } };
  }
  // The areas of these screens come with them. One whose screens are not all here stays out: half of its picture would be missing.
  const kept = saved.areas ?? {}, pairs = pairAreas(kept, room.areas ?? {});
  let areas = room.areas;
  for (const id of sorted(kept)) {
    const a: RoomArea = kept[id]!, screens = a.screens.map(s => get(on, s)!);
    if (!screens.length || screens.some(s => s === undefined || get(outputs, s)?.kind !== 'screen')) continue;
    const here = pairs.get(id), to = here ?? freeKey(areas ?? {}, id), next = { ...a, name: here === undefined ? a.name : room.areas![here]!.name, screens };
    if (!same(get(areas, to), next)) areas = { ...areas, [to]: next };
  }
  return outputs === room.outputs && areas === room.areas ? room : { ...room, outputs, ...areas && { areas } };
}

/** `changed`: a screen lies otherwise by now. `without`: the names of screens that are here and not in it. */
export interface MappingNow { id: Id; changed: boolean; without: string[] }
/** The one that is in use. Null: none, or it was removed. */
export function mappingNow(p: Project): MappingNow | null {
  const { id, on } = (isObj(p.room.mapped) ? p.room.mapped : {}) as Partial<NonNullable<Room['mapped']>>, saved = typeof id === 'string' ? get(p.mappings, id) : undefined;
  if (!saved || !isObj(on)) return null;
  const there = new Set(Object.values(on)), lies = (from: string, to: unknown) => { const s = get(saved.screens, from), o = typeof to === 'string' ? get(p.room.outputs, to) : undefined; return !!s && o?.kind === 'screen' && same(laid(s), laid(o)); };
  // Marks that were walked again, or an area that the mapping does not have yet, are a change too.
  const paired = new Set(pairAreas(saved.areas ?? {}, p.room.areas ?? {}).values());
  const areas = putMapping(saved, p.room, on as Record<Id, Id>).areas !== p.room.areas || Object.entries(p.room.areas ?? {}).some(([k, a]) => !paired.has(k) && a.screens.length > 0 && a.screens.every(s => there.has(s)));
  return { id: saved.id, changed: areas || !Object.entries(on).every(([from, to]) => lies(from, to)), without: screensOf(p.room.outputs).filter(([k]) => !there.has(k)).map(([, o]) => o.name) };
}
/** The one that has this name already. */
export const mappingWith = (p: Project, name: string): SavedMapping | undefined => Object.values(p.mappings ?? {}).find(m => loose(m.name) === loose(name));
/** An id that nobody has, made of its name: it is also the name of its file. */
export function mappingFreeId(p: Project, name: string): Id {
  const word = loose(name).replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 40), base = isId(word) && !/^(con|prn|aux|nul|com\d|lpt\d)$/.test(word) ? word : 'mapping';
  const taken = new Set([...Object.keys(p.mappings ?? {}), ...Object.keys(p.mappingsUnread ?? {})].map(k => k.toLowerCase()));
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** One screen of a mapping, before it is used. `on`: the screen here, or null when it is left out. `says`: what changes there, in words; empty: nothing. */
export interface MappingRow { from: Id; name: string; on: Id | null; says: string[] }
export interface MappingWould { rows: MappingRow[]; /** The names of screens here that it does not touch. */ stay: string[]; /** Wires that go, as `“Sea” → “Slice 3” of “Wall”`. */ lost: string[]; /** Inputs that are new, and have no picture yet. */ empty: string[] }
const slice = (p: Piece) => p.input !== undefined || p.part !== undefined;
const many = (l: Piece[] | undefined): string => { if (!l) return 'one picture'; const n = l.filter(slice).length, m = l.length - n, say = (k: number, one: string) => (k ? [`${k} ${one}${k > 1 ? 's' : ''}`] : []); return [...say(n, 'slice'), ...say(m, 'picture')].join(' and '); };
function differs(a: Screen, b: SavedScreen): string[] {
  const says: string[] = [], size = (o: { width: number; height: number }) => `${o.width} × ${o.height}`, list = (o: SavedScreen) => o.pieces ?? [{ name: '', ...o.mapping }], of = (o: SavedScreen, ...keys: string[]) => list(o).map(x => keys.map(k => (x as unknown as Record<string, unknown>)[k] ?? null)), light = (o: SavedScreen) => [o.mapping?.gamma ?? 1, o.mapping?.colorGain ?? [1, 1, 1], o.mapping?.blackLift ?? [0, 0, 0]];
  const file = (o: SavedScreen) => (o.calibrated === undefined ? '' : o.calibrated === true ? 'its calibration file' : `${o.calibrated.file.split('/').at(-1)} (${o.calibrated.region})`);
  if (size(a) !== size(b)) says.push(`${size(a)} → ${size(b)}`);
  if (many(a.pieces) !== many(b.pieces)) says.push(`${many(a.pieces)} → ${many(b.pieces)}`);
  else if (!same(of(a, 'name', 'input', 'part', 'cornerPin', 'warp', 'hidden'), of(b, 'name', 'input', 'part', 'cornerPin', 'warp', 'hidden')) || !same(a.picture, b.picture)) says.push(b.pieces ? 'other places' : 'another place');
  // Two slices without a mask are no other masks than one picture without one.
  const has = (o: SavedScreen, key: string) => { const l = of(o, key).map(x => x[0]); while (l.length && l.at(-1) === null) l.pop(); return l; };
  if (!same(has(a, 'projMask'), has(b, 'projMask'))) says.push('other masks');
  if (!same(has(a, 'softEdge'), has(b, 'softEdge'))) says.push('other soft edges');
  if (!same(light(a), light(b))) says.push('other colour or black');
  if (file(a) !== file(b)) says.push(!file(b) ? `without ${file(a)}` : `with ${file(b)}`);
  return says.length ? says : ['small changes'];
}
/** What *Use* does, looked at in what it gives: `is` is the project after the edit `useMapping` with this `on`; the same project when the edit was refused, as with no screen at all. */
export function mappingWould(was: Project, is: Project, saved: SavedMapping, on: Record<Id, Id>): MappingWould {
  const there = new Set(Object.values(on)), a = was.room.outputs, b = is.room.outputs, lost: string[] = [], empty: string[] = [];
  const rows = sorted(saved.screens).map((from): MappingRow => { const s = saved.screens[from]!, to = get(on, from) ?? null, o = to === null ? undefined : get(a, to); return { from, name: s.name, on: to, says: o?.kind !== 'screen' || same(laid(o), laid(s)) ? [] : differs(o, s) }; });
  for (const [id, a] of Object.entries(is.room.areas ?? {})) if (!same(a, get(was.room.areas, id))) for (const r of rows) if (r.on !== null && a.screens.includes(r.on) && !r.says.includes('another area')) r.says.push('another area');
  const after = new Map(graphs(is).map(g => [g.path, g.graph]));
  for (const { path, graph } of graphs(was)) {
    const g = after.get(path);
    if (g && g !== graph) { const left = new Set(g.wires.map(w => JSON.stringify([w.from, w.to]))); for (const w of graph.wires) if (!left.has(JSON.stringify([w.from, w.to]))) { const n = graph.nodes[w.to[0]]!, o = get(a, String(n.set?.Output)); lost.push(`“${nodeName(was, graph.nodes[w.from[0]]!, w.from[0])}” → “${w.to[1]}” of “${o?.name ?? nodeName(was, n, w.to[0])}”`); } }
    for (const id of sorted(graph.nodes)) {
      const n = graph.nodes[id]!, out = n.set?.Output, x = typeof out === 'string' && there.has(out) ? get(a, out) : undefined, y = typeof out === 'string' ? get(b, out) : undefined;
      if (n.use !== 'artlux/screen@1' || x?.kind !== 'screen' || y?.kind !== 'screen') continue;
      const inputs = (s: Screen) => (s.pieces ? [...new Set(s.pieces.map(inputOf))] : ['Picture']), had = new Set(inputs(x));
      for (const i of inputs(y)) if (!had.has(i) && !g?.wires.some(w => w.to[0] === id && w.to[1] === i)) empty.push(`“${i}” of “${y.name}”`);
    }
  }
  return { rows, stay: screensOf(a).filter(([k]) => !there.has(k)).map(([, o]) => o.name), lost, empty };
}
