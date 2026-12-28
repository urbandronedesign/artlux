// Reading a project the way the canvas shows it: where one is, what a thing is called, who uses what. Pure.
import { canSplit, CHANNEL_NODE, LIBRARY, NEW_FADE, libraryPins, REF_KINDS, pageNames, SENDERS } from '@artlux/ix-contracts';
import type { Arrow, Channel, Cond, CondLine, Edit, Graph, Id, LibraryPins, Machine, MachinePath, Output, PinKind, PinRef, PinSpec, PinsOf, Problem, Project, PuckId, RefKind, State, Value, Visit, Wire } from '@artlux/ix-contracts';
import type { Viewer } from './viewers.tsx';
import { applyEdits, graphAt, graphs, machines, nodeName, pinsOfNode, regionOf, splitUse, writesChannel } from '@artlux/ix-project';
export { graphAt, nodeName, splitUse };

/** Where a pane is. `trail`: the nodes entered one after the other, so *StonesEvening* and *Stones* are two places with one graph. */
export type Place = { at: 'graph'; trail: Id[]; machine?: { node: Id; inside: Id[] } } | { at: Page } | ({ at: 'look' } & Viewer);
/** What is beside the canvas, as in the rail. `dock`: it can also lie next to the nodes, and then its key takes it there. */
export const PAGES = [{ at: 'puck', name: 'Controls', key: 'p', dock: false }, { at: 'logic', name: 'Logic', key: 'l', dock: false }, { at: 'channels', name: 'Channels', key: 'c', dock: true }, { at: 'content', name: 'Content', key: 'a', dock: true }, { at: 'table', name: 'Table', key: 'e', dock: true }, { at: 'outputs', name: 'Outputs', key: 'o', dock: true }, { at: 'mapping', name: 'Mapping', key: 'g', dock: true }, { at: 'timeline', name: 'Timeline', key: 'm', dock: true }, { at: 'show', name: 'Show', key: 'w', dock: true }, { at: 'code', name: 'Code', key: 'k', dock: true }] as const;
export type Page = (typeof PAGES)[number]['at'];
export type Docked = Extract<(typeof PAGES)[number], { dock: true }>['at'];
export const ROOT: Place = { at: 'graph', trail: [] };

/** Never `rec[k]`: an id such as `toString` would find something on every object. */
export const own = <T>(rec: Record<string, T> | undefined, k: string): T | undefined => (rec && Object.hasOwn(rec, k) ? rec[k] : undefined);
export const partOf = (p: Project, use: string) => { const [kind, id] = splitUse(use); return kind === 'block' ? own(p.blocks, id) : kind === 'puck' ? own(p.pucks, id) : undefined; };
export const isPart = (use: string) => use.startsWith('block:') || use.startsWith('puck:');

export interface Here { trail: Id[]; path: string; graph: Graph; machine?: { at: MachinePath; machine: Machine } }
/** A place after any edit: what is gone is left, one step at a time, so an undo never leaves the author nowhere. */
export function resolve(p: Project, place: Extract<Place, { at: 'graph' }>): Here {
  const trail: Id[] = [];
  let path = 'root', graph = p.root;
  for (const id of place.trail) {
    const use = own(graph.nodes, id)?.use, next = use !== undefined && isPart(use) ? graphAt(p, use) : undefined;
    if (!next) return { trail, path, graph };
    trail.push(id); path = use!; graph = next;
  }
  const top = place.machine && own(graph.nodes, place.machine.node)?.machine;
  if (!top) return { trail, path, graph };
  let machine: Machine = top;
  const inside: Id[] = [];
  for (const s of place.machine!.inside) { const next: Machine | undefined = own(machine.states, s)?.inside; if (!next) break; inside.push(s); machine = next; }
  return { trail, path, graph, machine: { at: { graph: path, node: place.machine!.node, inside }, machine } };
}
export const placeOf = (h: Here): Place => ({ at: 'graph', trail: h.trail, ...(h.machine && { machine: { node: h.machine.at.node, inside: h.machine.at.inside ?? [] } }) });
export function up(place: Place): Place {
  if (place.at !== 'graph') return ROOT;
  const m = place.machine;
  if (m) return { at: 'graph', trail: place.trail, ...(m.inside.length && { machine: { node: m.node, inside: m.inside.slice(0, -1) } }) };
  return { at: 'graph', trail: place.trail.slice(0, -1) };
}
export function machineAt(p: Project, at: MachinePath): Machine | undefined {
  let m = own(graphAt(p, at.graph)?.nodes, at.node)?.machine;
  for (const s of at.inside ?? []) m = own(m?.states, s)?.inside;
  return m;
}
export const samePath = (a: MachinePath, b: MachinePath) => a.graph === b.graph && a.node === b.node && (a.inside ?? []).join('/') === (b.inside ?? []).join('/');

