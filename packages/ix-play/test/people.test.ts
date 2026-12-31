// People on a floor: order, numbers, events, a sensor that is silent, a restart. Where they are is made up here; how a sensor sees them is in ix-puck/test/floor.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PeopleFacts, PersonPose, Project, Value } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { playFrame, restorePlay, savePlay, startPlay } from '../src/index.ts';

type Who = [id: number, x: number, y: number];
const facts = (l: Who[], heard = true): PeopleFacts => ({ Floor: { width: 6.4, height: 3.6, heard, people: l.map(([id, x, y]): PersonPose => ({ id, x, y, speed: 1, direction: 90 })) } });
function piece(set: Record<string, Value> = {}) {
  const base = autumn(), node = (more = {}) => ({ use: 'artlux/people@1', set: { ...set, ...more }, at: [0, 0] as [number, number] }), p: Project = { ...base, root: { ...base.root, nodes: { ...base.root.nodes, who: node(), other: node({ Most: 100 }) } } };
  let t = 0, { play, out } = startPlay(p, 0), said: string[] = [];
  const go = (people?: PeopleFacts, hands: Parameters<typeof playFrame>[1]['hands'] = []) => { t += 100; ({ play, out } = playFrame(play, { t, touch: [], hands, ...(people && { people }) })); said.push(...out.fired.filter(f => f.node === 'who').map(f => f.pin)); return out.values['0/who']!; };
  return { go, p, get out() { return out; }, get t() { return t; }, take() { const l = said; said = []; return l; }, problem: () => out.problems.find(x => x.node === 'who')?.text, save: () => JSON.parse(JSON.stringify(savePlay(play))), restore(save: ReturnType<typeof savePlay>) { const r = restorePlay(p, save); assert.ok(r.ok, r.ok ? '' : r.reason); play = r.play; } };
}

