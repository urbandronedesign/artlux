// "Make it fit" without a browser: the arithmetic, what is written, the names, and what the document does with it. That a browser opens the pictures is proven in test/walk.cjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import type { Project, Weight } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { libraryPins } from '@artlux/ix-contracts';
import { fitPlan, fitted, lightName, noFit, originOf, roleOf, suggest } from '../src/fit.ts';
import { CannotFit, fitModel, fitPicture, looksNormal, shrink, toPng } from '../src/shrink.ts';
import type { Pixels, Tools } from '../src/shrink.ts';
import { usesByFile, usesOf } from '../src/uses.ts';

const pic = (width: number, height: number, f: (x: number, y: number) => number[]): Pixels => { const data = new Uint8Array(width * height * 4); for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(f(x, y), (y * width + x) * 4); return { width, height, data }; };
const at = (p: Pixels, x: number, y: number) => [...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];
/** Reads what toPng writes, with the zlib of node: another reader than the writer. */
function readPng(b: Uint8Array): Pixels {
  const v = Buffer.from(b), parts: Buffer[] = []; assert.equal(v.toString('hex', 0, 8), '89504e470d0a1a0a'); let width = 0, height = 0, n = 0;
  for (let p = 8; p < v.length;) { const l = v.readUInt32BE(p), t = v.toString('latin1', p + 4, p + 8), d = v.subarray(p + 8, p + 8 + l); if (t === 'IHDR') { width = d.readUInt32BE(0); height = d.readUInt32BE(4); n = d[9] === 6 ? 4 : 3; } if (t === 'IDAT') parts.push(d); p += l + 12; }
  const raw = inflateSync(Buffer.concat(parts)), wide = width * n, was = new Uint8Array(wide), data = new Uint8Array(width * height * 4).fill(255);
  for (let y = 0; y < height; y++) { const f = raw[y * (wide + 1)]!, now = new Uint8Array(wide); for (let i = 0; i < wide; i++) { const a = i < n ? 0 : now[i - n]!, up = was[i]!, c = i < n ? 0 : was[i - n]!, p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c); now[i] = raw[y * (wide + 1) + 1 + i]! + [0, a, up, a + up >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f]!; } was.set(now); for (let x = 0; x < width; x++) for (let k = 0; k < n; k++) data[(y * width + x) * 4 + k] = now[x * n + k]!; }
  return { width, height, data };
}
let opened = 0;
/** A "JPEG" of the test is its two first bytes and then a PNG. */
const tools: Tools = { open: async b => { opened++; return readPng(b[0] === 0xff ? b.subarray(2) : b); }, jpeg: async p => { const q = await toPng(p), o = new Uint8Array(q.length + 2); o.set([0xff, 0xd8]); o.set(q, 2); return o; } }, jpg = (p: Pixels) => tools.jpeg(p);

