// A show that comes from a disk or from a phone may hold anything. What passes here is whole, within limits, and names nothing outside of its folder.
import { parseHM, parseYMD, repeatOf } from './show.js';
import type { Hour, Row, ShowFile, Span, Stays, Turn } from './types.ts';

export type Checked = { ok: true; file: ShowFile } | { ok: false; reason: string };
export const LIMITS = { rows: 200, hours: 200, closed: 200, /** Of all hours together: it keeps show.json far below what `readShow` takes. */ turns: 2000, name: 120, path: 240, deep: 8, minutes: [0.1, 10080], visits: [1, 1000], polite: [0, 120], fade: [0, 10] } as const;

class Wrong extends Error {}
const no = (reason: string): never => { throw new Wrong(reason); };
type Any = Record<string, unknown>;
const thing = (x: unknown, what: string): Any => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Any) : no(`${what} cannot be read.`));
const list = (x: unknown, what: string, most: number): unknown[] => (!Array.isArray(x) ? no(`${what} cannot be read.`) : x.length > most ? no(`${what} has ${x.length} lines, ${most} at most.`) : x);
const number = (x: unknown, what: string, [least, most]: readonly [number, number], whole = false): number => (typeof x === 'number' && x >= least && x <= most && (!whole || Number.isInteger(x)) ? x : no(`${what} must be ${whole ? 'a whole number' : 'a number'} from ${least} to ${most}.`));
/** They are the keys of `bad` and `names`: `constructor` would be there already. */
const id = (x: unknown, what: string, seen: Set<string>): string => {
  if (typeof x !== 'string' || !/^[A-Za-z0-9][\w-]{0,63}$/.test(x) || x in {}) return no(`${what} has no valid id.`);
  if (seen.has(x)) no(`${what} has the same id as another one.`);
  seen.add(x);
  return x;
};
const off = (x: Any, what: string): { off?: true } => (x.off === undefined || x.off === false ? {} : x.off === true ? { off: true } : no(`${what}: "off" must be yes or no.`));

