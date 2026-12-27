// Files that a person gives in the chat, on real small files in a folder of their own: found, named, tried from where they lie, copied with Accept.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { deflateSync } from 'node:zlib';
import { autumn } from '../../packages/ix-contracts/src/fixtures.ts';
import type { Project } from '../../packages/ix-contracts/src/index.ts';
import { usesOf } from '../../packages/ix-content/src/uses.ts';
import { probe } from '../../packages/ix-engine/src/index.ts';
import { apart } from '../../packages/ix-mcp/src/index.ts';
import { createCheck } from '../../packages/ix-chat/src/index.ts';
import { playFrame, startPlay } from '../../packages/ix-play/src/index.ts';
import { createHistory, did, saveProject, undo } from '../../packages/ix-project/src/index.ts';
import { createAssets } from '../../src/interactive/main/assets.ts';
import { createAssistant } from '../../src/interactive/main/assistant.ts';
import type { Inside } from '../../src/interactive/main/assistant.ts';
import { createGiven, pathIn } from '../../src/interactive/main/given.ts';
import { createDesk, renamed } from '../../src/interactive/renderer/proposal.ts';

const tmp = await realpath(await mkdtemp(join(tmpdir(), 'ix-given-'))), go = () => new AbortController().signal, quiet = () => {};
const ends: (() => void)[] = [];
after(async () => { for (const f of ends) f(); await rm(tmp, { recursive: true, force: true, maxRetries: 5 }); });
const crc = (b: Buffer) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
const chunk = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), e = Buffer.alloc(4); l.writeUInt32BE(d.length); e.writeUInt32BE(crc(b)); return Buffer.concat([l, b, e]); };
/** A whole small PNG of one grey. */
const png = (grey: number) => { const h = Buffer.alloc(13); h.writeUInt32BE(4, 0); h.writeUInt32BE(3, 4); h[8] = 8; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: 3 }, () => Buffer.from([0, grey, grey, grey, grey]))))), chunk('IEND', Buffer.alloc(0))]); };
let n = 0;
async function place(files: Record<string, Buffer> = {}) {
  const base = join(tmp, `t${++n}`), root = join(base, 'project'), out = join(base, 'secret place');
  await mkdir(join(root, 'assets'), { recursive: true }); await mkdir(out);
  for (const [f, b] of Object.entries(files)) { await mkdir(join(base, f, '..'), { recursive: true }); await writeFile(join(base, f), b); }
  return { root, out, base };
}
const one = async (d: ReturnType<typeof createGiven>, path: string) => { const r = await d.look(1, path); assert.ok(r.ok, r.ok ? '' : r.reason); assert.equal(r.given.length, 1); d.send(1, r.given.map(g => g.id)); return r.given[0]!; };

