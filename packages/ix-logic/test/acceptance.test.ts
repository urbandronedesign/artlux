// The acceptance tests: written from build.md §4 and the contracts, by someone who had not read the code.
// PART 1: an ORACLE, a second interpreter of §4: naive, slow, for a reduced world. It runs next to the real one on random projects.
import test from 'node:test';
import assert from 'node:assert/strict';
import { step, startVisit } from '@artlux/ix-logic';
import { MAX_DEPTH, MAX_EVENTS, MAX_ROUNDS } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import type { Arrow, Channel, Cond, Graph, GraphNode, Input, Machine, Order, Part, Project, State, StepResult, Value, Visit, Write } from '@artlux/ix-contracts';

const byText = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;
type OrderLine = string;
const line = (o: Order): OrderLine => o.kind === 'event' ? `${o.t} event ${o.run} ${o.node}.${o.pin}` : o.kind === 'newVisit' ? `${o.t} newVisit` : `${o.t} ${o.kind} ${o.run}`;

interface ORun { id: number; part: string; node: string; parent: number; by: string | null; depth: number }
interface OState { key: string; at: string; machine: Machine; since: number; depth: number; run: number; node: string; states: string; block: string[]; inside: boolean; was: Record<string, boolean>; fade: number }
/** What waits for the next round. `born`: where it began, the same through every wire and every edge. `from`: the node that gave it to Out. */
type OEvent = { is: 'out'; run: number; node: string; pin: string; born: string } | { is: 'edge'; run: number; pin: string; born: string; from: string };

class Oracle {
  now = 0; nextRun = 1; cuts = 0; late = 0;
  runs = new Map<number, ORun>(); active = new Map<string, OState>(); channels: Record<string, number> = {};
  orders: OrderLine[] = [];
  p: Project;
  private next: OEvent[] = []; private entered: OState[] = []; private born = new Set<number>(); private heard = new Set<string>();
  constructor(p: Project, t: number) { this.p = p; this.begin(t); }

  private graph(run: number): Graph { const r = this.runs.get(run)!; return r.part === '' ? this.p.root : this.p.blocks[r.part]!.graph; }
  private wired(run: number, node: string, pin: string): boolean { return this.graph(run).wires.some(w => w.from[0] === node && w.from[1] === pin); }
  private begin(t: number): void {
    this.now = t; this.orders.push(`${t} newVisit`);
    this.stop([...this.runs.values()].filter(r => r.parent === 0).map(r => r.id));
    this.runs.clear(); this.active.clear(); this.next = []; this.entered = []; this.born.clear();
    for (const [id, c] of Object.entries(this.p.channels)) if (!c.keep || !(id in this.channels)) this.channels[id] = c.start as number;
    this.runs.set(0, { id: 0, part: '', node: '', parent: -1, by: null, depth: 0 });
    this.fill(0); this.arrive();
    this.rounds(); // the arrival itself is not one of the rounds (§4 does not say)
  }
  newVisit(t: number): void { this.time(t); this.begin(t); }

  // --- runs and states
  private start(part: string, node: string, parent: number, by: string | null, depth: number): void {
    const id = this.nextRun++;
    this.runs.set(id, { id, part, node, parent, by, depth }); this.born.add(id);
    this.orders.push(`${this.now} start ${id}`);
    const g = this.graph(id);
    for (const n of Object.keys(g.nodes)) if (g.nodes[n]!.use === 'in' && this.wired(id, n, 'start')) this.next.push({ is: 'out', run: id, node: n, pin: 'start', born: `${id} ${n} start` });
    this.fill(id);
  }
  /** Depth: the runs above and the states that hold states above. A state that only PLAYS a block adds nothing of its own (§4 does not say; the real one does this). */
  /** What lives as long as the graph: its Automata, and its blocks that no state plays. */
  private fill(run: number): void {
    const g = this.graph(run), played = new Set<string>();
    const look = (m: Machine): void => { for (const s of Object.values(m.states)) { if (s.play) played.add(s.play); if (s.inside) look(s.inside); } };
    for (const n of Object.values(g.nodes)) if (n.machine) look(n.machine);
    const d = this.runs.get(run)!.depth;
    // §4 does not say who gets the first run number, the Automata or the blocks: Automata first, as the real one does.
    const auto = (n: string): number => g.nodes[n]!.machine ? 0 : 1;
    for (const n of Object.keys(g.nodes).sort((a, b) => auto(a) - auto(b) || byText(a, b))) {
      const node = g.nodes[n]!;
      if (node.machine) this.enter(`${run}/${n}`, node.machine, node.machine.first, d, run, n, '');
      else if (node.use.startsWith('block:') && !played.has(n)) this.start(node.use.slice(6), n, run, null, d + 1);
    }
  }
  /** These runs and all that lives in them end, deepest first. */
  private stop(ids: number[]): void {
    const all = new Set(ids);
    for (let n = -1; n !== all.size;) { n = all.size; for (const r of this.runs.values()) if (all.has(r.parent)) all.add(r.id); }
    for (const { id } of [...all].map(i => this.runs.get(i)!).sort((a, b) => b.depth - a.depth || a.id - b.id)) {
      for (const k of [...this.active.keys()]) if (k.startsWith(`${id}/`)) this.active.delete(k);
      this.runs.delete(id);
      if (this.born.has(id)) this.orders = this.orders.filter(o => !o.endsWith(` start ${id}`));
      else this.orders.push(`${this.now} stop ${id}`);
    }
  }
  private enter(key: string, machine: Machine, at: string, depth: number, run: number, node: string, states: string, fade = 0): void {
    const s: OState = { key, at, machine, since: this.now, depth, run, node, states, block: [], inside: false, was: {}, fade }, def = machine.states[at]!;
    this.active.set(key, s); this.entered.push(s);
    if (def.play) this.start(this.graph(run).nodes[def.play]!.use.slice(6), def.play, run, key, depth + 1);
    if (def.inside) this.enter(`${key}/${at}`, def.inside, def.inside.first, depth + 1, run, node, `${states}/${at}`);
    if (def.end) {
      if (states === '') { if (this.wired(run, node, 'finished')) this.next.push({ is: 'out', run, node, pin: 'finished', born: `${run} ${node} finished` }); }
      else this.active.get(key.slice(0, key.lastIndexOf('/')))!.inside = true; // everybody has chosen already: it counts from the next round
    }
  }
  private leave(s: OState): void {
    const left = [...this.active.keys()].filter(k => k === s.key || k.startsWith(`${s.key}/`));
    this.stop([...this.runs.values()].filter(r => r.by !== null && left.includes(r.by)).map(r => r.id));
    for (const k of left) this.active.delete(k);
  }
  private order = (a: OState, b: OState): number => a.run - b.run || byText(a.node, b.node) || byText(a.states, b.states);

  /** After the moves of a round: the writes of those that arrived, then the first look at their conditions. */
  private arrive(): void {
    const gone = (s: OState): boolean => this.active.get(s.key) !== s;
    const w = [...this.entered].sort((a, b) => Number(gone(b)) - Number(gone(a)) || a.depth - b.depth || this.order(a, b));
    for (const s of w) for (const set of s.machine.states[s.at]!.sets ?? []) this.write(set.channel, 'add' in set ? this.channels[set.channel]! + set.add : set.to as number);
    for (const s of this.entered) for (const a of s.machine.arrows) if (a.from === s.at) s.was[a.id] = 'value' in a.when && !a.when.already && this.isTrue(a.when.value);
    this.entered = []; this.born.clear();
  }
  private write(c: string, v: number): void { const d = this.p.channels[c]!; this.channels[c] = Math.min(d.max!, Math.max(d.min!, v)); }
  private isTrue(c: Cond): boolean {
    const one = (l: { channel: string; op: string; value: Value }): boolean => { const v = this.channels[l.channel]!, w = l.value as number; return l.op === 'is' ? v === w : l.op === 'not' ? v !== w : l.op === 'above' ? v > w : v < w; };
    return 'all' in c ? c.all.every(one) : c.any.some(one);
  }

  // --- rounds
  private follow(run: number, node: string, pin: string, born: string, words: Map<string, Set<string>>): void {
    const g = this.graph(run);
    for (const { to: [n, p] } of g.wires.filter(w => w.from[0] === node && w.from[1] === pin).sort((a, b) => byText(a.to[0], b.to[0]) || byText(a.to[1], b.to[1]))) {
      const giver = g.nodes[n]!.use === 'out' && p === 'finished' ? node : ''; // every node that says *finished* is remembered (visit.ts)
      const once = `${born} > ${run} ${n} ${p} ${giver}`; if (this.heard.has(once)) continue; // the same event reaches the same input once in a round
      this.heard.add(once);
      const use = g.nodes[n]!.use;
      if (use === 'automata') { const k = `${run}/${n}`; words.set(k, (words.get(k) ?? new Set()).add(p)); }
      else if (use === 'out') this.next.push({ is: 'edge', run, pin: p, born, from: node });
      else if (use.startsWith('block:')) {
        for (const r of [...this.runs.values()].sort((a, b) => a.id - b.id)) if (r.parent === run && r.node === n) {
          const inside = this.graph(r.id);
          for (const i of Object.keys(inside.nodes)) if (inside.nodes[i]!.use === 'in') this.next.push({ is: 'out', run: r.id, node: i, pin: p, born });
        }
      } else this.orders.push(`${this.now} event ${run} ${n}.${p}`);
    }
  }
  /** Every machine looks at the same picture: its first arrow that is ready and true. */
  private choose(words: Map<string, Set<string>>): [OState, Arrow][] {
    const moves: [OState, Arrow][] = [];
    for (const s of this.active.values()) {
      const ready = (a: Arrow): boolean => {
        const w = a.when;
        if ('value' in w) { const now = this.isTrue(w.value), became = now && !s.was[a.id]; s.was[a.id] = now; return became; }
        const is = 'word' in w ? !!words.get(`${s.run}/${s.node}`)?.has(w.word) : 'after' in w ? this.now >= s.since + w.after : 'block' in w ? s.block.length > 0 : s.inside;
        return is && (!a.if || this.isTrue(a.if));
      };
      const first = s.machine.arrows.filter(a => a.from === s.at).filter(ready)[0];
      if (first) moves.push([s, first]);
    }
    return moves;
  }
  private round(): boolean {
    // An event stands where it comes out: one that left a run stands in the parent, on the Automata or on the node.
    const of = (e: OEvent): [number, number, string, string] => {
      const r = this.runs.get(e.run);
      if (!r) return [0, e.run, '', e.pin];
      return e.is === 'out' ? [r.depth, r.id, e.node, e.pin] : [this.runs.get(r.parent)!.depth, r.parent, r.by?.split('/')[1] ?? r.node, e.pin];
    };
    const events = this.next.map(e => ({ e, k: of(e) })).sort(({ k: a }, { k: b }) => b[0] - a[0] || a[1] - b[1] || byText(a[2], b[2]) || byText(a[3], b[3])).map(x => x.e), words = new Map<string, Set<string>>(); this.next = []; this.heard.clear();
    for (const e of events) {
      const r = this.runs.get(e.run);
      if (!r) { this.late++; continue; }
      if (e.is === 'out') this.follow(e.run, e.node, e.pin, e.born, words);
      else if (r.by === null) this.follow(r.parent, r.node, e.pin, e.born, words);
      else if (e.pin === 'finished') { const m = this.active.get(r.by)!; if (!m.block.includes(e.from)) m.block.push(e.from); }
      else this.follow(r.parent, r.by.split('/')[1]!, e.pin, e.born, words);
    }
    const moves = this.choose(words);
    moves.sort(([a], [b]) => b.depth - a.depth || this.order(a, b));
    for (const [s, a] of moves) { this.leave(s); this.enter(s.key, s.machine, a.to, s.depth, s.run, s.node, s.states, a.fade); }
    this.arrive();
    return moves.length > 0;
  }
  private rounds(): void {
    for (let n = 0; ; n++) {
      if (n === MAX_ROUNDS) { if (this.next.length || this.choose(new Map()).length) this.cuts++; this.next = []; return; }
      const moved = this.round();
      if (!moved && !this.next.length) return;
    }
  }
  /** Every timer up to `t`, at its own millisecond. */
  time(t: number): void {
    for (;;) {
      let due = Infinity;
      for (const s of this.active.values()) for (const a of s.machine.arrows) if (a.from === s.at && 'after' in a.when && s.since + a.when.after > this.now) due = Math.min(due, s.since + a.when.after);
      if (due > t) break;
      this.now = due; this.rounds();
    }
    this.now = t;
  }
  fired(t: number, run: number, node: string, pin: string): void { this.time(t); this.next.push({ is: 'out', run, node, pin, born: `${run} ${node} ${pin}` }); this.rounds(); }
  writes(t: number, list: [string, number][]): void { this.time(t); for (const [c, v] of list) if (this.p.channels[c]!.write === 'all') this.write(c, v); this.rounds(); }
}

