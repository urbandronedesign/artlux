// What the app and the page of the table say to each other, over one MessagePort. Plain data, so it is the same for a window on the
// table and for a frame inside the simulated table. The page keeps nothing that counts: `start`, `project` and one `image` bring all of it back.
//
//   the page is loaded   ─ HELLO ─▶  whoever opened it, which answers with a NEW port, also after a reload or a crash
//   app  ─ start, project, image, image, image … ─▶  page
//   app  ◀─ drawn, drawn, drawn … (one of them says ready), hands, touch, read ─  page
import type { Id, Ms, Point, Project, PuckPose, RunId, TableEvent, Value, Visit } from '@artlux/ix-contracts';
import type { Side, Untimed } from '@artlux/ix-puck';
import type { Finger } from '@artlux/ix-draw/api';
import type { TableSize, View } from '../camera.ts';
import type { SceneMeasure, SceneProblem } from '../host.ts';
import type { LayerIn } from '../life.ts';
import type { LiveName, LiveSaid } from '../pictures.ts';
import type { Told } from './less.ts';

/** `window.postMessage`, before there is a port: to `parent` in a frame, to its own window (where the preload listens) otherwise. */
export const HELLO = 'artlux-table hello';
/**
 * The answer, with one port. The page takes it only from whoever opened it: in a frame from `parent` (and only the app may put it in a
 * frame, by its CSP), otherwise from its own window, where only the preload can speak. A frame takes one port and no other. A window on
 * the table takes a new one at any time: the window of the app may have crashed and come back, and the visitors must not see it.
 */
export const PORT = 'artlux-table port';

export type ToPage =
  /** Always first on a port, and again for another project: everything of the one before is thrown away. */
  | { kind: 'start';
      /** Goes up with each `start`. The page says it in every answer, so a late tap never reaches another project, or the visit before a crash. */
      session: number;
      /** Where the points come from. `glass`: this page stands on the real table and reports them (`touch`). `app`: the simulated table has them. */
      points: 'glass' | 'app';
      /** False: only the pages of the pucks. After three hangs in a minute, so that a scene that never ends does not take the pucks with it. Later they are tried again. */
      scenes: boolean;
      /** Wrong names in a scene are refused, with the nearest right one. For the author, never for visitors. */
      strict: boolean;
      /** So many bytes on the graphics card may be filled with what is not seen yet. Absent: `USUAL_BYTES`. */
      memory?: number;
      /** The 3D may be drawn smaller where the card is too slow. */
      fit?: true;
      /** For pictures of single moments: a page of a puck does not glide to its place, it stands there. */
      still?: true;
      /** What `drawn.ending` said last, from the save of the visit: blocks that had ended and were still fading out. */
      ending: LayerIn[];
      /** What must not run, and why: code of nodes by its sign (`signOf`), a scene file by its folder. */
      aside: [sign: string, why: string][];
      /** Names of what waits, while the app looks for the code that stops the page. */
      held: string[] }
  /**
   * Before the first image, and at each edit: during a drag, with every image. The page compares what counts for it, so moving a node on
   * the canvas makes nothing again. The images after it were computed with it.
   * `table`: the glass in mm, as measured with a ruler. The page fills its window with it and asks no monitor; when the shape is another one, black is around it.
   */
  | { kind: 'project'; project: Project; table: TableSize; /** Where visitors stand. */ sides: Side[] }
  | Image
  /** Another list than in `start`: what is not in it any more is tried again. */
  | { kind: 'aside'; aside: [sign: string, why: string][] }
  /** These files of the project have changed on the disk. A scene that has one of them in its folder is made again; the rest does not move. */
  | { kind: 'changed'; files: string[] }
  /** Say all outputs of the scenes once more: this page is believed only from now on. */
  | { kind: 'tell' }
  /** For the rehearsal of a copy: what lies there, and how much of it is seen. The page answers `things`. */
  | { kind: 'things' }
  /** Somebody asks what each node takes: `measure.times` and `measure.scripts`, then twice a second. */
  | { kind: 'probe'; on: boolean }
  /** The newest picture of a live source that was asked for with `live`; the page answers `got`, and only then comes the next. */
  | LiveSaid
  /** The answer to `read` and `list`. Null, with the reason in plain words: not there. */
  | { kind: 'file'; ask: number; bytes: ArrayBuffer | null; why?: string }
  | { kind: 'files'; ask: number; names: string[] | null; why?: string };

