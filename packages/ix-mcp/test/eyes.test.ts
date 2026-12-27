// The larger and closer looks, without a page that draws: what is asked of it, what is refused, and what a model hears that sees no pictures.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Eye, PictureAsk } from '../src/index.ts';
import { Desk, empty } from './help.ts';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'), jpeg = new Uint8Array([255, 216, 255, 224, 0, 1]), at: [number, number] = [0, 0];
const piece = () => { const p = empty(); p.root.nodes = { boat: { use: 'artlux/path@1', name: 'Boat', at }, view: { use: 'artlux/renderer-3d@1', at }, top: { use: 'artlux/table@1', at, set: { Output: 'table' } } }; p.room.outputs = { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, table: { kind: 'table', name: 'Table', widthMm: 1600, heightMm: 800 } }; return p; };
function desk(o: { png?: Uint8Array | null; sketches?: string[]; refused?: string } = {}) {
  const eyes: (Eye | undefined)[] = [], asks: PictureAsk[] = [], got = o.png === null ? {} : { png: o.png ?? png, width: 8, height: 4 };
  const d = new Desk(piece(), { content: () => ({ items: [{ file: 'assets/sea.jpg', kind: 'image', size: 9, modified: 0 }], folders: [] }) as never, references: async () => (o.sketches ?? ['assets/.references/harbour.png']).map(file => ({ file, size: 5000 })), see: async v => { eyes.push(v.eye); return { text: 'played', says: ['the boat is there'], problems: [], ...got }; }, picture: async a => { asks.push(a); return o.refused ? { says: [], refused: o.refused } : { says: ['main colours: #2f6fa8 (blue) 60 %'], ...got }; } });
  return { d, eyes, asks };
}
test('without a wish the small sheet of before is asked, and costs no more words', async () => { const { d, eyes } = desk(); assert.doesNotMatch(await d.ok('see'), /tokens/); assert.deepEqual(eyes, [undefined]); });
test('a part, a node, a size, a sketch, a camera: as the page needs them', async () => {
  const { d, eyes } = desk(), eye = async (a: object) => { await d.ok('see', a); return eyes.at(-1)!; };
  assert.deepEqual(await eye({ output: 'Wall', width: 960 }), { output: 'wall', width: 960 });
  assert.deepEqual(await eye({ output: 'table', part: { x: 800, y: 400, width: 200 } }), { output: 'table', width: 480, part: { x: 800, y: 400, width: 200, height: 100 } });
  assert.deepEqual(await eye({ output: 'wall', around: 'root/boat', space: 1 }), { output: 'wall', width: 480, around: { graph: 'root', node: 'boat', space: 1 } });
  assert.deepEqual(await eye({ output: 'wall', beside: 'Harbour.png', mark: 'outline', fit: 'cut' }), { output: 'wall', width: 480, beside: { file: 'assets/.references/harbour.png', fit: 'cut', mark: 'outline' } });
  assert.deepEqual(await eye({ output: 'wall', beside: 'sea.jpg' }), { output: 'wall', width: 480, beside: { file: 'assets/sea.jpg', fit: 'whole', mark: 'none' } });
  assert.deepEqual(await eye({ output: 'table', pucks: true, beside: 'harbour.png', fit: 'top' }), { output: 'table', width: 480, pucks: true, beside: { file: 'assets/.references/harbour.png', fit: 'top', mark: 'none' } });
  assert.deepEqual((await eye({ output: 'wall', camera: 'Top of root/view', things: true })), { output: 'wall', width: 480, camera: { from: 'top', of: { graph: 'root', node: 'view' } }, things: true });
  assert.deepEqual((await eye({ output: 'wall', camera: '400, 300, 1200 to 0 -100 0.5' })).camera, { from: { at: [400, 300, 1200], to: [0, -100, 0.5] } }); assert.deepEqual((await eye({ output: 'wall', camera: '1 2 3' })).camera, { from: { at: [1, 2, 3], to: [0, 0, 0] } });
});
test('what cannot be done is said, with what there is, and nothing is played', async () => {
  const { d, eyes } = desk();
  for (const [a, says] of [[{ part: { x: 0, y: 0, width: 10 } }, /Say "output".*wall/], [{ output: 'nobody', width: 960 }, /no output "nobody"/], [{ output: 'wall', part: { x: 0, y: 0, width: 9 }, around: 'root/boat' }, /not both/], [{ output: 'wall', around: 'root/nobody' }, /nobody/], [{ output: 'wall', space: 1 }, /goes with "around"/], [{ output: 'wall', pucks: true }, /for the table/], [{ output: 'wall', mark: 'outline' }, /go with "beside"/], [{ output: 'wall', beside: 'gone.png' }, /Sketches: "harbour.png"/], [{ output: 'wall', camera: 'sideways' }, /one of front/], [{ output: 'wall', camera: 'top of root/boat' }, /needs a Renderer/], [{ output: 'wall', camera: '1 2' }, /one of front/], [{ width: 9999 }, /width/], [{ beside: '../../secret.png', output: 'wall' }, /no picture/]] as const) assert.match(await d.no('see', a), says);
  assert.deepEqual(eyes, []); assert.match(await desk({ sketches: [] }).d.no('see', { output: 'wall', beside: 'a.png' }), /No sketch was brought.*\.references/);
});
test('sketches: in the overview and in "assets", as data, and only where there are some', async () => {
  const { d } = desk(); for (const t of [await d.ok('look'), await d.ok('look', { at: ['assets'] })]) { assert.match(t, /sketches to build from \(never shown on a screen/); assert.match(t, /"assets\/\.references\/harbour\.png" 5 KB/); } assert.doesNotMatch(await desk({ sketches: [] }).d.ok('look'), /sketches/);
});
test('picture and trace: by name, in parts, with the price; a JPEG says that it is one', async () => {
  const { d, asks } = desk({ png: jpeg }); assert.match(await d.ok('picture', { file: 'harbour.png' }), /blue\) 60 %\n.*tokens/); assert.deepEqual(asks[0], { file: 'assets/.references/harbour.png', width: 480 });
  await d.ok('picture', { file: 'assets/sea.jpg', width: 960, part: { x: 0, y: 0, width: 100 }, seconds: 2 }); assert.deepEqual(asks[1], { file: 'assets/sea.jpg', width: 960, part: { x: 0, y: 0, width: 100 }, seconds: 2 });
  await d.ok('trace', { file: 'harbour.png', colour: '#2f6fa8', output: 'table', fit: 'width' }); const t = asks[2]!.trace!; assert.deepEqual([t.colour, t.as, t.onto], ['#2f6fa8', 'paths', { width: 1600, height: 800, fit: 'width', table: true }]);
  assert.match(await d.no('trace', { file: 'harbour.png', colour: 'blue' }), /#7a4a21/); assert.match(await d.no('trace', { file: 'harbour.png', fit: 'cut' }), /goes with "output"/); assert.match(await desk({ refused: 'It is broken.' }).d.no('picture', { file: 'sea.jpg' }), /It is broken/); assert.equal(asks.length, 3);
});
test('no picture came: the numbers stand, and it is said', async () => { const { d } = desk({ png: null }); assert.match(await d.ok('see', { output: 'wall', width: 960 }), /the boat is there[\s\S]*No picture came back: only the numbers/); assert.match(await d.ok('picture', { file: 'sea.jpg' }), /60 %\nNo picture came back/); });
test('a host without such a page offers none of it', () => { const names = new Desk(piece()).tools.list.map(t => t.name); assert.ok(!names.includes('picture') && !names.includes('trace') && !names.includes('see')); });
test('a choice that is not there is refused, also when it is only tried, and `find` lists all of them', async () => {
  const { d } = desk(), no = [{ do: 'setSetting', id: 'mode', name: 'Shape', value: 'White' }]; await d.edit([{ do: 'addNode', id: 'mode', use: 'artlux/lfo@1' }]);
  assert.match(await d.no('see', { edits: no }), /Shape cannot be "White"\. It is one of: Sine, Triangle, Square, Sawtooth\.\nNothing was tried/); assert.match(await d.no('simulate', { edits: no }), /one of: Sine/); assert.match(await d.noEdit(no), /one of: Sine/);
  assert.match(await d.ok('find', { words: 'lfo' }), /also Shape = "Sine" \(or Triangle, Square, Sawtooth\)/);
});
test('the exact word wins in `find`', async () => {
  const { d } = desk(), first = async (words: string) => (await d.ok('find', { words })).split(/\s/)[0];
  for (const [w, use] of [['artlux/path@1', 'artlux/path@1'], ['path', 'artlux/path@1'], ['transform-2d@1', 'artlux/transform-2d@1'], ['transform-2d', 'artlux/transform-2d@1'], ['cons', 'artlux/cons@1'], ['artlux/soft@1', 'artlux/soft@1']] as const) assert.equal(await first(w), use, w);
  const two = await d.ok('find', { words: 'artlux/path@1 artlux/circle@1', max: 1 }); assert.match(two, /^artlux\/path@1 /); assert.match(two, /\nartlux\/circle@1 /); assert.match(await d.ok('find', { words: 'artlux/nothing@1 circle' }), /^There is no "artlux\/nothing@1"\. What comes nearest/);
});
test('layers: the place says the order, in both ways to write it; a part takes its wires as "node.Pin"', async () => {
  const { d } = desk(), node = (id: string, more: object) => ({ do: 'addNode', id, use: 'artlux/circle@1', ...more }), wires = ['a', 'b'].map(x => ({ do: 'connect', from: `${x}.Layer`, to: 'sheet.Layers' }));
  const t = await d.edit([node('a', { at: [0, 900] }), node('b', { at: [0, 0] }), { do: 'addNode', id: 'sheet', use: 'artlux/renderer-2d@1' }, ...wires]); assert.match(t, /from the one behind to the one in front: b \(at 0, 0\), a \(at 0, 900\)\. .*moveNode/); assert.deepEqual(d.now.root.nodes.a!.at, [0, 900]);
  assert.match(await d.edit([{ do: 'moveNode', id: 'a', at: [0, -300] }]), /front: a \(at 0, -300\), b \(at 0, 0\)/);
  await d.edit([{ do: 'addPart', as: 'block', part: { id: 'dot', name: 'Dot', outputs: [{ name: 'Layer', kind: 'layer' }], graph: { nodes: { c: { use: 'artlux/circle@1', in: { Radius: 40 } } }, wires: [{ from: 'c.Layer', to: 'out.Layer' }] } } }]); const g = d.now.blocks.dot!.graph; assert.deepEqual(g.wires, [{ from: ['c', 'Layer'], to: ['out', 'Layer'] }]); assert.deepEqual(g.nodes.c!.in, { Radius: { value: 40 } });
});
test('around a thing of a puck UI: where the puck lies in this visit; a part below 0 on the table counts from the middle', async () => {
  const { d, eyes } = desk(); await d.edit([{ do: 'makePuck', puck: 2, name: 'Menu', things: [{ use: 'button-ring', items: ['Sea', 'City'] }] }]); const ring = Object.entries(d.now.pucks.menu!.graph.nodes).find(([, n]) => n.use === 'artlux/button-ring@1')![0];
  const eye = async (a: object) => { await d.ok('see', { output: 'table', ...a }); return eyes.at(-1)!.part; };
  assert.deepEqual(await eye({ around: `puck:menu/${ring}`, script: [{ place: 1, at: [1, 1] }, { place: 2, at: [400, 300] }, { wait: 1 }] }), { x: 400, y: 300, width: 620, height: 400 });
  assert.deepEqual(await eye({ around: 'root/menu', script: [{ place: 2 }] }), { x: 1120, y: 400, width: 620, height: 400 });
  assert.match(await d.no('see', { output: 'table', around: 'root/menu' }), /begin the script with \{"place": 2\}/); assert.match(await d.no('see', { output: 'wall', around: 'root/menu', script: [{ place: 2 }] }), /on the table only/);
  assert.deepEqual(await eye({ part: { x: -300, y: -100, width: 200 } }), { x: 500, y: 300, width: 200, height: 100 });
});
