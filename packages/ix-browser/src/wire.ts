// What the main process (child.ts) and the page that draws (page/main.ts) say to each other, over one MessagePort. The page keeps nothing that counts:
// when it dies, a new one gets the document and the next frame, as a new engine does.
export type Spot = [number, number];
export interface Pin { tl: Spot; tr: Spot; br: Spot; bl: Spot }
/** Shapes in places (0..1) of the PICTURE, before it is bent. */
export interface Mask { polys: Spot[][]; keep: boolean }
/** Geometry and edges of one picture on a projector. `soft`: left, right, top, bottom. */
export interface Lay { pin: Pin; bezier: Spot[] | null; soft: [number, number, number, number]; blendGamma: number }
/** One object. `crop`: x, y, width, height of its picture. */
export interface Piece extends Lay { id: string; surface: string; opacity: number; mask: Mask | null; crop: [number, number, number, number] }
/** What belongs to the machine: once, at the end. */
export interface Machine { gamma: number; gain: [number, number, number]; lift: [number, number, number] }
/** The files of a calibration, by the names under which the page may read them. */
export interface Baked { key: string; w: number; h: number; uv: string; alpha: { w: number; h: number; file: string } | null }
/** One window. `pieces`: null for one that shows a single picture, `surface`, through `lay`. */
export interface Projector { id: string; surface: string; lay: Lay; machine: Machine; mask: Mask | null; pieces: Piece[] | null; baked: Baked | null }

export type Source =
  | { kind: 'mp4' | 'hap' | 'image'; path: string }
  | { kind: 'ndi' | 'spout'; name: string } | { kind: 'scene'; name: string }
  /** A plain colour: it comes with each tick. */
  | { kind: 'fill' }
  | { kind: 'comp'; w: number; h: number; layers: { key: string; blend: string }[] };
/** Lamps that read a picture: one fixture of the document. `x`, `width`: its place across the surface. */
export interface Reads { id: string; surface: string; count: number; x: number; width: number }
/** A picture that goes to other programs, by `name`. */
export interface Sends { id: string; surface: string; by: 'ndi' | 'spout'; name: string }
export interface Doc { rev: number; sources: Record<string, Source>; projectors: Projector[]; reads: Reads[]; sends: Sends[] }
/** On the way to the process that sends. `want`: all that are sent now. The answer to each picture is `got`. */
export type SendAsk = { want: string[] } | { name: string; w: number; h: number; /** RGBA, the first row on top. */ data: Uint8Array };
/** The part of a tick that the page needs. `n`: of this page, 1, 2, 3 … */
export interface Tick { n: number; rev: number; comp: Record<string, Record<string, number>>; place: Record<string, Record<string, unknown>>; at: Record<string, number>; colour: Record<string, number[]> }
export interface Place { key: string; x: number; y: number; w: number; h: number }

/** `studio` carries ImageBitmaps of the pictures that the hidden page draws, `hap` the images of HAP films, `ndi` and `spout` live pictures. */
export type PortFor = 'studio' | 'hap' | 'ndi' | 'spout' | /** Out, to the process that sends. */ 'send-ndi' | 'send-spout';
export type ToPage =
  | { kind: 'doc'; doc: Doc }
  | { kind: 'tick'; tick: Tick }
  | { kind: 'ping'; n: number }
  /** The process that reads HAP films has ended; the page asks for a way to a new one. */
  | { kind: 'hapGone' }
  /** All that are wanted, in real pixels. One that is not in it any more is closed. */
  | { kind: 'windows'; list: { id: string; name: string; w: number; h: number }[]; /** A test: nothing is handed to a window that nobody sees. */ hidden: boolean }
  /** Copy these places of image `image`, and answer `sceneFree` with `n`. */
  | { kind: 'scene'; n: number; image: number; of: Place[] }
  | { kind: 'sceneGone'; key: string }
  /** Nobody needs this image any more. */
  | { kind: 'free'; image: number }
  | { kind: 'port'; for: PortFor }
  /** For the tests: the picture of a window as it was drawn. */
  | { kind: 'shoot'; id: string; ask: number };
export type FromPage =
  | { kind: 'up'; adapter: string } | { kind: 'refused'; why: string } | { kind: 'lost' } | /** It fell over its own work, and draws nothing right from here on. */ { kind: 'failed'; why: string } | { kind: 'pong'; n: number }
  /** `drawn`: false when it was left out, because a newer one came or new files are still being read. */
  | { kind: 'drew'; n: number; drawn: boolean }
  /** For the lamps that read a picture: red, green, blue and how much picture there is, for each. `leds` null: as before. */
  | { kind: 'leds'; rev: number; n: number; leds: Record<string, Uint8Array> | null }
  | { kind: 'film'; key: string; path: string }
  /** It cannot be shown. `film`: only this one has no picture; otherwise the document should come again without it. */
  | { kind: 'bad'; key: string; path: string; why: string; film: boolean }
  | { kind: 'feed'; key: string; name: string; there: boolean; text: string }
  /** Pictures come over a way of their own, and there is none yet. */
  | { kind: 'needs'; port: PortFor }
  | { kind: 'sceneFree'; n: number; why: string }
  /** The hidden page has given image `image`. */
  | { kind: 'painted'; image: number; w: number; h: number }
  /** All fingers on this window, places from 0 to 1 of it. `ups`: those that were lifted; who is gone without a word was taken back. */
  | { kind: 'fingers'; name: string; points: [id: number, x: number, y: number][]; ups: number[] }
  /** The first picture is in this window: it may be shown. */
  | { kind: 'first'; name: string }
  | { kind: 'shot'; ask: number; w: number; h: number; rgba: Uint8Array | null };

/** What the page says first, and the word that comes back with its port. */
export const HELLO = 'artlux-output hello', PORT = 'artlux-output port';
export const FILES = 'app://output/file/';
