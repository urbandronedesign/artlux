// The Content page, on the disk: the folder `assets` of the open project IS the library. Plain functions on the folder of the project: no window here, and the recycle bin is given by the app.
// Nothing here writes a document. Who calls `move` changes the names in it (`renameContent` of ix-content).
import { createHash } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import { originOf } from '@artlux/ix-content/fit';
import type { ContentItem, ContentKind, Done } from '@artlux/ix-contracts';
import { probe } from '@artlux/ix-engine';
import { readAbout } from '@artlux/ix-scene/file';
import { isReference, OFFICE } from '@artlux/ix-contracts';
import { ENDS } from '../preload/bridge.ts';
import { bringIn, code, copyTo, fits, folder as realFolder, halfIn, namesake, part, partsOf, patiently, safe, Said, same, settle, Stopped, teller, there, within } from './bring.ts';
import type { Bring } from './bring.ts';
import { factsOf, modelOf, skyOf, svgOf, tableOf } from './facts.ts';
import type { Facts } from './facts.ts';
import { hasFile, why } from './files.ts';
import { fontOf, FONTS } from './fonts.ts';
import { soundOf, SOUNDS } from './sound-facts.ts';
import { soundIn } from './film-sound.ts';
import type { FilmSoundInfo } from '@artlux/ix-contracts';

/** What this system calls it. */
const BIN = process.platform === 'win32' ? 'recycle bin' : process.platform === 'darwin' ? 'Trash' : 'trash';
/** To it (`shell.trashItem`). The tests give another one. */
export type Trash = (path: string) => Promise<void>;
/** What only the pages of the pucks can show. */
const PAGES = ['gif', 'avif'], MOST = 20_000, DEEPEST = 24, /** A small project is there at once, whole. */ SOON_MS = 200;
const byName = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }).compare;
const says = (e: unknown, what: string): { ok: false; reason: string } => ({ ok: false, reason: e instanceof Stopped ? '' : e instanceof Said ? e.message : `${what}: ${why(e)}.` });
export const kindOf = (name: string): ContentKind | null => { const end = extname(name).slice(1).toLowerCase(); return ENDS.film.includes(end) ? 'film' : ENDS.image.includes(end) || PAGES.includes(end) ? 'image' : ENDS.drawing.includes(end) ? 'drawing' : ENDS.model.includes(end) ? 'model' : ENDS.font.includes(end) ? 'font' : ENDS.sound.includes(end) ? 'sound' : ENDS.sky.includes(end) ? 'sky' : /* Of Excel: it stands in the list, and says how to save it. */ ENDS.table.includes(end) || OFFICE.includes(end) ? 'table' : null; };
const below = (base: string, p: string) => { const w = within(base, p); return w ? `assets/${w.split(sep).join('/')}` : 'assets'; };

