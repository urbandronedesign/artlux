// What the tab and the phones say about the end of a row, against the player: it plays on, second by second, until something else comes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkShow, comesOf, createPlayer, endOf, lastOne, newShow, nonePlays } from '../src/index.ts';
import type { End, Hour, Row, ShowDo, ShowFile, Stays } from '../src/index.ts';

process.env.TZ = 'Europe/Berlin';
const MIN = 60_000, T0 = new Date(2026, 5, 15, 9, 0).getTime();
const min = (n: number): Stays => ({ for: 'minutes', n }), row = (id: string, stays: Stays = min(10), more: Partial<Row> = {}): Row => ({ id, project: `projects/${id}`, stays, ...more }), hour = (id: string, time: string, d: Hour['do'], more: Partial<Hour> = {}): Hour => ({ id, time, do: d, ...more });
const make = (rows: Row[], hours: Hour[], more: Partial<ShowFile> = {}): ShowFile => { const c = checkShow({ ...newShow('x'), rows, hours, polite: 0, ...more }); assert.ok(c.ok, c.ok ? '' : c.reason); return c.file; };
/** From `at` on: what is said at first, and when the row really gives way or begins again. */
function real(file: ShowFile, { at = T0, start = undefined as string | undefined, broken = [] as string[], most = 300 } = {}) {
  let t = at; const p = createPlayer({ file, at });
  const act = (l: ShowDo[]): void => { for (const d of l) if (d.do === 'check') act(p.tell({ is: 'checked', row: d.row, reason: broken.includes(d.row) ? 'x' : null }, t)); else if (d.do === 'black') act(p.tell({ is: 'changed', id: d.id }, t)); else if (d.do === 'change') act(p.tell(broken.includes(d.row) ? { is: 'failed', id: d.id, reason: 'x' } : { is: 'changed', id: d.id }, t)); };
  act(p.ask({ do: 'start', ...(start !== undefined && { row: start }) }, t).todo); for (let i = 0; i < 5; i++) act(p.tell({ is: 'tick' }, t));
  const first = p.now(), said = endOf(first), shut = () => !!p.now().closed; let got: End | null = null;
  while (!got && t < at + most * MIN) { t += 1000; act(p.tell({ is: 'tick' }, t)); if (p.now().row !== first.row) got = { at: t, then: p.now().row, ...(shut() && p.now().row === null && { closed: true as const }) }; }
  return { first, said, got, p };
}

