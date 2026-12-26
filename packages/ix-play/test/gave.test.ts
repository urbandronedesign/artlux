// What the code of a scene gives, through a whole visit: `out('Height', 3)` in the page is a hand `gave` here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Hand, Project, ShowFacts, Value } from '@artlux/ix-contracts';
import { changeProject, playFrame, savePlay, startPlay } from '../src/index.ts';
import { json, Stage } from './help.ts';

const Pins = JSON.stringify({ outputs: [{ name: 'H', kind: 'number', value: 1 }, { name: 'T', kind: 'text' }, { name: 'L', kind: 'list' }, { name: 'C', kind: 'colour' }], events: ['Tapped'] });
const three = { use: 'artlux/three@1', at: [0, 0] as [number, number], set: { Pins, Code: 'x' } };
const project = (): Project => ({ format: 1, name: 'P', root: { nodes: { js: three, add: { use: 'artlux/add@1', at: [0, 0] }, b: { use: 'block:b', at: [0, 0] }, au: { use: 'automata', at: [0, 0], machine: { first: 'one', states: { one: { name: 'One', at: [0, 0], play: 'b' }, two: { name: 'Two', at: [0, 0] } }, arrows: [{ id: 'a', from: 'one', to: 'two', when: { word: 'go' } }] } } },
  wires: [{ from: ['js', 'H'], to: ['add', 'A'] }, { from: ['js', 'Tapped'], to: ['au', 'go'] }] }, blocks: { b: { format: 1, id: 'b', name: 'B', inputs: [], outputs: [], graph: { nodes: { js: three }, wires: [] } } }, pucks: {}, channels: {}, room: { format: 1, outputs: {} } });
const give = (s: Stage, values: unknown, run = 0) => s.hands.push({ t: s.t, kind: 'gave', run, node: 'js', values } as Hand), of = (s: Stage, pin = 'H', key = '0/js') => s.out.values[key]?.[pin], said = (s: Stage) => s.out.problems.map(p => p.text).join();