// ── names ───────────────────────────────────────────────────────────
/** Why Windows, or a stick, would not take this name; null: it is good. For every PC the same: a project is carried from one to another. */
export function badName(name: string): string | null {
  if (!name.trim() || name === '.' || name === '..') return 'A name is needed.';
  const sign = /[<>:"/\\|?*]/.exec(name)?.[0];
  if (sign) return `A name cannot have the sign ${sign}`;
  if (/[\u0000-\u001f\u007f]/.test(name)) return 'This name has a sign that nobody can see.';
  if (/^\s|[\s.]$/.test(name)) return 'A name cannot begin with a space, nor end with a space or a dot.';
  if (/^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\.|$)/i.test(name)) return `Windows keeps the name "${name.split('.')[0]}" for itself.`;
  return name.length > 120 ? 'This name is too long.' : null;
}
const shaped = (file: unknown): file is string => typeof file === 'string' && /^assets(\/|$)/.test(file) && !/[\\:\0]|(^|\/)\.{0,2}(\/|$)/.test(file);
/** On Linux a project from a Windows PC may write a name with other letters, large or small, than the disk has. */
async function alike(base: string, parts: string[]): Promise<string | null> { let at: string | null = base; for (const x of parts) if (!(at = await namesake(join(at, x)))) return null; return realpath(at).catch(() => null); }
/** The real place of something in `assets`, with the letters as they are on the disk. A link never leads out of it. */
export async function pathOf(root: string, file: unknown): Promise<string> {
  if (!shaped(file)) throw new Said(`"${String(file)}" is not in the assets of this project.`);
  if ((await lstat(join(root, 'assets')).catch(() => null))?.isSymbolicLink()) throw new Said('The folder "assets" of this project is a link to another place. Put the files themselves into the project.');
  const base = await realpath(join(root, 'assets')).catch(() => null), p = base && (await realpath(join(root, ...file.split('/'))).catch(() => null) ?? await alike(base, file.split('/').slice(1)));
  if (!base || !p) throw new Said(`"${basename(file)}" is not there any more.`);
  if (within(base, p) === null) throw new Said(`"${basename(file)}" leads out of the folder of the project.`);
  return p;
}
/** Of something that may be moved or removed: not `assets` itself, and no link on the way. */
async function ownPath(root: string, file: unknown): Promise<{ base: string; path: string }> {
  const path = await pathOf(root, file), base = await realpath(join(root, 'assets'));
  if (path === base) throw new Said('The folder "assets" itself stays where it is.');
  // As it was written, letter by letter but for large and small: a link would show another place here, and that place belongs to something else.
  if (relative(base, path).split(sep).join('/').toLowerCase() !== (file as string).slice('assets/'.length).toLowerCase()) throw new Said(`"${basename(file as string)}" is a link to another place.`);
  return { base, path };
}

// ── the list ────────────────────────────────────────────────────────
type Known = Facts & { wrong?: string; sound?: FilmSoundInfo | null };
const known = new Map<string, { stamp: string; facts: Known }>();
const waiting = new Map<string, { stamp: string; kind: ContentKind }>(), wants = new Set<() => void>();
let reading: Promise<void> | null = null;
const stampOf = (s: { size: number; modified: number }) => `${s.size}/${s.modified}`;
/** One after the other: the piece plays from the same disk. */
const readFacts = async () => {
  let told = performance.now();
  const tell = () => { told = performance.now(); for (const f of [...wants]) f(); };
  for (;;) {
    const next = waiting.entries().next().value;
    if (!next) break;
    const [path, { stamp, kind }] = next, page = PAGES.includes(extname(path).slice(1).toLowerCase());
    // A reader that throws must not end the reading: it is shared, and every later list would be refused. Of this file nothing is known.
    try {
      const facts: Facts & { wrong?: string } = kind === 'model' ? await modelOf(path) : kind === 'drawing' ? await svgOf(path) : kind === 'font' ? await fontOf(path) : kind === 'sound' ? await soundOf(path) : kind === 'sky' ? await skyOf(path) : kind === 'table' ? await tableOf(path) : await factsOf(path), is = page || kind === 'drawing' || kind === 'model' || kind === 'font' || kind === 'sound' || kind === 'sky' || kind === 'table' ? null : probe(path), wrong = page ? 'Only for the page of a puck: a screen cannot show it.' : typeof is === 'string' ? `It ${is}.` : is && (is.kind === 'image') !== (kind === 'image') ? `It is ${is.kind === 'image' ? 'an image' : 'a film'}: its name ends as that of ${kind === 'image' ? 'an image' : 'a film'}.` : undefined;
      known.set(path, { stamp, facts: { ...facts, ...(wrong && { wrong }), ...(kind === 'film' && !wrong && { sound: await soundIn(path) }) } });
    } catch (e) { console.error(`[content] ${basename(path)}:`, e); known.set(path, { stamp, facts: {} }); }
    if (waiting.get(path)?.stamp === stamp) waiting.delete(path);
    // `probe` does not let go of the thread.
    await new Promise(r => setImmediate(r));
    if (performance.now() - told > 700) tell();
  }
  reading = null;
  tell(); wants.clear();
};
/**
 * Everything in `assets`, and its folders. What stands inside the files comes at once when it is known or quickly read; otherwise `later` is called when there is more, and the list is asked for again.
 * Without `later` it waits for all of it.
 */
