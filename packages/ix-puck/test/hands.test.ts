// Hands of a sensor as fingers of the screens (hands.ts), and beside the fingers of glass in one visit (sim.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaDefault, areaMap } from '@artlux/ix-contracts';
import type { Piece, PlayIn } from '@artlux/ix-contracts';
import { createHandFingers, MOST_HANDS } from '../src/hands.ts';
import type { HandArea } from '../src/hands.ts';
import { createSim } from '../src/sim.ts';
import { createFeed } from '../src/shown.ts';
import { createSeeing } from '../src/seen.ts';

/** A wall of 6 × 3 m that fills its picture. */
const wall = (size = { width: 1920, height: 1080 }, screens: HandArea['screens'] = [{ id: 'w' }], m = { width: 6, height: 3 }): HandArea =>
  ({ id: 'a', from: 'MUR', size, screens, map: areaMap(areaDefault([], m), size) });
const hand = (n: number, x: number, y = 0, surface = 'MUR') => ({ n, surface, x, y });

test('a hand is a finger of its screen, in the picture, with a number of its own; lifted or lost', () => {
  const f = createHandFingers(), l = [wall()];
  const down = f.step([hand(1, 1.5, 0.75), hand(2, 0, 0, 'SOL')], [], l)!;
  assert.equal(down.points.length, 1, 'the floor presses nothing');
  const [p] = down.points; assert.equal(p!.output, 'w'); assert.ok(p!.id >= 3_000_000_000);
  assert.ok(Math.abs(p!.x - 1000 * 16 / 9 / 4) < 1 && Math.abs(p!.y + 250) < 1, JSON.stringify(p));
  assert.equal(f.step([hand(1, 1.5, 0.75)], [], l), null, 'nothing new, nothing said');
  assert.deepEqual(f.step([], [1], l), { points: [], ups: [p!.id] });
  const again = f.step([hand(3, 0)], [], l)!.points[0]!.id; assert.notEqual(again, p!.id);
  assert.deepEqual(f.step([], [], l), { points: [], ups: [] }, 'gone without a lift: taken back');
  f.step([hand(4, 0)], [], l); assert.deepEqual(f.clear(), { points: [], ups: [] }); assert.equal(f.clear(), null);
});
test('beside the picture nothing comes down; who slides away is nobody until it is gone', () => {
  const f = createHandFingers(), l = [wall()];
  assert.equal(f.step([hand(1, 3.1)], [], l), null); assert.equal(f.step([hand(1, 2.9)], [], l), null, 'it came down beside');
  assert.equal(f.step([hand(2, 2.9)], [], l)!.points.length, 1);
  assert.equal(f.step([hand(2, 3.15)], [], l)!.points[0]!.x, 888.9, 'a little over the edge it stays at it');
  assert.deepEqual(f.step([hand(2, 3.5)], [], l), { points: [], ups: [] });
  assert.equal(f.step([hand(2, 1)], [], l), null); assert.equal(f.step([], [2], l), null, 'and its end is nobody’s');
});
test(`at most ${MOST_HANDS} hands for an area`, () => {
  const out = createHandFingers().step(Array.from({ length: 14 }, (_, k) => hand(k + 1, -2.6 + k * 0.4)), [], [wall()])!;
  assert.equal(out.points.length, MOST_HANDS);
});
test('one picture on two projectors: the screen that shows the place, and its input, also over the seam', () => {
  const piece = (x: number): Piece => ({ name: 'P', input: 'Film', part: [x, 0, 0.55, 1] } as Piece), f = createHandFingers();
  const l = [wall({ width: 3648, height: 1080 }, [{ id: 'l', pieces: [piece(0)] }, { id: 'r', pieces: [piece(0.45)] }], { width: 10, height: 3 })];
  const seen: string[] = [], xs: number[] = [];
  for (let x = -4.5; x <= 4.5; x += 0.3) { const [p] = f.step([hand(1, x)], [], l)!.points; seen.push(p!.output); xs.push(p!.x); assert.equal(p!.input, 'Film'); }
  assert.deepEqual([...new Set(seen)], ['l', 'r']); assert.ok(xs.every((x, i) => !i || x > xs[i - 1]!), 'the way has no step back');
});
test('a finger of glass and a hand at once: each keeps its own, and the glass going does not lift the hand', () => {
  let real = 0; const images: PlayIn[] = [], sim = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, clock: () => real });
  const run = () => { real += 20; images.push(...sim.frames()); }, ids = () => (images.at(-1)!.screens?.points ?? []).map(p => p.id).sort();
  const glass = { id: 1_000_000_000, x: 0, y: 0, output: 'w' }, felt = { id: 3_000_000_000, x: 10, y: 0, output: 'w' };
  run(); sim.onScreens({ points: [glass], ups: [] }); run(); sim.onHands({ points: [felt], ups: [] }); run(); assert.deepEqual(ids(), [glass.id, felt.id]);
  sim.onScreens({ points: [], ups: [glass.id] }); run(); assert.deepEqual(ids(), [felt.id]); assert.deepEqual(images.at(-1)!.screens!.ups, [glass.id]);
  // A tap of a hand between two images still has one of its own.
  sim.onHands({ points: [], ups: [felt.id] }); run();
  const before = images.length; sim.onHands({ points: [{ ...felt, id: felt.id + 1 }], ups: [] }); sim.onHands({ points: [], ups: [felt.id + 1] }); run();
  const l = images.slice(before).map(i => [(i.screens?.points ?? []).length, i.screens?.ups ?? []]); assert.deepEqual(l, [[1, []], [0, [felt.id + 1]]]);
});

