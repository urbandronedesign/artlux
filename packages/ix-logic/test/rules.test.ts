// One test for each rule and each row of build.md §4.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_DEPTH, MAX_EVENTS, MAX_ROUNDS, MAX_TIMERS } from '@artlux/ix-contracts';
import type { Channel, Id, Project } from '@artlux/ix-contracts';
import { startVisit, step } from '../src/index.ts';
import { ar, auto, line, mach, n, num, part, Play, proj, sound } from './helper.ts';

const B = 'artlux/button@1', TL = 'artlux/timeline@1';
const fin = [{ name: 'finished', kind: 'event' as const }];
/** A block with a film that ends: fire `tl.Finished`. */
const film = (id = 'film') => part(id, { tl: n(TL), b: n(B) }, 'in.start > tl.Start; tl.Finished > out.finished; b.P > out.Tap', fin);

test('time comes first: a timer due before the input, or at the same moment, wins', () => {
  const p = proj({ b: n(B), a: auto({ x: {}, y: {}, z: {} }, [ar('x>z', { word: 'w' }), ar('x>y', { after: 100 })]) }, 'b.P > a.w');
  assert.equal(new Play(p).fire('b', 'P', 0, 99).at(), 'z');
  const k = new Play(p).fire('b', 'P', 0, 100);
  assert.equal(k.at(), 'y'); k.logged('unheard', /"w".*in Y/);
});

test('timers play at their exact millisecond, also fractions of one', () => {
  const k = new Play(proj({ a: auto({ x: {}, y: {}, z: {} }, [ar('x>y', { after: 10.25 }), ar('y>z', { after: 5.5 })]) }), 100).time(1000);
  assert.deepEqual(k.last.log.filter(l => l.kind === 'enter').map(l => l.t), [110.25, 115.75]);
  assert.equal(k.v.machines['0/a']!.since, 115.75); assert.equal(k.v.now, 1000);
});

test('all timers of one millisecond are ready together: the other one is not left over', () => {
  // The inner one writes, the outer one leaves on its own time: both in one round.
  const inner = mach({ i: {}, j: { sets: [{ channel: 'c', to: 5 }] } }, [ar('i>j', { after: 100 })]);
  const k = new Play(proj({ a: auto({ x: { inside: inner }, y: {} }, [ar('x>y', { after: 100 })]) }, '', { channels: { c: num() } })).time(100);
  assert.equal(k.at(), 'y'); assert.equal(k.v.channels.c, 5); assert.equal(k.v.machines['0/a/x'], undefined);
});

test('two machines choose from the same picture', () => {
  // x writes c; b looks at c. In the round of the word, b still sees the old c.
  const nodes = { b: n(B), a: auto({ x: {}, y: { sets: [{ channel: 'c', to: 1 }] } }, [ar('x>y', { word: 'w' })]), z: auto({ x: {}, y: {} }, [ar('x>y', { word: 'w' }, line('c', 'is', 1))]) };
  const k = new Play(proj(nodes, 'b.P > a.w; b.P > z.w', { channels: { c: num() } })).fire('b');
  assert.equal(k.at(), 'y'); assert.equal(k.at('0/z'), 'x'); k.logged('refused', /condition/);
});

test('of several arrows, the first in the list that is ready and whose condition is true', () => {
  const p = (first: number) => proj({ b: n(B), a: auto({ x: {}, y: {}, z: {} }, [ar('x>y', { word: 'w' }, line('c', 'above', first)), ar('x>z', { word: 'w' })]) }, 'b.P > a.w', { channels: { c: num({ start: 5 }) } });
  assert.equal(new Play(p(4)).fire('b').at(), 'y');
  const k = new Play(p(5)).fire('b'); assert.equal(k.at(), 'z'); k.quiet();
});

test('one tap can move two levels; what the inner one wrote counts, then it is cleared', () => {
  const inner = mach({ i: {}, j: { sets: [{ channel: 'c', add: 1 }], play: 'f' } }, [ar('i>j', { word: 'w' })]);
  const k = new Play(proj({ b: n(B), f: n('block:film'), a: auto({ x: { inside: inner }, y: {} }, [ar('x>y', { word: 'w' })]) }, 'b.P > a.w', { channels: { c: num() }, blocks: [film()] })).fire('b');
  assert.equal(k.at(), 'y'); assert.equal(k.v.channels.c, 1); assert.deepEqual(Object.keys(k.v.machines), ['0/a']); assert.deepEqual(Object.keys(k.v.runs), ['0']);
  // Started and stopped in one round: no order. Its *start* event is late.
  assert.deepEqual(k.said(), []); k.logged('late', /start/); assert.equal(k.v.nextRun, 2);
});

test('a chain is cut after the last round and logged; nothing is thrown away in silence', () => {
  // Each state opens on a value that is already true.
  const names = Array.from({ length: MAX_ROUNDS + 12 }, (_, i) => `s${i}`), always = { value: line('c', 'is', 0), already: true } as const;
  const k = new Play(proj({ b: n(B), a: auto(Object.fromEntries([['w', {}], ...names.map(s => [s, {}])]), [ar('w>s0', { word: 'go' }), ...names.slice(1).map((s, i) => ar(`s${i}>${s}`, always))]) }, 'b.P > a.go', { channels: { c: num() } })).fire('b');
  assert.equal(k.at(), `s${MAX_ROUNDS - 1}`); assert.equal(k.logged('cut').length, 1);
  assert.equal(k.fire('b').at(), `s${MAX_ROUNDS - 1}`, 'a cut chain does not start again at the next touch');
  const short = new Play(proj({ a: auto(Object.fromEntries(names.slice(0, MAX_ROUNDS).map(s => [s, {}])), names.slice(1, MAX_ROUNDS).map((s, i) => ar(`s${i}>${s}`, always))) }, '', { channels: { c: num() } }));
  assert.equal(short.at(), `s${MAX_ROUNDS - 1}`); short.quiet();
});

test('too many timers after a long sleep: cut after 1,000, the next step plays the others at their exact time', () => {
  const p = proj({ a: auto({ x: { sets: [{ channel: 'c', add: 1 }] }, y: { sets: [{ channel: 'c', add: 1 }] } }, [ar('x>y', { after: 1 }), ar('y>x', { after: 1 })]) }, '', { channels: { c: num({ start: -1 }) } });
  const k = new Play(p).time(MAX_TIMERS + 500);
  assert.equal(k.v.channels.c, MAX_TIMERS); k.logged('cut'); assert.equal(k.v.now, MAX_TIMERS);
  k.time(MAX_TIMERS + 500); assert.equal(k.v.channels.c, MAX_TIMERS + 500); assert.equal(k.v.now, MAX_TIMERS + 500); k.quiet();
});

test('an input that comes with a cut is not lost', () => {
  const k = new Play(proj({ b: n(B), t: n(TL), a: auto({ x: {}, y: {} }, [ar('x>y', { after: 1 }), ar('y>x', { after: 1 })]) }, 'b.P > t.Start')).fire('b', 'P', 0, 1e6);
  assert.deepEqual(k.said(), ['0/t.Start']);
});

test('an input older than the visit counts as now', () => {
  const k = new Play(proj({ b: n(B), t: n(TL) }, 'b.P > t.Start')).time(50).fire('b', 'P', 0, 10);
  assert.equal(k.v.now, 50); assert.equal(k.last.orders[0]!.t, 50);
  assert.equal(k.time(NaN).v.now, 50);
});

// --- events and wires

test('an ordinary node gets an order that names the last node and its input, with the data', () => {
  const k = new Play(proj({ tl: n(TL), c: n('artlux/counter@1') }, 'tl.Finished > c.Up')).fire('tl', 'Finished', 0, 7, 'x');
  assert.deepEqual(k.last.orders, [{ t: 7, kind: 'event', run: 0, node: 'c', pin: 'Up', data: 'x' }]);
});

test('events cross In and Out, through a block in a block, into and out of', () => {
  const deep = part('deep', { t: n(TL), b: n(B) }, 'in.Go > t.Start; b.P > out.Up'), mid = part('mid', { d: n('block:deep') }, 'in.Go > d.Go; d.Up > out.Up');
  const k = new Play(proj({ b: n(B), m: n('block:mid'), t: n(TL) }, 'b.P > m.Go; m.Up > t.Start', { blocks: [deep, mid] })).fire('b');
  assert.deepEqual(k.said(), [`${k.run('d')}/t.Start`]);
  k.fire('b', 'P', k.run('d')); assert.deepEqual(k.said(), ['0/t.Start']); k.quiet();
});

