// The schedule of a show, made from a list that a person has pasted or said. The model writes the rows and the hours of the show file, with the words of the list for names, times and days; reading those words, and all
// arithmetic, is done here. What is not clear goes back as a question, all of it at once. This only proposes the file: nothing here starts, stops or darkens a show.
import { checkShow, closedOn, dropRow, lastHour, LIMITS, nextHour } from '@artlux/ix-show';
import type { Hour, Row, ShowFile, ShowNow, Span, Stays, Turn } from '@artlux/ix-show';
import type { Done, Host, No } from './host.ts';
import { among, DATA, json, line, only, quote, refuse } from './text.ts';
import type { Named, Schema } from './text.ts';
import type { Tool } from './tools.ts';
import { clashes, daysOf, daysOn, meet, sayStays } from './week.ts';
import { clock, DAY, flat, momentOf, nextDay, readDate, readDays, readLong, readPeriod, readSpan, readTime, sayDate, sayDays, sayPeriod, WEEK, weekday, ymd } from './when.ts';
import type { Read } from './when.ts';

export interface ShowSeen { now: ShowNow; file: ShowFile; /** All in the folder of the show, also those that are not in the list. */ projects: { project: string; name: string }[]; more: boolean }
/** `days`: whole lines for the person. `leftOut`: what they wished and is not in it, also whole lines; mostly empty. `rev`: of the `now` it was made from. */
export interface ShowProposal { why: string; days: string[]; leftOut: string[]; file: ShowFile; rev: number }
export interface ShowDesk { /** Null: no show is open. */ read(): ShowSeen | null | Promise<ShowSeen | null>; propose(p: ShowProposal): Done | No | Promise<Done | No> }

interface RowIn { project?: unknown; minutes?: unknown; visits?: unknown; stays?: unknown }
interface HourIn { time?: unknown; to?: unknown; minutes?: unknown; days?: unknown; date?: unknown; start?: unknown; turns?: RowIn[]; black?: unknown; first?: unknown; last?: unknown }
interface ChangeIn extends RowIn, HourIn { hour?: unknown; on?: unknown; later?: unknown; remove?: unknown }
export interface Wanted { why?: string; rows?: RowIn[]; hours?: HourIn[]; changes?: ChangeIn[]; closed?: { first?: unknown; last?: unknown }[]; names?: string[]; left_out?: string[]; after?: ShowFile['after']; polite?: number; fade?: number }

const DARK = /^(dark|black|blackout|off|closed|nothing|noir|eteint|ferme|rien|aus)$/, ALL = /^(all|all of them|all projects|every project|everything|tous|toutes|tout)$/;
const has = (v: unknown) => v !== undefined && v !== null && v !== '';
/** An hour of the file, before it has an id. `to`: minutes after 0:00 of its first day. `days`: null when it is a date. */
interface Want { at: string; time: number; to: number | null; days: number[] | null; date: string | null; do: Hour['do']; over: Partial<Span>; /** It names a project of the list, and says nothing about the others. */ bare: string | null }
const minutesOf = (h: { time: string }) => +h.time.slice(0, 2) * 60 + +h.time.slice(3), rowsOf = (d: Hour['do']): string[] => ('black' in d ? [] : d.turns?.map(t => t.row) ?? [d.start]);

