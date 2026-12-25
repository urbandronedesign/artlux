// The edits of the contract, tried on a copy. A refusal says which one, why, what is there, and how a right one looks.
import { LIBRARY, libraryPins } from '@artlux/ix-contracts';
import type { Edit, Pins, Project } from '@artlux/ix-contracts';
import { applyEdits, graphAt, graphs, pinsOfNode } from '@artlux/ix-project';
import { sending } from './border.ts';
import { complete, machineAt, placeNodes, placeStates, reopen } from './place.ts';
import type { Filled, Given } from './place.ts';
import { channelNames, graphNames, nodeNames, outputNames, stateNames } from './say.ts';
import { pinText } from './outline.ts';
import { among, id as word, json, line, pin, plural, quote, refuse, sentence, some } from './text.ts';
import type { Named } from './text.ts';

/** One right edit of each sort. A test applies them all to the test project, so none can go stale. */
export const EXAMPLES: { [K in Edit['do']]: object } = {
  addNode: { do: 'addNode', graph: 'root', id: 'lfo', node: { use: 'artlux/lfo@1', in: { Speed: { value: 0.2 } } } },
  removeNode: { do: 'removeNode', graph: 'root', id: 'sea' },
  moveNode: { do: 'moveNode', graph: 'root', id: 'sea' },
  renameNode: { do: 'renameNode', graph: 'root', id: 'eve', name: 'Evening' },
  setPuck: { do: 'setPuck', graph: 'root', id: 'puck', puck: 1 },
  setSetting: { do: 'setSetting', graph: 'root', id: 'sea', name: 'File', value: 'assets/waves.mp4' },
  setInput: { do: 'setInput', graph: 'root', id: 'day', name: 'Time Of Day', input: { channel: 'hour' } },
  connect: { do: 'connect', graph: 'root', from: ['logic', 'Wall'], to: ['wall', 'Picture'] },
  disconnect: { do: 'disconnect', graph: 'root', from: ['logic', 'Strip'], to: ['strip', 'Colour'] },
  addState: { do: 'addState', machine: { graph: 'root', node: 'logic' }, id: 'pause', state: { name: 'Pause', play: 'water', sets: [{ channel: 'screen', to: 1 }] } },
  changeState: { do: 'changeState', machine: { graph: 'root', node: 'logic' }, id: 'rest', change: { sets: [{ channel: 'score', to: 0 }] } },
  removeState: { do: 'removeState', machine: { graph: 'root', node: 'logic' }, id: 'day' },
  setFirst: { do: 'setFirst', machine: { graph: 'root', node: 'logic' }, id: 'quiz' },
  addArrow: { do: 'addArrow', machine: { graph: 'root', node: 'logic' }, arrow: { id: 'a9', from: 'quiz', to: 'rest', when: { after: 60000 }, if: { all: [{ channel: 'score', op: 'below', value: 1 }] } }, before: 'a5' },
  changeArrow: { do: 'changeArrow', machine: { graph: 'root', node: 'logic' }, id: 'a1', change: { when: { word: 'start' }, if: null } },
  moveArrow: { do: 'moveArrow', machine: { graph: 'root', node: 'logic' }, id: 'a2', before: 'a1' },
  removeArrow: { do: 'removeArrow', machine: { graph: 'root', node: 'logic' }, id: 'a2' },
  addPart: { do: 'addPart', as: 'block', part: { id: 'intro', name: 'Intro', inputs: [{ name: 'Film', kind: 'content' }], outputs: [{ name: 'Wall', kind: 'picture' }, { name: 'finished', kind: 'event' }] } },
  removePart: { do: 'removePart', as: 'block', id: 'unused' },
  renamePart: { do: 'renamePart', as: 'block', id: 'quiz', name: 'Questions' },
  setPins: { do: 'setPins', as: 'block', id: 'water', inputs: [{ name: 'Height', kind: 'number' }] },
  renamePin: { do: 'renamePin', as: 'block', id: 'stones', side: 'in', from: 'Film 1', to: 'First Film' },
  renameWord: { do: 'renameWord', graph: 'root', node: 'logic', from: 'start', to: 'go' },
  setChannel: { do: 'setChannel', id: 'found', channel: { name: 'game/found', kind: 'number', start: 0, min: 0, max: 3, of: 'table', write: 'logic' } },
  removeChannel: { do: 'removeChannel', id: 'unused' },
  setOutput: { do: 'setOutput', id: 'back', output: { kind: 'screen', name: 'Back wall', width: 1920, height: 1080 } },
  removeOutput: { do: 'removeOutput', id: 'unused' },
  renamePiece: { do: 'renamePiece', output: 'wall', from: 'Door', to: 'Gate' },
};
export const DOS = Object.keys(EXAMPLES) as Edit['do'][];

