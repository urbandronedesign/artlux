// What a show does from Monday to Sunday, in plain words. Not worked out from the file: the file is played, by the player of the app and with a clock of our own, so what is said here is what will happen.
import { createPlayer, hourOver } from '@artlux/ix-show';
import type { Hour, Row, ShowDo, ShowFile, Span, Stays, Turn } from '@artlux/ix-show';
import { quote } from './text.ts';
import { clock, DAY, momentOf, nextDay, sayDate, sayDays, sayPeriod, weekday, WEEK, ymd } from './when.ts';

const MIN = 60_000, MOST = 40_000;
/** `row` null: dark. `hour`: an hour began it. `cut`: an hour ended it, after so many of its minutes. */
export interface Part { row: string | null; /** Who takes turns with it. Null: the whole list. */ turns: Turn[] | null; from: number; to: number; hour: boolean; cut?: { after: number; of: number } }
/** The parts of a time, nobody at the table. Null: it changes far too often to be told. */
export function played(file: ShowFile, from: number, to: number): Part[] | null {
  const p = createPlayer({ file, at: from }), out: Part[] = [];
  const carry = (todo: ShowDo[], at: number): void => { for (const d of todo) { if (d.do === 'change' || d.do === 'black') carry(p.tell({ is: 'changed', id: d.id }, at), at); else if (d.do === 'check') carry(p.tell({ is: 'checked', row: d.row, reason: null }, at), at); } };
  const s = p.ask({ do: 'start' }, from);
  if (!s.answer.ok) return [];
  carry(s.todo, from);
  const turns = () => p.now().turns ?? null, as = (l: Turn[] | null) => JSON.stringify(l);
  out.push({ row: p.now().row, turns: turns(), from, to, hour: false });
  for (let n = 0, at = from; n < MOST; n++) {
    const was = p.now(), hour = was.hour?.at ?? Infinity, next = Math.min(was.ends ?? Infinity, hour);
    if (next >= to) return out;
    at = next; carry(p.tell({ is: 'tick' }, at), at);
    const is = p.now(), last = out.at(-1)!;
    // An hour for what plays already is not seen, only its time begins again.
    if (is.row === last.row && (is.row === null || as(turns()) === as(last.turns)) && (hour !== at || is.row === null || file.rows.find(r => r.id === is.row)?.stays.for === 'hand')) continue;
    last.to = at;
    if (hour === at && is.row !== last.row && was.ends !== null && was.ends > at) last.cut = { after: (at - was.began!) / MIN, of: (was.ends - was.began!) / MIN };
    out.push({ row: is.row, turns: turns(), from: at, to, hour: hour === at });
  }
  return null;
}
const num = (n: number) => String(Math.round(n * 10) / 10), min = (n: number) => `${num(n)} ${n === 1 ? 'minute' : 'minutes'}`;
export const sayStays = ({ stays: s }: { stays: Stays }): string => (s.for === 'minutes' ? min(s.n) : s.for === 'visits' ? (s.n === 1 ? 'until a visit has ended' : `until ${s.n} visits have ended`) : s.for === 'signal' ? 'until it says so itself' : 'until somebody presses Next');

