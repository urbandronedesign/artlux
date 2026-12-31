// What the app keeps on this PC, in its own userData: the window, the recent projects, how each was looked at, and what a crash must not lose. Never in a project.
import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { isIPv4 } from 'node:net';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { Rectangle } from 'electron';
import { fold } from './os.ts';
import type { Recent, SoundOut } from '../preload/bridge.ts';
import { soundOut } from './devices.ts';
import { why, writeSafe } from './files.ts';
import type { Files } from './files.ts';
import { isPort } from './lights.ts';
import type { Grant } from './talk.ts';
import type { Team } from './libraries.ts';
import type { HearsPlace } from '../preload/hears.ts';

export interface State { /** Where this PC plays sound, and how loud. */ sound: SoundOut; /** The library of the team: a folder on this PC or on a network. */ team: Team | null; window: (Rectangle & { maximized: boolean }) | null; recent: Recent[]; /** By folder. */ views: Record<string, unknown>; /** Where the screens of each project are on this PC, by folder. Longer than the views: a room is set up once. */ rooms: Record<string, unknown>; /** The calibration files that were chosen before they went into the project (lines.ts). Read, never forgotten: what was not saved may still need them. */ lines: Record<string, unknown>; /** What the person at this PC allowed for the devices of each project, by folder (talk.ts): longer than the views, as the rooms. */ nets: Record<string, unknown>; /** Where the sensor of each project is heard on this PC, by folder (hears.ts): longer than the views, as the rooms. */ sensors: Record<string, HearsPlace>; /** The DMX boxes on USB: the port of each on this PC, by the name that the rooms give it. */ boxes: Record<string, string>; /** The same for the table: the places of the simulated pucks, and which printed ones are used. */ tables: Record<string, unknown>; printed: [number, number] | null; /** The steps of the lessons with a tick. */ lessons: string[] }
const RECENT = 10, ROOMS = 50;
/** Where a sensor is heard when nothing has been chosen: the port that the trackers use, and only this PC. */
export const SENSOR_PORT = 10000;
/** What a file or a window says about a place: what is no good in it is as if it were not said. */
export function sensorPlace(v: unknown): HearsPlace {
  const x = typeof v === 'object' && v !== null ? v as Record<string, unknown> : {}, port = x.port as number;
  return { port: Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : SENSOR_PORT, card: typeof x.card === 'string' && x.card && x.card.length <= 200 ? x.card : null, ...(typeof x.from === 'string' && isIPv4(x.from) && { from: x.from }) };
}
const json = async (path: string): Promise<unknown> => { try { return JSON.parse(await readFile(path, 'utf8')); } catch { return null; } };
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const rect = (v: unknown): Rectangle | null => (isObj(v) && [v.x, v.y, v.width, v.height].every(Number.isFinite) ? v as unknown as Rectangle : null);
const pair = (v: unknown): [number, number] | null => (Array.isArray(v) && v.length === 2 && v.every(n => Number.isInteger(n) && n >= 1 && n <= 10) && v[0] !== v[1] ? v as [number, number] : null);
const words = (v: unknown): string[] => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.length < 200).slice(0, 1000) : []);
/** Windows takes `C:\Show` and `c:\show` for one folder. */
const same = (a: string, b: string) => fold(a) === fold(b);
export const find = (all: Record<string, unknown>, path: string): unknown => { const k = Object.keys(all).findLast(k => same(k, path)); return k === undefined ? undefined : all[k]; };
/** The newest last, and the oldest are forgotten. */
const put = (all: Record<string, unknown>, path: string, v: unknown) => { for (const k of Object.keys(all)) if (same(k, path)) delete all[k]; all[path] = v; for (const k of Object.keys(all).slice(0, -ROOMS)) delete all[k]; };

/** One write after the other, so an old text never lands on a newer one. A full disk must not stop the piece: it is said in the console. */
function queue() {
  let last: Promise<unknown> = Promise.resolve();
  return (f: () => Promise<unknown>): Promise<void> => { const next = last.then(f).then(() => {}, e => console.error('[keep]', e)); last = next; return next; };
}