/** The file that is wanted, what was chosen on the way, or everything that is not clear. */
export function schedule(s: Pick<ShowSeen, 'file' | 'projects'>, a: Wanted, now: number): { file: ShowFile; notes: string[]; wrong: string[] } {
  const base = s.file, wrong: string[] = [], notes: string[] = [], rows: Row[] = [], hours: Hour[] = [], fresh = new Set<string>();
  const read = <T>(at: string, r: Read<T>): T | null => (r.ok ? r.is : (wrong.push(`${at}: ${r.why}.`), null));
  const nameOf = (project: string) => s.projects.find(p => p.project === project)?.name ?? project.split('/').at(-1)!, label = (r: Row) => nameOf(r.project), say = (id: string) => quote(label(rows.find(r => r.id === id)!), 60), what = (d: Hour['do']) => (rowsOf(d).map(say).join(', ') || 'dark');
  const known: Named[] = s.projects.map(p => ({ id: p.project, name: p.name }));
  const projectOf = (at: string, v: unknown): string | null => {
    if (typeof v !== 'string' || !v.trim()) { wrong.push(`${at}: the name of a project is missing.`); return null; }
    const hit = only(v, known) ?? only(v, known.map(k => ({ id: k.id.split('/').at(-1)!, name: k.id })));
    if (hit !== undefined) return known.find(k => k.id === hit || k.id.endsWith(`/${hit}`))!.id;
    wrong.push(`${at}: there is no project ${quote(v, 60)} in the folder of this show. ${known.length ? among('project', v, known.map(k => ({ id: k.name! }))) : ''} Ask the person which one is meant. A project that is not there is added by the person, in the tab Show.`);
    return null;
  };
  const newId = (l: { id: string }[], old: { id: string }[], c: string) => { for (let n = 1; ; n++) if (![...l, ...old].some(x => x.id === c + n)) return c + n; };
  const stays = (at: string, r: RowIn): Stays | null => {
    const said = [has(r.minutes), has(r.visits), has(r.stays)].filter(Boolean).length;
    if (said > 1) { wrong.push(`${at}: give one of "minutes", "visits" and "stays".`); return null; }
    if (has(r.minutes)) { const n = read(at, readLong(r.minutes)); return n === null ? null : { for: 'minutes', n }; }
    if (has(r.visits)) { const n = Number(r.visits); if (!Number.isInteger(n) || n < 1) wrong.push(`${at}: "visits" is a whole number, such as 3.`); return { for: 'visits', n }; }
    if (!has(r.stays)) return null;
    if (r.stays === 'hand' || r.stays === 'signal') return { for: r.stays };
    wrong.push(`${at}: "stays" is "hand" (until the next hour, or until somebody presses Next) or "signal" (until the project says so itself).`);
    return null;
  };

  // ── the rows ──
  const open = new Set<string>();
  if (a.rows) {
    const old = [...base.rows];
    a.rows.forEach((r, i) => {
      const at = `rows[${i}]`, st = stays(at, r), every = typeof r.project === 'string' && ALL.test(flat(r.project)) && only(r.project, known) === undefined, all = every ? s.projects.map(p => p.project) : [projectOf(at, r.project)];
      if (every) notes.push(all.length ? `"all" is, in this order: ${all.map(p => quote(nameOf(p!), 60)).join(', ')}. The order of the names was taken: tell the person.` : 'There is no project in the folder of this show yet.');
      for (const project of all) {
        if (project === null) continue;
        const k = old.findIndex(o => o.project === project), was = k < 0 ? null : old.splice(k, 1)[0]!, id = was?.id ?? newId(rows, base.rows, 'r');
        rows.push({ id, project, stays: st ?? { for: 'hand' }, ...was?.fade !== undefined && { fade: was.fade } });
        if (!st) open.add(id);
      }
    });
  } else rows.push(...structuredClone(base.rows));
  /** Rows that nobody has put into the list: an hour names them. */
  const extra = new Set<string>(), bare = new Set<string>();
  const loops = () => rows.some(r => !r.off && !open.has(r.id) && !extra.has(r.id) && r.stays.for !== 'hand');
  /** The row that an hour starts. A project that is only named there gets one. */
  const rowFor = (at: string, v: unknown): string | null => {
    const n = typeof v === 'string' ? /^(?:row )?r?(\d+)$/i.exec(v.trim()) : null, byId = typeof v === 'string' ? rows.find(r => r.id === v) : undefined;
    if (byId) return byId.id;
    if (n && only(v as string, known) === undefined) { const r = rows[+n[1]! - 1]; if (!r) wrong.push(`${at}: there is no row ${n[1]}.`); return r?.id ?? null; }
    const project = projectOf(at, v), of = rows.filter(r => r.project === project);
    if (project === null) return null;
    if (of.length === 1) { const r = of[0]!; if (r.off) { delete r.off; notes.push(`${say(r.id)} was switched off in the list, and is on again.`); } return r.id; }
    if (of.length) { wrong.push(`${at}: ${quote(nameOf(project), 60)} is ${of.length} times in the list. Say which one, such as "row ${rows.indexOf(of[0]!) + 1}".`); return null; }
    const id = newId(rows, base.rows, 'r');
    rows.push({ id, project, stays: { for: 'hand' } }); extra.add(id);
    return id;
  };
  /** Who takes turns from an hour on. Null: something is wrong, and said. */
  const turnsFor = (at: string, l: RowIn[], start: unknown): Hour['do'] | null => {
    const out: Turn[] = [];
    if (!Array.isArray(l)) { wrong.push(`${at}.turns is a list, such as [{"project": "Sea"}].`); return null; }
    let fine = l.length > 0 || (wrong.push(`${at}.turns is empty. Leave it out, or name the projects.`), false);
    l.forEach((t, i) => {
      const here = `${at}.turns[${i}]`, st = stays(here, t), known = rows.length, id = rowFor(here, t.project);
      if (id === null) { fine = false; return; }
      if (out.some(o => o.row === id)) { wrong.push(`${here}: ${say(id)} is in these turns twice. A project can be in them once.`); fine = false; return; }
      const r = rows.find(r => r.id === id)!;
      // Named here for the first time: what is said of it here is also what the list says.
      if (st && rows.length > known) r.stays = st;
      if (!st && l.length > 1 && (extra.has(id) || open.has(id)) && r.stays.for === 'hand') bare.add(id);
      out.push({ row: id, ...st && json(st) !== json(r.stays) && { stays: st } });
    });
    if (!fine) return null;
    if (has(start) && rowFor(`${at}.start`, start) !== out[0]!.row) { wrong.push(`${at}: the first of "turns" is the one that begins. Put ${typeof start === 'string' ? quote(start, 60) : 'it'} first, and leave out "start".`); return null; }
    return { start: out[0]!.row, turns: out };
  };

  // ── the hours ──
  // Not in the schema as a switch: a model that fills in every field writes null here, and that is no fault.
  const flag = (at: string, v: unknown): boolean => { if (v === true || v === 'true') return true; if (has(v) && v !== false && v !== 'false') wrong.push(`${at} is true, or left out.`); return false; };
  const wants: Want[] = [], bareAt: [string, string][] = [];
  function want(at: string, h: HourIn): void {
    const span = has(h.to) ? null : readSpan(h.time), time = has(h.time) ? read(`${at}.time`, readTime(span ? span[0] : h.time)) : (wrong.push(`${at}: "time" is missing. Ask when it begins.`), null);
    let to = span || has(h.to) ? read(`${at}.to`, readTime(span ? span[1] : h.to, true)) : null;
    if (has(h.minutes)) { if (to !== null) wrong.push(`${at}: give "to" or "minutes", not both.`); const n = read(`${at}.minutes`, readLong(h.minutes)); if (n !== null && time !== null) { if (n >= 1 && n < DAY && Number.isInteger(n)) to = time + n; else wrong.push(`${at}.minutes: ${n} is not possible, 1 to ${DAY - 1}.`); } }
    // To 02:00 is the next day.
    else if (to !== null && time !== null) { if (to === time) wrong.push(`${at}: it begins and ends at ${clock(time)}. Ask.`); else if (to < time) to += DAY; }
    const date = has(h.date) ? read(`${at}.date`, readDate(h.date, now)) : null, over = has(h.first) || has(h.last) ? read(at, readPeriod(h.first, h.last, now)) : {};
    if (has(h.date) && (has(h.first) || has(h.last))) wrong.push(`${at}: "date" is one day. For several days leave it out, and give "first" and "last".`);
    if (has(h.date) && has(h.days)) wrong.push(`${at}: "date" is one day of the year, "days" is every week. Give one of them.`);
    const black = flag(`${at}.black`, h.black), days = has(h.date) ? null : read(`${at}.days`, readDays(h.days)), dark = black || (typeof h.start === 'string' && DARK.test(flat(h.start)) && only(h.start, known) === undefined);
    if (black && (has(h.start) || h.turns?.length)) wrong.push(`${at}: "start" or "black", not both.`);
    const first = rows.find(r => !r.off), turns = !dark && h.turns ? turnsFor(at, h.turns, h.start) : null, id = dark || h.turns ? null : has(h.start) && !(typeof h.start === 'string' && ALL.test(flat(h.start)) && only(h.start, known) === undefined) ? rowFor(`${at}.start`, h.start) : first?.id ?? (wrong.push(`${at}: "start" is missing: which project begins? Or "black": true.`), null);
    if (time !== null && over && (days || date) && (dark || turns || id !== null)) wants.push({ at, time, to, days, date, over, do: dark ? { black: true } : turns ?? { start: id! }, bare: dark || turns || !has(h.start) || extra.has(id!) ? null : id });
  }
  /** Its new hours first, those with a date on top: of two in one minute the upper one plays, and a single date is meant to win. */
  const put = (h: Omit<Hour, 'id'>, keep?: string): void => {
    const same = hours.find(o => o.time === h.time && o.repeat === 'once' === (h.repeat === 'once') && o.date === h.date && o.first === h.first && o.last === h.last && !o.off && json(o.do) === json(h.do));
    if (same && h.repeat === 'once') return;
    if (same && !keep) { const d = WEEK.filter(x => daysOn(same).includes(x) || daysOn(h).includes(x)); if (d.length !== daysOn(same).length) { fresh.add(same.id); weekly(same, d); } return; }
    const old = base.hours.find(o => !hours.some(x => x.id === o.id) && json({ ...o, id: 0 }) === json({ id: 0, ...h })), id = keep ?? old?.id ?? newId(hours, base.hours, 'h');
    hours.push({ id, ...h }); fresh.add(id);
  };
  const weekly = <T extends { days?: number[]; repeat?: string }>(h: T, days: number[]): T => { if (days.length === 7) { delete h.days; h.repeat = 'daily'; } else { h.days = [...days].sort((x, y) => x - y); h.repeat = 'weekly'; } return h; };
  const everyWeek = (time: number, days: number[], d: Hour['do'], over: Partial<Span> = {}) => weekly({ time: clock(time), do: d, ...over.first !== undefined && { first: over.first }, ...over.last !== undefined && { last: over.last } } as Omit<Hour, 'id'>, days), oneDay = (time: number, date: string, d: Hour['do']): Omit<Hour, 'id'> => ({ time: clock(time), do: d, repeat: 'once', date });
  /** By the week alone. */
  const usual = () => ({ ...base, rows, closed, hours: hours.filter(h => h.repeat !== 'once') }), dayAfter = (d: number, n: number) => (d + n) % 7;

  let closed = base.closed;
  if (a.closed) {
    closed = a.closed.flatMap((c, i): Span[] => {
      if (!has(c.first)) { wrong.push(`closed[${i}]: "first" is missing: the first closed day.`); return []; }
      const p = read(`closed[${i}]`, readPeriod(c.first, has(c.last) ? c.last : c.first, now));
      return p ? [{ first: p.first!, ...p.last !== p.first && { last: p.last! } }] : [];
    });
    const gone = (base.closed ?? []).filter(c => (c.last ?? c.first) >= ymd(new Date(now)) && !closed!.some(n => json(n) === json(c)));
    if (gone.length) notes.push(`No longer closed as before: ${gone.map(c => sayPeriod(c.first, c.last ?? c.first)).join('; ')}. "closed" is always the whole list. Tell the person, or send those too.`);
  }
  if (a.hours) a.hours.forEach((h, i) => want(`hours[${i}]`, h)); else hours.push(...structuredClone(base.hours));
  (a.changes ?? []).forEach((c, i) => {
    const at = `changes[${i}]`;
    if (has(c.hour)) return changeHour(at, c);
    if (has(c.time) || has(c.start) || c.turns) return want(at, c);
    if (!has(c.project)) return void wrong.push(`${at}: say what is changed: "hour": an id such as "h1", or "project": a name. A new hour has "time" and "start".`);
    const project = projectOf(at, c.project), of = rows.filter(r => r.project === project), st = stays(at, c);
    if (project === null) return;
    if (flag(`${at}.remove`, c.remove)) {
      if (!of.length) return void wrong.push(`${at}: ${quote(nameOf(project), 60)} is not in the list.`);
      const left = of.reduce((f, r) => dropRow(f, r.id), { ...base, rows, hours }), gone = hours.filter(h => !left.hours.some(x => x.id === h.id));
      if (gone.length) notes.push(`With ${quote(nameOf(project), 60)} its hours are gone too: ${gone.map(h => sayHour(h, () => quote(nameOf(project), 60))).join(', ')}. Tell the person.`);
      hours.splice(0, hours.length, ...left.hours); rows.splice(0, rows.length, ...left.rows);
    } else if (!st) wrong.push(`${at}: say what is changed of ${quote(nameOf(project), 60)}: "minutes", "visits", "stays" or "remove": true.`);
    else if (of.length) for (const r of of) r.stays = st; else { rows.push({ id: newId(rows, base.rows, 'r'), project, stays: st }); notes.push(`${quote(nameOf(project), 60)} is new, at the end of the list.`); }
  });
  function changeHour(at: string, c: ChangeIn): void {
    const h = hours.find(h => h.id === c.hour);
    if (!h) return void wrong.push(`${at}: ${among('hour', String(c.hour), hours.map(h => ({ id: h.id })))} The tool show gives them.`);
    if (has(c.to) || has(c.project)) wrong.push(`${at}: an hour has no ${has(c.to) ? '"to": the end is an hour of its own. Change that one' : '"project": use "start"'}.`);
    const was = +h.time.slice(0, 2) * 60 + +h.time.slice(3), by = has(c.later) ? read(`${at}.later`, readLong(c.later)) : 0;
    let time = has(c.time) ? read(`${at}.time`, readTime(c.time)) : was;
    if (time === null || by === null) return;
    if (has(c.time) && by) wrong.push(`${at}: give "time" or "later", not both.`);
    time += by;
    if (time < 0 || time >= DAY || !Number.isInteger(time)) return void wrong.push(`${at}: ${h.time} and ${by} minutes is another day. Ask, and send it as a new hour.`);
    const dark = flag(`${at}.black`, c.black) || (typeof c.start === 'string' && DARK.test(flat(c.start)) && only(c.start, known) === undefined), turns = !dark && c.turns ? turnsFor(at, c.turns, c.start) : null, id = dark || c.turns || !has(c.start) ? null : rowFor(`${at}.start`, c.start), to: Hour['do'] = dark ? { black: true } : turns ?? (id !== null ? { start: id } : h.do), over = has(c.first) || has(c.last) ? read(at, readPeriod(has(c.first) ? c.first : h.first, has(c.last) ? c.last : h.last, now)) : { ...h.first !== undefined && { first: h.first }, ...h.last !== undefined && { last: h.last } };
    if (!over || (c.turns && !turns)) return;
    if (id !== null && !extra.has(id) && loops()) bareAt.push([at, id]);
    const moved = (over.first !== h.first || over.last !== h.last) && !has(c.on);
    if ((has(c.first) || has(c.last)) && (has(c.on) || h.repeat === 'once')) return void wrong.push(`${at}: "first" and "last" are for all days of an hour that comes every week. Leave out "on", or send it as a new hour.`);
    const on = has(c.on) && typeof c.on === 'string' && /\d|today|tonight|tomorrow|demain|aujourd|ce soir/i.test(c.on) ? read(`${at}.on`, readDate(c.on, now)) : null, gone = flag(`${at}.remove`, c.remove);
    if (!gone && !moved && time === was && to === h.do && !has(c.days) && !has(c.date)) return void wrong.push(`${at}: say what is changed: "time", "later", "days", "first", "last", "start", "turns", "black" or "remove": true.`);
    if (h.repeat === 'once') {
      if (has(c.on) || has(c.days)) return void wrong.push(`${at}: ${h.id} comes only once, on ${sayDate(h.date!)}. Leave out "on" and "days".`);
      const date = has(c.date) ? read(`${at}.date`, readDate(c.date, now)) : h.date!;
      hours.splice(hours.indexOf(h), 1);
      if (!gone && date !== null) put(oneDay(time, date, to), h.id);
      return;
    }
    if (has(c.date)) return void wrong.push(`${at}: "date" is for a new hour. For one day of an hour that comes every week, write that day into "on".`);
    if (on !== null) {
      if (!daysOn(h).includes(weekday(on)) || !meet(h, { first: on, last: on })) return void wrong.push(`${at}: ${h.id} comes ${sayDays(daysOn(h))}, and ${sayDate(on)} is no such day.`);
      // On this day its old minute has to do nothing: what was there before goes on.
      const before = lastHour(usual(), momentOf(on, was) - 1);
      if (gone || time > was) put(oneDay(was, on, before?.hour.do ?? { black: true }));
      if (!gone) put(oneDay(time, on, to));
      return;
    }
    if (has(c.on) && typeof c.on === 'string' && /\d/.test(c.on)) return;
    const days = daysOn(h), only2 = has(c.on) ? read(`${at}.on`, readDays(c.on)) : days, to2 = has(c.days) ? read(`${at}.days`, readDays(c.days)) : null;
    if (!only2 || (has(c.days) && !to2)) return;
    const part = days.filter(d => only2.includes(d)), rest = days.filter(d => !part.includes(d));
    if (!part.length) return void wrong.push(`${at}: ${h.id} comes ${sayDays(days)}, not on ${sayDays(only2)}.`);
    hours.splice(hours.indexOf(h), 1);
    if (rest.length) { hours.push(weekly({ ...h }, rest)); fresh.add(h.id); }
    if (!gone) put(everyWeek(time, to2 ?? part, to, over), rest.length ? undefined : h.id);
  }

  // The week first, then a part of the year, then single dates: what is meant for fewer days stands on top.
  const week = wants.filter(w => w.days), dates = wants.filter(w => w.date), key = (o: Partial<Span>) => `${o.first ?? ''}/${o.last ?? ''}`, wider = (x: Partial<Span>, y: Partial<Span>) => key(x) !== key(y) && (x.first ?? '') <= (y.first ?? '') && (x.last ?? '9') >= (y.last ?? '9');
  for (const k of [...new Set(week.map(w => key(w.over)))].sort((x, y) => { const f = (k: string) => week.find(w => key(w.over) === k)!.over; return wider(f(x), f(y)) ? -1 : wider(f(y), f(x)) ? 1 : 0; })) {
    const own = week.filter(w => key(w.over) === k), over = own[0]!.over, before = hours.filter(h => h.repeat !== 'once'), wide = before.filter(h => !h.off && wider(h, over) && meet(h, over)), touched = new Set<string>(), cut = new Set<string>();
    /** How long after this hour the other one comes, for a day of it. */
    const gap = (w: Want, d: number, day: number, t: number) => ((WEEK.indexOf(day) - WEEK.indexOf(d) + 7) % 7) * DAY + t - w.time;
    for (const h of wide) {
      const t = minutesOf(h), hit = daysOn(h).filter(x => own.some(w => w.days!.some(d => { const g = gap(w, d, x, t); return g >= 0 && g < Math.max(1, (w.to ?? w.time) - w.time); }))), late = own.some(w => (w.to ?? 0) > DAY && t < w.time) ? 1 : 0;
      if (!hit.length) continue;
      const rest = daysOn(h).filter(d => !hit.includes(d)), from = over.first && nextDay(over.first, late), to = over.last && nextDay(over.last, late), all: Omit<Hour, 'id'>[] = [], { id, ...plain } = h;
      // Held off in this part of the year, and as it was before and after.
      if (from) all.push({ ...plain, last: nextDay(from, -1) });
      if (to) { const { last: _, ...x } = plain; all.push({ ...x, first: nextDay(to), ...h.last !== undefined && { last: h.last } }); }
      if (rest.length) all.push(weekly({ ...plain, ...(from ?? h.first) !== undefined && { first: from ?? h.first! }, ...(to ?? h.last) !== undefined && { last: to ?? h.last! } }, rest));
      const kept = all.filter(x => (x.first ?? '') <= (x.last ?? '9')); touched.add(id);
      hours.splice(hours.indexOf(h), 1); kept.forEach((x, i) => { const n = i ? newId(hours, base.hours, 'h') : id; hours.push({ id: n, ...x }); cut.add(n); });
    }
    if (touched.size) notes.push(`${big(sayPeriod(over.first, over.last))}, this stands over the week; before and after, the week is as always.`);
    for (const w of own) put(everyWeek(w.time, w.days!, w.do, over));
    // What was held off is out of the way already.
    const starts = hours.filter(h => h.repeat !== 'once' && !h.off && !cut.has(h.id) && meet(h, over)).flatMap(h => daysOn(h).map(d => ({ d, t: minutesOf(h), do: h.do })));
    for (const w of own) if (w.to !== null) {
      const long = w.to - w.time, end = w.to % DAY, more = w.to >= DAY ? 1 : 0, bad = new Map<string, { t: number; do: Hour['do']; days: number[] }>();
      for (const d of w.days!) for (const x of starts) {
        const g = gap(w, d, x.d, x.t);
        if (g > 0 && g < long) { const k = `${x.t}${json(x.do)}`, b = bad.get(k) ?? { t: x.t, do: x.do, days: [] }; b.days.push(d); bad.set(k, b); }
      }
      for (const b of bad.values()) wrong.push(`${w.at}: ${what(w.do)} is from ${clock(w.time)} to ${clock(w.to)}, and in this time, at ${clock(b.t)}, comes ${what(b.do)} (${sayDays(b.days)}). Only one can play. Ask the person which one. If one interrupts the other, write the other as two hours, before and after it. If some days are different, leave them out of the first with "days", such as "every day except Saturday".`);
      const free = w.days!.map(d => dayAfter(d, more)).filter(d => !starts.some(x => x.d === d && x.t === end));
      if (!free.length || bad.size) continue;
      if ('black' in w.do) { wrong.push(`${w.at}: it is dark until ${clock(w.to)}, and nothing starts then. Say what starts at ${clock(w.to)}, or leave out "to".`); continue; }
      // Put over a week that is there: afterwards that week goes on.
      const u = { ...base, rows, hours: a.changes || key(over) !== '/' ? before : [], closed: undefined }, by = new Map<string, number[]>();
      let from = over.first ?? ymd(new Date(now)); if (over.first === undefined && over.last !== undefined && from > over.last) from = over.last;
      for (const d of free) { let on = from; while (weekday(on) !== d) on = nextDay(on); const k = json(lastHour(u as ShowFile, momentOf(on, end))?.hour.do ?? { black: true }); by.set(k, [...(by.get(k) ?? []), d]); }
      const shift = { ...over.first !== undefined && { first: nextDay(over.first, more) }, ...over.last !== undefined && { last: nextDay(over.last, more) } };
      for (const [k, d] of by) { const back = JSON.parse(k) as Hour['do']; put(everyWeek(end, d, back, shift)); if (!('black' in back)) notes.push(`After it, at ${clock(end)} (${sayDays(d)}), comes what the week has at that time: ${what(back)}.`); }
      if (more && end > 0 && over.last !== undefined) notes.push(`On its last day, ${sayDate(over.last)}, it ends at midnight and not at ${clock(end)}: tell the person.`);
    }
  }
  dates.sort((x, y) => (x.date! < y.date! ? -1 : x.date! > y.date! ? 1 : x.time - y.time));
  dates.forEach((w, i) => {
    if (closedOn({ ...base, closed }, momentOf(w.date!, w.time))) wrong.push(`${w.at}: ${sayDate(w.date!)} is a closed day, so nothing can come. Ask the person: is it open on this day?`);
    const from = momentOf(w.date!, w.time), to = w.to === null ? null : momentOf(w.date!, w.to), next = dates.slice(i + 1).find(x => to !== null && momentOf(x.date!, x.time) < to);
    if (next) wrong.push(`${w.at}: ${what(w.do)} is until ${clock(w.to!)} on ${sayDate(w.date!)}, and at ${clock(next.time)} comes ${what(next.do)}. Only one can play. Ask the person which one.`);
    put(oneDay(w.time, w.date!, w.do));
    if (to === null || next) return;
    // What the week wants in this time is held off, and afterwards the week goes on as if nothing had been.
    const u = usual(), hm = (t: number) => { const d = new Date(t); return [d.getHours() * 60 + d.getMinutes(), ymd(d)] as const; };
    for (let h = nextHour(u, from); h && h.at < to; h = nextHour(u, h.at)) put(oneDay(...hm(h.at), w.do));
    if (nextHour(u, to - 1)?.at === to || dates.some(x => momentOf(x.date!, x.time) === to)) return;
    const back = lastHour(u, to)?.hour.do ?? { black: true as const };
    put(oneDay(...hm(to), back)); notes.push(`After it, at ${clock(w.to!)} on ${sayDate(hm(to)[1])}, comes what the week has at that time: ${what(back)}.`);
  });
  hours.sort((x, y) => Number(y.repeat === 'once') - Number(x.repeat === 'once') || (x.date ?? '').localeCompare(y.date ?? '') || Number(x.time.replace(':', '')) - Number(y.time.replace(':', '')));

  // ── what does not fit together ──
  // Rows play in turn, and an hour names another project or another first one: is it alone then, or do all go on from there?
  const listed = rows.filter(r => !r.off && !extra.has(r.id)), whole = (h: Hour) => !h.off && 'start' in h.do && !h.do.turns, started = new Set(hours.filter(h => whole(h) && !extra.has((h.do as { start: string }).start)).map(h => (h.do as { start: string }).start));
  if (loops() && listed.length > 1 && !a.after && started.size > 1) for (const [at, id] of [...wants.filter(w => w.bare).map(w => [w.at, w.bare!] as const), ...bareAt]) if (id !== listed[0]!.id || a.hours) wrong.push(`${at}: ${say(id)} begins, and then? The rows have "minutes" and take turns. If ONLY ${say(id)} plays from this hour on, write "turns": [{"project": ${json(label(rows.find(r => r.id === id)!))}}]. If others follow, write all of them into "turns", in their order. Look into the list of the person; ask only if it does not say.`);
  // Named only at an hour: then it plays alone, and it does not come into the turns of the others.
  if (extra.size && rows.some(r => !r.off && r.stays.for !== 'hand')) for (const h of hours) if (whole(h)) {
    const { start } = h.do as { start: string }, i = listed.findIndex(r => r.id === start);
    h.do = { start, turns: extra.has(start) ? [{ row: start }] : i < 0 ? [{ row: start }] : ((a.after ?? base.after) === 'again' ? [...listed.slice(i), ...listed.slice(0, i)] : listed.slice(i)).map(r => ({ row: r.id })) };
  }
  const hourOf = (r: Row) => hours.some(h => !h.off && rowsOf(h.do).includes(r.id)), lone = [...new Set([...bare, ...[...open].filter(id => { const r = rows.find(r => r.id === id); return r && (hours.some(h => whole(h)) || !hours.length) && (loops() || !hourOf(r)); })])].map(id => rows.find(r => r.id === id)!).filter(Boolean);
  if (rows.length > 1 && lone.length) wrong.push(`How long does ${lone.slice(0, 5).map(r => say(r.id)).join(', ')}${lone.length > 5 ? ` and ${lone.length - 5} more` : ''} stay? Nothing says when the next one comes. Ask the person, and give it "minutes", or give each project its own hour.`);
  // "Dark after" is what "to" does already. With "after" it is dark after one round, in the middle of the day.
  if (a.after && a.after !== 'again') for (const w of wants) {
    if (w.to === null || 'black' in w.do) continue;
    const l = w.do.turns?.map(t => t.stays ?? rows.find(r => r.id === t.row)!.stays) ?? rows.filter(r => !r.off).map(r => r.stays), round = l.reduce((n, s) => n + (s.for === 'minutes' ? s.n : Infinity), 0);
    if (l.length > 1 && w.time + round < w.to) wrong.push(`${w.at}: "after": "${a.after}" ends it after one round, at ${clock(Math.round(w.time + round))}, and not at ${clock(w.to)}. "to" makes it dark at ${clock(w.to)} already: leave out "after" and send again, without a question. Only if the person wants a single round, give its end as "to".`);
  }
  // What the person has named and is nowhere: a wish that would get lost without a word.
  const left = (a.left_out ?? []).map(x => flat(String(x))).join(' | ');
  for (const n of new Set(a.names ?? [])) {
    if (ALL.test(flat(String(n))) || DARK.test(flat(String(n)))) continue;
    const hit = only(String(n), known) ?? only(String(n), known.map(k => ({ id: k.id.split('/').at(-1)!, name: k.id }))), project = known.find(k => k.id === hit || k.id.endsWith(`/${hit}`)), r = project && rows.filter(r => r.project === project.id);
    if (left.includes(flat(String(n)))) continue;
    if (!project) wrong.push(`names: ${quote(String(n), 60)} is in the list of the person, and there is no such project. ${known.length ? among('project', String(n), known.map(k => ({ id: k.name! }))) : ''} Ask, or write it into "left_out".`);
    else if (!r!.length || (hours.length > 0 && !hours.some(whole) && !r!.some(hourOf))) wrong.push(`names: ${quote(project.name!, 60)} is in "names", and it never plays in what you sent. If the person did not say this name, take it out of "names" and send again, without a question. If they did, put it in, or write into "left_out" what is missing.`);
  }
  if (a.rows && !a.hours) for (const h of hours) for (const id of rowsOf(h.do)) if (!rows.some(r => r.id === id)) wrong.push(`The hour ${h.id} (${h.time}) starts ${quote(nameOf(base.rows.find(r => r.id === id)!.project), 60)}, which is not in your "rows". Put it in, or send "hours" too.`);
  const { closed: _, ...others } = base, file: ShowFile = { ...others, rows, hours, after: a.after ?? base.after, polite: a.polite ?? base.polite, fade: a.fade ?? base.fade, ...closed?.length && { closed } };
  if (!wrong.length) {
    const had = new Set(clashes(base, label));
    for (const c of clashes(file, label)) if (!had.has(c)) wrong.push(`${c.replace(/ Only .*$/, '')} Only one can play. Ask the person which one.`);
    const c = checkShow(file);
    if (!c.ok) wrong.push(c.reason);
  }
  return { file, notes, wrong };
}
const big = (s: string) => s && s[0]!.toUpperCase() + s.slice(1);
const sayHour = (h: Hour, name: (id: string) => string): string => `${h.repeat === 'once' ? sayDate(h.date!) : sayDays(daysOn(h))}${h.first ?? h.last ? ` (${sayPeriod(h.first, h.last)})` : ''} ${h.time} ${'black' in h.do ? 'dark' : h.do.turns ? `${h.do.turns.length > 1 ? 'in turn' : 'only'} ${h.do.turns.map(t => `${name(t.row)}${t.stays ? ` (${sayStays({ stays: t.stays })})` : ''}`).join(', ')}` : name(h.do.start)}`;

