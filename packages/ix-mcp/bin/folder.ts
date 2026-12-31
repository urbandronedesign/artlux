// A project folder as a host, before the app is one. Read and written by ix-files, as the app does it; here is only what a program without a window must refuse or say by itself.
import { createHash } from 'node:crypto';
import { existsSync, realpathSync } from 'node:fs';
import { lstat, readdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { FORMAT, libraryPins } from '@artlux/ix-contracts';
import type { Project } from '@artlux/ix-contracts';
import { usesOf } from '@artlux/ix-content/uses';
import { copyFrom, hasFile, listAssets, listReferences, namesFor, newFolder, onlySketches, projectsBeside, readFolder, smallFile, weighFiles, why, writeFolder } from '@artlux/ix-files';
import type { Files } from '@artlux/ix-files';
import { applyEdits, openProject, saveProject, takenIn } from '@artlux/ix-project';
import { addedDead, deadLine } from '../src/dead.ts';
import type { Host, No } from '../src/index.ts';

const TOP = ['project.json', 'channels.json', 'room.json'], PARTS = ['blocks', 'pucks', 'mappings'], MAX_PARTS = 2000;
const empty = (name: string): Project => ({ format: FORMAT, name, root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: FORMAT, outputs: {} } });
const print = (files: Files) => createHash('sha256').update(JSON.stringify(Object.keys(files).sort().map(f => [f, files[f]]))).digest('hex');
const CHANGED: No = { ok: false, changed: true, reason: 'the files were changed since' };

/** An empty piece in a folder that is empty or not there. Sketches may be in it: often they come first. */
export async function newPiece(folder: string, name: string): Promise<void> {
  if (existsSync(folder) && (await readdir(folder)).length && !await onlySketches(folder)) throw new Error('--new needs a folder that is empty or not there, or has only sketches in assets/.references: nothing is ever written over');
  try { await newFolder(folder, saveProject(empty(name)), null); } catch (e) { throw new Error(why(e)); }
}

