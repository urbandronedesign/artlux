import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { newFolder, readFolder, why, writeFolder } from '../src/index.ts';

const tmp = fs.mkdtempSync(join(tmpdir(), 'ix-files-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }));
const A = { 'project.json': 'after 0', 'channels.json': 'c', 'room.json': '0', 'blocks/quiz.json': 'q' };
const make = async (name: string) => { const dir = join(tmp, name); await newFolder(dir, A, null); return dir; };
const list = (dir: string) => (fs.readdirSync(dir, { recursive: true }) as string[]).map(f => f.replace(/\\/g, '/')).sort();
const CLEAN = ['assets', 'blocks', 'blocks/quiz.json', 'channels.json', 'project.json', 'room.json'];
const lockIt = (dir: string, who: object) => fs.writeFileSync(join(dir, '.artlux-lock'), JSON.stringify({ id: 'x', ...who }));
const dead = () => spawnSync(process.execPath, ['-e', '']).pid;
/** Runs `f` just before the first call of `name` that `when` accepts. */
async function meanwhile(name: 'rename' | 'open', when: (path: string) => boolean, f: () => void, run: () => Promise<unknown>) {
  const real = fs.promises[name] as (...a: unknown[]) => Promise<unknown>;
  let done = false;
  (fs.promises as unknown as Record<string, unknown>)[name] = async (...a: unknown[]) => { const r = await real(...a); if (!done && when(String(a[0]))) { done = true; f(); } return r; };
  syncBuiltinESMExports();
  try { return await run(); } finally { (fs.promises as unknown as Record<string, unknown>)[name] = real; syncBuiltinESMExports(); assert.ok(done); }
}

test('a part of somebody else that differs only in capitals is named, not written over', async () => {
  const dir = await make('caps');
  fs.writeFileSync(join(dir, 'blocks/new_one.json'), 'THEIRS');
  const next = { ...A, 'blocks/New_One.json': 'mine' };
  assert.deepEqual(await writeFolder(dir, next, { ...A }, false), { changed: ['blocks/new_one.json'] });
  assert.equal(fs.readFileSync(join(dir, 'blocks/new_one.json'), 'utf8'), 'THEIRS');
  assert.deepEqual(await writeFolder(dir, next, { ...A }, true), { changed: [] });
  assert.deepEqual(await readFolder(dir), next);
});
test('our own part gets its new capitals without a question', async () => {
  const dir = await make('own'), { 'blocks/quiz.json': q, ...rest } = A, next = { ...rest, 'blocks/Quiz.json': q };
  assert.deepEqual(await writeFolder(dir, next, { ...A }, false), { changed: [] });
  assert.deepEqual(await readFolder(dir), next);
});
test('what changes while the texts are written is named, and nothing of ours is left', async () => {
  const dir = await make('late'), base = { ...A };
  const r = await meanwhile('open', p => p.endsWith('.tmp'), () => fs.writeFileSync(join(dir, 'room.json'), 'THEIRS'), () => writeFolder(dir, { ...A, 'room.json': 'ours', 'channels.json': 'ours' }, base, false));
  assert.deepEqual(r, { changed: ['room.json'] });
  assert.deepEqual(await readFolder(dir), { ...A, 'room.json': 'THEIRS' });
  assert.deepEqual(list(dir), CLEAN); assert.deepEqual(base, A);
  // Yes is only said to what one was asked.
  const again = await meanwhile('open', p => p.endsWith('.tmp'), () => fs.writeFileSync(join(dir, 'channels.json'), 'NEW'), () => writeFolder(dir, { ...A, 'room.json': 'ours', 'channels.json': 'ours' }, base, true));
  assert.deepEqual(again, { changed: ['channels.json'] });
});
test('a part that somebody adds while the texts are written is named too', async () => {
  const dir = await make('added'), add = () => fs.writeFileSync(join(dir, 'blocks/new.json'), 'THEIRS'), next = { ...A, 'room.json': 'ours' };
  assert.deepEqual(await meanwhile('open', p => p.endsWith('.tmp'), add, () => writeFolder(dir, next, { ...A }, false)), { changed: ['blocks/new.json (added)'] });
  assert.deepEqual(await readFolder(dir), { ...A, 'blocks/new.json': 'THEIRS' });
  assert.deepEqual(await writeFolder(dir, next, { ...A }, true), { changed: [] }); assert.equal((await readFolder(dir))['blocks/new.json'], 'THEIRS');
});
test('a program that dies among its renames: whoever opens the folder next finishes them', async () => {
  const { 'blocks/quiz.json': _, ...rest } = A, next = { ...rest, 'project.json': 'p2', 'channels.json': 'c2', 'room.json': 'r2', 'blocks/new.json': 'n2' };
  let half = 0;
  for (let after = 0; after < 6; after++) {
    const dir = await make(`dies ${after}`);
    spawnSync(process.execPath, [fileURLToPath(new URL('./dies.ts', import.meta.url)), dir, JSON.stringify(next), JSON.stringify(A), String(after)]);
    const now = Object.fromEntries(['project.json', 'channels.json', 'room.json'].map(p => [p, fs.readFileSync(join(dir, p), 'utf8')]));
    if (new Set(Object.values(now).map(t => t.endsWith('2'))).size === 2) half++;
    const read = await readFolder(dir);
    // Rename 0 is the note; before rename 1 nothing has begun.
    assert.deepEqual(read, after > 1 ? next : A, `after ${after}`);
    await writeFolder(dir, { ...read, 'room.json': 'x' }, { ...read }, false);
    assert.deepEqual(list(dir).filter(f => /tmp|artlux/.test(f)), []);
  }
  assert.ok(half > 0, 'the test did stop it half way');
});
test('what somebody wrote after such a death stays', async () => {
  const dir = await make('later'), next = { ...A, 'project.json': 'p2', 'channels.json': 'c2', 'room.json': 'r2' };
  spawnSync(process.execPath, [fileURLToPath(new URL('./dies.ts', import.meta.url)), dir, JSON.stringify(next), JSON.stringify(A), '2']);
  fs.writeFileSync(join(dir, 'project.json'), 'THEIRS');
  const healed: string[] = []; assert.deepEqual(await readFolder(dir, f => healed.push(...f)), { ...next, 'project.json': 'THEIRS' }); assert.deepEqual(healed, ['room.json']);
  await readFolder(dir, () => assert.fail('said once'));
});
test('old files put back by hand after such a death stay old', async () => {
  const dir = await make('by hand'), next = { ...A, 'project.json': 'p2', 'channels.json': 'c2' };
  spawnSync(process.execPath, [fileURLToPath(new URL('./dies.ts', import.meta.url)), dir, JSON.stringify(next), JSON.stringify(A), '2']);
  assert.equal(fs.readFileSync(join(dir, 'channels.json'), 'utf8'), 'c2');
  for (const [p, t] of Object.entries(A)) fs.writeFileSync(join(dir, p), t);
  assert.deepEqual(await readFolder(dir, () => assert.fail('nothing to finish')), A); assert.deepEqual(list(dir), CLEAN);
});
/** Runs with another `rename`. */
async function renaming(f: (real: typeof fs.promises.rename, a: string, b: string) => Promise<void>, run: () => Promise<void>) {
  const real = fs.promises.rename;
  fs.promises.rename = (a, b) => f(real, String(a), String(b)); syncBuiltinESMExports();
  try { await run(); } finally { fs.promises.rename = real; syncBuiltinESMExports(); }
}
test('an editor that knows no lock saves among the names: its work stays, ours is put back', async () => {
  const next = { 'project.json': 'p2', 'channels.json': 'c2', 'room.json': 'r2', 'blocks/quiz.json': 'q2', 'blocks/new.json': 'n2' };
  for (const mine of ['project.json', 'channels.json', 'blocks/new.json']) for (const when of ['.artlux-unfinished', 'room.json']) {
    const dir = await make(`editor ${mine.replace('/', ' ')} ${when}`), base = { ...A };
    if (mine === 'channels.json' && when === 'room.json') continue; // It has its new name by then.
    await renaming(async (real, a, b) => { await real(a, b); if (b.endsWith(when) && a.endsWith('.tmp')) fs.writeFileSync(join(dir, mine), 'EDITOR'); }, async () => {
      assert.deepEqual(await writeFolder(dir, next, base, false), { changed: [mine] }, `${mine} ${when}`);
    });
    assert.deepEqual(await readFolder(dir), { ...A, [mine]: 'EDITOR' }); assert.deepEqual(base, A); assert.deepEqual(list(dir).filter(f => /tmp|artlux/.test(f)), []);
  }
});
test('a file that is held, and saved by its holder meanwhile', async () => {
  const dir = await make('held'); let n = 0;
  await renaming(async (real, a, b) => { if (b.endsWith('project.json') && n++ < 3) { if (n === 3) fs.writeFileSync(b, 'HOLDER'); throw Object.assign(new Error('x'), { code: 'EPERM' }); } await real(a, b); }, async () => {
    assert.deepEqual(await writeFolder(dir, { ...A, 'project.json': 'p2', 'channels.json': 'c2' }, { ...A }, false), { changed: ['project.json'] });
  });
  assert.deepEqual(await readFolder(dir), { ...A, 'project.json': 'HOLDER' });
});
test('a write that fails puts everything back, and project.json is always the last', async () => {
  const { 'blocks/quiz.json': q, ...rest } = A, next = { ...rest, 'project.json': 'p2', 'blocks/Quiz.json': 'q2', 'pucks/a.json': 'a', 'room.json': 'r2' };
  const dir = await make('fails'), base = { ...A }, order: string[] = [];
  await renaming(async (real, a, b) => { if (b.endsWith('project.json')) throw Object.assign(new Error('x'), { code: 'ENOSPC' }); await real(a, b); }, async () => { await assert.rejects(writeFolder(dir, next, base, false), { code: 'ENOSPC' }); });
  assert.deepEqual(await readFolder(dir), { ...A, 'blocks/quiz.json': q }); assert.deepEqual(base, A);
  for (let i = 0; i < 5; i++) await renaming(async (real, a, b) => { await real(a, b); if (b.endsWith('.json')) order.push(b.slice(dir.length + 1)); }, async () => { await writeFolder(dir, i % 2 ? A : next, { ...(i % 2 ? next : A) }, true); assert.equal(order.at(-1), 'project.json'); });
});
test('a new folder that somebody fills at the same moment: refused, and theirs stays', async () => {
  const dir = join(tmp, 'taken'), real = fs.promises.mkdir, from = await make('with films'); fs.writeFileSync(join(from, 'assets/film'), 'f');
  const during = async (name: string, src: string | null, says: RegExp) => {
    fs.promises.mkdir = (async (d: string, o: object) => { const r = await real(d, o); if (String(d).endsWith('assets')) fs.writeFileSync(join(dir, name), 'THEIRS'); return r; }) as typeof real; syncBuiltinESMExports();
    try { await assert.rejects(newFolder(dir, A, src), says); } finally { fs.promises.mkdir = real; syncBuiltinESMExports(); }
    assert.equal(fs.readFileSync(join(dir, name), 'utf8'), 'THEIRS'); assert.deepEqual(list(dir).filter(f => f !== 'assets'), name === 'project.json' || name === 'notes.txt' ? [name] : [name.replace(/\\/g, '/')]);
    fs.rmSync(dir, { recursive: true });
  };
  await during('project.json', null, /another program has just put something/); await during('notes.txt', from, /another program/); await during('assets/film', from, /another program/);
  const both = await Promise.allSettled([newFolder(dir, { ...A, 'room.json': 'one' }, null), newFolder(dir, { ...A, 'room.json': 'two' }, null)]);
  assert.ok(both.filter(r => r.status === 'fulfilled').length <= 1);
  if (both.some(r => r.status === 'fulfilled')) assert.deepEqual(list(dir), CLEAN);
});
test('a new folder takes all the films, and leaves nothing when one cannot be copied', async () => {
  const from = await make('films'), to = join(tmp, 'deep/copy'); fs.mkdirSync(join(from, 'assets/a/b'), { recursive: true }); fs.writeFileSync(join(from, 'assets/a/b/é film.mp4'), 'f'); fs.writeFileSync(join(from, 'assets/one'), '1');
  await newFolder(to, A, from); assert.deepEqual(list(to), list(from)); assert.equal(fs.readFileSync(join(to, 'assets/a/b/é film.mp4'), 'utf8'), 'f'); assert.deepEqual(await readFolder(to), A);
  const real = fs.promises.copyFile; fs.promises.copyFile = async (a, b, c) => { await real(a, b, c); if (String(a).endsWith('one')) throw Object.assign(new Error('x'), { code: 'ENOSPC' }); }; syncBuiltinESMExports();
  try { await assert.rejects(newFolder(join(tmp, 'full'), A, from), { code: 'ENOSPC' }); } finally { fs.promises.copyFile = real; syncBuiltinESMExports(); }
  assert.equal(fs.existsSync(join(tmp, 'full')), false);
});
test('nobody waits for ever behind a writer that lives', async () => {
  const dir = await make('forever'), file = join(dir, '.artlux-lock'), t = performance.now(); lockIt(dir, { pid: 1, host: 'another PC' });
  const beat = setInterval(() => { const d = new Date(); fs.utimesSync(file, d, d); }, 500);
  try { await Promise.all([assert.rejects(readFolder(dir), /another program is writing/), assert.rejects(writeFolder(dir, { ...A, 'room.json': '1' }, { ...A }, false), /another program is writing/)]); } finally { clearInterval(beat); }
  assert.ok(performance.now() - t < 30_000);   // It gives up after 20 s (lock.ts).
});
test('two programs at the same time: no write is lost, and none is read by half', async () => {
  const dir = await make('two'), run = () => promisify(execFile)(process.execPath, [fileURLToPath(new URL('./two.ts', import.meta.url)), dir, '25']);
  await Promise.all([run(), run(), run()]);
  assert.equal((await readFolder(dir))['room.json']!.split(' ').length, 76); assert.deepEqual(list(dir), CLEAN);
});
test('a lock and texts left by a program that ended hold nobody up', async () => {
  const dir = await make('dead');
  lockIt(dir, { pid: dead(), host: hostname() });
  for (const f of ['room.json.tmp', 'blocks/quiz.json.tmp', 'blocks/other.json.tmp', 'notes.tmp']) fs.writeFileSync(join(dir, f), 'half');
  const t = performance.now();
  assert.deepEqual(await writeFolder(dir, { ...A, 'room.json': '1' }, { ...A }, false), { changed: [] });
  assert.ok(performance.now() - t < 5000); /* A lock that is taken for a living one is waited for 6 s (lock.ts). */ assert.deepEqual(list(dir), [...CLEAN, 'notes.tmp'].sort(), 'only what has our names is removed');
});
test('many find the same dead lock: only one takes it', async () => {
  const dir = await make('race');
  lockIt(dir, { pid: dead(), host: hostname() });
  const all = await Promise.all(Array.from({ length: 12 }, (_, i) => writeFolder(dir, { ...A, 'room.json': `by ${i}` }, { ...A }, false)));
  assert.equal(all.filter(r => !r.changed.length).length, 1); assert.deepEqual(list(dir), CLEAN);
});
test('a lock of another PC counts as long as it moves', async () => {
  const dir = await make('far'), file = join(dir, '.artlux-lock'), t = performance.now();
  lockIt(dir, { pid: 1, host: 'another PC' });
  const beat = setInterval(() => { const d = new Date(); fs.utimesSync(file, d, d); }, 500), stop = setTimeout(() => clearInterval(beat), 1500);
  try { assert.deepEqual(await writeFolder(dir, { ...A, 'room.json': '1' }, { ...A }, false), { changed: [] }); } finally { clearInterval(beat); clearTimeout(stop); }
  assert.ok(performance.now() - t > 6500 && performance.now() - t < 18_000); /* Under the 20 s after which one gives up. */ assert.deepEqual(list(dir), CLEAN);
});
test('nothing to write: nothing is touched, not even for the lock', async () => {
  const dir = await make('same');
  const before = fs.statSync(dir).mtimeMs;
  assert.deepEqual(await writeFolder(dir, { ...A }, { ...A }, false), { changed: [] });
  assert.equal(fs.statSync(dir).mtimeMs, before);
});
test('the reason is never the text of the system', () => {
  for (const c of ['EEXIST', 'EIO', 'EWHATEVER', 'ERR_FS_CP_EINVAL']) assert.doesNotMatch(why(Object.assign(new Error(`${c}: no, open 'C:\\Users\\me\\x'`), { code: c })), /[A-Z]{4}|C:|\\/);
  assert.equal(why(new Error('in our words')), 'in our words');
});

/** `fs.promises` with other behaviour, for the time of `run`. */
async function instead(change: (real: typeof fs.promises) => Partial<Record<string, unknown>>, run: () => Promise<void>) {
  const all = fs.promises as unknown as Record<string, unknown>, real = { ...fs.promises }, put = change(real), was = Object.fromEntries(Object.keys(put).map(k => [k, all[k]]));
  Object.assign(all, put); syncBuiltinESMExports();
  try { await run(); } finally { Object.assign(all, was); syncBuiltinESMExports(); }
}
const fail = (c: string) => Object.assign(new Error(c), { code: c });

test('a whole save between two files of one reading: never a mix', async () => {
  const dir = await make('mix'), next = { ...A, 'project.json': 'after 1', 'channels.json': 'c1', 'room.json': '1' };
  let once = true;
  await instead(real => ({ readFile: async (p: string, ...a: []) => { if (once && p.endsWith('project.json')) { once = false; await new Promise(r => setTimeout(r, 30)); await writeFolder(dir, next, { ...A }, false); } return real.readFile(p, ...a); } }),
    async () => { assert.deepEqual(await readFolder(dir), next); });
});
test('a lock that Windows hides for a moment is a lock', async () => {
  const dir = await make('hidden');
  let hidden = 5;
  await instead(real => ({ stat: async (p: string) => { if (p.endsWith('.artlux-lock') && hidden-- > 0) throw fail('EPERM'); return real.stat(p); } }),
    async () => { assert.deepEqual(await readFolder(dir), A); assert.ok(hidden <= 0); });
});
test('a cloud folder holds a file for half a second: it is opened and saved all the same', async () => {
  const dir = await make('cloud'), until = performance.now() + 500;
  await instead(real => ({ readFile: async (p: string, ...a: []) => { if (p.endsWith('channels.json') && performance.now() < until) throw fail('EBUSY'); return real.readFile(p, ...a); } }), async () => {
    assert.deepEqual(await writeFolder(dir, { ...A, 'room.json': 'new' }, { ...A }, false), { changed: [] });
    assert.deepEqual(await readFolder(dir), { ...A, 'room.json': 'new' });
  });
});
test('a folder that is not there is said at once', async () => {
  const t = performance.now();
  await assert.rejects(readFolder(join(tmp, 'nowhere')), { code: 'ENOENT' });
  assert.ok(performance.now() - t < 5000);
});
test('what cannot be put back is finished later, and the author is not asked about their own work', async () => {
  const dir = await make('stuck'), base: Record<string, string> = { ...A }, { 'blocks/quiz.json': _, ...rest } = A, next = { ...rest, 'project.json': 'after 1', 'channels.json': 'c1', 'blocks/new.json': 'n' };
  let full = false;
  await instead(real => ({
    rename: async (a: string, b: string) => { if (b.endsWith('project.json')) { full = true; throw fail('EACCES'); } return real.rename(a, b); },
    open: async (...a: Parameters<typeof real.open>) => { if (full && String(a[1]) === 'w') throw fail('ENOSPC'); return real.open(...a); },
  }), async () => { await assert.rejects(writeFolder(dir, next, base, false), { code: 'EACCES' }); });
  const more = { ...next, 'room.json': 'more' };
  assert.deepEqual(await writeFolder(dir, more, base, false), { changed: [] });
  assert.deepEqual(await readFolder(dir), more);
  assert.deepEqual(list(dir).filter(f => /tmp|artlux/.test(f)), []);
});

test('a file among ours with a name that none of ours has: said, never read, never touched, and nothing is held up by it', async () => {
  const dir = await make('strange'), odd = ['blocks/quiz - Copy.json', 'mappings/2nd.json', 'mappings/museum (1).json', 'pucks/été.json']; for (const p of ['pucks', 'mappings']) fs.mkdirSync(join(dir, p)); for (const p of odd) fs.writeFileSync(join(dir, p), `{ ${p}`);
  const heard: string[][] = [], base = await readFolder(dir, undefined, l => heard.push(l)); assert.deepEqual(heard, [odd]); assert.deepEqual(base, A);
  assert.deepEqual(await writeFolder(dir, { ...A, 'room.json': '1' }, base, false), { changed: [] });
  // As an older version of this app had read it.
  assert.deepEqual(await writeFolder(dir, { ...A, 'room.json': '2' }, { ...base, [odd[0]!]: `{ ${odd[0]}` }, false), { changed: [] });
  for (const p of ['blocks/../../evil.json', 'blocks\\..\\evil.json', 'blocks/..\\..\\evil.json', '../evil.json', 'assets/film.json']) await assert.rejects(writeFolder(dir, A, { ...base, [p]: 'x' }, false), /is not the name of a project file/, p);
  await newFolder(`${dir}-as`, A, dir); assert.deepEqual(await readFolder(`${dir}-as`), A);
  for (const p of odd) assert.equal(fs.readFileSync(join(dir, p), 'utf8'), `{ ${p}`); assert.equal(fs.readFileSync(join(dir, 'room.json'), 'utf8'), '2');
});
test('what could not be opened again is not written, and the old file stays', async () => {
  const dir = await make('large'), big = 'x'.repeat(33e6); await assert.rejects(writeFolder(dir, { ...A, 'room.json': big }, A, false), /room\.json would have 33 MB, and could not be opened again/); assert.deepEqual(await readFolder(dir), A);
  await assert.rejects(newFolder(`${dir}-as`, { ...A, 'mappings/a.json': big }, null), /could not be opened again/); assert.ok(!fs.existsSync(`${dir}-as`));
});
test('a mapping that is too large to read: its own bytes go along, it can be removed, and nothing ever takes its place', async () => {
  const dir = await make('huge'), p = 'mappings/huge.json', file = join(dir, p), all = Buffer.alloc(33e6, 'y'); fs.mkdirSync(join(dir, 'mappings')); fs.writeFileSync(file, all);
  const base = await readFolder(dir); assert.match(base[p]!, /^too large for a mapping: 33 MB/);
  assert.deepEqual(await writeFolder(dir, { ...base, 'room.json': '1' }, { ...base }, false), { changed: [] }); assert.ok(fs.readFileSync(file).equals(all), 'a save leaves it');
  await newFolder(`${dir}-as`, base, dir); assert.ok(fs.readFileSync(join(`${dir}-as`, p)).equals(all), 'Save As copies it');
  const now = await readFolder(dir), { [p]: _, ...less } = now; assert.deepEqual(await writeFolder(dir, { ...less, 'room.json': '2' }, now, false), { changed: [] }); assert.ok(!fs.existsSync(file));
  // Undo of the removal: only the sign of it is left, and that is no mapping.
  assert.deepEqual(await writeFolder(dir, { ...now, [p]: base[p]!, 'room.json': '3' }, await readFolder(dir), false), { changed: [] }); assert.ok(!fs.existsSync(file));
});
test('a new piece may come to sketches that are there already, and to nothing else', async () => {
  const dir = join(tmp, 'sketch-first'); fs.mkdirSync(join(dir, 'assets/.references'), { recursive: true }); fs.writeFileSync(join(dir, 'assets/.references/a.png'), 'a');
  await assert.rejects(newFolder(dir, A, tmp), /./); await newFolder(dir, A, null); assert.deepEqual(await readFolder(dir), A); assert.equal(fs.readFileSync(join(dir, 'assets/.references/a.png'), 'utf8'), 'a');
  const full = join(tmp, 'sketch-and-film'); fs.mkdirSync(join(full, 'assets/.references'), { recursive: true }); fs.writeFileSync(join(full, 'assets/sea.mp4'), 'f'); await assert.rejects(newFolder(full, A, null), /not empty/); assert.deepEqual(fs.readdirSync(full), ['assets']);
});
