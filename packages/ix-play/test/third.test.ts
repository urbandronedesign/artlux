// A project that knows three pucks: two play, the third one waits until one is lifted. Real feet, the real recognition.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pucksOf } from '@artlux/ix-contracts';
import type { Project, PuckId } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { testFeet, testTable } from '../src/index.ts';
import { feet, runOf, Stage, TABLE, TABLE_OF_THREE } from './help.ts';

/** Puck 3 has its own UI, and a node looks at whether it waits. */
const three = (): Project => { const p = structuredClone(autumn()) as Project; p.pucks.years = { ...structuredClone(p.pucks.menu!), id: 'years', name: 'Years' }; const table = Object.entries(p.root.nodes).find(([, n]) => n.use === 'artlux/table@1')![0]; Object.assign(p.root.nodes, { years: { use: 'puck:years', at: [0, 900], puck: 3 }, third: { use: 'artlux/puck@1', at: [0, 1000], set: { Which: '3' } } }); p.root.wires.push({ from: ['years', 'Puck UI'], to: [table, 'Puck UI'] }); return p; };
const A = feet(1, 300, 300), B = feet(2, 700, 300), C = feet(3, 1100, 600);
const lies = (s: Stage) => s.out.pucks.map(p => p.puck), said = (s: Stage) => { const v = s.out.values['0/third']!; return [v.Here, v.Waiting]; };

test('which pucks a project has: two, and three as soon as something is made for the third', () => {
  assert.deepEqual([pucksOf(autumn()), pucksOf(three())], [[1, 2], [1, 2, 3]]); assert.equal(testTable(autumn()).pucks.length, 2); assert.equal(testTable(autumn()).atOnce, undefined); assert.equal(testTable(three()).atOnce, 2);
  const read = structuredClone(autumn()) as Project; Object.values(read.root.nodes)[0]!.in = { X: { channel: 'hour', puck: 3 } }; assert.deepEqual(pucksOf(read), [1, 2, 3]);
});
test('the third waits without a page and without an event; it plays as soon as one is lifted, and goes back to waiting never', () => {
  const s = new Stage(three(), 0, TABLE_OF_THREE); s.touch = [...A, ...B]; s.wait(500); const first = [runOf(s.play.visit, 'puck:menu', 1)?.id, runOf(s.play.visit, 'puck:menu', 2)?.id]; assert.deepEqual([lies(s), said(s)], [[1, 2], [false, false]]);
  s.touch = [...A, ...B, ...C]; s.wait(1500);
  assert.deepEqual([lies(s), s.out.waiting?.map(p => p.puck), said(s)], [[1, 2], [3], [false, true]]); assert.equal(runOf(s.play.visit, 'puck:years', 3), undefined, 'no page'); assert.deepEqual(s.out.touches, []); assert.ok(!s.play.visit.pucks[3]?.here);
  assert.deepEqual([runOf(s.play.visit, 'puck:menu', 1)?.id, runOf(s.play.visit, 'puck:menu', 2)?.id], first, 'the two never closed');
  s.touch = [...A, ...C]; s.wait(1500); assert.deepEqual([lies(s), s.out.waiting?.length ?? 0, said(s)], [[1, 3], 0, [true, false]]); assert.ok(runOf(s.play.visit, 'puck:years', 3), 'its own page'); assert.equal(runOf(s.play.visit, 'puck:menu', 3), undefined); assert.equal(runOf(s.play.visit, 'puck:menu', 1)?.id, first[0]);
});
test('another PC, or a new start: the two that played play on, whichever lies there', () => {
  for (const [l, waits] of [[[A, C], B], [[B, C], A], [[A, B], C]] as const) {
    const s = new Stage(three(), 0, TABLE_OF_THREE); s.touch = l.flat(); s.wait(500); const before = lies(s); s.touch = [...waits, ...l.flat()]; s.wait(500); assert.deepEqual(lies(s), before);
    const runs = before.map(p => s.play.visit.pucks[p]?.run); s.restore(s.play.project, TABLE_OF_THREE); s.wait(1500);
    assert.deepEqual([lies(s), before.map(p => s.play.visit.pucks[p]?.run)], [before, runs]); assert.equal(s.out.waiting?.length, 1);
  }
});
test('a table that knows two: the feet of a third are three fingers, as ever', () => {
  const s = new Stage(autumn(), 0, TABLE); s.touch = [...A, ...C]; s.wait(600); assert.deepEqual(lies(s), [1]); assert.equal('waiting' in s.out, false);
});
test('the feet for tests are found by the table for tests', () => {
  for (const p of [1, 2, 3] as PuckId[]) { const s = new Stage(three(), 0, testTable(three())); s.touch = testFeet(p, 500, 400, 30); s.wait(500); assert.deepEqual(lies(s), [p]); assert.ok(Math.abs(s.out.pucks[0]!.angle - 30) < 1); }
});
