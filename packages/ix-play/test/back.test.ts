// A puck that is lifted and put back soon goes on as it was; later it starts anew.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { shownPage, tableSettings } from '../src/index.ts';
import { feet, runOf, Stage, TABLE, TABLE_OF_THREE } from './help.ts';

const BACK = 1500, WAITS = { ...TABLE, backMs: BACK }, HERE = feet(1, 300, 300), AWAY = feet(1, 1300, 600, 90, 500);
/** With a node *Puck* outside of the puck UI, and one inside. */
const seen = (): Project => { const p = structuredClone(autumn()) as Project; p.root.nodes.look = { use: 'artlux/puck@1', at: [0, 900], set: { Which: '1' } }; p.pucks.menu!.graph.nodes.own = { use: 'artlux/puck@1', at: [0, 900] }; p.channels.mine = { name: 'mine', kind: 'number', start: 5, of: 'puck', write: 'all' }; return p; };
/** On its page *Light*, with its own number at 17. */
const chosen = (settings = WAITS) => {
  const s = new Stage(seen(), 0, settings); s.touch = HERE; s.wait(500); const first = page(s); s.press('puck:menu', 'light', 1); s.wait(100); s.hands.push({ t: s.t, kind: 'turn', channel: 'mine', value: 17, puck: 1 }); s.wait(100);
  assert.equal(s.play.visit.pucks[1]!.channels.mine, 17); assert.notEqual(page(s), first); return { s, first, on: page(s), run: runOf(s.play.visit, 'puck:menu', 1)!.id };
};
const page = (s: Stage) => { const r = runOf(s.play.visit, 'puck:menu', 1); return r ? shownPage(s.play.project, s.out.visit, s.out.values, r) : null; };

test('back after up to 2 s, also elsewhere on the table: its page, its channels and its run are as they were', () => {
  assert.equal(tableSettings().keepMs + tableSettings().backMs!, 2500);
  for (const ms of [300, 1000, 1500, 2000]) for (const at of [HERE, AWAY]) {
    const { s, on, run } = chosen(), before = s.log.length; s.touch = []; s.wait(ms); s.touch = at; s.wait(400);
    assert.deepEqual([page(s), runOf(s.play.visit, 'puck:menu', 1)?.id, s.play.visit.pucks[1]!.channels.mine], [on, run, 17], `${ms}`); assert.deepEqual(s.log.slice(before).filter(l => l.kind === 'enter' || l.kind === 'leave' || l.kind === 'refused'), []);
    s.press('puck:menu', 'back', 1); s.wait(100); assert.notEqual(page(s), on, 'and it still answers');
  }
});
test('longer away, and it starts anew', () => {
  const { s, first, run } = chosen(); s.touch = []; s.wait(2700); assert.equal(runOf(s.play.visit, 'puck:menu', 1), undefined); assert.equal(s.play.visit.pucks[1]!.here, false);
  s.touch = HERE; s.wait(400); assert.equal(page(s), first); assert.ok(runOf(s.play.visit, 'puck:menu', 1)!.id > run); assert.equal(s.play.visit.pucks[1]!.channels.mine, 5);
});
test('while it is away nothing is shown, and the node Puck says so at once', () => {
  const { s } = chosen(), own = () => s.out.values[`${runOf(s.play.visit, 'puck:menu', 1)!.id}/own`]!, look = () => s.out.values['0/look']!; let lifted = 0, placed = 0, inside = 0;
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 20) { s.frame(20); for (const f of s.out.fired) if (f.node === 'look') f.pin === 'Lifted' ? lifted++ : placed++; else if (f.node === 'own') inside++; } };
  s.touch = []; wait(1200); assert.deepEqual([look().Here, own().Here, page(s), s.out.pucks.length, lifted, placed], [false, false, null, 0, 1, 0]);
  s.touch = AWAY; wait(400); assert.deepEqual([look().Here, own().Here, lifted, placed, inside], [true, true, 1, 1, 0]);
});
test('what it had turned goes on in its own puck UI', () => {
  const { s } = chosen(), turns = () => s.out.values[`${runOf(s.play.visit, 'puck:menu', 1)!.id}/own`]!.Turns as number;
  for (let a = 0; a <= 180; a += 6) { s.touch = feet(1, 300, 300, a); s.frame(); } assert.ok(Math.abs(turns() - 0.5) < 0.01);
  s.touch = []; s.wait(1200); s.touch = feet(1, 900, 500, 20, 700); s.wait(300); assert.ok(Math.abs(turns() - 0.5) < 0.01, `${turns()}`);
  for (let a = 20; a <= 110; a += 6) { s.touch = feet(1, 900, 500, a, 700); s.frame(); } assert.ok(Math.abs(turns() - 0.75) < 0.03, `${turns()}`);
});
test('another puck takes its place: it does not wait, two play', () => {
  const s = new Stage(seen(), 0, { ...TABLE_OF_THREE, backMs: BACK }), both = [...HERE, ...feet(2, 900, 300)], playing = () => ([1, 2, 3] as const).filter(p => s.play.visit.pucks[p]?.here); s.touch = both; s.wait(500); assert.deepEqual(playing(), [1, 2]);
  s.touch = feet(2, 900, 300); s.wait(300); s.touch = [...s.touch, ...feet(3, 300, 300)]; let most = 0;
  for (let i = 0; i < 60; i++) { s.frame(); most = Math.max(most, playing().length); } assert.equal(most, 2); assert.deepEqual(playing(), [2, 3]);
});
test('a restart, a new visit and an edit while it is away', () => {
  const a = chosen(); a.s.touch = []; a.s.wait(1300); a.s.restore(a.s.play.project, WAITS); a.s.wait(300); a.s.touch = AWAY; a.s.wait(400); assert.equal(page(a.s), a.on, 'back after the restart');
  const b = chosen(); b.s.touch = []; b.s.wait(1300); b.s.restore(b.s.play.project, WAITS); b.s.wait(4000); assert.equal(b.s.play.visit.pucks[1]!.here, false, 'never back');
  const c = chosen(); c.s.touch = []; c.s.wait(1300); c.s.hands.push({ t: c.s.t, kind: 'newVisit' }); c.s.wait(100); c.s.touch = AWAY; c.s.wait(400); assert.equal(page(c.s), c.first, 'a new visit starts anew');
  assert.deepEqual([a, b, c].flatMap(x => x.s.said('refused')), []);
});
