// What the app and the page of the studio say to each other, over one MessagePort. As for the table (table-page/messages.ts): the page keeps nothing
// that counts, so `start`, `codes`, `sheet` and one `image` bring all of it back after a reload or a crash.
//
//   the page is loaded   ─ HELLO ─▶  whoever opened it, which answers with a NEW port
//   app  ─ start, codes, sheet, image, image … ─▶  page
//   app  ◀─ drawn (after each image), previews, hands, busy, read ─  page
import type { Id, Ms, Point, PuckPose, RunId, Value } from '@artlux/ix-contracts';
import type { Untimed } from '@artlux/ix-puck';
import type { TableSize } from '../camera.ts';
import type { CodeText } from '../code.ts';
import type { SceneProblem } from '../host.ts';
import type { Answered, Asked } from '../link-parts.ts';
import type { LiveName, LiveSaid } from '../pictures.ts';
import type { Finger, View } from '@artlux/ix-draw/api';
import type { StudioOut, Told } from '../studio.ts';

export const HELLO = 'artlux-studio hello', PORT = 'artlux-studio port';
/** Beside it, only where the browser output draws the room (ix-browser): with this word comes a port that gets the sheet itself, as `Out`, each time it is drawn. The other side says `taken` when it needs no more of one: until then no other is sent. */
export const OUT = 'artlux-studio out';
/** The same for the page that draws what goes to other programs: both may stand at once. */
export const SENT = 'artlux-studio sent';
/** The whole sheet `n`, see-through as it is drawn. */
export interface Out { image: ImageBitmap; n: number }

/** `<run>/<node>`. */
export type Key = string;
/** The pictures for the outputs, all of one moment: on the canvas, from its top left corner, in whole pixels, the first row on top. ix-engine places them; they never lie over each other. `n`: another one for each change. */
export interface Sheet { n: number; width: number; height: number; places: { key: Key; run: RunId; node: Id; x: number; y: number; w: number; h: number }[] }
/** A picture for the app. `id`: `<run>/<node>`, with `#view` behind it as the author turned it, or any name when `ref` says what is to be drawn alone. `width`: how wide it is wanted, never wider than it is. `every`: not more often than this. */
export interface Want { id: string; ref?: Value; width: number; every: Ms }
/** Its place in `previews.image`; `full…`: how large the picture itself is. */
export interface Part { id: string; x: number; y: number; width: number; height: number; fullWidth: number; fullHeight: number }
export type ToStudio =
  | { kind: 'start'; session: number; /** Wrong names are refused, with the nearest right one: for the author. */ strict: boolean;
      /** Code that must not run (`signOf`), and why. */ aside: [sign: string, why: string][]; /** Names of what waits, while the app looks for the code that stops the page. */ held: string[];
      /** The page stopped before: make one file after the other, so that the one to blame is known. */ careful: boolean;
      /** The 3D may be drawn smaller where the card is too slow. */ fit?: true }
  /** All of them, also those that do not run now. Each time one has changed. */
  | { kind: 'codes'; codes: [name: string, code: CodeText][] }
  /** Another list than in `start`: what is not in it any more is tried again. */
  | { kind: 'aside'; aside: [sign: string, why: string][] }
  | { kind: 'sheet'; sheet: Sheet | null }
  | { kind: 'image'; /** 1, 2, 3 … since `start`. */ n: number; t: Ms; seed: number; table: TableSize; pucks: PuckPose[];
      /** Nodes that are needed: only what is new or changed since the image before. */ changed: Told[]; gone: Key[];
      /** Code that something listens to, seen or not. */ run: Key[]; want: Want[] }
  /** These previews have arrived: the next ones may come. */
  | { kind: 'taken' }
  | { kind: 'view'; key: Key; view: View | null }
  | { kind: 'tap'; key: Key; at: Point; tap: Finger; finger: number }
  /** One that lies over several of them on a screen: the first that takes it keeps it. */
  | { kind: 'press'; finger: number; tap: Finger; ways: { key: Key; at: Point }[] }
  | { kind: 'changed'; files: string[] }
  | { kind: 'tell' }
  /** Somebody asks what each node takes the graphics card: `measure.times`, then twice a second. */
  | { kind: 'probe'; on: boolean }
  | LiveSaid | Answered;
export type FromStudio = { session: number } & (
  /** After EVERY image, also when nothing in it has changed: the sign of life. `sheet`: the `n` of the one it was drawn for, 0 for none. */
  | { kind: 'drawn'; n: number; t: Ms; sheet: number; waiting: string[]; still: boolean; /** Only when they have changed. */ problems?: SceneProblem[]; /** About once a second. */ measure?: StudioOut['measure'] }
  /** All that were due, in one image. See-through where nothing is. */
  | { kind: 'previews'; t: Ms; image: ImageBitmap; parts: Part[] }
  | { kind: 'hands'; hands: Untimed[] }
  /** This code, or this node, runs now; '' when it has come back. When nothing comes after it, the app knows which one it was. `guess`: others may run in the same moment. */
  | { kind: 'busy'; file: string; guess?: boolean }
  /** The graphics card gave up: the app loads the page again. */
  | { kind: 'card' }
  /** Code with a timer was exchanged: only a new page is rid of the old one. The page never loads itself again: who does that is code that should not. */
  | { kind: 'again' }
  | { kind: 'live'; want: LiveName[] } | ({ kind: 'got' } & LiveName)
  | Asked);