test('crossing an edge costs one round', () => {
  // The direct word moves the machine first; the same tap through a block comes one round later.
  const echo = part('echo', {}, 'in.Go > out.Back'), nodes = { b: n(B), e: n('block:echo'), a: auto({ x: {}, y: {}, z: {} }, [ar('x>y', { word: 'direct' }), ar('x>z', { word: 'echo' }), ar('y>z', { word: 'echo' })]) };
  const k = new Play(proj(nodes, 'b.P > e.Go; e.Back > a.echo; b.P > a.direct', { blocks: [echo] })).fire('b');
  assert.deepEqual(k.last.log.filter(l => l.kind === 'enter').map(l => l.arrow), ['x-y', 'y-z']);
});

test('an event of a played block comes out of the Automata, never out of its own node', () => {
  const k = new Play(proj({ f: n('block:film'), t: n(TL), u: n(TL), a: auto({ x: { play: 'f' } }) }, 'a.Tap > t.Start; f.Tap > u.Start', { blocks: [film()] }));
  k.fire('b', 'P', k.run('f')); assert.deepEqual(k.said(), ['0/t.Start']);
});

test('*finished* of a played block is only a reason: it does not leave the Automata', () => {
  const k = new Play(proj({ f: n('block:film'), t: n(TL), a: auto({ x: { play: 'f' }, y: {} }, [ar('x>y', { block: 'finished' })]) }, 'a.finished > t.Start', { blocks: [film()] }));
  k.fire('tl', 'Finished', k.run('f')); assert.equal(k.at(), 'y'); assert.deepEqual(k.said(), ['stop 1']);
});

test('*finished* of a block that no state plays leaves by its node', () => {
  const k = new Play(proj({ f: n('block:film'), t: n(TL) }, 'f.finished > t.Start', { blocks: [film()] }));
  k.fire('tl', 'Finished', k.run('f')); assert.deepEqual(k.said(), ['0/t.Start']);
});

test('an Automata fires *finished* once, when its own first level reaches an end; not for the states inside', () => {
  const nodes = { b: n(B), t: n(TL), a: auto({ x: { inside: mach({ i: {}, e: { end: true } }, [ar('i>e', { word: 'in' })]) }, y: { end: true } }, [ar('x>y', { word: 'out' })]) };
  const k = new Play(proj(nodes, 'b.P > a.in; b.Q > a.out; a.finished > t.Start')).fire('b');
  assert.equal(k.at('0/a/x'), 'e'); assert.deepEqual(k.said(), []);
  k.fire('b', 'Q'); assert.deepEqual(k.said(), ['0/t.Start']);
  k.time(1e6); assert.deepEqual(k.said(), []); assert.equal(k.at(), 'y', 'it stays there');
});

test('a word reaches every active level; with no arrow for it, it is logged unheard', () => {
  const p = proj({ b: n(B), a: auto({ x: { inside: mach({ i: {}, j: {} }, [ar('i>j', { word: 'w' })]) } }) }, 'b.P > a.w'), k = new Play(p).fire('b');
  assert.equal(k.at('0/a/x'), 'j'); k.quiet(); k.fire('b').logged('unheard', /"w".*a, in X/);
});

test('a word that loses against another arrow, or comes to nothing, has its line', () => {
  const k = new Play(proj({ b: n(B), a: auto({ x: {}, y: {}, z: {} }, [ar('x>y', { word: 'v' }), ar('x>z', { word: 'w' })]) }, 'b.P > a.v; b.P > a.w; b.Q > gone.w; b.R > f.Go; b.T > s.Go', { }));
  k.fire('b'); assert.equal(k.at(), 'y'); k.logged('unheard', /"w": another arrow/);
  k.fire('b', 'Q').logged('unheard', /gone/); k.fire('b', 'X').logged('unheard', /no wire/); k.fire('nobody').logged('refused', /nobody/);
});

test('an event into a block goes to every run of that node; with none, it is unheard', () => {
  const two = { b: n(B), f: n('block:deaf'), a: auto({ x: { play: 'f' }, y: {} }, [ar('x>y', { word: 'off' })]), c: auto({ x: { play: 'f' }, y: {} }, [ar('x>y', { word: 'off' })]) };
  const k = new Play(proj(two, 'b.P > f.Go; b.Off > a.off; b.Off2 > c.off', { blocks: [part('deaf', { t: n(TL) }, 'in.Go > t.Start')] })).fire('b');
  assert.deepEqual(k.said(), k.runs('f').map(r => `${r}/t.Start`)); assert.equal(k.said().length, 2);
  k.fire('b', 'Off').fire('b'); assert.equal(k.said().length, 1);
  k.fire('b', 'Off2').fire('b').logged('unheard', /deaf is not running/);
});

test('In fires *start* in the round after its run starts, after the order *start*', () => {
  const k = new Play(proj({ f: n('block:film') }, '', { blocks: [film()] }));
  assert.deepEqual(k.said(), ['newVisit', 'start 1', '1/tl.Start']);
});

test('the same wire twice delivers once', () => assert.deepEqual(new Play(proj({ b: n(B), t: n(TL) }, 'b.P > t.Start; b.P > t.Start')).fire('b').said(), ['0/t.Start']));

// --- runs

test('a block that no state plays runs as long as the graph it stands in, played or not above', () => {
  const outer = part('outer', { f: n('block:film') }), k = new Play(proj({ b: n(B), o: n('block:outer'), a: auto({ x: { play: 'o' }, y: {} }, [ar('x>y', { word: 'w' })]) }, 'b.P > a.w', { blocks: [outer, film()] }));
  const [o, f] = [k.run('o'), k.run('f')]; assert.equal(k.v.runs[f]!.parent, o); assert.equal(k.v.runs[f]!.by, undefined); assert.equal(k.v.runs[o]!.by, '0/a');
  k.fire('b'); assert.deepEqual(k.said(), [`stop ${f}`, `stop ${o}`], 'deepest first'); assert.deepEqual(Object.keys(k.v.runs), ['0']);
});

test('a block played anywhere in the graph, also deep inside, does not run by itself', () => {
  const k = new Play(proj({ f: n('block:film'), a: auto({ x: { inside: mach({ i: {}, j: { play: 'f' } }) } }) }, '', { blocks: [film()] }));
  assert.deepEqual(k.runs('f'), []);
});

test('a part that contains itself is not started, near or far', () => {
  const k = new Play(proj({ x: n('block:one') }, '', { blocks: [part('one', { x: n('block:two') }), part('two', { x: n('block:one'), a: auto({ s: { play: 'y' } }), y: n('block:two') })] }));
  assert.equal(Object.keys(k.v.runs).length, 3); assert.equal(k.logged('refused', /contains itself/).length, 2);
});

test('two Automata play the same block node: each its own run and its own states', () => {
  const quiz = part('quiz', { b: n(B), q: auto({ x: {}, y: {} }, [ar('x>y', { word: 'w' })]) }, 'b.P > q.w');
  const k = new Play(proj({ f: n('block:quiz'), a: auto({ x: { play: 'f' } }), c: auto({ x: { play: 'f' } }) }, '', { blocks: [quiz] })), [r, s] = k.runs('f') as [number, number];
  k.fire('b', 'P', r); assert.equal(k.at(`${r}/q`), 'y'); assert.equal(k.at(`${s}/q`), 'x');
});

test('an event from an ended run is ignored and logged late, also a write', () => {
  const k = new Play(proj({ b: n(B), f: n('block:film'), t: n(TL), a: auto({ x: { play: 'f' }, y: {} }, [ar('x>y', { word: 'w' })]) }, 'b.P > a.w; a.Tap > t.Start', { blocks: [film()], channels: { c: num() } })), r = k.run('f');
  k.fire('b').fire('b', 'P', r); assert.deepEqual(k.said(), []); k.logged('late');
  k.write({ channel: 'c', value: 3, author: { by: 'node', run: r, node: 'b' } }); assert.equal(k.v.channels.c, 0); k.logged('late');
});

