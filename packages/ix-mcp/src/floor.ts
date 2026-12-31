// A room that a sensor watches, and perhaps without a table: which screen is a floor or a wall for hands, which screen a new picture goes to,
// and what stands in the way of making up a table. Without this a floor's picture went to the wall, and a puck page brought a table that nobody has.
import { HANDS, HEARS_SENSOR, LIBRARY, libraryPins } from '@artlux/ix-contracts';
import type { Edit, NumberedArea, Project, RoomArea } from '@artlux/ix-contracts';
import { applyEdits, freshId, graphAt } from '@artlux/ix-project';
import { areaFor } from '@artlux/ix-graph';
import { complete } from './place.ts';
import { only, quote } from './text.ts';

type Loose = Record<string, any>;
type Outs = Record<string, Loose>;
const TABLE = 'artlux/table@1';
const areas = (p: Project): RoomArea[] => Object.values(p.room.areas ?? {});
export const watched = (p: Project): boolean => areas(p).length > 0;
export const peopleScreen = (p: Project, output: string): boolean => areas(p).some(a => a.kind === 'people' && a.screens.includes(output));

/** What `look` says behind a screen. No surface of the sender, no port, no card: those are between the author and the room. */
export const areaWords = (p: Project, output: string): string => areas(p).filter(a => a.screens.includes(output)).map(a => `; ${a.kind === 'touch' ? 'a wall that hands touch' : 'a floor for people'}: ${quote(a.name, 60)}${a.place.by === 'numbers' ? `, ${a.place.width.toFixed(1)} x ${a.place.height.toFixed(1)} m` : ''}`).join('');
export const AREAS_SAID = 'Only the author adjusts it, on the page Outputs, Sensor. Where of a node takes its name; empty is the first floor, or for hands the first wall.';

/** What needs a table: a puck to put down, a thing to put on it, its page, or the table itself. */
export const needsTable = (e: unknown): boolean => {
  const x = e as Loose | null; if (!x) return false;
  return x.do === 'makePuck' || x.do === 'setPuck' || x.do === 'addPart' && x.as === 'puck' || x.do === 'addNode' && /^(puck:|artlux\/(puck|table-object|table)@)/.test(String(x.node?.use));
};
export const NO_TABLE = `This room has no table, so nobody can put a puck down. For a choice take buttons on the wall (find "button for a wall"), for a place take a TriggerZone (find "zone on the floor"). Does the person want a table? Then begin with ${JSON.stringify({ do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 } })}.`;

/** The piece with those of the edits that go. One that is wrong is refused later, with its own words. */
function laid(p: Project, edits: unknown[]): Project {
  const l = complete(edits).edits, all = applyEdits(p, l, libraryPins); if (all.ok) return all.project;
  return l.reduce((q: Project, e: Edit) => { const r = applyEdits(q, [e], libraryPins); return r.ok ? r.project : q; }, p);
}
/**
 * The screen that a new Screen node belongs to because of what it shows: the wires are followed back, also through an Automata to the blocks it
 * plays, and the first node on the way that hears the sensor says which area. Null: nothing there hears it, or the area has no screen.
 */
export function screenFor(p: Project, edits: unknown[], screenId: string): string | null {
  if (!watched(p)) return null;
  const q = laid(p, edits), parts = new Set<string>();
  const inPart = (use: string): Loose | undefined => {
    const m = /^(block|puck):(.+)$/.exec(use); if (!m || parts.has(use)) return undefined; parts.add(use);
    const g = (m[1] === 'block' ? q.blocks : q.pucks)[m[2]!]?.graph;
    return Object.values(g?.nodes ?? {}).reduce<Loose | undefined>((found, n) => found ?? (HEARS_SENSOR.has(n.use) ? n : inPart(n.use)), undefined);
  };
  const played = (m: Loose | undefined): string[] => Object.values((m?.states ?? {}) as Loose).flatMap((s: Loose) => [...(s.play ? [s.play as string] : []), ...played(s.inside)]);
  const seen = new Set([screenId]), next = [screenId];
  for (let k = 0; k < next.length; k++) {
    const n = Object.hasOwn(q.root.nodes, next[k]!) ? q.root.nodes[next[k]!]! : undefined; if (!n) continue;
    const hears = HEARS_SENSOR.has(n.use) ? n : inPart(n.use);
    if (hears) return screenOf(q, hears);
    for (const from of [...q.root.wires.filter(w => w.to[0] === next[k]).map(w => w.from[0]), ...played(n.machine)]) if (!seen.has(from)) { seen.add(from); next.push(from); }
  }
  return null;
}
/** The rule of *Where* is that of the nodes themselves: the room is shown to it as the sensor would be. */
function screenOf(p: Project, n: Loose): string | null {
  const facts = Object.fromEntries(areas(p).map(a => [a.name, { width: 1, height: 1, heard: true, people: [], ...(a.kind === 'touch' && { touch: true }), of: a } as unknown as NumberedArea]));
  const area = areaFor({ set: n.set ?? {}, people: facts } as unknown as Parameters<typeof areaFor>[0], n.use === HANDS ? 'touch' : 'people').area as unknown as { of: RoomArea } | undefined;
  const first = area?.of.screens[0];
  return first !== undefined && p.room.outputs[first]?.kind === 'screen' ? first : null;
}

