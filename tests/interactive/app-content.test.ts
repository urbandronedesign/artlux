// The Content page on the disk: real files in a temporary folder, no window, no dialog, and a recycle bin that is a folder of the test.
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { badName, bringAll, keepPicture, keptPicture, listContent, makeFolder, move, pathOf, remove, replace, tidyPictures } from '../../src/interactive/main/content.ts';
import { factsOf } from '../../src/interactive/main/facts.ts';

const OF = join(import.meta.dirname, '../../packages/ix-help/assets');
function bench(t: TestContext, ...have: [to: string, of: string][]) {
  const tmp = realpathSync.native(mkdtempSync(join(tmpdir(), 'ix-content-'))), root = join(tmp, 'Pièce'), from = join(tmp, 'Mes films'), bin = join(tmp, 'bin'), at = (p: string) => join(root, ...p.split('/'));
  t.after(() => rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  for (const d of [root, from, bin]) mkdirSync(d);
  for (const [to, of] of have) cpSync(join(OF, of), at(to), { recursive: true });
  const stop = new AbortController(), told: [number, number, string?][] = [];
  const more = { root, signal: stop.signal, progress: (...a: [number, number, string?]) => { told.push(a); } };
  return { tmp, root, bin, at, stop, told, src: (name: string, of: string) => { const p = join(from, name); cpSync(join(OF, of), p, { recursive: true }); return p; }, from,
    trash: async (p: string) => { renameSync(p, join(bin, basename(p))); }, bring: (folder: string, ...paths: string[]) => bringAll({ ...more, folder, paths }), more,
    all: () => (readdirSync(root, { recursive: true }) as string[]).map(f => f.replaceAll('\\', '/')).sort(), same: (p: string, of: string) => readFileSync(at(p)).equals(readFileSync(join(OF, of))) };
}
const no = async (r: Promise<{ ok: boolean; reason?: string }>, says: RegExp) => { const x = await r; assert.ok(!x.ok, JSON.stringify(x)); assert.match(x.reason!, says); };

test('the list: films, images, scenes as one thing, folders also when empty, and what stands inside', async t => {
  const b = bench(t, ['assets/films/Été.mp4', 'waves.mp4'], ['assets/hills.jpg', 'hills.jpg'], ['assets/scenes/kite', 'scenes/kite'], ['assets/arrow.png', 'arrow.png']); mkdirSync(b.at('assets/empty/deep'), { recursive: true });
  writeFileSync(b.at('assets/notes.txt'), 'x'); writeFileSync(b.at('assets/bad.mp4'), 'no film'); writeFileSync(b.at('assets/sign.svg'), '<svg xmlns="x" viewBox="0 0 40 30"/>'); writeFileSync(b.at('assets/.hidden.png'), 'x');
  const { items, folders } = await listContent(b.root), of = (f: string) => items.find(i => i.file === f)!;
  assert.deepEqual(items.map(i => [i.file, i.kind]), [['assets/arrow.png', 'image'], ['assets/bad.mp4', 'film'], ['assets/films/Été.mp4', 'film'], ['assets/hills.jpg', 'image'], ['assets/scenes/kite', 'scene'], ['assets/sign.svg', 'image']]);
  assert.deepEqual(folders, ['assets/empty', 'assets/empty/deep', 'assets/films', 'assets/scenes']);
  const film = of('assets/films/Été.mp4'); assert.equal(film.inside, 'H.264'); assert.ok(film.width! > 0 && film.height! > 0 && film.ms! > 500 && film.fps! > 5 && film.size > 1000 && film.modified > 1e12, JSON.stringify(film)); assert.equal(film.wrong, undefined);
  assert.equal(of('assets/hills.jpg').inside, 'JPEG'); assert.ok(of('assets/hills.jpg').width! > 10); assert.match(of('assets/arrow.png').inside!, /^PNG/); assert.match(of('assets/bad.mp4').wrong!, /^It is not/); assert.deepEqual([of('assets/sign.svg').width, of('assets/sign.svg').height], [40, 30]); assert.match(of('assets/sign.svg').wrong!, /puck/); assert.match(of('assets/scenes/kite').inside!, /^3D scene, \d+ files$/); assert.equal(of('assets/scenes/kite').wrong, undefined);
  rmSync(b.at('assets/scenes/kite/scene.js')); assert.match((await listContent(b.root)).items.find(i => i.kind === 'scene')!.wrong!, /no scene\.js/);
  assert.deepEqual(await listContent(join(b.tmp, 'gone')), { items: [], folders: [] });
});
test('what a file holds is known again only when it has changed, and comes later when there is much', async t => {
  const b = bench(t, ['assets/a.png', 'arrow.png']), one = (await listContent(b.root)).items[0]!; cpSync(join(OF, 'widgets-sea.png'), b.at('assets/a.png')); const two = (await listContent(b.root)).items[0]!; assert.notEqual(two.width, one.width);
  for (let i = 0; i < 1500; i++) cpSync(join(OF, 'waves.mp4'), b.at(`assets/many/f${i}.mp4`));
  let called = 0; const asked: Promise<unknown>[] = []; await new Promise<void>((res, rej) => { const late = setTimeout(() => rej(new Error('never told')), 60_000); void listContent(b.root, () => { called++; asked.push(listContent(b.root, () => {}).then(l => { if (l.items.every(i => i.inside)) { clearTimeout(late); res(); } }, rej)); }).then(l => { assert.equal(l.items.length, 1501); assert.ok(l.items.some(i => !i.inside), 'it does not wait for all of them'); }, rej); });
  // Each one asks the folder, which goes away with the test.
  for (let n = 0; n < asked.length; n++) await asked[n]; assert.ok(called > 0);
});
test('the length and the size of a film are read in a few small pieces', async t => {
  const b = bench(t, ['assets/a.mp4', 'waves.mp4']), p = b.at('assets/a.mp4'), was = await factsOf(p);
  // The pictures of the film are gone: nobody may need them for this.
  const all = readFileSync(p); let at = 0; while (at + 8 <= all.length) { const size = all.readUInt32BE(at); if (all.toString('latin1', at + 4, at + 8) === 'mdat') all.fill(0, at + 8, at + size); at += size; } writeFileSync(p, all);
  assert.deepEqual(await factsOf(p), was); writeFileSync(p, all.subarray(0, 40)); assert.deepEqual(await factsOf(p), {}); writeFileSync(p, ''); assert.deepEqual(await factsOf(p), {}); assert.deepEqual(await factsOf(b.at('none')), {});
});
test('another name, another folder; the exact names come back', async t => {
  const b = bench(t, ['assets/a.mp4', 'waves.mp4'], ['assets/b.mp4', 'embers.mp4'], ['assets/scenes/kite', 'scenes/kite']); assert.deepEqual(await makeFolder(b.root, 'assets/films'), { ok: true });
  assert.deepEqual(await move(b.root, 'assets/a.mp4', 'assets/films/Mer.mp4'), { ok: true, from: 'assets/a.mp4', to: 'assets/films/Mer.mp4' }); assert.ok(b.same('assets/films/Mer.mp4', 'waves.mp4')); assert.ok(!existsSync(b.at('assets/a.mp4')));
  assert.deepEqual(await move(b.root, 'assets/films/mer.mp4', 'assets/films/MER.mp4'), { ok: true, from: 'assets/films/Mer.mp4', to: 'assets/films/MER.mp4' }); assert.deepEqual(readdirSync(b.at('assets/films')), ['MER.mp4']);
  await no(move(b.root, 'assets/b.mp4', 'assets/films/mer.mp4'), /there already/); assert.ok(b.same('assets/films/MER.mp4', 'waves.mp4') && b.same('assets/b.mp4', 'embers.mp4'), 'nothing is written over');
  assert.deepEqual(await move(b.root, 'assets/films', 'assets/scenes/clips'), { ok: true, from: 'assets/films', to: 'assets/scenes/clips' }); assert.ok(existsSync(b.at('assets/scenes/clips/MER.mp4')));
  await no(move(b.root, 'assets/scenes', 'assets/scenes/clips/x'), /into itself/); await no(move(b.root, 'assets/b.mp4', 'assets/scenes/kite/b.mp4'), /is a 3D scene/); await no(move(b.root, 'assets/b.mp4', 'assets/b.mov'), /stays \.mp4/); await no(move(b.root, 'assets/b.mp4', 'assets/none/b.mp4'), /not there any more/); await no(move(b.root, 'assets/gone.mp4', 'assets/x.mp4'), /not there any more/);
  assert.deepEqual(await move(b.root, 'assets/scenes/kite', 'assets/kite 2'), { ok: true, from: 'assets/scenes/kite', to: 'assets/kite 2' });
});
test('names that Windows does not take, and ways out of the folder', async t => {
  const b = bench(t, ['assets/a.mp4', 'waves.mp4']); writeFileSync(join(b.root, 'project.json'), '{}'); const was = b.all();
  for (const n of ['a:b', 'a?', 'a|b', 'con', 'COM1.mp4', 'x.', 'x ', ' x', '', '..', 'a\u0007', 'n'.repeat(121)]) assert.ok(badName(n), n); for (const n of ['Été nº1', 'a.b', 'console', '100 % (2)']) assert.equal(badName(n), null, n);
  await no(move(b.root, 'assets/a.mp4', 'assets/con.mp4'), /keeps the name/); await no(makeFolder(b.root, 'assets/a?'), /sign \?/); await no(makeFolder(b.root, 'assets/A.mp4'), /there already/);
  for (const out of ['assets/../x', 'assets/..', '../assets', 'project.json', 'assets\\x', 'assets/c:', 'assets/', 'assets//x', 'assets/./x', '/assets/x', 'C:/x']) { await no(move(b.root, 'assets/a.mp4', out), /not in the assets/); await no(makeFolder(b.root, out), /not in the assets/); await no(remove(b.root, [out], b.trash), /not in the assets/); await no(bringAll({ ...b.more, folder: out, paths: [] }), /not in the assets/); await assert.rejects(pathOf(b.root, out)); }
  await no(remove(b.root, ['assets'], b.trash), /stays where it is/); await no(move(b.root, 'assets', 'assets/x'), /stays where it is/); await no(makeFolder(b.root, 'assets'), /not in/);
  assert.deepEqual(b.all(), was); assert.deepEqual(readdirSync(b.bin), []);
});
test('a link leads nowhere', async t => {
  const b = bench(t, ['assets/in/a.mp4', 'waves.mp4']), out = join(b.tmp, 'other'); mkdirSync(out); cpSync(join(OF, 'waves.mp4'), join(out, 'mine.mp4')); symlinkSync(out, b.at('assets/link'), 'junction'); symlinkSync(b.at('assets/in'), b.at('assets/near'), 'junction');
  assert.deepEqual((await listContent(b.root)).items.map(i => i.file), ['assets/in/a.mp4']);
  await no(move(b.root, 'assets/link/mine.mp4', 'assets/m.mp4'), /leads out/); await no(move(b.root, 'assets/in/a.mp4', 'assets/link/a.mp4'), /leads out/); await no(remove(b.root, ['assets/link'], b.trash), /leads out/); await no(remove(b.root, ['assets/link/mine.mp4'], b.trash), /leads out/); await no(makeFolder(b.root, 'assets/link/x'), /leads out/); await no(b.bring('assets/link', b.src('b.mp4', 'embers.mp4')), /not a real folder/);
  await no(replace({ ...b.more, file: 'assets/link/mine.mp4', from: b.src('c.mp4', 'embers.mp4'), trash: b.trash }), /leads out/); await no(remove(b.root, ['assets/near/a.mp4'], b.trash), /is a link/); assert.deepEqual(readdirSync(out), ['mine.mp4']); assert.deepEqual(readdirSync(b.at('assets/in')), ['a.mp4']);
});
test('replaced: the same name and the new content, the old one in the bin', async t => {
  const b = bench(t, ['assets/Sea.mp4', 'waves.mp4'], ['assets/scenes/kite', 'scenes/kite']), go = (file: string, from: string, more = {}) => replace({ ...b.more, file, from, trash: b.trash, ...more });
  assert.deepEqual(await go('assets/sea.mp4', b.src('sea v2.MP4', 'embers.mp4')), { ok: true, file: 'assets/Sea.mp4' }); assert.ok(b.same('assets/Sea.mp4', 'embers.mp4')); assert.deepEqual(readdirSync(b.bin), ['Sea.mp4']); assert.ok(readFileSync(join(b.bin, 'Sea.mp4')).equals(readFileSync(join(OF, 'waves.mp4'))));
  assert.deepEqual(await go('assets/Sea.mp4', b.src('same.mp4', 'embers.mp4')), { ok: true, file: 'assets/Sea.mp4' }); assert.equal(readdirSync(b.bin).length, 1, 'the same content changes nothing');
  writeFileSync(b.at('assets/Sea.mov'), 'mine'); assert.deepEqual(await go('assets/Sea.mp4', b.src('x.mov', 'waves.mp4')), { ok: true, file: 'assets/Sea-2.mov' }); assert.equal(readFileSync(b.at('assets/Sea.mov'), 'utf8'), 'mine'); assert.ok(!existsSync(b.at('assets/Sea.mp4')));
  const kite = b.src('kite', 'scenes/kite'); writeFileSync(join(kite, 'more.txt'), 'x'); assert.deepEqual(await go('assets/scenes/kite', join(kite, 'scene.json')), { ok: true, file: 'assets/scenes/kite' }); assert.ok(existsSync(b.at('assets/scenes/kite/more.txt')) && existsSync(join(b.bin, 'kite')));
  assert.ok(!b.all().some(f => f.includes('.tmp')));
});
test('a replacement that does not work leaves the old one and no half file', async t => {
  const b = bench(t, ['assets/a.mp4', 'waves.mp4']), was = b.all(), from = b.src('n.mp4', 'embers.mp4'), other = b.src('n.mov', 'embers.mp4'), go = (more: object) => replace({ ...b.more, file: 'assets/a.mp4', from, trash: b.trash, ...more });
  const held = async () => { throw Object.assign(new Error('x'), { code: 'EBUSY', path: 'a.mp4' }); };
  await no(go({ trash: held }), /(recycle bin|trash).*Nothing was changed/i); await no(go({ trash: held, from: other }), /Nothing was changed/); await no(go({ trash: async () => {} }), /held by another program/); await no(go({ free: async () => 1000 }), /too full/); await no(go({ from: b.src('p.png', 'arrow.png') }), /cannot be used here/); await no(go({ from: join(b.tmp, 'gone.mp4') }), /cannot be replaced/); await no(go({ file: 'assets/none.mp4' }), /not there/);
  let n = 0; const stop = new AbortController(); assert.deepEqual(await go({ signal: stop.signal, progress: () => { if (n++ === 0) stop.abort(); } }), { ok: false, reason: '' });
  assert.deepEqual(b.all(), was); assert.ok(b.same('assets/a.mp4', 'waves.mp4')); assert.deepEqual(readdirSync(b.bin), []);
});
test('removed: to the bin, and what could not go is said', async t => {
  const b = bench(t, ['assets/a.mp4', 'waves.mp4'], ['assets/f/b.mp4', 'embers.mp4'], ['assets/c.png', 'arrow.png']);
  assert.deepEqual(await remove(b.root, ['assets/a.mp4', 'assets/f'], b.trash), { ok: true }); assert.deepEqual(readdirSync(b.bin).sort(), ['a.mp4', 'f']); assert.deepEqual(readdirSync(b.at('assets')), ['c.png']);
  await no(remove(b.root, ['assets/c.png', 'assets/gone.png'], b.trash), /^Not removed: gone\.png/); assert.ok(!existsSync(b.at('assets/c.png')), 'the others went'); await no(remove(b.root, ['assets/gone.png'], async () => {}), /not there any more/);
});
test('brought: files and folders into a folder, with their folders; the same content once', async t => {
  const b = bench(t, ['assets/old/Sea.mp4', 'waves.mp4']), dir = join(b.from, 'Trip'); b.src('Trip/day/one.mp4', 'embers.mp4'); b.src('Trip/day/again.mp4', 'embers.mp4'); b.src('Trip/hill.jpg', 'hills.jpg'); b.src('Trip/kite', 'scenes/kite'); b.src('Trip/twin.mp4', 'waves.mp4'); writeFileSync(join(dir, 'notes.txt'), 'x'); writeFileSync(join(dir, 'broken.mp4'), 'x');
  const r = await b.bring('assets/new', dir, b.src('arrow.png', 'arrow.png')); assert.ok(r.ok, JSON.stringify(r));
  assert.deepEqual([...r.files].sort(), ['assets/new/Trip/day/again.mp4', 'assets/new/Trip/hill.jpg', 'assets/new/Trip/kite', 'assets/new/arrow.png', 'assets/old/Sea.mp4']); assert.match(r.said!, /broken\.mp4/); assert.match(r.said!, /"notes\.txt" cannot be used/);
  const last = b.told.at(-1)!; assert.equal(last[0], last[1]); assert.ok(b.told.every(([d, all], i) => d <= all && (i === 0 || d >= b.told[i - 1]![0])), 'it only goes forward'); assert.ok(!b.all().some(f => f.includes('.tmp')));
  await no(b.bring('assets', join(dir, 'notes.txt')), /cannot be used/); await no(b.bring('assets', join(dir, 'broken.mp4')), /broken/);
});
test('given up in the middle, or a full disk: no half file, and what was brought before stays', async t => {
  const b = bench(t), one = b.src('1.mp4', 'waves.mp4'), two = b.src('2.mp4', 'embers.mp4'), stop = new AbortController();
  assert.deepEqual(await bringAll({ ...b.more, signal: stop.signal, folder: 'assets', paths: [one, two], progress: (_d, _t, what) => { if (what === '2.mp4') stop.abort(); } }), { ok: false, reason: '' }); assert.deepEqual(b.all(), ['assets', 'assets/1.mp4']);
  await no(bringAll({ ...b.more, folder: 'assets', paths: [two], free: async () => 10 }), /too full/); assert.deepEqual(b.all(), ['assets', 'assets/1.mp4']);
});
test('small pictures are kept beside the project, and only for the file they were made of', async t => {
  const b = bench(t, ['assets/a.mp4', 'waves.mp4'], ['assets/b.mp4', 'embers.mp4']), webp = new Uint8Array(Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBPVP8 '), Buffer.alloc(20)]));
  const k = await keptPicture(b.root, 'assets/a.mp4'); assert.equal(k.picture, null); assert.ok(!b.all().some(f => f.startsWith('.artlux')), 'looking makes nothing'); await keepPicture(b.root, 'assets/a.mp4', k.stamp, webp); assert.deepEqual(new Uint8Array((await keptPicture(b.root, 'assets/a.mp4')).picture!), webp); assert.equal((await keptPicture(b.root, 'assets/b.mp4')).picture, null);
  await keepPicture(b.root, 'assets/b.mp4', (await keptPicture(b.root, 'assets/b.mp4')).stamp, new Uint8Array(50)); assert.equal((await keptPicture(b.root, 'assets/b.mp4')).picture, null, 'no picture');
  appendFileSync(b.at('assets/a.mp4'), 'x'); assert.equal((await keptPicture(b.root, 'assets/a.mp4')).picture, null, 'another version'); await keepPicture(b.root, 'assets/a.mp4', k.stamp, webp); assert.equal((await keptPicture(b.root, 'assets/a.mp4')).picture, null, 'made of the one before');
  await tidyPictures(b.root, (await listContent(b.root)).items); assert.deepEqual(readdirSync(b.at('.artlux-cache/pictures')), []); await assert.rejects(keptPicture(b.root, 'assets/../project.json'));
});
