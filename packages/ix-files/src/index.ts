// Project folders on the disk. What the files mean is the work of ix-project; here they are only read, and written so that a crash or a full disk never leaves half a file.
import { createHash, randomUUID } from 'node:crypto';
import { constants, copyFile, lstat, mkdir, open, readdir, readFile, rename, rm, rmdir, stat, unlink } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import { BUSY, lock, locked, patience, quiet } from './lock.ts';
export { hasFile, listAssets, listReferences } from './look.ts';
export { pictureSize, weighFile, weighFiles } from './weigh.ts';
export * from './library.ts';
export { copyFrom, namesFor, projectsBeside } from './other.ts';

/** Path in the project, with `/`, → text. */
export type Files = Record<string, string>;
/** What belongs to a project, beside its `assets`. The only list: `Save As`, the recovery and a show that takes a project in (ix-show) all go through `readFolder` and `writeFolder`. */
const TOP = ['project.json', 'channels.json', 'room.json'], PARTS = ['blocks', 'pucks', 'mappings'];
/** Everything this app may ever write or remove in a project. An id like `../../x` that came out of the window ends here. */
const OURS = /^(?:(?:project|channels|room)\.json|(?:blocks|pucks|mappings)\/[A-Za-z][A-Za-z0-9_-]*\.json)$/;
/** A project of 1,000 nodes is far below 1 MB. */
const LARGE = 32e6;
const code = (e: unknown) => (e as NodeJS.ErrnoException)?.code;
const names = (dir: string) => readdir(dir).catch(e => { if (code(e) === 'ENOENT') return [] as string[]; throw e; });
/** What stands for a mapping that is too large to read. It says the size, so that another one is another text. Never written: the file itself stays, or is copied. */
const stands = (size: number) => `too large for a mapping: ${Math.round(size / 1e6)} MB (${size})\n`;
const isStand = (p: string, t: string | null | undefined) => !!t && p.startsWith('mappings/') && /^too large for a mapping: \d+ MB(?: \(\d+\))?\n$/.test(t);
const refuse = (files: Files) => { const bad = Object.keys(files).find(p => !OURS.test(p)); if (bad !== undefined) throw new Error(`"${bad}" is not the name of a project file`); };

/**
 * Only the files of the format. Everything else in the folder belongs to somebody else. Never the half of what another program is writing:
 * it waits for the end, 20 s at most. `healed`: hears which files were finished here after a program had died in the middle of its write.
 * `strange`: hears which files lie among ours with a name that none of ours has, such as the `Quiz - Copy.json` of the Explorer. They are not read, and nothing here ever touches them.
 */
export async function readFolder(dir: string, healed?: (files: string[]) => void, strange?: (files: string[]) => void): Promise<Files> {
  const files = await read(dir, patience(), healed);
  if (strange) { const l = (await Promise.all(PARTS.map(async p => (await names(join(dir, p)).catch(() => [])).map(n => `${p}/${n}`)))).flat().filter(p => p.endsWith('.json') && !OURS.test(p)); if (l.length) strange(l.sort()); }
  return files;
}
async function read(dir: string, end: number, healed?: (files: string[]) => void): Promise<Files> {
  for (let gaps = 0;;) {
    await quiet(dir, end);
    // Where nobody may write, it is read as it is.
    const now = await heal(dir, end).catch(e => { console.error('[files]', e); return []; });
    if (now.length) healed?.(now);
    // A whole write may pass while the files are read one by one. What is equal before and after a moment without a writer was there together at that moment.
    try {
      const files = await look(dir);
      if (!(await locked(dir)) && same(files, await look(dir))) return files;
      gaps = 0;
    } catch (e) {
      // A file that went away since the folder was listed. If it stays so, it is a link to nowhere, and the folder itself is not waited for.
      if (code(e) !== 'ENOENT' || (e as NodeJS.ErrnoException).path === dir || ++gaps > 40) throw e;
    }
    if (performance.now() > end) throw new Error(BUSY);
    await new Promise(r => setTimeout(r, 25));
  }
}
const same = (a: Files, b: Files) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(p => a[p] === b[p]); };
async function look(dir: string): Promise<Files> {
  const top = await readdir(dir), files: Files = {};
  const paths = top.filter(n => TOP.includes(n));
  for (const p of PARTS) if (top.includes(p)) paths.push(...(await names(join(dir, p))).map(n => `${p}/${n}`).filter(n => OURS.test(n)));
  await Promise.all(paths.map(async p => {
    // Before it is read: a film with the wrong name would fill the memory.
    const { size } = await patiently(() => stat(join(dir, p)));
    // Without a saved mapping the project is whole.
    if (size > LARGE && p.startsWith('mappings/')) { files[p] = stands(size); return; }
    if (size > LARGE) throw new Error(`${p} has ${Math.round(size / 1e6)} MB: that is too large for a project file, so it must be something else`);
    files[p] = await patiently(() => readFile(join(dir, p), 'utf8'));
  }));
  return files;
}
export const hasProject = (dir: string) => stat(join(dir, 'project.json')).then(s => s.isFile(), () => false);