test('a path as one writes it: whole, of this PC, and never of the network', () => {
  const w = (t: string) => pathIn(t, true, 'C:\\Users\\me'), l = (t: string) => pathIn(t, false, '/home/me');
  for (const t of ['D:\\films\\tide.mp4', ' "D:\\films\\tide.mp4" ', 'D:/films/tide.mp4', 'file:///D:/films/tide.mp4']) assert.deepEqual(w(t), { path: 'D:\\films\\tide.mp4' }, t);
  for (const t of ['/films/a b.mp4', "'/films/a b.mp4'", 'file:///films/a%20b.mp4']) assert.deepEqual(l(t), { path: '/films/a b.mp4' }, t);
  for (const t of ['\\\\pc\\share\\a.mp4', '//pc/share/a.mp4', '\\\\?\\UNC\\pc\\a.mp4', '\\/pc/a.mp4', 'file://pc/share/a.mp4', 'file:////pc/share/a.mp4']) { const r = w(t); assert.ok('reason' in r && /another machine/.test(r.reason), t); }
  for (const t of ['tide.mp4', 'D:tide.mp4', '..\\a.mp4', '\\films\\a.mp4', 'D:\\a.mp4:hidden', '', 'https://a.b/c.mp4']) assert.ok('reason' in w(t), t);
  assert.ok('reason' in l('films/a.mp4')); assert.ok('path' in pathIn('~/a.mp4'));
});
test('given: a name as in the project, facts, and the same file is one', async () => {
  const p = await place({ 'secret place/tide.png': png(9), 'secret place/notes.txt': Buffer.from('x') }), d = createGiven({ root: () => p.root }), g = await one(d, join(p.out, 'tide.png'));
  assert.equal(g.file, 'assets/tide.png'); assert.equal(g.kind, 'image'); assert.match(g.inside!, /4 × 3/); assert.equal(g.wrong, undefined); assert.ok(!JSON.stringify([g, d.list(1), d.items(1)]).includes('secret'));
  assert.equal((await one(d, pathToFileURL(join(p.out, 'tide.png')).href)).id, g.id); assert.equal(d.list(1).length, 1); assert.deepEqual(await readdir(join(p.root, 'assets')), [], 'nothing is copied yet');
  for (const [f, no] of [['none.mp4', /"none.mp4" is not there/], ['notes.txt', /"notes.txt" cannot be used/]] as const) { const r = await d.look(1, join(p.out, f)); assert.ok(!r.ok && no.test(r.reason) && !r.reason.includes('secret'), JSON.stringify(r)); }
  d.drop(1, g.id); assert.equal(d.list(1).length, 0); assert.equal(d.real(1, g.file), null);
});
test('a folder comes with all that can be used', async () => {
  const p = await place({ 'secret place/set/a.png': png(1), 'secret place/set/b.png': png(2), 'secret place/set/c.txt': Buffer.from('x') }), d = createGiven({ root: () => p.root }), r = await d.look(1, join(p.out, 'set'));
  assert.ok(r.ok); assert.deepEqual(r.given.map(g => g.file), ['assets/set/a.png', 'assets/set/b.png']);
});
test('only what was given is found outside of the project, only in its session, and the project comes first', async () => {
  const p = await place({ 'secret place/tide.png': png(9), 'secret place/other.png': png(8) }), d = createGiven({ root: () => p.root }), a = createAssets(tmp, quiet, d.real); ends.push(() => a.stop()); a.opened(1, p.root);
  await assert.rejects(a.at(1, 'assets/tide.png')); await one(d, join(p.out, 'tide.png'));
  assert.equal(await a.at(1, 'assets/tide.png'), join(p.out, 'tide.png'));
  for (const f of ['assets/other.png', 'assets/tide.png/../other.png', 'assets/../tide.png', join(p.out, 'tide.png'), 'assets']) assert.equal(d.real(1, f), null, f);
  await assert.rejects(a.at(1, 'assets/other.png')); await assert.rejects(a.at(2, 'assets/tide.png'));
  await writeFile(join(p.root, 'assets', 'tide.png'), png(1)); assert.equal(await a.at(1, 'assets/tide.png'), join(p.root, 'assets', 'tide.png'));
});
test('names: one that is taken gets a number; two of one name stay two, whichever is copied first', async () => {
  const p = await place({ 'project/assets/tide.png': png(1), 'secret place/tide.png': png(2), 'secret place/x/tide.png': png(3) }), d = createGiven({ root: () => p.root });
  const a = await one(d, join(p.out, 'tide.png')), b = await one(d, join(p.out, 'x', 'tide.png')); assert.deepEqual([a.file, b.file], ['assets/tide-2.png', 'assets/tide-3.png']);
  const r = await d.bring(1, [b.file], go(), quiet); assert.deepEqual(r, { ok: true, names: { [b.file]: b.file } }); assert.deepEqual(d.list(1).map(g => g.file), [a.file]);
  assert.deepEqual(await d.bring(1, [a.file, b.file], go(), quiet), { ok: true, names: { [a.file]: a.file, [b.file]: b.file } }); assert.equal((await readdir(join(p.root, 'assets'))).length, 3);
});
test('its twin is in the project already: nothing is copied, and the name leads there; what lies in the project keeps its name', async () => {
  const p = await place({ 'project/assets/old.png': png(5), 'secret place/tide.png': png(5) }), d = createGiven({ root: () => p.root }), g = await one(d, join(p.out, 'tide.png'));
  assert.deepEqual(await d.bring(1, [g.file], go(), quiet), { ok: true, names: { 'assets/tide.png': 'assets/old.png' } }); assert.deepEqual(await readdir(join(p.root, 'assets')), ['old.png']);
  assert.equal((await one(d, join(p.root, 'assets', 'old.png'))).file, 'assets/old.png');
});
test('no folder, a file that went away, a copy that was stopped, a full disk: said, and nothing is left behind', async () => {
  const p = await place({ 'secret place/tide.png': png(9) }), stop = new AbortController(); stop.abort();
  let d = createGiven({ root: () => null }), g = await one(d, join(p.out, 'tide.png')), r = await d.bring(1, [g.file], go(), quiet); assert.ok(!r.ok && /Save it first/.test(r.reason));
  d = createGiven({ root: () => p.root, free: async () => 10 }); g = await one(d, join(p.out, 'tide.png')); r = await d.bring(1, [g.file], go(), quiet); assert.ok(!r.ok && /too full/.test(r.reason));
  assert.deepEqual(await d.bring(1, [g.file], stop.signal, quiet), { ok: false, reason: '' }); await rm(join(p.out, 'tide.png')); r = await d.bring(1, [g.file], go(), quiet); assert.ok(!r.ok && /not where it was/.test(r.reason) && !r.reason.includes('secret'));
  r = await d.bring(1, ['assets/never.png'], go(), quiet); assert.ok(!r.ok); assert.deepEqual(await readdir(p.root), ['assets']); assert.equal(d.list(1).length, 1);
});