/** Below the folder of the show, with forward slashes, and possible on Windows, macOS and Linux: the folder is carried from one to the other. */
export function isProjectPath(p: unknown): p is string {
  if (typeof p !== 'string' || !p || p.length > LIMITS.path) return false;
  const way = p.split('/');
  // A dot in front: hidden, or a copy that is not finished.
  return way.length <= LIMITS.deep && way.every(s => /^[^\\/:*?"<>|\x00-\x1f]+$/.test(s) && !/^[. ]|[. ]$/.test(s) && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s));
}
function stays(x: unknown, what: string): Stays {
  const s = thing(x, `${what}: how long it stays`);
  if (s.for === 'minutes') return { for: 'minutes', n: number(s.n, `${what}: the minutes`, LIMITS.minutes) };
  if (s.for === 'visits') return { for: 'visits', n: number(s.n, `${what}: the visits`, LIMITS.visits, true) };
  return s.for === 'signal' || s.for === 'hand' ? { for: s.for } : no(`${what}: how long it stays is not known here.`);
}
function row(x: unknown, n: number, seen: Set<string>): Row {
  const what = `Row ${n + 1}`, r = thing(x, what);
  if (!isProjectPath(r.project)) no(`${what}: its project must be a folder inside the folder of the show.`);
  return { id: id(r.id, what, seen), project: r.project as string, stays: stays(r.stays, what), ...r.fade !== undefined && { fade: number(r.fade, `${what}: the fade`, LIMITS.fade) }, ...off(r, what) };
}
function date(x: unknown, what: string): string {
  const d = typeof x === 'string' ? parseYMD(x) : null, long = d && [31, d[0] % 4 === 0 && (d[0] % 100 !== 0 || d[0] % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][d[1]]!;
  // Show would take 31 June for 1 July.
  return !d || d[2] > long! ? no(`${what}: this date does not exist.`) : x as string;
}
const inOrder = (first: string | undefined, last: string | undefined, what: string): void => { if (first !== undefined && last !== undefined && last < first) no(`${what}: the last day is before the first.`); };
function span(x: unknown, n: number): Span {
  const what = `Closed days ${n + 1}`, s = thing(x, what), first = date(s.first, what), last = s.last === undefined ? undefined : date(s.last, what);
  inOrder(first, last, what);
  return { first, ...last !== undefined && last !== first && { last } };
}
function turns(x: unknown, start: string, what: string, rows: Set<string>): Turn[] {
  const out = list(x, `${what}: who takes turns`, LIMITS.rows).map((t): Turn => {
    const o = thing(t, `${what}: who takes turns`);
    return typeof o.row === 'string' && rows.has(o.row) ? { row: o.row, ...o.stays !== undefined && { stays: stays(o.stays, what) } } : no(`${what}: a project that takes turns is not in the list.`);
  });
  if (new Set(out.map(t => t.row)).size !== out.length) no(`${what}: a project takes turns twice.`);
  return out[0]?.row === start ? out : no(`${what}: the project it starts must be the first of those that take turns.`);
}
function hour(x: unknown, n: number, seen: Set<string>, rows: Set<string>): Hour {
  const what = `Hour ${n + 1}`, h = thing(x, what), minutes = typeof h.time === 'string' ? parseHM(h.time) : null;
  if (minutes === null) return no(`${what}: the time must be like 09:00.`);
  const two = (v: number) => String(v).padStart(2, '0'), out: Hour = { id: id(h.id, what, seen), time: `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`, do: { black: true }, ...off(h, what) };
  if (h.days !== undefined) {
    const days = list(h.days, `${what}: its days`, 7);
    if (days.some(d => !Number.isInteger(d) || (d as number) < 0 || (d as number) > 6) || new Set(days).size !== days.length) no(`${what}: its days cannot be read.`);
    out.days = days as number[];
  }
  if (h.date !== undefined && h.date !== '') {
    out.date = date(h.date, what);
  }
  if (h.repeat !== undefined) { if (h.repeat !== 'daily' && h.repeat !== 'weekly' && h.repeat !== 'once') return no(`${what}: how often it comes is not known here.`); out.repeat = h.repeat; }
  if (repeatOf(out) === 'once' && !out.date) no(`${what}: it comes once, so it needs a date.`);
  for (const k of ['first', 'last'] as const) if (h[k] !== undefined) out[k] = date(h[k], what);
  if (repeatOf(out) === 'once' && (out.first ?? out.last) !== undefined) no(`${what}: it comes once, so it has no first and no last day.`);
  inOrder(out.first, out.last, what);
  const d = thing(h.do, `${what}: what it does`);
  if (d.black !== true) { if (typeof d.start !== 'string' || !rows.has(d.start)) return no(`${what}: the project it starts is not in the list.`); out.do = { start: d.start, ...d.turns !== undefined && { turns: turns(d.turns, d.start, what, rows) } }; }
  return out;
}
/** Only what the format knows is taken along. The reason is a whole sentence for the operator. */
export function checkShow(x: unknown): Checked {
  try {
    const f = thing(x, 'This show');
    if (f.format !== 1) return { ok: false, reason: typeof f.format === 'number' && f.format > 1 ? 'This show was made by a newer version of the app.' : 'This is not a show.' };
    if (typeof f.name !== 'string' || !f.name.trim() || f.name.length > LIMITS.name || /[\x00-\x1f]/.test(f.name)) return { ok: false, reason: `The show needs a name of 1 to ${LIMITS.name} letters.` };
    if (f.after !== 'again' && f.after !== 'stay' && f.after !== 'black') return { ok: false, reason: 'What comes after the last row is not known here.' };
    const ids = new Set<string>(), rows = list(f.rows, 'The list', LIMITS.rows).map((r, n) => row(r, n, ids)), hourIds = new Set<string>(), closed = f.closed === undefined ? [] : list(f.closed, 'The list of closed days', LIMITS.closed).map(span);
    const hours = list(f.hours, 'The list of hours', LIMITS.hours).map((h, n) => hour(h, n, hourIds, ids)), all = hours.reduce((n, h) => n + ('start' in h.do ? h.do.turns?.length ?? 0 : 0), 0);
    if (all > LIMITS.turns) no(`The hours name ${all} projects that take turns, ${LIMITS.turns} at most in all of them together.`);
    return { ok: true, file: { format: 1, name: f.name, rows, hours, after: f.after, polite: number(f.polite, 'The wait for a visitor', LIMITS.polite), fade: number(f.fade, 'The fade', LIMITS.fade), ...closed.length > 0 && { closed } } };
  } catch (e) { if (e instanceof Wrong) return { ok: false, reason: e.message }; throw e; }
}
export const newShow = (name: string): ShowFile => ({ format: 1, name, rows: [], hours: [], after: 'again', polite: 5, fade: 1 });
/** Projects that the list did not have before: a phone may not add any. */
export const newProjects = (before: ShowFile, after: ShowFile): string[] => { const had = new Set(before.rows.map(r => r.project)); return [...new Set(after.rows.map(r => r.project))].filter(p => !had.has(p)); };
/** The list without this row. It leaves the turns too; an hour that would start nothing any more goes with it. */
export const dropRow = (f: ShowFile, id: string): ShowFile => ({ ...f, rows: f.rows.filter(r => r.id !== id), hours: f.hours.flatMap((h): Hour[] => {
  if ('black' in h.do) return [h];
  const turns = h.do.turns?.filter(t => t.row !== id), first = turns ? turns[0]?.row : h.do.start === id ? undefined : h.do.start;
  return first === undefined ? [] : [{ ...h, do: { start: first, ...turns && { turns } } }];
}) });
/** The hours that `dropRow` takes away with it. */
export const hoursLost = (f: ShowFile, id: string): Hour[] => { const left = new Set(dropRow(f, id).hours.map(h => h.id)); return f.hours.filter(h => !left.has(h.id)); };
