// First and last days, closed days and turns: worked out a second time by a slow and simple calendar that goes through the year, and played.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkShow, closedOn, createPlayer, dropRow, hoursLost, hourOver, lastHour, newShow, nextHour, sayRepeat, staysNow } from '../src/index.ts';
import type { Hour, Mark, Row, ShowAsk, ShowDo, ShowEvent, ShowFile, Stays } from '../src/index.ts';

const MIN = 60_000, two = (n: number) => String(n).padStart(2, '0'), ymd = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const min = (n: number): Stays => ({ for: 'minutes', n }), hand: Stays = { for: 'hand' }, row = (id: string, stays: Stays = hand, more: Partial<Row> = {}): Row => ({ id, project: `projects/${id.toUpperCase()}`, stays, ...more });
const make = (rows: Row[], more: Partial<ShowFile> = {}): ShowFile => { const c = checkShow({ ...newShow('x'), rows, ...more }); assert.ok(c.ok, c.ok ? '' : c.reason); return c.file; };
const hour = (id: string, time: string, to: string | string[] | null, more: Partial<Hour> = {}): Hour => ({ id, time, do: to === null ? { black: true } : typeof to === 'string' ? { start: to } : { start: to[0]!, turns: to.map(row => ({ row })) }, ...more });
const at = (day: string, time = '00:00') => new Date(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8), +time.slice(0, 2), +time.slice(3)).getTime();
/** A room that does at once what it is told. */
function room(file: ShowFile, now: number, was: Mark | null = null) {
  const p = createPlayer({ file, at: now, was }), bad = new Set<string>(), r = { at: now, screen: '-', log: [] as string[], bad, p, now: p.now, tell, ask, go };
  function act(todo: ShowDo[]): void { for (const d of todo) if (d.do === 'check') tell({ is: 'checked', row: d.row, reason: bad.has(d.row) ? 'broken' : null }); else if (d.do === 'change' && bad.has(d.row)) tell({ is: 'failed', id: d.id, reason: 'broken' }); else if (d.do === 'change' || d.do === 'black') { r.screen = d.do === 'change' ? d.row : 'black'; const t = new Date(r.at); r.log.push(`${two(t.getHours())}:${two(t.getMinutes())} ${r.screen}`); tell({ is: 'changed', id: d.id }); } }
  function tell(e: ShowEvent): void { act(p.tell(e, r.at)); }
  function ask(a: ShowAsk) { const x = p.ask(a, r.at); act(x.todo); return x.answer; }
  function go(to: number, by = MIN): void { while (r.at < to) { r.at = Math.min(to, r.at + by); tell({ is: 'tick' }); } }
  return r;
}
const started = (f: ShowFile, now: number) => { const r = room(f, now); r.ask({ do: 'start' }); return r; };
function random(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

for (const zone of ['CET', 'EST5EDT', 'UTC']) test(`a year with first, last and closed days (${zone})`, () => {
  process.env.TZ = zone;
  const r = random(3), day = () => ymd(new Date(2026, 0, 1 + Math.floor(r() * 365))), pair = () => [day(), day()].sort() as [string, string], start = new Date(2025, 11, 1).getTime(), end = new Date(2027, 0, 1).getTime();
  let changes = 0, walked = 0;
  for (let n = 0; n < 12; n++) {
    const hours = Array.from({ length: 1 + Math.floor(r() * 6) }, (_, i): Hour => { const [first, last] = pair(), k = r(); return hour(`h${i}`, `${two(Math.floor(r() * (r() < 0.4 ? 4 : 24)))}:${two(Math.floor(r() * 2) * 30)}`, r() < 0.35 ? null : r() < 0.5 ? 'a' : ['b', 'a'], { ...r() < 0.4 && { days: [0, 1, 2, 3, 4, 5, 6].filter(() => r() < 0.5) }, ...k < 0.3 ? { first, last } : k < 0.45 ? { first } : k < 0.6 ? { last } : {} }); });
    if (r() < 0.5) hours.push(hour('all', '10:00', 'c'));
    // On some of them single dates are all there is, with weeks in between.
    if (n % 3 === 0) hours.length = 0;
    for (let i = 0; i < 4; i++) if (r() < 0.6) hours.push(hour(`one${i}`, '16:30', i % 2 ? null : ['a', 'b'], { repeat: 'once', date: day() }));
    // The closed days lie apart: a day less and more is where one goes wrong.
    const f = make([row('a'), row('b'), row('c')], { hours, ...r() < 0.7 && { closed: Array.from({ length: 1 + Math.floor(r() * 5) }, () => { const [first, last] = pair(); return r() < 0.6 ? { first } : { first, last: last > ymd(new Date(at(first) + 20 * 864e5)) ? first : last }; }) } });
    const season = f.hours.some(h => h.first ?? h.last);
    const isShut = (d: string) => !!f.closed?.some(c => d >= c.first && d <= (c.last ?? c.first)), key = (h: Hour | null) => JSON.stringify(h?.do ?? null), dark = JSON.stringify({ black: true });
    const comes = (h: Hour, today: string, d: Date) => (h.repeat === 'once' ? h.date === today : !h.days?.length || h.days.includes(d.getDay())) && (!h.first || today >= h.first) && (!h.last || today <= h.last);
    /** Does any hour come on this day or later? */
    const more = (from: Date) => { for (let i = 0; i < 400; i++) { const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i), t = ymd(d); if (!isShut(t) && f.hours.some(h => comes(h, t, d))) return true; } return false; };
    let came: Hour[] = [], shutBefore = false, wasShut = false, next = nextHour(f, start - 1), holds = lastHour(f, start - 1), lastDay = '';
    for (let t = start; t < end; t += 30 * MIN) {
      const d = new Date(t), today = ymd(d), clock = `${two(d.getHours())}:${two(d.getMinutes())}`;
      if (today !== lastDay) { lastDay = today; const is = isShut(today); if (is) { came = []; shutBefore = true; } else if (wasShut && !more(d)) came = [hour('list', '00:00', 'a')]; wasShut = is; }
      // Clocks that go back show 2:30 twice, and Show takes the first; an hour that is left out comes an hour later. Both are Show's own, held in hours.test.ts.
      if (!isShut(today)) for (const h of [...f.hours].reverse()) { const k = at(today, h.time); if (k === t && comes(h, today, d)) came.push(h); }
      came = came.filter(h => !h.last || today <= h.last);
      while (next && next.at <= t) { holds = next; walked++; next = nextHour(f, next.at); }
      if (t < start + 9 * 864e5) continue;
      const want: string = came.length ? key(came.at(-1)!) : season || shutBefore ? dark : 'null', is = lastHour(f, t);
      if (key(is?.hour ?? null) !== want) assert.fail(`${zone} ${today} ${clock}: ${key(is?.hour ?? null)}, right is ${want} in ${JSON.stringify(f)}`);
      if (key(holds?.hour ?? null) !== key(is?.hour ?? null)) assert.fail(`${zone} ${today} ${clock}: from one to the next ${key(holds?.hour ?? null)}, worked out ${key(is?.hour ?? null)} in ${JSON.stringify(f)}`);
      changes++;
    }
  }
  assert.ok(changes > 80_000 && walked > 2000, `${changes} ${walked}`);
});

