import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PuckId, PuckPose, PuckShape, TableEvent, TableSettings, TouchFrame } from '@artlux/ix-contracts';
import { checkShapes, PRINTED_PUCKS, printedPuck, startTable, stepTable, tableSettings } from '../src/index.ts';
import type { TableState } from '../src/index.ts';

/** The printed pucks 1 and 2, written here again: the table under test must not be asked what is right. */
const one: PuckShape = { puck: 1, feet: [{ x: -18.3, y: -6.7 }, { x: 15.7, y: -6.7 }, { x: 2.6, y: 13.41 }], tolerance: 2 };
const two: PuckShape = { puck: 2, feet: [{ x: -25.17, y: -6.37 }, { x: 19.83, y: -6.37 }, { x: 5.33, y: 12.75 }], tolerance: 2 };
const settings: TableSettings = { pucks: [one, two], keepMs: 1000, maxFingers: 4 };

type P = TouchFrame['points'][number];
/** The three feet of a puck, built without the code under test: its middle at x, y, turned clockwise from front to the top. */
function feet(shape: PuckShape, x: number, y: number, angle = 0, id = 100): P[] {
  const cos = Math.cos(angle * Math.PI / 180), sin = Math.sin(angle * Math.PI / 180);
  return shape.feet.map((f, i) => ({ id: id + i, x: x + f.x * cos - f.y * sin, y: y + f.x * sin + f.y * cos }));
}
const mirrored = (ps: P[], x: number) => ps.map(p => ({ ...p, x: 2 * x - p.x }));

