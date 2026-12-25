// What goes between the page and its server. No Node and no DOM here: both sides read it.
import type { Comes as ByClock, End, ShowAsk, ShowNow } from '@artlux/ix-show';

/** The clock of the PC, sent with everything: a phone has another clock, and may be set to another country. */
export interface Clock { /** ms */ clock: number; /** "YYYY-MM-DD HH:MM" as somebody at the PC reads it. */ wall: string; /** What the clock does next. */ comes: Comes | null; /** What ends the row that plays. */ end: End | null }
/** In words of the PC: "tomorrow 09:00" is another day on a phone that is set to another country. */
export interface Comes extends ByClock { when: string }
export interface Said extends Clock { /** Null: no show is open on the PC. */ now: ShowNow | null; locked: boolean; /** The name of this phone. */ you: string; /** Of this run of the app and this show: `rev` begins again with each. An edit says it too. */ run: string; /** The files of the page that this server has. Another one than those that are open: the page loads itself again. */ page: string }
/** `clock`: what the page took for the clock of the PC when the finger pressed. A press that comes late is not done any more. */
export interface Press { ask: Exclude<ShowAsk, { do: 'edit' }> | SlimEdit; clock: number; run: string }
/** Of the file only what a phone can change. An hour that is as it was is only its `id`: with many turns the whole of them is large. */
export interface SlimEdit { do: 'edit'; rev: number; file: { rows: unknown[]; hours: unknown[] } }
/** `lost`: somebody else changed the list or the hours first. */
export type Reply = { ok: true } | { ok: false; reason: string; lost?: true };
export type Paired = { ok: true } | { ok: false; why: 'wrong'; left: number } | { ok: false; why: 'wait'; seconds: number } | { ok: false; why: 'closed' | 'full' };