/** An antivirus or a cloud folder may hold a file for a moment. */
async function patiently<T>(f: () => Promise<T>, tries = 6): Promise<T> {
  for (let n = 0; ; n++) try { return await f(); } catch (e) { if (n >= tries || !['EPERM', 'EBUSY', 'EACCES'].includes(code(e) ?? '')) throw e; await new Promise(r => setTimeout(r, 40 * 2 ** n)); }
}
const gone = (path: string) => rm(path, { force: true }).catch(() => {});
async function put(path: string, text: string, tmp = `${path}.tmp`): Promise<string> {
  try {
    const f = await open(tmp, 'w');
    // On the disk before the rename: else a power cut can leave the new name on an empty file.
    try { await f.writeFile(text); await f.sync(); } finally { await f.close(); }
  } catch (e) { await gone(tmp); throw e; }
  return tmp;
}
export async function writeSafe(path: string, text: string, tries?: number): Promise<void> {
  const tmp = await patiently(() => put(path, text), tries);
  try { await patiently(() => rename(tmp, path), tries); } catch (e) { await gone(tmp); throw e; }
}

const low = (p: string) => p.toLowerCase();
/** The name that a file has there: `Quiz` and `quiz` are one file for Windows and macOS. */
const named = (files: Files, p: string) => (p in files ? p : Object.keys(files).find(q => low(q) === low(p)));
/** Left by a program that ended while it was writing. Only while the folder is locked: then nobody else has one. */
async function sweep(dir: string): Promise<void> {
  const at = ['', ...PARTS.map(p => `${p}/`)];
  await gone(join(dir, `${JOURNAL}.tmp`));
  await Promise.all(at.map(async p => Promise.all((await names(join(dir, p)).catch(() => [])).filter(n => n.endsWith('.tmp') && OURS.test(p + n.replace(/(\.[0-9a-f-]{36})?\.tmp$/, ''))).map(n => gone(join(dir, p, n))))));
}

/** What a write is about to do, for the time of its renames. A program that dies among them leaves it, and the next one that opens the folder finishes the work: a project is never half of one edit and half of another. */
const JOURNAL = '.artlux-unfinished';
interface Step { p: string; /** A digest of the text before. null: there was none. */ was: string | null; /** null: removed. */ now: string | null }
const digest = (t: string | undefined) => (t === undefined ? null : createHash('sha256').update(t).digest('hex'));
const textOf = (path: string) => readFile(path, 'utf8').catch(e => { if (code(e) === 'ENOENT') return undefined; throw e; });
const seen = async (path: string, was: string | undefined) => { const s = isStand('mappings/', was) ? await stat(path).catch(() => null) : null; return s && s.size > LARGE ? stands(s.size) : textOf(path); };
/** Somebody saved this file while we were busy: an editor and git know no lock. */
class Changed extends Error { file: string; constructor(file: string) { super(`"${file}" was changed by another program`); this.file = file; } }
/** One file gets its new text, or goes. Its old text is read just before, at each try: what somebody else has saved is never lost. `at`: the name it has now. */
async function swap(dir: string, p: string, at: string | undefined, old: string | undefined, tmp: string | null): Promise<void> {
  let here = join(dir, at ?? p);
  const to = join(dir, p), check = async () => { const t = await seen(here, old); if (t !== old) throw new Changed(t === undefined ? `${at} (removed)` : at ?? p); };
  if (tmp === null) return patiently(async () => { await check(); await unlink(here); });
  // `Quiz` became `quiz`: for Windows it is one file, so it gets its new name instead of being removed after the new one was written.
  if (at !== undefined && at !== p) { await patiently(async () => { await check(); await rename(here, to); }); here = to; }
  await patiently(async () => { await check(); await rename(tmp, to); });
}
/** What it gave. */
async function heal(dir: string, end: number): Promise<string[]> {
  const file = join(dir, JOURNAL), there = () => stat(file).then(s => s.isFile() && s.size < 2 * LARGE, () => false), given: string[] = [];
  if (!(await there())) return given;
  const held = await lock(dir, end);
  try {
    if (!(await there())) return given;
    const steps = JSON.parse(await readFile(file, 'utf8')) as Step[], disk = await look(dir);
    refuse(Object.fromEntries(steps.map(s => [s.p, ''])));
    const all = steps.map(s => { const at = named(disk, s.p), old = at === undefined ? undefined : disk[at]; return { ...s, at, old }; });
    // All as before: nothing had begun, or the author has put the old files back by hand. Then the old ones are right.
    if (!all.every(s => digest(s.old) === s.was)) for (const { p, at, old, was, now } of all) {
      // Neither the old text nor the new one: somebody has worked on it since, and that counts more.
      if ((old ?? null) === now || digest(old) !== was) continue;
      if (now !== null) await mkdir(dirname(join(dir, p)), { recursive: true });
      const tmp = now === null ? null : await patiently(() => put(join(dir, p), now));
      try { await swap(dir, p, at, old, tmp); given.push(p); } catch (e) { if (tmp) await gone(tmp); if (!(e instanceof Changed)) throw e; }
    }
    await sweep(dir);
    await patiently(() => unlink(file));
    return given;
  } finally { await held.free(); }
}

