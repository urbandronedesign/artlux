// The show, as the tab *Show* reads it and writes it: what the app gives, and the words and the edits. Pure.
import { endOf, hourOver, lastOne, nameOf, nonePlays, sayClosed, staysNow } from '@artlux/ix-show';
import type { Hour, Row, ShowAnswer, ShowAsk, ShowFile, ShowNow, Span, Stays, Turn } from '@artlux/ix-show';

/** What the app does for the tab. A new object when something in it changes; the functions stay the same ones. A reason that comes back is shown; an empty one means that the person gave up in a window of the app. */
export interface ShowSide {
  /** The show that is open, whether it plays or not. Null: none. */
  now: ShowNow | null;
  /** *start*: what is not saved is asked for by the app before, in its own window. */
  ask(a: ShowAsk): Promise<ShowAnswer>;
  /** The app asks for a name and a folder. */
  make(): Promise<ShowAnswer>;
  open(): Promise<ShowAnswer>;
  close(): Promise<ShowAnswer>;
  /** One is chosen, and copied into the show if it comes from elsewhere. Its row is made here. `copied`: said to the author. Undo leaves the copy where it is. */
  addProject(): Promise<{ ok: true; project: string; copied?: true } | { ok: false; reason: string }>;
  /** The copy in the show opens on the canvas. The app asks for what is not saved. */
  edit(row: string): Promise<ShowAnswer>;
  /** The address of a small picture of a project. */
  picture?(project: string): string | undefined;
  /** What the assistant has changed in the list, after a click: *Undo* takes it back as well. `n` goes up. */
  theirs?: { n: number; was: ShowFile; is: ShowFile }[];
  /** After a crash: the show goes on by itself at this time (ms, the clock of the PC). `goOn`: now, or not at all. */
  comes?: { at: number };
  /** The same, and its folder is not there yet. In words. */
  waits?: string;
  goOn?(now: boolean): Promise<ShowAnswer>;
  /** Why it does not go on by itself, and the room is dark. *stop* leaves that. */
  gave?: string;
  /** Absent: this app has no remote. */
  remote?: RemoteSide;
}
export interface RemoteSide {
  on: boolean;
  /** Open for the browser of this PC, at this address, and for nobody else. Absent: not, or `on` is. */ here?: string;
  /** Phones and tablets can look, and not press. */ locked: boolean;
  pin: string;
  /** Each network of the PC, the likely one first, VPNs last. `qr`: the address of an image, black on white with its white edge; it holds the address and the PIN. */
  ways: { name: string; address: string; qr: string; vpn?: true }[];
  devices: { id: string; name: string; /** It is connected now. */ here: boolean }[];
  /** It shall be on and is not, because of `trouble`: it is tried again by itself. */ tries?: true;
  /** Why it is not reached, such as a port that is taken. */ trouble?: string;
  /** What to do when a phone cannot reach the PC, in sentences. Absent: the usual ones. */ help?: string[];
  /** Windows asks once, at the first time. Absent: nobody asks. */ asks?: true;
  do(a: { do: 'on'; on: boolean } | { do: 'lock'; on: boolean } | { do: 'pin' } | { do: 'kick'; device: string } | /** The same page in the browser of this PC. Without a network: `on` stays as it is. False: it closes again. */ { do: 'here'; on: boolean }): Promise<ShowAnswer>;
}

