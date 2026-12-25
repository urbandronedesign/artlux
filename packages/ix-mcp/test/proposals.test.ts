// What a proposal may not hide or do by the way: another order in a list, code, and somebody else's proposal.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryPins, wiresInto } from '@artlux/ix-contracts';
import type { Edit, Graph, Project } from '@artlux/ix-contracts';
import { applyEdits, checkProject, pinsOfNode } from '@artlux/ix-project';
import { reordered, unplugged } from '../src/border.ts';
import { Desk, empty } from './help.ts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { createTools } from '../src/tools.ts';
import { prepare } from '../src/edit.ts';

const node = (use: string, x: number, y: number, set?: object) => ({ use: `artlux/${use}@1`, at: [x, y] as [number, number], ...(set && { set }) }) as Graph['nodes'][string];
const wire = (a: string, pin: string, b: string, to: string) => ({ from: [a, pin] as [string, string], to: [b, to] as [string, string] });
const piece = (root: Graph): Project => ({ ...empty(), root });
const list = (p: Project, to: string, pin = 'Entities') => wiresInto(p.root, [to, pin], id => pinsOfNode(p, 'root', id, libraryPins)!.out.map(o => o.name)).map(f => f[0]);

test('a move that changes the order of a list is said, one that does not is not', async () => {
  const p = piece({ nodes: { a: node('box', 0, 0), b: node('sphere', 0, 300), g: node('group-3d', 600, 0) }, wires: [wire('a', 'Entity', 'g', 'Entities'), wire('b', 'Entity', 'g', 'Entities')] }), move = (id: string, at: number[]) => ({ do: 'moveNode', graph: 'root', id, at });
  const d = new Desk(p); assert.match(await d.edit([move('a', [0, 900])]), /What arrives at root\/g\.Entities is in another order/); assert.deepEqual(list(d.now, 'g'), ['b', 'a']);
  assert.deepEqual(reordered(p, d.now), [{ path: 'root', nodes: ['g'], pin: 'Entities', name: 'Group' }]);
  const e = new Desk(p); assert.doesNotMatch(await e.edit([move('a', [90, 200])]), /another order/); assert.deepEqual(reordered(p, e.now), []);
  // Moved without a place: where it goes is the choice of the tools, so it may not change the order.
  const f = new Desk(p); await f.edit([{ do: 'moveNode', id: 'a' }, { do: 'moveNode', id: 'b' }]); assert.deepEqual(list(f.now, 'g'), ['a', 'b']);
});
test('the order on the page of a puck counts too', () => {
  const at = (y: number): Project => ({ ...empty(), pucks: { m: { format: 1, id: 'm', name: 'Menu', inputs: [], outputs: [], graph: { nodes: { x: node('button', 0, y), y: node('dial', 0, 200), z: node('lfo', 0, y) }, wires: [] } } } });
  assert.deepEqual(reordered(at(0), at(100)), []); assert.deepEqual(reordered(at(0), at(400)), [{ path: 'puck:m', nodes: ['x', 'y'], pin: null, name: 'Menu' }]);
});
test('the pages of a puck, and the outputs of a block, are orders too', async () => {
  const m = (x: number): Project => ({ ...empty(), pucks: { m: { format: 1, id: 'm', name: 'Menu', inputs: [], outputs: [], graph: { nodes: { l: { use: 'automata', at: [0, 0], machine: { first: 'a', states: { a: { name: 'One', at: [x, 0] }, b: { name: 'Two', at: [300, 0] } }, arrows: [] } }, p: node('puck-page', 900, 0) }, wires: [wire('l', 'State', 'p', 'Page')] } } } });
  assert.deepEqual(reordered(m(0), m(200)), []); assert.deepEqual(reordered(m(0), m(500)), [{ path: 'puck:m', nodes: ['l'], pin: null, name: 'Menu', pages: true }]);
  // The graph with the list is the same object: only the block inside of it was changed. Once in the piece, once in another block.
  const outs = (l: string[]) => l.map(name => ({ name, kind: 'entity' as const })), use: Graph = { nodes: { k: { use: 'block:k', at: [0, 0] }, g: node('group-3d', 600, 0) }, wires: [wire('k', 'A', 'g', 'Entities'), wire('k', 'B', 'g', 'Entities')] }, edge = { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [1200, 0] } } as Graph['nodes'];
  const p = { ...piece(use), blocks: { k: { format: 1, id: 'k', name: 'K', inputs: [], outputs: outs(['A', 'B']), graph: { nodes: edge, wires: [] } }, o: { format: 1, id: 'o', name: 'O', inputs: [], outputs: [], graph: { nodes: { ...edge, ...use.nodes }, wires: use.wires } } } } as Project;
  const r = applyEdits(p, [{ do: 'setPins', as: 'block', id: 'k', outputs: outs(['B', 'A']) }] as Edit[], libraryPins); assert.ok(r.ok, JSON.stringify(r));
  assert.deepEqual(reordered(p, r.project).map(o => `${o.path}/${o.nodes[0]}.${o.pin}`), ['root/g.Entities', 'block:o/g.Entities']);
});
test('what steps aside for an Automata that grows keeps the order of a list', async () => {
  // `low` stands under the Automata and goes down with it. `side` stands beside, lower, and would be passed.
  const states = { s0: { name: 'One', at: [0, 0] as [number, number] } }, p = piece({ nodes: { logic: { use: 'automata', at: [0, 0], machine: { first: 's0', states, arrows: [] } }, low: node('box', 0, 400), side: node('sphere', 3000, 460), g: node('group-3d', 4000, 0) }, wires: [wire('low', 'Entity', 'g', 'Entities'), wire('side', 'Entity', 'g', 'Entities')] });
  const m = { graph: 'root', node: 'logic' }, d = new Desk(p), was = p.root.nodes.low!.at[1];
  await d.edit(Array.from({ length: 12 }, (_, i) => ({ do: 'addState', machine: m, id: `n${i}`, state: { name: `N ${i}` } })));
  assert.ok(d.now.root.nodes.low!.at[1] > 460, `it had to step aside: ${was} → ${d.now.root.nodes.low!.at[1]}`);
  assert.deepEqual(list(d.now, 'g'), ['low', 'side']); assert.deepEqual(reordered(p, d.now), []);
});
test('nodes that the tools placed are tidied again, but not into another order', async () => {
  const d = new Desk(empty()); await d.edit([{ do: 'addNode', id: 'a', use: 'artlux/box@1' }, { do: 'addNode', id: 'b', use: 'artlux/sphere@1' }, { do: 'addNode', id: 'c', use: 'artlux/lfo@1' }, { do: 'addNode', id: 'g', use: 'artlux/group-3d@1' }, { do: 'connect', from: ['a', 'Entity'], to: ['g', 'Entities'] }, { do: 'connect', from: ['b', 'Entity'], to: ['g', 'Entities'] }]);
  for (const e of [{ do: 'connect', from: ['c', 'Wave'], to: ['a', 'Size X'] }, { do: 'connect', from: ['c', 'Wave'], to: ['b', 'Radius'] }, { do: 'addNode', id: 'k', use: 'artlux/lfo@1' }]) { const was = d.now; await d.edit([e]); assert.deepEqual(reordered(was, d.now), [], JSON.stringify(e)); }
});
test('whatever is added, the tools change no order by themselves', async () => {
  let seed = 7; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let round = 0; round < 40; round++) {
    const nodes: Graph['nodes'] = { logic: { use: 'automata', at: [rnd(9) * 100, rnd(9) * 60], machine: { first: 's0', states: { s0: { name: 'One', at: [0, 0] } }, arrows: [] } }, g: node('group-3d', 2000, 0) }, wires = [];
    for (let i = 0; i < 8; i++) { nodes[`b${i}`] = node('box', rnd(12) * 130, rnd(12) * 70); wires.push(wire(`b${i}`, 'Entity', 'g', 'Entities')); }
    const d = new Desk(piece({ nodes, wires }));
    for (let k = 0; k < 5; k++) {
      const was = d.now, e = [{ do: 'addState', machine: { graph: 'root', node: 'logic' }, id: `n${k}`, state: {} }, { do: 'addNode', id: `x${k}`, use: 'artlux/box@1' }, { do: 'moveNode', id: `b${rnd(8)}` }];
      await d.edit(rnd(2) ? e : [e[rnd(3)]!, { do: 'addNode', id: `y${k}`, use: 'artlux/box@1' }, { do: 'connect', from: [`y${k}`, 'Entity'], to: ['g', 'Entities'] }]);
      assert.deepEqual(reordered(was, d.now), [], `round ${round}, ${k}`);
    }
  }
});

