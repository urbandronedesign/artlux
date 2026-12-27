// The touch table: points in, pucks and fingers out.
import type { Ms, Point, PuckId } from './values.ts';

/**
 * Every point the table reports now, in mm. `id` stays the same while the finger or foot stays down.
 * The host sends a frame on every tick, even when nothing moved: the short waits (foot or finger? lost or lifted?) run on `t`.
 */
export interface TouchFrame { t: Ms; points: (Point & { id: number })[] }

/** A finger on a touch screen, or on a projection with a touch frame, in units of the picture there: from its middle, 1000 are its height. */
export interface ScreenFinger extends Point { id: number; /** Of the room. */ output: string; /** On a screen with several objects or slices: the input of its node *Screen* whose picture it lies on. */ input?: string }

/** Three feet make a triangle, and each puck has a different one. A mirrored triangle is another puck. */
export interface PuckShape { puck: PuckId; /** The three feet in mm, seen from above with the front of the puck to the top: x right, y down, 0,0 = the middle of the disc. Their places say which way round the triangle goes, where the middle is and where the front is; three lengths cannot. */ feet: [Point, Point, Point]; tolerance: number }
export interface TableSettings { pucks: PuckShape[]; /** A puck with fewer than two feet seen is `lost`: it keeps its last pose (with one foot left it follows that foot), and is lifted after this time without ANY foot in its place. Found again before that, anywhere it could have slid to: no event. */ keepMs: Ms; /** For the player, not for the table: so long after it was lifted a puck may come back, anywhere, and its puck UI goes on as it was: its channels, its states, what was chosen. Longer: it starts anew. Absent: at once. */ backMs?: Ms; /** Fingers at once, besides the feet. */ maxFingers: number; /** So many pucks play at once; another one waits (`TableResult.waiting`). Absent: all of them. */ atOnce?: number }

export interface PuckPose { puck: PuckId; at: Point; /** The middle of the disc. `angle`: degrees, clockwise, 0 to 360; 0 = the front of the puck (its arrow) points to the top of the table. */ angle: number; /** Turned since it was placed, over several turns. */ turned: number; state: 'here' | 'lost'; /** From the player: when a hand last put it down again elsewhere, or after it was lifted for a moment. Its puck UI goes on, but its page turns to whoever stands there now. */ back?: Ms }
export type TableEvent =
  | { kind: 'placed' | 'lifted'; puck: PuckId }
  | { kind: 'finger'; id: number; phase: 'down' | 'move' | 'up' | 'cancel'; at: Point; /** Of a `down`: it could have been a foot and was told late. It landed then, at `at`. */ since?: Ms };
/** Every finger that goes `down` gets exactly one `up` or `cancel`. A foot of a puck is never given as a finger that taps. Three points in exactly the shape of a puck that leave within 120 ms give no finger at all: a puck that only touched the glass must not tap, so a real three-finger tap of that shape is lost. A finger that has gone more than 10 mm is never made a foot; the points of a puck that proves to be a hand give no finger until they lift. */
export interface TableResult<S> { state: S; pucks: PuckPose[]; events: TableEvent[]; /** Pucks that lie there and do not play, for as many as `atOnce` play already. They give no event until one of the others is lifted: then *placed*. Their feet are no fingers. Absent: none. */ waiting?: PuckPose[] }
