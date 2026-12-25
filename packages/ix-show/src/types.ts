// A show: several projects, one after the other (plans/artlux-interactive/show-control.md). What the file holds, what everybody sees, and what may be asked.
// The tab in the app, the pages on phones and tablets, and the player all speak these types. No Electron, no DOM and no disk here.

/** When a row gives way to the next one. `signal`: the project says so itself, by the node *Show*. `hand`: somebody presses Next, or an hour comes. */
export type Stays = { for: 'minutes'; n: number } | { for: 'visits'; n: number } | { for: 'signal' } | { for: 'hand' };
export interface Row { id: string; /** The folder of a project, below the folder of the show: `projects/Autumn table`. Forward slashes. */ project: string; stays: Stays; /** Seconds to black, and again to the picture. Absent: that of the show. */ fade?: number; /** Left out while the show plays. */ off?: true }
/** As in ArtLux Show (recurrence.ts): the same words, and the same meaning. */
export interface Recurring { /** "HH:MM", the clock of this PC. */ time: string; days?: number[]; /** "YYYY-MM-DD" */ date?: string; repeat?: 'daily' | 'weekly' | 'once' }
/** Dates, "YYYY-MM-DD", both of them included. */
export interface Span { first: string; /** Absent: only this one day. */ last?: string }
/** `stays`: only in these turns. Absent: as in the list. */
export interface Turn { row: string; stays?: Stays }
export interface Hour extends Recurring {
  id: string;
  /** It comes on no day before the first and on none after the last. Not with *once*. */ first?: string; last?: string;
  /** Black: the screens and the lamps. `turns`: until the next hour only these take turns, in this order, and `start` is the first of them. Absent: the whole list, from this row on. */
  do: { start: string; turns?: Turn[] } | { black: true };
  off?: true;
}
export interface ShowFile {
  format: 1; name: string; rows: Row[]; hours: Hour[];
  after: 'again' | 'stay' | 'black';
  /** On these days it is dark and no hour comes. Afterwards it stays dark until the next hour. */ closed?: Span[];
  /** Minutes that a change waits for a visitor at the most. 0: it does not wait. */ polite: number;
  /** Seconds, 0 to 10. */ fade: number;
}

/** What everybody sees. It changes only when something happens: whoever shows it counts the seconds from `ends`. */
export interface ShowNow {
  /** Goes up with each change. */ rev: number;
  file: ShowFile; plays: boolean; paused: boolean; dark: boolean;
  /** The row that plays, or null: nothing, or black by an hour. */ row: string | null;
  /** The clock of the PC when this was said, in ms. A phone has another clock. */ at: number;
  began: number | null; /** When it gives way. Null: not by a time, or paused. */ ends: number | null; /** Of the minutes, while it is paused. */ left: number | null; visitsLeft: number | null;
  /** It is time, but somebody uses the table: until then at the latest. */ waits: number | null;
  /** Between two rows: the pictures are not those of `row` yet. */ changes: boolean;
  /** What takes turns now, by an hour. Absent: the whole list. */ turns?: Turn[]; /** Today is a closed day. */ closed?: Span;
  /** What the button *Next* would start. Null: black, or nothing. */ next: string | null; /** The next hour, also while the show is stopped. `at` counts, not the time of that hour: after a last day an older hour holds again from 0:00 on. An empty id: none of the file, but a closed day begins, or a last day is over and no hour holds. */ hour: { id: string; at: number } | null;
  /** By row: why it cannot play. It is skipped. */ bad: Record<string, string>;
  /** The names of the projects, by row. */ names: Record<string, string>;
}
export type ShowAsk =
  | { do: 'start'; /** Absent: what is due now. */ row?: string } | { do: 'stop' }
  | { do: 'next' } | { do: 'back' } | { do: 'go'; row: string }
  | { do: 'pause'; on: boolean } | { do: 'dark'; on: boolean }
  /** The list, the hours or the rules. `rev`: what it was made from; refused when somebody else was faster. A row with a project that was not there is refused from a phone. */
  | { do: 'edit'; rev: number; file: ShowFile };
export type ShowAnswer = { ok: true } | { ok: false; reason: string };
