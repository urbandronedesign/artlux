import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playFrame, shownPage, startPlay, testFeet, TEST_TABLE } from '@artlux/ix-play';
import type { Project } from '@artlux/ix-contracts';
import { thingsOf } from '../src/layout.ts';
import { forDrawing, previewOf } from '../src/preview.ts';
import { withNodes } from './help.ts';

/** The table itself: the puck lies there for half a second. Written apart from `previewOf`, so that both would have to be wrong. */
function onTable(p: Project) {
  let { play, out } = startPlay(p, 0, { table: TEST_TABLE });
  for (let t = 16; t <= 500; t += 16) ({ play, out } = playFrame(play, { t, touch: testFeet(1, 830, 465), hands: [] }));
  const run = Object.values(out.visit.runs).find(r => r.part === 'puck:menu' && r.puck === 1)!;
  return { page: shownPage(p, out.visit, out.values, run), of: (id: string) => out.values[`${run.id}/${id}`] };
}
const all = () => {
  const p = withNodes({
    round: { use: 'gauge', in: { Value: { value: 0.6 } } }, badges: { use: 'badges', in: { Done: { value: 3 } }, set: { Items: 'A\nB\nC\nD' } }, pad: { use: 'xy-pad', set: { Channel: 'spot' } }, sw: { use: 'toggle', name: 'Lamp', set: { Channel: 'lamp' } },
    left: { use: 'countdown', in: { Done: { value: 0.25 } }, set: { Seconds: 60 } }, menu: { use: 'radial-menu', set: { Items: 'One\nTwo', Channel: 'which' } }, arc: { use: 'arc-slider', set: { Channel: 'hour' } }, light: { use: 'gauge', name: 'Daylight' }, dial: { use: 'dial', set: { Channel: 'hour' } }, steps: { use: 'step-ring', set: { Channel: 'hour', Steps: 5 } }, cards: { use: 'carousel', set: { Items: 'One\nTwo\nThree', Channel: 'which' } },
  });
  const of = { of: 'table', write: 'all' } as const;
  Object.assign(p.channels, { spot: { name: 'spot', kind: 'point', start: { x: 0.7, y: 0.2 }, ...of }, lamp: { name: 'lamp', kind: 'switch', start: true, ...of }, which: { name: 'which', kind: 'text', start: 'Two', ...of }, hour: { name: 'hour', kind: 'number', start: 9, min: 0, max: 24, ...of } });
  const g = p.pucks.menu!.graph;
  g.nodes.sun = { use: 'artlux/hour-to-value@1', at: [0, 0], in: { Hour: { channel: 'hour' } } };
  g.wires.push({ from: ['sun', 'Value'], to: ['light', 'Value'] });
  return p;
};

test('the designer shows the values of the table, not only its places', () => {
  const p = all(), table = onTable(p), here = previewOf(p, 'menu', table.page!), g = p.pucks.menu!.graph, a = thingsOf(p, g, table.page!, forDrawing(here)), b = thingsOf(p, g, table.page!, table.of);
  assert.ok(a.length >= 11);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  for (const t of a) assert.deepEqual(here[t.node], table.of(t.node), t.node);
  // And these are the right ones: two empty sides would be equal too.
  assert.deepEqual([here.round!.Value, here.badges!.Done, here.pad!.X, here.pad!.Y, here.sw!.On, here.left!.Done, here.menu!.Chosen, here.cards!.Chosen, here.arc!.Value, here.dial!.Value], [0.6, 3, 0.7, 0.2, true, 0.25, 'Two', 'Two', 9, 9]);
  assert.ok((here.light!.Value as number) > 0.3, `daylight at nine: ${here.light!.Value}`);
});
test('also for a puck UI that is not on the table yet, for one of puck 2, and for a page that is not the first', () => {
  const p = all(), g = p.pucks.menu!.graph;
  for (const n of Object.values(p.root.nodes)) if (n.use === 'puck:menu') n.puck = 2;
  assert.equal(previewOf(p, 'menu', 'Menu').round!.Value, 0.6);
  for (const [id, n] of Object.entries(p.root.nodes)) if (n.use === 'puck:menu') { delete p.root.nodes[id]; p.root.wires = p.root.wires.filter(w => w.from[0] !== id && w.to[0] !== id); }
  assert.equal(previewOf(p, 'menu', 'Menu').pad!.X, 0.7);
  g.nodes.round!.set = { 'On Page': 'Nowhere' };
  assert.equal(previewOf(p, 'menu', 'Nowhere').round!.Value, 0.6);
  assert.deepEqual(previewOf(p, 'none', 'Menu'), {});
});
test('what the logic hides can still be placed', () => {
  assert.equal(forDrawing({ x: { Show: false, Text: 'a' } })('x')!.Show, undefined);
 });
