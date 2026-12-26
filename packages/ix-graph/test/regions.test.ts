// ForEach and Repeat while they run: the same as as many blocks, and each run keeps what is its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, libraryPins } from '@artlux/ix-contracts';
import type { FrameIn, FrameResult, GraphNode, Part, Pin, Project, Region, Value, Visit } from '@artlux/ix-contracts';
import { drawn, evaluateFrame, laneInputs, lanesIn, nothingDrawn, registry, startFrame, valuesAt } from '../src/index.ts';
import { chan, event, freeze, json, n, part, pin, play as run1, project, rate, run, visit, wires } from './help.ts';

const split = (name: string, kind: Pin['kind'] = 'number'): Pin => ({ name, kind, edge: 'split' }), carry = (name: string, kind: Pin['kind'] = 'number'): Pin => ({ name, kind, edge: 'carry' });
const frame = (id: string, inputs: Pin[], outputs: Pin[], nodes: Record<string, GraphNode>, w: string, kind: Region['kind'] = 'each'): Part => ({ ...part(id, inputs, outputs, nodes, w), format: 2, region: { kind, size: [200, 100] } });
const list = (...l: Value[]): GraphNode['in'] => ({ Input: { value: l } });
const play: typeof run1 = (p, ...rest) => run1(sound(p), ...rest);
/** A wire to a pin that is not there would say nothing and prove nothing. */
const sound = (p: Project): Project => {
  const look = (g: Project['root'], own?: Part) => {
    const has = (id: string, name: string, dir: 'in' | 'out'): boolean => {
      const u = g.nodes[id]?.use; if (u === undefined) return false; if (u === 'in') return ['Index', 'Count', 'start'].includes(name) || own!.inputs.some(x => x.name === name); if (u === 'out') return own!.outputs.some(x => x.name === name);
      const q = u.startsWith('block:') ? p.blocks[u.slice(6)]! : undefined; if (q) return dir === 'in' ? q.inputs.some(x => x.name === name) || !!q.region && ['Key', 'Count'].includes(name) : q.outputs.some(x => x.name === name || `${x.name} Index` === name);
      return libraryPins(u, {})![dir].some(x => x.name === name);
    };
    for (const w of g.wires) assert.ok(has(...w.from, 'out') && has(...w.to, 'in'), `no such wire: ${JSON.stringify(w)}`);
  };
  look(p.root); for (const b of Object.values(p.blocks)) look(b.graph, b); return p;
};
const texts = (r: FrameResult) => r.problems.map(p => p.text);
/** A ForEach alone, with a list on `Item` and whatever is inside. */
const one = (nodes: Record<string, GraphNode>, w: string, items: Value[], more: { inputs?: Pin[]; outputs?: Pin[]; root?: Record<string, GraphNode>; wires?: string; kind?: Region['kind'] } = {}): Project =>
  project({ items: n('cons', { in: list(...items) }), f: n('block:f'), ...more.root }, `${more.kind === 'repeat' ? '' : 'items.List > f.Item;'}${more.wires ?? ''}`, { blocks: { f: frame('f', more.inputs ?? [split('Item')], more.outputs ?? [pin('Out')], nodes, w, more.kind) } });

test('one run for each item, with its number and how many there are', () => {
  const p = one({ add: n('add') }, 'in.Item > add.A; in.Index > add.B; add.Result > out.Out; in.Count > out.All', [10, 20, 30], { outputs: [pin('Out'), pin('All')] });
  const r = play(p, visit(), [10, 20]); assert.deepEqual(texts(r.last), []); assert.deepEqual(r.last.values['0/f'], { Out: [10, 21, 32], All: [3, 3, 3] }); assert.equal(r.last.values['0/f'], r.frames[0]!.values['0/f'], 'nothing new: the same object');
});
test('how many: the longest list counts, a shorter one begins again, an empty one gives none, and with nothing on it once', () => {
  const inside = { m: n('multiply') }, w = 'in.A > m.A; in.B > m.B; m.Result > out.Out', of = (a: Value[] | undefined, b: Value[] | undefined) => {
    const p = project({ ...(a && { a: n('cons', { in: list(...a) }) }), ...(b && { b: n('cons', { in: list(...b) }) }), f: n('block:f') }, `${a ? 'a.List > f.A;' : ''}${b ? 'b.List > f.B' : ''}`, { blocks: { f: frame('f', [{ ...split('A'), value: 7 }, { ...split('B'), value: 2 }], [pin('Out')], inside, w) } });
    return play(p, visit(), [10]).last.values['0/f']!.Out;
  };
  assert.deepEqual(of([1, 2, 3], [10, 100]), [10, 200, 30]); assert.deepEqual(of([1, 2, 3], undefined), [2, 4, 6]); assert.deepEqual(of([1, 2], []), []); assert.deepEqual(of(undefined, undefined), [14]);
});
test('what is not cut up goes to all: also a whole list', () => {
  const p = one({ g: n('get-slice') }, 'in.All > g.List; in.Index > g.Index; g.Value > out.Out', [0, 0, 0], { inputs: [split('Item'), pin('All', 'list')], wires: 'items2.List > f.All', root: { items2: n('cons', { in: list(5, 6, 7) }) } });
  assert.deepEqual(play(p, visit(), [10]).last.values['0/f']!.Out, [5, 6, 7]);
});

