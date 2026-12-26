// The node Channel in whole visits: who writes, who wins, what a new visit does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Channel, Graph, GraphNode, Project, Value } from '@artlux/ix-contracts';
import { playFrame, startPlay } from '../src/index.ts';

type In = Record<string, Value>;
const at: [number, number] = [0, 0], vals = (i: In) => Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }]));
const n = (use: string, more: Partial<GraphNode> = {}): GraphNode => ({ use: use === 'automata' ? use : `artlux/${use}@1`, at, ...more });
const chan = (more: Partial<Channel> = {}): Channel => ({ name: 'c', kind: 'number', start: 0, of: 'table', write: 'all', ...more });
/** 'a.Out Pin > b.In; …' */
const wires = (list: string): Graph['wires'] => list.split(';').filter(Boolean).map(l => { const [from, to] = l.trim().split(' > ').map(p => { const i = p.indexOf('.'); return [p.slice(0, i), p.slice(i + 1)] as [string, string]; }); return { from: from!, to: to! }; });
const wide = (nodes: Record<string, GraphNode>, w: string, channels: Project['channels']): Project => ({ format: 1, name: 'P', root: { nodes, wires: wires(w) }, blocks: {}, pucks: {}, channels, room: { format: 1, outputs: {} } });
class Go { play; out; t = 0; said = new Set<string>(); log: string[] = [];
  constructor(p: Project) { const r = startPlay(p, 0); this.play = r.play; this.out = r.out; this.hear(); }
  hear() { this.out.problems.forEach(p => this.said.add(p.text)); this.log.push(...this.out.log.map(l => `${l.kind} ${l.text}`)); }
  go(ms: number, hands: Parameters<typeof playFrame>[1]['hands'] = []) { for (const end = this.t + ms; this.t < end;) { this.t += 10; const r = playFrame(this.play, { t: this.t, touch: [], hands }); this.play = r.play; this.out = r.out; hands = []; this.hear(); } return this; }
  c(id: string) { return this.play.visit.channels[id]; } v(k: string) { return this.out.values[k]!; } }