test('People takes the floor or the wall by name, each from its own surface: who is on the floor never appears on the wall', () => {
  const size = { width: 1920, height: 1080 }, m = { width: 6, height: 3 }, map = areaMap(areaDefault([], m), size)!;
  const floor = { name: 'Floor', from: 'SOL', map }, wallSeen = { name: 'Wall', from: 'MUR', join: 0, map };
  const dot = (id: number, tx: number, ty: number, now: number) => ({ slot: id, id, tx, ty, u: 0, v: 0, updatedAt: now });
  const seeing = createSeeing(); let facts = seeing.step(0, undefined);
  for (let t = 20; t <= 600; t += 20) facts = seeing.step(t, { snap: { surfaces: [{ surface: 'MUR', scaleX: 6, scaleY: 3, blobs: [dot(1, -1, 0, t), dot(2, -0.7, 0, t)] }, { surface: 'SOL', scaleX: 6, scaleY: 3, blobs: [dot(3, 1.5, 0.5, t)] }] }, areas: [floor, wallSeen] });
  assert.deepEqual(Object.keys(facts), ['Floor', 'Wall']);
  assert.deepEqual([facts.Floor!.people.length, facts.Wall!.people.length], [1, 2], 'two dots 0.3 m apart are two hands');
  assert.ok(facts.Floor!.people.every(p => p.x > 0) && facts.Wall!.people.every(p => p.x < 0), JSON.stringify(facts));
});
test('while no sensor is heard, the mouse on the screen of a wall stands in its points, and the floor stays first', () => {
  const size = { width: 1920, height: 1080 }, m = { width: 6, height: 3 }, map = areaMap(areaDefault([], m), size)!;
  let real = 0, heard = false; const images: PlayIn[] = [];
  const sim = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, clock: () => real,
    sensor: () => (heard ? { snap: { surfaces: [] }, areas: [{ name: 'Wall', from: 'MUR', join: 0, map }] } : undefined),
    room: () => ({ width: 6, height: 3, areas: [{ name: 'Floor', from: '', map }] }), walls: () => [{ area: { name: 'Wall', from: 'MUR', join: 0, map }, screens: ['w'], width: 6, height: 3, back: map.back }] });
  const run = (n = 20) => { for (let i = 0; i < n; i++) { real += 20; images.push(...sim.frames()); } return images.at(-1)!.people!; };
  assert.deepEqual([run(2).Wall!.heard, run(1).Wall!.people.length], [false, 0], 'nothing is played yet');
  sim.onScreens({ points: [{ id: 900_000_000, x: 444, y: -250, output: 'w' }, { id: 900_000_001, x: 0, y: 0, output: 'other' }], ups: [] });
  let people = run();
  assert.deepEqual(Object.keys(people), ['Floor', 'Wall']); assert.equal(people.Wall!.people.length, 1); assert.equal(people.Floor!.people.length, 0);
  const at = people.Wall!.people[0]!.at!; assert.ok(Math.abs(at.x - 444) < 10 && Math.abs(at.y + 250) < 10, JSON.stringify(at));
  sim.onScreens({ points: [], ups: [900_000_000] }); assert.equal(run(60).Wall!.people.length, 0);
  // A sensor that is heard speaks alone.
  heard = true; sim.onScreens({ points: [{ id: 900_000_002, x: 0, y: 0, output: 'w' }], ups: [] }); assert.equal(run().Wall!.people.length, 0);
});
test('who walks on the simulated floor is never on the wall, also in a room that has no floor area', () => {
  const size = { width: 1920, height: 1080 }, map = areaMap(areaDefault([], { width: 6, height: 3 }), size)!;
  let real = 0;
  const sim = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, clock: () => real, walls: () => wallsNow });
  const wallsNow = [{ area: { name: 'Wall', from: 'MUR', join: 0, map }, screens: ['w'], width: 6, height: 3, back: map.back }];
  sim.floor.add({ x: 0, y: 0 });
  let people = undefined as PlayIn['people']; for (let i = 0; i < 40; i++) { real += 20; people = [...sim.frames()].at(-1)!.people ?? people; }
  assert.deepEqual([people!.Wall!.people.length, Object.values(people!).some(a => a.people.length === 1)], [0, true], JSON.stringify(people));
  assert.notEqual(Object.keys(people!)[0], 'Wall', 'and without a name it is the floor');
});