/** The whole language, for the schema of the tools that take edits. */
export const GRAMMAR = `One edit is {"do": ..., its fields}. You choose the ids of new things (a letter, then letters, digits, - or _), so later edits of the list can use them.
g (graph) = "root", "block:<id>" or "puck:<id>". m (machine) = {"graph": g, "node": <automata>, "inside"?: [states to go through]}. A pin is ["node", "Pin Name"], exact name. Leave out every "at": places are found for you.
NODES addNode {graph, id, node: {use, name?, set?: {Setting: value}, in?: {Input: {"value": v} | {"channel": id, "puck"?: 1|2}}, puck?, machine?}} | removeNode {graph, id} | renameNode {graph, id, name} | setSetting {graph, id, name, value} | setInput {graph, id, name, input | null} | connect, disconnect {graph, from: pin, to: pin} | setPuck {graph, id, puck: 1|2|null} | moveNode {graph, id} finds a new place
use = a library node ("artlux/timeline@1", see find), "block:<id>", "puck:<id>" or "automata".
LOGIC addState {machine: m, id, state: {name, play?: <block node in the same graph>, end?: true, sets?: [{channel, to} | {channel, add}], inside?: MACHINE}} | changeState {machine, id, change: {any of these, null removes}} | removeState, setFirst {machine, id} | addArrow {machine, arrow: ARROW, before?: <arrow>} | changeArrow {machine, id, change: {from?, to?, when?, if?: ... | null}} | moveArrow {machine, id, before | null} | removeArrow {machine, id} | renameWord {graph, node, from, to}
MACHINE {first, states: {id: state}, arrows: [ARROW]}. ARROW {id, from, to, when, if?}; the first in the list that can leave wins.
when = {"word": "start"} an event input of that name, which exists as soon as an arrow has it; a word is heard by the state that is active when it arrives, and never remembered: of two events of one tap, the second meets the state that the first one led to | {"after": ms} | {"block": "finished"} | {"states": "finished"} an end state inside | {"value": COND, "already"?: true} becomes true; takes no if.
COND {"all" | "any": [{channel, op: "is"|"not"|"above"|"below", value, who?: "this"|"other"|"any"|"every"}]}; who only for a channel of a puck.
A value input takes one wire: a new one replaces it. An event input takes any number, and so does an input marked "or list": it gets all of them as one list, in the order of the nodes on the canvas, from top to bottom.
An input marked (optional) is wired and set as any other; the canvas only hides it on the node until a wire arrives.
PARTS addPart {as: "block"|"puck", part: {id, name, inputs?: [{name, kind}], outputs?: [{name, kind}], graph?: {nodes: {id: node}, wires: [{from: pin, to: pin}]}}} the nodes "in" (use "in") and "out" (use "out") are made if missing: inputs come out of in, outputs go into out. The node in also gives the event "start", each time the block begins: it is built in, so wire ["in", "start"] and never declare it. A puck UI needs a node "artlux/puck-page@1", or nobody sees its buttons and dials: it shows those whose setting "On Page" names its page, and those that name none (on every page) | setPins {as, id, inputs?, outputs?} the whole lists | renamePin {as, id, side: "in"|"out", from, to} | renamePart {as, id, name} | removePart {as, id}
kinds: number, switch, text, choice, colour {r,g,b 0..1}, point {x,y in mm from the top left corner of the table}, list, transform (a place, from Transform (SRT)), content (a file such as "assets/sea.mp4"), picture, event (pins only).
CHANNELS setChannel {id: "score", channel: {name: "game/score", kind, start, min?, max?, unit?, choices?, of: "table"|"puck", write: "all"|"logic", keep?: true}} | removeChannel {id}. Everywhere else a channel is called by its id ("score"), never by its name ("game/score")
ROOM setOutput {id, output: {kind: "table", name, widthMm, heightMm} | {kind: "screen", name, width, height} | {kind: "strip", name, count, host, universe, channel, order: "rgb"|"rbg"|"grb"|"gbr"|"brg"|"bgr", protocol: "artnet"|"sacn"}} | removeOutput {id} | renamePiece {output, from, to}. A screen may have "pieces", the objects one projector lights: its Screen node then has one input for each, called as the object, and no Picture. Wire pictures into them; only the author adds, removes or fits them. Rename one with renamePiece only, or its wire is lost. A new strip has the host "127.0.0.1": the author sets the address. Where an output is sent (host, universe, channel, protocol, the mapping and the pieces of a screen) is never yours to change: send those fields as they are`;

