// TAKES: what the sensor said, recorded into the project and played at the desk instead of it. A take is a `.lblob` file of ArtLux Show in `assets/tracking`,
// both ways. Every file of a take is read and written here and nowhere else; a name from the window never leaves that folder. No Electron: a test runs it as it is.
import { randomBytes } from 'node:crypto';
import { lstat, mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { buildDensity, parseTake } from './osc.js';
import type { TakeFrame } from './osc.js';
import type { TakeAct, TakeAnswer, TakeRow, TakeState } from '../preload/hears.ts';

export const MOST_BYTES = 50e6, MOST_MS = 30 * 60_000;
/** Dots of a surface, surfaces, letters of a surface's name, images, takes in the list. */
const MOST = { blobs: 256, surfaces: 16, name: 64, frames: 400_000, listed: 200 };
const END = '.lblob', PART = /^\.take-[0-9a-f]+\.part$/, FLUSH_MS = 1000, WATCH_MS = 200, BINS = 60;

export const NOT_SAVED_TAKE = 'Save the project first.';
const BROKEN = 'This is not a take, or it is damaged.';
const TOO_LARGE = 'This take is larger than 50 MB.';
const BAD_NAME = 'A name has up to 80 letters, and none of \\ / : * ? " < > |';
const LINKED = 'The folder of the takes leads outside the project. Put the files themselves into it.';

/** A file name of Windows, macOS and Linux, and no way to another folder. */
export const takeName = (s: unknown): s is string => typeof s === 'string' && s.length > 0 && s.length <= 80 && /^[^\\/:*?"<>|\x00-\x1f]+$/.test(s) && !/^[. ]|[. ]$/.test(s) && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s);

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e15;
const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
/** A take from a file, which anybody may have written: only what is known is kept, and one wrong number refuses it. `updatedAt` and `heard` come out as ms from the start:
 *  those of our own takes, and for another program's (its clock is unknown) the time of the image they stand in. Null: it cannot be read. */
export function readTake(bytes: Uint8Array): { frames: TakeFrame[]; seconds: number } | null {
  if (bytes.length > MOST_BYTES) return null;
  const take = parseTake(bytes) as { version?: unknown; clock?: unknown; frames: unknown[] } | null;
  if (!take || take.version !== 1 || take.frames.length === 0 || take.frames.length > MOST.frames) return null;
  const own = take.clock === 'take', frames: TakeFrame[] = [];
  let t = 0;
  for (const f of take.frames) {
    if (!obj(f) || !finite(f.t) || f.t < t || f.t > 24 * 3600 || !obj(f.snap) || !Array.isArray(f.snap.surfaces) || f.snap.surfaces.length > MOST.surfaces) return null;
    t = f.t;
    const surfaces: TakeFrame['snap']['surfaces'] = [];
    for (const s of f.snap.surfaces as unknown[]) {
      if (!obj(s) || typeof s.surface !== 'string' || !s.surface || s.surface.length > MOST.name || !finite(s.scaleX) || !finite(s.scaleY) || s.scaleX < 0 || s.scaleY < 0 || s.scaleX > 100 || s.scaleY > 100 || !Array.isArray(s.blobs) || s.blobs.length > MOST.blobs) return null;
      const blobs: TakeFrame['snap']['surfaces'][number]['blobs'] = [];
      for (const b of s.blobs as unknown[]) {
        if (!obj(b) || !finite(b.slot) || !finite(b.id) || !finite(b.tx) || !finite(b.ty)) return null;
        blobs.push({ slot: b.slot, id: b.id, tx: b.tx, ty: b.ty, u: finite(b.u) ? b.u : 0, v: finite(b.v) ? b.v : 0, updatedAt: own && finite(b.updatedAt) ? b.updatedAt : t * 1000 });
      }
      surfaces.push({ surface: s.surface, scaleX: s.scaleX, scaleY: s.scaleY, heard: own && finite(s.heard) ? s.heard : t * 1000, blobs });
    }
    frames.push({ t, snap: { surfaces } });
  }
  return { frames, seconds: t };
}

/** `assets/tracking` of a project. A link in the place of one of the two folders would lead elsewhere. Null: it is not there, and `make` is not asked for. */
async function folder(root: string, make: boolean): Promise<string | null> {
  let dir = root;
  for (const part of ['assets', 'tracking']) {
    dir = join(dir, part);
    let s = await lstat(dir).catch(e => { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e; });
    if (!s) { if (!make) return null; await mkdir(dir, { recursive: true }); s = await lstat(dir); }
    if (!s.isDirectory()) throw new Error(LINKED);
  }
  return dir;
}
const namesIn = async (dir: string) => (await readdir(dir, { withFileTypes: true })).filter(e => e.isFile() && !e.name.startsWith('.') && extname(e.name).toLowerCase() === END && takeName(e.name.slice(0, -END.length))).map(e => e.name.slice(0, -END.length)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
/** `name`, or `name 2`, `name 3`…: nothing is written over. */
const free = (names: string[], name: string) => { const has = new Set(names.map(n => n.toLowerCase())); let is = name; for (let i = 2; has.has(is.toLowerCase()); i++) is = `${name} ${i}`; return is; };
const nextTake = (names: string[]) => `Take ${names.reduce((m, n) => Math.max(m, Number(/^take (\d+)$/i.exec(n)?.[1] ?? 0)), 0) + 1}`;

/** The door for sensors, as far as takes need it (hears.ts). */
export interface TakeEar { play(frames: TakeFrame[] | null): void; seek(seconds: number): void; record(since: number | null): void; /** Who wants the door has changed, or what is said of takes. */ changed(): void }
export interface TakesOptions {
  /** The folder of the project of this visit. Null: it was never saved. */ root: (n: number) => string | null;
  /** The visit of the project that is open. */ current: () => number;
  /** A show has the room: a take never plays then. */ shows: () => boolean;
  /** To the bin of the system. */ trash: (path: string) => Promise<void>;
  /** The file that the author chooses. Null: they give up. */ choose?: () => Promise<string | null>;
  ear: () => TakeEar;
  /** For a test. */ most?: { bytes?: number; ms?: number }; ms?: { watch?: number; flush?: number }; open?: (path: string) => Promise<Pick<FileHandle, 'write' | 'truncate' | 'close'>>;
}

export function createTakes(o: TakesOptions) {
  interface Rec { n: number; root: string; dir: string; part: string; file: Pick<FileHandle, 'write' | 'truncate' | 'close'>; since: number; frames: number; /** Of these, so many are on the disk. */ kept: number; /** Written to the disk, and waiting to be. */ good: number; waiting: string; /** Of each image, for the curve. */ counts: TakeFrame[]; last: TakeFrame | null; heard: boolean; chain: Promise<unknown>; failed: string | null }
  let rec: Rec | null = null, play: { n: number; name: string; length: number; root: string } | null = null, said: string | null = null, watch: ReturnType<typeof setInterval> | undefined, flushes: ReturnType<typeof setInterval> | undefined, shown = -1, starting = false;
  const most = { bytes: o.most?.bytes ?? MOST_BYTES, ms: o.most?.ms ?? MOST_MS };
  /** What is read of each file, until it is another one. */
  const known = new Map<string, { stamp: string; row: TakeRow }>();
  const changed = () => o.ear().changed();

  async function list(root: string | null): Promise<TakeRow[]> {
    const dir = root && await folder(root, false);
    if (!dir) return [];
    const rows: TakeRow[] = [];
    for (const name of (await namesIn(dir)).slice(0, MOST.listed)) {
      const path = join(dir, name + END), s = await stat(path).catch(() => null);
      if (!s) continue;
      const stamp = `${s.size}/${s.mtimeMs}`;
      let is = known.get(path);
      if (is?.stamp !== stamp) {
        const take = s.size <= MOST_BYTES ? readTake(await readFile(path).catch(() => new Uint8Array())) : null;
        known.set(path, is = { stamp, row: take ? { name, seconds: take.seconds, curve: buildDensity(take.frames, BINS) } : { name, seconds: 0, curve: [], wrong: s.size > MOST_BYTES ? TOO_LARGE : BROKEN } });
      }
      rows.push(is.row);
    }
    return rows;
  }

  // ── recording ──
  const write = (r: Rec) => {
    const text = r.waiting, frames = r.frames; r.waiting = '';
    if (!text) return r.chain;
    return (r.chain = r.chain.then(async () => {
      if (r.failed !== null) return;
      const b = Buffer.from(text);
      try { let done = 0; while (done < b.length) done += (await r.file.write(b, done, b.length - done, r.good + done)).bytesWritten; r.good += b.length; r.kept = frames; }
      catch (e) { r.failed = (e as NodeJS.ErrnoException).code === 'ENOSPC' ? 'The disk is full' : `It cannot be written (${(e as NodeJS.ErrnoException).code ?? String(e)})`; void finish(true); }
    }));
  };
  /** `keep`: it becomes a take. Else it is thrown away. */
  /** The last one that was begun: the app waits for it when it ends. */
  let ending: Promise<void> = Promise.resolve();
  function finish(keep: boolean, why = ''): Promise<void> {
    const r = rec; if (!r) return ending;
    return (ending = close(r, keep, why));
  }
  async function close(r: Rec, keep: boolean, why: string): Promise<void> {
    rec = null; o.ear().record(null); clearInterval(flushes);
    // As long as it was recorded, also when nothing has changed for a while.
    const t = Math.min(most.ms, Date.now() - r.since) / 1000;
    if (keep && r.last && t > r.last.t) add(r, { t, snap: r.last.snap });
    await write(r); await r.chain;
    let text: string | null = null;
    try {
      if (keep && r.heard && r.kept) {
        const seconds = r.counts.at(-1)!.t, names = await namesIn(r.dir), name = free(names, nextTake(names));
        const tail = Buffer.from(`],"name":${JSON.stringify(name)},"duration":${seconds},"density":${JSON.stringify(buildDensity(r.counts))}}`);
        // After a write that failed, what is whole stays: the half of an image goes.
        await r.file.truncate(r.good); await r.file.write(tail, 0, tail.length, r.good); await r.file.close();
        await rename(r.part, join(r.dir, name + END));
        text = `${r.failed ?? why ? `${r.failed ?? why}: kept` : 'Kept'} as ${name}.`;
      } else {
        await r.file.close(); await rm(r.part, { force: true });
        if (keep) text = r.failed ? `${r.failed}: no take was kept.` : 'Nothing was heard: no take was kept.';
      }
    } catch (e) {
      console.error('[takes]', e);
      await r.file.close().catch(() => {}); await rm(r.part, { force: true }).catch(() => {});
      text = `${r.failed ?? 'The take cannot be written'}: no take was kept.`;
    }
    said = text; idle(); changed();
  }
  /** An image into the file. */
  function add(r: Rec, f: TakeFrame) {
    const line = `${r.frames ? ',' : ''}${JSON.stringify(f)}`;
    r.waiting += line; r.frames++; r.last = f;
    if (f.snap.surfaces.length) r.heard = true;
    // Only how many are kept, for the curve: half an hour of places would be much memory.
    r.counts.push({ t: f.t, snap: { surfaces: f.snap.surfaces.map(s => ({ ...s, blobs: new Array<never>(s.blobs.length) })) } });
  }
  async function record(n: number): Promise<TakeAnswer> {
    if (rec || starting) return { ok: true };
    const root = o.root(n);
    if (root === null) return { ok: false, reason: NOT_SAVED_TAKE };
    if (play) return { ok: false, reason: 'Stop the take first.' };
    starting = true;
    try {
      const dir = (await folder(root, true))!;
      // What an app that was killed while recording has left: no take, and nobody else's.
      for (const x of await readdir(dir)) if (PART.test(x) && Date.now() - (await stat(join(dir, x))).mtimeMs > 60_000) await rm(join(dir, x), { force: true });
      const part = join(dir, `.take-${randomBytes(8).toString('hex')}.part`), file = await (o.open ?? (p => open(p, 'wx')))(part);
      const head = `{"version":1,"id":${JSON.stringify(`take_${randomBytes(8).toString('hex')}`)},"clock":"take","frames":[`;
      const r: Rec = rec = { n, root, dir, part, file, since: Date.now(), frames: 0, kept: 0, good: 0, waiting: head, counts: [], last: null, heard: false, chain: Promise.resolve(), failed: null };
      said = null; shown = 0;
      flushes = setInterval(() => void write(r), o.ms?.flush ?? FLUSH_MS);
      follow(); o.ear().record(r.since); changed();
      return { ok: true };
    } catch (e) { return { ok: false, reason: e instanceof Error && !('code' in e) ? e.message : `The take cannot be written (${(e as NodeJS.ErrnoException).code}).` }; }
    finally { starting = false; }
  }

  // ── playing ──
  function end() { if (!play) return; play = null; o.ear().play(null); idle(); changed(); }
  async function start(n: number, name: unknown): Promise<TakeAnswer> {
    const root = o.root(n);
    if (root === null) return { ok: false, reason: NOT_SAVED_TAKE };
    if (o.shows()) return { ok: false, reason: 'A show plays: stop it first.' };
    if (rec) return { ok: false, reason: 'Stop recording first.' };
    const path = await at(root, name), s = await stat(path).catch(() => null);
    if (!s) return { ok: false, reason: `There is no take "${String(name)}" any more.` };
    const take = s.size <= MOST_BYTES ? readTake(await readFile(path)) : null;
    if (!take) return { ok: false, reason: s.size > MOST_BYTES ? TOO_LARGE : BROKEN };
    // A show may have begun while the file was read.
    if (o.shows()) return { ok: false, reason: 'A show plays: stop it first.' };
    play = { n, root, name: name as string, length: Math.max(0.5, take.seconds) }; said = null;
    // The door hears of the take before it looks whether its port is free: a take needs none.
    follow(); o.ear().play(take.frames); changed();
    return { ok: true };
  }
  /** While something runs: the second that the page says, the half hour, a show that begins, another project that is opened. */
  function follow() {
    watch ??= setInterval(() => {
      if (play && (o.shows() || o.current() !== play.n || o.root(play.n) !== play.root)) end();
      if (!rec) return;
      const ms = Date.now() - rec.since;
      if (ms >= most.ms) void finish(true, `It stopped at ${Math.round(most.ms / 60_000)} minutes`);
      else if (o.current() !== rec.n || o.root(rec.n) !== rec.root) void finish(true, 'The project changed');
      else if (Math.floor(ms / 1000) !== shown) { shown = Math.floor(ms / 1000); changed(); }
    }, o.ms?.watch ?? WATCH_MS);
  }
  const idle = () => { if (!rec && !play) { clearInterval(watch); watch = undefined; } };

  /** Where a take of this name lies. Throws for a name that could lead elsewhere. */
  async function at(root: string, name: unknown): Promise<string> {
    if (!takeName(name)) throw new Error(BAD_NAME);
    const dir = await folder(root, false);
    if (!dir) throw new Error(`There is no take "${name}" any more.`);
    const path = join(dir, name + END), s = await lstat(path).catch(() => null);
    if (s && !s.isFile()) throw new Error(LINKED);
    return path;
  }
  async function bring(root: string, from: string): Promise<TakeAnswer> {
    if (extname(from).toLowerCase() !== END) return { ok: false, reason: 'A take ends with .lblob.' };
    const s = await stat(from).catch(() => null);
    if (!s?.isFile()) return { ok: false, reason: BROKEN };
    if (s.size > MOST_BYTES) return { ok: false, reason: TOO_LARGE };
    const bytes = await readFile(from);
    if (!readTake(bytes)) return { ok: false, reason: BROKEN };
    const dir = (await folder(root, true))!, wish = basename(from).slice(0, -END.length), name = free(await namesIn(dir), takeName(wish) ? wish : 'Take'), part = join(dir, `.take-${randomBytes(8).toString('hex')}.part`);
    try {
      const file = await open(part, 'wx');
      try { await file.writeFile(bytes); } finally { await file.close(); }
      await rename(part, join(dir, name + END));
    } finally { await rm(part, { force: true }); }
    return { ok: true, name };
  }

  async function act(n: number, a: TakeAct): Promise<TakeAnswer> {
    if (a.do === 'record') return record(n);
    if (a.do === 'keep' || a.do === 'drop') { await finish(a.do === 'keep'); return { ok: true }; }
    if (a.do === 'play') return start(n, a.name);
    if (a.do === 'stop') { end(); return { ok: true }; }
    if (a.do === 'seek') { if (play && finite(a.at)) o.ear().seek(a.at); return { ok: true }; }
    const root = o.root(n);
    if (a.do === 'list') return { ok: true, takes: await list(root) };
    if (root === null) return { ok: false, reason: NOT_SAVED_TAKE };
    if (a.do === 'bring') { const from = a.from ?? await o.choose?.() ?? null; return from === null ? { ok: false, reason: '' } : bring(root, from); }
    if (!('name' in a)) return { ok: false, reason: '' };
    const path = await at(root, a.name);
    if (play?.root === root && play.name === a.name) end();
    if (!('to' in a)) { await o.trash(path); return { ok: true }; }
    if (!takeName(a.to)) return { ok: false, reason: BAD_NAME };
    const to = await at(root, a.to);
    // "demo 2" and "DEMO 2" are one file on Windows and two on Linux: never two, or the project breaks when it moves.
    const same = (x: string) => x.toLowerCase() === a.to.toLowerCase();
    if ((await namesIn(dirname(path))).some(x => x !== a.name && same(x)) || !same(a.name) && await lstat(to).catch(() => null)) return { ok: false, reason: `There is a take "${a.to}" already.` };
    await rename(path, to);
    return { ok: true };
  }
  return {
    /** What the window asks. Never throws: what is wrong is a sentence. */
    act: (n: number, a: TakeAct): Promise<TakeAnswer> => act(n, a).catch(e => ({ ok: false as const, reason: e instanceof Error && !('code' in e) ? e.message : `It does not work (${(e as NodeJS.ErrnoException).code}).` })),
    /** An image from the door's process, while it records. */
    frame(f: TakeFrame) {
      const r = rec; if (!r || f.t * 1000 > most.ms || r.last && f.t < r.last.t) return;
      add(r, f);
      // Also what still waits, with room for the end.
      if (r.good + r.waiting.length >= most.bytes - 4096) void finish(true, `It stopped at ${Math.round(most.bytes / 1e6)} MB`);
      else if (r.waiting.length > 1e6) void write(r);
    },
    told: (): TakeState => ({ rec: rec && { seconds: Math.floor((Date.now() - rec.since) / 1000) }, play: play && { name: play.name, length: play.length }, said }),
    /** The visit for which the door stays open. */ holds: (): number | null => rec?.n ?? play?.n ?? null,
    /** The app ends: what was recorded is kept. */
    async stop(): Promise<void> { end(); await finish(true); clearInterval(watch); clearInterval(flushes); },
  };
}