// --- random projects of the reduced world
type Rnd = (n: number) => number;
const chance = (seed: number): Rnd => { let a = seed * 2654435761 >>> 0; return n => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) % n; }; };
const CH = ['c0', 'c1', 'c2'], WORDS = ['go', 'start', 'back'];
function randomProject(r: Rnd): Project {
  const pick = <T>(l: readonly T[]): T => l[r(l.length)]!;
  let arrows = 0;
  const cond = (): Cond => { const l = Array.from({ length: 1 + r(2) }, () => ({ channel: pick(CH), op: pick(['is', 'not', 'above', 'below'] as const), value: r(4) })); return r(2) ? { all: l } : { any: l }; };
  const machine = (level: number, blocks: string[]): Machine => {
    const ids = ['s', 'b', 'x', 'k'].slice(0, 2 + r(3)), states: Record<string, State> = {}, list: Arrow[] = [];
    for (const [i, id] of ids.entries()) {
      const end = i > 0 && r(4) === 0, s: State = { name: id, at: [0, 0] };
      if (end) s.end = true;
      if (blocks.length && r(2)) s.play = pick(blocks);
      if (!end && level < 2 && r(3) === 0) s.inside = machine(level + 1, blocks);
      if (r(2)) s.sets = Array.from({ length: 1 + r(2) }, () => r(2) ? { channel: pick(CH), to: r(5) } : { channel: pick(CH), add: r(4) - 1 });
      states[id] = s;
      if (!end) for (let n = 1 + r(4); n > 0; n--) {
        const k = r(10), when: Arrow['when'] = k < 4 ? { word: pick(WORDS) } : k < 6 ? { after: 100 * (1 + r(3)) } : k === 6 && s.play ? { block: 'finished' } : k === 7 && s.inside ? { states: 'finished' } : r(4) ? { value: cond() } : { value: cond(), already: true };
        const fade = [{}, { fade: 0 }, { fade: 500 }, { fade: 80 }][arrows % 4]!; // not from `r`: the seeds keep their projects
        list.push({ id: `a${arrows++}`, from: id, to: pick(ids), when, ...fade, ...(!('value' in when) && r(3) === 0 ? { if: cond() } : {}) });
      }
    }
    return { first: ids[0]!, states, arrows: list };
  };
  const graph = (kinds: string[], root: boolean): Graph => {
    const nodes: Record<string, GraphNode> = { btn: { use: 'artlux/button@1', at: [0, 0] }, tl: { use: 'artlux/timeline@1', at: [0, 0] } };
    if (!root) { nodes.in = { use: 'in', at: [0, 0] }; nodes.out = { use: 'out', at: [0, 0] }; }
    const blocks: string[] = [], from: [string, string][] = [['btn', 'Pressed'], ['btn', 'Pressed'], ['tl', 'Finished']], to: [string, string][] = [['tl', 'Start']];
    if (!root) { from.push(['in', 'start'], ['in', 'Go']); to.push(['out', 'Ping'], ['out', 'finished']); }
    if (kinds.length) for (let i = r(root ? 4 : 3); i > 0; i--) { const id = pick(['m', 'B', 'z']) + i; nodes[id] = { use: `block:${pick(kinds)}`, at: [0, 0] }; blocks.push(id); to.push([id, 'Go']); }
    for (let i = root ? 1 + r(2) : r(2); i > 0; i--) { const id = pick(['l', 'Au', 'y']) + i; nodes[id] = { use: 'automata', at: [0, 0], machine: machine(0, blocks.filter(() => r(3) > 0)) }; from.push([id, 'finished'], [id, 'Ping']); for (const w of WORDS) to.push([id, w]); }
    // Only a block that no state plays has outputs of its own.
    const text = JSON.stringify(Object.values(nodes).map(n => n.machine ?? null));
    for (const b of blocks) if (!text.includes(`"play":"${b}"`)) from.push([b, 'Ping'], [b, 'finished']);
    const wires = new Map<string, Graph['wires'][number]>();
    for (let i = 4 + r(8); i > 0; i--) { const w = { from: pick(from), to: pick(to) }; wires.set(JSON.stringify(w), w); }
    return { nodes, wires: [...wires.values()] };
  };
  const blocks: Record<string, Part> = {}, ids = ['p0', 'p1', 'p2'];
  for (const [i, id] of ids.entries()) blocks[id] = { format: 1, id, name: id, inputs: [{ name: 'Go', kind: 'event' }], outputs: [{ name: 'Ping', kind: 'event' }, { name: 'finished', kind: 'event' }], graph: graph(ids.slice(i + 1), false) };
  const channels: Record<string, Channel> = {};
  for (const c of CH) channels[c] = { name: c, kind: 'number', start: r(4), min: 0, max: 4, of: 'table', write: r(4) ? 'all' : 'logic', ...(r(5) === 0 ? { keep: true as const } : {}) };
  return { format: 1, name: 'random', root: graph(ids, true), blocks, pucks: {}, channels, room: { format: 1, outputs: {} } };
}
/** The next random input: mostly an event of a node that runs, sometimes of one that has ended. */
function randomInput(r: Rnd, v: Visit): Input {
  const t = v.now + [0, 0, 50, 100, 100, 200, 350][r(7)]!, k = r(12);
  if (k < 7) { const ids = Object.keys(v.runs).map(Number), run = r(15) ? ids[r(ids.length)]! : r(v.nextRun); return { t, kind: 'fired', run, ...(r(3) ? { node: 'btn', pin: 'Pressed' } : { node: 'tl', pin: 'Finished' }) }; }
  if (k < 10) return { t, kind: 'writes', writes: Array.from({ length: 1 + r(2) }, () => ({ channel: CH[r(3)]!, value: r(6), author: { by: 'hand' as const } })) };
  return k === 10 && r(3) === 0 ? { t, kind: 'newVisit' } : { t, kind: 'time' };
}
interface Seen { now: number; nextRun: number; runs: string[]; machines: Record<string, unknown>; channels: Record<string, Value>; orders: string[]; late: number; cuts: number }
function seenReal(x: StepResult): Seen {
  const v = x.visit, machines: Record<string, unknown> = {};
  for (const k of Object.keys(v.machines).sort(byText)) { const m = v.machines[k]!; machines[k] = { at: m.at, since: m.since, block: [...m.blockFinished ?? []].sort(byText), inside: !!m.statesFinished, was: m.was, fade: Object.hasOwn(m, 'fade') ? m.fade : 0 }; }
  return { now: v.now, nextRun: v.nextRun, runs: Object.values(v.runs).map(r => `${r.id} ${r.part} ${r.node} ${r.by ?? ''}`).sort(byText), machines, channels: v.channels, orders: x.orders.map(line), late: x.log.filter(l => l.kind === 'late').length, cuts: x.log.filter(l => l.kind === 'cut').length };
}
function seenOracle(o: Oracle): Seen {
  const machines: Record<string, unknown> = {};
  for (const k of [...o.active.keys()].sort(byText)) { const m = o.active.get(k)!; machines[k] = { at: m.at, since: m.since, block: [...m.block].sort(byText), inside: m.inside, was: m.was, fade: m.fade }; }
  const s: Seen = { now: o.now, nextRun: o.nextRun, runs: [...o.runs.values()].map(r => `${r.id} ${r.part ? 'block:' + r.part : 'root'} ${r.node || null} ${r.by ?? ''}`).sort(byText), machines, channels: { ...o.channels }, orders: o.orders, late: o.late, cuts: o.cuts };
  o.orders = []; o.late = 0; o.cuts = 0;
  return s;
}
const play = (o: Oracle, i: Input): void => {
  if (i.kind === 'time') o.time(i.t); else if (i.kind === 'newVisit') o.newVisit(i.t);
  else if (i.kind === 'fired') o.fired(i.t, i.run, i.node, i.pin);
  else if (i.kind === 'writes') o.writes(i.t, i.writes.map(w => [w.channel, w.value as number]));
};

const SEEDS = 4000; // 200,000 were played once, by hand: no difference
test('oracle: two interpreters of §4 agree on random projects', () => {
  let steps = 0, cut = 0, moves = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const r = chance(seed), p = randomProject(r), o = new Oracle(p, 0);
    let x = startVisit(p, 0); const said: Input[] = [];
    for (let n = 0; ; n++) {
      const a = seenReal(x), b = seenOracle(o);
      // Both must cut the same chain; what is left after a cut is not said by §4.
      if (a.cuts && b.cuts) { cut++; break; }
      assert.deepEqual(a, b, `seed ${seed}, after ${JSON.stringify(said.slice(-3))}`);
      steps++; moves += x.log.filter(l => l.kind === 'enter').length;
      if (n === 25) break;
      const i = randomInput(r, x.visit); said.push(i);
      x = step(p, x.visit, i); play(o, i);
    }
  }
  assert.ok(steps > SEEDS * 8 && moves > steps / 3 && cut < SEEDS / 2, `the world is too poor: ${steps} steps, ${moves} states entered, ${cut} cut`);
});

