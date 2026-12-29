// Sizes and places. Everything is computed, never measured on the page, so a wire is right in the same image as its node. Pure.
import { AS_SCREEN, COUNT, INDEX, indexOfEvent, IO_BOX, KEY, libraryPins, PD_SOUND, REGION_NAMES, REGION_EDGE, REGION_HEAD, writtenIn } from '@artlux/ix-contracts';
import type { Arrow, Edit, Graph, GraphNode, Id, Machine, Part, PinRef, PinSpec, PinsOf, Project, RegionKind, State } from '@artlux/ix-contracts';
import { hasCode, lookHeight, lookOf } from './looks.ts';
import { graphs, nodeName, pinsOfNode, regionOf, roomInside } from '@artlux/ix-project';
import { bracket, family, isPart, NOTE, kindName, pinName, playedBy, sources, pinKey, rivals, stateLine, whenText } from './model.ts';
import type { Family, Library, PlayedBy } from './model.ts';

export const NODE_W = 168, HEAD = 24, ROW = 24, STATE_H = 40, GRID = 8;
/** The live value beside an output of an Automata: longer ones are cut. */
const VALUE_W = 84;
/** Below this zoom a node is not read any more: its 13 px would be under 10. */
export const READ = 0.77;
/** From here to there only names are shown, larger. Below, only those of nodes and states. */
export const NAMES = 0.6;
export type XY = [number, number];
export interface Box { x: number; y: number; w: number; h: number }
export const snap = (v: number) => Math.round(v / GRID) * GRID;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export interface Row { side: 'in' | 'out' | 'set' | 'new'; pin: PinSpec; wired: boolean; y: number; /** An optional pin without a wire: under the node, seen while a wire that fits is near, or while one points at the dots. */ hidden?: true; /** In a group that is closed: `y` is that of its line. */ closed?: true }
/** One line for several pins (`Pin.group`). `y`: of the line itself; open, its pins stand below it. */
export interface GroupRow { side: 'in' | 'out'; name: string; many: number; y: number; open: boolean; wired: boolean }
/** One node, ready to draw. `sig` changes when anything drawn changes, so an edit redraws only what it touched. */
export interface NodeBox extends Box {
  id: Id; node: GraphNode; title: string; kind: string; /** The category, where another node has the same name. */ bracket: string; family: Family; enter: boolean;
  rows: Row[]; groups?: GroupRow[]; played: PlayedBy[]; machine?: Box; sig: string;
  /** A live picture under its rows; `h` of the node counts it only when it is open at first. */ look?: { h: number; open: boolean; pin: string };
  /** ForEach or Repeat: a frame with its own graph open in it. `room`: between its two edges. */ frame?: { kind: RegionKind; part: Id; room: { w: number; h: number }; folded: boolean };
  /** *In* or *Out* of a frame: its pins on the inner side of an edge, and no node. */ edge?: 'in' | 'out';
}
/** What the hand folded, by `<path> <node>`, and which groups it opened, by `groupKey`. */
export type Folds = Readonly<Record<string, boolean>> | undefined;

/** A group is closed until a hand opens it. */
export const groupKey = (path: string, id: Id, side: 'in' | 'out', name: string): string => `${path} ${id} ${side} ${name}`;

