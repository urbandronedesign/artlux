// Acceptance tests of ix-graph, written from build.md §4 "Runs", "Events and wires", §5 and the contracts. Not from the code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import type { FrameResult, FrameState, Graph, GraphNode, NodeDef, Order, Part, Project, Registry, Run, Visit, Value, PinSpec, State, Machine } from '@artlux/ix-contracts';
import { evaluateFrame, startFrame, registry } from '../src/index.ts';

// ---------------------------------------------------------------- helpers
const n = (use: string, more: Partial<GraphNode> = {}): GraphNode => ({ use, at: [0, 0], ...more });
const w = (s: string): Graph['wires'] => s.split(';').map(x => x.trim()).filter(Boolean).map(x => {
  const pin = (p: string): [string, string] => [p.slice(0, p.indexOf('.')), p.slice(p.indexOf('.') + 1)];
  const [a, b] = x.split(' > ') as [string, string];
  return { from: pin(a), to: pin(b) };
});
const proj = (nodes: Record<string, GraphNode>, wires = '', more: Partial<Project> = {}): Project => ({
  format: 1, name: 't', root: { nodes, wires: w(wires) }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} }, ...more });
const chan = (start: Value, of: 'table' | 'puck' = 'table') => ({ name: 'c' + Math.abs(Number(start) || 0) + of, kind: 'number' as const, start, of, write: 'all' as const });
const root: Run = { id: 0, part: 'root', node: null, parent: null, since: 0 };
const run = (id: number, part: string, node: string, more: Partial<Run> = {}): Run => ({ id, part, node, parent: 0, since: 0, ...more });
const visit = (runs: Run[] = [], more: Partial<Visit> = {}): Visit => ({
  format: 1, now: 0, visit: 1, nextRun: 100, runs: Object.fromEntries([root, ...runs].map(r => [String(r.id), r])), machines: {}, channels: {}, pucks: {}, ...more });
const at = (state: string) => ({ at: state, since: 0, was: {} });
const go = (p: Project, v: Visit, s: FrameState, t: number, orders: Order[] = [], reg: Registry = registry): FrameResult =>
  evaluateFrame(p, reg, v, s, { t, orders, pucks: [], touches: [] });
const ev = (t: number, run: number, node: string, pin: string, data?: Value): Order => ({ t, kind: 'event', run, node, pin, ...(data === undefined ? {} : { data }) });
const near = (a: unknown, b: number, eps = 1e-6, msg = '') => assert.ok(typeof a === 'number' && Math.abs(a - b) <= eps, `${msg} expected ${b}, got ${JSON.stringify(a)}`);
const val = (r: FrameResult, key: string, pin: string): any => r.values[key]?.[pin];
const def = (ins: PinSpec[], outs: PinSpec[], update: NodeDef<any>['update'], more: Partial<NodeDef<any>> = {}): NodeDef<any> =>
  ({ use: 'x', name: 'x', category: 'x', about: 'x', tags: [], in: ins, out: outs, update, ...more });
const num = (name: string, value: Value = 0): PinSpec => ({ name, kind: 'number', value });
const fired = (r: FrameResult) => r.inputs.filter(i => i.kind === 'fired') as any[];
const freeze = <T>(o: T): T => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) freeze(v); } return o; };
const shuffled = (o: any, seed = 1): any => {
  if (Array.isArray(o)) return o.map(x => shuffled(x, seed));
  if (!o || typeof o !== 'object') return o;
  const k = Object.keys(o).reverse(); if (k.length > 2) k.push(k.shift()!);
  return Object.fromEntries(k.map(x => [x, shuffled(o[x], seed)]));
};
const cuts = (hz: number | 'random', end: number): number[] => {
  const out: number[] = []; let t = 0, s = 7;
  while (t < end) { s = (s * 48271) % 2147483647; t += hz === 'random' ? 1 + (s % 90) : 1000 / hz; out.push(Math.min(t, end)); }
  return out;
};
const one = (use: string, set: Record<string, Value> = {}, ins: Record<string, Value> = {}) =>
  go(proj({ a: n(use, { set, in: Object.fromEntries(Object.entries(ins).map(([k, v]) => [k, { value: v }])) }) }), visit(), startFrame(), 0);