// ── names ───────────────────────────────────────────────────────────
export type Library = Record<string, LibraryPins>;
export function kindName(use: string, lib: Library = LIBRARY): string {
  const [kind] = splitUse(use);
  return ({ block: 'Block', puck: 'Puck', automata: 'Automata', in: 'In', out: 'Out' } as Record<string, string>)[kind] ?? own(lib, use)?.name ?? use;
}
export const category = (use: string, lib: Library = LIBRARY): string => ({ block: 'Blocks', puck: 'Controls', automata: 'Logic', in: 'Block', out: 'Block' } as Record<string, string>)[splitUse(use)[0]] ?? own(lib, use)?.category ?? 'missing';
/** The word in brackets, only where two nodes have the same name: Transform (SRT) [2D] and [3D]. */
export function bracket(use: string, lib: Library = LIBRARY): string { const l = own(lib, use); return l && Object.keys(lib).some(k => k !== use && lib[k]!.name === l.name) ? l.category : ''; }
/** It names a file. */
export const namesFile = (use: string, lib: Library = LIBRARY): boolean => !!own(lib, use)?.set?.some(s => s.kind === 'content');
/** What *Otherwise* of a PuckPage offers: no page, then the pages of that puck UI. */
export const otherPages = (g: Graph | undefined): [string, string][] => [['', 'nothing'], ...(g ? [...pageNames(g)].sort().map((s): [string, string] => [s, s]) : [])];
export const NOTE = 'artlux/note@1';
export type Family = 'content' | 'puck' | 'block' | 'logic' | 'room' | 'value' | 'edge' | 'note' | 'length';
export function family(use: string, lib: Library = LIBRARY): Family {
  const kind = splitUse(use)[0], puck = own(lib, use)?.place === 'puck' || use === 'artlux/button@1';
  return kind === 'block' ? 'block' : kind === 'puck' ? 'puck' : kind === 'automata' ? 'logic' : kind === 'in' || kind === 'out' ? 'edge' : use === NOTE ? 'note' : use === 'artlux/film-info@1' ? 'length' : outputKind(use) ? 'room' : puck ? 'puck' : namesFile(use, lib) || use === 'artlux/transform-video@1' ? 'content' : 'value';
}
/** Keys as this computer names them: Ctrl+Z, and on a Mac ⌘Z. Redo is ⇧⌘Z there; both are heard everywhere. */
export const keyText = (s: string, mac = /^(Mac|iP)/.test(globalThis.navigator?.platform ?? '')): string => (mac ? s.replace('Ctrl+Y', '⇧⌘Z').replace('Ctrl+', '⌘') : s);
/** `start` and `finished` are written as the others: *Time Of Day*, *Start*. */
export const pinName = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** What stands at a pin when the mouse rests on its name. */
export const tipOf = (p: PinSpec): string => (p.about ? `${pinName(p.name)}: ${p.about}` : pinName(p.name));
export const about = (use: string, lib: Library = LIBRARY): string => ({
  block: 'A block of the Experience, with a patch inside. Drop it on an Automata: a state will play it.', puck: 'What is drawn around a puck, with its own logic.',
  automata: 'All the logic: states and arrows. One state is active.', in: 'What this patch receives.', out: 'What this patch gives.',
} as Record<string, string>)[splitUse(use)[0]] ?? own(lib, use)?.about ?? 'This version does not have this node.';