test('its own time, the clock before it, and both at the same moment: then the clock wins', () => {
  const rows = [row('a', min(60)), row('b')], at = (time: string) => real(make(rows, [hour('h', time, { black: true })], {}), { start: 'a' });
  for (const [time, end, then] of [['09:30', 30, null], ['10:00', 60, null], ['10:01', 60, 'b']] as const) { const { said, got } = at(time); assert.deepEqual(said, { at: T0 + end * MIN, then }, time); assert.deepEqual(got, said, time); }
});
test('an hour for the row that plays: its time begins again, as long as the turns of this hour say', () => {
  const rows = [row('a', min(60)), row('b'), row('c')], put = (d: Hour['do'], more: Hour[] = []) => real(make(rows, [hour('h', '09:30', d, { first: '2026-06-15' }), ...more]), { start: 'a' });
  // From today on: else that of yesterday would hold already at the start.
  const plain = put({ start: 'a' }); assert.deepEqual(plain.said, { at: T0 + 90 * MIN, then: 'b' }); assert.deepEqual(plain.got, plain.said);
  const turns = put({ start: 'a', turns: [{ row: 'a', stays: min(5) }, { row: 'c' }] }); assert.deepEqual(turns.said, { at: T0 + 35 * MIN, then: 'c' }); assert.deepEqual(turns.got, turns.said);
  const cut = put({ start: 'a' }, [hour('i', '10:15', { black: true })]); assert.deepEqual(cut.said, { at: T0 + 75 * MIN, then: null }); assert.deepEqual(cut.got, cut.said);
  const alone = put({ start: 'a', turns: [{ row: 'a' }] }); assert.deepEqual(alone.said, { at: T0 + 30 * MIN, then: 'a' }, 'from then on it has no end: it begins again'); assert.equal(alone.got, null);
});
test('a project that cannot play ends nothing; nor does it come', () => {
  const rows = [row('a', min(60)), row('b'), row('c')], f = make(rows, [hour('h', '09:30', { start: 'b' }), hour('i', '09:40', { start: 'b', turns: [{ row: 'b' }, { row: 'c' }] })]), p = real(f, { start: 'a' }); assert.deepEqual(p.said, { at: T0 + 30 * MIN, then: 'b' });
  const now = { ...p.first, bad: { b: 'x' } }; assert.deepEqual(endOf(now), { at: T0 + 40 * MIN, then: 'c' }); assert.deepEqual(real(f, { start: 'a', broken: ['b'] }).got, { at: T0 + 40 * MIN, then: 'c' });
});
test('a closed day, and the last day of an hour', () => {
  const at = new Date(2026, 5, 15, 23, 30).getTime(), rows = [row('a', min(90)), row('b', min(90))], s = real(make(rows, [], { closed: [{ first: '2026-06-16' }] }), { at, start: 'a' }); assert.deepEqual(s.said, { at: at + 30 * MIN, then: null, closed: true }); assert.deepEqual(s.got, s.said);
  const l = real(make(rows, [hour('old', '08:00', { start: 'b' }), hour('h', '09:00', { start: 'a' }, { last: '2026-06-15' })]), { at, start: 'a' }); assert.deepEqual(l.said, { at: at + 30 * MIN, then: 'b' }); assert.deepEqual(l.got, l.said); assert.deepEqual(comesOf(l.first), { at: at + 30 * MIN, do: { start: 'b' } });
});
test('the last one of a show that stays there or goes black; held, or none that can play', () => {
  const rows = [row('a'), row('b')], stay = real(make(rows, [], { after: 'stay' }), { start: 'b' }); assert.equal(stay.said, null); assert.equal(stay.got, null); assert.equal(lastOne(stay.first), true); assert.equal(lastOne(real(make(rows, [], { after: 'stay' }), { start: 'a' }).first), false);
  const black = real(make(rows, [], { after: 'black' }), { start: 'b' }); assert.deepEqual(black.said, { at: T0 + 10 * MIN, then: null }); assert.deepEqual(black.got, black.said); assert.equal(endOf({ ...black.first, paused: true }), null);
  assert.equal(nonePlays({ ...stay.first, row: null, bad: { a: 'x', b: 'x' } }), true); assert.equal(nonePlays({ ...stay.first, row: null, bad: { a: 'x' } }), false);
});
test('300 shows by chance: what is said is what happens', () => {
  let seed = 7, shown = 0, clocks = 0; const chance = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; }, ids = ['a', 'b', 'c'], time = () => `${String(9 + chance(3)).padStart(2, '0')}:${String(chance(12) * 5).padStart(2, '0')}`;
  for (let i = 0; i < 300; i++) {
    const rows = ids.map(id => row(id, min(5 * (1 + chance(12))), chance(8) === 0 && id !== 'a' ? { off: true } : {})), hours = Array.from({ length: chance(5) }, (_, n) => { const l = ids.slice(chance(3)); return hour(`h${n}`, time(), chance(4) === 0 ? { black: true } : chance(2) ? { start: ids[chance(3)]! } : { start: l[0]!, turns: l.map(id => ({ row: id, ...(chance(2) && { stays: min(5 * (1 + chance(6))) }) })) }); }), f = make(rows, hours, { after: (['again', 'stay', 'black'] as const)[chance(3)]! });
    const { said, got, first } = real(f, { start: 'a', most: 600 }); if (first.row === null) continue;
    // It begins again and has no end after that: nothing else comes.
    if (said?.then === first.row) { const more = endOf(first); assert.deepEqual(more, said); continue; }
    if (said === null) { if (first.ends !== null) assert.equal(got, null, JSON.stringify(f)); continue; }
    assert.deepEqual(got, said, JSON.stringify(f)); shown++; if (said.at !== first.ends) clocks++;
  }
  assert.ok(shown > 150 && clocks > 40, `${shown} ${clocks}`);
});
