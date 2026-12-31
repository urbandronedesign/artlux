// The change from one project of a show to the next, without a restart (plans/artlux-interactive/show-control.md §5). The windows and the engine stay open.
// The next project gets ready behind the one that plays: its visit stands at its first image, on the second page of the table and the second page of the pictures. Then all goes black, the two change places, and the picture comes when everything in it can be seen.
// What it plays is what is saved, and nothing here writes into a project. It does not touch `projects`: what the author has open keeps its folder, its recovery and its place in the list, and waits.
import { resolve } from 'node:path';
import type { Project } from '@artlux/ix-contracts';
import { openProject } from '@artlux/ix-project';
import { projectFolder } from '@artlux/ix-show/folder';
import type { Who } from '../preload/bridge.ts';
import { SHOW_FILES } from '../preload/stage.ts';
import type { Side, StageNow, StageRun, StageSaid } from '../preload/stage.ts';
import { readFolder, why } from './files.ts';

type Room = Project['room'];
interface Row { row: string; /** Below the folder of the show. */ project: string }
type Read = { ok: true; path: string; project: Project; /** Of all its texts: another one after each save. */ sign: string } | { ok: false; reason: string };
interface One extends StageRun { path: string; sign: string; waits: readonly string[] | null; table_: boolean; since: number; /** Why it cannot play after all: its pages died too often. */ broken?: string }
export interface StageOptions {
  outputs: { swap(n: number, path: string | null, room: Room, first: boolean, name: string): void; fade(to: number, ms: number): Promise<void>; waits(): readonly string[]; dark(on: boolean): void };
  table(): { ahead(side: Side): boolean; clear(side: Side): void; swap(side: Side): void; empty(): void; fade(to: 0 | 1, ms: number): Promise<void>; /** A window with a page for visitors is open. */ readonly stands: boolean } | null;
  assets: { ahead(n: number, dir: string | null): void; opened(n: number, dir: string | null): void };
  /** The hidden page of the pictures of this side goes, and what its scenes and those of the table have kept. */ clean(side: Side): Promise<unknown>;
  /** Whose pictures the outputs show. */ air(who: Who): void;
  known(path: string): unknown;
  /** The mapping of the room of the show, put on that of the project. */ room?(project: Project, path: string): Room;
  tell(now: StageNow | null): void;
  /** Its pages died again and again: the one that plays, or one that got ready. One that a change waits for says it by the change. */ broken(row: string, reason: string): void;
  /** From the project that plays: never from one that only gets ready. */ said(what: Exclude<StageSaid, { is: 'waits' | 'save' | 'rests' }>): void;
}
export const WHOSE: readonly [Who, Who] = ['piece', 'next'];
/** ms: how long a change waits in black for the films and pictures; and before that, while the old one is still seen: so that all of it stays below the minute after which the player gives up. */
const READY = 10_000, ALONE = 40_000, LOOK = 40;
/** So many pages of one project that die in so long (ms), and it is broken. The page of the pictures rests after the same number by itself (ix-scene). */
const OFTEN = 3, SPAN = 300_000, /** After the window has died nothing is prepared for a while: so it shows whose fault it was. */ CALM = 60_000;
const DIES = 'Its page stopped again and again. It is tried again in the next round, or when it is saved.';
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const NOTHING: Room = { format: 1, outputs: {} };

