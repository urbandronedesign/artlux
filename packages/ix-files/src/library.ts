// Libraries of building blocks on the disk: a folder of folders. What the files mean is the work of ix-project (`openLibrary`, `openBlock`, `saveBlock`); nothing in them is ever run.
//
//   library.json                   { format, id, name }
//   <block>/block.json, patches/*.json, look.webp|png, examples/…
//   <block>/old/<version>/…        what it was before
//
// A folder is always a whole block: a new version is written beside it and takes its place by a rename. A program that dies in between leaves
// either the old one, or a new one that is complete and is read as the block.
import { createHash, randomUUID } from 'node:crypto';
import type { Dirent, Stats } from 'node:fs';
import { constants, copyFile, lstat, mkdir, open, readdir, readFile, rename, rm, rmdir, stat } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { BUSY, lock, patience, quiet } from './lock.ts';
import type { Held } from './lock.ts';

export interface BlockOnDisk { folder: string; /** `block.json` and `patches/<id>.json`. */ files: Record<string, string>; /** `look.webp` or `look.png`. */ look?: string; /** Paths inside `examples/`. */ examples: string[]; /** Another text when something in it changed. */ seen?: string }
export interface LibraryFolder {
  /** Null: nobody can tell now. */ id: string | null; name: string; blocks: BlockOnDisk[]; broken: { folder: string; why: string }[];
  /** Not all of it is read yet: so many folders of so many. */ reading?: { done: number; all: number };
  /** Why nothing can be read now; `blocks` are those that were seen last. Never an exception: the folder of a team is away on any train. */ away?: string }

const LIB = 'library.json', CARD = 'block.json', MARK = '.artlux-block', NEW = '.artlux-new-', GONE = '.artlux-gone-', OLD = 'old', LOOKS = ['look.webp', 'look.png'];
const PATCH = /^patches\/([A-Za-z][\w-]*)\.json$/, WAIT = 5000;
const MOST = { blocks: 500, patches: 200, examples: 100, deep: 3, old: 5 }, SIZE = { text: 4e6, block: 16e6, look: 20e6, example: 200e6 };
const code = (e: unknown) => (e as NodeJS.ErrnoException)?.code, mb = (n: number) => `${Math.round(n / 1e6)} MB`;
const WRITING = 'somebody is writing in this library. Try again in a moment', SILENT = 'The folder of this library does not answer';
/** Does one call to the disk, when it is its turn. */
type Hand = <T>(f: () => Promise<T>) => Promise<T>;
const now: Hand = f => f();
/** Some editors put a mark before the first letter. */
const json = (text: string): unknown => JSON.parse(text.replace(/^\uFEFF/, ''));