// ===== PART 2: one direct test for each rule of §4 =====
type St = Partial<State>;
/** A machine, short: states by name, arrows as [from, to, when, if]. The arrows are called x0, x1… in their order. */
const mac = (first: string, states: Record<string, St>, arrows: [string, string, Arrow['when'], Cond?][] = []): Machine => ({
  first, states: Object.fromEntries(Object.entries(states).map(([k, s]) => [k, { name: k, at: [0, 0], ...s } as State])),
  arrows: arrows.map(([from, to, when, c], i) => ({ id: `x${i}`, from, to, when, ...(c ? { if: c } : {}) })),
});
const node = (use: string, more: Partial<GraphNode> = {}): GraphNode => ({ use, at: [0, 0], ...more });
const au = (...a: Parameters<typeof mac>): GraphNode => node('automata', { machine: mac(...a) });
const btn = (): GraphNode => node('artlux/button@1'), tl = (): GraphNode => node('artlux/timeline@1');
const pinOf = (p: string): [string, string] => { const i = p.indexOf('.'); return [p.slice(0, i), p.slice(i + 1)]; };
const wires = (s: string): Graph['wires'] => s.split(';').map(x => x.trim()).filter(Boolean).map(x => { const [a, b] = x.split(' > '); return { from: pinOf(a!), to: pinOf(b!) }; });
const g = (nodes: Record<string, GraphNode>, w = ''): Graph => ({ nodes, wires: wires(w) });
const ev = (...names: string[]): Part['inputs'] => names.map(name => ({ name, kind: 'event' }));
const part = (id: string, graph: Graph, inputs: string[] = [], outputs: string[] = ['finished']): Part => ({ format: 1, id, name: id, inputs: ev(...inputs), outputs: ev(...outputs), graph: { nodes: { in: node('in'), out: node('out'), ...graph.nodes }, wires: graph.wires } });
const chan = (more: Partial<Channel> = {}): Channel => ({ name: 'n', kind: 'number', start: 0, min: 0, max: 100, of: 'table', write: 'all', ...more });
const proj = (root: Graph, more: { blocks?: Part[]; pucks?: Part[]; channels?: Record<string, Channel> } = {}): Project => ({
  format: 1, name: 'p', root, blocks: Object.fromEntries((more.blocks ?? []).map(b => [b.id, b])), pucks: Object.fromEntries((more.pucks ?? []).map(b => [b.id, b])),
  channels: Object.fromEntries(Object.entries(more.channels ?? {}).map(([k, c]) => [k, { ...c, name: k }])), room: { format: 1, outputs: {} },
});
const is = (channel: string, value: Value, more: object = {}): Cond => ({ all: [{ channel, op: 'is', value, ...more }] });
const above = (channel: string, value: Value, more: object = {}): Cond => ({ all: [{ channel, op: 'above', value, ...more }] });

/** One visit that is being played. */
class Play {
  p: Project; v: Visit; orders: string[]; log: StepResult['log'];
  constructor(p: Project) { this.p = p; const r = startVisit(p, 0); this.v = r.visit; this.orders = r.orders.map(line); this.log = r.log; }
  do(i: Input): this { const r = step(this.p, this.v, i); this.v = r.visit; this.orders = r.orders.map(line); this.log = r.log; return this; }
  fire(t: number, run: number, n: string, pin = 'Pressed'): this { return this.do({ t, kind: 'fired', run, node: n, pin }); }
  time(t: number): this { return this.do({ t, kind: 'time' }); }
  hand(t: number, channel: string, value: Value, puck?: 1 | 2): this { return this.do({ t, kind: 'writes', writes: [{ channel, value, ...(puck ? { puck } : {}), author: { by: 'hand', ...(puck ? { puck } : {}) } }] }); }
  puck(t: number, puck: 1 | 2, placed = true): this { return this.do({ t, kind: 'puck', puck, is: placed ? 'placed' : 'lifted' }); }
  at(k = '0/au'): string | undefined { return this.v.machines[k]?.at; }
  run(n: string, parent = 0): number { return Object.values(this.v.runs).find(r => r.node === n && r.parent === parent)?.id ?? -1; }
  has(kind: string): boolean { return this.log.some(l => l.kind === kind); }
}
const film = part('film', g({ tl: tl(), btn: btn() }, 'in.start > tl.Start; tl.Finished > out.finished; in.Go > tl.Start; btn.Pressed > out.Ping'), ['Go'], ['finished', 'Ping']);

