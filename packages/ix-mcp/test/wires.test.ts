// What a small model writes most often instead of a wire: the refusal shows the wire itself, with the names it was given, and that wire is then taken.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Desk, empty } from './help.ts';

const node = (id: string, use: string, more: object = {}) => ({ do: 'addNode', id, use: `artlux/${use}@1`, ...more }), wire = (from: string, to: string) => ({ do: 'connect', from, to });
const shownIn = (t: string) => [...t.matchAll(/\{"do":"connect"[^}]*\}/g)].map(m => JSON.parse(m[0]) as { do: string; from: string; to: string });

test('shapes written into Entities: the refusal has a wire for each of them, for every edit of the list, and those are right', async () => {
  const d = new Desk(empty()); await d.edit([node('stem', 'cylinder'), node('head', 'sphere', { name: 'Red head' })]);
  const list = [node('one', 'group-3d', { in: { Entities: ['stem', 'Red head'] } }), node('two', 'group-3d', { in: { Entities: ['stem', 'late'] } }), node('late', 'box')], t = await d.noEdit(list);
  assert.match(t, /Edit 1 of 3 \(addNode\): "Entities" of "one" needs an entity|needs an entity/); assert.doesNotMatch(t, /lfo|needs a entity/); assert.match(t, /Leave "?Entities"? out of "in"/);
  assert.deepEqual(shownIn(t).map(w => `${w.from} > ${w.to}`), ['stem.Entity > one.Entities', 'head.Entity > one.Entities', 'stem.Entity > two.Entities', 'late.Entity > two.Entities'], t);
  await d.edit([node('one', 'group-3d'), node('two', 'group-3d'), node('late', 'box'), ...shownIn(t)]); assert.equal(d.now.root.wires.length, 4);
});
test('the same for one name alone, for points, and for setInput; a name that is not there is said', async () => {
  const d = new Desk(empty()); await d.edit([node('gr', 'plane'), node('sp', 'scatter'), node('cp', 'copy-to-points')]);
  assert.deepEqual(shownIn(await d.noEdit([node('s2', 'scatter', { in: { Entities: ['gr'] } })])), [wire('gr.Entity', 's2.Entities')]);
  assert.deepEqual(shownIn(await d.noEdit([{ do: 'setInput', id: 'cp', name: 'Points', input: { value: ['sp'] } }])), [wire('sp.Points', 'cp.Points')]);
  const t = await d.noEdit([{ do: 'setInput', id: 'cp', name: 'Entities', input: { value: ['gr', 'zebra'] } }]); assert.deepEqual(shownIn(t), [wire('gr.Entity', 'cp.Entities')]); assert.match(t, /there is no node "zebra"/);
  assert.match(await d.noEdit([{ do: 'setInput', id: 'cp', name: 'Entities', input: { value: ['zebra'] } }]), /<node>\.Entity/);
  // Nothing to do with wires: the old help stays.
  assert.match(await d.noEdit([node('b', 'box', { in: { 'Size X': 'wide' } })]), /Example: /);
});
test('"node.Pin" is a place too: only that value comes, and an input is told from an output', async () => {
  const d = new Desk(empty()); await d.edit([node('gr', 'plane'), node('sp', 'scatter', { in: { Count: 20 } }), wire('gr.Entity', 'sp.Entities')]);
  const t = await d.ok('simulate', { script: [{ wait: 1 }, { look: true, values: ['sp.Found', 'root/sp.Colour'] }] });
  assert.match(t, /^ *sp\.Found: Found = /m); assert.doesNotMatch(/^ *sp\.Found:.*$/m.exec(t)![0], /Points/); assert.match(t, /root\/sp\.Colour \("?Colour"? does not come out of it; this does\): .*Found/);
  assert.match(await d.no('simulate', { script: [{ look: true, values: ['zp.Found'] }] }), /"zp\.Found": there is no graph/);
});
test('an empty table: the wire that is missing, with the nodes that are there', async () => {
  const see = () => ({ png: '', text: '', says: [], problems: [], refused: 'Nothing is wired to the table, so it is empty.' }), d = new Desk(empty(), { see } as never);
  await d.edit([node('top', 'table'), node('ball', 'sphere')]); assert.deepEqual(shownIn(await d.no('see', {})), [wire('ball.Entity', 'top.3D Scene')]);
  await d.edit([node('view', 'renderer-3d'), wire('ball.Entity', 'view.Scene')]); const l = shownIn(await d.no('see', {})); assert.deepEqual(l, [wire('view.Picture', 'top.Background')]);
  await d.edit(l); assert.equal(d.now.root.wires.length, 2);
  // Tried only.
  const none = new Desk(empty(), { see } as never); await none.edit([{ do: 'setOutput', id: 'desk', output: { kind: 'table', name: 'Desk', widthMm: 900, heightMm: 600 } }]); assert.match(await none.no('see', {}), /"do":"addNode","id":"desk","use":"artlux\/table@1"/);
});
