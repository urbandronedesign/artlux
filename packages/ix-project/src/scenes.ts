// Several scenes in one project: each is one block, played by a state of the Automata *Scenes*. What stands on the first page becomes such a block,
// and another project comes in as one. The table, the screens, the strips and the pucks stay those of the project that is open.
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Graph, GraphNode, Id, MachinePath, Output, PinRef, PinsOf, Project, StateRef } from '@artlux/ix-contracts';
import { allStates, get, nodeName, playedNodes, sorted, splitUse, takes } from './core.ts';
import { applyEdits } from './apply.ts';
import { bring, clipFiles, copyNodes, extractBlock, freshId, freshName, pasteNodes, refiled, relinked } from './clip.ts';
import { playersOf, stateKey, withRefs } from './state-refs.ts';
import type { No } from './blocks.ts';
import { pinsOfNode } from './pins.ts';
import { valueLoops } from './loops.ts';
import { sceneSpot } from './scene-text.ts';

const DELAY = 'artlux/framedelay@1', DELAYS: Record<string, string> = { number: 'Number', text: 'Text', switch: 'Switch', colour: 'Colour', point: 'Point', list: 'List' };
const isPuck = (n: GraphNode | undefined) => !!n && splitUse(n.use)[0] === 'puck';
const isRoom = (n: GraphNode | undefined, pins: PinsOf) => !!n && (pins(n.use, n.set ?? {}) as { place?: string } | null)?.place === 'root' && !isPuck(n);
const slug = (name: string) => name.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 30) || 'scene';

/** Edits that are done as they are written, so that the next one sees what the ones before it made. */
function writer(project: Project, pins: PinsOf) {
  const w = { p: project, edits: [] as Edit[], do(...more: Edit[]) { const r = applyEdits(w.p, more, pins); if (!r.ok) throw new Error(r.reason); w.p = r.project; w.edits.push(...more); } };
  return w;
}
type Writer = ReturnType<typeof writer>;
const safely = <T>(f: () => T | No): T | No => { try { return f(); } catch (e) { return { reason: (e as Error).message }; } };

/** Where a scene gives something to the room: its output, and the node and input that take it. */
interface Feed { pin: string; to: PinRef }
/** The nodes `ids` of the first page become one block; its outputs that go to the room are called as what they go to. */
function asBlock(w: Writer, ids: Id[], name: string, pins: PinsOf, id = slug(name)): { node: Id; part: Id } {
  const own = new Set(ids), part = freshId([...Object.keys(w.p.blocks), ...Object.keys(w.p.pucks), ...Object.keys(w.p.root.nodes)], id), title = freshName(Object.values(w.p.blocks).map(b => b.name), name);
  // A puck UI that hears of the scene, and tells it something: as one node the scene would feed itself. What it says to a puck comes one image later.
  const heard = (g: Graph) => g.wires.filter(x => own.has(x.from[0]) && isPuck(g.nodes[x.to[0]])), tells = new Set(w.p.root.wires.filter(x => isPuck(w.p.root.nodes[x.from[0]]) && own.has(x.to[0])).map(x => x.from[0]));
  for (const x of heard(w.p.root)) {
    const out = pinsOfNode(w.p, 'root', x.from[0], pins)?.out.find(o => o.name === x.from[1]), kind = out && get(DELAYS, out.kind);
    if (!out || out.kind === 'event' || !tells.has(x.to[0])) continue;
    if (!kind) throw new Error(`"${nodeName(w.p, w.p.root.nodes[x.to[0]]!, x.to[0])}" gets a ${out.kind} from the scene and tells it something: as one block they would feed each other in a loop. Take that wire away first`);
    const at = w.p.root.nodes[x.to[0]]!.at, id = freshId(Object.keys(w.p.root.nodes), `${x.to[0]}-later`);
    w.do({ do: 'addNode', graph: 'root', id, node: { use: DELAY, name: `${x.to[1]}, one image later`, at: [at[0] - 216, at[1] + 48], ...(kind !== 'Number' && { set: { Kind: kind } }) } }, { do: 'disconnect', graph: 'root', from: x.from, to: x.to },
      { do: 'connect', graph: 'root', from: x.from, to: [id, 'Input'] }, { do: 'connect', graph: 'root', from: [id, 'Output'], to: x.to });
  }
  const made = extractBlock(w.p, 'root', ids, part, title, pins); if (!Array.isArray(made)) throw new Error(made.reason);
  w.do(...made);
  const node = Object.keys(w.p.root.nodes).find(k => w.p.root.nodes[k]!.use === `block:${part}`)!;
  return { node, part };
}
const feedsOf = (p: Project, node: Id, pins: PinsOf): Feed[] => p.root.wires.filter(x => x.from[0] === node && isRoom(p.root.nodes[x.to[0]], pins)).map(x => ({ pin: x.from[1], to: x.to }));

