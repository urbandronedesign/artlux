// What a phone may ask. It comes from the network, so nothing of it is believed: the answer is built from the show as it is, with only what the page can change.
import type { Hour, Row, ShowAsk, ShowNow, Stays } from '@artlux/ix-show';
import { MOST } from './most.ts';
import { parseHM, parseYMD, repeatOf } from './show.js';

type Any = Record<string, unknown>;
const is = (x: unknown): x is Any => !!x && typeof x === 'object' && !Array.isArray(x), whole = (x: unknown, max: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= max;


/** Null: not a rule. `now`: what the PC has already, which may be finer than what a phone can say (half a minute). */
function stays(x: unknown, now: Stays): Stays | null {
  if (!is(x)) return null; if (x.for === 'signal' || x.for === 'hand') return { for: x.for };
  if (x.for !== 'minutes' && x.for !== 'visits') return null;
  return now.for === x.for && now.n === x.n ? now : whole(x.n, MOST[x.for]) ? { for: x.for, n: x.n } : null;
}
/** `was`: this hour on the PC. A phone does not change who takes turns, nor the first and last day, so these are taken from there. */
function hour(x: unknown, rows: Row[], was: Hour | undefined): Hour | string {
  if (!is(x) || typeof x.id !== 'string' || !x.id || x.id.length > 100 || typeof x.time !== 'string') return 'This hour is not complete.';
  const m = parseHM(x.time); if (m === null) return 'This hour has no time.';
  const time = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, act = is(x.do) ? x.do : {}, start = act.start;
  if (act.black !== true && !(typeof start === 'string' && rows.some(r => r.id === start))) return 'This project is not in the list any more.';
  const turns = was && 'start' in was.do && was.do.start === start ? was.do.turns : undefined, only = { ...(was?.first !== undefined && { first: was.first }), ...(was?.last !== undefined && { last: was.last }) };
  const base = { id: x.id, time, do: act.black === true ? { black: true as const } : { start: start as string, ...(turns && { turns }) }, ...(x.off === true ? { off: true as const } : {}) };
  const days = Array.isArray(x.days) ? [...new Set(x.days)].filter((d): d is number => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6).sort() : [], repeat = repeatOf({ time, days, repeat: x.repeat as undefined });
  if (repeat === 'weekly') return days.length ? { ...base, repeat, days, ...only } : 'Choose at least one day.';
  if (repeat === 'daily') return { ...base, repeat, ...only };
  const d = typeof x.date === 'string' ? parseYMD(x.date) : null, real = d && new Date(d[0], d[1], d[2]);
  return real && real.getMonth() === d![1] ? { ...base, repeat, date: x.date as string } : 'This day does not exist.';
}

/** The ask, clean, or why not. */
export function clean(x: unknown, now: ShowNow): ShowAsk | string {
  if (!is(x)) return 'This is not a press.';
  const rows = now.file.rows, row = typeof x.row === 'string' ? rows.find(r => r.id === x.row)?.id : undefined, gone = 'This project is not in the list any more.';
  switch (x.do) {
    case 'start': return x.row === undefined ? { do: 'start' } : row ? { do: 'start', row } : gone;
    case 'go': return row ? { do: 'go', row } : gone;
    case 'stop': case 'next': case 'back': return { do: x.do };
    case 'pause': case 'dark': return typeof x.on === 'boolean' ? { do: x.do, on: x.on } : 'This is not a press.';
    case 'edit': {
      const f = x.file; if (!is(f) || !Array.isArray(f.rows) || !Array.isArray(f.hours)) return 'This is not a list.';
      const made: Row[] = [];
      for (const r of f.rows) {
        const old = is(r) ? rows.find(o => o.id === r.id && o.project === r.project) : undefined;
        if (!old || made.some(m => m.id === old.id)) return 'Projects are added on the PC.';
        const s = stays(r.stays, old.stays); if (!s) return `Minutes: 1 to ${MOST.minutes}. Visits: 1 to ${MOST.visits}.`;
        made.push({ ...old, stays: s });
      }
      if (made.length !== rows.length) return 'Projects are removed on the PC.';
      if (f.hours.length > MOST.hours) return `${MOST.hours} hours at most.`;
      const hours: Hour[] = [];
      for (const h of f.hours) {
        // An hour that nobody touched stays as it is, also if it is one that a phone could not make. It comes as its id alone.
        const old = is(h) ? now.file.hours.find(o => o.id === h.id) : undefined, next = old && (Object.keys(h as Any).length === 1 || JSON.stringify(old) === JSON.stringify(h)) ? old : hour(h, rows, old);
        if (typeof next === 'string') return next; if (hours.some(o => o.id === next.id)) return 'This hour is there twice.'; hours.push(next);
      }
      return { do: 'edit', rev: now.rev, file: { ...now.file, rows: made, hours } };
    }
    default: return 'This is not a press.';
  }
}