test('colours are added as light, numbers as numbers', () => {
  const p = pic(8, 8, x => { const v = x % 2 ? 255 : 0; return [v, v, v, 255]; });
  assert.deepEqual(at(shrink(p, 4, 4, 'colour'), 1, 2), [188, 188, 188, 255]); assert.deepEqual(at(shrink(p, 4, 4, 'numbers'), 1, 2), [128, 128, 128, 255]);
  // Sizes that do not go up in one another: nothing is lost and nothing is added.
  const q = shrink(pic(7, 5, x => [x * 30, 100, 0, 255]), 3, 2, 'numbers'), sum = (l: number[]) => l.reduce((a, b) => a + b, 0); assert.ok(Math.abs(sum([0, 1, 2].map(x => at(q, x, 0)[0]!)) / 3 - 90) < 1); assert.ok([0, 1, 2].every(x => [0, 1].every(y => at(q, x, y)[1] === 100)));
  assert.deepEqual(at(shrink(pic(1000, 10, () => [10, 20, 30, 255]), 256, 3, 'colour'), 255, 2), [10, 20, 30, 255]);
});
test('transparency is kept, and no dark border comes out of what lies hidden', () => {
  // A red thing on a ground that is wholly clear and black.
  const p = pic(64, 64, x => (x < 30 ? [255, 0, 0, 255] : [0, 0, 0, 0])), s = shrink(p, 16, 16, 'colour');
  assert.deepEqual(at(s, 0, 5), [255, 0, 0, 255]); assert.deepEqual(at(s, 7, 5), [255, 0, 0, 128]); assert.deepEqual(at(s, 8, 5), [255, 0, 0, 0]); assert.deepEqual(at(s, 15, 5), [0, 0, 0, 0]);
});
test('a normal is an arrow, and one long again', () => {
  const e = (v: number) => Math.round((v + 1) * 127.5), k = Math.SQRT1_2, p = pic(8, 8, x => (x % 2 ? [e(k), 128, e(k), 255] : [e(-k), 128, e(k), 255])), s = at(shrink(p, 4, 4, 'normal'), 1, 1);
  assert.ok(Math.abs(s[0]! - 128) <= 1 && Math.abs(s[1]! - 128) <= 1 && s[2]! >= 254, String(s)); assert.ok(looksNormal(p)); assert.ok(!looksNormal(pic(8, 8, x => [x * 30, 90, 40, 255]))); assert.ok(!looksNormal(pic(8, 8, () => [255, 255, 255, 255])));
  const many = shrink(pic(64, 64, (x, y) => { const a = x / 9, b = Math.sin(y / 7) * 0.6, z = Math.sqrt(1 - b * b); return [e(Math.sin(a) * 0.5 * z), e(b), e(Math.sqrt(Math.max(0, 1 - b * b - (Math.sin(a) * 0.5 * z) ** 2))), 255]; }), 20, 20, 'normal');
  for (let i = 0; i < many.data.length; i += 4) assert.ok(Math.abs(Math.hypot(...[0, 1, 2].map(j => many.data[i + j]! / 127.5 - 1)) - 1) < 0.02);
});
test('what is written is read again as it was, also nearly clear pixels', async () => {
  for (const p of [pic(37, 11, (x, y) => [x * 7 & 255, y * 23 & 255, x * y & 255, x * 3 & 255]), pic(9, 40, (x, y) => [x * y & 255, 200, y, 255]), pic(1, 1, () => [1, 2, 3, 0])]) assert.deepEqual(readPng(await toPng(p)), p);
});
test('a picture: its size, its kind, and nothing when it is small enough', async () => {
  const p = pic(600, 300, x => [x & 255, 0, 0, 255]), a = (await fitPicture(await toPng(p), 256, 'colour', tools))!; assert.equal(a.type, 'image/png'); const q = readPng(a.is); assert.deepEqual([q.width, q.height], [256, 128]);
  assert.equal((await fitPicture(await jpg(p), 256, 'colour', tools))!.type, 'image/jpeg'); assert.equal((await fitPicture(await jpg(p), 256, 'numbers', tools))!.type, 'image/png'); assert.equal(await fitPicture(await toPng(p), 1024, 'colour', tools), null);
  await assert.rejects(fitPicture(new Uint8Array(50), 256, 'colour', tools), (e: Error) => e instanceof CannotFit && /cannot be read/.test(e.message));
});