/** Every node that may stand in a frame, as blocks and as runs of a ForEach. Names of things that are drawn hold the run, and chance hangs on it: those are compared without it. */
const bare = (v: unknown): unknown => (Array.isArray(v) ? v.map(bare) : typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'run').map(([k, x]) => [k, bare(x)])) : v);
const RUNS = 4, CHANCE = /random|wander|shuffle/;
const inFrames = Object.keys(LIBRARY).filter(use => !LIBRARY[use]!.place && LIBRARY[use]!.category !== 'Interface' && !/show@|receiver@|audio|channel@|note@|io-box|preview@/.test(use) && ![...libraryPins(use, {})!.in, ...libraryPins(use, {})!.set ?? []].some(p => p.kind === 'content'));
test(`the same as blocks: ${inFrames.length} nodes of the library`, () => {
  let compared = 0;
  for (const use of inFrames) {
    const pins = libraryPins(use, {})!, fed = pins.in.flatMap(i => i.kind === 'number' ? [`in.A > x.${i.name}`] : i.kind === 'event' && !/Reset/.test(i.name) ? [`in.start > x.${i.name}`] : []).join(';'), outs = pins.out.filter(o => o.kind !== 'event');
    if (!outs.length) continue;
    const w = `${fed}${fed ? ';' : ''}${outs.map(o => `x.${o.name} > out.${o.name}`).join(';')}`, o = outs.map(p => pin(p.name, p.kind));
    const each = Array.from({ length: RUNS }, (_, k) => k), nodes: Record<string, GraphNode> = { lfo: n('lfo', { in: { Speed: { value: 1 } } }), spread: n('linear-spread', { in: { Count: { value: RUNS }, Width: { value: 3 } } }), f: n('block:f') };
    for (const k of each) { nodes[`g${k}`] = n('get-slice', { in: { Index: { value: k } } }); nodes[`b${k}`] = n('block:b'); }
    const p = project(nodes, `lfo.Phase > spread.Centre; spread.Values > f.A; ${each.map(k => `spread.Values > g${k}.List; g${k}.Value > b${k}.A`).join(';')}`, { blocks: { b: part('b', [pin('A')], o, { x: n(use.slice(7, -2)) }, w), f: frame('f', [split('A')], o, { x: n(use.slice(7, -2)) }, w) } });
    const times = Array.from({ length: 40 }, (_, k) => 20 + k * 25);
    const v: Visit = visit(each.map(k => run(k + 1, 'block:b', `b${k}`, { since: 20 })));
    const r = play(p, v, times, { orders: each.map(k => event(20, k + 1, 'x', 'start')).flatMap(e => pins.in.filter(i => i.kind === 'event' && !/Reset/.test(i.name)).map(i => ({ ...e, pin: i.name }))) });
    for (const [i, f] of r.frames.entries()) for (const x of outs) {
      const many = f.values['0/f']![x.name] as Value[], blocks = each.map(k => f.values[`0/b${k}`]![x.name]!);
      // A list that goes out is laid flat, and what is missing has a place only among values.
      const flat = blocks.flatMap(b => (Array.isArray(b) ? b : b === null ? [] : [b])), some = blocks.some(b => b === null) ? many.filter(m => m !== 0 && m !== '' && m !== false) : many;
      if (CHANCE.test(use)) { assert.equal(many.length, flat.length, use); continue; }
      if (!blocks.some(b => b === null)) { assert.deepEqual(bare(some), bare(flat), `${use} ${x.name} at image ${i}`); compared++; }
    }
  }
  assert.ok(compared > 2500, `${compared}`);
});
test('600 images of a patch with memory, a FrameDelay, a channel and a block inside: the same as blocks', () => {
  const nodes = { d: n('damper', { in: { Time: { value: 0.4 } } }), o: n('lfo', { in: { Speed: { value: 0.7 } } }), a: n('add'), z: n('framedelay'), c: n('add', { in: { B: { channel: 'c' } } }), s: n('block:s') };
  const w = 'in.A > d.Input; d.Output > a.A; o.Wave > a.B; a.Result > z.Input; z.Output > c.A; c.Result > s.V; s.R > out.Out', s = part('s', [pin('V')], [pin('R')], { e: n('damper'), m: n('multiply') }, 'in.V > e.Input; e.Output > m.A; in.V > m.B; m.Result > out.R');
  const each = [0, 1, 2], root: Record<string, GraphNode> = { lfo: n('lfo', { in: { Speed: { value: 0.3 } } }), l: n('linear-spread', { in: { Count: { value: 3 } } }), f: n('block:f') };
  for (const k of each) { root[`g${k}`] = n('get-slice', { in: { Index: { value: k } } }); root[`b${k}`] = n('block:b'); }
  const p = project(root, `lfo.Wave > l.Centre; l.Values > f.A; ${each.map(k => `l.Values > g${k}.List; g${k}.Value > b${k}.A`).join(';')}`, { channels: { c: chan({ start: 2 }) }, blocks: { s, b: part('b', [pin('A')], [pin('Out')], nodes, w), f: frame('f', [split('A')], [pin('Out')], nodes, w) } });
  const v = visit([...each.map(k => run(k + 1, 'block:b', `b${k}`, { since: 17 })), ...each.map(k => run(k + 11, 'block:s', 's', { parent: k + 1, since: 17 }))]);
  for (const save of [false, true]) { const r = play(p, v, rate(60, 10_000).map(t => Math.round(t)), { save }); assert.ok(r.frames.length > 590); for (const [i, f] of r.frames.entries()) assert.deepEqual(f.values['0/f']!.Out, each.map(k => f.values[`0/b${k}`]!.Out), `image ${i}, ${save}`); }
});
test('a save in the middle, and it goes on the same', () => {
  const p = one({ d: n('damper'), w: n('wanderer'), c: n('counter'), l: n('lfo') }, 'in.Item > d.Input; d.Output > out.Out; w.Value > out.W; in.start > c.Up; c.Value > out.C; l.Phase > out.L', [1, 5, 9], { outputs: [pin('Out'), pin('W'), pin('C'), pin('L')] }), t = rate(60, 2000);
  const a = play(p, visit(), t), b = play(p, visit(), t, { save: true }); assert.deepEqual(a.frames.map(f => f.values['0/f']), b.frames.map(f => f.values['0/f'])); assert.deepEqual(a.last.values['0/f']!.C, [1, 1, 1], '`start` once for each'); assert.ok(new Set(a.last.values['0/f']!.W as number[]).size === 3, 'each has its own chance');
});
/** One that counts since when it is there. */
const ages = { inside: { s: n('stopwatch'), a: n('add') }, w: 's.Time > out.Age; in.Item > a.A; a.Result > out.Out', outputs: [pin('Out'), pin('Age')] };
const live = (items: (t: number) => Value[], keys?: (t: number) => Value[]) => {
  const p = one(ages.inside, ages.w, [], { outputs: ages.outputs, root: { items: n('cons', { in: { Input: { channel: 'items' } } }), ...(keys && { keys: n('cons', { in: { Input: { channel: 'keys' } } }) }) }, ...(keys && { wires: 'keys.List > f.Key' }) }), q: Project = { ...p, channels: { items: chan({ kind: 'list', start: [] }), keys: chan({ kind: 'list', start: [] }) } };
  return play(q, t => visit([], { channels: { items: items(t), keys: keys?.(t) ?? [] } }), rate(10, 3000));
};
test('fewer and more: the first ones go on, the later ones begin afresh', () => {
  const r = live(t => (t < 1000 ? [1, 2, 3] : t < 2000 ? [1] : [1, 2, 3])), age = (r.last.values['0/f']!.Age as number[]).map(Math.round); assert.deepEqual(age.map(a => a > 2), [true, false, false], String(age));
});
test('with a Key each keeps its memory when the order changes; one that goes is forgotten', () => {
  const r = live(t => (t < 1000 ? [1, 2, 3] : [3, 1, 4]), t => (t < 1000 ? ['a', 'b', 'c'] : ['c', 'a', 'd'])), f = r.last.values['0/f']!; assert.deepEqual(f.Out, [3, 1, 4]); assert.deepEqual((f.Age as number[]).map(a => a > 2.5), [true, true, false]);
  const back = live(() => [1, 2], t => (t > 1000 && t < 2000 ? ['a', 'x'] : ['a', 'b'])); assert.deepEqual((back.last.values['0/f']!.Age as number[]).map(a => a > 1.5), [true, false]);
  const twice = live(() => [1, 2, 3], () => ['a', 'a', 'a']); assert.deepEqual(twice.last.values['0/f']!.Out, [1, 2, 3]); assert.equal(texts(twice.last).filter(t => /same Key/.test(t)).length, 1);
});
test('a thousand broken runs are one line, with how many and where it began', () => {
  const p = one({ m: n('get-slice') }, 'in.Item > m.Index; in.Bad > m.List; m.Value > out.Out', Array.from({ length: 1000 }, (_, k) => k), { inputs: [split('Item'), pin('Bad', 'text')] }), reg = { ...registry, 'artlux/get-slice@1': { ...registry['artlux/get-slice@1']!, update: (_: unknown, i: Record<string, Value>) => { if ((i.Index as number) >= 12) throw new Error(`broke at ${i.Index}`); return { out: { Value: 1, Count: 0 } }; } } };
  const r = play(p, visit(), [10, 20], { reg: reg as never }); assert.equal(r.last.problems.length, 1); const { runs, node, text } = r.last.problems[0]!; assert.equal(node, 'm'); assert.match(text, /broke at 12/); assert.deepEqual([runs!.many, runs!.first], [988, 12]);
});
test('too many: the first thousand run, all frames together two thousand, and it is said once', () => {
  const items = Array.from({ length: 1300 }, (_, k) => k), p = one({ a: n('add') }, 'in.Item > a.A; a.Result > out.Out', items), r = play(p, visit(), [10]).last;
  assert.equal((r.values['0/f']!.Out as Value[]).length, 1000); assert.deepEqual(texts(r), ['f: more than 1000 items come in: the first 1000 run']);
  const inner = frame('g', [split('B')], [pin('R')], { a: n('add') }, 'in.B > a.A; a.Result > out.R'), q = one({ l: n('linear-spread', { in: { Count: { value: 50 } } }), g: n('block:g') }, 'l.Values > g.B; g.R > out.Out', items.slice(0, 50)), s = play({ ...q, blocks: { ...q.blocks, g: inner } }, visit(), [10]).last;
  // 50 around, and 1950 of the 2500 inside.
  assert.equal((s.values['0/f']!.Out as Value[]).length, 1950); assert.equal(s.problems.length, 1); assert.match(s.problems[0]!.text, /2000 runs at most/); assert.equal(s.problems[0]!.runs!.first, 39);
});
test('frames in frames, three deep: every run has its own memory', () => {
  const c = frame('c', [split('X')], [pin('R')], { d: n('damper'), a: n('add') }, 'in.X > d.Input; d.Output > a.A; in.Index > a.B; a.Result > out.R'), b = frame('b', [split('X')], [pin('R')], { l: n('linear-spread', { in: { Count: { value: 2 } } }), c: n('block:c') }, 'in.X > l.Centre; l.Values > c.X; c.R > out.R');
  const q = one({ l: n('linear-spread', { in: { Count: { value: 2 } } }), b: n('block:b') }, 'in.Item > l.Centre; l.Values > b.X; b.R > out.Out', [1, 2]), p = { ...q, blocks: { ...q.blocks, b, c } }, r = play(p, visit(), rate(60, 500), { save: true });
  assert.equal((r.last.values['0/f']!.Out as Value[]).length, 8); assert.equal(lanesIn(play(p, visit(), [10]).last.values)!.lanes.size, 2 + 4 + 8); assert.deepEqual(texts(r.last), []);
});
test('a file where a frame stands in itself does not hang', () => {
  const p = one({ f: n('block:f') }, 'in.Item > f.Item; f.Out > out.Out', [1, 2]); assert.ok(play(p, visit(), [10]).last);
});
test('an event inside goes from node to node, one image each; out it goes once, with the numbers of those that fired', () => {
  // Threshold fires when the item goes over it: two of three do so in the same image.
  const p = one({ c: n('changed'), k: n('counter') }, 'in.Item > c.Input; c.Changed > k.Up; c.Changed > out.Hit; k.Value > out.Out', [], { outputs: [pin('Out'), pin('Hit', 'event')], root: { items: n('cons', { in: { Input: { channel: 'i' } } }) } }), q: Project = { ...p, channels: { i: chan({ kind: 'list', start: [] }) } };
  const r = play(q, t => visit([], { channels: { i: t < 500 ? [1, 2, 3] : [1, 9, 8] } }), [100, 200, 500, 600, 700], { save: true });
  const hits = r.fired.filter(f => f.t >= 500); assert.deepEqual(hits, [{ t: 500, run: 0, node: 'f', pin: 'Hit' }]);
  assert.deepEqual(r.frames.map(f => f.values['0/f']!['Hit Index']).slice(2), [[], [1, 2], [1, 2]].map((x, i) => (i ? x : r.frames[2]!.values['0/f']!['Hit Index'])), 'right in the image in which the event is heard');
  assert.deepEqual(r.frames.map(f => f.values['0/f']!.Out).slice(2), [r.frames[1]!.values['0/f']!.Out, ...[0, 0].map(() => (r.frames[1]!.values['0/f']!.Out as number[]).map((v, k) => v + (k ? 1 : 0)))]);
});
test('an event from outside is heard by every run, also in a block and in a frame inside', () => {
  const s = part('s', [pin('Go', 'event')], [pin('R')], { k: n('counter') }, 'in.Go > k.Up; k.Value > out.R'), g = frame('g', [split('X'), pin('Go', 'event')], [pin('R')], { k: n('counter') }, 'in.Go > k.Up; k.Value > out.R');
  const q = one({ k: n('counter'), s: n('block:s'), g: n('block:g') }, 'in.Go > k.Up; in.Go > s.Go; in.Go > g.Go; k.Value > out.Out; s.R > out.S; g.R > out.G', [1, 2], { inputs: [split('Item'), pin('Go', 'event')], outputs: [pin('Out'), pin('S'), pin('G')] });
  const r = play({ ...q, blocks: { ...q.blocks, s, g } }, visit(), [10, 20, 30], { orders: [event(15, 0, 'f', 'Go')] }); assert.deepEqual(r.last.values['0/f'], { Out: [1, 1], S: [1, 1], G: [1, 1] }); assert.deepEqual(r.frames[1]!.values['0/f'], r.last.values['0/f']); assert.deepEqual(texts(r.last), []);
});
test('a hand presses a node of one run: only that one hears it', () => {
  const p = one({ t: n('touch-2d'), k: n('counter') }, 't.Tapped > k.Up; t.Tapped > out.Tap; k.Value > out.Out', [1, 2, 3], { outputs: [pin('Out'), pin('Tap', 'event')] }), go = (state: FrameResult['state'], t: number, pressed?: FrameIn['pressed']) => evaluateFrame(p, registry, visit(), state, { t, orders: [], pucks: [], touches: [], ...(pressed && { pressed }) });
  const a = go(startFrame(), 10), id = lanesIn(a.values)!.frames.get('0/f')![1]!, b = go(a.state, 20, [{ run: id, node: 't', pin: 'Tapped', t: 15 }]), c = go(b.state, 30);
  assert.deepEqual(b.inputs, [{ t: 15, kind: 'fired', run: 0, node: 'f', pin: 'Tap' }]); assert.deepEqual(c.values['0/f']!.Out, [0, 1, 0]); assert.deepEqual(c.values['0/f']!['Tap Index'], [1]);
});
test('what is drawn is found by the run of its frame, with what arrives there; values and inputs of a run can be read', () => {
  const p = one({ c: n('circle') }, 'in.Item > c.Radius; c.Layer > out.Out', [10, 20, 30], { outputs: [pin('Out', 'layer')], root: { v: n('renderer-2d') }, wires: 'f.Out > v.Layers' }), r = play(p, visit(), [10]).last, d = drawn(r.values, { keys: ['0/v'] }, nothingDrawn(), 10);
  assert.deepEqual([...d.all.values()].filter(x => x.use === 'artlux/circle@1').map(x => x.in.Radius), [10, 20, 30]); const id = lanesIn(r.values)!.frames.get('0/f')![2]!; assert.equal(laneInputs(r.values, id, 'c')!.Radius, 30); assert.deepEqual((valuesAt(r.values, `${id}/c`)!.Layer as { run: number }).run, id);
  assert.equal(drawn(play(p, visit(), [10, 20]).last.values, { keys: ['0/v'] }, nothingDrawn(), 10).all.size, 4);
});
test('an edit in the middle: the other nodes of each run keep what they remember, and a changed one begins again', () => {
  const p = one({ s: n('stopwatch'), b: n('stopwatch') }, 's.Time > out.Out; b.Time > out.B', [1, 2], { outputs: [pin('Out'), pin('B')] }), q: Project = json(p); q.blocks.f!.graph.nodes.a = n('damper'); delete q.blocks.f!.graph.nodes.b;
  let state = startFrame(); for (let t = 100; t <= 1000; t += 100) state = evaluateFrame(freeze(p), registry, visit(), state, { t, orders: [], pucks: [], touches: [] }).state;
  const r = evaluateFrame(freeze(q), registry, visit(), state, { t: 1100, orders: [], pucks: [], touches: [] }); assert.deepEqual((r.values['0/f']!.Out as number[]).map(x => Math.round(x * 10) / 10), [1, 1]);
});
test('the block around it starts again: all runs start again', () => {
  const p = one(ages.inside, ages.w, [1, 2], { outputs: ages.outputs }), r = play(p, visit(), [100, 1000, 2000, 2100], { orders: [{ t: 2000, kind: 'start', run: 0 }] }); assert.ok((r.last.values['0/f']!.Age as number[]).every(a => a < 0.2)); assert.ok((r.last.state.lanes ?? 0) >= 2 ** 40 + 4, 'and no number comes twice');
});
test('many runs write one channel: the last one counts, and the writer is a node that the logic knows', () => {
  const p = one({ c: n('channel', { set: { Channel: 'c' } }) }, 'in.Item > c.Value; c.Value > out.Out', [1, 2, 3]), r = play({ ...p, channels: { c: chan() } }, visit(), [10]).last, w = r.inputs.find(i => i.kind === 'writes'); assert.ok(w?.kind === 'writes'); assert.deepEqual(w.writes.at(-1), { channel: 'c', value: 3, author: { by: 'node', run: 0, node: 'f' } });
});

