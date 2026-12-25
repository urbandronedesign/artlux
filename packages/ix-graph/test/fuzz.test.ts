// Random documents and visits, loops and nonsense included: never a crash, never something that cannot be saved, always the same result.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DRAW, LIBRARY } from '@artlux/ix-contracts';
import type { Graph, GraphNode, Machine, Order, Pin, Project, Run, Value, Visit } from '@artlux/ix-contracts';
import { at, chan, play, random, shuffle, visit } from './help.ts';

const PINS: Pin[] = [{ name: 'N', kind: 'number' }, { name: 'P', kind: 'picture' }, { name: 'L', kind: 'list' }, { name: 'C', kind: 'colour' }, { name: 'S', kind: 'switch' }, { name: 'finished', kind: 'event' }];
const DRAWS = Object.keys(DRAW), OTHERS = [...Object.keys(LIBRARY).filter(u => !DRAWS.includes(u)), 'artlux/none@1'];   // the 69 that draw are one code: they must not push the others out
test('fuzz', () => {
  let loops = 0, ok = 0, fired = 0, faded = 0;
  for (let seed = 1; seed <= 1500; seed++) {
    const rnd = random(seed), int = (k: number) => Math.floor(rnd() * k), pick = <T>(l: readonly T[]): T => l[int(l.length)]!;
    const value = (): Value => pick<Value>([0, 1, -3, 0.5, 1e308, NaN, Infinity, -0, true, 'a', '', null, [1, 'b'], { r: 1, g: 0, b: 0 }, { x: 1, y: 2 }, { kind: 'image', file: 'i' }]);
    const parts = ['b0', 'b1', 'b2'], outs = (use: string): string[] => use === 'automata' ? ['State', 'N', 'P'] : use.startsWith('artlux') ? LIBRARY[use]?.out.map(p => p.name) ?? ['X'] : PINS.map(p => p.name), ins = (use: string): string[] => use === 'automata' ? ['go'] : use.startsWith('artlux') ? LIBRARY[use]?.in.map(p => p.name) ?? ['X'] : PINS.map(p => p.name);
    const machine = (nodes: string[], deep = 0): Machine => ({ first: 's0', arrows: [], states: { s0: { name: 'Zero', at: [0, 0], play: pick(nodes), ...(deep < 2 && rnd() < 0.5 && { inside: machine(nodes, deep + 1) }) }, s1: { name: 'One', at: [0, 0], ...(rnd() < 0.5 && { play: pick(nodes) }) } } });
    const graph = (level: number): Graph => {
      const nodes: Record<string, GraphNode> = level ? { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [0, 0] } } : {}, ids = Array.from({ length: 2 + int(9) }, (_, i) => `n${i}`);
      for (const id of ids) {
        const use = rnd() < 0.6 ? pick(rnd() < 0.15 ? DRAWS : OTHERS) : pick(['automata', 'puck:u', 'block:gone', ...parts.slice(level).map(p => `block:${p}`)]);
        nodes[id] = { use, at: [0, 0], ...(use === 'automata' && { machine: machine(ids) }), ...(rnd() < 0.3 && { set: { Length: value(), Channel: pick(['c', 'p', 'none']) } }), ...(rnd() < 0.5 && ins(use).length && { in: { [pick(ins(use))]: rnd() < 0.5 ? { value: value() } : { channel: pick(['c', 'p', 'none']) } } }) };
      }
      const all = Object.keys(nodes), end = (f: (u: string) => string[]): [string, string] => { const id = pick(all); return [id, pick(f(nodes[id]!.use)) ?? 'X']; };
      return { nodes, wires: Array.from({ length: int(3 * all.length) }, () => ({ from: end(outs), to: end(ins) })) };
    };
    const p: Project = { format: 1, name: 'F', root: graph(0), blocks: Object.fromEntries(parts.map((id, i) => [id, { format: 1, id, name: id, inputs: PINS, outputs: PINS, graph: graph(i + 1) }])), pucks: { u: { format: 1, id: 'u', name: 'u', inputs: PINS, outputs: PINS, graph: graph(3) } }, channels: { c: chan({ start: value() }), p: chan({ of: 'puck', start: 2 }) }, room: { format: 1, outputs: {} } };
    // A visit that mostly fits: blocks that stand in a running graph, by the Automata that play them or not; sometimes nonsense.
    const runs: Run[] = [], machines: Visit['machines'] = {}; let next = 1;
    const go = (id: number, g: Graph) => { for (const [node, d] of Object.entries(g.nodes)) {
      if (next > 12) return;
      if (d.use === 'automata') { machines[`${id}/${node}`] = at('s0'); const play = d.machine!.states.s0!.play!, use = g.nodes[play]?.use ?? ''; if (rnd() < 0.8 && use.startsWith('block:b')) child(id, play, use, `${id}/${node}`); }
      else if (d.use.startsWith('block:b') || d.use === 'puck:u') child(id, node, d.use); } };
    const child = (parent: number, node: string, use: string, by?: string) => { const id = next++, odd = rnd() < 0.05; runs.push({ id, part: use, node: odd ? 'n1' : node, parent: odd ? int(12) : parent, since: 0, ...(by && { by }), ...(use === 'puck:u' && { puck: pick([1, 2] as const) }) }); go(id, (use === 'puck:u' ? p.pucks.u! : p.blocks[use.slice(6)]!).graph); };
    go(0, p.root);
    const v = visit(runs, { machines, channels: rnd() < 0.5 ? { c: value() } : {}, pucks: { 1: { here: true, run: null, channels: { p: 4 } } } });
    const orders: Order[] = Array.from({ length: 12 }, () => ({ t: rnd() * 1000, kind: 'event', run: int(next), node: `n${int(10)}`, pin: 'Start' })), times = [0, 10, 11, 500, 1000, 30000];
    if (Number.isNaN(v.channels.c) || v.channels.c === Infinity) v.channels.c = 1;   // the step never keeps one
    // For half of them, every Automata moves on after the second image, with a fade: what it played has ended.
    const ended = new Set(runs.filter(r => r.by).map(r => r.id)); for (const r of runs) if (ended.has(r.parent!)) ended.add(r.id);
    const later: Visit = { ...v, runs: Object.fromEntries(Object.entries(v.runs).filter(([, r]) => !ended.has(r.id))), machines: Object.fromEntries(Object.keys(machines).filter(k => !ended.has(Number(k.split('/')[0]))).map(k => [k, { ...at('s1'), since: 10, fade: 700 }])) };
    const of = (x: Visit, y: Visit) => (t: number) => seed % 2 && t > 10 ? y : x;
    const a = play(p, of(v, later), times, { orders });   // checks that all of it is plain JSON
    assert.deepEqual(play(shuffle(p, rnd), of(shuffle(v, rnd), shuffle(later, rnd)), times, { orders, save: true }).frames, a.frames, `seed ${seed}`);
    if (JSON.stringify(a.frames[3]!.state.memory).includes('"fade":700')) faded++;
    fired += a.fired.length; if (a.problems.some(x => /wait for each other/.test(x.text))) loops++; if (a.problems.every(x => /did not hear/.test(x.text))) ok++;   // the random orders often name a node that is not there
  }
  assert.ok(loops > 100 && ok > 20 && fired > 100 && faded > 100, `the fuzz must reach something: ${faded} fades, ${loops} loops, ${ok} without another problem, ${fired} events`);
});