test('time first: a timer due at the same moment as the input is played before it, at its own millisecond', () => {
  const p = proj(g({ btn: btn(), au: au('a', { a: {}, b: {}, c: {} }, [['a', 'b', { after: 100 }], ['a', 'c', { word: 'go' }], ['b', 'c', { word: 'go' }]]) }, 'btn.Pressed > au.go'));
  assert.equal(new Play(p).fire(99, 0, 'btn').at(), 'c');
  const x = new Play(p).fire(100, 0, 'btn');
  assert.equal(x.at(), 'c'); assert.equal(x.log.filter(l => l.kind === 'enter').length, 2, 'b, then c');
  assert.equal(new Play(p).time(5000).v.machines['0/au']!.since, 100);
});
test('all timers due at one millisecond are ready together: both look at the same picture', () => {
  const m = (to: string): GraphNode => au('a', { a: {}, b: { sets: [{ channel: 'n', add: 1 }] } }, [['a', to, { after: 100 }, is('n', 0)]]);
  const x = new Play(proj(g({ m1: m('b'), m2: m('b') }), { channels: { n: chan() } })).time(100);
  assert.deepEqual([x.at('0/m1'), x.at('0/m2'), x.v.channels.n], ['b', 'b', 2]);
});
test('one arrow for each machine: the first in ITS list that is ready and true', () => {
  const p = (c: number): Project => proj(g({ btn: btn(), au: au('a', { a: {}, b: {}, c: {} }, [['a', 'b', { word: 'go' }, is('n', 1)], ['a', 'c', { word: 'go' }], ['a', 'b', { word: 'go' }]]) }, 'btn.Pressed > au.go'), { channels: { n: chan({ start: c }) } });
  assert.equal(new Play(p(1)).fire(1, 0, 'btn').at(), 'b'); assert.equal(new Play(p(0)).fire(1, 0, 'btn').at(), 'c');
});
test('one tap moves two levels: the inner write counts, then the inner states are cleared', () => {
  const inside = mac('i', { i: {}, j: { sets: [{ channel: 'n', to: 7 }] } }, [['i', 'j', { word: 'go' }]]);
  const x = new Play(proj(g({ btn: btn(), au: au('a', { a: { inside }, b: {} }, [['a', 'b', { word: 'go' }]]) }, 'btn.Pressed > au.go'), { channels: { n: chan() } })).fire(1, 0, 'btn');
  assert.equal(x.at(), 'b'); assert.equal(x.v.channels.n, 7); assert.deepEqual(Object.keys(x.v.machines), ['0/au']);
});
test('after MAX_ROUNDS rounds the chain is cut and logged', () => {
  const chain = (n: number): Project => proj(g({ au: au('s0', Object.fromEntries(Array.from({ length: n + 1 }, (_, i) => [`s${i}`, {}])), Array.from({ length: n }, (_, i) => [`s${i}`, `s${i + 1}`, i ? { value: is('n', 0), already: true } : { after: 10 }])) }), { channels: { n: chan() } });
  const ok = new Play(chain(MAX_ROUNDS)).time(10), long = new Play(chain(MAX_ROUNDS + 1)).time(10);
  assert.deepEqual([ok.at(), ok.has('cut')], [`s${MAX_ROUNDS}`, false]); assert.deepEqual([long.at(), long.has('cut')], [`s${MAX_ROUNDS}`, true]);
});
test('after MAX_EVENTS events the chain is cut and logged; the input and what follows are not lost for ever', () => {
  // 30 blocks in 30 blocks: each tap is heard by 900 inner runs, and they send it round again.
  const names = Array.from({ length: 30 }, (_, i) => `b${i}`), many = (use: string): Record<string, GraphNode> => Object.fromEntries(names.map(n => [n, node(use)])), all = (from: string): string => names.map(n => `${from} > ${n}.Go`).join(';');
  const leaf = part('leaf', g({ t: tl() }, 'in.Go > t.Start; in.Go > out.Ping'), ['Go'], ['Ping']), mid = part('mid', g(many('block:leaf'), `${all('in.Go')};${names.map(n => `${n}.Ping > out.Ping`).join(';')}`), ['Go'], ['Ping']);
  const x = new Play(proj(g({ btn: btn(), ...many('block:mid') }, `${all('btn.Pressed')};${names.map(n => all(`${n}.Ping`)).join(';')}`), { blocks: [mid, leaf] })).fire(1, 0, 'btn');
  assert.ok(x.has('cut')); assert.ok(x.orders.length > 900 && x.orders.length <= MAX_EVENTS, `${x.orders.length} orders`);
  assert.ok(x.fire(2, 0, 'btn').orders.length > 900, 'the next input has its own events');
});
test('at most MAX_DEPTH levels inside each other; a finish climbs through all of them without a cut', () => {
  // Each block plays the next one and finishes when it has finished.
  const tower = (n: number): Project => { const blocks = Array.from({ length: n }, (_, i) => part(`p${i}`, i === n - 1 ? g({ btn: btn() }, 'btn.Pressed > out.finished') : g({ k: node(`block:p${i + 1}`), au: au('a', { a: { play: 'k' }, b: { end: true } }, [['a', 'b', { block: 'finished' }]]) }, 'au.finished > out.finished'))); return proj(g({ k: node('block:p0'), au: au('a', { a: { play: 'k' }, b: {} }, [['a', 'b', { block: 'finished' }]]) }), { blocks }); };
  const ok = new Play(tower(MAX_DEPTH)); assert.equal(Object.keys(ok.v.runs).length, MAX_DEPTH + 1); assert.ok(!ok.has('refused'));
  ok.fire(1, MAX_DEPTH, 'btn'); assert.equal(ok.at(), 'b'); assert.ok(!ok.has('cut'));
  const high = new Play(tower(MAX_DEPTH + 1)); assert.equal(Object.keys(high.v.runs).length, MAX_DEPTH + 1); assert.ok(high.has('refused'));
  let m = mac('a', { a: {} }); for (let i = 0; i < MAX_DEPTH + 5; i++) m = mac('a', { a: { inside: m } });
  const states = new Play(proj(g({ au: node('automata', { machine: m }) }))); assert.equal(Object.keys(states.v.machines).length, MAX_DEPTH + 1); assert.ok(states.has('refused'));
});
test('two events born in different places are two, even in the same round', () => {
  const b = part('b', g({ t: tl() }, 'in.start > out.Ping'), [], ['Ping']), x = new Play(proj(g({ b1: node('block:b'), b2: node('block:b'), t: tl() }, 'b1.Ping > t.Start; b2.Ping > t.Start'), { blocks: [b] }));
  assert.deepEqual(x.orders, ['0 newVisit', '0 start 1', '0 start 2', '0 event 0 t.Start', '0 event 0 t.Start']);
});
test('after a chain that was cut, the timers of the step stop; the next steps play the others at their own time', () => {
  // `ring` runs round for ever from 10 on; `other` has a timer at 20.
  const p = proj(g({ ring: au('w', { w: {}, a: {}, b: {} }, [['w', 'a', { after: 10 }], ['a', 'b', { value: is('n', 0), already: true }], ['b', 'a', { value: is('n', 0), already: true }]]), other: au('a', { a: {}, b: {} }, [['a', 'b', { after: 20 }]]) }), { channels: { n: chan() } });
  const x = new Play(p).time(1000); assert.ok(x.has('cut')); assert.equal(x.at('0/other'), 'a');
  for (let i = 0; i < 3; i++) x.time(1000); assert.equal(x.at('0/other'), 'b'); assert.equal(x.v.machines['0/other']!.since, 20); assert.equal(x.v.now, 1000);
});
test('in one round the same event reaches the same input once, by however many wires', () => {
  const two = part('two', g({}, 'in.A > out.Ping; in.B > out.Ping'), ['A', 'B'], ['Ping']);
  const p = proj(g({ btn: btn(), t: tl(), b: node('block:two') }, 'btn.Pressed > b.A; btn.Pressed > b.B; b.Ping > t.Start; btn.Pressed > t.Start; btn.Pressed > t.Start'), { blocks: [two] });
  assert.deepEqual(new Play(p).fire(1, 0, 'btn').orders, ['1 event 0 t.Start', '1 event 0 t.Start'], 'one directly, one a round or two later through the block');
  const q = proj(g({ x: node('block:film'), y: node('block:film'), btn: btn(), t: tl(), au: au('a', { a: {}, b: { sets: [{ channel: 'n', add: 1 }] } }, [['a', 'b', { word: 'go' }], ['b', 'b', { word: 'go' }]]) }, 'btn.Pressed > x.Go; btn.Pressed > y.Go; x.Ping > t.Start; y.Ping > t.Start; x.Ping > au.go; y.Ping > au.go'), { blocks: [part('film', g({}, 'in.Go > out.Ping'), ['Go'], ['Ping'])], channels: { n: chan() } });
  const y = new Play(q).fire(1, 0, 'btn'); assert.deepEqual(y.orders, ['1 event 0 t.Start']); assert.equal(y.v.channels.n, 1);
});
test('runs are compared as numbers: run 10 moves after run 9', () => {
  const b = part('b', g({ au: au('a', { a: {}, b: {} }, [['a', 'b', { word: 'go' }]]) }, 'in.Go > au.go'), ['Go']);
  const nodes: Record<string, GraphNode> = { btn: btn() }; let w = '';
  for (let i = 0; i < 12; i++) { const id = `b${String.fromCharCode(97 + i)}`; nodes[id] = node('block:b'); w += `btn.Pressed > ${id}.Go;`; }
  const x = new Play(proj(g(nodes, w), { blocks: [b] })).fire(1, 0, 'btn');
  assert.deepEqual(x.log.filter(l => l.kind === 'enter').map(l => l.machine), Array.from({ length: 12 }, (_, i) => `${i + 1}/au`));
});
test('events: between two ordinary nodes, with their data, also through In and Out; one order each', () => {
  const b = part('b', g({ t2: tl() }, 'in.Go > t2.Start; in.Go > out.Ping'), ['Go'], ['Ping']);
  const p = proj(g({ btn: btn(), t1: tl(), b: node('block:b'), last: tl() }, 'btn.Pressed > t1.Start; btn.Pressed > b.Go; b.Ping > last.Start'), { blocks: [b] }), x = new Play(p);
  const r = step(p, x.v, { t: 5, kind: 'fired', run: 0, node: 'btn', pin: 'Pressed', data: 42 });
  assert.deepEqual(r.orders, [{ t: 5, kind: 'event', run: 0, node: 't1', pin: 'Start', data: 42 }, { t: 5, kind: 'event', run: 1, node: 't2', pin: 'Start', data: 42 }, { t: 5, kind: 'event', run: 0, node: 'last', pin: 'Start', data: 42 }]);
});
test('an event of a played block comes out of the Automata; into a block it goes to every run of the node; none: unheard', () => {
  const inside = mac('i', { i: { play: 'f' } });
  const p = proj(g({ btn: btn(), t: tl(), f: node('block:film'), au: au('a', { a: { play: 'f', inside }, b: {} }, [['a', 'b', { word: 'stop' }]]) }, 'au.Ping > t.Start; btn.Pressed > f.Go'), { blocks: [film] });
  const x = new Play(p); assert.equal(Object.keys(x.v.runs).length, 3, 'parent and inner state both play');
  assert.deepEqual(x.fire(1, 1, 'btn').orders, ['1 event 0 t.Start']);
  assert.deepEqual(x.fire(2, 0, 'btn').orders.sort(), ['2 event 1 tl.Start', '2 event 2 tl.Start']);
  x.do({ t: 3, kind: 'go', machine: '0/au', state: 'b' }).fire(4, 0, 'btn');
  assert.deepEqual(x.orders, []); assert.ok(x.has('unheard'));
});
test('a word reaches every active level; a word nobody waits for is logged', () => {
  const inside = mac('i', { i: {}, j: {} }, [['i', 'j', { word: 'in' }]]);
  const x = new Play(proj(g({ b1: btn(), b2: btn(), au: au('a', { a: { inside }, b: {} }, [['a', 'b', { word: 'out' }]]) }, 'b1.Pressed > au.in; b2.Pressed > au.out')));
  assert.equal(x.fire(1, 0, 'b1').at('0/au/a'), 'j'); assert.equal(x.at(), 'a');
  assert.ok(x.fire(2, 0, 'b1').has('unheard')); assert.equal(x.fire(3, 0, 'b2').at(), 'b');
});
test('reserved names: `start` as a word is a word like any other; `finished` of an Automata fires once, and only for its own first level', () => {
  const inside = mac('i', { i: { end: true } });
  const x = new Play(proj(g({ btn: btn(), t: tl(), au: au('a', { a: { inside }, b: { end: true } }, [['a', 'b', { word: 'start' }]]) }, 'btn.Pressed > au.start; au.finished > t.Start')));
  assert.deepEqual(x.orders, ['0 newVisit'], 'the end inside is not the end of the Automata');
  assert.deepEqual(x.fire(1, 0, 'btn').orders, ['1 event 0 t.Start']); assert.deepEqual(x.time(9999).orders, []);
});
test('the `finished` of a played block never leaves the Automata: it is only a reason', () => {
  const x = new Play(proj(g({ t: tl(), f: node('block:film'), au: au('a', { a: { play: 'f' }, b: {} }, [['a', 'b', { block: 'finished' }]]) }, 'au.finished > t.Start'), { blocks: [film] })).fire(5, 1, 'tl', 'Finished');
  assert.equal(x.at(), 'b'); assert.deepEqual(x.orders, ['5 stop 1']);
});
test('a block that no state plays runs with its graph and gives its outputs on its node', () => {
  const x = new Play(proj(g({ t: tl(), f: node('block:film') }, 'f.finished > t.Start'), { blocks: [film] }));
  assert.deepEqual(x.orders, ['0 newVisit', '0 start 1', '0 event 1 tl.Start']); assert.deepEqual(x.fire(5, 1, 'tl', 'Finished').orders, ['5 event 0 t.Start']);
  assert.equal(x.v.runs[1]!.by, undefined);
});
test('a part that contains itself is not started, and it is logged', () => {
  const a = part('a', g({ b: node('block:b') })), b = part('b', g({ a: node('block:a') }));
  const x = new Play(proj(g({ a: node('block:a') }), { blocks: [a, b] }));
  assert.ok(Object.keys(x.v.runs).length <= 3); assert.ok(x.has('refused'));
});
test('a run started and stopped in the same round gives no order, and its events are late', () => {
  const inside = mac('i', { i: {}, j: { play: 'f' } }, [['i', 'j', { word: 'go' }]]);
  const x = new Play(proj(g({ btn: btn(), f: node('block:film'), au: au('a', { a: { inside }, b: {} }, [['a', 'b', { word: 'go' }]]) }, 'btn.Pressed > au.go'), { blocks: [film] })).fire(1, 0, 'btn');
  assert.deepEqual(x.orders, []); assert.deepEqual(Object.keys(x.v.runs), ['0']); assert.ok(x.has('late'));
});

