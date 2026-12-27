// ForEach and Repeat while they run: who each run is, what it remembers, and which events go where inside (plans/artlux-interactive/regions.md).
// A run of a frame is here called a LANE. It is no run of the visit: only this package knows it. What evaluates a node is evaluate.ts, for lanes and blocks alike.
import { MAX_COPIES, MAX_DEPTH, THREE_CODE } from '@artlux/ix-contracts';
import type { Ms, RunId, Value } from '@artlux/ix-contracts';
import { aside } from './aside.ts';
import type { GraphIx, NodeIx } from './graphs.ts';

type Values = Record<string, Value>;
/** Numbers from here on are lanes: no run of a visit ever gets there, so everything that says "run + node" works for both. */
export const FIRST_LANE = 2 ** 40;
export const isLane = (run: RunId): boolean => run >= FIRST_LANE;

/** One lane, as it is saved. `m`: what each node remembers, by its place in `ids`; null: nothing. `d`: how many random numbers it drew. `e`: events on their way to a node of it, heard in the next image. */
export interface Row { id: RunId; since: Ms; key?: string; m: unknown[]; d?: number[]; e?: [node: string, pin: string, t: Ms, data?: Value][] }
/** All lanes of one frame, or the one lane of a block that stands in a lane. `ids`, `sigs`: the inside they were made for, so that an edit gives no memory to another node. `who`: which lanes gave an event in the image before. */
export interface RegionState { ids: string[]; sigs: string[]; rows: Row[]; who?: Record<string, number[]> }

/** What a node had in one image. `quiet`: it had nothing to say. `use`: another kind of node may stand under the same id after an edit. `raw`: what arrived on its wired inputs, before it was converted, when there was nothing to say about it; with the node it was for. */
export interface Had { use: string; in: Values; set: Values; quiet: boolean; n?: NodeIx; raw?: Value[] }
/** What one lane had in this image. In no save. */
export interface LaneView { id: RunId; index: number; count: number; key?: string; ix: GraphIx; values: Values[]; had: (Had | undefined)[] }
export interface LaneIndex { lanes: Map<RunId, LaneView>; /** By `<run>/<node>` of the frame, in their order. */ frames: Map<string, RunId[]>; /** What fired in them in this image, for who shows it. Not all of a flood. */ fired: { run: RunId; node: string; pin: string }[] }
export const MAX_SHOWN = 1000;
const indexes = aside<object, LaneIndex>();
export const keepLanes = (values: object, ix: LaneIndex): void => { indexes.set(values, ix); };
/** The lanes behind the `values` that `evaluateFrame` gave, in this program: a copy knows none. */
export const lanesIn = (values: object): LaneIndex | undefined => indexes.get(values);
/** Which graph a run has: of the visit, or a lane. */
export const partAt = (visit: { runs: Record<number, { part: string }> }, lanes: LaneIndex | undefined, run: RunId): string | undefined => (Object.hasOwn(visit.runs, run) ? visit.runs[run]!.part : lanes?.lanes.get(run)?.ix.path);
/** What a node has now, whether it stands in a run of the visit or in a lane. */
export function valuesAt(values: Record<string, Values>, key: string): Values | undefined {
  if (Object.hasOwn(values, key)) return values[key];
  const i = key.indexOf('/'), run = Number(key.slice(0, i));
  if (!isLane(run)) return undefined;
  const l = indexes.get(values)?.lanes.get(run), n = l?.ix.byId.get(key.slice(i + 1));
  return n && l!.values[n.i];
}
/** The inputs of a node in a lane, as they were evaluated. */
export function laneInputs(values: object, run: RunId, node: string): Values | undefined { const l = indexes.get(values)?.lanes.get(run), n = l?.ix.byId.get(node); return n && l!.had[n.i]?.in; }

