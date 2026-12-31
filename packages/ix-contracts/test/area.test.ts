// The area: from the floor in metres to the picture and back, and who counts as there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaDefault, areaMap, badArea, badMarks, inside, motionOf } from '../src/area.ts';
import type { Pt, RoomArea } from '../src/area.ts';

type Four = [Pt, Pt, Pt, Pt];
const HD = { width: 1920, height: 1080 }, W = 1000 * 1920 / 1080;
const unit = ([u, v]: Pt, size = HD): Pt => [(u - 0.5) * 1000 * size.width / size.height, (v - 0.5) * 1000];
const near = (a: Pt, b: Pt, by = 1e-6) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) <= by, `${a} is not ${b}`);
const marks = (floor: Four, picture: Four) => ({ place: { by: 'marks' as const, floor, picture } });
const numbers = (more: Partial<Extract<RoomArea['place'], { by: 'numbers' }>> = {}) => ({ place: { by: 'numbers' as const, width: 4, height: 2, x: 0, y: 0, turn: 0 as const, mirror: false, ...more } });
const PIC: Four = [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]], FLOOR: Four = [[-2, 1.5], [2, 1.5], [2, -1.5], [-2, -1.5]];
/** A sensor that stands turned and a projector that lies slanted. */
const SLANT = marks([[-1.9, 1.2], [1.4, 2.1], [2.3, -1.1], [-1.2, -1.8]], [[0.2, 0.15], [0.85, 0.1], [0.95, 0.9], [0.05, 0.8]]);