/** The real tools and the real desk of the author. */
async function bench(p: { root: string }, bring?: (s: AbortSignal) => Promise<void>) {
  const worker = new URL('../../packages/ix-mcp/src/worker.ts', import.meta.url), given = createGiven({ root: () => p.root }); let h = createHistory(autumn());
  const play = startPlay(h.now, 0).play, sent: string[] = [], is: unknown[] = [];
  const door = createAssistant({ given, file: join(tmp, `door${++n}.json`), worker, copy: quiet, tell: quiet, ask: q => setTimeout(() => desk.hear(structuredClone(q)), 0) });
  const desk = createDesk({ doc: () => ({ session: 1, path: p.root, project: h.now, running: { play, out: playFrame(play, { t: play.t, hands: [], touch: [] }).out } }), takeText: quiet, accept: (_s, from, x) => { if (h.now !== from) return false; h = did(h, x); return true; }, tell: m => door.heard(structuredClone(m)),
    bring: async (s, f, o) => { await bring?.(o.signal); return given.bring(s, f, o.signal, o.progress); } }, 0);
  ends.push(() => door.stop());
  const who: Inside = { id: 'chat', name: 'Chat', talk: 'talk1', gate: createCheck(apart(worker)), sent: name => sent.push(name), is: (_n, d) => is.push(d), show: quiet };
  const call = async (name: string, args: object) => { const r = await (await door.inside(who)).call(name, args); return JSON.stringify(r); };
  return { given, desk, call, sent, is, door, get h() { return h; }, back() { h = undo(h); }, files: (x: Project) => usesOf(x).map(u => u.file) };
}
const film = (file: string) => ({ why: 'The picture on the wall', edits: [{ do: 'addNode', graph: 'root', id: 'given1', node: { use: 'artlux/image-file@1', set: { File: file } } }] });