/** One name of a folder or a file that is safe on every PC. */
const plainName = (s: string): boolean => s.length <= 120 && /^[^\\/:*?"<>|\x00-\x1f]+$/.test(s) && !/^\.|^ |[. ]$/.test(s) && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s);
const examplePath = (p: string): boolean => p.length <= 120 && p.split('/').length <= MOST.deep && p.split('/').every(plainName);
const folderOf = (dir: string, folder: string): string => { if (!plainName(folder)) throw new Error(`"${folder}" cannot be the folder of a block`); return join(dir, folder); };

/** The files of a folder, never through a link. A link is given as one, so that nobody takes it for a file. */
async function walk(dir: string, deep: number, h = now, at = ''): Promise<{ path: string; link?: true }[]> {
  const out: { path: string; link?: true }[] = [];
  for (const e of await h(() => readdir(join(dir, at), { withFileTypes: true }))) {
    const path = at ? `${at}/${e.name}` : e.name;
    if (e.isFile()) out.push({ path }); else if (e.isDirectory() && deep > 0) out.push(...await walk(dir, deep - 1, h, path)); else out.push({ path, link: true });
    if (out.length > 5000) throw new Error('there are too many files in it');
  }
  return out;
}
async function textOf(path: string, name: string, h = now): Promise<string> {
  const s = await h(() => lstat(path)).catch(e => { if (code(e) === 'ENOENT') throw new Error(`${name} is missing`); throw e; });
  if (!s.isFile()) throw new Error(`${name} is not a file but a link or a folder`);
  if (s.size > SIZE.text) throw new Error(`${name} has ${mb(s.size)}: that is too large, ${mb(SIZE.text)} at most`);
  return h(() => readFile(path, 'utf8'));
}
/** What stands beside the texts of a block. */
async function besidesOf(path: string, h = now, there?: Dirent[]): Promise<Pick<BlockOnDisk, 'look' | 'examples'>> {
  const all = there ?? await h(() => readdir(path, { withFileTypes: true })), kind = (n: string) => all.find(e => e.name === n);
  let look: string | undefined;
  for (const l of LOOKS) if (look === undefined && kind(l)?.isFile() && (await h(() => lstat(join(path, l)))).size <= SIZE.look) look = l;
  const examples = kind('examples')?.isDirectory() ? (await walk(join(path, 'examples'), MOST.deep - 1, h)).filter(f => !f.link && examplePath(f.path)).map(f => f.path).sort() : [];
  if (examples.length > MOST.examples) throw new Error(`it has ${examples.length} examples, ${MOST.examples} at most`);
  return { ...(look !== undefined && { look }), examples };
}
async function readBlock(path: string, folder: string, h = now): Promise<BlockOnDisk> {
  const files: Record<string, string> = { [CARD]: await textOf(join(path, CARD), CARD, h) }, there = await h(() => readdir(path, { withFileTypes: true })), kind = (n: string) => there.find(e => e.name === n);
  let all = files[CARD]!.length;
  if (kind('patches') && !kind('patches')!.isDirectory()) throw new Error('"patches" is not a folder but a link or a file');
  const names = kind('patches') ? (await h(() => readdir(join(path, 'patches')))).map(n => `patches/${n}`).filter(p => PATCH.test(p)) : [];
  if (names.length > MOST.patches) throw new Error(`it has ${names.length} patches, ${MOST.patches} at most`);
  // A few side by side, so that a block that is too large is not read whole.
  const next = names.values();
  await Promise.all([0, 1, 2, 3].map(async () => { for (const p of next) { all += (files[p] = await textOf(join(path, p), p, h)).length; if (all > SIZE.block) throw new Error(`its patches have more than ${mb(SIZE.block)}`); } }));
  const { look, examples } = await besidesOf(path, h, there);
  return { folder, files, ...(look !== undefined && { look }), examples };
}

const away = (e: unknown): string => {
  const c = code(e) ?? '';
  if (c === 'ENOENT') return 'The folder of this library is not there';
  if (c === 'ENOTDIR') return 'This is not a folder';
  if (c === 'EACCES' || c === 'EPERM') return 'This PC may not read the folder of this library';
  return e instanceof Error && !c ? e.message : SILENT;
};
const whole = (path: string, h: Hand) => h(() => stat(join(path, MARK))).then(() => true, () => false);
/** The folders of the blocks, by name, and where each one is read. A new one that is complete stands for one that is missing: its writer died just then, or is about to rename it. */
async function placesOf(dir: string, h = now): Promise<Map<string, string>> {
  const all = await h(() => readdir(dir, { withFileTypes: true })), out = new Map<string, string>();
  for (const e of all) if (!e.name.startsWith('.') && !e.isFile()) out.set(e.name, join(dir, e.name));
  for (const e of all) if (e.isDirectory() && e.name.startsWith(NEW)) { const name = e.name.slice(NEW.length); if (!out.has(name) && await whole(join(dir, e.name), h)) out.set(name, join(dir, e.name)); }
  return new Map([...out].sort(([a], [b]) => (a < b ? -1 : 1)));
}
/** Where one block is now. Its own name is asked twice: the new one may have got it just between. */
async function placeOf(dir: string, folder: string, h: Hand): Promise<string | null> {
  const home = join(dir, folder), next = join(dir, NEW + folder), is = () => h(() => there(home));
  return await is() ? home : await whole(next, h) ? next : await is() ? home : null;
}
async function headOf(dir: string, h: Hand): Promise<{ id: string; name: string }> {
  try {
    const d = json(await textOf(join(dir, LIB), LIB, h)) as { format?: unknown; id?: unknown; name?: unknown };
    if (typeof d?.format !== 'number' || typeof d.id !== 'string' || !/^[A-Za-z0-9][\w-]{0,99}$/.test(d.id)) throw new Error('it has no format or no id');
    if (d.format > 1) throw new Error('it was made by a newer version of the app');
    return { id: d.id, name: typeof d.name === 'string' && d.name ? d.name.slice(0, 200) : basename(dir) };
  } catch (e) { if (code(e)) throw e; throw new Error(`This folder is not a library: ${(e as Error).message}`); }
}
/** Names, sizes and times of a block: no file is opened. Another text when something in it changed. */
async function lineOf(path: string, all: Dirent[], h: Hand): Promise<string> {
  const at = async (p: string) => { const s = await h(() => lstat(join(path, p))); return `${p} ${s.size}:${s.mtimeMs}`; }, has = (n: string) => all.some(e => e.name === n);
  const patches = has('patches') ? (await h(() => readdir(join(path, 'patches'))).catch(() => [] as string[])).filter(n => PATCH.test(`patches/${n}`)).slice(0, MOST.patches + 1).sort() : [];
  return createHash('sha1').update((await Promise.all([...[CARD, ...LOOKS, 'patches', 'examples'].filter(has), ...patches.map(p => `patches/${p}`)].map(at))).join('\n')).digest('base64url').slice(0, 12);
}

/**
 * What is known of a library, for as long as this program runs. A network may answer slowly, so what was read stays, each block is there as soon as it is
 * read, and the next time only what has changed is read again. A folder that is away may hold a call for a minute, and nothing can stop it: who asks again
 * waits for the same calls, they must not pile up.
 */
interface Entry { /** '': read it again the next time. */ line: string; block?: BlockOnDisk; why?: string }
interface Known { id: string | null; name: string; away?: string; /** Null: a folder of something else, nobody's block. */ blocks: Map<string, Entry | null>; run: Promise<void> | null; /** When the disk answered last. */ heard: number; round: number; /** Written from here, in which round: what a round has read before that is not true any more. */ wrote: Map<string, number>; /** Never seen, and not read yet. Null: the names are not even known. */ left: Set<string> | null; all: number; hand: Hand }
const libraries = new Map<string, Known>();
/** At once in one library, but never all the hands with which this program touches any disk (4, or what the app has given it): else a slow folder holds up the others too. */
const HANDS = Math.max(2, Math.min(12, (Number(process.env.UV_THREADPOOL_SIZE) || 4) - 2));
function knownOf(dir: string): Known {
  let k = libraries.get(dir);
  if (!k) {
    let busy = 0; const line: (() => void)[] = [];
    const me: Known = k = { id: null, name: basename(dir), blocks: new Map(), run: null, heard: 0, round: 0, wrote: new Map(), left: null, all: 0, async hand(f) {
      if (busy < HANDS) busy++; else await new Promise<void>(r => line.push(r));
      try { return await f(); } finally { me.heard = performance.now(); const next = line.shift(); if (next) next(); else busy--; }
    } };
    libraries.set(dir, me);
  }
  return k;
}
async function readRound(dir: string, k: Known): Promise<void> {
  const h = k.hand;
  for (let n = 0; ; n++) {
    const me = ++k.round, mine = (folder: string) => (k.wrote.get(folder) ?? 0) < me, set = (folder: string, e: Entry | null | undefined) => { if (mine(folder)) { if (e === undefined) k.blocks.delete(folder); else k.blocks.set(folder, e); } k.left?.delete(folder); };
    // A block changes by renames, so one can read beside a writer. A moment of patience only saves doing it twice.
    await h(() => quiet(dir, performance.now() + 1000).catch(() => {}));
    const places = await placesOf(dir, h), names = [...places.keys()], head = await headOf(dir, h);
    // Another library in the same place.
    if (k.id !== null && k.id !== head.id) k.blocks.clear();
    k.id = head.id; k.name = head.name; delete k.away;
    for (const f of [...k.blocks.keys()]) if (!places.has(f)) set(f, undefined);
    for (const f of names.slice(MOST.blocks)) set(f, { line: '', why: `a library has ${MOST.blocks} blocks at most` });
    const list = names.slice(0, MOST.blocks); k.left = new Set(list.filter(f => !k.blocks.has(f))); k.all = list.length;
    await Promise.all(Array.from({ length: HANDS }, async () => { for (let f; (f = list.shift()) !== undefined;) { const e = await readEntry(dir, f, places.get(f)!, k.blocks.get(f), h); set(f, e); } }));
    if (n >= 4 || names.join('/') === [...(await placesOf(dir, h)).keys()].join('/')) { k.wrote.clear(); return; }
  }
}
/** Undefined: it is gone. */
async function readEntry(dir: string, folder: string, first: string, had: Entry | null | undefined, h: Hand): Promise<Entry | null | undefined> {
  const same = async (path: string, was: Stats) => { const s = await h(() => lstat(path)).catch(() => null); return s !== null && s.ino === was.ino && s.birthtimeMs === was.birthtimeMs; };
  for (let path: string | null = first, n = 0; ; n++) {
    let is: Stats | undefined, line = '';
    try {
      if (!plainName(folder)) throw new Error('the name of this folder cannot be used');
      is = await h(() => lstat(path!));
      if (!is.isDirectory()) throw new Error('it is a link to another place, and is not followed');
      const all = await h(() => readdir(path!, { withFileTypes: true }));
      if (!all.some(e => e.name === CARD || e.name === 'patches')) return null;
      line = await lineOf(path, all, h);
      if (had && had.line === line) return had;
      const block = { ...await readBlock(path, folder, h), seen: line };
      // Half from the version before and half from this one would be neither.
      if (n > 3 || await same(path, is)) return { line, block };
    } catch (e) {
      // A writer may have moved it away meanwhile.
      if (n > 3 || (is ? await same(path, is) : code(e) !== 'ENOENT')) return { line: code(e) ? '' : line, why: code(e) ? 'its files cannot be read' : (e as Error).message };
    }
    path = await placeOf(dir, folder, h).catch(() => first);
    if (path === null) return undefined;
  }
}
/**
 * All blocks as texts, for `openLibrary`. It never throws: what is broken is named beside what is whole.
 * It answers after `soon` at the latest, with what is there so far (`reading`), and goes on: ask again. Only a folder that said nothing at all for `ms` is away.
 */
export async function readLibrary(dir: string, ms = WAIT, soon = ms): Promise<LibraryFolder> {
  const k = knownOf(dir);
  if (!k.run) { k.heard = performance.now(); k.run = readRound(dir, k).catch(e => { k.away = away(e); }).finally(() => { k.run = null; }); }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const done = await Promise.race([k.run.then(() => true), new Promise<false>(r => { timer = setTimeout(() => r(false), soon); })]); clearTimeout(timer);
  // The timer of Windows may be a little early.
  const gone = !done && performance.now() - k.heard > ms - 20 ? SILENT : k.away, all = [...k.blocks].sort(([a], [b]) => (a < b ? -1 : 1));
  return { id: k.id, name: k.name, blocks: all.flatMap(([, e]) => (e?.block ? [e.block] : [])), broken: all.flatMap(([folder, e]) => (e?.why !== undefined ? [{ folder, why: e.why }] : [])),
    ...(gone !== undefined ? { away: gone } : !done && (k.left === null || k.left.size > 0) && { reading: { done: k.left ? k.all - k.left.size : 0, all: k.all } }) };
}
/** Whoever has just written sees it, also when a round that began before is still under way. */
function wrote(dir: string, folder: string, block: BlockOnDisk | null): void {
  const k = libraries.get(dir);
  if (!k) return;
  if (k.run) k.wrote.set(folder, k.round);
  if (block) k.blocks.set(folder, { line: '', block }); else k.blocks.delete(folder);
  k.left?.delete(folder);
}

// ── writing ─────────────────────────────────────────────────────────
async function patiently<T>(f: () => Promise<T>, tries = 6): Promise<T> {
  for (let n = 0; ; n++) try { return await f(); } catch (e) { if (n >= tries || !['EPERM', 'EBUSY', 'EACCES', 'ENOTEMPTY'].includes(code(e) ?? '')) throw e; await new Promise(r => setTimeout(r, 40 * 2 ** n)); }
}
async function put(path: string, data: string | Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const f = await open(path, 'wx');
  try { await f.writeFile(data); await f.sync(); } finally { await f.close(); }
}
const there = (path: string) => lstat(path).then(() => true, e => { if (code(e) === 'ENOENT') return false; throw e; });
/** Only the files that this app has written in it: `null` when there is anything else, or when it was not made by this app. */
async function ours(path: string): Promise<string[] | null> {
  let list: unknown;
  try { list = (json(await textOf(join(path, MARK), MARK)) as { files?: unknown }).files; } catch { return null; }
  if (!Array.isArray(list)) return null;
  const own = new Set([...list.map(String), MARK]), all = (await walk(path, 4)).filter(f => !f.path.startsWith(`${OLD}/`));
  return all.every(f => !f.link && own.has(f.path)) ? all.map(f => f.path) : null;
}
/** First out of the way by one rename, so that a crash leaves no half of a block. */
async function erase(dir: string, path: string): Promise<void> {
  const to = join(dir, `${GONE}${randomUUID()}`);
  await patiently(() => rename(path, to));
  await patiently(() => rm(to, { recursive: true, force: true })).catch(e => console.error('[library]', e));
}
/** After a program that died while it wrote. Only while the library is locked. */
async function heal(dir: string): Promise<void> {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const path = join(dir, e.name);
    if (e.name.startsWith(GONE)) { await rm(path, { recursive: true, force: true }).catch(() => {}); continue; }
    if (!e.name.startsWith(NEW)) continue;
    const home = join(dir, e.name.slice(NEW.length));
    if (await there(home)) {
      // The old versions had moved already, the block itself had not.
      if (await there(join(path, OLD)) && !(await there(join(home, OLD)))) await patiently(() => rename(join(path, OLD), join(home, OLD)));
      await patiently(() => rm(path, { recursive: true, force: true }));
    } else if (await there(join(path, MARK))) await patiently(() => rename(path, home));
    else await patiently(() => rm(path, { recursive: true, force: true }));
  }
}
async function writing<T>(dir: string, f: (held: Held) => Promise<T>): Promise<T> {
  let held: Held;
  try { held = await lock(dir, patience()); } catch (e) { throw (e as Error)?.message === BUSY ? new Error(WRITING) : e; }
  try { await heal(dir); return await f(held); } finally { await held.free(); }
}

