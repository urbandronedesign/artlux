// The edits of the contract, tried on a copy. A refusal says which one, why, what is there, and how a right one looks.
import { FORMULA, ID, LIBRARY, libraryPins, ON_TABLE, PUCKS, readFormula, SENDERS } from '@artlux/ix-contracts';
import type { Arrow, Edit, Machine, Pins, Project, PuckId, SendBy } from '@artlux/ix-contracts';
import { applyEdits, freshId, graphAt, graphs, pinsOfNode, playedNodes } from '@artlux/ix-project';
import { ADDS_SENDER, HERE, codesOf, reordered, sending } from './border.ts';
import { fitPlan, noFit, SIZES } from '@artlux/ix-content/fit';
import { brief, full } from './brief.ts';
import { MAKE_ONE, makeOne } from './one.ts';
import { FRAME_TEXT, FRAME_SHORT, FRAMES, MAKE_FRAME, makeFrame, splitName } from './frames.ts';
import { block, blockExample, blockNames, pinsOfBlock, recipe, recipeNames } from './library.ts';
import { SCENES } from './skills.ts';
import { colours, ends, FIELDS, idFrom, mend, putRight } from './mend.ts';
import { keyNames } from './keys.ts';
import { byThreshold, fromFile, named, settle, takenBy } from './settle.ts';
import { makeRest, REST_TEXT } from './rest.ts';
import { MAKE_PUCK, makePuck, openHands, openNodes, pucksOf } from './pucks.ts';
import { complete, machineAt, placeNodes, placeStates, reopen } from './place.ts';
import type { Filled, Given } from './place.ts';
import { channelNames, deviceNames, graphNames, nodeNames, objectNames, outputNames, sentBy, stateNames } from './say.ts';
import { pinText, hasCode } from './outline.ts';
import { asSetting } from './tracks.ts';
import { CAME, Other, sceneEdits, SCENES_TEXT } from './scenes.ts';
import { byWire } from './wires.ts';
import { freeScreen, needsTable, NO_TABLE, screenFor, watched, wheres, withoutTable, peopleScreen } from './floor.ts';
import { nearestRight, undead } from './dead.ts';
import { cable, cuts, hasGroup, intoPart, intoParts, pinNames } from './parts.ts';
import type { Cut } from './parts.ts';
import { among, closest, id as word, json, line, near, only, pin, plural, quote, refuse, sentence, some } from './text.ts';
import type { Named } from './text.ts';

/** One right edit of each sort. A test applies them all to the test project, so none can go stale. */
/** Made by the app or by the author only: where a part came from, how a picture meets a wall, which device is spoken with, and that a thing on the table is gone: it may have been taught to a camera. */
export const CLOSED = ['setOrigin', 'setMapping', 'removeMapping', 'useMapping', 'setDevice', 'removeDevice', 'removeObject', 'setArea', 'removeArea'] as const;
export type Do = Exclude<Edit['do'], (typeof CLOSED)[number]> | 'setTracks';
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
  setRegion: { do: 'setRegion', id: 'copies', change: { kind: 'repeat' } },
  renamePin: { do: 'renamePin', as: 'block', id: 'stones', side: 'in', from: 'Film 1', to: 'First Film' },
  renameWord: { do: 'renameWord', graph: 'root', node: 'logic', from: 'start', to: 'go' },
  setChannel: { do: 'setChannel', id: 'found', channel: { name: 'game/found', kind: 'number', start: 0, min: 0, max: 3, of: 'table', write: 'logic' } },
  removeChannel: { do: 'removeChannel', id: 'unused' },
  setOutput: { do: 'setOutput', id: 'back', output: { kind: 'screen', name: 'Back wall', width: 1920, height: 1080 } },
  removeOutput: { do: 'removeOutput', id: 'unused' },
  setObject: { do: 'setObject', id: 'stone', object: { name: 'Stone', width: 80, depth: 60 } },
  renamePiece: { do: 'renamePiece', output: 'wall', from: 'Door', to: 'Gate' },
  renameProject: { do: 'renameProject', name: 'Evening' },
};
export const DOS = Object.keys(EXAMPLES) as Do[];
export const NO_DEVICE = 'The room has no device yet. Only the author adds one: the button Devices on the page Outputs. Leave the setting Device out, and tell them which device is missing and what it sends or gets.';
/** What is written shorter than the contract says it. */
/** The change that an addBlock stands in. */
const WIRED = new WeakMap<object, readonly unknown[]>();
export const SUGAR = ['addRecipe', 'addBlock', 'addPin', 'makeBlock', 'makeParts', 'makeForEach', 'makeRepeat', 'makePuck', 'makeRest', 'makeOne', 'makeFit', 'makeScene', 'bringProject', 'renameOutput'];

/** What stands in the description of `edit`: the edits that make most of a piece. The others are one question to `find` away, or a small model loses the thread before it begins. */
export const SHORT = `The changes, done in order. You choose the ids of new things; later edits can use them. Without "graph" an edit is in "root"; for a block or puck UI add "graph": "block:<id>" or "puck:<id>". A pin is "node id.Pin Name". No places: they are found for you. One of each:
{"do":"addNode","id":"lfo","use":"artlux/lfo@1","name":"Waves","in":{"Speed":0.2}}  (take "use" and the pins from find; an input is a value or {"channel": id}; settings stand in "set": {"File": "assets/sea.mp4"})
{"do":"addRecipe","name":"A 3D scene on a screen, with nodes"}  (many nodes at once: find gives the names and ids)
{"do":"connect","from":"lfo.Wave","to":"strip.Colour"}  (disconnect: the same)
{"do":"setInput","id":"lfo","name":"Speed","input":0.5}
{"do":"setSetting","id":"sea","name":"File","value":"assets/waves.mp4"}
{"do":"addState","machine":{"graph":"root","node":"logic"},"id":"pause","state":{"name":"Pause","play":"water"}}  (play: a block node)
{"do":"addArrow","machine":{"graph":"root","node":"logic"},"arrow":{"id":"a9","from":"rest","to":"pause","when":{"word":"start"}}}
{"do":"changeArrow","machine":{"graph":"root","node":"logic"},"id":"a1","change":{"if":{"all":[{"channel":"hour","op":"above","value":18}]}}}  (when: {"word": w} | {"after": ms} | {"block": "finished"} | {"value": {"all": [{"channel":"hour","op":"above","value":18}]}}; "if" takes the same {"all": …})
{"do":"removeNode","id":"sea"}
{"do":"renameOutput","id":"wall","name":"Hall"}  (the author's word for a screen or strip)
{"do":"addPin","as":"puck","id":"menu","side":"out","name":"Home","kind":"event"}  (then connect it, inside with "graph": "puck:menu" to "out.Home", outside from "menu.Home")
{"do":"makeBlock","name":"Welcome","nodes":["words","sheet"],"play":true}  (nodes become a block, wires and all. play: a state plays it)
${FRAME_SHORT}
${MAKE_PUCK}  (all around a puck, with wires, channels and the Table. use: button, button-ring, radial-menu, carousel, dial (a finger moves along the ring; with "set": {"Turned By": "The puck"} turning the puck does too, one turn from min to max), arc-slider (one finger on a ring), step-ring, time-ring (a time line to turn), toggle, xy-pad, label, gauge, card. For both pucks ("puck": 1: one only). "of": "puck" at a thing: a value of their own for each person. A choice writes its WORD into a new "channel". A button gives "menu.Back".)
The others, each explained by find with its name: moveNode renameNode setPuck setTracks | changeState removeState setFirst moveArrow removeArrow renameWord | addPart removePart renamePart setPins setSheet renamePin (blocks and puck UIs) setRegion | setChannel removeChannel | setOutput removeOutput renamePiece (one slice) setObject | renameProject | addBlock (a ready block) | makeParts (a full page into named blocks) | makeRest (invites) | makeFit | makeScene bringProject. The code of a ThreeJS node goes with write_code.`;
/** The whole language, in the pieces that `find` gives. */
export const GRAMMAR = `One edit is {"do": ..., its fields}. You choose the ids of new things (a letter, then letters, digits, - or _), so later edits of the list can use them.
g (graph) = "root", "block:<id>" or "puck:<id>". m (machine) = {"graph": g, "node": <automata>, "inside"?: [states to go through]}. A pin is "node.Pin Name" or ["node", "Pin Name"], exact name. An input is a value, or {"channel": id}. In addNode the fields of node can stand beside "do". Without graph: root. Leave out "at", the place of a node on the canvas: it is found for you. It counts for one thing only, the order of what lies over each other (Layers): the node that stands highest is behind. New nodes are placed in the order of your wires, so wire the one behind first; or say "at": [x, y], where a smaller y is higher.
NODES addNode {graph, id, node: {use, name?, set?: {Setting: value}, in?: {Input: {"value": v} | {"channel": id, "puck"?: 1|2|3} | {"states": ["logic/quiz"]}}, puck?, machine?}} | removeNode {graph, id} | renameNode {graph, id, name} | setSetting {graph, id, name, value} | setInput {graph, id, name, input | null} | connect, disconnect {graph, from: pin, to: pin} | setPuck {graph, id, puck: 1|2|3|null, during?: <block node in root> | null} (during: it is there only while that block plays. Or "states": ["logic/quiz"], <automata>/<state>: only while one is active. A switch such as Show or Enabled takes {"states": […]} too) | moveNode {graph, id, at?: [x, y]}, without at it finds a new place | addRecipe {name} puts all nodes and wires of a recipe of find into root, with the ids that find shows | addBlock {name, play?: true | <automata>} puts a building block of the app into root with all its parts; with play, a new state of the Automata plays it and the outputs that fit are wired: then add the arrows to and from that state | makeBlock {name, nodes: [ids in root], play?: true} puts nodes that are there into a new block, wires and all; with play, a new state of the Automata plays it, and an Automata is made if there is none. Not for Screen, Table, LEDStrip and VideoFile: these stay in root
use = a library node ("artlux/timeline@1", see find), "block:<id>", "puck:<id>" or "automata".
TIMELINE setTracks {graph, id, tracks: [TRACK], inputs?: [names]} writes all tracks of a Timeline; the first is in front; times in ms; look at the node shows them in this form. null takes them away. Ids are found for you: keep those you have read.
TRACK {name, kind: "pictures", clips: [{in, start, length, from?, again?: true, span?, fadeIn?, fadeOut?, volume?, silent?: true}], hidden?: true} | {name, kind: "value", min, max, unit?, keys: [{t, v, ease?}]} | {name, kind: "colour", keys: [{t, v: {r, g, b}, ease?}]} | {name, kind: "events", marks: [t]}. "in" is an input of the Timeline: each name used in a clip becomes one, and takes a film (VideoFile), an image or a live picture by a wire, after this edit. Clips of one track may touch, never overlap: a crossfade is two tracks, the upper one with fadeIn. again needs span, the whole length of the film. Each track of values, colours or events is an output with its name. Set Length to the end of the last clip. Films sound while the setting Sound is on: a new Timeline has it on, an old one without it is silent, so set it only when the author wants sound. Volume (0 to 1) is an input of the Timeline and a field of a clip; silent mutes one clip; the fades of a clip fade its sound too. ease: linear, hold, easeInSine, easeOutSine, easeInOutSine, and the same with Quad, Cubic, Quart, Quint, Expo, Circ, Back, Elastic, Bounce.
LOGIC addState {machine: m, id, state: {name, play?: <block node in the same graph>, end?: true, sets?: [{channel, to} | {channel, add}], inside?: MACHINE}} | changeState {machine, id, change: {any of these, null removes}} | removeState, setFirst {machine, id} | addArrow {machine, arrow: ARROW, before?: <arrow>} | changeArrow {machine, id, change: {from?, to?, when?, if?: ... | null}} | moveArrow {machine, id, before | null} | removeArrow {machine, id} | renameWord {graph, node, from, to}
MACHINE {first, states: {id: state}, arrows: [ARROW]}. ARROW {id, from, to, when, if?}; the first in the list that can leave wins.
when = {"word": "start"} an event input of that name, which exists as soon as an arrow has it; a word is heard by the state that is active when it arrives, and never remembered: of two events of one tap, the second meets the state that the first one led to | {"after": ms} | {"block": "finished"} | {"states": "finished"} an end state inside | {"value": COND, "already"?: true} becomes true; takes no if.
COND {"all" | "any": [{channel, op: "is"|"not"|"above"|"below", value, who?: "this"|"other"|"any"|"every"}]}; who only for a channel of a puck.
A value input takes one wire: a new one replaces it. An event input takes any number, and so does an input marked "or list": it gets all of them as one list, in the order of the nodes on the canvas, from top to bottom (see "at").
An input marked (optional) is wired and set as any other; the canvas only hides it on the node until a wire arrives.
PARTS addPart {as: "block"|"puck", part: {id, name, inputs?: [{name, kind}], outputs?: [{name, kind}], graph?: {nodes: {id: node}, wires: [{from: pin, to: pin}]}}} the nodes "in" (use "in") and "out" (use "out") are made if missing: inputs come out of in, outputs go into out. The node in also gives the event "start", each time the block begins: it is built in, so wire ["in", "start"] and never declare it. A puck UI needs a node "artlux/puck-page@1", or nobody sees its buttons and dials: it shows those whose setting "On Page" names its page, and those that name none (on every page) | setPins {as, id, inputs?, outputs?} the whole lists | addPin {as, id, side: "in"|"out", name, kind} one more | setSheet {as, id, sheet: {about?, tags?, shelf?} | null} what a block says about itself in the library | renamePin {as, id, side: "in"|"out", from, to} | renamePart {as, id, name} | removePart {as, id}
${FRAME_TEXT}
kinds: number, switch, text, choice, colour {r,g,b 0..1}, point {x,y in mm from the top left corner of the table; 2D nodes: from the middle, 1000 high, and so say Puck and Touches with Units Picture}, list, transform (a place, from Transform (SRT)), content (a file such as "assets/sea.mp4"), picture, event (pins only).
CHANNELS setChannel {id: "score", channel: {name: "game/score", kind, start, min?, max?, unit?, choices?, of: "table" (one for the piece)|"puck" (one per puck), write: "all"|"logic", keep?: true}} | removeChannel {id}. Elsewhere say its id ("score"), never its name
PROJECT renameProject {name}: only when the author asks; the folder keeps its own.
ROOM setOutput {id, output: {kind: "table", name, widthMm, heightMm} | {kind: "screen", name, width, height} | {kind: "strip", name, count, host, universe, channel, order: "rgb"|"rbg"|"grb"|"gbr"|"brg"|"bgr", protocol: "artnet"|"sacn"}} | setObject {id, object: {name, width, depth}} mm, for TableObject | removeOutput {id} (never a screen that was fitted, nor a sender, nor a lamp or strip with an address: the author does that) | renamePiece {output, from, to}. A screen may have "pieces", the objects one projector lights: its Screen node then has one input for each, called as the object, and no Picture. An object with "input" is a slice: it reads the input of that name, which several slices share (one wire, one input), and "part" [x, y, width, height] 0..1 is what it takes of that picture. "picture" {width, height} of a screen is the size of its pictures before they are cut; without it, that of the screen. Wire pictures into the inputs; the author adds, removes, fits them. Rename one with renamePiece only, or its wire is lost. A new strip has the host "127.0.0.1": the author sets the address. Where an output is sent (host, universe, channel, protocol, the mapping, the pieces and the "picture" of a screen) is never yours to change: send those fields as they are`;

