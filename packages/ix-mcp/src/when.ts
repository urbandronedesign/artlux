// "9h30", "9.30 pm", "samedi", "every day except Monday", "20 June": what a person writes about time, in English or French, as the numbers of a show.
// What can be read in two ways is not read at all: the words then say what to ask. A wrong hour is seen only when the room stays dark.
import { quote } from './text.ts';

export type Read<T> = { ok: true; is: T } | { ok: false; why: string };
const yes = <T>(is: T): Read<T> => ({ ok: true, is }), no = (why: string): { ok: false; why: string } => ({ ok: false, why });
/** Small letters, no accents, one space. */
export const flat = (s: string): string => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘`´]/g, "'").replace(/[–—−]/g, '-').replace(/\s+/g, ' ').trim();
const two = (n: number) => String(n).padStart(2, '0');
export const DAY = 1440;
/** Minutes of a day, as "09:30". */
export const clock = (m: number): string => `${two(Math.floor(m / 60) % 24)}:${two(m % 60)}`;
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** From Monday, as one reads a week. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0];

/** Minutes since midnight. `end`: it is the end of something, so midnight is the one that comes after it: 1440. */
export function readTime(v: unknown, end = false): Read<number> {
  const raw = typeof v === 'number' ? String(v) : v;
  if (typeof raw !== 'string') return no('a time is a text such as "09:30"');
  const said = quote(raw, 40);
  let s = flat(raw).replace(/^(at|from|to|until|till|a|de|des|jusqu'a) /, ''), half: 'am' | 'pm' | null = null;
  if (/^(noon|midday|midi)$/.test(s)) return yes(720);
  if (/^(midnight|minuit)$/.test(s)) return end ? yes(DAY) : no(`${said} can be the beginning or the end of a day. Ask which one; "00:00" is the beginning of a day`);
  for (const [re, h] of [[/\s*(a\.?m\.?|in the morning|du matin)$/, 'am'], [/\s*(p\.?m\.?|in the (afternoon|evening)|de l'apres-midi|du soir)$/, 'pm']] as const) if (re.test(s)) { s = s.replace(re, ''); half = h; }
  s = s.replace(/\s*o'?clock$/, '');
  const m = /^(\d{1,2})(?:\s*(?:h|:|\.|heures?)\s*(\d{2})?)?(?:\s*(?:min|mn))?$/.exec(s);
  if (!m) return no(`${said} is not one clear time. Ask for it, and write it like "09:30" or "18:00"`);
  let h = +m[1]!;
  const min = +(m[2] ?? 0), bare = s === m[1], none = () => no(`${said} is no time of a day`);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) return none();
  // "18:00 pm" says one thing; "18:00 am" does not.
  if (half) { if (h > 12 || h === 0) { if (half === 'am' || h === 0) return none(); } else h = (h % 12) + (half === 'pm' ? 12 : 0); }
  // "to 6": a shop closes at 18:00, a club at 06:00.
  else if (bare && h >= 1 && h <= 6) return no(`${said}: in the morning or in the evening? Ask, and write "${two(h)}:00" or "${h + 12}:00"`);
  if (h === 24 && !end) return no(`${said} is the end of a day. For the beginning of the next one write "00:00" and that day`);
  return yes(end && h % 24 === 0 && min === 0 ? DAY : h * 60 + min);
}
/** "10:00-12:00", "de 9h à 10h30": both in one text. Null: there is only one time in it. */
export function readSpan(v: unknown): [string, string] | null {
  const m = typeof v === 'string' ? /^(?:from |de |du )?(.*\d.*?|noon|midi|midday)\s*(?:->|→|-|\bto\b|\buntil\b|\btill\b|\ba\b|jusqu'a)\s*(.*\d.*|noon|midi|midday|midnight|minuit)$/.exec(flat(v)) : null;
  return m ? [m[1]!.trim(), m[2]!.trim()] : null;
}

/** How long, in minutes. */
export function readLong(v: unknown): Read<number> {
  if (typeof v === 'number') return Number.isFinite(v) ? yes(v) : no('this is no number of minutes');
  if (typeof v !== 'string') return no('how long it is must be a number of minutes');
  const s = flat(v).replace(',', '.'), h = /^([+-]?) ?(\d+(?:\.\d+)?) ?(?:h|hours?|hrs?|heures?)(?: ?(\d{1,2}) ?(?:m|min|minutes?|mn)?)?$/.exec(s), m = /^([+-]?) ?(\d+(?:\.\d+)?) ?(?:m|min|mins|mn|minutes?|')?$/.exec(s), sec = /^(\d+) ?(?:s|sec|seconds?|secondes?)$/.exec(s), sign = (x: string | undefined) => (x === '-' ? -1 : 1);
  if (h) return yes(sign(h[1]) * (+h[2]! * 60 + +(h[3] ?? 0)));
  if (m) return yes(sign(m[1]) * +m[2]!);
  return sec ? yes(+sec[1]! / 60) : no(`${quote(v, 40)} is not a clear length. Write the minutes as a number, such as 10`);
}

const NAMES: [RegExp, number][] = [[/^(sundays?|sun|dimanches?|dim)$/, 0], [/^(mondays?|mon|lundis?|lun)$/, 1], [/^(tuesdays?|tues?|mardis?|mar)$/, 2], [/^(wednesdays?|weds?|mercredis?|mer)$/, 3], [/^(thursdays?|thurs?|thu|jeudis?|jeu)$/, 4], [/^(fridays?|fri|vendredis?|ven)$/, 5], [/^(saturdays?|sat|samedis?|sam)$/, 6]];
const dayOf = (w: string): number | null => NAMES.find(([re]) => re.test(w.replace(/\.$/, '')))?.[1] ?? null, ALL = [0, 1, 2, 3, 4, 5, 6], sorted = (d: number[]) => WEEK.filter(x => d.includes(x));
/** What a week cannot say, with the reason. */
const NOT: [RegExp, string][] = [
  [/holiday|\bferies?\b|vacances|school|scolaire/, 'a show knows no holidays. Say this to the person, ask for the dates, and put them into "closed", or give each one an hour with "date"'],
  [/(every|each) (second|other|2)\b|\b(first|last|second|third|premiere?|derniere?) |\bsur (deux|2)\b|fortnight|quinzaine/, 'a show knows only "every week" and dates. Say this to the person, and ask for the dates; each one is an hour with "date"'],
];
/** 0 is Sunday; given from Monday on. All seven: every day. */
export function readDays(v: unknown): Read<number[]> {
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return yes([...WEEK]);
  const out: number[] = [];
  if (Array.isArray(v) || typeof v === 'number') {
    for (const x of Array.isArray(v) ? v as unknown[] : [v]) if (typeof x === 'number') { if (!ALL.includes(x)) return no(`${x} is no day: 0 is Sunday, 6 is Saturday. The names of the days are safer`); out.push(x); } else { const r = typeof x === 'string' && x ? readDays(x) : no('"days" is a text such as "Monday to Friday"'); if (!r.ok) return r; out.push(...r.is); }
    return yes(sorted(out));
  }
  if (typeof v !== 'string') return no('"days" is a text such as "Monday to Friday" or "Saturday"');
  const s = flat(v), said = quote(v, 60), bad = NOT.find(([re]) => re.test(s)), unclear = no(`${said} is not clear. Write the days one by one, such as "Monday, Tuesday"`);
  if (bad) return no(`${said}: ${bad[1]}`);
  if (/\d(?!\/7)/.test(s.replace('7/7', ''))) return no(`${said} is not a day of the week. A day of the year goes into "date"`);
  const [plus, ...minus] = s.split(/\b(?:except|but not|without|not on|sauf|hors|excepte)\b/);
  if (minus.length > 1) return unclear;
  const part = (t: string): Read<number[]> => {
    const l: number[] = [], words = t.replace(/week[- ]?ends?/g, 'weekend').replace(/\b(every day|each day|all days|all week|tous les jours|chaque jour|toute la semaine|tlj)\b|7\/7/g, 'daily').replace(/\b(en semaine|jours? de (la )?semaine|jours ouvres|working days?|week days?)\b/g, 'weekdays').replace(/\b(du|from) /g, '').replace(/\s*(-|\bto\b|\bthrough\b|\buntil\b|\bau\b|\ba\b)\s*/g, ' - ').replace(/[,;/&+]|\b(and|et|on|the|le|les|every|each|chaque|tous|all|only|seulement)\b/g, ' ').split(' ').filter(Boolean);
    for (let i = 0; i < words.length; i++) {
      const w = words[i]!, d = dayOf(w);
      if (/^(daily|days?|jours?)$/.test(w)) l.push(...ALL); else if (/^weekdays?$/.test(w)) l.push(1, 2, 3, 4, 5); else if (w === 'weekend') l.push(6, 0);
      else if (d === null) return no(`${quote(w, 30)} in ${said} is not a day I know. Ask, and write the names of the days`);
      else if (words[i + 1] !== '-') l.push(d); else { const to = dayOf(words[i + 2] ?? ''); if (to === null) return unclear; for (let k = d; ; k = (k + 1) % 7) { l.push(k); if (k === to) break; } i += 2; }
    }
    return yes(l);
  };
  const a = part(plus!), b = minus.length ? part(minus[0]!) : yes(out);
  if (!a.ok) return a;
  if (!b.ok) return b;
  if (minus.length && !b.is.length) return no(`${said}: except which day?`);
  const days = sorted((a.is.length ? a.is : minus.length ? ALL : []).filter(d => !b.is.includes(d)));
  return days.length ? yes(days) : no(`${said} leaves no day`);
}

const MONTH: RegExp[] = [/^jan(uary|vier|v)?$/, /^(feb(ruary)?|fev(rier|r)?)$/, /^(march|mars|mar)$/, /^(apr(il)?|avr(il)?)$/, /^(may|mai)$/, /^(june?|juin)$/, /^(july?|juil(let)?)$/, /^(aug(ust)?|aout)$/, /^sept?(ember|embre)?$/, /^oct(ober|obre)?$/, /^nov(ember|embre)?$/, /^dec(ember|embre)?$/];
export const ymd = (d: Date): string => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
/** 0:00 of this day, or `minutes` later on the clock. */
export const momentOf = (s: string, minutes = 0): number => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), 0, minutes).getTime();
export const weekday = (s: string): number => new Date(momentOf(s)).getDay();
export const nextDay = (s: string, n = 1): string => { const d = new Date(momentOf(s)); d.setDate(d.getDate() + n); return ymd(d); };
/** "Saturday 20 June 2026" */
export const sayDate = (s: string): string => { const d = new Date(momentOf(s)); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
/** One day of the year, as "2026-06-20". Without a year: the next one that comes. `at`: now. `past`: it may be over. */
export function readDate(v: unknown, at: number, past = false): Read<string> {
  if (typeof v !== 'string') return no('"date" is a text such as "2026-06-20"');
  const now = new Date(at), today = ymd(now), said = quote(v, 60);
  let s = flat(v).replace(/^(on|le|the) /, ''), day: number | null = null;
  if (/^(today|tonight|aujourd'hui|ce soir)$/.test(s)) return yes(today);
  if (/^(tomorrow|demain)$/.test(s)) return yes(nextDay(today));
  if (/\d.*(\bto\b|\bau\b|\buntil\b| - |jusqu)|^(from|du|until|jusqu)/.test(s)) return no(`${said}: these are two days. Put them into "first" and "last"`);
  const w = /^([a-z]+)\.?,? (.*\d.*)$/.exec(s);
  if (w && dayOf(w[1]!) !== null && (w[1] !== 'mar' || /[a-z]/.test(w[2]!))) { day = dayOf(w[1]!); s = w[2]!; }
  const ask = no(`${said} is not one clear date. Ask for the day and the month, and write it like "2026-06-20". What comes every week goes into "days"`);
  let y: number | null = null, mo = -1, d = 0, m: RegExpExecArray | null;
  const month = (t: string) => MONTH.findIndex(re => re.test(t));
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) [y, mo, d] = [+m[1]!, +m[2]! - 1, +m[3]!];
  else if ((m = /^(\d{1,2})([-/.])(\d{1,2})(?:\2(\d{4}))?\.?$/.exec(s))) {
    const a = +m[1]!, b = +m[3]!, dot = m[2] === '.';
    if (!dot && a <= 12 && b <= 12 && a !== b) return no(`${said}: ${a} ${MONTHS[b - 1]} or ${b} ${MONTHS[a - 1]}? Ask, and write it like "2026-06-20"`);
    [d, mo] = !dot && b > 12 ? [b, a - 1] : [a, b - 1]; y = m[4] ? +m[4] : null;
  } else if ((m = /^(\d{1,2})(?:st|nd|rd|th|er)? (?:of )?([a-z]+)\.?,?(?: (\d{4}))?$/.exec(s))) [d, mo, y] = [+m[1]!, month(m[2]!), m[3] ? +m[3] : null];
  else if ((m = /^([a-z]+)\.? (\d{1,2})(?:st|nd|rd|th)?,?(?: (\d{4}))?$/.exec(s))) [mo, d, y] = [month(m[1]!), +m[2]!, m[3] ? +m[3] : null];
  else return ask;
  if (mo < 0) return ask;
  const make = (year: number) => { const x = new Date(year, mo, d); return x.getMonth() === mo && x.getDate() === d ? ymd(x) : null; };
  let is: string | null = null;
  // 29 February comes only in some years.
  if (y !== null) is = make(y); else for (let k = 0; k < 9 && is === null; k++) { const x = make(now.getFullYear() + k); if (x !== null && x >= today) is = x; }
  if (is === null) return no(`${said} is no day of the year`);
  if (day !== null && weekday(is) !== day) return no(`${said}: this day is ${sayDate(is)}, not a ${DAYS[day]}. Ask which one is right`);
  return is < today && !past ? no(`${said}: ${sayDate(is)} is over. Today is ${sayDate(today)}. Ask`) : yes(is);
}

/** The first and the last day, both of them included. Without a year they are the ones around now, or the next. */
export function readPeriod(first: unknown, last: unknown, at: number): Read<{ first?: string; last?: string }> {
  const given = (v: unknown) => v !== undefined && v !== null && v !== '', year = (v: unknown) => /\d{4}/.test(String(v)), move = (s: string, n: number) => ymd(new Date(+s.slice(0, 4) + n, +s.slice(5, 7) - 1, +s.slice(8)));
  const f = given(first) ? readDate(first, at, true) : null, l = given(last) ? readDate(last, at) : null;
  if (f && !f.ok) return f;
  if (l && !l.ok) return l;
  let a = f?.is, b = l?.is;
  if (a !== undefined && b !== undefined && a > b) { if (!year(first)) a = move(a, -1); else if (!year(last)) while (b < a) b = move(b, 1); }
  return a !== undefined && b !== undefined && a > b ? no(`from ${sayDate(a)} to ${sayDate(b)}: the last day is before the first. Ask`) : yes({ ...a !== undefined && { first: a }, ...b !== undefined && { last: b } });
}
/** "1 June to 31 August 2026", "from 1 June 2026 on", "until 31 August 2026", "24 December 2026". */
export function sayPeriod(first?: string, last?: string): string {
  const say = (s: string) => sayDate(s).replace(/^\w+ /, '');
  if (first === undefined) return last === undefined ? '' : `until ${say(last)}`;
  if (last === undefined) return `from ${say(first)} on`;
  const a = say(first), b = say(last), [d, m, y] = b.split(' ');
  return first === last ? a : a.endsWith(` ${m} ${y}`) ? `${a.split(' ')[0]} to ${b}` : a.endsWith(` ${y}`) ? `${a.slice(0, -5)} to ${d} ${m} ${y}` : `${a} to ${b}`;
}
/** "every day", "Monday to Friday", "Saturday and Sunday". */
export function sayDays(days: readonly number[]): string {
  const d = sorted([...days]), runs: number[][] = [];
  if (d.length === 7) return 'every day';
  for (const x of d) { const r = runs.at(-1); if (r && WEEK.indexOf(r.at(-1)!) + 1 === WEEK.indexOf(x)) r.push(x); else runs.push([x]); }
  const words = runs.flatMap(r => (r.length > 2 ? [`${DAYS[r[0]!]} to ${DAYS[r.at(-1)!]}`] : r.map(x => DAYS[x]!)));
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}
