// While a show plays: what the window has to run, and what it says back. Main (main/stage.ts) says all of it each time, so a window that died goes on where it was.
import type { Project, ShowWish } from '@artlux/ix-contracts';
import type { RemoteSide, ShowSide } from '@artlux/ix-canvas';
import type { ShowAsk, ShowNow } from '@artlux/ix-show';

/** From here on: a project of a show, a new number each time that it comes. */
export const SHOW_FILES = 500_000_000;
/** The table and the hidden page of the pictures are there twice: the next project gets ready behind the one that plays. */
export type Side = 0 | 1;
/** Two at most: the one on the screens, and the next one. */
export interface StageRun { n: number; side: Side; row: string; project: Project; /** Its first image stands still, until everything in it can be seen. */ held: boolean; /** What a window that died has left of it. */ visit: string | null; /** The simulated table of this project on this PC. */ table: unknown }
export interface StageNow { runs: StageRun[]; /** Whose images go to the room. */ air: number | null; /** The first project is not there yet: what the author had open plays on. */ before: boolean }
export type StageSaid =
  /** What cannot be seen yet of its images. `table`: a window of the table shows all of it. */ | { is: 'waits'; waits: string[]; table: boolean }
  /** The page that draws its pictures gave up. */ | { is: 'rests' }
  | { is: 'use' | 'visit'; on: boolean } | { is: 'wish'; wish: ShowWish }
  /** So that it can go on in a new window. */ | { is: 'save'; visit: string };
/** For the tab *Show*. */
export interface ShowSays { now: ShowNow | null; remote: Omit<RemoteSide, 'do'>; theirs?: ShowSide['theirs']; comes?: ShowSide['comes']; gave?: string; waits?: string }
export type ShowAct = { do: 'ask'; ask: ShowAsk } | { do: 'make' | 'open' | 'close' | 'add' } | /** After a crash: now, or not at all. */ { do: 'comes'; on: boolean } | { do: 'remote'; what: Parameters<RemoteSide['do']>[0] } | /** Where the project of a row is, to open it. */ { do: 'where'; row: string };
export type ShowDone = { ok: true; project?: string; copied?: true; path?: string } | { ok: false; reason: string };
