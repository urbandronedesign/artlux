// The DOCUMENT: what the author makes, what is saved, what undo touches. Never any trace of a running visit in it.
import type { Origin, Sheet } from './blocks.ts';
import type { PinSpec } from './nodes.ts';
import type { Region } from './regions.ts';
import type { RoomDevice } from './talk.ts';
import type { RoomArea } from './area.ts';
import type { LightProfile } from './light.ts';
import type { TableThing } from './objects.ts';
import type { Id, Ms, PinKind, PuckId, Value, ValueKind } from './values.ts';

export const FORMAT = 1;

/** A pin of a part. Only name and kind must be there; the rest makes a building block that explains itself. Limits and `choices` are for the hand in the inspector: a wire may bring more. */
export interface Pin {
  name: string; kind: PinKind;
  /** An input: what it is while nothing arrives. Of the kind of the pin. Never a file: content stays outside. */
  value?: Value;
  min?: number; max?: number; unit?: string;
  /** For a text: the only ones to choose from. */
  choices?: string[];
  /** One sentence, shown beside it. */
  about?: string;
  /** Not on the node while nothing is wired to it: only in *Details*, under *More*. */
  more?: true;
  /** On the edge of a frame (`region`). `split`: a list is cut up, one item for each run. `carry`: on both edges, what a round gives goes into the next one. Absent: the same for all runs, and going out a list of what they gave. */
  edge?: 'split' | 'carry';
  /** Pins of one side with the same word here are one line on the node, and their wires one cable (cables.ts). Only for the eye: nothing that runs reads it. */
  group?: string;
}
const LISTED: readonly PinKind[] = ['number', 'colour', 'point', 'text', 'switch', 'transform'];
/** The pins of a block carry one value or a list of them, so copies go in and out: nothing to choose, nothing in the file. A puck UI gives one value for each puck, so its outputs do not. */
export const partPins = (use: string, side: 'in' | 'out', pins: readonly Pin[]): PinSpec[] => pins.map(p => ({ name: p.name, kind: p.kind, ...(p.value !== undefined && { value: p.value }), ...(p.min !== undefined && { min: p.min }), ...(p.max !== undefined && { max: p.max }), ...(p.unit !== undefined && { unit: p.unit }), ...(p.choices && { choices: p.choices }), ...(p.about !== undefined && { about: p.about }), ...(p.more && { optional: true as const }), ...(p.group !== undefined && !p.edge && { group: p.group }), ...(LISTED.includes(p.kind) && (side === 'in' || use.startsWith('block:')) && { also: ['list'] }) }));

/** An input switch of a block with this name is its own: while it is off, nothing in the block is worked out. Time stands still in there, and its outputs stay what they were. */
export const AWAKE = 'Awake';
/** A block or a puck UI: a graph with an edge. One file each, so two people rarely touch the same file. */
export interface Part {
  format: number;
  id: Id;
  name: string;
  /** Shown as the outputs of the node *In*, inside. Content (films, texts) always comes in here: never inside a block. */
  inputs: Pin[];
  /** Shown as the inputs of the node *Out*, inside. The event pin `finished` ends a block. */
  outputs: Pin[];
  graph: Graph;
  /** What it says about itself, for a library. */
  sheet?: Sheet;
  /** Taken from a library. */
  from?: Origin;
  /** Its inside runs many times: ForEach or Repeat. Exactly one node shows it, and its file says format 2. */
  region?: Region;
}

export interface Graph { nodes: Record<Id, GraphNode>; wires: Wire[] }

/**
 * `use` says what a node is:
 *   artlux/lfo@1   a node of the library, with its version
 *   block:<part>   a block; the same part may be used by several nodes, each with other content. With `region` in the part: a frame, on the canvas with its inside
 *   puck:<part>    a puck UI
 *   automata       states and arrows, in `machine`
 *   in | out       the edge of a part
 */