test('the facts of a wall say that it is one, heard or not, and those of a floor do not', () => {
  const size = { width: 1920, height: 1080 }, map = areaMap(areaDefault([], { width: 6, height: 3 }), size)!;
  const floor = { name: 'Floor', from: 'SOL', map }, wallSeen = { name: 'Wall', from: 'MUR', join: 0, touch: true as const, map }, kinds = (f: PlayIn['people']) => [f!.Floor!.touch, f!.Wall!.touch];
  const sees = createSeeing(), sends = (surfaces: string[]) => ({ snap: { surfaces: surfaces.map(surface => ({ surface, scaleX: 6, scaleY: 3, blobs: [] })) }, areas: [floor, wallSeen] });
  assert.deepEqual(kinds(sees.step(20, sends(['SOL', 'MUR']))), [undefined, true], 'heard');
  assert.deepEqual(kinds(sees.step(40, sends(['SOL']))), [undefined, true], 'its surface does not send');
  assert.deepEqual(kinds(sees.step(60, { snap: null, areas: [floor, wallSeen] })), [undefined, true], 'silent');
  // Those of the mouse, and the empty wall before a hand is played.
  let real = 0;
  const sim = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, clock: () => real, room: () => ({ width: 6, height: 3, areas: [floor] }), walls: () => walls });
  const walls = [{ area: { name: 'Wall', from: 'MUR', join: 0, map }, screens: ['w'], width: 6, height: 3, back: map.back }];
  const run = () => { let f: PlayIn['people']; for (let i = 0; i < 20; i++) { real += 20; f = [...sim.frames()].at(-1)!.people ?? f; } return f!; };
  assert.equal(run().Wall!.touch, true, 'empty');
  sim.onScreens({ points: [{ id: 900_000_000, x: 0, y: 0, output: 'w' }], ups: [] });
  const played = run(); assert.equal(played.Wall!.people.length, 1); assert.equal(played.Wall!.touch, true, 'played'); assert.ok(Object.values(played).filter(a => a !== played.Wall).every(a => !a.touch));
});
test('a wall where people are only simulated says that no hand is there yet; a real silent sensor does not say so', () => {
  const size = { width: 1920, height: 1080 }, map = areaMap(areaDefault([], { width: 6, height: 3 }), size)!;
  const wallSeen = { name: 'Wall', from: 'MUR', join: 0, touch: true as const, map }, walls = [{ area: wallSeen, screens: ['w'], width: 6, height: 3, back: map.back }];
  let real = 0, sensor = false;
  const sim = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, clock: () => real, walls: () => walls, sensor: () => (sensor ? { snap: null, areas: [wallSeen] } : undefined) });
  const run = () => { let f: PlayIn['people']; for (let i = 0; i < 20; i++) { real += 20; f = [...sim.frames()].at(-1)!.people ?? f; } return f!.Wall!; };
  assert.match(run().says!, /^no hand is on the wall yet: press on the picture of the wall/);
  sensor = true; assert.equal(run().says, undefined, 'the sensor is there and silent: it is named as such');
  sensor = false; assert.ok(run().says);
  sim.floor.setOff(true); assert.equal(run().says, undefined, 'Sensor off');
  sim.floor.setOff(false); sim.onScreens({ points: [{ id: 900_000_000, x: 0, y: 0, output: 'w' }], ups: [] }); assert.deepEqual([run().says, run().heard], [undefined, true]);
});
