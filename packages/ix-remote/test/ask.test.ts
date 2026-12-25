import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkShow, type ShowNow } from '@artlux/ix-show';
import { clean } from '../src/ask.ts';
import { FILE, falseShow } from './false-show.ts';

const now: ShowNow = falseShow().now(), edit = (f: (x: any) => void) => { const file: any = structuredClone(FILE); f(file); return clean({ do: 'edit', rev: 1, file }, now); };
test('presses: only what is known, with nothing added', () => {
  assert.deepEqual(clean({ do: 'next', x: 1 }, now), { do: 'next' }); assert.deepEqual(clean({ do: 'go', row: 'sea' }, now), { do: 'go', row: 'sea' }); assert.deepEqual(clean({ do: 'start' }, now), { do: 'start' });
  for (const x of [null, 5, [], {}, { do: 'quit' }, { do: 'go' }, { do: 'go', row: '__proto__' }, { do: 'start', row: 'x' }, { do: 'pause' }, { do: 'dark', on: 'yes' }, { do: 'edit' }, { do: 'edit', file: { rows: 5, hours: [] } }]) assert.equal(typeof clean(x, now), 'string', JSON.stringify(x));
});
test('an edit changes the order, the stays and the hours, and nothing else', () => {
  const a = edit(f => { f.rows.reverse(); f.rows[0].stays = { for: 'visits', n: 7 }; f.rows[1].fade = 9; f.name = 'Mine'; f.polite = 0; f.after = 'black'; f.hours.push({ id: 'h-1', time: '7:05', do: { start: 'sea', evil: 1 }, repeat: 'once', date: '2026-06-20', more: 1 }); }) as any;
  assert.deepEqual(a.file.rows.map((r: any) => r.id), ['forest', 'autumn', 'sea']); assert.deepEqual(a.file.rows[0].stays, { for: 'visits', n: 7 }); assert.equal(a.file.rows[1].fade, undefined); assert.deepEqual([a.file.name, a.file.polite, a.file.after], [FILE.name, 5, 'again']);
  assert.deepEqual(a.file.hours[3], { id: 'h-1', time: '07:05', do: { start: 'sea' }, repeat: 'once', date: '2026-06-20' }); assert.ok(checkShow(a.file).ok);
});
test('a phone keeps what it cannot say: who takes turns, the first and last day, the closed days', () => {
  const file = structuredClone(FILE), turns = [{ row: 'sea', stays: { for: 'minutes' as const, n: 10 } }, { row: 'autumn' }]; file.closed = [{ first: '2026-12-24', last: '2026-12-26' }]; file.hours[0] = { ...file.hours[0]!, do: { start: 'sea', turns }, first: '2026-06-01', last: '2026-08-31' }; const on: ShowNow = falseShow(file).now();
  // As a page that knows nothing of them would send it.
  const put = (x: object) => { const f: any = structuredClone(file); f.hours[0] = { id: 'open', time: '10:15', do: { start: 'sea' }, repeat: 'daily', ...x }; const a = clean({ do: 'edit', rev: 1, file: f }, on) as any; assert.equal(typeof a, 'object', a); assert.ok(checkShow(a.file).ok); assert.deepEqual(a.file.closed, file.closed); return a.file.hours[0]; };
  assert.deepEqual(put({}), { id: 'open', time: '10:15', do: { start: 'sea', turns }, repeat: 'daily', first: '2026-06-01', last: '2026-08-31' }); assert.deepEqual(put({ repeat: 'weekly', days: [2] }).last, '2026-08-31');
  assert.deepEqual(put({ do: { start: 'forest' } }).do, { start: 'forest' }); assert.deepEqual(put({ do: { black: true } }), { id: 'open', time: '10:15', do: { black: true }, repeat: 'daily', first: '2026-06-01', last: '2026-08-31' });
  assert.deepEqual(put({ repeat: 'once', date: '2026-07-14' }), { id: 'open', time: '10:15', do: { start: 'sea', turns }, repeat: 'once', date: '2026-07-14' }); assert.deepEqual(put({ do: { start: 'sea', turns: [{ row: 'evil' }] }, first: '2020-01-01' }).do, { start: 'sea', turns });
});
test('an hour that is as it was comes as its id alone, or whole from an older page; an id that is gone is refused', () => {
  const slim = (hours: unknown[]) => clean({ do: 'edit', rev: 1, file: { rows: FILE.rows.map(({ id, project, stays }) => ({ id, project, stays })), hours } }, now) as any, ids = FILE.hours.map(h => ({ id: h.id }));
  assert.deepEqual(slim(ids).file, FILE); assert.deepEqual(slim(structuredClone(FILE.hours)).file, FILE); assert.deepEqual(slim([ids[0], { ...FILE.hours[1], time: '15:00' }, FILE.hours[2]]).file.hours.map((h: any) => h.time), ['09:00', '15:00', '18:00']); assert.deepEqual(slim(ids.slice(1)).file.hours, FILE.hours.slice(1), 'removed');
  assert.match(slim([...ids, { id: 'gone' }]), /not complete/); assert.match(slim([{ id: '__proto__' }]), /not complete/); assert.match(slim([ids[0], ids[0]]), /twice/);
});
test('no project comes in, goes out, or becomes another one', () => {
  assert.match(edit(f => f.rows.push({ id: 'n', project: 'projects/New', stays: { for: 'hand' } })) as string, /added on the PC/); assert.match(edit(f => { f.rows[0].project = '../../secret'; }) as string, /added on the PC/); assert.match(edit(f => f.rows.push(f.rows[0])) as string, /added on the PC/); assert.match(edit(f => f.rows.pop()) as string, /removed on the PC/);
});
test('wrong numbers, days and hours are refused in words', () => {
  for (const n of [0, -1, 1.5, 1e9, NaN, '5', null]) assert.match(edit(f => { f.rows[0].stays = { for: 'minutes', n }; }) as string, /1 to/);
  const h = (x: object) => edit(f => f.hours.push({ id: 'h', time: '10:00', do: { black: true }, ...x }));
  assert.equal(typeof h({}), 'object'); assert.match(h({ time: '25:00' }) as string, /no time/); assert.match(h({ do: { start: 'gone' } }) as string, /not in the list/); assert.match(h({ repeat: 'once', date: '2026-02-31' }) as string, /does not exist/); assert.match(h({ repeat: 'once' }) as string, /does not exist/); assert.match(h({ repeat: 'weekly', days: [9] }) as string, /one day/); assert.match(h({ id: 'open' }) as string, /twice/); assert.match(edit(f => { f.hours = Array.from({ length: 201 }, (_, i) => ({ id: `h${i}`, time: '10:00', do: { black: true } })); }) as string, /at most/);
});