const ch = (Channel: string, i: In = {}) => n('channel', { set: { Channel }, in: vals(i) });
test('Channel: reads without a wire, writes what arrives when it changes, and gives the kind of the channel', () => {
  const g = new Go(wide({ box: n('io-box', { set: { Value: 5 } }), w: ch('a'), r: ch('a'), t: ch('t') }, 'box.Output > w.Value', { a: chan({ name: 'a' }), t: chan({ name: 't', kind: 'text', start: 'hi' }) })).go(30);
  assert.equal(g.c('a'), 5); assert.equal(g.v('0/r').Value, 5); assert.equal(g.v('0/t').Value, 'hi'); assert.deepEqual([...g.said], []);
  g.go(20, [{ t: 40, kind: 'turn', channel: 'a', value: 7 }]); assert.equal(g.c('a'), 7, 'the hand wrote it after the node: its value stays until the node has a new one');
});
test('Channel: with a wire on Write only then, also a value that is written by hand', () => {
  const g = new Go(wide({ s: n('stopwatch'), r: n('round'), c: n('changed'), w: ch('a', { Value: 9 }) }, 's.Time > r.Input; r.Output > c.Input; c.Changed > w.Write', { a: chan({ name: 'a' }) })).go(400); assert.equal(g.c('a'), 0); g.go(200); assert.equal(g.c('a'), 9);
});
test('Channel: Changed says when anybody wrote it, and nothing at the start', () => {
  const g = new Go(wide({ r: ch('a'), c: n('counter') }, 'r.Changed > c.Up', { a: chan({ name: 'a', start: 3 }) })).go(50); assert.equal(g.v('0/c').Value, 0); g.go(50, [{ t: 55, kind: 'turn', channel: 'a', value: 4 }]); assert.equal(g.v('0/c').Value, 1);
});
test('Channel: a ring through it counts one image after the other, and nothing waits for itself', () => {
  for (const p of [wide({ w: ch('a'), plus: n('add', { in: vals({ B: 1 }) }) }, 'w.Value > plus.A; plus.Result > w.Value', { a: chan({ name: 'a', max: 1000 }) }), wide({ r: ch('a'), w: ch('a'), plus: n('add', { in: vals({ B: 1 }) }) }, 'r.Value > plus.A; plus.Result > w.Value', { a: chan({ name: 'a', max: 1000 }) })]) { const g = new Go(p), from = g.c('a') as number; g.go(100); assert.equal(g.c('a'), from + 10); assert.deepEqual([...g.said], []); }
});
test('Channel: two writers. The last change wins; at the same moment the last by name, and the other one says so', () => {
  const g = new Go(wide({ x: n('io-box', { set: { Value: 1 } }), y: n('io-box', { set: { Value: 2 } }), w1: ch('a'), w2: ch('a') }, 'x.Output > w1.Value; y.Output > w2.Value', { a: chan({ name: 'a' }) })).go(20);
  assert.equal(g.c('a'), 2); assert.deepEqual([...g.said], ['w1: w2 writes into the channel a at the same moment, and wins']);
});
test('Channel: an Automata that writes in the same image has the last word, for its state is entered after the nodes were computed', () => {
  const machine = { first: 'one', states: { one: { name: 'One', at }, two: { name: 'Two', at, sets: [{ channel: 'a', to: 50 }] } }, arrows: [{ id: 'x', from: 'one', to: 'two', when: { word: 'go' } }] };
  const g = new Go(wide({ s: n('stopwatch'), r: n('round', { in: vals({ Step: 0.5 }) }), c: n('changed'), w: ch('a'), auto: n('automata', { machine }) }, 's.Time > r.Input; r.Output > c.Input; c.Changed > auto.go; r.Output > w.Value', { a: chan({ name: 'a' }) }));
  g.go(270); assert.equal(g.c('a'), 50); g.go(400); assert.equal(g.c('a'), 50); g.go(200); assert.equal(g.c('a'), 1, 'and the next new value of the node is written again');
});
test('Channel: a new visit puts it back to its start, and then what arrives is written again; one that is kept stays', () => {
  const g = new Go(wide({ box: n('io-box', { set: { Value: 5 } }), w: ch('a') }, 'box.Output > w.Value', { a: chan({ name: 'a', start: 1 }), k: chan({ name: 'k', keep: true }) })).go(20, [{ t: 5, kind: 'turn', channel: 'k', value: 8 }]);
  g.go(20, [{ t: 25, kind: 'turn', channel: 'a', value: 3 }]); assert.equal(g.c('a'), 3); g.go(10, [{ t: 45, kind: 'newVisit' }]); assert.equal(g.c('k'), 8); g.go(20); assert.equal(g.c('a'), 5);
});
test('Channel: what cannot be written is said, and the value stays: locked, of a puck, too large, of another kind, not there', () => {
  const p = (c: Parameters<typeof chan>[0], from = n('io-box', { set: { Value: 50 } }), wire = 'x.Output > w.Value') => new Go(wide({ x: from, w: ch('a') }, wire, { a: chan({ name: 'a', ...c }) })).go(30);
  let g = p({ write: 'logic' }); assert.equal(g.c('a'), 0); assert.match([...g.said].join(), /only the logic/); assert.ok(!g.log.some(l => /refused/.test(l)));
  g = p({ of: 'puck' }); assert.match([...g.said].join(), /into the puck UI/);
  g = p({ max: 10 }); assert.equal(g.c('a'), 10); assert.match([...g.said].join(), /50 is outside the limits of the channel: it writes 10/);
  g = p({ kind: 'colour', start: { r: 0, g: 1, b: 0 } }, n('format-number'), 'x.Text > w.Value'); assert.deepEqual(g.c('a'), { r: 0, g: 1, b: 0 }); assert.match([...g.said].join(), /cannot use what arrives/);
  g = new Go(wide({ w: ch('gone') }, '', {})).go(30); assert.match([...g.said].join(), /no channel gone/); g = new Go(wide({ w: n('channel') }, '', {})).go(30); assert.deepEqual([...g.said], []);
});
