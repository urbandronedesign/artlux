// The time of each node, as it is shown while a wire is pointed at (ix-graph probe.ts measures). Pure.
import { lanesIn } from '@artlux/ix-graph';
import type { Collector, Timed } from '@artlux/ix-graph';
import { LIBRARY } from '@artlux/ix-contracts';
import type { Graph, Id, Project, RunId, Visit } from '@artlux/ix-contracts';
import { graphAt, NOTE, own, runOf } from './model.ts';

export type Times = NonNullable<ReturnType<Collector['read']>>;
/** The wire that asks: under the pointer, or tapped. */
export interface Asked { path: string; id: string }

/** Which nodes of a graph show their time: all of them. Only here is it decided: for the two ends of the wire, or all that is wired before and after it (`flowOf`), narrow this list. */
export function labelled(graph: Graph, _asked: Asked): Id[] {
  return Object.entries(graph.nodes).filter(([, n]) => n.use !== 'in' && n.use !== 'out' && n.use !== NOTE).map(([id]) => id);
}

/** One status, no colour scale: a node that takes so long is what one looks for (node-design.md §5). */
export const SLOW_MS = 2;
/** Nothing finer is shown: the clock of the window goes in steps of 0.1 ms. */
const LEAST_MS = 0.1;
/** Their work is done elsewhere (the engine, the browser's decoders, the sound thread, the main process): only their logic is timed. */
const ELSEWHERE = new Set(['Video', 'Picture', 'Sound', 'Outputs', 'IO']);

const sums = new WeakMap<Times, { run: Map<number, number>; lane: Map<string, number> }>(), kids = new WeakMap<Visit, { on: Map<string, RunId[]>; of: Map<RunId, RunId[]> }>();
const add = <K>(m: Map<K, number>, k: K, v: number) => m.set(k, (m.get(k) ?? 0) + v);
function summed(times: Times) {
  let s = sums.get(times);
  if (!s) {
    sums.set(times, s = { run: new Map(), lane: new Map() });
    for (const [k, x] of times) { add(s.run, parseInt(k, 10), x.ms); const cut = k.indexOf('>'); if (cut > 0) add(s.lane, k.slice(0, cut), x.ms); }
  }
  return s;
}
/** The runs below: those that stand on a node, or that the Automata on it plays (`on`, by `<run>/<node>`), and all of one run (`of`). A played one counts for the node of its block and for the Automata. */
function below(v: Visit) {
  let all = kids.get(v);
  if (!all) {
    kids.set(v, all = { on: new Map(), of: new Map() });
    const { on, of } = all, put = <K>(m: Map<K, RunId[]>, k: K, id: RunId) => { const l = m.get(k); if (l) l.push(id); else m.set(k, [id]); };
    for (const r of Object.values(v.runs)) {
      const node = r.parent === null || r.node === null ? undefined : `${r.parent}/${r.node}`, by = r.by?.split('/').slice(0, 2);
      if (node !== undefined) { put(on, node, r.id); put(of, r.parent!, r.id); }
      if (by && `${by[0]}/${by[1]}` !== node) { put(on, `${by[0]}/${by[1]}`, r.id); if (Number(by[0]) !== r.parent) put(of, Number(by[0]), r.id); }
    }
  }
  return all;
}
/** All that a run took, with the runs in it. */
function whole(times: Times, v: Visit, run: RunId, seen: Set<RunId>): number {
  if (seen.has(run)) return 0;
  seen.add(run);
  let ms = summed(times).run.get(run) ?? 0;
  for (const id of below(v).of.get(run) ?? []) ms += whole(times, v, id, seen);
  return ms;
}

/** Of one image that was measured. */
export interface Measured { times: Times; visit: Visit; values: Record<string, unknown>; gpu?: Cards | null; scripts?: ReadonlyMap<string, number> | null }
export type Cards = { card: boolean; nodes: ReadonlyMap<string, number | null> };
/** Of a node that draws: what one drawing takes the graphics card; or it was not drawn again, or the card cannot say. */
export type Gpu = number | 'still' | 'none';
export type Shown = Timed & { gpu?: Gpu; /** Its code on the table. */ script?: number };

