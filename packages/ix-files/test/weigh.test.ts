// What a file costs on the graphics card, out of the file alone. The files are made up here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pictureSize, weighFile, weighFiles } from '../src/index.ts';
import { glb, jpg, png, webp } from './heavy.ts';

async function folder(files: Record<string, Buffer | string>, f: (root: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), 'ix-weigh-'));
  try { await mkdir(join(root, 'assets')); for (const [k, b] of Object.entries(files)) await writeFile(join(root, 'assets', k), b); await f(root); } finally { await rm(root, { recursive: true, force: true }); }
}
test('width and height of png, jpg and webp; what is broken has none', () => {
  for (const b of [png(2048, 1024), jpg(2048, 1024), webp(2048, 1024)]) assert.deepEqual(pictureSize(b), { width: 2048, height: 1024 });
  for (const b of [Buffer.alloc(0), Buffer.from('hello'), jpg(20, 20).subarray(0, 12), png(0, 5), Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]), Buffer.alloc(40)])]) assert.equal(pictureSize(b), null);
});
test('a model: its triangles, and only the pictures that its material uses, each once', () => folder({
  'gull.glb': glb(409, [png(2048, 2048, 1), png(1024, 1024, 2)], [png(4096, 4096, 3)]), 'twice.glb': glb(1, [png(512, 512), png(256, 256), png(256, 256)]), 'plain.glb': glb(12, []),
  'both.glb': glb(1, [png(512, 512), png(512, 512)]),
}, async root => {
  const w = await weighFiles(root, ['assets/gull.glb', 'assets/twice.glb', 'assets/plain.glb', 'assets/both.glb']);
  assert.equal(w['assets/gull.glb']!.triangles, 409); assert.deepEqual(w['assets/gull.glb']!.pictures.map(p => [p.width, p.height]), [[2048, 2048], [1024, 1024]]);
  assert.equal(w['assets/twice.glb']!.pictures.length, 2, 'normal and roughness are the same numbers');
  assert.equal(w['assets/both.glb']!.pictures.length, 2, 'as colour and as numbers it lies there twice');
  assert.deepEqual(w['assets/plain.glb'], { triangles: 12, pieces: 1, pictures: [] });
}));
test('a model says its longest side in metres, with what its node does to it; bones say nothing', () => folder({
  'boat.glb': glb(1, [], [], [2, 1, 8]), 'half.glb': glb(1, [], [], [2, 1, 8], { scale: [0.5, 0.5, 0.5], translation: [90, 0, 0] }), 'turned.glb': glb(1, [], [], [2, 0, 2], { rotation: [0, Math.sin(Math.PI / 8), 0, Math.cos(Math.PI / 8)] }), 'bones.glb': glb(1, [], [], [2, 1, 8], { skin: 0 }), 'odd.glb': glb(1, [], [], [NaN, 1, 1]),
}, async root => {
  const w = await weighFiles(root, ['boat', 'half', 'turned', 'bones', 'odd'].map(x => `assets/${x}.glb`)), size = (x: string) => w[`assets/${x}.glb`]!.size;
  assert.equal(size('boat'), 8); assert.equal(size('half'), 4); assert.ok(Math.abs(size('turned')! - 2 * Math.SQRT2) < 1e-6); assert.equal(size('bones'), undefined); assert.equal(size('odd'), undefined);
}));
test('the same picture in two models has one key', () => folder({ 'a.glb': glb(1, [png(1024, 1024)]), 'b.glb': glb(2, [png(1024, 1024)]), 'c.jpg': jpg(1024, 1024) }, async root => {
  const w = await weighFiles(root, ['assets/a.glb', 'assets/b.glb']); assert.equal(w['assets/a.glb']!.pictures[0]!.key, w['assets/b.glb']!.pictures[0]!.key);
  assert.equal((await weighFile(join(root, 'assets/c.jpg')))!.pictures[0]!.width, 1024);
}));
test('broken files, other files and ways out of the project say nothing', () => folder({ 'cut.glb': glb(5, [png(64, 64)]).subarray(0, 60), 'no.glb': 'no model', 'null.gltf': 'null', 'x.png': 'no picture', 'text.txt': 'x', 'odd.gltf': '{"images":5,"materials":[null,{"a":{"b":7}}],"nodes":"x"}' }, async root => {
  await writeFile(join(root, 'out.png'), png(64, 64)); await symlink(join(root, 'out.png'), join(root, 'assets', 'link.png')).catch(() => {});
  const w = await weighFiles(root, ['cut.glb', 'no.glb', 'null.gltf', 'x.png', 'text.txt', 'gone.glb', '../out.png', 'link.png', 'odd.gltf'].map(f => `assets/${f}`).concat('out.png'));
  assert.deepEqual(w, { 'assets/odd.gltf': { triangles: 0, pieces: 0, pictures: [] } });
}));
test('a file that was saved again is read again', () => folder({ 'a.png': png(2048, 2048) }, async root => {
  const p = join(root, 'assets/a.png'); assert.equal((await weighFile(p))!.pictures[0]!.width, 2048); await writeFile(p, Buffer.concat([png(512, 512), Buffer.alloc(3)])); assert.equal((await weighFile(p))!.pictures[0]!.width, 512);
}));

// A model is read in the main process: one that says the same mesh of many pieces many times must not hold the app.
const many = JSON.stringify({ scene: 0, scenes: [{ nodes: Array.from({ length: 10_000 }, (_, i) => i) }], nodes: Array.from({ length: 10_000 }, () => ({ mesh: 0 })), meshes: [{ primitives: Array.from({ length: 10_000 }, () => ({ attributes: { POSITION: 0 } })) }], accessors: [{ count: 3, min: [0, 0, 0], max: [1, 1, 1] }] });
test('a model with a mesh of very many pieces that stands very often is weighed at once, without its size', () => folder({ 'many.gltf': many }, async root => {
  const from = Date.now(), w = (await weighFiles(root, ['assets/many.gltf']))['assets/many.gltf']!;
  /* 0.3 s alone, 36 s piece by piece; a busy PC needs a few. */ assert.ok(Date.now() - from < 10_000, `${Date.now() - from} ms`);
  assert.equal(w.pieces, 100_000_000); assert.equal(w.triangles, 100_000_000); assert.equal(w.size, undefined);
}));