test('closed: dark at 0:00, nothing comes, and dark until the next hour', () => {
  process.env.TZ = 'Europe/Berlin';
  const f = make([row('a'), row('b')], { hours: [hour('o', '10:00', 'a'), hour('n', '22:00', 'b'), hour('c', '02:00', null)], closed: [{ first: '2026-12-24', last: '2026-12-26' }] }), r = started(f, at('2026-12-23', '09:00'));
  r.go(at('2026-12-27', '12:00')); assert.deepEqual(r.log, ['09:00 black', '10:00 a', '22:00 b', '00:00 black', '10:00 a']);
  assert.deepEqual(closedOn(f, at('2026-12-26', '23:59')), f.closed![0]); assert.equal(closedOn(f, at('2026-12-27')), null);
  const s = started(f, at('2026-12-25', '15:00')); assert.equal(s.screen, 'black'); assert.deepEqual(s.now().closed, f.closed![0]); assert.deepEqual(s.now().hour, { id: 'c', at: at('2026-12-27', '02:00') });
  // The operator still can. After a crash it is what they chose.
  s.ask({ do: 'next' }); assert.equal(s.screen, 'a'); const m = s.p.mark(s.at), k = room(f, s.at + MIN, m); k.ask({ do: 'start' }); assert.equal(k.screen, 'a');
  // It waits for the visitor here too, and an edit in between does not lose it.
  const v = started(f, at('2026-12-23', '23:50')); v.tell({ is: 'use', on: true }); v.go(at('2026-12-24', '00:02')); assert.equal(v.screen, 'b'); assert.ok(v.now().waits); assert.ok(v.ask({ do: 'edit', rev: v.now().rev, file: { ...f, fade: 2 } }).ok); v.go(at('2026-12-24', '00:06')); assert.equal(v.screen, 'black');
});
test('closed today, written down today, counts at once; without any hour the list goes on afterwards', () => {
  const f = make([row('a', min(10)), row('b', min(10))]), r = started(f, at('2026-06-10', '12:00')); assert.equal(r.screen, 'a');
  assert.ok(r.ask({ do: 'edit', rev: r.now().rev, file: { ...f, closed: [{ first: '2026-06-10' }] } }).ok); assert.equal(r.screen, 'black'); r.go(at('2026-06-11', '00:15')); assert.deepEqual(r.log.slice(-2), ['00:00 a', '00:10 b']);
  assert.equal(started(r.now().file, at('2026-06-10', '13:00')).screen, 'black'); assert.notEqual(started(r.now().file, at('2026-08-10', '13:00')).screen, 'black');
});
test('first and last day: dark before and after, also after a restart months later', () => {
  const s = { first: '2026-06-01', last: '2026-08-31' }, f = make([row('a')], { hours: [hour('o', '10:00', 'a', s)] });
  for (const [d, t, want] of [['2026-03-01', '12:00', 'black'], ['2026-06-01', '09:59', 'black'], ['2026-06-01', '10:00', 'a'], ['2026-08-31', '23:59', 'a'], ['2026-09-01', '00:00', 'black'], ['2027-02-01', '12:00', 'black']] as const) assert.equal(started(f, at(d, t)).screen, want, d);
  const r = started(f, at('2026-08-30', '12:00')); r.go(at('2026-09-02')); assert.deepEqual(r.log, ['12:00 a', '00:00 black']); assert.equal(r.now().hour, null);
  assert.ok(hourOver(f.hours[0]!, at('2026-09-01'))); assert.ok(!hourOver(f.hours[0]!, at('2026-08-31', '23:00'))); assert.equal(sayRepeat(f.hours[0]!), 'every day from 2026-06-01 to 2026-08-31');
  // What always holds, holds again.
  const g = make([row('a'), row('b')], { hours: [hour('j', '11:00', 'b', { first: '2026-06-01', last: '2026-06-02' }), hour('o', '10:00', 'a')] }), q = started(g, at('2026-06-02', '12:00')); q.go(at('2026-06-03', '12:00')); assert.deepEqual(q.log, ['12:00 b', '00:00 a']);
});