const PARTS_TEXT = `A page that a person can read. {"do":"makeParts"} lets the app find the parts of the first page, cut where few wires cross; "graph": "block:<id>" does it inside a block. Your own cut and names are better: {"do":"makeParts","parts":[{"name":"Sky","nodes":["sun","clouds"]},{"name":"Boat","nodes":["hull","sail","swing"]}]}. Every wire stays, order and memory too, so the piece does the same. Logic, films, channels, pucks and outputs stay outside. It is done last in its call.
CABLES: pins of a block with the same "group" are one line on the node, and their wires one thick line. makeBlock and makeParts give groups by themselves. A new pin: {"do":"addPin","as":"block","id":"boat","side":"in","name":"Camera X","kind":"number","group":"Camera"}. Join a whole group: {"do":"connect","from":"view.Camera","to":"boat.Camera"}: pins of the same name are wired, the answer names what is left over. The other end can be the node alone, "to": "boat". disconnect takes the group away.
How to plan a page: find "readable patches".`;
/** What is there, or works, only while a state is active. */
const WHILE = `ONLY WHILE A STATE IS ACTIVE. No channel, no wire. A state is "<automata>/<state>", such as "logic/quiz"; several: any of them.
All of a puck UI: {"do":"setPuck","id":"menu","states":["logic/quiz"]}; while a block plays: "during": "house". One without either is there whenever no other one is for this puck.
One button, dial or menu: {"do":"setInput","graph":"puck:menu","id":"answer","name":"Show","input":{"states":["logic/quiz"]}}: otherwise it is not there. "Enabled" in place of "Show": it stays, pale, and nobody can touch it. In makePuck: "while": ["logic/quiz"] beside the thing, "states" beside "things".
Any other switch takes {"states": […]} too, such as Enabled of a 3D shape. simulate tells at each look what is there to touch.
Now call edit.`;
export const onlyWhile = (words: string): string | null => (/^while$|^(?=.*\b(button|dial|page|widget|slider|menu|puck ui)s?\b)(?=.*\b(only|hidden|hide|show|shown|disabled?|enabled?|pale)\b)(?=.*\b(states?|scenes?|while|during)\b)/.test(words.trim().toLowerCase()) ? WHILE : null);

/** `find` with the name of an edit: how it is written, with all that belongs to it, and a right one. Null: no such edit. */
export function manual(words: string): string | null {
  const w = words.trim().toLowerCase(), k = DOS.find(d => d.toLowerCase() === w);
  if (/^(all )?edits?$/.test(w)) return `${GRAMMAR}\nNow call edit.`;
  if (w === 'addrecipe') return `{"do": "addRecipe", "name": …} puts all nodes and wires of a recipe into root. find with one of these names shows what it makes:\n${recipeNames().join('\n')}\nNow call edit with it.`;
  if (w === 'addblock') return `{"do": "addBlock", "name": …, "play": true} puts a finished building block into root; with play, a new state of the Automata plays it; with "in": {"Its input": value} it gets your texts and values, and a film or picture as "assets/sea.jpg". The answer tells the ids. Names: ${blockNames().join(', ')}. find with "building block" and a name tells what it takes.\nExample: ${json(blockExample())}\nNow call edit with it.`;
  if (w === 'addpin') return manual('setPins');
  if (/^(make ?(it )?fit|smaller pictures?|make (a |the )?pictures? smaller|resize( pictures?)?)$/.test(w)) return `{"do":"makeFit","file":"assets/gull.glb","size":512} gives a picture or a .glb model smaller pictures: none is larger than "size" (${SIZES.join(', ')}) then. All uses take the light one, "gull (512).glb". The original stays in the project, and the author can go back to it. Triangles stay as they are. It is made when the author accepts. look at ["assets"] says which file is too large and which size is enough. Not for .hdr.\nNow call edit with it.`;
  if (/^(make ?scene|bring ?(in )?(a |another )?project|import ?(a |another )?project)$/.test(w)) return `${SCENES_TEXT}\nNow call edit with it.`;
  if (/^rename ?(output|screen|strip)$/.test(w)) return 'A screen, strip or table gets another name: {"do":"renameOutput","id":"wall","name":"Hall"}. Its number of lights or its size: {"do":"setOutput","id":"strip","output":{"count":60}}; what is left out stays.\nNow call edit with it.';
  if (/^(make ?rest|beginning( and end)?|invitation|way back|attract)$/.test(w)) return `${REST_TEXT}\nNow call edit with it.`;
  if (w === 'makepuck') return `${MAKE_PUCK} makes all that stands around a puck. "things": each has "use" and "name", and its settings beside them (Size, Colour, Place …). A button fires an event with its name. In the same edit, addArrow with "when": {"word": "back"} and {"do":"connect","from":"menu.Back","to":"logic.back"}. A choice has "items". Topics around a puck: {"use": "button-ring", "items": ["Fish", "Wind"], "icons": ["assets/fish.svg", "M3 8h11"], "Tap": "Choose or let go"}: an icon is an .svg of the project, an SVG path, or the name of a sign. "words": other words to read, such as a second language; the items stay. A time line that the puck turns: {"use": "time-ring", "name": "Years", "channel": "years", "min": 0, "max": 60, "in": {"Marks": "0 Start\\n12 One year"}}. Two pucks play at once: a third one that is laid down waits until one is lifted, and the output Waiting of the node Puck says so. What changes a value has "channel", "min", "max", "start": the channel is made. Only in one state: "while": ["logic/quiz"] beside a thing (it is not there otherwise; pale instead: "in": {"Enabled": {"states": ["logic/quiz"]}}), or "states": ["logic/quiz"] beside "things" for all of the page. The answer tells the events and channels, and what it looks like in mm.\nNow call edit with it.`;
  if (Object.keys(FRAMES).some(d => d.toLowerCase() === w)) return `${FRAME_TEXT}\n${MAKE_FRAME}\nNow call edit with it.`;
  if (/^(make ?one|merge( nodes)?|join (nodes|copies))$/.test(w)) return `${MAKE_ONE}\nNow call edit with it.`;
  if (w === 'makeblock') return `${manual('addPart')}\nOr from nodes that are there: {"do": "makeBlock", "name": "Welcome", "nodes": ["words", "sheet"], "play": true}. Without "play" also in a block: "graph": "block:<id>". Its pins get names and groups by themselves. Several at once, or found by the app: find "makeParts".`;
  if (/^(make ?parts|tidy( up)?|split( a page)?|group (nodes|wires|pins)|cables?|sub ?patch(es)?)$/.test(w)) return `${PARTS_TEXT}\nNow call edit with it.`;
  // "modify arrow condition"
  const thing = /\b(change|modify|edit|update|set|write)\b.*\b(arrow|state|condition|transition)s?\b/.exec(w)?.[2];
  if (!k && thing) return manual(thing === 'state' ? 'changeState' : 'changeArrow');
  if (!k) return null;
  const all = GRAMMAR.split(/\n(?=NODES|TIMELINE|LOGIC|A value input|PARTS|FRAMES|kinds:|CHANNELS|ROOM)/), about = all.slice(1).filter(s => new RegExp(`\\b${k}\\b`).test(s)), kinds = /addPart|setPins|setChannel/.test(k) ? all.filter(s => s.startsWith('kinds:')) : [];
  return [all[0]!, ...about, ...kinds, `Example: ${json(brief(EXAMPLES[k]))}`, 'Now call edit with it.'].join('\n');
}

/** Code in an edit would be a text in a text: `write_code` takes it as it is, and knows if it was tried. */
export const NO_CODE = 'the code of a node is not written with edit. Call write_code with {"node": "root/<id>", "code": …}, or with "name" for a new one. Nothing was changed.';
/** Code that the app itself wrote, in a recipe: nobody has to try it for the author. */
let ownCode: string[] | undefined;
export const recipeCode = (): string[] => (ownCode ??= SCENES.flatMap(r => r.add.flatMap(e => { const c = (e as { node?: { set?: { Code?: unknown } } }).node?.set?.Code; return typeof c === 'string' ? [c] : []; })));
/** `from`: which edit of the call each one is; below 0, it was taken before. */
function noCode(given: unknown[], from: number[] = given.map((_, i) => i), had: ReadonlySet<unknown> = new Set()): void {
  const code = (n: unknown) => { const x = n as Loose | null | undefined; return typeof x?.use === 'string' && hasCode(x.use) && !!x.set?.Code && !had.has(x.set.Code); };
  for (const [i, e] of (given as (Loose | null)[]).entries()) if (from[i]! >= 0 && (code(e?.node) || Object.values((e?.part?.graph?.nodes ?? {}) as Loose).some(code) || (e?.do === 'setSetting' && e.name === 'Code'))) refuse(`Edit ${from[i]! + 1}: ${NO_CODE}`);
}

/** `asked`: how many of the edits, from the first one, were asked for; the others filled gaps. `made`: what each recipe became. `said`: of it, what was understood in another way than it was written. */
export type Prepared = { said: string[]; edits: Edit[]; project: Project; filled: Filled; asked: number; made: string[] };
export const MAX_EDITS = 200, MAX_NEW = 500;

/** Which puck has an interface stands on its node in root; written on the part itself, it means the same. */
function whose(given: unknown[]): unknown[] {
  const of = new Map<string, PuckId>(), l = given.map(g => { const e = g as Loose | null, n = e?.do === 'addPart' && e.as === 'puck' && e.part && typeof e.part === 'object' ? e.part.puck ?? e.puck : undefined; if (n === undefined) return g; const { puck: _, ...part } = e!.part, { puck: __, ...rest } = e!; const nr = PUCKS.find(k => k === Number(n)); if (nr) of.set(String(part.id), nr); return { ...rest, part }; });
  return of.size ? l.map(g => { const e = g as Loose | null, n = e?.do === 'addNode' ? of.get(String(e.node?.use).replace(/^puck:/, '')) : undefined; return n && String(e!.node.use).startsWith('puck:') && e!.node.puck === undefined ? { ...e, node: { ...e!.node, puck: n } } : g; }) : l;
}