test('the model sees the name and never the path; Accept copies, renames, and is one step of undo', async () => {
  const p = await place({ 'project/assets/old.png': png(5), 'secret place/tide.png': png(5) }), b = await bench(p); await one(b.given, join(p.out, 'tide.png'));
  const list = await b.call('look', { at: ['assets'] }); assert.match(list, /assets\/tide\.png/); assert.ok(!list.includes('secret'));
  const said = await b.call('edit', film('assets/tide.png')); assert.equal(b.sent.length, 1, said); assert.ok(!said.includes('secret'));
  const w = b.desk.of(1)!; assert.deepEqual([w.given, w.missing.includes('assets/tide.png')], [['assets/tide.png'], false]); assert.equal(b.h.past.length, 0); assert.deepEqual(await readdir(join(p.root, 'assets')), ['old.png']);
  await b.desk.accept(b.sent[0]!); assert.deepEqual(b.is, ['accepted']); assert.equal(b.h.past.length, 1); assert.ok(b.files(b.h.now).includes('assets/old.png') && !b.files(b.h.now).includes('assets/tide.png'));
  b.back(); assert.ok(!b.files(b.h.now).includes('assets/old.png'));
  // The old name still works, as the model may write it again.
  const again = await b.call('edit', film('assets/tide.png')); assert.equal(b.sent.length, 2, again); await b.desk.accept(b.sent[1]!); assert.ok(b.files(b.h.now).includes('assets/old.png'));
});
test('another project comes in: read beside this one, nothing copied before Accept, then one step of undo', async () => {
  const p = await place({ 'project/assets/tide.png': png(1), 'project/assets/same.png': png(7), 'other/assets/tide.png': png(2), 'other/assets/twin.png': png(7), 'other/assets/new.png': png(3) }), b = await bench(p), other = autumn();
  for (const [i, f] of ['tide', 'twin', 'new', 'gone'].entries()) other.root.nodes[`own${i}`] = { use: 'artlux/image-file@1', at: [i * 200, 900], set: { File: `assets/${f}.png` } };
  for (const [f, s] of Object.entries(saveProject(other))) { await mkdir(join(p.base, 'other', f, '..'), { recursive: true }); await writeFile(join(p.base, 'other', f), s); }
  const edits = [{ do: 'makeScene', name: 'Here' }, { do: 'bringProject', project: 'other', name: 'There' }], said = await b.call('edit', { why: 'A second scene', edits }); assert.equal(b.sent.length, 1, said); assert.match(said, /tide-2\.png/); assert.ok(!said.includes(p.base));
  const w = b.desk.of(1)!; assert.deepEqual(w.given.sort(), ['assets/new.png', 'assets/tide-2.png', 'assets/twin.png']); assert.ok(w.missing.includes('assets/gone.png')); assert.deepEqual((await readdir(join(p.root, 'assets'))).sort(), ['same.png', 'tide.png']); assert.deepEqual(b.given.list(1), []); assert.equal(b.h.past.length, 0);
  await b.desk.accept(b.sent[0]!); assert.deepEqual(b.is, ['accepted'], b.desk.trouble(b.sent[0]!) ?? b.desk.note ?? ''); assert.equal(b.h.past.length, 1);
  // What is here under another name is used from there, as with every file that comes in.
  const l = b.files(b.h.now); assert.ok(l.includes('assets/tide-2.png') && l.includes('assets/new.png') && l.includes('assets/same.png') && !l.includes('assets/twin.png')); assert.deepEqual((await readdir(join(p.root, 'assets'))).sort(), ['new.png', 'same.png', 'tide-2.png', 'tide.png']); assert.ok((await readFile(join(p.root, 'assets/tide.png'))).equals(png(1)));
  assert.equal(b.h.now.root.nodes.scenes!.machine && Object.keys(b.h.now.root.nodes.scenes!.machine.states).length, 2); b.back(); assert.equal(b.h.now.root.nodes.scenes, undefined);
});
test('a file that nobody gave stays missing', async () => {
  const p = await place({ 'secret place/tide.png': png(5) }), b = await bench(p); await b.call('edit', film('assets/tide.png')); assert.equal(b.sent.length, 0);
});
test('a stopped copy leaves the proposal, says so, and it can be accepted again', async () => {
  const p = await place({ 'secret place/tide.png': png(5) }); let wait = true;
  const b = await bench(p, s => (wait ? new Promise(ok => s.addEventListener('abort', () => ok())) : Promise.resolve())); await one(b.given, join(p.out, 'tide.png')); const said = await b.call('edit', film('assets/tide.png')); assert.equal(b.sent.length, 1, said);
  const name = b.sent[0]!, over = b.desk.accept(name); assert.equal(b.desk.copying?.name, name); assert.ok(b.desk.asleep()); b.desk.refuse(name); assert.ok(b.desk.of(1), 'no second click meanwhile'); b.desk.stopCopy(); await over;
  assert.equal(b.desk.of(1)?.name, name); assert.match(b.desk.trouble(name)!, /stopped/); assert.equal(b.h.past.length, 0); assert.ok(!existsSync(join(p.root, 'assets', 'tide.png')));
  wait = false; await b.desk.accept(name); assert.equal(b.desk.trouble(name), null); assert.equal(b.h.past.length, 1); assert.ok(existsSync(join(p.root, 'assets', 'tide.png'))); assert.ok(b.files(b.h.now).includes('assets/tide.png'));
});
test('a 3D scene is one thing: its own files are found, and nothing beside its folder', async () => {
  const p = await place({ 'secret place/Room/scene.json': Buffer.from('{}'), 'secret place/Room/scene.js': Buffer.from(''), 'secret place/Room/tex/a.png': png(1), 'secret place/b.png': png(2) }), d = createGiven({ root: () => p.root }), g = await one(d, join(p.out, 'Room'));
  assert.deepEqual([g.kind, g.file], ['scene', 'assets/Room']); assert.equal(d.real(1, 'assets/Room/tex/a.png'), join(p.out, 'Room', 'tex', 'a.png')); assert.equal(d.of(1, 'assets/Room/scene.js'), 'assets/Room');
  for (const f of ['assets/Room/../b.png', 'assets/Roomy/scene.js', 'assets/Room/none.js']) assert.equal(d.real(1, f), null, f);
});

