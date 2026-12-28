// The room: what each output shows now. Neutral: turning this into engine messages and DMX universes is the engine package's work.
import type { Id, Ms, Picture, Point, RunId, Transform } from './values.ts';
import type { Project } from './document.ts';
import type { FrameResult, Problem } from './nodes.ts';

/**
 * One layer for each source, even if it stands twice in the mix: its weights are added. So nothing visible ever changes key.
 * `key`: `film:<player>`, `image:<file>`, `scene:<run>/<node>`, `page:<run>/<page>`, `live:<from>/<source>`, and for a plain colour `fill:<place in the mix>`.
 * Without `transform` a layer fills the screen. A picture that is smaller (`transform`) or transparent stands on black, before its
 * opacity is applied, and that black fills the whole screen: each side of a mix is a whole screen, so when a small picture takes the
 * place of a large one the rest of the screen goes dark softly, not at the last moment. On a strip there is no black beside it: the colour shows.
 * Opacity 0 stays in the list: it lets the film get ready. */
export interface Layer { key: string; picture: Exclude<Picture, { kind: 'mix' | 'placed' | 'stack' }>; opacity: number; transform?: Transform; /** It lies on others of the same stack: nothing black under it. */ over?: true }
/** Light 1 reads the picture at `from`, the last one at `to`. 0 to 1 of the picture: 0,0 = top left, 1,1 = bottom right. `width`: how broad the band is over which each light averages, as a part of the picture's height; 0 = a thin line. */
export interface Sampled { layers: Layer[]; from: Point; to: Point; width: number }
export interface RoomFrame {
  /** The pictures that a page must draw for the outputs now, each once. */
  scenes?: WantedScene[];
  t: Ms;
  /** For each screen, and for each sender (`Output`), bottom layer first. Empty: black. */
  screens: Record<Id, Layer[]>;
  /** The screens that light several objects or slices: the same for each INPUT of their node *Screen* (`inputOf`), once, however many slices read it. Such a screen is empty in `screens`. */
  pieces?: Record<Id, Record<string, Layer[]>>;
  /** For each strip, count × 3 bytes, already in the order of its colours. */
  strips: Record<Id, number[]>;
  /** The strips that read a picture now. The engine samples it on the graphics card, at the time of the frame; `strips` holds the colour that lies under it: it shows wherever the layers together are less than opaque, and it is sent alone when no engine draws. */
  sampled?: Record<Id, Sampled>;
  problems: Problem[];
}
/** The table is not here: whoever hosts the 3D scene reads the inputs of the *Table* node itself. */
export type EvaluateRoom = (project: Project, values: FrameResult['values'], t: Ms) => RoomFrame;

/** A picture `scene` with a size, that an output shows or soon will. `key` is `<run>/<node>`. */
export interface WantedScene { key: string; run: RunId; node: Id; width: number; height: number; /** False: it is needed soon. */ shown: boolean; /** Only what is sent to other programs needs it. */ sent?: true }
