// Small projects in few words, and a player that keeps every order and line.
import assert from 'node:assert/strict';
import type { Arrow, Channel, Cond, CondLine, Graph, GraphNode, Id, Input, LogLine, Machine, Order, Part, Pin, Project, PuckId, RunId, State, StepResult, Value, Visit, Write } from '@artlux/ix-contracts';
import { startVisit, step } from '../src/index.ts';

export const at: [number, number] = [0, 0];
export const n = (use: string, more: Partial<GraphNode> = {}): GraphNode => ({ use, at, ...more });
export const wires = (s: string): Graph['wires'] => s.split(';').map(x => x.trim()).filter(Boolean).map(x => { const [a, b] = x.split(' > ') as [string, string], pin = (p: string): [string, string] => { const i = p.indexOf('.'); return [p.slice(0, i), p.slice(i + 1)]; }; return { from: pin(a), to: pin(b) }; });
export const line = (channel: Id, op: CondLine['op'], value: Value, who?: CondLine['who']): Cond => ({ all: [{ channel, op, value, ...(who && { who }) }] });
/** `a>b` and why. The id is the text. */
export const ar = (s: string, when: Arrow['when'], cond?: Cond): Arrow => { const [from, to] = s.split(/ .*$|>/) as [string, string]; return { id: s.replace('>', '-').replace(' ', '_'), from, to, when, ...(cond && { if: cond }) }; };
/** The first state is the first one named. */
export const mach = (states: Record<Id, Partial<State>>, arrows: Arrow[] = []): Machine => ({ first: Object.keys(states)[0]!, states: Object.fromEntries(Object.entries(states).map(([id, s]) => [id, { name: id.toUpperCase(), at, ...s }])), arrows });
export const auto = (states: Record<Id, Partial<State>>, arrows: Arrow[] = []): GraphNode => n('automata', { machine: mach(states, arrows) });
export const num = (more: Partial<Channel> = {}): Channel => ({ name: 'n', kind: 'number', start: 0, of: 'table', write: 'all', ...more });
export const part = (id: Id, nodes: Record<Id, GraphNode>, w = '', outputs: Pin[] = []): Part => ({ format: 1, id, name: id, inputs: [], outputs, graph: { nodes: { in: n('in'), out: n('out'), ...nodes }, wires: wires(w) } });
export const proj = (nodes: Record<Id, GraphNode>, w = '', more: { channels?: Record<Id, Channel>; blocks?: Part[]; pucks?: Part[] } = {}): Project => ({
  format: 1, name: 'T', root: { nodes, wires: wires(w) }, channels: Object.fromEntries(Object.entries(more.channels ?? {}).map(([id, c]) => [id, { ...c, name: `ch/${id}` }])),
  blocks: Object.fromEntries((more.blocks ?? []).map(b => [b.id, b])), pucks: Object.fromEntries((more.pucks ?? []).map(b => [b.id, b])), room: { format: 1, outputs: {} } });

export const freeze = <T>(x: T): T => { if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(freeze); } return x; };