// ── the tools ───────────────────────────────────────────────────────
const t = (description: string): Schema => ({ description }), HOUR: Record<string, Schema> = { time: t('"09:30", or as in the list'), to: t('when it ends'), minutes: t('or how long'), days: t('every week: "Monday to Friday"; left out: every day'), date: t('or one day: "2026-06-20"'), start: t('project. With "rows": the whole list, from this one on'), black: t('true: dark'), first: t('only from this day of the year on'), last: t('and until this day') };
const STAYS: Record<string, Schema> = { visits: t('or so many visits'), stays: t('or "hand": until the next hour; "signal": until it says so') };
const items = (properties: Record<string, Schema>, description: string): Schema => ({ type: 'array', maxItems: LIMITS.rows, description, items: { type: 'object', properties, additionalProperties: false } });
HOUR.turns = items({ project: t('its name'), minutes: t('how long'), ...STAYS }, 'instead of "start": who plays from this hour on, in turn, in this order. One: only that one plays');
const WANTED: Schema = { type: 'object', additionalProperties: false, required: ['why', 'left_out'], properties: {
  why: { type: 'string', maxLength: 160, description: 'a few words for the person' },
  rows: items({ project: t('its name; "all": each one'), minutes: t('how long, when they take turns'), ...STAYS }, 'ALL projects, in their order. Left out: as they are'),
  hours: items(HOUR, 'ALL hours. Left out: as they are'),
  changes: items({ hour: t('"h1": the hour to change'), on: t('only on this day: "Saturday" or a date'), later: t('minutes; -30: earlier'), remove: t('true: take it away'), ...HOUR, project: t('or the row to change or add'), ...STAYS }, 'Instead of the lists, for a small change. Without "hour" or "project": a new hour'),
  closed: items({ first: t('a date'), last: t('or left out: one day') }, 'ALL closed days: dark, nothing starts. Left out: as they are'),
  names: { type: 'array', items: { type: 'string' }, maxItems: LIMITS.rows, description: 'only the projects that stand in the words of the person, as written there; NOT the list of the folder. It is compared' },
  left_out: { type: 'array', items: { type: 'string', maxLength: 200 }, maxItems: 20, description: 'every wish that is NOT in what you send, in the words of the person. [] if all is in it' },
  after: { type: 'string', enum: ['again', 'stay', 'black'], description: 'after the last row' }, polite: { type: 'number', minimum: 0, maximum: 120, description: 'minutes that a change waits for a visitor' }, fade: { type: 'number', minimum: 0, maximum: 10, description: 'seconds' } } };