const TWO = () => make([row('a'), row('n'), row('c', min(3))], { hours: [{ ...hour('w', '10:00', 'a', { days: [1, 2, 3, 4, 5] }), do: { start: 'a', turns: [{ row: 'a', stays: min(10) }, { row: 'n', stays: min(10) }] } }, hour('s', '10:00', ['n'], { days: [6] }), hour('e', '18:00', null)] });
test('the hour says who takes turns, in which order and for how long', () => {
  const f = TWO(), r = started(f, at('2026-06-05', '08:00')); r.go(at('2026-06-05', '10:35')); assert.deepEqual(r.log, ['08:00 black', '10:00 a', '10:10 n', '10:20 a', '10:30 n']);
  assert.equal(r.now().next, 'a'); assert.equal(r.now().ends, at('2026-06-05', '10:40')); assert.deepEqual(r.now().turns, (f.hours[0]!.do as { turns: unknown }).turns); assert.deepEqual(staysNow(r.now(), 'n'), min(10));
  r.go(at('2026-06-06', '12:00')); assert.deepEqual(r.log.slice(-2), ['18:00 black', '10:00 n']); assert.equal(r.now().next, null); assert.equal(r.now().ends, null);
  r.go(at('2026-06-07', '12:00')); assert.equal(r.screen, 'black');
  // In the middle of the day, after the PC was off.
  assert.equal(started(f, at('2026-06-05', '10:15')).screen, 'a'); const x = started(f, at('2026-06-05', '15:00')); x.go(at('2026-06-05', '15:21')); assert.deepEqual(x.log, ['15:00 a', '15:10 n', '15:20 a']); assert.equal(started(f, at('2026-06-06', '15:00')).screen, 'n');
  // After a crash: the row it had, and its turns.
  const k = room(f, at('2026-06-05', '15:00'), { row: 'n', dark: false, at: at('2026-06-05', '14:59') }); k.ask({ do: 'start' }); assert.equal(k.screen, 'n'); k.go(at('2026-06-05', '15:10')); assert.equal(k.screen, 'a');
});
test('Next, Back, Go, pause and visitors within the turns', () => {
  const r = started(TWO(), at('2026-06-05', '10:00')), press = (a: ShowAsk) => { r.ask(a); return r.screen; };
  assert.equal(press({ do: 'next' }), 'n'); assert.equal(press({ do: 'next' }), 'a'); assert.equal(press({ do: 'back' }), 'n'); assert.equal(press({ do: 'back' }), 'a');
  assert.equal(press({ do: 'go', row: 'c' }), 'c'); assert.equal(r.now().next, 'a'); r.go(r.at + 3 * MIN); assert.equal(r.screen, 'a'); press({ do: 'go', row: 'c' }); assert.equal(press({ do: 'back' }), 'n');
  r.ask({ do: 'pause', on: true }); r.go(r.at + 60 * MIN); assert.equal(r.screen, 'n'); r.ask({ do: 'pause', on: false }); r.tell({ is: 'use', on: true }); r.go(r.at + 12 * MIN); assert.equal(r.screen, 'n'); assert.ok(r.now().waits); r.tell({ is: 'use', on: false }); assert.equal(r.screen, 'a');
  r.ask({ do: 'dark', on: true }); assert.equal(r.now().dark, true); r.go(at('2026-06-05', '18:00')); assert.equal(r.screen, 'black'); assert.equal(r.now().turns, undefined); assert.equal(press({ do: 'start', row: 'c' }), 'c');
  for (const [after, want] of [['stay', ['10:00 a', '10:10 n']], ['black', ['10:00 a', '10:10 n', '10:20 black']]] as const) { const s = started({ ...TWO(), after }, at('2026-06-05', '10:00')); s.go(at('2026-06-05', '12:00')); assert.deepEqual(s.log, want); }
});
test('only one for half an hour, then as before', () => {
  const f = make([row('a', min(10)), row('n', min(10))], { hours: [hour('o', '10:00', ['a', 'n']), hour('m', '12:00', ['n']), hour('b', '12:30', ['a', 'n']), hour('e', '18:00', null)] }), r = started(f, at('2026-06-05', '11:55')); r.log.length = 0; r.ask({ do: 'go', row: 'n' }); r.go(at('2026-06-05', '12:45'));
  assert.deepEqual(r.log, ['11:55 n', '12:30 a', '12:40 n'], 'it plays already at 12:00, and nobody sees a change');
});
test('turns with a project that cannot play, or is left out', () => {
  const f = TWO(), r = room(f, at('2026-06-05', '09:00')); r.bad.add('a'); r.ask({ do: 'start' }); r.go(at('2026-06-05', '10:30')); assert.equal(r.screen, 'n'); r.bad.clear(); r.go(at('2026-06-05', '10:35')); assert.equal(r.screen, 'a');
  // Found out only at the change: the next of the turns, and not the one that played before.
  const s = started(make(f.rows, { hours: [f.hours[0]!] }), at('2026-06-05', '09:55')); s.ask({ do: 'go', row: 'c' }); s.go(at('2026-06-05', '09:59')); s.ask({ do: 'go', row: 'c' }); s.bad.add('a'); s.go(at('2026-06-05', '10:01')); assert.equal(s.screen, 'n');
  // None can: what plays goes on.
  const t = started(f, at('2026-06-06', '09:00')); t.ask({ do: 'go', row: 'a' }); t.bad.add('n'); t.go(at('2026-06-06', '11:00')); assert.equal(t.screen, 'a'); assert.equal(t.now().turns, undefined);
  const off = started(make([row('a', hand, { off: true }), ...f.rows.slice(1)], { hours: f.hours }), at('2026-06-05', '10:30')); assert.equal(off.screen, 'n');
});
test('the turns are edited while they play', () => {
  const f = TWO(), r = started(f, at('2026-06-05', '10:00')), g = structuredClone(f); g.hours[0]!.do = { start: 'c', turns: [{ row: 'c' }, { row: 'a', stays: min(2) }] };
  assert.ok(r.ask({ do: 'edit', rev: r.now().rev, file: g }).ok); assert.equal(r.screen, 'a'); assert.equal(r.now().next, 'c'); r.go(at('2026-06-05', '10:02')); assert.equal(r.screen, 'c');
  assert.ok(r.ask({ do: 'edit', rev: r.now().rev, file: { ...g, hours: [] } }).ok); assert.equal(r.now().turns, undefined); assert.equal(r.now().next, 'a');
});
test('a row that is taken out leaves the turns too', () => {
  const f = TWO(), g = dropRow(f, 'a'), k = dropRow(f, 'n'); assert.ok(checkShow(g).ok && checkShow(k).ok); assert.deepEqual(g.hours.map(h => h.do), [{ start: 'n', turns: [{ row: 'n', stays: min(10) }] }, { start: 'n', turns: [{ row: 'n' }] }, { black: true }]); assert.deepEqual(k.hours.map(h => h.id), ['w', 'e']); assert.deepEqual(hoursLost(f, 'n').map(h => h.id), ['s']); assert.deepEqual(hoursLost(f, 'a'), []);
});
test('a single date holds until the next hour, also after a restart weeks later', () => {
  const once = (id: string, date: string, time: string, to: string[] | null) => hour(id, time, to, { repeat: 'once', date }), f = make([row('a', min(10)), row('b', min(10)), row('c', min(10))], { hours: [once('x', '2026-12-01', '10:00', ['b', 'c']), once('y', '2026-12-20', '10:00', ['a'])] });
  const on = started(f, at('2026-12-01', '09:59')); on.go(at('2026-12-11', '12:00')); const k = room(f, on.at, on.p.mark(on.at)), fresh = started(f, on.at); k.ask({ do: 'start' }); assert.equal(k.screen, on.screen);
  for (const r of [on, k, fresh]) { r.log.length = 0; assert.deepEqual(r.now().turns, [{ row: 'b' }, { row: 'c' }]); r.go(r.at + 60 * MIN); assert.ok(r.log.length > 4 && r.log.every(l => /[bc]$/.test(l)), String(r.log)); }
  assert.equal(started(make(f.rows, { hours: [once('x', '2026-12-01', '18:00', null), once('y', '2026-12-20', '10:00', ['a'])] }), at('2026-12-11', '12:00')).screen, 'black');
});
test('what a file may not say', () => {
  const f = TWO(), no = (h: object, more = {}) => { const c = checkShow({ ...f, hours: [{ ...f.hours[0], ...h }], ...more }); return c.ok ? '' : c.reason; };
  assert.match(no({ do: { start: 'n', turns: [{ row: 'a' }, { row: 'n' }] } }), /first of those/); assert.match(no({ do: { start: 'a', turns: [{ row: 'a' }, { row: 'a' }] } }), /twice/); assert.match(no({ do: { start: 'a', turns: [{ row: 'a' }, { row: 'z' }] } }), /not in the list/); assert.match(no({ do: { start: 'a', turns: [] } }), /first of those/); assert.match(no({ do: { start: 'a', turns: [{ row: 'a', stays: { for: 'minutes', n: 0 } }] } }), /minutes/);
  assert.match(no({ first: '2026-06-31' }), /does not exist/); assert.match(no({ first: '2026-06-02', last: '2026-06-01' }), /before the first/); assert.match(no({ repeat: 'once', date: '2026-06-01', last: '2026-06-02' }), /comes once/);
  assert.match(no({}, { closed: [{ first: '2026-06-02', last: '2026-06-01' }] }), /before the first/); assert.match(no({}, { closed: [{}] }), /does not exist/); assert.match(no({}, { closed: 3 }), /cannot be read/); assert.match(no({}, { closed: Array(201).fill({ first: '2026-06-02' }) }), /200 at most/);
  const rows = Array.from({ length: 50 }, (_, i) => row(`r${i}`)), many = (n: number) => checkShow({ ...f, rows, hours: Array.from({ length: n }, (_, i) => hour(`h${i}`, '10:00', rows.map(r => r.id))) }); assert.ok(many(40).ok); const c = many(41); assert.match(c.ok ? '' : c.reason, /2050 projects that take turns, 2000 at most/);
  // What was not there is not written: a file of before stays the same, letter by letter.
  assert.deepEqual(Object.keys(make([row('a')], { closed: [] })), ['format', 'name', 'rows', 'hours', 'after', 'polite', 'fade']); assert.deepEqual(make([row('a')], { closed: [{ first: '2026-06-02', last: '2026-06-02' }] }).closed, [{ first: '2026-06-02' }]);
});