test('an event on its way out of a run, or into it, is late when that run ends in the same round', () => {
  // Round 1: q reaches its end and writes c. Round 2: its *finished* is on the way to Tap, and the outer state leaves because of c.
  const f = part('f', { b: n(B), q: auto({ i: {}, j: { end: true, sets: [{ channel: 'c', to: 1 }] } }, [ar('i>j', { word: 'w' })]) }, 'b.P > q.w; q.finished > out.Tap');
  const k = new Play(proj({ f: n('block:f'), t: n(TL), a: auto({ x: { play: 'f' }, y: {} }, [ar('x>y', { value: line('c', 'is', 1) })]) }, 'a.Tap > t.Start', { blocks: [f], channels: { c: num() } })).fire('b', 'P', 1);
  assert.equal(k.at(), 'y'); assert.deepEqual(k.said(), ['stop 1']); k.logged('late', /"Tap" of a/);
  const into = new Play(proj({ b: n(B), f: n('block:e'), a: auto({ x: { play: 'f' }, y: {} }, [ar('x>y', { word: 'w' })]) }, 'b.P > a.w; b.P > f.Go', { blocks: [part('e', {}, 'in.Go > out.Tap')] })).fire('b');
  into.logged('late', /"Go" of in \(in e\)/);
});

test('a run started and stopped in different rounds of one step gives both orders', () => {
  const k = new Play(proj({ b: n(B), f: n('block:film'), a: auto({ x: {}, y: { play: 'f' }, z: {} }, [ar('x>y', { word: 'w' }), ar('y>z', { value: line('c', 'is', 0), already: true })]) }, 'b.P > a.w', { blocks: [film()], channels: { c: num() } })).fire('b');
  assert.deepEqual(k.said(), ['start 1', '1/tl.Start', 'stop 1']);
});

// --- the table

const waits = (when: 'block' | 'time' | 'word'): Project => proj({ b: n(B), f: n('block:film'), a: auto({ x: { play: 'f' }, y: {} }, [ar('x>y', when === 'block' ? { block: 'finished' } : when === 'time' ? { after: 100 } : { word: 'w' }, line('c', 'is', 1))]) }, 'b.P > a.w', { blocks: [film()], channels: { c: num() } });
test('*finished* and a time are remembered while the condition is false; a word never', () => {
  const a = new Play(waits('block')); a.fire('tl', 'Finished', 1); assert.equal(a.at(), 'x'); a.time(5000).hand('c', 1); assert.equal(a.at(), 'y');
  const b = new Play(waits('time')).time(5000); assert.equal(b.at(), 'x'); assert.equal(b.hand('c', 1).at(), 'y');
  const c = new Play(waits('word')).fire('b'); c.logged('refused', /"w": the condition/); assert.equal(c.hand('c', 1).at(), 'x');
});

test('what is remembered is forgotten when the state is left', () => {
  const p = proj({ b: n(B), f: n('block:film'), a: auto({ x: { play: 'f' }, y: {} }, [ar('x>y', { block: 'finished' }, line('c', 'is', 1)), ar('x>x', { word: 'again' })]) }, 'b.P > a.again', { blocks: [film()], channels: { c: num() } });
  const k = new Play(p); k.fire('tl', 'Finished', 1).fire('b').hand('c', 1); assert.equal(k.at(), 'x');
  k.fire('tl', 'Finished', 2); assert.equal(k.at(), 'y');
});

test('*block finished* and *states finished* are two reasons', () => {
  const p = proj({ b: n(B), f: n('block:film'), a: auto({ x: { play: 'f', inside: mach({ i: {}, e: { end: true } }, [ar('i>e', { word: 'w' })]) }, y: {}, z: {} }, [ar('x>y', { block: 'finished' }), ar('x>z', { states: 'finished' })]) }, 'b.P > a.w', { blocks: [film()] });
  assert.equal(new Play(p).fire('tl', 'Finished', 1).at(), 'y'); assert.equal(new Play(p).fire('b').at(), 'z');
});

test('a parent state and an inner one both play a block: two runs, each finishes its own level', () => {
  const p = proj({ f: n('block:film'), g: n('block:film'), a: auto({ x: { play: 'f', inside: mach({ i: { play: 'g' }, j: {} }, [ar('i>j', { block: 'finished' })]) }, y: {} }, [ar('x>y', { block: 'finished' })]) }, '', { blocks: [film()] });
  const k = new Play(p); k.fire('tl', 'Finished', k.run('g')); assert.equal(k.at('0/a/x'), 'j'); assert.equal(k.at(), 'x');
  k.fire('tl', 'Finished', k.run('f')); assert.equal(k.at(), 'y');
});

const opens = (already?: true) => proj({ b: n(B), a: auto({ w: {}, x: {}, y: {} }, [ar('w>x', { word: 'w' }), ar('x>y', { value: line('c', 'above', 3), ...(already && { already }) })]) }, 'b.P > a.w', { channels: { c: num() } });
test('a condition already true on arrival does not count, it must become true; *also if already true* counts once', () => {
  const k = new Play(opens()).hand('c', 5).fire('b'); assert.equal(k.at(), 'x');
  k.hand('c', 6); assert.equal(k.at(), 'x'); k.hand('c', 2).hand('c', 4); assert.equal(k.at(), 'y');
  assert.equal(new Play(opens(true)).hand('c', 5).fire('b').at(), 'y');
  const l = new Play(opens(true)).fire('b'); assert.equal(l.at(), 'x'); assert.equal(l.hand('c', 4).at(), 'y');
});

test('*already true* is read at the end of the round of arrival, after the writes of all machines', () => {
  // The other machine writes in the same round, and stands after or before in the order between equals.
  for (const other of ['0', 'z']) {
    const p = proj({ b: n(B), m: auto({ w: {}, x: {}, y: {} }, [ar('w>x', { word: 'w' }), ar('x>y', { value: line('c', 'is', 1) })]), [`k${other}`]: auto({ i: {}, j: { sets: [{ channel: 'c', to: 1 }] } }, [ar('i>j', { word: 'w' })]) }, `b.P > m.w; b.P > k${other}.w`, { channels: { c: num() } });
    assert.equal(new Play(p).fire('b').at('0/m'), 'x');
  }
});

test('a write one round later does make it true', () => {
  const p = proj({ b: n(B), m: auto({ x: {}, y: {} }, [ar('x>y', { value: line('c', 'is', 1) })]), k: auto({ i: {}, j: { sets: [{ channel: 'c', to: 1 }] } }, [ar('i>j', { word: 'w' })]) }, 'b.P > k.w', { channels: { c: num() } });
  assert.equal(new Play(p).fire('b').at('0/m'), 'y');
});

test('an arrow back to the same state restarts everything', () => {
  const p = proj({ b: n(B), f: n('block:film'), a: auto({ x: { play: 'f', sets: [{ channel: 'c', add: 1 }], inside: mach({ i: {}, j: {} }, [ar('i>j', { after: 100 })]) } }, [ar('x>x', { word: 'w' })]) }, 'b.P > a.w', { blocks: [film()], channels: { c: num() } });
  const k = new Play(p).time(150); assert.equal(k.at('0/a/x'), 'j'); k.fire('b');
  assert.equal(k.at('0/a/x'), 'i'); assert.equal(k.v.machines['0/a']!.since, 150); assert.equal(k.v.channels.c, 2); assert.deepEqual(k.said(), ['stop 1', 'start 2', '2/tl.Start']);
  assert.equal(k.time(249).at('0/a/x'), 'i'); assert.equal(k.time(250).at('0/a/x'), 'j');
});

test('several writes in one frame: nodes by run, node and their own order, then hands as they came; the last wins', () => {
  const p = proj({ m: n('artlux/x@1'), z: n('artlux/x@1') }, '', { channels: { c: num() } }), node = (id: Id, value: number) => ({ channel: 'c', value, author: { by: 'node' as const, run: 0, node: id } }), hand = (value: number) => ({ channel: 'c', value, author: { by: 'hand' as const } });
  assert.equal(new Play(p).write(hand(1), node('z', 2), node('m', 3)).v.channels.c, 1);
  assert.equal(new Play(p).write(node('z', 2), node('z', 4), node('m', 3)).v.channels.c, 4);
  assert.equal(new Play(p).write(hand(1), hand(7), node('m', 3)).v.channels.c, 7);
});

test('two writes in one frame are one moment: what was true only between them is not seen', () => {
  const k = new Play(opens()).fire('b'), w = (value: number) => ({ channel: 'c', value, author: { by: 'hand' as const } });
  assert.equal(k.write(w(9), w(0)).at(), 'x');
});

test('runs are ordered as numbers: 10 comes after 9', () => {
  const nodes = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`b${String.fromCharCode(97 + i)}`, n('block:w')]));
  const k = new Play(proj(nodes, '', { blocks: [part('w', { x: n('artlux/x@1') })], channels: { c: num() } }));
  k.write(...[10, 9, 11, 2].map(run => ({ channel: 'c', value: run, author: { by: 'node' as const, run, node: 'x' } }))); assert.equal(k.v.channels.c, 11);
});

