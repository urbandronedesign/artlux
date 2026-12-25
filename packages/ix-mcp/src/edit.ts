// The edits of the contract, tried on a copy. A refusal says which one, why, what is there, and how a right one looks.
import { LIBRARY, libraryPins } from '@artlux/ix-contracts';
import type { Arrow, Edit, Machine, Pins, Project } from '@artlux/ix-contracts';
import { applyEdits, graphAt, graphs, pinsOfNode } from '@artlux/ix-project';
import { codesOf, reordered, sending } from './border.ts';
import { brief, full } from './brief.ts';
import { recipe, recipeNames } from './library.ts';
import { mend } from './mend.ts';
import { complete, machineAt, placeNodes, placeStates, reopen } from './place.ts';
import type { Filled, Given } from './place.ts';
import { channelNames, graphNames, nodeNames, outputNames, stateNames } from './say.ts';
import { pinText, hasCode } from './outline.ts';
import { asSetting } from './tracks.ts';
import { among, id as word, json, line, pin, plural, quote, refuse, sentence, some } from './text.ts';
import type { Named } from './text.ts';

/** One right edit of each sort. A test applies them all to the test project, so none can go stale. */
export type Do = Exclude<Edit['do'], 'setOrigin'> | 'setTracks';
export const EXAMPLES: { [K in Do]: object } = {
  addNode: { do: 'addNode', graph: 'root', id: 'lfo', node: { use: 'artlux/lfo@1', in: { Speed: { value: 0.2 } } } },
  removeNode: { do: 'removeNode', graph: 'root', id: 'sea' },
  moveNode: { do: 'moveNode', graph: 'root', id: 'sea' },
  renameNode: { do: 'renameNode', graph: 'root', id: 'eve', name: 'Evening' },
  setPuck: { do: 'setPuck', graph: 'root', id: 'puck', puck: 1 },
  setSetting: { do: 'setSetting', graph: 'root', id: 'sea', name: 'File', value: 'assets/waves.mp4' },
  setTracks: { do: 'setTracks', graph: 'block:stones', id: 'tl', tracks: [{ name: 'Titles', kind: 'pictures', clips: [{ in: 'Film 2', start: 4000, length: 6000, fadeIn: 1000 }] }, { name: 'Films', kind: 'pictures', clips: [{ in: 'Film 1', start: 0, length: 10000 }] }, { name: 'Light', kind: 'value', min: 0, max: 1, keys: [{ t: 0, v: 0 }, { t: 5000, v: 1, ease: 'easeOutSine' }] }, { name: 'Bell', kind: 'events', marks: [2500, 7500] }] },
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
  setSheet: { do: 'setSheet', as: 'block', id: 'quiz', sheet: { about: 'Two answers around a puck; the right one gives a point.', tags: ['question', 'game'] } },
  renamePin: { do: 'renamePin', as: 'block', id: 'stones', side: 'in', from: 'Film 1', to: 'First Film' },
  renameWord: { do: 'renameWord', graph: 'root', node: 'logic', from: 'start', to: 'go' },
  setChannel: { do: 'setChannel', id: 'found', channel: { name: 'game/found', kind: 'number', start: 0, min: 0, max: 3, of: 'table', write: 'logic' } },
  removeChannel: { do: 'removeChannel', id: 'unused' },
  setOutput: { do: 'setOutput', id: 'back', output: { kind: 'screen', name: 'Back wall', width: 1920, height: 1080 } },
  removeOutput: { do: 'removeOutput', id: 'unused' },
  renamePiece: { do: 'renamePiece', output: 'wall', from: 'Door', to: 'Gate' },
};
export const DOS = Object.keys(EXAMPLES) as Do[];