export function openFolder(folder: string): Host {
  if (!existsSync(folder)) throw new Error('this folder is not there');
  const root = realpathSync(folder);

  /** A link could lead anywhere (`lstat` does not take it for a folder): refused, for reading and for writing. What is too much is refused too, never left out: the author would believe it is not there. */
  async function guard(): Promise<void> {
    const kind = (p: string) => lstat(join(root, p)).catch(() => null);
    for (const f of TOP) { const s = await kind(f); if (s && !s.isFile()) throw new Error(`${f} is a link, or not a file`); }
    for (const d of PARTS) {
      const s = await kind(d);
      if (!s) continue;
      if (!s.isDirectory()) throw new Error(`"${d}" leads outside the project folder, or is not a folder`);
      const all = (await readdir(join(root, d), { withFileTypes: true })).filter(e => e.name.endsWith('.json')), odd = all.find(e => !e.isFile());
      if (odd) throw new Error(`${d}/${odd.name} is a link, or not a file`);
      if (all.length > MAX_PARTS) throw new Error(`there are ${all.length} files in "${d}", and this program reads ${MAX_PARTS} at most. It does not open a piece in part`);
    }
  }
  /** Told once, with the next look at the whole piece. */
  let news: string[] = [], odd = '';
  async function read(): Promise<Files> {
    await guard();
    return readFolder(root, files => { news.push(`A change that was cut off, by a crash for example, has been finished now: ${files.slice(0, 10).join(', ')}${files.length > 10 ? ` and ${files.length - 10} more` : ''}. Nothing is to repair; tell the author.`); }, files => {
      const l = files.join(', '); if (l !== odd) { odd = l; news.push(`Not used, and left as they are, because a name may have only letters, digits, - and _: ${files.slice(0, 10).join(', ')}${files.length > 10 ? ` and ${files.length - 10} more` : ''}. Tell the author.`); }
    });
  }
  /** Which files each project was read from, to know in the moment of writing if it is still that one. */
  const from = new WeakMap<Project, string>();
  let seen: { is: string; project: Project } | null = null;
  function open(files: Files): Project {
    const is = print(files);
    if (seen?.is === is) return seen.project;
    const r = openProject(files);
    if (!r.ok) throw new Error(`the project cannot be opened: ${r.reason}`);
    const { left } = takenIn(files, r.project); if (left.length) news.push(`Not used, and left as they are, because of their names: ${left.slice(0, 10).join(', ')}. Tell the author.`);
    seen = { is, project: r.project };
    from.set(r.project, is);
    return r.project;
  }

  /** `now`: what was read. Whoever changed anything since is not written over: ix-files compares once more, right before the new names. */
  async function write(to: Files, now: Files): Promise<{ ok: true } | No> {
    const base = { ...now };
    try { return (await writeFolder(root, to, base, false)).changed.length ? CHANGED : { ok: true }; } catch (e) {
      // Some files may have their new text already, and `base` knows which: those go back, unless somebody has changed them meanwhile.
      const back = await writeFolder(root, now, base, false).catch(() => null);
      return { ok: false, reason: `${why(e)}${!back || back.changed.length ? '. A PART OF THE CHANGE IS IN THE FILES and could not be taken back: look at the piece again' : ''}` };
    }
  }

  /** Files of other projects that may come in, by the name that they would have here. */
  const could = new Map<string, { from: string; file: string }>();
  async function copied(was: Project, is: Project): Promise<string[]> {
    const had = new Set(usesOf(was).map(u => u.file)), by = new Map<string, Record<string, string>>(), done: string[] = [];
    for (const f of new Set(usesOf(is).map(u => u.file))) { const c = had.has(f) ? undefined : could.get(f); if (c) by.set(c.from, { ...by.get(c.from), [c.file]: f }); }
    try { for (const [from, names] of by) done.push(...await copyFrom(from, root, names)); } catch (e) { await away(done); throw e; }
    return done;
  }
  const away = async (files: string[]) => { for (const f of files) await rm(join(root, ...f.split('/')), { recursive: true, force: true }).catch(() => {}); };
  /** `is`: all files after this step. `from`: what the changed ones were before, to the byte. Null: not there. */
  const steps: { id: string; is: string; from: Record<string, string | null> }[] = [];
  let count = 0;
  const safely = async <T>(f: () => Promise<T | No>): Promise<T | No> => { try { return await f(); } catch (e) { return { ok: false, reason: why(e) }; } };
  return {
    // Read again each time: the author may have the same files in an editor, or pull them with git.
    async project() { try { return open(await read()); } catch (e) { throw new Error(why(e)); } },
    apply: (edits, _why, on) => safely(async () => {
      const files = await read();
      if (from.get(on) !== print(files)) return CHANGED;
      const r = applyEdits(on, edits, libraryPins);
      if (!r.ok) return { ok: false, reason: r.reason };
      // The tools never send one; a script of somebody's own does: a part whose wire starts at an output that is not there was saved once, and nobody heard of it.
      const dead = addedDead(on, r.project); if (dead.length) return { ok: false, reason: `${dead.length} wires would lead to a pin that is not there: ${dead.slice(0, 5).map(d => deadLine(r.project, d)).join('; ')}` };
      // Compared as this app writes them, so a file somebody formatted by hand is left alone until it really changes.
      const a = saveProject(on), b = saveProject(r.project), to = { ...files }, was: Record<string, string | null> = {};
      for (const f of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[f] !== b[f]) { was[f] = files[f] ?? null; if (b[f] === undefined) delete to[f]; else to[f] = b[f]; }
      const again = openProject(b);
      if (!again.ok) return { ok: false, reason: again.reason };
      const news = await copied(on, r.project), w = await write(to, files).catch(async e => { await away(news); throw e; });
      if (!w.ok) { await away(news); return w; }
      const id = `s${++count}`;
      steps.push({ id, is: print(to), from: was });
      if (steps.length > 100) steps.shift();
      return { ok: true, id };
    }),
    undo: id => safely(async () => {
      const last = steps.at(-1), files = await read();
      if (!last || last.id !== id) return { ok: false, reason: 'this is not the newest step' };
      if (print(files) !== last.is) return CHANGED;
      const to = { ...files };
      for (const [f, text] of Object.entries(last.from)) if (text === null) delete to[f]; else to[f] = text;
      const w = await write(to, files);
      if (w.ok) steps.pop();
      return w;
    }),
    others: () => projectsBeside(root),
    other: name => safely(async () => {
      if (!(await projectsBeside(root)).includes(name)) return { ok: false, reason: `there is no project "${name}" beside this one` };
      const at = join(dirname(root), name), r = openProject(await readFolder(at)); if (!r.ok) return { ok: false, reason: `"${name}" cannot be opened: ${r.reason}` };
      const { names, missing } = await namesFor(at, root, usesOf(r.project).map(u => u.file)); for (const [file, here] of Object.entries(names)) could.set(here, { from: at, file });
      return { ok: true, project: r.project, names, missing };
    }),
    assets: () => listAssets(root),
    references: () => listReferences(root),
    has: file => hasFile(root, file),
    bytes: (file, most) => smallFile(root, file, most),
    weigh: files => weighFiles(root, files),
    notices() { const n = news; news = []; return n; },
  };
}
