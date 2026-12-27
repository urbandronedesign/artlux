// A time line around a puck: turned, held at its marks, stopped at its ends, running by itself, and the hand always wins.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { marksOf } from '@artlux/ix-contracts';
import type { Project, Value } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { handsOf, touchable } from '../src/index.ts';
import { feet, runOf, Stage } from './help.ts';

const MARKS = '0 Start\n12 One year\n24 Two years\n60 Five years';
function piece(set: Record<string, Value> = {}, channel = true, marks: Value = MARKS): Project {
  const p = autumn(); p.pucks.menu!.graph.nodes.w = { use: 'artlux/time-ring@1', name: 'Years', at: [0, 900], set: { 'On Page': 'Menu', ...(channel ? { Channel: 'pick' } : { Max: 60 }), ...set }, in: { Marks: { value: marks } } };
  p.pucks.menu!.outputs!.push({ name: 'Mark', kind: 'event' }); p.pucks.menu!.graph.wires.push({ from: ['w', 'Reached'], to: ['out', 'Mark'] }); p.root.nodes.count = { use: 'artlux/counter@1', at: [0, 999] }; p.root.wires.push({ from: ['puck', 'Mark'], to: ['count', 'Up'] });
  if (channel) p.channels.pick = { name: 'pick', kind: 'number', start: 0, min: 0, max: 60, of: 'table', write: 'all' }; return p;
}
class Seat extends Stage {
  angle = 0;
  constructor(p: Project, wait = 500) { super(p); this.turnTo(0); this.wait(wait); }
  turnTo(a: number) { this.angle = a; this.touch = feet(1, 700, 450, a); return this; }
  sweep(by: number, dt = 1000 / 60, speed = 120) { for (const to = this.angle + by; Math.abs(to - this.angle) > 1e-6;) { const d = Math.sign(by) * Math.min(Math.abs(to - this.angle), speed * dt / 1000); this.turnTo(this.angle + d).frame(dt); } return this.wait(400, dt); }
  get says() { return this.out.values[`${runOf(this.play.visit, 'puck:menu', 1)!.id}/w`]!; }
  get v() { return this.says.Value as number; }
  get pick() { return this.play.visit.channels.pick as number; }
  get met() { return this.out.values['0/count']!.Value; }
  tap() { const h = handsOf(this.play.project, touchable(this.play.project, this.play.visit, this.out.values).find(t => t.node === 'w')!, { item: 'Play' }); assert.ok(Array.isArray(h), String(h)); for (const x of h) this.hands.push({ ...x, t: this.t } as never); return this.frame().frame(); }
}
const near = (a: number, b: number, by: number, why = '') => assert.ok(Math.abs(a - b) <= by, `${why}: ${a}, not ${b}`);

