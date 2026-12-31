import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { newLibrary, oldVersions, readLibrary, readOldBlock, removeBlock, writeBlock } from '../src/index.ts';

const tmp = fs.mkdtempSync(join(tmpdir(), 'ix-lib-')), bytes = (s: string) => new TextEncoder().encode(s);
after(() => fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }));
const make = async (name: string) => { const dir = join(tmp, name); await newLibrary(dir, 'team', 'Team'); return dir; };
const files = (version: number, more: Record<string, string> = {}) => ({ 'block.json': JSON.stringify({ id: 'quiz', version }), 'patches/quiz.json': `quiz ${version}`, ...more });
const good = async (p: Promise<{ ok: boolean }>) => assert.deepEqual(await p, { ok: true });
const list = (dir: string) => (fs.readdirSync(dir, { recursive: true }) as string[]).map(f => f.replace(/\\/g, '/')).sort();
const raw = (dir: string, path: string, text: string) => { const to = join(dir, path); fs.mkdirSync(join(to, '..'), { recursive: true }); fs.writeFileSync(to, text); };
const DIES = fileURLToPath(new URL('./block-dies.ts', import.meta.url));
const versionIn = (f: Record<string, string>) => (JSON.parse(f['block.json']!) as { version: number }).version;

test('a block is written, read, written again; its old versions, its look and its examples stay', async () => {
  const dir = await make('a');
  await good(writeBlock(dir, 'quiz', { files: files(1, { 'patches/card.json': 'c' }), look: { name: 'look.webp', data: bytes('moves') }, examples: { 'a.png': bytes('A'), 'more/b.txt': bytes('B') } }, null));
  const { seen, ...first } = (await readLibrary(dir)).blocks[0]!; assert.ok(seen); assert.deepEqual({ ...await readLibrary(dir), blocks: [first] }, { id: 'team', name: 'Team', broken: [], blocks: [{ folder: 'quiz', files: files(1, { 'patches/card.json': 'c' }), look: 'look.webp', examples: ['a.png', 'more/b.txt'] }] });
  for (let v = 1; v < 9; v++) await good(writeBlock(dir, 'quiz', { files: files(v + 1) }, v));
  const [b] = (await readLibrary(dir)).blocks; assert.deepEqual(b!.files, files(9)); assert.equal(b!.look, 'look.webp'); assert.deepEqual(b!.examples, ['a.png', 'more/b.txt']);
  assert.deepEqual(await oldVersions(dir, 'quiz'), [8, 7, 6, 5, 4]); assert.deepEqual((await readOldBlock(dir, 'quiz', 6))!.files, files(6)); assert.equal(await readOldBlock(dir, 'quiz', 1), null);
  await good(writeBlock(dir, 'quiz', { files: files(10), look: null, examples: {} }, 9)); const [c] = (await readLibrary(dir)).blocks; assert.equal(c!.look, undefined); assert.deepEqual(c!.examples, []);
  assert.ok(!list(dir).some(f => /^\.artlux/.test(f)), 'nothing is left');
  await assert.rejects(newLibrary(dir, 'x', 'X'), /already/);
});
test('what somebody else has kept meanwhile is not written over', async () => {
  const dir = await make('b'); await good(writeBlock(dir, 'quiz', { files: files(1) }, null)); await good(writeBlock(dir, 'quiz', { files: files(2) }, 1));
  const was = list(dir);
  for (const [v, why] of [[1, /somebody else/], [null, /already/]] as const) { const r = await writeBlock(dir, 'quiz', { files: files(3) }, v); assert.ok(!r.ok); assert.match(r.why, why); }
  const r = await writeBlock(dir, 'new', { files: files(3) }, 1); assert.ok(!r.ok); assert.deepEqual(list(dir), was);
});
test('names that lead elsewhere are refused', async () => {
  const dir = await make('c');
  for (const f of ['..', '../x', 'a/b', 'C:\\x', '.git', 'con', 'NUL.txt', 'x.', '', 'a\u0000b']) { await assert.rejects(writeBlock(dir, f, { files: files(1) }, null), /cannot be/, f); await assert.rejects(removeBlock(dir, f), /cannot be/); }
  for (const f of ['../x.json', 'patches/../../x.json', 'patches/a b.json', 'run.js', 'patches/x.js']) await assert.rejects(writeBlock(dir, 'q', { files: { ...files(1), [f]: 'x' } }, null), /not the name/, f);
  for (const f of ['../x', 'a\\b', '/x', 'a/b/c/d', '.x', 'aux.png']) await assert.rejects(writeBlock(dir, 'q', { files: files(1), examples: { [f]: bytes('x') } }, null), /not the name/, f);
  assert.deepEqual(list(dir), ['library.json']);
});
test('a program that dies at any rename leaves the old block or the new one, never a half, and no version is lost', async () => {
  for (const was of ['null', '1', '2']) {
    const start = async () => { const dir = await make(`n${was}`); if (was !== 'null') await good(writeBlock(dir, 'quiz', { files: files(1) }, null)); if (was === '2') await good(writeBlock(dir, 'quiz', { files: files(2) }, 1)); return dir; };
    const v = was === 'null' ? 0 : Number(was), next = JSON.stringify(files(v + 1)), whole = spawnSync(process.execPath, [DIES, await start(), 'quiz', next, was, 'none'], { encoding: 'utf8' }), { r, n } = JSON.parse(whole.stdout) as { r: { ok: boolean }; n: number };
    assert.ok(r.ok); assert.equal(n, was === 'null' ? 1 : was === '1' ? 2 : 3);
    for (let k = 0; k < n; k++) {
      fs.rmSync(join(tmp, `n${was}`), { recursive: true }); const dir = await start();
      assert.notEqual(spawnSync(process.execPath, [DIES, dir, 'quiz', next, was, String(k)]).status, 0);
      const seen = (await readLibrary(dir)).blocks[0], at = seen ? versionIn(seen.files) : 0;
      assert.ok(at === v + 1 || (at === v && was !== 'null'), `${was} ${k}: ${at}`); assert.deepEqual(seen!.files, files(at));
      // The next one that writes finds everything in order.
      await good(writeBlock(dir, 'quiz', { files: files(at + 1) }, at));
      assert.deepEqual(await oldVersions(dir, 'quiz'), Array.from({ length: at }, (_, i) => at - i)); assert.ok(!list(dir).some(f => /^\.artlux/.test(f)));
    }
  }
});
test('a program that dies while the texts are written leaves nothing that is read', async () => {
  const dir = await make('half'); raw(dir, '.artlux-new-quiz/block.json', '{"ver'); assert.deepEqual((await readLibrary(dir)).blocks, []); assert.deepEqual((await readLibrary(dir)).broken, []);
  await good(writeBlock(dir, 'quiz', { files: files(1) }, null)); assert.ok(!list(dir).some(f => /^\.artlux/.test(f)));
});
test('several programs write at once: one of them is taken, whole; and who reads never sees the block missing', async () => {
  const dir = await make('many'); await good(writeBlock(dir, 'quiz', { files: files(1) }, null));
  const all = await Promise.all(Array.from({ length: 5 }, (_, i) => promisify(execFile)(process.execPath, [DIES, dir, 'quiz', JSON.stringify(files(2, { 'patches/who.json': String(i) })), '1', 'none'])));
  assert.equal(all.filter(x => (JSON.parse(x.stdout) as { r: { ok: boolean } }).r.ok).length, 1); assert.deepEqual(await oldVersions(dir, 'quiz'), [1]);
  let done = false, reads = 0; const reader = (async () => { while (!done) { const l = await readLibrary(dir); reads++; assert.equal(l.blocks.length, 1, JSON.stringify(l)); assert.deepEqual(l.broken, []); } })();
  for (let v = 2; v < 12; v++) { await good(writeBlock(dir, 'quiz', { files: files(v + 1) }, v)); await new Promise(r => setTimeout(r, 40)); } done = true; await reader; assert.ok(reads > 1);
});
test('a damaged library: what is broken is named, the others are there, no link is followed', async () => {
  const dir = await make('bad'), secret = join(tmp, 'secret'); raw(secret, 'block.json', '{"id":"s"}'); raw(secret, 'patches/s.json', 'SECRET');
  await good(writeBlock(dir, 'good', { files: files(1) }, null));
  raw(dir, 'nocard/patches/x.json', '{}'); raw(dir, 'notes/read me.txt', 'x'); raw(dir, 'readme.txt', 'x');
  raw(dir, 'big/block.json', ''); fs.truncateSync(join(dir, 'big/block.json'), 5e6);
  raw(dir, 'many/block.json', '{}'); for (let i = 0; i < 201; i++) raw(dir, `many/patches/p${i}.json`, '{}');
  fs.mkdirSync(join(dir, 'folder/block.json'), { recursive: true }); raw(dir, 'inner/block.json', '{}');
  fs.symlinkSync(secret, join(dir, 'link'), 'junction'); fs.symlinkSync(join(secret, 'patches'), join(dir, 'inner/patches'), 'junction'); raw(dir, 'ex/block.json', '{}'); fs.mkdirSync(join(dir, 'ex/examples')); fs.symlinkSync(secret, join(dir, 'ex/examples/out'), 'junction');
  const l = await readLibrary(dir); assert.deepEqual(l.blocks.map(b => b.folder), ['ex', 'good']); assert.deepEqual(l.blocks[0]!.examples, []); assert.doesNotMatch(JSON.stringify(l), /SECRET/);
  assert.deepEqual(l.broken.map(b => b.folder), ['big', 'folder', 'inner', 'link', 'many', 'nocard']); for (const b of l.broken) assert.ok(!b.why.includes(tmp), b.why);
  for (let i = 0; i < 500; i++) raw(dir, `z${i}/block.json`, '{}'); const more = await readLibrary(dir); assert.ok(more.blocks.length <= 500 && more.blocks.some(b => b.folder === 'good')); assert.ok(more.broken.some(b => /500/.test(b.why)));
});
test('a folder that is away, is no library, or does not answer is said, soon', async () => {
  assert.match((await readLibrary(join(tmp, 'nowhere'))).away!, /not there/);
  fs.mkdirSync(join(tmp, 'plain')); assert.match((await readLibrary(join(tmp, 'plain'))).away!, /not a library/);
  for (const t of ['{', '[]', 'null', '{"format":1,"id":"../x"}', '{"format":7,"id":"x"}']) { fs.writeFileSync(join(tmp, 'plain/library.json'), t); assert.match((await readLibrary(join(tmp, 'plain'))).away!, /not a library/, t); }
  const real = fs.promises.readdir, dir = await make('slow'); let calls = 0; const held: (() => void)[] = [];
  (fs.promises as unknown as Record<string, unknown>).readdir = (...a: unknown[]) => { if (String(a[0]).startsWith(dir)) calls++; /* An earlier test may still be reading its own folder. */ return new Promise((ok, no) => held.push(() => (real as (...x: unknown[]) => Promise<unknown>)(...a).then(ok, no))); }; syncBuiltinESMExports();
  try { const t = performance.now(); for (let i = 0; i < 4; i++) assert.match((await readLibrary(dir, 50)).away!, /does not answer/); assert.ok(performance.now() - t < 4000); /* Under one wait of the usual 5 s: the 50 ms of this call count. */ assert.ok(calls <= 2, `they do not pile up: ${calls}`); }
  finally { fs.promises.readdir = real; syncBuiltinESMExports(); held.forEach(f => f()); }
  await new Promise(r => setTimeout(r, 100)); assert.equal((await readLibrary(dir)).away, undefined, 'and later it is there again');
});
test('only what this app wrote is removed, and all of it', async () => {
  const dir = await make('del'); await good(writeBlock(dir, 'quiz', { files: files(1), examples: { 'a.png': bytes('A') } }, null)); await good(writeBlock(dir, 'quiz', { files: files(2) }, 1));
  raw(dir, 'hand/block.json', '{}'); const no = async (f: string) => { const was = list(dir), r = await removeBlock(dir, f); assert.ok(!r.ok); assert.match(r.why, /did not write/); assert.deepEqual(list(dir), was); };
  await no('hand'); raw(dir, 'quiz/my notes.txt', 'x'); await no('quiz'); fs.unlinkSync(join(dir, 'quiz/my notes.txt')); raw(dir, 'quiz/old/1/mine.txt', 'x'); await no('quiz'); fs.unlinkSync(join(dir, 'quiz/old/1/mine.txt'));
  const far = join(tmp, 'far'); raw(far, 'keep.txt', 'x'); fs.symlinkSync(far, join(dir, 'quiz/examples/far'), 'junction'); await no('quiz'); fs.rmSync(join(dir, 'quiz/examples/far'));
  await good(removeBlock(dir, 'quiz')); assert.deepEqual(list(dir), ['hand', 'hand/block.json', 'library.json']); assert.ok(fs.existsSync(join(far, 'keep.txt'))); assert.equal((await removeBlock(dir, 'quiz')).ok, false);
});
test('a change is seen without opening a file that did not change, and reading is no change', async () => {
  const dir = await make('mark'); await good(writeBlock(dir, 'quiz', { files: files(1) }, null)); const seen = async () => (await readLibrary(dir)).blocks.map(b => `${b.folder} ${b.seen}`).join(); let last = await seen(); assert.equal(await seen(), last);
  let opened = 0; const real = fs.promises.readFile; (fs.promises as unknown as Record<string, unknown>).readFile = (...a: unknown[]) => { if (/quiz/.test(String(a[0]))) opened++; return (real as (...x: unknown[]) => unknown)(...a); }; syncBuiltinESMExports();
  try { await seen(); } finally { fs.promises.readFile = real; syncBuiltinESMExports(); } assert.equal(opened, 0);
  const changed = async (f: () => unknown) => { await f(); const is = await seen(); assert.notEqual(is, last); last = is; };
  await changed(() => fs.writeFileSync(join(dir, 'quiz/patches/quiz.json'), 'longer than it was')); await changed(() => writeBlock(dir, 'quiz', { files: files(2) }, 1)); await changed(() => raw(dir, 'b/block.json', '{}')); await changed(() => fs.rmSync(join(dir, 'b'), { recursive: true })); await changed(() => raw(dir, 'quiz/look.png', 'x'));
});
/** A disk on which each call takes `ms` more. `ms` can be changed; Infinity: no answer at all, until it is over. */
function slow(part: string) {
  const p = fs.promises as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>, real = Object.fromEntries(['lstat', 'stat', 'readdir', 'readFile', 'open'].map(k => [k, p[k]!])), held: (() => void)[] = [], me = { ms: 0, most: 0, end() { Object.assign(p, real); syncBuiltinESMExports(); held.forEach(f => f()); } };
  let busy = 0;
  for (const k of Object.keys(real)) p[k] = async (...a) => { if (!String(a[0]).includes(part) || !me.ms) return real[k]!(...a); me.most = Math.max(me.most, ++busy); await new Promise<void>(r => { if (me.ms === Infinity) held.push(r); else setTimeout(r, me.ms); }); busy--; return real[k]!(...a); };
  syncBuiltinESMExports(); return me;
}
test('a slow library fills up: what is read is there, and it goes on where it was', async () => {
  const dir = await make('slow-one'); for (let i = 0; i < 40; i++) for (const [f, t] of Object.entries(files(1))) raw(dir, `b${i}/${f}`, t);
  const disk = slow('slow-one'); disk.ms = 10;
  try {
    const seen: number[] = []; let l = await readLibrary(dir, 5000, 200); assert.ok(l.reading, 'not all at once');
    for (let i = 0; l.reading && i < 100; i++) { assert.equal(l.away, undefined); if (l.reading.all) { assert.equal(l.reading.all, 40); assert.equal(l.reading.done, l.blocks.length); } seen.push(l.blocks.length); l = await readLibrary(dir, 5000, 200); }
    assert.equal(l.blocks.length, 40); assert.deepEqual(seen, [...seen].sort((a, b) => a - b)); assert.ok(seen.some(n => n > 0 && n < 40), String(seen)); assert.ok(disk.most <= 2, `${disk.most} at once: one of the four hands is left for the others`);
    // What is known already is no news, however long it takes to look.
    disk.ms = 50; l = await readLibrary(dir, 5000, 60); assert.deepEqual([l.blocks.length, l.reading, l.away], [40, undefined, undefined]);
    // No answer at all.
    disk.ms = Infinity; await readLibrary(dir, 5000, 200); l = await readLibrary(dir, 300); assert.match(l.away!, /does not answer/); assert.deepEqual([l.id, l.name, l.blocks.length], ['team', 'Team', 40], 'as it was seen last');
  } finally { disk.end(); }
  assert.equal((await readLibrary(dir)).away, undefined);
});
test('what is written while a slow round reads is there, and stays', async () => {
  const dir = await make('slow-two'); for (let i = 0; i < 20; i++) for (const [f, t] of Object.entries(files(1))) raw(dir, `b${i}/${f}`, t); await good(writeBlock(dir, 'gone', { files: files(1) }, null));
  const disk = slow('slow-two'); disk.ms = 5;
  try {
    let l = await readLibrary(dir, 5000, 100); assert.ok(l.reading); await good(writeBlock(dir, 'a', { files: files(1), examples: { 'x.txt': bytes('x') } }, null)); await good(removeBlock(dir, 'gone'));
    for (let n = 0; n < 200; n++) { l = await readLibrary(dir, 5000, 20); const a = l.blocks.find(b => b.folder === 'a'); assert.deepEqual([a?.files, a?.examples], [files(1), ['x.txt']], `the ${n}th time`); assert.ok(!l.blocks.some(b => b.folder === 'gone')); if (!l.reading && n > 60) break; }
    assert.equal(l.blocks.length, 21);
  } finally { disk.end(); }
});
/** Stops the first call to `path`, then all others there take `ms`. `come`: it has got there. */
function stopAt(call: 'lstat' | 'readFile', path: string, ms = 0) {
  const p = fs.promises as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>, real = p[call]!, me = { go: () => {}, come: Promise.resolve(), end() { p[call] = real; syncBuiltinESMExports(); me.go(); } }; let here = () => {}, first = true; me.come = new Promise(r => { here = r; });
  p[call] = async (...a) => { if (a[0] === path && first) { first = false; await new Promise<void>(r => { me.go = r; here(); }); } else if (!first && ms) await new Promise(r => setTimeout(r, ms)); return real(...a); }; syncBuiltinESMExports(); return me;
}
test('a round that began before a write does not take the new block away, not for a moment', async () => {
  const dir = await make('stale'); for (const f of ['a', 'b', 'c', 'd']) await good(writeBlock(dir, f, { files: files(1) }, null)); await readLibrary(dir);
  const stop = stopAt('readFile', join(dir, 'library.json'), 40);
  try { const round = readLibrary(dir); await stop.come; await good(writeBlock(dir, 'new', { files: files(1) }, null)); stop.go(); let over = false; void round.then(() => { over = true; }); while (!over) assert.ok((await readLibrary(dir, 5000, 5)).blocks.some(b => b.folder === 'new')); } finally { stop.end(); }
});
test('a block that a writer has just moved is read where it is', async () => {
  const dir = await make('moves'), home = join(dir, 'quiz'), next = join(dir, '.artlux-new-quiz'); await good(writeBlock(dir, 'quiz', { files: files(1) }, null)); await readLibrary(dir); fs.writeFileSync(join(home, 'patches/quiz.json'), 'other');
  const stop = stopAt('lstat', home); try { const round = readLibrary(dir); await stop.come; fs.renameSync(home, next); stop.go(); const l = await round; assert.deepEqual(l.broken, []); assert.equal(l.blocks[0]!.files['patches/quiz.json'], 'other'); } finally { stop.end(); }
});
test('a read that fails says nothing about the block: nothing is lost, and nothing whole is mended', async () => {
  const dir = await make('busy'); await good(writeBlock(dir, 'quiz', { files: files(1), look: { name: 'look.png', data: bytes('moves') }, examples: { 'a.png': bytes('A') } }, null)); let left = 0; const real = { ...fs.promises }, p = fs.promises as unknown as Record<string, unknown>;
  for (const k of ['readFile', 'readdir', 'lstat'] as const) p[k] = async (...a: unknown[]) => { if (left > 0 && k === 'readFile' && a[0] === join(dir, 'quiz', 'block.json')) { left--; throw Object.assign(new Error('busy'), { code: 'EBUSY' }); } return (real[k] as (...x: unknown[]) => unknown)(...a); }; const on = (n: number) => { left = n; };
  syncBuiltinESMExports(); const has = () => { const l = list(dir); assert.ok(l.includes('quiz/look.png') && l.includes('quiz/examples/a.png'), String(l)); };
  try {
    for (const k of ['patches/quiz.json', 'examples', 'block.json']) { const was = versionIn((await readLibrary(dir)).blocks[0]!.files), [call, path] = [k === 'examples' ? 'readdir' : 'readFile', join(dir, 'quiz', k)] as const, before = p[call] as (...a: unknown[]) => unknown; let once = true; p[call] = async (...a: unknown[]) => { if (once && a[0] === path) { once = false; throw Object.assign(new Error('busy'), { code: 'EBUSY' }); } return before(...a); }; syncBuiltinESMExports(); await good(writeBlock(dir, 'quiz', { files: files(was + 1) }, was)); p[call] = before; syncBuiltinESMExports(); has(); }
    const was = list(dir); let asked = false; const mend = writeBlock(dir, 'quiz', { files: files(9) }, { version: 4, is: f => { asked = true; return f === null; } }); assert.equal((await mend).ok, false); assert.ok(asked);
    on(1e9); await assert.rejects(writeBlock(dir, 'quiz', { files: files(9) }, { version: 4, is: f => f === null })); await assert.rejects(writeBlock(dir, 'quiz', { files: files(5) }, 4)); on(0); assert.deepEqual(list(dir), was); has();
  } finally { Object.assign(p, real); syncBuiltinESMExports(); }
});
test('a block that nobody would see is not written', async () => {
  const dir = await make('cap'); for (let i = 0; i < 500; i++) raw(dir, `n${i}/block.json`, '{}'); await readLibrary(dir);
  for (const f of ['a', 'zz']) { const r = await writeBlock(dir, f, { files: files(1) }, null); assert.ok(!r.ok); assert.match(r.why, /500/); assert.ok(!fs.existsSync(join(dir, f))); }
});
test('a mark before the first letter stops nobody', async () => {
  const dir = await make('bom'); await good(writeBlock(dir, 'quiz', { files: files(1) }, null)); for (const f of ['quiz/block.json', 'quiz/.artlux-block', 'library.json']) fs.writeFileSync(join(dir, f), `\uFEFF${fs.readFileSync(join(dir, f), 'utf8')}`);
  assert.equal((await readLibrary(dir)).id, 'team'); await good(writeBlock(dir, 'quiz', { files: files(2) }, 1)); assert.deepEqual(await oldVersions(dir, 'quiz'), [1]); await good(removeBlock(dir, 'quiz'));
});
test('a damaged block is written over only while it still is damaged', async () => {
  const dir = await make('mend'); await good(writeBlock(dir, 'quiz', { files: files(1) }, null)); await good(writeBlock(dir, 'quiz', { files: files(2) }, 1)); fs.writeFileSync(join(dir, 'quiz/block.json'), '{'); const was = list(dir);
  const mend = (is: (f: Record<string, string> | null) => boolean) => writeBlock(dir, 'quiz', { files: files(3) }, { version: 2, is });
  const no = await mend(f => { assert.equal(f!['block.json'], '{'); return false; }); assert.ok(!no.ok); assert.match(no.why, /somebody else/); assert.deepEqual(list(dir), was);
  await good(mend(() => true)); assert.deepEqual(await oldVersions(dir, 'quiz'), [2, 1]); assert.deepEqual((await readLibrary(dir)).blocks[0]!.files, files(3)); assert.equal(fs.readFileSync(join(dir, 'quiz/old/2/block.json'), 'utf8'), '{');
});
test('a disk that fails leaves the block as it was', async () => {
  const dir = await make('full'); await good(writeBlock(dir, 'quiz', { files: files(1) }, null)); await good(writeBlock(dir, 'quiz', { files: files(2) }, 1)); const was = list(dir), real = fs.promises.rename;
  for (let k = 0; k < 3; k++) {
    let n = 0; fs.promises.rename = async (a, b) => { if (n++ === k) throw Object.assign(new Error('full'), { code: 'ENOSPC' }); await real(a, b); }; syncBuiltinESMExports();
    try { await assert.rejects(writeBlock(dir, 'quiz', { files: files(3) }, 2)); } finally { fs.promises.rename = real; syncBuiltinESMExports(); }
    const [b] = (await readLibrary(dir)).blocks, v = versionIn(b!.files); assert.deepEqual(b!.files, files(v));
    if (k < 2) { assert.equal(v, 2); assert.deepEqual(list(dir), was); } else assert.equal(v, 3, 'whole, and it gets its name with the next write');
  }
  const none = await writeBlock(dir, 'other', { files: files(1), examples: { a: { from: join(dir, 'quiz') } } }, null); assert.equal(none.ok, false);
  assert.deepEqual((await readLibrary(dir)).blocks.map(b => b.folder), ['quiz']);
});