// ── states ──────────────────────────────────────────────────────────
/** Letters are counted, not measured: near enough for Plex Sans, and the same without a window. */
export const stateWidth = (s: State, line: string) => Math.ceil(Math.max(88, s.name.length * 8.2 + (s.inside ? 22 : 0) + 62, line.length * 6.9 + 32) / GRID) * GRID;
export interface StateBox extends Box { id: Id; state: State; line: string }
export function stateBoxes(p: Project, g: Graph, m: Machine): StateBox[] {
  return Object.keys(m.states).sort().map(id => { const state = m.states[id]!, line = stateLine(p, g, state); return { id, state, line, x: state.at[0], y: state.at[1], w: stateWidth(state, line), h: STATE_H }; });
}
/** The drawing of a machine: its states, room for the first arrow on the left, and the labels of arrows that bend out. On the grid, so nothing moves by a part of a pixel when it grows. */
export function drawingBox(p: Project, m: Machine, states: StateBox[]): Box {
  if (!states.length) return { x: 0, y: 0, w: 240, h: 112 };
  const l = arrowShapes(p, m, states, states.map(s => s.id)).map(a => a.box), down = (v: number) => Math.floor(v / GRID) * GRID, up = (v: number) => Math.ceil(v / GRID) * GRID;
  const x = down(Math.min(...states.map(s => s.x - 56), ...l.map(s => s.x - 12))), y = down(Math.min(...states.map(s => s.y - 40), ...l.map(s => s.y - 12)));
  return { x, y, w: Math.max(240, up(Math.max(...states.map(s => s.x + s.w + 24), ...l.map(s => s.x + s.w + 12))) - x), h: Math.max(96, up(Math.max(...states.map(s => s.y + s.h + 32), ...l.map(s => s.y + s.h + 12))) - y) };
}
/** The drawing inside its node: it stands beside the pins, and goes below them only where it would lie on them. */
function nodeDrawing(p: Project, m: Machine, states: StateBox[], ins: PinSpec[], outs: PinSpec[]): Box {
  const d = drawingBox(p, m, states), letters = (l: PinSpec[]) => Math.max(0, ...l.map(x => pinName(x.name).length)) * 7.4, left = ins.length ? letters(ins) + 26 : 0, right = outs.length ? letters(outs) + 26 + VALUE_W : 0;
  const w = Math.max(d.w, Math.ceil(Math.max(320, left + right + 24) / GRID) * GRID);
  let y = d.y;
  for (const b of [...states, ...arrowShapes(p, m, states, states.map(s => s.id)).flatMap(a => [a.box, ...a.way])]) {
    if (b.x < d.x + left) y = Math.min(y, b.y - 10 - ins.length * ROW);
    if (b.x + b.w > d.x + w - right) y = Math.min(y, b.y - 10 - outs.length * ROW);
  }
  y = Math.floor(y / GRID) * GRID;
  return { x: d.x, y, w, h: Math.max(d.y + d.h - y, Math.max(ins.length, outs.length) * ROW + 8) };
}
/** A place for a new state that lies on no other one: the nearest to where it was asked. */
export function freePlace(boxes: readonly Box[], x: number, y: number, w: number, h = STATE_H): XY {
  const free = (a: number, b: number) => !boxes.some(o => over({ x: a - 12, y: b - 12, w: w + 24, h: h + 24 }, o)), s: XY = [snap(x), snap(y)];
  if (free(...s)) return s;
  const around: [number, number, number][] = [];
  for (let i = -24; i <= 24; i++) for (let j = -24; j <= 24; j++) around.push([i * 16, j * 16, Math.hypot(i, j)]);
  const to = around.sort((a, b) => a[2] - b[2] || b[1] - a[1] || b[0] - a[0]).find(([i, j]) => free(s[0] + i, s[1] + j));
  return to ? [s[0] + to[0], s[1] + to[1]] : [snap(Math.max(...boxes.map(b => b.x + b.w)) + 32), s[1]];
}

/** How large a name may be when all of it is to stand in this room, broken between words. Letters are counted, not measured. */
export function nameSize(name: string, w: number, h: number, most = 40): number {
  const words = name.split(/\s+/).filter(Boolean);
  for (let s = most; s > 9; s--) {
    const line = Math.floor(w / (s * 0.6)); let lines = 1, at = 0;
    for (const x of words) { if (at && at + 1 + x.length > line) { lines++; at = 0; } at += (at ? 1 : 0) + x.length; }
    if (lines * s * 1.12 <= h && words.every(x => x.length <= line)) return s;
  }
  return 9;
}

// ── a note: words without a box ──
export const NOTE_LEAST = 120, NOTE_MOST = 900;
export const noteText = (n: GraphNode): string => (typeof n.set?.Text === 'string' ? n.set.Text : '');
export const noteWidth = (n: GraphNode): number => (typeof n.set?.Width === 'number' ? clamp(n.set.Width, NOTE_LEAST, NOTE_MOST) : 260);
/** How large a Note is. Letters are counted, not measured, as for a state: 7 px each, lines of 20 px, broken between words. */
export function noteBox(text: string, width: number): { w: number; h: number } {
  const most = Math.max(1, Math.floor((width - 16) / 7));
  let lines = 0;
  for (const part of text.split('\n')) { let at = 0; lines++; for (const word of part.split(' ')) { if (at && at + 1 + word.length > most) { lines++; at = 0; } at += (at ? 1 : 0) + word.length; while (at > most) { lines++; at -= most; } } }
  return { w: width, h: lines * 20 + 8 };
}