/**
 * All or nothing. `base`: the files as they were read or written last. A file that is something else now, or gone, was changed by another program:
 * it is named and nothing is written, unless `force`. Files that did not change are not written, so git and cloud folders stay quiet.
 * `base` follows only what could not be put back after a failure: the next try must not take our own work for that of somebody else.
 * Then the journal stays too, and the next one that opens the folder finishes this write: better a save that comes late than half of one.
 * `force` is for what the folder has when this is called: what somebody changes after that is named again.
 */
/** By `base`: what such a write wanted to leave, for whoever finishes it. */
const owed = new WeakMap<Files, Record<string, string | null>>();
export async function writeFolder(dir: string, files: Files, base: Files, force: boolean): Promise<{ changed: string[] }> { return write(dir, files, base, force, patience()); }
async function write(dir: string, files: Files, base: Files, force: boolean, end: number): Promise<{ changed: string[] }> {
  refuse(files);
  // Known from an older version of this app: it belongs to somebody else, so it is neither ours to remove nor a reason to refuse.
  for (const p of Object.keys(base)) if (!OURS.test(p) && /^(?:blocks|pucks|mappings)\/[^/\\]+\.json$/.test(p)) delete base[p];
  refuse(base);
  // Before anything is touched: what `readFolder` would refuse is not written, and the old file stays.
  for (const [p, t] of Object.entries(files)) if (t.length * 3 > LARGE && Buffer.byteLength(t) > LARGE) throw new Error(`${p} would have ${Math.round(Buffer.byteLength(t) / 1e6)} MB, and could not be opened again. Something in it is much too large`);
  const paths = [...Object.keys(files), ...Object.keys(base).filter(p => named(files, p) === undefined)];
  const todo = (now: Files) => paths.filter(p => (p in files ? !isStand(p, files[p]) && now[p] !== files[p] : named(now, p) !== undefined));
  const ours = (now: Files, then: Files, p: string) => { const o = owed.get(then), k = named(now, p); return o !== undefined && p in o && o[p] === (k === undefined ? null : now[k]); };
  const other = (now: Files, then: Files) => todo(now).filter(p => !ours(now, then, p) && (named(now, p) !== named(then, p) || now[named(now, p)!] !== then[named(then, p)!])).map(p => named(now, p) ?? `${named(then, p)} (removed)`);
  const first = await read(dir, end), changed = other(first, base);
  if (changed.length && !force) return { changed };
  // Nothing to do: then nothing is touched, not even for the lock.
  if (!todo(first).length) return { changed: [] };
  const held = await lock(dir, end), then = force ? first : base, id = randomUUID(), texts = new Map<string, string>();
  const clean = () => Promise.all([...texts.values()].map(gone));
  let noted = false, stuck = false, done = false;
  try {
    await sweep(dir);
    // All new texts first, then all names: the moment in which the folder is half old and half new is as short as it can be.
    for (const p of todo(first)) if (p in files) { const to = join(dir, p); await mkdir(dirname(to), { recursive: true }); texts.set(p, await patiently(() => put(to, files[p]!, `${to}.${id}.tmp`))); }
    const disk = await look(dir), late = [...other(disk, then), ...Object.keys(disk).filter(p => named(first, p) === undefined && named(files, p) === undefined && named(base, p) === undefined).map(p => `${p} (added)`)];
    if (late.length) { await clean(); return { changed: late }; }
    // Stopped for seconds, such as by a PC that slept: another one has the folder now. Nothing is written yet, so it starts again.
    if (!(await held.mine())) { await clean(); await held.free(); if (performance.now() < end) return await write(dir, files, base, force, end); throw new Error(BUSY); }
    // project.json last: it is the one that names all the others.
    const last = (p: string) => (p === 'project.json' ? 1 : isStand(p, disk[p]) ? 2 : 0), steps = paths.filter(p => texts.has(p) || (!(p in files) && named(disk, p) !== undefined)).sort((a, b) => last(a) - last(b)).map(p => { const at = named(disk, p); return { p, at, old: at === undefined ? undefined : disk[at], now: files[p] ?? null }; });
    // One file alone is never half.
    if (steps.length > 1) { noted = true; await writeSafe(join(dir, JOURNAL), JSON.stringify(steps.map(({ p, old, now }): Step => ({ p, was: digest(old), now })))); }
    const begun: typeof steps = [];
    try { for (const s of steps) { begun.push(s); await swap(dir, s.p, s.at, s.old, texts.get(s.p) ?? null); } } catch (e) {
      for (const { p, at, old, now } of begun.reverse()) try {
        const to = join(dir, p), t = await seen(to, old);
        // Its text was never read. The write is finished later instead.
        if (t === undefined && isStand(p, old)) throw new Error(p);
        // Something else by now: that is the work of somebody, and stays.
        if (now === null) { if (t === undefined) await writeSafe(join(dir, at!), old!); } else if (t === now || t === old) {
          if (old === undefined) { if (t === now) await patiently(() => unlink(to)); } else { if (t !== old) await writeSafe(to, old); if (at !== p) await patiently(() => rename(to, join(dir, at!))); }
        }
      } catch { stuck = noted; if (now === null) delete base[p]; else { const k = named(base, p); if (k !== undefined) delete base[k]; base[p] = now; } }
      if (stuck) owed.set(base, Object.fromEntries(steps.map(s => [s.p, s.now])));
      if (e instanceof Changed) { await clean(); return { changed: [e.file] }; }
      throw e;
    }
    for (const { p, now } of steps) { const k = named(base, p); if (k !== undefined) delete base[k]; if (now !== null) base[p] = now; }
    owed.delete(base); done = true;
  } catch (e) { await clean(); throw e; } finally { if (done || (noted && !stuck)) await gone(join(dir, JOURNAL)); await held.free(); }
  return { changed: [] };
}