const CODE = 'export default function make({ THREE }) { return { layer() { const group = new THREE.Group(); return { group, update() { /* NEW */ } }; } }; }', OLD = CODE.replace('NEW', 'OLD');
test('code comes in through write_code only, whatever the name it is given', async () => {
  const p = piece({ nodes: { c: node('three', 0, 0, { Space: '3D', Code: OLD }), s: node('shader', 0, 400) }, wires: [] }), part = (n: object, as = 'block') => ({ do: 'addPart', as, part: { id: 'w', graph: { nodes: { z: n }, wires: [] } } });
  const ways: object[] = [
    ...['Code', 'code', 'CODE', ' code '].flatMap(name => ['c', 'ThreeJS'].map(id => ({ do: 'setSetting', id, name, value: CODE }))), { do: 'setInput', id: 'c', name: 'code', input: CODE }, { do: 'setInput', id: 's', name: 'code', input: { value: CODE } },
    ...['artlux/three@1', 'ThreeJS', 'three', 'threejs', 'Shader', 'shader-material'].flatMap(use => [{ set: { Code: CODE } }, { set: { code: CODE } }, { in: { code: CODE } }, { in: { Code: { value: CODE } } }, { settings: { Code: CODE } }].flatMap(x => [{ do: 'addNode', id: 'z', use, ...x }, { do: 'addNode', id: 'z', node: { use, ...x } }, part({ use, ...x }), part({ use, ...x }, 'puck')])),
  ];
  for (const e of ways) for (const edits of [[e], [{ do: 'renameNode', id: 'c', name: 'Waves' }, e]]) { const d = new Desk(p); await d.noEdit(edits); await d.no('simulate', { edits }); }
  const d = new Desk(p); assert.match(await d.noEdit([{ do: 'renameNode', id: 'c', name: 'W' }, { do: 'setSetting', id: 'c', name: 'code', value: CODE }]), /^Edit 2: the code of a node is not written with edit\. Call write_code/);
  // All else about such a node is an edit as any other, and the code that is there is no reason to refuse.
  await d.edit([{ do: 'renameNode', id: 'c', name: 'Waves' }, { do: 'addNode', id: 'z', use: 'ThreeJS' }]); assert.equal(d.now.root.nodes.c!.set!.Code, OLD);
  await d.ok('write_code', { node: 'root/c', code: CODE, why: 'New waves' }); assert.equal(d.now.root.nodes.c!.set!.Code, CODE);
});
test('code in a proposal that waits is no way in for more code', async () => {
  const p = empty(), sent: Edit[][] = [], d = new Desk(p, { apply: undefined, undo: undefined, decided: () => 'waiting', propose: edits => { sent.push(edits); return { ok: true, id: `p${sent.length}` }; } });
  await d.ok('write_code', { name: 'Waves', code: OLD, why: 'Waves' }); const id = (sent[0]!.find(e => e.do === 'addNode') as { id: string }).id;
  await d.ok('edit', { why: 'A name', edits: [{ do: 'renameNode', id, name: 'Sea' }] }); assert.equal(sent.length, 2);
  await d.no('edit', { why: 'Other', edits: [{ do: 'setSetting', id, name: 'code', value: CODE }] }); assert.equal(sent.length, 2);
});

