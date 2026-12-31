// The node *Hands*, and *Transforms* of *People*, which says the same as *Transform (SRT)* does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PeopleFacts, Project, Transform, Value } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { playFrame, startPlay } from '../src/index.ts';

type Who = [id: number, x: number, y: number, direction?: number];
const area = (l: Who[], more: { heard?: boolean; touch?: true } = {}) => ({ width: 6.4, height: 3.6, heard: true, people: l.map(([id, x, y, direction = 90]) => ({ id, x, y, speed: 1, direction })), ...more });
type Node = { use: string; at: [number, number]; set?: Record<string, Value>; in?: Record<string, { value: Value }> };
const at: [number, number] = [0, 0];
function piece(nodes: Record<string, Node>) {
  const base = autumn(), p: Project = { ...base, root: { ...base.root, nodes: { ...base.root.nodes, ...nodes } } };
  let t = 0, { play, out } = startPlay(p, 0);
  const fired: string[] = [];
  const go = (people: PeopleFacts) => { t += 100; ({ play, out } = playFrame(play, { t, touch: [], hands: [], people })); fired.push(...out.fired.filter(f => f.node === 'hands').map(f => f.pin)); return out.values['0/hands']!; };
  return { go, of: (id: string) => out.values[`0/${id}`]!, problem: () => out.problems.find(x => x.node === 'hands')?.text.replace(/^hands: /, ''), how: () => { const x = out.problems.find(x => x.node === 'hands'); return [x?.level, x?.quiet]; }, take: () => fired.splice(0) };
}
const hands = (set: Record<string, Value> = {}) => piece({ hands: { use: 'artlux/hands@1', at, set } });

test('Hands reads the wall: two hands, one goes, the numbers stay, and who comes and goes is told', () => {
  const p = hands(), room = (wall: Who[]) => ({ Floor: area([[50, 1, 1]]), Wall: area(wall, { touch: true }) });
  let v = p.go(room([[7, 0, 0], [8, 1.8, -1.8]]));
  assert.deepEqual([v.Count, v.Ids, v.Points, v.Running], [2, [1, 2].map(n => n + 1), [{ x: 0, y: 0 }, { x: 500, y: -500 }], true], 'the floor has the first number');
  assert.deepEqual(p.take(), [], 'who is there at the start did not come');
  v = p.go(room([[8, 1.8, -1.8]])); assert.deepEqual([v.Count, v.Ids, v.Duration], [1, [3], [0.1]]);
  assert.deepEqual(p.take(), ['Goes']);
  v = p.go(room([[8, 1.8, -1.8], [9, -1.8, 0]])); assert.deepEqual(v.Ids, [3, 4]); assert.deepEqual(p.take(), ['Comes']);
  assert.deepEqual(Object.keys(v).sort(), ['Count', 'Duration', 'Ids', 'Points', 'Running'], 'no walk and no direction');
});
test('Hands: Millimetres, and Most with its word', () => {
  const room = { Wall: area([[1, 1, -1], [2, 0, 0], [3, 0, 0]], { touch: true }) };
  assert.deepEqual((hands({ Units: 'Millimetres' }).go(room).Points as Value[])[0], { x: 1000, y: -1000 });
  const p = hands({ Most: 2 }); assert.equal(p.go(room).Count, 2); assert.equal(p.problem(), '3 hands are there, it shows the first 2');
  const many = { Wall: area(Array.from({ length: 12 }, (_, k): Who => [k + 1, k / 10, 0]), { touch: true }) };
  assert.equal(hands().go(many).Count, 10, 'ten, if nobody says it');
});
test('Hands: a floor alone in the room gives nobody, with a word; so does a silent sensor, and what an area says', () => {
  const p = hands(), v = p.go({ Floor: area([[1, 0, 0]]) });
  assert.deepEqual([v.Count, v.Points, v.Running], [0, [], false]); assert.equal(p.problem(), 'there is no wall for hands in the room yet: Outputs ▸ Sensor');
  p.go({ Wall: area([[1, 0, 0]], { heard: false, touch: true }) }); assert.equal(p.problem(), 'the sensor is silent, so nobody is there');
  p.go({ Wall: { ...area([], { heard: false, touch: true }), says: 'no hand is on the wall yet', waits: true } }); assert.equal(p.problem(), 'no hand is on the wall yet'); assert.deepEqual(p.how(), ['warning', true], 'nobody being there is no fault: it is said on the node only');
  p.go({ Wall: { ...area([], { heard: false, touch: true }), says: 'the sensor sends no surface "MUR"' } }); assert.equal(p.problem(), 'the sensor sends no surface "MUR"'); assert.deepEqual(p.how(), ['error', undefined], 'what is to be repaired is never quiet');
});
test('Transforms of People is what Transform (SRT) makes of At and Rotation', () => {
  const ways = [0, 45, 90, 180, 270], places = ways.map((_, k) => ({ x: k * 100 - 200, y: 250 - k * 50 }));
  // 1000 units are 3.6 m here.
  const room = { Floor: area(ways.map((d, k): Who => [k + 1, places[k]!.x * 3.6 / 1000, places[k]!.y * 3.6 / 1000, d])) };
  const srt = Object.fromEntries(ways.map((d, k) => [`srt${k}`, { use: 'artlux/transform-2d@1', at, in: { At: { value: places[k]! }, Rotation: { value: d } } }]));
  const p = piece({ hands: { use: 'artlux/people@1', at }, ...srt }), l = p.go(room).Transforms as unknown as Transform[];
  assert.equal(l.length, 5);
  ways.forEach((d, k) => { const want = (p.of(`srt${k}`).Transform as unknown as Transform).m; l[k]!.m.forEach((n, i) => assert.ok(Math.abs(n - want[i]!) < 1e-9, `${d} degrees, ${i}: ${n} and ${want[i]}`)); });
  // In 3D a sheet lies on the ground, -z is away from the camera: the tip of a shape goes first, at 90 degrees to the right.
  const tip = (k: number) => { const m = l[k]!.m; return [-m[8]! + 0, -m[10]! + 0].map(n => Math.round(n * 1000) / 1000 + 0); };
  assert.deepEqual([tip(0), tip(2), tip(3), tip(4)], [[0, -1], [1, 0], [0, 1], [-1, 0]]);
});
test('Transforms in Millimetres is in millimetres, and empty with nobody', () => {
  const p = piece({ hands: { use: 'artlux/people@1', at, set: { Units: 'Millimetres' } } });
  const [t] = p.go({ Floor: area([[1, 1, -1, 0]]) }).Transforms as unknown as Transform[]; assert.deepEqual([t!.m[12], t!.m[14]], [1000, -1000]);
  assert.deepEqual(p.go({ Floor: area([]) }).Transforms, []);
});
