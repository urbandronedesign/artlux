// What only the page knows, in a real page that nobody sees, drawn by the processor: the places of a Flock, the parts of a model. They go from the page through what the link lets in to the graph, and there a ring, a finger and a list hear of them.
//   node tests/interactive/page-says.mts [--out <folder>]
import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { openClient, rgb } from './eyes-client.mts';

const W = 1600, H = 900, { ask, call, edit, end, put, table } = openClient('Shoal');
const node = (id: string, use: string, more: object = {}) => ({ do: 'addNode', graph: 'root', id, node: { use: `artlux/${use}@1`, at: [0, 0], ...more } }), wire = (w: string) => { const [from, to] = w.split(' > '); return { do: 'connect', graph: 'root', from, to }; };
/** All places `{"x": …, "y": …}` that the answer names on this output. */
const places = (text: string, pin = 'At'): { x: number; y: number }[] => { const l = text.split('\n').find(l => new RegExp(`\\b${pin}\\b`).test(l) && /"?x"?:/.test(l)) ?? ''; return [...l.matchAll(/"?x"?:\s*(-?[\d.e+-]+),\s*"?y"?:\s*(-?[\d.e+-]+)/g)].map(m => ({ x: +m[1]!, y: +m[2]! })); };
const mm = (p: { x: number; y: number }): [number, number] => [Math.round(W / 2 + p.x * H / 1000), Math.round(H / 2 + p.y * H / 1000)];
/** A small .glb: one triangle for each name. */
const model = (...names: string[]): Buffer => {
  const corners = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer), plan = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: names.map((_, k) => k) }], nodes: names.map((name, k) => ({ name, mesh: 0, translation: [k * 1.5, 0, 0] })), meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }], bufferViews: [{ buffer: 0, byteLength: corners.length }], buffers: [{ byteLength: corners.length }] }));
  const chunk = (kind: number, b: Buffer, fill: number) => { const l = Math.ceil(b.length / 4) * 4, head = Buffer.alloc(8); head.writeUInt32LE(l, 0); head.writeUInt32LE(kind, 4); return Buffer.concat([head, b, Buffer.alloc(l - b.length, fill)]); }, all = Buffer.concat([chunk(0x4e4f534a, plan, 32), chunk(0x004e4942, corners, 0)]), head = Buffer.alloc(12); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + all.length, 8); return Buffer.concat([head, all]);
};
try {
  await ask('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'shoal-test', version: '1' } });
  // White fish in the dark, nearly still, so that a finger finds in the next visit what this one saw.
  await edit('A shoal with rings', [{ do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm: W, heightMm: H } },
    node('fish', 'flock', { in: { Count: { value: 5 }, Apart: { value: 1 }, Together: { value: 0 }, Length: { value: 200 }, Speed: { value: 5 }, 'Size X': { value: 900 }, 'Size Y': { value: 400 }, 'Size Z': { value: 100 } } }), node('white', 'pbr-material', { in: { Colour: { value: rgb('#ffffff') }, Glow: { value: rgb('#ffffff') }, 'Glow Amount': { value: 1 } } }), node('body', 'sphere', { in: { Radius: { value: 25 } } }), node('many', 'copy-to-points', { in: { 'On Foot': { value: false } } }),
    node('eye', 'camera', { in: { X: { value: 0 }, Y: { value: 0 }, Z: { value: 1400 } } }), node('space', 'renderer-3d'), node('seen', 'world-to-screen', { in: { Ratio: { value: W / H } } }), node('red', 'stroke', { in: { Colour: { value: rgb('#ff0000') }, Width: { value: 8 } } }), node('ring', 'circle', { in: { Radius: { value: 45 } } }),
    node('pic', 'draw-picture', { in: { Height: { value: 1000 } } }), node('sheet', 'renderer-2d', { in: { Transparent: { value: false }, Background: { value: rgb('#000000') } } }), node('top', 'table', { set: { Output: 'table' } }),
    ...['white.Material > body.Material', 'fish.Points > many.Points', 'body.Entity > many.Entities', 'many.Entity > space.Scene', 'eye.Camera > space.Camera', 'fish.Points > seen.Points', 'eye.Camera > seen.Camera', 'seen.At > ring.At', 'red.Paint > ring.Paint', 'space.Picture > pic.Picture', 'pic.Layer > sheet.Layers', 'ring.Layer > sheet.Layers', 'sheet.Picture > top.Background'].map(wire)]);
  const shot = await call('see', { script: [{ wait: 1 }, { values: ['seen'] }, { look: true }], output: 'table', width: 1200 }), at = places(shot.text), i = PNG.sync.read(shot.png!), k = i.width / W;
  const has = (p: { x: number; y: number }, r: number, is: (r: number, g: number, b: number) => boolean) => { const [x, y] = mm(p).map(v => Math.round(v * k)) as [number, number]; let n = 0, all = 0; for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { const q = ((y + v) * i.width + x + u) * 4; all++; n += +is(i.data[q]!, i.data[q + 1]!, i.data[q + 2]!); } return n / all; };
  assert.equal(at.length, 5, `the places of five fish: ${shot.text}`);
  for (const p of at) { const fish = has(p, 5, (r, g, b) => Math.min(r, g, b) > 150), ring = has(p, 34, (r, g, b) => r > 180 && g < 90 && b < 90); assert.ok(fish > 0.6, `a fish is in the middle of its ring: ${JSON.stringify(p)} ${fish}`); assert.ok(ring > 0.1, `a ring is round it: ${JSON.stringify(p)} ${ring}`); }
  console.log('ok  a ring stands on each fish');

  // The block of the library, with a shoal and nothing else.
  await edit('A finger on the shoal', [{ do: 'addBlock', name: 'Tap a thing', id: 'tap', in: { 'Shoal Names': 'Fish', 'Shoal Size': 50, Ratio: W / H } }, node('shoals', 'cons'), ...['fish.Points > shoals.Input', 'shoals.List > tap.Shoals', 'eye.Camera > tap.Camera'].map(wire)]);
  const says = async (p: { x: number; y: number }) => { const r = await call('see', { script: [{ wait: 1 }, { tap: mm(p) }, { wait: 0.3 }, { values: ['tap'] }, { look: true }], output: 'table', width: 300 }); return /\bName = "?([^",\n]*)/.exec(r.text)?.[1] ?? r.text; };
  assert.equal(await says(at[0]!), 'Fish'); assert.equal(await says(at[4]!), 'Fish'); assert.equal(await says({ x: 0, y: -470 }), '');
  console.log('ok  a tap on a fish says its shoal, one beside it says nothing');

  // The parts of a model have their names in the graph. Those of a drawing cannot be seen here: this page gets a drawing as a flat picture (try-page/giver.ts). For them: ix-draw, svg-real.cjs, and app-to-screen.test.ts.
  put('assets/boat.glb', model('Hull', 'Sail'));
  await edit('Parts', [node('boat', 'model-file', { set: { File: 'assets/boat.glb' } }), node('parts', 'model-parts'), ...['boat.Entity > parts.Entities', 'parts.Entity > space.Scene'].map(wire)]);
  const named = (await call('see', { script: [{ wait: 1.5 }, { values: ['parts'] }, { look: true }], output: 'table', width: 600 })).text;
  assert.match(named, /\bParts = [^\n]*Hull[^\n]*Sail/, named);
  console.log('ok  the parts of a model have their names in the graph');
} finally { console.log(table.join('\n')); await end(); }
