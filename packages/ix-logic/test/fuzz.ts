// Random projects, random visitors. What must hold for every one of them, not only for those we thought of.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Arrow, Cond, GraphNode, Input, Machine, Part, Pin, Project, State, StepResult, Value, Visit, Write } from '@artlux/ix-contracts';
import { startVisit, step } from '../src/index.ts';
import { freeze, num, sound } from './helper.ts';

type R = () => number;
const rng = (s: number): R => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = <T>(r: R, a: readonly T[]): T => a[Math.floor(r() * a.length)]!, some = (r: R, max: number) => Math.floor(r() * (max + 1)), at: [number, number] = [0, 0];
const WORDS = ['u', 'v', 'w'], PINS = ['P', 'Q', ...WORDS, 'finished', 'start'];
const channels = { n: num({ min: 0, max: 5 }), m: num({ min: -2, max: 2, keep: true }), s: num({ kind: 'switch', start: false }), k: num({ write: 'logic', min: 0, max: 3 }), p: num({ of: 'puck', min: 0, max: 4 }), q: num({ of: 'puck', keep: true }) } as const;
type Ch = keyof typeof channels;
const value = (r: R, c: Ch): Value => c === 's' ? r() < 0.5 : some(r, 7) - 1;

const cond = (r: R): Cond => ({ [r() < 0.6 ? 'all' : 'any']: Array.from({ length: 1 + some(r, 1) }, () => { const channel = pick(r, Object.keys(channels) as Ch[]); return { channel, op: pick(r, ['is', 'not', 'above', 'below'] as const), value: value(r, channel), ...(r() < 0.5 && { who: pick(r, ['this', 'other', 'any', 'every'] as const) }) }; }) }) as Cond;
function machine(r: R, plays: string[], deep: number): Machine {
  const ids = ['a', 'b', 'c', 'd'].slice(0, 2 + some(r, 2)), states: Record<string, State> = {};
  for (const id of ids) states[id] = { name: id, at, ...(r() < 0.15 && { end: true as const }), ...(plays.length && r() < 0.5 && { play: pick(r, plays) }), ...(deep > 0 && r() < 0.3 && { inside: machine(r, plays, deep - 1) }),
    ...(r() < 0.35 && { sets: Array.from({ length: 1 + some(r, 1) }, () => { const channel = pick(r, Object.keys(channels) as Ch[]); return r() < 0.5 && channel !== 's' ? { channel, add: some(r, 4) - 2 } : { channel, to: value(r, channel) }; }) }) };
  const arrows = Array.from({ length: ids.length + some(r, 3) }, (_, i): Arrow => {
    const x = r(), when: Arrow['when'] = x < 0.4 ? { word: pick(r, WORDS) } : x < 0.6 ? { after: pick(r, [162.5, 700, 1100.5, 2500, 9000]) } : x < 0.72 ? { block: 'finished' } : x < 0.82 ? { states: 'finished' } : { value: cond(r), ...(r() < 0.1 && { already: true as const }) };
    return { id: `r${i}`, from: pick(r, ids), to: r() < 0.01 ? 'gone' : pick(r, ids), when, ...(i % 2 && { fade: 500 }), ...(!('value' in when) && r() < 0.3 && { if: cond(r) }) };
  });
  return { first: ids[0]!, states, arrows };
}
function graph(r: R, inside: string[], root: boolean) {
  const nodes: Record<string, GraphNode> = { ...(!root && { in: { use: 'in', at }, out: { use: 'out', at } }), b1: { use: 'artlux/button@1', at }, t1: { use: 'artlux/timeline@1', at } }, blocks: string[] = [];
  for (let i = 0; i < (inside.length ? some(r, 3) : 0); i++) { nodes[`k${i}`] = { use: `block:${pick(r, inside)}`, at }; blocks.push(`k${i}`); }
  const plays = blocks.filter(() => r() < 0.7);
  for (let i = 0; i < 1 + some(r, 1); i++) nodes[`${pick(r, ['a', 'z'])}${i}`] = { use: 'automata', at, machine: machine(r, plays, 2) };
  if (root) { nodes.u = { use: 'puck:ui', at }; if (r() < 0.3) nodes.u2 = { use: 'puck:ui', at, puck: 2 }; }
  const ids = Object.keys(nodes), pin = (id: string): Pin['name'] => nodes[id]!.use === 'automata' ? pick(r, WORDS) : pick(r, PINS);
  const wires: Project['root']['wires'] = Array.from({ length: 6 + some(r, 8) }, () => { const f = pick(r, ids), t = pick(r, ids); return { from: [f, pick(r, PINS)], to: [t, pin(t)] }; });
  return { nodes, wires };
}
function project(r: R): Project {
  const part = (id: string, inside: string[]): Part => ({ format: 1, id, name: id, inputs: [], outputs: [], graph: graph(r, inside, false) }), loop = r() < 0.05 ? ['x2'] : [];
  return { format: 1, name: 'fuzz', channels, blocks: { x0: part('x0', loop), x1: part('x1', ['x0']), x2: part('x2', ['x0', 'x1']) }, pucks: { ui: part('ui', ['x0', 'x1']) }, room: { format: 1, outputs: {} }, root: graph(r, ['x0', 'x1', 'x2'], true) };
}
function input(r: R, p: Project, v: Visit): Input {
  const x = r(), t = v.now + (r() < 0.4 ? 0 : r() < 0.97 ? Math.floor(r() * 4000) / 8 : r() < 0.97 ? r() * 5000 : 3e4), puck = pick(r, [1, 2] as const), alive = Object.keys(v.runs);
  if (x < 0.25) return { t, kind: 'time' };
  if (x < 0.68) return { t, kind: 'fired', run: r() < 0.05 ? some(r, v.nextRun) : Number(pick(r, alive)), node: r() < 0.7 ? 'b1' : 't1', pin: pick(r, PINS) };
  if (x < 0.85) return { t, kind: 'writes', writes: Array.from({ length: 1 + some(r, 2) }, (): Write => { const channel = pick(r, Object.keys(channels) as Ch[]); return { channel, value: r() < 0.03 ? 'odd' : value(r, channel), ...(r() < 0.6 && { puck }), author: r() < 0.5 ? { by: 'hand', ...(r() < 0.7 && { puck }) } : { by: 'node', run: some(r, v.nextRun), node: 'b1' } }; }) };
  if (x < 0.95) return { t, kind: 'puck', puck, is: v.pucks[puck]?.here ? (r() < 0.9 ? 'lifted' : 'placed') : 'placed' };
  if (x < 0.97) return { t, kind: 'newVisit' };
  return { t, kind: 'go', machine: pick(r, [...Object.keys(v.machines), '0/none']), state: pick(r, ['a', 'b', 'c', 'e']) };
}