/** What stands in the description of `edit`: the edits that make most of a piece. The others are one question to `find` away, or a small model loses the thread before it begins. */
export const SHORT = `The changes, done in order. You choose the ids of new things; later edits can use them. Without "graph" an edit is in "root"; for a block or puck UI add "graph": "block:<id>" or "puck:<id>". A pin is "node id.Pin Name". No places: they are found for you. One of each:
{"do":"addNode","id":"lfo","use":"artlux/lfo@1","name":"Waves","in":{"Speed":0.2}}  (take "use" and the pins from find; an input is a value or {"channel": id}; settings stand in "set": {"File": "assets/sea.mp4"})
{"do":"addRecipe","name":"A 3D scene on a screen, with nodes"}  (many nodes and wires at once: find gives the names of the recipes and the ids they make)
{"do":"connect","from":"lfo.Wave","to":"strip.Colour"}  (disconnect is written the same)
{"do":"setInput","id":"lfo","name":"Speed","input":0.5}
{"do":"setSetting","id":"sea","name":"File","value":"assets/waves.mp4"}
{"do":"addState","machine":{"graph":"root","node":"logic"},"id":"pause","state":{"name":"Pause","play":"water"}}  (play: a block node of the same graph)
{"do":"addArrow","machine":{"graph":"root","node":"logic"},"arrow":{"id":"a9","from":"rest","to":"pause","when":{"word":"start"}}}
{"do":"changeArrow","machine":{"graph":"root","node":"logic"},"id":"a1","change":{"if":{"all":[{"channel":"hour","op":"above","value":18}]}}}  (when: {"word": w} | {"after": ms} | {"block": "finished"} | {"value": {"all": [{"channel":"hour","op":"above","value":18}]}}; "if" takes the same {"all": …})
{"do":"removeNode","id":"sea"}
All others, each explained by find with its name, such as {"words": "setTracks"}: moveNode renameNode setPuck setTracks | changeState removeState setFirst moveArrow removeArrow renameWord | addPart removePart renamePart setPins setSheet renamePin (blocks and puck UIs) | setChannel removeChannel | setOutput removeOutput renamePiece. The code of a ThreeJS node goes with write_code.`;
/** The whole language, in the pieces that `find` gives. */
export const GRAMMAR = `One edit is {"do": ..., its fields}. You choose the ids of new things (a letter, then letters, digits, - or _), so later edits of the list can use them.
g (graph) = "root", "block:<id>" or "puck:<id>". m (machine) = {"graph": g, "node": <automata>, "inside"?: [states to go through]}. A pin is "node.Pin Name" or ["node", "Pin Name"], exact name. An input is a value, or {"channel": id}. In addNode the fields of node can stand beside "do". Without graph: root. Leave out every "at": places are found for you.
NODES addNode {graph, id, node: {use, name?, set?: {Setting: value}, in?: {Input: {"value": v} | {"channel": id, "puck"?: 1|2}}, puck?, machine?}} | removeNode {graph, id} | renameNode {graph, id, name} | setSetting {graph, id, name, value} | setInput {graph, id, name, input | null} | connect, disconnect {graph, from: pin, to: pin} | setPuck {graph, id, puck: 1|2|null} | moveNode {graph, id} finds a new place | addRecipe {name} puts all nodes and wires of a recipe of find into root, with the ids that find shows
use = a library node ("artlux/timeline@1", see find), "block:<id>", "puck:<id>" or "automata".
TIMELINE setTracks {graph, id, tracks: [TRACK], inputs?: [names]} writes all tracks of a Timeline; the first is in front; times in ms; look at the node shows them in this form. null takes them away. Ids are found for you: keep those you have read.
TRACK {name, kind: "pictures", clips: [{in, start, length, from?, again?: true, span?, fadeIn?, fadeOut?}], hidden?: true} | {name, kind: "value", min, max, unit?, keys: [{t, v, ease?}]} | {name, kind: "colour", keys: [{t, v: {r, g, b}, ease?}]} | {name, kind: "events", marks: [t]}. "in" is an input of the Timeline: each name used in a clip becomes one, and takes a film (VideoFile), an image or a live picture by a wire, after this edit. Clips of one track may touch, never overlap: a crossfade is two tracks, the upper one with fadeIn. again needs span, the whole length of the film. Each track of values, colours or events is an output with its name. Set Length to the end of the last clip. ease: linear, hold, easeInSine, easeOutSine, easeInOutSine, and the same with Quad, Cubic, Quart, Quint, Expo, Circ, Back, Elastic, Bounce.
LOGIC addState {machine: m, id, state: {name, play?: <block node in the same graph>, end?: true, sets?: [{channel, to} | {channel, add}], inside?: MACHINE}} | changeState {machine, id, change: {any of these, null removes}} | removeState, setFirst {machine, id} | addArrow {machine, arrow: ARROW, before?: <arrow>} | changeArrow {machine, id, change: {from?, to?, when?, if?: ... | null}} | moveArrow {machine, id, before | null} | removeArrow {machine, id} | renameWord {graph, node, from, to}
MACHINE {first, states: {id: state}, arrows: [ARROW]}. ARROW {id, from, to, when, if?}; the first in the list that can leave wins.
when = {"word": "start"} an event input of that name, which exists as soon as an arrow has it; a word is heard by the state that is active when it arrives, and never remembered: of two events of one tap, the second meets the state that the first one led to | {"after": ms} | {"block": "finished"} | {"states": "finished"} an end state inside | {"value": COND, "already"?: true} becomes true; takes no if.
COND {"all" | "any": [{channel, op: "is"|"not"|"above"|"below", value, who?: "this"|"other"|"any"|"every"}]}; who only for a channel of a puck.
A value input takes one wire: a new one replaces it. An event input takes any number, and so does an input marked "or list": it gets all of them as one list, in the order of the nodes on the canvas, from top to bottom.
An input marked (optional) is wired and set as any other; the canvas only hides it on the node until a wire arrives.
PARTS addPart {as: "block"|"puck", part: {id, name, inputs?: [{name, kind}], outputs?: [{name, kind}], graph?: {nodes: {id: node}, wires: [{from: pin, to: pin}]}}} the nodes "in" (use "in") and "out" (use "out") are made if missing: inputs come out of in, outputs go into out. The node in also gives the event "start", each time the block begins: it is built in, so wire ["in", "start"] and never declare it. A puck UI needs a node "artlux/puck-page@1", or nobody sees its buttons and dials: it shows those whose setting "On Page" names its page, and those that name none (on every page) | setPins {as, id, inputs?, outputs?} the whole lists | setSheet {as, id, sheet: {about?, tags?, shelf?} | null} what a block says about itself in the library | renamePin {as, id, side: "in"|"out", from, to} | renamePart {as, id, name} | removePart {as, id}
kinds: number, switch, text, choice, colour {r,g,b 0..1}, point {x,y in mm from the top left corner of the table}, list, transform (a place, from Transform (SRT)), content (a file such as "assets/sea.mp4"), picture, event (pins only).
CHANNELS setChannel {id: "score", channel: {name: "game/score", kind, start, min?, max?, unit?, choices?, of: "table"|"puck", write: "all"|"logic", keep?: true}} | removeChannel {id}. Everywhere else a channel is called by its id ("score"), never by its name ("game/score")
ROOM setOutput {id, output: {kind: "table", name, widthMm, heightMm} | {kind: "screen", name, width, height} | {kind: "strip", name, count, host, universe, channel, order: "rgb"|"rbg"|"grb"|"gbr"|"brg"|"bgr", protocol: "artnet"|"sacn"}} | removeOutput {id} | renamePiece {output, from, to}. A screen may have "pieces", the objects one projector lights: its Screen node then has one input for each, called as the object, and no Picture. An object with "input" is a slice: it reads the input of that name, which several slices share (one wire, one input), and "part" [x, y, width, height] 0..1 is what it takes of that picture. "picture" {width, height} of a screen is the size of its pictures before they are cut; without it, that of the screen. Wire pictures into the inputs; only the author adds, removes or fits them. Rename one with renamePiece only, or its wire is lost. A new strip has the host "127.0.0.1": the author sets the address. Where an output is sent (host, universe, channel, protocol, the mapping, the pieces and the "picture" of a screen) is never yours to change: send those fields as they are`;

