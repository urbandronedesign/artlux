// What travels on a wire or lives in a channel. Plain JSON, so a visit can be saved, sent and replayed.

/** A permanent id. Everything points to ids; names are only shown, so a rename breaks nothing. */
export type Id = string;
/** No `/` and no `.`: ids are put together into keys (`<run>/<node>/<state>`). */
export const ID = /^[A-Za-z][A-Za-z0-9_-]*$/;
/** Milliseconds since the start of the visit clock. Always given by the caller: no code here reads a clock. */
export type Ms = number;

/** x to the right, y down, in millimetres from the table's top left corner (scene-contract.md). */
export interface Point { x: number; y: number }
/**
 * Where something is, how it is turned and how large: 16 numbers, column by column, as three.js writes a Matrix4. In the space of the
 * 3D scene, in millimetres: x to the right, y up, z down the table. A 2D transform is the same thing lying on the table (its y is z here),
 * so both go on the same wires, one after the other. On a screen, 1000 units are the height of the screen, counted from its middle: a
 * Transform looks the same at every resolution. What it does to the height above the table is not seen there. */
export interface Transform { kind: 'transform'; m: number[] }
/** 0 to 1 each. */
export interface Colour { r: number; g: number; b: number }

/**
 * A picture is a DESCRIPTION, never pixels: the room turns it into work for the engine, the preview draws it.
 * `scene` names a 3D scene by the run and node that make it; whoever hosts the scene owns its pixels.
 */
export type Picture =
  /** `player` = `<run>/<node>/<number of the film>`, given by the node that plays it: the same through every mix, so a fade never restarts a film. */
  | { kind: 'film'; player: string; file: string; time: Ms; playing: boolean }
  | { kind: 'image'; file: string }
  | { kind: 'fill'; colour: Colour }
  | { kind: 'mix'; a: Picture | null; b: Picture | null; amount: number }
  /** A picture moved, turned and sized: its own middle is the middle of the screen. Beside it there is nothing. */
  | { kind: 'placed'; picture: Picture; transform: Transform }
  | { kind: 'scene'; run: RunId; node: Id }
  | { kind: 'page'; run: RunId; page: string };

export type Value = null | number | boolean | string | Point | Colour | Transform | Picture | Value[];

/** `content` travels as a path inside the project folder (`assets/sea.mp4`).
 * `event` is a kind of pin, never a kind of channel: a tap is not a value (channels.md §4). */
export type ValueKind = 'number' | 'switch' | 'text' | 'choice' | 'colour' | 'point' | 'list' | 'content' | 'picture' | 'transform';
export type PinKind = ValueKind | 'event';

/** One playing copy of a graph. 0 is the project itself. Never reused in a visit, so a late event is recognised. */
export type RunId = number;
export type PuckId = 1 | 2;