/** Which outputs of the room a node of the room stands for. */
const OUTPUTS: Record<string, Output['kind']> = { 'artlux/ndi-sender@1': 'sender', 'artlux/spout-sender@1': 'sender', 'artlux/dmx-light@1': 'light', 'artlux/table@1': 'table', 'artlux/screen@1': 'screen', 'artlux/led-strip@1': 'strip' };
export const outputKind = (use: string) => own(OUTPUTS, use);
/** This node can give its picture to this output. */
export const fitsOutput = (use: string, o: Output | undefined): boolean => !!o && o.kind === outputKind(use) && (o.kind !== 'sender' || o.by === own(SENDERS, use));
/** One that nothing sends to yet. */
export function freeOutput(p: Project, use: string): Id | undefined {
  const taken = new Set(Object.values(p.root.nodes).map(n => n.set?.Output));
  return Object.keys(p.room.outputs).sort().find(o => fitsOutput(use, p.room.outputs[o]) && !taken.has(o));
}
/** A name for a new pin. Three are kept for the logic. */
export const freePin = (pins: readonly { name: string }[], name: string): string => { const taken = (s: string) => ['start', 'State', 'finished'].includes(s) || pins.some(p => p.name === s); let s = name; for (let i = 2; taken(s); i++) s = `${name} ${i}`; return s; };

/** Shapes of socket and wire: the kind is told by shape, never by colour (DESIGN-SYSTEM). */
export type Shape = 'ev' | 'pic' | 'list' | 'tf' | 'val' | RefKind;
export const isRefKind = (k: PinKind): k is RefKind => (REF_KINDS as PinKind[]).includes(k);
export const shapeOf = (k: PinKind): Shape => (k === 'event' ? 'ev' : k === 'picture' || k === 'content' ? 'pic' : k === 'list' ? 'list' : k === 'transform' ? 'tf' : isRefKind(k) ? k : 'val');

// ── the logic in words ──────────────────────────────────────────────
export const seconds = (ms: number) => `${+(ms / 1000).toFixed(ms < 10000 ? 2 : 1)} s`;
const OPS: Record<CondLine['op'], string> = { is: '=', not: '≠', above: '>', below: '<' };
export const valueText = (v: Value): string => (v === null ? 'nothing' : typeof v === 'boolean' ? (v ? 'on' : 'off') : typeof v === 'object' ? '…' : String(v));
const last = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const WHO = { this: 'this puck', other: 'other puck', any: 'a puck', every: 'every puck' };
export function lineText(p: Project, l: CondLine): string {
  const c = own(p.channels, l.channel), unit = c?.unit ? ` ${c.unit}` : '';
  return `${l.who ? `${WHO[l.who]} ` : ''}${c ? last(c.name) : '?'} ${OPS[l.op]} ${valueText(l.value)}${unit}`;
}
export const linesOf = (c: Cond): CondLine[] => ('all' in c ? c.all : c.any);
export const condText = (p: Project, c: Cond) => linesOf(c).map(l => lineText(p, l)).join('all' in c ? ' and ' : ' or ') || 'always';
/** The arrows that could leave the same state at the same moment, in the order in which they are looked at: the same event, the same time. The others never meet, so nothing is said of an order. */
export function rivals(m: Machine, a: Arrow): Arrow[] {
  const at = (w: Arrow['when']) => ('word' in w ? `word ${w.word}` : 'after' in w ? `after ${w.after}` : 'value' in w ? JSON.stringify(w.value) : Object.keys(w)[0]);
  const same = m.arrows.filter(x => x.from === a.from && at(x.when) === at(a.when));
  return same.length > 1 ? same : [];
}
export const lookedAt = (n: number) => `If several can leave at the same moment, this one is looked at ${['first', 'second', 'third'][n - 1] ?? `as number ${n}`}`;
export function whenText(p: Project, a: Arrow): string {
  const w = a.when, on = 'word' in w ? pinName(w.word) : 'after' in w ? `after ${seconds(w.after)}` : 'value' in w ? condText(p, w.value) : 'finished';
  return a.if ? `${on} · ${condText(p, a.if)}` : on;
}
export const setText = (p: Project, s: NonNullable<State['sets']>[number]) => {
  const n = last(own(p.channels, s.channel)?.name ?? '?');
  return 'add' in s ? `${n} ${s.add < 0 ? '−' : '+'}${Math.abs(s.add)}` : `${n} = ${valueText(s.to)}`;
};
/** The small line under the name of a state: what it plays, what it writes. */
export function stateLine(p: Project, g: Graph, s: State): string {
  const plays = s.play === undefined ? undefined : own(g.nodes, s.play);
  return [s.play === undefined ? '' : `▣ ${plays ? nodeName(p, plays, s.play!) : '?'}`, ...(s.sets ?? []).map(x => setText(p, x))].filter(Boolean).join(' · ');
}

