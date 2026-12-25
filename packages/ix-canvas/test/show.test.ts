import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ShowFile, ShowNow } from '@artlux/ix-show';
import { checkShow, dropRow, sayDays, sayDo, sayOnly } from '@artlux/ix-show';
import { same, addHour, addRow, byTime, leftText, moveRow, newSteps, partOf, send, staysAs, takeTheirs, tellNow, timeOf, timeText, withClosed, withRow, withTurns, wrongHour } from '../src/show.ts';
import type { ShowSide } from '../src/show.ts';

const file = (): ShowFile => ({ format: 1, name: 'Summer', rows: [{ id: 'a', project: 'projects/Sea', stays: { for: 'minutes', n: 20 } }, { id: 'b', project: 'projects/Autumn', stays: { for: 'visits', n: 4 } }, { id: 'c', project: 'projects/Quiz', stays: { for: 'signal' }, off: true }], hours: [{ id: 'h', time: '14:00', do: { start: 'b' } }], after: 'again', polite: 5, fade: 1 });
const now = (more: Partial<ShowNow> = {}): ShowNow => ({ rev: 1, file: file(), plays: true, paused: false, dark: false, row: 'a', at: 0, began: 0, ends: 1_200_000, left: null, visitsLeft: null, waits: null, changes: false, next: 'b', hour: null, bad: {}, names: { a: 'Night by the sea', b: 'Autumn table' }, ...more });