// ── nodes ───────────────────────────────────────────────────────────
/** Not shown on the node: a file is already the value of its output, and which screen it is, its name says. The inspector has them. Neither is how a thing on a puck page looks and where it stands: the page itself shows that. Nor the line a strip reads on a picture. */
const LOOKS = ['Place', 'Size', 'Shape', 'Colour', 'Look', 'Faces', 'Min', 'Max', 'In', 'Layout', 'Distance', 'Angle', 'Span', 'Gap'], SELDOM = ['Button Size', 'Turn With Puck', 'Words At', 'Title Letters', 'Text Letters', 'Side'], onPuck = (l: PinSpec[] | undefined) => !!l?.some(s => s.name === 'On Page' || s.name === 'Faces');
/** Seldom used, and as it was made: the Inspector has it. As the pins under the dots. */
const seldomSet = (s: PinSpec, node: GraphNode, all: PinSpec[] | undefined) => !!s.optional && (s.kind === 'choice' || s.kind === 'switch') && !onPuck(all) && node.set?.[s.name] === undefined;
const quiet = (s: PinSpec, node: GraphNode, all: PinSpec[] | undefined) => (node.use === 'artlux/led-strip@1' && ['From', 'To', 'Width'].includes(s.name)) || (hasCode(node.use) && ['Code', 'Pins'].includes(s.name)) || (node.use === PD_SOUND && s.name === 'Patch') || unused(s, node) || seldomSet(s, node, all) || ((LOOKS.includes(s.name) || s.optional && (SELDOM.includes(s.name) || s.name.startsWith('Icon Path'))) && onPuck(all)) || s.kind === 'content' || s.name === 'Output' || ((s.name === 'On Page' || (s.name === 'Tracks' && node.use === 'artlux/timeline@1')) && !node.set?.[s.name]);
/** The screen says them. */
export const unused = (s: PinSpec, node: GraphNode): boolean => node.set?.Size === AS_SCREEN && (s.name === 'Width' || s.name === 'Height');
/** The rows of the left edge that every frame has: `Key` | Index, `Count` | Count, and start. */
const OWN_ROWS = 3;
const rowsIn = (part: Part): Map<string, number> => new Map([[KEY, 0], [INDEX, 0], [COUNT, 1], ['start', 2], ...part.inputs.map((x, i) => [x.name, OWN_ROWS + i] as [string, number])]);
/** An event has its list below it, on the outer side only. */
const rowsOut = (part: Part): Map<string, number> => { let n = 0; return new Map(part.outputs.flatMap(x => (x.kind === 'event' && !x.edge ? [[x.name, n++], [indexOfEvent(x.name), n++]] : [[x.name, n++]]) as [string, number][])); };
let deep = 0;
/** How much room a frame has inside: what was dragged, what stands there, and its longer edge. */
export function frameRoom(p: Project, part: Part, pins: PinsOf = libraryPins, lib?: Library, folds?: Folds): { w: number; h: number } {
  const path = `block:${part.id}`;
  // A file may hold a frame that stands in itself.
  if (deep > 20) return { w: part.region!.size[0], h: part.region!.size[1] };
  deep++;
  try { const r = roomInside(p, part, id => { const b = nodeBox(p, path, part.graph, id, pins, lib, folds); return { w: b.w, h: b.h }; }); return { w: r.x + r.w, h: Math.max(r.y + r.h, ROW * (1 + Math.max(OWN_ROWS + part.inputs.length, rowsOut(part).size))) }; } finally { deep--; }
}
export function nodeBox(p: Project, path: string, g: Graph, id: Id, pins: PinsOf = libraryPins, lib?: Library, folds?: Folds): NodeBox {
  const frame = regionOf(p, g.nodes[id]!.use), around = g.nodes[id]!.use === 'in' || g.nodes[id]!.use === 'out' ? regionOf(p, path) : undefined;
  if (around) return edgeBox(p, path, g, id, around, pins, lib, folds);
  const box = plainBox(p, path, g, id, pins, lib, folds), folded = folds?.[`${path} ${id}`] === false;
  if (!frame) return box;
  const kind = frame.region!.kind, spec = pinsOfNode(p, path, id, pins) ?? { in: [], out: [] }, from = sources(g), used = new Set(g.wires.filter(w => w.from[0] === id).map(w => w.from[1])), room = frameRoom(p, frame, pins, lib, folds), left = rowsIn(frame), right = rowsOut(frame);
  if (folded) return { ...box, kind: REGION_NAMES[kind], frame: { kind, part: frame.id, room, folded }, sig: `${box.sig} folded` };
  const row = (side: 'in' | 'out', pin: PinSpec, i: number, wired: boolean): Row => ({ side, pin, wired, y: HEAD + i * ROW + ROW / 2 });
  const rows = [...spec.in.map(x => row('in', x, left.get(x.name) ?? 0, from.has(pinKey(id, x.name)))), ...spec.out.map(x => row('out', x, right.get(x.name) ?? 0, used.has(x.name)))];
  return { ...box, kind: REGION_NAMES[kind], rows, frame: { kind, part: frame.id, room, folded }, w: room.w + 2 * REGION_EDGE, h: REGION_HEAD + room.h, sig: JSON.stringify([box.title, rows, kind, room]) };
}
function edgeBox(p: Project, path: string, g: Graph, id: Id, part: Part, pins: PinsOf, lib?: Library, folds?: Folds): NodeBox {
  const node = g.nodes[id]!, into = node.use === 'in', at = into ? rowsIn(part) : rowsOut(part), spec = pinsOfNode(p, path, id, pins) ?? { in: [], out: [] }, room = frameRoom(p, part, pins, lib, folds), used = new Set(g.wires.map(w => (into ? w.from : w.to)).filter(r => r[0] === id).map(r => r[1]));
  const rows: Row[] = (into ? spec.out : spec.in).map(pin => ({ side: into ? 'out' : 'in', pin, wired: used.has(pin.name), y: HEAD + (at.get(pin.name) ?? 0) * ROW + ROW / 2 }));
  rows.push({ side: 'new', pin: { name: '', kind: 'number' }, wired: false, y: HEAD + (into ? OWN_ROWS + part.inputs.length : at.size) * ROW + ROW / 2 });
  return { id, node, title: into ? 'In' : 'Out', kind: into ? 'In' : 'Out', bracket: '', family: 'edge', enter: false, rows, played: [], edge: into ? 'in' : 'out', x: into ? -REGION_EDGE : room.w, y: -REGION_HEAD, w: REGION_EDGE, h: REGION_HEAD + room.h, sig: JSON.stringify([rows, room, part.region, part.inputs.map(x => x.edge), part.outputs.map(x => x.edge)]) };
}
function plainBox(p: Project, path: string, g: Graph, id: Id, pins: PinsOf, lib?: Library, folds?: Folds): NodeBox {
  const node = g.nodes[id]!, spec = pinsOfNode(p, path, id, pins) ?? { in: [], out: [] }, from = sources(g), used = new Set(g.wires.filter(w => w.from[0] === id).map(w => w.from[1]));
  const played = playedBy(g).get(id) ?? [], auto = node.use === 'automata', rows: Row[] = [], y = (i: number) => HEAD + i * ROW + ROW / 2;
  const put = (side: Row['side'], pin: PinSpec, i: number, wired = false) => rows.push({ side, pin, wired, y: y(i) });
  const reached = (pin: PinSpec) => from.has(pinKey(id, pin.name)), kept = (pin: PinSpec) => !auto && pin.group !== undefined, ins = spec.in.filter(pin => !pin.optional || kept(pin) || reached(pin)), groups: GroupRow[] = [];
  let n = 0;
  // A group stands where its first pin does, with the others under it.
  const all = (side: 'in' | 'out', pins: PinSpec[], wired: (pin: PinSpec) => boolean) => pins.forEach((pin, i) => {
    if (!kept(pin)) return put(side, pin, n++, wired(pin));
    if (pins.findIndex(x => x.group === pin.group) !== i) return;
    const name = pin.group!, of = pins.filter(x => x.group === name), open = folds?.[groupKey(path, id, side, name)] === true, at = n++;
    groups.push({ side, name, many: of.length, y: y(at), open, wired: of.some(wired) });
    for (const x of of) if (open) put(side, x, n++, wired(x)); else rows.push({ side, pin: x, wired: wired(x), y: y(at), closed: true });
  });
  all('in', ins, reached);
  // Of an IOBox: the value alone. What arrives counts more than what the hand wrote.
  const boxed = (s: PinSpec) => node.use === IO_BOX && (s.name !== writtenIn(node.set ?? {}).name || ins.some(reached) || 'channel' in (node.in?.Input ?? {}));
  // A block that a state plays gives its outputs through the Automata only: showing them here would invite a wire that is refused.
  const outs = spec.out.filter(o => used.has(o.name) || (!played.length && (!o.optional || kept(o))));
  if (auto) { outs.forEach((pin, i) => put('out', pin, i, used.has(pin.name))); n = 0; }
  else {
    for (const s of spec.set ?? []) if (!quiet(s, node, spec.set) && !boxed(s)) put('set', s, n++);
    all('out', outs, o => used.has(o.name));
  }
  // The edge of a part has a free place: a wire dropped there makes a new input or output.
  if (node.use === 'in' || node.use === 'out') put('new', { name: '', kind: 'number' }, n++);
  if (node.use.startsWith('block:')) n++;
  // After all the others, under the lower edge.
  const under = [...spec.in.filter(pin => !ins.includes(pin)).map(pin => ['in', pin] as const), ...(played.length ? [] : spec.out.filter(o => !outs.includes(o))).map(pin => ['out', pin] as const)];
  under.forEach(([side, pin], i) => rows.push({ side, pin, wired: false, y: y(n + i), hidden: true }));
  const states = auto && node.machine ? stateBoxes(p, g, node.machine) : undefined, machine = states && nodeDrawing(p, node.machine!, states, spec.in, outs);
  const title = nodeName(p, node, id), box = {
    id, node, title, kind: kindName(node.use, lib), bracket: bracket(node.use, lib), family: family(node.use, lib), enter: auto || isPart(node.use), rows, ...(groups.length && { groups }), played, ...(machine && { machine }),
    x: node.at[0], y: node.at[1], w: machine?.w ?? NODE_W, h: HEAD + n * ROW + (machine?.h ?? 0),
  };
  const live = lookOf(node), look = live && { h: lookHeight(live.ratio), open: live.open, pin: live.pin };
  if (look) Object.assign(box, { look, ...(look.open && { h: box.h + look.h }) });
  if (node.use === NOTE) Object.assign(box, { rows: [], ...noteBox(noteText(node), noteWidth(node)) });
  return { ...box, sig: JSON.stringify([title, rows, groups, played, machine, look, states?.map(s => s.line)]) };
}
/** `before`: boxes that did not change stay the same objects. */
export function layout(p: Project, path: string, g: Graph, before?: ReadonlyMap<Id, NodeBox>, pins?: PinsOf, lib?: Library, folds?: Folds): Map<Id, NodeBox> {
  return new Map(Object.keys(g.nodes).sort().map(id => { const b = nodeBox(p, path, g, id, pins, lib, folds), old = before?.get(id); return [id, old && old.node === b.node && old.sig === b.sig ? old : b]; }));
}
const over = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const GAP = 40;
/** After an edit, for each Automata whose drawing changed: its states stay where they are on the canvas, whatever side it grew on, and its neighbours step aside by as much. These moves come with the edit, so it is one step to undo. */
export function settle(before: Project, after: Project, pins?: PinsOf, lib?: Library): Edit[] {
  const out: Edit[] = [];
  if (before.blocks === after.blocks && before.pucks === after.pucks && before.root === after.root && before.channels === after.channels) return out;
  const old = new Map(graphs(before).map(g => [g.path, g.graph])), parts = before.blocks !== after.blocks || before.pucks !== after.pucks;
  for (const { path, graph } of graphs(after)) {
    const was = old.get(path), moved = new Map<Id, XY>(), framed = (n: GraphNode) => !!regionOf(after, n.use);
    if (!was) continue;
    // A block that no state plays any more shows its outputs, a part with a new input is longer, and a wire at an optional pin gives it a row: what stands below goes down by as much.
    if (parts || was !== graph) for (const id of Object.keys(graph.nodes).sort()) {
      const n = graph.nodes[id]!, n0 = Object.hasOwn(was.nodes, id) ? was.nodes[id]! : undefined;
      if (!n0 || framed(n) || path !== 'root' && (n.use === 'in' || n.use === 'out') && regionOf(after, path) || !(isPart(n.use) || n.use === 'in' || n.use === 'out' || (s => !!s && [...s.in, ...s.out].some(x => x.optional))(pinsOfNode(after, path, id, pins ?? libraryPins))) || n.at[0] !== n0.at[0] || n.at[1] !== n0.at[1]) continue;
      const a = nodeBox(before, path, was, id, pins, lib), b = nodeBox(after, path, graph, id, pins, lib), by = b.h - a.h;
      if (by <= 0) continue;
      const at = (i: Id): XY => moved.get(i) ?? graph.nodes[i]!.at, y0 = at(id)[1], others = [...layout(after, path, graph, undefined, pins, lib).values()].filter(x => x.id !== id).map(x => ({ ...x, x: at(x.id)[0], y: at(x.id)[1] }));
      const below = others.filter(o => o.y >= y0 + a.h && o.x < b.x + b.w && o.x + o.w > b.x);
      if (below.some(o => o.y < y0 + b.h + 16)) for (const o of below) moved.set(o.id, [o.x, o.y + by]);
    }
    // A frame that is new needs its edges beside what it was put around, or more room than any other node.
    const came = Object.keys(graph.nodes).filter(id => !Object.hasOwn(was.nodes, id)), born = came.length === 1 && framed(graph.nodes[came[0]!]!) ? came[0]! : undefined, gone = born === undefined ? null : bounds(Object.keys(was.nodes).filter(id => !Object.hasOwn(graph.nodes, id)).map(id => nodeBox(before, path, was, id, pins, lib)));
    for (const id of Object.keys(graph.nodes).sort()) {
      const n = graph.nodes[id]!, n0 = Object.hasOwn(was.nodes, id) ? was.nodes[id]! : undefined;
      if (id !== born && (!n.machine || !n0?.machine) && !(n0 && framed(n) && regionOf(before, n0.use)) || id !== born && (!n0 || n.at[0] !== n0.at[0] || n.at[1] !== n0.at[1])) continue;
      const a = id === born ? { ...nodeBox(after, path, graph, id, pins, lib), ...(gone ?? { w: NODE_W, h: HEAD }), machine: undefined } : nodeBox(before, path, was, id, pins, lib), b = nodeBox(after, path, graph, id, pins, lib), o = id === born ? [0, 0] as XY : machineOrigin(a), q = id === born ? o : machineOrigin(b);
      const me = { x: b.x + o[0] - q[0], y: b.y + o[1] - q[1], w: b.w, h: b.h };
      if (me.x === a.x && me.y === a.y && me.w === a.w && me.h === a.h) continue;
      const at = (i: Id): XY => moved.get(i) ?? graph.nodes[i]!.at, others = [...layout(after, path, graph, undefined, pins, lib).values()].filter(x => x.id !== id).map(x => ({ id: x.id, x: at(x.id)[0], y: at(x.id)[1], w: x.w, h: x.h }));
      if (me.x !== b.x || me.y !== b.y) moved.set(id, [me.x, me.y]);
      const near = { x: me.x - GAP, y: me.y - GAP, w: me.w + 2 * GAP, h: me.h + 2 * GAP }, push = (by: number, beyond: (o: Box) => boolean, x: number, y: number) => {
        if (by <= 0 || !others.some(o => beyond(o) && over(o, near))) return;
        for (const o of others) if (beyond(o)) { const p = at(o.id); moved.set(o.id, [p[0] + x * by, p[1] + y * by]); }
      };
      const wide = (o: Box) => o.x < near.x + near.w && o.x + o.w > near.x;
      push(me.x + me.w - a.x - a.w, o => o.x >= a.x + a.w, 1, 0);
      push(a.x - me.x, o => o.x + o.w <= a.x, -1, 0);
      push(me.y + me.h - a.y - a.h, o => o.y >= a.y + a.h && wide(o), 0, 1);
      push(a.y - me.y, o => o.y + o.h <= a.y && wide(o), 0, -1);
    }
    for (const [id, at] of moved) if (at[0] !== graph.nodes[id]!.at[0] || at[1] !== graph.nodes[id]!.at[1]) out.push({ do: 'moveNode', graph: path, id, at });
  }
  return out;
}
/** From the machine's own coordinates to those of the canvas. */
export const machineOrigin = (b: NodeBox): XY => (b.machine ? [b.x - b.machine.x, b.y + b.h - b.machine.h - b.machine.y] : [b.x, b.y]);
export function socket(b: NodeBox | undefined, side: 'in' | 'out', pin: string): XY | null {
  const r = b?.rows.find(r => r.side === side && r.pin.name === pin);
  return b && r ? [b.x + (side === 'out' ? b.w : 0), b.y + r.y] : null;
}
export const wireId = (w: { from: PinRef; to: PinRef }) => JSON.stringify([w.from, w.to]);