test('who came first is first; a number stays, and is never used again', () => {
  const p = piece(); assert.deepEqual(p.go(facts([[70, 0, 0], [40, 1, 0]])).Ids, [1, 2]); assert.deepEqual(p.take(), [], 'who is there at the start did not come');
  assert.deepEqual(p.go(facts([[40, 1, 0], [90, 2, 0], [70, 0, 0]])).Ids, [1, 2, 3], 'whatever the order that the sensor says'); assert.deepEqual(p.take(), ['Entered']);
  const v = p.go(facts([[40, 1, 0], [90, 2, 0]])); assert.deepEqual([v.Ids, v.Count], [[2, 3], 2]); assert.deepEqual(p.take(), ['Left']);
  assert.deepEqual(p.go(facts([[40, 1, 0], [90, 2, 0], [70, 0, 0]])).Ids, [2, 3, 4], 'one who comes back is new'); for (const k of ['Points', 'Speed', 'Direction', 'Duration'] as const) assert.equal((p.out.values['0/who']![k] as unknown[]).length, 3, k);
  assert.deepEqual(p.out.values['0/other']!.Ids, [2, 3, 4], 'the same for each node'); assert.deepEqual(p.out.people!.Floor!.people.map(x => x.id), [2, 3, 4]);
});
test('places: the picture from its middle, 1000 high; or mm on the floor', () => {
  const p = piece(), v = p.go(facts([[1, 1.8, -1.8]])); assert.deepEqual(v.Points, [{ x: 500, y: -500 }]); assert.deepEqual(piece({ Units: 'Millimetres' }).go(facts([[1, 1.8, -1.8]])).Points, [{ x: 1800, y: -1800 }]);
});
test('0, 1, 30 and 100 people; the first ones stay when there are more than Most', () => {
  for (const n of [0, 1, 30, 100]) { const p = piece({ Most: 100 }), v = p.go(facts(Array.from({ length: n }, (_, k) => [k + 1, k / 100, 0]))); assert.equal(v.Count, n); assert.equal((v.Points as unknown[]).length, n); assert.equal(p.problem(), undefined); }
  const p = piece({ Most: 2 }); p.go(facts([])); assert.deepEqual(p.go(facts([[1, 0, 0], [2, 0, 0], [3, 0, 0]])).Ids, [1, 2]); assert.deepEqual(p.take(), ['Entered', 'Entered']); assert.match(p.problem()!, /3 people are there, it shows the first 2/);
  assert.deepEqual(p.go(facts([[2, 0, 0], [3, 0, 0]])).Ids, [2, 3], 'the next one moves up'); assert.deepEqual(p.take(), ['Entered', 'Left']);
});
test('a sensor that is silent: nobody, Left for each, and a word for the author. Without a sensor: where to find people', () => {
  const p = piece(); p.go(); assert.equal(p.problem(), undefined, 'a piece that is only tried'); assert.match((p.go({}), p.problem()!), /page Controls, People/); p.go(facts([[1, 0, 0], [2, 0, 0]])); assert.equal(p.out.values['0/who']!.Running, true); p.take();
  const v = p.go(facts([[1, 0, 0], [2, 0, 0]], false)); assert.deepEqual([v.Count, v.Points, v.Ids, v.Running], [0, [], [], false]); assert.deepEqual(p.take(), ['Left', 'Left']); assert.match(p.problem()!, /silent/);
  assert.deepEqual(p.go(facts([[1, 0, 0]])).Ids, [3], 'whoever is there again has a new number');
});
test('a new visit begins at 1, also with people who stand there; Duration counts from there', () => {
  const p = piece(); p.go(facts([[5, 0, 0]])); p.go(facts([[6, 0, 0]])); assert.deepEqual(p.out.values['0/who']!.Ids, [2]); p.take();
  p.go(facts([[6, 0, 0]]), [{ t: p.t + 100, kind: 'newVisit' }]); const v = p.go(facts([[6, 0, 0]])); assert.deepEqual([v.Ids, v.Duration], [[1], [0]]); assert.deepEqual(p.take(), []); assert.deepEqual(p.go(facts([[6, 0, 0]])).Duration, [0.1]);
});
test('after a restart: no Left, no Entered at once, and no number twice; an old save opens', () => {
  const p = piece(); p.go(facts([[5, 0, 0], [6, 1, 0]])); const save = p.save(); assert.equal(save.people, 3); p.take(); p.restore(save); p.go(facts([[1, 0, 0]])); assert.deepEqual(p.out.values['0/who']!.Ids, [3]); assert.deepEqual(p.take(), []);
  const { people: _, ...old } = save; p.restore(old); p.go(facts([[1, 0, 0]])); assert.deepEqual(p.out.values['0/who']!.Ids, [1]); p.restore({ ...save, people: 'x' as never }); assert.deepEqual(p.go(facts([[1, 0, 0]])).Ids, [1]);
});
test('People.Count, through a Threshold, holds an Idle: the wire that its words tell of', () => {
  const node = (use: string, more = {}) => ({ use: `artlux/${use}@1`, at: [0, 0] as [number, number], ...more }), base = autumn(), p: Project = { ...base, root: { nodes: { ...base.root.nodes, who: node('people'), some: node('threshold'), rest: node('idle', { set: { Seconds: 1 } }) }, wires: [...base.root.wires, { from: ['who', 'Count'], to: ['some', 'Value'] }, { from: ['some', 'Above'], to: ['rest', 'Somebody'] }] } };
  let { play } = startPlay(p, 0), t = 0; const said: string[] = [];
  const go = (ms: number, l: Who[]) => { for (let i = 0; i < ms / 100; i++) { t += 100; const r = playFrame(play, { t, touch: [], hands: [], people: facts(l) }); play = r.play; said.push(...r.out.fired.filter(f => f.node === 'rest').map(f => f.pin)); } return said.splice(0); };
  assert.deepEqual(go(3000, [[1, 0, 0]]), [], 'somebody stands there'); assert.deepEqual(go(2000, []), ['Goes Idle']); assert.deepEqual(go(500, [[2, 1, 0]]), ['Goes Active']);
});