/** `find` with the name of an edit: how it is written, with all that belongs to it, and a right one. Null: no such edit. */
export function manual(words: string): string | null {
  const w = words.trim().toLowerCase(), k = DOS.find(d => d.toLowerCase() === w);
  if (/^(all )?edits?$/.test(w)) return `${GRAMMAR}\nNow call edit.`;
  if (w === 'addrecipe') return `{"do": "addRecipe", "name": …} puts all nodes and wires of a recipe into root. find with one of these names shows what it makes:\n${recipeNames().join('\n')}\nNow call edit with it.`;
  // "modify arrow condition"
  const thing = /\b(change|modify|edit|update|set|write)\b.*\b(arrow|state|condition|transition)s?\b/.exec(w)?.[2];
  if (!k && thing) return manual(thing === 'state' ? 'changeState' : 'changeArrow');
  if (!k) return null;
  const all = GRAMMAR.split(/\n(?=NODES|TIMELINE|LOGIC|A value input|PARTS|kinds:|CHANNELS|ROOM)/), about = all.slice(1).filter(s => new RegExp(`\\b${k}\\b`).test(s)), kinds = /addPart|setPins|setChannel/.test(k) ? all.filter(s => s.startsWith('kinds:')) : [];
  return [all[0]!, ...about, ...kinds, `Example: ${json(brief(EXAMPLES[k]))}`, 'Now call edit with it.'].join('\n');
}

