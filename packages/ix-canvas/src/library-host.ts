// What the app gives for the Library: `CanvasProps.blocks`. The canvas shows it and makes the edits; the app reads and writes the folders.
// Absent: there is no Library, no key B, and no line of things to do. The help and a proposal have none.
import type { Id, LibraryBlock, LibraryView, Project } from '@artlux/ix-contracts';
import type { HelpRun } from './help.tsx';

/** `why`: one short sentence for the person. An empty one: they gave up themselves, and nothing is said. */
export type Done = { ok: true } | { ok: false; why: string };
/** One small project that plays, with nothing sent to the room, as for the help. */
export type TryRun = Pick<HelpRun, 'live' | 'puck' | 'outputs' | 'problems' | 'hand' | 'stop'>;

/** Always the same object. */
export interface BlocksSide {
  /** ArtLux, then Mine, then Team: the order of the tabs. The same array until something in it changed; then a new one, and `onChange`. */
  readonly views: readonly LibraryView[];
  onChange(f: () => void): () => void;
  /** A block as it was in an older version (`old/` of its folder), for *Put it back*. */
  old?(library: string, block: Id, version: number): Promise<{ ok: true; block: LibraryBlock } | { ok: false; why: string }>;
  /** Writes it. `was`: the version it takes the place of, null for a new one; when the library has another version by now, nothing is written and `why` says it. `views` has it before this answers. */
  keep(library: string, block: LibraryBlock, was: number | null): Promise<Done>;
  /** A damaged block again, from an older version that is whole (`broken[].back`): it gets the next number. Absent: no button for it. */
  back?(library: string, block: Id, version: number): Promise<Done>;
  /** Out of the library: no project loses anything. Asked only where `canWrite`, and after the person said yes. */
  remove(library: string, block: Id): Promise<Done>;
  /** The app asks for the folder of the team in a window of its own. */
  chooseTeam?(): Promise<Done>;
  forgetTeam?(): void;
  /** Shows the folder of a library, or of one block in it, in the file manager. */
  openFolder?(library: string, block?: Id): void;
  /**
   * *Try*: plays a small project that is not the open one, until `stop`. Asked for one at a time. Its picture is `outputs.preview('wall')`,
   * the puck UI of `puck` stands on its table. A file in it is `assets/<path in examples/>`: look it up in the folder `examples/` of
   * that block of that library, never in the open project. Absent: no *Try*.
   */
  play?(project: Project, from: { library: string; block: Id }): TryRun;
  // The cost in ms (B3b) comes here: `cost?(part): Cost | null`, asked only while somebody looks.
}
