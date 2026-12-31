// Files of another project: equal ones once, taken names never written over, nothing through a link.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { copyFrom, hasFile, namesFor, projectsBeside, smallFile } from '../src/index.ts';

function two(t: TestContext) {
  const up = mkdtempSync(join(tmpdir(), 'ix-other-')); t.after(() => rmSync(up, { recursive: true, force: true }));
  const put = (p: string, s: string) => { mkdirSync(dirname(join(up, p)), { recursive: true }); writeFileSync(join(up, p), s); };
  put('here/project.json', '{}'); put('there/project.json', '{}'); put('no/film.mp4', ''); return { up, put, here: join(up, 'here'), there: join(up, 'there') };
}
test('equal files are kept once, and a taken name gives a new one', async t => {
  const { up, put, here, there } = two(t);
  assert.deepEqual(await projectsBeside(here), ['there']);
  for (const [f, a, b] of [['sea.jpg', 'x', 'x'], ['Bird.glb', 'one', 'two'], ['fonts/A.ttf', 'f', null], ['gull.glb', 'g1', 'g2'], ['gull (512).glb', null, 'light']] as const) { if (a !== null) put(`here/assets/${f}`, a); if (b !== null) put(`there/assets/${f}`, b); else put(`there/assets/${f}`, 'other'); }
  put('there/assets/scenes/reef/scene.json', '{}'); put('there/assets/scenes/reef/a/b.js', 'b'); put('here/assets/scenes/reef/scene.json', '{ }');
  const files = ['sea.jpg', 'Bird.glb', 'fonts/A.ttf', 'gull (512).glb', 'scenes/reef', 'gone.png'].map(f => `assets/${f}`), { names, missing } = await namesFor(there, here, files);
  assert.deepEqual(names, { 'assets/sea.jpg': 'assets/sea.jpg', 'assets/Bird.glb': 'assets/Bird-2.glb', 'assets/fonts/A.ttf': 'assets/fonts/A-2.ttf', 'assets/gull (512).glb': 'assets/gull-2 (512).glb', 'assets/scenes/reef': 'assets/scenes/reef-2' });
  assert.deepEqual(missing, ['assets/gone.png']);
  assert.equal((await copyFrom(there, here, names)).length, 4); assert.equal((await copyFrom(there, here, names)).length, 0, 'the second time all are there');
  assert.equal(readFileSync(join(here, 'assets/Bird.glb'), 'utf8'), 'one'); assert.equal(readFileSync(join(here, 'assets/Bird-2.glb'), 'utf8'), 'two'); assert.equal(readFileSync(join(here, 'assets/scenes/reef-2/a/b.js'), 'utf8'), 'b');
  assert.deepEqual(readdirSync(here).sort(), ['assets', 'project.json'], 'no half file stays'); assert.equal(existsSync(join(up, 'there/assets/Bird-2.glb')), false);
  // Somebody took the name in between: nothing is written over, and what was copied for this goes again.
  put('there/assets/new.png', 'n'); put('here/assets/late.png', 'mine'); put('there/assets/late.png', 'theirs');
  await assert.rejects(copyFrom(there, here, { 'assets/new.png': 'assets/new.png', 'assets/late.png': 'assets/late.png' }), /another file here/); assert.equal(existsSync(join(here, 'assets/new.png')), false); assert.equal(readFileSync(join(here, 'assets/late.png'), 'utf8'), 'mine');
});
test('a folder of pictures comes whole, also when one of its pictures is named too; it counts as there', async t => {
  const { put, here, there } = two(t); put('there/assets/birds/1.jpg', 'a'); put('there/assets/birds/2.jpg', 'b'); put('there/assets/empty/x.txt', 'x');
  const { names, missing } = await namesFor(there, here, ['assets/birds', 'assets/birds/2.jpg']); assert.deepEqual(missing, []); assert.deepEqual(await copyFrom(there, here, names), ['assets/birds']); assert.deepEqual(readdirSync(join(here, 'assets/birds')).sort(), ['1.jpg', '2.jpg']);
  assert.equal(await hasFile(here, 'assets/birds'), true); assert.equal(await hasFile(there, 'assets/empty'), false); assert.equal(await hasFile(here, 'assets'), false);
});
test('nothing leaves or comes from outside', async t => {
  const { up, put, here, there } = two(t); put('secret/key.txt', 's'); put('there/assets/a.png', 'a'); mkdirSync(join(here, 'assets'));
  symlinkSync(join(up, 'secret'), join(there, 'assets/far'), 'junction'); mkdirSync(join(there, 'assets/scenes/x'), { recursive: true }); symlinkSync(join(up, 'secret'), join(there, 'assets/scenes/x/in'), 'junction');
  const odd = ['assets/../project.json', 'assets/far/key.txt', 'assets/far', 'assets/./a.png', 'assets//a.png', 'assets/a.png:x', 'assets\\a.png', 'assets/.references/a.png'], r = await namesFor(there, here, odd);
  assert.deepEqual(r.names, {}); assert.ok(r.missing.length >= 7);
  await assert.rejects(copyFrom(there, here, { 'assets/a.png': 'assets/../a.png' })); await assert.rejects(copyFrom(there, here, { 'assets/far/key.txt': 'assets/key.txt' })); await assert.rejects(copyFrom(there, here, { 'assets/scenes/x': 'assets/scenes/x' }), /link/);
  rmSync(join(here, 'assets'), { recursive: true }); symlinkSync(join(up, 'secret'), join(here, 'assets'), 'junction'); await assert.rejects(copyFrom(there, here, { 'assets/a.png': 'assets/a.png' })); assert.deepEqual(readdirSync(join(up, 'secret')), ['key.txt']);
});
test('a small file is read whole; a large one, one outside and one that is not there are not', async t => {
  const { put, here } = two(t); put('here/assets/a.csv', 'A\n1\n'); put('secret.csv', 'x');
  assert.equal(new TextDecoder().decode((await smallFile(here, 'assets/a.csv', 100))!), 'A\n1\n'); assert.equal(await smallFile(here, 'assets/a.csv', 3), null);
  for (const f of ['assets/b.csv', 'assets', '../secret.csv', 'assets/../../secret.csv', join(here, 'assets/a.csv')]) assert.equal(await smallFile(here, f, 100), null, f);
});