function table(s: TableSettings = settings) {
  let state: TableState = startTable(s), t = 0;
  const log: TableEvent[] = [];
  return {
    log,
    send(points: P[], dt = 20) { t += dt; const r = stepTable(s, state, { t, points }); state = r.state; log.push(...r.events); return r; },
    /** The same points long enough for the hold to end. */
    rest(points: P[], ms = 100) { let r = this.send(points); for (let at = 20; at < ms; at += 20) r = this.send(points); return r; },
    said() { return log.map(e => e.kind === 'finger' ? `${e.phase} ${e.id}` : `${e.kind} ${e.puck}`); },
    get state() { return state; },
  };
}
const near = (a: number, b: number, e: number, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} is not ${b} ±${e}`);
const apart = (a: number, b: number) => Math.abs(((a - b) % 360 + 540) % 360 - 180);

test('a finger goes down after the hold, at where it landed, then moves and lifts', () => {
  const k = table();
  assert.deepEqual(k.send([{ id: 1, x: 10, y: 10 }]).events, []);
  k.send([{ id: 1, x: 13, y: 10 }]);
  assert.deepEqual(k.log, []);
  k.send([{ id: 1, x: 20, y: 10 }], 40);
  assert.deepEqual(k.log, [{ kind: 'finger', id: 1, phase: 'down', at: { x: 10, y: 10 } }, { kind: 'finger', id: 1, phase: 'move', at: { x: 20, y: 10 } }]);
  k.send([{ id: 1, x: 21, y: 10 }]);
  assert.equal(k.log.length, 2, 'jitter is no move');
  k.send([]);
  assert.deepEqual(k.said(), ['down 1', 'move 1', 'up 1']);
});

test('a touch shorter than the hold is a tap', () => {
  const k = table();
  k.send([{ id: 1, x: 10, y: 10 }]);
  k.send([]);
  assert.deepEqual(k.said(), [], 'told when the hold ends');
  k.send([], 40);
  assert.deepEqual(k.said(), ['down 1', 'up 1']);
});

test('a puck is placed with its centre and angle, and its feet are never fingers', () => {
  for (let angle = 0; angle < 360; angle += 15) {
    const k = table(), r = k.rest(feet(one, 500, 300, angle));
    assert.deepEqual(k.said(), ['placed 1']);
    near(r.pucks[0]!.at.x, 500, 0.01); near(r.pucks[0]!.at.y, 300, 0.01);
    assert.ok(apart(r.pucks[0]!.angle, angle) < 0.01, `angle ${r.pucks[0]!.angle} for ${angle}`);
    assert.ok(r.pucks[0]!.angle >= 0 && r.pucks[0]!.angle < 360);
    assert.equal(r.pucks[0]!.turned, 0);
  }
});

test('a mirrored triangle is not the puck', () => {
  const k = table();
  assert.deepEqual(k.rest(mirrored(feet(one, 500, 300), 500)).pucks, []);
  assert.deepEqual(k.said(), ['down 100', 'down 101', 'down 102']);
});

test('feet landing one after another: no finger, no tap', () => {
  const k = table(), f = feet(one, 500, 300);
  k.send(f.slice(0, 1)); k.send(f.slice(0, 2)); k.rest(f, 160);
  assert.deepEqual(k.said(), ['placed 1']);
});

test('a finger already down that turns out to be a foot is cancelled', () => {
  const k = table(), f = feet(one, 500, 300);
  k.rest(f.slice(0, 1), 200); k.rest(f, 160);
  assert.deepEqual(k.said(), ['down 100', 'cancel 100', 'placed 1']);
});

test('an old resting finger and two new ones are not a puck at once, but are after lying still 1 s', () => {
  const k = table(), f = feet(one, 500, 300);
  k.rest(f.slice(0, 1), 2000);
  assert.deepEqual(k.rest(f, 900).pucks, []);
  assert.equal(k.rest(f, 340).pucks.length, 1);
  assert.deepEqual(k.said(), ['down 100', 'down 101', 'down 102', 'cancel 100', 'cancel 101', 'cancel 102', 'placed 1']);
});

test('1 mm of noise at every angle: always here, pose close', () => {
  const rnd = random(7), k = table(), noisy = (ps: P[]) => ps.map(p => { const a = rnd() * 6.283, d = rnd(); return { ...p, x: p.x + d * Math.cos(a), y: p.y + d * Math.sin(a) }; });
  for (let angle = 0; angle <= 720; angle += 3) {
    const r = k.send([...noisy(feet(one, 500, 300, angle)), ...noisy(feet(two, 800, 300, -angle, 200))]);
    assert.equal(r.pucks.length, 2, `at ${angle}`);
    for (const p of r.pucks) {
      const x = p.puck === 1 ? 500 : 800, sign = p.puck === 1 ? 1 : -1;
      assert.equal(p.state, 'here');
      near(p.at.x, x, 1.5); near(p.at.y, 300, 1.5);
      assert.ok(apart(p.angle, sign * angle) < 5, `${p.angle} for ${sign * angle}`);
      near(p.turned, sign * angle, 8, 'turned');
    }
  }
  assert.deepEqual(k.said(), ['placed 1', 'placed 2']);
});

test('two pucks cross and pass close: each keeps its own feet', () => {
  const k = table();
  k.rest([...feet(one, 300, 300), ...feet(two, 700, 310, 0, 200)], 160);
  for (let x = 0; x <= 400; x += 5) {
    const r = k.send([...feet(one, 300 + x, 300, x), ...feet(two, 700 - x, 310, 0, 200)]);
    assert.equal(r.pucks.length, 2);
    near(r.pucks[0]!.at.x, 300 + x, 5); near(r.pucks[1]!.at.x, 700 - x, 5);
  }
  assert.deepEqual(k.said(), ['placed 1', 'placed 2']);
});

test('the best triangle wins when a finger also makes one, and no point serves twice', () => {
  const k = table(), f = feet(one, 500, 300);
  // A finger beside the disc that makes the same triangle with two of the feet, on their other side, but 1.5 mm off: the exact one must win.
  const [a, b, c] = f as [P, P, P], spare = { id: 1, x: b.x + c.x - a.x, y: b.y + c.y - a.y + 1.5 };
  // Both are in the race: without the first foot this one is the puck.
  assert.equal(table().rest([spare, b, c], 160).pucks.length, 1);
  assert.ok(Math.hypot(spare.x - 500, spare.y - 300) > 34, 'not under the disc');
  const r = k.rest([spare, ...f], 160);
  near(r.pucks[0]!.at.x, 500, 0.01);
  assert.deepEqual(k.said(), ['placed 1', 'down 1']);
});

test('one foot lost: goes on from two, and takes the foot back under a new id', () => {
  const k = table();
  k.rest(feet(one, 500, 300), 160);
  for (let gone = 0; gone < 3; gone++) {
    const two_ = feet(one, 520, 300, 30).filter((_, i) => i !== gone);
    const r = k.rest(two_, 1500);
    assert.equal(r.pucks[0]!.state, 'here');
    near(r.pucks[0]!.at.x, 520, 0.01); assert.ok(apart(r.pucks[0]!.angle, 30) < 0.01);
    const back = feet(one, 520, 300, 30).map((p, i) => i === gone ? { ...p, id: 300 + gone } : p);
    k.rest(back);
    k.rest(feet(one, 520, 300, 30));
  }
  assert.deepEqual(k.said(), ['placed 1']);
});

test('lost keeps the pose; not lifted while a foot is in its place, then lifted after keepMs', () => {
  const k = table(), f = feet(one, 500, 300);
  k.rest(f);
  let r = k.send(f.slice(0, 1));
  assert.equal(r.pucks[0]!.state, 'lost'); near(r.pucks[0]!.at.x, 500, 0.01);
  r = k.rest(f.slice(0, 1), 3000);
  assert.equal(r.pucks[0]!.state, 'lost');
  r = k.send([], 999);
  assert.equal(r.pucks.length, 1);
  r = k.send([], 1);
  assert.deepEqual(r.pucks, []);
  assert.deepEqual(k.said(), ['placed 1', 'lifted 1']);
});

test('back within keepMs near its place: no event, turned goes on; with new ids, turned round', () => {
  const k = table();
  k.rest(feet(one, 500, 300, 0));
  k.rest([], 400);
  const r = k.rest(feet(one, 530, 310, 90, 400));
  assert.equal(r.pucks[0]!.state, 'here'); near(r.pucks[0]!.turned, 90, 0.01);
  assert.deepEqual(k.said(), ['placed 1']);
});

test('a lost puck is taken up again from two feet at its place', () => {
  const k = table();
  k.rest(feet(one, 500, 300)); k.send([]);
  const r = k.rest(feet(one, 500, 300, 0, 400).slice(1));
  assert.equal(r.pucks[0]!.state, 'here');
  assert.deepEqual(k.said(), ['placed 1']);
});

test('seen again farther than it could have slid: lifted, then placed', () => {
  const k = table();
  k.rest(feet(one, 500, 300)); k.send([]);
  k.rest(feet(one, 900, 300, 0, 400), 160);
  assert.deepEqual(k.said(), ['placed 1', 'lifted 1', 'placed 1']);
});

test('four fingers and two pucks; a fifth is ignored until it lifts', () => {
  const k = table(), pucks = [...feet(one, 300, 300), ...feet(two, 800, 300, 0, 200)];
  const fingers = [1, 2, 3, 4, 5].map(id => ({ id, x: id * 100, y: 700 }));
  k.rest(pucks); k.rest([...pucks, ...fingers]);
  assert.deepEqual(k.said().slice(2), ['down 1', 'down 2', 'down 3', 'down 4']);
  k.rest([...pucks, ...fingers.slice(1)]);
  assert.deepEqual(k.said().slice(6), ['up 1'], 'the fifth stays ignored though a place is free');
  k.send([...pucks, ...fingers.slice(1, 4)]);
  assert.equal(k.log.length, 7, 'and leaves without a word');
});

test('one finger lifts in the image in which two others are ready: only one of them goes down', () => {
  const k = table(), at = (...ids: number[]) => ids.map(id => ({ id, x: id * 100, y: 700 }));
  k.rest(at(1, 2, 3, 4)); k.rest(at(1, 2, 3, 4, 5, 6), 40); k.send(at(2, 3, 4, 5, 6), 40);
  assert.deepEqual(k.said().slice(4), ['up 1', 'down 5']);
});

test('an id given to another place drops that foot only', () => {
  const k = table(), f = feet(one, 500, 300);
  k.rest(f);
  const r = k.send([f[0]!, f[1]!, { ...f[2]!, x: 900 }]);
  assert.equal(r.pucks[0]!.state, 'here'); near(r.pucks[0]!.at.x, 500, 0.01);
});

test('bad frames never throw', () => {
  const k = table();
  k.rest([{ id: 1, x: 10, y: 10 }]);
  k.send([{ id: 1, x: NaN, y: 10 }]);
  assert.deepEqual(k.said(), ['down 1'], 'a broken coordinate keeps the last place');
  k.send([{ id: 2, x: Infinity, y: 0 }, { id: NaN, x: 0, y: 0 }, { id: 1, x: 10, y: 10 }, { id: 1, x: 90, y: 90 }]);
  k.send([], 1e9); k.send([], -5);
  stepTable(settings, k.state, { t: NaN, points: [] });
  assert.deepEqual(k.said(), ['down 1', 'up 1']);
});

// The faults found in review, each as its proof scenario played it (60 Hz).
const HZ = 1000 / 60;
function at60(ms = 200) {
  const k = table();
  return { ...k, k, send: (p: P[], dt = HZ) => k.send(p, dt), rest(p: P[], long = ms, dt = HZ) { let r = k.send(p, dt); for (let a = dt; a < long; a += dt) r = k.send(p, dt); return r; } };
}
const ids = (ps: P[], list: number[]) => ps.map((p, i) => ({ ...p, id: list[i]! }));

test('feet that exchange ids: the shape says which is which', () => {
  for (const order of [[101, 100, 102], [100, 102, 101], [102, 101, 100], [101, 102, 100]]) {
    const k = at60();
    k.rest(feet(one, 500, 300));
    let r = k.rest(ids(feet(one, 500, 300), order), 1000);
    near(r.pucks[0]!.at.x, 500, 0.01); assert.ok(apart(r.pucks[0]!.angle, 0) < 0.01);
    r = k.rest(ids(feet(one, 600, 300), order), 300);
    near(r.pucks[0]!.at.x, 600, 0.01);
    // Two exchange while the third comes back under a new id.
    k.rest(ids(feet(one, 600, 300), order).slice(0, 2), 100);
    r = k.rest(ids(feet(one, 600, 300), [order[1]!, order[0]!, 9]));
    near(r.pucks[0]!.at.x, 600, 0.01); assert.ok(apart(r.pucks[0]!.angle, 0) < 0.01);
    assert.deepEqual(k.said(), ['placed 1']);
  }
});

test('a last foot that flickers while the puck is lifted is not a tap', () => {
  for (const long of [100, HZ]) {
    const k = at60(), f = feet(one, 500, 300);
    k.rest(f); k.send([]); k.rest([{ ...f[2]!, id: 7 }], long); k.rest([], 1200);
    assert.deepEqual(k.said(), ['placed 1', 'lifted 1']);
  }
});

test('a first foot that bounces while the puck is put down is not a tap', () => {
  const k = at60();
  k.send(feet(one, 500, 300).slice(0, 1)); k.send([]); k.rest(feet(one, 500, 300, 0, 7));
  assert.deepEqual(k.said(), ['placed 1']);
});

test('a lost puck coming back on two feet 100 ms apart gives no finger', () => {
  const k = at60(), g = feet(one, 500, 300, 0, 7);
  k.rest(feet(one, 500, 300)); k.send([]);
  k.rest(g.slice(0, 1), 100);
  assert.equal(k.rest(g.slice(0, 2), 800).pucks[0]!.state, 'here');
  k.rest([], 1500);
  assert.deepEqual(k.said(), ['placed 1', 'lifted 1']);
});

test('a finger that gets the id of a foot is a finger', () => {
  const f = feet(one, 500, 300, 0, 1), finger = { id: 1, x: 900, y: 700 };
  for (const rest of [[finger], [f[1]!, f[2]!, finger]]) {
    const k = at60();
    k.rest(f); k.rest(rest, 3000); k.send(rest.slice(0, -1)); k.rest(rest.slice(0, -1));
    assert.deepEqual(k.said().filter(s => !s.startsWith('lifted')), ['placed 1', 'down 1', 'up 1']);
  }
});

test('a fast slide with lost frames or a lost foot: no event, turned goes on', () => {
  for (const hz of [30, 60]) for (const lost of [1, 4]) {
    const k = at60(), dt = 1000 / hz;
    let x = 200;
    k.rest(feet(one, x, 300), 300, dt);
    for (let i = 0; i < hz / 3; i++) { x += 1500 / hz; k.send(i >= 5 && i < 5 + lost ? [] : feet(one, x, 300, i * 3, i < 5 ? 100 : 7), dt); }
    const r = k.rest(feet(one, x, 300, (hz / 3 - 1) * 3, 7), 200, dt);
    near(r.pucks[0]!.at.x, x, 0.01); near(r.pucks[0]!.turned, (hz / 3 - 1) * 3, 0.1);
    assert.deepEqual(k.said(), ['placed 1'], `${hz} Hz, ${lost} lost`);
  }
});

test('third foot more than 1 s late: a puck once all three have lain still', () => {
  for (const first of [1, 2]) {
    const k = at60(), f = feet(one, 500, 300);
    k.rest(f.slice(0, first), 1100);
    assert.equal(k.rest(f, 5000).pucks.length, 1);
    assert.equal(k.said().filter(s => s === 'placed 1').length, 1);
    assert.equal(k.said().filter(s => s.startsWith('down')).length, k.said().filter(s => s.startsWith('cancel')).length);
  }
});

test('a finger on the old place of a foot is heard once it leaves the corner or the puck is lifted', () => {
  const f = feet(one, 500, 300), on = { id: 9, x: f[2]!.x, y: f[2]!.y };
  const gone = () => { const k = at60(); k.rest(f); k.rest([], 300); return k; };
  let k = gone();
  k.rest([on], 5000);
  assert.deepEqual(k.said(), ['placed 1', 'lifted 1', 'down 9']);
  k = gone();
  for (let i = 0; i < 40; i++) k.send([{ ...on, x: on.x + 2 * i }]);
  assert.deepEqual(k.said().slice(0, 2), ['placed 1', 'down 9'], 'dragged off the corner');
  k = gone();
  for (let i = 0; i < 6; i++) { k.rest([{ ...on, id: 20 + i }], 80); k.rest([], 400); }
  assert.ok(k.said().includes('lifted 1') && k.said().includes('up 25'), 'taps on the spot do not keep the puck');
});

test('with one foot unseen, a finger in its mirror place does not turn the puck round', () => {
  const f = feet(one, 500, 300);
  for (const g of [0, 1, 2]) {
    const k = at60(), h = f.filter((_, i) => i !== g);
    k.rest(f); k.rest(h);
    const r = k.rest([...h, { id: 9, x: h[0]!.x + h[1]!.x - f[g]!.x, y: h[0]!.y + h[1]!.y - f[g]!.y }], 100);
    near(r.pucks[0]!.at.x, 500, 0.01); near(r.pucks[0]!.turned, 0, 0.01);
  }
});

// What the proof of concept that runs on the real table taught (credit: src/printed.ts). Each at 60 Hz.
const wobble = (seed: number, mm: number) => { const r = random(seed); return (ps: P[]) => ps.map(p => ({ ...p, x: p.x + mm * (2 * r() - 1), y: p.y + mm * (2 * r() - 1) })); };
const start = (s = settings) => { const k = table(s); k.send([], HZ); return { ...k, send: (p: P[], dt = HZ) => k.send(p, dt), rest(p: P[], ms: number, dt = HZ) { let r = k.send(p, dt); for (let a = dt; a < ms - 1e-6; a += dt) r = k.send(p, dt); return r; } }; };

test('three points are a puck only after keeping its shape for 120 ms, at any frame rate; meanwhile no finger is told', () => {
  for (const hz of [30, 60, 120]) {
    const k = start(), f = feet(one, 500, 300);
    let n = 0;
    while (!k.send(f, 1000 / hz).pucks.length) n++;
    near(n * 1000 / hz, 120, 1000 / hz, `${hz} Hz`); assert.ok(n * 1000 / hz >= 120 - 1e-6);
    assert.deepEqual(k.said(), ['placed 1']);
  }
  // Kept for less: a puck that only touched the glass, or bounced. Nobody tapped, also when its feet leave one after another
  // or slip as they go. (Three fingers tapping in just that shape are lost too: README.)
  const f = feet(one, 500, 300);
  for (const hz of [30, 60, 144]) for (const ms of [40, 70, 100, 115]) for (const how of ['together', 'one by one', 'slipping']) {
    const k = start(), dt = 1000 / hz; k.rest(f, ms, dt);
    if (how === 'one by one') { k.rest(f.slice(1), 30, dt); k.rest(f.slice(2), 30, dt); }
    if (how === 'slipping') k.rest(f.map((p, i) => ({ ...p, x: p.x + [-9, 9, 0][i]! })), 34, dt);
    k.rest([], 300, dt);
    assert.deepEqual(k.said().filter(s => s !== 'placed 1' && s !== 'lifted 1'), [], `${hz} Hz, ${ms} ms, ${how}`);
  }
  // But three fingers that stay, and only passed the shape, are fingers a moment later; so are their taps after that.
  const h = start(), hand = f.map((p, i) => ({ ...p, x: p.x + [-12, 12, 0][i]! }));
  h.rest(f, 60); h.rest(hand, 200); h.rest([], 100);
  assert.deepEqual(h.said().filter(s => !s.startsWith('move')).sort(), ['down 100', 'down 101', 'down 102', 'up 100', 'up 101', 'up 102']);
  assert.deepEqual(h.log.flatMap(e => e.kind === 'finger' && e.phase === 'down' ? [[e.at.x, e.since]] : []), f.map(p => [p.x, 2 * HZ]), 'and told with the place and the time where they landed');
  // A foot that bounced before the others came is no tap either, if the puck then goes.
  const b = start(); b.send([{ ...f[0]!, id: 50 }]); b.send([]); b.rest(f, 100); b.rest([], 300);
  assert.deepEqual(b.said(), []);
  // And points that do not keep it start again.
  const m = start();
  for (let i = 0; i < 20; i++) m.send(feet(one, 500, 300).map((p, n) => n === 2 && i % 5 === 4 ? { ...p, y: p.y + 9 } : p));
  assert.ok(!m.said().includes('placed 1'));
});

test('two pucks put down together are placed together', () => {
  const k = start(); k.rest([...feet(one, 300, 300), ...feet(two, 600, 300, 50, 200)], 160);
  assert.deepEqual(k.said(), ['placed 1', 'placed 2']);
});

test('a puck that lies there when the table starts is there at once', () => {
  assert.deepEqual(table().send(feet(one, 500, 300)).pucks.map(p => p.puck), [1]);
});

test('no finger can be under a puck: a hand with one more finger inside the disc is a hand', () => {
  for (const [away, puck] of [[0, 0], [30, 0], [40, 1]] as const) for (const w of [200, 270, 340]) {
    const k = start(), q = { id: 9, x: 500 + away * Math.cos(w * Math.PI / 180), y: 300 + away * Math.sin(w * Math.PI / 180) };
    assert.equal(k.rest([...feet(one, 500, 300), q], 1000).pucks.length, puck, `${away} mm from the middle`);
    assert.equal(k.said().filter(s => s.startsWith('down')).length, puck ? 1 : 4);
  }
});

test('a tap or a finger beside pucks is as quick as ever', () => {
  const k = start(), f = [...feet(one, 500, 300), ...feet(two, 800, 300, 0, 200)];
  k.rest(f, 400);
  const from = k.log.length; let ms = 0;
  while (k.log.length === from) { k.send([...f, { id: 1, x: 550, y: 300 }, { id: 2, x: 560, y: 340 }]); ms += HZ; }
  assert.ok(ms <= 60 + 2 * HZ, `${ms} ms`); assert.deepEqual(k.said().slice(from), ['down 1', 'down 2']);
});

test('a young puck whose points stop keeping their shape was a hand: gone at once, and its fingers do nothing until they lift', () => {
  const k = start(), f = feet(one, 500, 300), spread = f.map((p, i) => ({ ...p, x: p.x + [-12, 12, 0][i]! }));
  k.rest(f, 300);
  assert.deepEqual(k.send(spread).pucks, []);
  k.rest(spread, 300); k.rest([], 100);
  assert.deepEqual(k.said(), ['placed 1', 'lifted 1']);
  k.rest([{ id: 100, x: 500, y: 300 }], 100); assert.deepEqual(k.said().slice(2), ['down 100'], 'and are fingers again after that');
  // Not when it is an id that jumps, nor when the puck is no longer young: then it is the table that errs.
  const a = start(); a.rest(f, 300); a.rest([f[0]!, f[1]!, { ...f[2]!, x: 900 }], 100);
  const b = start(); b.rest(f, 2500); b.rest(spread, 100);
  for (const k of [a, b]) assert.deepEqual(k.said().filter(s => s.includes(' 1') && !s.includes('10')), ['placed 1']);
  // Feet that slip while the puck is taken away again are no taps.
  const c = start(); c.rest(f, 300); c.rest(spread, 50); c.rest([], 1500);
  assert.deepEqual(c.said(), ['placed 1', 'lifted 1']);
});

test('one foot left carries the puck along, and the others come back where it is now', () => {
  for (const g of [0, 1, 2]) {
    const k = start(); let x = 500, r = k.rest(feet(one, x, 300, 30), 300);
    while (x < 600) r = k.send([feet(one, x += 2, 300, 30)[g]!]);
    r = k.rest([feet(one, 600, 300, 30)[g]!], 3000);
    assert.equal(r.pucks[0]!.state, 'lost'); near(r.pucks[0]!.at.x, 600, 0.01); assert.ok(apart(r.pucks[0]!.angle, 30) < 0.01);
    r = k.rest(feet(one, 600, 300, 30).map((p, i) => i === g ? p : { ...p, id: 200 + i }), 200);
    assert.equal(r.pucks[0]!.state, 'here'); assert.deepEqual(k.said(), ['placed 1']);
  }
});

test('found again 50 mm away: shown there at once, it does not glide', () => {
  const k = start(); k.rest(feet(one, 500, 300), 300); k.rest([], 200);
  near(k.send(feet(one, 550, 300, 40, 200)).pucks[0]!.at.x, 550, 0.01); assert.deepEqual(k.said(), ['placed 1']);
});

test('a finger beside the disc is not taken for the unseen foot next to it', () => {
  const k = start(), f = feet(one, 500, 300); k.rest(f, 300);
  const r = k.rest([f[0]!, f[1]!, { id: 9, x: f[2]!.x, y: f[2]!.y + 25 }], 1000);
  near(r.pucks[0]!.at.x, 500, 0.01); near(r.pucks[0]!.at.y, 300, 0.01); assert.deepEqual(k.said(), ['placed 1', 'down 9']);
});

test('a foot whose id goes to the mirror place fits with each of the others: the pose that did not jump wins', () => {
  const k = start(), f = feet(one, 500, 300); k.rest(f, 2500);
  const r = k.rest([f[0]!, f[1]!, { ...f[2]!, y: 2 * f[0]!.y - f[2]!.y }], 1000);
  near(r.pucks[0]!.at.x, 500, 0.01); near(r.pucks[0]!.at.y, 300, 0.01); near(r.pucks[0]!.turned, 0, 0.01);
});

test('a bounced foot whose id goes to a new finger: only the finger is told', () => {
  const k = start(), f = feet(one, 500, 300), other = { id: 9, x: 900, y: 700 };
  k.send([{ ...f[0]!, id: 9 }]); k.send([]); k.rest([...f, other], 100); k.rest([other], 200); k.rest([], 100);
  assert.deepEqual(k.said().filter(s => s.endsWith(' 9')), ['down 9', 'up 9']);
});

test('a lost puck is not given to a hand that passes its shape for a moment; found elsewhere it must stay as long as a new one', () => {
  for (const away of [100, 250, 400]) for (const after of [100, 300, 600]) {
    const k = start(), hand = feet(one, 500 + away, 300, 20, 200);
    k.rest(feet(one, 500, 300), 2500); k.rest([], after); k.rest(hand, 50);
    const r = k.rest(hand.map((p, i) => ({ ...p, x: p.x + [-12, 12, 0][i]! })), 200);
    assert.equal(r.pucks[0]!.state, 'lost'); near(r.pucks[0]!.at.x, 500, 0.01);
    assert.equal(k.said().filter(s => s.startsWith('down')).length, 3, 'and the hand has its fingers');
  }
  // Kept long enough to be taken for it: it is young there, however old it was, so it goes as soon as the hand opens.
  const k = start(), hand = feet(one, 800, 300, 20, 200);
  k.rest(feet(one, 500, 300), 5000); k.rest([], 200); assert.equal(k.rest(hand, 300).pucks[0]!.state, 'here');
  k.rest(hand.map((p, i) => ({ ...p, x: p.x + [-12, 12, 0][i]! })), 50);
  assert.deepEqual(k.said(), ['placed 1', 'lifted 1']);
  // A slide has an end: gone for long and far away, it was carried.
  const c = start({ ...settings, keepMs: 3000 }); c.rest(feet(one, 300, 300), 1000); c.rest([], 1000); c.rest(feet(one, 1200, 300, 0, 200), 300);
  assert.deepEqual(c.said(), ['placed 1', 'lifted 1', 'placed 1']);
});

test('what lies under a puck is never a finger: half a foot, a sleeve; not when it lands with it, stays, or leaves last', () => {
  const f = feet(one, 500, 300);
  for (const at of [{ x: 500, y: 300 }, { x: f[0]!.x + 6, y: f[0]!.y }, { x: f[2]!.x, y: f[2]!.y - 6 }]) for (const first of [0, 40, 150]) {
    const q = { id: 9, ...at };
    const a = start(); a.rest(f, 400); a.rest([...f, q], 34); a.rest(f, 200); a.rest([...f, q], 500); a.rest([q], 34); a.rest([], 2000);
    assert.deepEqual(a.said(), ['placed 1', 'lifted 1']);
    if (at.x === 500) continue;     // a point in the middle, there before the puck is known, makes it a hand
    // Half a foot does not hide the puck. Alone on the glass before the others it is told, and taken back.
    const b = start(); if (first) b.rest([q], first); b.rest([...f, q], 1000);
    assert.deepEqual(b.said(), first > 60 ? ['down 9', 'placed 1', 'cancel 9'] : ['placed 1']);
  }
});

test('a sleeve that touches for a moment before the puck is back in its place is no tap; an id that goes from a foot to a finger is that finger', () => {
  const k = start(), f = feet(one, 500, 300); k.rest(f, 400); k.rest([], 100); k.send([{ id: 9, x: 500, y: 300 }]); k.rest(f, 300);
  assert.deepEqual(k.said(), ['placed 1']);
  const j = start(); j.rest(f, 50); j.rest([{ id: 100, x: 900, y: 700 }], 34); j.rest([], 200); assert.deepEqual(j.said(), ['down 100', 'up 100']);
});

test('noise from image to image: no more than the filter of the proof of concept lets through', () => {
  for (const [puck, most] of [[1, 0.31], [2, 0.25], [10, 0.18]] as const) {
    const s = tableSettings(puck, puck % 10 + 1), k = start(s), shape = s.pucks.find(p => p.puck === 1)!, r = random(puck), g = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()) * 0.8;
    let was = { at: { x: 400, y: 300 }, turned: 0 }, a = 0, mm = 0; const n = 3600;
    for (let i = -200; i < n; i++) { const p = k.send(feet(shape, 400, 300, 40).map(p => ({ ...p, x: p.x + g(), y: p.y + g() }))).pucks[0]; if (!p) continue; if (i > 0) { a += (p.turned - was.turned) ** 2; mm += Math.hypot(p.at.x - was.at.x, p.at.y - was.at.y) ** 2; } was = p; }
    a = Math.sqrt(a / n); mm = Math.sqrt(mm / n); assert.ok(a < most && mm < 0.12, `puck ${puck}: ${a} degrees, ${mm} mm`);
  }
});

test('two pucks change places: each is known by its own three feet, for all pairs of the ten', () => {
  for (let a = 1; a <= 10; a++) for (let b = a + 1; b <= 10; b++) for (const gap of [17, 100, 300]) for (const how of [0, 1, 2]) {
    const s = tableSettings(a, b), k = start(s), [A, B] = s.pucks as [PuckShape, PuckShape], r = random(a * 100 + b * 10 + gap + how), w = 360 * r(), v = 360 * r();
    k.rest([...feet(A, 300, 300, w), ...feet(B, 900, 600, v, 200)], 400); k.rest([], gap);
    // At once; two feet of each first; one foot of one is late. Turned as the other one was, or anyhow.
    const now = [...feet(A, 900, 600, how ? v : 360 * r(), 300), ...feet(B, 300, 300, how ? w : 360 * r(), 400)];
    if (how) k.rest(now.filter((_, i) => how === 1 ? i % 3 !== 2 : i !== 0), 50);
    const o = k.rest(now, 400);
    assert.deepEqual(o.pucks.map(p => [p.state, Math.round(p.at.x), Math.round(p.at.y)]), [['here', 900, 600], ['here', 300, 300]], `${a} and ${b}, ${gap} ms, ${how}`);
    assert.ok(!k.said().some(s => s.startsWith('down')));
  }
});

test('the third foot tells which puck it is, also when it is seen badly at first; two shapes too alike do not chase each other away', () => {
  const s = tableSettings(1, 2), [A, B] = s.pucks as [PuckShape, PuckShape]; let asked = 0;
  for (let w = 0; w < 360; w += 5) for (const n of [0, 1, 2]) {
    const k = start(s), late = feet(A, 900, 600, w, 300), badly = late.map((p, i) => i === n ? { ...p, x: p.x + 3, y: p.y - 2 } : p);
    k.rest([...feet(A, 300, 300), ...feet(B, 900, 600, 0, 200)], 400); k.rest([], 50); if (k.rest(late.filter((_, i) => i !== n), 34).pucks[1]!.state === 'here') asked++; k.send(badly);
    assert.deepEqual(k.rest(late, 300).pucks.filter(p => p.state === 'here').map(p => [p.puck, Math.round(p.at.x)]), [[1, 900]], `${w} ${n}`);
  }
  assert.ok(asked > 0, 'puck 2 was thought to be back');
  // Shapes of an author, nearer to each other than any two of the ten: the third foot is first seen halfway between the two.
  const third = (x: number): PuckShape['feet'] => [A.feet[0], A.feet[1], { x: A.feet[2].x + x, y: A.feet[2].y }], close: TableSettings = { ...s, pucks: [{ ...A, tolerance: 1 }, { puck: 2, feet: third(6), tolerance: 1 }] }, c = start(close);
  c.rest(feet(close.pucks[1]!, 500, 300), 400); c.rest([], 50); c.rest(feet({ ...A, feet: third(3) }, 500, 300, 0, 300), 34); assert.deepEqual(c.rest(feet(A, 500, 300, 0, 300), 1500).pucks.map(p => p.puck), [1]);
  const like: TableSettings = { ...s, pucks: [A, { ...B, feet: [A.feet[0], A.feet[1], { x: A.feet[2].x + 1.5, y: A.feet[2].y }] }] }, k = start(like); k.rest(feet(A, 500, 300), 400);
  assert.deepEqual(k.said(), ['placed 1']); for (let i = 0; i < 60; i++) assert.equal(k.send(feet(A, 500, 300)).pucks[0]!.state, 'here');
});

test('a tap that makes the shape of a puck with fingers that stay is heard, late; with feet that all go it is not', () => {
  const f = feet(one, 500, 300);
  for (const n of [0, 1, 2]) for (const ms of [34, 100]) for (const before of [34, 300]) {
    const k = start(), rest = f.filter((_, i) => i !== n); k.rest(rest, before); k.rest(f, ms); k.rest(rest, 400);
    assert.deepEqual(k.said().filter(s => s.endsWith(` ${100 + n}`)), [`down ${100 + n}`, `up ${100 + n}`], `${n}, ${ms} ms, ${before}`);
    assert.equal(k.said().length, 4);
  }
  // Two that tap, one that rests; and a foot that the table does not see for one image is still a foot.
  const two = start(); two.rest([f[0]!], 300); two.rest(f, 80); two.rest([f[0]!], 300); assert.deepEqual(two.said().slice(1).sort(), ['down 101', 'down 102', 'up 101', 'up 102']);
  const slow = start(); slow.rest([f[2]!], 300); slow.rest(f, 80); slow.rest(f.slice(1), 80); slow.rest([f[2]!], 300); assert.deepEqual(slow.said().slice(1).sort(), ['down 100', 'down 101', 'up 100', 'up 101'], 'the second leaves later');
  const same = start(); same.rest(f.slice(1), 300); same.rest(f, 80); same.send(f.slice(1)); same.rest([{ id: 100, x: 900, y: 700 }, f[1]!, f[2]!], 300); assert.deepEqual(same.said().filter(s => s.endsWith(' 100')), ['down 100', 'up 100', 'down 100'], 'a new finger with its number speaks after it');
  const fast = start(); let x = 200; for (let i = 0; i < 30; i++) { const g = feet(one, x += 20, 300); fast.send(i === 4 ? g.slice(1) : i > 4 ? [{ ...g[0]!, id: 50 }, g[1]!, g[2]!] : g); } assert.deepEqual(fast.said(), ['placed 1'], 'a foot that the table does not see for one image, on a puck that moves');
  const one1 = start(); one1.rest(f, 60); one1.rest(f.slice(1), HZ); one1.rest([{ ...f[0]!, id: 50 }, f[1]!, f[2]!], 400); assert.deepEqual(one1.said(), ['placed 1']);
});

test('a puck on one foot at the edge, turned: its other foot is no finger, wherever it comes back', () => {
  for (const g of [0, 1, 2]) for (const a of [15, 40, -60, 170]) for (const h of [0, 1, 2]) if (h !== g) {
    const k = start(), f = feet(one, 500, 300), turned = feet(one, 500, 300, a), by = { x: f[g]!.x - turned[g]!.x, y: f[g]!.y - turned[g]!.y };
    k.rest(f, 2500); k.rest([f[g]!], 300); k.rest([f[g]!, { id: 9, x: turned[h]!.x + by.x, y: turned[h]!.y + by.y }], 300); k.rest([f[g]!], 200);
    assert.deepEqual(k.said(), ['placed 1'], `${g} ${a} ${h}`);
  }
  // A finger at another distance is one.
  const k = start(), f = feet(one, 500, 300); k.rest(f, 2500); k.rest([f[0]!], 300); k.rest([f[0]!, { id: 9, x: f[0]!.x, y: f[0]!.y + 80 }], 200);
  assert.deepEqual(k.said(), ['placed 1', 'down 9']);
});

test('carried away and put down: as calm in the first half second as at rest', () => {
  for (const hz of [60, 120]) {
    const k = start(), w = wobble(4, 0.8), dt = 1000 / hz, step = (x: number, id: number) => { let most = 0, p = k.send(w(feet(one, x, 300, 0, id)), dt).pucks[0]!; for (let i = 1; i < hz / 2; i++) { const q = k.send(w(feet(one, x, 300, 0, id)), dt).pucks[0]!; if (q.state === 'here' && Math.abs(q.at.x - p.at.x) < 100) most = Math.max(most, Math.hypot(q.at.x - p.at.x, q.at.y - p.at.y)); p = q; } return most; };
    k.rest(feet(one, 300, 300), 1000, dt); const still = step(300, 100);
    k.rest([], 300, dt);
    const after = step(600, 200);
    assert.deepEqual(k.said(), ['placed 1']); assert.ok(after < 2.5 * still, `${hz} Hz: ${after} mm, at rest ${still}`);
  }
});

test('at rest the pose is far calmer than the points, and quick when it moves; the same at 30, 60 and 120 Hz', () => {
  for (const hz of [30, 60, 120]) {
    const k = start(), w = wobble(3, 0.4), dt = 1000 / hz;
    k.rest(feet(one, 500, 300), 1000, dt);
    let q = 0, qa = 0, n = 0;
    for (let i = 0; i < 4 * hz; i++) { const p = k.send(w(feet(one, 500, 300)), dt).pucks[0]!; q = Math.max(q, Math.hypot(p.at.x - 500, p.at.y - 300)); qa = Math.max(qa, apart(p.angle, 0)); n++; }
    assert.ok(n && q < 0.25 && qa < 0.5, `${hz} Hz: ${q} mm, ${qa} degrees`);   // the points: up to 0.57 mm, and 0.8 degrees
    let r; for (let i = 1; i <= hz; i++) r = k.send(feet(one, 500 + 300 * i / hz, 300, 180 * i / hz), dt);
    near(r!.pucks[0]!.at.x, 800, 3, `${hz} Hz`); near(r!.pucks[0]!.turned, 180, 4, `${hz} Hz`); assert.ok(apart(r!.pucks[0]!.angle, r!.pucks[0]!.turned) < 1);
    r = k.rest(feet(one, 800, 300, 180), 2000, dt);
    near(r.pucks[0]!.at.x, 800, 1e-9); near(r.pucks[0]!.turned, 180, 0.5);
  }
});

test('all ten with the noise of the proof of concept: at least 98 in 100 found, none wrong, 1 mm of error and less', () => {
  let found = 0, off = 0; const r = random(5), g = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()), N = 100;
  for (const { number, feet: f } of PRINTED_PUCKS) for (let i = 0; i < N; i++) {
    const s = tableSettings(number, number % 10 + 1), k = start(s), angle = r() * 360, bias = [0, 1, 2].map(() => [g(), g()] as const);
    let seen; for (let j = 0; j < 18; j++) seen = k.send(feet({ puck: 1, feet: f, tolerance: 2 }, 500, 300, angle).map((p, n) => ({ ...p, x: p.x + bias[n]![0] + g() / 5, y: p.y + bias[n]![1] + g() / 5 })));
    const p: PuckPose | undefined = seen!.pucks[0]; if (!p) continue;
    assert.equal(p.puck, 1); assert.ok(apart(p.angle, angle) < 9); found++; off += Math.hypot(p.at.x - 500, p.at.y - 300);
  }
  assert.ok(found >= 9.8 * N, `${found}`); assert.ok(off / found < 1, `${off / found}`);
});

test('a hand that rests or moves is seldom a puck, and not for long', () => {
  const r = random(9), g = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); let rest = 0, left = 0; const N = 1500;
  for (let i = 0; i < N; i++) {
    const hand = Array.from({ length: 3 + Math.floor(r() * 3) }, (_, id) => ({ id, x: 300 + (r() - 0.5) * 110, y: 300 + (r() - 0.5) * 90, vx: 25 * g(), vy: 25 * g() })), a = start(), b = start();
    let x, y; for (let t = 0; t < 1.2; t += 0.025) { x = a.send(hand, 25); y = b.send(hand.map(h => ({ id: h.id, x: h.x + h.vx * t, y: h.y + h.vy * t })), 25); }
    if (x!.pucks.length) rest++; if (y!.pucks.length) left++;
  }
  assert.ok(rest < 0.025 * N, `resting: ${rest} of ${N}`); assert.ok(left < 0.015 * N, `moving: ${left} of ${N}`);
});

test('checkShapes', () => {
  assert.deepEqual(checkShapes([one, two]), []);
  const says = (shapes: PuckShape[], re: RegExp) => assert.match(checkShapes(shapes).join('; '), re);
  const of = (tolerance: number, ...f: [number, number][]): PuckShape => ({ puck: 1, tolerance, feet: f.map(([x, y]) => ({ x, y })) as PuckShape['feet'] });
  says([one, { ...one, puck: 2, feet: [one.feet[2], { x: 17, y: -6 }, one.feet[0]] }], /too alike/);
  says([of(2, [0, 0], [40, 0], [20, 34.6])], /ambiguous/);
  assert.deepEqual(checkShapes([of(2, [0, 0], [40, 0], [20, 20])]), [], 'two equal sides are enough to know the front');
  says([of(1, [0, 0], [40, 0], [15, 2])], /line/);
  says([of(1, [0, 0], [0, 0], [30, 0])], /line/);
  says([of(1, [0, 0], [1, 0], [0, 1])], /too near/);
  says([of(2, [0, NaN], [40, 0], [15, 20])], /three points/);
  says([{ ...one, tolerance: -1 }], /three points/); says([{ ...one, tolerance: NaN }], /three points/);
  says([one, one], /twice/);
});

test('a mirrored triangle is another puck: the two live side by side', () => {
  const other: PuckShape = { puck: 2, tolerance: 1.4, feet: one.feet.map(p => ({ x: -p.x, y: p.y })) as PuckShape['feet'] }, mine = { ...one, tolerance: 1.4 };
  assert.deepEqual(checkShapes([mine, other]), []);
  const r = table({ ...settings, pucks: [mine, other] }).rest([...feet(other, 300, 300, 40), ...feet(mine, 600, 300, 200, 200)], 300);
  assert.deepEqual(r.pucks.map(p => [p.puck, Math.round(p.at.x), Math.round(p.angle)]), [[1, 600, 200], [2, 300, 40]]);
});

test('all ten printed pucks: found, named, with their middle and their front, in any order of the feet', () => {
  assert.equal(PRINTED_PUCKS.length, 10);
  for (const { number, feet: f } of PRINTED_PUCKS) for (const angle of [0, 77, 180, 301]) {
    const pts = feet({ puck: 1, feet: f, tolerance: 2 }, 400, 300, angle);
    for (const o of [[0, 1, 2], [2, 0, 1], [1, 0, 2]]) assert.equal(printedPuck(o.map(i => pts[i]!)), number);
    assert.notEqual(printedPuck(mirrored(pts, 400)), number);
    const s = tableSettings(number, number % 10 + 1), r = table(s).rest([pts[2]!, pts[0]!, pts[1]!], 300);
    assert.deepEqual(checkShapes(s.pucks), [], `${number}`);
    assert.equal(r.pucks.length, 1); assert.equal(r.pucks[0]!.puck, 1);
    near(r.pucks[0]!.at.x, 400, 0.01); near(r.pucks[0]!.at.y, 300, 0.01); assert.ok(apart(r.pucks[0]!.angle, angle) < 0.01);
  }
  // Puck 1 as it lies in front of its author: arrow to the top, two feet above the middle and one below.
  assert.deepEqual(tableSettings().pucks.map(p => p.feet), [one.feet, two.feet]);
  assert.equal(printedPuck([{ x: 0, y: 0 }, { x: 90, y: 0 }, { x: 0, y: 90 }]), null); assert.equal(printedPuck([{ x: 0, y: 0 }]), null);
  assert.throws(() => tableSettings(3, 3)); assert.throws(() => tableSettings(1, 11));
});

function random(seed: number) { // mulberry32
  return () => { seed = seed + 0x6d2b79f5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
}
const freeze = <T>(v: T): T => { if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };

test('random runs: down/up balance, no foot as a tap, at most 2 pucks, order of points irrelevant, inputs untouched', () => {
  const s = freeze(structuredClone(settings));
  let placements = 0, ups = 0, checked = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const rnd = random(seed), pick = <T>(l: T[]) => l[Math.floor(rnd() * l.length)]!;
    let state = freeze(startTable(s)), t = 0, next = 1;
    const down = new Set<number>(), footIds = new Set<number>(), cancelled = new Set<number>(), told = new Map<number, { x: number; y: number }>(), far = new Set<number>();
    const fingers = new Map<number, { x: number; y: number }>();
    const onTable: ({ shape: PuckShape; x: number; y: number; angle: number; ids: number[]; hidden: number; whole: number; landed: number[] } | null)[] = [null, null];
    for (let step = 0; step < 300; step++) {
      t += pick([5, 16, 20, 40, 200]);
      // Pucks are put down far from the fingers' half, so a foot is a foot for sure.
      for (const n of [0, 1]) {
        const p = onTable[n];
        if (!p) { if (rnd() < 0.05) { onTable[n] = { shape: [one, two][n]!, x: 200 + n * 500 + rnd() * 200, y: 200, angle: rnd() * 360, ids: [next++, next++, next++], hidden: -1, whole: t, landed: [t, t, t] }; } continue; }
        if (rnd() < 0.03) { onTable[n] = null; continue; }
        if (rnd() < 0.5) { p.x += rnd() * 4 - 2; p.angle += rnd() * 10 - 5; }
        if (rnd() < 0.03) { if (p.hidden >= 0) { p.ids[p.hidden] = next++; p.landed[p.hidden] = t; p.hidden = -1; p.whole = t; } else p.hidden = Math.floor(rnd() * 3); }
      }
      if (fingers.size < 6 && rnd() < 0.1) fingers.set(next++, { x: rnd() * 1000, y: 700 + rnd() * 200 });
      for (const [id, p] of fingers) { if (rnd() < 0.08) fingers.delete(id); else if (rnd() < 0.3) fingers.set(id, { x: p.x + rnd() * 10 - 5, y: p.y }); }
      const points: P[] = [...fingers].map(([id, p]) => ({ id, ...p }));
      for (const p of onTable) if (p) feet(p.shape, p.x, p.y, p.angle).forEach((q, i) => { if (i !== p.hidden) { points.push({ ...q, id: p.ids[i]! }); footIds.add(p.ids[i]!); } });
      const shuffled = [...points].sort(() => rnd() - 0.5);
      const r = stepTable(s, state, freeze({ t, points }));
      assert.deepEqual(stepTable(s, state, freeze({ t, points: shuffled })), r, `order, seed ${seed} step ${step}`);
      assert.deepEqual(JSON.parse(JSON.stringify(r.state)), r.state, 'plain JSON');
      state = freeze(r.state);
      assert.ok(r.pucks.length <= 2 && new Set(r.pucks.map(p => p.puck)).size === r.pucks.length);
      for (const e of r.events) {
        if (e.kind === 'placed') placements++;
        if (e.kind !== 'finger') continue;
        if (e.phase === 'down') { assert.ok(!down.has(e.id), 'two downs'); down.add(e.id); told.set(e.id, e.at); }
        if (e.phase === 'move' && Math.hypot(e.at.x - told.get(e.id)!.x, e.at.y - told.get(e.id)!.y) > 9) far.add(e.id);
        else assert.ok(down.has(e.id), `${e.phase} without down, seed ${seed}`);
        if (e.phase === 'cancel') { down.delete(e.id); cancelled.add(e.id); }
        if (e.phase === 'up') { down.delete(e.id); ups++; }
      }
      assert.ok(down.size <= 4);
      // A foot may go down while its puck is still incomplete (one foot hidden on landing), and until the whole one has kept its shape for 120 ms; never after, unless its feet landed more than 0.3 s apart, or one was told as a finger meanwhile and has gone 10 mm: who has begun keeps it.
      for (const p of onTable) if (p && p.hidden < 0 && t - p.whole >= 120 && Math.max(...p.landed) - Math.min(...p.landed) <= 300 && !p.ids.some(id => far.has(id))) { checked++; for (const id of p.ids) assert.ok(!down.has(id), `foot ${id} is a finger, seed ${seed} step ${step}`); }
    }
    const end = stepTable(s, state, { t: t + 1, points: [] });
    for (const e of end.events) if (e.kind === 'finger' && (e.phase === 'up' || e.phase === 'cancel')) down.delete(e.id);
    assert.equal(down.size, 0, `every down ends, seed ${seed}`);
  }
  assert.ok(placements > 100 && ups > 100 && checked > 5000, `the run must exercise something: ${placements} ${ups} ${checked}`);
});

test('a finger that rests beside a still puck does not make another puck of it when one foot is unseen', () => {
  let close = 0;
  for (let miss = 0; miss < 3; miss++) for (let angle = 0; angle < 360; angle += 3) for (let d = 37; d < 62; d += 2) {
    const whole = feet(one, 300, 300), finger = { id: 9, x: 300 + d * Math.cos(angle * Math.PI / 180), y: 300 + d * Math.sin(angle * Math.PI / 180) }, two2 = whole.filter((_, i) => i !== miss);
    // Only where the two feet and the finger have the three sides of puck 2.
    const sides = (ps: { x: number; y: number }[]) => [[0, 1], [1, 2], [0, 2]].map(([i, j]) => Math.hypot(ps[i!]!.x - ps[j!]!.x, ps[i!]!.y - ps[j!]!.y)).sort((a, b) => a - b), want = sides(two.feet);
    if (!sides([...two2, finger]).every((s, i) => Math.abs(s - want[i]!) < 3)) continue;
    close++;
    const k = table(); k.rest([...whole, finger], 2000);
    const at = `foot ${miss}, ${d} mm, ${angle} degrees`, before = k.log.length;
    assert.deepEqual(k.said(), ['placed 1', 'down 9'], at);
    assert.deepEqual(k.rest([...two2, finger], 200).pucks.map(p => `${p.puck} ${p.state}`), ['1 here'], at);
    k.rest([...whole, finger], 500); assert.deepEqual(k.said().slice(before), [], at);
  }
  assert.ok(close > 5, `the test must meet the case: ${close}`);
});
