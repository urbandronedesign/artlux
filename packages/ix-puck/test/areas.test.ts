// What the sensor sees through the areas of the room, as the node *People* gets it. Made-up dots, no door and no app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaMap, isPeople } from '@artlux/ix-contracts';
import type { PeopleFacts, Project, RoomArea } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { playFrame, startPlay } from '@artlux/ix-play';
import { createSeeing } from '../src/seen.ts';
import type { Seen, SeenArea, TrackingSnapshot } from '../src/seen.ts';

const STEP = 16;
const dot = (id: number, tx: number, ty: number) => ({ slot: id, id, tx, ty, u: 0, v: 0, updatedAt: 0 });
const floor = (blobs: ReturnType<typeof dot>[], surface = 'SOL', w = 6.4, h = 3.6) => ({ surface, scaleX: w, scaleY: h, blobs });
/** An area by numbers, as large as the floor, on a picture of these pixels. */
const area = (name: string, px: [number, number], m: [number, number], more: Partial<RoomArea> = {}): SeenArea => {
  const a: RoomArea = { name, from: '', kind: 'people', screens: [], place: { by: 'numbers', width: m[0], height: m[1], x: 0, y: 0, turn: 0, mirror: false }, ...more };
  return { name, from: a.from, join: a.join, smooth: a.smooth ?? 0, ahead: a.ahead ?? 0, edgeIn: a.edgeIn, edgeOut: a.edgeOut, map: areaMap(a, { width: px[0], height: px[1] }) };
};
function visit() {
  const seeing = createSeeing(); let t = 0;
  return { run(ms: number, snap: (t: number) => TrackingSnapshot | null, areas: SeenArea[], more: Partial<Seen> = {}) { let f: PeopleFacts = {}; for (const end = t + ms; t < end;) f = seeing.step(t += STEP, { snap: snap(t), areas, ...more }); return f; } };
}
const near = (a: number, b: number, by = 3) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const still = (...s: ReturnType<typeof floor>[]) => () => ({ surfaces: s });