/** Lines for the person: the week, the special dates, and what they should look at. */
export function daysOf(file: ShowFile, name: (row: Row) => string, now: number): string[] {
  const rows = file.rows.filter(r => !r.off), say = (id: string) => quote(name(file.rows.find(r => r.id === id)!), 60), used = new Set<string>(), looks = new Set<string>(), use = (id: string) => { used.add(id); return say(id); };
  if (!rows.length) return ['No project is in the list.'];
  /** How the order goes on from this row, when no hour comes. */
  const order = (id: string, turns: Turn[] | null = null): string => {
    const on = turns ? turns.flatMap(t => { const r = file.rows.find(r => r.id === t.row)!; return r.off ? [] : [{ ...r, stays: t.stays ?? r.stays }]; }) : rows, i = on.findIndex(r => r.id === id), list = [...on.slice(i), ...(file.after === 'again' ? on.slice(0, i) : [])], stop = list.findIndex(r => r.stays.for === 'hand'), all = stop < 0 ? list : list.slice(0, stop + 1);
    if (i < 0 || on.length === 1) return use(id);
    if (all.length === 1 && stop === 0) return use(id);
    const end = stop >= 0 ? ', and there it stays' : file.after === 'again' ? ', and again' : file.after === 'black' ? ', then dark' : ', and the last one stays';
    return `in turn: ${all.map(r => `${use(r.id)}${r.stays.for === 'hand' ? '' : ` ${sayStays(r)}`}`).join(', ')}${end}`;
  };
  const time = (t: number, d0: number, d1: number) => (t >= d1 ? '24:00' : t <= d0 ? '00:00' : clock(new Date(t).getHours() * 60 + new Date(t).getMinutes()));
  /** `d`: the day, as a date. `gap`, `never`: hears of what to look at. */
  function dayText(parts: Part[], d: string, on2: (what: string) => void): string {
    const d0 = momentOf(d), d1 = momentOf(nextDay(d)), of = parts.filter(p => p.to > d0 && p.from < d1), stretches: Part[][] = [];
    for (const p of of) if (p.hour || p.row === null || !stretches.length || stretches.at(-1)!.at(-1)!.row === null) stretches.push([p]); else stretches.at(-1)!.push(p);
    const words: string[] = [], lit = stretches.filter(s => s[0]!.row !== null);
    if (!lit.length) return 'dark all day';
    for (const s of lit) {
      const f = s[0]!, l = s.at(-1)!, r = f.turns?.find(t => t.row === f.row)?.stays ?? file.rows.find(r => r.id === f.row)!.stays, span = (a: Part, b = a) => `${time(a.from, d0, d1)} to ${time(b.to, d0, d1)}`;
      // From the evening before: where it is at midnight is another place each day, so the order is told from the top.
      const more = f.from < d0 && s.length > 1 && file.after === 'again';
      if (s.length > 1 && (s.length > 3 || more)) words.push(`${span(f, l)} ${order(more ? f.turns?.find(t => rows.some(r => r.id === t.row))?.row ?? rows[0]!.id : f.row!, f.turns)}`);
      else if (s.length === 1 && (r.for === 'visits' || r.for === 'signal')) words.push(`${span(f)} ${order(f.row!, f.turns)}`);
      else for (const p of s) words.push(`${span(p)} ${use(p.row!)}`);
      for (const p of s) if (p.cut && p.to < d1) on2(`at ${time(p.to, d0, d1)} ${say(p.row!)} ends after ${num(p.cut.after)} of its ${min(p.cut.of)}`);
    }
    // One black after another is one gap.
    for (let i = 1; i < stretches.length - 1; i++) if (stretches[i]![0]!.row === null && stretches[i - 1]![0]!.row !== null) { let k = i; while (k < stretches.length - 1 && stretches[k]![0]!.row === null) k++; if (stretches[k]![0]!.row !== null) on2(`it is dark from ${time(stretches[i]![0]!.from, d0, d1)} to ${time(stretches[k]![0]!.from, d0, d1)}`); }
    return words.join('; ') + (lit.length < stretches.length ? '; otherwise dark' : '');
  }
  const out: string[] = [], hours = file.hours.filter(h => !h.off), weekly = hours.filter(h => h.repeat !== 'once'), once = hours.filter(h => h.repeat === 'once' && !hourOver(h, now));
  if (!hours.length) out.push(`There are no hours. After "Start the show" it plays ${order(rows[0]!.id)}.`);
  // From one first or last day to the next the week is the same one.
  const today = ymd(new Date(now)), edges = [...new Set(weekly.flatMap(h => [h.first ?? today, h.last === undefined ? today : nextDay(h.last)]))].filter(d => d > today).sort(), times = weekly.length ? [today, ...edges].slice(0, 12) : [];
  for (const [i, from] of times.entries()) {
    const end = edges[i], last = end === undefined ? undefined : nextDay(end, -1), when = edges.length ? sayPeriod(i ? from : undefined, last) : '', big = (s: string) => s && s[0]!.toUpperCase() + s.slice(1);
    const hours = weekly.filter(h => (h.first ?? '') <= from && (h.last ?? '9') >= from).map(({ first: _, last: __, ...h }): Hour => h), here = last === undefined ? WEEK : WEEK.filter(w => { for (let d = from, n = 0; d <= last && n < 7; d = nextDay(d), n++) if (weekday(d) === w) return true; return false; });
    if (!hours.length) { out.push(`${big(when)}: dark.`); continue; }
    // A whole week, and one in which no clock is changed: that day would have another length than all the others.
    let first = nextDay(today, 1); while (weekday(first) !== 1) first = nextDay(first);
    while (momentOf(nextDay(first, 7)) - momentOf(nextDay(first, -7)) !== 14 * DAY * MIN) first = nextDay(first, 7);
    const { closed: _, ...open } = file, parts = played({ ...open, hours }, momentOf(nextDay(first, -7)), momentOf(nextDay(first, 7)));
    if (!parts) return ['The projects change so often that the week cannot be told. Give them more time.'];
    const by = new Map<string, number[]>(), seen = new Map<string, number[]>();
    WEEK.forEach((w, i) => { if (!here.includes(w)) return; const t = dayText(parts, nextDay(first, i), l => seen.set(l, [...(seen.get(l) ?? []).filter(x => x !== w), w])); by.set(t, [...(by.get(t) ?? []), w]); });
    const head = (d: number[]) => big(when ? `${when}, ${sayDays(d)}` : sayDays(d));
    for (const [t, d] of by) out.push(`${head(d)}: ${t}.`);
    for (const [l, d] of seen) looks.add(`${head(d)}, ${l}.`);
    if (parts.every(p => p.row !== null || p.to <= momentOf(first))) looks.add(`${when ? `${big(when)}: it` : 'It'} is never dark, also not at night.`);
  }
  if (weekly.length && edges.length >= 12) out.push('… and more times with other hours.');
  const shut = (file.closed ?? []).filter(c => (c.last ?? c.first) >= today).sort((a, b) => (a.first < b.first ? -1 : 1));
  if (shut.length) out.push(`Closed, dark all day: ${shut.slice(0, 40).map(c => sayPeriod(c.first, c.last ?? c.first)).join('; ')}${shut.length > 40 ? `; and ${shut.length - 40} more` : ''}.`);
  const dates = [...new Set(once.map(h => h.date!))].sort();
  for (const d of dates.slice(0, 30)) {
    const parts = played(file, momentOf(nextDay(d, -2)), momentOf(nextDay(d)));
    if (parts) out.push(`${sayDate(d)}: ${dayText(parts, d, l => looks.add(`${sayDate(d)}, ${l}.`))}.`);
  }
  if (dates.length > 30) out.push(`… and ${dates.length - 30} more dates.`);
  if (hours.length && !weekly.length) looks.add(once.length ? 'On all other days no hour comes: what played last stays.' : 'All hours are over: nothing comes any more by itself.');
  for (const c of clashes(file, name)) looks.add(c);
  for (const r of rows) if (!used.has(r.id)) looks.add(`${say(r.id)} is in the list and never plays.`);
  return [...out, ...[...looks].slice(0, 12).map(l => `Look: ${l}`)];
}
/** Two that start in the same minute: the upper one plays, as in the player. A single date over a day of the week is meant so. */
export function clashes(file: ShowFile, name: (row: Row) => string): string[] {
  const out: string[] = [], l = file.hours.filter(h => !h.off), what = (h: typeof l[number]) => { const d = h.do; return 'black' in d ? 'dark' : quote(name(file.rows.find(r => r.id === d.start)!), 60); };
  l.forEach((a, i) => l.slice(i + 1).forEach(b => {
    if (a.time !== b.time || JSON.stringify(a.do) === JSON.stringify(b.do) || (a.repeat === 'once') !== (b.repeat === 'once') || !meet(a, b)) return;
    if (a.repeat === 'once' ? a.date === b.date : daysOn(a).some(d => daysOn(b).includes(d))) out.push(`At ${a.time} ${a.repeat === 'once' ? `on ${sayDate(a.date!)}` : `(${sayDays(daysOn(a).filter(d => daysOn(b).includes(d)))})`} both ${what(a)} and ${what(b)} are due. Only ${what(a)} comes.`);
  }));
  return out;
}
/** Is there a day on which both of them may come? */
export const meet = (a: Partial<Span>, b: Partial<Span>): boolean => (a.first ?? '') <= (b.last ?? '9') && (b.first ?? '') <= (a.last ?? '9');
export const daysOn = (h: { days?: number[]; repeat?: string }): number[] => (h.repeat !== 'daily' && h.days?.length ? h.days : WEEK);
