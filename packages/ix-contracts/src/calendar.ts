// The calendar without the clock of the PC: which day comes so many days later, and which day of the week a date is. The pure
// packages may not ask for the time, so the app says once what the wall says, and here one counts on from that.
import type { WallClock } from './nodes.ts';

const DAY = 86_400_000, turn = (v: number, by: number) => ((v % by) + by) % by, two = (v: number) => String(v).padStart(2, '0');
/** As one writes it and as a list sorts it: `2026-12-31`. The month is 1 to 12. */
export const dateText = (year: number, month: number, day: number) => `${String(year).padStart(4, '0')}-${two(month)}-${two(day)}`;

/** Days since 1 March 0000: a year that begins in March has its leap day at the end, so no month needs a case of its own. */
const count = (y: number, m: number, d: number) => { const year = m > 2 ? y : y - 1; return 365 * year + Math.floor(year / 4) - Math.floor(year / 100) + Math.floor(year / 400) + Math.floor((153 * (m > 2 ? m - 3 : m + 9) + 2) / 5) + d - 1; };
function dated(n: number) {
  let year = Math.floor(n / 365.2425) + 1; while (count(year, 3, 1) > n) year--;
  const left = n - count(year, 3, 1), m = Math.floor((5 * left + 2) / 153), month = m < 10 ? m + 3 : m - 9;
  return { year: month > 2 ? year : year + 1, month, day: left - Math.floor((153 * m + 2) / 5) + 1 };
}

/** What stands in a date. Null: it is none, as `2026-02-30`. */
export function dateParts(text: unknown): { year: number; month: number; day: number } | null {
  const m = typeof text === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(text) : null; if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])]; if (month < 1 || month > 12 || day < 1) return null;
  const again = dated(count(year, month, day)); return again.month === month && again.day === day ? again : null;
}
/** So many days later, or earlier. The date must be one (`dateParts`). */
export const daysLater = (date: string, days: number) => { const p = dateParts(date)!, q = dated(count(p.year, p.month, p.day) + days); return dateText(q.year, q.month, q.day); };
/** 1 is Monday, 7 is Sunday. */
export const weekdayOf = (date: string) => { const p = dateParts(date)!; return turn(count(p.year, p.month, p.day) + 2, 7) + 1; };

/** What the clock on the wall says so many ms later, also over midnight. A clock that knew no date still knows none. */
export function clockLater(c: WallClock, by: number): WallClock {
  const ms = c.ms + by, days = Math.floor(ms / DAY);
  return { ms: turn(ms, DAY), day: turn(c.day - 1 + days, 7) + 1, ...(c.date !== undefined && { date: days && dateParts(c.date) ? daysLater(c.date, days) : c.date }) };
}
/** What a test, a help picture and a node without a clock show: a Monday at noon. */
export const NOON: WallClock = { ms: DAY / 2, day: 1, date: '2024-01-01' };