// ── words ───────────────────────────────────────────────────────────
const two = (n: number) => String(n).padStart(2, '0');
/** 7:36, or 1:05:00. Rounded up, so that 0:00 is really the end. */
export function leftText(ms: number): string { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`; }
/** Until this row gives way, at the time `t` of the PC. Null: not by a time. */
export const leftOf = (now: ShowNow, t: number): number | null => { const end = endOf(now)?.at ?? now.ends; return now.paused ? now.left : end === null ? null : Math.max(0, end - t); };
/** How far it is, 0 to 1. Null: nobody knows. */
export function partOf(now: ShowNow, t: number): number | null {
  const s = staysNow(now, now.row), left = leftOf(now, t), unit = (v: number) => Math.min(1, Math.max(0, v));
  if (s?.for === 'visits') return now.visitsLeft === null ? null : unit(1 - now.visitsLeft / s.n);
  if (left === null) return null;
  const end = endOf(now)?.at ?? now.ends, all = !now.paused && end !== null && now.began !== null ? end - now.began : s?.for === 'minutes' ? s.n * 60_000 : 0;
  return all > 0 ? unit(1 - left / all) : null;
}
/** The line below the name. `warn`: it is not as one would expect. */
export function tellNow(now: ShowNow, t: number): { text: string; then: string; warn?: string } {
  const left = leftOf(now, t), s = staysNow(now, now.row), e = endOf(now), then = !e ? nameOf(now, now.next) : e.then !== null ? nameOf(now, e.then) : e.closed ? 'closed' : 'black', warn = now.waits !== null && !now.paused ? { warn: `a visitor is at the table: it waits, ${leftText(now.waits - t)} at most` } : {};
  if (now.row === null) return now.closed ? { text: sayClosed(now.closed, dayOf(t)), then: '' } : nonePlays(now) ? { text: 'No project can play', then: '' } : { text: 'Black, by the hours', then };
  if (now.changes) return { text: 'It is coming', then: '' };
  if (now.paused) return { text: left === null ? 'Paused' : `Paused, ${leftText(left)} left`, then };
  if ('warn' in warn) return { text: 'It is time', then, ...warn };
  const text = left !== null ? `${leftText(left)} left` : now.visitsLeft !== null ? `${now.visitsLeft} ${now.visitsLeft === 1 ? 'visit' : 'visits'} left` : s?.for === 'signal' && !lastOne(now) ? 'Until it says so' : now.next === null ? 'It stays' : 'Until you press Next';
  return { text, then };
}
/** 9, 9.30, 0930 and 9:30 are hours. Null: it is none. */
export function timeOf(text: string): string | null { const m = /^\s*(\d{1,2})(?:\s*[:.,hH]?\s*(\d{2}))?\s*[hH]?\s*$/.exec(text), h = Number(m?.[1]), min = Number(m?.[2] ?? 0); return m && h < 24 && min < 60 ? `${two(h)}:${two(min)}` : null; }
/** 9:00, as one says it. */
export const timeText = (t: string) => t.replace(/^0(?=\d:)/, '');
/** Monday first, as `days` counts: 0 is Sunday. */
export const DAYS: [number, string, string][] = [[1, 'Mon', 'Monday'], [2, 'Tue', 'Tuesday'], [3, 'Wed', 'Wednesday'], [4, 'Thu', 'Thursday'], [5, 'Fri', 'Friday'], [6, 'Sat', 'Saturday'], [0, 'Sun', 'Sunday']];
export type When = 'daily' | 'weekly' | 'once';
/** As in ArtLux Show: without a word, the days say it. */
export const whenOf = (h: Hour): When => h.repeat ?? (h.days?.length ? 'weekly' : 'daily');
/** "2026-12-25", by the clock of this PC. */
export const dayOf = (t: number): string => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
/** What is wrong with an hour, in words. Null: nothing. */
export function wrongHour(now: ShowNow, h: Hour, at: number): string | null {
  if ('start' in h.do) {
    // One that cannot play is skipped: only when none is left does nothing happen.
    const ids = h.do.turns?.map(t => t.row) ?? [h.do.start], why = ids.map(id => { const r = now.file.rows.find(r => r.id === id); return !r ? 'Its project is not in the list any more' : r.off ? 'Its project is left out' : Object.hasOwn(now.bad, id) ? 'Its project cannot play' : null; });
    if (why.every(w => w !== null)) return why.length > 1 ? 'None of its projects can play' : why[0]!;
  }
  return whenOf(h) === 'weekly' && !h.days?.length ? 'No day is chosen: it is every day' : hourOver(h, at) ? 'It is over' : null;
}

// ── edits: each gives a new file ────────────────────────────────────
const fresh = (l: readonly { id: string }[], word: string) => { for (let n = l.length + 1; ; n++) if (!l.some(x => x.id === `${word}${n}`)) return `${word}${n}`; };
export const withRow = (f: ShowFile, id: string, change: Partial<Row>): ShowFile => ({ ...f, rows: f.rows.map(r => (r.id === id ? tidy({ ...r, ...change }) : r)) });
export const withHour = (f: ShowFile, id: string, change: Partial<Hour>): ShowFile => ({ ...f, hours: f.hours.map(h => (h.id === id ? tidy({ ...h, ...change }) : h)) });
/** What is not there is not written. */
const tidy = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
export function addRow(f: ShowFile, project: string, after?: string): ShowFile {
  const at = after === undefined ? -1 : f.rows.findIndex(r => r.id === after), like = f.rows[at], row: Row = { ...(like ?? { stays: { for: 'minutes', n: 15 } }), id: fresh(f.rows, 'row'), project };
  return { ...f, rows: at < 0 ? [...f.rows, row] : f.rows.toSpliced(at + 1, 0, row) };
}
/** `to`: the place it has afterwards, from 0. */
export function moveRow(f: ShowFile, id: string, to: number): ShowFile {
  const r = f.rows.find(r => r.id === id), rest = f.rows.filter(r => r.id !== id), at = Math.min(rest.length, Math.max(0, to));
  return !r || f.rows[at]?.id === id ? f : { ...f, rows: rest.toSpliced(at, 0, r) };
}
export function addHour(f: ShowFile): ShowFile {
  const last = f.hours.map(h => h.time).sort().at(-1), hour = last === undefined ? 9 : Math.min(23, Number(last.slice(0, 2)) + 1), row = f.rows.find(r => !r.off);
  return { ...f, hours: [...f.hours, { id: fresh(f.hours, 'hour'), time: `${two(hour)}:00`, repeat: 'daily', do: row ? { start: row.id } : { black: true } }] };
}
/** From this hour on only these take turns. The first of them is the one that starts. */
export const withTurns = (f: ShowFile, id: string, change: (l: Turn[]) => Turn[]): ShowFile => ({ ...f, hours: f.hours.map(h => { if ('black' in h.do || h.id !== id) return h; const turns = change(h.do.turns ?? [{ row: h.do.start }]); return turns.length ? { ...h, do: { start: turns[0]!.row, turns } } : h; }) });
/** `was` null: a new one. `is` null: it goes. The last of them takes the list with it. */
export function withClosed(f: ShowFile, was: Span | null, is: Span | null): ShowFile {
  const { closed = [], ...rest } = f, l = was ? closed.flatMap(c => (same(c, was) ? (is ? [is] : []) : [c])) : is ? [...closed, is] : closed;
  return l.length ? { ...rest, closed: l } : rest;
}
export const removeHour = (f: ShowFile, id: string): ShowFile => ({ ...f, hours: f.hours.filter(h => h.id !== id) });
/** As one reads a day. Those at the same time keep their order. */
export const byTime = (l: readonly Hour[]): Hour[] => [...l].sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
export const staysAs = (kind: Stays['for'], was: Stays): Stays => (kind === 'minutes' ? { for: kind, n: 'n' in was && was.for === kind ? was.n : 15 } : kind === 'visits' ? { for: kind, n: 'n' in was && was.for === kind ? was.n : 3 } : { for: kind });

// ── one after the other, and undo ───────────────────────────────────
export interface Steps { back: { was: ShowFile; is: ShowFile }[]; forth: { was: ShowFile; is: ShowFile }[]; busy: Promise<unknown>; /** Of those of the assistant. */ seen: number }
export const newSteps = (): Steps => ({ back: [], forth: [], busy: Promise.resolve(), seen: 0 });
/** What was read from a file has the same things in another order. */
export function same(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return Object.is(a, b);
  const k = Object.keys(a), of = (o: object, x: string) => (o as Record<string, unknown>)[x];
  return Array.isArray(a) === Array.isArray(b) && k.length === Object.keys(b).length && k.every(x => Object.hasOwn(b, x) && same(of(a, x), of(b, x)));
}
/** Only when it is still how the show is: something later has made the older ones useless. */
export function takeTheirs(steps: Steps, { now, theirs = [] }: Pick<ShowSide, 'now' | 'theirs'>): void {
  const fresh = theirs.filter(t => t.n > steps.seen), last = fresh.at(-1);
  if (!last || !now) return;
  steps.seen = last.n;
  if (!same(last.is, now.file)) return;
  steps.back = [...steps.back, ...fresh.map(({ was, is }) => ({ was, is }))].slice(-100); steps.forth = [];
}
type Change = (f: ShowFile) => ShowFile;
/** Each edit is made from what the show is when its turn comes. `until`: waits until the show has this file. */
export function send(steps: Steps, side: () => ShowSide, until: (file: ShowFile) => Promise<void>, what: Change | 'undo' | 'redo'): Promise<string | null> {
  const go = async (): Promise<string | null> => {
    takeTheirs(steps, side());
    const s = side(), now = s.now, step = what === 'undo' ? steps.back.at(-1) : what === 'redo' ? steps.forth.at(-1) : undefined;
    if (!now) return 'No show is open';
    if (typeof what === 'string') {
      if (!step) return null;
      if (!same(now.file, what === 'undo' ? step.is : step.was)) { steps.back = []; steps.forth = []; return 'The show was changed elsewhere, so this cannot be undone'; }
    }
    const next = typeof what === 'string' ? (what === 'undo' ? step!.was : step!.is) : what(now.file);
    if (same(next, now.file)) return null;
    const r = await s.ask({ do: 'edit', rev: now.rev, file: next });
    if (!r.ok) return r.reason;
    if (what === 'undo') steps.forth.push(steps.back.pop()!); else if (what === 'redo') steps.back.push(steps.forth.pop()!); else { steps.back = [...steps.back.slice(-99), { was: now.file, is: next }]; steps.forth = []; }
    await until(next);
    return null;
  };
  const r = steps.busy.then(go).catch((e: unknown) => (e instanceof Error ? e.message : String(e)));
  steps.busy = r;
  return r;
}
