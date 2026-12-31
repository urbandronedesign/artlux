// The rehearsal: what it must find, what it must leave alone, and that it never claims more than it has played.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Edit } from '@artlux/ix-contracts';
import { rehearseDrawn } from '../src/drawn.ts';
import type { Listed, Thing } from '../src/drawn.ts';
import { people } from '../src/people.ts';
import { rehearse, told } from '../src/rehearse.ts';
import { Desk, empty } from './help.ts';

const says = { do: 'setChannel', id: 'says', channel: { name: 'says', kind: 'text', start: 'Put down the puck', of: 'table', write: 'logic' } }, wall = [{ do: 'addNode', id: 't', use: 'artlux/text-2d@1', in: { Text: { channel: 'says' } } }, { do: 'addNode', id: 's', use: 'artlux/renderer-2d@1' }, { do: 'addNode', id: 'w', use: 'artlux/screen@1' }, { do: 'connect', from: 't.Layer', to: 's.Layers' }, { do: 'connect', from: 's.Picture', to: 'w.Picture' }];
const plot = (arrows: [string, string, object][]) => ({ do: 'addNode', graph: 'root', id: 'plot', node: { use: 'automata', name: 'Plot', machine: { first: 'rest', states: Object.fromEntries(['rest', 'small', 'big'].map(s => [s, { name: s, ...(s !== 'rest' && { sets: [{ channel: 'says', to: s }] }) }])), arrows: arrows.map(([from, to, when], i) => ({ id: `a${i}`, from, to, when })) } } });
const made = async (edits: unknown[]) => { const d = new Desk(empty()); await d.edit(edits); return d; }, play = async (edits: unknown[], wish = '') => rehearse((await made(edits)).now, { wish, maxMs: 20_000, now: () => performance.now() });

test('a puck that does nothing when it is turned, and a dial that nobody reads: faults, with the edit that repairs them', async () => {
  const f = await play([says, ...wall, { do: 'makePuck', name: 'Wind', things: [{ use: 'dial', name: 'Speed', channel: 'wind', min: 0, max: 100, start: 50 }] }], 'when I turn the puck the wind changes');
  assert.ok(f.faults.some(t => /Turning puck 1 changes nothing/.test(t) && /"Turned By"/.test(t)), f.faults.join('\n')); assert.ok(f.faults.some(t => /Moving "Speed".*Nothing reads the channel "wind"/.test(t)));
});
test('a story that stays where the last visitor left it: a hint, and a fault only for who asked for the way back', async () => {
  const edits = [says, ...wall, { do: 'makePuck', name: 'Menu', things: [{ use: 'button', name: 'Go' }] }, plot([['rest', 'small', { word: 'go' }], ['small', 'big', { word: 'go' }]]), { do: 'connect', from: 'menu.Go', to: 'plot.go' }];
  const f = await play(edits), g = await play(edits, 'when nobody is there, it goes back to the start'); assert.deepEqual(f.faults, []); assert.ok(f.hints.some(t => /next visitor still meets what the last one left/.test(t)), f.hints.join('\n')); assert.ok(g.faults.some(t => /next visitor still meets/.test(t)));
  // The same from its arrows alone, and that a second press leaves what nobody has read.
  assert.deepEqual(people((await made(edits)).now).map(x => x.key), ['home plot', 'twice plot']);
});
test('the recipes for several people pass it, as they are', async () => {
  for (const name of ['Several people do one thing together', 'Everybody answers a question', 'Two people: it waits until both pucks are there', 'A story with answers and points']) { const f = await play([{ do: 'addRecipe', name }], 'several visitors play together'); assert.deepEqual(f.faults, [], name); assert.ok(f.tried.some(t => /everybody leaves/.test(t)), `${name}: ${f.tried}`); }
});
test('puck 2 without anything is told, not refused; a lone scene hears nothing of people', async () => {
  const one = await made([says, ...wall, { do: 'makePuck', name: 'Menu', puck: 1, things: [{ use: 'button', name: 'Go' }] }]); assert.deepEqual(people(one.now).map(x => x.key), ['alone 2']); assert.match(people(one.now)[0]!.text, /"do":"setPuck".*"puck":null/);
  // Once, at the end, as a question; and never to who asked for one puck.
  const first = await one.ok('check', { visits: true, wish: 'a menu' }), again = await one.ok('check', { visits: true, wish: 'a menu' }); assert.match(first, /One question of the plan: Puck 2 has nothing[^\n]*\nNOT TRIED/); assert.doesNotMatch(again, /Puck 2 has nothing/); assert.doesNotMatch(await one.ok('check'), /Puck 2 has nothing/);
  for (const [wish, asks] of [['the puck opens a menu', false], ['ein Menü um den Puck', false], ['the puck opens a menu for two', true], ['both pucks open a menu', true]] as const) assert.equal(/Puck 2/.test((await rehearse(one.now, { wish, maxMs: 9000, now: () => performance.now() })).plan ?? ''), asks, wish);
  assert.deepEqual(people((await made(wall.map((e, i) => (i ? e : { ...e, in: { Text: 'Sea' } })))).now), []);
});
test('check plays the visits when it is asked, says what nobody has tried, and says so when it cannot play', async () => {
  const d = await made([{ do: 'addRecipe', name: 'Several people do one thing together' }]); assert.match(await d.ok('check', { visits: true }), /REHEARSED: no fault found\.[^]*NOT TRIED: .*real hands/); assert.doesNotMatch(await d.ok('check'), /REHEARSED/);
  assert.match(told({ faults: ['a'], hints: [], tried: [], untried: ['b'], words: [] }, { did: false, faults: [], hints: [], tried: [], untried: [] }), /^REHEARSED: 1 fault\.[^]*NOT TRIED: .*b/);
  const slow = new Desk(d.now, {}, { rehearse: async () => { throw new Error('gone'); } }), t = await slow.tools.call('check', { visits: true }); assert.doesNotMatch(t.text, /no fault found/);
});

