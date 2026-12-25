// The author's hand on the head of a Timeline, through a whole visit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Hand, Project } from '@artlux/ix-contracts';
import { Stage } from './help.ts';

const project = (): Project => ({ format: 1, name: 'P', root: { nodes: {
  tl: { use: 'artlux/timeline@1', at: [0, 0], set: { Length: 10000 }, in: { 'Film 1': { value: 'assets/a.mp4' } } }, end: { use: 'artlux/timeline@1', at: [0, 0], set: { Length: 100 }, in: { 'Film 1': { value: 'assets/b.mp4' } } } },
  wires: [{ from: ['tl', 'Finished'], to: ['end', 'Start'] }] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } });
const at = (s: Stage) => s.out.values['0/tl']!.Position, near = (a: unknown, b: number) => assert.ok(Math.abs((a as number) - b) < 0.05, `${a} is not ${b}`);
const put = (s: Stage, to: number, playing: boolean, t = s.t) => s.hands.push({ t, kind: 'head', run: 0, node: 'tl', at: to, playing } as Hand);

test('it stands where it is put, also after a restart, and plays from there to Finished', () => {
  const s = new Stage(project()); s.wait(1000); near(at(s), 1);
  put(s, 8000, false); s.wait(500); assert.equal(at(s), 8); s.restore(); s.wait(500); assert.equal(at(s), 8);
  const from = s.t; put(s, 8000, true); s.wait(1000); near(at(s), 9); s.restore(); s.wait(900); near(at(s), 9.9); assert.equal(s.out.values['0/end']!.Picture, null);
  s.wait(200); near(at(s), 10); assert.notEqual(s.out.values['0/end']!.Picture, null); near((s.t - from) / 1000, 2.1);
});
test('a new visit after the hand begins at the beginning; a hand after it counts', () => {
  const s = new Stage(project()); s.wait(1000);
  put(s, 8000, false, s.t + 1); s.hands.push({ t: s.t + 2, kind: 'newVisit' }); s.wait(100); near(at(s), 0.1);
  s.hands.push({ t: s.t + 1, kind: 'newVisit' }); put(s, 5000, false, s.t + 2); s.wait(100); assert.equal(at(s), 5);
});
test('a run that is gone, a node that is no Timeline, a time that is no number: nothing happens', () => {
  const s = new Stage(project()); s.wait(100);
  s.hands.push({ t: s.t, kind: 'head', run: 77, node: 'tl', at: 5, playing: true }, { t: s.t, kind: 'head', run: 0, node: 'nobody', at: 5, playing: true }, { t: s.t, kind: 'head', run: 0, node: 'tl', at: NaN, playing: true });
  s.wait(100); near(at(s), 0.2); assert.deepEqual(s.out.problems.filter(p => p.level === 'error'), []);
});
test('what gets ready before its turn is in the room, unseen, and hides nothing', () => {
  const p = project(), Tracks = JSON.stringify({ inputs: ['A', 'N', 'I'], tracks: [{ id: 'p', name: 'p', kind: 'pictures', clips: [{ id: 'a', in: 'A', start: 0, length: 3000 }, { id: 'n', in: 'N', start: 3000, length: 1000 }, { id: 'i', in: 'I', start: 4000, length: 1000 }] }] });
  p.room.outputs.wall = { kind: 'screen', name: 'Wall', width: 100, height: 100 }; p.root.wires = [{ from: ['tl', 'Picture'], to: ['wall', 'Picture'] }];
  p.root.nodes = { tl: { use: 'artlux/timeline@1', at: [0, 0], set: { Length: 5000, Tracks }, in: { A: { value: 'assets/a.mp4' }, N: { value: { kind: 'live', from: 'spout', source: 'S' } }, I: { value: { kind: 'image', file: 'assets/i.png' } } } }, wall: { use: 'artlux/screen@1', at: [0, 0], set: { Output: 'wall' } } };
  const s = new Stage(p); s.wait(2500); const l = s.out.room.screens.wall!; assert.deepEqual(l.map(x => [x.picture.kind, x.opacity]), [['live', 0], ['image', 0], ['film', 1]]); assert.deepEqual(s.out.problems, []); s.wait(1000); assert.deepEqual(s.out.room.screens.wall!.map(x => [x.picture.kind, x.opacity]), [['image', 0], ['live', 1]]);
});
