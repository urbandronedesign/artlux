// A film, a picture, a 3D model, a 3D scene or a font from anywhere on this PC, copied into `assets/` of the open project. The original stays as it is, and nothing in the project is ever written over.
import { randomUUID } from 'node:crypto';
import { link, lstat, mkdir, open, readdir, readFile, realpath, rename, rm, stat, statfs } from 'node:fs/promises';
import { basename, dirname, extname, join, sep } from 'node:path';
import { isReference, OFFICE } from '@artlux/ix-contracts';
import { probe } from '@artlux/ix-engine';
import { code, copy, equal, patiently, Said, sizeInWords as mb, Stopped, sweep, within } from '@artlux/ix-files';
import type { Part } from '@artlux/ix-files';
import { readAbout } from '@artlux/ix-scene/file';
import { ENDS } from '../preload/bridge.ts';
import type { Brought, FileKind } from '../preload/bridge.ts';
import { modelOf, skyOf, svgOf, tableOf } from './facts.ts';
import { why } from './files.ts';
import { fontOf, FONTS } from './fonts.ts';
import { soundOf, SOUNDS } from './sound-facts.ts';
export { code, patiently, Said, Stopped, within };

const OFTEN_MS = 100, OLD_MS = 600_000;
/** A scene.json that lies in *Downloads* would take all of it along. */
const MOST_FILES = 2000;
export const there = (p: string) => lstat(p).catch(e => { if (code(e) === 'ENOENT') return null; throw e; });
/** What stands there under this name, large and small letters alike: its own path, or null. Linux would keep `Sea` beside `sea`, and on Windows one of them would then be lost. */
export const namesake = async (p: string): Promise<string | null> => { if (await there(p)) return p; const n = basename(p).toLowerCase(), x = (await readdir(dirname(p)).catch(() => [])).find(f => f.toLowerCase() === n); return x === undefined ? null : join(dirname(p), x); };

/** What a dialog lets one choose. A table may also be a text file, which becomes a .csv in the project. And a file of Excel, for the app says how to save it. */
export const CHOOSE: Record<FileKind, readonly string[]> = { ...ENDS, table: [...ENDS.table, 'txt', ...OFFICE] };
export interface Bring { /** The folder of the project. */ root: string; from: string; /** A calibration file is chosen at its screen (lines.ts), never on the page Content. */ kind: FileKind | 'calibration'; /** The folder it goes into: `assets`, or one below it. Absent: `assets`, for a scene `assets/scenes`, for a font `assets/fonts`. */ to?: string; /** The name it gets there, if that is not its own. */ as?: string; signal: AbortSignal; progress: (done: number, total: number) => void; /** For the tests: how much is free there. */ free?: (dir: string) => Promise<number> }

const freeOn = async (d: string): Promise<number> => { const s = await statfs(d); return s.bavail * s.bsize; };
export async function bringIn({ root, from, kind, to, as, signal, progress, free }: Bring): Promise<Brought> {
  let half: string | null = null;
  const go = () => { if (signal.aborted) throw new Stopped(); };
  try {
    // For a scene its scene.json is chosen: in a dialog for folders nobody sees what is in them.
    const real = await realpath(from), scene = kind === 'scene', thing = scene ? dirname(real) : real, name = safe(as ?? (kind === 'table' ? basename(thing).replace(/\.txt$/i, '.csv') : basename(thing)));
    if (!(await stat(real)).isFile()) throw new Said(`"${basename(real)}" is not a file.`);
    await fits(real, kind);
    const assets = await folder(root, 'assets'), own = within(assets, thing);
    // It is in the project already.
    if (own && isReference(`assets/${own}`) === isReference(to ?? 'assets')) return { ok: true, file: `assets/${own.split(sep).join('/')}` };
    if (scene && within(thing, assets) !== null) throw new Said('This scene.json lies in the folder that holds the whole project. Put it into a folder of its own, with what belongs to it.');
    if (to !== undefined && (!/^assets(\/|$)/.test(to) || /[\\:\0]|(^|\/)\.{0,2}(\/|$)/.test(to))) throw new Said(`"${to}" is not in the assets of this project.`);
    const below = to ?? (scene ? 'assets/scenes' : kind === 'font' ? FONTS : kind === 'sound' ? SOUNDS : 'assets'), home = await folder(root, ...below.split('/'));
    const parts = scene ? await partsOf(thing) : [await part(thing, '')], total = parts.reduce((n, p) => n + p.size, 0);

    const tell = teller(total, progress);
    const end = scene ? '' : extname(name), stem = end ? name.slice(0, -end.length) : name, named = (n: number) => (n === 1 ? name : `${stem}-${n}${end}`);
    let n = 1;
    /** To the next name that is free: null; or to the one that is the same thing already. For Windows `Sea` and `sea` are one, so the disk is asked and not a list. */
    const look = async (): Promise<string | null> => {
      for (; ; n++) {
        go();
        const at = await namesake(join(home, named(n)));
        if (!at) return null;
        if (await same(at, parts, scene, go, tell)) return (await readdir(home)).find(x => x.toLowerCase() === named(n).toLowerCase()) ?? named(n);
      }
    };
    let had = await look();
    if (had !== null) return { ok: true, file: `${below}/${had}` };

    half = halfIn(root);
    await copyTo(half, root, name, parts, scene, go, tell, free);
    // Another program may have taken the name while a large film was copied.
    for (;;) {
      go();
      if (await settle(half, join(home, named(n)), scene)) return { ok: true, file: `${below}/${named(n)}` };
      if ((had = await look()) !== null) return { ok: true, file: `${below}/${had}` };
    }
  } catch (e) {
    if (e instanceof Stopped) return { ok: false, reason: '' };
    return { ok: false, reason: e instanceof Said ? e.message : `"${basename(from)}" cannot be copied: ${why(e)}.` };
  } finally { const h = half; if (h) await patiently(() => rm(h, { recursive: true, force: true })).catch(() => { /* `sweep` takes it another time. */ }); }
}