/** A folder with nothing but sketches in it, as somebody has it who brings the drawing first. A link is no folder. */
export async function onlySketches(dir: string): Promise<boolean> {
  const real = async (d: string) => (await lstat(d)).isDirectory(), all = await readdir(dir); if (all.length !== 1 || all[0] !== 'assets' || !await real(join(dir, 'assets'))) return false;
  const inside = await readdir(join(dir, 'assets')); return inside.length === 1 && inside[0] === '.references' && await real(join(dir, 'assets/.references'));
}
/** A new folder with this project, and the assets of the one it comes from. It must not exist, or be empty: nothing is ever written over. For a new piece sketches may lie in it. */
export async function newFolder(dir: string, files: Files, from: string | null): Promise<void> {
  refuse(files);
  if (from !== null) {
    const inside = relative(from, dir);
    if (!inside.startsWith('..') && !isAbsolute(inside)) throw new Error('this place is inside the project itself. Choose one outside of it');
    // Without its folder nobody knows which films are missing: a copy without them would look complete.
    if (!(await stat(from).then(s => s.isDirectory(), () => false))) throw new Error(`the folder it comes from is not there any more, so its films and pictures cannot be copied`);
  }
  const there = await readdir(dir).catch(e => { if (code(e) === 'ENOENT') return null; throw e; });
  if (there?.length && !(from === null && await onlySketches(dir))) throw new Error(`"${basename(dir)}" is not empty. Choose another name: a project gets a folder of its own.`);
  // Only what this call has made is removed if it fails: another program may use the same place at the same moment.
  const made: string[] = [], taken = () => new Error(`another program has just put something into "${basename(dir)}". Choose another name`);
  const make = async (d: string) => { try { await mkdir(d); made.push(d); } catch (e) { if (code(e) !== 'EEXIST') throw e; } };
  /** Not `cp`: it cannot say what it made, and it would write over a file that is there already. */
  const copy = async (one: string, to: string): Promise<void> => {
    const kind = await lstat(one);
    // A copy would point to the same files, or take a whole drive with it: neither is what *Save As* says.
    if (kind.isSymbolicLink()) throw new Error(`"${relative(from!, one)}" is not a real folder or file but a link to another place. Put the files themselves into the project first`);
    if (kind.isDirectory()) { await make(to); for (const n of await readdir(one)) await copy(join(one, n), join(to, n)); return; }
    try { await copyFile(one, to, constants.COPYFILE_EXCL); made.push(to); } catch (e) { if (code(e) === 'EEXIST') throw taken(); made.push(to); throw e; }
  };
  if (await mkdir(dir, { recursive: true }) !== undefined) made.push(dir);
  try {
    const films = from === null ? null : join(from, 'assets'), to = join(dir, 'assets');
    if (films && await lstat(films).catch(e => { if (code(e) === 'ENOENT') return null; throw e; })) await copy(films, to); else await make(to);
    if ((await names(dir)).some(n => n !== 'assets')) throw taken();
    for (const p of PARTS) if (Object.keys(files).some(f => f.startsWith(`${p}/`))) await make(join(dir, p));
    // Too large to be read: the file itself goes along.
    for (const p of Object.keys(files)) if (isStand(p, files[p]) && from !== null && await stat(join(from, p)).then(s => s.isFile(), () => false)) await copy(join(from, p), join(dir, p));
    if ((await writeFolder(dir, files, {}, false)).changed.length) throw taken();
    // Another one that gave up here at the same moment may have taken it away.
    await mkdir(to, { recursive: true });
  } catch (e) {
    const folders: string[] = [];
    for (const f of made.reverse()) if ((await lstat(f).catch(() => null))?.isDirectory()) folders.push(f); else await gone(f);
    // The last made goes first, and only when it is empty. With something of another program in it, that one may need our empty folders too.
    if (!(await names(dir).catch(() => [])).some(n => !made.includes(join(dir, n)))) for (const f of folders) await rmdir(f).catch(() => {});
    throw e;
  }
}