export type Prepared = { edits: Edit[]; project: Project; filled: Filled };
export const MAX_EDITS = 200, MAX_NEW = 500;

/** Complete, placed, and tried. Refuses with a lesson. */
export function prepare(p: Project, given: unknown[], places: Given = new Map()): Prepared {
  const made = place(p, given, places), no = made.project === p ? null : sending(p, made.project);
  if (no) refuse(`${no}. Nothing was changed.`);
  return made;
}
function place(p: Project, given: unknown[], places: Given): Prepared {
  const filled = complete(given), { edits } = filled;
  if (filled.fresh > MAX_NEW) refuse(`${filled.fresh} new nodes and states in one call: ${MAX_NEW} at most. Make it in several calls. Nothing was changed.`);
  const attempt = (): Project => {
    const r = applyEdits(p, edits, libraryPins);
    return r.ok ? r.project : refuse(lesson(p, edits, r.index, r.reason, given.length));
  };
  let project = attempt();
  if (project === p) return { edits, project, filled };
  if (reopen(filled, p, project, places)) project = attempt();
  if (filled.open.some(o => o.state !== undefined)) { placeStates(filled, project); project = attempt(); }
  const n = edits.length, waiting = filled.open.some(o => o.state === undefined);
  placeNodes(filled, p, project);
  if (waiting || edits.length > n) project = attempt();
  return { edits, project, filled };
}

type Loose = Record<string, any>;
function lesson(p: Project, edits: Edit[], index: number, reason: string, of: number): string {
  const e = (edits[index] ?? {}) as Loose, ex = Object.hasOwn(EXAMPLES, String(e?.do)) ? EXAMPLES[e.do as Edit['do']] : null;
  // The things made by the edits before this one count as there.
  const before = applyEdits(p, edits.slice(0, index), libraryPins), tips = ex ? options(before.ok ? before.project : p, e, reason) : [among('edit', String(e?.do), DOS.map(id => ({ id })))];
  return [`Edit ${index + 1} of ${of}${ex ? ` (${e.do})` : ''}: ${sentence(before.ok ? before.project : p, reason, 400)}.`, ...tips, ...(ex ? [`Example: ${json(ex)}`] : []), 'Nothing was changed.'].join('\n');
}

