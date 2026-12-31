// The Content page on the disk: real files in a temporary folder, no window, no dialog, and a recycle bin that is a folder of the test.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { badName, bringAll, keepPicture, keptPicture, listContent, makeFolder, move, pathOf, remove, replace, tidyPictures } from '../../src/interactive/main/content.ts';
import { factsOf, modelOf } from '../../src/interactive/main/facts.ts';
import { askBrowser, bringPcFont, fontFile, fontOf } from '../../src/interactive/main/fonts.ts';
import { pickFace } from '../../src/interactive/renderer/fonts.ts';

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
  writeFileSync(b.at('assets/notes.txt'), 'x'); writeFileSync(b.at('assets/bad.mp4'), 'no film'); writeFileSync(b.at('assets/sign.svg'), '<svg xmlns="x" viewBox="0 0 40 30"><g id="Left_x20_arm"><path d="M0 0h9"/></g></svg>'); writeFileSync(b.at('assets/.hidden.png'), 'x');
  const { items, folders } = await listContent(b.root), of = (f: string) => items.find(i => i.file === f)!;
  assert.deepEqual(items.map(i => [i.file, i.kind]), [['assets/arrow.png', 'image'], ['assets/bad.mp4', 'film'], ['assets/films/Été.mp4', 'film'], ['assets/hills.jpg', 'image'], ['assets/scenes/kite', 'scene'], ['assets/sign.svg', 'drawing']]);
  assert.deepEqual(folders, ['assets/empty', 'assets/empty/deep', 'assets/films', 'assets/scenes']);
  const film = of('assets/films/Été.mp4'); assert.equal(film.inside, 'H.264'); assert.ok(film.width! > 0 && film.height! > 0 && film.ms! > 500 && film.fps! > 5 && film.size > 1000 && film.modified > 1e12, JSON.stringify(film)); assert.equal(film.wrong, undefined);
  assert.equal(of('assets/hills.jpg').inside, 'JPEG'); assert.ok(of('assets/hills.jpg').width! > 10); assert.match(of('assets/arrow.png').inside!, /^PNG/); assert.match(of('assets/bad.mp4').wrong!, /^It is not/); assert.deepEqual([of('assets/sign.svg').width, of('assets/sign.svg').height], [40, 30]); assert.deepEqual([of('assets/sign.svg').inside, of('assets/sign.svg').parts, of('assets/sign.svg').wrong], ['SVG, 1 shape', ['Left arm'], undefined]); assert.match(of('assets/scenes/kite').inside!, /^3D scene, \d+ files$/); assert.equal(of('assets/scenes/kite').wrong, undefined);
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
/** A glb of this plan, with `more` bytes of points behind it. */
const glb = (plan: unknown, more = 0): Buffer => { const text = Buffer.from(JSON.stringify(plan)), b = Buffer.alloc(20 + text.length + more); b.write('glTF', 'latin1'); b.writeUInt32LE(2, 4); b.writeUInt32LE(b.length, 8); b.writeUInt32LE(text.length, 12); b.write('JSON', 16, 'latin1'); text.copy(b, 20); return b; };
const V2 = { asset: { version: '2.0' } };
test('what a scene brought with it is not lent out: the same file from outside is brought beside it; of two that are the same, always the first', async t => {
  const b = bench(t, ['assets/x.mp4', 'waves.mp4'], ['assets/scenes/kite', 'scenes/kite']); cpSync(join(OF, 'mill.glb'), b.at('assets/scenes/kite/part.glb'));
  assert.deepEqual(await b.bring('assets', b.src('mill.glb', 'mill.glb')), { ok: true, files: ['assets/mill.glb'] });
  for (const n of ['zz', 'b', 'a']) cpSync(join(OF, 'mill.glb'), b.at(`assets/${n}.glb`));
  for (let i = 0; i < 5; i++) assert.deepEqual(await b.bring('assets', join(b.from, 'mill.glb')), { ok: true, files: ['assets/a.glb'] });
});
test('a 3D model is content: listed, brought once, another name, another version, removed', async t => {
  const b = bench(t, ['assets/3d/mill.glb', 'mill.glb'], ['assets/scenes/kite', 'scenes/kite']); cpSync(join(OF, 'mill.glb'), b.at('assets/scenes/kite/part.glb'));
  const l = async () => (await listContent(b.root)).items.filter(i => i.kind === 'model'), one = (await l())[0]!; assert.deepEqual((await l()).map(i => i.file), ['assets/3d/mill.glb'], 'what lies in a scene belongs to it'); assert.equal(one.inside, 'GLB, 176 triangles'); assert.equal(one.ms, 4000); assert.deepEqual(one.parts, ['Tower', 'Roof', 'Wheel', 'Door'], 'the names that ModelParts selects'); assert.equal(one.wrong, undefined); assert.ok(one.size > 1000);
  assert.deepEqual(await b.bring('assets', b.src('again.glb', 'mill.glb')), { ok: true, files: ['assets/3d/mill.glb'] }, 'the same is taken once');
  const v2 = join(b.from, 'Wind.gltf'), notes = join(b.from, 'notes.glb'); writeFileSync(v2, JSON.stringify({ ...V2, buffers: [{ uri: 'data:,x' }] })); writeFileSync(notes, 'my notes');
  const r = await b.bring('assets/3d', v2, notes, join(b.from, 'again.glb')); assert.ok(r.ok); assert.deepEqual(r.files, ['assets/3d/Wind.gltf', 'assets/3d/mill.glb']); assert.match(r.said!, /^"notes\.glb": This is no 3D model/);
  assert.deepEqual(await move(b.root, 'assets/3d/mill.glb', 'assets/Mill 2.glb'), { ok: true, from: 'assets/3d/mill.glb', to: 'assets/Mill 2.glb' }); await no(move(b.root, 'assets/Mill 2.glb', 'assets/m.gltf'), /stays \.glb/);
  const change = (from: string) => replace({ ...b.more, file: 'assets/Mill 2.glb', from, trash: b.trash }); await no(change(b.src('x.png', 'arrow.png')), /a 3D model ends with \.glb, \.gltf/); await no(change(notes), /no 3D model/); assert.deepEqual(await change(v2), { ok: true, file: 'assets/Mill 2.gltf' }, 'another ending, another name'); assert.deepEqual(readdirSync(b.bin), ['Mill 2.glb']);
  assert.deepEqual(await remove(b.root, ['assets/Mill 2.gltf'], b.trash), { ok: true }); assert.deepEqual((await l()).map(i => i.file), ['assets/3d/Wind.gltf']);
});
test('an SVG drawing is content: brought once, another name, another version; what is no drawing stays outside', async t => {
  const b = bench(t, ['assets/tree.svg', 'tree.svg']), l = async () => (await listContent(b.root)).items, bad = join(b.from, 'bad.svg'), v2 = join(b.from, 'v2.svg'); writeFileSync(bad, '<html/>'); writeFileSync(v2, '<svg viewBox="0 0 2 1"><path id="Only" d="M0 0h1"/></svg>');
  const one = (await l())[0]!; assert.deepEqual([one.kind, one.width, one.height, one.parts], ['drawing', 1000, 1000, ['Sun', 'Hill', 'Trunk', 'Crown', 'Apples']]); assert.deepEqual(await b.bring('assets', b.src('again.svg', 'tree.svg')), { ok: true, files: ['assets/tree.svg'] });
  await no(b.bring('assets', bad), /^"bad\.svg": This is no SVG drawing/); assert.deepEqual(await move(b.root, 'assets/tree.svg', 'assets/Oak.svg'), { ok: true, from: 'assets/tree.svg', to: 'assets/Oak.svg' });
  assert.deepEqual(await replace({ ...b.more, file: 'assets/Oak.svg', from: v2, trash: b.trash }), { ok: true, file: 'assets/Oak.svg' }); assert.deepEqual((await l()).map(i => [i.width, i.parts]), [[2, ['Only']]]);
});
test('what a Model cannot show is said, in the words that its node has', async t => {
  const b = bench(t), node = readFileSync(join(OF, '../../ix-draw/src/core/files.ts'), 'utf8'), p = join(b.from, 'm.glb'), wrong = async (d: Buffer | string) => { writeFileSync(p, d); return (await modelOf(p)).wrong; };
  for (const [d, says] of [[glb({ ...V2, extensionsRequired: ['KHR_draco_mesh_compression'] }), /Draco/], [glb({ ...V2, extensionsRequired: ['KHR_texture_basisu'] }), /KTX2/], [glb({ ...V2, images: [{ uri: 'wood.png' }] }), /beside it/], [JSON.stringify({ ...V2, buffers: [{ uri: 'm.bin' }] }), /beside it/], ['[]', /no 3D model/], ['', /no 3D model/], ['null', /no 3D model/], [glb({ asset: { version: '1.0' } }), /no 3D model/]] as const) { const w = await wrong(d); assert.match(w!, says); assert.ok(node.includes(`'${w}'`), w); }
  const all = readFileSync(join(OF, 'mill.glb')); for (const n of [4, 19, 40, all.length - 1]) assert.match((await wrong(all.subarray(0, n)))!, /not complete/, `${n}`);
  assert.equal(await wrong(glb({ ...V2, extensionsRequired: ['EXT_meshopt_compression'], buffers: [{ byteLength: 1 }] }, 8)), undefined); assert.equal((await wrong(glb({ ...V2, meshes: [null, { primitives: 3 }], nodes: [{ mesh: 'x' }, 7, { mesh: -1 }], accessors: {}, animations: [{ samplers: [{ input: 9 }, null] }] }))), undefined, 'a strange plan throws nothing'); assert.deepEqual(await modelOf(b.at('none.glb')), {});
  // Two nodes with one mesh, a strip, and lines, which have no triangles.
  writeFileSync(p, glb({ ...V2, accessors: [{ count: 6 }, { count: 5 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }, { attributes: { POSITION: 1 }, mode: 5 }, { attributes: { POSITION: 0 }, mode: 1 }] }], nodes: [{ mesh: 0 }, { mesh: 0 }] })); assert.deepEqual(await modelOf(p), { inside: 'GLB, 10 triangles' });
});
const MODULES = join(import.meta.dirname, '../../node_modules'), KEN = join(MODULES, 'three/examples/fonts/ttf/kenpixel.ttf'), PLEX = join(MODULES, '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff');
/** Two fonts in one file, as Windows and macOS have them; the second has another name. */
function collection(): Buffer {
  const one = readFileSync(KEN), other = Buffer.from(one), n = one.readUInt16BE(4), head = Buffer.alloc(20); head.write('ttcf', 'latin1'); head.writeUInt32BE(0x10000, 4); head.writeUInt32BE(2, 8); head.writeUInt32BE(20, 12); head.writeUInt32BE(20 + one.length, 16);
  for (let i = 0; i < n; i++) if (other.toString('latin1', 12 + 16 * i, 16 + 16 * i) === 'name') { const from = other.readUInt32BE(20 + 16 * i), size = other.readUInt32BE(24 + 16 * i), t = other.subarray(from, from + size), a = Buffer.from('Ken', 'utf16le').swap16(), b = Buffer.from('Zed', 'utf16le').swap16(); for (let k = t.indexOf(a); k >= 0; k = t.indexOf(a, k)) b.copy(t, k); for (let k = t.indexOf('Ken'); k >= 0; k = t.indexOf('Ken', k)) t.write('Zed', k, 'latin1'); }
  for (const [b, by] of [[one, 20], [other, 20 + one.length]] as const) for (let i = 0; i < n; i++) b.writeUInt32BE(b.readUInt32BE(20 + 16 * i) + by, 20 + 16 * i);
  return Buffer.concat([head, one, other]);
}
test('a font is content: into assets/fonts, listed with its name, once, another name, another version', async t => {
  const b = bench(t); cpSync(KEN, join(b.from, 'ken.ttf')); cpSync(PLEX, join(b.from, 'plex.woff')); cpSync(`${PLEX}2`, join(b.from, 'plex.woff2')); writeFileSync(join(b.from, 'no.otf'), 'my notes');
  const r = await b.bring('assets', ...['ken.ttf', 'plex.woff', 'plex.woff2', 'no.otf'].map(f => join(b.from, f))); assert.ok(r.ok); assert.deepEqual(r.files, ['assets/fonts/ken.ttf', 'assets/fonts/plex.woff', 'assets/fonts/plex.woff2']); assert.match(r.said!, /^"no\.otf": This is no font\./);
  assert.deepEqual((await listContent(b.root)).items.map(i => [i.kind, i.inside, i.wrong]), [['font', 'TTF, KenPixel', undefined], ['font', 'WOFF, IBM Plex Sans SemiBold', undefined], ['font', 'WOFF2', undefined]]);
  cpSync(KEN, join(b.from, 'again.ttf')); assert.deepEqual(await b.bring('assets', join(b.from, 'again.ttf')), { ok: true, files: ['assets/fonts/ken.ttf'] }); mkdirSync(b.at('assets/mine')); writeFileSync(join(b.from, 'c.ttc'), collection()); assert.deepEqual(await b.bring('assets/mine', join(b.from, 'c.ttc')), { ok: true, files: ['assets/mine/c.ttc'] }, 'a folder that was chosen counts');
  assert.ok((await move(b.root, 'assets/fonts/ken.ttf', 'assets/fonts/Title.ttf')).ok); assert.deepEqual(await replace({ ...b.more, file: 'assets/fonts/Title.ttf', from: join(b.from, 'plex.woff'), trash: b.trash }), { ok: true, file: 'assets/fonts/Title.woff' }); await no(replace({ ...b.more, file: 'assets/fonts/Title.woff', from: b.src('x.png', 'arrow.png'), trash: b.trash }), /a font ends with \.ttf/);
});
test('what is no font, or only a part of one, is said in the words of the node; nothing throws', async t => {
  const b = bench(t), node = readFileSync(join(OF, '../../ix-draw/src/core/files.ts'), 'utf8'), p = join(b.from, 'f.ttf'), of = async (d: Buffer | string) => { writeFileSync(p, d); return fontOf(p); }, ken = readFileSync(KEN), plex = readFileSync(PLEX), two = readFileSync(`${PLEX}2`), all = collection();
  for (const d of ['', 'x', 'my notes, longer than a head of a font', readFileSync(join(OF, 'arrow.png'))]) { const { wrong } = await of(d); assert.match(wrong!, /no font/); assert.ok(node.includes(`'${wrong}'`)); }
  for (const f of [ken, plex, two, all]) for (const n of [5, 11, 40, 200, f.length >> 1, f.length - 1]) assert.match((await of(f.subarray(0, n))).wrong ?? '', /not complete|no font/, `${f.toString('latin1', 0, 4)} ${n}`);
  // Any number in the head may be a lie.
  for (const f of [ken, plex, all]) for (let i = 4; i < 300; i++) { const d = Buffer.from(f); d[i] = 0xff; const r = await of(d); assert.ok(r.inside || r.wrong, `${i}`); assert.ok(typeof fontFile(d, 'KenPixel').ok === 'boolean'); }
  assert.deepEqual(await fontOf(b.at('none.ttf')), {});
});
test('the browser has the last word: what it refuses is not brought, and in the list it is said', async t => {
  const b = bench(t); t.after(() => askBrowser(null)); mkdirSync(b.at('assets')); cpSync(KEN, join(b.from, 'k.ttf')); askBrowser(async () => false); await no(b.bring('assets', join(b.from, 'k.ttf')), /no font/); cpSync(KEN, b.at('assets/by hand.ttf')); assert.match((await listContent(b.root)).items[0]!.wrong!, /no font/); assert.ok(!existsSync(b.at('assets/fonts/k.ttf')));
});
test('a font of this PC: one of a collection, its name, what its maker does not allow, and no file left behind', async t => {
  const b = bench(t), all = collection(), names: string[] = [], paths: string[] = [], bring = async (path: string) => { names.push(basename(path)); paths.push(path); const r = await b.bring('assets', path); return r.ok ? { ok: true as const, file: r.files[0]! } : r; };
  const zed = fontFile(all, 'ZedPixel'); assert.ok(zed.ok); writeFileSync(join(b.from, 'z.ttf'), zed.bytes); assert.deepEqual(await fontOf(join(b.from, 'z.ttf')), { inside: 'TTF, ZedPixel' }); assert.equal(zed.end, 'ttf'); assert.equal(zed.varies, false); assert.match((fontFile(all, 'Other') as { reason: string }).reason, /is not in the file/);
  assert.deepEqual(await bringPcFont({ name: 'Zed: ../"Pixel"', postscript: 'ZedPixel', bytes: new Uint8Array(all) }, bring), { ok: true, file: 'assets/fonts/Zed Pixel.ttf', varies: false }); assert.deepEqual(names, ['Zed Pixel.ttf']); assert.ok(!existsSync(join(paths[0]!, '..')));
  const shut = Buffer.from(readFileSync(KEN)); for (let i = 0; i < shut.readUInt16BE(4); i++) if (shut.toString('latin1', 12 + 16 * i, 16 + 16 * i) === 'OS/2') shut.writeUInt16BE(2, shut.readUInt32BE(20 + 16 * i) + 8);
  const r = fontFile(shut, 'KenPixel'); assert.ok(!r.ok); assert.match(r.reason, /maker does not allow/); for (const bad of [null, {}, { name: 'x', postscript: 'x', bytes: 'x' }, { name: 'x', postscript: 'x', bytes: new Uint8Array(9) }]) assert.equal((await bringPcFont(bad, bring)).ok, false);
});
test('which file of this PC belongs to a name', () => {
  const f = (family: string, style: string, fullName = `${family} ${style}`) => ({ family, style, fullName, postscriptName: fullName.replaceAll(' ', ''), blob: async () => new Blob() }), l = [f('Georgia', 'Bold', 'Georgia Negreta'), f('Georgia', 'Italic'), f('Georgia', 'Regular', 'Georgia'), f('Georgia', 'Bold Italic'), f('Segoe', 'Light'), f('Segoe', 'Semibold', 'Segoe Semibold'), f('Segoe', 'Regular'), f('Impact', 'Regular'), f('Heavy', 'Bold')];
  const is = (name: string, bold = false, italic = false) => { const r = pickFace(l, name, bold, italic); return r && [r.face.fullName, r.bold, r.italic]; };
  assert.deepEqual(is('georgia'), ['Georgia', false, false]); assert.deepEqual(is('Georgia', true), ['Georgia Negreta', true, false]); assert.deepEqual(is('Georgia', false, true), ['Georgia Italic', false, true]); assert.deepEqual(is('Georgia', true, true), ['Georgia Bold Italic', true, true]);
  assert.deepEqual(is('Segoe'), ['Segoe Regular', false, false]); assert.deepEqual(is('Segoe Semibold'), ['Segoe Semibold', false, false]); assert.deepEqual(is('Impact', true), ['Impact Regular', false, false], 'the browser goes on to thicken it'); assert.equal(is('None'), null); assert.deepEqual(is('Heavy'), ['Heavy Bold', false, false], 'only a thick one is there: the browser takes it too'); assert.deepEqual(is('Heavy', true), ['Heavy Bold', true, false]);
});
test('a folder with nothing but calibration files is not shown as an empty one', async t => {
  const b = bench(t, ['assets/a.png', 'arrow.png']); mkdirSync(b.at('assets/calibration')); mkdirSync(b.at('assets/mixed')); mkdirSync(b.at('assets/empty')); writeFileSync(b.at('assets/calibration/left.mpcdi'), 'x'); writeFileSync(b.at('assets/mixed/l.mpcdi'), 'x'); cpSync(join(OF, 'arrow.png'), b.at('assets/mixed/b.png'));
  assert.deepEqual((await listContent(b.root)).folders, ['assets/empty', 'assets/mixed']);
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
test('tables: by hand, brought, written over, and what Excel keeps in its own way', async t => {
  const b = bench(t); mkdirSync(b.at('assets')); const put = (f: string, x: string | Buffer) => writeFileSync(b.at(`assets/${f}`), x), zip = Buffer.from([0x50, 0x4b, 3, 4, 20, 0, 6, 0]);
  put('Villes.csv', 'Ville;Année\nNîmes;-28\nLyon;-43\n'); put('tabs.TSV', 'A\tB\n1\t2\n'); put('notes.txt', 'A,B\n1,2\n'); put('renamed.csv', zip); put('empty.csv', '');
  for (const e of ['xlsx', 'xlsm', 'xlsb', 'xls', 'ods', 'numbers']) put(`book.${e}`, zip);
  const { items } = await listContent(b.root), of = (f: string) => items.find(i => i.file === `assets/${f}`)!;
  assert.ok(items.every(i => i.kind === 'table') && !of('notes.txt'), 'a text of any kind is no table'); assert.deepEqual(of('Villes.csv').table, { columns: ['Ville', 'Année: number'], rows: [['Nîmes', '-28'], ['Lyon', '-43']], count: 2 }); assert.equal(of('Villes.csv').inside, 'CSV, 2 rows, 2 columns'); assert.equal(of('tabs.TSV').table!.count, 1);
  for (const f of ['book.xlsx', 'book.xlsm', 'book.xlsb', 'book.xls', 'renamed.csv']) assert.match(of(f).wrong!, /is an Excel file\. In Excel: File, Save As, choose "CSV UTF-8"/, f);
  assert.match(of('book.ods').wrong!, /LibreOffice/); assert.match(of('book.numbers').wrong!, /Export To, CSV/); assert.ok(of('empty.csv').wrong);
  const from = (f: string, x: string | Buffer) => { const p = join(b.from, f); writeFileSync(p, x); return p; }, two = from('Two.csv', 'A\n1\n'), done = await b.bring('assets', two); assert.ok(done.ok && done.files[0] === 'assets/Two.csv');
  assert.ok((await replace({ ...b.more, file: 'assets/Two.csv', from: from('Three.csv', 'A\n1\n2\n'), trash: b.trash })).ok); assert.equal((await listContent(b.root)).items.find(i => i.file === 'assets/Two.csv')!.table!.count, 2, 'read again, for it has changed');
  // A long one is there with its size, and nobody reads it whole.
  put('long.csv', Buffer.alloc(3_000_000, 'a,b\n')); assert.match((await listContent(b.root)).items.find(i => i.file === 'assets/long.csv')!.wrong!, /MB/);
});
test('the sheets of the piece: read once, again when they change, and the last good one stays', async t => {
  let bytes: Record<string, string> = { 'assets/Towns.csv': 'Town\nOslo\n', 'assets/sea.mp4': '' }, reads = 0, stamp = 1, half = 0;
  const was = (globalThis as { window?: unknown }).window; t.after(() => { (globalThis as { window?: unknown }).window = was; });
  (globalThis as { window?: unknown }).window = { ix: { content: { list: async () => ({ items: Object.keys(bytes).map(file => ({ file, kind: file.endsWith('.csv') ? 'table' : 'film', ...(file.endsWith('.mp4') && { ms: 8000 }), size: bytes[file]!.length, modified: stamp })), folders: [] }) }, asset: async (_: string, _n: number, f: string) => { reads++; return half-- > 0 ? { ok: false, reason: 'another program holds it' } : { ok: true, is: new TextEncoder().encode(bytes[f]!) }; } } };
  const { createKnown } = await import('../../src/interactive/renderer/known.ts'), known = createKnown(1), one = await known(), rows = (k: Awaited<ReturnType<typeof known>>) => { const x = k.tables['assets/towns.csv']!; return 'wrong' in x ? x.wrong : x.rows.map(r => r[0]); };
  assert.deepEqual(rows(one), ['Oslo']); assert.deepEqual(one.films, { 'assets/sea.mp4': 8000 }); const same = await known(); assert.equal(same.tables, one.tables); assert.equal(reads, 1);
  // Excel holds the file for a moment.
  bytes = { ...bytes, 'assets/Towns.csv': 'Town\nOslo\nRiga\n' }; stamp++; half = 2; assert.deepEqual(rows(await known()), ['Oslo', 'Riga']);
  bytes = { ...bytes, 'assets/Towns.csv': '' }; stamp++; const bad = await known(); assert.deepEqual(rows(bad), ['Oslo', 'Riga']); const x = bad.tables['assets/towns.csv']!; assert.ok(!('wrong' in x) && x.says[0]!.startsWith('the last good table is used.'), JSON.stringify(x));
  bytes = { 'assets/sea.mp4': '' }; assert.deepEqual((await known()).tables, {});
});

test('a sky that cannot be read for a moment does not stop the list, then or later', async t => {
  const b = bench(t);
  mkdirSync(b.at('assets'), { recursive: true }); writeFileSync(b.at('assets/sun.hdr'), '#?RADIANCE\n\n-Y 2 +X 4\n'); writeFileSync(b.at('assets/sheet.csv'), 'a,b\n1,2\n');
  // Another program holds the file, or it was just renamed.
  const real = fs.promises.open;
  t.mock.method(fs.promises, 'open', (p: string, ...rest: never[]) => (String(p).endsWith('.hdr') ? Promise.reject(Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' })) : real(p, ...rest)));
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  assert.deepEqual((await listContent(b.root)).items.map(i => i.file), ['assets/sheet.csv', 'assets/sun.hdr']);
  writeFileSync(b.at('assets/later.csv'), 'a\n1\n');
  assert.equal((await listContent(b.root)).items.length, 3);
});

test('a file that its reader trips over says nothing, and does not stop the list, then or later', async t => {
  const b = bench(t);
  // Right JSON that is no model: asked for its version, it throws.
  mkdirSync(b.at('assets'), { recursive: true }); writeFileSync(b.at('assets/odd.gltf'), '{"asset":{"version":{"toString":1}}}'); writeFileSync(b.at('assets/sheet.csv'), 'a,b\n1,2\n');
  const first = (await listContent(b.root)).items;
  assert.deepEqual(first.map(i => i.file), ['assets/odd.gltf', 'assets/sheet.csv']);
  assert.match(first[1]!.inside!, /1 row/);
  writeFileSync(b.at('assets/later.csv'), 'a\n1\n');
  assert.equal((await listContent(b.root)).items.length, 3);
});
