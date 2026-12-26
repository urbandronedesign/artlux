// The eyes of the assistant on 3D: a scene of shapes, a glTF model and a mask, on a screen and on the table; code of the author in all three spaces; another camera; the names of what is seen; and a sketch beside it.
//   node tests/interactive/sketch-3d.mts [--out <folder>]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { apart, openClient, rgb } from './eyes-client.mts';

const num = String.raw`(-?[\d.]+)`, still = [{ look: true }], root = join(dirname(fileURLToPath(import.meta.url)), '../..'), { ask, call, edit, put, end, table } = openClient('Solid', 'solid');
const node = (id: string, use: string, at: [number, number], more: object = {}) => ({ do: 'addNode', graph: 'root', id, node: { use: `artlux/${use}@1`, at, ...more } }), wire = (a: string, b: string) => ({ do: 'connect', graph: 'root', from: a, to: b }), cut = (a: string, b: string) => ({ do: 'disconnect', graph: 'root', from: a, to: b });
const box = (t: string, name: string) => { const m = new RegExp(`Seen: root/${name} [^\\n]*?: middle ${num}, ${num}, ${num} wide, ${num} high`).exec(t); assert.ok(m, `${name} in ${t}`); return { x: +m[1]!, y: +m[2]!, w: +m[3]!, h: +m[4]! }; }, near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const code = (space: string, layer: string) => `/* pins\n{ "space": "${space}", "inputs": [], "outputs": [], "events": [] }\n*/\nexport default function make({ THREE, table, stage }) { return { layer() { const group = new THREE.Group(); ${layer} return { group, update() {} }; } }; }`;
const far: number[] = [];
try {
  await ask('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'sketch-test', version: '1' } }); put('assets/mill.glb', readFileSync(join(root, 'packages/ix-help/assets/mill.glb')));
  // ── a scene: a ground, a model, a box, and a ball that stands behind the box ──
  await edit('A field with a mill', [{ do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }, { do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm: 1600, heightMm: 900 } },
    node('ground', 'box', [0, 0], { in: { 'Size X': 1000, 'Size Y': 10, 'Size Z': 600 } }), node('groundAt', 'transform-3d', [-300, 0], { in: { 'Translate Y': -5 } }), node('grass', 'pbr-material', [-300, 200], { in: { Colour: rgb('#5c9a4a') } }),
    node('mill', 'model-file', [0, 300], { set: { File: 'assets/mill.glb' }, in: { Size: 300 } }), node('millAt', 'transform-3d', [-300, 300], { in: { 'Translate X': 250, 'Translate Y': 150 } }), node('barn', 'box', [0, 600], { name: 'Barn', in: { 'Size X': 200, 'Size Y': 120, 'Size Z': 100 } }), node('barnAt', 'transform-3d', [-300, 600], { in: { 'Translate X': -200, 'Translate Y': 60, 'Translate Z': 100 } }), node('red', 'pbr-material', [-300, 800], { in: { Colour: rgb('#c0392b') } }),
    node('hidden', 'sphere', [0, 900], { in: { Radius: 20 } }), node('hiddenAt', 'transform-3d', [-300, 1000], { in: { 'Translate X': -200, 'Translate Y': 25, 'Translate Z': 0 } }), node('eye', 'camera', [0, 1200], { in: { Y: 250, Z: 1200 } }), node('view', 'renderer-3d', [400, 0], { in: { Background: rgb('#cfe6f2') } }), node('wall', 'screen', [800, 0], { set: { Output: 'wall' } }), node('top', 'table', [1200, 300], { set: { Output: 'table' } }),
    ...['ground', 'mill', 'barn', 'hidden'].flatMap(k => [wire(`${k}At.Transform`, `${k}.Transform`), wire(`${k}.Entity`, 'view.Scene')]), wire('grass.Material', 'ground.Material'), wire('red.Material', 'barn.Material'), wire('eye.Camera', 'view.Camera'), wire('view.Picture', 'wall.Picture')]);
  const whole = await call('see', { script: still, output: 'wall', width: 1568, things: true }); for (const n of ['ground', 'mill', 'barn']) box(whole.text, n); assert.match(whole.text, /not seen here[^\n]*root\/hidden/); assert.match(whole.text, /root\/barn \("Barn", Box\)/);
  far.push(apart(whole, await call('see', { script: still, output: 'wall', around: 'root/mill', width: 960 })));

  // ── from elsewhere: flat pictures one can measure in, the piece stays as it is ──
  const front = await call('see', { script: still, output: 'wall', camera: 'front', things: true, width: 960 }), g = box(front.text, 'ground'), b = box(front.text, 'barn'), k = g.w / 1000; near(b.w / k, 200, 6, 'width'); near(b.h / k, 120, 6, 'height'); near((b.x - g.x) / k, -200, 6, 'place'); near((g.y - 5 * k - (b.y + b.h / 2)) / k, 0, 8, 'it stands on the ground'); assert.match(front.text, /front, flat, without perspective, not through the camera of the piece/);
  const top = await call('see', { script: still, output: 'wall', camera: 'top', things: true, width: 960 }), G = box(top.text, 'ground'), B = box(top.text, 'barn'); near(G.w / G.h, 1000 / 600, 0.03); near((B.y - G.y) / (G.w / 1000), 100, 6, 'z is down'); box(top.text, 'hidden');
  const flat = await call('see', { script: still, output: 'wall', camera: 'front', width: 1568 }); far.push(apart(flat, await call('see', { script: still, output: 'wall', camera: 'front', part: { x: b.x, y: b.y, width: b.w * 1.5 }, width: 800 })));
  for (const camera of ['corner', 'right', '-900 500 700 to 0 80 0']) assert.ok((await call('see', { script: still, output: 'wall', camera, width: 640 })).png);
  far.push(apart(whole, await call('see', { script: still, output: 'wall', width: 640 })));

  // ── as the ground of the table: through a mask, then with a thing that stands on it ──
  await edit('The field lies on the table, round', [node('hole', 'circle', [400, 1000], { in: { Radius: 400 } }), node('holeAt', 'renderer-2d', [600, 1000], { set: { Width: 1920, Height: 1080 }, in: { Transparent: false, Background: rgb('#000000') } }), node('mask', 'mask-fx', [800, 700]), wire('hole.Layer', 'holeAt.Layers'), wire('holeAt.Picture', 'mask.Mask'), wire('view.Picture', 'mask.Picture'), wire('mask.Picture', 'top.Background'),
    node('stone', 'box', [800, 1000], { name: 'Stone', in: { 'Size X': 100, 'Size Y': 50, 'Size Z': 60 } }), node('stoneAt', 'transform-3d', [600, 1300], { in: { At: { x: 1200, y: 600 }, 'Translate Y': 25 } }), wire('stoneAt.Transform', 'stone.Transform'), wire('stone.Entity', 'top.3D Scene')]);
  const t = await call('see', { script: still, output: 'table', width: 1568, things: true }), stone = box(t.text, 'stone'), mill = box(t.text, 'mill'); near(stone.x, 1200, 15); near(stone.y, 600, 15); near(stone.w, 100, 14); box(t.text, 'hole'); assert.ok(mill.x > 800 && mill.x < 1250, `${mill.x}`);
  far.push(apart(t, await call('see', { script: still, output: 'table', around: 'root/mill', width: 960 })));
  const side = await call('see', { script: still, output: 'table', camera: 'front', things: true, width: 640 }), s = box(side.text, 'stone'); near(s.w / s.h, 2, 0.1, 'the stone from the front'); assert.match(side.text, /What stands on the table/); assert.match((await call('see', { script: still, output: 'table', camera: 'top of root/view', width: 480 })).text, /root\/view/);

  // ── a sketch beside the scene: the wrong side of the barn is found ──
  const p = PNG.sync.read(flat.png!), moved = new PNG({ width: p.width, height: p.height }); p.data.copy(moved.data); const px = (v: number, of: number) => Math.round((v + of) * p.height / 1000), W = 500 * p.width / p.height, x0 = px(b.x - b.w / 2 - 4, W), x1 = px(b.x + b.w / 2 + 4, W), y0 = px(b.y - b.h / 2 - 4, 500), y1 = px(b.y + b.h / 2 - 3, 500), by = Math.round(200 * k * p.height / 1000);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let c = 0; c < 4; c++) { moved.data[(y * p.width + x) * 4 + c] = p.data[(y * p.width + x0 - 8) * 4 + c]!; } for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let c = 0; c < 4; c++) moved.data[(y * p.width + x + by) * 4 + c] = p.data[(y * p.width + x) * 4 + c]!;
  put('assets/.references/front.png', PNG.sync.write(moved)); const beside = await call('see', { script: still, output: 'wall', camera: 'front', beside: 'front.png', width: 960 }), way = new RegExp(`To put it right: x ([-+]) ${num}, y [-+] ${num}`).exec(beside.text); assert.ok(way, beside.text); near(+`${way[1]}${way[2]}`, 200 * k, 8, 'moved');

  // ── code of the author: a picture on the wall, and things on the table ──
  await edit('Room for the code', [cut('view.Picture', 'wall.Picture')]);
  await call('write_code', { name: 'coded', to: 'wall', why: 'A knot', code: code('3D', "const m = new THREE.Mesh(new THREE.TorusKnotGeometry(1, 0.35, 200, 32), new THREE.MeshStandardMaterial({ color: '#f2b632' })); group.add(m);") });
  await call('write_code', { name: 'poles', to: 'table', why: 'A pole', code: code('Table', "const m = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 80), new THREE.MeshStandardMaterial({ color: '#8e44ad' })); m.position.set(300, 40, 300); group.add(m);") });
  const knot = await call('see', { script: still, output: 'wall', width: 1568 }), close = await call('see', { script: still, output: 'wall', part: { x: 0, y: 0, width: 400 }, width: 960 }); assert.doesNotMatch(knot.text, /NOTHING|FAULT/); far.push(apart(knot, close)); assert.match(close.text, /Smaller than you asked/);
  const poles = await call('see', { script: still, output: 'table', things: true, width: 960 }), q = box(poles.text, 'poles'); near(q.x, 300, 15); near(q.y, 300, 15);
  assert.match((await call('see', { script: still, output: 'wall', camera: 'sideways' }, 'no')).text, /one of front/); assert.match((await call('see', { script: still, output: 'wall', camera: 'front of root/mill' }, 'no')).text, /needs a Renderer/);
  console.log(table.join('\n')); console.log(`part and whole differ by ${far.map(d => d.toFixed(1)).join(', ')} of 255`); assert.ok(far.every(d => d < 6)); console.log('all good');
} finally { await end(); }