test('machines too: run 11 writes after run 9', () => {
  const ids = Array.from({ length: 11 }, (_, i) => `b${String.fromCharCode(97 + i)}`), blocks = ids.map((id, i) => part(id, { q: auto({ x: {}, y: { sets: [{ channel: 'c', to: i + 1 }] } }, [ar('x>y', { after: 100 })]) }));
  assert.equal(new Play(proj(Object.fromEntries(ids.map(id => [id, n(`block:${id}`)])), '', { blocks, channels: { c: num() } })).time(100).v.channels.c, 11);
});

test('one output, several wires: orders by node then pin, whatever the file says', () => {
  for (const w of ['b.P > z.A; b.P > c.B; b.P > c.A', 'b.P > c.A; b.P > z.A; b.P > c.B']) assert.deepEqual(new Play(proj({ b: n(B), z: n(TL), c: n(TL) }, w)).fire('b').said(), ['0/c.A', '0/c.B', '0/z.A']);
});

test('two states write one channel in one round: from outside to inside, then by node, the last one wins', () => {
  const set = (to: number) => ({ sets: [{ channel: 'c', to }] }), go = (to: number, more = {}) => auto({ w: {}, x: { ...set(to), ...more } }, [ar('w>x', { word: 'w' })]);
  const run = (nodes: Project['root']['nodes']) => new Play(proj({ b: n(B), ...nodes }, Object.keys(nodes).map(k => `b.P > ${k}.w`).join(';'), { channels: { c: num() } })).fire('b').v.channels.c;
  assert.equal(run({ m: go(1), k: go(2) }), 1); assert.equal(run({ k: go(2), m: go(1) }), 1);
  assert.equal(run({ m: go(1, { inside: mach({ i: set(3) }) }) }), 3, 'the inner state has the last word');
});

test('a state left again in the same round writes before those that stay, however deep it is', () => {
  const inner = mach({ i: {}, j: { sets: [{ channel: 'c', to: 9 }, { channel: 'd', to: 9 }] } }, [ar('i>j', { word: 'w' })]);
  const k = new Play(proj({ b: n(B), a: auto({ x: { inside: inner }, y: { sets: [{ channel: 'c', to: 1 }] } }, [ar('x>y', { word: 'w' })]) }, 'b.P > a.w', { channels: { c: num(), d: num() } })).fire('b');
  assert.deepEqual(k.v.channels, { c: 1, d: 9 });
  // Left and entered again: the same machine twice in one round, and the second entry is the one that stays.
  const again = new Play(proj({ b: n(B), a: auto({ x: { inside: mach({ i: { sets: [{ channel: 'c', to: 2 }] }, j: { sets: [{ channel: 'c', to: 9 }] } }, [ar('i>j', { word: 'w' })]) } }, [ar('x>x', { word: 'w' })]) }, 'b.P > a.w', { channels: { c: num() } })).fire('b');
  assert.equal(again.v.channels.c, 2);
});

test('a locked channel refuses a node and a hand; a state writes it', () => {
  const k = new Play(proj({ a: auto({ x: { sets: [{ channel: 'c', to: 4 }] } }) }, '', { channels: { c: num({ write: 'logic' }) } })); assert.equal(k.v.channels.c, 4);
  k.hand('c', 1).logged('refused', /only a state/); k.write({ channel: 'c', value: 2, author: { by: 'node', run: 0, node: 'a' } }).logged('refused'); assert.equal(k.v.channels.c, 4);
  k.hand('none', 1).logged('refused', /does not exist/);
});

test('a value outside the limits is brought back and logged; a value of another kind is refused', () => {
  const k = new Play(proj({ a: auto({ x: { sets: [{ channel: 'c', add: 9 }] } }) }, '', { channels: { c: num({ min: 0, max: 5 }), s: num({ kind: 'switch', start: false }), o: num({ kind: 'choice', start: 'A', choices: ['A', 'B'] }) } }));
  assert.equal(k.v.channels.c, 5); k.logged('clamped', /ch\/c: 9/); assert.equal(k.hand('c', -1).v.channels.c, 0); k.logged('clamped');
  for (const [c, v] of [['c', 'x'], ['c', NaN], ['s', 1], ['o', 'C']] as const) k.hand(c, v).logged('refused', /not a value/);
  assert.deepEqual(k.v.channels, { c: 0, s: false, o: 'A' }); assert.equal(k.hand('o', 'B').v.channels.o, 'B');
});

test('*above* and *below* on something that is not a number are false; *is* compares what is inside', () => {
  const red = { r: 1, g: 0, b: 0 }, p = (op: 'above' | 'below' | 'is' | 'not', value: string | typeof red, c: Channel) => new Play(proj({ a: auto({ x: {}, y: {} }, [ar('x>y', { value: line('c', op, value), already: true })]) }, '', { channels: { c } })).at();
  const text = num({ kind: 'text', start: 'b' }), colour = num({ kind: 'colour', start: { ...red } });
  assert.equal(p('above', 'a', text), 'x'); assert.equal(p('below', 'c', text), 'x'); assert.equal(p('is', red, colour), 'y'); assert.equal(p('not', red, colour), 'x'); assert.equal(p('not', 'a', text), 'y');
});

test('*all* needs every line, *any* needs one', () => {
  const lines = [{ channel: 'c', op: 'is', value: 1 }, { channel: 'd', op: 'is', value: 1 }] as const, p = (how: 'all' | 'any') => new Play(proj({ a: auto({ x: {}, y: {} }, [ar('x>y', { value: how === 'all' ? { all: [...lines] } : { any: [...lines] } })]) }, '', { channels: { c: num(), d: num() } })).hand('c', 1);
  assert.equal(p('any').at(), 'y'); const k = p('all'); assert.equal(k.at(), 'x'); assert.equal(k.hand('d', 1).at(), 'y');
});

const ui = (nodes = {}, w = '') => part('ui', { b: n(B), q: auto({ x: {}, y: {} }, [ar('x>y', { word: 'w' })]), ...nodes }, `b.P > q.w; b.P > out.Tap; ${w}`);
test('a new visit: the order first, channels back except those kept, all stops, all starts, numbers go on, a puck stays', () => {
  const p = proj({ u: n('puck:ui'), f: n('block:film'), a: auto({ x: { play: 'f' } }) }, '', { blocks: [film()], pucks: [ui()], channels: { c: num(), k: num({ keep: true }), l: num({ of: 'puck' }) } });
  const k = new Play(p).place(1); assert.deepEqual(k.runs('u'), [2]);
  k.hand('c', 3).hand('k', 3).hand('l', 3, 1).fire('b', 'P', 2).send({ kind: 'newVisit' }, 500);
  assert.deepEqual(k.said(), ['newVisit', 'stop 1', 'stop 2', 'start 3', 'start 4', '3/tl.Start']); assert.deepEqual(k.v.channels, { c: 0, k: 3 }); assert.deepEqual(k.v.pucks[1], { here: true, run: 4, channels: { l: 0 } });
  assert.equal(k.v.visit, 2); assert.equal(k.at('4/q'), 'x'); assert.equal(k.v.nextRun, 5); assert.equal(k.v.runs[0]!.since, 500);
  k.fire('b', 'P', 2).logged('late'); assert.equal(k.at('4/q'), 'x', 'a late tap does not reach the new run');
});

test('a puck placed starts its UI; lifted, its run stops and its channels are cleared; twice changes nothing', () => {
  const k = new Play(proj({ u: n('puck:ui') }, '', { pucks: [ui()], channels: { l: num({ of: 'puck', start: 2 }) } })).lift(1);
  k.logged('refused', /puck 1 is not/); assert.deepEqual(k.v.pucks, {});
  k.place(1); assert.deepEqual(k.said(), ['start 1']); assert.equal(k.v.runs[1]!.puck, 1); k.hand('l', 7, 1);
  const before = k.v; k.place(1); assert.deepEqual(k.v, before); assert.deepEqual(k.said(), []);
  k.lift(1); assert.deepEqual(k.said(), ['stop 1']); assert.deepEqual(k.v.pucks[1], { here: false, run: null, channels: {} }); assert.deepEqual(k.v.machines, {});
  assert.equal(k.place(1).v.pucks[1]!.channels.l, 2); assert.equal(k.v.pucks[1]!.run, 2);
});

