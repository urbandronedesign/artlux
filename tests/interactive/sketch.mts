// A sketch becomes a piece, played as an assistant would do it, with no model: only the tools over stdio (scripts/ix-mcp-eyes.mts), and a reader that decides from their words alone.
// It takes the reference, traces one shape, draws the others by hand with two faults in them (a wrong place, a wrong colour), finds both in what `see` says, repairs them and compares again. Then the same on the table, close to one node, and what is refused.
//   node tests/interactive/sketch.mts [--out <folder>]
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { openClient, rgb } from './eyes-client.mts';

// ── the sketch: 1200 x 800, on paper, for a screen of 16:9. What is drawn is thought in the units of that screen ──
type Ink = (x: number, y: number) => string | null;
const hillTop = (x: number) => 90 - 210 * Math.exp(-(((x + 420) / 330) ** 2)) - 120 * Math.exp(-(((x - 60) / 260) ** 2)), inBird = (bx: number, by: number, x: number, y: number) => { const u = Math.abs(x - bx); return u < 34 && Math.abs(y - (by - 14 * Math.sin(u / 34 * Math.PI))) < 3.5; };
const inks: Ink[] = [(_x, y) => (y > 90 ? '#2f6fa8' : null), (x, y) => (y > hillTop(x) && y < 92 ? '#5c9a4a' : null), (x, y) => (Math.hypot(x - 610, y + 320) < 80 ? '#f2b632' : null),
  (x, y) => (x > 330 && x < 530 && y > -60 && y < 92 ? '#efe2c4' : null), (x, y) => (y > -160 && y <= -60 && Math.abs(x - 430) < (y + 160) * 1.3 ? '#c0392b' : null), (x, y) => (x > 405 && x < 455 && y > 10 && y < 92 ? '#6b4423' : null),
  (x, y) => (y > 250 && y < 320 && Math.abs(x + 250) < 150 - (y - 250) * 0.8 ? '#7a4a21' : null), (x, y) => (y > 60 && y < 240 && x > -245 && x < -245 + (y - 60) * 0.7 ? '#f7f3ea' : null),
  (x, y) => ([[-120, -330], [0, -380], [110, -310]].some(([a, b]) => inBird(a!, b!, x, y)) ? '#2b2b2b' : null)];
function sketch(): Buffer {
  const w = 1200, h = 800, p = new PNG({ width: w, height: h }), k = 1777.78 / w; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = [0, 0, 0], grain = rnd() * 7; for (const [a, b] of [[.25, .25], [.75, .25], [.25, .75], [.75, .75]]) { const u = (x + a! - w / 2) * k, v = (y + b! - h / 2) * k; let c = '#cfe6f2'; for (const f of inks) c = f(u, v) ?? c; for (let j = 0; j < 3; j++) s[j]! += parseInt(c.slice(1 + 2 * j, 3 + 2 * j), 16) / 4; } for (let j = 0; j < 3; j++) p.data[(y * w + x) * 4 + j] = Math.min(255, Math.max(0, s[j]! + grain)); p.data[(y * w + x) * 4 + 3] = 255; }
  return PNG.sync.write(p);
}

const { ask, call, edit, put, end, spent, table, out } = openClient('Harbour');
/** A shape of one colour at a place, as an assistant writes it. */
const shape = (id: string, d: string, colour: string, x: number, y: number, row: number, line = 0) => [{ do: 'addNode', graph: 'root', id, node: { use: 'artlux/path@1', name: id, at: [600, row * 260], in: { 'SVG Path': d } } }, { do: 'addNode', graph: 'root', id: `${id}At`, node: { use: 'artlux/transform-2d@1', at: [300, row * 260], in: { 'Translate X': x, 'Translate Y': y } } }, { do: 'addNode', graph: 'root', id: `${id}Ink`, node: line ? { use: 'artlux/stroke@1', at: [300, row * 260 + 130], in: { Colour: rgb(colour), Width: line } } : { use: 'artlux/fill-paint@1', at: [300, row * 260 + 130], in: { Colour: rgb(colour) } } },
  { do: 'connect', graph: 'root', from: `${id}At.Transform`, to: `${id}.Transform` }, { do: 'connect', graph: 'root', from: `${id}Ink.Paint`, to: `${id}.Paint` }, { do: 'connect', graph: 'root', from: `${id}.Layer`, to: 'sheet.Layers' }];
const num = String.raw`(-?[\d.]+)`, places = (t: string) => t.split('\n').flatMap(l => { const m = new RegExp(`^- (\\d+)\\. (?:middle ${num}, ${num}, ${num} wide, ${num} high: the sketch has (#\\w+) .*the piece (#\\w+))`).exec(l), z = new RegExp(`in the piece middle ${num}, ${num}.*To put it right: x ([-+]) ${num}, y ([-+]) ${num}\\. The sketch has (#\\w+)`).exec(l); return m ? [{ kind: 'colour' as const, x: +m[2]!, y: +m[3]!, w: +m[4]!, h: +m[5]!, sketch: m[6]!, piece: m[7]! }] : z ? [{ kind: 'place' as const, x: +z[1]!, y: +z[2]!, dx: +`${z[3]}${z[4]}`, dy: +`${z[5]}${z[6]}`, sketch: z[7]! }] : []; });
const still = [{ look: true }];