/** Complete, placed, and tried. Refuses with a lesson. `skip`: so many at the start were taken before, and are not counted when one is named. */
export function prepare(p: Project, given: unknown[], places: Given = new Map(), code = false, skip = 0): Prepared {
  const calls: string[] = [], early: string[] = [], old = skip;
  // What can be meant one way only, and must be read before anything else is: other ways to write a connect, ids that cannot be, names of nodes.
  const where = (k: number, e: unknown) => `Edit ${k + 1 - old} (${line(String((e as Loose | null)?.do), 40)}): `;
  given = putRight(p, given.map((e, k) => ends(e, where(k, e))), where, (k, s) => { if (k >= old) early.push(s); });
  const roomy = rooms(p, given.map(full), calls, skip); skip = roomy.skip; given = wheres(p, named(p, whose(roomy.list)), (k, s) => { if (k >= skip) early.push(s); });
  // Only the app knows from which library a part was taken.
  const lie = given.slice(skip).findIndex(e => (CLOSED as readonly unknown[]).includes((e as Loose | null)?.do));
  if (lie >= 0) { const d = String((given[skip + lie] as Loose).do); refuse(`Edit ${lie + 1}: ${d} is ${d === 'setOrigin' ? 'made by the app only' : /Device$/.test(d) ? 'for the author only, with the button Devices of the page Outputs: tell them which one is missing' : d === 'removeObject' ? 'for the author only, below the table on the page Outputs' : /Area$/.test(d) ? 'for the author only: an area is measured in the room' : 'for the author only, on the page Mapping'}. Nothing was changed.`); }
  if (!code) noCode(given.slice(skip));
  const spreadOut = spread(p, given, skip), { from, made: spreaded, unsaid, blocks } = spreadOut, said = early, heard = (k: number, s: string) => { if (from[k]! >= 0) said.push(s); }, list = keyNames(p, colours(p, spreadOut.list, heard), heard), recipes = [...calls, ...spreaded], left = new Set<string>(), { given: right, ...placed } = place(p, list, places, from, left, said), n = right.length, made = { ...placed, asked: n, said: [...new Set(said)], made: [...recipes, ...new Set(said), ...(left.size ? [`LEFT OUT, because that edit has no such field: ${[...left].map(x => JSON.stringify(x)).join(', ')}. If you need it, say it with another edit.`] : []), ...blocked(placed.project, placed.edits.slice(0, n)), ...unseen(placed.project, placed.edits.slice(0, n)), ...pucksOf(placed.project, placed.edits.slice(0, n))] };
  // Nothing dead that this call brought stays behind, whatever edit made it: a wire inside of a new part is not looked at by the contract.
  const dead = undead(p, made.project, made.edits); const r = dead.edits.length ? applyEdits(made.project, dead.edits, libraryPins) : null; if (r?.ok) { made.edits = [...made.edits, ...dead.edits]; made.project = r.project; } if (!r || r.ok) made.made = [...dead.said, ...made.made];
  const open = openNodes(made.project, unsaid), o = open.edits.length ? applyEdits(made.project, open.edits as Edit[], libraryPins) : null;
  if (o?.ok) { made.edits = [...made.edits, ...open.edits as Edit[]]; made.project = o.project; made.said = [...made.said, ...open.said]; made.made = [...made.made, ...open.said]; }
  made.made = [...made.made, ...blocks.flatMap(b => gives(made.project, b) ?? [])];
  const no = made.project === p ? null : sending(p, made.project);
  if (!code) {
    // Once more, with the names put right: "code" is Code, "three" is ThreeJS. Then in the result, whatever way it came: only code that is there already.
    const old = applyEdits(p, made.edits.slice(0, from.filter(i => i < 0).length), libraryPins), had = codesOf(old.ok ? old.project : p), all = new Set([...had.values(), ...given.flatMap(e => { const o = (e as Loose | null)?.project; return o instanceof Other ? [...codesOf(o.project).values()] : []; })].map(c => c.code).concat(recipeCode()));
    noCode(right, from, all);
    for (const [at, c] of codesOf(made.project)) if (had.get(at)?.code !== c.code && !all.has(c.code)) refuse(`${word(c.id)}: ${NO_CODE}`);
  }
  if (no) refuse(`${no}. Nothing was changed.`);
  // A person may write a formula bit by bit, and what they wrote stays. Who sends it whole can be told at once.
  const lines = (q: Project) => graphs(q).flatMap(g => Object.entries(g.graph.nodes).flatMap(([id, x]) => (x.use === FORMULA && typeof x.set?.Formula === 'string' ? [[id, x.set.Formula] as const] : []))), there = made.project === p ? null : new Set([p, ...given.flatMap(e => { const o = (e as Loose | null)?.project; return o instanceof Other ? [o.project] : []; })].flatMap(lines).map(l => l[1]));
  if (there) for (const [id, t] of lines(made.project)) { const { wrong } = readFormula(t); if (wrong && !there.has(t)) refuse(`${word(id)}: the formula "${t.slice(0, 80)}" cannot be read. ${wrong} Nothing was changed.`); }
  return made;
}
/** A node that is there, named as "use": the same one once more, with the same code and pins, and values of its own. */
function onceMore(p: Project, before: unknown[], e: unknown): { edit: Loose; said: string } | null {
  const x = e as Loose | null, use = x?.do === 'addNode' ? x.node?.use : undefined; if (typeof use !== 'string' || use.startsWith('artlux/') || /^(block|puck):[^/]*$/.test(use) || ['automata', 'in', 'out'].includes(use)) return null;
  const m = /^(root|(?:block|puck):[\w-]+)\/([^/]+)$/.exec(use), path = m?.[1] ?? String(x!.graph ?? 'root'), now = soFar(p, before), nodes = graphAt(now, path)?.nodes ?? {}, id = m?.[2] ?? use;
  // A bare word may be a node of the library: that goes first.
  if (!Object.hasOwn(nodes, id) || !m && only(use, Object.keys(LIBRARY).flatMap(k => [{ id: k, name: LIBRARY[k]!.name }, { id: k, name: k.replace(/^artlux\/|@.*$/g, '') }])) !== undefined) return null;
  const n = nodes[id]!; if (n.machine || n.use.startsWith('puck:')) return null;
  const node = { use: n.use, name: n.name, ...x!.node, ...(n.set && { set: { ...n.set, ...x!.node.set } }), ...((n.in ?? x!.node.in) && { in: { ...n.in, ...x!.node.in } }) } as Loose; node.use = n.use; if (node.name === undefined) delete node.name;
  return { edit: { ...x!, node }, said: `${word(String(x!.id))} is ${word(id)} once more: ${hasCode(n.use) ? 'the same code and pins' : 'the same node'}, with its own values.` };
}
/** Two pages for one puck: which nodes they are, and the edit that ends it. The app only knows their names, which are often the same. */
export function twoPages(p: Project): string {
  for (const [graph, g] of [['root', p.root] as const, ...Object.entries(p.blocks).map(([k, b]) => [`block:${k}`, b.graph] as const)]) {
    const seen = new Map<string, string>(), wires = (id: string) => g.wires.reduce((n, w) => n + (w.from[0] === id ? w.from[1] === 'Puck UI' ? 1 : 100 : w.to[0] === id ? 100 : 0), 0); // what its buttons do counts first, then which one the Table has
    for (const id of Object.keys(g.nodes).sort()) { const n = g.nodes[id]!; if (!n.use.startsWith('puck:')) continue; const k = json([n.puck ?? 0, n.during ?? 0, n.states ?? 0]), was = seen.get(k); if (was === undefined) { seen.set(k, id); continue; }
      const [keep, go] = wires(was) >= wires(id) ? [was, id] : [id, was], at = graph === 'root' ? {} : { graph };
      return ` They are the nodes ${word(was)} and ${word(id)} in ${graph}. A puck shows one page at a time. ${g.nodes[keep]!.use === g.nodes[go]!.use ? `Both show the same page, so one is too many: ${json({ do: 'removeNode', ...at, id: go })}` : `Give one of them to another puck, such as ${json({ do: 'setPuck', ...at, id: go, puck: PUCKS.find(k => k !== g.nodes[keep]!.puck) })}, or put the buttons of both into one page`}. Another name does not help.`; }
  }
  return '';
}
/** A recipe by its name stands for its edits: a small model cannot write twenty of them in one JSON. `from`: which edit of the call each one came from. */
function spread(p: Project, given: unknown[], skip: number): { list: unknown[]; from: number[]; made: string[]; unsaid: Set<string>; blocks: Put[] } {
  // A block is made of nodes that are there: written before them, it waits until they are.
  // But not longer than until an edit speaks of the block itself.
  const until = (x: Loose, i: number) => { const id = String(x.id ?? idFrom(String(x.name ?? ''))), k = given.findIndex((y, k) => k > i && ((z: Loose | null) => z?.id === id || z?.graph === `block:${id}` || z?.node?.use === `block:${id}`)(y as Loose | null)); return k < 0 ? given.length : k; };
  const order = given.map((e, i) => { const x = e as Loose | null, l = x && (x.do === 'makeBlock' || Object.hasOwn(FRAMES, String(x.do))) && Array.isArray(x.nodes) ? x.nodes.map(String) : [], end = l.length ? until(x!, i) : 0; return { e, i, at: x?.do === 'makeParts' ? (i < skip ? skip : given.length) : l.length ? given.slice(0, end).reduce<number>((m, y, k) => { const z = y as Loose | null; return z?.do === 'addNode' && l.includes(String(z.id)) || z?.do === 'connect' && [z.from, z.to].some(q => l.includes(String(Array.isArray(q) ? q[0] : q).split('.')[0]!)) ? Math.max(m, k + 0.5) : m; }, i) : i }; });
  // A wire to a pin of the block itself waits for the block, however early it stands: so the hint for ForEach has it written.
  const had = [...Object.keys(p.blocks), ...Object.keys(p.pucks), ...graphs(p).flatMap(g => Object.keys(g.graph.nodes))];
  // Its id is the one it will get: a second frame of the same name is "each_2".
  for (const f of order) { const x = f.e as Loose | null; if (!x || x.do !== 'makeBlock' && !Object.hasOwn(FRAMES, String(x.do))) continue; const id = String(x.id ?? freshId(had, idFrom(String(x.name ?? '')) ?? 'frame')); had.push(id); if (Object.hasOwn(p.root.nodes, id) || (given as (Loose | null)[]).some(y => y?.do === 'addNode' && y.id === id)) continue;
    for (const w of order) { const y = w.e as Loose | null; if (y?.do === 'connect' && w.at < f.at && [y.from, y.to].some(q => String(Array.isArray(q) ? q[0] : q).split('.')[0] === id)) w.at = f.at + 0.1; } }
  order.sort((a, b) => a.at - b.at || a.i - b.i);
  const list: unknown[] = [], from: number[] = [], made: string[] = [], taken = new Set<string>();
  // Screen nodes whose output the author did not name (node edits), and those that took the place of a Table: where they go is settled at the end.
  const picked = new Map<object, number>(), turned = new Map<string, { i: number; ids: Set<string> }>();
  const outs = (): Record<string, Loose> => ({ ...p.room.outputs, ...Object.fromEntries((list as (Loose | null)[]).flatMap(b => (b?.do === 'setOutput' && b.output ? [[b.id, b.output]] : []))) });
  const noTable = () => !Object.values(outs()).some(o => o.kind === 'table');
  const isNamed = (o: unknown) => !!o && (Object.hasOwn(outs(), String(o)) || only(String(o), Object.entries(outs()).map(([id, y]) => ({ id, name: String(y.name) }))) !== undefined);
  // What waits already was said when it came.
  const say = (i: number, s: string) => { if (i >= skip) made.push(s); };
  const pages = new Map<string, Loose>();
  /** The building blocks of this call, to say at the end what of them reaches the logic. */
  const blocks: Put[] = [];
  const one = (e: unknown, i: number, ofRecipe = false): void => {
    if (e === GONE) return;
    // Several wires in one connect: each is one, under its number.
    const w = e as Loose | null; if (w?.do === 'wires') { for (const y of w.wires as Loose[]) { const graph = y.graph ?? w.graph; one(full(ends({ ...y, do: w.of, ...(graph !== undefined && { graph }) }, `Edit ${i + 1 - skip} (${String(w.of)}): `)), i); } return; }
    const page = (e as Loose | null)?.do === 'addNode' ? pages.get(String((e as Loose).node?.use)) : undefined; if (page) e = { ...(e as Loose), node: { ...page, ...(e as Loose).node } };
    const o1 = onceMore(p, list, e); if (o1) { e = o1.edit; say(i, o1.said); }
    // A room that a sensor watches and that has no table: none is made up for a puck. With a setOutput of one before it, all is as ever.
    const z = e as Loose | null, wants = (l: unknown[]) => l.some(needsTable);
    if (watched(p) && noTable() && (needsTable(z) && z!.do !== 'setPuck' || z?.do === 'addBlock' && wants(((b: ReturnType<typeof block>) => (typeof b === 'string' ? [] : b.edits))(block(p, String(z.name ?? z.id ?? '')))))) refuse(`Edit ${i + 1 - skip}: ${NO_TABLE}\nNothing was changed.`);
    if (z?.do === 'addNode' && z.node?.use === 'artlux/screen@1' && (ofRecipe || !isNamed(z.node.set?.Output))) picked.set(z.node as object, i);
    const s = shown(p, list, given, e); if (s) { list.push(s); from.push(i - skip); }
    const o = into(p, list, given, e); if (o) { if (o.make) { list.push(o.make); from.push(i - skip); } say(i, o.said); }
    const x = e as Loose | null, r = x?.do === 'addRecipe' ? recipe(p, String(x.name ?? x.recipe ?? x.id ?? ''), taken) : null;
    if (x?.do === 'addRecipe' && !r) refuse(`Edit ${i + 1 - skip}: which recipe? "name" is one of: ${recipeNames().map(n => `"${n}"`).join(', ')}. Nothing was changed.`);
    if (r && x!.graph !== undefined && x!.graph !== 'root') refuse(`Edit ${i + 1 - skip}: a recipe goes into root only. In a block, use addNode and connect. Nothing was changed.`);
    if (r && noTable()) {
      const puck = r.edits.some(y => needsTable(y) && !(y.do === 'addNode' && y.node.use === 'artlux/table@1'));
      if (puck && watched(p)) refuse(`Edit ${i + 1 - skip}: ${NO_TABLE}\nNothing was changed.`);
      const t = !puck && Object.values(outs()).some(o => o.kind === 'screen') ? withoutTable(p, r.edits) : null;
      if (t) { r.edits = t.edits; turned.set(t.screen, { i, ids: new Set(t.edits.flatMap(y => (y.do === 'addNode' ? [y.id as string] : []))) }); }
    }
    if (r) say(i, `Of "${r.name}": ${r.edits.flatMap(n => (n.do === 'addNode' ? [`${n.id} (${LIBRARY[n.node.use]?.name ?? n.node.use})`] : [])).join(', ')}${r.edits.flatMap(n => (n.do === 'connect' && Object.hasOwn(p.root.nodes, n.to[0]) && !r.edits.some(o => o.do === 'addNode' && o.id === n.to[0]) ? [`; its picture goes to your ${word(n.to[0])}`] : [])).join('')}.`);
    // Its own edits may stand for others too: a puck UI, and the output of a Table in a room without one.
    if (r) { for (const y of r.edits) { if (y.do === 'addBlock') WIRED.set(y, r.edits); one(y, i, true); } return; }
    if (x?.do === 'addBlock') WIRED.set(x, given);
    const b = x?.do === 'addBlock' ? ready(p, x, list, i + 1 - skip) : null, k = x?.do === 'makeBlock' ? intoBlock(p, x, list, i + 1 - skip) : null;
    const f = Object.hasOwn(FRAMES, String(x?.do)) ? intoFrame(p, x!, list, i + 1 - skip) : null; if (f) say(i, f.said);
    const m = x?.do === 'makeOne' ? intoOne(p, x, list, i + 1 - skip) : null; if (m) say(i, m.said);
    const t = x?.do === 'makeFit' ? lighter(p, x, list, i + 1 - skip) : null; if (t) say(i, t.said);
    const c = x?.do === 'makeScene' || x?.do === 'bringProject' ? sceneEdits(soFar(p, list), x, t => refuse(`Edit ${i + 1 - skip} (${x.do}): ${t} Nothing was changed.`)) : null; if (c) say(i, c.said);
    const u = x?.do === 'makePuck' ? puckEdits(p, x, list, i + 1 - skip) : null;
    // makePuck puts its page down itself. Placed once more by hand, two pages stood around one puck: then the one by hand is it.
    if (u) { const own = u.edits.find(y => y.do === 'addNode' && y.graph === 'root' && String(y.node?.use).startsWith('puck:')), by = own ? (given as (Loose | null)[]).filter((y, k) => k > i && y?.do === 'addNode' && (y.graph ?? 'root') === 'root' && y.node?.use === own.node.use) : [];
      const spoken = own && (given as (Loose | null)[]).some(y => y && !by.includes(y) && y !== x && (y.id === own.id && y.graph === 'root' || [y.from, y.to].some(r => Array.isArray(r) && r[0] === own.id)));
      if (own && by.length && (!spoken || by.some(y => y!.id === own.id))) { const { at: _, ...node } = own.node as Loose; pages.set(node.use, node); u.edits = u.edits.filter(y => y !== own && !(y.do === 'connect' && y.graph === 'root' && Array.isArray(y.from) && y.from[0] === own.id)); u.said = u.said.replaceAll(word(own.id), word(String(by[0]!.id))); } }
    if (u) say(i, u.said);
    const h = x?.do === 'makeRest' ? makeRest(soFar(p, list), x) : null; if (h) say(i, h.said); else if (x?.do === 'makeRest') { say(i, 'It has a beginning and an end already, or nobody does anything here: nothing was made.'); return; }
    if (k) say(i, k.said);
    if (b && i >= skip && b.edits.length) blocks.push({ node: b.node, ...(typeof x!.play === 'string' || x!.play === true ? { played: true } : {}) });
    if (b) say(i, `Building block "${b.name}": node ${word(b.node)}${b.state ? `, played by the new state ${word(b.state)}; it has these arrows already: ${b.edits.flatMap(y => { const o = y as Loose; return o.do === 'addArrow' ? [`${o.arrow.id} (${o.arrow.from} to ${o.arrow.to})`] : []; }).join(', ') || 'none'}. Change those with changeArrow, and add only what is missing` : ''}.${b.said}`);
    const q = x?.do === 'makeParts' ? partsOf(p, x, list, i + 1 - skip) : x?.do === 'connect' || x?.do === 'disconnect' ? cables(p, x, list, i + 1 - skip) : null; if (q) say(i, q.said);
    const pins = x?.do === 'addPin' ? onePin(p, x, list, i + 1 - skip) : null;
    // The screen that a block played by a state brings was chosen by the app.
    for (const y of (b?.edits ?? []) as Loose[]) if (y.do === 'addNode' && y.node?.use === 'artlux/screen@1') picked.set(y.node as object, i);
    for (const y of (b?.edits ?? k?.edits ?? f?.edits ?? m?.edits ?? t?.edits ?? c?.edits ?? u?.edits ?? h?.edits ?? q?.edits ?? pins ?? [e]) as (Loose | null)[]) { const id = y?.id ?? y?.part?.id; if (typeof id === 'string' && /^(add|setChannel)/.test(String(y!.do))) taken.add(id); list.push(y); from.push(i - skip); }
  };
  for (const { e, i } of order) one(e, i);
  // What is drawn around a puck is on the Table, or nobody sees its buttons: forgotten more often than anything else.
  for (const [k, e] of ([...list] as (Loose | null)[]).entries()) {
    const i = from[k]! + skip, use = e?.do === 'addNode' && e.graph === 'root' ? String(e.node?.use) : ''; if (!use.startsWith('puck:')) continue;
    const id = use.slice(5), part = (list as (Loose | null)[]).find(x => x?.do === 'addPart' && x.as === 'puck' && x.part?.id === id)?.part ?? (Object.hasOwn(p.pucks, id) ? p.pucks[id] : undefined), pin = (part?.outputs as Loose[] | undefined)?.find?.(o => o?.name === 'Puck UI');
    if (!pin || (list as (Loose | null)[]).some(x => (x?.do === 'connect' || x?.do === 'removeNode') && (x.id === e!.id || (Array.isArray(x.from) ? x.from.join() : String(x.from)) === `${e!.id},Puck UI`))) continue;
    // Also a table that this call makes.
    const room = { ...p.room, outputs: { ...p.room.outputs, ...Object.fromEntries((list as (Loose | null)[]).flatMap(b => (b?.do === 'setOutput' && b.output ? [[b.id, b.output]] : []))) } }, there = Object.keys(room.outputs).find(k => room.outputs[k]!.kind === 'table'), table = there ?? freshId(Object.keys(room.outputs), NEW.table!.id);
    // In a room that a sensor watches none is made up: the page waits for the author.
    if (!there && watched(p)) continue;
    // A room without a table: buttons around a puck were the first thing for it, and nobody saw them.
    if (!there) { const made = output(Object.values(room.outputs) as Loose[], false, { do: 'setOutput', id: table, output: { ...NEW.table!.output } }); list.push(made); from.push(i - skip); room.outputs[table] = made.output; say(i, NEW.table!.said); }
    const c = { do: 'connect', graph: 'root', from: [e!.id, 'Puck UI'], to: [table, 'Puck UI'] }, s = shown({ ...p, room }, list, given, c); for (const y of s ? [s, c] : [c]) { list.push(y); from.push(i - skip); }
    say(i, `${word(String(e!.id))} had no wire to the Table, so nobody would see it: it is wired now.`);
  }
  apart(p, list as (Loose | null)[], (k, s) => say(from[k]! + skip, s));
  const unsaid = openHands(p, list as (Loose | null)[]);
  onScreens(p, list as (Loose | null)[], outs(), picked, turned, (i, s) => say(i, s), made);
  return { list, from, made, unsaid, blocks };
}
interface Put { node: string; played?: true }
/** After addBlock nobody knows what of it reaches the logic: one wire that works as it is written. A wire that the same call brought is not said again. */
function gives(q: Project, { node, played }: Put): string | null {
  const g = q.root; if (!Object.hasOwn(g.nodes, node)) return null;
  const out = pinsOfNode(q, 'root', node, libraryPins)?.out ?? [], events = out.filter(o => o.kind === 'event' && o.name !== 'finished'), ends = out.some(o => o.name === 'finished');
  const wired = (from: string, name: string) => g.wires.some(w => w.from[0] === from && w.from[1] === name), autos = Object.keys(g.nodes).filter(k => g.nodes[k]!.machine), l = (x: typeof out) => some(x.map(o => pin(o.name)), 8);
  if (played) {
    const players = autos.filter(k => playedNodes({ nodes: { [k]: g.nodes[k]! }, wires: [] }).has(node)), a = players[0]; if (a === undefined || ends && !events.length) return null;
    // What a state plays speaks through its Automata: its events are pins there, and a wire back into the same Automata brings one to an arrow.
    const word1 = (pinsOfNode(q, 'root', a, libraryPins)?.in ?? []).find(w => w.name !== 'nobody' && !g.wires.some(x => x.to[0] === a && x.to[1] === w.name))?.name, e = events[0];
    const heard = e ? ` Its events come out of ${word(a)}: ${some(events.map(o => `${a}.${pin(o.name)}`), 8)}. An arrow hears one through a wire: ${word1 === undefined ? 'add one with "when": {"word": "go"}, then ' : ''}${json({ do: 'connect', from: `${a}.${e.name}`, to: `${a}.${word1 ?? 'go'}` })}.` : '';
    return ends ? `${word(node)} is played by a state.${heard}` : `${word(node)} is played by a state, so it is seen only in that state, and it never says finished: for one that stands always, leave out "play".${heard}`;
  }
  const next = events.find(o => !wired(node, o.name)); if (!next || !autos.length) return null;
  const words = autos.flatMap(a => (pinsOfNode(q, 'root', a, libraryPins)?.in ?? []).map(w => ({ a, w: w.name, free: !g.wires.some(x => x.to[0] === a && x.to[1] === w.name) })));
  const to = words.find(x => x.free && x.w !== 'nobody') ?? words.find(x => x.free) ?? words[0];
  // Its picture too, where a screen waits for one.
  const picture = out.find(o => o.kind === 'picture' && !wired(node, o.name)), screen = picture ? freeWall(q) : null, show = screen !== null ? ` To show it: ${json({ do: 'connect', from: `${node}.${picture!.name}`, to: `${screen}.Picture` })}.` : '';
  return to ? `${word(node)} gives the events ${l(events)}. Such as ${json({ do: 'connect', from: `${node}.${next.name}`, to: `${to.a}.${to.w}` })}.${show}` : `${word(node)} gives the events ${l(events)}. No arrow of ${word(autos[0]!)} waits for a word yet: add one with "when": {"word": "go"}, then ${json({ do: 'connect', from: `${node}.${next.name}`, to: `${autos[0]}.go` })}.${show}`;
}
/** Which screen each new Screen node is for: the floor or wall that its picture hears of, else one that nobody walks on. */
function onScreens(p: Project, list: (Loose | null)[], outs: Record<string, Loose>, picked: Map<object, number>, turned: Map<string, { i: number; ids: Set<string> }>, say: (i: number, s: string) => void, made: string[]): void {
  if (!watched(p) && !turned.size) return;
  const screens = list.flatMap(e => (e?.do === 'addNode' && (e.graph ?? 'root') === 'root' && e.node?.use === 'artlux/screen@1' ? [e] : [])), gone = new Set(list.flatMap(e => (e?.do === 'removeNode' ? [e.id] : [])));
  const used = (but: Loose) => new Set([...Object.entries(p.root.nodes).filter(([k]) => !gone.has(k)).map(([, n]) => n.set?.Output), ...screens.filter(e => e !== but).map(e => e.node.set?.Output)]);
  for (const e of screens) {
    const i = picked.get(e.node) ?? turned.get(e.id)?.i; if (i === undefined) continue;
    const n = e.node as Loose, was = n.set?.Output as string | undefined, heard = screenFor(p, list, e.id), taken = used(e);
    let to: string | null = heard !== null && !taken.has(heard) ? heard : null;
    if (to === null && heard === null && (was === undefined && turned.has(e.id) || watched(p) && (was === undefined || peopleScreen(p, was)))) { const free = freeScreen(p, outs, taken); if (free !== null && (was === undefined || !peopleScreen(p, free))) to = free; }
    if (to === null) continue;
    if (to !== was) {
      if (was !== undefined && n.name === outs[was]?.name) n.name = outs[to]!.name;
      n.set = { ...n.set, Output: to };
      // What was said of the first choice is not so any more.
      for (let k = made.length - 1; k >= 0; k--) if (made[k]!.startsWith(`${word(e.id)} shows on `)) made.splice(k, 1);
    }
    if (heard !== null) say(i, `${word(e.id)} shows on ${quote(String(outs[to]!.name), 60)}: ${peopleScreen(p, to) ? 'people walk there' : 'hands touch there'}.`);
  }
  for (const [id, { i, ids }] of turned) {
    const output = (screens.find(e => e.id === id)?.node.set?.Output ?? p.root.nodes[id]?.set?.Output) as string | undefined;
    say(i, output !== undefined && outs[output] ? `The room has no table: it is on ${quote(String(outs[output]!.name), 60)}.` : `The room has no table, and each of its screens shows something already: give the Screen ${word(id)} its Output.`);
    // Who listens to fingers listens to that screen.
    if (output !== undefined) for (const e of list) if (e?.do === 'addNode' && ids.has(e.id) && LIBRARY[e.node.use]?.set?.some(s => s.name === 'Where' && s.value === ON_TABLE)) e.node.set = { Where: output, ...e.node.set };
  }
}
/** Two strips on the same channels: a new one goes nowhere yet, so it moves to a universe that is free. One that is there is never moved. */
function apart(p: Project, list: (Loose | null)[], say: (k: number, s: string) => void): void {
  const at = new Map<string, Loose>(Object.entries(p.room.outputs)), num = (o: Loose) => [o.universe, o.channel, o.count].every(Number.isInteger) && o.count > 0;
  const span = (o: Loose) => { const over = Math.floor((o.channel - 1 + o.count * 3 - 1) / 510); return { from: o.universe * 512 + o.channel, to: o.universe * 512 + o.channel + o.count * 3 - 1 + 2 * over, last: o.universe + over }; };
  for (const [k, e] of list.entries()) {
    const o = e?.do === 'setOutput' ? e.output as Loose : null; if (!o || typeof o !== 'object') continue;
    if (!Object.hasOwn(p.room.outputs, e!.id) && o.kind === 'strip' && o.host === HERE && num(o)) {
      const l = [...at].filter(([id, y]) => id !== e!.id && y.kind === 'strip' && num(y)).map(([, y]) => y), a = span(o);
      if (l.some(y => y.host === o.host && y.protocol === o.protocol && span(y).from <= a.to && a.from <= span(y).to)) { e!.output = { ...o, universe: Math.max(...l.map(y => span(y).last)) + 1, channel: 1 }; say(k, `The strip ${quote(o.name, 60)} got a universe of its own: another strip has those channels. The author sets the address.`); }
    }
    at.set(e!.id, e!.output);
  }
}
/** What an edit that was refused can only mean. Null: nothing can be put right. */
const righted = (p: Project, e: unknown, left: string[] = [], said: string[] = []): unknown[] | null => { const one = mend(p, e, left, said), l = applyEdits(p, complete([one]).edits, libraryPins).ok ? null : settle(p, one, said); return l ?? (one === e ? null : [one]); };
/** The piece with these edits. One that does not go yet is put right or left out here: what is wrong with it is said once, where all of them are tried. */
function soFar(p: Project, before: unknown[], /** New nodes without a place get theirs: what makes a part of them looks at who stands above whom. */ laid = false): Project {
  let l = before;
  for (let turns = 2 * before.length + 1; turns > 0; turns--) {
    const f = complete(l), r = applyEdits(p, f.edits, libraryPins); if (r.ok) { if (laid && f.open.length) { if (f.open.some(o => o.state !== undefined)) placeStates(f, r.project); placeNodes(f, p, r.project); const q = applyEdits(p, f.edits, libraryPins); if (q.ok) return q.project; } return r.project; }
    if (r.index >= l.length) return p;
    const was = applyEdits(p, complete(l.slice(0, r.index)).edits, libraryPins), better = was.ok ? righted(was.project, l[r.index]) : null;
    l = l.toSpliced(r.index, 1, ...(better ?? []));
  }
  return p;
}
const tip = (s: string | null) => (s ? ` ${s}.` : '');
/** What else is wrong in the same list: one call that says all is worth five that say one thing each. Nothing that only follows from a mistake before it. */
function alsoWrong(p: Project, given: unknown[], from: number[], first: number): string[] {
  const no: string[] = [], bad = new Set<string>(), names = (e: Loose | null | undefined) => { for (const x of [e?.id, e?.part?.id, e?.arrow?.id]) if (typeof x === 'string') bad.add(x); };
  let l = given, f = from, at = first;
  for (let turns = 0; turns < 40 && no.length < 5; turns++) {
    names(l[at] as Loose | null); l = l.toSpliced(at, 1); f = f.toSpliced(at, 1);
    for (let last = -1; ;) {
      const r = applyEdits(p, complete(l).edits, libraryPins); if (r.ok || r.index >= l.length) return no;
      at = r.index; const was = applyEdits(p, complete(l.slice(0, at)).edits, libraryPins), e = l[at], better = was.ok && at > last ? righted(was.project, e) : null; last = at;
      if (better) { l = l.toSpliced(at, 1, ...better); f = f.toSpliced(at, 1, ...better.map(() => f[at]!)); last = at - (better.length ? 0 : 1); continue; }
      if (![...bad].some(b => JSON.stringify(e).includes(b))) no.push(`Edit ${(f[at] ?? at) + 1} (${String((e as Loose | null)?.do)}): ${line(sentence(p, plain(r.reason, (e ?? {}) as Loose), 200), 260)}.${tip(byWire(was.ok ? was.project : p, l, e))}`);
      break;
    }
  }
  return no;
}
/** The document names the light one at once. The file itself is made by the app, when the author accepts: its name says from what, and how large. */
function lighter(p: Project, x: Loose, before: unknown[], nr: number): { edits: Loose[]; said: string } {
  const no = (t: string): never => refuse(`Edit ${nr} (makeFit): ${t} Nothing was changed.`), file = String(x.file ?? x.name ?? ''), size = Number(x.size), now = soFar(p, before), short = (f: string) => quote(f.replace(/^assets\//i, ''), 120);
  const why = noFit(file); if (why) no(why); if (!(SIZES as readonly number[]).includes(size)) no(`"size" is one of ${SIZES.join(', ')}: the longest side of its pictures.`);
  const f = fitPlan(now, file, size, () => true); if (!f.edits.length) no(f.code.length ? `Only the code of ${some(f.code.map(u => `${u.graph}/${u.node}`), 3)} names ${short(file)}: change the name there.` : `Nothing uses ${short(file)}, so it costs nothing on the graphics card.`);
  return { edits: f.edits as Loose[], said: `${short(f.to)} takes the place of ${short(file)} at ${plural(f.uses.length, 'place')}: its pictures are at most ${size}. It is made when the author accepts. The original stays in the project, and the author can go back to it.${f.code.length ? ` The code of ${some(f.code.map(u => `${u.graph}/${u.node}`), 3)} still names the original.` : ''}` };
}
function puckEdits(p: Project, x: Loose, before: unknown[], nr: number): { edits: Loose[]; said: string } {
  const now = soFar(p, before), made = makePuck(now, x, t => refuse(`Edit ${nr} (makePuck): ${t} Nothing was changed.`)), id = (made.edits.at(-1) as Loose).id as string, table = Object.keys(now.room.outputs).find(k => now.room.outputs[k]!.kind === 'table');
  if (!table) return made;
  const wire = { do: 'connect', graph: 'root', from: [id, 'Puck UI'], to: [table, 'Puck UI'] }, s = shown(now, before, [], wire);
  return { ...made, edits: [...made.edits, ...(s ? [s] : []), wire] };
}
/** Its ids are chosen in the project as it is after the edits before it. */
function ready(p: Project, x: Loose, before: unknown[], nr: number): Exclude<ReturnType<typeof block>, string> & { said: string } {
  const was = soFar(p, before);
  // Nothing plays anything yet: its state is the first one of a new Automata, and what it shows goes to a screen that is free.
  if (x.play === true && !Object.values(was.root.nodes).some(n => n.machine)) {
    const logic = freshId(Object.keys(was.root.nodes), 'logic'), first = { do: 'addNode', graph: 'root', id: logic, node: { use: 'automata', name: 'Logic', machine: { first: 'none', states: { none: { name: 'None' } }, arrows: [] } } }, m = { graph: 'root', node: logic };
    const b = ready(p, { ...x, play: logic }, [...before, first], nr), wall = b.state && !(b.edits as Loose[]).some(e => e.do === 'connect' && e.from[0] === logic && e.from[1] === 'Wall') ? freeWall(was) : null, id = freshId(Object.keys(was.root.nodes), 'screen');
    return { ...b, edits: [first, ...b.edits, { do: 'setFirst', machine: m, id: b.state }, { do: 'removeState', machine: m, id: 'none' }, ...(wall ? [{ do: 'addNode', graph: 'root', id, node: { use: 'artlux/screen@1', name: was.room.outputs[wall]!.name, set: { Output: wall } } }, { do: 'connect', graph: 'root', from: [logic, 'Wall'], to: [id, 'Picture'] }] : [])] };
  }
  const now = was, autos = Object.keys(now.root.nodes).filter(k => now.root.nodes[k]!.machine), at = typeof x.play === 'string' ? x.play.replace(/^root\//, '') : x.play === true ? autos.length === 1 ? autos[0] : refuse(`Edit ${nr}: ${autos.length ? `which Automata plays it? "play" is one of: ${autos.map(word).join(', ')}` : 'there is no Automata that could play it: leave out "play"'}. Nothing was changed.`) : undefined;
  const b = block(now, String(x.name ?? x.id ?? ''), at);
  if (typeof b === 'string') return refuse(`Edit ${nr}: ${b}. Nothing was changed.`);
  // The id that was asked for: the edits behind this one speak of it.
  const wish = typeof x.id === 'string' ? idFrom(x.id) === x.id.toLowerCase() || /^[A-Za-z][\w-]*$/.test(x.id) ? x.id : idFrom(x.id) : undefined, kind = (e: Loose | undefined) => (e?.from ? json([e.from.library, e.from.block]) : null), use = (b.edits as Loose[]).find(e => e.do === 'addNode' && e.graph === 'root' && e.id === b.node)?.node.use as string, made = kind((b.edits as Loose[]).find(e => e.do === 'addPart' && `${e.as}:${e.part.id}` === use)?.part);
  const mine = Object.keys(now.root.nodes).filter(k => { const [as, id] = now.root.nodes[k]!.use.split(':'); return made !== null && (as === 'block' || as === 'puck') && kind(now[`${as}s`][id!] as Loose | undefined) === made; });
  if (wish !== undefined && !Object.hasOwn(now.root.nodes, wish)) {
    for (const e of b.edits as Loose[]) { if (e.graph === 'root') { if (e.id === b.node) e.id = wish; for (const k of ['from', 'to']) if (Array.isArray(e[k]) && e[k][0] === b.node) e[k] = [wish, e[k][1]]; } if (e.do === 'addState' && e.state?.play === b.node) e.state.play = wish; }
    b.node = wish;
  }
  // What it is filled with, in the same edit: values, wires as "node.Pin", and files.
  const more: Loose[] = [], names = Object.entries({ ...x.inputs, ...x.set, ...x.in } as Loose).map(([k, v]) => {
    // Its kind may stand behind the name, as in the list: Goodbye text.
    const s = b.inputs.find(i => i.name === (only(k, b.inputs.map(i => ({ id: i.name, name: `${i.name} ${i.kind}` }))) ?? k)); if (!s) return refuse(`Edit ${nr}: "${b.name}" has no input ${quote(k, 60)}. Its inputs: ${pinsOfBlock(b.inputs)}. Nothing was changed.`);
    const whole = v !== null && typeof v === 'object' && ('value' in v || 'channel' in v || 'states' in v), y = whole && 'value' in v ? v.value : v, files = fromFile(now, [b.node, s.name], s.kind, y, [...b.edits, ...more]);
    const dot = !files && typeof y === 'string' && !['text', 'choice', 'colour'].includes(s.kind) ? /^([A-Za-z_][\w-]*)\.(.+)$/.exec(y) : null;
    more.push(...files ?? [dot ? { do: 'connect', graph: 'root', from: [dot[1], dot[2]], to: [b.node, s.name] } : { do: 'setInput', graph: 'root', id: b.node, name: s.name, input: whole ? v : { value: v } }]); return s.name;
  });
  // Sent once more, though it is there already with all of this.
  const has = (k: string) => more.every(e => (e.do === 'setInput' ? json(now.root.nodes[k]!.in?.[e.name]) === json(e.input) : e.do === 'connect' && e.to[0] === b.node ? now.root.wires.some(w => w.to[0] === k && w.to[1] === e.to[1] && w.from.join() === e.from.join()) : e.do === 'connect' && now.root.wires.some(w => w.to.join() === e.to.join() && w.from.join() === e.from.join())));
  const again = !b.state && names.length ? mine.find(k => (x.id === undefined || k === wish) && has(k)) : undefined;
  if (again !== undefined) return { ...b, node: again, edits: [], said: ' It was there already with the same content, so no second one is made. For a second one, give it an "id" of its own.' };
  if (wish !== undefined && b.node !== wish && mine.includes(wish) && !b.state) refuse(`Edit ${nr}: ${word(wish)} is this building block already. Change it, such as ${json({ do: 'setInput', id: wish, name: names[0] ?? b.inputs[0]?.name, input: '…' })}. For a second one, take another id. Nothing was changed.`);
  // What a wire of the same change brings is filled too.
  for (const e of (WIRED.get(x) ?? []) as Loose[]) if (e?.do === 'connect' && e.to) { const [n, ...rest] = Array.isArray(e.to) ? e.to : String(e.to).split('.'); if (n === b.node) names.push(rest.join('.')); }
  const left = b.inputs.filter(i => !names.includes(i.name)), ask = left.find(i => i.kind === 'text') ?? left.find(i => i.kind !== 'event');
  return { ...b, edits: [...b.edits, ...more], said: ask ? ` ${names.length ? 'Not filled yet' : 'To fill it'}: ${pinsOfBlock(left)}. Such as ${json({ do: 'setInput', id: b.node, name: ask.name, input: ask.kind === 'text' ? '…' : ask.value ?? 'assets/sea.jpg' })}.` : '' };
}
/** What a node of the room shows on. A sender counts by its way: NDISender cannot use one for Spout. */
type Shows = 'table' | 'screen' | 'strip' | 'light' | SendBy;
const sortOf = (o: Loose): string => (o.kind === 'sender' ? o.by : o.kind);
/** Which lamp it is, and who outside looks at a picture, is never made up. */
const makes = (k: Shows | undefined): k is keyof typeof NEW => k !== undefined && Object.hasOwn(NEW, k);
/** A new Screen, Table or LEDStrip gets the output that alone can be meant, as when a person puts one down. In a room without one: the edit that makes it. */
const SHOWS: Record<string, Shows> = { ...SENDERS, 'artlux/dmx-light@1': 'light', 'artlux/table@1': 'table', 'artlux/screen@1': 'screen', 'artlux/led-strip@1': 'strip' };
const NEW = {
  table: { id: 'table', output: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }, said: 'The room had no table, so one of 1660 x 930 mm is made. Is the real one another size? setOutput widthMm, heightMm.' },
  screen: { id: 'wall', output: { kind: 'screen', name: 'Wall' }, said: 'The room had no screen, so one of 1920 x 1080 pixels is made: "wall". The author chooses its display in Outputs.' },
  strip: { id: 'strip', output: { kind: 'strip', name: 'Strip', count: 60 }, said: 'The room had no strip, so one with 60 lights is made: "strip". The author sets its address and its number of lights in Outputs.' },
};
function into(p: Project, before: unknown[], all: unknown[], e: unknown): { make: Loose | null; said: string } | null {
  const x = e as Loose | null, n = x?.do === 'addNode' ? x.node as Loose | undefined : undefined, kind = n && Object.hasOwn(SHOWS, String(n.use)) ? SHOWS[n.use] : undefined;
  if (!kind) return null;
  const there = new Map(Object.entries(p.room.outputs).map(([k, o]) => [k, sortOf(o)])); for (const b of [...before, ...all] as (Loose | null)[]) if (b?.do === 'setOutput' && b.output) there.set(b.id, sortOf(b.output));
  // One that is there, also by its name, stays. A name that was made up says nothing.
  const said = n!.set?.Output; if (said && (there.has(said) || only(String(said), Object.entries(p.room.outputs).map(([id, o]) => ({ id, name: o.name }))) !== undefined)) return null;
  const used = [...Object.entries(p.root.nodes).filter(([k]) => !(before as (Loose | null)[]).some(b => b?.do === 'removeNode' && b.id === k)).map(([, y]) => y), ...(before as (Loose | null)[]).flatMap(b => (b?.do === 'addNode' ? [b.node as Loose] : []))], taken = (k: string) => used.some(y => y?.set?.Output === k);
  const l = [...there].filter(([, k]) => k === kind).map(([k]) => k), id = l.length === 1 ? l[0]! : l.length ? l.filter(k => !taken(k)).length === 1 ? l.find(k => !taken(k))! : null : makes(kind) ? freshId([...there.keys()], NEW[kind].id) : null;
  if (!l.length && Object.hasOwn(SENDERS, String(n!.use))) return { make: null, said: `${word(String(x!.id))} sends nothing yet: the room has no ${sentBy(SENDERS[n!.use]!)} sender. ${ADDS_SENDER}.` };
  if (id === null) return null;
  // Two nodes for one output is a fault: the second one is left open, and the check says so.
  if (taken(id)) return null;
  n!.set = { ...n!.set, Output: id };
  if (l.length > 1) return { make: null, said: `${word(String(x!.id))} shows on ${word(id)}, the only ${Object.hasOwn(SENDERS, String(n!.use)) ? `${sentBy(SENDERS[n!.use]!)} sender` : kind} that had no node yet.` };
  return l.length || !makes(kind) ? null : { make: output(Object.values(p.room.outputs), false, { do: 'setOutput', id, output: { ...NEW[kind].output } }), said: NEW[kind].said };
}
/** A wire to "wall", where that is an output of the room and no node: the node that shows it is meant, and it is made if there is none. */
function shown(p: Project, before: unknown[], all: unknown[], e: unknown): Loose | null {
  const x = e as Loose | null; if (x?.do !== 'connect' || (x.graph ?? 'root') !== 'root' || !Array.isArray(x.to) || typeof x.to[0] !== 'string') return null;
  const id = x.to[0], o = Object.hasOwn(p.room.outputs, id) ? p.room.outputs[id]! : undefined, news = [...before, ...all] as (Loose | null)[], use = o && Object.keys(SHOWS).find(k => SHOWS[k] === sortOf(o));
  if (!use || Object.hasOwn(p.root.nodes, id) || news.some(b => b?.do === 'addNode' && b.id === id)) return null;
  const there = Object.keys(p.root.nodes).find(k => p.root.nodes[k]!.set?.Output === id && !news.some(b => b?.do === 'removeNode' && b.id === k)) ?? news.find(b => b?.do === 'addNode' && b.node?.set?.Output === id)?.id;
  if (there !== undefined) { x.to = [there, x.to[1]]; return null; }
  return { do: 'addNode', graph: 'root', id, node: { use, name: o!.name, set: { Output: id } } };
}
/** A screen of the room that no node shows anything on. */
function freeWall(p: Project): string | null {
  return freeScreen(p, p.room.outputs, new Set(Object.values(p.root.nodes).map(n => n.set?.Output)));
}
/** Nodes that stand in root become a block, with their wires: what was always there can then have a before and an after. */
function intoBlock(p: Project, x: Loose, before: unknown[], nr: number): { edits: Loose[]; said: string } {
  const now = soFar(p, before, true), no = (t: string): never => refuse(`Edit ${nr} (makeBlock): ${t} Nothing was changed.`), wanted = [x.nodes ?? x.ids ?? []].flat().map(n => String(n).replace(/^root[/.]/, ''));
  // The graph was forgotten, and all of them stand in one other graph only.
  let path = String(x.graph ?? 'root'); if (path === 'root' && wanted.some(k => !Object.hasOwn(now.root.nodes, k))) { const l = graphs(now).filter(g => wanted.every(k => Object.hasOwn(g.graph.nodes, k))); if (l.length === 1) path = l[0]!.path; }
  const g = graphAt(now, path) ?? no(among('graph', path, graphNames(now))), all = Object.entries(g.nodes).map(([id, n]) => ({ id, name: n.name })), mine = [...new Set(wanted.map(id => only(id.startsWith(`${path}/`) ? id.slice(path.length + 1) : id, all) ?? no(among('node', id, all))))];
  if (!mine.length) no('"nodes" is the list of the ids that go into the block.');
  if (!x.play) {
    const out = mine.filter(k => LIBRARY[g.nodes[k]!.use]?.place === 'root' || g.nodes[k]!.use.startsWith('puck:')), l = mine.filter(k => !out.includes(k)); if (!l.length) no(`${some(out.map(word), 6)} stays in root. Leave it out of "nodes": its wires are kept.`);
    const m = intoPart(now, path, l, line(String(x.name ?? g.nodes[l[0]!]!.name ?? 'Block'), 60), typeof x.id === 'string' && /^[A-Za-z][\w-]*$/.test(x.id) ? x.id : undefined); if ('reason' in m) return no(`${line(m.reason, 400)}.`);
    return { edits: m.edits as Loose[], said: `Block ${word(m.id)} made of ${some(l.map(word), 12)}${path === 'root' ? '' : `, in ${path}`}; its inputs: ${pinNames(m.part.inputs)}; its outputs: ${pinNames(m.part.outputs)}.${out.length ? ` ${some(out.map(word), 6)} stayed outside: only root can hold ${out.length === 1 ? 'it' : 'them'}.` : ''}${m.dropped ? ` ${plural(m.dropped, 'broken wire')} did not come along.` : ''}` };
  }
  if (path !== 'root') no('"play" goes with nodes of root only.');
  for (const k of mine) if (now.root.nodes[k]!.machine || LIBRARY[now.root.nodes[k]!.use]?.place === 'root') no(`${word(k)} stays in root. Leave it out of "nodes": its wires are kept.`);
  const name = line(String(x.name ?? now.root.nodes[mine[0]!]!.name ?? 'Block'), 60), slug = name.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 30) || 'block';
  const id = freshId([...Object.keys(now.blocks), ...Object.keys(now.pucks), ...Object.keys(now.root.nodes)], slug), has = new Set(mine), pinOf = (n: string, side: 'in' | 'out', pin: string) => pinsOfNode(now, 'root', n, libraryPins)?.[side].find(y => y.name === pin);
  const ins = new Map<string, Loose>(), outs = new Map<string, Loose>(), wires: Loose[] = [], again: Loose[] = [], edits: Loose[] = [];
  const free = (l: Map<string, Loose>, want: string) => { const taken = [...l.values()].map(y => y.name); let n = want; for (let i = 2; taken.includes(n) || (l === ins && n === 'start'); i++) n = `${want} ${i}`; return n; };
  const autos = Object.keys(now.root.nodes).filter(k => now.root.nodes[k]!.machine), fresh = x.play === true && !autos.length, logic = !x.play ? null : typeof x.play === 'string' ? String(x.play).replace(/^root\//, '') : fresh ? freshId([...Object.keys(now.root.nodes), id], 'logic') : autos.length === 1 ? autos[0]! : no(`which Automata plays it? "play" is one of: ${autos.map(word).join(', ')}.`);
  for (const w of now.root.wires) {
    const a = has.has(w.from[0]), b = has.has(w.to[0]);
    if (a && b) wires.push({ from: w.from, to: w.to });
    else if (b) { const key = w.from.join(), pin = pinOf(w.to[0], 'in', w.to[1]); let i = ins.get(key); if (!i) { ins.set(key, i = { name: free(ins, w.to[1]), kind: pin?.kind ?? 'number' }); again.push({ do: 'connect', graph: 'root', from: w.from, to: [id, i.name] }); } wires.push({ from: ['in', i.name], to: w.to }); }
    else if (a) {
      const key = w.from.join(), kind = pinOf(w.from[0], 'out', w.from[1])?.kind ?? 'number'; let o = outs.get(key);
      // On a screen it is called Wall, as in all blocks: the Automata gives the same output, whichever of them plays.
      if (!o) { outs.set(key, o = { name: free(outs, kind === 'picture' && now.root.wires.some(y => y.from.join() === key && now.root.nodes[y.to[0]]?.use === 'artlux/screen@1') ? 'Wall' : w.from[1]), kind }); wires.push({ from: w.from, to: ['out', o.name] }); }
      again.push({ do: 'connect', graph: 'root', from: [logic !== null && kind !== 'event' ? logic : id, o.name], to: w.to });
    }
  }
  edits.push(...mine.map(k => ({ do: 'removeNode', graph: 'root', id: k })), { do: 'addPart', as: 'block', part: { id, name, inputs: [...ins.values()], outputs: [...outs.values()], graph: { nodes: Object.fromEntries(mine.map(k => { const { at: _, ...n } = now.root.nodes[k]!; return [k, n]; })), wires } } }, { do: 'addNode', graph: 'root', id, node: { use: `block:${id}`, name } });
  if (logic !== null) edits.push(fresh ? { do: 'addNode', graph: 'root', id: logic, node: { use: 'automata', name: 'Logic', machine: { first: id, states: { [id]: { name, play: id } }, arrows: [] } } } : { do: 'addState', machine: { graph: 'root', node: logic }, id, state: { name, play: id } });
  const pins = (l: Map<string, Loose>) => [...l.values()].map(y => y.name).join(', ') || 'none';
  return { edits: [...edits, ...again], said: `Block ${word(id)} made of ${mine.map(word).join(', ')}; its inputs: ${pins(ins)}; its outputs: ${pins(outs)}.${logic !== null ? ` The state ${word(id)} of the Automata ${word(logic)} plays it, and what it shows goes out of ${word(logic)}. Another block with outputs of the same names can be played by another state: then add the arrows.` : ''}` };
}
/** ForEach or Repeat around nodes that are there, in any graph. */
function intoFrame(p: Project, x: Loose, before: unknown[], nr: number): { edits: unknown[]; said: string } {
  const now = soFar(p, before);
  return makeFrame(now, x, name => freshId([...Object.keys(now.blocks), ...Object.keys(now.pucks), ...graphs(now).flatMap(g => Object.keys(g.graph.nodes))], idFrom(name) ?? 'frame'), t => refuse(`Edit ${nr} (${String(x.do)}): ${t} Nothing was changed.`));
}
function intoOne(p: Project, x: Loose, before: unknown[], nr: number): { edits: unknown[]; said: string } {
  const now = soFar(p, before);
  return makeOne(now, x, name => freshId([...Object.keys(now.blocks), ...Object.keys(now.pucks), ...graphs(now).flatMap(g => Object.keys(g.graph.nodes))], idFrom(name) ?? 'one'), t => refuse(`Edit ${nr} (makeOne): ${t} Nothing was changed.`));
}
/** Several parts at once: those that were named, or those that the app finds by itself. */
function partsOf(p: Project, x: Loose, before: unknown[], nr: number): { edits: Loose[]; said: string } {
  const now = soFar(p, before, true), no = (t: string): never => refuse(`Edit ${nr} (makeParts): ${t} Nothing was changed.`), path = String(x.graph ?? 'root'), g = graphAt(now, path) ?? no(among('graph', path, graphNames(now))), all = Object.entries(g.nodes).map(([id, n]) => ({ id, name: n.name })), taken = new Set<string>(), left: string[] = [];
  const own = Array.isArray(x.parts) && x.parts.length ? (x.parts as Loose[]).map((c): Cut => { const nodes = [c?.nodes ?? []].flat().map(n => { const id = String(n).replace(/^root[/.]/, ''); return only(id, all) ?? no(among('node', id, all)); }).filter(k => { const stay = LIBRARY[g.nodes[k]!.use]?.place === 'root' || g.nodes[k]!.use.startsWith('puck:'), twice = taken.has(k); taken.add(k); if (stay || twice) left.push(k); return !stay && !twice; }); return { name: line(String(c?.name ?? g.nodes[nodes[0] ?? '']?.name ?? 'Part'), 60), nodes }; }).filter(c => c.nodes.length) : null;
  const l = own ?? cuts(now, path); if (!l.length) no(own ? '"parts" is [{"name": "Sky", "nodes": ["sun", "clouds"]}, …].' : `on this page nothing can be put together: logic, films, pucks and outputs stay outside.`);
  const r = intoParts(now, path, l); if (!r.made.length) no(some(r.not, 4));
  return { edits: r.edits as Loose[], said: `${plural(r.made.length, 'part')} made: ${some(r.made.map(m => `${word(m.id)} ${quote(m.name, 60)} (${some(m.nodes.map(word), 6)}; ${plural(m.pins, 'pin')})`), 16)}.${own ? '' : ' The names are first guesses: give each the word a visitor would say, {"do":"renamePart","as":"block","id":…,"name":…}, or cut otherwise with "parts".'}${left.length ? ` Stayed outside: ${some([...new Set(left)].map(word), 8)}.` : ''}${r.out.length ? ` Left on the page, or what lies over what would change: ${some(r.out.map(word), 8)}.` : ''}${r.not.length ? ` NOT made: ${some(r.not, 4)}.` : ''}${r.dropped ? ` ${plural(r.dropped, 'wire')} to a pin that is not there did not come along.` : ''}` };
}
/** `connect` with a group at an end. Null: it speaks of one pin. */
function cables(p: Project, x: Loose, before: unknown[], nr: number): { edits: Loose[]; said: string } | null {
  const end = (v: unknown): [string, string?] | null => { if (Array.isArray(v)) return typeof v[0] === 'string' ? [v[0], ...(typeof v[1] === 'string' ? [v[1]] as [string] : []) as []] : null; const m = typeof v === 'string' ? /^([^./]+)(?:[./](.+))?$/.exec(v) : null; return m ? [m[1]!, ...(m[2] === undefined ? [] : [m[2]]) as []] : null; }, a = end(x.from), b = end(x.to); if (!a || !b) return null;
  // Looked at in what is there; edits that make parts or name groups come into it only when they are in the list.
  const names = [a[1], b[1]].flatMap(n => (n === undefined ? [] : [n.toLowerCase()])), made = before.some(e => { const y = e as Loose | null, l = y?.do === 'addPart' ? [y.part?.inputs, y.part?.outputs] : y?.do === 'setPins' ? [y.inputs, y.outputs] : []; return l.flat().some(z => typeof z?.group === 'string' && names.includes(z.group.toLowerCase())); }); if (!made && !names.some(n => hasGroup(p, n))) return null;
  const now = soFar(p, before); if (!names.some(n => hasGroup(now, n))) return null;
  const path = String(x.graph ?? 'root'), g = graphAt(now, path); if (!g) return null; const id = (k: string) => only(k, nodeNames(now, g)) ?? k;
  const r = cable(now, { do: x.do, path, from: [id(a[0]), ...a.slice(1)] as [string, string?], to: [id(b[0]), ...b.slice(1)] as [string, string?] }); return r && 'reason' in r ? refuse(`Edit ${nr} (${String(x.do)}): ${line(r.reason, 700)}. Nothing was changed.`) : r as { edits: Loose[]; said: string } | null;
}
/** An edit that was left out. It keeps its place in the list, or a refusal would name the wrong edit. */
const GONE = {};
/** The outputs one edit after the other: an edit may say only what is new of one that is there, and two edits may say two things of the same one. */
/** One edit can become two, or none: `skip` counts with them, or an old edit is taken for a new one. */
function rooms(p: Project, given: unknown[], said: string[], skip: number): { list: unknown[]; skip: number } {
  const now = new Map<string, Loose>(Object.entries(p.room.outputs)), find = (x: unknown) => (typeof x !== 'string' ? undefined : now.has(x) ? x : only(x, [...now].map(([id, o]) => ({ id, name: String(o.name) }))));
  const nodeKind = (y: Loose | null): Shows | undefined => { const u = y?.do === 'addNode' ? String(y.node?.use ?? y.use) : ''; return SHOWS[only(u, Object.keys(SHOWS).map(id => ({ id, name: LIBRARY[id]!.name }))) ?? u]; };
  let first = 0;
  const one = (g: unknown): unknown[] => {
    let x = g as Loose | null;
    // The output that `into` would make for a Screen in a room without one: made here when another edit speaks of it, such as to give it a name.
    const shows = nodeKind(x); if (makes(shows) && !(shows === 'table' && watched(p)) && ![...now.values()].some(o => o.kind === shows) && !given.some(y => { const z = y as Loose | null; return z?.do === 'setOutput' && (z.output?.kind === shows || z.id === x!.id); })) {
      const id = freshId([...now.keys()], NEW[shows].id), made = output([...now.values()], false, { do: 'setOutput', id, output: { ...NEW[shows].output } });
      if (given.some(y => /^(renameOutput|setOutput)$/.test(String((y as Loose | null)?.do)) && [(y as Loose).id, (y as Loose).output].includes(id))) { now.set(id, made.output); return [made, x]; }
    }
    // A new output without its kind: the node of the same id says it.
    if (x?.do === 'setOutput' && typeof x.output === 'object' && x.output && x.output.kind === undefined && find(x.id) === undefined) { const k = given.map(y => ((y as Loose | null)?.id === x!.id ? nodeKind(y as Loose) : undefined)).find(Boolean); if (makes(k)) x = { ...x, output: { ...NEW[k].output, ...x.output } }; }
    // "Call this screen Hall". Small models take renamePiece for it, whose name says "piece". Without a screen it can be the whole project that is meant.
    const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined), slice = (o: Loose | undefined, n: unknown) => !!(o?.pieces as Loose[] | undefined)?.some(y => y.name === n);
    if (x?.do === 'renamePiece' && x.output === undefined && typeof x.from === 'string') { const l = [...now].filter(([, o]) => slice(o, x!.from)); if (l.length === 1) x = { ...x, output: l[0]![0] }; }
    const cut = x?.do === 'renamePiece' ? now.get(find(x.output) ?? '') : undefined, of = find(x?.output);
    if (cut && slice(cut, x!.from)) { if (typeof x!.to === 'string' && !slice(cut, x!.to)) now.set(of!, { ...cut, pieces: (cut.pieces as Loose[]).map(y => (y.name === x!.from ? { ...y, name: x!.to } : y)) }); return [{ ...x, output: of }]; }
    // A screen with slices, and a name that none of them has: not a word about the screen itself.
    if (cut && (cut.pieces as Loose[] | undefined)?.length && x!.from !== undefined && find(x!.from) !== of) return [x];
    if (x?.do === 'renameOutput' || x?.do === 'renamePiece') {
      const id = find(x.output) ?? find(x.id) ?? find(x.from), name = text(x.to) ?? text(x.name) ?? text(x.as);
      if (id !== undefined && name !== undefined) x = { do: 'setOutput', id, output: { name } };
      else if (x.do === 'renamePiece' && x.output === undefined && name !== undefined) { said.push(`${JSON.stringify(name.slice(0, 60))} was left out: say which "output" has the piece. A new name for the whole project, when the author asks for it: {"do":"renameProject","name":${JSON.stringify(name.slice(0, 60))}}.`); return [GONE]; }
      else if (x.do === 'renameOutput') return refuse(`renameOutput: ${id === undefined ? among('room output', String(x.id ?? x.output ?? x.from), [...now].map(([k, o]) => ({ id: k, name: String(o.name) }))) : 'say the new name.'} Example: {"do":"renameOutput","id":"wall","name":"Hall"}. A new one: {"do":"setOutput","output":{"kind":"strip","name":"Edge","count":60}}. Nothing was changed.`);
    }
    if (x?.do !== 'setOutput' || typeof x.output !== 'object' || x.output === null) return [x];
    // A new one gets its id from its name.
    if (x.id === undefined && typeof (x.output as Loose).name === 'string') { const n = (x.output as Loose).name as string, k = find(n) ?? idFrom(n); if (k !== undefined && (find(n) !== undefined || !now.has(k))) x = { ...x, id: k }; }
    const o = x.output as Loose, same = find(x.id), low = (v: unknown) => String(v).toLowerCase();
    // With its kind and a name of its own it is a new one, though its id is like the name of another.
    const id = same !== undefined && (o.kind === undefined || low(same) === low(x.id) || (x.name ?? o.name) === undefined || low(x.name ?? o.name) === low(now.get(same)!.name)) ? same : x.id, had = now.get(id);
    const r = had && (o.kind === undefined || o.kind === had.kind) ? { do: 'setOutput', id, output: { ...had, ...o, name: x.name ?? o.name ?? had.name } } : output([...now].flatMap(([k, y]) => (k === id ? [] : [y])), Object.hasOwn(p.room.outputs, String(id)), { ...x, id }) as Loose;
    if (o.kind === 'sender' && had?.kind !== 'sender') refuse(`${had ? `The output "${id}" is a ${had.kind}, and stays one. ` : ''}${ADDS_SENDER}. Nothing was changed.`);
    const other = o.kind ?? (o.count !== undefined ? 'strip' : undefined);
    if (had && other !== undefined && other !== had.kind) refuse(`The output "${id}" is a ${had.kind}, and stays one. Make another one: ${json({ do: 'setOutput', output: { kind: other, ...o, name: o.name ?? x.name ?? 'Edge' } })}. Nothing was changed.`);
    if (typeof id === 'string' && r.output) now.set(id, r.output);
    return [r];
  };
  const list = given.flatMap((g, i) => { const l = one(g); if (i < skip) first += l.length; return l; }); return { list, skip: first };
}
/** A new output of the room with what the app would give it: a strip goes nowhere until the author says where. */
function output(others: Loose[], there: boolean, x: Loose): Loose {
  if (typeof x.id !== 'string' || there) return x;
  const { name = x.output.name ?? x.id, output: o, ...rest } = x, used = others.flatMap(y => (y.kind === 'strip' ? [y.universe + 1] : []));
  return { ...rest, output: { ...(o.kind === 'strip' ? { host: '127.0.0.1', universe: Math.max(0, ...used), channel: 1, order: 'rgb', protocol: 'artnet' } : o.kind === 'screen' ? { width: 1920, height: 1080 } : {}), ...o, name } };
}
/** An edit that is written before the thing it speaks of: behind how many of the others it goes. Right behind the one that it waits for, not at the end, where it could undo what comes in between. -1: nowhere. */
function firstFit(p: Project, [e, ...rest]: Edit[]): number {
  let now = p;
  for (const [i, x] of rest.entries()) {
    // The same thing is made here: then this one was not only written too early.
    if (/^add/.test(x.do) && idOf(x) !== undefined && idOf(x) === idOf(e!)) return -1;
    const r = applyEdits(now, [x], libraryPins); if (!r.ok) continue;
    now = r.project; if (applyEdits(now, [e!], libraryPins).ok || e!.do === 'connect' && settle(now, e, [])) return i + 1;
  }
  return -1;
}
const idOf = (e: Edit): unknown => { const x = e as Loose; return x.id ?? x.arrow?.id ?? x.part?.id; };
/** Arrows of these edits that can never go, because another one leaves the same state at the same moment and stands before them. */
export function blocked(p: Project, edits: Edit[]): string[] {
  return edits.flatMap(e => {
    if (e.do !== 'addArrow' && e.do !== 'changeArrow') return [];
    const g = graphAt(p, e.machine.graph), l = (g && machineAt(g, e.machine.node, e.machine.inside ?? []))?.arrows ?? [], id = e.do === 'addArrow' ? e.arrow.id : e.id, i = l.findIndex(a => a.id === id), me = l[i], first = me && l.slice(0, i).find(a => a.from === me.from && a.to !== me.to && !a.if && json(a.when) === json(me.when));
    return first ? [`The arrow ${word(id)} (${me!.from} to ${me!.to}) can NEVER go: ${word(first.id)} (${first.from} to ${first.to}) leaves at the same moment and stands before it. Change or remove one of them.`] : [];
  });
}
/** New blocks that nobody would ever see: no state plays them, and nothing comes out of them by a wire. */
export function unseen(p: Project, edits: Edit[]): string[] {
  return edits.flatMap(e => {
    if (e.do !== 'addNode' || !e.node.use.startsWith('block:')) return [];
    const g = graphAt(p, e.graph); if (!g?.nodes[e.id] || g.wires.some(w => w.from[0] === e.id)) return [];
    const plays = (m: Machine | undefined): boolean => !!m && Object.values(m.states).some(s => s.play === e.id || plays(s.inside)); if (Object.values(g.nodes).some(n => plays(n.machine))) return [];
    const same = Object.entries(g.nodes).filter(([k, n]) => k !== e.id && n.use === e.node.use && Object.values(g.nodes).some(y => { const has = (m: Machine | undefined): boolean => !!m && Object.values(m.states).some(s => s.play === k || has(s.inside)); return has(y.machine); })).map(([k]) => k);
    return [`NOBODY SEES the block node ${word(e.id)}: no state plays it, and none of its outputs has a wire.${same.length ? ` ${same.map(word).join(' and ')} is the same block and is played: use that one, and remove ${word(e.id)}.` : ' Give it to a state ("play"), or wire its output.'}`];
  });
}
/** One more pin: the lists of the others are not the business of whoever adds one, and a small model loses some when it writes them again. */
function onePin(p: Project, x: Loose, before: unknown[], nr: number): Loose[] {
  const now = soFar(p, before), as = x.as === 'puck' ? 'puck' as const : 'block' as const, all = now[`${as}s`], id = typeof x.id === 'string' ? x.id.replace(/^(block|puck):/, '') : '', part = Object.hasOwn(all, id) ? all[id] : undefined, side = x.side === 'in' ? 'inputs' as const : 'outputs' as const;
  if (!part) return refuse(`Edit ${nr} (addPin): ${among(as === 'puck' ? 'puck UI' : 'block', id, Object.entries(all).map(([k, v]) => ({ id: k, name: v.name })))} Nothing was changed.`);
  const { do: _, as: __, id: ___, side: ____, ...one } = x;
  return (part[side] ?? []).some(y => y.name === x.name) ? [] : [{ do: 'setPins', as, id, [side]: [...(part[side] ?? []), one] }];
}
/** `given`: with the names put right. */
function place(p: Project, given: unknown[], places: Given, from: number[], left: Set<string>, said: string[]): Omit<Prepared, 'asked' | 'made' | 'said'> & { given: unknown[] } {
  const whole = (l: unknown[]): Filled => {
    const f = complete(l);
    // What a Timeline has at that point of the list: its ids stay, and the edits before may have made it.
    f.edits.forEach((e, i) => { if ((e as { do?: unknown } | null)?.do !== 'setTracks') return; const r = applyEdits(p, f.edits.slice(0, i), libraryPins); f.edits[i] = asSetting(r.ok ? r.project : p, e as Loose) as Edit; });
    return f;
  };
  let filled = whole(given);
  const wrote = filled.fresh > MAX_NEW ? whole(given.filter(e => !CAME.has(e as object))).fresh : 0;
  if (wrote > MAX_NEW) refuse(`${wrote} new nodes and states in one call: ${MAX_NEW} at most. Make it in several calls. Nothing was changed.`);
  // Where the first one is refused, what can only mean one thing is put right, and all are tried again.
  const late = new Set<unknown>(), seen = new Set<string>();
  for (let turns = 0; turns < 4 * given.length + 20; turns++) {
    const r = applyEdits(p, filled.edits, libraryPins), k = r.ok ? -1 : r.index;
    if (r.ok || k >= given.length) break;
    const before = applyEdits(p, filled.edits.slice(0, k), libraryPins), e = given[k], nr = from[k]!, out: string[] = [], told: string[] = [], found = before.ok ? righted(before.project, e, out, told) : null, better = found?.some(x => seen.has(json(x))) ? null : found;
    // Never the same twice, or it would not end.
    if (better?.length) seen.add(json(e));
    if (better) { for (const x of out) left.add(x); if (nr >= 0) said.push(...told); given = given.toSpliced(k, 1, ...better); from.splice(k, 1, ...better.map(() => nr)); }
    else {
      const to = late.has(e) || !before.ok ? -1 : firstFit(before.project, filled.edits.slice(k, given.length)); if (to < 1) break;
      late.add(e); given = given.toSpliced(k, 1).toSpliced(k + to, 0, e); from.splice(k + to, 0, ...from.splice(k, 1));
    }
    filled = whole(given);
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
/** In the words of whoever writes the edit. "Do you mean" only when it is near, and never for a field that was given: a far guess sends a model wrong. */
function plain(reason: string, e: Loose): string {
  const end = /^wire\.wires\[\d+\]\.(from|to)\b/.exec(reason)?.[1]; if (end) return `"${end}" is "node.Pin", such as "${end === 'from' ? 'logic.Wall' : 'wall.Picture'}"`;
  const m = /^(.*): do you mean (.+)\?$/s.exec(reason); if (!m) return reason;
  const [, head, meant] = m as unknown as [string, string, string], quoted = /"([^"]*)"$/.exec(head)?.[1];
  if (near(quoted ?? head, meant) && (quoted !== undefined || !Object.hasOwn(e, meant))) return reason;
  // A pin or a setting: those there are stand below. A field: said here.
  if (quoted !== undefined) return head;
  const has = Object.hasOwn(e, head) ? FIELDS[String(e.do)] : undefined;
  return `"${head}" is no field ${has ? `of ${String(e.do)}. It has: ${has.join(', ')}` : 'here'}`;
}
/** An example that speaks of what was refused, or none: one of another node is copied as it stands. `p`: the piece before this edit. */
function example(p: Project, e: Loose, said: Do): object | null {
  const ex = EXAMPLES[said] as Loose, path = String(e.graph ?? 'root'), g = graphAt(p, path), there = (k: unknown): k is string => typeof k === 'string' && !!g && Object.hasOwn(g.nodes, k), at = { do: said, graph: path };
  const goes = (made: Loose) => (applyEdits(p, complete([made]).edits, libraryPins).ok ? made : null);
  if (said === 'addNode') {
    const use = e.node?.use, l = typeof use !== 'string' ? null : Object.hasOwn(LIBRARY, use) ? libraryPins(use, {}) : /^(block|puck):/.test(use) ? { in: [], out: [] } : null; if (!l) return null;
    const s = l.in.find(x => !x.optional && ['number', 'text', 'switch'].includes(x.kind) && x.value !== undefined), id = typeof e.id === 'string' && ID.test(e.id) ? e.id : 'new';
    return goes({ ...at, id: freshId(Object.keys(g?.nodes ?? {}), id), node: { use, ...(s && { in: { [s.name]: { value: s.value } } }) } });
  }
  if (said === 'setInput' || said === 'setSetting') {
    if (!there(e.id)) return null;
    const pins = pinsOfNode(p, path, e.id, libraryPins), l = (said === 'setInput' ? pins?.in : pins?.set) ?? [], s = l.find(x => x.name === e.name) ?? l.find(x => x.value !== undefined);
    return !s || s.value === undefined ? null : goes(said === 'setInput' ? { ...at, id: e.id, name: s.name, input: { value: s.value } } : { ...at, id: e.id, name: s.name, value: s.value });
  }
  // The wire that was meant stands above, where there is one.
  if (said === 'connect' || said === 'disconnect') return null;
  if ('machine' in ex) return typeof e.machine === 'object' && e.machine ? { ...ex, machine: e.machine } : ex;
  if (['removeNode', 'renameNode', 'moveNode', 'setPuck', 'setTracks'].includes(said)) return there(e.id) ? { ...ex, graph: path, id: e.id } : null;
  if (said === 'renameWord') return there(e.node) ? { ...ex, graph: path, node: e.node } : null;
  if (['setPins', 'setSheet', 'renamePin', 'renamePart', 'removePart', 'setRegion'].includes(said)) return { ...ex, ...(typeof e.as === 'string' && { as: e.as }), ...(typeof e.id === 'string' && { id: e.id }) };
  return ex;
}
function lesson(p: Project, edits: Edit[], index: number, reason: string, given: unknown[], from: number[]): string {
  const e = (edits[index] ?? {}) as Loose, said = String((given[index] as Loose | null | undefined)?.do ?? e?.do), known = Object.hasOwn(EXAMPLES, said);
  // The things made by the edits before this one count as there.
  const before = applyEdits(p, edits.slice(0, index), libraryPins), was = before.ok ? before.project : p, wires = byWire(was, edits, e), tips = wires ? [`${wires}.`] : known ? options(was, e, reason) : [among('edit', String(e?.do), DOS.map(id => ({ id })), {})];
  if (/(is|gives) a number[;:].* (needs|takes) a text/.test(reason)) tips.unshift('A number becomes words through a node: {"do":"addNode","id":"words1","use":"artlux/format-number@1","in":{"Value":{"channel":"<id>"},"After":" points"}}, then connect words1.Text to the text input.');
  if (e.do === 'connect' && Array.isArray(e.to) && /gives a list[;:].* takes an? /.test(reason)) {
    const path = String(e.graph ?? 'root'), [node, name] = e.to as [string, string], made = splitName(was, path, node, name, 'Each', n => freshId([...Object.keys(was.blocks), ...Object.keys(was.pucks), ...graphs(was).flatMap(g => Object.keys(g.graph.nodes))], idFrom(n) ?? 'frame'));
    if (made) tips.unshift(`For each item its own copy of ${word(node)}, with its own memory: ${json({ do: 'makeForEach', ...(path !== 'root' && { graph: path }), name: 'Each', nodes: [node], split: [`${node}.${name}`] })}, then wire the list into ${word(made[0])}.${pin(made[1])}. In "nodes" name all that works on one item, also what draws it.`);
  }
  const fires = e.do === 'connect' && /gives a switch[;:].* takes an event/.test(reason) ? byThreshold(was, e) : null; if (fires) tips.unshift(fires);
  if (/needs a colour|takes a colour/.test(reason)) tips.push('A colour is "#ff8800".');
  if (/cannot be an id/.test(reason)) tips.push('An id has letters, digits, - and _, and begins with a letter.');
  const ex = known && !wires && !tips.some(t => t.includes('{"do":')) ? example(was, e, said as Do) : null, one = Math.max(0, ...from) === 0;
  return [`Edit ${(from[index] ?? index) + 1} of ${Math.max(0, ...from) + 1}${known ? ` (${said})` : ''}: ${sentence(was, plain(reason, e), 400)}.`, ...tips, ...(ex ? [`Example: ${json(brief(ex))}`] : []), ...((l: string[]) => (l.length ? ['Also wrong in this list:', ...l] : []))(alsoWrong(p, given, from, index)), `Nothing was changed. ${one ? 'Send it again, corrected.' : 'Correct all of these, then send the whole list once more.'}`].join('\n');
}

function arrowOf(m: Machine | undefined, id: string, inside: string[] = []): { arrow: Arrow; inside: string[] } | null {
  const arrow = m?.arrows.find(a => a.id === id);
  return arrow ? { arrow, inside } : Object.entries(m?.states ?? {}).reduce<ReturnType<typeof arrowOf>>((r, [k, s]) => r ?? (s.inside ? arrowOf(s.inside, id, [...inside, k]) : null), null);
}
/** The states that play this block, on all levels. */
const playing = (m: Machine | undefined, block: string, inside: string[] = []): { id: string; inside: string[] }[] => Object.entries(m?.states ?? {}).flatMap(([id, s]) => [...(s.play === block ? [{ id, inside }] : []), ...(inside.length < 40 ? playing(s.inside, block, [...inside, id]) : [])]);
/** A block that a state plays has no wires of its own, and its buttons are asked for by a wire most of the time. */
export const PLAYED = ' A picture of the block leaves by the Automata, by an output of the same name. Of its events only "finished" is heard: an arrow with "when": {"block": "finished"}. For several answers use buttons around a puck: makePuck, and wire its events to the Automata.';
/** What is there, for each thing the edit names that is not. */
function options(p: Project, e: Loose, reason: string): string[] {
  const start = /"start" is a reserved name/.test(reason) ? [`"in" already has the event "start", when the block begins: leave it out of the inputs and wire it, as ${json({ do: 'connect', graph: `block:${typeof (e.part?.id ?? e.id) === 'string' ? e.part?.id ?? e.id : 'intro'}`, from: ['in', 'start'], to: ['film', 'Start'] })}.`] : [];
  const m = typeof e.machine === 'object' && e.machine ? (e.machine as Loose) : null, path = String(m ? m.graph : e.graph), tips: string[] = [...start, ...(/is played by a state: wire from/.test(reason) ? [PLAYED.trim()] : [])];
  const text = (v: unknown) => (typeof v === 'string' ? v : ''), tell = (what: string, word: unknown, known: Named[]) => { if (typeof word === 'string' && !known.some(k => k.id === word)) tips.push(among(what, word, known, {})); };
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
      // An event for the logic: the word is made by an arrow, and which one is the question.
      if (have && side === 'in' && g.nodes[node]!.machine && !have.in.some(x => x.name === pin)) { const at = g.nodes[node]!.machine!; tips.push(`The word ${quote(pin)} does not exist before an arrow waits for it. Send this wire again TOGETHER with the arrow that ${quote(pin)} is for: from the state that waits, to the state that comes then. Such as ${json({ do: 'addArrow', machine: { graph: path, node }, arrow: { id: 'a9', from: at.first, to: Object.keys(at.states).find(k => k !== at.first) ?? at.first, when: { word: pin } } })}. States: ${stateNames(at).map(s => `${s.id} ${quote(s.name ?? s.id)}`).join(', ')}. The first is ${at.first}. For a state that waits until then: addState and setFirst.`); }
      else if (have && !have[side].some(x => x.name === pin)) tips.push(`${side === 'out' ? 'Outputs' : 'Inputs'} of ${node}: ${have[side].map(pinText).join(', ') || 'none'}.`, ...(e.do === 'connect' && typeof pin === 'string' && ends[1 - i]?.length === 2 && Object.hasOwn(g.nodes, String(ends[1 - i]![0])) ? [`${nearestRight(p, { path, side, wire: { from: ends[0] as [string, string], to: ends[1] as [string, string] } })}.`] : []));
    }
    // An arrow is no input: what a small model wants to change is given with all that it has now.
    const own = Object.hasOwn(g.nodes, text(e.id)) ? arrowOf(g.nodes[e.id]!.machine, text(e.name)) : null;
    if (own) tips.push(`"${word(e.name)}" is an arrow. Change it with ${json({ do: 'changeArrow', machine: { graph: path, node: e.id, ...(own.inside.length && { inside: own.inside }) }, id: e.name, change: { when: own.arrow.when, ...(own.arrow.if && { if: own.arrow.if }) } })}, with your values in it.`);
    else if ((e.do === 'setInput' || e.do === 'setSetting') && Object.hasOwn(g.nodes, text(e.id))) { const l = pins(e.id)?.[e.do === 'setInput' ? 'in' : 'set'] ?? []; tips.push(`${e.do === 'setInput' ? 'Inputs' : 'Settings'} of ${e.id}: ${l.map(pinText).join(', ') || 'none'}.`); }
    if (e.do === 'disconnect' && ends.length) { const l = g.wires.filter(w => ends.some((r, i) => typeof r[0] === 'string' && w[i ? 'to' : 'from'][0] === r[0])).map(w => `${w.from[0]}.${pin(w.from[1])} > ${w.to[0]}.${pin(w.to[1])}`); if (l.length) tips.push(`The wires that are there: ${some(l, 12)}.`); }
    if (e.do === 'connect' || e.do === 'disconnect') for (const [i, r] of [e.from, e.to].entries()) { const n = Array.isArray(r) ? (r.length < 2 ? r[0] : undefined) : r, have = typeof n === 'string' && Object.hasOwn(g.nodes, n) ? pins(n) : null; if (have) tips.push(`Say which pin of ${n}, as "${n}.Pin Name". It has: ${have[i ? 'in' : 'out'].map(pinText).join(', ') || 'none'}.`); }
    if (e.do === 'removeNode' && /is played by the state/.test(reason)) { const l = Object.entries(g.nodes).flatMap(([node, n]) => playing(n.machine, e.id).map(x => ({ do: 'changeState', machine: { graph: path, node, ...(x.inside.length && { inside: x.inside }) }, id: x.id, change: { play: null } }))); if (l.length) tips.push(`First, in the same list: ${json(l.slice(0, 4))}, or removeState if the state goes too.`); }
    if (e.do === 'setInput' && /object|value|channel|needs a/.test(reason)) tips.push('An input is {"value": 0.5} or {"channel": "hour"}.');
    if (e.do === 'addNode') {
      const same = takenBy(p, e); if (same.length) return [...tips, ...same].map(t => line(t, 900));
      const use = text(e.node?.use), l = Object.hasOwn(LIBRARY, use) ? LIBRARY[use]! : null;
      if (l) tips.push(`${l.name}: inputs ${l.in.map(pinText).join(', ') || 'none'}; settings ${(l.set ?? []).map(pinText).join(', ') || 'none'}.`);
      // Three, not all: of a list of twenty a small model takes the first one.
      else if (use && !['automata', 'in', 'out'].includes(use) && !graphAt(p, use)) tips.push(`The nearest: ${closest(use.replace(/^artlux\/|@.*$/g, ''), [...Object.keys(LIBRARY).map(k => ({ id: k, name: LIBRARY[k]!.name })), { id: 'automata' }, ...graphNames(p).slice(1)], 3).map(k => `${word(k.id)}${k.name !== undefined && k.name !== k.id ? ` ${quote(k.name, 40)}` : ''}`).join(', ')}. find knows more. A new block or puck UI is made with addPart first.`);
    }
  }
  if ('as' in e && typeof e.id === 'string') { const as = e.as === 'puck' ? 'puck' : 'block', l = p[`${as}s`]; tell(as, e.id, Object.keys(l).sort().map(k => ({ id: k, name: l[k]!.name })));
    const part = Object.hasOwn(l, e.id) ? l[e.id]! : null; if (part && e.do === 'renamePin') tips.push(`It has: ${part[e.side === 'in' ? 'inputs' : 'outputs'].map(x => quote(x.name)).join(', ') || 'none'}.`); }
  const channel = /There is no channel "([^"]*)"/.exec(reason)?.[1];
  if (channel !== undefined) tell('channel', channel, channelNames(p));
  if (/no output "[^"]*"$/.test(reason) && ('output' in e || e.name === 'Output' || e.do === 'removeOutput' || e.node?.set?.Output !== undefined)) tips.push(among('room output', String(e.do === 'removeOutput' ? e.id : e.value ?? e.node?.set?.Output), outputNames(p), {}));
  if (/device/i.test(reason) && (e.name === 'Device' || e.node?.set?.Device !== undefined)) tips.push(deviceNames(p).length ? among('device', String(e.value ?? e.node?.set?.Device), deviceNames(p), {}) : NO_DEVICE);
  if (/no object/.test(reason) && (e.name === 'Object' || e.node?.set?.Object !== undefined)) tips.push(`${objectNames(p).length ? `${among('object', String(e.value ?? e.node?.set?.Object), objectNames(p), {})} ` : ''}A new one, earlier in the same list: ${json(EXAMPLES.setObject)}.`);
  return tips.map(t => line(t, 900));
}