/** The reason in words of the author: never the text of the system. What has no words yet goes to the console. */
export function why(e: unknown): string {
  // The file by its name, without the path: a text that waits and the lock are ours, nobody knows them.
  const { dest, path } = (e ?? {}) as { dest?: unknown; path?: unknown }, at = typeof dest === 'string' ? dest : typeof path === 'string' ? path : null, own = at && /^\.artlux-/.test(basename(at)) ? basename(dirname(at)) : at && basename(at).replace(/(\.[0-9a-f-]{36})?\.tmp$/, ''), it = own ? `"${own}"` : 'the file';
  const said: Record<string, string> = {
    ENOENT: 'the folder is not there any more', EACCES: `${it} is read-only, or another program holds it`, EPERM: `${it} is read-only, or another program holds it`, EBUSY: `another program holds ${it}`, EISDIR: `a folder has the name of ${it}`,
    ENOSPC: 'the disk is full', EDQUOT: 'the disk is full', EROFS: 'the disk is write-protected', ENOTDIR: 'a file has the name of the folder', EEXIST: 'a file has the name of the folder', ENOTEMPTY: 'the folder is not empty', ENAMETOOLONG: 'the name of the folder is too long',
    EINVAL: 'this name is not possible', EMFILE: 'too many files are open', EIO: 'the disk does not answer', ENXIO: 'the disk does not answer', ENODEV: 'the disk does not answer', ETIMEDOUT: 'the disk does not answer', ENETUNREACH: 'the network does not answer', EHOSTUNREACH: 'the network does not answer' };
  const c = code(e);
  if (c === undefined && e instanceof Error) return e.message;
  const known = said[c ?? ''];
  if (known === undefined) console.error('[files]', e);
  return known ?? 'the disk refuses it';
}
