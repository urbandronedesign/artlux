// What ends the row that plays, seen from outside of the player: by its own time, or by the clock. test/end.test.ts holds it to what the player really does.
import { closedOn, lastHour, nextHour } from './hours.ts';
import type { Hour, ShowNow, Stays, Turn } from './types.ts';

const good = ({ file, bad }: ShowNow, id: string) => !Object.hasOwn(bad, id) && file.rows.some(r => r.id === id && !r.off);
/** What comes after this row by the order. Null: black. undefined: nothing, it stays. */
function order(now: ShowNow, turns: Turn[] | undefined): string | null | undefined {
  const l = turns?.map(t => t.row) ?? now.file.rows.map(r => r.id), n = l.length, from = l.indexOf(now.row!), { after } = now.file;
  for (let k = 1; k <= n; k++) { if (from + k === n && after !== 'again') return after === 'black' ? null : undefined; const id = l[(from + k) % n]!; if (good(now, id)) return id === now.row ? undefined : id; }
  return undefined;
}
/** It is the last one and the show stays there: what `next` says is then only for the button. */
export const lastOne = (now: ShowNow): boolean => now.row !== null && now.file.after === 'stay' && order(now, now.turns) === undefined;
/** Nothing is black on purpose: there is no project that can play. */
export const nonePlays = (now: ShowNow): boolean => now.row === null && !now.changes && !now.file.rows.some(r => good(now, r.id));

export interface Comes { at: number; do: Hour['do']; /** A closed day begins. */ closed?: true }
/** What the clock does next. Often an hour of the file; or a closed day, or the last day of one is over and an older one holds again. */
export function comesOf({ hour, file }: ShowNow): Comes | null {
  if (!hour) return null;
  const c = lastHour(file, hour.at)?.hour;
  return { at: hour.at, do: c?.do ?? { black: true }, ...(c?.id === '' && closedOn(file, hour.at) && { closed: true as const }) };
}
/** `then`: this row. Null: black. The row itself: its hour comes, and it begins again. */
export interface End { at: number; then: string | null; closed?: true }
/** Null: it has no end by the clock, or it is held, or it changes just now. */
export function endOf(now: ShowNow): End | null {
  if (now.ends === null || now.row === null || now.paused || now.changes || now.waits !== null) return null;
  let end = now.ends, { turns } = now, c = comesOf(now), again: End | null = null;
  for (let n = 0; n < 20; n++) {
    // At the same moment the hour comes first (player.ts, step).
    if (!c || c.at > end) { const then = order(now, turns); return then === undefined ? again : { at: end, then }; }
    const d = c.do, at = c.at;
    if ('black' in d) return { at, then: null, ...(c.closed && { closed: true as const }) };
    const on = (d.turns?.map(t => t.row) ?? []).filter(id => now.file.rows.some(r => r.id === id && !r.off)), to = on.find(id => good(now, id)) ?? on[0] ?? d.start;
    if (to === now.row) {
      // It plays already: only its time begins again, as long as the turns of this hour say.
      turns = d.turns; again = { at, then: to };
      const s: Stays | undefined = turns?.find(t => t.row === to)?.stays ?? now.file.rows.find(r => r.id === to)?.stays;
      if (s?.for !== 'minutes') return again;
      end = at + s.n * 60_000;
    } else if (!Object.hasOwn(now.bad, to)) return { at, then: to };
    const next = nextHour(now.file, at);
    c = next && comesOf({ ...now, hour: { id: next.hour.id, at: next.at } });
  }
  return again;
}
