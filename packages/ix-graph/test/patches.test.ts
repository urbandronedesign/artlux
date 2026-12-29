// Simple patches only tidy the canvas: two may feed each other when no loop goes through their nodes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openPatch, realLoops } from '@artlux/ix-contracts';
import type { GraphNode, Project } from '@artlux/ix-contracts';
import { n, part, pin, play, project, random, run, visit } from './help.ts';

const add = (a: number, b?: number): GraphNode => n('add', { in: { A: { value: a }, ...(b !== undefined && { B: { value: b } }) } });
/** Two ways through it that do not touch: `a` out as `x` plus 1, `b` out as `y` plus 10. */
const two = (id: string, more: Record<string, GraphNode> = {}, w = '') => part(id, [pin('a'), pin('b')], [pin('x'), pin('y')], { one: add(0, 1), ten: add(0, 10), ...more }, `in.a > one.A; one.Result > out.x; in.b > ten.A; ten.Result > out.y; ${w}`);
const runs = [run(1, 'block:p', 'p'), run(2, 'block:q', 'q')];
/** 5 > p.a, p.x > q.a, q.x > p.b, p.y > q.b, q.y > read: the patches feed each other, their nodes do not. */
const feeding = (more: Partial<Project> = {}) => project({ five: add(5, 0), p: n('block:p'), q: n('block:q'), read: add(0, 0) },
  'five.Result > p.a; p.x > q.a; q.x > p.b; p.y > q.b; q.y > read.A', { blocks: { p: two('p'), q: two('q') }, ...more });
const value = (p: Project) => play(p, t => visit(runs, { now: t }), [0, 20, 40]);

