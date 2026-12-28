// What a thing on a page is, for everybody: the four first ones and every widget (widgets/). A widget says how large it is (`Measure`),
// how it looks and what a finger does (`Face`, face.tsx). Places, edges, groups, fingers, lost pucks and second windows are not its business.
import type { Colour, Graph, GraphNode, Id, Point, Project, Value } from '@artlux/ix-contracts';

/** A part of a circle around the puck, in degrees: 0 = up, clockwise. */
export interface Arc { mid: number; span: number }
/** The longest part of the ring between these two radii (mm) that lies on the table. Null: none does. */
export type Open = (inner: number, outer: number) => Arc | null;
/** Near an edge: what changes. `inner`: where the ring may begin, for another one may stand nearer to the puck. */
export type Bend = (open: Open, inner: number) => Partial<Sized>;
/** How a group lays out what is in it. */
export interface Grouping { layout: 'Ring' | 'Arc' | 'Row' | 'Stack' | 'Free'; /** Of a ring or an arc; 0 = as near as they can. */ distance: number; angle: number; span: number; gap: number }

/** What a widget answers. Everything in mm. */
export interface Sized {
  /** All that belongs to it and that a finger may touch. */
  w: number; h: number;
  touch: boolean;
  /** It stands around the puck: half its thickness. `w` is then twice the radius of its middle line; 0 = the next free ring, from `from` on. */
  band?: number | undefined; from?: number | undefined;
  /** Only a part of that ring. */
  arc?: Arc | undefined;
  /** The table ends there, and a ring cannot move away: another radius or another part. */
  bend?: Bend | undefined;
  /** Its smallest part for a finger, when that is not simply `w` or `h`. */
  least?: number | undefined;
  lines?: string[]; letters?: number; /** Its text is not shown whole. */ cut?: boolean;
  /** What the author should know about it here. */
  hint?: string | undefined;
  shape?: 'Pill' | 'Round' | 'Square';
  /** Dials. */
  look?: 'Ring' | 'Slider'; channel?: Id; min?: number; max?: number; unit?: string; /** Of a dial: which way it is open, 0 = away from the reader. */ gap?: 0 | 180;
  /** Of a dial: what one reads at `min` and at `max`, when that is not the value itself. */ reads?: { from: number; to: number } | undefined; /** Only when somebody has chosen it. */ digits?: number | undefined; /** Only its number, no words. */ bare?: true | undefined;
  file?: string | null; group?: Grouping;
  /** It finds its place by itself, but on this side of the puck if there is room, and its near edge this far from the middle. */
  side?: { want: 'Automatic' | 'Right' | 'Left' | 'Above' | 'Below'; away: number } | undefined;
  /** It goes round with the puck while the page stands still: `paint` hears how far the puck is turned on the page, as `TURN`. */
  turns?: true | undefined;
  /** Whatever its own drawing needs. */
  more?: unknown;
}
/** One thing on a page. `x`, `y`: its middle, from the middle of the puck. */
export interface Thing extends Sized {
  node: Id; use: string; kind: string; text: string; lines: string[]; letters: number; cut: boolean; shape: 'Pill' | 'Round' | 'Square';
  x: number; y: number;
  /** The author chose the place. */
  placed: boolean; /** As it is written: in a free group it is counted from the place of the group. */ own: Point;
  colour: Colour; lit: boolean;
  /** Not shown: only the designer still draws it, pale. */
  hidden: boolean;
  /** Seen, but a finger does nothing: *Enabled* is off. */
  pale?: boolean | undefined;
  /** The group it stands in. */
  in?: Id | undefined;
}
export interface Measuring {
  project: Project; graph: Graph; id: Id; node: GraphNode;
  set: (name: string) => Value | undefined;
  /** What arrives there in the running piece, or else what the author has written. */
  input: (pin: string) => Value | undefined;
  /** What the visitor reads: the name of the node. */
  text: string;
  /** The largest letters on this page: all buttons get the same. */
  large: number;
}
/** Beside the values of the node, only for what turns: degrees, clockwise. No pin can have this name. */
export const TURN = '/turn';
export type Measure = (m: Measuring) => Sized;
export interface Measured { kind: string; measure: Measure }

export interface Table { w: number; h: number }
/** Where a page stands on a table: only then can it run off the edge. */
export interface Where extends Table { at: Point; /** Of the page, clockwise in degrees. */ angle: number; /** A line that is an edge too, between two pucks: `d` mm from this puck, in the direction `n` of the table. */ wall?: { n: Point; d: number } | undefined }
