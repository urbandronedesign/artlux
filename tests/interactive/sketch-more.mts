// The eyes of the assistant on what is not flat: a scene in 3D, a chain of filters, things that stand on the table, and sketches that are a JPEG, a drawing in SVG or a film.
// The proof for "close": the same place cut out of the large whole picture looks the same, and the part is finer.
//   node tests/interactive/sketch-more.mts [--out <folder>]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { apart, openClient, rgb } from './eyes-client.mts';

const num = String.raw`(-?[\d.]+)`, still = [{ look: true }], root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const { ask, call, edit, put, end, table } = openClient('Close', 'more');
const node = (id: string, use: string, at: [number, number], more: object = {}) => ({ do: 'addNode', graph: 'root', id, node: { use: `artlux/${use}@1`, at, ...more } }), wire = (a: string, b: string) => ({ do: 'connect', graph: 'root', from: a, to: b });
try {
  await ask('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'sketch-test', version: '1' } });
  // ── a scene in 3D: through its camera, with light and shadow ──
  await edit('A room', [{ do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }, node('box', 'box', [0, 0], { in: { 'Size X': 220, 'Size Y': 300, 'Size Z': 220 } }), node('boxAt', 'transform-3d', [-300, 0], { in: { 'Translate X': -260, 'Rotate Y': 30 } }), node('paint', 'pbr-material', [-300, 200], { in: { Colour: rgb('#c0392b') } }), node('ball', 'sphere', [0, 300], { in: { Radius: 60 } }), node('ballAt', 'transform-3d', [-300, 400], { in: { 'Translate X': 330, 'Translate Y': 120 } }), node('sun', 'directional-light', [0, 600]), node('sky', 'ambient-light', [0, 800]), node('eye', 'camera', [0, 1000]), node('view', 'renderer-3d', [400, 0], { in: { Background: rgb('#203040') } }), node('wall', 'screen', [800, 0], { set: { Output: 'wall' } }),
    wire('boxAt.Transform', 'box.Transform'), wire('paint.Material', 'box.Material'), wire('ballAt.Transform', 'ball.Transform'), wire('box.Entity', 'view.Scene'), wire('ball.Entity', 'view.Scene'), wire('sun.Entity', 'view.Scene'), wire('sky.Entity', 'view.Scene'), wire('eye.Camera', 'view.Camera'), wire('view.Picture', 'wall.Picture')]);
  const whole = await call('see', { script: still, width: 1568 }), ball = await call('see', { script: still, around: 'root/ball', space: 0.3, width: 960 }); const d1 = apart(whole, ball); assert.ok(d1 < 5, `3D: ${d1}`); assert.match(ball.text, /root\/ball is seen here: middle/);
  const corner = await call('see', { script: still, part: { x: -260, y: -150, width: 200 }, width: 960 }), d2 = apart(whole, corner); assert.ok(d2 < 6, `3D corner: ${d2}`);

  // ── a filter after it: the whole chain is drawn larger, never a small picture made large ──
  await edit('Soft', [node('soft', 'blur-fx', [600, 300], { in: { Strength: 0.08 } }), { do: 'disconnect', graph: 'root', from: 'view.Picture', to: 'wall.Picture' }, wire('view.Picture', 'soft.Picture'), wire('soft.Picture', 'wall.Picture')]);
  const soft = await call('see', { script: still, width: 1568 }), near = await call('see', { script: still, around: 'root/ball', space: 0.3, width: 960 }), d3 = apart(soft, near); assert.ok(d3 < 5, `filter: ${d3}`);
  await call('see', { script: still, part: { x: 0, y: 0, width: 60 }, width: 1568 });

  // A fault names its node.
  await edit('A bad path', [node('bow', 'path-3d', [0, 1200], { name: 'Bow', in: { 'SVG Path': 'M-100 0L100 0' } }), wire('bow.Entity', 'view.Scene')]); assert.match((await call('see', { script: still })).text, /FAULT: root\/bow "Bow": This path is/); await edit('Without it', [{ do: 'removeNode', id: 'bow' }]);

  // ── on the table: a thing that stands on it, in millimetres ──
  await edit('A block on the table', [{ do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm: 1200, heightMm: 700 } }, node('top', 'table', [800, 600], { set: { Output: 'table' } }), node('cube', 'box', [400, 600], { in: { 'Size X': 100, 'Size Y': 60, 'Size Z': 100 } }), node('cubeAt', 'transform-3d', [100, 600], { in: { At: { x: 800, y: 300 } } }), node('green', 'pbr-material', [100, 900], { in: { Colour: rgb('#2ecc71') } }), wire('cubeAt.Transform', 'cube.Transform'), wire('green.Material', 'cube.Material'), wire('cube.Entity', 'top.3D Scene')]);
  const t = await call('see', { script: still, output: 'table', width: 1200 }), cube = await call('see', { script: still, output: 'table', around: 'root/cube', width: 600 }), at = new RegExp(`root/cube is seen here: middle ${num}, ${num}, ${num} wide`).exec(cube.text)!; assert.ok(Math.abs(+at[1]! - 800) < 25 && Math.abs(+at[2]! - 300) < 25, at[0]); const d4 = apart(t, cube); assert.ok(d4 < 6, `table: ${d4}`);

  // ── a sheet that is as large as it can be, looked at in parts again and again: each time its shapes stand anew, those of the canvas and the many of the card ──
  await edit('Rings', [node('ring', 'circle', [400, 1300], { in: { At: { x: -265, y: 152 }, Radius: 82 } }), node('edge', 'stroke', [100, 1300], { in: { Width: 12 } }), node('row', 'linear-spread', [-200, 1600], { in: { Count: 60, Width: 1500 } }), node('rowAt', 'transform-2d', [100, 1600], { in: { 'Translate Y': 300 } }), node('many', 'circle', [400, 1600], { in: { Radius: 9 } }), node('big', 'renderer-2d', [700, 1300], { set: { Size: 'Own', Width: 3840, Height: 2160 }, in: { Transparent: false, Background: rgb('#203040') } }), wire('edge.Paint', 'ring.Paint'), wire('row.Values', 'rowAt.Translate X'), wire('rowAt.Transform', 'many.Transform'), wire('ring.Layer', 'big.Layers'), wire('many.Layer', 'big.Layers'), { do: 'disconnect', graph: 'root', from: 'soft.Picture', to: 'wall.Picture' }, wire('big.Picture', 'wall.Picture')]);
  const sheet = await call('see', { script: still, output: 'wall', width: 1568 }), rings: number[] = []; for (const part of [{ x: -60, y: 190, width: 920 }, { x: -265, y: 152, width: 240 }, { x: 200, y: 300, width: 200 }]) rings.push(apart(sheet, await call('see', { script: still, output: 'wall', part, width: 960 }))); assert.ok(rings.every(d => d < 2), `rings: ${rings}`);
  await edit('Back', [{ do: 'disconnect', graph: 'root', from: 'big.Picture', to: 'wall.Picture' }, wire('soft.Picture', 'wall.Picture')]);

  // ── sketches of other kinds ──
  const p = new PNG({ width: 300, height: 600 }); for (let i = 0; i < p.data.length; i += 4) { const y = Math.floor(i / 4 / 300), x = i / 4 % 300, on = Math.hypot(x - 150, y - 150) < 70; p.data[i] = on ? 200 : 245; p.data[i + 1] = on ? 40 : 245; p.data[i + 2] = on ? 40 : 240; p.data[i + 3] = 255; }
  const file = (n: string) => `assets/.references/${n}`; put(file('tall.png'), PNG.sync.write(p));
  put(file('plan.svg'), Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#fff"/><path fill="#1f77b4" fill-rule="evenodd" d="M200 50A100 100 0 1 0 200 250A100 100 0 1 0 200 50ZM200 110A40 40 0 1 1 200 190A40 40 0 1 1 200 110Z"/></svg>')); put('assets/clip.mp4', readFileSync(join(root, 'tests/interactive/films/tone.mp4')));
  const ring = await call('trace', { file: 'plan.svg', colour: '#1f77b4' }); assert.match(ring.text, /middle -?[0-4](\.\d+)?, -?[0-4](\.\d+)?, 66\d(\.\d+)? wide/); assert.equal(/\n\s*(M\S.*z)/.exec(ring.text)![1]!.match(/M/g)!.length, 2, 'the hole');
  const film = await call('picture', { file: 'assets/clip.mp4' }); assert.match(film.text, /64 x 48/); assert.ok(film.png);
  // Few pixels: a row of small rings, 7 pixels each and 1.5 thick, as the letters of a small logo. Each keeps its hole; and what one looks at is enlarged, and says so.
  const l = new PNG({ width: 400, height: 300 }); for (let i = 0; i < 400 * 300; i++) { const x = i % 400, y = Math.floor(i / 400); let on = 0; for (let k = 0; k < 5; k++) for (let a = 0; a < 16; a++) { const r = Math.hypot(x + (a % 4) / 4 - 100 - k * 15, y + Math.floor(a / 4) / 4 - 80); on += r < 3.5 && r > 2 ? 1 / 16 : 0; } l.data.set([255 - 225 * on, 255 - 200 * on, 255 - 150 * on, 255], i * 4); }
  put(file('logo.png'), PNG.sync.write(l)); const at2 = { x: (130 - 200) / 0.3, y: (80 - 150) / 0.3, width: 90 / 0.3, height: 24 / 0.3 }, letters = await call('trace', { file: 'logo.png', part: at2, colour: '#1e3769', near: 0.25 }); assert.match(letters.text, /5 pieces, 5 holes/, letters.text);
  const small = await call('picture', { file: 'logo.png', part: at2 }); assert.match(small.text, /Enlarged 5\.3 times/); assert.equal(small.png!.readUInt32BE(16), 480);
  const wide = await call('trace', { file: 'plan.svg', as: 'svg' }); assert.match(wide.text, /<svg/);
  const top = await call('see', { script: still, output: 'wall', beside: 'tall.png', fit: 'top' }); assert.match(top.text, /lies over x from -889 to 889, y from -500 to 305\d/);
  for (const fit of ['whole', 'width', 'height', 'cut']) { const r = await call('see', { script: still, output: 'wall', beside: 'tall.png', fit }); const m = new RegExp(`lies over x from ${num} to ${num}, y from ${num} to ${num}`).exec(r.text)!, w = +m[2]! - +m[1]!, h = +m[4]! - +m[3]!; assert.ok(Math.abs(h / w - 2) < 0.02, `${fit}: ${m[0]}`); assert.ok(Math.abs(fit === 'whole' || fit === 'height' ? h - 1000 : w - 1778) < 6, `${fit}: ${m[0]}`); }
  console.log(table.join('\n')); console.log(`part and whole differ by ${[d1, d2, d3, d4].map(d => d.toFixed(1)).join(', ')} of 255: 3D around, 3D part, filter, table\nall good`);
} finally { await end(); }