// ── walking ─────────────────────────────────────────────────────────
export interface PlayedBy { node: Id; inside: Id[]; state: Id; name: string }
const played = new WeakMap<Graph, Map<Id, PlayedBy[]>>();
/** Which states play which block of this graph. */
export function playedBy(g: Graph): Map<Id, PlayedBy[]> {
  let r = played.get(g);
  if (r) return r;
  played.set(g, r = new Map());
  for (const node of Object.keys(g.nodes).sort()) for (const { machine, chain: inside } of g.nodes[node]!.machine ? machines(g.nodes[node]!.machine!) : [])
    for (const id of Object.keys(machine.states).sort()) { const s = machine.states[id]!; if (s.play !== undefined) r.set(s.play, [...(r.get(s.play) ?? []), { node, inside, state: id, name: s.name }]); }
  return r;
}
/** Blocks that a state played before, and none after. */
export function unplayed(before: Project, after: Project): string[] {
  const old = new Map(graphs(before).map(g => [g.path, g.graph]));
  return graphs(after).flatMap(({ path, graph }) => { const was = old.get(path); return !was || was === graph ? [] : [...playedBy(was).keys()].filter(id => own(graph.nodes, id) && own(was.nodes, id) && !playedBy(graph).has(id)).map(id => nodeName(after, graph.nodes[id]!, id)); });
}
/** What is said when a part gets a pin: it has it at each place where it is used. `node`: the one it was made on. */
export function pinText(p: Project, use: string, side: 'input' | 'output', pin: string, at?: { path: string; node: Id }): string {
  const all = usersOf(p, use), name = (u: { path: string; node: Id }) => nodeName(p, graphAt(p, u.path)!.nodes[u.node]!, u.node), me = at ? name(at) : partOf(p, use)?.name ?? '?';
  const others = all.filter(u => !(at && u.path === at.path && u.node === at.node)).map(name), named = [...new Set(others)].filter(n => n !== me);
  return `${me} has a new ${side}: ${pin}${all.length < 2 ? '' : named.length ? `, also on ${named.join(', ')}` : ', on each of its copies'}`;
}
const wired = new WeakMap<Graph, Map<string, PinRef[]>>();
export const pinKey = (node: Id, pin: string) => `${node}\n${pin}`;
/** What arrives on each input. */
export function sources(g: Graph): Map<string, PinRef[]> {
  let r = wired.get(g);
  if (r) return r;
  wired.set(g, r = new Map());
  for (const w of g.wires) { const k = pinKey(...w.to), l = r.get(k); if (l) l.push(w.from); else r.set(k, [w.from]); }
  return r;
}
/** One way from the project to a graph, for *show me where*. Null: no node uses that part. */
export function trailTo(p: Project, path: string, seen: string[] = []): Id[] | null {
  if (path === 'root') return [];
  for (const g of graphs(p)) if (!seen.includes(g.path)) for (const id of Object.keys(g.graph.nodes).sort()) if (g.graph.nodes[id]!.use === path) {
    const before = trailTo(p, g.path, [...seen, path]);
    if (before) return [...before, id];
  }
  return null;
}

