// A film, a picture, a 3D model, a 3D scene or a font from anywhere on this PC, copied into `assets/` of the open project. The original stays as it is, and nothing in the project is ever written over.
import { randomUUID } from 'node:crypto';
import { link, lstat, mkdir, open, readdir, readFile, realpath, rename, rm, stat, statfs } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, sep } from 'node:path';
import { isReference } from '@artlux/ix-contracts';
import { probe } from '@artlux/ix-engine';
import { readAbout } from '@artlux/ix-scene/file';
import { ENDS } from '../preload/bridge.ts';
import type { Brought, FileKind } from '../preload/bridge.ts';
import { modelOf, skyOf, svgOf } from './facts.ts';
import { why } from './files.ts';
import { fontOf, FONTS } from './fonts.ts';
import { soundOf, SOUNDS } from './sound-facts.ts';

const PIECE = 1 << 20, OFTEN_MS = 100, OLD_MS = 600_000;
/** A scene.json that lies in *Downloads* would take all of it along. */
const MOST_FILES = 2000;
/** In the folder of the project and not in `assets/`: there everybody would see half a film, and *Save As* would copy it. */
const HALF = /^\.artlux-bring-[0-9a-f-]{36}\.tmp$/;
/** The author gave up, or the project went away under it. */
export class Stopped extends Error {}
/** Whole sentences for the author. */
export class Said extends Error {}
export const code = (e: unknown) => (e as NodeJS.ErrnoException)?.code, there = (p: string) => lstat(p).catch(e => { if (code(e) === 'ENOENT') return null; throw e; });
/** What stands there under this name, large and small letters alike: its own path, or null. Linux would keep `Sea` beside `sea`, and on Windows one of them would then be lost. */
export const namesake = async (p: string): Promise<string | null> => { if (await there(p)) return p; const n = basename(p).toLowerCase(), x = (await readdir(dirname(p)).catch(() => [])).find(f => f.toLowerCase() === n); return x === undefined ? null : join(dirname(p), x); };
const mb = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);
/** An antivirus looks at each new file for a moment. */
export async function patiently<T>(f: () => Promise<T>): Promise<T> { for (let n = 0; ; n++) try { return await f(); } catch (e) { if (n >= 6 || !['EPERM', 'EBUSY', 'EACCES'].includes(code(e) ?? '')) throw e; await new Promise(r => setTimeout(r, 40 * 2 ** n)); } }
/** The way from a folder to something in it, '' for itself; null: it is not in it. */
export const within = (dir: string, p: string) => { const r = relative(dir, p); return r === '..' || r.startsWith(`..${sep}`) || isAbsolute(r) ? null : r; };

/** One file of what is brought: where it is, and its place in the copy ('' : the thing itself). */
export interface Part { from: string; to: string; size: number; at: number }
export interface Bring { /** The folder of the project. */ root: string; from: string; /** A calibration file is chosen at its screen (lines.ts), never on the page Content. */ kind: FileKind | 'calibration'; /** The folder it goes into: `assets`, or one below it. Absent: `assets`, for a scene `assets/scenes`, for a font `assets/fonts`. */ to?: string; /** The name it gets there, if that is not its own. */ as?: string; signal: AbortSignal; progress: (done: number, total: number) => void; /** For the tests: how much is free there. */ free?: (dir: string) => Promise<number> }

const freeOn = async (d: string): Promise<number> => { const s = await statfs(d); return s.bavail * s.bsize; };
export async function bringIn({ root, from, kind, to, as, signal, progress, free }: Bring): Promise<Brought> {
  let half: string | null = null;
  const go = () => { if (signal.aborted) throw new Stopped(); };
  try {
    // For a scene its scene.json is chosen: in a dialog for folders nobody sees what is in them.
    const real = await realpath(from), scene = kind === 'scene', thing = scene ? dirname(real) : real, name = safe(as ?? basename(thing));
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
export const halfIn = (root: string): string => join(root, `.artlux-bring-${randomUUID()}.tmp`);
/** All of it, or an error; the caller removes `half`. Nobody sees it before `settle`. */
export async function copyTo(half: string, root: string, name: string, parts: Part[], scene: boolean, go: () => void, tell: (done: number) => void, free = freeOn): Promise<void> {
  await sweep(root);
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

/** What macOS and Linux allow in a name and a project does not. */
const safe = (n: string) => n.replace(/[\\:\0]/g, '-');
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
  // The pages know the type by the end of the name.
  if (!ENDS[kind].includes(extname(file).slice(1).toLowerCase())) throw new Said(`"${file}" cannot be used here: the name of ${{ film: 'a film', image: 'an image', drawing: 'an SVG drawing', model: 'a 3D model', font: 'a font', sound: 'a sound', sky: 'a sky' }[kind]} ends with ${ENDS[kind].map(x => `.${x}`).join(', ')}.`);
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
  for (const p of parts) if (!(await equal(p, p.to ? join(at, ...p.to.split('/')) : at, go, k => tell(done += k)))) return false;
  return true;
}
async function equal(p: Part, other: string, go: () => void, read: (n: number) => void): Promise<boolean> {
  if ((await stat(other)).size !== p.size) return false;
  const a = await open(p.from, 'r');
  try {
    const b = await open(other, 'r');
    try {
      const x = Buffer.allocUnsafe(PIECE), y = Buffer.allocUnsafe(PIECE);
      for (let at = 0; at < p.size;) { go(); const n = (await a.read(x, 0, PIECE, at)).bytesRead, m = (await b.read(y, 0, PIECE, at)).bytesRead; if (!n || m !== n || x.compare(y, 0, n, 0, n) !== 0) return false; at += n; read(n); }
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
/** The copy gets its name, unless somebody has it by now: a plain `rename` would write over a file. */
export async function settle(half: string, to: string, scene: boolean): Promise<boolean> {
  if (await namesake(to)) return false;
  if (scene) { try { await patiently(() => rename(half, to)); return true; } catch (e) { if (await there(to)) return false; throw e; } }
  try { await patiently(() => link(half, to)); return true; } catch (e) { if (code(e) === 'EEXIST') return false; }
  // A stick (exFAT) knows no second name of one file: then the name is taken with an empty one of ours, and only that is replaced.
  try { await (await open(to, 'wx')).close(); } catch (e) { if (code(e) === 'EEXIST') return false; throw e; }
  try { await patiently(() => rename(half, to)); return true; } catch (e) { await rm(to, { force: true }).catch(() => {}); throw e; }
}
/** Of an app that ended in the middle. One that is still written is younger. */
async function sweep(root: string): Promise<void> {
  for (const n of await readdir(root).catch(() => [] as string[])) if (HALF.test(n)) { const s = await stat(join(root, n)).catch(() => null); if (s && Date.now() - s.mtimeMs > OLD_MS) await rm(join(root, n), { recursive: true, force: true }).catch(() => {}); }
}
