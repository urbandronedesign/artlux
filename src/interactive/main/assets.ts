// The files in `assets/` of the open project, for the page of the table and for the pictures on the pages of the pucks. Nothing outside of that folder, whatever is asked.
import { watch } from 'node:fs';
import type { FSWatcher } from 'node:fs';
import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { basename, join, sep } from 'node:path';
import { probe } from '@artlux/ix-engine';
import { HELP_FILES } from '../preload/bridge.ts';

/** A film larger than this belongs on a screen, where the engine plays it from the disk. */
const MOST = 512 * 1024 * 1024, QUIET_MS = 200, MOST_LISTED = 5000;
/** In words for the author: they stand on the node. */
const NOT_SAVED = 'This project has no folder yet: save it, and put the file into its folder "assets".';
const LINKED = 'The folder "assets" of this project is a link to another place. Put the files themselves into the project.';
const inside = (dir: string, p: string) => p === dir || p.startsWith(dir + sep);

/** `help`: the folder with the `assets` of the help patches. They are read like those of a project, and never from one. */
export function createAssets(help: string, changed: (session: number, files: string[]) => void) {
  let session = -1, root: string | null = null, watcher: FSWatcher | null = null, due: ReturnType<typeof setTimeout> | undefined, retry: ReturnType<typeof setTimeout> | undefined;
  const news = new Set<string>();
  /** The real place on the disk: a link inside of the folder must not lead out of it. */
  const at = async (n: number, name: unknown): Promise<string> => {
    const from = n === HELP_FILES ? help : root;
    if ((n !== session && n !== HELP_FILES) || typeof name !== 'string') throw new Error('Another project is open now.');
    if (from === null) throw new Error(NOT_SAVED);
    if (!/^assets(\/|$)/.test(name) || /[\\:\0]|(^|\/)\.\.?(\/|$)/.test(name)) throw new Error(`"${name}" is not in the assets of this project.`);
    // As *Save As* and the list for Claude do: a project is one folder, that can be carried to another PC.
    if ((await lstat(join(from, 'assets')).catch(() => null))?.isSymbolicLink()) throw new Error(LINKED);
    const base = await realpath(join(from, 'assets')).catch(() => null), p = base && await realpath(join(from, ...name.split('/').filter(Boolean))).catch(() => null);
    if (!p) throw new Error(`"${name}" is not in the folder of the project.`);
    if (!inside(base, p)) throw new Error(`"${name}" leads out of the folder of the project.`);
    return p;
  };
  const look = () => {
    clearTimeout(retry); watcher?.close(); watcher = null;
    if (root === null) return;
    const mine = session, dir = root, again = () => { if (mine === session) { watcher?.close(); watcher = null; clearTimeout(retry); retry = setTimeout(look, 2000); } };
    // The project itself and not its `assets`: while a folder is watched, Windows lets nobody rename the one above it.
    try {
      watcher = watch(dir, { recursive: true, persistent: false }, (_e, name) => {
        const file = String(name ?? '').replaceAll('\\', '/');
        if (!file.startsWith('assets/')) return;
        news.add(file);
        // An editor writes a file in several steps.
        clearTimeout(due); due = setTimeout(() => { const all = [...news]; news.clear(); if (mine === session) changed(mine, all); }, QUIET_MS);
      });
      // The folder was removed, or it is a stick that was pulled.
      watcher.on('error', again);
    } catch { again(); }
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
    moved(path: string) { root = path; look(); },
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
      if (n !== HELP_FILES && (n !== session || root === null)) return [];
      const dir = n === HELP_FILES ? help : root!;
      if (!(await lstat(join(dir, 'assets')).catch(() => null))) return [];
      const p = await at(n, 'assets'), all = await readdir(p, { recursive: true, withFileTypes: true });
      return (await Promise.all(all.filter(e => e.isFile()).slice(0, MOST_LISTED).map(async e => { const f = join(e.parentPath, e.name); return { file: `assets/${f.slice(p.length + 1).replaceAll('\\', '/')}`, size: await stat(f).then(s => s.size, () => 0) }; }))).sort((a, b) => a.file.localeCompare(b.file, undefined, { numeric: true }));
    },
    /** Of all folders below, named from this one. */
    async list(n: number, name: unknown): Promise<string[]> {
      const p = await at(n, name), all = await readdir(p, { recursive: true, withFileTypes: true });
      return all.filter(e => e.isFile()).map(e => join(e.parentPath, e.name).slice(p.length + 1).replaceAll('\\', '/')).sort();
    },
    stop() { session = -1; root = null; look(); clearTimeout(due); },
  };
}