/** Keys, wires and nodes in another order. Arrows and sets keep theirs: they are the author's. */
function shuffle<T>(r: R, x: T, key = ''): T {
  const mix = <A>(a: A[]) => { for (let i = a.length - 1; i > 0; i--) { const j = some(r, i); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; };
  if (Array.isArray(x)) { const a = x.map(y => shuffle(r, y)); return (key === 'wires' || key === 'all' || key === 'any' ? mix(a) : a) as T; }
  return x && typeof x === 'object' ? Object.fromEntries(mix(Object.entries(x)).map(([k, y]) => [k, shuffle(r, y, k)])) as T : x;
}
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x));

/** Exactly the runs and machines that the active states ask for: none missing, none left over. */
function complete(p: Project, v: Visit): void {
  let runs = 0, machines = 0;
  const kids = (parent: number) => Object.values(v.runs).filter(r => r.parent === parent);
  (function walk(run: number, g: Project['root']) {
    runs++; const playable = new Set<string>(), mine = kids(run);
    const look = (m: Machine) => { for (const s of Object.values(m.states)) { if (s.play) playable.add(s.play); if (s.inside) look(s.inside); } };
    for (const n of Object.values(g.nodes)) if (n.machine) look(n.machine);
    for (const [id, n] of Object.entries(g.nodes)) {
      if (n.use.startsWith('block:') && !playable.has(id)) assert.equal(mine.filter(r => r.node === id && r.by === undefined).length, 1, `${run}/${id} should run once`);
      for (let m = n.machine, k = `${run}/${id}`; m; ) { const x = v.machines[k]; assert.ok(x, k); machines++; const s: State = m.states[x.at]!; assert.equal(mine.filter(r => r.by === k).length, s.play ? 1 : 0, `${k} plays`); m = s.inside; k += `/${x.at}`; }
    }
    for (const r of mine) walk(r.id, (r.puck ? p.pucks : p.blocks)[r.part.split(':')[1]!]!.graph);
  })(0, p.root);
  assert.equal(runs, Object.keys(v.runs).length); assert.equal(machines, Object.keys(v.machines).length);
}