// ---------------------------------------------------------------- an oracle for each library node
test('VideoFile gives its File', () => {
  assert.equal(val(one('artlux/video-file@1', { File: 'assets/a.mp4' }), '0/a', 'Film'), 'assets/a.mp4');
});
test('multiply: A times B, both default to 1', () => {
  near(val(one('artlux/multiply@1'), '0/a', 'Result'), 1);
  near(val(one('artlux/multiply@1', {}, { A: 3, B: -2.5 }), '0/a', 'Result'), -7.5);
  near(val(one('artlux/multiply@1', {}, { A: 4 }), '0/a', 'Result'), 4);
});
test('HourToValue: 0 at midnight, 1 at noon, smooth and symmetric', () => {
  const f = (h: number) => val(one('artlux/hour-to-value@1', {}, { Hour: h }), '0/a', 'Value') as number;
  near(f(0), 0); near(f(12), 1); near(f(24), 0);
  let prev = 0;
  for (let h = 0.25; h <= 12; h += 0.25) { const v = f(h); assert.ok(v >= prev && v - prev < 0.05, `h=${h}`); near(f(24 - h), v, 1e-6); prev = v; }
  near(val(one('artlux/hour-to-value@1'), '0/a', 'Value'), 1);
});
test('LFO: starts at 0.5 rising, speed per second', () => {
  const p = proj({ a: n('artlux/lfo@1') });
  let s = startFrame();
  for (const [t, want] of [[0, .5], [250, 1], [500, .5], [750, 0], [1000, .5], [1250, 1]] as const) { const r = go(p, visit(), s, t); s = r.state; near(val(r, '0/a', 'Wave'), want, 1e-6, `t=${t}`); }
});
test('LFO: counts from when its run started', () => {
  const p = proj({ b: n('block:k') }, '', { blocks: { k: { format: 1, id: 'k', name: 'k', inputs: [], outputs: [], graph: { nodes: { a: n('artlux/lfo@1') }, wires: [] } } } });
  const r = go(p, visit([run(1, 'block:k', 'b', { since: 5000 })]), startFrame(), 5250);
  near(val(r, '1/a', 'Wave'), 1);
});
test('LFO: a change of speed never makes it jump, and a moving speed is a straight line between frames', () => {
  const p = proj({ a: n('artlux/lfo@1', { in: { Speed: { channel: 'sp' } } }) }, '', { channels: { sp: chan(1) } });
  const v = (sp: number) => visit([], { channels: { sp } });
  let r = go(p, v(1), startFrame(), 0); r = go(p, v(1), r.state, 1100);
  const before = val(r, '0/a', 'Wave');
  r = go(p, v(7), r.state, 1100.001);
  near(val(r, '0/a', 'Wave'), before, 1e-3);
  // speed 0 -> 1 in one frame of 1 s is half a turn
  r = go(p, v(0), startFrame(), 0); r = go(p, v(1), r.state, 500);
  near(val(r, '0/a', 'Wave'), 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.25), 1e-6);
});
test('Damper: starts on its first input; after Time 90 % is done; no overshoot', () => {
  const p = proj({ a: n('artlux/damper@1', { in: { Input: { channel: 'x' }, Time: { value: 0.5 } } }) }, '', { channels: { x: chan(0) } });
  const v = (x: number) => visit([], { channels: { x } });
  let r = go(p, v(3), startFrame(), 0);
  near(val(r, '0/a', 'Output'), 3);
  r = go(p, v(3), r.state, 1000); r = go(p, v(13), r.state, 1000.01);
  let prev = val(r, '0/a', 'Output') as number;
  for (let i = 1; i <= 50; i++) { r = go(p, v(13), r.state, 1000.01 + i * 10); const o = val(r, '0/a', 'Output') as number; assert.ok(o >= prev && o <= 13); prev = o; }
  near(prev, 12, 1e-3);
});
test('Damper: Time 0 follows at once', () => {
  const p = proj({ a: n('artlux/damper@1', { in: { Input: { channel: 'x' }, Time: { value: 0 } } }) }, '', { channels: { x: chan(0) } });
  let r = go(p, visit([], { channels: { x: 0 } }), startFrame(), 0);
  r = go(p, visit([], { channels: { x: 5 } }), r.state, 16);
  near(val(r, '0/a', 'Output'), 5);
});
test('FrameDelay gives the value of the frame before', () => {
  const p = proj({ a: n('artlux/framedelay@1', { in: { Input: { channel: 'x' } } }) }, '', { channels: { x: chan(0) } });
  let s = startFrame(); const got: unknown[] = [];
  [5, 7, 9, 2].forEach((x, i) => { const r = go(p, visit([], { channels: { x } }), s, i * 16); s = r.state; got.push(val(r, '0/a', 'Output')); });
  assert.deepEqual(got.slice(1), [5, 7, 9]);
});
test('Dial reads its channel; PuckPage gives a page; Switch routes', () => {
  const p = proj({ d: n('artlux/dial@1', { set: { Channel: 'c' } }), pg: n('artlux/puck-page@1', { in: { Page: { value: 'Menu' } } }),
    f: n('artlux/video-file@1', { set: { File: 'assets/a.mp4' } }), tl: n('artlux/timeline@1'), l: n('artlux/switch@1', { in: { Which: { value: 0 } } }), r: n('artlux/switch@1', { in: { Which: { value: 1 } } }) },
    'f.Film > tl.Film 1; tl.Picture > l.In; tl.Picture > r.In', { channels: { c: chan(4) } });
  const r = go(p, visit([], { channels: { c: 4.5 } }), startFrame(), 100, [ev(0, 0, 'tl', 'Start')]);
  assert.equal(val(r, '0/d', 'Value'), 4.5);
  assert.deepEqual(val(r, '0/pg', 'Puck UI'), { kind: 'page', run: 0, page: 'Menu' });
  const pic = val(r, '0/tl', 'Picture');
  assert.equal(pic.kind, 'film');
  assert.deepEqual(val(r, '0/l', 'Left'), pic); assert.equal(val(r, '0/l', 'Right') ?? null, null);
  assert.deepEqual(val(r, '0/r', 'Right'), pic); assert.equal(val(r, '0/r', 'Left') ?? null, null);
});
test('a Button fires nothing by itself', () => {
  assert.deepEqual(one('artlux/button@1').inputs, []);
});
test('room nodes give their inputs', () => {
  const p = proj({ s: n('artlux/led-strip@1', { in: { Colour: { value: { r: 1, g: 0, b: 0 } } } }), sc: n('artlux/screen@1'), tb: n('artlux/table@1') });
  const r = go(p, visit(), startFrame(), 0);
  assert.deepEqual([val(r, '0/s', 'Colour')].flat(), [{ r: 1, g: 0, b: 0 }]);
  assert.equal(val(r, '0/sc', 'Picture') ?? null, null);
  assert.deepEqual(val(r, '0/tb', 'Puck UI') ?? [], []);
});

