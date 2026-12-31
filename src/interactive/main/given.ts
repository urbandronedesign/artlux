// Files that the person gives in the chat, by a path that they wrote or a file that they dropped. They stay where they are until a proposal with them is accepted.
// Until then each has a name as if it lay in the project already ("assets/tide.mp4"): the model, the trial and the proposal know only that one. Where it really lies is known here and nowhere else.
import { realpathSync } from 'node:fs';
import { lstat, readFile, readlink, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, parse, posix, resolve, sep, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ContentItem, Done } from '@artlux/ix-contracts';
import { namesFor } from '@artlux/ix-files';
import { probe } from '@artlux/ix-engine';
import type { Given } from '../preload/given.ts';
import { code, namesake, partsOf, safe, Said, within } from './bring.ts';
import type { Bring } from './bring.ts';
import { bringAll, found, kindOf } from './content.ts';
import type { Found } from './content.ts';
import { factsOf, modelOf, skyOf, svgOf, tableOf } from './facts.ts';
import type { Facts } from './facts.ts';
import { why } from './files.ts';
import { soundOf } from './sound-facts.ts';
import { fontOf } from './fonts.ts';
import { bringReferences } from './references.ts';

/** For more than that there is the page Content. */
const MOST = 100, SESSIONS = 8, /** A picture for the eyes of a model is read whole. */ BIG = 100e6;
interface Kept { is: Given; /** On this PC. Of a scene its scene.json. */ from: string; to: string; stamp: string; item: ContentItem; /** Its name since it was copied. */ now: string | null; /** It went with a message. Before that no model knows of it, and nothing plays it. */ sent: boolean; /** Of another project that may come in: nobody gave it in the chat, so it stands in no list. */ came?: true }