test('it is in the patch one image later, holds, and a restart goes on with the same values', () => {
  const s = new Stage(project()); s.wait(50); assert.equal(of(s), 1);
  give(s, { H: 4 }); s.frame(); assert.equal(of(s), 1); s.frame(); assert.deepEqual([of(s), of(s, 'Result', '0/add')], [4, 4]); s.restore(); s.wait(300); assert.equal(of(s), 4);
  give(s, { H: 9 }); s.frame(); s.restore(); s.frame(); assert.equal(of(s), 9, 'also what was on its way at the save');
  s.hands.push({ t: s.t, kind: 'newVisit' }); s.wait(50); assert.equal(of(s), 1); assert.equal(said(s), '');
});
test('places in a 3D scene: a list of transforms comes through, a broken one does not', () => {
  const s = new Stage(project()), m = Array.from({ length: 16 }, (_, i) => +(i % 5 === 0)), L = [{ kind: 'transform', m }, { kind: 'transform', m: m.map((v, i) => i === 12 ? -40 : v) }]; give(s, { L }); s.wait(40); assert.deepEqual(of(s, 'L'), L as unknown as Value); assert.equal(said(s), '');
  for (const x of [{ kind: 'transform' }, { kind: 'transform', m: m.slice(1) }, { kind: 'transform', m: [...m.slice(1), NaN] }, { kind: 'transform', m, file: 'x' }, { kind: 'transform', m: 'x' }]) { const s = new Stage(project()); give(s, { L: [x] }); s.wait(40); assert.deepEqual(of(s, 'L'), []); assert.match(said(s), /"L" something that is not a list/); }
});
test('a new visit cuts: what was given before it is gone, what came after it counts', () => {
  const s = new Stage(project()); s.wait(50); s.hands.push({ t: s.t + 1, kind: 'gave', run: 0, node: 'js', values: { H: 5 } }, { t: s.t + 2, kind: 'newVisit' }); s.wait(50); assert.equal(of(s), 1);
  s.hands.push({ t: s.t + 1, kind: 'newVisit' }, { t: s.t + 2, kind: 'gave', run: 0, node: 'js', values: { H: 5 } }); s.wait(50); assert.equal(of(s), 5);
});
test('from a run that has ended, also in the same image: dropped, and in the log', () => {
  const s = new Stage(project()); s.wait(50); const run = Object.values(s.play.visit.runs).find(r => r.part === 'block:b')!.id; give(s, { H: 3 }, run); s.wait(40); assert.equal(of(s, 'H', `${run}/js`), 3);
  s.hands.push({ t: s.t, kind: 'press', run: 0, node: 'js', pin: 'Tapped' }); give(s, { H: 4 }, run); s.wait(100); give(s, { H: 5 }, run); give(s, { H: 6 }, 99); s.wait(1500); give(s, { H: 5 }, run); s.wait(50);
  assert.deepEqual(s.log.filter(l => l.kind === 'late').map(l => l.run), [run, 99, run]); assert.equal(s.play.orders.length, 0); assert.ok(!Object.hasOwn(s.out.values, `${run}/js`)); assert.equal(said(s), '');
});
test('nothing it says can spoil the visit', () => {
  const s = new Stage(project()), deep: unknown[] = []; let at = deep; for (let i = 0; i < 5000; i++) { const x: unknown[] = []; at.push(x); at = x; }
  const cycle: unknown[] = []; cycle.push(cycle);
  const bad: unknown[] = [NaN, Infinity, 'x', null, undefined, () => 1, new Date(0), new Map(), 1n, Symbol('x'), { kind: 'film', file: 'C:/x' }];
  for (const H of bad) { give(s, { H }); s.wait(40); assert.equal(of(s), 1, String(H)); assert.match(said(s), /"H" something that is not a number/); }
  for (const L of [deep, cycle, [NaN], [{ kind: 'image', file: 'a' }], Array.from({ length: 100_001 }, () => 1), [undefined], ['y'.repeat(100_001)]]) { give(s, { L }); s.wait(40); assert.deepEqual(of(s, 'L'), []); assert.match(said(s), /"L" something that is not a list, or is too long/); }
  give(s, JSON.parse('{"__proto__":{"H":5},"constructor":1,"H":2}')); give(s, null); give(s, 'x'); give(s, [1, 2]); give(s, { ['n'.repeat(5000)]: 1 }); s.wait(40); assert.equal(of(s), 2); assert.equal(({} as { H?: unknown }).H, undefined);
  give(s, { T: 'y'.repeat(50_000), L: [1, [2, 'a'], { x: 1, y: -0 }, true], C: { r: 1, g: 0, b: 0 } }); s.wait(40); assert.deepEqual(of(s, 'L'), [1, [2, 'a'], { x: 1, y: 0 }, true] as Value); assert.equal((of(s, 'T') as string).length, 50_000);
  give(s, Object.fromEntries(Array.from({ length: 100_000 }, (_, i) => [`n${i}`, i]))); s.wait(40); const save = savePlay(s.play); assert.deepEqual(json(save), save); assert.ok(JSON.stringify(save).length < 200_000, `${JSON.stringify(save).length}`); s.restore(); s.wait(100); assert.equal(of(s), 2);
});
test('what it gives is a copy: the page may change its own list afterwards', () => { const s = new Stage(project()), L = [1, 2]; s.play = s.play; const h = { t: s.t, kind: 'gave', run: 0, node: 'js', values: { L } } as Hand; s.hands.push(h); s.wait(40); assert.deepEqual(of(s, 'L'), [1, 2]); assert.notEqual(of(s, 'L'), L); });
test('for a node that an edit took away: dropped, and in the log once, also when it was on its way', () => {
  const s = new Stage(project()); s.wait(50); give(s, { H: 4 }); s.frame();
  const p = project(), { js: _, ...nodes } = p.root.nodes; s.play = changeProject(s.play, { ...p, root: { nodes, wires: [] } }); s.wait(40);
  give(s, { H: 5 }); s.wait(40); s.hands.push({ t: s.t, kind: 'gave', run: 0, node: 'toString', values: { H: 1 } } as Hand); s.wait(40);
  assert.deepEqual(s.log.filter(l => l.kind === 'late').map(l => [l.run, l.text]), [[0, 'outputs of js: the node is not there any more, so they are ignored'], [0, 'outputs of toString: the node is not there any more, so they are ignored']]);
  assert.equal(s.play.orders.length, 0); assert.equal(said(s), '');
});
test('the clock on the wall goes from the caller to LocalTime, and nowhere else', () => {
  const s = new Stage({ ...project(), root: { nodes: { c: { use: 'artlux/local-time@1', at: [0, 0] } }, wires: [] } }); s.wait(20); assert.equal(of(s, 'Time', '0/c'), '12:00');
  const r = playFrame(s.play, { t: s.t + 16, touch: [], hands: [], clock: { ms: 9.5 * 3_600_000, day: 3 } }); assert.deepEqual([r.out.values['0/c']!.Time, r.out.values['0/c']!.Hours, r.out.values['0/c']!.Day], ['09:30', 9.5, 3]);
  assert.equal(playFrame(r.play, { t: s.t + 32, touch: [], hands: [] }).out.values['0/c']!.Time, '12:00');
});
test('the first image knows the hour too: a Threshold on it does not fire because the piece began', () => {
  const p: Project = { ...project(), root: { nodes: { c: { use: 'artlux/local-time@1', at: [0, 0] }, h: { use: 'artlux/threshold@1', at: [0, 0], in: { Limit: { value: 11 } } } }, wires: [{ from: ['c', 'Hours'], to: ['h', 'Value'] }] } }, clock = { ms: 9 * 3_600_000, day: 3 };
  let r = startPlay(p, 0, { clock }); assert.equal(r.out.values['0/c']!.Hours, 9);
  for (let k = 1; k < 4; k++) { r = playFrame(r.play, { t: k * 16, touch: [], hands: [], clock }); assert.deepEqual(r.out.fired, []); }
});
test('the node Show: it asks the show, tells its time, starts once, and without a show it only says what it would do', () => {
  const p: Project = { ...project(), root: { nodes: { f: { use: 'artlux/touches@1', at: [0, 0] }, s: { use: 'artlux/show@1', at: [0, 0], in: { 'Go To': { value: ' QUIZ ' } } } }, wires: [{ from: ['f', 'Tapped'], to: ['s', 'Go'] }] } };
  const facts = (there: boolean, names = ['Autumn', 'Quiz']): ShowFacts => ({ name: 'Autumn', row: 1, left: 90_500, playing: true, there, names });
  const go = (steps: (ShowFacts | undefined)[], q = p) => {
    let r = startPlay(q, 0, steps[0] ? { show: steps[0] } : {}), fired = 0; const asks: unknown[] = [], said = new Set<string>();
    steps.forEach((show, k) => { r = playFrame(r.play, { t: (k + 1) * 50, touch: k === 1 || k === 2 ? [{ id: 1, x: 300, y: 300 }] : [], hands: [], ...(show && { show }) }); asks.push(...r.out.show ?? []); fired += r.out.fired.filter(f => f.pin === 'Started').length; for (const x of r.out.problems) said.add(x.text); });
    return { asks, fired, said: [...said], v: r.out.values['0/s']! };
  };
  const a = go([facts(false), ...Array<ShowFacts>(6).fill(facts(true))]); assert.deepEqual([a.asks, a.fired, a.said], [[{ do: 'go', to: 'Quiz' }], 1, []]); assert.deepEqual([a.v.Name, a.v.Row, a.v['Time Left'], a.v.Playing], ['Autumn', 1, 90.5, true]);
  assert.equal(go(Array<ShowFacts>(7).fill(facts(true))).fired, 0, 'it was there already');
  const b = go(Array<undefined>(7).fill(undefined)); assert.deepEqual([b.asks, b.fired, b.v.Row], [[], 0, 0]); assert.match(b.said.join(), /no show plays now. In a show, "QUIZ" would come/);
  const c = go(Array<ShowFacts>(7).fill(facts(true, ['Autumn']))); assert.deepEqual(c.asks, []); assert.match(c.said.join(), /the show has no project "QUIZ"/);
});
