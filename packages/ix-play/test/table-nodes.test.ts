// What the nodes Puck, Touches and Idle get from the real recognition, and over a restart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GraphNode, Project } from '@artlux/ix-contracts';
import { restorePlay, savePlay } from '../src/index.ts';
import { feet, json, Stage, TABLE } from './help.ts';

const n = (use: string, more: Partial<GraphNode> = {}): GraphNode => ({ use: `artlux/${use}@1`, at: [0, 0], ...more });
const piece = (): Project => ({ format: 1, name: 'P', root: { nodes: { k: n('puck'), t: n('touches'), i: n('idle', { set: { Seconds: 30 } }) }, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } });
/** Not here: what Touches says beside its taps (ix-graph/test/touch.test.ts). */ const ASIDE = ['Down', 'Up', 'Held', 'Swiped', 'Double Tapped'];
class Heard extends Stage { fired: string[] = []; override frame(dt?: number): this { super.frame(dt); this.fired.push(...this.out.fired.map(f => f.pin).filter(p => !ASIDE.includes(p))); return this; } get puck() { return this.out.values['0/k']!; } }

test('the feet of a puck are no fingers; a tap is heard, also one that is over before the table is sure', () => {
  const s = new Heard(piece()); s.touch = feet(1, 400, 300, 90); s.wait(500);
  assert.deepEqual([s.puck.Here, s.out.values['0/t']!.Count, s.fired], [true, 0, ['Placed']]);
  for (const ms of [35, 200]) { s.touch = [...feet(1, 400, 300, 90), { id: 7 + ms, x: 900, y: 300 }]; s.wait(ms); if (ms > 100) assert.equal(s.out.values['0/t']!.Count, 1); s.touch = feet(1, 400, 300, 90); s.wait(300); }
  assert.deepEqual(s.fired, ['Placed', 'Tapped', 'Tapped']);
});
test('a quick tap is still there when its event is heard: who asks for what was touched gets it; and it is one tap', () => {
  const p = piece(); p.root.nodes.s = n('sample-hold'); p.root.wires = [{ from: ['t', 'Count'], to: ['s', 'Input'] }, { from: ['t', 'Down'], to: ['s', 'Sample'] }];
  for (const dt of [1000 / 60, 1000 / 30, 80]) for (let images = 1; images < 9; images++) {
    const s = new Heard(p), note = `${images} images of ${Math.round(dt)} ms`; s.wait(500); s.touch = [{ id: 7, x: 900, y: 300 }]; for (let i = 0; i < images; i++) s.frame(dt);
    s.touch = []; for (let i = 0; i < 12; i++) s.frame(dt);
    assert.deepEqual([s.out.values['0/s']!.Output, s.out.values['0/t']!.Count], [1, 0], note); if (images * dt < 300) assert.deepEqual(s.fired, ['Tapped'], note);
  }
});
test('a restart with a puck on the table: the nodes see it lost, then here; nothing is placed or lifted', () => {
  const s = new Heard(piece()); s.touch = feet(1, 400, 300, 90); s.wait(500); s.fired = []; const was = s.puck;
  s.touch = []; s.restore(); s.wait(400); assert.deepEqual(s.puck, was, 'not seen yet: where it was');
  s.restore(); s.wait(300); assert.deepEqual(s.puck, was, 'a second restart while it waits');
  s.touch = feet(1, 400, 300, 90); s.wait(1000); assert.deepEqual([s.puck.Here, s.fired], [true, []]);
});
test('turns go on counting over a restart, and begin again when the puck is placed again', () => {
  const s = new Heard(piece()), to = (a: number, b: number) => { s.touch = feet(1, 400, 300, a); s.wait(200); for (let x = a; x !== b; x += Math.sign(b - a) * 10) { s.touch = feet(1, 400, 300, x); s.wait(33); } s.touch = feet(1, 400, 300, b); s.wait(200); }, turns = () => Math.round((s.puck.Turns as number) * 1000) / 1000;
  to(0, 540); assert.equal(turns(), 1.5); s.touch = []; s.restore(); s.wait(100); to(550, 720); assert.deepEqual([turns(), s.fired], [2, ['Placed']]);
  s.touch = []; s.wait(1500); to(0, 90); assert.equal(turns(), 0.25);
});
test('a restart, and the puck was taken away meanwhile: lifted once, after the usual time', () => {
  const s = new Heard(piece()); s.touch = feet(1, 400, 300, 90); s.wait(500); s.fired = []; s.touch = []; s.restore();
  s.wait(900); assert.deepEqual(s.fired, []); s.wait(300); assert.deepEqual([s.puck.Here, s.fired], [false, ['Lifted']]);
});
test('a foot told as a finger and taken back when the puck is known is no tap', () => {
  for (const gap of [70, 100, 200]) for (const hz of [30, 60, 144]) {
    const s = new Heard(piece()), f = feet(1, 400, 300), dt = 1000 / hz; s.wait(200, dt); s.touch = [f[0]!]; s.wait(gap, dt); s.touch = f; s.wait(600, dt);
    assert.deepEqual([s.fired, s.out.values['0/t']!.Count], [['Placed'], 0], `${gap} ms, ${hz} Hz`);
  }
});
test('a finger that was down when the app stopped does not tap, gone or still there; the next one does', () => {
  for (const down of [100, 300, 700]) for (const still of [false, true]) {
    const s = new Heard(piece()), q = { id: 7, x: 500, y: 200 }; s.wait(100); s.touch = [q]; s.wait(down); s.touch = still ? [{ ...q, id: 3 }] : []; s.restore(); s.wait(250); s.touch = []; s.wait(300);
    assert.deepEqual(s.fired, [], `${down} ms, ${still}`); s.touch = [q]; s.wait(150); s.touch = []; s.wait(200); assert.deepEqual(s.fired, ['Tapped']);
  }
});
test('a tap in the first moment of a piece is one', () => {
  const s = new Heard(piece()); s.touch = [{ id: 7, x: 500, y: 200 }]; s.wait(100); s.touch = []; s.wait(100); assert.deepEqual(s.fired, ['Tapped']);
});
test('a puck carried elsewhere before it is lifted for good: Lifted, then Placed, and its turns count from there, also after a restart', () => {
  for (const restart of [false, true]) {
    const s = new Heard(piece()); s.touch = feet(1, 200, 200, 0); s.wait(300);
    for (let a = 0; a <= 360; a += 10) { s.touch = feet(1, 200, 200, a); s.wait(33); }
    s.wait(300); if (restart) { s.restore(); s.wait(300); }
    assert.ok(Math.abs((s.puck.Turns as number) - 1) < 1e-3); s.fired = [];
    s.touch = []; s.wait(100); s.touch = feet(1, 1100, 500, 0, 700); s.wait(500);
    assert.deepEqual([s.fired, s.puck.Here, Math.round(s.puck.Turns as number * 1000)], [['Lifted', 'Placed'], true, 0]);
  }
});
test('Puck in its own puck UI: nothing is said to a run that has ended', () => {
  const p = piece(); p.root.nodes = { m: n('x', { use: 'puck:m' }), k: n('puck') };
  p.pucks = { m: { format: 1, id: 'm', name: 'm', inputs: [], outputs: [], graph: { nodes: { in: n('in', { use: 'in' }), out: n('out', { use: 'out' }), k: n('puck') }, wires: [] } } };
  const s = new Heard(p); s.wait(100); s.touch = feet(1, 400, 300); s.wait(500); s.touch = []; s.wait(1500);
  assert.deepEqual([s.fired, s.said('late')], [['Placed', 'Lifted'], []]);
});
test('Idle: a bag on the table does not wake it at a restart', () => {
  const p = piece(); p.root.nodes.i = n('idle', { set: { Seconds: 1 } });
  for (const hz of [30, 60, 144]) {
    const s = new Heard(p), dt = 1000 / hz; s.touch = [{ id: 7, x: 500, y: 200 }]; s.wait(3000, dt); assert.deepEqual(s.fired, ['Goes Idle']); s.touch = [{ id: 1, x: 500, y: 200 }]; s.restore();
    for (let i = 0; i < 3 * hz; i++) { s.frame(dt); assert.equal(s.out.values['0/i']!.Active, false); }
    assert.deepEqual(s.fired, ['Goes Idle']); s.touch = []; s.wait(100, dt); assert.equal(s.out.values['0/i']!.Active, true, 'somebody takes it');
  }
});
test('turned a little while the app was off, across the top: the short way round; until it is seen it is lost', () => {
  for (const [a, b, want] of [[350, 10, 20], [10, 350, -20], [0, 170, 170], [0, -170, -170]] as const) {
    const s = new Heard(piece()); s.touch = feet(1, 400, 300, a); s.wait(400); s.touch = []; s.restore(); s.wait(100);
    assert.deepEqual(s.out.pucks.map(p => p.state), ['lost']); s.touch = feet(1, 400, 300, b); s.wait(800);
    assert.equal(s.out.pucks[0]!.state, 'here'); assert.ok(Math.abs((s.puck.Turns as number) * 360 - want) < 0.01, `${a} to ${b}: ${s.puck.Turns}`);
  }
});
test('the project changed right after a restart, before the first image: a puck taken away meanwhile is lifted all the same', () => {
  for (const edit of [false, true]) { const s = new Heard(piece()); s.touch = feet(1, 400, 300); s.wait(500); s.fired = []; s.touch = []; s.restore(); if (edit) s.edit(json(piece())); s.wait(1500); assert.deepEqual([s.fired, s.puck.Here, s.play.visit.pucks[1]?.here], [['Lifted'], false, false]); }
});
test('a puck that the visit does not have is not taken from the save', () => {
  const s = new Heard(piece()); s.touch = feet(1, 400, 300, 90); s.wait(500); const save = json(savePlay(s.play));
  const r = restorePlay(s.play.project, { ...save, pucks: [...save.pucks!, { ...save.pucks![0]!, puck: 2 }] }, { table: TABLE }); assert.ok(r.ok && r.play.pucks.map(p => p.puck).join() === '1');
});
test('an older save without the pucks still loads, and a damaged place is left out', () => {
  const s = new Heard(piece()); s.touch = feet(1, 400, 300, 90); s.wait(500);
  const save = json(savePlay(s.play)), { pucks, ...older } = save; assert.equal(pucks!.length, 1);
  assert.ok(restorePlay(s.play.project, older, { table: TABLE }).ok);
  const r = restorePlay(s.play.project, { ...save, pucks: [{ ...pucks![0]!, angle: null as never }] }, { table: TABLE }); assert.ok(r.ok && r.play.pucks.length === 0);
});
