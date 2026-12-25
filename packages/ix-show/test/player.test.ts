import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkShow, createPlayer, lastHour, newShow } from '../src/index.ts';
import type { Hour, Mark, Row, ShowAsk, ShowDo, ShowEvent, ShowFile, Stays } from '../src/index.ts';

process.env.TZ = 'Europe/Berlin';
const MIN = 60_000, T0 = new Date(2026, 4, 5, 12, 0).getTime();
const min = (n: number): Stays => ({ for: 'minutes', n }), row = (id: string, stays: Stays = min(10), more: Partial<Row> = {}): Row => ({ id, project: `projects/${id.toUpperCase()}`, stays, ...more });
const make = (rows: Row[], more: Partial<ShowFile> = {}): ShowFile => { const c = checkShow({ ...newShow('x'), rows, ...more }); assert.ok(c.ok, c.ok ? '' : c.reason); return c.file; };
type Open = Extract<ShowDo, { id: number }>;
/** A room that does what it is told, at once unless `slow`. */
function room(file: ShowFile, { at = T0, was = null as Mark | null } = {}) {
  const p = createPlayer({ file, at, was }), broken = new Set<string>(), log: string[] = [], state = { at, slow: false, mute: false, open: null as Open | null, screen: null as string | null, dark: false, stopped: false };
  const act = (todo: ShowDo[]): void => { for (const d of todo) {
    if (d.do === 'dark') { r.dark = d.on; log.push(d.on ? 'dark' : 'light'); } else if (d.do === 'stop') { r.open = null; r.screen = null; r.stopped = true; log.push('stop'); }
    else if (d.do === 'check') { if (!r.mute) tell({ is: 'checked', row: d.row, reason: broken.has(d.row) ? 'broken' : null }); } else { assert.equal(r.open, null, 'two changes at once'); r.open = d; if (!r.slow) done(); }
  } };
  const tell = (e: ShowEvent): void => act(p.tell(e, r.at)), ask = (a: ShowAsk) => { const x = p.ask(a, r.at); act(x.todo); return x.answer; };
  function done(): void { const d = r.open!; r.open = null; if (d.do === 'change' && broken.has(d.row)) { log.push(`!${d.row}`); tell({ is: 'failed', id: d.id, reason: 'broken' }); } else { r.screen = d.do === 'change' ? d.row : 'black'; log.push(r.screen); tell({ is: 'changed', id: d.id }); } }
  const go = (ms: number, by = 1000) => { const end = r.at + ms; while (r.at < end) { r.at = Math.min(end, r.at + by); tell({ is: 'tick' }); } };
  const r = Object.assign(state, { p, broken, log, tell, ask, done, go, now: p.now, edit: (f: ShowFile) => ask({ do: 'edit', rev: p.now().rev, file: f }) });
  return r;
}

