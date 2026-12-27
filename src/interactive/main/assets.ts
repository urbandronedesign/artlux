// The files in `assets/` of the open project, for the page of the table and for the pictures on the pages of the pucks. Nothing outside of that folder, whatever is asked.
import { watch } from 'node:fs';
import type { FSWatcher } from 'node:fs';
import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { basename, join, sep } from 'node:path';
import { originOf } from '@artlux/ix-content/fit';
import { isReference } from '@artlux/ix-contracts';
import { probe } from '@artlux/ix-engine';
import { HELP_FILES, TRY_FILES } from '../preload/bridge.ts';
import { MAC, WIN } from './os.ts';

/** A film larger than this belongs on a screen, where the engine plays it from the disk. */
const MOST = 512 * 1024 * 1024, QUIET_MS = 200, MOST_LISTED = 5000;
/** In words for the author: they stand on the node. */
const NOT_SAVED = 'This project has no folder yet: save it, and put the file into its folder "assets".';
const LINKED = 'The folder "assets" of this project is a link to another place. Put the files themselves into the project.';
const inside = (dir: string, p: string) => p === dir || p.startsWith(dir + sep);

/** The real place of `parts` in `dir`. Where the disk tells `Sea.mp4` from `sea.mp4` (Linux), a piece made on Windows must open too: then the one name that differs only by its capitals. */
const placeOf = async (dir: string, parts: string[]): Promise<string | null> => {
  const exact = await realpath(join(dir, ...parts)).catch(() => null);
  if (exact !== null || WIN || MAC) return exact;
  let p = dir;
  for (const x of parts) { const all = await readdir(p).catch(() => [] as string[]), is = all.includes(x) ? x : all.find(n => n.toLowerCase() === x.toLowerCase()); if (is === undefined) return null; p = join(p, is); }
  return realpath(p).catch(() => null);
};

