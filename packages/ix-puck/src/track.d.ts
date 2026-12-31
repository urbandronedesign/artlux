// The signatures of track.js, as far as we use them. test/floor.test.ts holds the values to them.
/** `tx`, `ty` in metres from the middle, y UP; `u`, `v` the same from 0 to 1, from the bottom left. */
export interface Blob { slot: number; id: number; tx: number; ty: number; u: number; v: number; updatedAt: number; /** Radians, 0 is right, against the clock. */ heading?: number; headingValid?: number }
/** As `packages/tracking` has it. */
export interface TrackingSnapshot { surfaces: { surface: string; scaleX: number; scaleY: number; blobs: Blob[] }[] }
export interface PeopleState { nextPersonId: number }
export interface MotionState { lastTick: number }
export function newPeopleState(): PeopleState;
/** `sure`: when somebody counts as a person. Without it as in Show: after 4 images. */
export function clusterAndTrack(state: PeopleState, snap: TrackingSnapshot, radiusM: number, now: number, sure?: { hits: number; ms: number }): TrackingSnapshot;
export function newMotionState(): MotionState;
export function configureMotion(state: MotionState, next: { smoothing?: number; predictMs?: number; ttl?: number }): void;
export function ingestMotion(state: MotionState, entries: { surface: string; blob: Blob }[], now: number): void;
export function tickMotion(state: MotionState, now: number): { id: number; u: number; v: number; vu: number; vv: number }[];
