// By hand, beside the REAL native engine (once, not as a server, on the processor): node packages/ix-browser/test/pictures.mts [path of artlux-engine.exe]
// The same cases through both, compared point by point: warp, curve, soft edge, colours of the machine, masks, objects, calibration. The limit stands in plans/artlux-interactive/browser-output.md. IX_TMP: keep the pictures there.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { alone } from './alone.mts';
import type { Case } from './page/draw.ts';

process.env.ARTLUX_NVWARP_PRETEND = '1';
const exe = process.argv[2] ?? process.env.ARTLUX_ENGINE ?? 'engine/target/release/artlux-engine.exe', W = 640, H = 360, keep = process.env.IX_TMP, dir = keep ?? mkdtempSync(join(tmpdir(), 'ix-pictures-')); mkdirSync(dir, { recursive: true });
const STEP = 3, SHARE = 0.005, EDGE = 64, MEAN = 0.5;
function png(w: number, h: number, px: Uint8Array): Buffer {
  const part = (t: string, b: Buffer) => { const x = Buffer.concat([Buffer.from(t), b]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(b.length); c.writeUInt32BE(crc32(x)); return Buffer.concat([n, x, c]); }, head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  const rows = Buffer.alloc(h * (w * 4 + 1)); for (let y = 0; y < h; y++) rows.set(px.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', deflateSync(rows)), part('IEND', Buffer.alloc(0))]);
}
/** Soft colours, a fine pattern and hard lines: what blurs, and what shifts, is seen. */
const chart = (w: number, h: number, k: number) => { const px = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set([x * 255 / (w - 1), k ? 200 - y * 200 / h : y * 255 / (h - 1), (x >> 4 ^ y >> 4) & 1 ? 230 : 30, 255].map(Math.round), (y * w + x) * 4); return png(w, h, px); };
writeFileSync(join(dir, 'a.png'), chart(1280, 720, 0)); writeFileSync(join(dir, 'b.png'), chart(320, 200, 1));
const pin = (...p: [number, number][]) => ({ tl: p[0], tr: p[1], br: p[2], bl: p[3] }), slanted = pin([0.08, 0.05], [0.9, 0.15], [0.97, 0.93], [0.02, 0.8]);
const net = { points: Array.from({ length: 16 }, (_, i) => { const u = i % 4 / 3, v = (i >> 2) / 3; return [0.05 + 0.9 * u + 0.05 * Math.sin(v * 3), 0.08 + 0.84 * v + 0.07 * Math.sin(u * 5)]; }) }, edge = { left: 0.2, right: 0.1, top: 0.15, bottom: 0, gamma: 1.8 };
const mask = { polys: [[[0.1, 0.1], [0.8, 0.2], [0.5, 0.9]], [[0.6, 0.5], [0.95, 0.5], [0.95, 0.95], [0.6, 0.95]]], keep: true }, machine = { gamma: 1.3, colorGain: [1, 0.8, 0.6], blackLift: [0.05, 0.04, 0.03] };
{ // A calibration file: a picture turned a little, with places that get nothing. And one that says how much each point shows, with a map of the light.
  const w = 320, h = 180, uv = new Float32Array(w * h * 3), part = new Float32Array(w * h * 3), light = new Uint8Array(64 * 36);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = x / w - 0.5, Y = y / h - 0.5, u = 0.5 + X * 1.1 + Y * 0.2, v = 0.5 - X * 0.15 + Y * 1.05, i = (y * w + x) * 3, on = Math.hypot(X, Y * 0.7) < 0.45 && u >= 0 && u <= 1 && v >= 0 && v <= 1; uv.set(on ? [u, v, 1] : [NaN, NaN, NaN], i); part.set(on ? [u, v, x < 40 ? x / 40 : 1] : [NaN, NaN, NaN], i); }
  for (let i = 0; i < light.length; i++) light[i] = 255 - (i % 64) * 3;
  writeFileSync(join(dir, 'uv.bin'), Buffer.from(uv.buffer)); writeFileSync(join(dir, 'part.bin'), Buffer.from(part.buffer)); writeFileSync(join(dir, 'light.bin'), light);
}
const A = 'a.png', B = 'b.png', two = [{ id: 'back', picture: A, cornerPin: slanted, softEdge: edge }, { id: 'front', picture: B, cornerPin: pin([0.4, 0.3], [0.85, 0.25], [0.8, 0.75], [0.45, 0.8]) }];
const cases: Case[] = [
  { name: 'as it is', output: {} }, { name: 'corners', output: { cornerPin: slanted } }, { name: 'curve', output: { warp: net } }, { name: 'soft edge', output: { softEdge: edge } }, { name: 'corners, soft edge, colours of the machine', output: { cornerPin: slanted, softEdge: edge, ...machine } },
  { name: 'mask', output: { cornerPin: slanted, projMask: mask } }, { name: 'mask turned round, on a curve', output: { warp: net, projMask: { ...mask, keep: false } } },
  { name: 'two objects', output: {}, pieces: two }, { name: 'two objects, colours of the machine', output: machine, pieces: two }, { name: 'one object', output: machine, pieces: [two[0]!] },
  { name: 'objects with mask, part and half light', output: {}, pieces: [{ ...two[0]!, mask }, { ...two[1]!, opacity: 0.5, crop: [0.25, 0.1, 0.5, 0.6] }, { id: 'curve', picture: A, warp: net, opacity: 0.3 }] },
  { name: 'an object that is wrong', output: {}, pieces: [two[0]!, { id: 'x', picture: B, crop: [0, 0, 2, 1] }] }, { name: 'no object', output: machine, pieces: [] },
  { name: 'calibration file', output: {}, baked: { w: 320, h: 180, uv: 'uv.bin' } }, { name: 'calibration file with its light', output: machine, baked: { w: 320, h: 180, uv: 'part.bin', alpha: { w: 64, h: 36, file: 'light.bin' } } }, { name: 'calibration file and a mask', output: { projMask: mask, softEdge: edge }, baked: { w: 320, h: 180, uv: 'uv.bin' } },
];
const at = (to: (f: string) => string) => JSON.stringify({ width: W, height: H, picture: to(A), cases: cases.map(c => ({ ...c, ...c.pieces && { pieces: c.pieces.map(p => ({ ...p, picture: to(p.picture as string) })) }, ...c.baked && { baked: { ...c.baked, uv: to(c.baked.uv), ...c.baked.alpha && { alpha: { ...c.baked.alpha, file: to(c.baked.alpha.file) } } } } })) });
writeFileSync(join(dir, 'in.json'), at(f => join(dir, f)));
// The answer of the engine is kept with the pictures, and taken again for the same cases: it runs once.
const asked = readFileSync(join(dir, 'in.json'), 'utf8'), same = existsSync(join(dir, 'asked.json')) && readFileSync(join(dir, 'asked.json'), 'utf8') === asked && existsSync(join(dir, 'out.json'));
if (!same) {
  alone();
  const r = spawnSync(exe, ['--project-once', join(dir, 'in.json'), join(dir, 'out.json'), '--allow-software', '--software'], { encoding: 'utf8', windowsHide: true });
  if (r.status) { console.log(r.error ?? r.stderr); process.exit(1); }
  writeFileSync(join(dir, 'asked.json'), asked);
}
type Out = { name: string; rgba: string; why?: object }[];
const native = JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8')) as { adapter: string; cases: Out };
const { open } = createRequire(import.meta.url)('./window.cjs') as { open(page: string, files: string): Promise<{ run(f: string, ...a: unknown[]): Promise<any>; errors: string[]; stop(): Promise<void> }> };
const w = await open('draw.html', dir); let bad = 0;
try {
  console.log(`native: ${native.adapter}\nbrowser: ${await w.run('window.adapter')}`);
  const mine = await w.run('window.draw', JSON.parse(at(f => `/files/${f}`))) as Out;
  native.cases.forEach((n, i) => {
    const m = mine[i]!, a = Buffer.from(n.rgba, 'base64'), b = Buffer.from(m.rgba, 'base64'); let over = 0, most = 0, sum = 0, lit = 0;
    for (let k = 0; k < a.length; k += 4) { let d = 0; for (let c = 0; c < 3; c++) { const x = Math.abs(a[k + c]! - b[k + c]!); sum += x; d = Math.max(d, x); lit += a[k + c]!; } if (d > STEP) over++; most = Math.max(most, d); }
    const share = over / (W * H), mean = sum / (W * H * 3), good = a.length === b.length && share <= SHARE && most <= EDGE && mean <= MEAN && JSON.stringify(n.why ?? {}) === JSON.stringify(m.why ?? {}); if (!good) bad++;
    console.log(`${good ? 'ok  ' : 'FAIL'} ${n.name}: more than ${STEP} of 255 apart in ${(share * 100).toFixed(3)} %, at most ${most}, on average ${mean.toFixed(4)}${lit ? '' : ' (black)'}${n.why && Object.keys(n.why).length ? `, left out: ${JSON.stringify(m.why)}` : ''}`);
    if (keep) { writeFileSync(join(keep, `${i}-native.png`), png(W, H, a)); writeFileSync(join(keep, `${i}-browser.png`), png(W, H, b)); }
  });
  if (w.errors.length) { bad++; console.log(w.errors.join('\n')); }
} finally { await w.stop(); if (!keep) rmSync(dir, { recursive: true, force: true }); }
console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
