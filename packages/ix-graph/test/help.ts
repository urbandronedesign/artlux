import assert from 'node:assert/strict';
import type { Channel, FrameIn, FrameResult, Graph, GraphNode, MachineRun, Order, Part, Pin, Problem, Project, Registry, Run, Value, Visit } from '@artlux/ix-contracts';
import { evaluateFrame, registry, startFrame } from '../src/index.ts';

export const n = (use: string, more: Partial<GraphNode> = {}): GraphNode => ({ use: use.includes(':') || ['in', 'out', 'automata'].includes(use) ? use : `artlux/${use}@1`, at: [0, 0], ...more });
/** 'a.Out Pin > b.In; …' */
export const wires = (list: string): Graph['wires'] => list.split(';').map(s => s.trim()).filter(Boolean).map(l => {
  const pin = (p: string): [string, string] => { const i = p.indexOf('.'); return [p.slice(0, i), p.slice(i + 1)]; }, [a, b] = l.split(' > ');
  return { from: pin(a!), to: pin(b!) };
});
export const pin = (name: string, kind: Pin['kind'] = 'number'): Pin => ({ name, kind });
export const part = (id: string, inputs: Pin[], outputs: Pin[], nodes: Record<string, GraphNode>, w = ''): Part => ({ format: 1, id, name: id, inputs, outputs, graph: { nodes: { in: n('in'), out: n('out'), ...nodes }, wires: wires(w) } });
export const chan = (more: Partial<Channel> = {}): Channel => ({ name: 'c', kind: 'number', start: 0, of: 'table', write: 'all', ...more });
export const project = (nodes: Record<string, GraphNode>, w = '', more: Partial<Project> = {}): Project => ({ format: 1, name: 'P', root: { nodes, wires: wires(w) }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} }, ...more });
export const run = (id: number, part: string, node: string | null, more: Partial<Run> = {}): Run => ({ id, part, node, parent: id === 0 ? null : 0, since: 0, ...more });
export const at = (state: string): MachineRun => ({ at: state, since: 0, was: {} });
export const visit = (runs: Run[] = [], more: Partial<Visit> = {}): Visit => ({ format: 1, now: 0, visit: 1, nextRun: 100, runs: Object.fromEntries([run(0, 'root', null), ...runs].map(r => [r.id, r])), machines: {}, channels: {}, pucks: {}, ...more });

export function freeze<T>(v: T): T { if (typeof v === 'object' && v !== null && !Object.isFrozen(v)) { Object.freeze(v); for (const x of Object.values(v)) freeze(x); } return v; }
export const json = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
export const event = (t: number, run: number, node: string, pin: string): Order => ({ t, kind: 'event', run, node, pin });

export interface Played { frames: FrameResult[]; fired: { t: number; run: number; node: string; pin: string }[]; problems: Problem[]; last: FrameResult; of: (key: string, pin: string) => Value[] }
/** Plays frames at these moments. An order arrives in the first frame at or after its time. All that goes in is frozen; with `save`, the state goes through a file each time. */
export function play(p: Project, v: Visit | ((t: number) => Visit), times: number[], o: { orders?: Order[]; reg?: Registry; save?: boolean; pucks?: FrameIn['pucks'] | ((t: number) => FrameIn['pucks']); touches?: (t: number) => FrameIn['touches']; said?: (t: number) => Pick<FrameIn, 'ups' | 'placed' | 'resumed'> } = {}): Played {
  let state = startFrame(), left = [...o.orders ?? []];
  freeze(p);
  const frames = times.map(t => {
    const orders = left.filter(x => x.t <= t); left = left.filter(x => x.t > t);
    const r = evaluateFrame(p, o.reg ?? registry, freeze(typeof v === 'function' ? v(t) : v), freeze(state), freeze({ t, orders, pucks: typeof o.pucks === 'function' ? o.pucks(t) : o.pucks ?? [], touches: o.touches?.(t) ?? [], ...o.said?.(t) }));
    assert.deepEqual(json(r), r, 'plain JSON');
    state = o.save ? json(r.state) : r.state;
    return r;
  });
  return { frames, last: frames.at(-1)!, problems: frames.flatMap(f => f.problems), fired: frames.flatMap(f => f.inputs.flatMap(i => i.kind === 'fired' ? [{ t: i.t, run: i.run, node: i.node, pin: i.pin }] : [])), of: (key, pin) => frames.map(f => f.values[key]![pin]!) };
}
export function random(seed: number): () => number { return () => { seed = seed + 0x6d2b79f5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }; }
/** 0 (excluded) to `end` (included) at that rate. */
export const rate = (hz: number, end: number): number[] => { const l: number[] = []; for (let i = 1; i * 1000 / hz < end - 1e-6; i++) l.push(i * 1000 / hz); return [...l, end]; };
export const cuts = (rnd: () => number, count: number, end: number): number[] => [...Array.from({ length: count }, () => rnd() * end).sort((a, b) => a - b), end];
export const near = (a: Value | undefined, b: number, eps = 1e-6): void => assert.ok(typeof a === 'number' && Math.abs(a - b) <= eps, `${a} is not ${b}`);
/** The same document or visit, its keys and wires in another order. Lists stay as they are: arrows and `sets` have an order that counts. */
export function shuffle<T>(v: T, rnd: () => number): T {
  const mix = <X>(l: X[]): X[] => l.map(x => [rnd(), x] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  if (Array.isArray(v)) return v.map(x => shuffle(x, rnd)) as T;
  if (typeof v !== 'object' || v === null) return v;
  return Object.fromEntries(mix(Object.entries(v)).map(([k, x]) => [k, k === 'wires' ? mix(x as unknown[]) : shuffle(x, rnd)])) as T;
}