export async function listContent(root: string, later?: () => void): Promise<{ items: ContentItem[]; folders: string[] }> {
  if (!(await there(join(root, 'assets')))) return { items: [], folders: [] };
  const base = await pathOf(root, 'assets'), items: ContentItem[] = [], paths: string[] = [], folders: string[] = [], jobs: (() => Promise<void>)[] = [];
  const size = async (p: string) => { const s = await stat(p); return { size: s.size, modified: s.mtimeMs }; };
  /** All that belongs to a scene, as one thing. */
  const scene = async (dir: string) => {
    let bytes = 0, modified = 0, n = 0;
    const all = await readdir(dir, { recursive: true, withFileTypes: true });
    for (const e of all) if (e.isFile()) { const s = await size(join(e.parentPath, e.name)).catch(() => null); if (s) { n++; bytes += s.size; modified = Math.max(modified, s.modified); } }
    const about = await readFile(join(dir, 'scene.json'), 'utf8').then(readAbout, () => null), wrong = !(await there(join(dir, 'scene.js')))?.isFile() ? 'There is no scene.js in it, so there is nothing to play.' : about?.about ? undefined : about?.wrong[0] ?? 'Its scene.json cannot be read.';
    items.push({ file: below(base, dir), kind: 'scene', size: bytes, modified, inside: `3D scene, ${n} ${n === 1 ? 'file' : 'files'}`, ...(wrong && { wrong }) });
  };
  const walk = async (dir: string, deep: number): Promise<void> => {
    // A folder that goes away while one looks is no fault of the list.
    const all = await readdir(dir, { withFileTypes: true }).catch(() => []);
    // One that holds only calibration files, or takes of the sensor, would stand here empty, and look as if nobody needs it.
    if (dir !== base) { if (all.some(e => e.isFile() && e.name.toLowerCase() === 'scene.json')) { jobs.push(() => scene(dir)); return; } if (!all.length || !all.every(e => e.isFile() && /\.(mpcdi|lblob|part)$/i.test(e.name))) folders.push(below(base, dir)); }
    for (const e of all) {
      if (e.name.startsWith('.')) continue;
      if (e.isDirectory()) { if (deep < DEEPEST) await walk(join(dir, e.name), deep + 1); continue; }
      const kind = e.isFile() ? kindOf(e.name) : null, p = join(dir, e.name);
      if (kind && jobs.length < MOST) jobs.push(async () => { const s = await size(p).catch(() => null); if (s) { items.push({ file: below(base, p), kind, ...s }); paths.push(p); } });
    }
  };
  await walk(base, 0);
  let at = 0;
  await Promise.all(Array.from({ length: 16 }, async () => { while (at < jobs.length) await jobs[at++]!(); }));
  // Those of a project that was closed, or that are gone.
  for (const p of [...waiting.keys()]) if (within(base, p) === null) waiting.delete(p);
  if (known.size > 2 * MOST) known.clear();
  const files = items.filter(i => i.kind !== 'scene').sort((a, b) => byName(a.file, b.file));
  for (const i of files) { const p = join(base, ...i.file.split('/').slice(1)), stamp = stampOf(i); if (known.get(p)?.stamp !== stamp) waiting.set(p, { stamp, kind: i.kind }); }
  if (waiting.size) {
    const all = (reading ??= readFacts());
    if (!later) await all; else {
      let slow: ReturnType<typeof setTimeout> | undefined;
      const late = await Promise.race([all.then(() => false), new Promise<boolean>(r => { slow = setTimeout(r, SOON_MS, true); })]);
      clearTimeout(slow);
      if (late && waiting.size) wants.add(later);
    }
  }
  for (const i of files) { const k = known.get(join(base, ...i.file.split('/').slice(1))); if (k?.stamp === stampOf(i)) Object.assign(i, k.facts); }
  return { items: items.sort((a, b) => byName(a.file, b.file)), folders: folders.sort(byName) };
}