/** One image of the visit, all from the same `PlayOut`. It says everything, so one that is skipped is not missed, except its `touches`: these are handed on to the next one. */
export interface Image {
  kind: 'image';
  /** 1, 2, 3 … since `start`. */
  n: number;
  t: Ms;
  visit: Visit;
  /** Of `PlayOut.values` only what the page reads: the node *Table*, every *Layer*, and all nodes of the puck UIs. */
  values: Record<string, Record<string, Value>>;
  pucks: PuckPose[];
  /** The nodes that draw, of the 3D scene and of its pictures (`drawn` of ix-graph): only what is new or changed since the image before. An image that is skipped must hand it on. */
  changed: Told[]; gone: string[];
  /** Fingers, already told from the feet of the pucks. All of them: the page decides who gets each one (scene-contract.md §6). */
  touches: TableEvent[];
}

export type FromPage =
  /** After each image on the screen. It is also the sign of life: 5 s without one while images are sent (30 s before the first `ready`), and the page is reloaded. */
  | { kind: 'drawn'; session: number;
      /** The newest image that is in it. */
      n: number;
      /** One whole image stands there, with its scenes: only now may a visitor see the page. It stays true, also while an edited scene loads. */
      ready: boolean;
      /** To save with the visit, and to give back in `start`. Usually empty. */
      ending: LayerIn[];
      view: View;
      /** Scene files that are not there yet. */
      waiting: string[];
      /** Only when they have changed. `part` and `node` are filled in, so the canvas can show each one where it belongs. */
      problems?: SceneProblem[];
      /** About once a second. */
      measure?: SceneMeasure }
  /** To play in the next image, in this order; the app adds the time. Buttons and dials of the pucks, `press` for the events of a scene, and `gave` for its outputs. */
  | { kind: 'hands'; session: number; hands: Untimed[] }
  /** Who got a finger that came down. For the canvas, the tests and Claude: nothing depends on it. */
  | { kind: 'finger'; session: number; id: number; at: Point; to: Taken }
  /**
   * Only with `points: 'glass'`: all points on the glass now, feet and fingers, in mm, one message for each report of the table, as it
   * comes. Nothing is filtered, smoothed or left out here, so the app can record it and compare detectors later. `at`: when the table
   * said it, on the clock of the page (`performance.now()`), so a tap between two images keeps its real length.
   */
  | { kind: 'touch'; session: number; /** How many points the glass can see at once, if it says so. */ sees?: number; at: number; points: (Point & { id: number; /** Of a mouse at the desk. */ mouse?: true })[] }
  /** `list`: as `thingsOf` gives it. */
  | { kind: 'things'; session: number; list: unknown }
  /** The live sources that stand on inputs of the scenes now. */
  | { kind: 'live'; session: number; want: LiveName[] }
  | ({ kind: 'got'; session: number } & LiveName)
  /** A finger on the picture of a *ThreeJS*, which another page draws. `at`: in units, from its middle, y down. */
  | { kind: 'code'; session: number; run: RunId; node: Id; at: Point; tap: Finger; finger: number }
  /** This code runs now, a scene file or a node *ThreeJS*; '' when it has come back. When nothing comes after it, the app can say which one it was. `guess`: others may run in the same moment. */
  | { kind: 'busy'; session: number; file: string; guess?: boolean }
  /** The graphics card was lost and did not come back: the app loads the page again. */
  | { kind: 'card'; session: number }
  /** Code with a timer was saved: only a new page is rid of the old one. The page never loads itself again. */
  | { kind: 'again'; session: number }
  /** A file of the project, `assets/…`. The app gives nothing outside of it. */
  | { kind: 'read'; session: number; ask: number; file: string }
  /** The files below this folder, named from it. */
  | { kind: 'list'; session: number; ask: number; folder: string };

/** In the order in which they are asked. `band`: around a puck, where the hand that holds it rests. `nobody`: nothing there wants it. */
export type Taken =
  | { on: 'page'; run: RunId; node: Id }
  | { on: 'band' }
  | { on: 'scene'; run: RunId; node: Id }
  | { on: 'nobody' };