// ── curves ──────────────────────────────────────────────────────────
const n = (v: number) => +v.toFixed(1), at = (p: XY) => `${n(p[0])},${n(p[1])}`;
/** Left to right. One that must go back passes below, so it is seen as what it is. */
export function wirePath(a: XY, b: XY): string {
  if (b[0] < a[0] + 10) { const m = Math.max(a[1], b[1]) + 70; return `M${at(a)}C${at([a[0] + 70, a[1]])} ${at([a[0] + 70, m])} ${at([(a[0] + b[0]) / 2, m])}S${at([b[0] - 70, b[1]])} ${at(b)}`; }
  const d = Math.max(36, Math.abs(b[0] - a[0]) * 0.45);
  return `M${at(a)}C${at([a[0] + d, a[1]])} ${at([b[0] - d, b[1]])} ${at(b)}`;
}
export interface ArrowShape { id: Id; arrow: Arrow; d: string; label: XY; /** The place of the label, and points along the arrow. */ box: Box; way: Box[]; text: string; /** Its place among those that leave the same state, when there are several: the first that is ready wins. */ order?: number }
type Curve = (t: number) => XY;
function between(a: Box, b: Box, bend: number): { d: string; at: Curve } {
  const p: XY = [a.x + a.w / 2, a.y + a.h / 2], q: XY = [b.x + b.w / 2, b.y + b.h / 2], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1;
  const m: XY = [(p[0] + q[0]) / 2 - (dy / L) * bend, (p[1] + q[1]) / 2 + (dx / L) * bend];
  const cut = (c: XY, box: Box): XY => { const x = m[0] - c[0], y = m[1] - c[1], s = Math.min((box.w / 2 + 5) / Math.abs(x || 1e-6), (box.h / 2 + 5) / Math.abs(y || 1e-6)); return [c[0] + x * s, c[1] + y * s]; };
  const s = cut(p, a), e = cut(q, b);
  return { d: `M${at(s)}Q${at(m)} ${at(e)}`, at: t => [(1 - t) ** 2 * s[0] + 2 * t * (1 - t) * m[0] + t * t * e[0], (1 - t) ** 2 * s[1] + 2 * t * (1 - t) * m[1] + t * t * e[1]] };
}
/** Back to the same state: a loop above it. */
function loop(a: Box, k: number): { d: string; at: Curve } {
  const x = a.x + a.w / 2, y = a.y - 5, up = 44 + k * 26, w = 26 + k * 10;
  return { d: `M${at([x - 14, y])}C${at([x - w - 14, y - up])} ${at([x + w + 14, y - up])} ${at([x + 14, y])}`, at: () => [x, y - up * 0.75] };
}
export const labelWidth = (text: string) => text.length * 6.9 + 20;
const cross = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** Every arrow with its label. Several between the same two are spread; a label looks for a free place along its arrow. */
export function arrowShapes(p: Project, m: Machine, boxes: readonly Box[], ids: readonly Id[]): ArrowShape[] {
  const by = new Map(ids.map((id, i) => [id, boxes[i]!])), done: Box[] = [], out: ArrowShape[] = [];
  for (const arrow of m.arrows) {
    const a = by.get(arrow.from), b = by.get(arrow.to);
    if (!a || !b) continue;
    const twins = m.arrows.filter(x => x.from === arrow.from && x.to === arrow.to), k = twins.indexOf(arrow), back = arrow.from !== arrow.to && m.arrows.some(x => x.from === arrow.to && x.to === arrow.from);
    const c = arrow.from === arrow.to ? loop(a, k) : between(a, b, (back ? 34 : 0) + k * (back ? 52 : 44)), order = rivals(m, arrow).indexOf(arrow) + 1, text = whenText(p, arrow);
    const w = labelWidth(text) + (order ? 14 : 0), spot = (t: number) => { const [x, y] = c.at(t); return { x: x - w / 2, y: y - 10, w, h: 20 }; };
    let best = back ? 0.36 : 0.5, cost = Infinity;
    for (const t of back ? [0.36, 0.5, 0.28, 0.62, 0.72] : [0.5, 0.4, 0.6, 0.3, 0.7]) {
      const s = spot(t), v = [...done, ...boxes].reduce((sum, o) => sum + cross(s, o), 0);
      if (v < cost - 1) { cost = v; best = t; }
      if (!v) break;
    }
    done.push(spot(best));
    out.push({ id: arrow.id, arrow, d: c.d, label: c.at(best), box: spot(best), way: [0.1, 0.3, 0.5, 0.7, 0.9].map(t => { const [x, y] = c.at(t); return { x: x - 4, y: y - 4, w: 8, h: 8 }; }), text, ...(order && { order }) });
  }
  return out;
}