export async function openState(dir: string) {
  const file = join(dir, 'state.json'), line = queue(), read = await json(file), s = isObj(read) ? read : {}, w = s.window;
  const state: State = {
    sound: soundOut(s.sound), window: rect(w) as State['window'],
    recent: Array.isArray(s.recent) ? s.recent.filter((r): r is Recent => isObj(r) && typeof r.path === 'string' && typeof r.name === 'string' && Number.isFinite(r.at)).slice(0, RECENT) : [],
    views: isObj(s.views) ? s.views : {}, rooms: isObj(s.rooms) ? s.rooms : {}, lines: isObj(s.lines) ? s.lines : {}, nets: isObj(s.nets) ? s.nets : {}, sensors: isObj(s.sensors) ? Object.fromEntries(Object.entries(s.sensors).map(([k, v]) => [k, sensorPlace(v)])) : {}, boxes: isObj(s.boxes) ? Object.fromEntries(Object.entries(s.boxes).filter((x): x is [string, string] => isPort(x[1]))) : {}, tables: isObj(s.tables) ? s.tables : {}, printed: pair(s.printed), lessons: words(s.lessons), team: isObj(s.team) && [s.team.path, s.team.id, s.team.name].every(x => typeof x === 'string') ? s.team as unknown as Team : null,
  };
  let due: ReturnType<typeof setTimeout> | undefined;
  const flush = () => { clearTimeout(due); due = undefined; return line(() => writeSafe(file, JSON.stringify(state, null, 1))); };
  return {
    state, flush,
    /** A splitter that is dragged changes the view 60 times a second. */
    later() { due ??= setTimeout(flush, 800); },
    remember(path: string, name: string) { state.recent = [{ path, name, at: Date.now() }, ...state.recent.filter(r => !same(r.path, path))].slice(0, RECENT); this.trim(); void flush(); },
    view(path: string, view: unknown) { put(state.views, path, view); this.later(); },
    room(path: string, places: unknown) { put(state.rooms, path, places); this.later(); },
    nets(path: string, grant: Grant) { put(state.nets, path, grant); void flush(); },
    sensorAt(path: string | null): HearsPlace { return sensorPlace(path === null ? null : find(state.sensors, path)); },
    /** Somebody has said on this PC where the sensor of this project is heard. */
    sensorChosen(path: string | null) { return path !== null && find(state.sensors, path) !== undefined; },
    sensor(path: string, place: unknown) { put(state.sensors, path, sensorPlace(place)); void flush(); },
    box(name: string, port: string | null) { delete state.boxes[name]; if (port !== null) state.boxes = { ...state.boxes, [name]: port }; void flush(); },
    lines(path: string, lines: unknown) { put(state.lines, path, lines); this.later(); },
    table(path: string | null, table: unknown) { state.printed = pair(isObj(table) && table.printed) ?? state.printed; if (path !== null) put(state.tables, path, table); this.later(); },
    team(t: Team | null) { state.team = t; void flush(); },
    sound(v: unknown) { state.sound = soundOut(v); this.later(); },
    lessons(done: unknown) { state.lessons = words(done); this.later(); },
    forget(path: string | null) { state.recent = path === null ? [] : state.recent.filter(r => !same(r.path, path)); this.trim(); void flush(); },
    trim() { for (const k of Object.keys(state.views)) if (!state.recent.some(r => same(r.path, k))) delete state.views[k]; },
  };
}

/** The widgets that the author kept, for all projects of this PC. Main does not read them: one that this version does not know stays in the file for another one. */
export async function openWidgets(dir: string) {
  const file = join(dir, 'widgets.json'), line = queue(), read = await json(file);
  // Unreadable: it is laid aside, never written over.
  if (!Array.isArray(read)) await rename(file, join(dir, `widgets damaged ${Date.now()}.json`)).catch(() => { /* There is none yet. */ });
  let all: unknown[] = Array.isArray(read) ? read : [];
  return async (keep?: unknown, forget?: unknown): Promise<unknown[]> => {
    if (keep !== undefined) all = [...all, keep];
    if (forget !== undefined) { const i = all.findIndex(k => isDeepStrictEqual(k, forget)); if (i >= 0) all = all.toSpliced(i, 1); }
    if (keep !== undefined || forget !== undefined) await line(() => writeSafe(file, JSON.stringify(all, null, 1)));
    return all;
  };
}