/** The name an output of the room has in every scene, so that one wire from the Automata serves them all. */
function roomName(p: Project, [node, pin]: PinRef): string {
  const n = p.root.nodes[node]!, o = typeof n.set?.Output === 'string' ? get(p.room.outputs, n.set.Output) : undefined;
  if (n.use === 'artlux/table@1') return pin === 'Background' ? 'Table' : pin;
  return o?.kind === 'screen' || o?.kind === 'sender' ? (pin === 'Picture' ? o.name : `${o.name}: ${pin}`) : `${o?.name ?? nodeName(p, n, node)}${pin === 'Colour' ? '' : ` ${pin}`}`;
}
/** The Automata whose states are the scenes: every state plays a block or nothing, and a puck UI or its own name says that it is that one. */
export function scenesOf(p: Project): Id | undefined {
  const all = sorted(p.root.nodes).filter(k => p.root.nodes[k]!.machine), during = new Set(Object.values(p.root.nodes).flatMap(n => n.during ?? []));
  return all.find(k => allStates(p.root.nodes[k]!.machine!).some(s => s.play !== undefined && during.has(s.play))) ?? all.find(k => k === 'scenes');
}

/** A state plays the block, and what it gave to the room comes out of the Automata. Its puck UIs come and go with it. */
function played(w: Writer, node: Id, name: string, feeds: Feed[], pucks: Id[], to: MachinePath | undefined, pins: PinsOf): { logic: Id; state: Id; notes: string[] } {
  const notes: string[] = [], logic = to?.node ?? scenesOf(w.p) ?? freshId(Object.keys(w.p.root.nodes), 'scenes'), there = get(w.p.root.nodes, logic);
  if (there && !there.machine) throw new Error(`"${logic}" is no Automata`);
  const machine: MachinePath = to ?? { graph: 'root', node: logic }; let m = there?.machine; for (const s of machine.inside ?? []) m = get(m?.states, s)?.inside;
  if (there && !m) throw new Error('There is no Automata here that could play it');
  const states = Object.values(m?.states ?? {}), title = freshName(states.map(s => s.name), name), state = freshId(Object.keys(m?.states ?? {}), node);
  const wires = w.p.root.wires.filter(x => x.from[0] === node);
  if (!there) w.do({ do: 'addNode', graph: 'root', id: logic, node: { use: 'automata', name: 'Scenes', at: [w.p.root.nodes[node]!.at[0] + 264, w.p.root.nodes[node]!.at[1]], machine: { first: state, states: { [state]: { name: title, at: [0, 0], play: node } }, arrows: [] } } });
  else w.do({ do: 'addState', machine, id: state, state: { name: title, at: [states.length ? Math.max(...states.map(s => s.at[0])) + 216 : 0, 0], play: node } });
  for (const x of wires) {
    const kind = pinsOfNode(w.p, 'root', node, pins)?.out.find(o => o.name === x.from[1])?.kind;
    if (kind === 'event' && x.from[1] !== 'finished') notes.push(`The event "${x.from[1]}" goes out of the Automata now.`);
    w.do({ do: 'disconnect', graph: 'root', from: x.from, to: x.to }); feedOne(w, logic, x.from[1], x.to, pins, notes);
  }
  for (const f of feeds) feedOne(w, logic, f.pin, f.to, pins, notes);
  for (const id of pucks) if (!w.p.root.nodes[id]!.states) w.do({ do: 'setPuck', graph: 'root', id, puck: w.p.root.nodes[id]!.puck ?? null, during: node });
  return { logic, state, notes };
}
function feedOne(w: Writer, from: Id, pin: string, to: PinRef, pins: PinsOf, notes: string[]): void {
  const into = pinsOfNode(w.p, 'root', to[0], pins)?.in.find(i => i.name === to[1]), out = pinsOfNode(w.p, 'root', from, pins)?.out.find(o => o.name === pin), has = w.p.root.wires.filter(x => x.to[0] === to[0] && x.to[1] === to[1]);
  if (has.some(x => x.from[0] === from && x.from[1] === pin)) return;
  const name = `${nodeName(w.p, w.p.root.nodes[to[0]]!, to[0])}.${to[1]}`;
  if (!into || !out || !takes(into, out.kind)) { notes.push(`NOT WIRED: ${pin} does not fit into ${name}.`); return; }
  if (has.length && !into.many && into.kind !== 'event') { notes.push(`NOT WIRED: ${name} shows "${nodeName(w.p, w.p.root.nodes[has[0]!.from[0]]!, has[0]!.from[0])}" already, which is always there. Make a scene of that first, then wire ${from}."${pin}" to it.`); return; }
  w.do({ do: 'connect', graph: 'root', from: [from, pin], to });
}
/** An output gets the name that the room has for it. `used`: names that a scene has already for something else. */
function nameOutputs(w: Writer, part: Id, feeds: Feed[], names: string[], all: Id | undefined, pins: PinsOf): Feed[] {
  const done: Feed[] = [], here = () => w.p.blocks[part]!.outputs.map(o => o.name);
  for (const [i, f] of feeds.entries()) {
    // The scenes that are there may call it otherwise: then all call it so.
    const before = all === undefined ? undefined : w.p.root.wires.find(x => x.from[0] === all && x.to[0] === f.to[0] && x.to[1] === f.to[1] && !done.some(d => d.pin === x.from[1]))?.from[1], had = done.length ? feeds.slice(0, i).findIndex(g => g.pin === f.pin) : -1;
    if (had >= 0) { done.push({ pin: done[had]!.pin, to: f.to }); continue; }
    const want = before ?? names[i]!; let pin = f.pin;
    if (pin !== want) { const next = freshName(here(), want); w.do({ do: 'renamePin', as: 'block', id: part, side: 'out', from: pin, to: next }); pin = next; }
    done.push({ pin, to: f.to });
  }
  // What it says to its own pucks is no matter of another scene that calls something else so.
  const taken = new Set(all === undefined ? [] : pinsOfNode(w.p, 'root', all, pins)?.out.map(o => o.name)), whole = w.p.blocks[part]!.name;
  for (const pin of here()) if (taken.has(pin) && pin !== 'finished' && !done.some(d => d.pin === pin)) w.do({ do: 'renamePin', as: 'block', id: part, side: 'out', from: pin, to: freshName([...here(), ...taken], `${whole}: ${pin}`) });
  return done;
}