export interface GraphNode {
  use: string;
  name?: string;
  at: [number, number];
  /** For a `puck:` node: which puck has this UI. Absent: every puck. */
  puck?: PuckId;
  /** For a `puck:` node: a block of the same graph. The puck has this UI only while that block plays, and then it goes before the others. So a puck means something else in each scene. Absent: always. */
  during?: Id;
  /** For a `puck:` node, instead of `during`: the puck has this UI only while one of these states is active. It goes before those that come with a block. */
  states?: StateRef[];
  /** Chosen once by the author. Changing one starts the node again, unless its NodeDef is `live`. */
  set?: Record<string, Value>;
  /** What an input is when no wire arrives: a value, or a channel. */
  in?: Record<string, InputValue>;
  machine?: Machine;
}
export type InputValue = { value: Value } | { channel: Id; /** For a channel of a puck, read outside a puck. */ puck?: PuckId } | { /** Of a switch: on while one of these states is active. */ states: StateRef[] };
/** One state of an Automata, from anywhere in the project: `inside` are the states to go through. Of a part that runs several times one active state is enough; without `graph` only the own run counts. */
export interface StateRef { /** 'root', 'block:<part>' or 'puck:<part>'. Absent: the graph in which the node itself stands, so that a copied or renamed part asks its own states. */ graph?: string; node: Id; inside?: Id[]; state: Id }
/** At most, on one input or one puck UI. */
export const MAX_STATE_REFS = 40;

/** Order in the file never changes a result. A value input takes one wire; an event input, and one with `many`, takes any number. */
export interface Wire { from: PinRef; to: PinRef }
export type PinRef = [node: Id, pin: string];
/**
 * What arrives on one input, in the ONE order that counts for a `many` input: by the place of the source on the canvas, from top to bottom,
 * then from left to right (as the things in a *Group*), then by id; two outputs of one node in the order of its pins. `outs`: their names.
 */
export function wiresInto(graph: Graph, to: PinRef, outs: (node: Id) => readonly string[]): PinRef[] {
  const from = new Map(graph.wires.filter(w => w.to[0] === to[0] && w.to[1] === to[1]).map(w => [JSON.stringify(w.from), w.from]));      // the same wire twice is one
  const at = (id: Id) => (Object.hasOwn(graph.nodes, id) ? graph.nodes[id]!.at : [0, 0]), cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return [...from.values()].sort(([a, p], [b, q]) => { const x = at(a), y = at(b); return x[1]! - y[1]! || x[0]! - y[0]! || cmp(a, b) || outs(a).indexOf(p) - outs(a).indexOf(q) || cmp(p, q); });
}

/** The logic. All of it: no event wire goes from a block to a block (parts.md §2). */
export interface Machine {
  first: Id;
  states: Record<Id, State>;
  /** THE ONE ORDER THAT COUNTS: of several arrows that could leave, the first in this list wins. The canvas shows it. */
  arrows: Arrow[];
}
export interface State {
  name: string;
  at: [number, number];
  /** Reaching it finishes this machine. */
  end?: true;
  /** A node `block:…` standing in the same graph as the automata. Entering starts a NEW run of it, leaving stops that run. */
  play?: Id;
  /** Its own states. They start on entering and are cleared on leaving. */
  inside?: Machine;
  /** Channels written on entering, in this order. The only way logic writes a channel. */
  sets?: ChannelSet[];
}
export type ChannelSet = { channel: Id; to: Value } | { channel: Id; add: number };

export interface Arrow { id: Id; from: Id; to: Id; when: When; if?: Cond;
  /** How long the outputs of the Automata pass from the old state to the new one. Absent or 0: a cut. The canvas and Claude write NEW_FADE on a new arrow (owner: a tap fades at once). */
  fade?: Ms }
export const NEW_FADE: Ms = 500;
export type When =
  /** An event that arrives on the input of that name. Never remembered: heard now, or lost and logged. */
  | { word: string }
  /** Since the state was entered. More than 0. Stays ready if `if` is false at that moment. */
  | { after: Ms }
  /** The played block fired `finished`. Stays ready, like `after`. */
  | { block: 'finished' }
  /** The states inside reached an `end`. Stays ready. */
  | { states: 'finished' }
  /** The condition BECOMES true. Already true on entering does not count, unless `already`. Never has an `if`. */
  | { value: Cond; already?: true };

export type Cond = { all: CondLine[] } | { any: CondLine[] };
export interface CondLine {
  channel: Id;
  op: 'is' | 'not' | 'above' | 'below';
  value: Value;
  /** For a channel that belongs to a puck. Default `this` around a puck, `any` elsewhere. */
  who?: 'this' | 'other' | 'any' | 'every';
}

export interface Channel {
  /** A path, shown: `light/hour`. Unique. */
  name: string;
  kind: ValueKind;
  start: Value;
  min?: number;
  max?: number;
  unit?: string;
  choices?: string[];
  /** `puck`: one value for each puck. */
  of: 'table' | 'puck';
  /** `logic`: only a state may write it. */
  write: 'all' | 'logic';
  /** Not put back to `start` at a new visit. */
  keep?: true;
}