/** A screen that no node shows anything on: one that people do not walk on, and of those the wall before the others. */
export function freeScreen(p: Project, outs: Outs, used: Set<unknown>): string | null {
  const free = Object.keys(outs).filter(k => outs[k]!.kind === 'screen' && !used.has(k)), off = free.filter(k => !peopleScreen(p, k)), l = off.length ? off : free;
  return l.find(k => /wall/i.test(k + outs[k]!.name)) ?? l[0] ?? null;
}

/**
 * A recipe whose Table gets only a picture and 3D things, in a room without a table: the same on a screen. The things are seen from above by a
 * camera that frames them as the table does, so their millimetres stay. Words that the recipe shows on a screen lie over them. Null: the
 * recipe has no such Table. `screen`: the node that shows it.
 */
export function withoutTable(p: Project, edits: Loose[]): { edits: Loose[]; screen: string } | null {
  const table = edits.find(e => e.do === 'addNode' && e.node.use === TABLE); if (!table) return null;
  const arrive = edits.filter(e => e.do === 'connect' && e.to[0] === table.id);
  if (!arrive.every(e => e.to[1] === 'Background' || e.to[1] === '3D Scene')) return null;
  const rest = edits.filter(e => e !== table && !arrive.includes(e)), added: Loose[] = [], wires: Loose[] = [], taken = [...Object.keys(p.root.nodes), ...edits.flatMap(e => (typeof e.id === 'string' ? [e.id as string] : []))];
  const add = (want: string, use: string, more: Loose = {}): string => { const id = freshId(taken, want); taken.push(id); added.push({ do: 'addNode', graph: 'root', id, node: { use: `artlux/${use}@1`, ...more } }); return id; };
  const wire = (from: string[], to: string[]) => wires.push({ do: 'connect', graph: 'root', from, to }), values = (o: Record<string, unknown>) => ({ in: Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }])) });
  const solids = arrive.filter(e => e.to[1] === '3D Scene'), ground = arrive.find(e => e.to[1] === 'Background');
  let picture = ground?.from as string[] | undefined;
  if (solids.length) {
    // The table of the recipes is 1660 x 930 mm, and its eye has a lens of 15 degrees: 3532 mm up, the picture shows 930 mm.
    const camera = add('above', 'camera', { name: 'Seen from above', ...values({ X: 830, Y: 3532, Z: 465, 'Target X': 830, 'Target Z': 465, Angle: 15 }) });
    const view = add('tableview', 'renderer-3d', picture ? values({ Opacity: 0 }) : {});
    for (const e of solids) wire(e.from, [view, 'Scene']);
    wire([camera, 'Camera'], [view, 'Camera']);
    if (picture) { const over = add('onground', 'blend-fx', values({ Fader: 1 })); wire(picture, [over, 'Picture']); wire([view, 'Picture'], [over, 'Picture 2']); picture = [over, 'Picture']; }
    else picture = [view, 'Picture'];
    // Fingers on a screen are told from its middle, 1000 high: the things stand in millimetres from the corner.
    for (const t of edits.filter(e => e.do === 'addNode' && e.node.use === 'artlux/touches@1')) for (const w of [...rest].filter(e => e.do === 'connect' && e.from[0] === t.id && (e.from[1] === 'Points' || e.from[1] === 'At'))) {
      const split = add('finger-xy', 'point-split'), x = add('finger-x', 'map-range', values({ 'In Min': -889, 'In Max': 889, 'Out Min': 3, 'Out Max': 1657 })), z = add('finger-z', 'map-range', values({ 'In Min': -500, 'In Max': 500, 'Out Min': 0, 'Out Max': 930 })), join = add('finger-mm', 'point-join');
      wire(w.from, [split, 'Point']); wire([split, 'X'], [x, 'Input']); wire([split, 'Y'], [z, 'Input']); wire([x, 'Output'], [join, 'X']); wire([z, 'Output'], [join, 'Y']); rest[rest.indexOf(w)] = { ...w, from: [join, 'Point'] };
    }
  }
  const screens = new Set([...edits.flatMap(e => (e.do === 'addNode' && e.node.use === 'artlux/screen@1' ? [e.id as string] : [])), ...Object.keys(p.root.nodes).filter(k => p.root.nodes[k]!.use === 'artlux/screen@1')]);
  const shows = rest.findIndex(e => e.do === 'connect' && screens.has(e.to[0]) && e.to[1] === 'Picture');
  let screen: string;
  if (shows >= 0) {
    const w = rest[shows]!; screen = w.to[0] as string;
    if (picture) { const over = add('words-over', 'blend-fx', values({ Fader: 1 })); wire(picture, [over, 'Picture']); wire(w.from, [over, 'Picture 2']); rest[shows] = { ...w, from: [over, 'Picture'] }; }
  } else { screen = add('wall', 'screen'); if (picture) wire(picture, [screen, 'Picture']); }
  return { edits: [...added, ...rest, ...wires], screen };
}