/** What is there, for each thing the edit names that is not. */
function options(p: Project, e: Loose, reason: string): string[] {
  const start = /"start" is a reserved name/.test(reason) ? [`"in" already has the event "start", when the block begins: leave it out of the inputs and wire it, as ${json({ do: 'connect', graph: `block:${typeof (e.part?.id ?? e.id) === 'string' ? e.part?.id ?? e.id : 'intro'}`, from: ['in', 'start'], to: ['film', 'Start'] })}.`] : [];
  const m = typeof e.machine === 'object' && e.machine ? (e.machine as Loose) : null, path = String(m ? m.graph : e.graph), tips: string[] = start;
  const text = (v: unknown) => (typeof v === 'string' ? v : ''), tell = (what: string, word: unknown, known: Named[]) => { if (typeof word === 'string' && !known.some(k => k.id === word)) tips.push(among(what, word, known)); };
  const g = 'graph' in e || m ? graphAt(p, path) : undefined;
  if (('graph' in e || m) && !g) tell('graph', path, graphNames(p));
  const pins = (id: string): Pins | null => pinsOfNode(p, path, id, libraryPins);
  if (g) {
    const nodes = nodeNames(p, g), autos = nodes.filter(n => g.nodes[n.id]!.machine), ends = Array.isArray(e.from) && Array.isArray(e.to) ? [e.from, e.to] as unknown[][] : [];
    if (m) {
      tell('automata in this graph', m.node, autos);
      const at = machineAt(g, text(m.node), Array.isArray(m.inside) ? m.inside.map(String) : []);
      if (at) {
        const states = stateNames(at), arrow = (e.arrow ?? e.change) as Loose | undefined, arrows = at.arrows.map(a => ({ id: a.id, name: `${a.from} to ${a.to}` }));
        if (e.do === 'changeState' || e.do === 'removeState' || e.do === 'setFirst') tell('state', e.id, states);
        if (e.do === 'changeArrow' || e.do === 'moveArrow' || e.do === 'removeArrow') tell('arrow', e.id, arrows);
        if (typeof e.before === 'string') tell('arrow', e.before, arrows);
        if (e.do !== 'renameWord' && arrow) { tell('state', arrow.from, states); tell('state', arrow.to, states); }
      }
      const play = text((e.state ?? e.change)?.play);
      if (play && /play/.test(reason)) tell('block in this graph', play, nodes.filter(n => g.nodes[n.id]!.use.startsWith('block:')));
    } else if (e.do !== 'addNode') for (const x of [e.id, e.do === 'renameWord' ? e.node : undefined, ...ends.map(r => r[0])]) if (x !== undefined) tell('node', x, nodes);
    for (const [i, side] of (['out', 'in'] as const).entries()) {
      const [node, pin] = (ends[i] ?? []) as [string, string], have = typeof node === 'string' && Object.hasOwn(g.nodes, node) ? pins(node) : null;
      if (have && !have[side].some(x => x.name === pin)) tips.push(`${side === 'out' ? 'Outputs' : 'Inputs'} of ${node}: ${have[side].map(pinText).join(', ') || 'none'}.`);
    }
    if ((e.do === 'setInput' || e.do === 'setSetting') && Object.hasOwn(g.nodes, text(e.id))) { const l = pins(e.id)?.[e.do === 'setInput' ? 'in' : 'set'] ?? []; tips.push(`${e.do === 'setInput' ? 'Inputs' : 'Settings'} of ${e.id}: ${l.map(pinText).join(', ') || 'none'}.`); }
    if (e.do === 'setInput' && /object|value|channel/.test(reason)) tips.push('An input is {"value": 0.5} or {"channel": "hour"}.');
    if (e.do === 'addNode') {
      const use = text(e.node?.use), l = Object.hasOwn(LIBRARY, use) ? LIBRARY[use]! : null;
      if (l) tips.push(`${l.name}: inputs ${l.in.map(pinText).join(', ') || 'none'}; settings ${(l.set ?? []).map(pinText).join(', ') || 'none'}.`);
      else if (use && !['automata', 'in', 'out'].includes(use) && !graphAt(p, use)) tips.push(`${among('node to use', use, [...Object.keys(LIBRARY).map(k => ({ id: k, name: LIBRARY[k]!.name })), { id: 'automata' }, ...graphNames(p).slice(1)])} A new block or puck UI is made with addPart first.`);
    }
  }
  if ('as' in e && typeof e.id === 'string') { const as = e.as === 'puck' ? 'puck' : 'block', l = p[`${as}s`]; tell(as, e.id, Object.keys(l).sort().map(k => ({ id: k, name: l[k]!.name })));
    const part = Object.hasOwn(l, e.id) ? l[e.id]! : null; if (part && e.do === 'renamePin') tips.push(`It has: ${part[e.side === 'in' ? 'inputs' : 'outputs'].map(x => quote(x.name)).join(', ') || 'none'}.`); }
  const channel = /There is no channel "([^"]*)"/.exec(reason)?.[1];
  if (channel !== undefined) tell('channel', channel, channelNames(p));
  if (/no output "[^"]*"$/.test(reason) && ('output' in e || e.name === 'Output' || e.do === 'removeOutput' || e.node?.set?.Output !== undefined)) tips.push(among('room output', String(e.do === 'removeOutput' ? e.id : e.value ?? e.node?.set?.Output), outputNames(p)));
  return tips.map(t => line(t, 900));
}

