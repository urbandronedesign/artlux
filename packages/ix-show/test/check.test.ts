import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkShow, isProjectPath, newProjects, newShow } from '../src/index.ts';

const whole = () => ({ format: 1, name: 'My show', after: 'again', polite: 5, fade: 1, rows: [{ id: 'a', project: 'projects/Autumn table', stays: { for: 'minutes', n: 20 }, fade: 2 }, { id: 'b', project: 'projects/Night by the sea', stays: { for: 'signal' }, off: true }], hours: [{ id: 'h', time: '9:00', days: [1, 3], do: { start: 'a' } }, { id: 'k', time: '18:00', repeat: 'once', date: '2028-02-29', do: { black: true } }] }) as any;
const reason = (f: (s: any) => void) => { const s = whole(); f(s); const c = checkShow(s); return c.ok ? null : c.reason; };

test('a whole show passes, and only what the format knows stays', () => {
  const s = whole(); s.extra = 1; s.rows[0].extra = 1;
  const c = checkShow(s); assert.ok(c.ok);
  assert.deepEqual(c.file, { ...whole(), hours: [{ ...whole().hours[0], time: '09:00' }, whole().hours[1]] });
  assert.deepEqual(checkShow(c.file), c); assert.ok(checkShow(newShow('x')).ok);
});
test('each wrong field is refused, with a reason', () => {
  const wrong: [string, (s: any) => void][] = [
    ['newer', s => s.format = 2], ['not a show', s => delete s.format], ['name', s => s.name = ' '], ['name', s => s.name = 'x'.repeat(121)], ['after', s => s.after = 'x'], ['visitor', s => s.polite = 121], ['visitor', s => s.polite = NaN], ['fade', s => s.fade = 11], ['fade', s => s.fade = '1'], ['fade', s => s.rows[0].fade = -1],
    ['list', s => s.rows = {}], ['200', s => s.rows = Array(201).fill(s.rows[0])], ['Row 1', s => s.rows[0] = null], ['id', s => s.rows[0].id = 'constructor'], ['id', s => s.rows[0].id = '__proto__'], ['same id', s => s.rows[1].id = 'a'], ['inside', s => s.rows[0].project = '../x'],
    ['stays', s => delete s.rows[0].stays], ['stays', s => s.rows[0].stays = { for: 'ever' }], ['minutes', s => s.rows[0].stays.n = 0], ['minutes', s => s.rows[0].stays.n = Infinity], ['whole', s => s.rows[0].stays = { for: 'visits', n: 1.5 }], ['off', s => s.rows[0].off = 1],
    ['time', s => s.hours[0].time = '24:00'], ['time', s => s.hours[0].time = 9], ['days', s => s.hours[0].days = [7]], ['days', s => s.hours[0].days = [1, 1]], ['days', s => s.hours[0].days = 'Mon'], ['date', s => s.hours[1].date = '2026-02-29'], ['date', s => s.hours[1].date = '2026-06-31'], ['date', s => delete s.hours[1].date], ['often', s => s.hours[0].repeat = 'monthly'], ['not in the list', s => s.hours[0].do = { start: 'z' }], ['what it does', s => delete s.hours[0].do], ['same id', s => s.hours[1].id = 'h']];
  for (const [word, f] of wrong) { const r = reason(f); assert.ok(r?.includes(word), `${f}: ${r}`); assert.match(r!, /\.$/); }
  for (const x of [null, undefined, 1, 'x', [], [1]]) assert.equal(checkShow(x).ok, false);
});
test('anything at all is refused and never throws', () => {
  const junk = [null, undefined, 0, -1, NaN, 1e99, '', 'x', [], {}, [null], true, { for: 'minutes' }, { start: {} }];
  const walk = (at: any, root: any) => { for (const k of Object.keys(at)) { const v = at[k]; for (const j of junk) { at[k] = j; const c = checkShow(root); assert.equal(typeof c.ok, 'boolean'); if (c.ok) assert.ok(checkShow(c.file).ok); } at[k] = v; if (v && typeof v === 'object') walk(v, root); } };
  const s = whole(); walk(s, s);
});
test('a project is always below the show, on each system', () => {
  for (const p of ['projects/Sea', 'Sea', 'a/b/c', 'projects/Pièce 2', 'x..y']) assert.ok(isProjectPath(p), p);
  for (const p of ['', '/', '/x', 'x/', 'a//b', '..', '../x', 'a/../b', './a', 'C:/x', 'C:x', 'a\\b', '\\\\pc\\x', 'a\0b', 'a/.hidden', 'con', 'a/NUL.txt', 'a.', 'a ', ' a', 'a/b*', 'x'.repeat(241), 'a/'.repeat(9) + 'a', null, 3]) assert.equal(isProjectPath(p), false, String(p));
});
test('what a phone may not add is named', () => {
  const a = whole(), b = whole(); b.rows.push({ ...b.rows[0], id: 'c' }); assert.deepEqual(newProjects(a, b), []); b.rows.push({ ...b.rows[0], id: 'd', project: 'projects/New' }); assert.deepEqual(newProjects(a, b), ['projects/New']);
});