test('pins that the comment leaves out stay, and what does go is said with its wires', async () => {
  const code = (pins: string) => `/* pins ${pins} */\n${CODE}`, SIZE = '{"name":"Size","kind":"number","value":1}', LEVEL = '{"name":"Level","kind":"number"}', PINS = `{"inputs":[${SIZE}],"outputs":[${LEVEL}],"events":["Tapped"]}`;
  const p = piece({ nodes: { l: node('lfo', 0, 0), w: { ...node('three', 300, 0, { Space: '2D', Code: OLD, Pins: PINS }), name: 'Waves' }, s: node('screen', 900, 0), m: node('lfo', 900, 400) }, wires: [wire('l', 'Wave', 'w', 'Size'), wire('w', 'Picture', 's', 'Picture'), wire('w', 'Level', 'm', 'Speed')] });
  const pinsNow = (d: Desk) => { const x = JSON.parse(String(d.now.root.nodes.w!.set!.Pins)); return [x.inputs, x.outputs].map(l => l.map((y: { name: string }) => y.name).join()).concat(x.events.join()); }, ends = (d: Desk) => unplugged(p, d.now).filter(w => w.why === 'pin').map(w => `${w.into ? '>' : '<'}${w.pin} ${w.name}`);
  const write = async (args: object) => { const d = new Desk(p), t = await d.ok('write_code', { node: 'root/w', why: 'New', ...args }); return { d, t }; };
  // [the comment, what else, the pins after it, the wires that go]
  for (const [pins, more, after, gone] of [
    [`{"outputs":[${LEVEL}]}`, {}, ['Size', 'Level', 'Tapped'], []], [`{"inputs":[${SIZE}]}`, {}, ['Size', 'Level', 'Tapped'], []], ['{"events":[]}', {}, ['Size', 'Level', ''], []],
    ['{"inputs":[]}', {}, ['', 'Level', 'Tapped'], ['>Size Waves']], ['{"inputs":[{"name":"Big","kind":"number"}]}', {}, ['Big', 'Level', 'Tapped'], ['>Size Waves']], ['{"inputs":[],"outputs":[]}', {}, ['', '', 'Tapped'], ['>Size Waves', '<Level Waves']],
    ['{"events":["Tapped"]}', { space: 'Table' }, ['Size', 'Level', 'Tapped'], ['<Picture Waves']], ['{"space":"Table","events":["Tapped"]}', {}, ['Size', 'Level', 'Tapped'], ['<Picture Waves']],
    ['{"events":["Tapped"]}', { inputs: [] }, ['', 'Level', 'Tapped'], ['>Size Waves']],
  ] as [string, object, string[], string[]][]) {
    const { d, t } = await write({ code: code(pins), ...more }), of = pins + JSON.stringify(more);
    assert.deepEqual(pinsNow(d), after, of); assert.deepEqual(ends(d).sort(), [...gone].sort(), of);
    if (!gone.length) assert.doesNotMatch(t, /gone with it/, of); for (const g of gone) assert.match(t, new RegExp(`Wires that are gone with it:.*w\\.${g.slice(1).split(' ')[0]}`), of);
  }
  assert.equal((await write({ code: code('{"space":"Table","width":800,"inputs":[]}') })).d.now.root.nodes.w!.set!.Width, 800, 'what the comment says of the picture counts too');
  // The same by `edit`, and for the pins of any other node. A wire that is unplugged by name is no surprise.
  const d = new Desk(p); assert.match(await d.edit([{ do: 'setSetting', id: 'w', name: 'Pins', value: '{"inputs":[],"outputs":[],"events":[]}' }]), /gone with it: root: l\.Wave > w\.Size, root: w\.Level > m\.Speed/); assert.deepEqual(ends(d), ['>Size Waves', '<Level Waves']);
  const e = new Desk(p); assert.match(await e.edit([{ do: 'setSetting', id: 'w', name: 'Space', value: 'Table' }]), /gone with it: root: w\.Picture > s\.Picture/);
  const f = new Desk(p); await f.edit([{ do: 'disconnect', from: ['l', 'Wave'], to: ['w', 'Size'] }, { do: 'removeNode', id: 's' }]); assert.deepEqual(unplugged(p, f.now), [{ pin: 'Size', into: true, name: 'Waves', why: 'cut' }], 'one that goes with its node is only counted');
  // A channel on an input is as good as a wire.
  const c = new Desk({ ...p, channels: { fast: { name: 'fast', kind: 'number', of: 'table', start: 0, write: 'logic' } } } as Project); await c.edit([{ do: 'disconnect', from: ['l', 'Wave'], to: ['w', 'Size'] }, { do: 'setInput', id: 'w', name: 'Size', input: { channel: 'fast' } }]); const before = c.now;
  assert.match(await c.ok('write_code', { node: 'root/w', why: 'x', code: code('{"inputs":[]}') }), /a channel drove are gone with it: "Size" of "Waves" \(channel "fast"\)/); assert.deepEqual(unplugged(before, c.now), [{ pin: 'Size', into: true, name: 'Waves', why: 'pin', channel: 'fast' }]);
  // The pin stays, and is of another kind now.
  const k = await write({ code: code('{"inputs":[{"name":"Size","kind":"picture"}]}') }); assert.match(k.t, /Wires that no longer fit, into: "Size" of "Waves"\./); assert.deepEqual(unplugged(p, k.d.now), [{ pin: 'Size', into: true, name: 'Waves', why: 'kind' }]);
  const same = await write({ code: code('{"inputs":[{"name":"Size","kind":"number","value":5}]}') }); assert.deepEqual(unplugged(p, same.d.now), []);
  // One wire takes the place of another; a value stands where a wire was; a node is made again.
  const cut = async (edits: object[]) => { const x = new Desk(p); await x.edit(edits); return unplugged(p, x.now).map(w => `${w.why} ${w.pin} ${w.name}`); };
  assert.deepEqual(await cut([{ do: 'setInput', id: 'm', name: 'Speed', input: 2 }]), ['cut Speed LFO']); assert.deepEqual(await cut([{ do: 'connect', from: ['m', 'Wave'], to: ['w', 'Size'] }]), ['cut Size Waves']);
  assert.deepEqual(await cut([{ do: 'removeNode', id: 'm' }, { do: 'addNode', id: 'm', use: 'artlux/lfo@1' }]), ['cut Speed LFO']); assert.deepEqual(await cut([{ do: 'renameNode', id: 'w', name: 'Sea' }, { do: 'moveNode', id: 'l', at: [0, 900] }]), []);
});
test('two programs: nobody adds to the proposal of another, or takes its place; each goes on with its own', async () => {
  const p = piece({ nodes: { lfo: node('lfo', 0, 0) }, wires: [] }), sent: string[] = [];
  let who: { id: string; name: string | null } | null = { id: 'a', name: 'Client A' }, is: 'waiting' | 'unknown' | 'accepted' = 'waiting';
  const d = new Desk(p, { apply: undefined, undo: undefined, who: () => who, decided: () => is, propose: (edits, why) => { sent.push(why); assert.ok(applyEdits(p, edits, libraryPins).ok); return { ok: true, id: `p${sent.length}` }; } });
  const add = { why: 'Slower waves', edits: [{ do: 'addNode', id: 'x1', use: 'artlux/lfo@1' }] }, rename = { why: 'Rename', edits: [{ do: 'renameNode', id: 'x1', name: 'Hello' }] }, alone = { why: 'Speed', edits: [{ do: 'setInput', id: 'lfo', name: 'Speed', input: 0.5 }] };
  await d.ok('edit', add);
  for (const other of [{ id: 'b', name: 'Client B' }, { id: 'b', name: null }, { id: 'c', name: 'Client A' }]) for (const slow of [false, true]) { who = other; is = slow ? 'unknown' : 'waiting';
    for (const x of [rename, alone]) assert.match(await d.no('edit', x), /^Another program, "Client A", has a proposal that waits for the author: "Slower waves"\. Nothing is added to it, and nothing takes its place/);
    assert.match(await d.ok('look'), slow ? /not known if the author sees the proposal of "Client A"/ : /not decided yet on the proposal of "Client A" "Slower waves"/); await d.no('simulate', { edits: rename.edits }); assert.match(await d.ok('simulate', { edits: alone.edits }), /with your edits, which are NOT/); }
  who = null; is = 'waiting'; assert.match(await d.no('edit', rename), /^A proposal "Slower waves" waits .* cannot be told if it is yours/); assert.deepEqual(sent, ['Slower waves']);
  who = { id: 'a', name: 'Client A' }; await d.ok('edit', rename); assert.deepEqual(sent, ['Slower waves', 'Slower waves; Rename']); await d.ok('edit', alone); assert.equal(sent.length, 3, 'its own may be replaced');
  // Decided: the way is free.
  who = { id: 'b', name: 'Client B' }; is = 'accepted'; assert.match(await d.ok('look'), /The author accepted the proposal of "Client A"/); await d.ok('edit', alone); assert.equal(sent.length, 4);
});
test('for the chat a proposal grows: the next edits are added, all tools show it, and what is written twice is there once', async () => {
  const p = autumn(); let waits = true, sent: Project | null = null;
  const t = createTools({ project: () => p, adds: () => true, decided: () => (waits ? 'waiting' : { refused: '' }), propose: edits => { const r = applyEdits(p, edits, libraryPins); if (!r.ok) return r; sent = r.project; return { ok: true, id: 'a' }; } });
  const go = async (...edits: object[]) => { const r = await t.call('edit', { why: 'x', edits }); assert.ok(!r.isError, r.text); return r.text; };
  await go({ do: 'addNode', id: 'one', use: 'artlux/lfo@1' });
  assert.match(await go({ do: 'addNode', id: 'two', use: 'artlux/lfo@1' }), /is added to your proposal/); assert.ok(sent!.root.nodes.one && sent!.root.nodes.two);
  // A change that would also fit the piece alone must not push the first ones away.
  await go({ do: 'renameNode', id: Object.keys(p.root.nodes)[0]!, name: 'Other' }); assert.ok(sent!.root.nodes.one);
  const l = await t.call('look', { at: ['root/two'] }); assert.ok(!l.isError, l.text); assert.match(l.text, /shown WITH it/);
  await go({ do: 'addNode', id: 'one', use: 'artlux/lfo@1', in: { Speed: 2 } }); assert.deepEqual(sent!.root.nodes.one?.in, { Speed: { value: 2 } }); assert.ok(sent!.root.nodes.two, 'a part of it is written again: the rest is not lost');
  await go({ do: 'addNode', id: 'one', use: 'artlux/lfo@1' }, { do: 'addNode', id: 'two', use: 'artlux/lfo@1' }, { do: 'addNode', id: 'four', use: 'artlux/lfo@1' }); assert.ok(sent!.root.nodes.one && sent!.root.nodes.two && sent!.root.nodes.four, 'all of it: it is the whole');
  waits = false; await go({ do: 'addNode', id: 'three', use: 'artlux/lfo@1' }); assert.ok(!sent!.root.nodes.one && sent!.root.nodes.three, 'refused: gone');
});
test('one more pin of a puck UI leaves the others as they are', async () => {
  const p = autumn(), id = Object.keys(p.pucks)[0]!, r = prepare(p, [{ do: 'addPin', as: 'puck', id, side: 'out', name: 'Home', kind: 'event' }]);
  assert.deepEqual(r.project.pucks[id]!.outputs, [...(p.pucks[id]!.outputs ?? []), { name: 'Home', kind: 'event' }]);
  assert.throws(() => prepare(p, [{ do: 'addPin', as: 'puck', id: 'nobody', side: 'out', name: 'Home', kind: 'event' }]), /no puck UI yet|There is:/);
});
test('what is written in another order, without its graph or without the usual numbers, is still what was meant', () => {
  const p = autumn(), id = Object.keys(p.pucks)[0]!, m = { graph: 'root', node: Object.keys(p.root.nodes).find(k => p.root.nodes[k]!.machine)! }, [a, b] = Object.keys(p.root.nodes[m.node]!.machine!.states) as [string, string], user = Object.keys(p.root.nodes).find(k => p.root.nodes[k]!.use === `puck:${id}`)!;
  const r = prepare(p, [{ do: 'addPin', as: 'puck', id, side: 'out', name: 'Home', kind: 'event' }, { do: 'addNode', graph: `puck:${id}`, id: 'homeBtn', use: 'artlux/button@1', set: { Text: 'Home' } }, { do: 'connect', from: 'homeBtn.Pressed', to: 'out.Home' }, { do: 'connect', from: `${user}.Home`, to: `${m.node}.goHome` }, { do: 'addArrow', machine: m, arrow: { id: 'h', from: b, to: a, when: { word: 'goHome' } } }]);
  assert.ok(r.project.pucks[id]!.graph.wires.some(w => w.from[0] === 'homeBtn')); assert.ok(r.project.root.wires.some(w => w.to[1] === 'goHome'));
  const s = prepare(p, [{ do: 'setOutput', id: 'lamps', name: 'Lamps', output: { kind: 'strip', count: 60 } }]).project.room.outputs.lamps; assert.ok(s?.kind === 'strip' && s.host === '127.0.0.1' && s.count === 60 && s.name === 'Lamps');
  assert.throws(() => prepare(p, [{ do: 'setOutput', id: 'lamps', output: { kind: 'strip', count: 60, host: '10.0.0.9' } }]), /host must be/);
  const l = prepare(p, [{ do: 'addArrow', machine: m, arrow: { id: 'x1', from: a, to: b, when: { word: 'zz' } } }, { do: 'addArrow', machine: m, arrow: { id: 'x2', from: a, to: a, when: { word: 'zz' } } }]); assert.match(l.made.join(), /x2 .*can NEVER go: x1/);
});
test('an empty piece: words that were always there get a before and an after, and a block brings its logic and its screen', () => {
  const a = autumn(), empty: Project = { ...a, root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {} }, faults = (p: Project) => checkProject(p, libraryPins).filter(x => x.level === 'error' || !/no way out/.test(x.text)).map(x => x.text);
  const one = prepare(empty, [{ do: 'addNode', id: 'words', use: 'artlux/text-2d@1', in: { Text: 'Welcome' } }, { do: 'addNode', id: 'sheet', use: 'artlux/renderer-2d@1' }, { do: 'connect', from: 'words.Layer', to: 'sheet.Layers' }, { do: 'addNode', id: 'w', use: 'artlux/screen@1', set: { Output: 'wall' } }, { do: 'connect', from: 'sheet.Picture', to: 'w.Picture' }]).project;
  const two = prepare(one, [{ do: 'makeBlock', name: 'Welcome', nodes: ['words', 'sheet'], play: true }]); assert.match(two.made[0]!, /its outputs: Wall/); assert.deepEqual(faults(two.project), []); assert.deepEqual(two.project.root.wires, [{ from: ['logic', 'Wall'], to: ['w', 'Picture'] }]); assert.equal(two.project.root.nodes.logic!.machine!.states.welcome!.play, 'welcome'); assert.equal(two.project.root.nodes.words, undefined);
  const three = prepare(two.project, [{ do: 'addBlock', name: 'Quiz', play: true }, { do: 'addArrow', machine: { graph: 'root', node: 'logic' }, arrow: { id: 'z', from: 'welcome', to: 'quiz', when: { after: 10000 } } }]).project; assert.deepEqual(faults(three), []);
  assert.throws(() => prepare(one, [{ do: 'makeBlock', name: 'x', nodes: ['w'] }]), /w stays in root|"w" stays in root/); assert.throws(() => prepare(one, [{ do: 'makeBlock', name: 'x', nodes: ['nobody'] }]), /There is: words/);
  const quiz = prepare(empty, [{ do: 'addBlock', name: 'Quiz', play: true }]).project; assert.deepEqual(faults(quiz), []); assert.equal(quiz.root.nodes.logic!.machine!.first, 'quiz'); assert.equal(quiz.root.nodes.screen!.set!.Output, 'wall');
  assert.deepEqual(faults(prepare(empty, [{ do: 'addRecipe', name: 'Screens one after the other' }]).project), []);
});
test('what a state writes, as a small model says it', () => {
  const p = autumn(), id = Object.keys(p.channels)[0]!, r = prepare(p, [{ do: 'addNode', id: 'l', use: 'automata', machine: { first: 'a', states: { a: { name: 'A', writes: { [id]: 1 } } }, arrows: [] } }]).project; assert.deepEqual(r.root.nodes.l!.machine!.states.a!.sets, [{ channel: id, to: 1 }]);
});
test('small slips that can only mean one thing are taken', () => {
  const p = autumn(), dry: Project = { ...p, room: { ...p.room, outputs: Object.fromEntries(Object.entries(p.room.outputs).filter(([, o]) => o.kind !== 'strip')) }, root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {} };
  const blue = prepare(dry, [{ do: 'addNode', id: 'blue', use: 'artlux/led-strip@1', in: { Colour: { b: 1 } } }]); assert.deepEqual(blue.project.root.nodes.blue!.in!.Colour, { value: { r: 0, g: 0, b: 1 } }); assert.equal(blue.project.root.nodes.blue!.set!.Output, 'strip'); const o = blue.project.room.outputs.strip!; assert.ok(o.kind === 'strip' && o.host === '127.0.0.1'); assert.match(blue.made[0]!, /no strip/);
  const deep = prepare(dry, [{ do: 'addPart', as: 'block', part: { graph: { nodes: { a: { use: 'artlux/lfo@1' }, wires: [{ from: ['a', 'Wave'], to: ['out', 'Value'] }] }, id: 'x', name: 'X', outputs: [{ name: 'Value', kind: 'number' }] } } }]).project; assert.equal(deep.blocks.x!.graph.wires.length, 1);
  const m = { graph: 'root', node: 'l' }, s = prepare(dry, [{ do: 'addNode', id: 'l', use: 'automata', machine: { node: 'l', first: 'a', states: { a: { name: 'A' } }, arrows: [] } }, { do: 'addState', machine: m, state: { name: 'Off' } }, { do: 'setFirst', machine: m, state: { id: 'off' } }]).project.root.nodes.l!.machine!; assert.equal(s.first, 'off');
});
test('buttons around a puck are on the Table, a wire to an output finds its node, and a block that nobody sees is told', () => {
  const p = autumn(), bare: Project = { ...p, root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {} }, ui = { do: 'addPart', as: 'puck', part: { id: 'panel', name: 'Panel', outputs: [{ name: 'Start', kind: 'event' }, { name: 'Puck UI', kind: 'picture' }], graph: { nodes: { go: { use: 'artlux/button@1' }, page: { use: 'artlux/puck-page@1' } }, wires: [{ from: ['go', 'Pressed'], to: ['out', 'Start'] }, { from: ['page', 'Puck UI'], to: ['out', 'Puck UI'] }] } } };
  const one = prepare(bare, [ui, { do: 'addNode', id: 'panel', use: 'puck:panel' }]); assert.equal(one.project.root.nodes.table!.use, 'artlux/table@1'); assert.equal(one.project.root.wires.length, 1); assert.match(one.made.join(), /wired now/);
  const two = prepare(one.project, [{ do: 'addNode', id: 'panel2', use: 'puck:panel', puck: 2 }]); assert.equal(two.project.root.wires.filter(w => w.to.join() === 'table,Puck UI').length, 2);
  const three = prepare(bare, [{ do: 'addNode', id: 's', use: 'artlux/renderer-2d@1' }, { do: 'connect', from: 's.Picture', to: 'wall.Picture' }]).project; assert.equal(three.root.nodes.wall!.set!.Output, 'wall'); assert.equal(prepare(three, [{ do: 'renameNode', id: 'wall', name: 'W' }, { do: 'addNode', id: 'x', use: 'artlux/table@1' }]).project.root.nodes.x!.set!.Output, 'table');
  assert.match(prepare(bare, [{ do: 'addPart', as: 'block', part: { id: 'b', name: 'B', outputs: [{ name: 'Wall', kind: 'picture' }] } }, { do: 'addNode', id: 'b', use: 'block:b' }]).made.join(), /NOBODY SEES the block node b/);
});