try {
  const hello = await ask('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'sketch-test', version: '1' } }), { tools } = (await ask('tools/list', {})).result; for (const t of ['see', 'picture', 'trace']) assert.ok(tools.some((x: any) => x.name === t), t);
  console.log(`tool list: ${JSON.stringify(tools).length} letters, see ${JSON.stringify(tools.find((t: any) => t.name === 'see')).length}, picture ${JSON.stringify(tools.find((t: any) => t.name === 'picture')).length}, trace ${JSON.stringify(tools.find((t: any) => t.name === 'trace')).length}; instructions ${hello.result.instructions.length}`);
  const given = sketch(); put('assets/.references/harbour.png', given); if (out) writeFileSync(join(out, '00-sketch.png'), given);

  const seen = await call('look', {}); assert.match(seen.text, /## sketches to build from.*\n"assets\/\.references\/harbour\.png"/); assert.doesNotMatch((await call('look', { at: ['assets'] })).text.split('## sketches')[0]!, /harbour/);
  const first = await call('picture', { file: 'harbour.png' }); assert.match(first.text, /1200 x 800 pixels/); assert.match(first.text, /blue/); assert.ok(first.png);
  await call('picture', { file: 'harbour.png', part: { x: 0, y: -300, width: 400 }, width: 400 });
  await edit('An empty sheet on the wall', [{ do: 'setOutput', id: 'wall', output: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } }, { do: 'addNode', graph: 'root', id: 'sheet', node: { use: 'artlux/renderer-2d@1', at: [1000, 0], in: { Transparent: false, Background: rgb('#cfe6f2') } } }, { do: 'addNode', graph: 'root', id: 'wall', node: { use: 'artlux/screen@1', at: [1400, 0], set: { Output: 'wall' } } }, { do: 'connect', graph: 'root', from: 'sheet.Picture', to: 'wall.Picture' }]);

  // One large clear shape is traced, for the place where the sketch will lie over the screen.
  const green = /(#[0-9a-f]{6}) \((?:light |dark )?green\)/.exec(first.text)![1]!, hill = await call('trace', { file: 'harbour.png', colour: green, output: 'wall', fit: 'cut' }), [, x, y] = new RegExp(`middle ${num}, ${num}`).exec(hill.text)!, d = /\n\s*(M\S.*z)/.exec(hill.text)![1]!; assert.ok(d.length < 600, `${d.length}`);
  const birds = await call('trace', { file: 'harbour.png', part: { x: 0, y: -290, width: 330, height: 120 }, output: 'wall', fit: 'cut' }); assert.match(birds.text, /DRAW ANEW/);
  // The others by hand: the boat stands wrong, and the roof has the wrong colour.
  await edit('The harbour of the sketch', [...shape('sea', 'M-890-210L890-210 890 210-890 210Z', '#2f6fa8', 0, 300, 0), ...shape('hill', d, green, +x!, +y!, 1), ...shape('sun', 'M-80 0A80 80 0 1 1 80 0A80 80 0 1 1-80 0Z', '#f2b632', 610, -320, 2), ...shape('walls', 'M-100-76L100-76 100 76-100 76Z', '#efe2c4', 430, 16, 3), ...shape('roof', 'M0-50L130 50-130 50Z', '#3b7dd8', 430, -110, 4), ...shape('door', 'M-25-41L25-41 25 41-25 41Z', '#6b4423', 430, 51, 5),
    ...shape('hull', 'M-150-35L150-35 94 35-94 35Z', '#7a4a21', 90, 300, 6), ...shape('sail', 'M-63-90L63 90-63 90Z', '#f7f3ea', -182, 150, 7), ...['birdA', 'birdB', 'birdC'].flatMap((b, k) => shape(b, 'M-33 0Q-16-26 0 0Q16-26 33 0', '#2b2b2b', [-120, 0, 110][k]!, [-330, -380, -310][k]!, 8 + k, 7))]);
  const sheet = await call('see', { script: still }); assert.ok(sheet.png);
  const wrong = await call('see', { script: still, beside: 'harbour.png', fit: 'cut' }), l = places(wrong.text), roof = l.find(q => q.kind === 'colour'), boat = l.find(q => q.kind === 'place'); assert.ok(roof && boat, wrong.text);
  assert.ok(Math.abs(roof.x - 430) < 12 && Math.abs(roof.y + 110) < 12, JSON.stringify(roof)); assert.ok(boat.kind === 'place' && Math.abs(boat.dx + 340) < 12 && Math.abs(boat.dy + 15) < 12, JSON.stringify(boat));
  // Which nodes these are, the assistant knows: it has put them there. The nearest one is taken.
  const text = (await call('look', { at: ['root/hullAt', 'root/roofInk'] })).text; assert.match(text, /Translate X/);
  await edit('The boat and the roof as in the sketch', [{ do: 'setInput', graph: 'root', id: 'hullAt', name: 'Translate X', input: 90 + boat.dx }, { do: 'setInput', graph: 'root', id: 'hullAt', name: 'Translate Y', input: 300 + boat.dy }, { do: 'setInput', graph: 'root', id: 'roofInk', name: 'Colour', input: rgb(roof.sketch) }]);
  const right = await call('see', { script: still, beside: 'harbour.png', fit: 'cut' }), left = places(right.text); assert.ok(left.every(q => q.kind === 'colour' && q.w * q.h < 2500), right.text);
  const share = (t: string) => /differ clearly in (less than 1|\d+) %/.exec(t)?.[1] ?? '0'; console.log(`differs in ${share(wrong.text)} % before, ${share(right.text)} % after`);
  await call('see', { script: still, beside: 'harbour.png', fit: 'cut', mark: 'outline', width: 960 }); await call('see', { script: still, beside: 'harbour.png', fit: 'cut', mark: 'difference' });
  const main = { ...spent }; console.log(table.join('\n')); console.log(`THE TALK: ${main.calls} calls, ${main.sent} letters sent, ${main.letters} back, ${main.pictures} pictures with ${Math.round(main.bytes / 1000)} KB, about ${main.tokens} tokens for them`);

  // ── close: really drawn, and the place is right ──
  const bird = await call('see', { script: still, around: 'root/birdB', space: 0.5, width: 800 }); assert.match(bird.text, /root\/birdB is seen here: middle -?[\d.]+, -3\d\d/); const p = PNG.sync.read(bird.png!); assert.equal(p.width, 800);
  // Sharp: from ink to sky in 3 pixels. A picture of the screen made larger would take ten.
  let soft = 0, k = Math.floor(p.height * 0.55); for (let q = 0; q < p.width; q++) { const v = p.data[(k * p.width + q) * 4]!; if (v > 70 && v < 180) soft++; } assert.ok(soft < 24, `${soft} soft pixels in a row`);
  const hull = await call('see', { script: still, part: { x: -250, y: 285, width: 100 }, width: 640 }); assert.match(hull.text, /x from -300 to -200/); assert.match(hull.text, /One flat colour fills this part: #742/);
  const big = await call('see', { script: still, width: 1568 }); assert.match(big.text, /all of it/);

  // ── the table: millimetres, the same tools ──
  await edit('The same on the table', [{ do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 } }, { do: 'addNode', graph: 'root', id: 'top', node: { use: 'artlux/table@1', at: [1400, 400], set: { Output: 'table' } } }, { do: 'connect', graph: 'root', from: 'sheet.Picture', to: 'top.Background' }]);
  await call('see', { script: still }); const t = await call('see', { script: still, output: 'table', beside: 'harbour.png', fit: 'cut' }); assert.match(t.text, / mm/); assert.ok(places(t.text).every(q => q.kind === 'colour'), t.text);
  const near = await call('see', { script: still, output: 'table', around: 'root/roof', width: 600 }); assert.match(near.text, /root\/roof is seen here: middle 12\d\d, 3[56]\d/); const tight = await call('see', { script: still, output: 'table', part: { x: 1230, y: 363, width: 200, height: 120 }, width: 480 }); assert.match(tight.text, /x from 1130 to 1330/);

  // ── what is refused, in words ──
  assert.match((await call('see', { beside: 'nobody.png', output: 'wall' }, 'no')).text, /Sketches: "harbour\.png"/); assert.match((await call('see', { part: { x: 0, y: 0, width: 100 } }, 'no')).text, /Say "output"/); assert.match((await call('see', { output: 'wall', part: { x: 9000, y: 0, width: 100 } }, 'no')).text, /outside of the picture/);
  assert.match((await call('see', { output: 'wall', around: 'root/sheetless' }, 'no')).text, /sheetless/); assert.match((await call('trace', { file: 'harbour.png', colour: '#ff00ff' }, 'no')).text, /main colours/);
  const use = await edit('A sketch as content', [{ do: 'addNode', graph: 'root', id: 'cheat', node: { use: 'artlux/image-file@1', at: [0, 3000], set: { File: 'assets/.references/harbour.png' } } }, { do: 'disconnect', graph: 'root', from: 'sheet.Picture', to: 'wall.Picture' }, { do: 'connect', graph: 'root', from: 'cheat.Picture', to: 'wall.Picture' }]); assert.match(use.text, /sketch to build from/);
  const black = await call('see', { script: still, output: 'wall' }); assert.match(black.text, /NOTHING TO SEE/); assert.match(black.text, /sketch to build from/);
  console.log(table.slice(main.calls).join('\n')); console.log('all good');
} finally { await end(); }