export interface MadeScene { edits: Edit[]; node: Id; use: string; logic: Id; state: Id; notes: string[] }
/** What stands on the first page becomes one scene. The room, the puck UIs and the scenes that are there stay. */
export function makeScene(project: Project, name: string, nodes?: readonly Id[], pins: PinsOf = libraryPins, /** Of the new block, if it is free. */ id?: Id): MadeScene | No {
  return safely(() => {
    const w = writer(project, pins), g = project.root, scenes = scenesOf(project), mine = new Set(scenes === undefined ? [] : [scenes, ...playedNodes({ ...g, nodes: { [scenes]: g.nodes[scenes]! } })]);
    const between = (id: Id) => g.nodes[id]!.use === DELAY && g.wires.some(x => x.to[0] === id && mine.has(x.from[0]));
    const ids = nodes ? [...nodes] : sorted(g.nodes).filter(id => !isRoom(g.nodes[id], pins) && !isPuck(g.nodes[id]) && !mine.has(id) && !between(id));
    if (!ids.length) return { reason: 'Nothing stands here that could become a scene' };
    const chosen = new Set(ids), pucks = sorted(g.nodes).filter(id => isPuck(g.nodes[id]) && g.nodes[id]!.during === undefined && !g.nodes[id]!.states && (!nodes || g.wires.some(x => x.from[0] === id && chosen.has(x.to[0]) || x.to[0] === id && chosen.has(x.from[0]))));
    const { node, part } = asBlock(w, ids, name, pins, id), feeds = feedsOf(w.p, node, pins);
    nameOutputs(w, part, feeds, feeds.map(f => roomName(w.p, f.to)), scenes, pins);
    const r = played(w, node, name, [], pucks, undefined, pins);
    // What reads from the scenes, or feeds one of them, cannot be one of them: the Automata would feed itself.
    const was = new Set(valueLoops(project, 'root', pins).map(l => l.join())), loop = valueLoops(w.p, 'root', pins).find(l => !was.has(l.join()));
    if (loop) return { reason: `These would feed each other in a loop: ${loop.join(', ')}` };
    return { edits: w.edits, node, use: `block:${part}`, ...r };
  });
}