// ── folders and names ───────────────────────────────────────────────
export async function makeFolder(root: string, folder: string): Promise<Done> {
  const name = basename(folder);
  try {
    if (!shaped(folder) || folder === 'assets') throw new Said(`"${folder}" is not in the assets of this project.`);
    const bad = badName(name);
    if (bad) throw new Said(bad);
    // The first folder of a project that has no file yet.
    if (dirname(folder).replaceAll('\\', '/') === 'assets') await realFolder(root, 'assets');
    const home = await pathOf(root, folder.slice(0, folder.lastIndexOf('/')));
    if (await namesake(join(home, name))) throw new Said(`"${name}" is there already.`);
    try { await mkdir(join(home, name)); } catch (e) { if (code(e) === 'EEXIST') throw new Said(`"${name}" is there already.`); throw e; }
    return { ok: true };
  } catch (e) { return says(e, `The folder "${name}" cannot be made`); }
}
/** `from`, `to`: as they were and as they are on the disk, for the document. For a folder they are the beginning of all that lies in it. */
export async function move(root: string, from: string, to: string): Promise<Done<{ from: string; to: string }>> {
  const name = basename(to);
  try {
    if (!shaped(to) || to === 'assets') throw new Said(`"${to}" is not in the assets of this project.`);
    const { base, path } = await ownPath(root, from), is = await lstat(path), dir = is.isDirectory(), bad = badName(name);
    if (bad) throw new Said(bad);
    // By its ending the pages and the engine know what a file is.
    if (!dir && extname(name).toLowerCase() !== extname(path).toLowerCase()) throw new Said(`The end of the name stays ${extname(path)}`);
    const home = await pathOf(root, to.slice(0, to.lastIndexOf('/'))), at = join(home, name), was = below(base, path);
    if (!(await stat(home)).isDirectory()) throw new Said(`"${basename(home)}" is not a folder.`);
    if (at === path) return { ok: true, from: was, to: was };
    if (dir && within(path, home) !== null) throw new Said('A folder cannot go into itself.');
    if (await there(join(home, 'scene.json'))) throw new Said(`"${basename(home)}" is a 3D scene: only its own files stand in it.`);
    const like = await namesake(at), taken = like && await there(like);
    // `sea` that becomes `Sea`: the new name is there already, and it is the same thing.
    if (taken && !(taken.ino === is.ino && taken.dev === is.dev && at.toLowerCase() === path.toLowerCase())) throw new Said(`"${name}" is there already.`);
    if (taken || dir) await patiently(() => rename(path, at)); else {
      if (!(await settle(path, at, false))) throw new Said(`"${name}" is there already.`);
      // `settle` may have given it a second name, so that nothing can be written over: then the first one goes.
      if (await there(path)) try { await patiently(() => rm(path)); } catch (e) { await rm(at, { force: true }).catch(() => {}); throw e; }
    }
    return { ok: true, from: was, to: below(base, await realpath(at)) };
  } catch (e) { return says(e, `"${basename(from)}" cannot get this name`); }
}
/** The old one goes to the recycle bin and the new one takes its name, so no document changes. Only when it ends otherwise (`.mov` for `.mp4`) another name comes back, and `renameContent` puts it everywhere. */
export async function replace({ root, file, from, trash, signal, progress, free }: { root: string; file: string; from: string; trash: Trash } & Pick<Bring, 'signal' | 'progress' | 'free'>): Promise<Done<{ file: string }>> {
  let half: string | null = null;
  const go = () => { if (signal.aborted) throw new Stopped(); };
  try {
    const { base, path } = await ownPath(root, file), scene = (await lstat(path)).isDirectory(), kind: ContentKind | null = scene ? 'scene' : kindOf(path), was = below(base, path);
    if (!kind || (scene && !(await there(join(path, 'scene.json'))))) throw new Said(`"${basename(path)}" is a folder. Choose the file itself.`);
    let real = await realpath(from);
    if (scene && (await stat(real)).isDirectory()) real = join(real, 'scene.json');
    if (!(await stat(real)).isFile()) throw new Said(`"${basename(real)}" is not a file.`);
    await fits(real, kind);
    const thing = scene ? dirname(real) : real;
    if (thing === path) return { ok: true, file: was };
    if (scene && within(thing, base) !== null) throw new Said('This scene.json lies in the folder that holds the whole project. Put it into a folder of its own, with what belongs to it.');
    const parts = scene ? await partsOf(thing) : [await part(thing, '')], tell = teller(parts.reduce((n, p) => n + p.size, 0), progress);
    if (await same(path, parts, scene, go, tell)) return { ok: true, file: was };
    half = halfIn(root);
    await copyTo(half, root, basename(path), parts, scene, go, tell, free);
    go();
    const old = extname(path), end = extname(real), home = dirname(path), stem = scene ? basename(path) : basename(path, old);
    const bin = async () => { try { await trash(path); } catch (e) { throw new Said(`"${basename(path)}" cannot go to the ${BIN}: ${why(e)}. Nothing was changed.`); } if (await there(path)) throw new Said(`"${basename(path)}" is held by another program. Nothing was changed.`); };
    if (scene || end.toLowerCase() === old.toLowerCase()) {
      await bin();
      if (await settle(half, path, scene)) return { ok: true, file: was };
      throw new Said(`Another program has just taken the name "${basename(path)}". The old one is in the ${BIN}.`);
    }
    // First the new one, so there is no moment without any.
    for (let n = 1; ; n++) {
      const at = join(home, `${stem}${n === 1 ? '' : `-${n}`}${end.toLowerCase()}`);
      if (!(await settle(half, at, false))) continue;
      try { await bin(); } catch (e) { await rm(at, { force: true }).catch(() => {}); throw e; }
      return { ok: true, file: below(base, at) };
    }
  } catch (e) { return says(e, `"${basename(file)}" cannot be replaced`); } finally { const h = half; if (h) await patiently(() => rm(h, { recursive: true, force: true })).catch(() => {}); }
}
/** Files, scenes, or whole folders. What could not go is said; what went is in the recycle bin all the same. */
export async function remove(root: string, files: readonly string[], trash: Trash): Promise<Done> {
  const left: string[] = [];
  let reason = '';
  for (const f of files) {
    try { const { path } = await ownPath(root, f); await trash(path); if (await there(path)) throw new Said('another program holds it'); } catch (e) { left.push(basename(f)); reason ||= e instanceof Said ? e.message.replace(/\.$/, '') : why(e); }
  }
  return left.length ? { ok: false, reason: `Not removed: ${left.slice(0, 3).join(', ')}${left.length > 3 ? ` and ${left.length - 3} more` : ''} (${reason}).` } : { ok: true };
}