test('two pucks with the same UI never hear each other; both reach the project', () => {
  const k = new Play(proj({ u: n('puck:ui'), t: n(TL) }, 'u.Tap > t.Start', { pucks: [ui()] })).place(2).place(1), [r2, r1] = [k.v.pucks[2]!.run!, k.v.pucks[1]!.run!];
  k.fire('b', 'P', r1); assert.equal(k.at(`${r1}/q`), 'y'); assert.equal(k.at(`${r2}/q`), 'x'); assert.deepEqual(k.said(), ['0/t.Start']);
  k.fire('b', 'P', r2); assert.deepEqual(k.said(), ['0/t.Start']);
});

test('a third puck: its own page and its own channels, or the page for every puck; none is mixed up with another', () => {
  const l = { l: num({ of: 'puck', start: 2 }) }, k = new Play(proj({ a: n('puck:ui'), z: n('puck:ui', { puck: 3 }) }, '', { pucks: [ui()], channels: l })).place(3).place(1);
  assert.deepEqual([k.v.runs[k.v.pucks[3]!.run!]!.node, k.v.runs[k.v.pucks[1]!.run!]!.node], ['z', 'a']); k.hand('l', 7, 3); assert.deepEqual([k.v.pucks[3]!.channels.l, k.v.pucks[1]!.channels.l], [7, 2]);
  const was = k.v.pucks[1]; k.lift(3).place(2); assert.equal(k.v.pucks[3]!.here, false); assert.equal(k.v.runs[k.v.pucks[2]!.run!]!.node, 'a'); assert.deepEqual(k.v.pucks[1], was); k.lift(2).place(3); assert.equal(k.v.pucks[3]!.channels.l, 2, 'it begins anew');
  const all = new Play(proj({ a: n('puck:ui') }, '', { pucks: [ui()] })).place(3); assert.equal(all.v.runs[all.v.pucks[3]!.run!]!.puck, 3);
});
test('the UI made for one puck wins over the one for every puck', () => {
  const k = new Play(proj({ a: n('puck:ui'), z: n('puck:ui', { puck: 2 }) }, '', { pucks: [ui()] })).place(1).place(2).quiet();
  assert.equal(k.v.runs[k.v.pucks[1]!.run!]!.node, 'a'); assert.equal(k.v.runs[k.v.pucks[2]!.run!]!.node, 'z');
  new Play(proj({ a: n('puck:ui'), z: n('puck:ui') }, '', { pucks: [ui()] })).place(1).logged('refused', /already has/);
});

const L = { l: num({ of: 'puck' }) };
test('*this* is the puck of the nearest run above, also in a block inside its UI', () => {
  const deep = part('deep', { b: n(B), q: auto({ x: {}, y: { sets: [{ channel: 'l', to: 5 }] } }, [ar('x>y', { word: 'w' })]) }, 'b.P > q.w');
  const k = new Play(proj({ u: n('puck:ui') }, '', { pucks: [part('ui', { d: n('block:deep') })], blocks: [deep], channels: L })).place(1).place(2);
  const run = Object.values(k.v.runs).find(r => r.node === 'd' && r.parent === k.v.pucks[2]!.run)!.id;
  k.fire('b', 'P', run); assert.equal(k.v.pucks[2]!.channels.l, 5); assert.equal(k.v.pucks[1]!.channels.l, 0);
  k.write({ channel: 'l', value: 8, author: { by: 'node', run, node: 'b' } }); assert.equal(k.v.pucks[2]!.channels.l, 8);
});

test('outside a puck: a state writes every puck here, a node without a number is refused', () => {
  const p = proj({ b: n(B), a: auto({ x: {}, y: { sets: [{ channel: 'l', to: 5 }] } }, [ar('x>y', { word: 'w' }), ar('y>x', { word: 'w' })]) }, 'b.P > a.w', { channels: L });
  const k = new Play(p).fire('b'); k.logged('refused', /none is on the table/); k.fire('b').place(1).place(2).fire('b'); assert.equal(k.v.pucks[1]!.channels.l, 5); assert.equal(k.v.pucks[2]!.channels.l, 5);
  k.write({ channel: 'l', value: 1, author: { by: 'node', run: 0, node: 'b' } }).logged('refused', /which one/);
  k.write({ channel: 'l', value: 1, puck: 2, author: { by: 'node', run: 0, node: 'b' } }); assert.equal(k.v.pucks[2]!.channels.l, 1); assert.equal(k.v.pucks[1]!.channels.l, 5);
  k.lift(1).hand('l', 1, 1).logged('refused', /not on the table/);
});

test('conditions outside a puck look at the pucks here, and are false when there is none', () => {
  for (const [op, who, value] of [['is', undefined, 0], ['not', undefined, 9], ['not', 'every', 9], ['is', 'every', 0], ['is', 'this', 0], ['is', 'any', 0]] as const) {
    const p = proj({ a: auto({ x: {}, y: {} }, [ar('x>y', { value: line('l', op, value, who), already: true })]) }, '', { channels: L });
    assert.equal(new Play(p).at(), 'x', `${op} ${who}`); assert.equal(new Play(p).place(1).at(), 'y', `${op} ${who}, one puck`);
  }
});

test('*any*, *every*, *this* and *other* with two pucks', () => {
  const root = (who: 'any' | 'every') => new Play(proj({ a: auto({ x: {}, y: {} }, [ar('x>y', { value: line('l', 'is', 1, who) })]) }, '', { channels: L })).place(1).place(2).hand('l', 1, 2);
  assert.equal(root('any').at(), 'y'); const e = root('every'); assert.equal(e.at(), 'x'); assert.equal(e.hand('l', 1, 1).at(), 'y');
  const inUi = (who?: 'this' | 'other') => { const k = new Play(proj({ u: n('puck:pu') }, '', { pucks: [part('pu', { q: auto({ x: {}, y: {} }, [ar('x>y', { value: line('l', 'is', 1, who) })]) })], channels: L })).place(1).place(2).hand('l', 1, 2); return [1, 2].map(i => k.at(`${k.v.pucks[i as 1 | 2]!.run}/q`)); };
  assert.deepEqual(inUi(), ['x', 'y']); assert.deepEqual(inUi('this'), ['x', 'y']); assert.deepEqual(inUi('other'), ['y', 'x']);
});

test('*every* can become true because a puck is lifted', () => {
  const k = new Play(proj({ a: auto({ x: {}, y: {} }, [ar('x>y', { value: line('l', 'is', 1, 'every') })]) }, '', { channels: L })).place(1).place(2).hand('l', 1, 2);
  assert.equal(k.at(), 'x'); assert.equal(k.lift(1).at(), 'y');
});

test('*Go to this state now* is a normal entry; refused for a machine that is not active or a state that is not there', () => {
  const p = proj({ f: n('block:film'), a: auto({ x: { inside: mach({ i: {}, j: {} }) }, y: { play: 'f', sets: [{ channel: 'c', to: 1 }] } }) }, '', { blocks: [film()], channels: { c: num() } });
  const k = new Play(p).go('0/a/x', 'j'); assert.equal(k.at('0/a/x'), 'j'); k.go('0/a', 'y');
  assert.equal(k.at(), 'y'); assert.equal(k.v.channels.c, 1); assert.deepEqual(k.said(), ['start 1', '1/tl.Start']); assert.equal(k.v.machines['0/a/x'], undefined);
  const v = k.v; for (const [m, s] of [['0/a/x', 'i'], ['0/a', 'none'], ['7/q', 'x'], ['', '']] as const) { k.go(m, s).logged('refused'); assert.deepEqual(k.v, v); }
});

test('a project Automata that reaches an end stays there', () => {
  const k = new Play(proj({ a: auto({ x: {}, e: { end: true } }, [ar('x>e', { after: 5 })]) })).time(1e9); assert.equal(k.at(), 'e'); k.quiet(); assert.equal(k.last.orders.length, 0);
});

// --- editing while it runs

test('edited: nothing changed, nothing happens', () => {
  const p = waits('block'), k = new Play(p).time(10), v = k.v; k.edit(structuredClone(p)); assert.deepEqual(k.v, v); assert.deepEqual(k.last.orders, []); assert.deepEqual(k.last.log, []);
});