export const SHOW_CALLS = {
  show: {},
  propose_show: { why: 'Summer', hours: [{ time: '10:00', to: '18:00', days: 'Monday to Friday', turns: [{ project: 'Sea', minutes: 10 }, { project: 'Forest', minutes: 10 }], first: '1 June', last: '31 August' }, { time: '10:00', to: '12:00', days: 'Saturday', start: 'Hills' }], closed: [{ first: '14 July' }], names: ['Sea', 'Forest', 'Hills'], left_out: [] },
};
const reads = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const TOOLS: Tool[] = [
  { name: 'show', title: 'Look at the show', annotations: reads, inputSchema: { type: 'object', properties: {}, additionalProperties: false }, description: 'The schedule: which project plays when, all projects that can be used, the ids of the hours, and today\'s date. Call it before propose_show. Example: {}' },
  { name: 'propose_show', title: 'Propose a schedule', annotations: { ...reads, readOnlyHint: false, idempotentHint: false }, inputSchema: WANTED, description: `Makes the schedule from a list of the person, and proposes it: they accept or refuse. Copy names, times and days as they stand in the list; never fill in what is missing. The answer says what is not clear: ask the person that. A timetable: hours, each with "start" and "to". Several in turn: "turns" of that hour. The same turns every day: "rows" with "minutes", and one hour. An hour put into another one ("at 12 only Night until 12:30, then as before"): with "changes", when the week is in the show or in your proposal; else write three hours. It cannot do: every second week, holidays without their dates. It cannot start or stop the show. Example: ${json(SHOW_CALLS.propose_show)}` },
];

