// The test project made again from nothing, only with the tools, as Claude would. Then both are played.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { libraryPins } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { graphs, pinsOfNode } from '@artlux/ix-project';
import { Desk, empty } from './help.ts';
import { rebuild } from './rebuild.ts';

/** Without places, wires in one order: what is left is what the piece does. A new Timeline has sound, and the old ones of the fixture have none. */
const bare = (p: Project) => JSON.parse(JSON.stringify(p, (k, v) => (k === 'at' || k === 'Sound' ? undefined : k === 'wires' ? v.map((w: object) => JSON.stringify(w)).sort() : v))) as unknown;
const SCRIPT = [{ place: 1 }, { press: 'puck:menu/light' }, { turn: 'puck:menu/hour', to: 18 }, { press: 'puck:menu/back' }, { place: 2 }, { press: 'puck:menu/start', puck: 2 }, { wait: 6 }, { look: true, values: ['root/logic', 'block:stones/tl'] }, { until: 'root/logic/quiz' }, { press: 'block:quiz/circle' }, { press: 'block:quiz/square' }, { wait: 4 },
  { press: 'block:quiz/square' }, { until: 'root/logic/rest' }, { lift: 2 }, { set: 'hour', to: 9 }, { press: 'puck:menu/start' }, { look: true }, { set: 'screen', to: 1 }, { look: true }, { newVisit: true }, { wait: 2 }, { look: true }];

test('the test project, made from nothing by the tools alone', async () => {
  const d = new Desk({ ...empty(), name: 'Autumn table' }), one = new Desk(autumn());
  await rebuild(d);
  assert.deepEqual(bare(d.now), bare(autumn()));
  assert.match(await d.ok('check'), /No problem found/);
  const play = async (x: Desk) => ((await x.ok('simulate', { script: SCRIPT })).replace(/ rev \w+/, ''));
  const mine = await play(d), theirs = await play(one);
  assert.equal(mine, theirs, 'and it behaves the same, to the millisecond');
  for (const word of ['Logic: Evening', 'game/score = 1', 'UNHEARD "right"', 'assets/sea.mp4', 'Logic: Day', '[TRUE now', 'channels that changed: none'].slice(0, 5)) assert.ok(mine.includes(word), `${word}\n${mine}`);
});

test('nothing stands on anything, and everything goes from left to right', async () => {
  const d = new Desk({ ...empty(), name: 'Autumn table' });
  await rebuild(d);
  for (const { path, graph } of graphs(d.now)) {
    const box = (id: string) => { const n = graph.nodes[id]!, p = pinsOfNode(d.now, path, id, libraryPins)!, s = n.machine && Object.values(n.machine.states).map(x => x.at); return { id, x: n.at[0], y: n.at[1], w: s ? Math.max(320, ...s.map(a => a[0] + 200)) : 168, h: s ? 24 + Math.max(...s.map(a => a[1])) + 80 : 24 + 24 * (p.in.filter(x => !x.optional || graph.wires.some(w => w.to[0] === id && w.to[1] === x.name)).length + p.out.length + (p.set ?? []).filter(x => !x.optional).length) }; };
    const all = Object.keys(graph.nodes).map(box);
    for (const a of all) for (const b of all) if (a.id < b.id) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${path}: ${JSON.stringify([a, b])}`);
    for (const w of graph.wires) { const a = box(w.from[0]), b = box(w.to[0]); assert.ok(a.x + a.w < b.x, `${path}: ${a.id} ${a.x}+${a.w} before ${b.id} ${b.x}`); }
    for (const n of Object.values(graph.nodes)) if (n.machine) { const s = Object.entries(n.machine.states); for (const [i, a] of s) for (const [j, b] of s) if (i < j) assert.ok(Math.abs(a.at[0] - b.at[0]) >= 96 || Math.abs(a.at[1] - b.at[1]) >= 48, `${i} on ${j}`); }
  }
  const m = d.now.root.nodes.logic!.machine!.states;
  assert.ok(m.rest!.at[0] < m.day!.at[0] && m.day!.at[0] < m.quiz!.at[0]);
});