test('edited: a state that is gone goes to the first one, and all it had started stops', () => {
  const p = (gone: boolean) => proj({ b: n(B), f: n('block:film'), a: auto({ x: {}, ...(!gone && { y: { play: 'f', inside: mach({ i: {} }) } }) }, gone ? [] : [ar('x>y', { word: 'w' })]) }, 'b.P > a.w', { blocks: gone ? [] : [film()] });
  const k = new Play(p(false)).fire('b'); k.edit(p(true)); assert.equal(k.at(), 'x'); k.logged('edited', /state is gone/); assert.deepEqual(k.said(), ['stop 1']); assert.deepEqual(Object.keys(k.v.machines), ['0/a']);
});

test('edited: the active state plays another block: the old run stops, the new one starts, and *finished* is forgotten', () => {
  const p = (play?: Id, use = 'block:film') => proj({ f: n(use), g: n('block:film'), a: auto({ x: { ...(play && { play }) }, z: { play: 'f' }, z2: { play: 'g' }, y: {} }, [ar('x>y', { block: 'finished' }, line('c', 'is', 1))]) }, '', { blocks: [film(), film('two')], channels: { c: num() } });
  const k = new Play(p('f')); k.fire('tl', 'Finished', 1); k.edit(p('g')); assert.deepEqual(k.said(), ['stop 1', 'start 2', '2/tl.Start']); assert.equal(k.hand('c', 1).at(), 'x');
  k.edit(p('f')); k.edit(p('f', 'block:two')); assert.deepEqual(k.said(), ['stop 3', 'start 4', '4/tl.Start']); k.edit(p()); assert.deepEqual(k.said(), ['stop 4']); sound(k.p, k.v);
});

test('edited: a new arrow whose condition is already true waits for it to become true', () => {
  const p = (more: boolean) => proj({ a: auto({ x: {}, y: {} }, more ? [ar('x>y', { value: line('c', 'is', 1) })] : []) }, '', { channels: { c: num() } });
  const k = new Play(p(false)).hand('c', 1).edit(p(true)); assert.equal(k.at(), 'x'); assert.equal(k.hand('c', 0).hand('c', 1).at(), 'y');
});

test('edited: new and removed Automata, blocks, channels, states inside and puck UI', () => {
  const one = proj({ u: n('puck:ui'), f: n('block:film'), a: auto({ x: { inside: mach({ i: {} }) } }) }, '', { blocks: [film()], pucks: [ui()], channels: { c: num({ max: 10 }), d: num(), l: num({ of: 'puck' }) } });
  const two = proj({ v: n('puck:ui'), g: n('block:film'), a: auto({ x: {} }), z: auto({ x: { inside: mach({ i: {} }) } }) }, '', { blocks: [film()], pucks: [ui()], channels: { c: num({ max: 3 }), d: num({ kind: 'text', start: 'hello' }), e: num({ start: 4 }) } });
  const k = new Play(one).place(1).hand('c', 9); k.edit(two); sound(two, k.v);
  assert.deepEqual(k.v.channels, { c: 3, d: 'hello', e: 4 }); assert.deepEqual(k.v.pucks[1]!.channels, {}); assert.deepEqual(Object.keys(k.v.machines).sort(), ['0/a', '0/z', '0/z/x', `${k.v.pucks[1]!.run}/q`].sort()); assert.equal(k.runs('f').length, 0); assert.equal(k.runs('g').length, 1);
  k.edit(one); sound(one, k.v); assert.equal(k.at('0/a/x'), 'i');
});

test('edited inside a block that runs: its other states go on', () => {
  const p = (more: boolean) => proj({ f: n('block:q') }, '', { blocks: [part('q', { b: n(B), q: auto({ x: {}, y: {} }, [ar('x>y', { word: 'w' })]), ...(more && { r: auto({ x: {} }) }) }, 'b.P > q.w')] });
  const k = new Play(p(false)); k.fire('b', 'P', 1).edit(p(true)); assert.equal(k.at('1/q'), 'y'); assert.equal(k.at('1/r'), 'x'); assert.deepEqual(k.said(), []);
});

test('edited: `was` names every arrow; a new time arrow counts from the edit, a known one from the arrival, also after a save', () => {
  const p = (more: boolean) => proj({ a: auto({ x: {}, y: {}, z: {} }, [...(more ? [ar('x>y', { after: 100 })] : []), ar('x>z', { after: 5000 }), ar('x>x', { word: 'w' })]) });
  const k = new Play(p(false)); assert.deepEqual(k.v.machines['0/a']!.was, { 'x-z': false, 'x-x': false });
  k.time(1000).send({ kind: 'time' }, 1000); k.p = p(true); assert.equal(k.time(1010).at(), 'x', 'unknown until the edit'); k.send({ kind: 'edited' }, 1050);
  assert.deepEqual(k.v.machines['0/a']!.added, { 'x-y': 1050 }); k.edit(p(true)); assert.deepEqual(k.v.machines['0/a']!.added, { 'x-y': 1050 }, 'a second edit does not start it again');
  const saved = JSON.parse(JSON.stringify(k.v)); assert.deepEqual(saved, k.v);
  for (const t of [1149.5, 1150]) assert.deepEqual(step(k.p, saved, { t, kind: 'time' }), step(k.p, k.v, { t, kind: 'time' }));
  assert.equal(k.time(1149.5).at(), 'x'); assert.equal(k.time(1150).at(), 'y'); assert.equal(k.v.machines['0/a']!.added, undefined);
  assert.equal(new Play(p(false)).time(1000).edit(p(true)).edit(p(false)).time(5000).at(), 'z');
});

test('edited: a condition made true by the edit does not leave; it must become true, also when a timer was due before', () => {
  const p = (value: number, ...more: Parameters<typeof mach>[1] & {}) => proj({ a: auto({ x: {}, y: {} }, [ar('x>y', { value: line('c', 'above', value) }), ...more]), t: auto({ i: {}, j: {} }, [ar('i>j', { after: 50 })]) }, '', { channels: { c: num() } });
  const k = new Play(p(17)).hand('c', 12); k.p = p(10); k.send({ kind: 'edited' }, 100); assert.equal(k.at('0/t'), 'j'); assert.equal(k.at(), 'x');
  assert.equal(k.hand('c', 13).at(), 'x'); assert.equal(k.hand('c', 0).hand('c', 11).at(), 'y');
});

test('edited: the active state inside becomes an end: the states have finished', () => {
  const p = (end: boolean) => proj({ a: auto({ x: { inside: mach({ i: { ...(end && { end: true as const }) } }) }, y: {} }, [ar('x>y', { states: 'finished' })]) });
  assert.equal(new Play(p(false)).edit(p(true)).at(), 'y');
});

test('edited: what goes back to its first state has not finished: neither for the state around it nor for the one that plays it', () => {
  const steps = (end: Id, after: number) => mach({ i: {}, [end]: { end: true } }, [ar(`i>${end}`, { after })]), more = { channels: { c: num() } };
  const states = (end: Id, after: number) => proj({ a: auto({ x: { inside: steps(end, after) }, y: {} }, [ar('x>y', { states: 'finished' }, line('c', 'is', 1))]) }, '', more);
  const block = (end: Id, after: number) => proj({ k: n('block:k'), a: auto({ x: { play: 'k' }, y: {} }, [ar('x>y', { block: 'finished' }, line('c', 'is', 1))]) }, '', { ...more, blocks: [part('k', { q: n('automata', { machine: steps(end, after) }) }, 'q.finished > out.finished')] });
  for (const p of [states, block]) { const k = new Play(p('e', 100)).time(100).edit(p('f', 5000)).hand('c', 1); assert.equal(k.at(), 'x'); assert.equal(k.time(5100).at(), 'y'); }
});

// --- too much of something

test('blocks and states on all levels end together, and the piece goes on; one level more is not started', () => {
  // Every second level is a block, every other one a state: `lead` levels stand above them.
  const nest = (levels: number) => {
    const blocks = [part('k0', { a: auto({ s: {}, e: { end: true } }, [ar('s>e', { after: 1000 })]) }, 'a.finished > out.finished')]; let deep = 1, i = 1;
    for (; deep + 2 <= levels; deep += 2, i++) blocks.push(part(`k${i}`, { b: n(`block:k${i - 1}`), a: auto({ s: { inside: mach({ s: { play: 'b' }, e: { end: true } }, [ar('s>e', { block: 'finished' })]) }, e: { end: true } }, [ar('s>e', { states: 'finished' })]) }, 'a.finished > out.finished'));
    const top = deep < levels ? { inside: mach({ s: { play: 'b' }, e: { end: true } }, [ar('s>e', { block: 'finished' })]) } : { play: 'b' };
    return new Play(proj({ b: n(`block:k${i - 1}`), a: auto({ show: top, rest: {} }, [ar('show>rest', deep < levels ? { states: 'finished' } : { block: 'finished' }), ar('rest>show', { after: 5000 })]) }, '', { blocks }));
  };
  for (const levels of [MAX_DEPTH - 1, MAX_DEPTH]) { const k = nest(levels).quiet(); assert.equal(k.time(1000).at(), 'rest'); k.quiet(); assert.equal(k.time(6000).at(), 'show'); assert.equal(k.time(7000).at(), 'rest'); }
  nest(MAX_DEPTH + 1).logged('refused', /levels deep/);
  const only = (depth: number) => { let m = mach({ s: {}, e: { end: true } }, [ar('s>e', { after: 1000 })]); for (let i = 0; i < depth; i++) m = mach({ s: { inside: m }, e: { end: true } }, [ar('s>e', { states: 'finished' })]); return new Play(proj({ a: n('automata', { machine: m }) })); };
  assert.equal(only(MAX_DEPTH).quiet().time(1000).at(), 'e');
  only(MAX_DEPTH + 1).logged('refused', /levels deep/);
});