// ── what was done, in one line ──────────────────────────────────────
type Do = Edit['do'];
const DID: Record<Do, [string, (e: any) => string]> = (() => {
  const at = (e: Loose) => word(`${e.graph}/${e.id}`), m = (e: Loose) => [e.machine.graph, e.machine.node, ...(e.machine.inside ?? [])].join('/'), state = (e: Loose) => word(`${m(e)}/${e.id}`), wire = (e: Loose) => `${word(e.from[0])}.${pin(e.from[1])} > ${word(e.to[0])}.${pin(e.to[1])}`;
  const part = (e: Loose) => word(`${e.as}:${e.part?.id ?? e.id}`), arrow = (e: Loose) => word(String(e.arrow?.id ?? e.id)), own = (e: Loose) => word(e.id);
  return { addNode: ['added', at], removeNode: ['removed', at], moveNode: ['moved', at], renameNode: ['renamed', e => `${at(e)} to ${quote(e.name, 60)}`], setPuck: ['set the puck of', at], setSetting: ['set', e => `${at(e)}.${pin(e.name)}`], setInput: ['set', e => `${at(e)}.${pin(e.name)}`], connect: ['connected', wire], disconnect: ['disconnected', wire],
    addState: ['added state', state], changeState: ['changed state', state], removeState: ['removed state', state], setFirst: ['made first', state], addArrow: ['added arrow', e => `${arrow(e)} (${word(e.arrow.from)} -> ${word(e.arrow.to)})`], changeArrow: ['changed arrow', arrow], moveArrow: ['moved arrow', arrow], removeArrow: ['removed arrow', arrow],
    addPart: ['added', part], removePart: ['removed', part], renamePart: ['renamed', e => `${part(e)} to ${quote(e.name, 60)}`], setPins: ['set the pins of', part], renamePin: ['renamed pin', e => `${part(e)}.${pin(e.from)} to ${pin(e.to)}`], renameWord: ['renamed word', e => `${pin(e.from)} to ${pin(e.to)}`], setChannel: ['set channel', own], removeChannel: ['removed channel', own], setOutput: ['set output', own], removeOutput: ['removed output', own], renamePiece: ['renamed object', e => `${quote(e.from, 60)} of ${word(e.output)} to ${quote(e.to, 60)}`] };
})();
/** `edits`: only those that were asked for, and that were accepted. */
export function did(edits: Edit[]): string {
  const by = new Map<string, string[]>();
  for (const e of edits) { const [verb, name] = DID[e.do]; by.set(verb, [...(by.get(verb) ?? []), name(e)]); }
  const all = [...by].map(([verb, l]) => `${verb} ${some(l, 3)}`);
  return all.slice(0, 5).join('; ') + (all.length > 5 ? `; and ${plural(all.length - 5, 'other sort')} of change` : '');
}

type Wired = { graph: string; from: [string, string]; to: [string, string] };
/** Wires that went without being asked for: another one took their input, or their pin is gone. A pin that only got another name keeps its wire. */
export function lostWires(before: Project, after: Project, edits: Edit[]): string[] {
  let all: Wired[] = graphs(before).flatMap(({ path, graph }) => (graphAt(after, path) === graph ? [] : graph.wires.map(w => ({ graph: path, from: [...w.from] as Wired['from'], to: [...w.to] as Wired['to'] }))));
  const first = new Map(all.map(w => [w, `${w.graph}: ${word(w.from[0])}.${pin(w.from[1])} > ${word(w.to[0])}.${pin(w.to[1])}`])), use = (g: string, n: string) => { const x = graphAt(before, g)?.nodes; return x && Object.hasOwn(x, n) ? x[n]!.use : ''; };
  const key = (w: { from: readonly string[]; to: readonly string[] }) => JSON.stringify([w.from, w.to]);
  for (const e of edits) {
    if (e.do === 'disconnect') all = all.filter(w => w.graph !== e.graph || key(w) !== key(e));
    else if (e.do === 'renameWord') { for (const w of all) if (w.graph === e.graph && w.to[0] === e.node && w.to[1] === e.from) w.to[1] = e.to; }
    else if (e.do === 'renamePin') {
      const part = `${e.as}:${e.id}`;
      // Outside, on every node that is this part, and inside, on its edge.
      for (const w of all) {
        const [arrives, leaves] = e.side === 'in' ? [part, 'in'] : ['out', part], here = (end: [string, string], u: string, inside: boolean) => { if ((!inside || w.graph === part) && use(w.graph, end[0]) === u && end[1] === e.from) end[1] = e.to; };
        here(w.to, arrives, arrives === 'out'); here(w.from, leaves, leaves === 'in');
        // What an Automata gives is named by the blocks it plays.
        if (e.side === 'out' && use(w.graph, w.from[0]) === 'automata' && w.from[1] === e.from && !graphAt(after, w.graph)?.wires.some(x => key(x) === key(w))) w.from[1] = e.to;
      }
    }
  }
  return all.filter(w => { const g = graphAt(after, w.graph); return g && Object.hasOwn(g.nodes, w.from[0]) && Object.hasOwn(g.nodes, w.to[0]) && !g.wires.some(x => key(x) === key(w)); }).map(w => first.get(w)!);
}