export type Stage = ReturnType<typeof createStage>;
export function createStage(o: StageOptions) {
  let show: string | null = null, plays = false, before = false, numbers = SHOW_FILES, turn = 0, nights = 0, /** The outputs are dark by hand. */ shut = false, changes = false, level: 0 | 1 = 1;
  let air: One | null = null, next: One | null = null, /** Somebody has chosen another one. */ leaves = false, calm = -Infinity, /** Prepares one after the other: the second page is there only once. */ line: Promise<unknown> = Promise.resolve();
  const runs = () => [air, next].filter(x => x !== null).map(({ n, side, row, project, held, visit, table }): StageRun => ({ n, side, row, project, held, visit, table }));
  const now = (): StageNow | null => (plays ? { runs: runs(), air: air?.n ?? null, before } : null);
  const tell = () => o.tell(now());

  /** All of it is looked at, as when it is opened by hand. */
  async function read(dir: string, project: string): Promise<Read> {
    const f = await projectFolder(dir, project);
    if (!f.ok) return f;
    try {
      const files = await readFolder(resolve(f.path)), r = openProject(files);
      return r.ok ? { ok: true, path: resolve(f.path), project: r.project, sign: JSON.stringify(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))) } : { ok: false, reason: `${r.reason}` };
    } catch (e) { return { ok: false, reason: `It cannot be read: ${why(e)}.` }; }
  }
  /** By folder: when a page of it has died, and what was saved when it was found broken. */
  const deaths = new Map<string, number[]>(), found = new Map<string, string>();
  const breaks = (x: One) => {
    deaths.delete(x.path); found.set(x.path, x.sign);
    if (x !== air && changes) { x.broken = DIES; return; }
    if (x !== air) { drop(); tell(); }
    o.broken(x.row, DIES);
  };
  const died = (x: One) => { const t = performance.now(), l = [...(deaths.get(x.path) ?? []).filter(d => t - d < SPAN), t]; deaths.set(x.path, l); if (l.length >= OFTEN) breaks(x); };
  const drop = () => { const x = next; if (!x) return; next = null; o.assets.ahead(x.n, null); o.table()?.clear(x.side); };
  /** Behind the one that plays. What stood there goes first. */
  async function make(w: Row, r: Read & { ok: true }): Promise<One> {
    if (next && next.path === r.path && next.sign === r.sign) { if (next.row !== w.row) { next.row = w.row; tell(); } return next; }
    const side: Side = air ? (air.side ? 0 : 1) : before ? 1 : 0, mine = turn;
    if (next) { drop(); tell(); }
    await o.clean(side);
    const project = o.room ? { ...r.project, room: o.room(r.project, r.path) } : r.project;
    const x: One = { n: numbers++, side, row: w.row, project, held: true, visit: null, table: o.known(r.path), path: r.path, sign: r.sign, waits: null, table_: false, since: performance.now() };
    if (mine !== turn || !plays) return x;
    next = x; o.assets.ahead(x.n, x.path); o.table()?.ahead(side); tell();
    return x;
  }
  const inLine = <T>(f: () => Promise<T>): Promise<T> => { const p = line.then(f, f); line = p.catch(() => {}); return p; };
  const ready = (x: One, room: boolean) => x.waits !== null && x.waits.length === 0 && (!o.table()?.stands || x.table_) && (!room || o.outputs.waits().length === 0);
  const until = async (f: () => boolean, ms: number, mine: number) => { const end = performance.now() + ms; while (!f() && performance.now() < end && mine === turn) await wait(LOOK); };
  /** It is known that nobody will see it. */
  const lostOne = (x: One) => { if (next === x) { drop(); tell(); } };
  const cover = (to: 0 | 1, ms: number) => { level = to; return Promise.all([o.outputs.fade(to, ms), o.table()?.fade(to, ms)]); };

  return {
    now, get plays() { return plays; }, get changes() { return changes; },
    /** The show in this folder plays from now on. What the author had open stays on the screens until the first project comes. */
    begin(dir: string, room: boolean) { show = dir; if (!plays) { plays = true; before = room; level = 1; turn++; deaths.clear(); found.clear(); tell(); } },
    /** Can it play? Only its files are looked at. */
    async check(project: string): Promise<{ reason: string | null; /** Since it was found broken. */ saved?: true }> { if (show === null) return { reason: 'No show is open.' }; const r = await read(show, project); if (!r.ok) return r; const was = found.get(r.path); return { reason: null, ...(was !== undefined && was !== r.sign && { saved: true as const }) }; },
    /** It is probably the next one: it gets ready, and nobody sees it. */
    prepare(w: Row): Promise<void> {
      const dir = show;
      if (dir === null || !plays || changes || performance.now() - calm < CALM) return Promise.resolve();
      return inLine(async () => { if (changes || !plays || dir !== show) return; const r = await read(dir, w.project); if (r.ok && !changes && plays) await make(w, r); });
    },
    /** null: it is there, or something else has begun since. Else why it cannot play: then nothing has changed for the visitors. */
    async go(w: Row, fade: number): Promise<{ done: true; ms: { ready: number; black: number }; /** What had not come after all that time. */ left: string[] } | { done: false; reason: string; /** As `broken`. */ broken?: true; /** `leave` was said in time. */ left?: true } | null> {
      const dir = show, mine = ++turn, f = fade * 1000, began = performance.now(), over = () => mine !== turn;
      if (dir === null || !plays) return null;
      changes = true; leaves = false;
      try {
        const x = await inLine(async () => { if (over()) return null; const r = await read(dir, w.project); return r.ok ? make(w, r) : r; });
        if (over() || x === null) return null;
        if ('reason' in x) return { done: false, reason: x.reason };
        await until(() => ready(x, false) || leaves || !!x.broken, ALONE - 2 * f, mine);
        if (over()) return null;
        if (x.broken) { lostOne(x); return { done: false, reason: x.broken, broken: true }; }
        // It stays where it is, behind: perhaps it is wanted after all.
        if (leaves) return { done: false, reason: '', left: true };
        const got = performance.now() - began;
        if (!ready(x, false)) console.log(`[stage] ${w.project} goes on without ${x.waits === null ? 'an answer of its page' : x.waits.join(', ') || 'the page of the table'}`);
        await cover(0, f);
        if (over()) return null;
        const dark = performance.now(), old = air, first = before;
        // All of this in one go: whoever looks finds either the old one or the new one.
        next = null; air = x; before = false; x.waits = null;
        o.table()?.swap(x.side); o.air(WHOSE[x.side]); o.assets.ahead(x.n, null); o.assets.opened(x.n, x.path); o.outputs.swap(x.n, x.path, x.project.room, first, x.project.name);
        if (old) o.assets.ahead(old.n, null);
        tell();
        await until(() => ready(x, true), READY, mine);
        if (over()) return null;
        const left = ready(x, true) ? [] : [...(x.waits ?? ['its page']), ...o.outputs.waits()];
        x.held = false; tell();
        void cover(1, f);
        return { done: true, ms: { ready: Math.round(got), black: Math.round(performance.now() - dark) }, left };
      } finally { if (!over()) changes = false; }
    },
    /** Somebody has chosen another one. A change that has not begun to be seen ends at once, and the old one plays on. */
    leave() { leaves = true; },
    /** The windows of this project, and nothing in them: when it is not wise to let anything play. Only its room is read. */
    async empty(dir: string, project: string | null): Promise<void> {
      const mine = ++turn, r = project === null ? null : await read(dir, project).catch(() => null);
      if (mine !== turn) return;
      show = dir; plays = true; before = false; air = next = null; level = 0;
      const n = numbers++;
      void o.outputs.fade(0, 0); o.assets.opened(n, r?.ok ? r.path : null); o.outputs.swap(n, r?.ok ? r.path : null, r?.ok ? r.project.room : NOTHING, true, r?.ok ? r.project.name : ''); o.table()?.empty(); tell();
    },
    /** Black on purpose: by an hour, or after the last row. The windows stay. */
    async black(fade: number): Promise<boolean> {
      const mine = ++turn, first = before;
      changes = true;
      try {
        await cover(0, fade * 1000);
        if (mine !== turn) return false;
        air = null; before = false; o.outputs.swap(numbers++, null, NOTHING, first, ''); o.assets.opened(-1, null); o.table()?.empty();
        tell();
        return true;
      } finally { if (mine === turn) changes = false; }
    },
    /** The blackout by hand, over whatever plays, and whatever comes: the screens and the lamps. The table stays on, somebody may be standing at it. */
    async dark(on: boolean, fade: number): Promise<void> {
      const mine = ++nights, f = fade * 1000;
      if (on) {
        // In the middle of a change its own fade must go on: then it is dark at once.
        if (!changes) await o.outputs.fade(0, f);
        // It was taken back meanwhile, or the show is over.
        if (mine !== nights) return;
        o.outputs.dark(shut = true);
        if (!changes) await o.outputs.fade(level, 0);
      } else {
        // Still fading down: back from where it is.
        if (shut) { if (level) void o.outputs.fade(0, 0); o.outputs.dark(shut = false); }
        // In the black of a change the change itself brings the light. Before that the old picture is seen again.
        if (level) await o.outputs.fade(1, f);
      }
    },
    /** The room is black, and nothing of the show runs any more. Whoever asks gives it to the author again. */
    async end(ms: number): Promise<void> {
      if (!plays) return;
      turn++; changes = false;
      if (!before) await cover(0, ms);
      plays = false; const was = before; before = shut = false; nights++; o.outputs.dark(false);
      if (next) o.assets.ahead(next.n, null);
      air = next = null; o.air('piece');
      // What the author had open was never replaced. A first change may have begun to fade it out all the same, and the black of the table stays until another fade.
      const t = o.table(); if (!was) { t?.swap(0); t?.empty(); } else t?.clear(1); void t?.fade(1, 0);
      tell();
    },
    said(n: number, s: StageSaid) {
      const x = air?.n === n ? air : next?.n === n ? next : null;
      if (!x) return;
      if (s.is === 'rests') { if (!x.broken) breaks(x); }
      else if (s.is === 'waits') { if (Array.isArray(s.waits)) { x.waits = s.waits; x.table_ = s.table === true; } }
      else if (x === air && !x.held) { if (s.is === 'save') { if (typeof s.visit === 'string') x.visit = s.visit; } else o.said(s); }
    },
    /** Its window has died: what it said does not count any more, and the visit goes on in the next one. */
    lost() {
      for (const x of [air, next]) if (x) { x.waits = null; x.table_ = false; }
      if (!plays) return;
      calm = performance.now();
      // Both ran in it. The one that got ready is asked to go: if it dies again, it was the other one.
      const x = next ?? air;
      if (next && !changes) { drop(); tell(); }
      if (x) died(x);
    },
    /** A page of the table or of the pictures, of one side, has died. */
    died(side: Side) { const x = plays ? [air, next].find(x => x?.side === side) : null; if (x) died(x); },
    /** For the log, and the tests. */
    waits: () => ({ air: air && { n: air.n, waits: air.waits, table: air.table_, held: air.held }, next: next && { n: next.n, waits: next.waits, table: next.table_ }, room: o.outputs.waits(), level }),
  };
}