export type In = Input extends infer I ? I extends { t: number } ? Omit<I, 't'> : never : never;
export class Play {
  p: Project; v: Visit; first: StepResult; last: StepResult; orders: Order[] = []; log: LogLine[] = [];
  constructor(p: Project, t = 0) { this.p = freeze(p); this.first = this.last = startVisit(p, t); this.v = freeze(this.first.visit); this.keep(this.first); }
  private keep(r: StepResult) { this.orders = this.orders.concat(r.orders); this.log = this.log.concat(r.log); }
  send(input: In, t = this.v.now): this { const r = this.last = step(this.p, this.v, freeze({ ...input, t } as Input)); this.v = freeze(r.visit); this.keep(r); return this; }
  time(t: number) { return this.send({ kind: 'time' }, t); }
  fire(node: Id, pin = 'P', run: RunId = 0, t = this.v.now, data?: Value) { return this.send({ kind: 'fired', run, node, pin, ...(data !== undefined && { data }) }, t); }
  hand(channel: Id, value: Value, puck?: PuckId) { return this.write({ channel, value, author: { by: 'hand', ...(puck && { puck }) } }); }
  write(...writes: Write[]) { return this.send({ kind: 'writes', writes }); }
  place(puck: PuckId) { return this.send({ kind: 'puck', puck, is: 'placed' }); }
  lift(puck: PuckId) { return this.send({ kind: 'puck', puck, is: 'lifted' }); }
  go(machine: string, state: Id) { return this.send({ kind: 'go', machine, state }); }
  edit(p: Project) { this.p = freeze(p); return this.send({ kind: 'edited' }); }
  at(key = '0/a') { return this.v.machines[key]?.at; }
  /** The runs of a node, youngest last. */
  runs(node: Id) { return Object.values(this.v.runs).filter(r => r.node === node).map(r => r.id).sort((a, b) => a - b); }
  run(node: Id) { const r = this.runs(node); assert.equal(r.length, 1, `runs of ${node}: ${r}`); return r[0]!; }
  /** Orders of the last step, short. */
  said() { return this.last.orders.map(o => o.kind === 'event' ? `${o.run}/${o.node}.${o.pin}` : o.kind === 'newVisit' ? o.kind : `${o.kind} ${o.run}`); }
  logged(kind: LogLine['kind'], re: RegExp = /./) { const hit = this.last.log.filter(l => l.kind === kind && re.test(l.text)); assert.ok(hit.length, `no line "${kind}" ${re} in\n${this.last.log.map(l => `${l.kind}: ${l.text}`).join('\n')}`); return hit; }
  quiet(...kinds: LogLine['kind'][]) { const hit = this.last.log.filter(l => (kinds.length ? kinds : ['refused', 'late', 'unheard', 'cut', 'clamped']).includes(l.kind)); assert.deepEqual(hit, []); return this; }
}

/** No matter what happened, a visit must hold together. */
export function sound(p: Project, v: Visit): void {
  const graph = (part: string) => part === 'root' ? p.root : (part.startsWith('block:') ? p.blocks : p.pucks)[part.slice(part.indexOf(':') + 1)]?.graph;
  for (const [k, r] of Object.entries(v.runs)) {
    assert.equal(k, String(r.id)); assert.ok(r.id < v.nextRun);
    if (r.id === 0) { assert.equal(r.parent, null); continue; }
    const up = v.runs[r.parent!]; assert.ok(up, `run ${k} has no living parent`);
    assert.equal(graph(up.part)?.nodes[r.node!]?.use, r.part);
    if (r.by !== undefined) { const m = v.machines[r.by]; assert.ok(m, `run ${k} is played by nobody`); assert.equal(state(r.by)?.play, r.node); assert.equal(Object.values(v.runs).filter(x => x.by === r.by).length, 1); }
    if (r.puck) assert.equal(v.pucks[r.puck]?.run, r.id);
  }
  function state(key: string) {
    const [run, node, ...path] = key.split('/'); let m = graph(v.runs[run!]?.part ?? '')?.nodes[node!]?.machine, k = `${run}/${node}`;
    for (const s of path) { assert.equal(v.machines[k]?.at, s, `${key} is inside a state that is not active`); m = m?.states[s]?.inside; k += `/${s}`; }
    return m?.states[v.machines[key]!.at];
  }
  for (const [k, m] of Object.entries(v.machines)) {
    const st = state(k); assert.ok(st, `${k} is in a state that does not exist`); assert.ok(m.since <= v.now);
    let own: Machine | undefined = graph(v.runs[k.split('/')[0]!]!.part)!.nodes[k.split('/')[1]!]!.machine; for (const s of k.split('/').slice(2)) own = own!.states[s]!.inside;
    assert.deepEqual(Object.keys(m.was).sort(), own!.arrows.filter(a => a.from === m.at && own!.states[a.to]).map(a => a.id).sort());
    if (st.inside?.states[st.inside.first]) assert.ok(v.machines[`${k}/${m.at}`], `${k}: nothing runs inside`);
  }
  const box = (o: Record<Id, Value>, of: 'table' | 'puck') => { for (const [id, c] of Object.entries(p.channels)) if (c.of === of) { const x = o[id]; assert.notEqual(x, undefined); if (typeof x === 'number') assert.ok(x >= (c.min ?? -Infinity) && x <= (c.max ?? Infinity), `${id} = ${x}`); } };
  box(v.channels, 'table');
  for (const q of [1, 2] as const) { const x = v.pucks[q]; if (x?.here) box(x.channels, 'puck'); else if (x) assert.deepEqual(x, { here: false, run: null, channels: {} }); }
}