/**
 * How a projector lays a screen on the real thing. The fields, their names and their meaning are those of `ProjectorOutput` in shared/protocol.ts, so ArtLux Show
 * and Interactive put the same picture on the same place, and the engine draws both alike.
 * UNITS: every place is [x, y] from 0 to 1 over the projector's whole picture, from its top left, as in Show. So another monitor or another size changes nothing.
 * Which monitor it is belongs to this PC and is not here.
 */
export interface Mapping {
  cornerPin: { tl: [number, number]; tr: [number, number]; br: [number, number]; bl: [number, number] };
  /** A curved surface: 4 × 4 points, row by row from the top. It takes the place of the corners. */
  warp?: { points: [number, number][] } | null;
  /** Where another projector goes on: how far each edge of the PICTURE fades, as a part of it. `gamma` is the projector's own, so that two fades add up to full light. */
  softEdge?: { left: number; right: number; top: number; bottom: number; gamma: number };
  /** 1: as it comes. */
  gamma?: number;
  /** Red, green, blue. */
  colorGain?: [number, number, number];
  /** Light added where the picture fades, so that its black is as grey as where two projectors meet. */
  blackLift?: [number, number, number];
  projMask?: Mask;
}
/** Shapes in places of the PICTURE itself, so they follow its bend. Black inside them, as in Show; `keep`: only inside them there is light. Fewer than 3 points: no shape yet. At most 32 shapes of 256 points; a point inside a shape is counted even-odd.
 *  A slice of any shape is a `part` with `keep` and one shape that touches all four sides of it. */
export interface Mask { polys: [number, number][][]; keep?: true }
/** One object that a projector lights: its own picture, its own shape. `name` is also the name of its input on the Screen node, unless `input` says another one. */
export interface Piece extends Pick<Mapping, 'cornerPin' | 'warp' | 'softEdge' | 'projMask'> { name: string; /** The eye is shut: no light, and its film stays ready. */ hidden?: true;
  /** A slice: the input of *Screen* whose picture it reads. Absent: the input that has its own name. Several slices of one picture name the same one, so it needs one wire and is made once. */ input?: string;
  /** The part of that picture it takes: x, y, width, height, 0 to 1 from the top left. Absent: all of it. Soft edge and mask count inside this part. */ part?: [number, number, number, number] }
/** A calibration file of the project, `assets/….mpcdi`, and which projector of it: one file may hold several. */
export interface Line { file: string; region: string }
export type SendBy = 'ndi' | 'spout';
/** Where the room is described. The device part comes from a Show venue or the simple room (room.md). */
export type Output =
  | { kind: 'table'; name: string; widthMm: number; heightMm: number }
  | { kind: 'screen'; name: string; width: number; height: number; /** Absent: it fills its monitor, straight. */ mapping?: Mapping;
      /** Its shape comes from a calibration file, that lies in the project. `true`: an older project, whose file is known only to the PC where it was chosen; the next save there brings it in. */ calibrated?: Line | true;
    /** Several objects, from back to front. Then only gamma, gain and lift of `mapping` count. Never empty; ONE visible object is written without this, in `mapping` alone, unless it is a slice (`input` or `part`). */ pieces?: Piece[];
    /** How many pixels the pictures have before they are cut: a wide picture, of which each slice takes a part, stays sharp. Absent: as many as the screen itself. */ picture?: { width: number; height: number };
    /** Its picture also goes to the network as NDI, where everybody can see it: only while its window is open and *Send to the room* is on. */ ndi?: true }
  /** A picture for other programs: over the network (NDI), or to those on this PC (Spout, only on Windows). It has no window. Only while *Send to the room* is on. */
  | { kind: 'sender'; name: string; by: SendBy; width: number; height: number }
  | { kind: 'strip'; name: string; count: number; host: string; universe: number; channel: number; order: 'rgb' | 'rbg' | 'grb' | 'gbr' | 'brg' | 'bgr'; protocol: 'artnet' | 'sacn' }
  /** A lamp that DMX drives (light.ts), or a row of equal ones, one after the other. `step`: channels from one to the next, when it is not the size of the mode. `enttec`: a box on USB;
   *  then `host` is only its name here: which port that is belongs to this PC, as a monitor does. */
  | { kind: 'light'; name: string; profile: LightProfile; mode: string; count?: number; step?: number; host: string; universe: number; channel: number; protocol: 'artnet' | 'sacn' | 'enttec' };