export interface Use { path: string; node: Id; machine?: Id[]; state?: Id; arrow?: Id; writes: boolean; name: string; how: string }
/** Who reads or writes a channel. An invisible link must never be hard to find (channels.md §5). */
export function channelUses(p: Project, channel: Id): Use[] {
  const uses: Use[] = [], inCond = (c: Cond | undefined) => !!c && linesOf(c).some(l => l.channel === channel);
  for (const { path, graph } of graphs(p)) for (const id of Object.keys(graph.nodes).sort()) {
    const n = graph.nodes[id]!, title = (path === 'root' ? '' : `${partOf(p, path)!.name} › `) + nodeName(p, n, id);
    for (const [pin, v] of Object.entries(n.in ?? {})) if ('channel' in v && v.channel === channel) uses.push({ path, node: id, writes: false, name: title, how: pinName(pin) });
    if (n.set?.Channel === channel) { const writes = n.use !== CHANNEL_NODE || writesChannel(graph, id, n); uses.push({ path, node: id, writes, name: title, how: n.use !== CHANNEL_NODE ? 'turns it' : writes ? 'writes what arrives' : 'reads it' }); }
    for (const { machine, chain: inside } of n.machine ? machines(n.machine) : []) {
      for (const s of Object.keys(machine.states).sort()) if (machine.states[s]!.sets?.some(x => x.channel === channel)) uses.push({ path, node: id, machine: inside, state: s, writes: true, name: `${title} › ${machine.states[s]!.name}`, how: 'written on entering' });
      for (const a of machine.arrows) if (inCond(a.if) || ('value' in a.when && inCond(a.when.value))) uses.push({ path, node: id, machine: inside, arrow: a.id, writes: false, name: `${title} › ${own(machine.states, a.from)?.name ?? '?'}`, how: 'an arrow looks at it' });
    }
  }
  return uses;
}
export const usersOf = (p: Project, use: string) => graphs(p).flatMap(g => Object.keys(g.graph.nodes).filter(id => g.graph.nodes[id]!.use === use).map(node => ({ path: g.path, node })));

// ── what runs ───────────────────────────────────────────────────────
/** The run a trail shows now: of several, the one that started last. Undefined: it does not play. */
export function runOf(v: Visit | undefined, trail: Id[]): number | undefined {
  if (!v) return undefined;
  let at = 0;
  for (const node of trail) {
    let best: { id: number; since: number } | undefined;
    for (const r of Object.values(v.runs)) if (r.parent === at && r.node === node && (!best || r.since > best.since || (r.since === best.since && r.id < best.id))) best = r;
    if (!best) return undefined;
    at = best.id;
  }
  return v.runs[at] ? at : undefined;
}
/** An output that fired, as `<run>/<node>.<pin>`, and the pins it leaves its part by: the wire outside must light too, and those of the blocks it goes into. */
export function heard(p: Project, v: Visit, e: { run: number; node: Id; pin: string }): string[] {
  const out: string[] = [], todo = [e], seen = new Set<string>();
  for (let x = todo.pop(); x; x = todo.pop()) {
    const k = `${x.run}/${x.node}.${x.pin}`, run = v.runs[x.run], g = run && graphAt(p, run.part);
    if (seen.has(k)) continue;
    seen.add(k); out.push(k);
    if (run && g) for (const w of g.wires) if (w.from[0] === x.node && w.from[1] === x.pin) {
      const to = own(g.nodes, w.to[0]);
      if (to?.use === 'out' && run.parent !== null && run.node !== null) todo.push({ run: run.parent, node: run.node, pin: w.to[1] });
      else if (to && isPart(to.use)) for (const r of Object.values(v.runs)) if (r.parent === run.id && r.node === w.to[0]) { const i = Object.entries(graphAt(p, to.use)?.nodes ?? {}).find(n => n[1].use === 'in'); if (i) todo.push({ run: r.id, node: i[0], pin: w.to[1] }); }
    }
  }
  return out;
}
export const machineKey = (run: number, at: { node: Id; inside?: Id[] }) => [run, at.node, ...(at.inside ?? [])].join('/');
/** Milliseconds until a time arrow is due; null when its state is not the active one. */
export function remaining(v: Visit | undefined, key: string, a: Arrow): number | null {
  const m = v?.machines[key];
  if (!m || m.at !== a.from || !('after' in a.when)) return null;
  return Math.max(0, (m.added?.[a.id] ?? m.since) + a.when.after - v!.now);
}
export function channelValue(p: Project, v: Visit | undefined, id: Id, puck?: number): Value {
  const c = own(p.channels, id);
  if (!c) return null;
  if (c.of === 'table') return own(v?.channels, id) ?? c.start;
  const at = puck !== undefined ? v?.pucks[puck as PuckId] : Object.values(v?.pucks ?? {}).find(x => x?.here);
  return own(at?.channels, id) ?? c.start;
}