// ── the view ────────────────────────────────────────────────────────
export interface Cam { x: number; y: number; z: number }
export function bounds(boxes: Iterable<Box>): Box | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of boxes) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
export function fit(b: Box | null, w: number, h: number, max = 1.25, /** Free around it. */ free = 48): Cam {
  if (!b) return { z: 1, x: 60, y: 60 };
  const z = clamp(Math.min((w - free) / b.w, (h - free) / b.h), 0.15, max);
  return { z, x: (w - b.w * z) / 2 - b.x * z, y: (h - b.h * z) / 2 - b.y * z };
}
/** The text of a node can be read. Smaller than the window when that is enough, else around `focus`. */
export function readable(b: Box | null, focus: Box | null, w: number, h: number): Cam {
  const all = fit(b, w, h);
  if (!b || all.z >= READ) return all;
  const f = focus && (b.w * READ > w * 1.25 || b.h * READ > h * 1.25) ? focus : b, z = f === b ? READ : clamp(fit(f, w, h).z, READ, 0.9), side = (at: number, size: number, room: number) => (f === b || size * z <= room ? (room - size * z) / 2 : 24) - at * z;
  return { z, x: side(f.x, f.w, w), y: side(f.y, f.h, h) };
}
/** Where to look first: everything, as long as the names can be read. A larger piece is shown from the start of its flow, on the left. */
export function opening(b: Box | null, start: Box | null, w: number, h: number): Cam {
  const all = fit(b, w, h);
  if (!b || all.z >= NAMES) return all;
  const z = READ, s = start ?? b, y = b.h * z <= h - 48 ? (h - b.h * z) / 2 - b.y * z : Math.min(24 - b.y * z, h / 2 - (s.y + s.h / 2) * z);
  return { z, x: b.w * z <= w - 48 ? (w - b.w * z) / 2 - b.x * z : 24 - b.x * z, y };
}
export const zoomAt = (c: Cam, x: number, y: number, by: number): Cam => { const z = clamp(c.z * by, 0.15, 2.5); return { z, x: x - ((x - c.x) * z) / c.z, y: y - ((y - c.y) * z) / c.z }; };
/** The upstream and downstream of a wire: what makes its value, and what it moves. Events are not values, so they stop there. */
export function flowOf(g: Graph, wire: string, isEvent: (from: PinRef) => boolean, /** Of a cable: all it holds. */ ids: readonly string[] = [wire]): Set<string> {
  const lit = new Set(ids), of = g.wires.filter(x => lit.has(wireId(x)) && !isEvent(x.from)), up = new Set<Id>(), down = new Set<Id>();
  const go = (id: Id, dir: 'from' | 'to', seen: Set<Id>) => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const x of g.wires) if (x[dir][0] === id && !isEvent(x.from)) { lit.add(wireId(x)); go(x[dir === 'from' ? 'to' : 'from'][0], dir, seen); }
  };
  for (const w of of) { go(w.from[0], 'to', up); go(w.to[0], 'from', down); }
  return lit;
}