/** `help`: the folder with the `assets` of the help patches. They are read like those of a project, and never from one. */
export function createAssets(help: string, changed: (session: number, files: string[], /** Something in them is new or gone. */ folders: string[]) => void, /** What was given in the chat, and is not in the project yet (given.ts): where it lies. */ given: (session: number, file: string) => string | null = () => null) {
  let session = -1, root: string | null = null, watcher: FSWatcher | null = null, due: ReturnType<typeof setTimeout> | undefined, retry: ReturnType<typeof setTimeout> | undefined;
  const news = new Set<string>();
  /** How each file was. Windows also tells that somebody has only read one: whoever shows it must not open it again for that. */
  let seen: Map<string, string> | null = null, /** What changed while all of them were looked at the first time: nobody knows which version was seen. */ early = new Set<string>();
  const stamp = (p: string) => stat(p).then(s => (s.isDirectory() ? 'folder' : `${s.size}/${s.mtimeMs}/${s.ino}`), () => null);
  const names = async (dir: string, below: string): Promise<[string, string][]> => {
    const all = (await readdir(join(dir, ...below.split('/')), { recursive: true, withFileTypes: true }).catch(() => [])).filter(e => e.isFile()).slice(0, MOST_LISTED * 4), out: [string, string][] = [];
    let i = 0;
    await Promise.all(Array.from({ length: 16 }, async () => { while (i < all.length) { const e = all[i++]!, p = join(e.parentPath, e.name), s = await stamp(p); if (s) out.push([p.slice(dir.length + 1).replaceAll('\\', '/'), s]); } }));
    return out;
  };
  const tell = async (mine: number, dir: string, all: string[]) => {
    const files: string[] = [], folders: string[] = [];
    for (const f of all) {
      const now = await stamp(join(dir, ...f.split('/')));
      if (now === 'folder') {
        folders.push(f);
        // One that was moved here comes as one name, without those of its files.
        if (seen && ![...seen.keys()].some(k => k.startsWith(`${f}/`))) { files.push(f); for (const [k, s] of await names(dir, f)) seen.set(k, s); }
      } else if (now === null || early.has(f) || seen?.get(f) !== now) {
        early.delete(f);
        files.push(f);
        if (now === null) { for (const k of [...seen?.keys() ?? []]) if (k === f || k.startsWith(`${f}/`)) seen!.delete(k); } else seen?.set(f, now);
      }
    }
    if (mine === session && dir === root && files.length + folders.length) changed(mine, files, folders);
  };
  /** The examples of blocks that are tried now: the folder of a block, by the number the window gave to its trial. They are read as `assets/<path in examples/>`, and nothing else of the folder. */
  const tried = new Map<number, string | null>();
  /** Projects of a show that get ready beside the one that plays. */
  const next = new Map<number, string>();
  const ofTry = async (n: number, name: unknown): Promise<string> => {
    // The address of a picture may come before the word that says whose it is: they take different ways.
    for (let i = 0; i < 25 && !tried.has(n); i++) await new Promise(r => setTimeout(r, 40));
    const dir = tried.get(n), no = () => new Error(`"${String(name)}" is not among the examples of this block.`);
    if (!dir || typeof name !== 'string' || !/^assets(\/|$)/.test(name) || /[\\:\0]|(^|\/)\.\.?(\/|$)/.test(name)) throw no();
    if (!(await lstat(join(dir, 'examples')).catch(() => null))?.isDirectory()) throw no();
    const base = await realpath(join(dir, 'examples')), p = await placeOf(base, name.split('/').slice(1).filter(Boolean));
    if (!p || !inside(base, p)) throw no();
    return p;
  };
  /** The real place on the disk: a link inside of the folder must not lead out of it. */
  const own = async (n: number, name: unknown): Promise<string> => {
    if (n >= TRY_FILES) return ofTry(n, name);
    const from = n === HELP_FILES ? help : n === session ? root : next.get(n) ?? null;
    if ((n !== session && n !== HELP_FILES && !next.has(n)) || typeof name !== 'string') throw new Error('Another project is open now.');
    if (from === null) throw new Error(NOT_SAVED);
    if (!/^assets(\/|$)/.test(name) || /[\\:\0]|(^|\/)\.\.?(\/|$)/.test(name)) throw new Error(`"${name}" is not in the assets of this project.`);
    // As *Save As* and the list for Claude do: a project is one folder, that can be carried to another PC.
    if ((await lstat(join(from, 'assets')).catch(() => null))?.isSymbolicLink()) throw new Error(LINKED);
    const base = await realpath(join(from, 'assets')).catch(() => null), p = base && await placeOf(from, name.split('/').filter(Boolean));
    // A light one that is only proposed, or was thrown away: until it is there, its original is shown.
    if (!p) { const o = originOf(name); if (o) return own(n, o.file); throw new Error(`"${name}" is not in the folder of the project.`); }
    if (!inside(base, p)) throw new Error(`"${name}" leads out of the folder of the project.`);
    // The table, the pictures that are drawn, the pages of the pucks: all of them ask here, and none gets a sketch.
    if (isReference(name) || isReference(`assets/${p.slice(base.length + 1)}`)) throw new Error(`"${basename(p)}" is a sketch to build from, and is never shown.`);
    return p;
  };
  /** What the project has comes first: a file that was given keeps its name after it was copied. */
  const at = (n: number, name: unknown): Promise<string> => own(n, name).catch(e => { const p = n === session && typeof name === 'string' ? given(n, name) : null; if (p === null) throw e; return p; });
  const look = () => {
    clearTimeout(retry); watcher?.close(); watcher = null; seen = null; early = new Set();
    if (root === null) return;
    let until = Infinity;
    const mine = session, dir = root, again = () => { if (mine === session) { watcher?.close(); watcher = null; clearTimeout(retry); retry = setTimeout(look, 2000); } };
    // The project itself and not its `assets`: while a folder is watched, Windows lets nobody rename the one above it.
    try {
      watcher = watch(dir, { recursive: true, persistent: false }, (_e, name) => {
        const file = String(name ?? '').replaceAll('\\', '/');
        if (!file.startsWith('assets/')) return;
        news.add(file); if (performance.now() < until) early.add(file);
        // An editor writes a file in several steps.
        clearTimeout(due); due = setTimeout(() => { const all = [...news]; news.clear(); if (mine === session) void tell(mine, dir, all); }, QUIET_MS);
      });
      // The folder was removed, or it is a stick that was pulled.
      watcher.on('error', again);
    } catch { again(); return; }
    void names(dir, 'assets').then(l => { if (mine === session && dir === root) { seen = new Map(l); until = performance.now() + 500; } });
  };
  return {
    /** Where it is on the disk. */
    at,
    /** In words, why the browser does not show it. */
    async look(n: number, name: unknown): Promise<string> {
      const p = await at(n, name), is = probe(p), file = basename(p);
      return typeof is === 'string' ? `${file} ${is}.` : is.kind === 'hap' ? 'HAP' : '';
    },
    opened(n: number, path: string | null) { session = n; root = path; news.clear(); clearTimeout(due); look(); },
    /** Also after each save: then it is where it was, and nobody has to look at everything again. */
    moved(path: string) { if (path === root && watcher) return; root = path; look(); },
    /** `dir`: null: there is no such block. */
    trying(n: number, dir: string | null) { tried.set(n, dir); }, tried(n: number) { tried.delete(n); },
    /** null: it does not come. Before it is `opened` its files are only read. */
    ahead(n: number, dir: string | null) { if (dir === null) next.delete(n); else next.set(n, dir); },
    /** Of the project that is open. */
    get session() { return session; },
    /** Only what the project has: for a program outside, which hears nothing of what was given in the chat. */
    async readOwn(n: number, name: unknown): Promise<Uint8Array> { await own(n, name); return this.read(n, name); },
    async read(n: number, name: unknown): Promise<Uint8Array> {
      const p = await at(n, name), s = await stat(p);
      if (!s.isFile()) throw new Error(`"${String(name)}" is a folder, not a file.`);
      if (s.size > MOST) throw new Error(`"${String(name)}" is too large for the table (${Math.round(s.size / 1048576)} MB, at most 512).`);
      return readFile(p);
    },
    /** Where the open project is. null: it has no folder, or this is not the one that is open. */
    root: (n: number) => (n === session ? root : null),
    /** To choose from. A project without a folder, or without anything in it, has none. */
    async files(n: number): Promise<{ file: string; size: number }[]> {
      if (n >= TRY_FILES) return [];
      if (n !== HELP_FILES && (n !== session || root === null)) return [];
      const dir = n === HELP_FILES ? help : root!;
      if (!(await lstat(join(dir, 'assets')).catch(() => null))) return [];
      const p = await at(n, 'assets'), all = await readdir(p, { recursive: true, withFileTypes: true });
      return (await Promise.all(all.filter(e => e.isFile() && !isReference(`assets/${join(e.parentPath, e.name).slice(p.length + 1)}`)).slice(0, MOST_LISTED).map(async e => { const f = join(e.parentPath, e.name); return { file: `assets/${f.slice(p.length + 1).replaceAll('\\', '/')}`, size: await stat(f).then(s => s.size, () => 0) }; }))).sort((a, b) => a.file.localeCompare(b.file, undefined, { numeric: true }));
    },
    /** Of all folders below, named from this one. */
    async list(n: number, name: unknown): Promise<string[]> {
      const p = await at(n, name), all = await readdir(p, { recursive: true, withFileTypes: true });
      return all.filter(e => e.isFile()).map(e => join(e.parentPath, e.name).slice(p.length + 1).replaceAll('\\', '/')).sort();
    },
    stop() { session = -1; root = null; look(); clearTimeout(due); },
  };
}