// ---- Repeat
const sum = (inputs: GraphNode['in'], w = '', root: Record<string, GraphNode> = {}) => project({ f: n('block:f', { in: inputs! }), ...root }, w, { blocks: { f: frame('f', [carry('Sum')], [carry('Sum'), pin('Each')], { a: n('add') }, 'in.Sum > a.A; in.Index > a.B; a.Result > out.Sum; a.Result > out.Each', 'repeat') } });
test('Repeat: each round goes on with what the one before gave', () => {
  const r = play(sum({ Count: { value: 5 }, Sum: { value: 100 } }), visit(), [10]).last.values['0/f']; assert.deepEqual(r, { Sum: 110, Each: [100, 101, 103, 106, 110] });
  assert.deepEqual(play(sum({ Count: { value: 0 }, Sum: { value: 7 } }), visit(), [10]).last.values['0/f'], { Sum: 7, Each: [] }, 'no round: the first value');
});
test('Repeat: a Count below 0, broken or huge never freezes; a thousand rounds are the most, as its input says', () => {
  for (const [v, count] of [[-1, 0], [2.9, 2], [1e9, 1000]] as const) assert.equal((play(sum({ Count: { value: v } }), visit(), [10]).last.values['0/f']!.Each as Value[]).length, count, String(v));
});
test('a list that is cut up in Repeat begins again; a carry in ForEach, too', () => {
  const p = project({ l: n('cons', { in: list(1, 10) }), f: n('block:f', { in: { Count: { value: 5 } } }), e: n('block:e') }, 'l.List > f.Item; l.List > e.Item', { blocks: { f: frame('f', [split('Item')], [pin('Out')], { a: n('add') }, 'in.Item > a.A; a.Result > out.Out', 'repeat'), e: frame('e', [split('Item'), carry('Sum')], [carry('Sum')], { a: n('add') }, 'in.Item > a.A; in.Sum > a.B; a.Result > out.Sum') } });
  const r = play(p, visit(), [10, 20]).last.values; assert.deepEqual(r['0/f']!.Out, [1, 10, 1, 10, 1]); assert.equal(r['0/e']!.Sum, 11);
});