test('two patches that feed each other, and none of their nodes, work out in the same picture', () => {
  const p = feeding(), r = value(p);
  assert.deepEqual(r.problems, []);
  // 5 +1 = 6, +1 = 7, +10 = 17, +10 = 27.
  assert.deepEqual(r.of('0/read', 'Result'), [27, 27, 27]);
  assert.deepEqual([r.of('1/one', 'Result')[0], r.of('1/ten', 'Result')[0], r.of('2/ten', 'Result')[0]], [6, 17, 27], 'each node is where it was, inside its patch');
  assert.deepEqual([r.of('0/p', 'x')[0], r.of('0/p', 'y')[0], r.of('2/out', 'x')[0]], [6, 17, 7]);
});
test('the same numbers when the nodes stand on one page', () => {
  const flat = project({ five: add(5, 0), p1: add(0, 1), q1: add(0, 1), p10: add(0, 10), q10: add(0, 10), read: add(0, 0) },
    'five.Result > p1.A; p1.Result > q1.A; q1.Result > p10.A; p10.Result > q10.A; q10.Result > read.A'), a = play(flat, visit(), [0, 20]);
  assert.deepEqual(a.of('0/read', 'Result'), [27, 27]);
});
test('a real loop between nodes is still refused, and says so', () => {
  const p = project({ p: n('block:p'), q: n('block:q') }, 'p.x > q.a; q.x > p.a', { blocks: { p: two('p'), q: two('q') } }), r = value(p);
  assert.match(r.problems[0]!.text, /wait for each other: p, q/);
  assert.deepEqual(realLoops(p, 'root', ['p', 'q'], () => true, () => false), [['p', 'q']]);
  assert.deepEqual(realLoops(feeding(), 'root', ['p', 'q'], () => true, () => false), []);
});
test('a FrameDelay inside a patch breaks a loop as it would on the page', () => {
  const held = part('q', [pin('a')], [pin('x')], { one: add(0, 1), held: n('framedelay') }, 'in.a > held.Input; held.Output > one.A; one.Result > out.x');
  const p = project({ p: n('block:p'), q: n('block:q') }, 'p.x > q.a; q.x > p.a', { blocks: { p: two('p'), q: held } }), r = value(p);
  assert.deepEqual(r.problems, []);
  // Each picture the loop goes round once: up by 2.
  const x = r.of('0/p', 'x') as number[];
  assert.deepEqual([x[1]! - x[0]!, x[2]! - x[1]!], [2, 2]);
});
test('patches in patches, woven on both levels', () => {
  const inner = two('in2'), outer = (id: string) => part(id, [pin('a'), pin('b')], [pin('x'), pin('y')], { i: n('block:in2') }, 'in.a > i.a; in.b > i.b; i.x > out.x; i.y > out.y');
  const p = feeding({ blocks: { p: outer('p'), q: outer('q'), in2: inner } }), r = play(p, t => visit([...runs, run(3, 'block:in2', 'i', { parent: 1 }), run(4, 'block:in2', 'i', { parent: 2 })], { now: t }), [0, 20]);
  assert.deepEqual(r.problems, []); assert.deepEqual(r.of('0/read', 'Result'), [27, 27]); assert.deepEqual([r.of('3/ten', 'Result')[1], r.of('4/ten', 'Result')[1]], [17, 27]);
});
test('copies of one patch: an edit reaches both, each keeps its own memory', () => {
  const made = part('p', [pin('a'), pin('b')], [pin('x'), pin('y')], { one: add(0, 1), held: n('framedelay'), sum: add(0) }, 'in.a > one.A; one.Result > out.x; in.b > sum.A; held.Output > sum.B; sum.Result > held.Input; sum.Result > out.y');
  const p = project({ five: add(5, 0), u: n('block:p'), v: n('block:p'), read: add(0, 0) }, 'five.Result > u.a; u.x > v.a; v.x > u.b; u.y > v.b; v.y > read.A', { blocks: { p: made } });
  const r = play(p, t => visit([run(1, 'block:p', 'u'), run(2, 'block:p', 'v')], { now: t }), [0, 20, 40]);
  assert.deepEqual(r.problems, []);
  // u adds up 7 each picture, v adds up what u says.
  assert.deepEqual(r.of('1/sum', 'Result'), [7, 14, 21]);
  assert.deepEqual(r.of('0/read', 'Result'), [7, 21, 42]);
});
test('several wires into one input keep their order when the patches feed each other', () => {
  // p.x stands above the number, the number above q.y: that order, whoever is worked out first.
  const p = project({ five: n('add', { at: [0, 100], in: { A: { value: 5 } } }), p: n('block:p', { at: [0, 0] }), q: n('block:q', { at: [0, 200] }), all: n('cons', { at: [300, 0] }) },
    'five.Result > p.a; p.x > q.a; q.x > p.b; p.y > q.b; q.y > all.Input; five.Result > all.Input; p.x > all.Input', { blocks: { p: two('p'), q: two('q') } });
  assert.deepEqual(value(p).of('0/all', 'List')[0], [6, 5, 27]);
  // The same inside: In and a node of the patch, by where they stand in there.
  const list = part('s', [pin('a')], [pin('x')], { own: n('add', { at: [0, -100], in: { A: { value: 9 } } }), all: n('sum', { at: [200, 0] }), c: n('cons', { at: [200, 100] }) }, 'own.Result > c.Input; in.a > c.Input; c.List > all.Input; all.Sum > out.x');
  const r = play(project({ u: n('block:s'), v: n('block:s') }, 'u.x > v.a', { blocks: { s: list } }), visit([run(1, 'block:s', 'u'), run(2, 'block:s', 'v')]), [0, 20]);
  assert.deepEqual(r.of('2/c', 'List')[0], [9, 9]);
});
test('closed: a switch Awake, logic, a Feedback, a played patch, a frame; all else open', () => {
  const machine = { first: 'a', states: { a: { name: 'A', at: [0, 0] as [number, number], play: 'z' } }, arrows: [] };
  const blocks = { p: two('p'), s: part('s', [pin('Awake', 'switch')], [], {}), l: part('l', [], [], { own: n('automata', { machine }) }), f: part('f', [], [], { fb: n('feedback-fx') }), deep: part('deep', [], [], { s: n('block:s') }),
    r: { ...part('r', [], [], { p: n('block:t') }), region: { kind: 'repeat' as const, size: [0, 0] as [number, number] } }, t: two('t') };
  const p = project({ p: n('block:p'), s: n('block:s'), l: n('block:l'), f: n('block:f'), deep: n('block:deep'), r: n('block:r'), z: n('block:p'), m: n('automata', { machine }) }, '', { blocks });
  assert.deepEqual(['p', 's', 'l', 'f', 'deep', 'r', 'z', 'm', 'gone'].map(id => openPatch(p, 'root', id)), [true, false, false, false, true, false, false, false, false]);
  assert.equal(openPatch(p, 'block:r', 'p'), false, 'in a frame');
});
test('a patch with its own logic is one thing still: it waits for all of its inputs, so the two are a loop', () => {
  const machine = { first: 'a', states: { a: { name: 'A', at: [0, 0] as [number, number] } }, arrows: [] };
  const p = project({ p: n('block:p'), q: n('block:q') }, 'p.x > q.a; q.x > p.b', { blocks: { p: two('p', { own: n('automata', { machine }) }), q: two('q') } }), r = value(p);
  assert.match(r.problems[0]!.text, /wait for each other/);
});
test('a patch that sleeps beside woven ones still sleeps, and keeps what it gave', () => {
  const sleeper = part('s', [pin('Awake', 'switch'), pin('a')], [pin('x')], { sum: add(0), held: n('framedelay') }, 'in.a > sum.A; held.Output > sum.B; sum.Result > held.Input; sum.Result > out.x');
  const p = feeding(); const q = { ...p, root: { nodes: { ...p.root.nodes, z: n('block:s', { in: { Awake: { channel: 'on' } } }) }, wires: [...p.root.wires, { from: ['five', 'Result'] as [string, string], to: ['z', 'a'] as [string, string] }] }, blocks: { ...p.blocks, s: sleeper }, channels: { on: { name: 'on', kind: 'switch' as const, start: true, of: 'table' as const, write: 'all' as const } } };
  const r = play(q, t => visit([...runs, run(3, 'block:s', 'z')], { now: t, channels: { on: t < 30 || t > 50 } }), [0, 20, 40, 60]);
  assert.deepEqual(r.problems, []); assert.deepEqual(r.of('3/sum', 'Result'), [5, 10, 10, 15]); assert.deepEqual(r.of('0/read', 'Result'), [27, 27, 27, 27]);
});