test('one after the other, and from the top again', () => {
  const r = room(make([row('a'), row('b', min(5)), row('c', min(1), { off: true })]));
  assert.ok(r.ask({ do: 'start' }).ok); assert.equal(r.now().row, 'a'); assert.equal(r.now().next, 'b'); assert.equal(r.now().ends, T0 + 10 * MIN);
  r.go(10 * MIN - 1000); assert.equal(r.screen, 'a'); r.go(1000); assert.equal(r.screen, 'b'); r.go(5 * MIN); assert.deepEqual(r.log, ['a', 'b', 'a']);
});
test('after the last row: stay, or black; Next goes on from there', () => {
  const s = room(make([row('a'), row('b')], { after: 'stay' })); s.ask({ do: 'start' }); s.go(60 * MIN); assert.deepEqual(s.log, ['a', 'b']); assert.equal(s.now().ends, null); s.ask({ do: 'next' }); assert.equal(s.screen, 'a');
  const b = room(make([row('a'), row('b')], { after: 'black' })); b.ask({ do: 'start' }); b.go(60 * MIN); assert.deepEqual(b.log, ['a', 'b', 'black']); assert.equal(b.now().row, null); assert.equal(b.now().next, 'a'); b.ask({ do: 'back' }); assert.equal(b.screen, 'b'); b.ask({ do: 'next' }); assert.equal(b.screen, 'black'); b.ask({ do: 'next' }); assert.equal(b.screen, 'a');
});
test('visits, a signal, and by hand', () => {
  const r = room(make([row('a', { for: 'visits', n: 2 }), row('b', { for: 'signal' }), row('c', { for: 'hand' })])); r.ask({ do: 'start' });
  const visit = () => { r.tell({ is: 'visit', on: true }); r.go(5000); r.tell({ is: 'visit', on: false }); };
  // An end without a beginning is that of the project before.
  r.tell({ is: 'visit', on: false }); assert.equal(r.now().visitsLeft, 2); visit(); assert.equal(r.now().visitsLeft, 1); r.go(99 * MIN); assert.equal(r.screen, 'a'); visit(); assert.equal(r.screen, 'b');
  r.tell({ is: 'signal', do: 'next' }); assert.equal(r.screen, 'b', 'too early'); r.go(2000); r.tell({ is: 'use', on: true }); r.tell({ is: 'signal', do: 'next' }); assert.equal(r.screen, 'c', 'the project says so itself: nobody waits');
  r.go(999 * MIN); assert.equal(r.screen, 'c'); r.tell({ is: 'signal', do: 'go', to: ' b ' }); assert.equal(r.screen, 'b'); r.go(2000); r.tell({ is: 'signal', do: 'go', to: 'nobody' }); r.tell({ is: 'signal', do: 'back' }); assert.equal(r.screen, 'a');
});
test('pause holds the time, and a hand still gets on', () => {
  const r = room(make([row('a'), row('b')])); r.ask({ do: 'start' }); r.go(4 * MIN); r.ask({ do: 'pause', on: true }); assert.equal(r.now().left, 6 * MIN); assert.equal(r.now().ends, null);
  const rev = r.now().rev; r.go(60 * MIN); assert.equal(r.screen, 'a'); assert.equal(r.now().rev, rev, 'nothing happened'); r.ask({ do: 'pause', on: false }); assert.equal(r.now().ends, r.at + 6 * MIN); r.go(6 * MIN); assert.equal(r.screen, 'b');
  r.ask({ do: 'pause', on: true }); r.ask({ do: 'next' }); assert.equal(r.screen, 'a'); r.go(99 * MIN); assert.equal(r.screen, 'a'); assert.equal(r.now().left, 10 * MIN);
});
test('it waits for a visitor, five minutes at most, and not for a hand', () => {
  const start = () => { const r = room(make([row('a'), row('b')])); r.ask({ do: 'start' }); r.tell({ is: 'use', on: true }); r.go(10 * MIN); assert.equal(r.now().waits, r.at + 5 * MIN); assert.equal(r.now().ends, null); return r; };
  const a = start(); a.go(2 * MIN); a.tell({ is: 'use', on: false }); assert.equal(a.screen, 'b'); assert.equal(a.now().waits, null);
  const b = start(); b.go(5 * MIN - 1000); assert.equal(b.screen, 'a'); b.go(1000); assert.equal(b.screen, 'b');
  const c = start(); c.ask({ do: 'next' }); assert.equal(c.screen, 'b');
  // Those that cannot be opened do not add five minutes each.
  const d = room(make([row('a'), row('b'), row('c'), row('d')])); d.mute = true; d.ask({ do: 'start' }); d.tell({ is: 'use', on: true }); d.broken.add('b'); d.broken.add('c'); d.go(15 * MIN); assert.deepEqual(d.log, ['a', '!b', '!c', 'd']);
  const e = room(make([row('a'), row('b')], { polite: 0 })); e.ask({ do: 'start' }); e.tell({ is: 'visit', on: true }); e.go(10 * MIN); assert.equal(e.screen, 'b');
});
test('a project that cannot be opened is skipped and said, and tried again', () => {
  const r = room(make([row('a'), row('b'), row('c')])); r.broken.add('b'); r.ask({ do: 'start' }); assert.deepEqual(r.now().bad, { b: 'broken' }); assert.equal(r.now().next, 'c'); r.go(10 * MIN); assert.equal(r.screen, 'c');
  r.broken.clear(); r.go(2 * MIN); assert.deepEqual(r.now().bad, {}); r.go(18 * MIN); assert.equal(r.screen, 'b'); assert.deepEqual(r.log, ['a', 'c', 'a', 'b']);
});
test('all are bad: what plays goes on, nothing turns in a circle, and it comes back', () => {
  const r = room(make([row('a'), row('b'), row('c')])); r.ask({ do: 'start' }); for (const x of 'abc') r.broken.add(x); r.go(3 * 60 * MIN); assert.equal(r.screen, 'a'); assert.ok(r.log.length < 5, String(r.log)); assert.equal(r.ask({ do: 'next' }).ok, false);
  r.broken.delete('c'); r.go(3 * MIN); assert.equal(r.screen, 'c');
  const s = room(make([row('a'), row('b')])); s.broken.add('a'); s.broken.add('b'); assert.ok(s.ask({ do: 'start' }).ok); assert.equal(s.now().row, null); s.go(9 * MIN); assert.equal(s.screen, null); assert.ok(s.log.length < 5); s.broken.clear(); s.go(2 * MIN); assert.equal(s.now().row !== null, true); assert.equal(s.now().plays, true);
});
test('Next over a bad one, and two quick presses are two rows', () => {
  const r = room(make([row('a'), row('b'), row('c'), row('d')])); r.mute = true; r.broken.add('b'); r.ask({ do: 'start' }); r.ask({ do: 'next' }); assert.deepEqual(r.log, ['a', '!b', 'c']);
  r.slow = true; r.ask({ do: 'next' }); r.ask({ do: 'next' }); assert.equal(r.now().row, 'a'); assert.equal(r.now().changes, true); r.done(); assert.equal(r.screen, 'd'); r.done(); assert.equal(r.screen, 'a'); assert.equal(r.now().changes, false);
  // Chosen by hand and bad: what plays stays, no other one jumps in.
  r.slow = false; r.ask({ do: 'go', row: 'b' }); assert.equal(r.screen, 'a'); assert.equal(r.now().row, 'a');
});
test('nobody answers: after a minute it goes on, and a late answer counts only when nothing has begun since', () => {
  const r = room(make([row('a'), row('b')])); r.slow = true; r.ask({ do: 'start' }); const { id } = r.open!; r.go(59_000); r.open = null; r.go(1000); assert.ok(r.open); assert.equal(r.now().bad.a, 'It did not answer.'); const rev = r.now().rev; r.tell({ is: 'changed', id }); assert.equal(r.now().rev, rev); r.done(); assert.equal(r.now().row, 'b');
  const s = room(make([row('a')])); s.mute = s.slow = true; s.ask({ do: 'start' }); const late = s.open!.id; s.go(61_000); assert.equal(s.now().row, null); s.tell({ is: 'changed', id: late }); assert.equal(s.now().row, 'a'); assert.deepEqual(s.now().bad, {});
});
const daily = (id: string, time: string, to: string | null): Hour => ({ id, time, do: to === null ? { black: true } : { start: to } });
const day = (h: number, m = 0) => new Date(2026, 4, 5, h, m).getTime();
test('hours win over the order, a pause and a blackout; the order goes on from there', () => {
  const f = make([row('a', min(600)), row('b', min(30)), row('c', min(600))], { hours: [daily('h', '14:00', 'b'), daily('k', '18:00', null)] }), r = room(f); r.ask({ do: 'start', row: 'a' }); assert.deepEqual(r.now().hour, { id: 'h', at: day(14) });
  r.ask({ do: 'pause', on: true }); r.ask({ do: 'dark', on: true }); assert.ok(r.dark); r.go(2 * 60 * MIN); assert.equal(r.screen, 'b'); assert.equal(r.dark, false); assert.equal(r.now().paused, false); r.go(30 * MIN); assert.equal(r.screen, 'c'); r.go(4 * 60 * MIN); assert.equal(r.screen, 'black'); assert.deepEqual(r.now().hour, { id: 'h', at: day(38) });
  r.go(20 * 60 * MIN); assert.equal(r.log.at(-2), 'b');
});
test('an hour that has passed while the PC was off is made good', () => {
  const f = make([row('a'), row('b')], { hours: [daily('h', '09:00', 'b'), daily('k', '18:00', null)] });
  for (const [at, want] of [[day(12), 'b'], [day(20), 'black'], [day(3), 'black']] as const) { const r = room(f, { at }); r.ask({ do: 'start' }); assert.equal(r.screen, want); }
  // After a crash: the row that played, unless an hour has come since.
  for (const [at, want] of [[day(12, 5), 'a'], [day(18, 5), 'black']] as const) { const r = room(f, { at, was: { row: 'a', dark: true, at: day(12) } }); r.ask({ do: 'start' }); assert.equal(r.screen, want); assert.equal(r.dark, want === 'a'); }
  // The PC slept.
  const r = room(f, { at: day(17) }); r.ask({ do: 'start', row: 'a' }); r.at = day(33, 30); r.tell({ is: 'tick' }); assert.equal(r.screen, 'b');
});
test('an hour waits for the visitor too, and Next does not', () => {
  const f = make([row('a', { for: 'hand' }), row('b')], { hours: [daily('h', '12:10', null)] }), r = room(f); r.ask({ do: 'start', row: 'a' }); r.tell({ is: 'use', on: true }); r.go(10 * MIN); assert.equal(r.now().waits, r.at + 5 * MIN); r.go(5 * MIN); assert.equal(r.screen, 'black');
  const s = room(f); s.ask({ do: 'start', row: 'a' }); s.tell({ is: 'use', on: true }); s.go(11 * MIN); s.ask({ do: 'next' }); assert.equal(s.screen, 'black');
});
test('an hour whose project is bad: what plays goes on, and black gives way to another one', () => {
  const f = make([row('a', { for: 'hand' }), row('b'), row('c', { for: 'hand' })], { hours: [daily('h', '12:10', 'b')] });
  const r = room(f); r.broken.add('b'); r.ask({ do: 'start', row: 'a' }); r.go(20 * MIN); assert.equal(r.screen, 'a');
  const s = room(make(f.rows, { hours: [...f.hours, daily('k', '12:05', null)] })); s.broken.add('b'); s.ask({ do: 'start', row: 'a' }); s.go(6 * MIN); assert.equal(s.screen, 'black'); s.go(6 * MIN); assert.equal(s.screen, 'c');
});
test('the clock is put right', () => {
  const f = make([row('a'), row('b')], { hours: [daily('h', '12:05', 'b')] }), r = room(f); r.ask({ do: 'start', row: 'a' }); r.go(4 * MIN); r.at -= 400 * 864e5; r.at -= 3 * 36e5; r.tell({ is: 'tick' }); r.go(6 * MIN); assert.equal(r.screen, 'b', 'by its minutes, not in a year');
  // A second back over the hour: it does not come twice.
  const s = room(f); s.ask({ do: 'start', row: 'a' }); s.go(5 * MIN); assert.equal(s.screen, 'b'); s.ask({ do: 'go', row: 'a' }); s.at -= 1500; s.go(3000); assert.equal(s.screen, 'a');
});
test('an edit while it plays', () => {
  const f = make([row('a'), row('b'), row('c')]), r = room(f); r.ask({ do: 'start' }); const old = r.now().rev; r.go(10 * MIN); assert.equal(r.screen, 'b');
  assert.equal(r.edit(make([row('a'), row('c')])).ok, false); assert.equal(r.edit(make([row('a'), { ...row('b'), project: 'projects/Z' }])).ok, false);
  // Made from an older state, and nobody has changed the list since.
  assert.ok(r.ask({ do: 'edit', rev: old, file: make([row('c'), row('b', min(2)), row('a')]) }).ok); assert.equal(r.now().next, 'a'); assert.equal(r.now().ends, r.at + 2 * MIN);
  const no = r.ask({ do: 'edit', rev: old, file: f }); assert.match(no.ok ? '' : no.reason, /Somebody else/); assert.equal(r.ask({ do: 'edit', rev: 1e9, file: f }).ok, false); assert.equal(r.edit({ ...f, fade: 99 }).ok, false);
  const rev = r.now().rev; assert.ok(r.edit(r.now().file).ok); assert.equal(r.now().rev, rev); r.go(2 * MIN); assert.equal(r.screen, 'a');
  // An hour for this morning, written down at noon, is for tomorrow.
  r.edit(make(f.rows, { hours: [daily('h', '09:00', 'c')] })); assert.equal(r.screen, 'a');
  // In black, and the row before it goes away: the one that took its place.
  const b = room(make([row('a', { for: 'hand' }), row('b'), row('c')], { hours: [daily('k', '12:01', null)] })); b.ask({ do: 'start', row: 'a' }); b.go(MIN); assert.equal(b.screen, 'black'); assert.ok(b.edit(make([row('b'), row('c')])).ok); b.ask({ do: 'next' }); assert.equal(b.screen, 'b');
});
test('stop, and what is not possible', () => {
  const r = room(make([row('a')])); assert.equal(r.ask({ do: 'next' }).ok, false); r.slow = true; r.ask({ do: 'start' }); const { id } = r.open!; r.ask({ do: 'stop' }); assert.ok(r.stopped); r.tell({ is: 'changed', id }); r.go(9 * MIN); assert.equal(r.now().plays, false); assert.equal(r.now().row, null); assert.equal(r.open, null);
  assert.equal(room(make([])).ask({ do: 'start' }).ok, false); assert.equal(room(make([row('a', min(1), { off: true })])).ask({ do: 'start' }).ok, false);
  const one = room(make([row('a')])); one.ask({ do: 'start' }); one.go(99 * MIN); assert.deepEqual(one.log, ['a'], 'alone it just goes on'); assert.equal(one.ask({ do: 'next' }).ok, false); one.ask({ do: 'go', row: 'a' }); assert.deepEqual(one.log, ['a', 'a'], 'by hand it begins again');
});
test('a year of days', () => {
  const f = make([row('m', { for: 'hand' }), row('a', min(45)), row('b', min(30)), row('g', { for: 'hand' }, { off: true }), row('s', { for: 'hand' })], { hours: [daily('open', '09:00', 'a'), daily('night', '02:30', 'm'), { ...daily('sun', '09:01', 's'), days: [0] }, daily('close', '18:00', null), { ...daily('gala', '20:00', 'm'), repeat: 'once', date: '2026-06-20' }] });
  const r = room(f, { at: new Date(2026, 0, 1).getTime() }), end = new Date(2027, 0, 1).getTime(), days = new Map<string, number>(); r.ask({ do: 'start' });
  let since: number | null = null;
  while (r.at < end) {
    r.at += MIN; r.tell({ is: 'tick' });
    // At any minute: what the last hour started, then the order from there.
    const h = lastHour(f, r.at)!, to = 'start' in h.hour.do ? h.hour.do.start : 'black', gone = Math.floor((r.at - h.at) / MIN);
    if (r.screen !== (to !== 'a' ? to : gone < 45 ? 'a' : gone < 75 ? 'b' : 's')) assert.fail(`${r.screen} at ${new Date(r.at)}`);
    if (since !== h.at) { since = h.at; const k = `${h.hour.id} ${new Date(h.at).toDateString()}`; days.set(k, (days.get(k) ?? 0) + 1); }
  }
  const count = (id: string) => [...days.keys()].filter(k => k.startsWith(id)).length;
  assert.ok([...days.values()].every(n => n === 1), 'each hour once a day, also when the clock changes');
  // One more: the evening before the first day, which was made good.
  assert.deepEqual([count('open'), count('night'), count('sun'), count('close'), count('gala')], [365, 365, 52, 366, 1]);
});
test('any order of events: one change at a time, nothing bad, never stuck, never too long a wait', () => {
  let seed = Number(process.env.IX_SEED ?? 11); const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, pick = <T>(l: T[]) => l[Math.floor(rnd() * l.length)]!;
  let changes = 0, edits = 0, waited = 0;
  for (let round = 0; round < 3000; round++) {
    const stay = () => pick<Stays>([min(1), min(3), min(20), { for: 'visits', n: 1 + Math.floor(rnd() * 3) }, { for: 'signal' }, { for: 'hand' }]);
    const list = () => 'abcdef'.slice(0, 1 + Math.floor(rnd() * 6)).split('').map(id => row(id, stay(), rnd() < 0.15 ? { off: true } : {})).sort(() => rnd() - 0.5);
    // Half of the hours say who takes turns, and for how long.
    const turned = (rows: Row[]) => (h: Hour): Hour => { if ('black' in h.do || rnd() < 0.5) return h; const { start } = h.do; return { ...h, do: { start, turns: [start, ...rows.map(r => r.id).filter(id => id !== start && rnd() < 0.5)].map(row => ({ row, ...rnd() < 0.4 && { stays: stay() } })) } }; };
    const file = (rows = list()) => make(rows, { after: pick(['again', 'stay', 'black']), polite: pick([0, 1, 5]), hours: Array.from({ length: Math.floor(rnd() * 4) }, (_, i) => daily(`h${i}`, `12:${String(Math.floor(rnd() * 60)).padStart(2, '0')}`, rnd() < 0.3 ? null : pick(rows).id)).map(turned(rows)), ...rnd() < 0.05 && { closed: [{ first: '2026-05-05' }] } });
    const p = createPlayer({ file: file(), at: T0 }), broken = new Set('abcdef'.split('').filter(() => rnd() < 0.2)), s = { at: T0, open: null as Open | null, late: null as Open | null, openAt: 0, screen: null as string | null, wait: null as number | null, use: false, visit: false, rev: p.now().rev, before: '' };
    const text = () => JSON.stringify({ ...p.now(), rev: 0, at: 0 }); s.before = text();
    const checks: string[] = [];
    const act = (todo: ShowDo[]) => { for (const d of todo) {
      if (d.do === 'stop') { s.open = s.late = null; s.screen = null; } else if (d.do === 'check') checks.push(d.row);
      else if (d.do !== 'dark') { assert.ok(!s.open || s.at - s.openAt >= MIN, 'two at once'); if (s.open?.do === 'black') s.screen = 'black'; s.late = null; s.open = d; s.openAt = s.at; changes++; if (d.do === 'change') assert.equal(p.now().file.rows.find(r => r.id === d.row)?.project, d.project); }
    } };
    const look = () => {
      const n = p.now(), t = text(); if (s.open && !n.changes && s.at - s.openAt >= MIN) { if (s.open.do === 'black') s.screen = 'black'; else s.late = s.open; s.open = null; } assert.equal(n.rev > s.rev, t !== s.before, 'rev goes up when, and only when, something changed'); s.rev = n.rev; s.before = t;
      if (n.waits !== null) { waited++; s.wait ??= s.at; assert.ok(s.at - s.wait <= 5 * MIN && n.waits - s.at <= n.file.polite * MIN, 'it waits too long'); assert.ok(s.use || s.visit); } else s.wait = null;
      if (n.next !== null) assert.equal(n.bad[n.next], undefined);
      assert.equal(n.changes, s.open !== null); if (!s.open && n.plays) assert.equal(n.row, s.screen === 'black' ? null : s.screen);
    };
    const tell = (e: ShowEvent) => { act(p.tell(e, s.at)); look(); while (checks.length) { const c = checks.pop()!; if (rnd() < 0.8) { act(p.tell({ is: 'checked', row: c, reason: broken.has(c) ? 'no' : null }, s.at)); look(); } } };
    const ask = (a: ShowAsk) => { const x = p.ask(a, s.at); act(x.todo); look(); return x.answer; };
    const answer = () => { const d = s.open!; s.open = null; if (d.do === 'change' && broken.has(d.row)) tell({ is: 'failed', id: d.id, reason: 'no' }); else { s.screen = d.do === 'change' ? d.row : 'black'; s.visit = false; tell({ is: 'changed', id: d.id }); } }, settle = () => { for (let n = 0; s.open; n++) { assert.ok(n < 20, 'it turns in a circle'); answer(); } };
    for (let n = 0; n < 40; n++) {
      if (s.open && rnd() < 0.7) { answer(); continue; }
      if (s.late && rnd() < 0.3) { const d = s.late; s.late = null; if (d.do === 'change' && !p.now().file.rows.some(r => r.id === d.row)) continue; s.screen = d.do === 'change' ? d.row : 'black'; s.visit = false; tell({ is: 'changed', id: d.id }); continue; }
      const k = rnd();
      if (k < 0.4) { s.at += pick([500, 1000, 20_000, MIN, 7 * MIN]); tell({ is: 'tick' }); }
      else if (k < 0.5) tell({ is: 'use', on: s.use = rnd() < 0.5 }); else if (k < 0.6) tell({ is: 'visit', on: s.visit = rnd() < 0.5 });
      else if (k < 0.65) tell({ is: 'signal', do: pick(['next', 'back', 'go']), to: pick(['A', 'B', 'nobody']) });
      else if (k < 0.7) { const x = pick('abcdef'.split('')); if (!broken.delete(x)) broken.add(x); }
      else if (k < 0.72) tell({ is: 'changed', id: 999 });
      else if (k < 0.76) { if (ask({ do: 'edit', rev: p.now().rev, file: file() }).ok) edits++; }
      else if (k < 0.78) { const back = pick([700, 5 * MIN]); s.at -= back; s.openAt -= back; if (s.wait !== null) s.wait -= back; tell({ is: 'tick' }); }
      else ask(pick<ShowAsk>([{ do: 'start' }, { do: 'start' }, { do: 'start', row: 'a' }, { do: 'next' }, { do: 'next' }, { do: 'back' }, { do: 'go', row: pick(['a', 'b', 'z']) }, { do: 'pause', on: rnd() < 0.5 }, { do: 'dark', on: rnd() < 0.5 }, ...rnd() < 0.2 ? [{ do: 'stop' } as const] : []]));
    }
    // From any state: when all can play again and nobody holds it, a show with minutes goes on by itself, through all its rows.
    if (!p.now().plays) continue;
    broken.clear(); settle();
    const { file: { closed: _, ...now }, row: here } = p.now(), rows = now.rows.map(({ off: _, ...r }) => ({ ...r, stays: min(1) }));
    assert.ok(ask({ do: 'edit', rev: p.now().rev, file: { ...now, rows, hours: [], after: 'again' } }).ok); settle(); ask({ do: 'pause', on: false }); settle();
    // Black by an hour stays until a hand comes, and that hand can only choose what was looked at again.
    if (here === null) for (let n = 0; n < 600 && p.now().row === null && !ask({ do: 'next' }).ok; n++) { s.at += 2000; tell({ is: 'tick' }); settle(); } settle();
    const been = new Set<string | null>(); for (let n = 0; n < 60 * 25 && been.size < rows.length; n++) { s.at += 2000; tell({ is: 'tick' }); settle(); if (s.screen !== 'black') been.add(s.screen); }
    assert.ok(rows.every(r => been.has(r.id)), `round ${round}: ${[...been]} of ${rows.map(r => r.id)}, ${JSON.stringify(p.now())}`);
  }
  assert.ok(changes > 10_000 && edits > 500 && waited > 500, `${changes} ${edits} ${waited}`);
});
test('a project whose pages die again and again: another one comes, it stands there with its reason, and it is tried in the next round', () => {
  const r = room(make([row('a'), row('b', { for: 'hand' }), row('c')])); r.ask({ do: 'start', row: 'b' }); r.ask({ do: 'pause', on: true }); r.tell({ is: 'use', on: true });
  r.tell({ is: 'broken', row: 'b', reason: 'dies' }); assert.equal(r.screen, 'c', 'at once'); assert.deepEqual(r.now().bad, { b: 'dies' }); r.ask({ do: 'pause', on: false }); r.tell({ is: 'use', on: false });
  // Its files are looked at each minute, and they are good.
  r.go(5 * MIN); assert.deepEqual(r.now().bad, { b: 'dies' }); r.go(5 * MIN); assert.equal(r.screen, 'a'); r.go(10 * MIN); assert.equal(r.screen, 'b'); assert.deepEqual(r.now().bad, {}); assert.deepEqual(r.log, ['b', 'c', 'a', 'b']);
  r.tell({ is: 'broken', row: 'b', reason: 'dies' }); assert.equal(r.screen, 'c'); r.tell({ is: 'checked', row: 'b', reason: null, saved: true }); assert.deepEqual(r.now().bad, {}, 'saved anew');
});
test('one that dies, and nobody else: it goes on; and it leaves as soon as there is another one', () => {
  const r = room(make([row('a'), row('b')], { after: 'stay' })); r.broken.add('a'); r.ask({ do: 'start', row: 'b' }); r.go(2 * MIN); r.tell({ is: 'broken', row: 'b', reason: 'dies' }); r.go(2 * MIN); assert.equal(r.screen, 'b'); r.broken.clear(); r.go(2 * MIN); assert.equal(r.screen, 'a', 'also from the last row of a show that stays there');
  const k = room(make([row('a', { for: 'hand' }), row('b', { for: 'hand' })])); k.ask({ do: 'start', row: 'b' }); k.tell({ is: 'broken', row: 'b', reason: 'dies' }); assert.equal(k.screen, 'a'); assert.equal(k.now().next, null); assert.ok(k.ask({ do: 'next' }).ok); assert.equal(k.screen, 'b', 'by hand, and nobody else is there');
  const e = room(make([row('a'), row('b')], { after: 'black' })); e.ask({ do: 'start', row: 'b' }); e.tell({ is: 'broken', row: 'b', reason: 'dies' }); assert.equal(e.now().row, null); assert.deepEqual(e.log, ['b', 'black']);
  // The next one died before anybody saw it.
  const n = room(make([row('a'), row('b'), row('c')])); n.ask({ do: 'start' }); n.go(MIN); n.tell({ is: 'broken', row: 'b', reason: 'dies' }); assert.equal(n.now().next, 'c'); n.go(9 * MIN); assert.equal(n.screen, 'c'); n.go(20 * MIN); assert.equal(n.screen, 'b');
});
test('somebody chooses another one while the next is still not ready: the first is given up', () => {
  const r = room(make([row('a'), row('b'), row('c')])); r.ask({ do: 'start' }); r.slow = true; r.ask({ do: 'next' }); assert.equal(r.now().row, 'b'); const b = r.open!; r.ask({ do: 'next' }); assert.equal(r.now().row, 'c'); r.open = null; r.tell({ is: 'left', id: b.id }); assert.equal((r.open as Open | null)!.do, 'change'); r.done(); assert.equal(r.screen, 'c'); assert.deepEqual(r.now().bad, {});
  // Back to the one that is still there.
  r.ask({ do: 'next' }); const a = r.open!; assert.equal(r.now().row, 'a'); r.ask({ do: 'back' }); r.open = null; r.tell({ is: 'left', id: a.id }); assert.equal(r.open, null); assert.equal(r.now().row, 'c'); assert.equal(r.now().ends, r.at + 10 * MIN); assert.equal(r.now().changes, false);
});