export interface BringOptions {
  name?: string;
  /** Only this block of the other project, by its id. Absent: all of it. */
  only?: Id;
  /** The Automata that plays it. Absent: the one of the scenes, or a new one. null: no state plays it, the block just stands there. */
  play?: MachinePath | null;
  /** Its files, by the name that they get here. */
  files?: ReadonlyMap<string, string>;
}
/** `files`: what must be in this project too, as the other one calls it. `renamed`: "blocks: Card is Card 2", for the person. */
export interface Brought { edits: Edit[]; node: Id; use: string; logic?: Id; state?: Id; files: string[]; renamed: string[]; notes: string[]; pucks: Id[] }
/** Another project, or one block of it, as one block here, with its patches, puck UIs and channels. */
export function bringProject(project: Project, other: Project, o: BringOptions = {}, pins: PinsOf = libraryPins): Brought | No {
  return safely(() => {
    const there = writer(other, pins), g = other.root, notes: string[] = [], outside: Feed[] = []; let node: Id, pucks: Id[];
    const name = o.name || (o.only !== undefined ? get(other.blocks, o.only)?.name : undefined) || other.name || 'Scene';
    if (o.only !== undefined) {
      if (!get(other.blocks, o.only)) return { reason: `There is no block "${o.only}" in "${other.name}". It has: ${sorted(other.blocks).slice(0, 40).join(', ') || 'none'}` };
      const stands = sorted(g.nodes).find(k => g.nodes[k]!.use === `block:${o.only}`); node = stands ?? freshId(Object.keys(g.nodes), o.only);
      if (stands === undefined) there.do({ do: 'addNode', graph: 'root', id: node, node: { use: `block:${o.only}`, at: [0, 0] } });
      const plays = new Set(playersOf(g.nodes, node).map(r => stateKey(r, 'root'))), its = (r: StateRef) => r.graph === `block:${o.only}` || plays.has(stateKey(r, 'root'));
      pucks = sorted(g.nodes).filter(k => isPuck(g.nodes[k]) && (g.nodes[k]!.states?.some(its) ?? g.nodes[k]!.during === node));
      // A scene of it: what it gives goes out of its Automata there.
      const by = scenesOf(other); if (by !== undefined && playedNodes({ ...g, nodes: { [by]: g.nodes[by]! } }).has(node)) { for (const x of g.wires) if (x.from[0] === by && other.blocks[o.only]!.outputs.some(q => q.name === x.from[1])) { const to = g.nodes[x.to[0]]; if (isRoom(to, pins)) outside.push({ pin: x.from[1], to: x.to }); } }
    } else {
      if (Object.values(g.nodes).some(n => n.during !== undefined)) return { reason: `"${other.name}" has several scenes itself. Bring them one by one: its blocks ${[...new Set(Object.values(g.nodes).flatMap(n => (n.during === undefined ? [] : [splitUse(get(g.nodes, n.during)?.use ?? '')[1]])))].join(', ')}` };
      const ids = sorted(g.nodes).filter(id => !isRoom(g.nodes[id], pins) && !isPuck(g.nodes[id])); pucks = sorted(g.nodes).filter(id => isPuck(g.nodes[id]));
      if (!ids.length) return { reason: `Nothing stands on the first page of "${other.name}" that could come in` };
      node = asBlock(there, ids, name, pins).node;
    }
    const from = there.p, feeds = [...feedsOf(from, node, pins), ...outside], delays = from.root.wires.filter(x => x.from[0] === node && from.root.nodes[x.to[0]]!.use === DELAY && from.root.wires.some(y => y.from[0] === x.to[0] && pucks.includes(y.to[0]))).map(x => x.to[0]);
    // Its own clip: what is wired inside goes along, the room does not.
    const got = copyNodes(from, 'root', [node, ...pucks, ...delays], 'other'), files = clipFiles(got, pins), clip = refiled(got, o.files ?? new Map(), pins), play = o.play !== null;
    if (!clip.nodes[node]!.name) clip.nodes[node] = { ...clip.nodes[node]!, name };
    clip.more!.outputs = {}; // Its own states are in the block now and go along. A state of the first page over there stays there: then it is the whole scene.
    for (const id of pucks) { const { during: _, ...n } = withRefs(clip.nodes[id]!, r => (r.graph?.startsWith('block:') ? r : null)); clip.nodes[id] = n.states || !play ? n : { ...n, during: node }; }
    const w = writer(project, pins), made = bring(project, clip, undefined, Object.keys(project.room.outputs)); w.do(...relinked(made.edits, n => withRefs(n, r => (r.graph === 'root' ? null : r))));
    const spot = sceneSpot(w.p, 'root', { nodes: made.clip.nodes, wires: clip.wires }), left = Math.min(...Object.values(made.clip.nodes).map(n => n.at[0])), top = Math.min(...Object.values(made.clip.nodes).map(n => n.at[1])), was = new Set(Object.keys(w.p.root.nodes));
    // By a name of its own each, so that the new one is known.
    const own = new Map(Object.keys(made.clip.nodes).map(k => [k, freshId([...was, ...Object.keys(made.clip.nodes).filter(x => x !== k)], k)]));
    const nodes = Object.fromEntries(Object.entries(made.clip.nodes).map(([k, n]) => [own.get(k)!, { ...n, ...(n.during !== undefined && { during: own.get(n.during)! }) }]));
    const put = pasteNodes(w.p, 'root', { nodes, wires: clip.wires.map(x => ({ from: [own.get(x.from[0])!, x.from[1]], to: [own.get(x.to[0])!, x.to[1]] })) }, [spot[0] - left, spot[1] - top], pins, { made: true, foreign: true });
    if (!Array.isArray(put)) return put;
    w.do(...put);
    const mine = own.get(node)!, part = splitUse(w.p.root.nodes[mine]!.use)[1], uis = pucks.map(k => own.get(k)!);
    const wanted: { feed: Feed; name: string }[] = [], table = sorted(w.p.root.nodes).find(k => w.p.root.nodes[k]!.use === 'artlux/table@1');
    for (const f of feeds) { const to = same(w.p, from, f.to); if (to) wanted.push({ feed: { pin: f.pin, to }, name: roomName(w.p, to) }); else notes.push(`NOT WIRED: its output "${f.pin}" went to ${roomName(from, f.to)}, and this project has no such ${from.root.nodes[f.to[0]]!.use.split('/')[1]!.split('@')[0]}.`); }
    const scenes = !play ? undefined : o.play?.node ?? scenesOf(w.p), named = nameOutputs(w, part, wanted.map(x => x.feed), wanted.map(x => x.name), scenes, pins); let logic: Id | undefined, state: Id | undefined;
    if (play) { const r = played(w, mine, name, named, uis, o.play ?? undefined, pins); logic = r.logic; state = r.state; notes.push(...r.notes); } else for (const f of named) feedOne(w, mine, f.pin, f.to, pins, notes);
    // The page of a puck lies on the table by its own wire.
    if (table !== undefined) for (const x of from.root.wires) if (pucks.includes(x.from[0]) && from.root.nodes[x.to[0]]!.use === 'artlux/table@1') feedOne(w, own.get(x.from[0])!, x.from[1], [table, x.to[1]], pins, notes);
    sizes(project, other, notes);
    const loop = valueLoops(w.p, 'root', pins).find(l => l.includes(mine)); if (loop) return { reason: `These would feed each other in a loop: ${loop.join(', ')}` };
    const renamed = (['blocks', 'pucks', 'channels'] as const).flatMap(key => [...made.map[key]].flatMap(([a, b]) => { const x = get(clip.more![key] as Record<string, { name: string }>, a)?.name, y = get(w.p[key] as Record<string, { name: string }>, b)?.name; return a === b && x === y ? [] : [`${key === 'channels' ? 'channel' : key === 'pucks' ? 'puck UI' : 'block'} ${a}${x !== y ? ` "${x}"` : ''} is ${b}${x !== y ? ` "${y}"` : ''} here`]; }));
    return { edits: w.edits, node: mine, use: `block:${part}`, ...(logic !== undefined && { logic, state: state! }), files, renamed, notes, pucks: uis };
  });
}
/** The node of the room here that stands for that one there: the table for the table, a screen of the same name, or the only one of its kind. */
function same(here: Project, there: Project, [node, pin]: PinRef): PinRef | null {
  const n = there.root.nodes[node]!, out = (p: Project, x: GraphNode): Output | undefined => (typeof x.set?.Output === 'string' ? get(p.room.outputs, x.set.Output) : undefined), all = sorted(here.root.nodes).filter(k => here.root.nodes[k]!.use === n.use);
  const it = n.use === 'artlux/table@1' ? all[0] : all.find(k => out(here, here.root.nodes[k]!)?.name === out(there, n)?.name) ?? (all.length === 1 ? all[0] : undefined);
  return it === undefined ? null : [it, pin];
}
function sizes(here: Project, there: Project, notes: string[]): void {
  const of = (p: Project) => Object.values(p.room.outputs).find((o): o is Extract<Output, { kind: 'table' }> => o.kind === 'table'), a = of(here), b = of(there);
  if (a && b && (a.widthMm !== b.widthMm || a.heightMm !== b.heightMm)) notes.push(`It was made for a table of ${b.widthMm} x ${b.heightMm} mm, and this one is ${a.widthMm} x ${a.heightMm}: look at the places of its things.`);
}
