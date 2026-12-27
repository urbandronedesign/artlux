// What the link of the table and that of the studio have in common: files for the page, live pictures for it, what its code may say, and code that never ends. The side of the app; no Electron.
import { fitsGiven, lanesIn, partAt } from '@artlux/ix-graph';
import type { LaneIndex } from '@artlux/ix-graph';
import { DRAW, hasItems, LIBRARY, libraryPins, MAX_SIDE, THREE_CODE } from '@artlux/ix-contracts';
import type { GraphNode, Id, PinSpec, Point, Project, RunId, Value, Visit } from '@artlux/ix-contracts';
import { MOST_CLOUDS, MOST_TOLD } from '@artlux/ix-draw/api';
import type { Finger } from '@artlux/ix-draw/api';
import { pinsOf, signOf } from './code.ts';
import type { CodeText } from './code.ts';
import { budget, plain } from './file.ts';
import type { Budget } from './file.ts';
import type { SceneProblem } from './host.ts';
import type { LiveName, LiveSaid } from './pictures.ts';

/** The files are read with `list` and `read`: names from the folder of the project, `assets/…`. What throws is said on the node, in its words. */
export interface LinkFiles { list(folder: string): Promise<string[]>; read(file: string): Promise<Uint8Array | ArrayBuffer> }
export type Asked = { kind: 'read'; file: string; ask: number } | { kind: 'list'; folder: string; ask: number };
export type Answered = { kind: 'file'; ask: number; bytes: ArrayBuffer | null; why?: string } | { kind: 'files'; ask: number; names: string[] | null; why?: string };
export async function answerFile(files: LinkFiles, m: Asked, say: (a: Answered, give?: Transferable[]) => void): Promise<void> {
  const name = m.kind === 'read' ? m.file : m.folder;
  try {
    // `assets` itself: the code of a node may read all of it.
    if (!(/^assets\//.test(name) || m.kind === 'list' && name === 'assets') || /\\|:|(^|\/)\.\.?(\/|$)/.test(name)) throw new Error(`"${name}" is not in the assets of this project.`);
    if (m.kind === 'list') { say({ kind: 'files', ask: m.ask, names: await files.list(name) }); return; }
    const b = await files.read(name), bytes = b instanceof ArrayBuffer ? b : new Uint8Array(b).buffer;
    say({ kind: 'file', ask: m.ask, bytes }, [bytes]);
  } catch (e) { const why = e instanceof Error ? e.message : String(e); say(m.kind === 'list' ? { kind: 'files', ask: m.ask, names: null, why } : { kind: 'file', ask: m.ask, bytes: null, why }); }
}

/** One look at a live source: asking is what keeps it open. `n` goes up with each new picture; without it, each look counts as a new one. */
export interface LiveNow { image: ImageBitmapSource | null; why: string | null; n?: number; /** Only this part of it. */ part?: { x: number; y: number; w: number; h: number } }
export type LiveLook = (from: LiveName['from'], source: string) => LiveNow;
/** The pictures of code that another page draws: the newest one, and a finger on it. `at`: in units, from its middle, y down. */
export interface CodeLook { look(run: RunId, node: Id): LiveNow; tap(run: RunId, node: Id, at: Point, kind: Finger, finger: number): void }
/** So many live pictures reach one page at once. */
export const MOST_LIVE = 16;
/** Sends the page the live pictures it wants, one after the other: the next only when the last one has arrived. */
export function createFeeder(look: LiveLook | undefined, post: (m: LiveSaid, give: Transferable[]) => void) {
  const all = new Map<string, LiveName & { busy: boolean; n: number; why: string | null | undefined }>(), key = (x: LiveName) => `${x.from}/${x.source}`;
  return {
    want(list: unknown) {
      const next = (Array.isArray(list) ? list as LiveName[] : []).filter(x => (x?.from === 'ndi' || x?.from === 'spout' || x?.from === 'camera' || x?.from === 'code') && typeof x.source === 'string').slice(0, MOST_LIVE), keys = new Set(next.map(key));
      for (const k of all.keys()) if (!keys.has(k)) all.delete(k);
      for (const x of next) if (!all.has(key(x))) all.set(key(x), { from: x.from, source: x.source, busy: false, n: NaN, why: undefined });
    },
    got(x: LiveName) { const s = all.get(key(x)); if (s) s.busy = false; },
    /** With each image that is played. */
    step() {
      for (const [k, x] of all) {
        const r = look?.(x.from, x.source) ?? { image: null, why: 'Live pictures do not reach this page.' };
        if (x.busy) continue;
        // It is being made: what is seen stays.
        if (x.from === 'code' && !r.image && r.why === null) continue;
        if (!r.image) { if (x.why !== r.why) { x.why = r.why; post({ kind: 'live', from: x.from, source: x.source, image: null, why: r.why }, []); } continue; }
        if (r.n !== undefined && r.n === x.n) continue;
        x.busy = true; x.why = undefined; x.n = r.n ?? NaN;
        void (r.part ? createImageBitmap(r.image, r.part.x, r.part.y, r.part.w, r.part.h) : createImageBitmap(r.image)).then(image => { if (all.get(k) === x) post({ kind: 'live', from: x.from, source: x.source, image, why: null }, [image]); else image.close(); }, () => { x.busy = false; });
      }
    },
    clear() { all.clear(); },
  };
}

const own = <T>(o: Record<string, T> | undefined, k: string): T | undefined => (o && Object.hasOwn(o, k) ? o[k] : undefined);
/** What a page may say of this node: the outputs and events of own code, and those of things a finger can touch. */
function saysOf(n: GraphNode): { out: PinSpec[]; events: string[] } | null {
  if (n.use === THREE_CODE || n.use === 'artlux/layer@1') return pinsOf(n.set);
  // A menu that keeps the choice by itself: a finger on the page tells it which one.
  if (hasItems(n.use)) return { out: libraryPins(n.use, n.set ?? {})!.out.filter(p => p.name === 'Chosen'), events: [] };
  const d = own(DRAW, n.use);
  return d ? { out: d.out.filter(p => p.kind !== 'event'), events: d.out.filter(p => p.kind === 'event').map(p => p.name) } : null;
}
/** Of an image that was played. `lanes`: the runs of ForEach and Repeat in it, which no visit knows. */
export type Runs = Pick<Visit, 'runs'> & { lanes?: LaneIndex | undefined };
export const runsOf = (out: { visit: Visit; values: object }): Runs => ({ runs: out.visit.runs, lanes: lanesIn(out.values) });
function nodeOf(project: Project, visit: Runs, run: unknown, node: unknown): GraphNode | undefined {
  const part = Number.isInteger(run) ? partAt(visit, visit.lanes, run as number) : undefined;
  if (part === undefined || typeof node !== 'string') return undefined;
  return own((part === 'root' ? project.root : part.startsWith('block:') ? own(project.blocks, part.slice(6))?.graph : own(project.pucks, part.slice(5))?.graph)?.nodes, node);
}
/** An event that this node has. A button on the page of a puck is not one of them. */
export function goodPress(project: Project, visit: Runs, h: { run?: unknown; node?: unknown; pin?: unknown; data?: unknown }, left: Budget = budget()): boolean {
  const n = nodeOf(project, visit, h.run, h.node);
  return !!n && saysOf(n)?.events.includes(h.pin as string) === true && (h.data === undefined || plain(h.data, left));
}
/** Something on the page of a puck that a finger presses, or a button of a block that lies on the table. */
export function goodButton(project: Project, visit: Visit, h: { run?: unknown; node?: unknown; pin?: unknown; data?: unknown }, left: Budget = budget()): boolean {
  const n = nodeOf(project, visit, h.run, h.node);
  // A block inside a puck UI has nothing that lies on the table.
  if (!visit.runs[h.run as number]?.part.startsWith('puck:')) for (let r = n?.use === 'artlux/button@1' ? visit.runs[h.run as number] : undefined, k = 0; ; k++) { if (!r || r.part.startsWith('puck:') || k > 100) return false; if (r.part === 'root' || r.parent === null) break; r = visit.runs[r.parent]; }
  const pins = n && libraryPins(n.use, n.set ?? {});
  return !!pins && LIBRARY[n.use]?.category === 'Interface' && pins.out.some(p => p.name === h.pin && p.kind === 'event') && (h.data === undefined || plain(h.data, left));
}
/**
 * Where the points are that only the page knows, for *WorldToScreen* (ix-draw, to-screen.ts → ix-graph, screen.ts). No pin of anybody, so it is known here by its name, for that one node:
 * for each cloud `[<run>/<node>, moment, x, y, z, speed x, y, z, is it there (0 or 1), …]`. One fault, and nothing of it counts.
 */
const PLACES = '#places', TO_SCREEN = 'artlux/world-to-screen@1', EACH = 7;
const goodPlaces = (v: unknown): boolean => Array.isArray(v) && v.length <= MOST_CLOUDS && v.every((l: unknown) => Array.isArray(l) && l.length >= 2 && l.length <= 2 + MOST_TOLD * EACH && (l.length - 2) % EACH === 0
  && typeof l[0] === 'string' && l[0].length <= 300 && /^\d+\/./.test(l[0])
  // Not larger than a clock: the graph counts on with them, and out of what is almost endless it would make NaN.
  && Array.from(l).every((x: unknown, k) => k === 0 || typeof x === 'number' && Math.abs(x) <= 1e15 && (k < 2 || (k - 1) % EACH !== 0 || x === 0 || x === 1)));
/** Does this node have this output, and is the value one of it? The page runs code of the project and could say anything. What does not fit is left out. */
export function goodGave(project: Project, visit: Runs, h: { run?: unknown; node?: unknown; values?: unknown }, left: Budget = budget()): Record<string, Value> | null {
  const { values } = h, n = nodeOf(project, visit, h.run, h.node), says = n && saysOf(n);
  if (!says || typeof values !== 'object' || !values) return null;
  const out: Record<string, Value> = {};
  for (const p of says.out) { const v = own(values as Record<string, unknown>, p.name); if (v !== undefined && fitsGiven(v, p) && plain(v, left)) out[p.name] = v; }
  if (n.use === TO_SCREEN) { const v = own(values as Record<string, unknown>, PLACES); if (v !== undefined && goodPlaces(v) && plain(v, left)) out[PLACES] = v; }
  return Object.keys(out).length ? out : null;
}

/** What a page says is wrong, cut to what one can read. It runs code of the project and could say anything. */
export function readProblems(x: unknown): SceneProblem[] {
  return (Array.isArray(x) ? x as unknown[] : []).slice(0, 200).flatMap((p): SceneProblem[] => {
    const { level, text, run, node, file, line, part } = (typeof p === 'object' && p !== null ? p : {}) as Record<string, unknown>;
    return typeof text === 'string' ? [{ level: level === 'error' ? 'error' : 'warning', text: text.slice(0, 1000), ...(Number.isInteger(run) && { run: run as number }), ...(typeof node === 'string' && { node }), ...(typeof file === 'string' && { file }), ...(Number.isInteger(line) && { line: line as number }), ...(typeof part === 'string' && { part }) }] : [];
  });
}
export const readNames = (x: unknown): string[] => (Array.isArray(x) ? x as unknown[] : []).slice(0, 1000).filter((n): n is string => typeof n === 'string');
/** So many hands of one image are looked at, and all together so much of what they bring. */
export const HANDS = 1000, HANDS_BUDGET = 300_000;

/** A page that lives for some time before each stop is not found by the search, and never stops often enough in a minute to rest. */
const RARE = 3, RARE_MS = 10 * 60_000;
/** Says it once, calmly, when the page stops again and again in a longer time and nobody knows why. Its text stays the same: a number that counts on would be news at each stop. */
export function createRare(now: () => number, page: string) {
  let stops: number[] = [], on = false;
  const problem: SceneProblem = { level: 'warning', text: `${page} stops now and then: ${RARE} times or more in ${RARE_MS / 60_000} minutes. It is started again each time, and your work is safe. The code that causes it was not found, so all of it runs on. The reason can also be the graphics card or the memory.` };
  /** It is explained, or something else is said now. True: the message has gone. */
  const clear = () => { const was = on; stops = []; on = false; return was; };
  return {
    clear,
    /** `looking`: the search is not over, so it is too early to say that nothing was found. True: the message is new. */
    stopped(looking: boolean): boolean { const t = now(); stops = [...stops.filter(s => t - s < RARE_MS), t]; if (on || looking || stops.length < RARE) return false; return on = true; },
    /** True: so long without a stop that the message has gone. */
    quiet: (): boolean => on && now() - stops.at(-1)! >= RARE_MS && clear(),
    get problems(): SceneProblem[] { return on ? [problem] : []; },
  };
}

const IN_A_ROW_MS = 10 * 60_000;
/** While the app looks for the one: so long a part must run well before it is not that part. The second time it looks longer, for a timer that comes late. */
const WELL_MS = [5000, 25_000], SETTLED_MS = 10_000;
/** What was set aside without proof is tried again after so long, longer each time; dying again so soon, it was that one after all. */
const TRY_MS = [10, 30, 60].map(m => m * 60_000), TRIAL_MS = 60_000, LATE_MS = 5 * 60_000;
const LOOP = 'This code never came to an end, twice in a row, so it does not run any more. Look for a loop that never ends. It is tried again as soon as its text is another one.';
const PERHAPS = 'The page stopped each time while this code ran, so perhaps this code is the reason, and it does not run now. Look for a loop that never ends, also after an "await", for something that loads the page again, and for very large files. It is tried again after some minutes, and as soon as its text is another one.';
/** `aside`: found, and it does not run any more. `looking`: the next page runs a part of the code only. `counts`: one stop more that nobody explains. */
export type Verdict = 'aside' | 'looking' | 'counts';
/** The sign of a scene file: its text is on the disk. */
const signs = (all: ReadonlyMap<string, CodeText | null>): Map<string, string> => new Map([...all].map(([name, c]) => [name, c ? signOf(c) : name]));
/**
 * Which code stopped the page. When it was running, it is known: twice in a row, and it is set aside. When nobody was (a timer, after an `await`), parts of the code
 * run alone, always half of what is left, until one is alone and the page stops twice more. A page can also die for another reason: so what was only found this way is tried again later.
 * `all`: every code by its name; null for a scene file.
 */
export function createSuspects(now: () => number) {
  const aside = new Map<string, { why: string; again: number }>(), tries = new Map<string, number>();
  let trial: { sign: string; at: number } | null = null, deaths = 0, last: { sign: string; at: number } | null = null, dark = -Infinity, hunts = 0, hunt: { part: string[]; next: string[][]; ran: number; since: number } | null = null, blamed: string | null = null;
  const half = (l: string[]): string[][] => [l.slice(0, Math.ceil(l.length / 2)), l.slice(Math.ceil(l.length / 2))].filter(x => x.length);
  const go = (parts: string[][]) => { const [part, ...next] = parts; hunt = part ? { part, next, ran: 0, since: now() } : null; deaths = 0; return hunt !== null; };
  const perhaps = (sign: string, name: string): Verdict => { const k = tries.get(sign) ?? 0; tries.set(sign, k + 1); aside.set(sign, { why: PERHAPS, again: now() + TRY_MS[Math.min(k, TRY_MS.length - 1)]! }); blamed = name; hunt = trial = null; hunts = 0; dark = -Infinity; return 'aside'; };
  return {
    /** The page stopped. `name`: what was running, null when nothing was. `guess`: others may have run in that moment. `silent`: it did not answer any more; else its process has died, and that can have another reason. */
    stopped(name: string | null, guess: boolean, all: ReadonlyMap<string, CodeText | null>, silent = true): Verdict {
      const t = now(), of = signs(all), known = name === null ? undefined : of.get(name);
      if (known !== undefined && !guess) {
        const again = last?.sign === known && t - last.at < IN_A_ROW_MS;
        last = again ? null : { sign: known, at: t };
        if (!again) {
          // While we look, it is a find like the others. To throw the search away here made a page that dies by turns with and without a name begin it again for ever, and nobody was told.
          if (!hunt?.part.includes(name!)) { /* The first of a row, as one without a name is: the next one of those begins to look. */ if (t - dark > IN_A_ROW_MS) hunts = 0; dark = t; return 'counts'; }
          if (hunt.part.length > 1) go([[name!], ...half(hunt.part.filter(n => n !== name))]); else { hunt.ran = 0; hunt.since = t; }
          return ++deaths < 2 ? 'looking' : perhaps(known, name!);
        }
        hunt = null;
        if (!silent) return perhaps(known, name!);
        aside.set(known, { why: LOOP, again: Infinity }); blamed = name;
        return 'aside';
      }
      // Something else has a name here, a shader: it is not for us.
      if (name !== null && known === undefined) return 'counts';
      last = null;
      const tried = trial && t - trial.at < TRIAL_MS ? [...of].find(([, s]) => s === trial!.sign) : undefined;
      trial = null;
      if (tried) return perhaps(tried[1], tried[0]);
      if (hunt) {
        const { part } = hunt;
        if (part.length === 1) {
          const sign = of.get(part[0]!);
          if (sign === undefined) { hunt = null; return 'counts'; }
          // Once can be chance.
          if (++deaths < 2) { hunt.ran = 0; hunt.since = t; return 'looking'; }
          return perhaps(sign, part[0]!);
        }
        go(half(part)); return 'looking';
      }
      if (t - dark > IN_A_ROW_MS) { dark = t; hunts = 0; return 'counts'; }
      dark = t;
      const left = [...of].filter(([, s]) => !aside.has(s)).map(([n]) => n);
      if (hunts >= WELL_MS.length || !go(guess && name !== null ? [[name], ...half(left.filter(n => n !== name))] : half(left))) return 'counts';
      return 'looking';
    },
    /** So long the page has worked; `whole`: all is there. True: that part was not it, load the page again for the next one. */
    well(ms: number, whole: boolean): boolean {
      if (!hunt || !whole && now() - hunt.since < SETTLED_MS) return false;
      hunt.ran += ms;
      if (hunt.ran < WELL_MS[hunts]!) return false;
      // Nobody of them alone: all of it again, and once more later.
      if (!go(hunt.next)) hunts++;
      return true;
    },
    /** What must not run, and why, by the sign. */
    list: (): [string, string][] => [...aside].map(([sign, x]) => [sign, x.why]),
    /** One of them may be tried again now: tell the page. `calm`: nobody would be disturbed. */
    due(calm = true): boolean {
      const t = now();
      if (hunt || trial && t - trial.at < TRIAL_MS) return false;
      for (const [sign, x] of aside) if (t >= x.again && (calm || t - x.again > LATE_MS)) { aside.delete(sign); trial = { sign, at: t }; return true; }
      return false;
    },
    /** Names of what waits meanwhile. */
    held: (all: ReadonlyMap<string, unknown>): string[] => hunt ? [...all.keys()].filter(n => !hunt!.part.includes(n)) : [],
    get looking() { return hunt !== null; },
    /** What was set aside last. */
    get blamed() { return blamed; },
    /** What is not in the project any more may come back later: then it is tried again. True: the text of something was changed while we looked, so the page must be loaded again. */
    keep(all: ReadonlyMap<string, CodeText | null>): boolean { const here = new Set(signs(all).values()); for (const s of aside.keys()) if (!here.has(s)) aside.delete(s); for (const s of tries.keys()) if (!here.has(s)) tries.delete(s); const was = hunt !== null; hunt = null; return was; },
    /** These files were saved. */
    saved(files: readonly string[]) { for (const s of aside.keys()) if (files.some(f => f.startsWith(`${s}/`))) aside.delete(s); },
    clear() { aside.clear(); tries.clear(); last = hunt = blamed = trial = null; dark = -Infinity; hunts = 0; },
  };
}

/** For pictures of a copy: what has a size of its own, so many times larger, or smaller below 1. The same drawing with more or fewer pixels. `most`: its longest side at most: what nobody sees so fine is not drawn so fine. */
export function grownSet(use: string, set: Record<string, Value>, k: number, most = MAX_SIDE): Record<string, Value> {
  if (k === 1 && most >= MAX_SIDE || use === THREE_CODE || set.Width === undefined && !DRAW[use]?.set?.some(p => p.name === 'Width')) return set;
  const { Width: w = 1920, Height: h = 1080 } = set;
  if (typeof w !== 'number' || typeof h !== 'number') return set;
  // Not over the largest side: the wider one alone would be cut there, and the picture would have another shape.
  const side = Math.max(w, h), g = Math.min(k, most / side, Math.max(1, MAX_SIDE / side)); return g === 1 ? set : { ...set, Width: Math.max(1, Math.round(w * g)), Height: Math.max(1, Math.round(h * g)) };
}
/** The size it is drawn in, when it has one of its own. */
export const ownSize = (use: string, set: Record<string, Value>): { width: number; height: number } | null => { const { Width: width = 1920, Height: height = 1080 } = set; return use !== THREE_CODE && (set.Width !== undefined || DRAW[use]?.set?.some(p => p.name === 'Width')) && typeof width === 'number' && typeof height === 'number' ? { width, height } : null; };
/** For measuring where a thing is seen: what it is, without the shadow that hangs on it. */
export const shadeless = (use: string, i: Record<string, Value>): Record<string, Value> => (DRAW[use]?.in?.some(p => p.name === 'Shadow' && p.kind === 'switch') && !use.includes('-light@') ? { ...i, Shadow: false } : i);
