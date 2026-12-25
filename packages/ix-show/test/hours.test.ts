// "Every Monday at 9" must mean one thing in both apps. Compared with the resolver of ArtLux Show itself, not with what we think that it does.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { checkShow, lastHour, newShow, nextHour } from '../src/index.ts';
import type { Hour, ShowFile } from '../src/index.ts';

// Clocks that change in spring and in autumn, west and east of Greenwich.
const ZONES = ['CET', 'EST5EDT', 'UTC'];
// Show's file is for a bundler: names without `.ts`, and Electron for the place of its list.
registerHooks({ resolve(s, c, next) { if (s === 'electron') return { url: 'data:text/javascript,export const app = {}', shortCircuit: true }; return next(c.parentURL?.includes('/show-control/') && /^\.\/\w+$/.test(s) ? `${s}.ts` : s, c); } });
type Entry = { id: string; projectPath: string; enabled: boolean; time: string; days?: number[]; date?: string; repeat?: string };
const show = await import(new URL('./playlist.ts', import.meta.resolve('@artlux/plugin-show-control/recurrence')).href) as { resolve(now: Date, e: Entry[]): Record<'due' | 'next', { entry: Entry; at: number } | null> };

function random(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const two = (n: number) => String(n).padStart(2, '0');
function hour(r: () => number, id: string): Hour {
  // Often at night, when the clocks change, and often at the same minute.
  const h: Hour = { id, time: `${two(r() < 0.5 ? Math.floor(r() * 4) : Math.floor(r() * 24))}:${two(Math.floor(r() * 4) * 15)}`, do: r() < 0.3 ? { black: true } : { start: r() < 0.5 ? 'a' : 'b' }, ...r() < 0.15 && { off: true } }, kind = r();
  if (kind < 0.3) return { ...h, repeat: 'once', date: `2026-${two(1 + Math.floor(r() * 12))}-${two(1 + Math.floor(r() * 28))}` };
  if (kind < 0.7) return { ...h, days: [0, 1, 2, 3, 4, 5, 6].filter(() => r() < 0.4), ...r() < 0.5 && { repeat: 'weekly' } };
  return kind < 0.9 ? { ...h, repeat: 'daily' } : h;
}
const rows: ShowFile['rows'] = ['a', 'b'].map(id => ({ id, project: `projects/${id}`, stays: { for: 'hand' } }));

for (const zone of ZONES) test(`the hours are those of Show (${zone})`, () => {
  process.env.TZ = zone;
  const r = random(7), year = new Date(2026, 0, 1).getTime(), turns = [new Date(2026, 2, 29).getTime(), new Date(2026, 9, 25).getTime(), new Date(2026, 2, 8).getTime(), new Date(2026, 10, 1).getTime()];
  let some = 0, old = 0;
  for (let n = 0; n < 4000; n++) {
    const c = checkShow({ ...newShow('x'), rows, hours: Array.from({ length: Math.floor(r() * 7) }, (_, i) => hour(r, `h${i}`)) });
    assert.ok(c.ok, !c.ok ? c.reason : '');
    const at = Math.floor(r() < 0.5 ? year + r() * 365 * 864e5 : turns[Math.floor(r() * 4)]! + (r() - 0.3) * 1.5 * 864e5), theirs = show.resolve(new Date(at), c.file.hours.map(({ do: d, off, ...h }) => ({ ...h, projectPath: 'start' in d ? d.start : 'black', enabled: !off })));
    for (const [mine, their] of [[lastHour(c.file, at), theirs.due], [nextHour(c.file, at), theirs.next]] as const) {
      // The one difference: Show forgets a single date after 8 days.
      if (mine?.hour.repeat === 'once' && at - mine.at > 8 * 864e5) { assert.ok(!their || their.at <= mine.at); old++; continue; }
      assert.deepEqual(mine && [mine.hour.id, mine.at], their && [their.entry.id, their.at]); if (mine) some++;
    }
  }
  assert.ok(some > 4000 && old > 50, `${some} ${old}`);
});
test('the clock really changes in this test', () => {
  process.env.TZ = 'Europe/Berlin';
  assert.equal(new Date(2026, 2, 30).getTime() - new Date(2026, 2, 29).getTime(), 23 * 36e5);
  assert.equal(new Date(2026, 9, 26).getTime() - new Date(2026, 9, 25).getTime(), 25 * 36e5);
});
test('an hour of a row that is switched off does not count', () => {
  const f: ShowFile = { ...newShow('x'), rows: [{ ...rows[0]!, off: true }, rows[1]!], hours: [{ id: 'h', time: '10:00', do: { start: 'a' } }] };
  assert.equal(lastHour(f, 1e12), null); assert.equal(nextHour(f, 1e12), null);
});