test('what was not sent yet is known to nobody; a file that cannot be read says so without its place', async () => {
  const p = await place({ 'secret place/tide.png': png(9), 'secret place/bad.png': Buffer.from('no picture') }), d = createGiven({ root: () => p.root }), r = await d.look(1, join(p.out, 'tide.png')); assert.ok(r.ok);
  assert.deepEqual([d.items(1), d.of(1, 'assets/tide.png'), d.real(1, 'assets/tide.png')], [[], null, null]); d.send(1, r.given.map(g => g.id)); assert.equal(d.items(1).length, 1); assert.ok(d.real(1, 'assets/tide.png'));
  const b = await one(d, join(p.out, 'bad.png')); assert.ok(b.wrong); assert.doesNotMatch(JSON.stringify([b, d.items(1)]), /secret/);
  assert.equal(probe(p.out), 'cannot be read (EISDIR)');
});
test('new names all at once, also in lists that are a text; code with an old name is not guessed at', () => {
  const file = (id: string, value: string) => ({ do: 'setSetting' as const, graph: 'root' as const, id, name: 'File', value }), names = { 'assets/tide.png': 'assets/tide-2.png', 'assets/tide-2.png': 'assets/tide-3.png' };
  assert.deepEqual(renamed([file('a', 'assets/tide.png'), file('b', 'assets/tide-2.png'), file('c', 'assets/tide.png2'), file('d', '[{"file":"assets/tide.png"}]')].filter(e => e.id !== 'c'), names), [file('a', 'assets/tide-2.png'), file('b', 'assets/tide-3.png'), file('d', '[{"file":"assets/tide-2.png"}]')]);
  assert.equal(typeof renamed([file('a', "load('assets/tide.png')")], names), 'string'); const same = [file('a', 'assets/x.png')]; assert.equal(renamed(same, { 'assets/x.png': 'assets/x.png' }), same);
});
test('a name with an accent, however its signs are stored', async () => {
  const nfd = 'marée.png'.normalize('NFD'), p = await place({ [`secret place/${nfd}`]: png(3) }), d = createGiven({ root: () => p.root }), g = await one(d, join(p.out, nfd)); assert.equal(g.file, 'assets/marée.png'.normalize('NFC')); assert.ok(d.real(1, `assets/${nfd}`)); assert.ok(d.real(1, 'assets/marée.png'.normalize('NFC')));
});
test('a folder on the way that is a link leads nowhere it should not', { skip: process.platform !== 'win32' }, async () => {
  const p = await place({ 'secret place/a/tide.png': png(3) }), d = createGiven({ root: () => p.root }); await symlink(join(p.out, 'a'), join(p.base, 'near'), 'junction'); assert.ok((await d.look(1, join(p.base, 'near', 'tide.png'))).ok);
});