const thing = (key: string, o: Partial<Thing> = {}): Thing => ({ key, node: 'x', name: key, touch: false, x: 300, y: 300, w: 100, h: 100, high: 50, seen: 1, tap: { x: 300, y: 300 }, pose: '0', ...o });
/** A page that answers with what the test wants after each tap. */
const page = async (first: Thing[], after: (tap: [number, number], n: number) => Thing[] | null, wish = 'when I tap a thing it moves') => {
  const p = empty(); p.room.outputs.table = { kind: 'table', name: 'Table', widthMm: 1600, heightMm: 800 }; p.root.nodes = { ship: { use: 'artlux/box@1', at: [0, 0] }, top: { use: 'artlux/table@1', at: [0, 0] } }; p.root.wires = [{ from: ['ship', 'Entity'], to: ['top', '3D Scene'] }];
  return rehearseDrawn(p, (async (v: { script: Edit[] | object[] }) => { const listed: Listed[] = []; let now = first, n = 0, t = 0; for (const m of v.script as { look?: true; tap?: [number, number] }[]) { if (m.tap) now = after(m.tap, n++) ?? now; if (m.look) listed.push({ t: t += 1, things: now, cut: false, taken: n, said: [] }); } return { says: [], listed, problems: [] }; }) as never, { wish });
};
test('drawn: a bar over the things that a finger should find is a fault when a tap on their middle is lost', async () => {
  const bar = thing('bar', { x: 800, w: 1500, h: 50 }), bell = thing('bell', { touch: true, seen: 0.3, by: 'bar', tap: { x: 300, y: 340 } }), r = await page([bar, bell], ([, y]) => (y === 340 ? [bar, { ...bell, pose: String(Math.random()) }] : null));
  assert.equal(r.faults.length, 1, r.hints.join('\n')); assert.match(r.faults[0]!, /"bell".*covered by "?the "bar"|"bell".*covered by the "bar".*30 %/);
});
test('drawn: a ship that ends under the island is told; a line under it, one beside it, and foam on the water are not', async () => {
  const island = thing('island', { touch: true, w: 280, h: 280 }), far = { x: 900, y: 500 };
  for (const [ship, end, hint] of [[thing('ship', far), { x: 310, y: 300, seen: 0.1, by: 'island' }, 1], [thing('ship', far), { x: 480, y: 300 }, 0], [thing('foam', { ...far, high: 3 }), { x: 310, y: 300, seen: 0.1, by: 'island' }, 0], [thing('line', { ...far, w: 500, h: 40 }), { x: 310, y: 300, seen: 0.3, by: 'island' }, 0]] as const) { const r = await page([island, ship], () => [island, { ...ship, ...end, pose: '1' }]); assert.deepEqual(r.faults, []); assert.equal(r.hints.length, hint, `${ship.name}: ${r.hints}`); }
});
test('drawn: nothing answers a finger is a fault for who asked for fingers; "touch table" is a place, not a wish; without a page it is told', async () => {
  const still = [thing('a', { touch: true }), thing('b', { touch: true, x: 700, tap: { x: 700, y: 300 } })]; assert.equal((await page(still, () => null)).faults.length, 1); const calm = await page(still, () => null, 'On the touch table: two stones'); assert.deepEqual(calm.faults, []); assert.equal(calm.hints.length, 1);
  assert.deepEqual((await page([thing('a')], () => null, 'On the touch table: a stone')).hints, []);
  const p = (await made([says, ...wall])).now, r = await rehearseDrawn(p, (async () => assert.fail('no table, no page')) as never, {}); assert.equal(r.did, false);
});
test('drawn: a wall that never shows anything is asked about; a code that breaks at a tap is a fault; too heavy without a graphics card, and a wall that no wire goes to, are nothing', async () => {
  const run = async (o: { says?: string[]; problems?: string[]; wire?: boolean }) => { const p = empty(); p.room.outputs.wall = { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }; p.root.nodes = { a: { use: 'artlux/renderer-2d@1', at: [0, 0] }, w: { use: 'artlux/screen@1', at: [0, 0], set: { Output: 'wall' } } }; if (o.wire !== false) p.root.wires = [{ from: ['a', 'Picture'], to: ['w', 'Picture'] }]; return rehearseDrawn(p, (async () => ({ says: o.says ?? [], problems: o.problems ?? [] })) as never, {}); };
  const black = ['Wall, at 2 s: NOTHING TO SEE', 'Wall, at 9 s: NOTHING TO SEE'], heavy = 'a: Too heavy: the graphics card needed 450 ms for one picture.';
  const one = await run({ says: black }); assert.deepEqual(one.faults, []); assert.equal(one.hints.length, 1); assert.deepEqual((await run({ says: [black[0]!, 'Wall, at 9 s: 12 % of it is lit'] })).hints, []); assert.deepEqual((await run({ says: black, wire: false })).hints, []);
  const slow = await run({ says: black, problems: [heavy] }); assert.deepEqual([slow.faults, slow.hints], [[], []]); assert.match(slow.untried.join(), /without a graphics card/);
  assert.deepEqual((await run({ problems: ['tap: this.emit is not a function'] })).faults, ['tap: this.emit is not a function']);
});
test('a button that an arrow waits for in a state that no visit came to is a hint; the same button without its wire is a fault', async () => {
  const d = await made([{ do: 'makePuck', id: 'menu', puck: 1, name: 'Menu', things: [{ use: 'button', name: 'Again' }] }, { do: 'addNode', id: 'plot', use: 'automata', name: 'Plot', machine: { first: 'begin', states: { begin: { name: 'Begin', at: [0, 0] }, end: { name: 'End', at: [300, 0] } }, arrows: [{ id: 'a1', from: 'begin', to: 'end', when: { after: 400_000 } }, { id: 'a2', from: 'end', to: 'begin', when: { word: 'Again' } }] } }]), at = Object.entries(d.now.root.nodes).find(([, n]) => n.use === 'puck:menu')![0], pin = d.now.pucks.menu!.outputs.find(o => o.kind === 'event')!.name;
  const play = (p: typeof d.now) => rehearse(p, { wish: 'a menu', maxMs: 20_000, now: () => performance.now() }), dead = /"Again" \(puck 1\) changes nothing/;
  assert.match((await play(d.now)).faults.join(), dead); await d.edit([{ do: 'connect', from: [at, pin], to: ['plot', 'Again'] }]);
  const f = await play(d.now); assert.doesNotMatch(f.faults.join(), dead); assert.match(f.hints.join(), /"Again": at the start it answers nothing, only later/);
});
test('buttons around a puck in a room without a table: one is made, and a piece in which no wire takes them there is a fault whose edit repairs it', async () => {
  const d = await made([{ do: 'makePuck', id: 'menu', puck: 1, name: 'Menu', things: [{ use: 'dial', name: 'Wind', channel: 'wind', min: 0, max: 100, start: 0 }] }, { do: 'makePuck', id: 'two', puck: 2, name: 'Two', things: [{ use: 'button', name: 'Go' }] }]), p = d.now;
  assert.deepEqual(Object.values(p.room.outputs).map(o => o.kind), ['table']); assert.equal(p.root.wires.filter(w => w.to[1] === 'Puck UI').length, 2);
  const bare = structuredClone(p); bare.root.wires = []; bare.room.outputs = {}; for (const [k, n] of Object.entries(bare.root.nodes)) if (n.use === 'artlux/table@1') delete bare.root.nodes[k];
  const run = (q: typeof p) => rehearse(q, { maxMs: 20_000, now: () => performance.now() }), said = (await run(bare)).faults.filter(t => /goes to no table/.test(t)); assert.equal(said.length, 2);
  const after = new Desk(bare); await after.edit(JSON.parse(/\[.*\]$/.exec(said[0]!)![0]) as unknown[]); assert.equal((await run(after.now)).faults.filter(t => /goes to no table/.test(t)).length, 1);
});
test('a line that is wider than the wall is a fault, also one that no visit came to; with Break, or short, it is none', async () => {
  const long = 'Some of you knew it: Mercury is the closest to the Sun.', text = (value: string, more = {}) => play([says, ...wall.map((e, i) => (i ? e : { ...e, in: { Text: { channel: 'says' }, Size: { value: 60 }, ...more } })), { ...plot([['rest', 'small', { after: 400_000 }]]), node: { use: 'automata', name: 'Plot', machine: { first: 'rest', states: { rest: { name: 'Rest' }, small: { name: 'Small', sets: [{ channel: 'says', to: value }] } }, arrows: [{ id: 'a', from: 'rest', to: 'small', when: { after: 400_000 } }] } } }]), wide = /is wider than its picture/;
  assert.match((await text(long)).faults.join(), wide); assert.doesNotMatch((await text(long, { Break: { value: 1500 } })).faults.join(), wide); assert.doesNotMatch((await text('Mercury is closest to the Sun.')).faults.join(), wide);
});
test('a story for several people that stays in its middle is a fault', async () => {
  const f = await play([says, ...wall, { do: 'makePuck', name: 'Menu', things: [{ use: 'button', name: 'Go' }] }, plot([['rest', 'small', { word: 'go' }], ['small', 'big', { after: 1000 }]]), { do: 'connect', from: 'menu.Go', to: 'plot.go' }], 'visitors play together'); assert.match(f.faults.join(), /next visitor still meets/);
});
test('lines that break near the edge of the wall and leave it are a fault, and the edit in it brings them back; in the middle they are none', async () => {
  const long = 'Touch a stall to read about it.\\nEach touch is something bought there, and at night all see what was bought most.'.replace('\\n', '\n'), at = (y: number) => [{ ...says, channel: { ...says.channel, start: long } }, ...wall.map((e, i) => (i ? e : { ...e, in: { Text: { channel: 'says' }, Size: { value: 76 }, Break: { value: 1500 }, At: { value: { x: 0, y } } } })), plot([['rest', 'small', { after: 400_000 }]])], cut = /do not fit at their place/;
  const d = await made([...at(-400), { do: 'changeState', machine: { graph: 'root', node: 'plot' }, id: 'small', change: { sets: [{ channel: 'says', to: long }] } }]), run = async () => (await rehearse(d.now, { maxMs: 20_000, now: () => performance.now() })).faults.filter(t => cut.test(t)), f = await run(); assert.equal(f.length, 1);
  await d.edit([JSON.parse(/\{"do".*\}/.exec(f[0]!)![0])]); assert.deepEqual(await run(), []);
});
test('drawn: two pictures are enough for a screen that shows something, all of them only for a black one; the same piece is not played twice', async () => {
  const looks: number[] = [], see = (dark: boolean) => (async (v: { script: { look?: true }[]; quick?: boolean }) => { assert.equal(v.quick, true); looks.push(v.script.filter(m => m.look).length); return { says: [dark ? 'Wall, at 2 s: NOTHING TO SEE' : 'Wall, at 2 s: 12 % of it is lit'], listed: [], problems: [], text: '' }; }) as never;
  const p = (await made([{ do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }, { do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm: 1600, heightMm: 800 } }, says, ...wall])).now;
  await rehearseDrawn(p, see(false), {}); assert.deepEqual(looks.splice(0), [2]); await rehearseDrawn(p, see(true), {}); const [first, all] = looks.splice(0); assert.equal(first, 2); assert.ok(all! > 2);
  const d = new Desk(p, { see: see(false) }); await d.ok('check', { visits: true, wish: 'a wall' }); assert.equal(looks.splice(0).length, 1); await d.ok('check', { visits: true, wish: 'a wall, once more' }); assert.equal(looks.length, 0, 'the same piece'); await d.edit([{ do: 'setInput', id: 't', name: 'Size', input: 60 }]); await d.ok('check', { visits: true, wish: 'a wall' }); assert.equal(looks.length, 1, 'another one is played');
});
test('drawn: the same piece is played again when its table was saved again', async () => {
  const p = (await made([{ do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }, says, ...wall, { do: 'addNode', id: 'towns', use: 'artlux/table-file@1', set: { File: 'assets/towns.csv', Columns: 'Town' } }])).now; let text = 'Town\nOslo\nRiga\n', looks = 0;
  const d = new Desk(p, { bytes: () => new TextEncoder().encode(text), see: (async () => { looks++; return { says: ['Wall, at 2 s: 12 % of it is lit'], listed: [], problems: [], text: '' }; }) as never }), go = () => d.ok('check', { visits: true, wish: 'a wall' });
  await go(); await go(); assert.equal(looks, 1, 'the same table'); text = 'Town\nOslo\nRome\n'; await go(); assert.equal(looks, 2, 'as long as before, with another word');
});
test('a piece that only answers when the puck is turned does answer', async () => {
  const f = await play([says, ...wall, { do: 'addNode', id: 'p', use: 'artlux/puck@1' }, { do: 'connect', from: 'p.Angle', to: 't.Size' }], 'when I turn the puck the word grows'); assert.deepEqual(f.faults.filter(t => /nothing appears|changes nothing/.test(t)), []);
  const still = await play([says, ...wall, { do: 'addNode', id: 'p', use: 'artlux/puck@1' }], 'when I put down the puck a word comes'); assert.ok(still.faults.some(t => /Puck 1 is put down, and nothing appears/.test(t)), still.faults.join('\n'));
});
test('a puck that only moves what no screen shows does not answer', async () => {
  const f = await play([...wall, says, { do: 'addNode', id: 'lost', use: 'artlux/text-2d@1' }, { do: 'addNode', id: 'p', use: 'artlux/puck@1' }, { do: 'connect', from: 'p.Angle', to: 'lost.Size' }], 'when I turn the puck the word grows'); assert.ok(f.faults.some(t => /nothing appears/.test(t)), f.faults.join('\n'));
});
