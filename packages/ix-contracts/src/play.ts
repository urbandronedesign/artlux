// One visit that runs: what the app gives for each frame, and what it gets back.
import type { Id, Ms, PuckId, RunId, Value } from './values.ts';
import type { LogLine, Visit } from './visit.ts';
import type { FrameResult, Problem, Snapshot } from './nodes.ts';
import type { PuckPose, TableEvent, TouchFrame } from './table.ts';
import type { RoomFrame } from './room.ts';

/** What hands did on the pages around the pucks and on the 3D scene, already resolved by the app: which button, which channel. */
export type Hand =
  | { t: Ms; kind: 'press'; run: number; node: Id; pin: string; data?: Value }
  /** A visitor: refused on a channel locked for the logic. */
  | { t: Ms; kind: 'turn'; channel: Id; value: Value; puck?: PuckId }
  | { t: Ms; kind: 'newVisit' }
  /** `go` and `set` are the AUTHOR on the canvas, trying a state or a value: also on a channel locked for the logic. */
  | { t: Ms; kind: 'go'; machine: string; state: Id }
  | { t: Ms; kind: 'set'; channel: Id; value: Value; puck?: PuckId };

export interface PlayIn { t: Ms; touch: TouchFrame['points']; hands: Hand[] }
export interface PlayOut {
  /** The values of every node this frame, as computed; the canvas shows them, the scene host and the pages read them. */
  values: FrameResult['values'];
  /** The visit these values were computed with: `play` may already be one step further. A page whose puck has no pose is not shown. */
  visit: Visit;
  room: RoomFrame;
  /** After a restart, one that the table has not seen yet is `lost`, where it was. */
  pucks: PuckPose[];
  /** Fingers for whoever hosts pages and scenes: they say what was touched, and answer with a Hand in the next frame. */
  touches: TableEvent[];
  /** Events that came out of nodes and hands in this frame, for the canvas to show. */
  fired: { t: Ms; run: RunId; node: Id; pin: string }[];
  log: LogLine[];
  problems: Problem[];
}
/** The table's state is not in it: after a crash the hands are looked at afresh. */
export type PlaySave = Snapshot;