// ── problems ────────────────────────────────────────────────────────
/** The text of a problem, with where it is when it is in some runs of a ForEach. A run is counted from 1 here, as in the head of the frame. */
export const problemText = (x: Problem): string => (!x.runs ? x.text : `${x.text} (${x.runs.many === 1 ? `in run ${x.runs.first + 1}` : `in ${x.runs.many.toLocaleString('en')} runs, first in run ${x.runs.first + 1}`})`);
export interface Sign { level: Problem['level']; texts: string[] }
/** Something that is new in a project one looks at: a node, a state, an arrow, a wire, a channel or an output. As in a `Problem`, `part` is the block or puck UI it is in, absent for the project itself. */
export interface Mark { part?: string; node?: Id; state?: Id; arrow?: Id; wire?: Pick<Wire, 'from' | 'to'>; /** With `wire`: it is not in this project, only in the one before. */ gone?: true; channel?: Id; output?: Id }
export const wireKey = (path: string, w: Pick<Wire, 'from' | 'to'>) => `w ${path} ${JSON.stringify([w.from, w.to])}`;
export interface Signs { /** The marks, asked in the same way. */ proposed?: Signs; /** The wires that go, of one graph. */ cut?: (path: string) => readonly Pick<Wire, 'from' | 'to'>[]; of: (key: string) => Sign | undefined; node: (path: string, id: Id) => Sign | undefined }
export const stateKey = (path: string, node: Id, state: Id) => `s ${path} ${node} ${state}`;
export const arrowKey = (path: string, node: Id, arrow: Id) => `a ${path} ${node} ${arrow}`;
export function signs(p: Project, problems: readonly (Problem & Mark)[]): Signs {
  const map = new Map<string, Sign>();
  const add = (k: string, x: Problem) => {
    const s = map.get(k), text = problemText(x);
    map.set(k, { level: s?.level === 'error' ? 'error' : x.level, texts: s ? (s.texts.includes(text) ? s.texts : [...s.texts, text]) : [text] });
  };
  const inside = new Map<string, Sign['level']>();
  for (const x of problems) {
    const path = x.part ?? 'root';
    if (x.node !== undefined) {
      add(`n ${path} ${x.node}`, x);
      if (x.state !== undefined) add(stateKey(path, x.node, x.state), x);
      if (x.arrow !== undefined) add(arrowKey(path, x.node, x.arrow), x);
    } else if (x.wire) add(wireKey(path, x.wire), x);
    else if (x.channel !== undefined) add(`c ${x.channel}`, x);
    if (x.output !== undefined) add(`o ${x.output}`, x);
    if (x.device !== undefined) add(`d ${x.device}`, x);
    if (path !== 'root' && inside.get(path) !== 'error') inside.set(path, x.level);
  }
  // A part that holds parts with a problem has one too: the mark must be seen from the project. Twenty levels at most (MAX_DEPTH).
  for (let i = 0, more = true; more && i < 20; i++) { more = false; for (const g of graphs(p)) if (g.path !== 'root' && !inside.has(g.path)) { const n = Object.values(g.graph.nodes).find(n => inside.has(n.use)); if (n) { inside.set(g.path, inside.get(n.use)!); more = true; } } }
  const cache = new Map<string, Sign | undefined>();
  return {
    of: k => map.get(k),
    node: (path, id) => {
      const k = `n ${path} ${id}`;
      if (cache.has(k)) return cache.get(k);
      const mine = map.get(k), use = own(graphAt(p, path)?.nodes, id)?.use, deep = use === undefined ? undefined : inside.get(use);
      const r: Sign | undefined = deep ? { level: mine?.level === 'error' ? 'error' : deep, texts: [...(mine?.texts ?? []), 'Something inside has a problem.'] } : mine;
      cache.set(k, r);
      return r;
    },
  };
}

