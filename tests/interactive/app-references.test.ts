// Sketches to build from: in a folder of their own in the project, and nowhere else. No list of content has them, no page that draws gets one, no check lets one through, and the chat keeps one there before the model hears of it.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { applyEdits, checkProject } from '../../packages/ix-project/src/index.ts';
import { isReference, libraryPins } from '../../packages/ix-contracts/src/index.ts';
import { autumn } from '../../packages/ix-contracts/src/fixtures.ts';
import { hasFile, listAssets } from '../../packages/ix-files/src/index.ts';
import { createAssets } from '../../src/interactive/main/assets.ts';
import { bringAll, listContent } from '../../src/interactive/main/content.ts';
import { createGiven } from '../../src/interactive/main/given.ts';
import { bringReferences, listReferences, readReference, removeReferences } from '../../src/interactive/main/references.ts';

const tmp = await realpath(await mkdtemp(join(tmpdir(), 'ix-sketches-'))), quiet = () => {}, go = () => ({ signal: new AbortController().signal, progress: quiet }), png = (n: number) => Buffer.concat([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'), Buffer.from([n])]); let n = 0;
after(() => rm(tmp, { recursive: true, force: true, maxRetries: 5 }));
const place = async () => { const root = join(tmp, `p${++n}`, 'project'), out = join(root, '../elsewhere'); await mkdir(join(root, 'assets'), { recursive: true }); await mkdir(out); return { root, out }; }, DIR = 'assets/.references', HILL = `${DIR}/hill.png`;

test('brought, listed, read and removed; the same one twice is one; nothing but pictures', async () => {
  const { root, out } = await place(), hill = join(out, 'hill.png'), words = join(out, 'words.txt'); await writeFile(hill, png(9)); await writeFile(words, 'x'); await writeFile(join(out, 'tone.wav'), 'x'); assert.deepEqual(await listReferences(root), []);
  for (let i = 0; i < 2; i++) assert.deepEqual(await bringReferences({ root, paths: [hill], ...go() }), { ok: true, files: [HILL] });
  assert.deepEqual((await listReferences(root)).map(r => r.file), [HILL]); assert.deepEqual(await readReference(root, HILL), png(9));
  for (const p of [words, join(out, 'tone.wav')]) assert.equal((await bringReferences({ root, paths: [p], ...go() })).ok, false); await writeFile(join(root, 'assets/sea.png'), png(3));
  for (const f of ['assets/sea.png', 'project.json', `${DIR}/../sea.png`, `${DIR}/../../project.json`, '../elsewhere/hill.png']) { await assert.rejects(readReference(root, f), f); assert.equal((await removeReferences(root, [f], async () => { throw new Error('never'); })).ok, false, f); } assert.ok(existsSync(join(root, 'assets/sea.png')));
  const bin = join(out, 'bin'); await mkdir(bin); assert.equal((await removeReferences(root, [HILL], async p => rename(p, join(bin, 'hill.png')))).ok, true); assert.deepEqual(await listReferences(root), []);
});
test('no content: in no list, and no page that draws gets it, by any way of writing its name', async () => {
  const { root, out } = await place(); await writeFile(join(out, 'hill.png'), png(9)); await bringReferences({ root, paths: [join(out, 'hill.png')], ...go() }); await writeFile(join(root, 'assets/sea.png'), png(3));
  assert.deepEqual((await listContent(root)).items.map(i => i.file), ['assets/sea.png']); assert.ok(!(await listAssets(root)).files.some(f => /references/.test(f))); assert.equal(await hasFile(root, HILL), false);
  const a = createAssets(tmp, quiet, () => null); a.opened(1, root); try { assert.ok(await a.read(1, 'assets/sea.png')); for (const f of [HILL, 'assets//.references/hill.png', 'assets/.REFERENCES/hill.png', 'assets/x/../.references/hill.png']) await assert.rejects(a.read(1, f), f); } finally { a.stop(); }
  // Wanted as content after all: a copy of its own, for the name of the sketch cannot be used.
  const r = await bringAll({ root, folder: 'assets', paths: [join(root, HILL)], ...go() }); assert.ok(r.ok); assert.deepEqual(r.files, ['assets/hill.png']); assert.ok(existsSync(join(root, HILL)));
});
test('the name says it, and the check of a project refuses it', () => {
  for (const f of [HILL, 'assets\\.references\\a.png', 'Assets/.References/a.png', './assets/.references./a.png']) assert.equal(isReference(f), true, f); for (const f of ['assets/references/a.png', 'assets/a/.references/b.png', 'assets/.references-old/a.png', '']) assert.equal(isReference(f), false, f);
  const r = applyEdits(autumn(), [{ do: 'addNode', graph: 'root', id: 'x', node: { use: 'artlux/image-file@1', at: [0, 0], set: { File: HILL } } }], libraryPins); assert.ok(r.ok); assert.ok(checkProject(r.project, libraryPins).some(p => p.level === 'error' && /"hill\.png" is a sketch to build from/.test(p.text)));
});
test('from the chat: kept before the model hears of it; without a folder it is said; what was given stays where it is', async () => {
  const { root, out } = await place(), hill = join(out, 'hill.png'); await writeFile(hill, png(9)); let at: string | null = null; const d = createGiven({ root: () => at }), g = await d.look(1, hill); assert.ok(g.ok); const id = g.given[0]!.id, stop = new AbortController().signal;
  const none = await d.sketch(1, id, stop); assert.ok(!none.ok && /Save it first/.test(none.reason)); at = root; assert.deepEqual(await d.sketch(1, id, stop), { ok: true, file: HILL }); assert.equal(d.items(1).length, 0); assert.equal((await d.sketch(1, 'g99', stop)).ok, false); assert.deepEqual(await readFile(hill), png(9));
});