/** Code in an edit would be a text in a text: `write_code` takes it as it is, and knows if it was tried. */
const NO_CODE = 'the code of a node is not written with edit. Call write_code with {"node": "root/<id>", "code": …}, or with "name" for a new one. Nothing was changed.';
/** `from`: which edit of the call each one is; below 0, it was taken before. */
function noCode(given: unknown[], from: number[] = given.map((_, i) => i)): void {
  const code = (n: unknown) => { const x = n as Loose | null | undefined; return typeof x?.use === 'string' && hasCode(x.use) && !!x.set?.Code; };
  for (const [i, e] of (given as (Loose | null)[]).entries()) if (from[i]! >= 0 && (code(e?.node) || Object.values((e?.part?.graph?.nodes ?? {}) as Loose).some(code) || (e?.do === 'setSetting' && e.name === 'Code'))) refuse(`Edit ${from[i]! + 1}: ${NO_CODE}`);
}

/** `asked`: how many of the edits, from the first one, were asked for; the others filled gaps. `made`: what each recipe became. */
export type Prepared = { edits: Edit[]; project: Project; filled: Filled; asked: number; made: string[] };
export const MAX_EDITS = 200, MAX_NEW = 500;

/** Complete, placed, and tried. Refuses with a lesson. `skip`: so many at the start were taken before, and are not counted when one is named. */
export function prepare(p: Project, given: unknown[], places: Given = new Map(), code = false, skip = 0): Prepared {
  given = given.map(full);
  // Only the app knows from which library a part was taken.
  const lie = given.slice(skip).findIndex(e => (e as Loose | null)?.do === 'setOrigin');
  if (lie >= 0) refuse(`Edit ${lie + 1}: setOrigin is made by the app only. Nothing was changed.`);
  if (!code) noCode(given.slice(skip));
  const { list, from, made: recipes } = spread(p, given, skip), { given: right, ...placed } = place(p, list, places, from), made = { ...placed, asked: list.length, made: recipes }, no = made.project === p ? null : sending(p, made.project);
  if (!code) {
    // Once more, with the names put right: "code" is Code, "three" is ThreeJS. Then in the result, whatever way it came: only code that is there already.
    noCode(right, from);
    const old = applyEdits(p, made.edits.slice(0, from.filter(i => i < 0).length), libraryPins), had = codesOf(old.ok ? old.project : p), all = new Set([...had.values()].map(c => c.code));
    for (const [at, c] of codesOf(made.project)) if (had.get(at)?.code !== c.code && !all.has(c.code)) refuse(`${word(c.id)}: ${NO_CODE}`);
  }
  if (no) refuse(`${no}. Nothing was changed.`);
  return made;
}
/** A recipe by its name stands for its edits: a small model cannot write twenty of them in one JSON. `from`: which edit of the call each one came from. */
function spread(p: Project, given: unknown[], skip: number): { list: unknown[]; from: number[]; made: string[] } {
  const list: unknown[] = [], from: number[] = [], made: string[] = [], taken = new Set<string>();
  given.forEach((e, i) => {
    const x = e as Loose | null, r = x?.do === 'addRecipe' ? recipe(p, String(x.name ?? x.recipe ?? x.id ?? ''), taken) : null;
    if (x?.do === 'addRecipe' && !r) refuse(`Edit ${i + 1 - skip}: which recipe? "name" is one of: ${recipeNames().map(n => `"${n}"`).join(', ')}. Nothing was changed.`);
    if (r && x!.graph !== undefined && x!.graph !== 'root') refuse(`Edit ${i + 1 - skip}: a recipe goes into root only. In a block, use addNode and connect. Nothing was changed.`);
    if (r) made.push(`Of "${r.name}": ${r.edits.flatMap(n => (n.do === 'addNode' ? [`${n.id} (${LIBRARY[n.node.use]?.name ?? n.node.use})`] : [])).join(', ')}${r.edits.flatMap(n => (n.do === 'connect' && Object.hasOwn(p.root.nodes, n.to[0]) && !r.edits.some(o => o.do === 'addNode' && o.id === n.to[0]) ? [`; its picture goes to your ${word(n.to[0])}`] : [])).join('')}.`);
    for (const y of (r?.edits ?? [e]) as (Loose | null)[]) { const id = y?.id ?? y?.part?.id; if (typeof id === 'string' && /^(add|setChannel)/.test(String(y!.do))) taken.add(id); list.push(y); from.push(i - skip); }
  });
  return { list, from, made };
}
/** `given`: with the names put right. */
function place(p: Project, given: unknown[], places: Given, from: number[]): Omit<Prepared, 'asked' | 'made'> & { given: unknown[] } {
  const whole = (l: unknown[]): Filled => {
    const f = complete(l);
    // What a Timeline has at that point of the list: its ids stay, and the edits before may have made it.
    f.edits.forEach((e, i) => { if ((e as { do?: unknown } | null)?.do !== 'setTracks') return; const r = applyEdits(p, f.edits.slice(0, i), libraryPins); f.edits[i] = asSetting(r.ok ? r.project : p, e as Loose) as Edit; });
    return f;
  };
  let filled = whole(given);
  if (filled.fresh > MAX_NEW) refuse(`${filled.fresh} new nodes and states in one call: ${MAX_NEW} at most. Make it in several calls. Nothing was changed.`);
  // Where the first one is refused, a name that can only mean one thing is put right, and all are tried again. Each turn goes one edit further, or ends.
  for (let at = -1; ;) {
    const r = applyEdits(p, filled.edits, libraryPins);
    if (r.ok || r.index <= at || r.index >= given.length) break;
    const before = applyEdits(p, filled.edits.slice(0, r.index), libraryPins), e = given[at = r.index], better = before.ok ? mend(before.project, e) : e;
    if (better === e) break;
    given = given.with(at, better); filled = whole(given);
  }
  const { edits } = filled;
  const attempt = (): Project => {
    const r = applyEdits(p, edits, libraryPins);
    return r.ok ? r.project : refuse(lesson(p, edits, r.index, r.reason, given, from));
  };
  const bare = attempt(), n = edits.length, open = filled.open.length;
  if (bare === p) return { edits, project: p, filled, given };
  const tidy = (calm: boolean): Project => {
    let project = bare;
    if (calm) {
      edits.length = n;
      // What was only to be moved, without a place, stays where it is; the places from before stay too.
      filled.open = filled.open.slice(0, open).filter(o => { const old = o.thing.do === 'moveNode' ? graphAt(p, o.graph)?.nodes[o.node] : undefined; if (old) o.thing.at = [...old.at]; return !old; });
      project = attempt();
    } else if (reopen(filled, p, project, places)) project = attempt();
    if (filled.open.some(o => o.state !== undefined)) { placeStates(filled, project); project = attempt(); }
    const m = edits.length, waiting = filled.open.some(o => o.state === undefined);
    placeNodes(filled, p, project, calm);
    return waiting || edits.length > m ? attempt() : project;
  };
  const unsaid = new Set<unknown>(filled.open.map(o => o.thing));
  const project = tidy(false);
  // On a list, what stands higher comes first: a drawing that is only tidier must not change what the piece does.
  const asked = applyEdits(p, edits.slice(0, n).filter(e => e.do !== 'moveNode' || !unsaid.has(e)), libraryPins);
  return { edits, project: asked.ok && reordered(asked.project, project, p).length ? tidy(true) : project, filled, given };
}