/** Makes the folder a library, or says that it is one. Nothing that is there is changed. */
export async function newLibrary(dir: string, id: string, name: string): Promise<void> {
  if (!/^[A-Za-z0-9][\w-]{0,99}$/.test(id)) throw new Error(`"${id}" cannot be the id of a library`);
  await mkdir(dir, { recursive: true });
  await put(join(dir, LIB), `${JSON.stringify({ format: 1, id, name }, null, 2)}\n`).catch(e => { throw code(e) === 'EEXIST' ? new Error('this folder is a library already') : e; });
}

export type Bytes = Uint8Array | { /** An absolute path that the main process has chosen, never the window. */ from: string };
export interface BlockToWrite { /** What `saveBlock` of ix-project gives. */ files: Record<string, string>; /** Absent: that of the version before stays. Null: none. */ look?: { name: 'look.webp' | 'look.png'; data: Bytes } | null; /** By their paths inside `examples/`. Absent: those of the version before stay. */ examples?: Record<string, Bytes> }
export type Wrote = { ok: true } | { ok: false; why: string };
/** Null: what is on the disk is damaged. A disk that fails for a moment is asked again and then thrown: it says nothing about the block. */
const orDamaged = <T>(f: () => Promise<T>): Promise<T | null> => patiently(f).catch(e => { if (code(e)) throw e; return null; });
const versionOf = (path: string): Promise<unknown> => orDamaged(async () => (json(await textOf(join(path, CARD), CARD)) as { version?: unknown } | null)?.version).then(v => v ?? undefined);
/**
 * A block, all of it or nothing. `was`: the version it takes the place of, null for a new one; if somebody else has kept another one meanwhile, nothing is
 * written and that is said. Or the damaged one it repairs: `is` looks once more, now that nobody else writes, whether it still is (null: it cannot be read at all),
 * and `version` names it among the old ones. The version before goes to `old/<version>/`, five of them at most. What it refuses comes back as `why`, a disk that fails is thrown (`why(e)`).
 */
