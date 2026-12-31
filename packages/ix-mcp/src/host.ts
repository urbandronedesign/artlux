// What the tools need from whoever embeds them. Everything they can do goes through here: no file, no lamp, no window.
import type { See, TryCode } from './code.ts';
import type { LookAt, Reference } from './eyes.ts';
import type { ShowDesk } from './schedule.ts';
import type { ContentItem, Edit, PlayOut, Project, Visit, Weight } from '@artlux/ix-contracts';

/** `changed`: the project was no longer the one the edits were tried on. The tools read again, and try once more if only places moved. */
export type No = { ok: false; reason: string; changed?: true; /** Only of a proposal: it was sent under this name, and nobody knows yet if it arrived. */ id?: string };
/** `id` names the step, or the proposal, for later. */
export type Done = { ok: true; id: string };
type Soon<T> = T | Promise<T>;

export interface Host {
  /** The project as it is now. Never changed in place: a new object after each change. */
  project(): Soon<Project>;
  /**
   * One of the two, or none for a server that only looks. `edits` are complete (every place is filled in) and were tried on `on`, an object
   * that `project()` gave. If the project is another one by now, also in a place on the canvas only, nothing is done: `changed`.
   * apply: they are in the project when this answers ok, as ONE step to undo. propose: the author will see them, and accept or refuse.
   */
  apply?(edits: Edit[], why: string, on: Project): Soon<Done | No>;
  propose?(edits: Edit[], why: string, on: Project): Soon<Done | No>;
  /** What became of a proposal. Absent: nobody can say, and the tools say that too. */
  decided?(id: string): Soon<'waiting' | 'accepted' | { refused: string } | /** Gone without a word of the author, and why. */ { unanswered: string } | /** Sent, and the app has not said yet that it is there. */ 'unknown'>;
  /** True for the chat of the app: what is sent is added to the proposal that waits, and all tools show the piece with that proposal in it. A model that builds in steps loses its first step otherwise. A word instead of true is the name of the talk: nothing is added to the proposal of another one. */
  adds?(): boolean | string;
  /** Which program is calling now, when several can. `id`: the same as long as it is the same one; `name`: what it calls itself. Null: it cannot be told. Absent: there is only one. */
  who?(): { id: string; name: string | null } | null;
  /** Takes back this step. Refused unless it is the newest of ALL steps, whoever made them: the tools cannot know what came after it. */
  undo?(id: string): Soon<{ ok: true } | No>;
  /** The piece that runs, only to look at. Null: none runs. Absent: this host never runs one, and the tool `now` is not offered. */
  visit?(): Soon<Visit | null>;
  values?(): Soon<PlayOut['values'] | null>;
  /** The files of `assets/`, as `assets/sea.mp4`, to choose from. Names only. `more`: there are others, too many to list. */
  assets?(): Soon<{ files: string[]; more: boolean }>;
  /** The same files with what is known of them, as the page Content shows them. Then `assets` is not asked. A film that is still being read has no length yet. */
  content?(): Soon<{ items: ContentItem[] }>;
  /** The bytes of a small file of the project, for the sheet of a *TableFile* in a visit that is tried. Null: it is not there, or it has more than `most`. Absent: such a node has no rows then. */
  bytes?(file: string, most: number): Soon<Uint8Array | null>;
  /** Is this file of the project there? Asked for each file the piece names, never from the list above: that one may be cut. */
  has?(file: string): Soon<boolean>;
  /** Code of a ThreeJS or a Shader, tried in a closed page beside the piece. Absent: nothing here can, and the tool `try_code` is not offered. */
  tryCode?: TryCode;
  /** A visit played in a closed page that draws, with pictures of the screens and the table. Absent: the tool `see` is not offered. */
  see?: See;
  /** One file of the project as pixels, in the same closed page. A sketch as well. Absent: the tools `picture` and `trace` are not offered. */
  picture?: LookAt;
  /** What these files cost on the graphics card, read from the files alone. Those that are no picture and no model are left out. Absent: nothing is said of weight. */
  weigh?(files: readonly string[]): Soon<Record<string, Weight>>;
  /** It can make the light one of a file when the author accepts it (`makeFit`). Absent: only the author can, by hand. */
  canFit?: true;
  /** The other projects that lie beside this one, by the names of their folders. Absent: none can be brought in (`bringProject`). */
  others?(): Soon<string[]>;
  /** One of them, read. `names`: what each of its files is called here; a file that is not here yet is copied under that name when the edits are applied or accepted. */
  other?(name: string): Soon<{ ok: true; project: Project; names: Record<string, string>; missing: string[] } | No>;
  /** The sketches of the project (`REFERENCES`): to build from, never shown. */
  references?(): Soon<Reference[]>;
  /** What the author must hear before anything else, such as a change that was cut off and has been finished. Asked with each look at the whole piece; each one is given once. */
  notices?(): Soon<string[]>;
  /** The schedule of the show: read, and proposed. Absent: the tools `show` and `propose_show` are not offered. */
  show?: ShowDesk;
}
