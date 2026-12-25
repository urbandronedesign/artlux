// A show on the disk: `show.json`, and below it the projects that it plays. All of it lies in one folder, so that it can be carried away in one piece.
// Nothing here writes into a project, nothing is ever written over, and to read a show changes nothing.
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readdir, readFile, realpath, rename, rm, stat, statfs } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { hasProject, readFolder, why, writeSafe } from '@artlux/ix-files';
import { checkShow, isProjectPath, newShow } from './check.ts';
import type { ShowFile } from './types.ts';

export const SHOW = 'show.json', PROJECTS = 'projects';
export type No = { ok: false; reason: string };
/** `text`: what the file was, for `saveShow`. `missing`: by row, why its project cannot be found. It is only said: a wrong guess would play the wrong project. */
export type ShowRead = { ok: true; dir: string; file: ShowFile; text: string; missing: Record<string, string> } | No;
export type ShowSaved = { ok: true; text: string } | { ok: false; reason: string; /** Another program has written it since. */ changed?: true };
export interface Found { /** As a row says it: `projects/Autumn table`. */ project: string; name: string; /** Where it lies, for a list: '' is the folder itself. */ rel: string }

/** Large enough for any list, and far from a film with a wrong name. */
const MOST = 1e6, PIECE = 1 << 20, OFTEN_MS = 100, OLD_MS = 24 * 3600_000;
const HALF = /^\.artlux-bring-[0-9a-f-]{36}\.tmp$/;
/** As in Show (projectScanner.ts): never a project, and often very large. */
const SKIP = new Set(['node_modules', 'assets', '$recycle.bin', 'system volume information', 'windows', 'program files', 'program files (x86)', 'appdata', '__pycache__']), DEEP = 6, LIMIT = 500;
class Said extends Error {}
class Stopped extends Error {}
const code = (e: unknown) => (e as NodeJS.ErrnoException)?.code, kind = (p: string) => lstat(p).catch(e => { if (code(e) === 'ENOENT' || code(e) === 'ENOTDIR') return null; throw e; });
const low = (s: string) => s.normalize('NFC').toLowerCase();
const mb = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);
const within = (dir: string, p: string) => { const r = relative(dir, p); return r === '..' || r.startsWith(`..${sep}`) || isAbsolute(r) ? null : r; };
/** An antivirus looks at each new file for a moment. */
async function patiently<T>(f: () => Promise<T>): Promise<T> { for (let n = 0; ; n++) try { return await f(); } catch (e) { if (n >= 6 || !['EPERM', 'EBUSY', 'EACCES'].includes(code(e) ?? '')) throw e; await new Promise(r => setTimeout(r, 40 * 2 ** n)); } }