test('a machine 3,000 states deep does not break the stack', () => {
  let m = mach({ s: {} }); for (let i = 0; i < 3000; i++) m = mach({ s: { inside: m } });
  const p = proj({ a: n('automata', { machine: m }) }), r = startVisit(p, 0); assert.equal(Object.keys(r.visit.machines).length, MAX_DEPTH + 1); step(p, r.visit, { t: 1, kind: 'puck', puck: 1, is: 'placed' });
});

test('the same event reaches the same input once in a round, by however many wires', () => {
  const pins = Array.from({ length: 14 }, (_, i) => `p${i}`), all = (a: string, b: string) => pins.flatMap(x => pins.map(y => `${a}.${x} > ${b}.${y}`)).join(';'), k = part('k', {}, all('in', 'out'));
  const line3 = new Play(proj({ b: n(B), k1: n('block:k'), k2: n('block:k'), k3: n('block:k'), t: n(TL) }, `b.P > k1.p0; ${all('k1', 'k2')}; ${all('k2', 'k3')}; ${pins.map(p => `k3.${p} > t.Up`).join(';')}`, { blocks: [k] })).fire('b');
  assert.deepEqual(line3.said(), ['0/t.Up']); line3.quiet();
  const ring = new Play(proj({ b: n(B), k: n('block:k') }, `b.P > k.p0; ${all('k', 'k')}`, { blocks: [k] })).fire('b'); assert.equal(ring.logged('cut').length, 1); assert.ok(ring.last.log.length < 5);
});

test('two events born in different places are two, even at the same millisecond', () => {
  const ends = () => auto({ x: {}, e: { end: true } }, [ar('x>e', { after: 5000 })]);
  assert.deepEqual(new Play(proj({ a: ends(), b: ends(), t: n(TL) }, 'a.finished > t.Up; b.finished > t.Up')).time(5000).said(), ['0/t.Up', '0/t.Up']);
  const k = new Play(proj({ u: n('puck:u'), t: n(TL) }, 'u.Done > t.Up', { pucks: [part('u', { a: ends() }, 'a.finished > out.Done')] })).place(1).place(2); assert.deepEqual(k.time(5000).said(), ['0/t.Up', '0/t.Up']);
});

test('an edit takes back only the *finished* of the Automata it resets, also through a block that no state plays', () => {
  const ends = (s: Id, after: number) => auto({ i: {}, [s]: { end: true } }, [ar(`i>${s}`, { after })]);
  const p = (inner: Id, other: Id, nested: boolean) => proj({ k: n('block:k'), a: auto({ x: { play: 'k' }, y: {} }, [ar('x>y', { block: 'finished' }, line('c', 'is', 1))]) }, '', { channels: { c: num() }, blocks: [
    part('deep', { q: ends(inner, 1000) }, 'q.finished > out.Done'),
    part('k', { t: n(TL), z: ends(other, 500), ...(nested ? { d: n('block:deep') } : { q: ends(inner, 1000) }) }, `t.Finished > out.finished; z.finished > out.finished; ${nested ? 'd.Done' : 'q.finished'} > out.finished`)] });
  for (const nested of [false, true]) {
    const me = nested ? 'd' : 'q', said = (k: Play) => k.v.machines['0/a']!.blockFinished, k = new Play(p('e', 'e', nested)).time(1000);
    assert.deepEqual(said(k), ['z', me]); k.edit(p('f', 'e', nested)); assert.deepEqual(said(k), ['z']);
    k.edit(p('f', 'g', nested)); assert.equal(Object.hasOwn(k.v.machines['0/a']!, 'blockFinished'), false);
    k.fire('t', 'Finished', k.run('k')); assert.deepEqual(said(k), ['t']); k.edit(p('h', 'h', nested)); assert.deepEqual(said(k), ['t'], 'a film is not reset by an edit'); assert.equal(k.hand('c', 1).at(), 'y');
  }
});

test('a chain that was cut ends the timers of this step; the log of a step has a limit, and says so', () => {
  const ring = auto({ x: { inside: mach({ e: { end: true } }) }, y: { inside: mach({ e: { end: true } }) } }, [ar('x>y', { states: 'finished' }), ar('y>x', { states: 'finished' })]), blink = auto({ x: {}, y: {} }, [ar('x>y', { after: 500 }), ar('y>x', { after: 500 })]);
  const k = new Play(proj({ ring, blink })).time(3.6e6); assert.equal(k.v.now, 500); k.logged('cut', /other timers/); assert.ok(k.last.log.length < 1000);
  assert.equal(k.time(3.6e6).v.now, 1000, 'the next step goes on'); k.time(1200); assert.equal(k.v.now, 1200); assert.deepEqual(k.last.log, []);
  const many = new Play(proj({ blink, ...Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`r${i}`, ring])) })).time(500);
  assert.ok(many.last.log.length < 10_010); assert.match(many.last.log.at(-1)!.text, /more lines are not written/); assert.equal(many.v.now, 500);
});

test('ten thousand events in a chain: cut and logged, once in a round', () => {
  const pins = Array.from({ length: 101 }, (_, i) => `p${i}`), k = new Play(proj({ b: n(B), ...Object.fromEntries(pins.map(p => [p, n(TL)])) }, pins.flatMap(p => pins.map(q => `b.P > ${p}.${q}`)).join(';'))).fire('b');
  assert.equal(k.last.orders.length, MAX_EVENTS); assert.equal(k.logged('cut', /events/).length, 1); assert.equal(k.fire('b').last.orders.length, MAX_EVENTS, 'the next step has its own count');
});

test('a new visit begins when it is asked for, whatever timers were waiting', () => {
  const p = proj({ blink: auto({ x: {}, y: {} }, [ar('x>y', { after: 500 }), ar('y>x', { after: 500 })]), a: auto({ x: {}, y: {} }, [ar('x>y', { after: 60000 })]) });
  for (const k of [new Play(p), new Play(p).time(3.6e6)]) {
    k.send({ kind: 'newVisit' }, 3.6e6); assert.equal(k.v.now, 3.6e6); assert.equal(k.v.runs[0]!.since, 3.6e6); k.logged('cut', /dropped/);
    assert.equal(k.time(3.6e6 + 16).at(), 'x'); assert.deepEqual(k.last.log, []);
  }
});

test('a damaged visit does not throw: a new one starts, logged, and the input is still played', () => {
  const p = proj({ u: n('puck:ui'), b: n(B), t: n(TL), a: auto({ x: {} }) }, 'b.P > t.Up', { pucks: [ui()], channels: { c: num({ keep: true }) } }), v = new Play(p).place(1).hand('c', 7).time(50).v;
  const { 0: _, ...headless } = v.runs, { nextRun: __, ...numberless } = v;
  for (const bad of [{ ...v, runs: headless }, { ...v, machines: { '0/a': null } }, { ...v, machines: { '0/a': { at: 'x', since: 0 } } }, { ...v, runs: { ...v.runs, 1: null } }, { ...v, runs: { ...v.runs, 1: { ...v.runs[1], parent: 1 } } }, { ...v, machines: { '0/a': { ...v.machines['0/a'], blockFinished: true } } }, numberless]) {
    const r = step(p, bad as unknown as typeof v, { t: 60, kind: 'fired', run: 0, node: 'b', pin: 'P' });
    assert.match(r.log[0]!.text, /damaged/); sound(p, r.visit); assert.equal(r.visit.now, 60); assert.equal(r.visit.channels.c, 7); assert.equal(r.visit.pucks[1]!.here, true); assert.equal(r.visit.nextRun, 3); assert.equal(r.orders[0]!.kind, 'newVisit'); assert.ok(r.orders.some(o => o.kind === 'event' && o.pin === 'Up'));
  }
  for (const bad of [null, {}, { ...v, channels: null, pucks: null }]) assert.match(step(p, bad as unknown as typeof v, { t: 60, kind: 'time' }).log[0]!.text, /damaged/);
});