export interface Damaged { version: number; is(files: Record<string, string> | null): boolean }
export async function writeBlock(dir: string, folder: string, block: BlockToWrite, was: number | Damaged | null): Promise<Wrote> {
  const home = folderOf(dir, folder), next = join(dir, NEW + folder), names = Object.keys(block.files), examples = Object.entries(block.examples ?? {}), bad = names.find(p => p !== CARD && !PATCH.test(p)) ?? examples.map(([p]) => p).find(p => !examplePath(p));
  if (bad !== undefined) throw new Error(`"${bad}" is not the name of a file of a block`);
  if (!Object.hasOwn(block.files, CARD)) throw new Error(`${CARD} is missing`);
  if (block.look && !LOOKS.includes(block.look.name)) throw new Error(`"${String(block.look.name)}" is not the name of a moving picture of a block`);
  const texts = names.map(p => Buffer.byteLength(block.files[p]!));
  if (names.length > MOST.patches + 1 || examples.length > MOST.examples || texts.some(n => n > SIZE.text) || texts.reduce((a, b) => a + b, 0) > SIZE.block) return { ok: false, why: `it is too large for a library: ${MOST.patches} patches, ${MOST.examples} examples and ${mb(SIZE.block)} of patches at most` };
  return writing(dir, async held => {
    if (!(await there(join(dir, LIB)))) return { ok: false, why: `this folder is not a library: ${LIB} is missing` };
    const old = await there(home);
    if (old && !(await lstat(home)).isDirectory()) return { ok: false, why: `"${folder}" is a link to another place` };
    if (old && was === null) return { ok: false, why: `the library has a block "${folder}" already` };
    if (!old && was !== null) return { ok: false, why: `"${folder}" is not in the library any more` };
    // Nobody would ever see it.
    if (!old && (await placesOf(dir)).size >= MOST.blocks) return { ok: false, why: `a library has ${MOST.blocks} blocks at most` };
    const before = typeof was === 'number' ? was : was?.version;
    if (old && !(typeof was === 'number' ? (await versionOf(home)) === was : was!.is((await orDamaged(() => readBlock(home, folder)))?.files ?? null))) return { ok: false, why: `somebody else has changed this block meanwhile. Look at it first` };
    let moved = false;
    const files: string[] = [];
    try {
      const add = async (path: string, data: string | Bytes, most: number): Promise<string | null> => {
        const to = join(next, path);
        if (typeof data === 'string' || data instanceof Uint8Array) { if (data.length > most) return `"${path}" has ${mb(data.length)}, ${mb(most)} at most`; await put(to, data); } else {
          const s = await lstat(data.from); if (!s.isFile()) return `"${basename(data.from)}" is not a file`; if (s.size > most) return `"${path}" has ${mb(s.size)}, ${mb(most)} at most`;
          await mkdir(dirname(to), { recursive: true }); await copyFile(data.from, to, constants.COPYFILE_EXCL);
          // On the disk before the mark says that all is there. A copy of a file that is write-protected cannot be asked.
          await open(to, 'r+').then(async f => { try { await f.sync(); } finally { await f.close(); } }).catch(() => {});
        }
        files.push(path); return null;
      };
      // When this fails nothing is written: else the new version would have lost them, and nobody would know.
      const kept = old && !(block.look !== undefined && block.examples) ? await patiently(() => besidesOf(home)) : null, todo: [string, string | Bytes, number][] = [...names.map((p): [string, string, number] => [p, block.files[p]!, SIZE.text])];
      if (block.look) todo.push([block.look.name, block.look.data, SIZE.look]); else if (block.look === undefined && kept?.look) todo.push([kept.look, { from: join(home, kept.look) }, SIZE.look]);
      todo.push(...(block.examples ? examples : (kept?.examples ?? []).map((p): [string, Bytes] => [p, { from: join(home, 'examples', p) }])).map(([p, d]): [string, Bytes, number] => [`examples/${p}`, d, SIZE.example]));
      for (const t of todo) { const wrong = await add(...t); if (wrong) { await rm(next, { recursive: true, force: true }); return { ok: false, why: wrong }; } }
      // The last file: a folder that has it is whole.
      await put(join(next, MARK), JSON.stringify({ format: 1, files }));
      if (!(await held.mine())) throw new Error(WRITING);
      if (old) {
        const olds = join(next, OLD);
        if (await there(join(home, OLD))) { await patiently(() => rename(join(home, OLD), olds)); moved = true; } else await mkdir(olds);
        let to = join(olds, String(before)); for (let n = 2; await there(to); n++) to = join(olds, `${before}-${n}`);
        await patiently(() => rename(home, to));
      }
      await patiently(() => rename(next, home));
    } catch (e) {
      // While the block itself is still there, all is as before. When it has moved already, `next` is whole and is the block: who reads finds it, who writes gives it its name.
      if (await there(home).catch(() => false)) { if (moved) await rename(join(next, OLD), join(home, OLD)).catch(() => {}); if (!moved || !(await there(join(next, OLD)).catch(() => true))) await rm(next, { recursive: true, force: true }).catch(() => {}); }
      else if (!old) await rm(next, { recursive: true, force: true }).catch(() => {});
      throw e;
    }
    const pic = files.find(f => LOOKS.includes(f));
    wrote(dir, folder, { folder, files: { ...block.files }, ...(pic !== undefined && { look: pic }), examples: files.filter(f => f.startsWith('examples/')).map(f => f.slice('examples/'.length)).sort(), seen: randomUUID() });
    // Too many old ones: the oldest go, but never one that somebody else has put something into.
    const versions = await oldVersions(dir, folder);
    for (const v of versions.slice(MOST.old)) { const path = join(home, OLD, String(v)); if (await ours(path).catch(() => null)) await erase(dir, path).catch(e => console.error('[library]', e)); }
    return { ok: true };
  });
}
/** The versions in `old/`, the newest first. */
export async function oldVersions(dir: string, folder: string): Promise<number[]> {
  const home = folderOf(dir, folder), olds = join(home, OLD);
  // Never through a link.
  for (const p of [home, olds]) if (!(await lstat(p).catch(() => null))?.isDirectory()) return [];
  return (await readdir(olds, { withFileTypes: true }).catch(() => [])).filter(e => e.isDirectory() && /^\d{1,9}$/.test(e.name)).map(e => Number(e.name)).sort((a, b) => b - a);
}
/** One old version, to put a block back. Null: it is not kept any more. */
export async function readOldBlock(dir: string, folder: string, version: number): Promise<BlockOnDisk | null> {
  if (!Number.isInteger(version) || !(await oldVersions(dir, folder)).includes(version)) return null;
  return readBlock(join(folderOf(dir, folder), OLD, String(version)), folder);
}
/** Takes a block and its old versions out of the library, for good. Only what this app has written, whole: with one file of somebody else in it, nothing is touched. */
export async function removeBlock(dir: string, folder: string): Promise<Wrote> {
  const home = folderOf(dir, folder);
  return writing(dir, async () => {
    if (!(await there(home))) return { ok: false, why: `"${folder}" is not in the library any more` };
    if (!(await lstat(home)).isDirectory()) return { ok: false, why: `"${folder}" is a link to another place` };
    const why = `"${folder}" has files that this app did not write. Remove its folder by hand`;
    if (!(await ours(home))) return { ok: false, why };
    for (const e of await readdir(join(home, OLD), { withFileTypes: true }).catch(() => [])) if (!e.isDirectory() || !(await ours(join(home, OLD, e.name)))) return { ok: false, why };
    await erase(dir, home); wrote(dir, folder, null);
    return { ok: true };
  });
}