// --- the table, row by row
test('row: two Automata play the same block node: each has its own run', () => {
  const m = (): GraphNode => au('a', { a: { play: 'f' }, b: {} }, [['a', 'b', { block: 'finished' }]]);
  const x = new Play(proj(g({ f: node('block:film'), m1: m(), m2: m() }), { blocks: [film] }));
  assert.deepEqual([x.v.runs[1]!.by, x.v.runs[2]!.by], ['0/m1', '0/m2']);
  x.fire(5, 2, 'tl', 'Finished'); assert.deepEqual([x.at('0/m1'), x.at('0/m2')], ['a', 'b']); assert.deepEqual(x.orders, ['5 stop 2']);
});
test('row: after a block is left, an event from it does nothing and is logged late', () => {
  const x = new Play(autumn()).puck(1, 1).fire(2, 2, 'start'); assert.equal(x.at('0/logic'), 'day');
  const before = x.v; x.fire(3, 1, 'lfo', 'Wave');
  assert.ok(x.has('late')); assert.deepEqual({ ...x.v, now: 0 }, { ...before, now: 0 }); assert.deepEqual(x.orders, []);
});
test('row: finished and time are remembered while the condition is false, a word never; leaving forgets', () => {
  const one = (when: Arrow['when'], more: St = {}): Play => new Play(proj(g({ btn: btn(), f: node('block:film'), au: au('a', { a: more, b: {} }, [['a', 'b', when, is('n', 1)], ['a', 'a', { word: 'again' }]]), b2: btn() }, 'btn.Pressed > au.go; b2.Pressed > au.again'), { blocks: [film], channels: { n: chan() } }));
  const inside = mac('i', { i: {}, j: { end: true } }, [['i', 'j', { after: 5 }]]);
  assert.equal(one({ block: 'finished' }, { play: 'f' }).fire(5, 1, 'tl', 'Finished').hand(50, 'n', 1).at(), 'b');
  assert.equal(one({ states: 'finished' }, { inside }).time(5).hand(50, 'n', 1).at(), 'b');
  assert.equal(one({ after: 5 }).time(20).hand(50, 'n', 1).at(), 'b');
  assert.equal(one({ word: 'go' }).fire(5, 0, 'btn').hand(50, 'n', 1).at(), 'a');
  assert.equal(one({ block: 'finished' }, { play: 'f' }).fire(5, 1, 'tl', 'Finished').fire(6, 0, 'b2').hand(50, 'n', 1).at(), 'a');
});
test('row: a state that plays a block AND has states inside has two separate arrows', () => {
  const inside = mac('i', { i: {}, j: { end: true } }, [['i', 'j', { after: 50 }]]);
  const p = proj(g({ f: node('block:film'), au: au('a', { a: { play: 'f', inside }, b: {}, c: {} }, [['a', 'b', { block: 'finished' }], ['a', 'c', { states: 'finished' }]]) }), { blocks: [film] });
  assert.equal(new Play(p).fire(5, 1, 'tl', 'Finished').at(), 'b'); assert.equal(new Play(p).time(50).at(), 'c');
});
test('row: a condition already true on arrival does not count, until it was false; "also if already true" counts once for each entry', () => {
  const p = (already: boolean): Project => proj(g({ au: au('a', { a: {}, b: { sets: [{ channel: 'k', add: 1 }] } }, [['a', 'b', { value: is('n', 1), ...(already ? { already: true as const } : {}) }], ['b', 'a', { after: 10 }]]) }), { channels: { n: chan({ start: 1 }), k: chan() } });
  const x = new Play(p(false)); assert.equal(x.time(100).at(), 'a'); assert.equal(x.hand(101, 'n', 0).at(), 'a'); assert.equal(x.hand(102, 'n', 1).at(), 'b');
  const y = new Play(p(true)); assert.equal(y.at(), 'b'); assert.equal(y.time(35).v.channels.k, 4, 'at 0, 10, 20 and 30');
});
test('row: we look at the end of the round of arrival, after the writes of ALL machines', () => {
  // m1 arrives in b in the same round as m2 makes the condition true: it was true at the end, so it does not count.
  const x = new Play(proj(g({ btn: btn(), m1: au('a', { a: {}, b: {}, c: {} }, [['a', 'b', { word: 'go' }], ['b', 'c', { value: is('n', 1) }]]), m2: au('a', { a: {}, b: { sets: [{ channel: 'n', to: 1 }] } }, [['a', 'b', { word: 'go' }]]) }, 'btn.Pressed > m1.go; btn.Pressed > m2.go'), { channels: { n: chan() } })).fire(1, 0, 'btn');
  assert.deepEqual([x.at('0/m1'), x.at('0/m2')], ['b', 'b']);
});
test('row: an arrow back to the same state restarts everything', () => {
  const inside = mac('i', { i: {}, j: {} }, [['i', 'j', { after: 10 }]]);
  const x = new Play(proj(g({ btn: btn(), f: node('block:film'), au: au('a', { a: { play: 'f', inside, sets: [{ channel: 'n', add: 1 }] }, b: {} }, [['a', 'a', { word: 'go' }], ['a', 'b', { after: 100 }]]) }, 'btn.Pressed > au.go'), { blocks: [film], channels: { n: chan() } })).time(20).fire(50, 0, 'btn');
  assert.deepEqual([x.at('0/au/a'), x.v.channels.n, x.orders], ['i', 2, ['50 stop 1', '50 start 2', '50 event 2 tl.Start']]);
  assert.equal(x.time(149).at(), 'a'); assert.equal(x.time(150).at(), 'b');
});
test('row: several writes in one frame: nodes first (run, node, own order), then hands; the last wins', () => {
  const p = proj(g({ f: node('block:film'), e: node('block:film') }), { blocks: [film], channels: { n: chan() } }), x = new Play(p);
  const by = (run: number, n: string, value: number): Write => ({ channel: 'n', value, author: { by: 'node', run, node: n } }), hand = (value: number): Write => ({ channel: 'n', value, author: { by: 'hand' } });
  const end = (...writes: Write[]): Value | undefined => step(p, x.v, { t: 1, kind: 'writes', writes }).visit.channels.n;
  assert.equal(end(hand(1), by(0, 'z', 2)), 1); assert.equal(end(hand(1), hand(2)), 2); assert.equal(end(by(1, 'a', 1), by(0, 'z', 2)), 1);
  assert.equal(end(by(0, 'b', 1), by(0, 'a', 2)), 1); assert.equal(end(by(0, 'a', 1), by(0, 'a', 2)), 2); assert.equal(end(by(0, 'a', 1), by(0, 'B', 2)), 1, 'character by character: B is before a');
});
test('row: the writes of a frame are ordered by run number, not by text', () => {
  const nodes: Record<string, GraphNode> = {}; for (let i = 0; i < 11; i++) nodes[`b${i}`] = node('block:film');
  const p = proj(g(nodes), { blocks: [film], channels: { n: chan() } }), by = (run: number): Write => ({ channel: 'n', value: run, author: { by: 'node', run, node: 'a' } });
  assert.equal(step(p, new Play(p).v, { t: 1, kind: 'writes', writes: [by(10), by(9), by(2)] }).visit.channels.n, 10);
});
test('row: two states write one channel in one round: those left again first, then from outside to inside', () => {
  const set = (to: number): St['sets'] => [{ channel: 'n', to }];
  const outerInner = proj(g({ au: au('a', { a: { sets: set(1), inside: mac('i', { i: { sets: set(2), inside: mac('k', { k: { sets: set(3) } }) } }) } }) }), { channels: { n: chan() } });
  assert.equal(new Play(outerInner).v.channels.n, 3);
  const left = proj(g({ btn: btn(), au: au('a', { a: { inside: mac('i', { i: {}, j: { sets: set(9) } }, [['i', 'j', { word: 'go' }]]) }, b: { sets: set(1) } }, [['a', 'b', { word: 'go' }]]) }, 'btn.Pressed > au.go'), { channels: { n: chan() } });
  assert.equal(new Play(left).fire(1, 0, 'btn').v.channels.n, 1);
  const equals = proj(g({ b: au('a', { a: { sets: set(1) } }), a: au('a', { a: { sets: set(2) } }), B: au('a', { a: { sets: set(3) } }) }), { channels: { n: chan() } });
  assert.equal(new Play(equals).v.channels.n, 1, 'B, a, b: the last one wins');
  const block = part('b', g({ z: au('a', { a: { sets: set(5) } }) }));
  assert.equal(new Play(proj(g({ b: node('block:b'), z: au('a', { a: { play: 'b', sets: set(1) } }) }), { blocks: [block], channels: { n: chan() } })).v.channels.n, 5, 'the block is inside the state that plays it');
});
test('row: a channel locked for the logic: node and hand refused and logged, a state writes it', () => {
  const p = proj(g({ au: au('a', { a: { sets: [{ channel: 'n', add: 4 }] } }) }), { channels: { n: chan({ write: 'logic' }) } }), x = new Play(p);
  assert.equal(x.v.channels.n, 4); assert.equal(x.hand(1, 'n', 9).v.channels.n, 4); assert.ok(x.has('refused'));
  x.do({ t: 2, kind: 'writes', writes: [{ channel: 'n', value: 9, author: { by: 'node', run: 0, node: 'z' } }] }); assert.equal(x.v.channels.n, 4); assert.ok(x.has('refused'));
});
test('row: a value outside the limits comes back to the limit, and is logged, from a hand or a state', () => {
  const x = new Play(proj(g({ au: au('a', { a: { sets: [{ channel: 'n', add: -5 }] } }) }), { channels: { n: chan({ min: 0, max: 10, start: 3 }) } }));
  assert.equal(x.v.channels.n, 0); assert.ok(x.has('clamped'));
  assert.equal(x.hand(1, 'n', 11).v.channels.n, 10); assert.ok(x.has('clamped')); assert.equal(x.hand(2, 'n', 10).v.channels.n, 10); assert.ok(!x.has('clamped'));
});
test('row: above and below on something that is not a number are false', () => {
  for (const op of ['above', 'below'] as const) for (const [value, now] of [[1, 'b'], ['a', 5], [null, 1], [0, null]] as [Value, Value][]) {
    const x = new Play(proj(g({ au: au('a', { a: {}, b: {} }, [['a', 'b', { value: { all: [{ channel: 'n', op, value }] }, already: true }]]) }), { channels: { n: { name: 'n', kind: 'text', start: now, of: 'table', write: 'all' } } }));
    assert.equal(x.at(), 'a', `${now} ${op} ${value}`);
  }
});
test('conditions: all, any, is and not, on any kind of value', () => {
  const test1 = (c: Cond, start: Value): boolean => new Play(proj(g({ au: au('a', { a: {}, b: {} }, [['a', 'b', { value: c, already: true }]]) }), { channels: { n: { name: 'n', kind: 'point', start, of: 'table', write: 'all' }, m: chan({ start: 2 }) } })).at() === 'b';
  assert.ok(test1(is('n', { x: 1, y: 2 }), { y: 2, x: 1 })); assert.ok(!test1({ all: [{ channel: 'n', op: 'not', value: { x: 1, y: 2 } }] }, { x: 1, y: 2 })); assert.ok(test1(is('n', 'a'), 'a')); assert.ok(!test1(is('n', '1'), 1));
  const lines = [{ channel: 'm', op: 'above', value: 1 }, { channel: 'm', op: 'below', value: 1 }] as const;
  assert.ok(test1({ any: [...lines] }, 0)); assert.ok(!test1({ all: [...lines] }, 0)); assert.ok(!test1(above('m', 2), 0));
});
test('row: a new visit: its order first, channels back except those kept, all runs stop, numbers go on, the puck stays', () => {
  const p = autumn(); p.channels.hour!.keep = true;
  const x = new Play(p).puck(1, 1).hand(2, 'hour', 20).hand(2, 'speed', 3).fire(3, 2, 'start'), next = x.v.nextRun;
  assert.equal(x.at('0/logic'), 'eve'); x.do({ t: 10, kind: 'newVisit' });
  assert.equal(x.orders[0], '10 newVisit'); assert.deepEqual(x.orders.slice(1, 3).sort(), ['10 stop 2', '10 stop 3']);
  assert.deepEqual([x.v.channels.hour, x.v.channels.speed, x.at('0/logic'), x.v.visit], [20, 0.5, 'rest', 2]);
  assert.ok(x.v.pucks[1]!.here); assert.ok(x.v.pucks[1]!.run! >= next); assert.ok(Object.keys(x.v.runs).every(r => r === '0' || +r >= next)); assert.equal(x.v.now, 10);
  assert.ok(x.fire(11, 3, 'tl', 'Finished').has('late'));
});

