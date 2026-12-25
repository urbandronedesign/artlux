// The *Content* page: everything the piece can show, in one place, as the media library of ArtLux Show.
// The folder `assets` of the project IS the library: a file put there by hand is there at once, and nothing about it is written in the document. So there is no list that can be wrong, and no "Scan".
import type { Id, Ms } from './values.ts';
import type { GraphPath } from './edits.ts';

export type ContentKind = 'film' | 'image' | 'scene';
export interface ContentItem {
  /** As it is written in a pin: `assets/films/sea.mp4`, or the folder of a 3D scene. Forward slashes. */
  file: string;
  kind: ContentKind;
  /** Bytes; of a scene, all its files. */ size: number;
  /** Ms since 1970, from the disk: with `size` it says if a small picture is still right. */ modified: number;
  /** Known a moment later than the rest. */ width?: number; height?: number; ms?: Ms; fps?: number;
  /** In a few words, what stands inside: `H.264`, `HAP Q`, `PNG with transparency`. */ inside?: string;
  /** In words: it cannot be shown, or only at a price. */ wrong?: string;
}
/** A live sender that is there now. It is content as well, but no file: it becomes an NDIReceiver or a SpoutReceiver. */
export interface LiveItem { from: 'ndi' | 'spout'; source: string }
/** Where a file is used: a setting or an input of one node. `graph` and `node` lead there. `clips`: how many clips of a Timeline show it, through its wire. */
export interface ContentUse { file: string; graph: GraphPath; node: Id; set?: string; in?: string; clips?: number }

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
  /** Copies into `folder`. Without `from` it asks for files of this PC. The same content is taken once. */
  bring(folder: string, from: File[] | null, work: Work): Promise<Done<{ files: string[] }>>;
  makeFolder(folder: string): Promise<Done>;
  /** A new name or another folder. The host changes the document at the same moment, so nothing that uses it breaks, and undo never brings the old name back. */
  move(file: string, to: string): Promise<Done>;
  /** Another version: everything that used `file` shows the new one. The old one goes to the recycle bin. */
  replace(file: string, from: File | null, work: Work): Promise<Done<{ file: string }>>;
  /** To the recycle bin of Windows, never for ever. */
  remove(files: string[]): Promise<Done>;
  /** In the Explorer. */
  reveal(file: string): void;
}