/** Code of an author that cannot run yet: of this PC, in no project. Main does not read it. */
export async function openDrafts(dir: string) {
  const file = join(dir, 'drafts.json'), line = queue();
  let text = await readFile(file, 'utf8').catch(() => ''), due: ReturnType<typeof setTimeout> | undefined;
  const flush = () => { if (!due) return line(async () => {}); clearTimeout(due); due = undefined; return line(() => writeSafe(file, text)); };
  return { get text() { return text; }, flush, put(t: unknown) { if (typeof t !== 'string' || t.length > 4e6) return; text = t; due ??= setTimeout(() => void flush(), 300); } };
}

const DROPPED = 20;
/** What the author did not want to save, once for each project: a wrong click must not cost a day. `null`: a project that never had a folder. */
export function openDropped(userData: string) {
  const dir = join(userData, 'not saved'), at = (p: string | null) => join(dir, `${p === null ? 'new' : createHash('sha256').update(fold(p)).digest('hex').slice(0, 32)}.json`);
  return {
    has: (p: string | null) => existsSync(at(p)),
    async put(p: string | null, files: Files) {
      await mkdir(dir, { recursive: true });
      await writeSafe(at(p), JSON.stringify({ path: p, at: Date.now(), files }));
      // The oldest go. This cannot spoil what was just kept.
      try { const all = await Promise.all((await readdir(dir)).filter(n => n.endsWith('.json')).map(async n => ({ n, t: (await stat(join(dir, n))).mtimeMs }))); for (const { n } of all.sort((a, b) => b.t - a.t).slice(DROPPED)) await rm(join(dir, n), { force: true }); } catch (e) { console.error('[keep]', e); }
    },
    async read(p: string | null): Promise<Files | null> { const v = await json(at(p)); return isObj(v) && isObj(v.files) && Object.values(v.files).every(t => typeof t === 'string') ? v.files as Files : null; },
    async clear(p: string | null) { await rm(at(p), { force: true }).catch(e => console.error('[keep]', e)); },
  };
}

export interface Left { path: string | null; token: string; base: Files | null; document: Files | null; visit: string | null; at: number; /** Unreadable, so nobody knows what was in it: a copy of the files stands in this folder. */ damaged: string | null }
/** The base first: a document must never lie beside the base of another project. */
const ORDER = ['base', 'document', 'visit'] as const;
type Name = (typeof ORDER)[number];

/**
 * The folder `recovery` exists while a project is open. A normal end removes it, so if it is there at the start, there was a crash.
 *   base.json      the folder of the project, and its files as they were on the disk
 *   document.json  the project with its unsaved changes; absent when there are none
 *   visit.json     the visit that was running
 * The first version wrote no token: base.json {path, files}, document.json the files alone, visit.json the visit alone. These are read too.
 * All three name the project (`token`, made when it is opened) and its folder. What does not fit the base is of another project, and is not read.
 *
 * Nobody ever waits for these writes: of each file only the newest text waits, and one that fails is tried again until it works.
 * `trouble`: hears why it does not work, and null when it works again.
 */