const marks = new WeakMap<GraphIx, Pick<RegionState, 'ids' | 'sigs'>>();
export function markOf(g: GraphIx): Pick<RegionState, 'ids' | 'sigs'> { let m = marks.get(g); if (!m) marks.set(g, m = { ids: g.nodes.map(n => n.id), sigs: g.nodes.map(n => n.sig) }); return m; }
/** For each node now its place in the rows of before, -1 for a new one. Null: nothing moved. */
export function placesOf(g: GraphIx, old: RegionState): number[] | null {
  const { ids } = markOf(g);
  if (ids === old.ids || ids.length === old.ids.length && ids.every((id, i) => id === old.ids[i])) return null;
  const at = new Map(old.ids.map((id, i) => [id, i]));
  return ids.map(id => at.get(id) ?? -1);
}

const drawing = new WeakMap<GraphIx, { pictures: number; codes: number }>();
/** What one run draws by itself: pictures of its own, and code that gives things. Also in the blocks in it, but not in a frame in it: that one counts its own runs. */
export function drawsIn(g: GraphIx, graph: (use: string) => GraphIx | null, deep = 0): { pictures: number; codes: number } {
  let r = drawing.get(g);
  if (r) return r;
  r = { pictures: 0, codes: 0 };
  for (const n of g.nodes) {
    if (n.feeds) { if (n.outs.some(p => p.kind === 'picture')) r.pictures++; else if (n.use === THREE_CODE) r.codes++; continue; }
    const k = n.kind === 'block' && deep < MAX_DEPTH ? graph(n.use) : null;
    if (k) { const x = drawsIn(k, graph, deep + 1); r.pictures += x.pictures; r.codes += x.codes; }
  }
  drawing.set(g, r);
  return r;
}

const follows = new WeakMap<GraphIx, Map<string, [NodeIx, string][]>>();
/** Where an event goes that comes out of `<node>/<pin>`: each input once, by however many wires. */
export function follow(g: GraphIx, from: string): readonly [NodeIx, string][] {
  let m = follows.get(g);
  if (!m) {
    follows.set(g, m = new Map());
    const seen = new Set<string>();
    for (const w of g.part?.graph.wires ?? []) {
      const to = g.byId.get(w.to[0]), k = JSON.stringify([w.from, w.to]);
      if (!to?.hears.has(w.to[1]) || seen.has(k)) continue;
      seen.add(k);
      const at = `${w.from[0]}/${w.from[1]}`, l = m.get(at);
      if (l) l.push([to, w.to[1]]); else m.set(at, [[to, w.to[1]]]);
    }
  }
  return m.get(from) ?? NOWHERE;
}
const NOWHERE: readonly [NodeIx, string][] = [];

/** A name for an item: `2` and `"2"` are two. */
export const keyOf = (v: Value): string => (typeof v === 'string' ? `t${v}` : typeof v === 'number' ? `n${v}` : JSON.stringify(v) ?? '');
/** The keys of `count` lanes. The second one of the same name is another lane. */
export function keysFor(list: Value[], count: number): { keys: string[]; twice: boolean } {
  const n = new Map<string, number>(), keys: string[] = new Array(count); let twice = false;
  for (let k = 0; k < count; k++) { const s = keyOf(list[k % list.length]!), had = (n.get(s) ?? 0) + 1; n.set(s, had); if (had > 1) twice = true; keys[k] = had > 1 ? `${s}\n${had}` : s; }
  return { keys, twice };
}

const ONES = Object.freeze({ kind: 'transform' as const, m: Object.freeze([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) as unknown as number[] });
const EMPTY: Partial<Record<string, Value>> = { number: 0, switch: false, text: '', choice: '', colour: Object.freeze({ r: 0, g: 0, b: 0 }), point: Object.freeze({ x: 0, y: 0 }), transform: ONES };
/** What the lanes gave on one output, laid flat. A value that is missing keeps its place, a thing that is missing leaves no hole. */
export function gathered(kind: string, all: (Value | undefined)[]): { list: Value[]; cut: boolean } {
  const list: Value[] = [], empty = EMPTY[kind];
  for (const v of all) {
    if (Array.isArray(v)) for (const x of v) list.push(x); else if (v !== null && v !== undefined) list.push(v); else if (empty !== undefined) list.push(empty);
    if (list.length > MAX_COPIES) return { list: list.slice(0, MAX_COPIES), cut: true };
  }
  return { list, cut: false };
}