export interface ShowTools { list: Tool[]; calls: Record<string, object>; run: Record<string, (a: any, signal?: AbortSignal) => Promise<string>> }
/** `clock`: for the tests. */
export function showTools(host: Host, desk: ShowDesk, clockNow: () => number = Date.now): ShowTools {
  /** The last one. `on`: the list it was made for. */
  let sent: { id: string; why: string; leftOut: string[]; file: ShowFile; on: string; who: string | null } | null = null;
  const open = async (): Promise<ShowSeen> => await desk.read() ?? refuse('No show is open in the app. The person makes or opens one in the tab Show.'), who = () => host.who?.()?.id ?? null;
  const nameIn = (s: ShowSeen) => (r: Row) => s.projects.find(p => p.project === r.project)?.name ?? s.now.names[r.id] ?? r.project.split('/').at(-1)!;
  /** What became of the last one. */
  const is = async () => (sent && host.decided ? host.decided(sent.id) : null), mine = () => !host.who || (sent !== null && sent.who !== null && sent.who === who());
  /** In the chat a second wish goes on from the proposal that waits, as for the piece itself. */
  const draft = async (s: ShowSeen) => (sent && host.adds?.() && mine() && sent.on === json(s.file) && await is() === 'waiting' ? sent : null);
  const today = (at: number) => { const d = new Date(at); return `Today is ${sayDate(ymd(d))}, ${clock(d.getHours() * 60 + d.getMinutes())}.`; };
  return {
    list: TOOLS, calls: SHOW_CALLS,
    run: {
      async show() {
        const s = await open(), w = await draft(s), f = w?.file ?? s.file, name = nameIn(s), at = clockNow(), id = (r: string) => quote(name(f.rows.find(x => x.id === r)!), 60), rest = s.projects.filter(p => !f.rows.some(r => r.project === p.project)), d = await is(), l: string[] = [`Show ${quote(f.name, 60)}. ${today(at)} ${DATA}`];
        if (w) l.push(`Your proposal ${quote(w.why, 120)} waits for the person. All below is shown WITH it, and "changes" are made on top of it.`);
        else if (sent && mine() && d === 'waiting') l.push(`The person has not decided yet on ${quote(sent.why, 120)}: it is not in the show yet.`);
        else if (sent && mine() && typeof d === 'object' && d) l.push('refused' in d ? `The person REFUSED ${quote(sent.why, 120)}${d.refused ? `: ${quote(d.refused, 300)}` : ''}. It is not in the show.` : `The person did not answer ${quote(sent.why, 120)}: ${quote(d.unanswered, 300)}.`);
        l.push(s.now.plays ? `It plays now${s.now.row !== null && s.file.rows.some(r => r.id === s.now.row) ? `: ${quote(name(s.file.rows.find(r => r.id === s.now.row)!), 60)}` : ', and it is dark'}.` : 'It does not play now. Only the person can start it, with "Start the show".');
        l.push('## rows, in their order', ...f.rows.map((r, i) => `${i + 1}. ${id(r.id)}: ${sayStays(r)}${r.off ? ', switched off' : ''}${s.now.bad[r.id] !== undefined ? `, CANNOT PLAY: ${quote(s.now.bad[r.id], 200)}` : ''}`), ...(f.rows.length ? [] : ['none yet']));
        l.push('## hours', ...f.hours.map(h => `${h.id}: ${sayHour(h, id)}${h.off ? ', switched off' : ''}`), ...(f.hours.length ? [] : ['none yet']));
        l.push(`After the last row: ${f.after}. A change waits ${f.polite} minutes at most for a visitor. Fade: ${f.fade} s.`, `Closed days: ${f.closed?.length ? f.closed.map(c => sayPeriod(c.first, c.last ?? c.first)).join('; ') : 'none'}.`, '## the days', ...daysOf(f, name, at));
        l.push('## projects in the folder that are not in the list', rest.slice(0, 100).map(p => quote(p.name, 60)).join(', ') || 'none', ...(rest.length > 100 || s.more ? ['… and more, too many to list'] : []));
        return l.join('\n');
      },
      async propose_show(a: Wanted, signal) {
        const s = await open(), w = await draft(s), at = clockNow(), why = line(String(a.why ?? '').trim(), 160), d = await is();
        if (!why) refuse('"why" is empty: say in a few words what this is for. Nothing was proposed.');
        // The person reads one name beside a proposal, and nobody may push it away unread.
        if (sent && !mine() && (d === 'waiting' || d === 'unknown')) refuse('Another program has a proposal for the show that waits for the person. Nothing was proposed. When the person has decided, look and send yours.');
        if (a.changes?.length && (a.rows || a.hours)) refuse('Send "changes" for a small change, or "rows" and "hours" for a whole list, not both. Nothing was proposed.');
        if (!a.changes?.length && !a.rows && !a.hours && !a.closed && a.after === undefined && a.polite === undefined && a.fade === undefined) refuse(`There is nothing in it. Nothing was proposed. Send the list like this: ${json(SHOW_CALLS.propose_show)}`);
        if (a.rows?.length === 0) refuse('"rows" is empty: that would take all projects out of the show. Leave it out to keep them. Nothing was proposed.');
        const base = w?.file ?? s.file, made = schedule({ file: base, projects: s.projects }, a, at);
        if (made.wrong.length) refuse(`Nothing was proposed. ${made.wrong.length === 1 ? 'One thing is' : `${made.wrong.length} things are`} not clear:\n${[...new Set(made.wrong)].slice(0, 15).map(x => `- ${x}`).join('\n')}\nWhat the list of the person says already, put right yourself. Ask the person about the rest in one short message; do not guess. ${today(at)} Then send all of it again.`);
        if (json(made.file) === json(base)) return `This changes nothing: the ${w ? 'proposal' : 'show'} is already like that.`;
        if (signal?.aborted) refuse('Cancelled. Nothing was proposed.');
        const days = daysOf(made.file, nameIn(s), at), leftOut = [...new Set([...(w && a.changes ? w.leftOut : []), ...(a.left_out ?? []).map(x => line(String(x).trim(), 200)).filter(Boolean)])].slice(0, 20), plays = s.now.plays && s.now.row !== null ? s.file.rows.find(r => r.id === s.now.row) : undefined;
        const r = await desk.propose({ why: w && w.why !== why ? line(`${w.why}; ${why}`, 160) : why, days, leftOut, file: made.file, rev: s.now.rev });
        if (!r.ok) { if (r.id !== undefined) sent = { id: r.id, why, leftOut, file: made.file, on: json(s.file), who: who() }; return refuse(`It was not proposed: ${line(r.reason, 400)}${/[.!?]$/.test(r.reason) ? '' : '.'} Call show, and propose again on what is there now.`); }
        sent = { id: r.id, why: w && w.why !== why ? line(`${w.why}; ${why}`, 160) : why, leftOut, file: made.file, on: json(s.file), who: who() };
        return ['PROPOSED, not done: the person sees these days, and accepts or refuses.', ...days, ...made.notes, ...(leftOut.length ? [`NOT IN IT, and the person must hear this from you: ${leftOut.map(x => quote(x, 200)).join('; ')}. If one of these can be said with "turns", "first", "last", "date" or "closed", propose again with it.`] : []), ...(plays && !made.file.rows.some(r => r.id === plays.id && r.project === plays.project) ? [`${quote(nameIn(s)(plays), 60)} plays now and is not in the new list: the person must go to another project before they accept.`] : []),
          ...(!s.now.plays ? ['The show plays only after the person presses "Start the show".'] : []), 'Say in one or two sentences what plays when, and each line that begins with "Look". Compare the days with the list of the person: if one is not right, propose again.', DATA].join('\n');
      },
    },
  };
}