// --- pucks
const menuPart = (more: Record<string, GraphNode> = {}, w = ''): Part => part('ui', g({ btn: btn(), pages: au('a', { a: {}, b: {} }, [['a', 'b', { word: 'go' }]]), ...more }, `btn.Pressed > pages.go; btn.Pressed > out.Ping;${w}`), [], ['Ping']);
test('row: a puck placed starts its UI, lifted stops it and clears its channels; twice or not here: nothing', () => {
  const x = new Play(proj(g({ pk: node('puck:ui') }), { pucks: [menuPart()], channels: { c: chan({ of: 'puck', start: 3 }) } }));
  assert.deepEqual(x.puck(1, 1, false).orders, []); assert.deepEqual(x.puck(2, 1).orders, ['2 start 1']); assert.equal(x.v.runs[1]!.puck, 1);
  x.hand(3, 'c', 8, 1); assert.equal(x.v.pucks[1]!.channels.c, 8);
  assert.deepEqual(x.puck(4, 1).orders, []); assert.equal(x.v.pucks[1]!.channels.c, 8);
  assert.deepEqual(x.puck(5, 1, false).orders, ['5 stop 1']); assert.equal(x.v.pucks[1]!.here, false); assert.deepEqual(x.puck(6, 1, false).orders, []);
  x.hand(6, 'c', 9, 1); assert.ok(x.has('refused')); assert.deepEqual(x.v.pucks[1]!.channels, {}, 'a hand cannot write a puck that has left');
  assert.deepEqual(x.puck(7, 1).orders, ['7 start 2']); assert.equal(x.v.pucks[1]!.channels.c ?? 3, 3);
});
test('row: two pucks with the same UI never hear each other; both reach the project', () => {
  const x = new Play(proj(g({ pk: node('puck:ui'), t: tl() }, 'pk.Ping > t.Start'), { pucks: [menuPart()] })).puck(1, 1).puck(2, 2);
  assert.deepEqual(x.fire(3, 1, 'btn').orders, ['3 event 0 t.Start']); assert.deepEqual([x.at('1/pages'), x.at('2/pages')], ['b', 'a']);
  assert.deepEqual(x.fire(4, 2, 'btn').orders, ['4 event 0 t.Start']);
});
test('a puck node with a number is the UI of that puck only', () => {
  const x = new Play(proj(g({ one: node('puck:ui', { puck: 1 }), two: node('puck:other', { puck: 2 }) }), { pucks: [menuPart(), { ...menuPart(), id: 'other' }] })).puck(1, 2);
  assert.deepEqual(Object.values(x.v.runs).filter(r => r.puck).map(r => [r.puck, r.node, r.part]), [[2, 'two', 'puck:other']]);
});
test('row: which puck is this: around a puck, the nearest one above, also from a block inside its UI', () => {
  const deep = part('deep', g({ d: au('a', { a: { sets: [{ channel: 'c', add: 5 }] } }) }));
  const x = new Play(proj(g({ pk: node('puck:ui') }), { blocks: [deep], pucks: [menuPart({ inner: node('block:deep') })], channels: { c: chan({ of: 'puck' }) } })).puck(1, 1).puck(2, 2).hand(3, 'c', 50, 1);
  assert.deepEqual([x.v.pucks[1]!.channels.c, x.v.pucks[2]!.channels.c], [50, 5]);
});
test('row: a new visit gives the channels of a puck their first value again, except those kept', () => {
  const x = new Play(proj(g({ pk: node('puck:ui') }), { pucks: [menuPart()], channels: { c: chan({ of: 'puck', start: 3 }), k: chan({ of: 'puck', keep: true }) } })).puck(1, 1).hand(2, 'c', 8, 1).hand(2, 'k', 9, 1).do({ t: 3, kind: 'newVisit' });
  assert.deepEqual(x.v.pucks[1], { here: true, run: 2, channels: { c: 3, k: 9 } });
});
test('row: this puck, read and written by a state of a block two levels inside its UI', () => {
  const low = part('low', g({ d: au('a', { a: {}, b: { sets: [{ channel: 'c', add: 5 }] } }, [['a', 'b', { value: is('c', 1) }]]) })), mid = part('mid', g({ low: node('block:low') }));
  const x = new Play(proj(g({ pk: node('puck:ui') }), { blocks: [low, mid], pucks: [menuPart({ inner: node('block:mid') })], channels: { c: chan({ of: 'puck' }) } })).puck(1, 1).puck(2, 2).hand(3, 'c', 1, 2);
  assert.deepEqual([x.v.pucks[1]!.channels.c, x.v.pucks[2]!.channels.c], [0, 6]);
});
test('row: outside a puck: a state writes every puck here, a node without a number is refused', () => {
  const p = proj(g({ btn: btn(), pk: node('puck:ui'), au: au('a', { a: {}, b: { sets: [{ channel: 'c', to: 7 }] } }, [['a', 'b', { word: 'go' }]]) }, 'btn.Pressed > au.go'), { pucks: [menuPart()], channels: { c: chan({ of: 'puck' }) } });
  const both = new Play(p).puck(1, 1).puck(2, 2).fire(3, 0, 'btn'); assert.deepEqual([both.v.pucks[1]!.channels.c, both.v.pucks[2]!.channels.c], [7, 7]);
  const one = new Play(p).puck(1, 2).fire(3, 0, 'btn'); assert.equal(one.v.pucks[2]!.channels.c, 7); assert.equal(one.puck(4, 1).v.pucks[1]!.channels.c ?? 0, 0);
  const n = (puck?: 1 | 2): Write => ({ channel: 'c', value: 9, ...(puck ? { puck } : {}), author: { by: 'node', run: 0, node: 'z' } });
  one.do({ t: 5, kind: 'writes', writes: [n()] }); assert.ok(one.has('refused')); assert.equal(one.v.pucks[2]!.channels.c, 7);
  one.do({ t: 6, kind: 'writes', writes: [n(2)] }); assert.equal(one.v.pucks[2]!.channels.c, 9);
});
test('row: conditions on a puck channel: every combination of who and pucks here, against a plain table', () => {
  // Root: any and every look at the pucks that are here; with none, false, also *not*. In the UI of puck 1: this, other.
  type Who = 'this' | 'other' | 'any' | 'every' | undefined;
  const look = (inUi: boolean, who: Who, op: 'is' | 'not', c1: number | null, c2: number | null): boolean => {
    const m = au('a', { a: {}, b: {} }, [['a', 'b', { word: 'go' }, { all: [{ channel: 'c', op, value: 1, ...(who ? { who } : {}) }] }]]);
    const p = proj(g({ btn: btn(), pk: node('puck:ui'), ...(inUi ? {} : { m }) }, inUi ? '' : 'btn.Pressed > m.go'), { pucks: [menuPart(inUi ? { m } : {}, inUi ? 'btn.Pressed > m.go' : '')], channels: { c: chan({ of: 'puck' }) } }), x = new Play(p);
    if (c1 !== null) x.puck(1, 1).hand(1, 'c', c1, 1);
    if (c2 !== null) x.puck(2, 2).hand(2, 'c', c2, 2);
    const run = inUi ? x.v.pucks[1]!.run! : 0;
    return x.fire(3, run, 'btn').at(`${run}/m`) === 'b';
  };
  for (const op of ['is', 'not'] as const) for (const c1 of [null, 0, 1]) for (const c2 of [null, 0, 1]) {
    const ok = (c: number): boolean => op === 'is' ? c === 1 : c !== 1, here = [c1, c2].filter(c => c !== null), t = `${op} ${c1} ${c2}`;
    assert.equal(look(false, 'any', op, c1, c2), here.some(ok), `any ${t}`); assert.equal(look(false, undefined, op, c1, c2), here.some(ok), `default outside ${t}`);
    assert.equal(look(false, 'every', op, c1, c2), here.length > 0 && here.every(ok), `every ${t}`);
    if (c1 === null) continue;
    assert.equal(look(true, 'this', op, c1, c2), ok(c1), `this ${t}`); assert.equal(look(true, undefined, op, c1, c2), ok(c1), `default inside ${t}`);
    assert.equal(look(true, 'other', op, c1, c2), c2 !== null && ok(c2), `other ${t}`);
    assert.equal(look(true, 'any', op, c1, c2), here.some(ok)); assert.equal(look(true, 'every', op, c1, c2), here.every(ok));
  }
});
test('a puck that comes or goes can make a condition true', () => {
  const x = new Play(proj(g({ pk: node('puck:ui'), au: au('a', { a: {}, b: {} }, [['a', 'b', { value: is('c', 0, { who: 'every' }) }]]) }), { pucks: [menuPart()], channels: { c: chan({ of: 'puck' }) } }));
  assert.equal(x.at(), 'a'); assert.equal(x.puck(1, 1).at(), 'b');
});
test('row: go to this state now: a normal entry; a machine that is not active, or a state that is not there: refused', () => {
  const x = new Play(autumn()).do({ t: 5, kind: 'go', machine: '0/logic', state: 'day' });
  assert.deepEqual(x.orders, ['5 stop 1', '5 start 2', '5 event 2 tl.Start']); assert.equal(x.v.machines['0/logic']!.since, 5);
  const v = x.v; for (const [machine, state] of [['9/au', 'ask'], ['0/logic/day', 'x'], ['0/logic', 'nowhere']] as const) { x.do({ t: 6, kind: 'go', machine, state }); assert.ok(x.has('refused')); assert.deepEqual(x.v.machines, v.machines); }
});