/** A model with one shape, and these pictures behind it. */
function glb(pictures: { bytes: Uint8Array; type?: string }[], material: object, more: Record<string, unknown> = {}): Uint8Array {
  const points = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer), all = [points, ...pictures.map(p => Buffer.from(p.bytes))], pad = (b: Buffer, by: number) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, by)]); let at = 0;
  const bufferViews = all.map(b => { const v = { buffer: 0, byteOffset: at, byteLength: b.length }; at += pad(b, 0).length; return v; }), bin = Buffer.concat(all.map(b => pad(b, 0)));
  const plan = pad(Buffer.from(JSON.stringify({ asset: { version: '2.0', extras: { made: 'é' } }, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'Body' }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }], bufferViews, images: pictures.map((p, i) => ({ bufferView: i + 1, mimeType: p.type ?? 'image/png' })), textures: pictures.map((_, source) => ({ source })), buffers: [{ byteLength: bin.length }], materials: [material], ...more })), 32);
  const u = (...l: number[]) => { const b = Buffer.alloc(l.length * 4); l.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };
  return new Uint8Array(Buffer.concat([u(0x46546c67, 2, 28 + plan.length + bin.length, plan.length, 0x4e4f534a), plan, u(bin.length, 0x004e4942), bin]));
}
function read(b: Uint8Array) { const v = Buffer.from(b), n = v.readUInt32LE(12), plan = JSON.parse(v.toString('utf8', 20, 20 + n)), bin = v.subarray(28 + n); assert.equal(v.readUInt32LE(8), v.length); assert.equal(v.readUInt32LE(20 + n), bin.length); return { plan, view: (i: number) => { const x = plan.bufferViews[i]; assert.ok(x.byteOffset + x.byteLength <= bin.length); return new Uint8Array(bin.subarray(x.byteOffset, x.byteOffset + x.byteLength)); } }; }
test('a model with three pictures, two of them the same: each is made once, and the shape goes over as it was', async () => {
  const colour = pic(512, 512, x => (x % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255])), e = await toPng(colour), bumps = await toPng(pic(512, 256, x => (x % 2 ? [218, 128, 218, 255] : [37, 128, 218, 255])));
  const was = glb([{ bytes: e }, { bytes: e }, { bytes: bumps }], { pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, emissiveTexture: { index: 1 }, normalTexture: { index: 2 } }); opened = 0; const steps: number[] = [], now = read((await fitModel(was, 256, tools, d => { steps.push(d); }))!), old = read(was);
  assert.equal(opened, 2); assert.deepEqual(steps, [0, 1, 2, 3]); assert.deepEqual(now.view(0), old.view(0)); assert.deepEqual(now.view(1), now.view(2));
  const a = readPng(now.view(1)), n = readPng(now.view(3)); assert.deepEqual([a.width, a.height, ...at(a, 9, 9)], [256, 256, 188, 188, 188, 255]); assert.deepEqual([n.width, n.height], [256, 128]); assert.ok(at(n, 5, 5)[2]! >= 254);
  const { bufferViews: _a, buffers: _b, ...x } = now.plan, { bufferViews: _c, buffers: _d, ...y } = old.plan; assert.deepEqual(x, y); assert.equal(await fitModel(was, 512, tools), null);
});
test('the same picture as colour and as numbers is two; a WebP becomes a PNG that every program knows; packed shapes keep their bytes', async () => {
  const e = await toPng(pic(512, 512, x => (x % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255]))), two = read((await fitModel(glb([{ bytes: e }, { bytes: e }], { pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 1 } } }), 256, tools))!);
  assert.equal(at(readPng(two.view(1)), 3, 3)[0], 188); assert.equal(at(readPng(two.view(2)), 3, 3)[0], 128);
  const w = read((await fitModel(glb([{ bytes: e, type: 'image/webp' }], { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }, { textures: [{ extensions: { EXT_texture_webp: { source: 0 } } }], extensionsUsed: ['EXT_texture_webp', 'KHR_lights_punctual'], extensionsRequired: ['EXT_texture_webp'] }), 256, tools))!);
  assert.deepEqual([w.plan.textures, w.plan.images[0].mimeType, w.plan.extensionsUsed, w.plan.extensionsRequired], [[{ source: 0 }], 'image/png', ['KHR_lights_punctual'], undefined]);
  // As gltfpack writes it: the view points into a body that is not there, its packed bytes lie in ours.
  const b = glb([{ bytes: e }], { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }), r = read(b), n = Buffer.from(b).readUInt32LE(12), plan = r.plan; plan.bufferViews[0] = { buffer: 1, byteOffset: 0, byteLength: 72, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: 4, byteLength: 32, byteStride: 12, count: 3, mode: 'ATTRIBUTES' } } }; plan.buffers.push({ byteLength: 72 });
  let j = Buffer.from(JSON.stringify(plan)); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]); const bin = Buffer.from(b).subarray(20 + n), top = Buffer.from(b).subarray(0, 20); top.writeUInt32LE(j.length, 12); top.writeUInt32LE(20 + j.length + bin.length, 8);
  const packed = (await fitModel(new Uint8Array(Buffer.concat([top, j, bin])), 256, tools))!, m = read(packed), s = m.plan.bufferViews[0].extensions.EXT_meshopt_compression, body = Buffer.from(packed).subarray(28 + Buffer.from(packed).readUInt32LE(12)); assert.deepEqual([...body.subarray(s.byteOffset, s.byteOffset + 32)], [...r.view(0).subarray(4, 36)]); assert.deepEqual([m.plan.bufferViews[0].buffer, m.plan.bufferViews[0].byteLength], [1, 72]);
});
test('a broken model says what is wrong, and nothing comes out', async () => {
  const e = await toPng(pic(512, 512, () => [1, 2, 3, 255])), good = glb([{ bytes: e }], { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }), bad = (b: Uint8Array, say: RegExp) => assert.rejects(fitModel(b, 256, tools), (x: Error) => x instanceof CannotFit && say.test(x.message));
  await bad(new Uint8Array(4), /no \.glb/); await bad(good.subarray(0, 60), /not complete/); await bad(good.subarray(0, good.length - 40), /not complete/); await bad(glb([{ bytes: new Uint8Array(80) }], { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }), /cannot be read/); await bad(glb([{ bytes: e, type: 'image/ktx2' }], { pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }), /KTX2/);
});
test('the name says where it comes from, and the way back', () => {
  assert.equal(lightName('assets/a/gull.glb', 512, 'colour'), 'assets/a/gull (512).glb'); assert.equal(lightName('assets/sea.jpg', 512, 'colour'), 'assets/sea (512).jpg'); assert.equal(lightName('assets/sea.jpg', 512, 'normal'), 'assets/sea.jpg (512).png'); assert.equal(lightName('assets/sea.webp', 256, 'colour'), 'assets/sea.webp (256).png');
  for (const [l, o] of [['assets/a/gull (512).glb', 'assets/a/gull.glb'], ['assets/sea (512)-2.jpg', 'assets/sea.jpg'], ['assets/sea.jpg (512).png', 'assets/sea.jpg']] as const) assert.equal(originOf(l)?.file, o); for (const f of ['assets/sea.jpg', 'assets/sea (3).jpg', 'assets/sea (2024).jpg']) assert.equal(originOf(f), null);
  assert.match(noFit('assets/x.hdr')!, /not|cannot/); assert.match(noFit('assets/x.gltf')!, /glb/); assert.equal(noFit('assets/x.GLB'), null); assert.deepEqual(fitted({ width: 4096, height: 1 }, 256), { width: 256, height: 1 });
});
const node = (use: string, File?: string, v: Record<string, unknown> = {}) => ({ use: `artlux/${use}@1`, at: [0, 0] as [number, number], ...(File && { set: { File } }), in: Object.fromEntries(Object.entries(v).map(([k, value]) => [k, { value }])) });
const piece = (nodes: object, wires: string[] = []): Project => ({ format: 1, name: 'Birds', channels: {}, blocks: {}, pucks: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 } } }, root: { nodes, wires: wires.map(w => { const [a, b] = w.split(' > ').map(x => x.split('.')); return { from: a, to: b }; }) } } as unknown as Project);
test('all uses take the light one in one step, code keeps the original, and the way back gives the piece as it was', () => {
  const p = piece({ a: node('model-file', 'assets/Gull.glb'), b: node('model-file', 'assets/gull.glb'), c: { ...node('three'), set: { Code: "assets.model('gull.glb')", Pins: '' } } }), plan = fitPlan(p, 'assets/gull.glb', 512, () => true); assert.deepEqual([plan.from, plan.to, plan.uses.length, plan.code.length], ['assets/gull.glb', 'assets/gull (512).glb', 2, 1]);
  const r = applyEdits(p, plan.edits, libraryPins); assert.ok(r.ok); assert.deepEqual(usesOf(r.project).map(u => u.file).sort(), ['assets/gull (512).glb', 'assets/gull (512).glb', 'assets/gull.glb']);
  // Again, from the light one: it is made from the original, not from what has lost something already.
  const again = fitPlan(r.project, 'assets/gull (512).glb', 256, () => true); assert.deepEqual([again.from, again.to], ['assets/gull.glb', 'assets/gull (256).glb']); assert.equal(fitPlan(r.project, 'assets/gull (512).glb', 256, () => false).from, 'assets/gull (512).glb');
});
test('what a picture is for comes from its wires; the size from how large it is seen', () => {
  const p = piece({ i: node('image-file', 'assets/n.png'), j: node('image-file', 'assets/c.png'), m: node('pbr-material'), g: node('model-file', 'assets/gull.glb', { Size: 200 }), eye: node('camera', undefined, { X: 0, Y: 0, Z: 1207, 'Target X': 0, 'Target Y': 0, 'Target Z': 0, Angle: 45 }), v: node('renderer-3d') }, ['i.Picture > m.Normal Map', 'j.Picture > m.Picture', 'g.Entity > v.Scene', 'eye.Camera > v.Camera']), by = usesByFile(usesOf(p));
  assert.equal(roleOf(p, by.get('assets/n.png')!), 'normal'); assert.equal(roleOf(p, by.get('assets/c.png')!), 'colour'); assert.equal(roleOf(p, []), 'colour');
  const w = (n: number): Weight => ({ pictures: [{ key: 'a', width: n, height: n }] }), g = by.get('assets/gull.glb')!; const s = suggest(p, w(2048), g)!; assert.deepEqual([s.edge, s.to, Math.round(s.px!), s.sure], [2048, 512, 216, true]); assert.equal(suggest(p, w(512), g), null); assert.equal(suggest(p, w(4096), []), null);
  assert.deepEqual([suggest(p, w(1200), by.get('assets/n.png')!)?.to, suggest(p, w(1200), by.get('assets/n.png')!)?.sure], [1024, false]);
});