/** What the pages say, one for each that draws: a node drawn in two of them takes the card both times. */
export function cardsOf(pages: ({ card: boolean; nodes: readonly (readonly [string, number | null])[] } | undefined)[]): Cards | null {
  let card = false, any = false;
  const nodes = new Map<string, number | null>();
  for (const p of pages) if (p) { any = true; card ||= p.card; for (const [k, ms] of p.nodes) { const was = nodes.get(k); nodes.set(k, ms === null ? was ?? null : (was ?? 0) + ms); } }
  return any ? { card, nodes } : null;
}
const perRun = new WeakMap<object, Map<number, unknown[]>>();
/** What a page says of a node and of all in it, by `<run>/<node>`. */
function under<T>(f: Measured, all: ReadonlyMap<string, T>, run: RunId, node: Id): T[] {
  let by = perRun.get(all) as Map<number, T[]> | undefined;
  if (!by) { perRun.set(all, by = new Map()); for (const [k, v] of all) { const r = parseInt(k, 10), l = by.get(r); if (l) l.push(v); else by.set(r, [v]); } }
  const own = all.get(`${run}/${node}`), out: T[] = own === undefined ? [] : [own];
  const inside = below(f.visit), seen = new Set<RunId>(), todo = [...inside.on.get(`${run}/${node}`) ?? []];
  while (todo.length) { const r = todo.pop()!; if (seen.has(r)) continue; seen.add(r); out.push(...by.get(r) ?? []); todo.push(...inside.of.get(r) ?? []); }
  return out;
}
const total = (l: readonly (number | null)[]): number | null => l.reduce<number | null>((sum, v) => (v === null ? sum : (sum ?? 0) + v), null);
/** Undefined: nothing of it draws. */
function gpuOf(f: Measured, run: RunId, node: Id): Gpu | undefined {
  const g = f.gpu, all = g ? under(f, g.nodes, run, node) : [];
  return !all.length ? undefined : !g!.card ? 'none' : total(all) ?? 'still';
}
/** What one node took. `run`: the one that the view shows, a lane in a frame. Null: it rests. */
export function timeOf(project: Project, f: Measured, trail: Id[], path: string, run: RunId, node: Id): Shown | null {
  const t = logicOf(project, f, trail, path, run, node), gpu = gpuOf(f, run, node);
  const code = f.scripts ? total(under(f, f.scripts, run, node)) : null;
  return gpu === undefined && code === null ? t : { ms: t?.ms ?? 0, runs: t?.runs ?? 0, ...(gpu !== undefined && { gpu }), ...(code !== null && { script: code }) };
}
function logicOf(project: Project, f: Measured, trail: Id[], path: string, run: RunId, node: Id): Timed | null {
  const { times, visit } = f;
  // In a frame the times of all its runs are kept together, under the node of the visit that they stand in.
  let i = trail.length, top = runOf(visit, trail);
  while (top === undefined && i > 0) top = runOf(visit, trail.slice(0, --i));
  if (top !== undefined && i < trail.length) {
    const before = `${top}/${trail[i]}>`;
    let ms = 0, runs = 0, seen = false;
    const count = (path: string, node: Id, deep: number) => {
      const t = times.get(`${before}${path}/${node}`), use = own(graphAt(project, path)?.nodes, node)?.use;
      if (t) { ms += t.ms; if (!deep) runs = t.runs; seen = true; }
      // A block or a frame inside: its nodes too.
      const inner = use?.startsWith('block:') && deep < 8 ? graphAt(project, use) : undefined;
      if (inner) for (const id of Object.keys(inner.nodes)) count(use!, id, deep + 1);
    };
    count(path, node, 0);
    return seen ? { ms, runs } : null;
  }
  const at = `${run}/${node}`, itself = times.get(at), lanes = summed(times).lane.get(at), inside = below(visit).on.get(at), seen = new Set<RunId>();
  let ms = (itself?.ms ?? 0) + (lanes ?? 0);
  for (const id of inside ?? []) ms += whole(times, visit, id, seen);
  if (!itself && lanes === undefined && !ms) return null;
  // Of a frame: in how many runs it is worked out.
  return { ms, runs: lanes === undefined ? itself?.runs ?? 0 : lanesIn(f.values)?.frames.get(at)?.length ?? 0 };
}

export interface Label { text: string; slow?: true; /** Nothing to find here: not shown while the zoom hides the values. */ quiet?: true }
export const number = (ms: number): string => (ms < LEAST_MS ? `< ${LEAST_MS} ms` : ms < 9.95 ? `${ms.toFixed(1)} ms` : `${Math.round(ms)} ms`);
/** `f` null: nothing plays. `t` undefined: not measured long enough yet. */
export function label(use: string, f: null | undefined | Shown | 'rests'): Label {
  if (f === null) return { text: 'not playing', quiet: true };
  if (f === undefined) return { text: '…', quiet: true };
  if (f === 'rests') return { text: 'rests', quiet: true };
  // A layer of the 3D scene: its own code can be told, what it draws is in the one drawing of the whole scene.
  if (f.script !== undefined) return { text: `script ${number(f.script)} · GPU in scene`, ...(f.script > SLOW_MS && { slow: true as const }), ...(f.script < LEAST_MS && { quiet: true as const }) };
  if (f.gpu !== undefined) {
    // The card's time and the processor's are never added. A number without a word is the processor's.
    const card = f.gpu === 'still' ? 'GPU still' : f.gpu === 'none' ? 'GPU not measured' : `GPU ${number(f.gpu)}`, big = typeof f.gpu === 'number' ? f.gpu : 0;
    const too = f.ms >= LEAST_MS ? ` · ${number(f.ms)}${f.runs >= 1.5 ? ` ×${Math.round(f.runs)}` : ''}` : '';
    return { text: `${card}${too}`, ...((big > SLOW_MS || f.ms > SLOW_MS) && { slow: true as const }), ...(big < LEAST_MS && f.ms < LEAST_MS && { quiet: true as const }) };
  }
  const many = f.runs >= 1.5 ? ` ×${Math.round(f.runs)}` : '', logic = Object.hasOwn(LIBRARY, use) && ELSEWHERE.has(LIBRARY[use]!.category) ? ' · logic' : '';
  return { text: `${number(f.ms)}${logic}${many}`, ...(f.ms > SLOW_MS && { slow: true as const }), ...(f.ms < LEAST_MS && { quiet: true as const }) };
}
