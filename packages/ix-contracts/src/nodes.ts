// A node of the library, and the evaluation of a graph for one frame.
import type { Id, Ms, PuckId, RunId, Value } from './values.ts';
import type { PinKind } from './values.ts';
import type { AvFacts } from './av.ts';
import type { Said, TalkFacts } from './talk.ts';
import type { ObjectPose, TableThing } from './objects.ts';
import type { NumberedPeople } from './people.ts';
import type { KeyFacts } from './keys.ts';
import type { PhoneFacts, PhoneShown } from './phone.ts';
import type { Folders } from './picture-folder.ts';
import type { Tables } from './table-file.ts';
import type { Project } from './document.ts';
import type { ScreenFinger, TouchFrame, PuckPose } from './table.ts';
import type { Input, Order, Visit } from './visit.ts';

export interface PinSpec {
  name: string;
  kind: PinKind;
  /** The value when nothing arrives. Every input works unconnected (node-standard.md, rule 8). */
  value?: Value;
  /** Also takes a list of these, and several wires: all they give, lists laid flat, as one list in the order of `wiresInto`. One wire arrives as it is, not as a list: who reads it looks at both. */
  many?: true;
  /** Also takes these kinds, as they are: who reads it looks which one came. */
  also?: PinKind[];
  /** Seldom wired (an optional pin of vvvv): the node on the canvas shows it only when a wire arrives, or while one that fits is dragged. The inspector always has it. */
  optional?: true;
  /** A text of several lines: the inspector gives it room. */
  lines?: true;
  min?: number;
  max?: number;
  unit?: string;
  choices?: string[];
  /** One sentence of the author of a part. */
  about?: string;
  /** One line on the node with the others of this name: see `Pin.group`. */
  group?: string;
  /** A setting: what a NEW node gets, written into it by whoever adds one (`freshSet`). `value` stays what counts where nothing is written, so an old project stays as it was. */
  fresh?: Value;
}

export interface Pins { in: PinSpec[]; out: PinSpec[]; set?: PinSpec[] }
/** The pins of a library node with these settings; null when the library does not have it. */
export type PinsOf = (use: string, set: Record<string, Value>) => Pins | null;

/** Named as in vvvv: `LFO`, category `Animation`; pins like `Time Of Day`. The plain words are tags. */
export interface NodeDef<M = unknown> {
  use: string;
  name: string;
  category: string;
  about: string;
  tags: string[];
  in: PinSpec[];
  out: PinSpec[];
  set?: PinSpec[];
  /** For a node whose pins depend on its settings. */
  pins?: (set: Record<string, Value>) => Pins;
  /** Its settings may change while it runs: it keeps its memory. Otherwise a changed setting starts the node again. */
  live?: true;
  /** What this copy remembers. Made again when the run starts. Plain JSON. */
  create?: (ctx: NodeCtx) => M;
  /** Never throws on a legal input. Never keeps or changes what it receives. */
  update: (ctx: NodeCtx, input: Record<string, Value>, memory: M) => NodeOut<M>;
}
export interface NodeOut<M> { out: Record<string, Value>; memory?: M; /** `t` when it really happened, never later than now. It may be before the last frame, because orders arrive one frame late: whoever gives it to the step then counts it as now. Absent: now. */ fire?: { pin: string; t?: Ms; data?: Value }[]; write?: { channel: Id; value: Value; /** It goes on by itself: whoever else writes there in this image wins. */ yields?: true }[]; /** What the author must know, while the node goes on all the same. Said on the node for as long as it is given. */ problem?: string; /** `problem` is nothing to repair. */ quiet?: true; /** Only of the node *Show*. */ show?: ShowWish; /** Only of a sender: one message to a device. */ said?: Said; /** Only of the node *Phone*: what it wants the phones to show, null while it is off. */ phone?: PhoneShown | null }

