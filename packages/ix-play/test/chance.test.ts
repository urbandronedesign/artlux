// Chance: another one at each start, the same one within a start, and one that a test or a preview can choose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCsv } from '@artlux/ix-contracts';
import type { NodeDef, PlaySave, Project, Value } from '@artlux/ix-contracts';
import { registry } from '@artlux/ix-graph';
import { playFrame, restorePlay, savePlay, startPlay } from '../src/index.ts';

const what = { use: 'test/dice@1', name: 'Dice', category: 'Test', about: '', tags: [], in: [], out: [{ name: 'Value', kind: 'number' as const }] };
const dice: NodeDef = { ...what, create: ctx => ({ v: ctx.random() }), update: (_, __, m) => ({ out: { Value: (m as { v: number }).v } }) };
const each: NodeDef = { ...what, update: ctx => ({ out: { Value: ctx.random() } }) };
const reg = { ...registry, 'test/dice@1': dice, 'test/each@1': each };
const p: Project = { format: 1, name: 'P', root: { nodes: { a: { use: 'test/dice@1', at: [0, 0] }, b: { use: 'test/dice@1', at: [0, 0] }, c: { use: 'test/each@1', at: [0, 0] } }, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } };
const all = (o: { values: Record<string, Record<string, Value>> }) => ['0/a', '0/b', '0/c'].map(k => o.values[k]!.Value as number);
const begin = (chance?: number) => startPlay(p, 0, { registry: reg, ...(chance !== undefined && { chance }) });
const go = (play: ReturnType<typeof begin>['play'], t: number, hands: never[] | [{ t: number; kind: 'newVisit' }] = []) => playFrame(play, { t, touch: [], hands });

/** Written down from the version before there was a number. */
const OLD = [399836, 383671, 866475];

test('two starts with other numbers have another chance; the same number gives the same one', () => {
  assert.notDeepEqual(all(begin(1).out), all(begin(2).out)); assert.deepEqual(all(begin(7).out), all(begin(7).out));
  const [a, b] = all(begin(7).out); assert.notEqual(a, b, 'two nodes');
  const many = new Set(Array.from({ length: 200 }, (_, i) => all(begin(i).out)[0])); assert.equal(many.size, 200);
  let sum = 0; for (let i = 0; i < 2000; i++) sum += all(begin(i).out)[0]!; assert.ok(Math.abs(sum / 2000 - 0.5) < 0.03, `${sum / 2000}`);
});
test('without a number it is what it always was: a preview and a test repeat', () => {
  assert.deepEqual(all(begin().out), all(begin().out));
  assert.ok(!('chance' in begin().play.visit), 'an old save and a new one look the same');
  assert.deepEqual(all(begin().out).map(x => Math.round(x * 1e6)), OLD);
});
test('within one visit it stays; a new visit has another one, and so has the same visit of another start', () => {
  let a = begin(5); const first = all(a.out); a = go(a.play, 16); assert.deepEqual(all(a.out).slice(0, 2), first.slice(0, 2)); assert.notEqual(all(a.out)[2], first[2]);
  a = go(a.play, 32, [{ t: 32, kind: 'newVisit' }]); a = go(a.play, 48); const second = all(a.out); assert.notEqual(second[0], first[0]);
  let b = begin(6); b = go(b.play, 32, [{ t: 32, kind: 'newVisit' }]); b = go(b.play, 48); assert.notEqual(all(b.out)[0], second[0]);
});
test('a save goes on with its own number; an old save without one opens, and goes on as before', () => {
  for (const c of [undefined, 9]) {
    const a = go(begin(c).play, 16), save = JSON.parse(JSON.stringify(savePlay(a.play))) as PlaySave, r = restorePlay(p, save, { registry: reg, chance: 1234 });
    assert.ok(r.ok); assert.equal(r.play.visit.chance, c); assert.deepEqual(all(go(r.play, 32).out), all(go(a.play, 32).out));
  }
});
test('a damaged visit keeps its number, and a number that is none is left out', () => {
  const a = begin(9), broken = { ...a.play, visit: { ...a.play.visit, machines: null as never } }; assert.equal(go(broken, 16).play.visit.chance, 9);
  assert.ok(!('chance' in begin(NaN).play.visit)); assert.notDeepEqual(all(begin(0).out), all(begin().out));
});
test('the sheets of the project reach the nodes, at the start and later', () => {
  const what = (k: number) => ({ 'assets/a.csv': readCsv(new TextEncoder().encode(`A\n${k}\n`), 'a.csv') }), q: Project = { ...p, root: { nodes: { t: { use: 'artlux/table-file@1', at: [0, 0], set: { File: 'assets/A.csv', Columns: 'A: number', Give: 'One row' } } }, wires: [] } };
  const one = startPlay(q, 0, { tables: what(1) }); assert.equal(one.out.values['0/t']!.A, 1); const two = playFrame(one.play, { t: 16, touch: [], hands: [], tables: what(2) }); assert.equal(two.out.values['0/t']!.A, 2);
  assert.deepEqual(playFrame(two.play, { t: 32, touch: [], hands: [] }).out.problems, [], 'not read yet: nothing is said');
});