// ── bringing ────────────────────────────────────────────────────────
export interface Found { from: string; kind: ContentKind; to: string }
/** Files and folders as they were dropped. A folder comes with the folders in it; one with a scene.json is one scene. */
export async function found(paths: readonly string[], folder: string, go: () => void): Promise<{ all: Found[]; no: string[] }> {
  const all: Found[] = [], no: string[] = [];
  const look = async (p: string, to: string, deep: number): Promise<void> => {
    go();
    if (all.length >= MOST || deep > DEEPEST) throw new Said('This folder holds too much. Bring a part of it.');
    const name = basename(p), is = await lstat(p).catch(() => null), s = is?.isSymbolicLink() && deep === 0 ? await stat(p).catch(() => null) : is;
    if (s?.isDirectory()) {
      if (await there(join(p, 'scene.json'))) { all.push({ from: join(p, 'scene.json'), kind: 'scene', to }); return; }
      for (const e of (await readdir(p)).sort(byName)) if (!e.startsWith('.')) await look(join(p, e), `${to}/${safe(name)}`, deep + 1);
      return;
    }
    if (name.toLowerCase() === 'scene.json') { all.push({ from: p, kind: 'scene', to }); return; }
    const kind = s?.isFile() ? kindOf(name) : null;
    // `bringIn` takes only what a screen or a node can show.
    if (kind && !PAGES.includes(extname(name).slice(1).toLowerCase())) all.push({ from: p, kind, to: to !== 'assets' ? to : kind === 'font' ? FONTS : kind === 'sound' ? SOUNDS : to }); else no.push(name);
  };
  for (const p of paths) await look(p, folder, 0);
  return { all, no };
}
/** `said`: what was not taken, and why, when the rest was. */
export async function bringAll({ root, folder, paths, as, signal, progress, free }: { root: string; folder: string; paths: readonly string[]; /** Of a single file: another name than its own. */ as?: string; signal: AbortSignal; progress(done: number, total: number, what: string): void; free?: Bring['free'] }): Promise<Done<{ files: string[]; said?: string }>> {
  const files: string[] = [], bad: string[] = [], go = () => { if (signal.aborted) throw new Stopped(); };
  try {
    if (!shaped(folder)) throw new Said(`"${folder}" is not in the assets of this project.`);
    await realFolder(root, ...folder.split('/'));
    const { all, no } = await found(paths, folder, go), sizes = await Promise.all(all.map(f => (f.kind === 'scene' ? partsOf(dirname(f.from)).then(l => l.reduce((n, p) => n + p.size, 0), () => 0) : stat(f.from).then(s => s.size, () => 0)))), total = sizes.reduce((a, b) => a + b, 0);
    const base = await pathOf(root, 'assets'), has = (await listFiles(base)).map(f => ({ ...f, name: basename(f.path).toLowerCase() }));
    let done = 0;
    for (const [i, f] of all.entries()) {
      go();
      const name = basename(f.kind === 'scene' ? dirname(f.from) : f.from);
      progress(done, total, name);
      // The same content is taken once, wherever it lies and whatever its name is by now.
      let twin: string | null = null;
      if (f.kind !== 'scene' && within(base, f.from) === null) for (const h of has.filter(h => h.size === sizes[i] && sizes[i]! > 0 && extname(h.path).toLowerCase() === extname(f.from).toLowerCase())) if (await same(h.path, [await part(f.from, '')], false, go, () => {}).catch(e => { if (e instanceof Stopped) throw e; return false; })) { twin = below(base, h.path); break; }
      const r = twin ? { ok: true as const, file: twin } : await bringIn({ root, from: f.from, kind: f.kind, to: f.to, ...(as && { as }), signal, progress: (n, all) => progress(done + (all ? n / all : 1) * sizes[i]!, total, name), ...(free && { free }) });
      if (r.ok) { if (!files.includes(r.file)) files.push(r.file); if (!twin && f.kind !== 'scene') has.push({ path: join(base, ...r.file.split('/').slice(1)), size: sizes[i]!, name: '' }); } else if (!r.reason) throw new Stopped(); else bad.push(r.reason);
      done += sizes[i]!;
    }
    progress(total, total, '');
    if (no.length) bad.push(`${no.slice(0, 3).map(n => `"${n}"`).join(', ')}${no.length > 3 ? ` and ${no.length - 3} more` : ''} cannot be used: only films (${ENDS.film.map(e => `.${e}`).join(', ')}), images (${ENDS.image.map(e => `.${e}`).join(', ')}), drawings (.svg), 3D models (${ENDS.model.map(e => `.${e}`).join(', ')}), fonts (${ENDS.font.map(e => `.${e}`).join(', ')}), sounds (${ENDS.sound.map(e => `.${e}`).join(', ')}), skies (.hdr), tables (.csv) and 3D scenes.`);
    const said = bad.length > 3 ? [...bad.slice(0, 3), `And ${bad.length - 3} more.`].join(' ') : bad.join(' ');
    return files.length ? { ok: true, files, ...(said && { said }) } : { ok: false, reason: said || 'There is no film, image, sound, 3D model, 3D scene, font or table in it.' };
  } catch (e) { return says(e, 'This cannot be brought'); }
}
/** What the window has made smaller goes the way of every other file: checked, written in one go, and never over another one. */
export async function bringLight(o: { root: string; to: string; bytes: Uint8Array; signal: AbortSignal; progress(done: number, total: number, what: string): void; free?: Bring['free'] }): Promise<Done<{ files: string[] }>> {
  const from = originOf(o.to); if (!from || !shaped(o.to) || !(o.bytes instanceof Uint8Array) || !await hasFile(o.root, from.file)) return { ok: false, reason: `"${basename(String(o.to))}" is no light one of a file in this project.` };
  const tmp = await mkdtemp(join(tmpdir(), 'artlux-fit-')), at = join(tmp, basename(o.to));
  try { await writeFile(at, o.bytes); return await bringAll({ root: o.root, folder: o.to.slice(0, o.to.lastIndexOf('/')), paths: [at], signal: o.signal, progress: o.progress, ...(o.free && { free: o.free }) }); } catch (e) { return says(e, 'The light one cannot be written'); } finally { await rm(tmp, { recursive: true, force: true }).catch(() => {}); }
}
/** The files that stand on their own, always in the same order. What lies in a scene belongs to it and goes with it, so nothing else may use it. */
async function listFiles(base: string): Promise<{ path: string; size: number }[]> {
  // A sketch is no content: who brings the same picture for the piece gets one of its own.
  const every = (await readdir(base, { recursive: true, withFileTypes: true })).filter(e => e.isFile() && !isReference(below(base, join(e.parentPath, e.name)))), scenes = every.filter(e => e.name.toLowerCase() === 'scene.json' && e.parentPath !== base).map(e => e.parentPath + sep);
  const all = every.filter(e => kindOf(e.name) && !scenes.some(s => (e.parentPath + sep).startsWith(s))).slice(0, MOST), out: { path: string; size: number }[] = [];
  let at = 0;
  await Promise.all(Array.from({ length: 16 }, async () => { while (at < all.length) { const e = all[at++]!, path = join(e.parentPath, e.name), s = await stat(path).catch(() => null); if (s) out.push({ path, size: s.size }); } }));
  return out.sort((a, b) => byName(a.path, b.path));
}

