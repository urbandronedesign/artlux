// The hours of a show. When one comes is Show's to say (show.js); here the nearest of several is taken, and the first, last and closed days are laid over it. The clock is always handed in, in ms.
import { describeRepeat, describeWhen, isSpent, lastOccurrence, nextOccurrence, parseHM, parseYMD, repeatOf } from './show.js';
import type { Hour, Recurring, ShowFile, Span, Turn } from './types.ts';

/** `hour.id` is empty when it is none of the file: a closed day begins, or the last day of an hour is over. */
export interface Came { hour: Hour; at: number }
interface Shut { from: number; to: number }
const NIGHT: Hour = { id: '', time: '00:00', do: { black: true } };
/** Those that count: switched on, and with a row that is switched on. */
const live = (f: ShowFile): Hour[] => f.hours.filter(h => { if (h.off) return false; const to = h.do; return 'black' in to || (to.turns ?? [{ row: to.start }]).some(t => f.rows.some(r => r.id === t.row && !r.off)); });
/** 0:00 of this day, or of the one after it. */
const start = (day: string, more = 0): number => { const [y, m, d] = parseYMD(day)!; return new Date(y, m, d + more).getTime(); };
const until = (h: { last?: string }) => (h.last === undefined ? Infinity : start(h.last, 1));
/** From 0:00 to 0:00, in their order; those that touch are one. */
function closings(f: ShowFile): Shut[] {
  const out: Shut[] = [];
  for (const c of (f.closed ?? []).map(c => ({ from: start(c.first), to: start(c.last ?? c.first, 1) })).sort((a, b) => a.from - b.from)) { const l = out.at(-1); if (l && c.from <= l.to) l.to = Math.max(l.to, c.to); else out.push(c); }
  return out;
}
const shut = (l: Shut[], t: number) => l.find(c => t >= c.from && t < c.to);
/** The next time of one hour on a day when it may come. */
function nextOf(h: Hour, at: number, closed: Shut[]): number | null {
  // A moment before 0:00, so that an hour at 0:00 counts.
  for (let from = h.first === undefined ? at : Math.max(at, start(h.first) - 1), n = 0; n <= closed.length; n++) {
    const t = nextOccurrence(h, new Date(from)), c = t === null ? undefined : shut(closed, t);
    if (t === null || t >= until(h)) return null;
    if (!c) return t;
    from = c.to - 1;
  }
  return null;
}
/** After closed days nothing begins by itself, but a show to which no hour comes has nobody else to begin it. */
function goOn(f: ShowFile, all: Hour[], at: number, closed: Shut[]): Came[] {
  const row = f.rows.find(r => !r.off);
  return row && !all.some(h => nextOf(h, at - 1, closed) !== null) ? [{ hour: { ...NIGHT, do: { start: row.id } }, at }] : [];
}
/** Show forgets a single date after 8 days. Here it holds until something else comes, or a PC that starts in the second week would show another thing than one that was left on. */
function lastOf(h: Hour, at: number): number | null {
  if (repeatOf(h) !== 'once') return lastOccurrence(h, new Date(at));
  const day = parseYMD(h.date ?? ''), min = parseHM(h.time);
  if (!day || min === null) return null;
  const [y, m, d] = day, hours = Math.floor(min / 60), t = new Date(y, m, d, hours, min % 60).getTime();
  return t <= at ? t : null;
}
const same = (a: Hour, b: Hour) => JSON.stringify(a.do) === JSON.stringify(b.do);
/** The one in effect: it came last, now or before. Two at the same minute: the upper one, as in Show. */
export function lastHour(f: ShowFile, at: number): Came | null {
  const all = live(f), closed = closings(f), ends = all.map(until).filter(e => e <= at), end = ends.length ? Math.max(...ends) : null, came: Came[] = [];
  // One that would have come on a closed day is not looked for further back: the closed day came later and holds.
  for (const hour of all) { if (at >= until(hour)) continue; const t = lastOf(hour, at); if (t !== null && (hour.first === undefined || t >= start(hour.first)) && !shut(closed, t)) came.push({ hour, at: t }); }
  const c = closed.findLast(c => c.from <= at);
  if (c) came.push({ hour: NIGHT, at: c.from }, ...c.to <= at ? goOn(f, all, c.to, closed) : []);
  let best: Came | null = null;
  for (const c of came) if (!best || c.at > best.at) best = c;
  if (!best) return all.some(h => (h.first ?? h.last) !== undefined) ? { hour: NIGHT, at: end ?? 0 } : null;
  if (end === null || end <= best.at) return best;
  // The last day of the one before is over, so this older one holds again: from 0:00 on, if that is a change.
  const was = lastHour(f, end - 1);
  return { hour: best.hour, at: was && same(was.hour, best.hour) ? was.at : end };
}
/** The one that comes next, after now. */
export function nextHour(f: ShowFile, at: number): Came | null {
  const all = live(f), closed = closings(f), come: Came[] = [];
  for (const hour of all) { const t = nextOf(hour, at, closed); if (t !== null) come.push({ hour, at: t }); }
  // They are in order, so the first one that is too late ends it: a show can have hundreds.
  for (const c of closed) { if (c.from > at) { come.push({ hour: NIGHT, at: c.from }); break; } if (c.to > at) come.push(...goOn(f, all, c.to, closed)); }
  const best = come.reduce<Came | null>((a, c) => (!a || c.at < a.at ? c : a), null);
  for (const e of [...new Set(all.map(until))].filter(e => e > at && e < (best?.at ?? Infinity)).sort((a, b) => a - b)) { const is = lastHour(f, e); if (is?.at === e) return is; }
  return best;
}
/** The closed days that this moment lies in, as in the file. */
export const closedOn = (f: ShowFile, at: number): Span | null => f.closed?.find(c => at >= start(c.first) && at < start(c.last ?? c.first, 1)) ?? null;
/** Who takes turns after this hour. Null: the whole list. */
export const turnsOf = (f: ShowFile, hour: string | null): Turn[] | null => { const d = hour ? f.hours.find(h => h.id === hour && !h.off)?.do : undefined; return d && 'start' in d && d.turns ? d.turns : null; };
/** "every day", "Mon Wed from 2026-06-01", "once on 2026-06-20": the words of Show. */
export const sayRepeat = (h: Recurring & Partial<Span>): string => `${describeRepeat(h)}${h.first === undefined ? '' : ` from ${h.first}`}${h.last === undefined ? '' : ` to ${h.last}`}`;
/** "today 18:00", "tomorrow 09:00", "Mon 09:00". */
export const sayWhen = (t: number | null, at: number): string => describeWhen(t, new Date(at));
/** *Once* and that is over, or its last day is. */
export const hourOver = (h: Recurring & Partial<Span>, at: number): boolean => isSpent(h, new Date(at)) || at >= until(h);