/** Null: no whole path of this PC. A name of the network (\\server\…) is never even looked at: Windows would send the login of the person there. */
export function pathIn(text: string, windows = process.platform === 'win32', home = homedir()): { path: string } | { reason: string } {
  let t = text.trim().replace(/^(["'“”«])(.*)["'“”»]$/su, '$2').trim();
  const far = { reason: 'This file is on another machine. Copy it to this PC first, or give it on the page Content.' }, half = { reason: windows ? 'Write the whole path, such as D:\\films\\tide.mp4.' : 'Write the whole path, such as /home/me/films/tide.mp4.' };
  if (!t || t.length > 4000 || /[\0\r\n]/.test(t)) return half;
  if (/^file:/i.test(t)) { try { const u = new URL(t); if (u.host && u.host !== 'localhost' || u.pathname.startsWith('//')) return far; u.host = ''; t = fileURLToPath(u, { windows }); } catch { return half; } }
  if (/^~[\\/]/.test(t)) t = join(home, t.slice(2));
  if (windows ? /^[\\/]{2}/.test(t) : /^\/\//.test(t)) return far;
  if (windows ? !/^[a-z]:[\\/]/i.test(t) : !t.startsWith('/')) return half;
  // Behind a second colon stands a hidden part of a file.
  if (windows && t.indexOf(':', 2) >= 0) return half;
  return { path: windows ? win32.normalize(t) : posix.normalize(t) };
}
const shaped = (f: string) => /^assets\//.test(f) && !/[\\:\0]|(^|\/)\.{0,2}(\/|$)/.test(f);
const mb = (ms: number) => { const s = Math.round(ms / 1000); return s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** Whatever a reader of files has said about it: never the place. */
const hidden = (text: string, from: string) => [from, dirname(from)].reduce((t, p) => t.replaceAll(p, '…').replaceAll(p.replaceAll('\\', '/'), '…'), text);
const FAR = /^(\\\\|\/\/)(?!\?\\[a-z]:)/i;
/** Follows each link on the way, folders too, without opening anything behind it: Windows sends the login of the person to whatever machine a link names. */
async function leadsAway(path: string): Promise<boolean> {
  let at = path;
  for (let n = 0; n < 40; n++) {
    const { root } = parse(at), names = at.slice(root.length).split(/[\\/]/).filter(Boolean);
    let here = root, next: string | null = null;
    for (const [i, name] of names.entries()) {
      here = join(here, name);
      if (!(await lstat(here).catch(() => null))?.isSymbolicLink()) continue;
      const to = await readlink(here); if (FAR.test(to)) return true;
      next = join(resolve(dirname(here), to.replace(/^\\\\\?\\/, '')), ...names.slice(i + 1)); break;
    }
    if (next === null) return false;
    at = next;
  }
  return true;
}
const told = (f: Facts): string => [f.ms !== undefined && mb(f.ms), f.width && f.height && `${f.width} × ${f.height}`, f.inside].filter(Boolean).join(' · ');

export function createGiven(o: { /** The folder of the project of this session; null: it has none, or another one is open. */ root: (session: number) => string | null; free?: Bring['free'] }) {
  const all = new Map<number, Map<string, Kept>>(), lacks = new Map<number, Set<string>>();
  let ids = 0;
  const of = (session: number): Map<string, Kept> => { let m = all.get(session); if (!m) { all.set(session, m = new Map()); while (all.size > SESSIONS) all.delete(all.keys().next().value!); } return m; };
  /** A name that nobody has: no file of the project, and nothing else that was given. */
  async function free(session: number, m: Map<string, Kept>, f: Found): Promise<string> {
    const root = o.root(session), scene = f.kind === 'scene', thing = scene ? dirname(f.from) : f.from, name = safe(basename(thing).normalize('NFC')), end = scene ? '' : extname(name), stem = end ? name.slice(0, -end.length) : name;
    if (root !== null) { const own = within(join(realpathSync(root), 'assets'), realpathSync(thing)); if (own) return `assets/${own.split(sep).join('/')}`; }
    for (let n = 1; ; n++) { const file = `${f.to}/${n === 1 ? stem : `${stem}-${n}`}${end}`; if (![...m.keys()].some(k => k.toLowerCase() === file.toLowerCase()) && !(root !== null && await namesake(join(root, ...file.split('/'))))) return file; }
  }
  const entry = (session: number, file: string): Kept | null => { const m = all.get(session); /* macOS may hold an é in two signs, and a model writes it in one. */ file = file.normalize('NFC'); if (!m || !shaped(file)) return null; return m.get(file) ?? [...m.values()].find(k => k.is.kind === 'scene' && file.startsWith(`${k.is.file}/`)) ?? null; };
  const me = {
    async look(session: number, path: string): Promise<{ ok: true; given: Given[] } | { ok: false; reason: string }> {
      const p = pathIn(String(path));
      if ('reason' in p) return { ok: false, reason: p.reason };
      const name = basename(p.path);
      try {
        if (await leadsAway(p.path)) throw new Said(`"${name}" lies behind a link to another machine. Copy the file to this PC first.`);
        const is = await lstat(p.path).catch(e => { if (['ENOENT', 'ENOTDIR'].includes(code(e) ?? '')) return null; throw e; });
        if (!is) throw new Said(`"${name}" is not there. Is the path right?`);
        const l = await found([p.path], 'assets', () => {}), m = of(session), given: Given[] = [];
        if (!l.all.length) throw new Said(`"${name}" cannot be used: only films, images, SVG drawings, sounds, 3D models, 3D scenes, fonts and tables (.csv), or a folder with some of them.`);
        if (l.all.length + [...m.values()].filter(k => !k.came).length > MOST) throw new Said(`These are ${l.all.length} files, and ${MOST} at most can be given here. Bring them on the page Content.`);
        for (const f of l.all) {
          const s = await stat(f.from), stamp = `${s.size}/${s.mtimeMs}`, had = [...m.values()].find(k => k.from === f.from && k.now === null);
          if (had?.stamp === stamp) { given.push(had.is); continue; }
          const scene = f.kind === 'scene', size = scene ? (await partsOf(dirname(f.from))).reduce((n, x) => n + x.size, 0) : s.size, facts: Facts & { wrong?: string } = scene ? { inside: '3D scene' } : f.kind === 'model' ? await modelOf(f.from) : f.kind === 'drawing' ? await svgOf(f.from) : f.kind === 'font' ? await fontOf(f.from) : f.kind === 'sound' ? await soundOf(f.from) : f.kind === 'sky' ? await skyOf(f.from) : f.kind === 'table' ? await tableOf(f.from) : await factsOf(f.from);
          if (f.kind === 'film' || f.kind === 'image') { const x = probe(f.from); if (typeof x === 'string') facts.wrong = `It ${x}.`; else if ((x.kind === 'image') !== (f.kind === 'image')) facts.wrong = `It is ${x.kind === 'image' ? 'an image' : 'a film'}: its name ends as that of ${f.kind === 'image' ? 'an image' : 'a film'}.`; }
          // Written over since it was given: the same name, as nothing of it was copied yet.
          const file = had?.is.file ?? await free(session, m, f), inside = hidden(told(facts), f.from), wrong = facts.wrong && hidden(facts.wrong, f.from), is: Given = { /* Another content: the window has a small copy of the old one. */ id: `g${++ids}`, file, name: basename(scene ? dirname(f.from) : f.from), kind: f.kind, size, ...(inside && { inside }), ...(wrong && { wrong }) };
          m.set(file, { is, from: f.from, to: f.to, stamp, item: { file, kind: f.kind, size, modified: s.mtimeMs, ...facts, ...(facts.inside && { inside: hidden(facts.inside, f.from) }), ...(wrong && { wrong }) }, now: null, sent: had?.sent ?? false });
          given.push(is);
        }
        return { ok: true, given };
      } catch (e) { return { ok: false, reason: e instanceof Said ? e.message : `"${name}" cannot be read (${code(e) ?? 'unknown'}).` }; }
    },
    /** Those that wait. One that was copied stands on the page Content. */
    list: (session: number): Given[] => [...all.get(session)?.values() ?? []].filter(k => k.now === null && !k.came).map(k => k.is),
    /** The same as the page Content would list them: for the model. */
    items: (session: number): ContentItem[] => [...all.get(session)?.values() ?? []].filter(k => k.now === null && k.sent && !k.came).map(k => k.item),
    /** The picture itself, for the window: it makes the small copy that a model may see. */
    async read(session: number, id: string): Promise<Uint8Array | null> {
      const k = [...all.get(session)?.values() ?? []].find(x => x.is.id === id);
      if (k?.is.kind !== 'image' || k.is.size > BIG) return null;
      try { return await leadsAway(k.from) ? null : await readFile(k.from); } catch { return null; }
    },
    /** The files of another project, by the names that they would have here. They are copied like those of the chat, when the person accepts. */
    async other(session: number, from: string, files: readonly string[]): Promise<{ names: Record<string, string>; missing: string[] }> {
      const root = o.root(session), m = of(session); if (root === null) throw new Said('This project has no folder yet. Save it first.');
      // Waiting ones of the same project are asked again: its files may be others by now.
      for (const [k, x] of m) if (x.came && within(from, x.from) !== null) m.delete(k);
      const r = await namesFor(from, realpathSync(root), files, f => [...m.keys()].some(k => k.toLowerCase() === f.toLowerCase()));
      for (const [file, here] of Object.entries(r.names)) {
        if (await namesake(join(root, ...here.split('/')))) continue;
        const at = join(from, ...file.split('/')), s = await stat(at), scene = s.isDirectory(), kind = scene ? 'scene' : kindOf(file); if (!kind) { r.missing.push(file); continue; }
        const size = scene ? (await partsOf(at)).reduce((n, x) => n + x.size, 0) : s.size;
        m.set(here, { is: { id: `g${++ids}`, file: here, name: basename(file), kind, size }, from: scene ? join(at, 'scene.json') : at, to: dirname(here).replaceAll('\\', '/'), stamp: '', item: { file: here, kind, size, modified: s.mtimeMs }, now: null, sent: true, came: true });
      }
      lacks.set(session, new Set([...lacks.get(session) ?? [], ...r.missing])); return r;
    },
    /** Another project names it, and has it not. */
    lacked: (session: number, file: string): boolean => lacks.get(session)?.has(file) ?? false,
    came: (session: number, file: string): boolean => entry(session, file)?.came === true,
    /** They go with a message now. */
    send(session: number, ids: readonly string[]): void { for (const k of all.get(session)?.values() ?? []) if (ids.includes(k.is.id)) k.sent = true; },
    drop(session: number, id: string): void { const m = all.get(session); for (const [k, x] of m ?? []) if (x.is.id === id) m!.delete(k); },
    /** The name under which it was given; null: this file was not. */
    of: (session: number, file: string): string | null => { const k = entry(session, file); return k?.sent ? k.is.file : null; },
    /** Where it lies. Nothing but what was given, and of a scene what lies in its folder. */
    real(session: number, file: string): string | null {
      const k = entry(session, file);
      if (!k?.sent) return null;
      try {
        if (k.is.kind !== 'scene') return realpathSync(k.from);
        const base = realpathSync(dirname(k.from)), p = realpathSync(join(base, ...file.slice(k.is.file.length).split('/').filter(Boolean)));
        return within(base, p) === null ? null : p;
      } catch { return null; }
    },
    /** Copies them into the project. `names`: what each is called there. What was copied before is not copied again. */
    async bring(session: number, files: readonly string[], signal: AbortSignal, progress: (done: number, total: number, what: string) => void): Promise<Done<{ names: Record<string, string> }>> {
      const root = o.root(session), names: Record<string, string> = {}, todo: Kept[] = [];
      if (root === null) return { ok: false, reason: 'This project has no folder yet. Save it first: the file is copied into its folder.' };
      try {
        for (const f of new Set(files)) {
          const k = entry(session, f);
          if (!k) return { ok: false, reason: `"${basename(f)}" is not given any more. Give it again.` };
          if (k.now !== null && await namesake(join(root, ...k.now.split('/')))) names[k.is.file] = k.now; else if (!todo.includes(k)) todo.push(k);
        }
        const total = todo.reduce((n, k) => n + k.is.size, 0);
        let done = 0;
        for (const k of todo) {
          if (!(await stat(k.from).catch(() => null))) return { ok: false, reason: `"${k.is.name}" is not where it was any more. Give it again.` };
          const r = await bringAll({ root, folder: k.to, paths: [k.from], /* Its own name may be that of another one that was given. */ as: basename(k.is.file), signal, progress: (n, all) => progress(done + (all ? n / all : 1) * k.is.size, total, k.is.name), ...(o.free && { free: o.free }) });
          if (!r.ok) return r;
          names[k.is.file] = k.now = r.files[0]!; done += k.is.size;
        }
        return { ok: true, names };
      } catch (e) { return { ok: false, reason: e instanceof Said ? e.message : `This cannot be copied: ${why(e)}.` }; }
    },
    /** Keeps it in the project as a sketch, and never as content. Gives the name that it has there. */
    async sketch(session: number, id: string, signal: AbortSignal): Promise<Done<{ file: string }>> {
      const root = o.root(session), k = [...all.get(session)?.values() ?? []].find(x => x.is.id === id);
      if (root === null) return { ok: false, reason: 'This project has no folder yet. Save it first: the sketch is kept in it.' };
      if (!k || await leadsAway(k.from)) return { ok: false, reason: 'This sketch is not given any more. Give it again.' };
      const r = await bringReferences({ root, paths: [k.from], signal, progress: () => {}, ...(o.free && { free: o.free }) });
      return r.ok ? { ok: true, file: r.files[0]! } : { ok: false, reason: hidden(r.reason, k.from) || 'Stopped.' };
    },
    forget(session: number): void { all.delete(session); lacks.delete(session); },
  };
  return me;
}
export type GivenDesk = ReturnType<typeof createGiven>;