test('two dots are one person, at the right place: floor and wall, side by side as one picture, two places', () => {
  // (a) one screen of 16 to 9 is 1778 units wide; (b) two beside each other with a tenth of overlap, 3648 x 1080.
  const a = visit().run(500, still(floor([dot(1, 1.5, 0.9), dot(2, 1.7, 0.9)])), [area('Floor', [1920, 1080], [6.4, 3.6])]);
  assert.ok(isPeople(a)); assert.equal(a.Floor!.people.length, 1); const [p] = a.Floor!.people; near(p!.at!.x, 1.6 / 6.4 * 1920 / 1.08); near(p!.at!.y, -250); near(p!.x, 1.6, 0.01); near(p!.y, -0.9, 0.01);
  const wide = [area('Floor', [3648, 1080], [12.8, 3.6])], b = visit().run(500, still(floor([dot(1, 4.8, 0)], 'SOL', 12.8, 3.6)), wide); near(b.Floor!.people[0]!.at!.x, 4.8 / 12.8 * 3648 / 1.08); near(b.Floor!.people[0]!.at!.y, 0);
  const c = visit().run(500, still(floor([dot(1, -1.6, 0)], 'LEFT'), floor([dot(1, 1.6, 0)], 'RIGHT')), [area('One', [1920, 1080], [6.4, 3.6], { from: 'LEFT' }), area('Two', [1920, 1080], [6.4, 3.6], { from: 'RIGHT' })]);
  near(c.One!.people[0]!.at!.x, -444.4); near(c.Two!.people[0]!.at!.x, 444.4); assert.notEqual(c.One!.people[0]!.id, c.Two!.people[0]!.id);
});
test('a walk over the seam keeps the number, and the way is the one in the picture', () => {
  const v = visit(), wide = [area('Floor', [3648, 1080], [12.8, 3.6])], seen = new Set<number>();
  let last = 0;
  for (let k = 0; k <= 40; k++) { const l = v.run(100, still(floor([dot(1, -2 + k * 0.1, 0)], 'SOL', 12.8, 3.6)), wide).Floor!.people; for (const p of l) { seen.add(p.id); last = p.direction; } }
  assert.equal(seen.size, 1); near(last, 90, 8);
  const stands = v.run(2000, still(floor([dot(1, 2, 0)], 'SOL', 12.8, 3.6)), wide).Floor!.people[0]!; near(stands.direction, 90, 15); assert.equal(stands.speed, 0);
});
test('two areas may read one surface, each with its own tracker and its own distance', () => {
  const f = visit().run(500, still(floor([dot(1, 0, 0), dot(2, 0.6, 0)])), [area('Near', [1920, 1080], [6.4, 3.6]), area('Each', [1920, 1080], [6.4, 3.6], { join: 0 })]);
  assert.deepEqual([f.Near!.people.length, f.Each!.people.length], [1, 2]); assert.equal(new Set([...f.Near!.people, ...f.Each!.people].map(p => p.id)).size, 3);
});
test('the edge: there from 0.3 m outside the picture, gone past 0.5 m', () => {
  // The picture covers 4 m of a floor of 8 m: its right edge is at 2 m.
  const v = visit(), l = [area('Floor', [1920, 1080], [4, 3.6])], at = (x: number) => v.run(1500, still(floor([dot(1, x, 0)], 'SOL', 8, 3.6)), l).Floor!.people.length;
  assert.equal(at(2.6), 0); assert.equal(at(2.2), 1); assert.equal(at(2.45), 1); assert.equal(at(2.7), 0); assert.equal(at(2.45), 0);
});
test('silence is silence at once; heard again they are new; an area that nothing feeds says so', () => {
  const v = visit(), l = [area('Floor', [1920, 1080], [6.4, 3.6])], one = still(floor([dot(1, 0, 0)]));
  const first = v.run(500, one, l).Floor!.people[0]!.id;
  const gone = v.run(STEP, () => null, l, { why: 'The network card "x" is not there.' }).Floor!; assert.deepEqual([gone.heard, gone.people.length, gone.says], [false, 0, 'The network card "x" is not there.']);
  const back = v.run(500, one, l).Floor!; assert.equal(back.people.length, 1); assert.notEqual(back.people[0]!.id, first);
  assert.match(v.run(STEP, one, [area('Wall', [1920, 1080], [6.4, 3.6], { from: 'MUR' })]).Wall!.says!, /no surface "MUR"/);
  const bad = area('Floor', [1920, 1080], [6.4, 3.6]); assert.equal(v.run(STEP, one, [{ ...bad, map: null }]).Floor!.heard, false);
});
test('the node: Where takes the area, Points are in its picture, Size is 0, and the simulated floor stands for every area', () => {
  const base = autumn(), who = (set = {}) => ({ use: 'artlux/people@1', set, at: [0, 0] as [number, number] }), p: Project = { ...base, root: { ...base.root, nodes: { ...base.root.nodes, first: who(), wall: who({ Where: 'Wall' }), gone: who({ Where: 'Roof' }), mm: who({ Units: 'Millimetres' }) } } };
  const person = { id: 7, x: 1, y: -0.5, speed: 0, direction: 0 }, facts: PeopleFacts = { Floor: { width: 6.4, height: 3.6, heard: true, people: [{ ...person, at: { x: 100, y: 200 } }] }, Wall: { width: 4, height: 2, heard: true, people: [{ ...person, at: { x: -5, y: 6 } }] } };
  const step = (people: PeopleFacts) => playFrame(startPlay(p, 0, { people }).play, { t: 20, touch: [], hands: [], people }).out;
  const out = step(facts), of = (id: string, pin: string) => JSON.stringify(out.values[`0/${id}`]![pin]);
  assert.match(of('first', 'Points'), /100.*200/); assert.match(of('wall', 'Points'), /-5.*6/); assert.match(of('mm', 'Points'), /1000.*-500/); assert.match(of('first', 'Size'), /0/); assert.match(of('gone', 'Count'), /^0/);
  assert.ok(out.problems.some(x => /no area "Roof"/.test(x.text)), JSON.stringify(out.problems));
  const sim = step({ Floor: { width: 6.4, height: 3.6, heard: true, all: true, people: [person] } }); assert.ok(!sim.problems.some(x => /Roof/.test(x.text)));
});