test('fast enough: 1,000 runs of 5 nodes', t => {
  const p = one({ d: n('damper'), o: n('lfo'), a: n('add'), m: n('multiply'), x: n('add') }, 'in.Item > d.Input; d.Output > a.A; o.Wave > a.B; a.Result > m.A; m.Result > x.A; in.Index > x.B; x.Result > out.Out', Array.from({ length: 1000 }, (_, k) => k)); let state = startFrame(), best = Infinity;
  for (let i = 1; i <= 300; i++) { const a = process.hrtime.bigint(); state = evaluateFrame(p, registry, visit(), state, { t: i * 16, orders: [], pucks: [], touches: [] }).state; best = Math.min(best, Number(process.hrtime.bigint() - a) / 1e6); }
  t.diagnostic(`${best.toFixed(2)} ms`); assert.ok(best < (process.env.CI ? 60 : 30), `${best} ms`);
});
test('pictures of their own: 32 in all frames together, also out of a block, and ThreeJS things 64', () => {
  const many = Array.from({ length: 50 }, (_, k) => k), code = { Code: 'void main() { fragColour = vec4(1.); }' }, shown = (r: FrameResult, k = '0/f') => (r.values[k]!.Out as Value[]).length, outputs = [pin('Out', 'picture')], shader = { s: n('shader', { set: code }) };
  const a = play(one(shader, 's.Picture > out.Out', many, { outputs }), visit(), [10]).last; assert.equal(shown(a), 32); assert.equal(a.problems.length, 1); assert.match(a.problems[0]!.text, /each run makes a picture of its own.*may make 32.*one Renderer outside/);
  const b = play(one({ ...shader, blur: n('blur-fx') }, 's.Picture > blur.Picture; blur.Picture > out.Out', many, { outputs }), visit(), [10]).last; assert.equal(shown(b), 16); assert.match(b.problems[0]!.text, /each run makes 2 pictures/);
  const q = one({ k: n('block:k') }, 'k.Out > out.Out', many, { outputs }), c = play({ ...q, blocks: { ...q.blocks, k: part('k', [], outputs, shader, 's.Picture > out.Out') } }, visit(), [10]).last; assert.equal(shown(c), 32, 'in a block in it');
  const t = play(one({ s: n('three', { set: { Space: 'Table', Code: 'export default () => ({})', Pins: '{"inputs":[],"outputs":[],"events":[]}' } }) }, '', Array.from({ length: 80 }, (_, k) => k)), visit(), [10]).last; assert.equal(shown(t), 64); assert.match(t.problems[0]!.text, /64 ThreeJS/);
  const things = play(one({ s: n('box') }, 's.Entity > out.Out', many, { outputs: [pin('Out', 'entity')] }), visit(), [10]).last; assert.equal(shown(things), 50); assert.deepEqual(texts(things), []);
});
test('Repeat: how many rounds is always a whole number in reach, whatever arrives, and none gives the first value', () => {
  const at = (Count: Value) => { const p = one({ a: n('add', { in: { B: { value: 2 } } }) }, 'in.Sum > a.A; a.Result > out.Sum', [], { kind: 'repeat', inputs: [{ ...carry('Sum'), value: 5 }], outputs: [carry('Sum')] }); p.root.nodes.f!.in = { Count: { value: Count } }; const r = play(p, visit(), [10]).last; return [r.values['0/f']!.Sum, r.problems.length]; };
  assert.deepEqual(at(0), [5, 0]); assert.deepEqual(at(3), [11, 0]); assert.deepEqual(at(2.9), [9, 0]); assert.equal(at(-1)[0], 5); for (const x of [NaN as never, 'x', null]) assert.equal(at(x)[0], 13, 'no number: as if nothing were there, 4'); assert.equal(at(1e9)[0], 2005);
});
