// A file of this PC that is copied into a project: real files in a temporary folder, no window and no dialog.
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { createAssets } from '../../src/interactive/main/assets.ts';
import { bringIn, safe } from '../../src/interactive/main/bring.ts';
import type { Bring } from '../../src/interactive/main/bring.ts';
import { badName } from '../../src/interactive/main/content.ts';
import { fitting } from '../../src/interactive/renderer/files.ts';

const HELP = join(import.meta.dirname, '../../packages/ix-help'), OF = join(HELP, 'assets');
function bench(t: TestContext) {
  const tmp = realpathSync.native(mkdtempSync(join(tmpdir(), 'ix-bring-'))), root = join(tmp, 'Pièce'), from = join(tmp, 'Mes films');
  t.after(() => rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  mkdirSync(root); mkdirSync(from);
  const stop = new AbortController(), told: number[] = [];
  return { tmp, root, stop, told, at: (...p: string[]) => join(root, ...p), src: (name: string, of: string) => { const p = join(from, name); cpSync(join(OF, of), p, { recursive: true }); return p; },
    bring: (kind: Bring['kind'], p: string, more: Partial<Bring> = {}) => bringIn({ root, from: p, kind, signal: stop.signal, progress: (d, all) => told.push(d / all), ...more }), all: () => (readdirSync(root, { recursive: true }) as string[]).map(f => f.replaceAll('\\', '/')).sort() };
}
const no = async (r: ReturnType<typeof bringIn>, says: RegExp) => { const x = await r; assert.ok(!x.ok); assert.match(x.reason, says); };

test('copied into assets, the original stays; the same again is not copied twice', async t => {
  const b = bench(t), p = b.src('Été nº1.mp4', 'waves.mp4');
  assert.deepEqual(await b.bring('film', p), { ok: true, file: 'assets/Été nº1.mp4' }); assert.ok(readFileSync(p).equals(readFileSync(b.at('assets/Été nº1.mp4')))); assert.equal(b.told.at(-1), 1);
  assert.deepEqual(await b.bring('film', p), { ok: true, file: 'assets/Été nº1.mp4' }); assert.deepEqual(b.all(), ['assets', 'assets/Été nº1.mp4'], 'and no half file is left');
});
test('another file with the same name gets a new one; nothing is written over, whatever the letters', async t => {
  const b = bench(t); mkdirSync(b.at('assets')); cpSync(join(OF, 'waves.mp4'), b.at('assets/Sea.mp4')); const p = b.src('Sea.mp4', 'embers.mp4');
  assert.deepEqual(await b.bring('film', p), { ok: true, file: 'assets/Sea-2.mp4' }); assert.ok(readFileSync(b.at('assets/Sea.mp4')).equals(readFileSync(join(OF, 'waves.mp4')))); assert.deepEqual(await b.bring('film', p), { ok: true, file: 'assets/Sea-2.mp4' });
  if (process.platform === 'win32') assert.deepEqual(await b.bring('film', b.src('SEA.mp4', 'waves.mp4')), { ok: true, file: 'assets/Sea.mp4' }, 'the name that it has there');
  // Somebody else takes the name while it is copied.
  const q = b.src('late.mp4', 'embers.mp4'); let once = false;
  assert.deepEqual(await b.bring('film', q, { progress: () => { if (!once) { once = true; writeFileSync(b.at('assets/late.mp4'), 'mine'); } } }), { ok: true, file: 'assets/late-2.mp4' }); assert.equal(readFileSync(b.at('assets/late.mp4'), 'utf8'), 'mine');
});
test('what lies in the project already is only named', async t => {
  const b = bench(t); mkdirSync(b.at('assets/sub'), { recursive: true }); cpSync(join(OF, 'hills.jpg'), b.at('assets/sub/h.jpg')); assert.deepEqual(await b.bring('image', b.at('assets/sub/h.jpg')), { ok: true, file: 'assets/sub/h.jpg' }); assert.deepEqual(b.all(), ['assets', 'assets/sub', 'assets/sub/h.jpg']);
});
test('given up, a full disk, or a file that somebody still writes: said, and nothing is left', async t => {
  const b = bench(t), p = b.src('a.mp4', 'waves.mp4');
  assert.deepEqual(await b.bring('film', p, { progress: () => b.stop.abort() }), { ok: false, reason: '' }); assert.deepEqual(b.all(), ['assets']);
  const signal = new AbortController().signal; await no(b.bring('film', p, { signal, free: async () => 5e5 }), /too full.*"a\.mp4" needs \d+ MB, and nothing is free/); assert.deepEqual(b.all(), ['assets']);
  let once = false; await no(b.bring('film', p, { signal, progress: () => { if (!once) { once = true; appendFileSync(p, 'more'); } } }), /was changed while it was copied/); assert.deepEqual(b.all(), ['assets']);
  await no(b.bring('film', join(b.tmp, 'gone.mp4'), { signal }), /cannot be copied/);
  await no(b.bring('film', b.src('b.mp4', 'embers.mp4'), { signal, root: join(b.tmp, 'pulled') }), /cannot be copied.*not there any more/);
});
test('what cannot be played is said before anything is copied', async t => {
  const b = bench(t), text = join(b.tmp, 'text.mp4'); writeFileSync(text, 'these are my notes, and no film');
  await no(b.bring('film', text), /^"text\.mp4" is not/); await no(b.bring('film', b.src('x.avi', 'waves.mp4')), /ends with \.mp4, \.m4v, \.mov/); await no(b.bring('image', b.src('film.png', 'waves.mp4')), /is a film, not an image/); await no(b.bring('film', b.src('image.mov', 'hills.jpg')), /is an image, not a film/); assert.deepEqual(b.all(), []);
});
test('a 3D model: one file that holds everything', async t => {
  const b = bench(t), parts = join(b.tmp, 'parts.gltf'); writeFileSync(parts, '{"asset":{"version":"2.0"},"buffers":[{"uri":"parts.bin"}]}');
  await no(b.bring('model', parts), /^"parts\.gltf": This model needs other files beside it\. Save it as one glb file\.$/); await no(b.bring('model', b.src('x.obj', 'mill.glb')), /a 3D model ends with \.glb, \.gltf/); assert.deepEqual(b.all(), []); assert.deepEqual(await b.bring('model', b.src('Mill.glb', 'mill.glb')), { ok: true, file: 'assets/Mill.glb' });
});
test('a link in the place of assets leads nowhere', async t => {
  const b = bench(t), other = join(b.tmp, 'other'); mkdirSync(other); cpSync(join(OF, 'hills.jpg'), join(other, 'h.jpg')); symlinkSync(other, b.at('assets'), 'junction');
  await no(b.bring('image', b.src('i.jpg', 'hills.jpg')), /not a real folder/); assert.deepEqual(readdirSync(other), ['h.jpg']);
  const a = createAssets(HELP, () => {}); a.opened(1, b.root); await assert.rejects(a.read(1, 'assets/h.jpg'), /is a link to another place/); await assert.rejects(a.files(1), /is a link to another place/); a.stop();
});
test('a 3D scene comes with its folder, and only with that', async t => {
  const b = bench(t), dir = b.src('kite', 'scenes/kite'), p = join(dir, 'scene.json'); mkdirSync(join(dir, 'models')); writeFileSync(join(dir, 'models/a.bin'), 'one');
  assert.deepEqual(await b.bring('scene', p), { ok: true, file: 'assets/scenes/kite' }); assert.equal(readFileSync(b.at('assets/scenes/kite/models/a.bin'), 'utf8'), 'one'); const was = b.all();
  assert.deepEqual(await b.bring('scene', p), { ok: true, file: 'assets/scenes/kite' }); assert.deepEqual(b.all(), was); writeFileSync(join(dir, 'models/a.bin'), 'two'); assert.deepEqual(await b.bring('scene', p), { ok: true, file: 'assets/scenes/kite-2' }); assert.equal(readFileSync(b.at('assets/scenes/kite/models/a.bin'), 'utf8'), 'one');
  symlinkSync(b.tmp, join(dir, 'way'), 'junction'); await no(b.bring('scene', p), /"way".*link/); rmSync(join(dir, 'way')); rmSync(join(dir, 'scene.js')); await no(b.bring('scene', p), /no scene\.js/); assert.ok(!existsSync(b.at('assets/scenes/kite-3')));
  // A scene.json that lies beside everything else.
  cpSync(join(OF, 'scenes/kite'), b.tmp, { recursive: true }); await no(b.bring('scene', join(b.tmp, 'scene.json')), /holds the whole project/);
});
test('to choose from: what fits, and the textures of a scene are none', async t => {
  const b = bench(t), a = createAssets(HELP, () => {}); a.opened(1, b.root); assert.deepEqual(await a.files(1), []); assert.deepEqual(await a.files(2), []);
  mkdirSync(b.at('assets/scenes'), { recursive: true }); cpSync(join(OF, 'scenes/kite'), b.at('assets/scenes/kite'), { recursive: true }); cpSync(join(OF, 'hills.jpg'), b.at('assets/scenes/kite/t.jpg')); cpSync(join(OF, 'hills.jpg'), b.at('assets/Hills.JPG')); writeFileSync(b.at('assets/notes.txt'), ''); cpSync(join(OF, 'waves.mp4'), b.at('assets/w.mp4')); for (const f of ['assets/M.GLB', 'assets/scenes/kite/part.glb']) cpSync(join(OF, 'mill.glb'), b.at(f)); writeFileSync(b.at('assets/F.OTF'), '');
  const l = await a.files(1), names = (k: Exclude<Bring['kind'], 'calibration'>) => fitting(l, k).map(f => f.file); assert.deepEqual([names('film'), names('image'), names('scene'), names('model'), names('font')], [['assets/w.mp4'], ['assets/Hills.JPG'], ['assets/scenes/kite'], ['assets/M.GLB'], ['assets/F.OTF']]); assert.ok(fitting(l, 'film')[0]!.size > 1000);
  assert.deepEqual(fitting(await a.files(0), 'scene').map(f => f.file), ['assets/scenes/kite'], 'those of the help are asked by its number'); a.stop();
});
test('a name that only macOS and Linux allow becomes one that every PC takes', async t => {
  const b = bench(t), p = b.src('Sea.png', 'arrow.png'); assert.deepEqual(await b.bring('image', p, { as: 'What? 1:2.png' }), { ok: true, file: 'assets/What- 1-2.png' });
  for (const n of ['What?.mp4', 'a*b<c>|"d".png', 'tab\there.png', 'aux.mp4', 'COM1', 'Reef.', 'Reef ', '...', '?']) { const x = safe(n); assert.equal(badName(x), null, `${n} → ${x}`); assert.equal(safe(x), x, 'and stays'); }
  for (const n of ['Été nº1.mp4', 'gull (512).glb', 'a.b-c_d.png', 'auxiliary.png']) assert.equal(safe(n), n);
});
test('a table: a text file becomes a .csv, and a file of Excel is not copied but answered', async t => {
  const b = bench(t), put = (f: string, x: string | Buffer) => { const p = join(b.src('x.png', 'arrow.png'), '..', f); writeFileSync(p, x); return p; };
  assert.deepEqual(await b.bring('table', put('Open data.txt', 'A\tB\n1\t2\n')), { ok: true, file: 'assets/Open data.csv' }); assert.deepEqual(await b.bring('table', put('t.csv', 'A;B\n1;2\n')), { ok: true, file: 'assets/t.csv' });
  for (const f of ['book.xlsx', 'renamed.csv']) await no(b.bring('table', put(f, Buffer.from([0x50, 0x4b, 3, 4, 20, 0]))), /is an Excel file\. In Excel: File, Save As/);
  await no(b.bring('table', b.src('hills.jpg', 'hills.jpg')), /./); assert.deepEqual(b.all(), ['assets', 'assets/Open data.csv', 'assets/t.csv'], 'and no half file is left');
});