const SESSIONS = Number(process.env.IX_FUZZ ?? 2016), INPUTS = 100;
/** Called by two files, which node plays side by side: seeds of one half each. */
export const fuzz = (half: 0 | 1): void => void test(`${SESSIONS * INPUTS / 2} random inputs, half ${half + 1}`, () => {
  const seen: Record<string, number> = {}; let steps = 0, orders = 0;
  for (let seed = 1 + half * SESSIONS / 2; seed <= (half + 1) * SESSIONS / 2; seed++) {
    const r = rng(seed); let p = freeze(project(r));
    const how = seed % 4, other = how === 0 ? freeze(shuffle(r, p)) : how === 2 ? json(p) : p, loops = Object.values(p.blocks.x0!.graph.nodes).some(n => n.use.startsWith('block:'));
    try {
      let a: StepResult = startVisit(p, 0), b: StepResult = startVisit(other, 0), v = freeze(a.visit), w = b.visit; assert.deepStrictEqual(b, a);
      const mid = some(r, INPUTS - 1);
      for (let i = 0; i < INPUTS; i++) {
        let e = freeze(input(r, p, v));
        if (how === 1 && r() < 0.05) { const q = project(rng(r() < 0.7 ? seed : seed + 1)); if (r() < 0.8) for (const g of [q.root, q.blocks.x0!.graph, q.pucks.ui!.graph]) for (const n of Object.values(g.nodes)) if (n.machine && r() < 0.5) n.machine = machine(r, [], 1); p = freeze(q); e = { t: v.now, kind: 'edited' }; }
        a = step(p, v, e); steps++; orders += a.orders.length;
        for (const l of a.log) seen[l.kind] = (seen[l.kind] ?? 0) + 1;
        assert.ok(a.visit.nextRun >= v.nextRun); assert.ok(a.log.every(l => l.text)); assert.ok([...a.orders, ...a.log].every((o, j, all) => o.t >= v.now && o.t <= a.visit.now));
        for (const list of [a.orders, a.log]) for (let j = 1; j < list.length; j++) assert.ok(list[j]!.t >= list[j - 1]!.t);
        if (how === 0) { b = step(other, w, e); w = b.visit; assert.deepStrictEqual(b, a); }                                   // the file in another order
        if (how === 2 || how === 1) { if (i === mid) w = json(v); if (i >= mid) { b = step(how === 1 ? p : other, w, json(e)); w = b.visit; assert.deepStrictEqual(b, a); } }      // saved and restored
        if (how === 3 && !a.log.some(l => l.kind === 'cut')) {                                                                    // the time cut in slices
          let s = v; let o: StepResult['orders'] = []; for (const f of [0.3, 0.8]) { const x = step(p, s, { t: v.now + (e.t - v.now) * f, kind: 'time' }); o = o.concat(x.orders); s = x.visit; }
          const x = step(p, s, e); assert.deepStrictEqual(x.visit, a.visit); assert.deepStrictEqual([...o, ...x.orders], a.orders);
        }
        v = freeze(a.visit); sound(p, v); if (!loops && how !== 1) complete(p, v);
      }
    } catch (x) { throw new Error(`seed ${seed}: ${(x as Error).stack}`); }
  }
  console.log(`${steps} inputs, ${orders} orders, lines: ${JSON.stringify(seen)}`);
  for (const k of ['enter', 'leave', 'set', 'refused', 'late', 'unheard', 'cut', 'clamped', 'edited']) assert.ok(seen[k], `the fuzz never met "${k}"`);
});