test('each mark lands on its place, and the middle on the middle', () => {
  for (const a of [marks(FLOOR, PIC), SLANT]) {
    const m = areaMap(a, HD)!;
    a.place.floor.forEach((f, i) => near(m.to(...f), unit(a.place.picture[i]!)));
  }
  near(areaMap(marks(FLOOR, PIC), HD)!.to(0, 0), [0, 0]);
});
test('any way round and a mirrored floor are good', () => {
  const back = (q: Four): Four => [q[0], q[3], q[2], q[1]];
  assert.equal(badMarks({ floor: back(FLOOR), picture: back(PIC) }), null);
  assert.equal(badMarks({ floor: back(FLOOR), picture: PIC }), null);
  near(areaMap(marks(back(FLOOR), PIC), HD)!.to(-2, -1.5), unit(PIC[1]));
});
test('to and back again within 1 mm, also on a floor of 20 by 12 m', () => {
  const large = marks([[-10, 6], [10, 6], [9, -6], [-9.5, -5.5]], PIC);
  for (const a of [SLANT, large, numbers({ width: 20, height: 12, x: 1, y: 8, turn: 90, mirror: true })]) {
    const m = areaMap(a, HD)!;
    for (let x = -3; x <= 3; x += 1.5) for (let y = -3; y <= 3; y += 1.5) near(m.back(m.to(x, y)), [x, y], 0.001);
  }
});
test('by numbers: the far side is at the top; turned clockwise, mirrored after it', () => {
  const at = (more: Parameters<typeof numbers>[0], x: number, y: number) => areaMap(numbers({ width: 2, height: 2, ...more }), { width: 1000, height: 1000 })!.to(x, y);
  near(at({}, 0, 1), [0, -500]); near(at({}, 1, 0), [500, 0]);
  near(at({ turn: 90 }, 0, 1), [500, 0]); near(at({ turn: 180 }, 0, 1), [0, 500]); near(at({ turn: 270 }, 0, 1), [-500, 0]);
  near(at({ mirror: true }, 1, 0), [-500, 0]); near(at({ turn: 90, mirror: true }, 0, 1), [-500, 0]);
  near(at({ x: 3, y: 4 }, 3, 4), [0, 0]);
  // Turned by a quarter, `width` is still along the picture.
  near(areaMap(numbers({ width: 6, height: 2, turn: 90 }), HD)!.to(0, 3), [W / 2, 0]);
});
test('how far outside the picture, in metres', () => {
  const m = areaMap(numbers(), HD)!;
  for (const [x, y, want] of [[0, 0, 0], [2, 1, 0], [2.3, 0, 0.3], [0, -1.5, 0.5], [5, 5, 5]] as const) assert.ok(Math.abs(m.metres(x, y) - want) < 1e-6, `${x} ${y}: ${m.metres(x, y)}`);
  // Of marks 10 % inside the picture, the picture is larger than what they span.
  const n = areaMap(marks(FLOOR, PIC), HD)!;
  assert.equal(n.metres(2.4, 0), 0); assert.ok(Math.abs(n.metres(2.8, 0) - 0.3) < 1e-6);
});
test('a slanted picture: behind its horizon is far away and never NaN', () => {
  const a = marks([[-1, 1], [1, 1], [1, -1], [-1, -1]], [[0.45, 0.45], [0.55, 0.45], [0.9, 0.55], [0.1, 0.55]]), m = areaMap(a, HD)!;
  for (let y = -40; y <= 40; y += 2.5) for (const x of [-30, 0, 30]) { assert.ok(m.to(x, y).every(Number.isFinite), `${x} ${y}`); assert.ok(m.metres(x, y) >= 0, `${x} ${y}: ${m.metres(x, y)}`); }
  assert.equal(m.metres(0, 0), 0);
});
test('spread over two projectors: a line walked over the seam has no step', () => {
  const size = { width: 3648, height: 1080 }, m = areaMap(marks([[-3.4, 1], [3.4, 1.1], [3.3, -1], [-3.3, -1.1]], PIC), size)!;
  let last = m.to(-3, 0), step = m.to(-2.99, 0)[0] - last[0];
  for (let x = -2.99; x <= 3; x += 0.01) { const now = m.to(x, 0.0); assert.ok(Math.abs(now[0] - last[0] - step) < step * 0.05, `at ${x}`); step = now[0] - last[0]; last = now; }
});
test('every bad case of marks is said in words', () => {
  const bad = (floor: Four, picture: Four, want: RegExp) => { assert.match(badMarks({ floor, picture })!, want); assert.equal(areaMap(marks(floor, picture), HD), null); };
  bad([[NaN, 1], [2, 1], [2, -1], [-2, -1]], PIC, /no place/);
  bad(FLOOR, [[0.1, 0.1], [Infinity, 0.1], [0.9, 0.9], [0.1, 0.9]], /no place/);
  bad([[-2, 1], [0, 1.02], [2, 1], [0, -1]], PIC, /Three of the marks are in a line\. Walk them again\./);
  bad(FLOOR, [[0.1, 0.1], [0.5, 0.5], [0.9, 0.9], [0.1, 0.9]], /in a line\. Set them again/);
  bad([FLOOR[0], FLOOR[0], FLOOR[2], FLOOR[3]], PIC, /in a line/);
  bad([FLOOR[0], FLOOR[2], FLOOR[1], FLOOR[3]], PIC, /cross/);
  bad([[-2, 1], [0, -0.3], [2, 1], [0, -1]], PIC, /dents/);
  bad([[0, 0], [0.45, 0], [0.45, 0.45], [0, 0.45]], PIC, /too close.*Walk/);
  bad(FLOOR, [[0.4, 0.4], [0.52, 0.4], [0.52, 0.52], [0.4, 0.52]], /too close.*picture/);
  assert.equal(badMarks({ floor: [[0, 0], [0.55, 0], [0.55, 0.55], [0, 0.55]], picture: [[0.4, 0.4], [0.55, 0.4], [0.55, 0.55], [0.4, 0.55]] }), null);
});
test('the numbers of an area', () => {
  const a = areaDefault(['wall']);
  assert.equal(badArea(a), null);
  for (const [more, want] of [[{ name: ' ' }, /name/], [{ join: -1 }, /0 to 10 m/], [{ smooth: 2 }, /Smooth/], [{ ahead: 101 }, /Ahead/], [{ place: numbers({ width: 0 }).place }, /0\.1 to 1000 m/]] as const) assert.match(badArea({ ...a, ...more })!, want);
  assert.deepEqual(areaDefault(['a', 'b'], { surface: 'floor', width: 6, height: 5 }), { name: 'Floor', from: 'floor', kind: 'people', screens: ['a', 'b'], place: { by: 'numbers', width: 6, height: 5, x: 0, y: 0, turn: 0, mirror: false } });
});
test('direction in the picture, speed in metres', () => {
  const m = areaMap(numbers(), HD)!, go = (vx: number, vy: number) => motionOf(m, 0, 0, vx, vy);
  for (const [vx, vy, want] of [[0, 2, 0], [2, 0, 90], [0, -2, 180], [-2, 0, 270]] as const) { assert.ok(Math.abs(go(vx, vy).direction - want) < 1e-6, `${vx} ${vy}: ${go(vx, vy).direction}`); assert.equal(go(vx, vy).speed, 2); }
  assert.deepEqual(go(0, 0), { direction: 0, speed: 0 });
  assert.ok(Math.abs(motionOf(areaMap(numbers({ turn: 90 }), HD)!, 0, 0, 0, 1).direction - 90) < 1e-6);
});
test('somebody comes at the one edge and goes only past the other', () => {
  const walk = (a: Parameters<typeof inside>[2], way: number[]) => { let is = false; return way.map(d => (is = inside(is, d, a))); };
  assert.deepEqual(walk({}, [0.6, 0.4, 0.3, 0.45, 0.5, 0.51, 0.4, 0]), [false, false, true, true, true, false, false, true]);
  // The way out is never shorter than the way in.
  assert.deepEqual(walk({ edgeIn: 1, edgeOut: 0.2 }, [1, 1, 1.01]), [true, true, false]);
});
