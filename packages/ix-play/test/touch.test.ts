// What a hand can touch, the pucks of a simulated table, and the log that leaves nothing out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import type { Hand, Project, PuckId } from '@artlux/ix-contracts';
import { startTable, stepTable } from '@artlux/ix-table';
import { isTrue } from '@artlux/ix-logic';
import { blockButtons, playFrame, startPlay, TEST_TABLE, testFeet, touchable } from '../src/index.ts';
import { runOf } from './help.ts';

function table(p: Project, pucks: PuckId[] = [1]) {
  let { play, out } = startPlay(p, 0, { table: TEST_TABLE }), t = 0;
  const image = (hands: Hand[] = [], fullLog = false) => { t += 1000 / 60; ({ play, out } = playFrame(play, { t, hands, touch: pucks.flatMap(k => testFeet(k, 300 + 500 * k, 400)) }, { fullLog })); return out; };
  for (let i = 0; i < 30; i++) image();
  return { image, lift: () => { pucks = []; for (let i = 0; i < 80; i++) image(); }, press: (part: string, node: string, puck?: PuckId) => { image([{ t, kind: 'press', run: runOf(play.visit, part, puck)!.id, node, pin: 'Pressed' }]); image(); image(); }, get t() { return t; }, can: () => touchable(p, out.visit, out.values).map(({ run: _, ...x }) => x) };
}

test('both test pucks are recognised anywhere, at any angle, one from the other', () => {
  for (const puck of [1, 2] as const) for (let a = -400; a < 400; a += 37) { let state = startTable(TEST_TABLE), seen; for (let i = 0; i < 20; i++) { const r = stepTable(TEST_TABLE, state, { t: i * 16, points: testFeet(puck, 400 + a, 300, a) }); state = r.state; seen = r.pucks; } assert.equal(seen!.length, 1); assert.equal(seen![0]!.puck, puck); assert.ok(Math.abs(seen![0]!.at.x - 400 - a) < 1e-6 && Math.abs(seen![0]!.at.y - 300) < 1e-6); }
});
const start = { node: 'start', name: 'Start', kind: 'button' }, light = { node: 'light', name: 'Light', kind: 'button' }, on = (puck: PuckId, ...l: object[]) => l.map(x => ({ puck, ...x }));
test('each puck shows its page, and only what stands on it can be touched', () => {
  const s = table(autumn(), [1, 2]);
  assert.deepEqual(s.can(), [...on(1, light, start), ...on(2, light, start)]);
  s.press('puck:menu', 'light', 2);
  assert.deepEqual(s.can(), [...on(1, light, start), ...on(2, { node: 'back', name: 'Back', kind: 'button' }, { node: 'hour', name: 'Hour', kind: 'dial', channel: 'hour' })]);
  s.lift(); assert.deepEqual(s.can(), [], 'nobody is here');
});
test('a button says what arrives on its Text, or else its name; so one page serves two languages', () => {
  const p = autumn(), n = p.pucks.menu!.graph.nodes; p.channels.word = { name: 'word', kind: 'text', start: 'Départ', of: 'table', write: 'all' }; n.start!.in = { Text: { channel: 'word' } }; n.light!.in = { Text: { value: '' } };
  assert.deepEqual(table(p).can(), on(1, light, { ...start, name: 'Départ' }));
});
test('a button whose words come over a wire, and there are none: nobody can touch it', () => {
  const p = autumn(), m = p.pucks.menu!; m.inputs = [...m.inputs, { name: 'Word', kind: 'text' }]; m.graph.nodes.in ??= { use: 'in', at: [0, 0] }; m.graph.wires.push({ from: ['in', 'Word'], to: ['start', 'Text'] });
  const says = (text: string) => { const q = structuredClone(p); Object.values(q.root.nodes).find(n => n.use === 'puck:menu')!.in = { Word: { value: text } }; return table(q).can(); };
  assert.deepEqual([says('Départ'), says('')], [on(1, light, { ...start, name: 'Départ' }), on(1, light)]);
});
test('groups inside each other: the outermost of nine hides what is in it, as on the page', () => {
  for (const [deep, seen] of [[1, false], [9, false]] as const) {
    const p = autumn(), n = p.pucks.menu!.graph.nodes; n.start!.set = { ...n.start!.set, In: 'g1' };
    for (let i = 1; i <= deep; i++) n[`g${i}`] = { use: 'artlux/group@1', at: [0, 0], ...(i < deep ? { set: { In: `g${i + 1}` } } : { in: { Show: { value: false } } }) };
    assert.equal(table(p).can().some(x => x.node === 'start'), seen, `${deep}`);
  }
});
test('nothing in On Page, absent or empty: on every page. The name is never the id', () => {
  const p = autumn(), n = p.pucks.menu!.graph.nodes; delete n.start!.set; n.light!.set = { 'On Page': '' }; delete n.light!.name; n.hour!.set = {}; delete n.hour!.name;
  const s = table(p), every = [{ node: 'hour', name: 'Dial', kind: 'dial' }, { ...light, name: 'Button' }, start];
  assert.deepEqual(s.can(), on(1, ...every)); s.press('puck:menu', 'light'); assert.deepEqual(s.can(), on(1, { node: 'back', name: 'Back', kind: 'button' }, ...every));
  const q = autumn(), g = q.pucks.menu!.graph; delete g.nodes.start!.set; g.wires = g.wires.filter(w => w.to[0] !== 'page'); assert.deepEqual(table(q).can(), on(1, start), 'also when the page has no name');
});
test('no PuckPage, nothing shows; what stands in a block is not on a page', () => {
  const p = autumn(), g = p.pucks.menu!.graph; delete g.nodes.page; delete g.nodes.start!.set; g.wires = g.wires.filter(w => w.from[0] !== 'page' && w.to[0] !== 'page');
  assert.deepEqual(table(p).can(), []);
  const q = autumn(); q.root.nodes.logic!.machine!.first = 'quiz'; assert.deepEqual(table(q, []).can(), []);
});