/** Not at each piece: the window has to draw it. */
export const teller = (total: number, progress: Bring['progress']) => { let last = 0; return (done: number) => { const t = performance.now(); if (done === total || t - last > OFTEN_MS) { last = t; progress(done, total); } }; };
/** In the folder of the project and not in `assets/`: there everybody would see half a film, and *Save As* would copy it. */
export const halfIn = (root: string): string => join(root, `.artlux-bring-${randomUUID()}.tmp`);
/** All of it, or an error; the caller removes `half`. Nobody sees it before `settle`. */
export async function copyTo(half: string, root: string, name: string, parts: Part[], scene: boolean, go: () => void, tell: (done: number) => void, free = freeOn): Promise<void> {
  await sweep(root, OLD_MS);
  const total = parts.reduce((n, p) => n + p.size, 0), room = await free(root).catch(() => Infinity);
  if (room < total + 1e6) throw new Said(`The disk of the project is too full: "${name}" needs ${mb(total)}, and ${room < 1e6 ? 'nothing' : mb(room)} is free.`);
  if (scene) await mkdir(half);
  let done = 0;
  for (const p of parts) {
    const to = p.to ? join(half, ...p.to.split('/')) : half;
    if (p.to.includes('/')) await mkdir(dirname(to), { recursive: true });
    await copy(p, to, go, k => tell(done += k));
  }
}