// --- editing while it runs
const edit = (x: Play, t: number, change: (p: Project) => void): Play => { const p = structuredClone(x.p); change(p); x.p = p; return x.do({ t, kind: 'edited' }); };
const slow = (): Project => proj(g({ btn: btn(), f: node('block:film'), h: node('block:film'), au: au('a', { a: { play: 'f' }, b: {}, c: {} }, [['a', 'b', { after: 1000 }], ['a', 'c', { value: is('n', 1) }]]) }, 'btn.Pressed > au.go'), { blocks: [film], channels: { n: chan() } });
const mach = (p: Project): Machine => p.root.nodes.au!.machine!;
test('editing: what still has a meaning goes on, exactly', () => {
  const x = new Play(slow()).time(400), v = x.v; edit(x, 500, p => { mach(p).states.a!.name = 'New name'; p.root.nodes.btn!.at = [5, 5]; });
  assert.deepEqual(x.v, { ...v, now: 500 }); assert.deepEqual(x.orders, []);
  assert.equal(x.time(999).at(), 'a'); assert.equal(x.time(1000).at(), 'b');
});
test('editing: a state that is gone → the first state, logged', () => {
  const x = new Play(slow()).time(1000); assert.equal(x.at(), 'b');
  edit(x, 1500, p => { delete mach(p).states.b; mach(p).arrows = mach(p).arrows.filter(a => a.to !== 'b'); });
  assert.equal(x.at(), 'a'); assert.ok(x.has('edited')); assert.equal(x.v.machines['0/au']!.since, 1500); assert.equal(x.orders.filter(o => o.includes('start')).length, 1);
});
test('editing: a machine sent back to its start takes back the *finished* it had given', () => {
  const inside = mac('i', { i: {}, j: { end: true } }, [['i', 'j', { after: 5 }]]), gone = (m: Machine): void => { delete m.states.j; m.arrows = []; };
  const p = proj(g({ au: au('a', { a: { inside }, b: {} }, [['a', 'b', { states: 'finished' }, is('n', 1)]]) }), { channels: { n: chan() } });
  assert.equal(new Play(p).time(10).hand(20, 'n', 1).at(), 'b'); assert.equal(edit(new Play(p).time(10), 15, q => gone(mach(q).states.a!.inside!)).hand(20, 'n', 1).at(), 'a');
  const b = part('b', g({ z: node('automata', { machine: structuredClone(inside) }) }, 'z.finished > out.finished'));
  const q = proj(g({ b: node('block:b'), au: au('a', { a: { play: 'b' }, c: {} }, [['a', 'c', { block: 'finished' }, is('n', 1)]]) }), { blocks: [b], channels: { n: chan() } });
  assert.equal(new Play(q).time(10).hand(20, 'n', 1).at(), 'c'); assert.equal(edit(new Play(q).time(10), 15, e => gone(e.blocks.b!.graph.nodes.z!.machine!)).hand(20, 'n', 1).at(), 'a');
});
test('editing: a reset takes back only the finished that this Automata gave', () => {
  const m = (): GraphNode => au('i', { i: {}, j: { end: true } }, [['i', 'j', { after: 5 }]]), b = part('b', g({ y: m(), z: m() }, 'y.finished > out.finished; z.finished > out.finished'));
  const p = proj(g({ b: node('block:b'), au: au('a', { a: { play: 'b' }, c: {} }, [['a', 'c', { block: 'finished' }, is('n', 1)]]) }), { blocks: [b], channels: { n: chan() } });
  const reset = (q: Project, n: string): void => { const k = q.blocks.b!.graph.nodes[n]!.machine!; delete k.states.j; k.arrows = []; };
  const x = new Play(p).time(10); assert.deepEqual([...x.v.machines['0/au']!.blockFinished!].sort(), ['y', 'z']);
  edit(x, 11, q => reset(q, 'z')); assert.deepEqual(x.v.machines['0/au']!.blockFinished, ['y']); const one = x.v;
  assert.equal(x.hand(12, 'n', 1).at(), 'c');
  x.v = one; edit(x, 12, q => reset(q, 'y')); assert.equal(x.v.machines['0/au']!.blockFinished, undefined, 'never an empty list'); assert.equal(x.hand(13, 'n', 1).at(), 'a');
});
test('editing: the block of the active state changed: the old run stops, the new one starts, the state goes on', () => {
  const x = new Play(slow()).time(400), old = x.run('f'); edit(x, 500, p => { mach(p).states.a!.play = 'h'; });
  assert.equal(x.run('f') === old, false); assert.equal(x.v.runs[x.run('h')]!.by, '0/au'); assert.ok(x.orders.includes(`500 stop ${old}`)); assert.ok(x.orders.includes(`500 start ${x.run('h')}`));
  assert.equal(x.time(1000).at(), 'b', 'the time of the state still counts from the arrival');
});
test('editing: a new time arrow counts from the edit (field `added`), the old ones from the arrival; leaving forgets it', () => {
  const add = (p: Project): void => { mach(p).arrows.unshift({ id: 'nw', from: 'a', to: 'c', when: { after: 100 } }); };
  const x = edit(new Play(slow()).time(400), 500, add);
  assert.equal(x.at(), 'a'); assert.deepEqual(x.v.machines['0/au']!.added, { nw: 500 });
  edit(x, 550, () => {}); assert.deepEqual(x.v.machines['0/au']!.added, { nw: 500 }, 'a second edit does not start it again');
  const saved = JSON.parse(JSON.stringify(x.v)) as Visit; assert.equal(x.time(599).at(), 'a'); assert.equal(x.time(600).at(), 'c'); assert.equal(x.v.machines['0/au']!.since, 600);
  assert.equal(step(x.p, saved, { t: 600, kind: 'time' }).visit.machines['0/au']!.at, 'c');
  const y = edit(new Play(slow()).time(400), 500, add).do({ t: 550, kind: 'go', machine: '0/au', state: 'a' });
  assert.equal(y.v.machines['0/au']!.added, undefined); assert.equal(y.time(649).at(), 'a'); assert.equal(y.time(650).at(), 'c');
  const late = edit(new Play(slow()).time(950), 960, add); assert.equal(late.time(1050).at(), 'b', 'the old arrow keeps its own time');
});
test('editing: every value condition is looked at again, without leaving; then it must become true', () => {
  const x = edit(new Play(slow()).time(10), 20, p => { const w = mach(p).arrows[1]!; w.when = { value: is('n', 0) }; });
  assert.equal(x.at(), 'a'); assert.equal(x.hand(30, 'n', 5).at(), 'a'); assert.equal(x.hand(40, 'n', 0).at(), 'c');
  const y = edit(new Play(slow()).time(10), 20, p => { mach(p).arrows.push({ id: 'nw', from: 'a', to: 'c', when: { value: is('n', 0) } }); });
  assert.equal(y.at(), 'a'); assert.equal(y.hand(30, 'n', 5).hand(40, 'n', 0).at(), 'c');
});
test('editing: a condition made true by the author does not make anything leave, now or when a timer was due just before', () => {
  // The same arrow x1 asks something else, already true: it must become false, then true. A timer of another machine is due before the edit.
  const base = slow(); base.root.nodes.o = au('a', { a: {}, b: {} }, [['a', 'b', { after: 15 }]]);
  const x = edit(new Play(base).time(10), 20, p => { mach(p).arrows[1]!.when = { value: is('n', 0) }; }); assert.deepEqual([x.at(), x.at('0/o')], ['a', 'b']);
  assert.equal(x.time(30).hand(31, 'n', 0).at(), 'a');
  const limit = edit(new Play(slow()).hand(10, 'n', 0), 20, p => { p.channels.n!.min = 1; }); assert.equal(limit.v.channels.n, 1); assert.equal(limit.at(), 'a', 'the limit moved by the author made it true'); assert.equal(limit.time(30).at(), 'a');
});
test('editing: a node that is gone takes its machines and runs with it; a new one starts', () => {
  const x = edit(new Play(slow()).time(10), 20, p => { delete p.root.nodes.au; });
  assert.deepEqual(x.v.machines, {}); assert.ok(x.orders.some(o => o.startsWith('20 stop')));
  edit(x, 30, p => { p.root.nodes.zz = au('q', { q: {}, r: {} }, [['q', 'r', { after: 5 }]]); });
  assert.equal(x.at('0/zz'), 'q'); assert.equal(x.time(34).at('0/zz'), 'q'); assert.equal(x.time(35).at('0/zz'), 'r');
});
test('editing: block, inside and part changed under an active state', () => {
  const add = edit(new Play(slow()).time(10), 20, p => { mach(p).states.a!.inside = mac('i', { i: { sets: [{ channel: 'n', add: 3 }] } }); });
  assert.deepEqual([add.at(), add.at('0/au/a'), add.v.channels.n, add.v.machines['0/au']!.since], ['a', 'i', 3, 0]);
  edit(add, 30, p => { delete mach(p).states.a!.inside; }); assert.deepEqual(Object.keys(add.v.machines), ['0/au']);
  const other = edit(new Play(slow()).time(10), 20, p => { p.blocks.o = part('o', g({})); p.root.nodes.h!.use = 'block:o'; });
  assert.deepEqual(other.orders, ['20 stop 2', '20 start 3']); assert.equal(other.v.runs[3]!.part, 'block:o'); assert.equal(other.run('f'), 1);
});
test('editing: the finished of a block or of states that are gone no longer counts', () => {
  const inside = mac('i', { i: { end: true } }), p = slow(); mach(p).states.a!.inside = inside;
  mach(p).arrows = [{ id: 'k', from: 'a', to: 'b', when: { block: 'finished' }, if: is('n', 1) }, { id: 's', from: 'a', to: 'c', when: { states: 'finished' }, if: is('n', 1) }];
  const done = (): Play => new Play(p).fire(5, 1, 'tl', 'Finished');
  assert.equal(done().hand(6, 'n', 1).at(), 'b');
  assert.equal(edit(done(), 6, q => { mach(q).states.a!.play = 'h'; }).hand(7, 'n', 1).at(), 'c', 'the new block has not finished, the states have');
  assert.equal(edit(done(), 6, q => { mach(q).states.a!.play = 'h'; delete mach(q).states.a!.inside; }).hand(7, 'n', 1).at(), 'a');
});
test('editing: channels follow the document: a new one gets its first value, one that is gone goes, limits hold', () => {
  const x = edit(new Play(slow()).hand(10, 'n', 50), 20, p => { p.channels.z = chan({ start: 9 }); p.channels.n!.max = 10; }); assert.deepEqual(x.v.channels, { n: 10, z: 9 }); assert.ok(x.has('clamped'));
  edit(x, 30, p => { delete p.channels.z; }); assert.deepEqual(x.v.channels, { n: 10 });
});
test('bad inputs are refused with a line in the log, and names of JavaScript are names like any other', () => {
  const x = new Play(slow()); for (const [c, v] of [['zz', 1], ['constructor', 1], ['n', 'abc'], ['n', NaN], ['n', Infinity]] as [string, Value][]) { x.hand(1, c, v); assert.ok(x.has('refused'), c); assert.deepEqual(x.v.channels, { n: 0 }); }
  assert.ok(x.fire(2, 0, 'nope').has('refused'));
  const p = proj(g({ constructor: btn(), toString: au('valueOf', { valueOf: {}, hasOwnProperty: { sets: [{ channel: 'constructor', add: 1 }] } }, [['valueOf', 'hasOwnProperty', { word: 'constructor' }]]) }, 'constructor.Pressed > toString.constructor'), { channels: { constructor: chan() } });
  const y = new Play(p).fire(1, 0, 'constructor'); assert.equal(y.at('0/toString'), 'hasOwnProperty'); assert.equal(y.v.channels.constructor, 1);
});

// --- limits
test('row: more than 1,000 timers in one step: cut and logged, the next steps play the others at their own time', () => {
  const p = proj(g({ au: au('a', { a: { sets: [{ channel: 'n', add: 1 }] }, b: { sets: [{ channel: 'n', add: 1 }] } }, [['a', 'b', { after: 1 }], ['b', 'a', { after: 1 }]]) }), { channels: { n: chan({ max: 1e9 }) } });
  const x = new Play(p).time(2500); assert.ok(x.has('cut')); assert.equal(x.v.channels.n, 1001); assert.equal(x.v.machines['0/au']!.since, 1000);
  for (let i = 0; i < 4; i++) x.time(2500);
  assert.deepEqual([x.v.channels.n, x.v.now, x.v.machines['0/au']!.since, x.has('cut')], [2501, 2500, 2500, false]);
});
test('row: a new visit begins at the moment of the input, even when more than 1,000 timers were waiting', () => {
  const p = proj(g({ btn: btn(), au: au('a', { a: {}, b: {} }, [['a', 'b', { after: 1 }], ['b', 'a', { after: 1 }]]) }));
  const x = new Play(p).do({ t: 5000, kind: 'newVisit' }); assert.equal(x.orders[0], '5000 newVisit'); assert.deepEqual([x.v.now, x.v.machines['0/au']!.since, x.at(), x.v.visit], [5000, 5000, 'a', 2]);
  assert.deepEqual(x.time(5000).orders, []); assert.equal(x.v.machines['0/au']!.since, 5000);
});
test('row: at most 1,000 runs at once, the next ones refused and logged', () => {
  const nodes = (use: string, n: number): Record<string, GraphNode> => Object.fromEntries(Array.from({ length: n }, (_, i) => [`n${i}`, node(use)]));
  const x = new Play(proj(g(nodes('block:b', 40)), { blocks: [part('b', g(nodes('block:c', 40))), part('c', g({}))] }));
  assert.equal(Object.keys(x.v.runs).length, 1000); assert.ok(x.has('refused'));
});
test('row: a project Automata that reaches an end stays there', () => {
  const x = new Play(proj(g({ f: node('block:film'), au: au('a', { a: {}, b: { end: true, play: 'f' } }, [['a', 'b', { after: 5 }]]) }), { blocks: [film] })).time(1e6);
  assert.deepEqual([x.at(), x.run('f')], ['b', 1]);
});