/** The folder of the project of a row, or why it cannot be found. No link is followed: what it leads to would stay behind when the show is carried away. */
export async function projectFolder(dir: string, project: string): Promise<{ ok: true; path: string } | No> {
  if (!isProjectPath(project)) return { ok: false, reason: `"${project}" is not a folder inside the show.` };
  let at = dir;
  try {
    for (const s of project.split('/')) {
      const k = await kind(at = join(at, s));
      if (!k) return { ok: false, reason: `"${project}" is not in the folder of the show. Was it renamed or moved?` };
      if (k.isSymbolicLink()) return { ok: false, reason: `"${project}" is a link to another place. Put the project itself into the folder of the show.` };
    }
    return await hasProject(at) ? { ok: true, path: at } : { ok: false, reason: `There is no project in "${project}": it has no project.json.` };
  } catch (e) { return { ok: false, reason: `"${project}" cannot be read: ${why(e)}.` }; }
}
export async function missingOf(dir: string, file: ShowFile): Promise<Record<string, string>> {
  const by = new Map<string, string | null>(), out: Record<string, string> = {};
  for (const r of file.rows) { if (!by.has(r.project)) { const p = await projectFolder(dir, r.project); by.set(r.project, p.ok ? null : p.reason); } const x = by.get(r.project); if (x) out[r.id] = x; }
  return out;
}
export const hasShow = (dir: string) => stat(join(dir, SHOW)).then(s => s.isFile(), () => false);
async function textOf(dir: string): Promise<string | null> {
  const path = join(dir, SHOW), s = await patiently(() => stat(path)).catch(e => { if (code(e) === 'ENOENT') return null; throw e; });
  if (!s) return null;
  if (!s.isFile()) throw new Said(`${SHOW} is not a file.`);
  if (s.size > MOST) throw new Said(`${SHOW} has ${mb(s.size)}: that is too large for a show, so it must be something else.`);
  return patiently(() => readFile(path, 'utf8'));
}
export async function readShow(dir: string): Promise<ShowRead> {
  const no = (reason: string): No => ({ ok: false, reason: `"${basename(dir)}" cannot be opened: ${reason}` });
  try {
    // A stick that was pulled is not a folder without a show.
    await stat(dir);
    const text = await textOf(dir);
    if (text === null) return no(`there is no ${SHOW} in this folder, so it is not a show.`);
    let raw: unknown;
    try { raw = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { return no(`${SHOW} is damaged.`); }
    const c = checkShow(raw);
    return c.ok ? { ok: true, dir, file: c.file, text, missing: await missingOf(dir, c.file) } : no(c.reason);
  } catch (e) { return no(e instanceof Said ? e.message : `${why(e)}.`); }
}

const written = (f: ShowFile) => `${JSON.stringify(f, null, 2)}\n`;
/** One after the other in a folder: two saves at once would share one unfinished file. */
const turns = new Map<string, Promise<unknown>>();
function inTurn<T>(dir: string, f: () => Promise<T>): Promise<T> { const k = low(dir), p = (turns.get(k) ?? Promise.resolve()).then(f); const q = p.catch(() => {}).then(() => { if (turns.get(k) === q) turns.delete(k); }); turns.set(k, q); return p; }
/** `was`: the text as it was read or saved last. If the file is another one now, nothing is written, unless `force`. A crash or a full disk leaves the old file. */
export function saveShow(dir: string, file: ShowFile, was: string, force = false): Promise<ShowSaved> {
  return inTurn(dir, async (): Promise<ShowSaved> => {
    const c = checkShow(file);
    // Never on the disk what the next start would refuse.
    if (!c.ok) return { ok: false, reason: `This show cannot be saved: ${c.reason}` };
    const text = written(c.file);
    if (Buffer.byteLength(text) > MOST) return { ok: false, reason: 'This show cannot be saved: it is too large. Take out some hours.' };
    try {
      const now = await textOf(dir).catch(e => { if (force && e instanceof Said) return null; throw e; });
      if (now === text) return { ok: true, text };
      if (now !== was && !force) return { ok: false, changed: true, reason: now === null ? `${SHOW} is not there any more.` : `Another program has changed ${SHOW}.` };
      await writeSafe(join(dir, SHOW), text);
      return { ok: true, text };
    } catch (e) { return { ok: false, reason: `This show cannot be saved: ${e instanceof Said ? e.message : `${why(e)}.`}` }; }
  });
}
/** A new show in this folder. It may hold projects already, but no show. */
export function makeShow(dir: string, name = basename(dir)): Promise<ShowRead> {
  return inTurn(dir, async (): Promise<ShowRead> => {
    const no = (reason: string): No => ({ ok: false, reason: `There can be no show in "${basename(dir)}": ${reason}` });
    const c = checkShow(newShow(name));
    if (!c.ok) return no(c.reason);
    let made: string | undefined;
    try {
      // The project would take the whole show along with it, and be written into.
      for (let at = dir; ; at = dirname(at)) { if (await hasProject(at)) return no(`"${basename(at)}" is a project. Choose a folder outside of it.`); if (dirname(at) === at) break; }
      made = await mkdir(dir, { recursive: true });
      if (await kind(join(dir, SHOW))) return no('there is one already. Open it instead.');
      await folder(dir, PROJECTS);
      await writeSafe(join(dir, SHOW), written(c.file));
      return { ok: true, dir, file: c.file, text: written(c.file), missing: {} };
    } catch (e) {
      if (made !== undefined) await rm(dir, { recursive: true, force: true }).catch(() => {});
      return no(e instanceof Said ? e.message : `${why(e)}.`);
    }
  });
}

/** The projects in this folder and below it. `more`: there are others, too deep or too many. */
export async function listProjects(dir: string): Promise<{ projects: Found[]; more: boolean; /** Why nothing can be read. */ away?: string }> {
  const projects: Found[] = [];
  let more = false;
  const walk = async (rel: string, deep: number): Promise<void> => {
    const all = await readdir(join(dir, rel), { withFileTypes: true }).catch(e => { if (rel) return []; throw e; }), below: string[] = [];
    for (const e of all.sort((a, b) => (low(a.name) < low(b.name) ? -1 : 1))) {
      // A link is no folder here: one that leads to its own parent would have no end. A dot: hidden, or not finished.
      if (!e.isDirectory() || e.name.startsWith('.')) continue;
      const project = rel ? `${rel}/${e.name}` : e.name;
      if (await hasProject(join(dir, project))) { if (projects.length >= LIMIT) { more = true; return; } projects.push({ project, name: e.name, rel }); } else if (!SKIP.has(e.name.toLowerCase())) below.push(project);
    }
    // First all of this level: with too many, the near ones are in the list.
    if (deep >= DEEP) { if (below.length) more = true; return; }
    for (const p of below) { if (projects.length >= LIMIT) { more = true; return; } await walk(p, deep + 1); }
  };
  try { await walk('', 0); } catch (e) { return { projects: [], more: false, away: `"${basename(dir)}" cannot be read: ${why(e)}.` }; }
  return { projects: projects.sort((a, b) => (low(a.rel) === low(b.rel) ? (low(a.name) < low(b.name) ? -1 : 1) : low(a.rel) < low(b.rel) ? -1 : 1)), more };
}

export interface Add { /** The folder of the show. */ dir: string; /** The folder of the project, anywhere on this PC. */ from: string; signal?: AbortSignal; progress?: (done: number, total: number) => void; /** For the tests: how much is free there. */ free?: (dir: string) => Promise<number> }
/** `copied`: false when it lay in the show already, or was copied before and is still the same. `reason` is '' when it was stopped. */
export type Added = { ok: true; project: string; copied: boolean } | No;
interface Part { from: string; to: string; size: number; at: number }
/** The project itself is not in the row yet: that is an `edit`. */
export async function addProject({ dir, from, signal, progress = () => {}, free = async d => { const s = await statfs(d); return s.bavail * s.bsize; } }: Add): Promise<Added> {
  let half: string | null = null;
  const go = () => { if (signal?.aborted) throw new Stopped(); };
  try {
    const root = await realpath(dir), real = await realpath(from), name = clean(basename(real));
    if (!(await stat(real)).isDirectory() || !(await hasProject(real))) throw new Said(`"${basename(real)}" is not a project: it has no project.json.`);
    const own = within(root, real)?.split(sep).join('/');
    if (own) { const p = await projectFolder(root, own); if (!p.ok) throw new Said(p.reason); return { ok: true, project: own, copied: false }; }
    if (own === '' || within(real, root) !== null) throw new Said(`"${basename(real)}" holds the show itself, so it cannot be copied into it.`);
    const home = await folder(root, PROJECTS);
    go();
    // The files of the project as they were together at one moment, also while somebody saves it.
    const texts = await readFolder(real), { parts, folders } = await assetsOf(real, go), total = parts.reduce((n, p) => n + p.size, 0);
    let last = 0;
    const tell = (done: number) => { const t = performance.now(); if (done === total || t - last > OFTEN_MS) { last = t; progress(done, total); } };

    let n = 1;
    const named = () => (n === 1 ? name : `${name} ${n}`);
    /** To the next name that is free: null; or the one that is this project already. */
    const look = async (): Promise<string | null> => {
      for (; ; n++) {
        go();
        const at = (await readdir(home)).find(x => low(x) === low(named()));
        if (at === undefined) return null;
        if (await same(join(home, at), texts, parts, go)) return `${PROJECTS}/${at}`;
      }
    };
    let had = await look();
    if (had !== null) return { ok: true, project: had, copied: false };

    await sweep(root);
    const room = await free(root).catch(() => Infinity);
    if (room < total + 5e6) throw new Said(`The disk of the show is too full: "${name}" needs ${mb(total)}, and ${room < 1e6 ? 'nothing' : mb(room)} is free.`);
    // Beside `projects`, so that nobody finds half a project there.
    half = join(root, `.artlux-bring-${randomUUID()}.tmp`);
    await mkdir(join(half, 'assets'), { recursive: true });
    for (const f of folders) await mkdir(join(half, ...f.split('/')));
    let done = 0;
    for (const p of parts) await copy(p, join(half, ...p.to.split('/')), go, k => tell(done += k));
    for (const [p, text] of Object.entries(texts)) { go(); const to = join(half, ...p.split('/')); await mkdir(dirname(to), { recursive: true }); await writeSafe(to, text); }
    for (;;) {
      if ((had = await look()) !== null) return { ok: true, project: had, copied: false };
      const to = join(home, named());
      try { await patiently(() => rename(half!, to)); half = null; return { ok: true, project: `${PROJECTS}/${named()}`, copied: true }; } catch (e) { if (!(await kind(to))) throw e; }
    }
  } catch (e) {
    return { ok: false, reason: e instanceof Stopped ? '' : e instanceof Said ? e.message : `"${basename(from)}" cannot be copied: ${why(e)}.` };
  } finally { const h = half; if (h) await patiently(() => rm(h, { recursive: true, force: true })).catch(() => { /* `sweep` takes it another time. */ }); }
}
/** A name that macOS or Linux allow, made possible everywhere. */
function clean(name: string): string {
  const n = name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').replace(/^[. ]+|[. ]+$/g, '').slice(0, 120).trimEnd();
  return isProjectPath(n) ? n : `Project ${n}`.trimEnd();
}
/** A real folder of the show. A link in its place would lead the copy somewhere else. */
async function folder(root: string, name: string): Promise<string> {
  const at = join(root, name);
  await mkdir(at).catch(e => { if (code(e) !== 'EEXIST') throw e; });
  if (!(await lstat(at)).isDirectory()) throw new Said(`"${name}" in the folder of the show is not a real folder, so nothing is copied into it.`);
  return at;
}
async function assetsOf(root: string, go: () => void): Promise<{ parts: Part[]; folders: string[] }> {
  const parts: Part[] = [], folders: string[] = [], top = await kind(join(root, 'assets'));
  const link = (p: string) => new Said(`"${p}" in this project is a link to another place. Put the files themselves there first.`);
  if (top?.isSymbolicLink()) throw link('assets');
  const walk = async (at: string): Promise<void> => {
    go();
    for (const e of await readdir(join(root, at), { withFileTypes: true })) {
      const p = `${at}/${e.name}`;
      if (e.isDirectory()) { folders.push(p); await walk(p); } else if (e.isFile()) { const s = await stat(join(root, p)); parts.push({ from: join(root, p), to: p, size: s.size, at: s.mtimeMs }); } else throw link(p);
    }
  };
  if (top?.isDirectory()) await walk('assets');
  return { parts, folders };
}
async function same(at: string, texts: Record<string, string>, parts: Part[], go: () => void): Promise<boolean> {
  // What cannot be read is not the same.
  try {
    if (!(await lstat(at)).isDirectory() || !(await hasProject(at))) return false;
    const has = await readFolder(at), k = Object.keys(texts);
    if (Object.keys(has).length !== k.length || !k.every(p => has[p] === texts[p])) return false;
    const there = (await assetsOf(at, go)).parts, key = (l: Part[]) => l.map(p => `${p.to}\n${p.size}`).sort().join('\n');
    if (key(there) !== key(parts)) return false;
    for (const p of parts) if (!(await equal(p, join(at, ...p.to.split('/')), go))) return false;
    return true;
  } catch (e) { if (e instanceof Stopped) throw e; return false; }
}
async function equal(p: Part, other: string, go: () => void): Promise<boolean> {
  const a = await open(p.from, 'r');
  try {
    const b = await open(other, 'r');
    try {
      const x = Buffer.allocUnsafe(PIECE), y = Buffer.allocUnsafe(PIECE);
      for (let at = 0; at < p.size;) { go(); const n = (await a.read(x, 0, PIECE, at)).bytesRead, m = (await b.read(y, 0, PIECE, at)).bytesRead; if (!n || m !== n || x.compare(y, 0, n, 0, n) !== 0) return false; at += n; }
      return true;
    } finally { await b.close(); }
  } finally { await a.close(); }
}
async function copy(p: Part, to: string, go: () => void, wrote: (n: number) => void): Promise<void> {
  const a = await open(p.from, 'r');
  try {
    const b = await open(to, 'wx');
    try {
      const x = Buffer.allocUnsafe(PIECE);
      let at = 0;
      for (;;) {
        go();
        const n = (await a.read(x, 0, PIECE, at)).bytesRead;
        if (!n) break;
        // A disk that gets full may take only a part, without an error.
        for (let k = 0; k < n;) k += (await b.write(x, k, n - k, at + k)).bytesWritten;
        at += n; wrote(n);
      }
      const s = await a.stat();
      if (at !== p.size || s.size !== p.size || s.mtimeMs !== p.at) throw new Said(`"${basename(p.from)}" was changed while it was copied. Is another program still writing it?`);
      await b.sync();
    } finally { await b.close(); }
  } finally { await a.close(); }
}
/** Of an app that ended in the middle. */
async function sweep(root: string): Promise<void> {
  for (const n of await readdir(root).catch(() => [] as string[])) if (HALF.test(n)) { const s = await stat(join(root, n)).catch(() => null); if (s && Date.now() - s.mtimeMs > OLD_MS) await rm(join(root, n), { recursive: true, force: true }).catch(() => {}); }
}