test('a patch that sleeps inside a woven one stays one thing, and still sleeps', () => {
  const sleeper = part('s', [pin('Awake', 'switch'), pin('a')], [pin('x')], { sum: add(0), held: n('framedelay') }, 'in.a > sum.A; held.Output > sum.B; sum.Result > held.Input; sum.Result > out.x');
  const holds = part('h', [pin('a'), pin('b'), pin('on', 'switch')], [pin('x'), pin('y'), pin('z')], { one: add(0, 1), ten: add(0, 10), z: n('block:s') }, 'in.a > one.A; one.Result > out.x; in.b > ten.A; ten.Result > out.y; in.on > z.Awake; in.b > z.a; z.x > out.z');
  const p = feeding({ blocks: { p: holds, q: two('q'), s: sleeper }, channels: { on: { name: 'on', kind: 'switch', start: true, of: 'table', write: 'all' } } });
  const q = { ...p, root: { nodes: { ...p.root.nodes, p: n('block:p', { in: { on: { channel: 'on' } } }) }, wires: p.root.wires } };
  assert.equal(openPatch(q, 'root', 'p'), true); assert.equal(openPatch(q, 'block:p', 'z'), false);
  const r = play(q, t => visit([...runs, run(3, 'block:s', 'z', { parent: 1 })], { now: t, channels: { on: t < 30 || t > 50 } }), [0, 20, 40, 60]);
  assert.deepEqual(r.problems, []); assert.deepEqual(r.of('3/sum', 'Result'), [7, 14, 14, 21]); assert.deepEqual(r.of('0/read', 'Result'), [27, 27, 27, 27]);
});

