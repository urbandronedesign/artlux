import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playFrame, shownPage, startPlay, testFeet, TEST_TABLE } from '@artlux/ix-play';
import type { Project } from '@artlux/ix-contracts';
import { thingsOf } from '../src/layout.ts';
import { forDrawing, previewOf } from '../src/preview.ts';
import { createShown } from '../src/shown.ts';
import { pageAngle, pageGlass } from '../src/layout.ts';
import { autumn } from '@artlux/ix-contracts/fixtures';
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
test('the glass under a page: what is written, or what arrives in the running piece, inside its limits', () => {
  const p = withNodes({ a: { use: 'button', name: 'One' } }), g = p.pucks.menu!.graph, page = Object.values(g.nodes).find(n => n.use === 'artlux/puck-page@1')!; assert.equal(pageGlass(g), 0);
  page.in = { ...page.in, Glass: { value: 128 } }; assert.deepEqual([pageGlass(g), pageGlass(g, 90), pageGlass(g, -3), pageGlass(g, 9999)], [128, 90, 0, 400]);
  let { play, out } = startPlay(p, 0, { table: TEST_TABLE }); for (let t = 16; t <= 500; t += 16) ({ play, out } = playFrame(play, { t, touch: testFeet(1, 830, 465), hands: [] }));
  assert.equal(createShown()(p, out, { w: 1660, h: 930 })[0]!.glass, 128);
});
test('what the logic hides can still be placed', () => {
  assert.equal(forDrawing({ x: { Show: false, Text: 'a' } })('x')!.Show, undefined);
 });
test('a button whose words come over a wire, and there are none: not drawn; the designer still shows where it stands', () => {
  const all = withNodes({ a: { use: 'button', name: 'One' }, b: { use: 'button', name: 'Two' }, c: { use: 'button', name: 'Three' } }), m = all.pucks.menu!;
  m.inputs = [...m.inputs, { name: 'Word', kind: 'text' }]; m.graph.nodes.in ??= { use: 'in', at: [0, 0] }; m.graph.wires.push({ from: ['in', 'Word'], to: ['b', 'Text'] });
  const says = (text: string) => { const p = structuredClone(all); Object.values(p.root.nodes).find(n => n.use === 'puck:menu')!.in = { Word: { value: text } }; return p; };
  const drawn = (text: string) => {
    const p = says(text);
    let { play, out } = startPlay(p, 0, { table: TEST_TABLE }); for (let t = 16; t <= 500; t += 16) ({ play, out } = playFrame(play, { t, touch: testFeet(1, 830, 465), hands: [] }));
    return createShown()(p, out, { w: 1660, h: 930 }).flatMap(s => s.things.map(t => t.text)).sort();
  };
  assert.deepEqual([drawn('Deux'), drawn('')], [['Deux', 'One', 'Three'], ['One', 'Three']]);
  const p = says(''), here = previewOf(p, 'menu', 'Menu'); assert.equal(here.b!.Show, false); assert.ok(thingsOf(p, m.graph, 'Menu', forDrawing(here)).some(t => t.node === 'b' && !t.hidden));
});

test('Faces: the nearest side, also when the puck comes back elsewhere while its page waits; and never from the north', () => {
  const T = { w: 1660, h: 930 }, upright = (faces: string, places: [number, number][], gap = 0, where?: ('bottom' | 'left' | 'right' | 'top')[]) => {
    const p = structuredClone(autumn()); p.pucks.menu!.graph.nodes.page!.set = { Faces: faces }; const shown = createShown(), out_: number[] = []; let t = 0, { play, out } = startPlay(p, 0, { table: TEST_TABLE });
    const run = (ms: number, touch: ReturnType<typeof testFeet>) => { for (const end = t + ms; t < end;) { t += 16; ({ play, out } = playFrame(play, { t, touch, hands: [] })); shown(p, out, T, where); } };
    for (const [x, y] of places) { run(500, testFeet(1, x, y)); const s = shown(p, out, T, where)[0]!; out_.push(pageAngle(s.faces, out.pucks[0]!, s.side)); if (gap) run(gap, []); }
    return out_;
  };
  const south: [number, number] = [830, 800], west: [number, number] = [150, 465], east: [number, number] = [1510, 465], north: [number, number] = [830, 100], corner: [number, number] = [400, 60];
  for (const gap of [300, 1200, 2800]) {
    assert.deepEqual(upright('Nearest side', [south, west, east, north], gap), [0, 90, 270, 180], `${gap}`);
    assert.deepEqual(upright('Nearest side, not north', [south, west, east, north, corner], gap), [0, 90, 270, 0, 90], `${gap}`);
  }
  for (const gap of [400, 900, 1200]) assert.deepEqual(upright('Nearest side', [[300, 750], [100, 400]], gap), [0, 90], `near, ${gap}`);
  assert.deepEqual(upright('Nearest side', [[300, 750], [100, 400]]), [0, 0], 'slid there: it stays');
  assert.deepEqual(upright('Nearest side, not north', [north, west], 1200, ['top']), [0, 0], 'only there stands somebody: the south');
});