/** What macOS and Linux allow in a name and Windows does not: a project is carried from one to another. Of a name that is good, the same (`badName` in content.ts). */
export function safe(name: string): string { const n = name.replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '-').replace(/[\s.]+$/, '') || '-'; return /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\.|$)/i.test(n) ? `_${n}` : n; }
/** A folder of the project itself. A link in its place would lead the copy somewhere else. */
export async function folder(root: string, ...way: string[]): Promise<string> {
  let at = await realpath(root);
  for (const w of way) {
    at = join(at, w);
    await mkdir(at).catch(e => { if (code(e) !== 'EEXIST') throw e; });
    if (!(await lstat(at)).isDirectory()) throw new Said(`"${w}" in the folder of the project is not a real folder, so nothing is copied into it.`);
  }
  return at;
}
/** Before anything is copied: what cannot be played is said now, and not on the wall. */
export async function fits(path: string, kind: FileKind | 'calibration'): Promise<void> {
  const file = basename(path);
  if (kind === 'scene') {
    if (file.toLowerCase() !== 'scene.json') throw new Said(`"${file}" is not a 3D scene: choose the scene.json in its folder.`);
    if (!(await there(join(dirname(path), 'scene.js')))?.isFile()) throw new Said('There is no scene.js beside this scene.json, so there is nothing to play.');
    if ((await stat(path)).size > 1e6) throw new Said('This scene.json is too large to be one.');
    const { about, wrong } = readAbout(await readFile(path, 'utf8'));
    if (!about) throw new Said(wrong[0] ?? 'This scene.json cannot be read.');
    return;
  }
  // What is in it was read when it was chosen.
  if (kind === 'calibration') { if (extname(file).toLowerCase() !== '.mpcdi') throw new Said(`"${file}" is not a calibration file: its name ends with .mpcdi.`); return; }
  if (kind === 'table') { const { wrong } = await tableOf(path); if (wrong) throw new Said(wrong); if (CHOOSE.table.includes(extname(file).slice(1).toLowerCase())) return; }
  // The pages know the type by the end of the name.
  if (!ENDS[kind].includes(extname(file).slice(1).toLowerCase())) throw new Said(`"${file}" cannot be used here: the name of ${{ film: 'a film', image: 'an image', drawing: 'an SVG drawing', model: 'a 3D model', font: 'a font', sound: 'a sound', sky: 'a sky', table: 'a table' }[kind]} ends with ${ENDS[kind].map(x => `.${x}`).join(', ')}.`);
  if (kind === 'model') { const { wrong } = await modelOf(path); if (wrong) throw new Said(`"${file}": ${wrong}`); return; }
  if (kind === 'drawing') { const { wrong } = await svgOf(path); if (wrong) throw new Said(`"${file}": ${wrong}`); return; }
  if (kind === 'sky') { const { wrong } = await skyOf(path); if (wrong) throw new Said(`"${file}": ${wrong}`); return; }
  if (kind === 'font') { const { wrong } = await fontOf(path); if (wrong) throw new Said(`"${file}": ${wrong}`); return; }
  if (kind === 'sound') { const { wrong } = await soundOf(path); if (wrong) throw new Said(`"${file}": ${wrong}`); return; }
  const is = probe(path);
  if (typeof is === 'string') throw new Said(`"${file}" ${is}.`);
  if ((is.kind === 'image') !== (kind === 'image')) throw new Said(`"${file}" is ${is.kind === 'image' ? 'an image, not a film' : 'a film, not an image'}.`);
}
export const part = async (from: string, to: string): Promise<Part> => { const s = await stat(from); return { from, to, size: s.size, at: s.mtimeMs }; };
export async function partsOf(dir: string): Promise<Part[]> {
  const all: Part[] = [];
  const walk = async (at: string, to: string): Promise<void> => {
    for (const e of await readdir(at, { withFileTypes: true })) {
      if (e.isSymbolicLink()) throw new Said(`"${e.name}" in the folder of this scene is a link to another place. Put the file itself there first.`);
      if (all.length >= MOST_FILES) throw new Said(`The folder "${basename(dir)}" holds more than ${MOST_FILES} files. Put scene.json and what belongs to it into a folder of its own.`);
      if (e.isDirectory()) await walk(join(at, e.name), `${to}${e.name}/`); else if (e.isFile()) all.push(await part(join(at, e.name), to + e.name));
    }
  };
  await walk(dir, '');
  return all;
}

export async function same(at: string, parts: Part[], scene: boolean, go: () => void, tell: (done: number) => void): Promise<boolean> {
  const is = await lstat(at);
  if (scene ? !is.isDirectory() : !is.isFile()) return false;
  if (scene) { const has = await partsOf(at).catch(() => null), k = (l: Part[]) => l.map(p => `${p.to}\n${p.size}`).sort().join('\n'); if (!has || k(has) !== k(parts)) return false; }
  let done = 0;
  for (const p of parts) if (!(await equal(p.from, p.to ? join(at, ...p.to.split('/')) : at, go, k => tell(done += k)))) return false;
  return true;
}
/** The copy gets its name, unless somebody has it by now: a plain `rename` would write over a file. */
export async function settle(half: string, to: string, scene: boolean): Promise<boolean> {
  if (await namesake(to)) return false;
  if (scene) { try { await patiently(() => rename(half, to)); return true; } catch (e) { if (await there(to)) return false; throw e; } }
  try { await patiently(() => link(half, to)); return true; } catch (e) { if (code(e) === 'EEXIST') return false; }
  // A stick (exFAT) knows no second name of one file: then the name is taken with an empty one of ours, and only that is replaced.
  try { await (await open(to, 'wx')).close(); } catch (e) { if (code(e) === 'EEXIST') return false; throw e; }
  try { await patiently(() => rename(half, to)); return true; } catch (e) { await rm(to, { force: true }).catch(() => {}); throw e; }
}