/** A graph of sums, some held back a picture, and the same cut into patches by chance: every node must say the same. */
test('any cut into patches gives the numbers of the page', () => {
  let woven = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const rnd = random(seed), N = 4 + Math.floor(rnd() * 12), ids = Array.from({ length: N }, (_, i) => `n${i}`);
    const held = ids.map(() => rnd() < 0.2), from = ids.map((_, i) => [0, 1].map(() => (held[i] ? Math.floor(rnd() * N) : i ? Math.floor(rnd() * i) : -1)));
    const node = (i: number): GraphNode => (held[i] ? n('framedelay') : add(i + 1)), pins = (i: number) => (held[i] ? ['Input'] : ['B', 'A']).slice(0, held[i] ? 1 : from[i]![0]! >= 0 ? 2 : 0), out = (i: number) => (held[i] ? 'Output' : 'Result');
    const links = ids.flatMap((_, to) => pins(to).map((name, k) => ({ a: from[to]![k]!, to, name })));
    const flat = project(Object.fromEntries(ids.map((id, i) => [id, node(i)])), links.map(l => `n${l.a}.${out(l.a)} > n${l.to}.${l.name}`).join(';'));
    const where = ids.map(() => ['', 'p', 'q'][Math.floor(rnd() * 3)]!), used = ['p', 'q'].filter(g => where.includes(g));
    const blocks = Object.fromEntries(used.map(g => {
      const inside = ids.flatMap((id, i) => (where[i] === g ? [[id, node(i)] as const] : [])), mine = links.filter(l => where[l.to] === g || where[l.a] === g);
      const ins = [...new Set(mine.filter(l => where[l.a] !== g).map(l => `n${l.a}`))], outs = [...new Set(mine.filter(l => where[l.a] === g && where[l.to] !== g).map(l => `n${l.a}`))];
      const w = [...mine.filter(l => where[l.to] === g).map(l => (where[l.a] === g ? `n${l.a}.${out(l.a)} > n${l.to}.${l.name}` : `in.n${l.a} > n${l.to}.${l.name}`)), ...outs.map(a => `${a}.${out(+a.slice(1))} > out.${a}`)];
      return [g, part(g, ins.map(x => pin(x)), outs.map(x => pin(x)), Object.fromEntries(inside), w.join(';'))];
    }));
    const end = (i: number) => (where[i] ? `${where[i]}.n${i}` : `n${i}.${out(i)}`);
    const top = links.filter(l => where[l.a] !== where[l.to] || !where[l.a]).map(l => `${end(l.a)} > ${where[l.to] ? `${where[l.to]}.n${l.a}` : `n${l.to}.${l.name}`}`);
    const cut = project(Object.fromEntries([...ids.flatMap((id, i) => (where[i] ? [] : [[id, node(i)] as const])), ...used.map(g => [g, n(`block:${g}`)] as const)]), [...new Set(top)].join(';'), { blocks });
    const live = used.map((g, k) => run(k + 1, `block:${g}`, g)), times = [0, 20, 40, 60, 80];
    const a = play(flat, visit(), times), b = play(cut, visit(live), times);
    const stuck = (r: typeof a) => r.problems.some(x => /wait for each other/.test(x.text));
    assert.equal(stuck(b), stuck(a), `seed ${seed}`);
    if (stuck(a)) continue;
    const loose = used.length === 2 && links.some(l => where[l.a] === 'p' && where[l.to] === 'q') && links.some(l => where[l.a] === 'q' && where[l.to] === 'p');
    woven += loose ? 1 : 0;
    ids.forEach((id, i) => { const key = `${where[i] ? used.indexOf(where[i]!) + 1 : 0}/${id}`; assert.deepEqual(b.of(key, out(i)), a.of(`0/${id}`, out(i)), `seed ${seed} ${id} ${where[i]}`); });
  }
  assert.ok(woven > 30, `${woven} of them have patches that feed each other`);
});