/** "floor" for the area that is called "Floor", or by its id: only one thing can be meant. A name that no area has stays, for the check to say. */
export function wheres(p: Project, list: unknown[], say: (k: number, s: string) => void): unknown[] {
  if (!watched(p)) return list;
  const all = Object.entries(p.room.areas!), nodes = new Map<string, string>();
  const hears = (use: unknown): boolean => typeof use === 'string' && HEARS_SENSOR.has(Object.hasOwn(LIBRARY, use) ? use : only(use, Object.keys(LIBRARY).flatMap(id => [{ id, name: LIBRARY[id]!.name }, { id, name: id.replace(/^artlux\/|@.*$/g, '') }])) ?? use);
  return list.map((given, k) => {
    const e = given as Loose | null; if (!e || typeof e !== 'object') return given;
    let taken: string | null = null;
    const right = (v: unknown): unknown => {
      if (v && typeof v === 'object' && 'value' in v) { const is = right((v as Loose).value); return is === (v as Loose).value ? v : { ...v as Loose, value: is }; }
      if (typeof v !== 'string' || all.some(([, a]) => a.name === v)) return v;
      const low = v.trim().toLowerCase(), l = all.filter(([id, a]) => a.name.toLowerCase() === low || id.toLowerCase() === low);
      return l.length === 1 ? taken = l[0]![1].name : v;
    };
    const node = (n: Loose): Loose => (hears(n?.use) ? { ...n, ...(['set', 'in'] as const).reduce<Loose>((o, side) => (n[side]?.Where === undefined ? o : { ...o, [side]: { ...n[side], Where: right(n[side].Where) } }), {}) } : n);
    let is: Loose = e;
    if (e.do === 'addNode' && e.node) { nodes.set(`${e.graph ?? 'root'} ${e.id}`, String(e.node.use)); is = { ...e, node: node(e.node) }; }
    else if (e.do === 'addPart' && e.part?.graph?.nodes) is = { ...e, part: { ...e.part, graph: { ...e.part.graph, nodes: Object.fromEntries(Object.entries(e.part.graph.nodes as Loose).map(([n, x]) => [n, node(x as Loose)])) } } };
    else if ((e.do === 'setSetting' || e.do === 'setInput') && e.name === 'Where') {
      const path = String(e.graph ?? 'root'), there = graphAt(p, path)?.nodes, use = nodes.get(`${path} ${e.id}`) ?? (there && Object.hasOwn(there, String(e.id)) ? there[String(e.id)]!.use : undefined), field = e.do === 'setSetting' ? 'value' : 'input';
      if (hears(use)) is = { ...e, [field]: right(e[field]) };
    }
    if (taken === null) return given;
    say(k, `Taken as ${quote(taken, 60)}: that is the area's name.`); return is;
  });
}
