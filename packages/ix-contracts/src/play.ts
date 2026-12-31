// One visit that runs: what the app gives for each frame, and what it gets back.
import type { Id, Ms, PuckId, RunId, Value } from './values.ts';
import type { LogLine, Visit } from './visit.ts';
import type { FrameResult, Problem, Snapshot, Films, ShowFacts, ShowWish, WallClock } from './nodes.ts';
import type { PuckPose, ScreenFinger, TableEvent, TouchFrame } from './table.ts';
import type { RoomFrame } from './room.ts';
import type { AvFacts } from './av.ts';
import type { Said, TalkFacts } from './talk.ts';
import type { ObjectPose } from './objects.ts';
import type { NumberedPeople, PeopleFacts } from './people.ts';
import type { KeyFacts } from './keys.ts';
import type { PhoneFacts, PhoneShown } from './phone.ts';
import type { Folders } from './picture-folder.ts';
import type { Tables } from './table-file.ts';

/** What hands did on the pages around the pucks and on the 3D scene, already resolved by the app: which button, which channel. */
export type Hand =
  | { t: Ms; kind: 'press'; run: number; node: Id; pin: string; data?: Value }
  /** A visitor: refused on a channel locked for the logic. */
  | { t: Ms; kind: 'turn'; channel: Id; value: Value; puck?: PuckId }
  /** A finger came down on a button, on the page of a puck, or where the hand on a puck rests: no gesture may use it. */
  | { t: Ms; kind: 'taken'; finger: number }
  | { t: Ms; kind: 'newVisit' }
  /** `go` and `set` are the AUTHOR on the canvas, trying a state or a value: also on a channel locked for the logic. */
  /** The author in the editor of a *Timeline*: puts its head at `at`, and it stands or plays from there. It fires no mark and no Finished on the way. A visitor never does this. */
  | { t: Ms; kind: 'head'; run: number; node: Id; at: Ms; playing: boolean }
  /** Code of a scene gave these outputs (`out('Height', 3)`), only those that changed. The pins of the node, never a channel. They hold until it says otherwise or its run ends. */
  | { t: Ms; kind: 'gave'; run: number; node: Id; values: Record<string, Value> }
  | { t: Ms; kind: 'go'; machine: string; state: Id }
  | { t: Ms; kind: 'set'; channel: Id; value: Value; puck?: PuckId };

export interface PlayIn { t: Ms; touch: TouchFrame['points']; hands: Hand[]; /** Fingers on the screens now, and those that a hand has lifted there since the last image. Who is gone without a word was taken back. */ screens?: { points: ScreenFinger[]; ups: number[] }; /** What the clock on the wall says at `t`, for *LocalTime*. Whoever records a visit records it too. Absent: noon on a Monday, and LocalTime says that nobody told it. `startPlay` takes it too: its first image must not show another hour than the second. */ clock?: WallClock; /** From the content library (`ContentItem.ms`), in every image, also the first one of `startPlay`. Whoever records a visit records it too. The same object as long as nothing changes. */ films?: Films; /** The sheets of the project, for *TableFile*. They belong to the piece, as its nodes do: a visit that is played again has those of today. The same object as long as nothing changes. */ tables?: Tables; /** The images of each folder, for *PictureFolder*. */ folders?: Folders; /** Of the show that plays this project, for *Show*. Absent, as while one edits: the node only says what it would do. */ show?: ShowFacts; /** What is known of sounds, cameras and microphones. A visit that is played again gets none of its cameras and microphones back: nothing of them is kept. */ av?: AvFacts; /** What the devices of the room said since the last image. Whoever records a visit records it too: then it can be played again without them. */ talk?: TalkFacts; /** The things on the table that are no pucks, in every image, for *TableObject*. Whoever records a visit records it too. The same list as long as nothing changes. Absent: none stands there. */ objects?: readonly ObjectPose[]; /** The people on the floor, for *People*. The `id` says only who is the same: the visit gives them its own numbers. Whoever records a visit records it too. The same object as long as nothing changes. Empty: this room has no sensor, and the node says so. Absent: nobody can tell, as when a piece is only tried. */ people?: PeopleFacts; /** The live senders that give pictures now, for *Running* of NDIReceiver and SpoutReceiver (`NodeCtx.feeds`). Whoever records a visit records it too. The same list as long as nothing changes. Absent: nobody can tell, as when a piece is only tried. */ feeds?: readonly string[]; /** Keys, buttons and codes, for *KeyIn*, in every image: what changed since the last one and what is down. Only what the project asks for (`keysAsked`). Whoever records a visit records it too. Absent: nothing is down. */ keys?: KeyFacts; /** The phones of the visitors, for *Phone*, in every image: who is here and what was tapped since the last one. Whoever records a visit records `keptPhones` of it, never the address. Absent: none can come. */ phones?: PhoneFacts }
export interface PlayOut {
  /** The values of every node this frame, as computed; the canvas shows them, the scene host and the pages read them. */
  values: FrameResult['values'];
  /** The visit these values were computed with: `play` may already be one step further. A page whose puck has no pose is not shown. */
  visit: Visit;
  room: RoomFrame;
  /** After a restart, one that the table has not seen yet is `lost`, where it was. */
  pucks: PuckPose[];
  /** Lies there too, but two others play: it has no UI and gives no event until one of them is lifted. Absent: none. */
  waiting?: PuckPose[];
  /** People on the floor, with the numbers that the nodes see. As `PlayIn.people`. */
  people?: NumberedPeople;
  /** Fingers for whoever hosts pages and scenes: they say what was touched, and answer with a Hand in the next frame. */
  touches: TableEvent[];
  /** Events that came out of nodes and hands in this frame, for the canvas to show. */
  fired: { t: Ms; run: RunId; node: Id; pin: string }[];
  log: LogLine[];
  /** What a node *Show* asks for in this image, only while `PlayIn.show` is given. Absent: nothing. The last one counts. */
  show?: ShowWish[];
  /** Messages for the devices of the room, in their order. Absent: none. Whoever plays it sends them, or does not. */
  said?: Said[];
  /** The page for the phones, as `FrameResult.phone`. Whoever plays it shows it on them. */
  phone?: PhoneShown | null;
  problems: Problem[];
}
/** The table's state is not in it: after a crash the hands are looked at afresh. */
export type PlaySave = Snapshot;
