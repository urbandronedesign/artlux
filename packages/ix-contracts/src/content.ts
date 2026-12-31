// The *Content* page: everything the piece can show, in one place, as the media library of ArtLux Show.
// The folder `assets` of the project IS the library: a file put there by hand is there at once, and nothing about it is written in the document. So there is no list that can be wrong, and no "Scan".
import type { Id, Ms } from './values.ts';
import type { GraphPath } from './edits.ts';
import type { Weight } from './weight.ts';

export type ContentKind = /** `model`: one file, for a *Model*; `scene`: a folder, for a *Layer*; `font`: for the letters of a *Text*; `sound`: for an *AudioPlayer*; `drawing`: an SVG file, for an *SVGFile*. */ 'film' | 'image' | 'drawing' | 'model' | 'scene' | 'font' | 'sound' | /** A panorama with real light, a .hdr file, for a *SkyboxLight*. */ 'sky' | /** A sheet, a .csv or .tsv file, for a *TableFile*. */ 'table';
/** The beginning of a sheet, to look at. `columns`: as the setting Columns takes them, `Year: number`. `rows`: the first ones. */
export interface TableLook { columns: string[]; rows: string[][]; count: number }
/** A setting that names a font: a file of the project, or a font of this PC by its name. So it is a text and no pin for content. */
export const isFontPin = (use: string, pin: string): boolean => use === 'artlux/text-2d@1' && pin === 'Font';
/** Sketches and pictures that somebody builds from. They travel with the project and are no content of it: no node may name one, no output shows one. The folder is the mark. An older app lists no folder with a dot, and copies it along with *Save As*. */
export const REFERENCES = 'assets/.references';
/** Is this name one of them, however it is written: Windows takes other letters, the other slash, and a dot or a space behind it, for the same folder. */
export const isReference = (file: string): boolean => { const [a, b] = file.split(/[\\/]+/).filter(s => s !== '' && s !== '.').map(s => s.toLowerCase().replace(/[. ]+$/, '')); return a === 'assets' && b === '.references'; };
/** A font that was copied from this PC into the project. `bold`, `italic`: its letters are so by themselves, so the button is not needed any more. */
export interface PcFace { file: string; bold: boolean; italic: boolean }
export interface FilmSoundInfo { inside?: string; wrong?: string }
export interface ContentItem {
  /** As it is written in a pin: `assets/films/sea.mp4`, or the folder of a 3D scene. Forward slashes. */
  file: string;
  kind: ContentKind;
  /** Bytes; of a scene, all its files. */ size: number;
  /** Ms since 1970, from the disk: with `size` it says if a small picture is still right. */ modified: number;
  /** Known a moment later than the rest. `ms` of a model: its longest movement. */ width?: number; height?: number; ms?: Ms; fps?: number;
  /** In a few words, what stands inside: `H.264`, `HAP Q`, `PNG with transparency`, `GLB, 268 triangles`. */ inside?: string;
  /** Of a model: the names of its parts, as *ModelParts* selects them. Of a drawing: as *Part Name* of an *SVGFile* takes them. */ parts?: string[];
  /** Of a table: its columns and its first rows. */ table?: TableLook;
  /** In words: it cannot be shown, or only at a price. */ wrong?: string;
  /** Of a film: how its sound is made, and in words if it cannot be played. Null: it has none. Absent: not known yet. */ sound?: FilmSoundInfo | null;
}
/** A live sender that is there now. It is content as well, but no file: it becomes an NDIReceiver or a SpoutReceiver. */
export interface LiveItem { from: 'ndi' | 'spout'; source: string }
/** Where a file is used: a setting or an input of one node. `graph` and `node` lead there. `clips`: how many clips of a Timeline show it, through its wire. */
export interface ContentUse { file: string; graph: GraphPath; node: Id; set?: string; in?: string; clips?: number; /** The code of the node names it: nobody changes that but the author. */ code?: true; /** It names a folder, and shows the pictures that lie in it. */ folder?: true }

export type Done<T = object> = ({ ok: true } & T) | { ok: false; /** In words. Empty: the author gave up. */ reason: string };
export interface Work { signal: AbortSignal; progress(done: number, total: number, what: string): void }
/** What the app gives to the page. Every path is checked in main; the page never reaches the disk itself. Nothing here ever leaves the folder `assets`, and nothing is overwritten in silence. */
export interface ContentSide {
  list(): Promise<{ items: ContentItem[]; /** Also the empty ones. */ folders: string[] }>;
  onChange(f: () => void): () => void;
  live?(): Promise<LiveItem[]>;
  /** A small picture: of a film at `at`. Null: none can be made. */
  picture(file: string, at?: Ms): Promise<string | null>;
  /** To look at it large. Null: the browser cannot play it. */
  url(file: string): string | null;
  /** Only to listen to a film, also to one that the browser cannot show. */
  listen?(file: string): string | null;
  /** Copies into `folder`. Without `from` it asks for files of this PC. The same content is taken once. */
  bring(folder: string, from: File[] | null, work: Work): Promise<Done<{ files: string[] }>>;
  makeFolder(folder: string): Promise<Done>;
  /** A new name or another folder. The host changes the document at the same moment, so nothing that uses it breaks, and undo never brings the old name back. */
  move(file: string, to: string): Promise<Done>;
  /** Another version: everything that used `file` shows the new one. The old one goes to the recycle bin. */
  replace(file: string, from: File | null, work: Work): Promise<Done<{ file: string }>>;
  /** What it costs on the graphics card. Null: nobody can say. Absent: this place cannot weigh. */
  weigh?(file: string): Promise<Weight | null>;
  /** *Make it fit*: writes a light one of `from` beside it, called `to`. The original is only read. `role`: how the numbers in a picture are meant. */
  fit?(from: string, to: string, how: { size: number; role: 'colour' | 'numbers' | 'normal' }, work: Work): Promise<Done<{ file: string }>>;
  /** To the recycle bin of Windows, never for ever. */
  remove(files: string[]): Promise<Done>;
  /** Copies a font of this PC, by its name, into the project. Only on a click: the browser wants one. Absent: it cannot. */
  font?(name: string, bold: boolean, italic: boolean): Promise<Done<PcFace>>;
  /** In the Explorer. */
  reveal(file: string): void;
  /** Pictures to build from, apart from the content. Absent: this place has none. */
  sketches?: { list(): Promise<Reference[]>; bring(from: File[] | null, work: Work): Promise<Done<object>>; remove(files: string[]): Promise<Done>; read(file: string): Promise<Uint8Array | null> };
}
/** A sketch in `REFERENCES`. */
export interface Reference { file: string; size: number }