export interface NodeCtx {
  /** The visit clock now, and since the last frame (in the first frame of a run: since the run started). Movement uses `dt`, so the frame rate changes nothing. */
  t: Ms;
  dt: Ms;
  /** When this run started. */
  since: Ms;
  run: RunId;
  node: Id;
  set: Record<string, Value>;
  /** What arrived on the event inputs since the last frame, oldest first, at its exact time. */
  events: { pin: string; t: Ms; data?: Value }[];
  /** The author moved the head of this *Timeline* since the last frame: the last word counts. */
  head?: { at: Ms; playing: boolean };
  /** What the code of this scene gave since the last frame: by pin, the last word counts. */
  gave?: Record<string, Value>;
  /** Does a wire arrive on this input? A node that waits for an event nobody can send would never do anything. */
  wired: (pin: string) => boolean;
  /** Does a wire leave from this output? An event of each round is not sent to nobody. */
  leads: (pin: string) => boolean;
  /** What feeds this input: a wire, a channel that it follows, or a value that somebody wrote. Undefined: its start value. */
  given: (pin: string) => 'wire' | 'channel' | 'value' | undefined;
  /** The puck this run is around, if any. */
  puck?: PuckId;
  /** The page this puck showed in the last frame. Undefined: none, or no puck. For what turns with the puck: only what one sees may react. */
  readonly page: string | undefined;
  /** The page of this puck UI that a name means (pages.ts). Undefined: it has none of that name. */
  pageNamed: (name: string) => string | undefined;
  /** Read only. To write, return `write`. */
  channel: (id: Id, puck?: PuckId) => Value;
  /** Those the author gave this channel. `locked`: only the logic may write it. `puck`: each puck has its own value. */
  limits: (id: Id) => { min?: number; max?: number; locked?: true; puck?: true };
  pucks: PuckPose[];
  /** Fingers only, never the feet of a puck. */
  touches: (TouchFrame['points'][number] & { /** Told late, for it could have been a foot: it came down then. */ since?: Ms })[];
  /** Fingers on the screens, in units of the picture there. Their numbers are none of `touches`, and `ups` tells of them too. */
  screens?: readonly ScreenFinger[];
  /** Fingers that a button, a page of a puck or the hand on a puck has: they do nothing else. */
  taken?: readonly number[];
  /** The glass of the table, in mm. */
  table?: { width: number; height: number };
  /** What the table said since the last frame, which `pucks` and `touches` alone cannot tell; see `FrameIn`. */
  ups: number[];
  placed: PuckId[];
  /** Pucks that lie there and do not play, for two others do. Absent: none. */
  waiting?: readonly PuckPose[] | undefined;
  /** Pucks that were just lifted, while their puck UI still waits for them. Absent: none. */
  away?: readonly PuckId[] | undefined;
  resumed: boolean;
  /** The clock on the wall, if the caller has said it. */
  clock?: WallClock;
  films?: Films;
  tables?: Tables;
  /** The images of each folder, for *PictureFolder*. */
  folders?: Folders;
  show?: ShowFacts;
  av?: AvFacts;
  talk?: TalkFacts;
  /** Things on the table that are no pucks, and how large each one of the room is. Absent: none. */
  objects?: readonly ObjectPose[];
  things?: Readonly<Record<Id, TableThing>>;
  /** People on the floors of the room, by area. Empty: this room has no sensor. Absent: nobody can tell. */
  people?: NumberedPeople;
  /** Keys, buttons and codes of this image, by source. Absent: nothing is down. */
  keys?: KeyFacts;
  /** The phones of this image. Absent: none can come. */
  phones?: PhoneFacts;
  /** The `key` of the *Phone* whose page the phones showed after the last image. Absent: none. */
  phone?: string;
  /** The live senders that give pictures now, as `ndi/<name>` or `spout/<name>`. Absent: nobody can tell, and each chosen one counts. */
  feeds?: readonly string[];
  /** From a seed: same visit, same numbers. */
  random: () => number;
}

export type Registry = Record<string, NodeDef<any>>;

