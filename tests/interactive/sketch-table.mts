// The scale of a part of the table: the same thing must be as large in millimetres at each size. A row of discs of 10 mm, each 100 mm from the next, in a picture on the glass that is nearly as large as a picture can be.
//   node tests/interactive/sketch-table.mts [--out <folder>]
import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { openClient, rgb } from './eyes-client.mts';

const still = [{ look: true }], { ask, call, edit, end, table } = openClient('Scale', 'table');
const node = (id: string, use: string, more: object = {}) => ({ do: 'addNode', graph: 'root', id, node: { use: `artlux/${use}@1`, at: [0, 0], ...more } }), wire = (a: string, b: string) => ({ do: 'connect', graph: 'root', from: a, to: b });
const num = String.raw`(-?[\d.]+)`;
/** Where the white discs of one line stand, in mm, counted back from the pixels with what the answer says. */
const discs = (r: { text: string; png: Buffer | null }): { x: number; y: number; w: number; h: number }[] => {
  const m = new RegExp(`x = ${num} \\+ ${num} \\* pixels from the left, y = ${num} \\+ ${num} \\*`).exec(r.text)!, [x0, k, y0] = [+m[1]!, +m[2]!, +m[3]!], i = PNG.sync.read(r.png!), on = (x: number, y: number) => { const p = (y * i.width + x) * 4; return i.data[p]! > 128 && i.data[p + 1]! > 128 && i.data[p + 2]! > 128; }, seen = new Uint8Array(i.width * i.height), out: { x: number; y: number; w: number; h: number }[] = [];
  for (let s = 0; s < seen.length; s++) { if (seen[s] || !on(s % i.width, Math.floor(s / i.width))) continue; const l = [s]; seen[s] = 1; let a = i.width, b = 0, c = i.height, d = 0; for (let q; (q = l.pop()) !== undefined;) { const x = q % i.width, y = Math.floor(q / i.width); a = Math.min(a, x); b = Math.max(b, x + 1); c = Math.min(c, y); d = Math.max(d, y + 1); for (const [u, v] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) if (u >= 0 && v >= 0 && u < i.width && v < i.height && !seen[v * i.width + u] && on(u, v)) { seen[v * i.width + u] = 1; l.push(v * i.width + u); } } if (a > 0 && c > 0 && b < i.width && d < i.height) out.push({ x: x0 + (a + b) / 2 * k, y: y0 + (c + d) / 2 * k, w: (b - a) * k, h: (d - c) * k }); }
  return out;
};
try {
  await ask('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'sketch-test', version: '1' } });
  const W = 1660, H = 930, u = 1000 / H, list = (n: number) => Array.from({ length: n }, (_, i) => i), at = list(16).flatMap(i => list(9).map(j => ({ x: (80 + i * 100 - W / 2) * u, y: (65 + j * 100 - H / 2) * u })));
  await edit('A table with discs', [{ do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm: W, heightMm: H } }, node('disc', 'circle', { in: { Radius: 15 * u, At: at } }), node('sheet', 'renderer-2d', { set: { Size: 'Own', Width: 3840, Height: 2151 }, in: { Transparent: false, Background: rgb('#203040') } }), node('top', 'table', { set: { Output: 'table' } }), wire('disc.Layer', 'sheet.Layers'), wire('sheet.Picture', 'top.Background')]);
  const bad: string[] = [];
  for (const [part, width] of [[undefined, 1568], [{ x: 1145, y: 480, width: 550 }, 600], [{ x: 1145, y: 480, width: 550 }, 960], [{ x: 1145, y: 480, width: 1000 }, 1100], [{ x: 1145, y: 480, width: 800 }, 1200], [{ x: 500, y: 480, width: 800 }, 1400], [{ x: 830, y: 480, width: 800 }, 1568], [{ x: 830, y: 480, width: 300, height: 600 }, 700], [{ x: 1500, y: 800, width: 300 }, 1568], [{ x: 830, y: 465, width: 400 }, 480]] as const) {
    const r = await call('see', { script: still, output: 'table', width, ...(part && { part }) }), l = discs(r), off = l.map(d => Math.max(Math.abs(d.x - (80 + Math.round((d.x - 80) / 100) * 100)), Math.abs(d.y - (65 + Math.round((d.y - 65) / 100) * 100)), Math.abs(d.w - 30), Math.abs(d.h - 30))), worst = Math.max(...off), i = PNG.sync.read(r.png!), want = part ? Math.floor(part.width / 100) * Math.floor(((part as { height?: number }).height ?? part.width * H / W) / 100) * 0.5 : 144;
    console.log(`${part ? `${part.x}, ${part.y}, ${part.width}` : 'all'} at ${width}: ${i.width} x ${i.height}, ${l.length} discs, worst ${worst.toFixed(2)} mm`); if (l.length < want || worst > 3 + 2 * W / i.width * (part ? part.width / W : 1)) bad.push(JSON.stringify([part, width, l.length, worst]));
  }
  // The pucks, which no picture has: on wish, where they lie.
  const puck = [{ place: 1, at: [480, 465] }, { wait: 1 }, { look: true }], [bare, there] = [await call('see', { script: puck, output: 'table', part: { x: 480, y: 465, width: 200 }, width: 400 }), await call('see', { script: puck, output: 'table', part: { x: 480, y: 465, width: 200 }, width: 400, pucks: true })].map(r => PNG.sync.read(r.png!)), grey = (i: PNG, x: number) => { const p = (Math.round(i.height / 2) * i.width + x) * 4; return Math.max(Math.abs(i.data[p]! - 140), Math.abs(i.data[p + 1]! - 140), Math.abs(i.data[p + 2]! - 140)) < 25; };
  // 2 pixels for one mm: 70 mm are 140 pixels around the middle.
  assert.ok(grey(there!, 200 - 62) && grey(there!, 200 + 62) && !grey(there!, 200 - 80) && !grey(bare!, 200 - 62));
  console.log(table.join('\n')); assert.deepEqual(bad, []); console.log('all good');
} finally { await end(); }
