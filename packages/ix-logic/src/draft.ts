// One step at work: a copy of the visit that may be changed, what is said, and what waits for the next round.
import { PUCKS } from '@artlux/ix-contracts';
import type { ChannelSet, GraphNode, Id, LogLine, MachineKey, MachineRun, Ms, Order, PuckId, RunId, Value, Visit } from '@artlux/ix-contracts';
import { cmp, own } from './model.ts';
import type { GraphIx, Index, MachineIx, StateIx } from './model.ts';

/** `places`: found once per step. The depth of a machine cannot change while it lives, and a run number never comes back. */
export interface View { ix: Index; v: Visit; places?: Map<MachineKey, Place>; /** All machines in the order between equals, until one comes or goes. */ sorted?: Place[] | null }
/** Where a machine is. `depth` counts runs and states together. */
export interface Place { key: MachineKey; run: RunId; node: Id; path: Id[]; depth: number }
/** An event for the next round. `pin` null: the block of run `via` has finished, said by its node `node`. `via`: the run it has just left, which must still live.
 * `origin`: its number at birth. One event may come by many wires; two events may look the same. */
export interface Event { run: RunId; node: Id; pin: string | null; data?: Value; via?: RunId; origin: number; depth: number; /** Taken now: when it is late, its run is gone and has no name. */ name: string }
export interface Draft extends View {
  orders: Order[];
  log: LogLine[];
  queue: Event[];
  /** Events delivered: in this chain, and in the whole step. */
  sent: number;
  total: number;
  born: number;
  /** Lines left out: a ring in a hundred blocks must not fill the memory. */
  unsaid: number;
  /** Writes of the states entered in this round, applied together at its end. `entry`: which entry it was, to know if the state was left again. */
  sets: { at: Place; entry: number; state: string; puck: PuckId | undefined; set: ChannelSet }[];
  /** Runs started in this round: if they stop in it too, nobody must hear of them. */
  started: Set<RunId>;
  /** The last entry of each machine in this step. */
  entries: Map<MachineKey, number>;
  /** Machines with arrows that `was` does not know yet: entered in this round, or edited. */
  fresh: Set<MachineKey>;
}

export const draft = (ix: Index, v: Visit): Draft => ({ ix, v: { ...v, runs: { ...v.runs }, machines: { ...v.machines }, channels: { ...v.channels }, pucks: { ...v.pucks } }, orders: [], log: [], queue: [], sent: 0, total: 0, born: 0, unsaid: 0, sets: [], started: new Set(), entries: new Map(), fresh: new Set(), places: new Map() });

const MAX_LINES = 10_000;
export const say = (d: Draft, kind: LogLine['kind'], text: string, more: Partial<LogLine> = {}): void => {
  if (d.log.length < MAX_LINES || kind === 'cut') d.log.push({ t: d.v.now, kind, text, ...more }); else d.unsaid++;
};

/** Heard in the next round, never in the middle of this one. */
export const queue = (d: Draft, e: Omit<Event, 'depth' | 'name' | 'origin'> & { origin?: number }): void => { d.queue.push({ ...e, origin: e.origin ?? ++d.born, depth: runDepth(d, e.pin === null ? e.via! : e.run), name: e.pin === null ? `"finished" of ${runName(d, e.via!)}` : `"${e.pin}" of ${nodeName(d, e.run, e.node)}` }); };

/** The order between equals: deepest first, then the run as a number, the node, the states. */
export const byPlace = (a: Place, b: Place): number => b.depth - a.depth || a.run - b.run || cmp(a.node, b.node) || cmp(a.path.join('/'), b.path.join('/'));

export function place(d: View, key: MachineKey): Place {
  const known = d.places?.get(key); if (known) return known;
  const [run, node, ...path] = key.split('/');
  const p: Place = { key, run: Number(run), node: node ?? '', path, depth: runDepth(d, Number(run)) + path.length };
  if (d.v.runs[p.run]) d.places?.set(key, p);
  return p;
}
/** A run played by a state is one deeper than that state's machine: the same depth as the states inside it. */
export function runDepth(d: View, id: RunId): number {
  const r = d.v.runs[id];
  return !r || r.parent === null ? 0 : 1 + (r.by === undefined ? runDepth(d, r.parent) : place(d, r.by).depth);
}
export const machines = (d: View): Place[] => d.sorted ??= Object.keys(d.v.machines).map(k => place(d, k)).sort(byPlace);
export const runIds = (d: View): RunId[] => Object.keys(d.v.runs).map(Number).sort((a, b) => a - b);

export const graphOf = (d: View, run: RunId): GraphIx | undefined => { const r = d.v.runs[run]; return r && d.ix.graphs.get(r.part); };
export const nodeOf = (d: View, run: RunId, node: Id): GraphNode | undefined => graphOf(d, run)?.nodes.get(node);
export function machineOf(d: View, at: Place): MachineIx | undefined {
  let m = graphOf(d, at.run)?.machines.get(at.node);
  for (const s of at.path) m = m?.states.get(s)?.inside ?? undefined;
  return m;
}
export const stateOf = (d: View, at: Place, m: MachineRun): StateIx | undefined => machineOf(d, at)?.states.get(m.at);

/** When a time arrow becomes ready. One that an edit added counts from the edit. */
export const dueAt = (m: MachineRun, id: Id, after: Ms): Ms => (own(m.added, id) ?? m.since) + after;

/** *This* puck: the one of the nearest run above. */
export function puckOf(d: View, run: RunId): PuckId | undefined {
  for (let r = d.v.runs[run]; r; r = r.parent === null ? undefined : d.v.runs[r.parent]) if (r.puck !== undefined) return r.puck;
  return undefined;
}
export const pucksHere = (d: View): PuckId[] => PUCKS.filter(p => d.v.pucks[p]?.here);

/** A few names, not ten thousand. */
export const some = (names: string[]): string => names.slice(0, 5).join(', ') + (names.length > 5 ? ` and ${names.length - 5} more` : '');

// Names, for the log: the author never saw an id.
export function nodeName(d: View, run: RunId, node: Id): string {
  const n = nodeOf(d, run, node), puck = puckOf(d, run);
  return `${n?.name ?? (n && d.ix.graphs.get(n.use)?.name) ?? node}${run ? ` (in ${runName(d, run)}${puck ? `, puck ${puck}` : ''})` : ''}`;
}
export const runName = (d: View, run: RunId): string => graphOf(d, run)?.name ?? `run ${run}`;
export function machineName(d: View, at: Place): string {
  let m = graphOf(d, at.run)?.machines.get(at.node), name = nodeName(d, at.run, at.node);
  for (const s of at.path) { const st = m?.states.get(s); name += ` ▸ ${st?.name ?? s}`; m = st?.inside ?? undefined; }
  return name;
}