// ── making things ───────────────────────────────────────────────────
export function freshId(taken: object, base: string): Id {
  const b = base.replace(/[^A-Za-z0-9_-]/g, '').replace(/^[^A-Za-z]+/, '') || 'n', first = b.charAt(0).toLowerCase() + b.slice(1), has = new Set(Object.keys(taken).map(k => k.toLowerCase()));
  for (let i = 1; ; i++) { const id = i === 1 ? first : `${first}${i}`; if (!has.has(id.toLowerCase()) && !(id in Object.prototype)) return id; }
}
export { nameOrder } from '@artlux/ix-contracts';
export const freshName = (taken: string[], base: string) => { for (let i = 1; ; i++) { const n = i === 1 ? base : `${base} ${i}`; if (!taken.includes(n)) return n; } };
/** Always with a number: a bare "State" beside a "State 2" says nothing. */
const stateName = (taken: string[]) => { for (let i = 1; ; i++) if (!taken.includes(`State ${i}`) && !(i === 1 && taken.includes('State'))) return `State ${i}`; };
export const freshState = (m: Machine, x: number, y: number): { id: Id; state: State } => ({ id: freshId(m.states, 's'), state: { name: stateName(Object.values(m.states).map(s => s.name)), at: [x, y] } });
/** An arrow made on the canvas passes softly; the author makes it a cut. */
export const newArrow = (a: Arrow): Arrow => ({ ...a, fade: NEW_FADE });
/** Two states that already do something, so a new Automata is never an empty box. */
export const newMachine = (): Machine => ({ first: 's1', states: { s1: { name: 'State 1', at: [0, 0] }, s2: { name: 'State 2', at: [208, 0] } }, arrows: [newArrow({ id: 'a1', from: 's1', to: 's2', when: { word: 'go' } }), newArrow({ id: 'a2', from: 's2', to: 's1', when: { after: 3000 } })] });
/** What a new block gives: the same as the blocks that are already there, so it fits on the same Automata. */
export const newOutputs = (p: Project) => { const first = Object.keys(p.blocks).sort()[0]; return first !== undefined ? p.blocks[first]!.outputs : [{ name: '3D Scene', kind: 'picture' as const }, { name: 'Wall', kind: 'picture' as const }, { name: 'finished', kind: 'event' as const }]; };
/** A new condition starts false, so choosing it never makes the show jump. */
export function newLine(p: Project, id: Id, now: Value): CondLine {
  const c = p.channels[id]!, who = c.of === 'puck' ? { who: 'any' as const } : {};
  if (c.kind !== 'number') return { channel: id, op: 'not', value: now ?? c.start, ...who };
  const v = +(((c.min ?? 0) + (c.max ?? 1)) / 2).toFixed(2), n = typeof now === 'number' ? now : 0;
  return { channel: id, op: n > v ? 'below' : 'above', value: v, ...who };
}
/** The when a new arrow gets: what the state it leaves makes likely. */
export function likelyWhen(m: Machine, from: Id, says?: readonly string[]): Arrow['when'] {
  const s = own(m.states, from), out = m.arrows.filter(a => a.from === from).map(a => a.when);
  if (s?.play !== undefined && !out.some(w => 'block' in w) && (!says || says.includes('finished'))) return { block: 'finished' };
  if (s?.inside && !out.some(w => 'states' in w)) return { states: 'finished' };
  // A block that never ends says something else, such as *Start*: that is what one waits for.
  const word = says?.find(e => e !== 'finished' && !out.some(w => 'word' in w && w.word === e));
  return { word: word ?? 'go' };
}
/** A new arrow, and the wire that brings its word: what the block says leaves the Automata, and comes back to it as a word. */
export function leaving(p: Project, at: MachinePath, from: Id, pins: PinsOf): { when: Arrow['when']; wire: Edit[] } {
  const g = graphAt(p, at.graph)!, m = machineAt(p, at)!, play = own(m.states, from)?.play, says = play === undefined ? undefined : pinsOfNode(p, at.graph, play, pins)?.out.filter(o => o.kind === 'event').map(o => o.name), when = likelyWhen(m, from, says);
  if (!('word' in when) || !says?.includes(when.word)) return { when, wire: [] };
  const end: [Id, string] = [at.node, when.word];
  return { when, wire: g.wires.some(w => w.to[0] === end[0] && w.to[1] === end[1]) ? [] : [{ do: 'connect', graph: at.graph, from: end, to: end }] };
}
export const defaultFor = (kind: PinKind): Value => (kind === 'number' ? 0 : kind === 'switch' ? false : kind === 'text' || kind === 'choice' ? '' : kind === 'colour' ? { r: 1, g: 1, b: 1 } : kind === 'point' ? { x: 0, y: 0 } : kind === 'list' ? [] : null);
export const newChannel = (p: Project, from?: Partial<Channel>): { id: Id; channel: Channel } => {
  const name = (() => { for (let i = 1; ; i++) if (!Object.values(p.channels).some(c => c.name === `new/value ${i}`)) return `new/value ${i}`; })();
  return { id: freshId(p.channels, 'channel'), channel: { name, kind: 'number', start: 0.5, min: 0, max: 1, of: 'table', write: 'all', ...from } };
};