// --- a broken document

test('a broken document never throws, and says why', () => {
  const bad = proj({ a: auto({ x: { play: 'none', sets: [{ channel: 'none', to: 1 }] }, y: {} }, [ar('x>gone', { word: 'w' }), ar('x>y', { after: 0 }), ar('x>x', { after: NaN }), ar('x>y z', { word: 'w' }, line('none', 'not', 1))]),
    e: n('automata', { machine: { first: 'q', states: {}, arrows: [] } }), m: n('automata'), t: auto({ x: { play: 'b' } }), b: n(B), k: n('block:none'), 'a/b': auto({ x: {} }), o: n('out'), i: n('in') }, 'b.P > a.w; b.P > e.w; b.P > m.w; b.P > k.w; b.P > none.w; b.P > o.w; b.P > i.w; i.start > o.x');
  const k = new Play(bad); for (const re of [/"none"|none.*not exist/, /GONE|goes to a state/, /nothing that can make it leave/, /no first state/, /no block none/, /not a block|only a block/, /holds a "\/"/]) k.logged('refused', re);
  k.fire('b').time(1e6).place(1).send({ kind: 'newVisit' }).edit(bad); assert.equal(k.at(), 'x');
  const holes = { format: 1, name: 'x', root: { nodes: { a: null, b: { use: 'automata', machine: { states: { x: null, y: { play: 3, inside: {}, sets: [null] } }, first: 'y', arrows: [null, { from: 'y' }, { from: 'y', to: 'y', when: 'w' }] } }, c: {}, d: { use: 'block:e' } }, wires: [null, {}, { from: ['b', 'x'] }] }, blocks: { e: {}, f: null } } as unknown as Project;
  let v = startVisit(holes, NaN).visit; for (const kind of ['time', 'newVisit', 'edited'] as const) v = step(holes, v, { t: 9, kind }).visit;
  v = step(holes, v, { t: 9, kind: 'puck', puck: 4 as 1, is: 'placed' }).visit; assert.equal(v.now, 9);
});

test('ids that every object has by birth are ids like others', () => {
  const k = new Play(proj({ toString: auto({ valueOf: {}, constructor: {} }, [{ id: 'constructor', from: 'valueOf', to: 'constructor', when: { value: line('hasOwnProperty', 'is', 1) } }]) }, '', { channels: { hasOwnProperty: num() } }));
  assert.equal(k.at('0/toString'), 'valueOf'); assert.equal(k.hand('hasOwnProperty', 1).at('0/toString'), 'constructor');
});

test('blocks that multiply without end are stopped', () => {
  const blocks = Array.from({ length: 12 }, (_, i) => part(`p${i}`, Object.fromEntries(i < 11 ? Array.from({ length: 5 }, (_, j) => [`x${j}`, n(`block:p${i + 1}`)]) : [])));
  const k = new Play(proj({ a: n('block:p0') }, '', { blocks })); assert.ok(Object.keys(k.v.runs).length <= 1000); k.logged('refused', /run already/);
});

// --- fades: the logic only says what the arrow said

test('an arrow with a fade gives it to the state it enters; nothing else has one', () => {
  const f = (a: ReturnType<typeof ar>, fade: number) => ({ ...a, fade }), fade = (k: Play, key = '0/a') => k.v.machines[key]?.fade;
  const doc = (more = {}) => proj({ b: n(B), k: n('block:k'), a: auto({ x: {}, y: { play: 'k', inside: mach({ i: {}, j: {} }, [f(ar('i>j', { after: 100 }), 70)]) }, z: {}, ...more }, [f(ar('x>y', { word: 'w' }), 500), ar('y>z', { word: 'w' }), f(ar('z>x', { word: 'w' }), 0), f(ar('z>z', { after: 5000 }), 300)]) }, 'b.P > a.w', { blocks: [part('k', {})] });
  const p = doc(), k = new Play(p); assert.equal(Object.hasOwn(k.v.machines['0/a']!, 'fade'), false, 'a first state');
  k.fire('b'); assert.deepEqual([k.at(), fade(k), Object.hasOwn(k.v.machines['0/a/y']!, 'fade')], ['y', 500, false], 'the first state inside comes with its parent');
  k.time(100); assert.deepEqual([k.at('0/a/y'), fade(k, '0/a/y'), fade(k)], ['j', 70, 500]);
  const run = k.run('k'), other = new Play(p).fire('b').edit(doc({ q: {} })); assert.equal(fade(other), 500, 'an edit elsewhere: the fade goes on');
  k.go('0/a', 'y'); assert.equal(Object.hasOwn(k.v.machines['0/a']!, 'fade'), false, 'go'); assert.notEqual(k.run('k'), run);
  k.fire('b'); assert.deepEqual([k.at(), Object.hasOwn(k.v.machines['0/a']!, 'fade')], ['z', false], 'no fade on the arrow');
  k.time(5100); assert.deepEqual([k.at(), fade(k)], ['z', 300], 'back to the same state');
  k.fire('b'); assert.deepEqual([k.at(), Object.hasOwn(k.v.machines['0/a']!, 'fade')], ['x', false], '0 is a cut');
  k.fire('b').send({ kind: 'newVisit' }); assert.deepEqual([k.at(), Object.hasOwn(k.v.machines['0/a']!, 'fade')], ['x', false], 'a new visit');
  const gone = JSON.parse(JSON.stringify(p)) as typeof p, m = gone.root.nodes.a!.machine!; delete m.states.y; m.arrows = m.arrows.filter(a => a.from !== 'y' && a.to !== 'y');
  k.fire('b').edit(gone); assert.deepEqual([k.at(), Object.hasOwn(k.v.machines['0/a']!, 'fade')], ['x', false], 'sent back by an edit');
  for (const bad of [-1, NaN, Infinity, '500', null]) { const b = new Play(proj({ b: n(B), a: auto({ x: {}, y: {} }, [f(ar('x>y', { word: 'w' }), bad as number)]) }, 'b.P > a.w')).fire('b'); assert.deepEqual([b.at(), Object.hasOwn(b.v.machines['0/a']!, 'fade')], ['y', false], `a damaged file: ${bad}`); }
});
test('fades change nothing in the logic: the same story with and without them', () => {
  const p = (fade?: number) => proj({ b: n(B), k: n('block:k'), a: auto({ x: { play: 'k' }, y: { play: 'k', inside: mach({ i: {}, e: { end: true } }, [{ ...ar('i>e', { after: 100 }), ...(fade && { fade }) }]) } }, [{ ...ar('x>y', { word: 'w' }), ...(fade && { fade }) }, { ...ar('y>x', { states: 'finished' }), ...(fade && { fade }) }]) }, 'b.P > a.w', { blocks: [part('k', { t: n(TL) }, 'in.start > t.Start')] });
  const story = (fade?: number) => { const k = new Play(p(fade)); for (let t = 0; t < 1000; t += 37) k.fire('b', 'P', 0, t); return k; }, a = story(), b = story(60000);
  assert.deepEqual([b.orders, b.log, b.v.runs], [a.orders, a.log, a.v.runs]); assert.ok(b.orders.length > 20);
});

test('enter and leave say which state it is, by its id: two may have one name', () => {
  const inner = mach({ i: { name: 'Same' } }, []);
  const k = new Play(proj({ a: auto({ x: { name: 'Same', inside: inner }, y: { name: 'Same' }, z: { name: 'Same' } }, [ar('x>y', { after: 100 }), ar('y>z', { after: 100 })]) })).time(300);
  assert.deepEqual(k.last.log.filter(l => l.kind === 'enter' || l.kind === 'leave').map(l => `${l.kind} ${l.machine}/${l.state}`).sort(), ['enter 0/a/y', 'enter 0/a/z', 'leave 0/a/x', 'leave 0/a/x/i', 'leave 0/a/y']);
  // Also where the author goes without an arrow.
  assert.deepEqual(startVisit(k.p, 0).log.filter(l => l.kind === 'enter').map(l => `${l.machine}/${l.state}`).sort(), ['0/a/x', '0/a/x/i']);
});