export function openRecovery(userData: string, trouble: (why: string | null) => void = () => {}) {
  const dir = join(userData, 'recovery'), at = (n: Name) => join(dir, `${n}.json`), waiting = new Map<Name, string | null>();
  let token = '', path: string | null = null, running: Promise<void> | null = null, again: ReturnType<typeof setTimeout> | undefined, said: string | null = null;
  const tell = (w: string | null) => { if (w !== said) trouble(said = w); };
  const pump = async () => {
    let failed: string | null = null;
    const tried = new Set<Name>();
    for (let n; (n = ORDER.find(x => waiting.has(x) && !tried.has(x)));) {
      const text = waiting.get(n)!;
      waiting.delete(n);
      try { if (text === null) await rm(at(n), { force: true }); else { await mkdir(dir, { recursive: true }); await writeSafe(at(n), text, 2); } } catch (e) {
        failed = why(e);
        if (!waiting.has(n)) waiting.set(n, text);
        // Without its base the rest would belong to the project before.
        if (n === 'base') break;
        tried.add(n);
      }
    }
    tell(failed);
    if (failed !== null) again = setTimeout(go, 1500);
  };
  const go = () => { clearTimeout(again); again = undefined; running ??= pump().finally(() => { running = null; if (waiting.size && !again) go(); }); };
  const want = (n: Name, v: object | null) => { waiting.set(n, v && JSON.stringify({ token, path, ...v })); if (!again) go(); };
  const soon = (p: Promise<unknown> | null, ms: number) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
  const files = (v: unknown): Files | null => (isObj(v) && Object.values(v).every(t => typeof t === 'string') ? v as Files : null);
  return {
    /** Another project: nothing of the one before counts any more. */
    begin(p: string | null, base: Files) { token = randomUUID(); path = p; want('base', { files: base }); want('document', null); want('visit', null); },
    /** The one that was left goes on under its token, so its files stay good. */
    resume(left: Left) { token = left.token; path = left.path; },
    /** Just saved, or read again. */
    saved(p: string | null, base: Files) { path = p; want('base', { files: base }); want('document', null); },
    base(base: Files) { want('base', { files: base }); },
    document(f: Files | null) { want('document', f && { files: f }); },
    visit(text: string) { want('visit', { visit: text }); },
    tell,
    /** At a hasty end: what still waits gets a moment. */
    settle: () => soon((async () => { while (running) await running; })(), 1000),
    /** At a normal end. A file that somebody holds must not hold the author too. */
    async clear() {
      waiting.clear(); clearTimeout(again); again = undefined;
      await soon((async () => { await running; waiting.clear(); clearTimeout(again); again = undefined; await rm(dir, { recursive: true, force: true }); })().catch(e => console.error('[keep]', e)), 1000);
    },
    async read(): Promise<Left | null> {
      const texts = await Promise.all(ORDER.map(n => readFile(at(n), 'utf8').catch(() => null)));
      if (texts.every(t => t === null)) return null;
      const [b, d, v] = texts.map((t, i) => {
        let x: unknown;
        try { x = JSON.parse(t ?? 'null'); } catch { return null; }
        if (!isObj(x) || typeof x.token === 'string') return x as Record<string, unknown> | null;
        // `path` comes from the base: undefined fits none of today.
        return ORDER[i] === 'base' ? { ...x, token: 'old' } : ORDER[i] === 'document' ? { token: 'old', files: x } : { token: 'old', visit: t };
      });
      for (const x of [d, v]) if (x?.token === 'old' && !('path' in x) && b?.token === 'old') x.path = b.path;
      const base = files(b?.files), kept = files(d?.files), of = base ? b! : kept ? d! : b ?? d ?? null, fits = (x: Record<string, unknown> | null | undefined) => !!x && !!of && x.token === of.token && x.path === of.path;
      // A crash just after a save leaves a document that says nothing new.
      const document = kept && fits(d) && !(base && isDeepStrictEqual(kept, base)) ? kept : null, broken = (texts[1] !== null && !kept) || (!base && !document);
      const times = await Promise.all(ORDER.map(n => stat(at(n)).then(s => s.mtimeMs, () => 0))), newest = Math.max(...times);
      const left: Left = { path: typeof of?.path === 'string' ? of.path : null, token: of ? String(of.token) : randomUUID(), base, document, visit: fits(v) && typeof v!.visit === 'string' ? v!.visit : null, at: newest, damaged: null };
      return broken ? { ...left, damaged: await this.keepCopy(newest) } : left;
    },
    /** Named by its time, so a second look at the same crash makes no second copy. */
    async keepCopy(time: number): Promise<string> {
      const to = join(userData, `recovery-damaged-${new Date(time).toISOString().slice(0, 19).replace(/:/g, '-')}`);
      await cp(dir, to, { recursive: true }).catch(e => console.error('[keep]', e));
      return to;
    },
  };
}
