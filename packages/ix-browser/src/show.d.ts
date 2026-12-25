// The signatures of show.js.
type Spot = [number, number];
/** One box of lamps, as the sender in `native/output-engine` reads it. */
export interface Target { ip: string; port: number; protocol: string; broadcast: boolean; sparse: boolean; priority?: number; universes: Record<number, ArrayLike<number>> }
export function encodeFrame(targets: Target[]): ArrayBuffer;
/** For the tests. */
export function decodeFrame(frame: ArrayBuffer): Target[];
/** Of the corners top left, top right, bottom right, bottom left: what makes the picture lie in perspective. */
export function cornerQs(pin: { tl: Spot; tr: Spot; br: Spot; bl: Spot }): [number, number, number, number];
export function toClip(p: Spot): Spot;
export function tessellateBezier(w: { points: Spot[] }, n: number): { cols: number; rows: number; points: Spot[] };
/** `softEdgeShare(uv, s)` and `blendSignal(share, gamma)`. */
export const SOFT_EDGE_GLSL: string;