test('marks: a line for each, a list of numbers, or only words', () => {
  assert.deepEqual(marksOf('12 One year\n\n0: Start\n1,5 = Soon\n99 too far\n12 twice', 0, 60), [{ at: 0, word: 'Start' }, { at: 1.5, word: 'Soon' }, { at: 12, word: 'One year' }]);
  assert.deepEqual(marksOf([0, 10, 5, NaN], 0, 60).map(m => m.at), [0, 5, 10]); assert.deepEqual(marksOf('Bare\nGreen\nFull', 0, 60).map(m => m.at), [0, 30, 60]); assert.deepEqual(marksOf(['0 A', '7'], 0, 60), [{ at: 0, word: 'A' }, { at: 7, word: '' }]);
  for (const v of ['', null, undefined, true, { x: 1, y: 2 }] as const) assert.deepEqual(marksOf(v, 0, 60), []);
});
test('one turn goes from end to end; near a mark it is held, and between them it moves on: at any frame rate', () => {
  for (const fps of [30, 60, 144]) {
    const s = new Seat(piece()), dt = 1000 / fps; assert.deepEqual([s.v, s.says.Mark, s.says['Mark Number']], [0, 'Start', 1]);
    s.sweep(36, dt); near(s.v, 6, 0.4, `${fps}`); s.sweep(32, dt); assert.equal(s.pick, 12, `${fps}: held a little before it`); assert.equal(s.says.Mark, 'One year'); s.sweep(8, dt); assert.equal(s.pick, 12, 'and a little after it'); s.sweep(32, dt); near(s.v, 18, 0.4); assert.equal(s.says.Mark, 'One year');
    for (let i = 0; i < 6; i++) s.sweep(i % 2 ? 1 : -1, dt); near(s.v, 18, 0.4, 'a hand that trembles');
  }
  const two = new Seat(piece({ Turns: 2, Magnet: 0 })); two.sweep(180); near(two.v, 15, 0.3, 'two turns');
});
test('nothing jumps on the way through a mark', () => { const s = new Seat(piece()); let was = s.v, most = 0; for (let i = 0; i < 160; i++) { s.turnTo(s.angle + 1).frame(); assert.ok(s.v >= was); most = Math.max(most, s.v - was); was = s.v; } assert.ok(most < 0.6, `${most}`); });
test('an end gives way a little and comes back; the way back starts at once', () => {
  const s = new Seat(piece()); for (let i = 0; i < 30; i++) s.turnTo(s.angle - 3).frame(); assert.equal(s.v, 0); assert.ok((s.says.Between as number) < -0.2); s.wait(1500); assert.equal(s.says.Between, 0);
  s.sweep(36); near(s.v, 6, 0.4, 'at once'); s.sweep(500); assert.equal(s.pick, 60); assert.equal(s.says.Mark, 'Five years'); s.sweep(-36); near(s.v, 54, 0.4);
});
test('a tap lets it run and stops it; at the end it stops, and a tap begins again', () => {
  const s = new Seat(piece({ Seconds: 10 })); s.tap(); assert.equal(s.says.Playing, true); s.wait(3000); near(s.pick, 18, 0.5); s.tap(); assert.equal(s.says.Playing, false); const at = s.pick; s.wait(1000); assert.equal(s.pick, at);
  s.tap().wait(9000); assert.deepEqual([s.pick, s.says.Playing], [60, false]); s.tap().wait(1000); near(s.pick, 6, 0.5, 'again from the start');
});
test('a hand takes over at once, from where it stands; a puck that trembles does not', () => {
  const s = new Seat(piece({ Seconds: 10 })); s.tap(); for (let i = 0; i < 60; i++) s.turnTo(i % 2 ? 0.8 : -0.8).frame(); assert.equal(s.says.Playing, true); const at = s.pick;
  s.sweep(20); assert.equal(s.says.Playing, false); near(s.pick, at + 3.8, 1.5); const v = s.pick; s.wait(1000); assert.equal(s.pick, v);
});
test('put down, it runs if the author wants it, once; lifted, it stops and keeps its place', () => {
  const s = new Seat(piece({ Seconds: 10, Plays: 'When it is put down' }), 1500); assert.equal(s.says.Playing, true); s.sweep(10); assert.equal(s.says.Playing, false); s.wait(1000); assert.equal(s.says.Playing, false);
  const at = s.pick; s.touch = []; s.wait(2000); near(s.pick, at, 0.01); s.turnTo(0).wait(1500); assert.ok(s.pick > at);
  const n = new Seat(piece({ Plays: 'Never' })); assert.equal(touchable(n.play.project, n.play.visit, n.out.values).find(t => t.node === 'w')!.items, undefined);
});
test('somebody else moves the channel: it follows, stops, and turning goes on from there', () => {
  const s = new Seat(piece({ Seconds: 10 })); s.tap(); s.hands.push({ t: s.t, kind: 'set', channel: 'pick', value: 40 }); s.wait(300); assert.deepEqual([s.v, s.says.Playing], [40, false]); s.sweep(30); near(s.v, 45, 0.4);
});
test('each mark says once that it is reached, forwards and back', () => {
  const s = new Seat(piece({ Magnet: 0 })); const a = s.met as number; s.sweep(160); assert.equal(s.met, a + 2); s.sweep(-30); assert.equal(s.met, a + 3, 'back to two years'); s.sweep(-3); assert.equal(s.met, a + 3);
});
test('without a channel it keeps its place itself; after a restart it goes on', () => {
  const s = new Seat(piece({}, false)); s.sweep(36); near(s.v, 6, 0.4); const v = s.v; s.restore(); s.wait(1200); assert.equal(s.v, v); s.sweep(36); near(s.v, 12, 0.1);
});
test('while it runs by itself, another node that writes its channel wins, and it stops there', () => {
  const p = piece({ Plays: 'When it is put down', Seconds: 20 }); p.channels.go = { name: 'go', kind: 'switch', start: false, of: 'table', write: 'all' };
  p.root.nodes.go = { use: 'artlux/threshold@1', at: [0, 1200], in: { Value: { channel: 'go' } } }; p.root.nodes.to = { use: 'artlux/channel@1', at: [200, 1200], set: { Channel: 'pick' }, in: { Value: { value: 24 } } }; p.root.wires.push({ from: ['go', 'Goes Above'], to: ['to', 'Write'] });
  const s = new Seat(p, 1500); assert.ok(s.says.Playing && s.pick > 1 && s.pick < 10, String(s.pick));
  s.hands.push({ kind: 'set', t: s.t, channel: 'go', value: true } as never); s.wait(100); assert.equal(s.pick, 24); assert.equal(s.says.Playing, false); s.wait(1000); assert.equal(s.pick, 24); assert.equal(s.v, 24);
  s.tap(); s.wait(1000); assert.ok(s.says.Playing && s.pick > 25, 'Play goes on from there');
});