export interface FrameState { t: Ms; memory: Record<string, unknown>; last: Record<string, Record<string, Value>>; /** How many random numbers each node has drawn. */ draws: Record<string, number>; /** The *Phone* whose page the phones show (`PhoneShown.key`). Absent: none. */ phone?: string; /** The number of the next run of a ForEach or Repeat (`isLane` in ix-graph): never used twice. Absent: there was none. */ lanes?: number }
/** The time of day where the piece stands. `ms`: since midnight, by the clock on the wall. `day`: 1 is Monday, 7 is Sunday. `date`: as `2026-12-31`; a visit that was kept before the clock knew it has none. */
export interface WallClock { ms: Ms; day: number; date?: string }
/** How long the films of the project are, by file in SMALL letters: for Windows `Sea.mp4` and `sea.mp4` are one. One that nobody knows yet is missing. */
export type Films = Readonly<Record<string, Ms>>;
/** The show that this project is a row of (plans/artlux-interactive/show-control.md), as far as the node *Show* tells it. Time and list are those of the player. */
export interface ShowFacts {
  /** Of the project that plays, as the list names it. */ name: string; /** Its place in the list, from 1. */ row: number;
  /** Until it gives way. It stands still while the show is paused. Null: this row has no time. */ left: Ms | null;
  playing: boolean;
  /** The change is over: its own pictures are there. *Started* fires when this becomes true, so the first image of a project that has just come must say false. */ there: boolean;
  /** Of all rows that are not left out, in their order: *Go To* means one of these. */ names: readonly string[];
}
/** What the project asks of its show. Only the player decides. */
export type ShowWish = { do: 'next' } | { do: 'back' } | { do: 'go'; /** As in `ShowFacts.names`. */ to: string };
export interface FrameIn {
  t: Ms; orders: Order[]; pucks: PuckPose[]; touches: NodeCtx['touches']; screens?: ScreenFinger[]; taken?: number[];
  /** Ids of the fingers that a hand lifted since the last frame. One that is gone from `touches` and not here was taken back: it was the foot of a puck, or the app stopped. */
  ups?: number[];
  /** Pucks put down since the last frame. One that was here already was lifted and put down between two frames. */
  placed?: PuckId[];
  /** Pucks that lie on the table while enough others play. They are in no other list. Absent: none. */
  waiting?: PuckPose[];
  /** Lifted a moment ago: their runs go on, and show no page. */
  away?: PuckId[];
  /** Just after a restart: the table is finding again what lies on it. A finger that appears or goes now did nothing. */
  resumed?: boolean;
  /** Given by the caller, never read by a node: so a visit that is played again is the same. Absent: noon on a Monday, and LocalTime says that nobody told it. */
  clock?: WallClock;
  /** Given by the caller as well, for *FilmInfo*. */
  films?: Films;
  /** Given by the caller as well, for *TableFile*. Absent: nobody has read them yet. */
  tables?: Tables;
  /** The images of each folder, for *PictureFolder*. */
  folders?: Folders;
  /** Given by the caller as well: sounds, cameras and microphones. */
  av?: AvFacts;
  /** Given by the caller as well: what the devices of the room said since the last image. */
  talk?: TalkFacts;
  /** Given by the caller as well: the things on the table that are no pucks. */
  objects?: readonly ObjectPose[];
  /** Given by the caller as well, already with their numbers: see `NodeCtx.people`. */
  people?: NumberedPeople;
  /** Given by the caller as well, for *KeyIn* and *Idle*. */
  keys?: KeyFacts;
  /** Given by the caller as well, for *Phone* and *Idle*. */
  phones?: PhoneFacts;
  /** Given by the caller as well: see `NodeCtx.feeds`. */
  feeds?: readonly string[];
  /** Given by the caller as well, for *Show*. Absent: no show plays. */
  show?: ShowFacts;
  /** Events that a hand made at a node in a run of a ForEach or Repeat: they come OUT there. The step knows no such run, so they are followed here. */
  pressed?: { run: RunId; node: Id; pin: string; t: Ms; data?: Value }[];
}
export interface FrameResult {
  state: FrameState;
  /** Outputs of every node, by `<run>/<node>`. For `out` nodes and room nodes: their inputs. */
  values: Record<string, Record<string, Value>>;
  /** To give to the step. */
  inputs: Input[];
  problems: Problem[];
  /** Absent: nothing was asked. The last one counts. */
  show?: ShowWish[];
  /** Messages to the devices of the room. Absent: none. */
  said?: Said[];
  /** What the phones shall show: of the first *Phone* that is on. Null: none is on, they show "Look at the wall". Absent: there is no *Phone*. */
  phone?: PhoneShown | null;
}
/** Pure as well. What a different frame rate may change, and what it may not, is in build.md §5. */
export type EvaluateFrame = (project: Project, registry: Registry, visit: Visit, state: FrameState, frame: FrameIn, probe?: Probe) => FrameResult;
/** Times the nodes, only while somebody asks (ix-graph/src/probe.ts). `enter` before a node is worked out, `leave` after it, with its key; they nest.
 *  `again`: the node was counted in this image already. It changes nothing in what is worked out, so it is not part of `FrameIn`. */
export interface Probe { enter(): void; leave(key: string, again?: boolean): void }

/** Everything to save so a visit goes on the same after a crash. Plain JSON. */
export interface Snapshot { format: number; visit: Visit; frame: FrameState; orders: Order[]; /** Where the pucks were, for the moment until the table sees them again. An older save has none. */ pucks?: PuckPose[]; /** The next number for a person, once somebody was there: none may come twice in a visit. */ people?: number; /** The same for phones. */ phones?: number }

/** Said to the author, on the thing that has the problem. */
export interface Problem { level: 'error' | 'warning'; text: string; /** Nothing to repair: said on the node, and left out of *To look at*. */ quiet?: true; part?: string; node?: Id; state?: Id; arrow?: Id; channel?: Id; output?: Id; /** Of the room. */ device?: Id; /** In a ForEach or Repeat: in how many of its runs, the `Index` of the first one, and its number. */ runs?: { many: number; first: number; run: RunId } }