// ── what may be connected ───────────────────────────────────────────
export type Answer = { ok: true } | { ok: false; reason: string };
/** One wire. A list on an input of a frame that is one thing for all runs is cut up: one item for each run. Not where a list goes in already: there somebody has chosen it. */
export function wireEdits(p: Project, graph: string, from: PinRef, to: PinRef, pins: PinsOf = libraryPins): Edit[] {
  const wire: Edit = { do: 'connect', graph, from, to }, g = graphAt(p, graph), part = regionOf(p, own(g?.nodes ?? {}, to[0])?.use ?? ''), pin = part?.inputs.find(x => x.name === to[1]), isList = (r: PinRef) => pinsOfNode(p, graph, r[0], pins)?.out.find(x => x.name === r[1])?.kind === 'list';
  if (!pin || pin.edge || pin.kind === 'list' || !canSplit(pin.kind) || !isList(from) || g!.wires.some(w => w.to[0] === to[0] && w.to[1] === to[1] && isList(w.from))) return [wire];
  return [{ do: 'setPins', as: 'block', id: part!.id, inputs: part!.inputs.map(x => (x === pin ? { ...x, edge: 'split' } : x)) }, wire];
}
/** Asked from the edits themselves, so the canvas can never promise what the document refuses. */
export function mayConnect(p: Project, graph: string, from: PinRef, to: PinRef, pins: PinsOf = libraryPins): Answer {
  if (from[0] === to[0]) return { ok: false, reason: 'A node cannot feed itself: put a FrameDelay between' };
  const r = applyEdits(p, wireEdits(p, graph, from, to, pins), pins);
  return r.ok ? { ok: true } : { ok: false, reason: r.reason };
}
/** Removing several things: an Automata before the block it plays, or the block would still be in use. */
export function removal(g: Graph, path: string, ids: Id[]): Edit[] {
  return [...ids].filter(id => own(g.nodes, id)).sort((a, b) => Number(!g.nodes[a]!.machine) - Number(!g.nodes[b]!.machine)).map(id => ({ do: 'removeNode', graph: path, id }));
}