type Loose = Record<string, any>;
function lesson(p: Project, edits: Edit[], index: number, reason: string, given: unknown[], from: number[]): string {
  const e = (edits[index] ?? {}) as Loose, said = String((given[index] as Loose | null | undefined)?.do ?? e?.do), ex = Object.hasOwn(EXAMPLES, said) ? EXAMPLES[said as Do] : null;
  // The things made by the edits before this one count as there.
  const before = applyEdits(p, edits.slice(0, index), libraryPins), tips = ex ? options(before.ok ? before.project : p, e, reason) : [among('edit', String(e?.do), DOS.map(id => ({ id })))];
  return [`Edit ${(from[index] ?? index) + 1} of ${(from.at(-1) ?? 0) + 1}${ex ? ` (${said})` : ''}: ${sentence(before.ok ? before.project : p, reason, 400)}.`, ...tips, ...(ex ? [`Example: ${json(brief(ex))}`] : []), 'Nothing was changed.'].join('\n');
}

function arrowOf(m: Machine | undefined, id: string, inside: string[] = []): { arrow: Arrow; inside: string[] } | null {
  const arrow = m?.arrows.find(a => a.id === id);
  return arrow ? { arrow, inside } : Object.entries(m?.states ?? {}).reduce<ReturnType<typeof arrowOf>>((r, [k, s]) => r ?? (s.inside ? arrowOf(s.inside, id, [...inside, k]) : null), null);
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
    // An arrow is no input: what a small model wants to change is given with all that it has now.
    const own = Object.hasOwn(g.nodes, text(e.id)) ? arrowOf(g.nodes[e.id]!.machine, text(e.name)) : null;
    if (own) tips.push(`"${word(e.name)}" is an arrow. Change it with ${json({ do: 'changeArrow', machine: { graph: path, node: e.id, ...(own.inside.length && { inside: own.inside }) }, id: e.name, change: { when: own.arrow.when, ...(own.arrow.if && { if: own.arrow.if }) } })}, with your values in it.`);
    else if ((e.do === 'setInput' || e.do === 'setSetting') && Object.hasOwn(g.nodes, text(e.id))) { const l = pins(e.id)?.[e.do === 'setInput' ? 'in' : 'set'] ?? []; tips.push(`${e.do === 'setInput' ? 'Inputs' : 'Settings'} of ${e.id}: ${l.map(pinText).join(', ') || 'none'}.`); }
    if (e.do === 'setInput' && /object|value|channel|needs a/.test(reason)) tips.push('An input is {"value": 0.5} or {"channel": "hour"}.');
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
const DID: Record<Edit['do'], [string, (e: any) => string]> = (() => {
  const at = (e: Loose) => word(`${e.graph}/${e.id}`), m = (e: Loose) => [e.machine.graph, e.machine.node, ...(e.machine.inside ?? [])].join('/'), state = (e: Loose) => word(`${m(e)}/${e.id}`), wire = (e: Loose) => `${word(e.from[0])}.${pin(e.from[1])} > ${word(e.to[0])}.${pin(e.to[1])}`;
  const part = (e: Loose) => word(`${e.as}:${e.part?.id ?? e.id}`), arrow = (e: Loose) => word(String(e.arrow?.id ?? e.id)), own = (e: Loose) => word(e.id);
  return { addNode: ['added', at], removeNode: ['removed', at], moveNode: ['moved', at], renameNode: ['renamed', e => `${at(e)} to ${quote(e.name, 60)}`], setPuck: ['set the puck of', at], setSetting: ['set', e => `${at(e)}.${pin(e.name)}`], setInput: ['set', e => `${at(e)}.${pin(e.name)}`], connect: ['connected', wire], disconnect: ['disconnected', wire],
    addState: ['added state', state], changeState: ['changed state', state], removeState: ['removed state', state], setFirst: ['made first', state], addArrow: ['added arrow', e => `${arrow(e)} (${word(e.arrow.from)} -> ${word(e.arrow.to)})`], changeArrow: ['changed arrow', arrow], moveArrow: ['moved arrow', arrow], removeArrow: ['removed arrow', arrow],
    addPart: ['added', part], removePart: ['removed', part], renamePart: ['renamed', e => `${part(e)} to ${quote(e.name, 60)}`], setPins: ['set the pins of', part], setSheet: ['described', part], setOrigin: ['set where it comes from:', part], renamePin: ['renamed pin', e => `${part(e)}.${pin(e.from)} to ${pin(e.to)}`], renameWord: ['renamed word', e => `${pin(e.from)} to ${pin(e.to)}`], setChannel: ['set channel', own], removeChannel: ['removed channel', own], setOutput: ['set output', own], removeOutput: ['removed output', own], renamePiece: ['renamed object', e => `${quote(e.from, 60)} of ${word(e.output)} to ${quote(e.to, 60)}`] };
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
    // The wires of a track or an input that got another name went along: the other end still stands on this node.
    if (e.do === 'setSetting' && e.name === 'Tracks') { const is = graphAt(after, e.graph)?.wires ?? [], end = (a: readonly string[], b: readonly string[]) => a[0] === b[0] && a[1] === b[1], had = new Set(all.filter(w => w.graph === e.graph).map(key)); all = all.filter(w => w.graph !== e.graph || !is.some(x => !had.has(key(x)) && (w.to[0] === e.id && x.to[0] === e.id && end(w.from, x.from) || w.from[0] === e.id && x.from[0] === e.id && end(w.to, x.to)))); }
    else if (e.do === 'disconnect') all = all.filter(w => w.graph !== e.graph || key(w) !== key(e));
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