// ── small pictures ──────────────────────────────────────────────────
// Derived, so the folder may be deleted at any time. It lies in the project: copied to another PC with it, nothing has to be made again. *Save As* leaves it behind.
const CACHE = ['.artlux-cache', 'pictures'], MOST_BYTES = 1 << 20;
const stampFile = (file: string, stamp: string) => `${createHash('sha1').update(`${file.toLowerCase()}|${stamp}`).digest('hex')}.webp`;
async function cacheIn(root: string): Promise<string | null> { let at = await realpath(root); for (const c of CACHE) { at = join(at, c); if (!(await there(at))?.isDirectory()) return null; } return at; }
/** `stamp`: which version of the file it is. Given back to `keepPicture`, so a picture that was made of the version before is not kept. */
export async function keptPicture(root: string, file: string): Promise<{ picture: Uint8Array | null; stamp: string }> {
  const s = await stat(await pathOf(root, file)), stamp = stampOf({ size: s.size, modified: s.mtimeMs }), at = await cacheIn(root);
  return { stamp, picture: at ? await readFile(join(at, stampFile(file, stamp))).catch(() => null) : null };
}
export async function keepPicture(root: string, file: string, stamp: string, webp: Uint8Array): Promise<void> {
  const b = Buffer.from(webp.buffer, webp.byteOffset, webp.byteLength);
  if (b.length > MOST_BYTES || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return;
  if ((await keptPicture(root, file)).stamp !== stamp) return;
  const dir = await realFolder(root, ...CACHE), to = join(dir, stampFile(file, stamp)), half = `${to}.tmp`;
  await writeFile(half, b);
  await rename(half, to).catch(() => rm(half, { force: true }));
}
/** Those of files that are gone or have changed. Once, after a list. */
export async function tidyPictures(root: string, items: readonly ContentItem[]): Promise<void> {
  const dir = await cacheIn(root);
  if (!dir) return;
  const good = new Set(items.map(i => stampFile(i.file, stampOf(i))));
  for (const n of await readdir(dir)) if (/^[0-9a-f]{40}\.webp(\.tmp)?$/.test(n) && !good.has(n)) await rm(join(dir, n), { force: true }).catch(() => {});
}