// ── what was done, in one line ──────────────────────────────────────
const DID: Record<Edit['do'], [string, (e: any) => string]> = (() => {
  const at = (e: Loose) => word(`${e.graph}/${e.id}`), m = (e: Loose) => [e.machine.graph, e.machine.node, ...(e.machine.inside ?? [])].join('/'), state = (e: Loose) => word(`${m(e)}/${e.id}`), wire = (e: Loose) => `${word(e.from[0])}.${pin(e.from[1])} > ${word(e.to[0])}.${pin(e.to[1])}`;
  const part = (e: Loose) => word(`${e.as}:${e.part?.id ?? e.id}`), arrow = (e: Loose) => word(String(e.arrow?.id ?? e.id)), own = (e: Loose) => word(e.id);
  return { addNode: ['added', at], removeNode: ['removed', at], moveNode: ['moved', at], renameNode: ['renamed', e => `${at(e)} to ${quote(e.name, 60)}`], setPuck: ['set the puck of', at], setSetting: ['set', e => `${at(e)}.${pin(e.name)}`], setInput: ['set', e => `${at(e)}.${pin(e.name)}`], connect: ['connected', wire], disconnect: ['disconnected', wire],
    addState: ['added state', state], changeState: ['changed state', state], removeState: ['removed state', state], setFirst: ['made first', state], addArrow: ['added arrow', e => `${arrow(e)} (${word(e.arrow.from)} -> ${word(e.arrow.to)})`], changeArrow: ['changed arrow', arrow], moveArrow: ['moved arrow', arrow], removeArrow: ['removed arrow', arrow],
    addPart: ['added', part], removePart: ['removed', part], renamePart: ['renamed', e => `${part(e)} to ${quote(e.name, 60)}`], setPins: ['set the pins of', part], setSheet: ['described', part], setRegion: ['changed the frame', own], setOrigin: ['set where it comes from:', part], renamePin: ['renamed pin', e => `${part(e)}.${pin(e.from)} to ${pin(e.to)}`], renameWord: ['renamed word', e => `${pin(e.from)} to ${pin(e.to)}`], setChannel: ['set channel', own], removeChannel: ['removed channel', own], setMapping: ['kept mapping', own], removeMapping: ['removed mapping', own], useMapping: ['took mapping', own], setOutput: ['set output', own], removeOutput: ['removed output', own], setDevice: ['set device', own], removeDevice: ['removed device', own], setObject: ['set the object', own], removeObject: ['removed the object', own], setArea: ['set the area', own], removeArea: ['removed the area', own], renameProject: ['named the project', e => quote(e.name, 60)], renamePiece: ['renamed object', e => `${quote(e.from, 60)} of ${word(e.output)} to ${quote(e.to, 60)}`] };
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
    if (e.do === 'setSetting' && (e.name === 'Tracks' || e.name === 'Pins' || e.name === 'Code')) { const is = graphAt(after, e.graph)?.wires ?? [], end = (a: readonly string[], b: readonly string[]) => a[0] === b[0] && a[1] === b[1], had = new Set(all.filter(w => w.graph === e.graph).map(key)); all = all.filter(w => w.graph !== e.graph || !is.some(x => !had.has(key(x)) && (w.to[0] === e.id && x.to[0] === e.id && end(w.from, x.from) || w.from[0] === e.id && x.from[0] === e.id && end(w.to, x.to)))); }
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
