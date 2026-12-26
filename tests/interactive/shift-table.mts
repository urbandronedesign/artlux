// The lens shift of the Camera in the whole app, as an assistant works with it: on a screen and on the table, for a finger, for every way of looking; and a fault of a path or a shader names its node.
//   node tests/interactive/shift-table.mts [--out <folder>]
import assert from 'node:assert/strict';
import { apart, openClient, rgb } from './eyes-client.mts';

const num = String.raw`(-?[\d.]+)`, still = [{ look: true }], { ask, call, edit, end, table } = openClient('Shifted', 'shifted');
const node = (id: string, use: string, at: [number, number], more: object = {}) => ({ do: 'addNode', graph: 'root', id, node: { use: `artlux/${use}@1`, at, ...more } }), wire = (a: string, b: string) => ({ do: 'connect', graph: 'root', from: a, to: b }), give = (id: string, name: string, value: number) => ({ do: 'setInput', graph: 'root', id, name, input: { value } });
const box = (t: string, name: string) => { const m = new RegExp(`Seen: root/${name} [^\\n]*?: middle ${num}, ${num}, ${num} wide, ${num} high`).exec(t); assert.ok(m, `${name} in ${t}`); return { x: +m[1]!, y: +m[2]!, w: +m[3]!, h: +m[4]! }; }, near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
try {
  await ask('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'shift-test', version: '1' } });
  // The eye is 250 too high and looks level. At the box, 1200 away, the picture is 994 high.
  await edit('A box, and an eye that is too high', [{ do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }, { do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm: 1600, heightMm: 900 } },
    node('thingAt', 'transform-3d', [-300, 0], { in: { 'Translate X': 200, 'Translate Y': -100 } }), node('thing', 'box', [0, 0], { in: { 'Size X': 100, 'Size Y': 100, 'Size Z': 2 } }), node('touch', 'touch-3d', [200, 0]), node('count', 'counter', [400, 300]), node('back', 'plane', [0, 300], { in: { Width: 1200, Height: 900 }, set: { Facing: 'Front' } }), node('backAt', 'transform-3d', [-300, 300], { in: { 'Translate Z': -400 } }), node('blue', 'colour-material', [-300, 600], { in: { Colour: rgb('#2f6bff') } }), node('eye', 'camera', [0, 900], { in: { Y: 250, 'Target Y': 250, Z: 1200 } }), node('view', 'renderer-3d', [400, 0], { in: { Background: rgb('#203040') } }), node('wall', 'screen', [800, 0], { set: { Output: 'wall' } }), node('top', 'table', [800, 300], { set: { Output: 'table' } }),
    wire('thingAt.Transform', 'thing.Transform'), wire('backAt.Transform', 'back.Transform'), wire('blue.Material', 'back.Material'), wire('thing.Entity', 'touch.Entities'), wire('touch.Entity', 'view.Scene'), wire('back.Entity', 'view.Scene'), wire('touch.Tapped', 'count.Up'), wire('eye.Camera', 'view.Camera'), wire('view.Picture', 'wall.Picture'), wire('view.Picture', 'top.Background')]);
  const wall = (more: object = {}) => call('see', { script: still, output: 'wall', width: 960, things: true, ...more }), k = 1000 / 994.1, count = async (x: number, y: number) => { const t = (await call('see', { script: [{ look: true }, { tap: [x, y] }, { wait: 0.3 }, { look: true, values: ['root/count'] }], output: 'table', width: 480 })).text, m = /root\/count[^\n]*?Value = (\d+)/.exec(t); assert.ok(m, t); return +m[1]!; };
  const before = await wall(), b = box(before.text, 'thing'), front = await wall({ camera: 'front' }); near(b.x, 200 * k, 3); near(b.y, 350 * k, 3);
  const mm = (x: number, y: number): [number, number] => [800 + x * 0.9, 450 + y * 0.9]; assert.equal(await count(...mm(200 * k, 350 * k)), 1, 'a finger, without a shift');

  await edit('Shift Y brings it back', [give('eye', 'Shift Y', -0.2515), give('eye', 'Shift X', 0.1)]);
  const after = await wall(), a = box(after.text, 'thing'); near(a.x, 200 * k - 177.8, 3); near(a.y, 100 * k, 3); near(a.w, b.w, 2); near(a.h, b.h, 2);
  // On the table it lies where it is seen, and a finger there finds it: beside it, and where it was before, it does not.
  const t = await call('see', { script: still, output: 'table', width: 960, things: true }), q = box(t.text, 'thing'), at = mm(a.x, a.y); near(q.x, at[0], 6); near(q.y, at[1], 6);
  assert.deepEqual([await count(...at), await count(...mm(b.x, b.y)), await count(at[0] + 70, at[1])], [1, 0, 0]);
  const far = apart(after, await wall({ around: 'root/thing', things: false })); assert.ok(far < 6, `the part is not that of the whole: ${far}`);
  // From elsewhere nobody has a shift.
  assert.deepEqual(box((await wall({ camera: 'front' })).text, 'thing'), box(front.text, 'thing')); const own = box((await wall({ camera: '0 0 1200 to 0 0 0' })).text, 'thing'); near(own.x, 200 * k, 3); near(own.y, 100 * k, 3);

  // ── who is wrong ──
  await edit('A star that crosses itself, and a surface with a mistake', [node('star', 'path-3d', [0, 1300], { name: 'Star', in: { 'SVG Path': 'M0 -100L59 81L-95 -31L95 -31L-59 81z', Size: 200 } }), node('skin', 'shader-material', [-300, 1300], { name: 'Skin' }), wire('skin.Material', 'thing.Material'), wire('star.Entity', 'view.Scene')]);
  await call('write_code', { node: 'root/skin', why: 'A mistake', code: 'void main() {\n  colour = nothing;\n}' });
  const says = (await wall({ things: false })).text; assert.match(says, /root\/star "Star": The lines of this path cross each other/); assert.match(says, /root\/skin "Skin": line 2: /);
  console.log(table.join('\n')); console.log('all good');
} finally { await end(); }
