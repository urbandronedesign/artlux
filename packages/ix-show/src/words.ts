// The show in words, the same on the PC and on a phone. Only from what is handed in: a phone has another clock, and may be set to another country, so `today` is that of the PC.
import type { Hour, ShowFile, ShowNow, Span, Stays, Turn } from './types.ts';

export const nameOf = (now: Pick<ShowNow, 'names' | 'file'>, row: string | null): string => (row === null ? '' : Object.hasOwn(now.names, row) ? now.names[row]! : now.file.rows.find(r => r.id === row)?.project.split('/').pop() ?? 'A project that is gone');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "24 to 26 December". The year only when it is not that of `today`. */
export function sayDays({ first, last = first }: Span, today: string): string {
  const [y, m, d] = first.split('-').map(Number), [ly, lm, ld] = last.split('-').map(Number), end = `${ld} ${MONTHS[lm! - 1]}${ly === Number(today.slice(0, 4)) ? '' : ` ${ly}`}`;
  return first === last ? end : y !== ly ? `${d} ${MONTHS[m! - 1]} ${y} to ${ld} ${MONTHS[lm! - 1]} ${ly}` : m !== lm ? `${d} ${MONTHS[m! - 1]} to ${end}` : `${d} to ${end}`;
}
/** "from 1 June to 31 August". Empty: on all days. */
export const sayOnly = ({ first, last }: Partial<Span>, today: string): string => (first !== undefined ? (last === first ? `only ${sayDays({ first }, today)}` : `from ${sayDays({ first, ...(last !== undefined && { last }) }, today)}`) : last !== undefined ? `until ${sayDays({ first: last }, today)}` : '');
export const sayClosed = ({ last }: Span, today: string): string => (last === undefined || last <= today ? 'Closed today' : `Closed until ${sayDays({ first: last }, today)}`);
/** Those that are not over, the nearest first. */
export const closedDays = (f: ShowFile, today: string): Span[] => (f.closed ?? []).filter(c => (c.last ?? c.first) >= today).sort((a, b) => (a.first < b.first ? -1 : 1));
export const sayStays = (s: Stays): string => (s.for === 'minutes' ? `${+s.n.toFixed(2)} min` : s.for === 'visits' ? `${s.n} ${s.n === 1 ? 'visit' : 'visits'}` : s.for === 'signal' ? 'until it says so' : 'until Next');
/** What an hour does: "Autumn table 10 min, Night", or one name, or black. */
export const sayDo = (now: Pick<ShowNow, 'names' | 'file'>, { do: d }: Pick<Hour, 'do'>): string => ('black' in d ? 'black' : (d.turns ?? [{ row: d.start }] as Turn[]).map(t => nameOf(now, t.row) + (t.stays ? ` ${sayStays(t.stays)}` : '')).join(', '));