test('the time that is left, and what comes then', () => {
  assert.deepEqual([leftText(456_000), leftText(455_001), leftText(0), leftText(3_900_000)], ['7:36', '7:36', '0:00', '1:05:00']);
  assert.deepEqual(tellNow(now(), 744_000), { text: '7:36 left', then: 'Autumn table' }); assert.equal(partOf(now(), 300_000), 0.25);
  assert.equal(tellNow(now({ paused: true, ends: null, left: 60_000 }), 5e6).text, 'Paused, 1:00 left'); assert.equal(partOf(now({ paused: true, ends: null, left: 300_000 }), 5e6), 0.75);
  assert.match(tellNow(now({ waits: 1_500_000 }), 1_200_000).warn!, /5:00 at most/);
  assert.equal(tellNow(now({ row: 'b', ends: null, visitsLeft: 1 }), 0).text, '1 visit left'); assert.equal(partOf(now({ row: 'b', ends: null, visitsLeft: 1 }), 0), 0.75);
  assert.equal(tellNow(now({ row: 'c', ends: null }), 0).text, 'Until it says so'); assert.equal(tellNow(now({ row: null, ends: null }), 0).text, 'Black, by the hours');
});
test('an hour as people write it', () => {
  assert.deepEqual(['9', '9:30', '0930', '9.30', '18h', '14h30', '24', '9:60', 'noon', ''].map(timeOf), ['09:00', '09:30', '09:30', '09:30', '18:00', '14:30', null, null, null, null]); assert.deepEqual([timeText('09:00'), timeText('00:05'), timeText('14:00')], ['9:00', '0:05', '14:00']);
});
test('the list: moved, once more, removed with its hours', () => {
  const ids = (f: ShowFile) => f.rows.map(r => r.id).join(''); const f = file();
  assert.deepEqual([ids(moveRow(f, 'a', 2)), ids(moveRow(f, 'c', 0)), ids(moveRow(f, 'b', 9)), ids(moveRow(f, 'a', -3))], ['bca', 'cab', 'acb', 'abc']); assert.equal(moveRow(f, 'a', 0), f, 'nothing to do');
  const more = addRow(f, 'projects/Sea', 'a'); assert.deepEqual(more.rows.map(r => r.project), ['projects/Sea', 'projects/Sea', 'projects/Autumn', 'projects/Quiz']); assert.equal(new Set(more.rows.map(r => r.id)).size, 4);
  assert.deepEqual(dropRow(f, 'b').hours, []); assert.equal('off' in withRow(f, 'c', { off: undefined as never }).rows[2]!, false); assert.deepEqual(staysAs('minutes', { for: 'signal' }), { for: 'minutes', n: 15 });
});
test('the hours: a new one, their order, and what is wrong', () => {
  const f = addHour(file()); assert.deepEqual(f.hours[1], { id: 'hour2', time: '15:00', repeat: 'daily', do: { start: 'a' } }); assert.deepEqual(byTime([f.hours[1]!, f.hours[0]!]).map(h => h.time), ['14:00', '15:00']);
  const it = (h: object, n = now()) => wrongHour(n, { id: 'x', time: '10:00', do: { black: true }, ...h }, new Date(2026, 11, 25, 9).getTime());
  assert.equal(it({}), null); assert.match(it({ do: { start: 'c' } })!, /left out/); assert.match(it({ do: { start: 'z' } })!, /not in the list/); assert.match(it({ do: { start: 'b' } }, now({ bad: { b: 'x' } }))!, /cannot play/);
  assert.match(it({ repeat: 'once', date: '2026-12-24' })!, /over/); assert.equal(it({ repeat: 'once', date: '2026-12-25' }), null); assert.match(it({ repeat: 'weekly', days: [] })!, /No day/);
});
test('who takes turns from an hour on: said, changed, and only wrong when none can play', () => {
  const put = (f: ShowFile, change: Parameters<typeof withTurns>[2]) => { const n = withTurns(f, 'h', change), c = checkShow(n); assert.ok(c.ok, c.ok ? '' : c.reason); return n; }, of = (f: ShowFile) => f.hours[0]!.do as { start: string; turns?: unknown[] };
  const two = put(file(), l => [...l, { row: 'a', stays: { for: 'minutes', n: 10 } }]); assert.deepEqual(of(two), { start: 'b', turns: [{ row: 'b' }, { row: 'a', stays: { for: 'minutes', n: 10 } }] }); assert.equal(sayDo(now({ file: two }), two.hours[0]!), 'Autumn table, Night by the sea 10 min');
  assert.equal(of(put(two, l => [l[1]!, l[0]!])).start, 'a', 'the first one starts'); assert.deepEqual(of(put(two, l => l.slice(0, 1))), { start: 'b', turns: [{ row: 'b' }] }); assert.equal(withTurns(two, 'h', () => []).hours[0], two.hours[0]);
  const left = dropRow(two, 'b'); assert.ok(checkShow(left).ok); assert.equal(of(left).start, 'a');
  const wrong = (bad: Record<string, string>, f = two) => wrongHour(now({ file: f, bad }), f.hours[0]!, 0); assert.equal(wrong({ b: 'x' }), null); assert.match(wrong({ a: 'x', b: 'x' })!, /None/); assert.match(wrong({ b: 'x' }, put(two, l => l.slice(0, 1)))!, /^Its project cannot/);
  const n = now({ file: two, turns: [{ row: 'a', stays: { for: 'visits', n: 2 } }], ends: null, visitsLeft: 1 }); assert.equal(partOf(n, 0), 0.5, 'as long as in these turns');
});
test('the clock comes before the time of the row is over: the time left is until then', () => {
  const t = new Date(2026, 5, 15, 17, 40).getTime(), f = { ...file(), hours: [{ id: 'k', time: '18:00', do: { black: true as const } }] }, put = (ends: number, more: Partial<ShowNow> = {}) => now({ file: f, began: t, ends: t + ends * 60_000, hour: { id: 'k', at: t + 20 * 60_000 }, ...more });
  assert.deepEqual(tellNow(put(90), t), { text: '20:00 left', then: 'black' }); assert.equal(partOf(put(90), t + 5 * 60_000), 0.25); assert.deepEqual(tellNow(put(20), t), { text: '20:00 left', then: 'black' }, 'at the same moment'); assert.deepEqual(tellNow(put(19), t), { text: '19:00 left', then: 'Autumn table' });
  assert.deepEqual(tellNow(put(500, { file: { ...f, closed: [{ first: '2026-06-16' }], hours: [] }, hour: { id: '', at: new Date(2026, 5, 16).getTime() } }), t), { text: '6:20:00 left', then: 'closed' });
});
test('what only the button would start, and when nothing can play', () => {
  const f = { ...file(), after: 'stay' as const, rows: file().rows.map(({ off: _, ...r }) => r) }, at = (more: Partial<ShowNow>) => tellNow(now({ file: f, ends: null, ...more }), 0).text; assert.equal(at({ row: 'c', next: 'a' }), 'Until you press Next'); assert.equal(at({ row: 'b', next: 'c' }), 'Until you press Next'); assert.equal(at({ row: 'c', next: null }), 'It stays');
  assert.equal(at({ row: 'c', next: 'a', turns: [{ row: 'c' }, { row: 'a' }] }), 'Until it says so', 'in these turns it is not the last'); assert.deepEqual(tellNow(now({ row: null, ends: null, next: null, bad: { a: 'x', b: 'x' } }), 0), { text: 'No project can play', then: '' });
});
test('dates as one says them, and the closed days', () => {
  const t = '2026-12-25', d = (first: string, last?: string) => sayDays({ first, ...(last && { last }) }, t);
  assert.deepEqual([d('2026-12-24', '2026-12-26'), d('2026-05-01'), d('2026-05-01', '2026-05-01'), d('2026-06-01', '2026-08-31'), d('2026-12-30', '2027-01-02'), d('2027-05-01', '2027-05-03'), d('2027-05-30', '2027-06-01')], ['24 to 26 December', '1 May', '1 May', '1 June to 31 August', '30 December 2026 to 2 January 2027', '1 to 3 May 2027', '30 May to 1 June 2027']);
  assert.deepEqual([sayOnly({}, t), sayOnly({ first: '2026-06-01', last: '2026-08-31' }, t), sayOnly({ first: '2026-06-01' }, t), sayOnly({ last: '2026-08-31' }, t), sayOnly({ first: '2026-06-01', last: '2026-06-01' }, t)], ['', 'from 1 June to 31 August', 'from 1 June', 'until 31 August', 'only 1 June']);
  const at = new Date(2026, 11, 25, 12).getTime(), dark = (last?: string) => tellNow(now({ row: null, ends: null, closed: { first: '2026-12-24', ...(last && { last }) } }), at).text; assert.deepEqual([dark('2026-12-26'), dark('2026-12-25'), dark()], ['Closed until 26 December', 'Closed today', 'Closed today']);
  const one = { first: '2026-12-24' }, f = withClosed(file(), null, one); assert.deepEqual(f.closed, [one]); const g = withClosed(withClosed(f, null, { first: '2026-05-01' }), one, { first: '2026-12-24', last: '2026-12-26' }); assert.deepEqual(g.closed, [{ first: '2026-12-24', last: '2026-12-26' }, { first: '2026-05-01' }]); assert.equal('closed' in withClosed(f, one, null), false);
});
test('a show that was read again is the same one, whatever the order of its things', () => {
  const f = addHour(file()), r = checkShow(f); assert.ok(r.ok); assert.notEqual(JSON.stringify(r.file), JSON.stringify(f)); assert.equal(same(r.file, f), true); assert.equal(same(r.file, moveRow(f, 'a', 1)), false); assert.equal(same({ ...f, extra: 1 }, f), false); assert.equal(same([], {}), false);
});
test('edits go one after the other, each from what the last one made; undo, redo, and somebody else in between', async () => {
  let state = now(); const revs: number[] = [], steps = newSteps(), waiting: (() => void)[] = [];
  const side = { ask: async a => { if (a.do !== 'edit') return { ok: true }; revs.push(a.rev); if (a.rev !== state.rev) return { ok: false, reason: 'late' }; setTimeout(() => { state = { ...state, rev: state.rev + 1, file: a.file }; for (const w of waiting.splice(0)) w(); }, 5); return { ok: true }; } } as ShowSide;
  const get = () => ({ ...side, now: state }), until = async (file: ShowFile) => { while (JSON.stringify(state.file) !== JSON.stringify(file)) await new Promise<void>(r => waiting.push(r)); }, go = (w: Parameters<typeof send>[3]) => send(steps, get, until, w);
  assert.deepEqual(await Promise.all([go(f => moveRow(f, 'a', 2)), go(f => ({ ...f, fade: 3 })), go(f => f)]), [null, null, null]); assert.deepEqual(revs, [1, 2]); assert.equal(state.file.fade, 3); assert.equal(state.file.rows[2]!.id, 'a');
  await go('undo'); await go('undo'); assert.deepEqual(state.file, file()); await go('redo'); assert.equal(state.file.rows[2]!.id, 'a'); assert.equal(state.file.fade, 1);
  state = { ...state, rev: 40, file: { ...state.file, name: 'Winter' } }; assert.match((await go('undo'))!, /elsewhere/); assert.equal(state.file.name, 'Winter');
});
test('what the assistant has changed is taken back by the same Undo; an old one is no step any more', () => {
  const a = file(), b = { ...a, fade: 3 }, c = { ...b, name: 'Spring' }, at = (f: ShowFile) => ({ file: f }) as ShowNow, s = newSteps();
  takeTheirs(s, { now: at(b), theirs: [{ n: 1, was: a, is: b }] }); takeTheirs(s, { now: at(b), theirs: [{ n: 1, was: a, is: b }] }); assert.deepEqual(s.back, [{ was: a, is: b }], 'once');
  // Somebody has changed it since: this step would take back more than itself.
  takeTheirs(s, { now: at(a), theirs: [{ n: 1, was: a, is: b }, { n: 2, was: b, is: c }] }); assert.equal(s.back.length, 1); assert.equal(s.seen, 2);
});