test('the full log: every line of the image, and what still waited, once', () => {
  const s = table(autumn()), turn = (value: number, full: boolean) => s.image([{ t: s.t, kind: 'turn', channel: 'hour', value, puck: 1 }], full).log.map(l => l.text.replace(/ \(.*/, '')), lock = (full: boolean) => s.image([{ t: s.t, kind: 'turn', channel: 'score', value: 5, puck: 1 }], full).log.map(l => l.kind);
  assert.deepEqual(turn(1, false), ['light/hour = 1']); assert.deepEqual(turn(2, false), []);
  assert.deepEqual(turn(3, true), ['light/hour = 2', 'light/hour = 3'], 'the one that waited comes first'); assert.deepEqual(turn(4, true), ['light/hour = 4']);
  for (let i = 0; i < 80; i++) assert.deepEqual(s.image().log, [], 'and it is not said again');
  assert.deepEqual(lock(false), ['refused']); assert.deepEqual(lock(false), []); assert.deepEqual(lock(true), ['refused']);
});
test('the truth of a condition is the one the arrows use', () => {
  const p = autumn(); p.channels.film = { name: 'puck/film', kind: 'number', start: 0, of: 'puck', write: 'all' }; p.channels.col = { name: 'c', kind: 'colour', start: { r: 1, g: 0, b: 0 }, of: 'table', write: 'all' };
  const { play } = startPlay(p, 0), is = (c: object) => isTrue(p, play.visit, c as never, 0);
  assert.equal(is({ any: [] }), true); assert.equal(is({ all: [] }), true); assert.equal(is({ all: [{ channel: 'hour', op: 'above', value: 17 }] }), false);
  assert.equal(is({ all: [{ channel: 'col', op: 'is', value: { b: 0, g: 0, r: 1 } }] }), true); assert.equal(is({ all: [{ channel: 'film', op: 'not', value: 5, who: 'every' }] }), false); assert.equal(is({ all: [{ channel: 'gone', op: 'not', value: 5 }] }), false);
});

/** The autumn table with a second puck UI, of other words. `puck`: whose the first one is; the second is for puck 2. */
function two(puck?: PuckId, wired = true): Project {
  const p = autumn(), other = structuredClone(p.pucks.menu!); other.id = 'other'; other.graph.nodes.start!.name = 'Go'; p.pucks.other = other;
  if (puck) p.root.nodes.puck!.puck = puck;
  p.root.nodes.p2 = { use: 'puck:other', at: [208, -100], puck: 2 }; p.root.wires.push({ from: ['p2', 'Start'], to: ['logic', 'start'] }, ...(wired ? [{ from: ['p2', 'Puck UI'], to: ['table', 'Puck UI'] } as const].map(w => ({ from: [...w.from] as [string, string], to: [...w.to] as [string, string] })) : []));
  return p;
}
test('two pucks with different pages: both drawn, both wires arrive at the Table, the buttons of both work', () => {
  for (const puck of [1, undefined] as const) for (const pressed of [1, 2] as const) {
    const s = table(two(puck), [1, 2]); assert.deepEqual(s.can(), [...on(1, light, start), ...on(2, light, { ...start, name: 'Go' })], 'the one made for puck 2 goes before the one for every puck');
    const pages = s.image().values['0/table']!['Puck UI'] as { kind: string }[]; assert.deepEqual(pages.map(x => x.kind), ['page', 'page']);
    s.press(pressed === 1 ? 'puck:menu' : 'puck:other', 'start', pressed); assert.equal(s.image().visit.machines['0/logic']!.at, 'day', `${pressed}`);
    s.lift(); assert.deepEqual(s.image().values['0/table']!['Puck UI'], []);
  }
});
test('without a wire to the Table a page is drawn all the same, as in the projects made before', () => assert.deepEqual(table(two(1, false), [1, 2]).can().map(x => x.puck), [1, 1, 2, 2]));
test('two events of one moment: the second word meets the state that the first one led to; the states inside, left by then, never hear it', () => {
  const p = autumn(), st = (name: string, more = {}) => ({ name, at: [0, 0] as [number, number], ...more }), arrow = (id: string, from: string, to: string, word: string) => ({ id, from, to, when: { word } });
  p.root.nodes = { a: { use: 'artlux/button@1', at: [0, 0] }, b: { use: 'artlux/button@1', at: [0, 0] }, au: { use: 'automata', at: [0, 0], machine: { first: 'map', states: { map: st('Map', { inside: { first: 'x', states: { x: st('X'), farm: st('Farm') }, arrows: [arrow('i', 'x', 'farm', 'farm')] } }), place: st('Place') }, arrows: [arrow('o', 'map', 'place', 'any')] } } };
  p.root.wires = [{ from: ['a', 'Pressed'], to: ['au', 'any'] }, { from: ['b', 'Pressed'], to: ['au', 'farm'] }];
  const s = table(p, []), out = s.image([{ t: s.t, kind: 'press', run: 0, node: 'b', pin: 'Pressed' }, { t: s.t, kind: 'press', run: 0, node: 'a', pin: 'Pressed' }], true);
  assert.deepEqual(out.log.filter(l => l.kind === 'enter').map(l => l.text.replace(/.*?: /, '')).length, 1); assert.ok(out.log.some(l => l.kind === 'unheard' && /farm/.test(l.text)), JSON.stringify(out.log)); assert.equal(s.image().visit.machines['0/au']!.at, 'place');
});
test('a button of a block lies on the table while its block plays; two copies have one each, and each fires its own event', () => {
  const p = autumn(), st = (name: string, play?: string) => ({ name, at: [0, 0] as [number, number], ...(play && { play }) });
  p.blocks.ask = { format: 1, id: 'ask', name: 'Ask', inputs: [], outputs: [{ name: 'Yes', kind: 'event' }], graph: { nodes: { yes: { use: 'artlux/button@1', name: 'Yes', at: [0, 0] }, no: { use: 'artlux/button@1', name: 'No', at: [0, 90], in: { Show: { value: false } } }, out: { use: 'out', at: [300, 0] } }, wires: [{ from: ['yes', 'Pressed'], to: ['out', 'Yes'] }] } };
  p.root.nodes = { table: { use: 'artlux/table@1', at: [900, 0] }, a: { use: 'block:ask', at: [0, 0] }, b: { use: 'block:ask', at: [0, 200] }, au: { use: 'automata', at: [400, 0], machine: { first: 'one', states: { one: st('One', 'a'), two: st('Two', 'b'), end: st('End') }, arrows: [{ id: 'x', from: 'one', to: 'two', when: { word: 'first' } }, { id: 'y', from: 'two', to: 'end', when: { word: 'first' } }] } } };
  p.root.wires = [{ from: ['au', 'Yes'], to: ['au', 'first'] }];
  let { play, out } = startPlay(p, 0, { table: TEST_TABLE }), t = 0; const image = (hands: Hand[] = []) => { t += 1000 / 60; ({ play, out } = playFrame(play, { t, hands, touch: [] })); }, now = () => blockButtons(p, out.visit, out.values);
  const press = () => { const l = now(); assert.equal(l.length, 1); assert.equal(l[0]!.name, 'Yes'); image([{ t, kind: 'press', run: l[0]!.run, node: l[0]!.node, pin: 'Pressed' }]); image(); image(); return l[0]!.run; };
  const pale = structuredClone(p); pale.blocks.ask!.graph.nodes.yes!.in = { Enabled: { value: false } }; const there = playFrame(startPlay(pale, 0, { table: TEST_TABLE }).play, { t: 17, hands: [], touch: [] }).out; assert.deepEqual(blockButtons(pale, there.visit, there.values).map(b => [b.name, b.off]), [['Yes', true]], 'seen, but not to touch');
  image(); const first = press(); assert.equal(out.visit.machines['0/au']!.at, 'two'); assert.notEqual(press(), first); assert.equal(out.visit.machines['0/au']!.at, 'end'); assert.deepEqual(now(), [], 'nothing plays');
  delete p.root.nodes.table; assert.deepEqual(blockButtons(p, startPlay(p, 0, { table: TEST_TABLE }).out.visit, out.values), []);
});