// ---------------------------------------------------------------- Timeline
const films = (extra: Record<string, GraphNode> = {}, len = 1000) => proj({ a: n('artlux/video-file@1', { set: { File: 'assets/a.mp4' } }), b: n('artlux/video-file@1', { set: { File: 'assets/b.mp4' } }), tl: n('artlux/timeline@1', { set: { Length: len } }), go: n('artlux/button@1'), ...extra }, 'a.Film > tl.Film 1; b.Film > tl.Film 2; go.Pressed > tl.Start');
test('Timeline: each film half of Length, Position in seconds, the last picture stays', () => {
  const p = films(); let r = go(p, visit(), startFrame(), 100, [ev(100, 0, 'tl', 'Start')]);
  r = go(p, visit(), r.state, 350);
  assert.equal(val(r, '0/tl', 'Picture').file, 'assets/a.mp4'); near(val(r, '0/tl', 'Picture').time, 250); near(val(r, '0/tl', 'Position'), 0.25);
  const player1 = val(r, '0/tl', 'Picture').player;
  assert.match(player1, /^0\/tl\//);
  r = go(p, visit(), r.state, 850);
  assert.equal(val(r, '0/tl', 'Picture').file, 'assets/b.mp4'); assert.notEqual(val(r, '0/tl', 'Picture').player, player1);
  r = go(p, visit(), r.state, 5000);
  assert.equal(val(r, '0/tl', 'Picture').file, 'assets/b.mp4'); near(val(r, '0/tl', 'Position'), 1);
});
test('Timeline: one film alone has the whole Length', () => {
  const p = proj({ a: n('artlux/video-file@1', { set: { File: 'assets/a.mp4' } }), tl: n('artlux/timeline@1', { set: { Length: 1000 } }) }, 'a.Film > tl.Film 1');
  const r = go(p, visit(), startFrame(), 900, [ev(0, 0, 'tl', 'Start')]);
  assert.equal(val(r, '0/tl', 'Picture').file, 'assets/a.mp4'); near(val(r, '0/tl', 'Picture').time, 900);
});
test('Timeline: Loop begins again for ever and never finishes; switched on after the end it goes on, switched off its round is the last', () => {
  const p = (Loop: boolean) => proj({ a: n('artlux/video-file@1', { set: { File: 'assets/a.mp4' } }), tl: n('artlux/timeline@1', { set: { Length: 1000, Loop } }) }, 'a.Film > tl.Film 1');
  let r = go(p(true), visit(), startFrame(), 0, []); const first = val(r, '0/tl', 'Picture').player, all: unknown[] = [];
  for (const [t, time] of [[999, 999], [1000, 0], [1250, 250], [987654, 654]] as const) { r = go(p(true), visit(), r.state, t); all.push(...fired(r)); const f = val(r, '0/tl', 'Picture'); near(f.time, time); near(val(r, '0/tl', 'Position'), time / 1000); assert.deepEqual([f.player, f.playing], [first, true]); }
  assert.deepEqual(all, []);
  r = go(p(false), visit(), r.state, 987700); near(val(r, '0/tl', 'Picture').time, 700); assert.deepEqual([val(r, '0/tl', 'Picture').playing, fired(r)], [true, []]);
  const end = go(p(false), visit(), r.state, 988200); assert.deepEqual([val(end, '0/tl', 'Picture').time, val(end, '0/tl', 'Picture').playing, fired(end).map(f => [f.pin, f.t])], [1000, false, [['Finished', 988000]]]);
  r = go(p(true), visit(), r.state, 987800); near(val(r, '0/tl', 'Picture').time, 800); assert.equal(val(r, '0/tl', 'Picture').playing, true);
  // With a wire on Start it waits, loop or not.
  const w = films(); w.root.nodes.tl!.set!.Loop = true; r = go(w, visit(), startFrame(), 500, []); assert.equal(val(r, '0/tl', 'Picture'), null);
  r = go(w, visit(), r.state, 600, [ev(550, 0, 'tl', 'Start')]); near(val(r, '0/tl', 'Picture').time, 50); r = go(w, visit(), r.state, 1600); near(val(r, '0/tl', 'Picture').time, 50);
});
for (const hz of [30, 60, 144, 'random'] as const) test(`Timeline: Finished once, at the exact time, at ${hz}`, () => {
  const p = films(); let s = startFrame(); const got: any[] = [];
  for (const t of cuts(hz, 3000)) { const r = go(p, visit(), s, t, s.t < 100.25 && t >= 100.25 ? [ev(100.25, 0, 'tl', 'Start')] : []); s = r.state; for (const f of fired(r)) got.push({ ...f, seen: t }); }
  assert.equal(got.length, 1, JSON.stringify(got));
  assert.deepEqual([got[0].run, got[0].node, got[0].pin], [0, 'tl', 'Finished']);
  near(got[0].t, 1100.25, 1e-3); assert.ok(got[0].t <= got[0].seen);
});
test('Timeline: a Start that arrives late still finishes at its true time; a frame exactly on the end', () => {
  let r = go(films(), visit(), startFrame(), 5000, [ev(100, 0, 'tl', 'Start')]);
  assert.equal(fired(r).length, 1); near(fired(r)[0].t, 1100, 1e-3);
  r = go(films(), visit(), r.state, 6000); assert.equal(fired(r).length, 0);
  r = go(films(), visit(), startFrame(), 0, [ev(0, 0, 'tl', 'Start')]);
  r = go(films(), visit(), r.state, 1000); assert.equal(fired(r).length, 1);
  r = go(films(), visit(), r.state, 1000); assert.equal(fired(r).length, 0);
});
test('Timeline: a changed Length lets it go on', () => {
  let r = go(films(), visit(), startFrame(), 0, [ev(0, 0, 'tl', 'Start')]);
  r = go(films(), visit(), r.state, 500);
  const p = films({}, 2000);
  r = go(p, visit(), r.state, 600); near(val(r, '0/tl', 'Position'), 0.6);
  r = go(p, visit(), r.state, 2500);
  assert.equal(fired(r).length, 1); near(fired(r)[0].t, 2000, 1e-3);
});

// ---------------------------------------------------------------- runs, content, automata
const part = (id: string, nodes: Record<string, GraphNode>, wires: string, outs: string[], ins: [string, any][] = [], kind: any = 'number'): Part =>
  ({ format: 1, id, name: id, inputs: ins.map(([name, kind]) => ({ name, kind })), outputs: outs.map(name => ({ name, kind })), graph: { nodes, wires: w(wires) } });

test('a block used twice: each use gets its own content', () => {
  const base = autumn();
  const p = proj({ d: base.root.nodes.dunes!, s: base.root.nodes.sea!, f: base.root.nodes.forest!, x: n('block:stones', { in: { 'Time Of Day': { value: 0 } } }), y: n('block:stones') },
    'd.Film > x.Film 1; s.Film > x.Film 2; f.Film > y.Film 1; s.Film > y.Film 2', { blocks: base.blocks });
  const r = go(p, visit([run(1, 'block:stones', 'x'), run(2, 'block:stones', 'y')]), startFrame(), 10, [ev(0, 1, 'tl', 'Start'), ev(0, 2, 'tl', 'Start')]);
  assert.equal(val(r, '1/tl', 'Picture').file, 'assets/dunes.mp4');
  assert.equal(val(r, '2/tl', 'Picture').file, 'assets/forest.mp4');
  assert.notEqual(val(r, '1/tl', 'Picture').player, val(r, '2/tl', 'Picture').player);
  // a block no state plays gives its outputs on its node
  near(val(r, '0/x', 'Strip'), 0); near(val(r, '0/y', 'Strip'), 1);
  assert.equal(val(r, '0/x', 'Wall').file, 'assets/dunes.mp4'); assert.equal(val(r, '0/y', 'Wall').file, 'assets/forest.mp4');
});
const dayVisit = (id: number, state: string, block: string, since = 0) => visit([run(id, block === 'water' ? 'block:water' : 'block:stones', block, { by: '0/logic', since })],
  { machines: { '0/logic': at(state) }, channels: { hour: 10.9, screen: 0, speed: 0.5, score: 0 } });
test('the Automata gives the outputs of the block it plays, and they reach the room', () => {
  const p = autumn();
  let r = go(p, dayVisit(1, 'rest', 'water'), startFrame(), 500);
  assert.deepEqual(r.problems.filter(x => x.level === 'error'), []);
  const strip = val(r, '1/mul', 'Result');
  near(strip, (0.5 + 0.5 * Math.sin(Math.PI / 2)) * 1.5);
  near(val(r, '0/logic', 'Strip'), strip);
  assert.equal(val(r, '0/logic', 'State'), 'Rest');
  assert.equal(val(r, '0/logic', 'Wall') ?? null, null);
  assert.deepEqual([val(r, '0/strip', 'Colour')].flat(), [{ r: 1, g: 1, b: 1 }], 'a number on a colour pin is grey, held to 0..1');
  r = go(p, dayVisit(2, 'day', 'day'), startFrame(), 100, [ev(0, 2, 'tl', 'Start')]);
  assert.equal(val(r, '0/logic', 'State'), 'Day');
  const wall = val(r, '0/logic', 'Wall');
  assert.equal(wall.file, 'assets/dunes.mp4');
  assert.deepEqual(val(r, '0/wall', 'Picture'), wall); assert.equal(val(r, '0/side', 'Picture') ?? null, null);
  const g = val(one('artlux/hour-to-value@1', {}, { Hour: 10.9 }), '0/a', 'Value');
  near([val(r, '0/strip', 'Colour')].flat()[0].r, g);
});
test('a block that a state plays gives nothing on its own node', () => {
  const r = go(autumn(), dayVisit(1, 'rest', 'water'), startFrame(), 500);
  assert.equal(val(r, '0/water', 'Strip') ?? null, null);
});
test('State is the name of the first level, also with states inside, in a block', () => {
  const p = autumn();
  const v = visit([run(3, 'block:quiz', 'quiz', { by: '0/logic' })], { machines: { '0/logic': at('quiz'), '3/au': at('ok'), '3/au/ok': at('p2') } });
  const r = go(p, v, startFrame(), 0);
  assert.equal(val(r, '3/au', 'State'), 'Right');
  assert.equal(val(r, '0/logic', 'State'), 'Quiz');
});
const deep = (order: 'pq' | 'qp') => {
  const P = part('p', { c: n('artlux/multiply@1', { in: { A: { value: 2 } } }), o: n('out') }, 'c.Result > o.X; c.Result > o.Y', ['X', 'Y']);
  const Q = part('q', { c: n('artlux/multiply@1', { in: { A: { value: 3 } } }), o: n('out') }, 'c.Result > o.X', ['X']);
  const st = (name: string, more: Partial<State>): State => ({ name, at: [0, 0], ...more });
  const inside: Machine = { first: 'b', states: { b: st('B', { play: 'nq' }) }, arrows: [] };
  const m: Machine = { first: 'a', states: { a: st('A', { play: 'np', inside }) }, arrows: [] };
  const p = proj({ au: n('automata', { machine: m }), np: n('block:p'), nq: n('block:q') }, '', { blocks: { p: P, q: Q } });
  // run numbers both ways: depth decides, not the number
  const [ip, iq] = order === 'pq' ? [1, 2] : [2, 1];
  return go(p, visit([run(ip!, 'block:p', 'np', { by: '0/au' }), run(iq!, 'block:q', 'nq', { by: '0/au/a' })], { machines: { '0/au': at('a'), '0/au/a': at('b') } }), startFrame(), 0);
};
for (const order of ['pq', 'qp'] as const) test(`the deepest played block is shown; a pin it has not is nothing (${order})`, () => {
  const r = deep(order);
  near(val(r, '0/au', 'X'), 3);
  assert.equal(val(r, '0/au', 'Y') ?? null, null);
  assert.equal(val(r, '0/au', 'State'), 'A');
});

const menus = (puck?: 1 | 2) => proj({ m: n('puck:k', puck ? { puck } : {}), t: n('artlux/table@1') }, 'm.Puck UI > t.Puck UI',
  { pucks: { k: part('k', { pg: n('artlux/puck-page@1', { in: { Page: { value: 'Menu' } } }), o: n('out') }, 'pg.Puck UI > o.Puck UI', ['Puck UI'], [], 'picture') } });
const pv = visit([run(1, 'puck:k', 'm', { puck: 2 }), run(2, 'puck:k', 'm', { puck: 1 })], { pucks: { 1: { here: true, run: 2, channels: {} }, 2: { here: true, run: 1, channels: {} } } });
const page = (r: number) => ({ kind: 'page', run: r, page: 'Menu' });
test('two pucks: a list in the order of the pucks', () => {
  const r = go(menus(), pv, startFrame(), 0);
  assert.deepEqual(val(r, '0/m', 'Puck UI'), [page(2), page(1)]);
  assert.deepEqual(val(r, '0/t', 'Puck UI'), [page(2), page(1)]);
  assert.deepEqual(val(go(menus(), visit(), startFrame(), 0), '0/m', 'Puck UI'), []);
});
test('a puck node with a number gives one value, or nothing', () => {
  const r = go(menus(2), pv, startFrame(), 0);
  assert.deepEqual(val(r, '0/m', 'Puck UI'), page(1));
  assert.deepEqual(val(r, '0/t', 'Puck UI'), page(1), 'a pin that takes one or several passes one on as it is');
  assert.equal(val(go(menus(2), visit(), startFrame(), 0), '0/m', 'Puck UI') ?? null, null);
});
test('a channel of a puck: inside its run, its own puck; outside, the puck named', () => {
  const p = proj({ m: n('puck:k'), a: n('artlux/multiply@1', { in: { A: { channel: 'c', puck: 2 } } }) }, '',
    { channels: { c: chan(1, 'puck') }, pucks: { k: part('k', { a: n('artlux/multiply@1', { in: { A: { channel: 'c' } } }) }, '', []) } });
  const v = { ...pv, pucks: { 1: { here: true, run: 2, channels: { c: 11 } }, 2: { here: true, run: 1, channels: { c: 22 } } } };
  const r = go(p, v, startFrame(), 0);
  near(val(r, '2/a', 'Result'), 11); near(val(r, '1/a', 'Result'), 22); near(val(r, '0/a', 'Result'), 22);
});

// ---------------------------------------------------------------- the node API: events, time, memory, chance, conversions
const spy: Registry = { ...registry,
  'test/ears@1': def([{ name: 'In', kind: 'event' }], [{ name: 'Got', kind: 'list' }, { name: 'Ctx', kind: 'list' }], c => ({ out: { Got: c.events as any, Ctx: [c.t, c.dt, c.since, c.run, c.node, c.puck ?? null] } })),
  'test/count@1': def([], [num('N'), num('R')], (c, _i, m: number) => ({ out: { N: m + 1, R: c.random() }, memory: m + 1 }), { create: () => 0, set: [num('S')] }),
};
test('an event order reaches its node with its exact time, oldest first, once', () => {
  const p = proj({ e: n('test/ears@1'), o: n('test/ears@1') });
  let r = go(p, visit(), startFrame(), 1250, [ev(1234.5, 0, 'e', 'In', 'x'), ev(1249.75, 0, 'e', 'In')], spy);
  const got = val(r, '0/e', 'Got');
  assert.deepEqual(got.map((x: any) => [x.pin, x.t, x.data ?? null]), [['In', 1234.5, 'x'], ['In', 1249.75, null]]);
  assert.deepEqual(val(r, '0/o', 'Got'), []);
  r = go(p, visit(), r.state, 1266, [], spy);
  assert.deepEqual(val(r, '0/e', 'Got'), []);
});
test('ctx: clock, run, puck; dt of a first frame counts from the start of the run', () => {
  const p = proj({ m: n('puck:k'), e: n('test/ears@1') }, '', { pucks: { k: part('k', { e: n('test/ears@1') }, '', []) } });
  const v = visit([run(4, 'puck:k', 'm', { puck: 2, since: 900 })], { pucks: { 2: { here: true, run: 4, channels: {} } } });
  let r = go(p, v, startFrame(), 1000, [], spy);
  assert.deepEqual(val(r, '4/e', 'Ctx'), [1000, 100, 900, 4, 'e', 2]);
  r = go(p, v, r.state, 1016, [], spy);
  assert.deepEqual(val(r, '4/e', 'Ctx'), [1016, 16, 900, 4, 'e', 2]);
  assert.deepEqual(val(r, '0/e', 'Ctx'), [1016, 16, 0, 0, 'e', null]);
});
const counting = (s = 0) => proj({ c: n('test/count@1', { set: { S: s } }), d: n('test/count@1'), m: n('block:k') }, '', { blocks: { k: part('k', { c: n('test/count@1') }, '', []) } });
const withRun = (id: number) => visit([run(id, 'block:k', 'm')]);
test('memory lives with the run and dies with it', () => {
  let r = go(counting(), withRun(2), startFrame(), 0, [], spy);
  r = go(counting(), withRun(2), r.state, 16, [], spy);
  assert.equal(val(r, '2/c', 'N'), 2);
  r = go(counting(), visit(), r.state, 32, [{ t: 20, kind: 'stop', run: 2 }], spy);
  assert.equal(r.values['2/c'], undefined);
  for (const k of ['memory', 'last', 'draws'] as const) assert.deepEqual(Object.keys(r.state[k]).filter(x => x.startsWith('2/')), [], k);
  r = go(counting(), withRun(3), r.state, 48, [{ t: 40, kind: 'start', run: 3 }], spy);
  assert.equal(val(r, '3/c', 'N'), 1); assert.equal(val(r, '0/c', 'N'), 4);
});
test('newVisit forgets what run 0 remembered', () => {
  let r = go(counting(), visit(), startFrame(), 0, [], spy);
  r = go(counting(), visit(), r.state, 16, [], spy);
  r = go(counting(), visit([], { visit: 2 }), r.state, 32, [{ t: 20, kind: 'newVisit' }], spy);
  assert.equal(val(r, '0/c', 'N'), 1);
  const p = proj({ a: n('artlux/damper@1', { in: { Input: { channel: 'x' } } }) }, '', { channels: { x: chan(0) } });
  r = go(p, visit([], { channels: { x: 0 } }), startFrame(), 0);
  r = go(p, visit([], { visit: 2, channels: { x: 8 } }), r.state, 16, [{ t: 10, kind: 'newVisit' }]);
  near(val(r, '0/a', 'Output'), 8);
  let q = go(films(), visit(), startFrame(), 0, [ev(0, 0, 'tl', 'Start')]);
  q = go(films(), visit([], { visit: 2 }), q.state, 100, [{ t: 50, kind: 'newVisit' }]);
  q = go(films(), visit([], { visit: 2 }), q.state, 2000);
  assert.equal(fired(q).length, 0, 'the old film must not finish in the new visit');
});
test('a changed setting starts a node again; only that node', () => {
  let r = go(counting(1), visit(), startFrame(), 0, [], spy);
  r = go(counting(1), visit(), r.state, 16, [], spy);
  r = go(counting(2), visit(), r.state, 32, [], spy);
  assert.equal(val(r, '0/c', 'N'), 1); assert.equal(val(r, '0/d', 'N'), 3);
});
test('chance: from visit, run, node and count; replayed the same', () => {
  const seq = (v: Visit, frames = 4) => { let s = startFrame(); const out: number[][] = [[], [], []]; for (let i = 0; i < frames; i++) { const r = go(counting(), v, s, i * 16, [], spy); s = JSON.parse(JSON.stringify(r.state)); ['0/c', '0/d', '2/c'].forEach((k, j) => out[j]!.push(val(r, k, 'R'))); } return out; };
  const a = seq(withRun(2));
  assert.deepEqual(seq(withRun(2)), a);
  const all = a.flat();
  assert.equal(new Set(all).size, all.length, 'every node, run and draw has its own number');
  for (const x of all) assert.ok(x >= 0 && x < 1);
  assert.notDeepEqual(seq({ ...withRun(2), visit: 2 }), a);
});
test('conversions on a wire', () => {
  const reg: Registry = { ...registry, 'test/in@1': def([{ name: 'S', kind: 'switch', value: false }, num('N'), { name: 'C', kind: 'colour', value: { r: 0, g: 0, b: 0 } }, { name: 'L', kind: 'list', value: [] }], [{ name: 'All', kind: 'list' }], (_c, i) => ({ out: { All: [i.S!, i.N!, i.C!, i.L!] } })),
    'test/bool@1': def([], [{ name: 'B', kind: 'switch', value: false }], () => ({ out: { B: true } })) };
  const f = (x: number) => { const p = proj({ m: n('artlux/multiply@1', { in: { A: { value: x } } }), b: n('test/bool@1'), t: n('test/in@1'), u: n('test/in@1') }, 'm.Result > t.S; b.B > t.N; m.Result > t.C; m.Result > t.L; b.B > u.S'); return val(go(p, visit(), startFrame(), 0, [], reg), '0/t', 'All'); };
  assert.deepEqual(f(0.5), [true, 1, { r: .5, g: .5, b: .5 }, [0.5]]);
  assert.deepEqual(f(0.49), [false, 1, { r: .49, g: .49, b: .49 }, [0.49]]);
});
test('writes of a frame are one input, authored by their node', () => {
  const reg: Registry = { ...registry, 'test/write@1': def([], [], c => ({ out: {}, write: [{ channel: 'c', value: c.run }, { channel: 'c', value: c.node }] })) };
  const p = proj({ z: n('test/write@1'), a: n('test/write@1'), k: n('block:k'), l: n('block:k') }, '', { channels: { c: chan(0) }, blocks: { k: part('k', { a: n('test/write@1') }, '', []) } });
  const r = go(p, visit([run(10, 'block:k', 'k'), run(2, 'block:k', 'l')]), startFrame(), 40, [], reg);
  const writes = r.inputs.filter(i => i.kind === 'writes') as any[];
  assert.equal(writes.length, 1);
  assert.ok(writes[0].t <= 40);
  for (const x of writes[0].writes) { assert.equal(x.channel, 'c'); assert.equal(x.author.by, 'node'); }
  const ids = writes[0].writes.map((x: any) => `${x.author.run}/${x.author.node}:${x.value}`);
  assert.deepEqual(ids.filter((x: string) => x.startsWith('0/')), ['0/a:0', '0/a:a', '0/z:0', '0/z:z']);
  // The order between runs is the step's work (build.md §4), tested in ix-logic.
  assert.ok(ids.includes('2/a:2') && ids.includes('10/a:10'), ids.join(' '));
});

// ---------------------------------------------------------------- problems and loops
const bad: Registry = { ...registry,
  'test/flaky@1': def([num('X')], [num('Y')], (_c, i) => { const x = i.X as number; if (x === 1) throw new Error('boom'); return { out: { Y: x === 2 ? NaN : x === 3 ? Infinity : x * 10 } }; }),
  'test/add1@1': def([num('In')], [num('Result')], (_c, i) => ({ out: { Result: (i.In as number) + 1 } })),
};
for (const [x, what] of [[1, 'throws'], [2, 'gives NaN'], [3, 'gives Infinity']] as const) test(`a node that ${what} keeps its last good value, with a problem; the others go on`, () => {
  const p = proj({ f: n('test/flaky@1', { in: { X: { channel: 'x' } } }), g: n('test/add1@1'), h: n('test/add1@1', { in: { In: { channel: 'x' } } }) }, 'f.Y > g.In', { channels: { x: chan(0) } });
  const v = (x: number) => visit([], { channels: { x } });
  let r = go(p, v(5), startFrame(), 0, [], bad);
  assert.deepEqual(r.problems, []);
  r = go(p, v(x), r.state, 16, [], bad);
  assert.equal(val(r, '0/f', 'Y'), 50); assert.equal(val(r, '0/g', 'Result'), 51); assert.equal(val(r, '0/h', 'Result'), x + 1);
  assert.ok(r.problems.some(q => q.node === 'f'), JSON.stringify(r.problems));
  r = go(p, v(x), JSON.parse(JSON.stringify(r.state)), 32, [], bad);
  assert.equal(val(r, '0/f', 'Y'), 50);
  r = go(p, v(6), r.state, 48, [], bad);
  assert.equal(val(r, '0/f', 'Y'), 60); assert.deepEqual(r.problems, []);
});
test('bad from the very first frame: no NaN anywhere, the others go on', () => {
  const p = proj({ f: n('test/flaky@1', { in: { X: { value: 2 } } }), g: n('test/add1@1') }, 'f.Y > g.In');
  const r = go(p, visit(), startFrame(), 0, [], bad);
  assert.ok(Number.isFinite(val(r, '0/g', 'Result')));
  assert.ok(r.problems.some(q => q.node === 'f'));
});
test('an unknown node is a problem, not a crash', () => {
  const p = proj({ u: n('nobody/nothing@1'), g: n('test/add1@1', { in: { In: { value: 4 } } }), h: n('test/add1@1') }, 'u.Y > h.In');
  const r = go(p, visit(), startFrame(), 0, [], bad);
  assert.equal(val(r, '0/g', 'Result'), 5); assert.equal(val(r, '0/h', 'Result'), 1);
  assert.ok(r.problems.some(q => q.node === 'u'));
});
test('a loop is an error; its nodes keep the last good value; the others go on', () => {
  const nodes = () => ({ a: n('test/add1@1', { in: { In: { channel: 'x' } } }), b: n('test/add1@1'), c: n('test/add1@1', { in: { In: { channel: 'x' } } }), s: n('test/add1@1') });
  const ch = { channels: { x: chan(0) } };
  let r = go(proj(nodes(), 'a.Result > b.In', ch), visit([], { channels: { x: 5 } }), startFrame(), 0, [], bad);
  assert.equal(val(r, '0/b', 'Result'), 7);
  r = go(proj(nodes(), 'a.Result > b.In; b.Result > a.In; s.Result > s.In', ch), visit([], { channels: { x: 9 } }), r.state, 16, [], bad);
  assert.equal(val(r, '0/a', 'Result'), 6); assert.equal(val(r, '0/b', 'Result'), 7); assert.equal(val(r, '0/c', 'Result'), 10);
  for (const id of ['a', 'b', 's']) assert.ok(r.problems.some(q => q.level === 'error' && (q.node === id || q.node === 'a' || q.node === 'b') ), id);
  assert.ok(r.problems.some(q => q.level === 'error' && q.node === 's'), 'the self loop');
  assert.ok(!r.problems.some(q => q.node === 'c'));
});
test('FrameDelay breaks a loop: one more each frame, whichever way the ids sort', () => {
  for (const [d, a] of [['a', 'z'], ['z', 'a']] as const) {
    const p = proj({ [d]: n('artlux/framedelay@1'), [a]: n('test/add1@1') }, `${d}.Output > ${a}.In; ${a}.Result > ${d}.Input`);
    let s = startFrame(); const got: unknown[] = [];
    for (let i = 0; i < 4; i++) { const r = go(p, visit(), s, i * 16, [], bad); s = r.state; got.push(val(r, `0/${a}`, 'Result')); assert.deepEqual(r.problems, []); }
    assert.deepEqual(got, [1, 2, 3, 4]);
  }
});
test('round through a patch is a loop only when it goes through its nodes', () => {
  const p = (w: string) => proj({ k: n('block:k'), g: n('test/add1@1') }, 'k.X > g.In; g.Result > k.V', { blocks: { k: part('k', { c: n('test/add1@1'), i: n('in'), o: n('out') }, w, ['X'], [['V', 'number']]) } });
  const of = (w: string) => go(p(w), visit([run(1, 'block:k', 'k')]), startFrame(), 0, [], bad).problems;
  assert.deepEqual(of('c.Result > o.X'), []);
  assert.ok(of('i.V > c.In; c.Result > o.X').some(q => q.level === 'error'));
});
test('an Automata with all it plays counts as one node: round through it is a loop', () => {
  const m: Machine = { first: 'a', states: { a: { name: 'A', at: [0, 0], play: 'k' } }, arrows: [] };
  const p = proj({ au: n('automata', { machine: m }), k: n('block:k'), g: n('test/add1@1') }, 'au.X > g.In; g.Result > k.V', { blocks: { k: part('k', { c: n('test/add1@1'), i: n('in'), o: n('out') }, 'c.Result > o.X', ['X'], [['V', 'number']]) } });
  const r = go(p, visit([run(1, 'block:k', 'k', { by: '0/au' })], { machines: { '0/au': at('a') } }), startFrame(), 0, [], bad);
  assert.ok(r.problems.some(q => q.level === 'error'), JSON.stringify(r.problems));
});

// ---------------------------------------------------------------- frame rate, saving, purity
const moving = () => proj({ l: n('artlux/lfo@1', { in: { Speed: { channel: 'sp' } } }), d: n('artlux/damper@1', { in: { Time: { value: 0.3 } } }) }, 'l.Wave > d.Input', { channels: { sp: chan(1) } });
const drive = (hz: number | 'random', speed: (t: number) => number, end = 3000) => {
  let s = startFrame(), r = go(moving(), visit([], { channels: { sp: speed(0) } }), s, 0); s = r.state;
  for (const t of cuts(hz, end)) { r = go(moving(), visit([], { channels: { sp: speed(t) } }), s, t); s = r.state; }
  return r;
};
test('inputs that do not move: the same values however time is cut', () => {
  const p = proj({ l: n('artlux/lfo@1', { in: { Speed: { value: 0.7 } } }) });
  const end = (hz: any) => { let s = startFrame(), r!: FrameResult; for (const t of cuts(hz, 3000)) { r = go(p, visit(), s, t); s = r.state; } return val(r, '0/l', 'Wave'); };
  for (const hz of [30, 60, 144, 'random'] as const) near(end(hz), 0.5 + 0.5 * Math.sin(2 * Math.PI * 2.1), 1e-6, String(hz));
});
test('moving inputs: 30 and 144 images a second differ by less than 1 %', () => {
  const sp = (t: number) => 1 + Math.sin(t / 400);
  const a = drive(30, sp), b = drive(144, sp);
  near(val(a, '0/l', 'Wave'), val(b, '0/l', 'Wave'), 0.01, 'LFO');
  near(val(a, '0/d', 'Output'), val(b, '0/d', 'Output'), 0.01, 'Damper');
});
const busy = () => {
  const p = autumn();
  Object.assign(p.root.nodes, { fd: n('artlux/framedelay@1'), dm: n('artlux/damper@1'), own: n('test/count@1') });
  p.root.wires.push(...w('logic.Strip > dm.Input; dm.Output > fd.Input'));
  return p;
};
const busyVisit = (t: number) => ({ ...dayVisit(2, 'day', 'day'), channels: { hour: 6 + t / 1000, screen: t > 400 ? 1 : 0, speed: 0.5, score: 0 } });
const play = (p: Project, v: (t: number) => Visit, s: FrameState, from: number, to: number) => {
  const out: FrameResult[] = [];
  for (let i = from; i < to; i++) { const r = go(p, v(i * 400), s, i * 400, i === 1 ? [ev(16, 2, 'tl', 'Start')] : [], spy); s = r.state; out.push(r); }
  return out;
};
test('the state is plain JSON: saved and restored mid run, it goes on the same, with no new event', () => {
  const whole = play(busy(), busyVisit, startFrame(), 0, 40);
  for (const cut of [2, 13, 30]) {
    const saved = JSON.parse(JSON.stringify(whole[cut - 1]!.state));
    const rest = play(busy(), busyVisit, saved, cut, 40);
    assert.deepEqual(JSON.parse(JSON.stringify(rest)), JSON.parse(JSON.stringify(whole.slice(cut))));
  }
  assert.equal(whole.flatMap(fired).length, 1);
});
test('the order of keys and wires in the files changes nothing', () => {
  const a = play(busy(), busyVisit, startFrame(), 0, 30);
  const p = shuffled(busy()) as Project; p.root.wires.reverse(); for (const b of Object.values(p.blocks)) b.graph.wires.reverse();
  const b = play(p, t => shuffled(busyVisit(t)), startFrame(), 0, 30);
  assert.deepEqual(b.map(r => [r.values, r.inputs, r.problems]), a.map(r => [r.values, r.inputs, r.problems]));
});
test('nothing that comes in is changed', () => {
  let s = startFrame();
  for (let i = 0; i < 30; i++) { const r = go(freeze(busy()), freeze(busyVisit(i * 400)), freeze(s), i * 400, freeze(i === 1 ? [ev(16, 2, 'tl', 'Start')] : []), spy); assert.deepEqual(r.problems.filter(q => q.level === 'error'), []); s = r.state; }
});
// The shared computers of CI are several times slower.
const LONGEST = process.env.CI ? 20 : 5;
test(`10 simulated minutes of autumn at 60 Hz: under ${LONGEST} s, and the state does not grow`, () => {
  const p = autumn(); let s = startFrame(), id = 0, size = 0, max = 0, count = 0; let orders: Order[] = [];
  const t0 = process.hrtime.bigint();
  let v!: Visit;
  for (let i = 0; i <= 36000; i++) {
    const t = i * 1000 / 60;
    if (i % 900 === 0) {
      const old = id; id += 1; const day = id % 2 === 0;
      v = dayVisit(id, day ? 'day' : 'rest', day ? 'day' : 'water', t);
      orders = [{ t, kind: 'stop', run: old }, { t, kind: 'start', run: id }, ...(day ? [ev(t, id, 'tl', 'Start')] : [])];
    }
    const r = go(p, v, s, t, orders); orders = []; s = r.state; count += fired(r).length;
    if (i % 900 === 899) { const len = JSON.stringify(s).length; if (i < 3600) size = Math.max(size, len); max = Math.max(max, len); }
  }
  const secs = Number(process.hrtime.bigint() - t0) / 1e9;
  assert.ok(secs < LONGEST, `${secs} s`);
  assert.ok(max <= size * 1.2 + 100, `state grew from ${size} to ${max}`);
  assert.equal(count, 20, 'every day run finishes once');
});

// ---------------------------------------------------------------- added for mutants that survived
test('events are oldest first whatever order the orders came in', () => {
  const r = go(proj({ e: n('test/ears@1') }), visit(), startFrame(), 100, [ev(90, 0, 'e', 'In', 'late'), ev(20, 0, 'e', 'In', 'early')], spy);
  assert.deepEqual(val(r, '0/e', 'Got').map((x: any) => x.data), ['early', 'late']);
});
test('a node wired to itself keeps its last good value, frame after frame', () => {
  const p = (wire: string) => proj({ s: n('test/add1@1', { in: { In: { value: 4 } } }) }, wire);
  let r = go(p(''), visit(), startFrame(), 0, [], bad);
  const self = p('s.Result > s.In');
  for (const t of [16, 32, 48]) { r = go(self, visit(), r.state, t, [], bad); assert.equal(val(r, '0/s', 'Result'), 5); }
  assert.equal(r.problems.filter(q => q.level === 'error' && q.node === 's').length, 1);
});
test('round through an Automata and what it plays: one problem, and the values of the loop are kept', () => {
  const m: Machine = { first: 'a', states: { a: { name: 'A', at: [0, 0], play: 'k' } }, arrows: [] };
  const blocks = { k: part('k', { c: n('test/add1@1'), i: n('in'), o: n('out') }, 'i.V > c.In; c.Result > o.X', ['X'], [['V', 'number']]) };
  const p = (wire: string) => proj({ au: n('automata', { machine: m }), k: n('block:k', { in: { V: { channel: 'x' } } }), g: n('test/add1@1') }, 'au.X > g.In' + wire, { blocks, channels: { x: chan(0) } });
  const v = visit([run(1, 'block:k', 'k', { by: '0/au' })], { machines: { '0/au': at('a') }, channels: { x: 5 } });
  let r = go(p(''), v, startFrame(), 0, [], bad);
  assert.equal(val(r, '0/g', 'Result'), 7);
  const loop = p('; g.Result > k.V');
  for (const t of [16, 32, 48]) { r = go(loop, v, r.state, t, [], bad); assert.equal(val(r, '0/au', 'X'), 6, `t=${t}`); assert.equal(val(r, '0/g', 'Result'), 7); }
  assert.equal(r.problems.filter(q => q.level === 'error').length, 1, JSON.stringify(r.problems));
});
test('problems, events and writes do not follow the order of the keys in the file', () => {
  const reg: Registry = { ...bad, 'test/shout@1': def([], [{ name: 'Go', kind: 'event' }], c => ({ out: {}, fire: [{ pin: 'Go', t: c.t }], write: [{ channel: 'c', value: c.node }] })) };
  const p = proj({ b: n('nobody/b@1'), a: n('nobody/a@1'), f: n('test/flaky@1', { in: { X: { value: 1 } } }), e: n('test/flaky@1', { in: { X: { value: 1 } } }),
    s: n('test/add1@1'), r: n('test/add1@1'), z: n('test/shout@1'), y: n('test/shout@1') }, 's.Result > s.In; r.Result > r.In', { channels: { c: chan(0) } });
  const a = go(p, visit(), startFrame(), 16, [], reg), b = go(shuffled(p), visit(), startFrame(), 16, [], reg);
  assert.deepEqual(b.problems, a.problems);
  assert.deepEqual(b.inputs, a.inputs);
});