// ===== PART 3: whole visits =====
/** The autumn table with its films: a Timeline that gets Start fires Finished 10 s later. */
class Evening extends Play {
  films: { t: number; run: number }[] = []; path: string[] = [];
  private keep(): void { for (const o of this.orders) { const m = /^(\d+) event (\d+) tl\.Start$/.exec(o); if (m) this.films.push({ t: +m[1]! + 10000, run: +m[2]! }); } const s = this.at('0/logic')!; if (this.path.at(-1) !== s) this.path.push(s); }
  until(t: number): this { for (;;) { this.films.sort((a, b) => a.t - b.t); const f = this.films[0]; if (!f || f.t > t) break; this.films.shift(); this.fire(f.t, f.run, 'tl', 'Finished'); this.keep(); } this.time(t); this.keep(); return this; }
  tap(t: number, button: string, run = this.v.pucks[1]?.run ?? 0): this { this.until(t).fire(t, run, button); this.keep(); return this; }
}
test('story: a visit by day, with one wrong answer', () => {
  const x = new Evening(autumn()); x.until(5000).puck(5000, 1); x.tap(8000, 'start'); assert.equal(x.at('0/logic'), 'day');
  x.until(17999); assert.equal(x.at('0/logic'), 'day'); x.until(18000); assert.equal(x.at('0/logic'), 'quiz');
  const quiz = x.run('quiz'); x.tap(20000, 'circle', quiz); assert.equal(x.at(`${quiz}/au`), 'again');
  x.tap(21000, 'square', quiz); assert.equal(x.at(`${quiz}/au`), 'again', 'the answer is not heard during Again'); assert.equal(x.v.channels.score, 0);
  x.until(23000); assert.equal(x.at(`${quiz}/au`), 'ask'); x.tap(25000, 'square', quiz); assert.deepEqual([x.at(`${quiz}/au`), x.at(`${quiz}/au/ok`), x.v.channels.score], ['ok', 'p1', 1]);
  x.until(28999); assert.equal(x.at('0/logic'), 'quiz'); x.until(29000); assert.equal(x.at('0/logic'), 'rest');
  assert.deepEqual(x.path, ['rest', 'day', 'quiz', 'rest']); assert.deepEqual(Object.values(x.v.runs).map(r => r.node).sort(), [null, 'puck', 'water'].sort());
});
test('story: a visit in the evening; the hour is turned during the film; the puck is lifted and the film goes on', () => {
  const x = new Evening(autumn()); x.puck(100, 2); const ui = x.v.pucks[2]!.run!;
  x.tap(1000, 'light', ui); assert.equal(x.at(`${ui}/pages`), 'l'); x.hand(1500, 'hour', 18); x.tap(2000, 'back', ui); assert.equal(x.at(`${ui}/pages`), 'm');
  x.tap(3000, 'start', ui); assert.equal(x.at('0/logic'), 'eve'); x.hand(4000, 'hour', 9); assert.equal(x.at('0/logic'), 'eve');
  x.tap(5000, 'start', ui); assert.equal(x.at('0/logic'), 'eve', 'a second start is lost'); x.puck(6000, 2, false); assert.equal(x.at(`${ui}/pages`), undefined);
  x.until(13000); assert.deepEqual(x.path, ['rest', 'eve', 'quiz']); assert.ok(x.fire(13001, ui, 'start').has('late'));
});
test('story: the page Light goes back by itself after 20 s, and a new visit in the middle of a film leaves nothing', () => {
  const x = new Evening(autumn()); x.puck(0, 1); const ui = x.v.pucks[1]!.run!; x.tap(1000, 'light', ui).until(20999); assert.equal(x.at(`${ui}/pages`), 'l'); x.until(21000); assert.equal(x.at(`${ui}/pages`), 'm');
  x.tap(22000, 'start'); const day = x.run('day'); x.do({ t: 25000, kind: 'newVisit' }); assert.equal(x.at('0/logic'), 'rest'); assert.equal(x.run('day'), -1);
  assert.ok(x.fire(32000, day, 'tl', 'Finished').has('late')); assert.equal(x.at('0/logic'), 'rest');
});

// ===== PART 4: what must never change a result =====
const freeze = <T>(o: T): T => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) freeze(v); } return o; };
/** The same project, with nodes, wires, states, channels and parts in another order. Only the arrows keep theirs. */
const shuffled = (p: Project, r: Rnd): Project => {
  const mix = <T>(l: T[]): T[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = r(i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; };
  const go = (o: unknown, key = ''): unknown => Array.isArray(o) ? (key === 'wires' ? mix(o) : o).map(x => go(x)) : o && typeof o === 'object' ? Object.fromEntries(mix(Object.entries(o)).map(([k, v]) => [k, go(v, k)])) : o;
  return go(p) as Project;
};
/** The reduced world, with pucks: one UI, and sometimes a channel that belongs to the puck. */
const withPucks = (p: Project, r: Rnd): Project => {
  p.pucks.ui = { ...structuredClone(p.blocks.p1!), id: 'ui', inputs: [] }; p.root.nodes.pk = node('puck:ui');
  const word = Object.keys(p.root.nodes).find(n => p.root.nodes[n]!.machine)!; p.root.wires.push({ from: ['pk', 'Ping'], to: [word, 'go'] });
  if (r(2)) p.channels.c2!.of = 'puck';
  return p;
};
const withPuckInput = (r: Rnd, v: Visit): Input => {
  if (r(6) === 0) return { t: v.now + r(3) * 50, kind: 'puck', puck: r(2) ? 1 : 2, is: r(3) ? 'placed' : 'lifted' };
  const i = randomInput(r, v); return i.kind === 'writes' && r(2) ? { ...i, writes: i.writes.map(w => ({ ...w, puck: 1 as const })) } : i;
};
/** Nothing missing and nothing left behind: what runs is exactly what the active states and the graphs ask for. */
function wellFormed(p: Project, v: Visit, about: string): void {
  const machines = new Set<string>(), runs = new Set<number>([0]);
  const find = (f: (r: Visit['runs'][string]) => boolean, what: string): number => { const l = Object.values(v.runs).filter(f); assert.equal(l.length, 1, `${about}: ${what} has ${l.length} runs`); return l[0]!.id; };
  const visit = (run: number): void => {
    runs.add(run); const [kind, id] = v.runs[run]!.part.split(':'), graph = kind === 'root' ? p.root : (kind === 'block' ? p.blocks : p.pucks)[id!]!.graph, played = new Set<string>();
    const all = (m: Machine): void => { for (const s of Object.values(m.states)) { if (s.play) played.add(s.play); if (s.inside) all(s.inside); } };
    const active = (key: string, m: Machine): void => {
      const now = v.machines[key]; assert.ok(now, `${about}: ${key} does not run`); machines.add(key); const s = m.states[now.at]; assert.ok(s, `${about}: ${key} is in ${now.at}`);
      assert.deepEqual(Object.keys(now.was).sort(), m.arrows.filter(a => a.from === now.at).map(a => a.id).sort(), `${about}: the arrows of ${key}`);
      if (s.play) visit(find(r => r.by === key && r.parent === run && r.node === s.play, `${key} plays ${s.play}`));
      if (s.inside) active(`${key}/${now.at}`, s.inside);
    };
    for (const n of Object.values(graph.nodes)) if (n.machine) all(n.machine);
    for (const [k, n] of Object.entries(graph.nodes)) { if (n.machine) active(`${run}/${k}`, n.machine); else if (n.use.startsWith('block:') && !played.has(k)) visit(find(r => r.by === undefined && r.parent === run && r.node === k, `the free block ${run}/${k}`)); }
  };
  visit(0); for (const k of [1, 2] as const) if (v.pucks[k]?.here) visit(find(r => r.puck === k, `puck ${k}`));
  assert.deepEqual(Object.keys(v.machines).sort(), [...machines].sort(), `${about}: machines left behind`); assert.deepEqual(Object.keys(v.runs).map(Number).sort(), [...runs].sort(), `${about}: runs left behind`);
}
/** One small change by the author, in any graph. The project stays correct. */
function randomEdit(old: Project, r: Rnd): Project {
  const p = structuredClone(old), graphs = [p.root, ...Object.values(p.blocks), ...Object.values(p.pucks)].map(x => 'graph' in x ? x.graph : x), list: { m: Machine; blocks: string[] }[] = [];
  const all = (m: Machine, blocks: string[]): void => { list.push({ m, blocks }); for (const s of Object.values(m.states)) if (s.inside) all(s.inside, blocks); };
  for (const x of graphs) for (const n of Object.values(x.nodes)) if (n.machine) all(n.machine, Object.keys(x.nodes).filter(k => x.nodes[k]!.use.startsWith('block:')));
  const { m, blocks } = list[r(list.length)]!, ids = Object.keys(m.states), id = ids[r(ids.length)]!, s = m.states[id]!, k = r(6);
  if (k === 0 && id !== m.first) { delete m.states[id]; m.arrows = m.arrows.filter(a => a.from !== id && a.to !== id); }
  else if (k === 1) { if (blocks.length && r(3)) s.play = blocks[r(blocks.length)]!; else delete s.play; }
  else if (k === 2) { if (s.inside) delete s.inside; else if (!s.end) s.inside = mac('i', { i: {}, j: {} }, []); }
  else if (k === 3) m.arrows.splice(r(m.arrows.length + 1), 1);
  else if (k === 4 && !s.end) m.arrows.unshift({ id: `e${r(1e9)}`, from: id, to: ids[r(ids.length)]!, when: r(2) ? { after: 50 * (1 + r(6)) } : { value: is('c0', r(4)) } });
  else { const n = m.arrows[r(m.arrows.length)]; if (n) n.to = ids[r(ids.length)]!; }
  return p;
}
test('invariants with pucks and edits: nothing left behind, and still no difference when files are shuffled or the visit is saved', () => {
  let edits = 0;
  for (let seed = 1; seed <= 700; seed++) {
    const r = chance(seed + 3e6); let p = freeze(withPucks(randomProject(r), r)), a = startVisit(p, 0), b = startVisit(freeze(shuffled(p, r)), 0);
    for (let n = 0; ; n++) {
      const about = `seed ${seed}, step ${n}`; assert.deepEqual([b.visit, b.orders, b.log], [a.visit, a.orders, a.log], about); wellFormed(p, a.visit, about);
      if (n === 16 || a.log.some(l => l.kind === 'cut')) break;
      let i = withPuckInput(r, a.visit); if (r(4) === 0) { p = freeze(randomEdit(p, r)); i = { t: i.t, kind: 'edited' }; edits++; }
      const saved = JSON.parse(JSON.stringify(b.visit)) as Visit; a = step(p, freeze(a.visit), freeze(i)); b = step(freeze(shuffled(p, r)), freeze(saved), i);
    }
  }
  assert.ok(edits > 1000);
});
test('invariants: files shuffled, visit saved and read again, frozen inputs, time cut in slices: the same visit', () => {
  for (let seed = 1; seed <= 1200; seed++) {
    const r = chance(seed + 7e6), p = freeze(randomProject(r)), q = freeze(shuffled(p, r));
    const strip = (x: StepResult): object => ({ v: x.visit, o: x.orders, l: x.log });
    let a = startVisit(p, 0), b = startVisit(q, 0), c = startVisit(p, 0); assert.deepEqual(strip(b), strip(a), `seed ${seed}: start`);
    for (let n = 0; n < 12 && !a.log.some(l => l.kind === 'cut'); n++) {
      const i = freeze(randomInput(r, a.visit)), from = a.visit.now;
      a = freeze(step(p, freeze(a.visit), i)); b = step(q, JSON.parse(JSON.stringify(b.visit)) as Visit, i);
      assert.deepEqual(strip(b), strip(a), `seed ${seed}, ${JSON.stringify(i)}`);
      assert.deepEqual(JSON.parse(JSON.stringify(a.visit)), a.visit, 'a visit is plain JSON');
      if (a.log.some(l => l.kind === 'cut')) break;
      const orders: Order[] = []; for (let t = from + 1 + r(40); t < i.t; t += 1 + r(60)) { c = step(p, c.visit, { t, kind: 'time' }); orders.push(...c.orders); }
      c = step(p, c.visit, i); orders.push(...c.orders);
      assert.deepEqual([c.visit, orders], [a.visit, a.orders], `seed ${seed}: slices, ${JSON.stringify(i)}`);
    }
  }
});