export interface Room { format: number; outputs: Record<Id, Output>; /** Boards and programs it speaks with (talk.ts). Absent: none, and the file is that of an older version. */ devices?: Record<Id, RoomDevice>; /** Things that may stand on its table and are no pucks (objects.ts). Absent: none, as before. */ objects?: Record<Id, TableThing>; /** Where the floors that sensors see lie in the pictures (area.ts). Absent: none, as before. */ areas?: Record<Id, RoomArea>; /** The saved mapping that was put on it last. `on`: which of its screens lies on which screen here. Only a sign: whether it still lies there is looked at (`mappingNow`). */ mapped?: { id: Id; on: Record<Id, Id> } }
type ScreenOut = Extract<Output, { kind: 'screen' }>;
/** How one screen lies on the real thing. Not its monitor, not what it shows. */
export type SavedScreen = Pick<ScreenOut, 'name' | 'width' | 'height' | 'mapping' | 'pieces' | 'picture' | 'calibrated'>;
/** A mapping that was kept by name, such as one for each place the piece goes to. By the id that a screen had when it was saved; on another room its name counts. */
export interface SavedMapping { format: number; id: Id; name: string; /** When it was saved, as `2026-12-25T10:00:00.000Z`. */ at: string; screens: Record<Id, SavedScreen>; /** The areas that lie on these screens. Absent: none, and the file is as before. */ areas?: Record<Id, RoomArea> }
/** Letters without their accents and all small, and each number by itself. No sorter of the PC: the order must be the same everywhere. */
const counted = (s: string): string[] => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/\d+|\D+/g) ?? [];
/** As one counts: Screen 2 before Screen 10. */
export function nameOrder(a: string, b: string): number {
  const x = counted(a), y = counted(b);
  for (let i = 0; i < Math.min(x.length, y.length); i++) { const p = x[i]!, q = y[i]!, d = /^\d/.test(p) && /^\d/.test(q) ? Number(p) - Number(q) : 0; if (d) return d; if (p !== q && !(/^\d/.test(p) && /^\d/.test(q))) return p < q ? -1 : 1; }
  return x.length - y.length || (a < b ? -1 : a > b ? 1 : 0);
}
/** The Outputs in the order in which they are listed: by name. */
export const outputOrder = (outputs: Room['outputs']): Id[] => Object.keys(outputs).sort((a, b) => nameOrder(outputs[a]!.name, outputs[b]!.name) || nameOrder(a, b));

/** What the others see in their list of senders, by output. Two of one name cannot both send, so the second one is counted. Spout knows only plain letters: `É` would be something else in each program. */
export const ndiNames = (outputs: Room['outputs']): Record<Id, string> => sentNames(outputs, 'ndi');
export function sentNames(outputs: Room['outputs'], by: SendBy): Record<Id, string> {
  const taken = new Set<string>(), names: Record<Id, string> = {};
  for (const id of outputOrder(outputs)) { const o = outputs[id]!; if (!(o.kind === 'sender' ? o.by === by : o.kind === 'screen' && o.ndi && by === 'ndi')) continue; const plain = (by === 'spout' ? o.name.normalize('NFD').replace(/[^\x20-\x7e]/g, '') : o.name).trim().slice(0, 150), name = `ArtLux Interactive - ${plain || id}`; let k = name; for (let n = 2; taken.has(k); n++) k = `${name} ${n}`; taken.add(k); names[id] = k; }
  return names;
}
/** So large is what a sender sends at most, each way. Each picture goes through the memory. */
export const MOST_SENT = 4096;
/** The size that is sent: that of the screen, inside 1920 x 1080 (an upright one inside 1080 x 1920). Never made larger. */
export function ndiSize(o: { width: number; height: number }): { width: number; height: number } {
  const [w, h] = o.width >= o.height ? [1920, 1080] : [1080, 1920], by = Math.min(1, w / o.width, h / o.height), even = (n: number) => Math.max(2, Math.round(n * by / 2) * 2);
  return { width: even(o.width), height: even(o.height) };
}

/** The whole project in memory. On disk: project.json, channels.json, room.json, blocks/<id>.json, pucks/<id>.json, mappings/<id>.json. */
export interface Project {
  format: number;
  name: string;
  root: Graph;
  blocks: Record<Id, Part>;
  pucks: Record<Id, Part>;
  channels: Record<Id, Channel>;
  room: Room;
  /** Absent: none was ever saved, and the files are those of an older version. */
  mappings?: Record<Id, SavedMapping>;
  /** Files in `mappings/` that cannot be read, by id: they stay as they are, and are never in the way of the project. */
  mappingsUnread?: Record<string, { text: string; why: string }>;
}
