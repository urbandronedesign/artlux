// Acceptance tests, written from the contract (ix-contracts/src/table.ts) without reading the product code.
// A simulated table at 60 Hz with 1 mm of seeded noise; every step also checks the contract's invariants.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import type { Point, PuckId, PuckPose, PuckShape, TableEvent, TableSettings, TouchFrame } from '@artlux/ix-contracts';
import { checkShapes, startTable, stepTable } from '../src/index.ts';

const HZ = 1000 / 60;
// Two of the printed pucks (3 and 9): their triangles go round the two different ways.
const ONE: PuckShape = { puck: 1, feet: [{ x: -28.46, y: -5.56 }, { x: 24.54, y: -5.56 }, { x: 11.84, y: 20.52 }], tolerance: 2 };
const TWO: PuckShape = { puck: 2, feet: [{ x: -28.62, y: 4.69 }, { x: 25.38, y: 4.69 }, { x: 6.38, y: -18.52 }], tolerance: 2 };
const SET: TableSettings = { pucks: [ONE, TWO], keepMs: 500, maxFingers: 4 };
const SHAPE = { 1: ONE, 2: TWO } as const;

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The three feet: the middle of the disc at `at`, its front turned `deg` clockwise from the top. */
function feet(shape: PuckShape, at: Point, deg: number, mirrored = false): Point[] {
  const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
  return shape.feet.map(f => { const x = mirrored ? -f.x : f.x; return { x: at.x + x * c - f.y * s, y: at.y + x * s + f.y * c }; });
}

function freeze<T>(v: T): T {
  if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); }
  return v;
}

type Logged = TableEvent & { t: number };

/** Holds the state and checks, on every frame, what must always be true. */
class Table {
  settings: TableSettings;
  state: ReturnType<typeof startTable>;
  t = 0;
  log: Logged[] = [];
  pucks: PuckPose[] = [];
  open = new Set<number>();
  placed = new Set<PuckId>();
  constructor(settings: TableSettings = SET) { this.settings = freeze(structuredClone(settings)); this.state = startTable(this.settings); }

  step(points: TouchFrame['points'], dt = HZ) {
    this.t += dt;
    const frame = freeze({ t: this.t, points: points.map(p => ({ ...p })) });
    const r = stepTable(this.settings, freeze(this.state), frame); // frozen: a mutation throws
    this.state = r.state; this.pucks = r.pucks;
    for (const e of r.events) {
      this.log.push({ ...e, t: this.t });
      if (e.kind === 'finger') {
        assert.ok(Number.isFinite(e.at.x) && Number.isFinite(e.at.y), `finger ${e.id} at a non-number`);
        if (e.phase === 'down') { assert.ok(!this.open.has(e.id), `two downs for ${e.id} at ${this.t}`); this.open.add(e.id); }
        else { assert.ok(this.open.has(e.id), `${e.phase} without down for ${e.id} at ${this.t}`); if (e.phase !== 'move') this.open.delete(e.id); }
      } else if (e.kind === 'placed') { assert.ok(!this.placed.has(e.puck), `puck ${e.puck} placed twice`); this.placed.add(e.puck); }
      else { assert.ok(this.placed.delete(e.puck), `puck ${e.puck} lifted but not placed`); }
    }
    assert.ok(this.open.size <= this.settings.maxFingers, `${this.open.size} fingers open`);
    assert.deepEqual(r.pucks.map(p => p.puck).sort(), [...this.placed].sort(), `pucks and events disagree at ${this.t}`);
    for (const p of r.pucks) assert.ok([p.at.x, p.at.y, p.turned].every(Number.isFinite) && p.angle >= 0 && p.angle < 360, `bad pose ${JSON.stringify(p)}`);
    return r;
  }
  of(kind: TableEvent['kind']) { return this.log.filter(e => e.kind === kind); }
  fingers(id?: number) { return this.log.filter((e): e is Logged & { kind: 'finger' } => e.kind === 'finger' && (id === undefined || e.id === id)); }
  phases(id: number) { return this.fingers(id).map(e => e.phase).filter(p => p !== 'move'); }
  puck(n: PuckId) { return this.pucks.find(p => p.puck === n); }
}

interface Disc { kind: PuckId; at: Point; deg: number; ids: (number | null)[] }

/** What lies on the table. Change it, then `run`. */
class World {
  table: Table;
  rnd: () => number;
  noise: number;
  fingers = new Map<number, Point>();
  discs: Disc[] = [];
  next = 1;
  constructor(seed = 1, settings: TableSettings = SET, noise = 1) { this.table = new Table(settings); this.rnd = seeded(seed); this.noise = noise; }
  put(kind: PuckId, at: Point, deg = 0): Disc { const d = { kind, at, deg, ids: [this.next++, this.next++, this.next++] }; this.discs.push(d); return d; }
  touch(at: Point) { const id = this.next++; this.fingers.set(id, at); return id; }
  points() {
    const out: TouchFrame['points'] = [];
    const n = () => (this.rnd() * 2 - 1) * this.noise;
    for (const [id, p] of this.fingers) out.push({ id, x: p.x + n(), y: p.y + n() });
    for (const d of this.discs) feet(SHAPE[d.kind as 1 | 2], d.at, d.deg).forEach((p, i) => { const id = d.ids[i]; if (id != null) out.push({ id, x: p.x + n(), y: p.y + n() }); });
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!]; }
    return out;
  }
  run(ms: number, each?: (k: number) => void) {
    const n = Math.max(1, Math.round(ms / HZ));
    for (let i = 1; i <= n; i++) { each?.(i / n); this.table.step(this.points()); }
  }
}

const near = (a: Point, b: Point, mm: number, what = '') => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) <= mm, `${what} ${JSON.stringify(a)} is not within ${mm} mm of ${JSON.stringify(b)}`);
const degNear = (a: number, b: number, tol = 5) => { const d = ((a - b) % 360 + 540) % 360 - 180; assert.ok(Math.abs(d) <= tol, `angle ${a}, expected ${b}`); };

test('checkShapes accepts good shapes and names bad ones', () => {
  assert.deepEqual(checkShapes([ONE, TWO]), []);
  const of = (...p: [number, number][]) => p.map(([x, y]) => ({ x, y })) as PuckShape['feet'];
  const bad: [string, PuckShape[]][] = [
    ['feet in a line', [{ ...ONE, feet: of([-30, 0], [30, 0], [5, 1]) }]],
    ['same shape twice', [ONE, { ...ONE, puck: 2 }]],
    ['same shape, turned, its feet in another order', [ONE, { puck: 2, tolerance: 2, feet: feet({ ...ONE, feet: [ONE.feet[1], ONE.feet[2], ONE.feet[0]] }, { x: 3, y: 4 }, 70) as PuckShape['feet'] }]],
    ['shapes within tolerance of each other', [ONE, { ...ONE, puck: 2, feet: [{ x: -30, y: -5 }, ONE.feet[1], ONE.feet[2]] }]],
    ['same puck twice', [ONE, { ...TWO, puck: 1 }]],
    ['equilateral: no angle', [{ ...ONE, feet: of([-30, 0], [30, 0], [0, 52]) }]],
    ['NaN foot', [{ ...ONE, feet: of([-30, NaN], [30, 0], [5, 30]) }]],
    ['negative tolerance', [{ ...ONE, tolerance: -1 }]],
  ];
  const passed = bad.filter(([, s]) => checkShapes(freeze(s)).length === 0).map(([n]) => n);
  assert.deepEqual(passed, [], 'shapes accepted that cannot work');
});

test('place, slide, turn three times each way, lift', () => {
  for (const kind of [1, 2] as const) for (const start of [0, 137, 359.5]) {
    const w = new World(10 + kind + Math.floor(start));
    const d = w.put(kind, { x: 200, y: 200 }, start);
    w.run(300);
    assert.deepEqual(w.table.of('placed').map(e => e.kind === 'placed' && e.puck), [kind]);
    assert.equal(w.table.fingers().length, 0, 'feet together are never fingers');
    let p = w.table.puck(kind)!;
    near(p.at, d.at, 3, 'placed'); degNear(p.angle, start); assert.equal(p.state, 'here'); assert.ok(Math.abs(p.turned) < 5);
    w.run(1000, k => { d.at = { x: 200 + 400 * k, y: 200 + 150 * k }; });
    w.run(100);
    near(w.table.puck(kind)!.at, d.at, 3, 'slid');
    w.run(3000, k => { d.deg = start + 1080 * k; });
    w.run(100);
    p = w.table.puck(kind)!;
    assert.ok(Math.abs(p.turned - 1080) < 8, `turned ${p.turned}`); degNear(p.angle, start); near(p.at, d.at, 3, 'turned');
    w.run(4000, k => { d.deg = start + 1080 - 1800 * k; });
    w.run(100);
    assert.ok(Math.abs(w.table.puck(kind)!.turned + 720) < 8, `turned back ${w.table.puck(kind)!.turned}`);
    w.discs = [];
    const lifted = w.table.t;
    w.run(100);
    assert.equal(w.table.puck(kind)!.state, 'lost');
    w.run(800);
    assert.equal(w.table.pucks.length, 0);
    const at = w.table.of('lifted')[0]!.t - lifted;
    assert.ok(at >= 480 && at <= 650, `lifted after ${at} ms`);
    assert.equal(w.table.of('placed').length, 1);
    assert.equal(w.table.fingers().length, 0);
  }
});

test('a mirrored print is not a puck: its points are fingers', () => {
  for (const shape of [ONE, TWO]) {
    const w = new World(3);
    for (const p of feet(shape, { x: 300, y: 300 }, 25, true)) w.touch(p);
    w.run(500);
    assert.equal(w.table.of('placed').length, 0);
    assert.equal(w.table.open.size, 3);
  }
});

test('a shape outside the tolerance is not a puck; just inside it is', () => {
  const at = { x: 300, y: 300 };
  for (const [grow, placed] of [[2, 1], [10, 0]] as const) {
    const w = new World(4, SET, 0);
    for (const p of feet({ ...ONE, feet: ONE.feet.map(p => ({ x: p.x * (1 + grow / 50), y: p.y * (1 + grow / 50) })) as PuckShape['feet'] }, at, 0)) w.touch(p);
    w.run(300);
    assert.equal(w.table.of('placed').length, placed, `grown by ${grow} mm`);
  }
});

test('a finger: down after about 60 ms, moves, up', () => {
  const w = new World(5);
  const landed = w.table.t + HZ;
  const id = w.touch({ x: 100, y: 100 });
  w.run(500, k => w.fingers.set(id, { x: 100 + 200 * k, y: 100 }));
  const down = w.table.fingers(id)[0]!;
  assert.equal(down.phase, 'down');
  assert.ok(down.t - landed >= 40 && down.t - landed <= 90, `down after ${down.t - landed} ms`);
  const moves = w.table.fingers(id).filter(e => e.phase === 'move');
  assert.ok(moves.length > 10, `${moves.length} moves`);
  near(moves.at(-1)!.at, { x: 300, y: 100 }, 5);
  w.fingers.clear(); w.run(100);
  assert.deepEqual(w.table.phases(id), ['down', 'up']);
  near(w.table.fingers(id).at(-1)!.at, { x: 300, y: 100 }, 5);
});

test('a tap shorter than the wait is still down then up', () => {
  for (const frames of [1, 2, 3]) {
    const w = new World(6);
    const id = w.touch({ x: 100, y: 100 });
    w.run(frames * HZ);
    w.fingers.clear(); w.run(200);
    assert.deepEqual(w.table.phases(id), ['down', 'up'], `${frames} frames`);
    near(w.table.fingers(id)[0]!.at, { x: 100, y: 100 }, 2);
  }
});

test('feet landing 80 ms apart: early fingers are cancelled, never up', () => {
  for (let seed = 1; seed <= 12; seed++) for (const kind of [1, 2] as const) {
    const w = new World(seed);
    const d = w.put(kind, { x: 300, y: 250 }, seed * 31);
    const all = [...d.ids] as number[];
    const order = [seed % 3, (seed + 1) % 3, (seed + 2) % 3];
    d.ids = [null, null, null];
    for (const i of order) { d.ids[i] = all[i]!; w.run(80); }
    w.run(300);
    assert.equal(w.table.of('placed').length, 1);
    for (const id of all) assert.ok(['', 'down,cancel'].includes(w.table.phases(id).join()), `foot ${id}: ${w.table.phases(id)}`);
    assert.equal(w.table.fingers(all[order[0]!]).at(-1)?.phase, 'cancel');
    near(w.table.puck(kind)!.at, d.at, 3); degNear(w.table.puck(kind)!.angle, seed * 31);
  }
});

test('two pucks, four fingers, and a finger tapping beside a puck', () => {
  const w = new World(7);
  const a = w.put(1, { x: 200, y: 200 }, 10), b = w.put(2, { x: 600, y: 300 }, 200);
  const ids = [0, 1, 2, 3].map(i => w.touch({ x: 150 + 250 * i, y: 600 }));
  w.run(400);
  assert.equal(w.table.pucks.length, 2);
  assert.equal(w.table.open.size, 4);
  w.run(2000, k => {
    a.at = { x: 200 + 100 * k, y: 200 + 100 * k }; a.deg = 10 + 360 * k; b.at = { x: 600 - 100 * k, y: 300 }; b.deg = 200 - 360 * k;
    ids.forEach((id, i) => w.fingers.set(id, { x: 150 + 250 * i + 60 * k, y: 600 }));
  });
  w.run(100);
  near(w.table.puck(1)!.at, a.at, 3); near(w.table.puck(2)!.at, b.at, 3);
  assert.ok(Math.abs(w.table.puck(1)!.turned - 360) < 8 && Math.abs(w.table.puck(2)!.turned + 360) < 8);
  ids.forEach(id => assert.deepEqual(w.table.phases(id), ['down']));
  w.fingers.clear(); w.run(100);
  ids.forEach(id => assert.deepEqual(w.table.phases(id), ['down', 'up']));
  for (const [dx, dy] of [[65, 0], [0, -65], [-50, 45]] as const) {
    const tap = w.touch({ x: a.at.x + dx, y: a.at.y + dy });
    w.run(150); w.fingers.delete(tap); w.run(100);
    assert.deepEqual(w.table.phases(tap), ['down', 'up'], `tap ${dx},${dy}`);
    near(w.table.puck(1)!.at, a.at, 3); assert.equal(w.table.puck(1)!.state, 'here');
  }
  assert.equal(w.table.of('placed').length, 2); assert.equal(w.table.of('lifted').length, 0);
});

test('a puck goes on with a foot missing, and the foot coming back is not a finger', () => {
  for (let i = 0; i < 3; i++) {
    const w = new World(20 + i);
    const d = w.put(1, { x: 300, y: 300 }, 40);
    w.run(300);
    d.ids[i] = null;
    w.run(1000, k => { d.at = { x: 300 + 200 * k, y: 300 }; d.deg = 40 + 180 * k; });
    w.run(100);
    let p = w.table.puck(1)!;
    assert.equal(p.state, 'here'); near(p.at, d.at, 5, 'two feet'); degNear(p.angle, 220, 6);
    d.ids[i] = w.next++;
    w.run(400);
    p = w.table.puck(1)!;
    near(p.at, d.at, 3); assert.ok(Math.abs(p.turned - 180) < 8, `turned ${p.turned}`);
    assert.equal(w.table.fingers().length, 0);
    assert.equal(w.table.log.length, 1);
  }
});

test('a foot that flickers with a new id every time stays a foot', () => {
  const w = new World(30);
  const d = w.put(2, { x: 300, y: 300 }, 0);
  w.run(200);
  for (let n = 0; n < 30; n++) { const i = n % 3; d.ids[i] = null; w.run(HZ * (1 + (n % 4))); d.ids[i] = w.next++; w.run(HZ * 3); }
  w.run(200);
  assert.equal(w.table.log.length, 1, JSON.stringify(w.table.log.slice(0, 5)));
  near(w.table.puck(2)!.at, d.at, 3);
});

test('lifting foot by foot never makes a finger, even if one foot stays long', () => {
  for (const [first, second, last] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]] as const) for (const gap of [30, 80, 700]) {
    const w = new World(31);
    const d = w.put(1, { x: 300, y: 300 }, 75);
    w.run(300);
    d.ids[first] = null; w.run(gap);
    d.ids[second] = null; w.run(gap);
    d.ids[last] = null; w.run(900);
    assert.equal(w.table.fingers().length, 0, `gap ${gap}`);
    assert.equal(w.table.of('lifted').length, 1);
  }
});

// table.ts, keepMs: fewer than two feet is `lost` with the last pose, but one foot still in its place is never lifted.
test('a puck with one foot left is lost, keeps its pose and is not lifted', () => {
  const w = new World(31);
  const d = w.put(1, { x: 300, y: 300 }, 75);
  w.run(300);
  const at = w.table.puck(1)!.at;
  d.ids[0] = null; d.ids[1] = null; w.run(SET.keepMs * 4);
  assert.equal(w.table.puck(1)!.state, 'lost');
  near(w.table.puck(1)!.at, at, 3);
  assert.equal(w.table.of('lifted').length, 0);
  assert.equal(w.table.fingers().length, 0);
});

test('back within keepMs near its place: no event', () => {
  for (const away of [HZ, 100, 250, 420]) {
    const w = new World(32);
    const d = w.put(1, { x: 300, y: 300 }, 75);
    w.run(300);
    w.discs = []; w.run(away);
    d.ids = [w.next++, w.next++, w.next++]; d.at = { x: 303, y: 298 }; w.discs = [d]; w.run(900);
    assert.equal(w.table.log.length, 1, `${away} ms: ${JSON.stringify(w.table.log)}`);
    assert.equal(w.table.puck(1)!.state, 'here');
  }
});

test('back within keepMs foot by foot: no event but cancelled or no fingers', () => {
  const w = new World(33);
  const d = w.put(1, { x: 300, y: 300 }, 0);
  w.run(300);
  w.discs = []; w.run(100);
  d.ids = [w.next++, null, null]; w.discs = [d]; w.run(80);
  d.ids[1] = w.next++; w.run(80);
  d.ids[2] = w.next++; w.run(600);
  assert.equal(w.table.of('placed').length, 1); assert.equal(w.table.of('lifted').length, 0);
  assert.ok(w.table.fingers().every(e => e.phase !== 'up'), 'a foot tapped');
  assert.equal(w.table.open.size, 0);
});

test('lifted and placed again later: a fresh puck, turned starts at 0', () => {
  const w = new World(34);
  const d = w.put(1, { x: 300, y: 300 }, 0);
  w.run(300); w.run(1000, k => { d.deg = 450 * k; });
  w.discs = []; w.run(1500);
  w.put(1, { x: 500, y: 500 }, 90); w.run(300);
  assert.equal(w.table.of('placed').length, 2);
  assert.ok(Math.abs(w.table.puck(1)!.turned) < 5); degNear(w.table.puck(1)!.angle, 90);
});

test('fingers over maxFingers are ignored until lifted', () => {
  const w = new World(35, { ...SET, maxFingers: 2 });
  const a = w.touch({ x: 100, y: 100 }), b = w.touch({ x: 400, y: 100 });
  w.run(200);
  const c = w.touch({ x: 700, y: 100 });
  w.run(200);
  w.fingers.delete(a); w.run(500);
  assert.deepEqual(w.table.fingers(c), []);
  w.fingers.delete(c); w.run(100);
  assert.deepEqual(w.table.fingers(c), []);
  const e = w.touch({ x: 700, y: 100 }); w.run(200);
  assert.deepEqual(w.table.phases(e), ['down']);
  assert.deepEqual(w.table.phases(b), ['down']);
});

test('the limit holds when many land in one frame, and pucks do not count', () => {
  const w = new World(36);
  w.put(1, { x: 200, y: 300 }); w.put(2, { x: 600, y: 300 });
  w.run(300);
  const ids = [0, 1, 2, 3, 4, 5].map(i => w.touch({ x: 100 + 150 * i, y: 700 }));
  w.run(300);
  assert.equal(w.table.open.size, 4);
  w.fingers.clear(); w.run(200);
  assert.equal(w.table.open.size, 0);
  assert.equal(ids.filter(id => w.table.fingers(id).length).length, 4);
});

/** A rough afternoon: everything comes and goes at random, ids are reused, sometimes feet alone. */
function* rough(seed: number, frames: number): Generator<{ points: TouchFrame['points']; dt: number }> {
  const w = new World(seed), r = w.rnd;
  const spot = () => ({ x: 100 + r() * 800, y: 100 + r() * 500 });
  const freeId = () => { const used = new Set([...w.fingers.keys(), ...w.discs.flatMap(d => d.ids)]); let i = 1; while (used.has(i)) i++; return i; };
  for (let f = 0; f < frames; f++) {
    const roll = r();
    if (roll < 0.04 && w.fingers.size < 7) w.fingers.set(freeId(), spot());
    else if (roll < 0.08 && w.fingers.size) w.fingers.delete([...w.fingers.keys()][Math.floor(r() * w.fingers.size)]!);
    else if (roll < 0.10) { const kind = (r() < 0.5 ? 1 : 2) as PuckId; if (!w.discs.some(d => d.kind === kind)) { const d: Disc = { kind, at: spot(), deg: r() * 360, ids: [null, null, null] }; w.discs.push(d); } }
    else if (roll < 0.11) w.discs.splice(Math.floor(r() * w.discs.length), 1);
    for (const d of w.discs) {
      for (let i = 0; i < 3; i++) if (r() < (d.ids[i] == null ? 0.2 : 0.015)) d.ids[i] = d.ids[i] == null ? freeId() : null;
      d.at = { x: d.at.x + (r() - 0.5) * 8, y: d.at.y + (r() - 0.5) * 8 }; d.deg += (r() - 0.5) * 10;
    }
    for (const [id, p] of w.fingers) w.fingers.set(id, { x: p.x + (r() - 0.5) * 10, y: p.y + (r() - 0.5) * 10 });
    yield { points: w.points(), dt: r() < 0.005 ? 3000 : HZ };
  }
}

const settle = (t: Table) => { for (let i = 0; i < 90; i++) t.step([]); };

test('random runs keep the invariants and everything closes', () => {
  let placed = 0, downs = 0;
  for (let seed = 100; seed < 160; seed++) {
    const t = new Table();
    try { for (const f of rough(seed, 500)) t.step(f.points, f.dt); settle(t); }
    catch (e) { throw new Error(`seed ${seed}: ${(e as Error).message}`); }
    assert.equal(t.open.size, 0, `seed ${seed}: fingers left open ${[...t.open]}`);
    assert.equal(t.pucks.length, 0, `seed ${seed}: puck left`);
    placed += t.of('placed').length; downs += t.fingers().filter(e => e.phase === 'down').length;
  }
  assert.ok(placed > 50 && downs > 200, `the runs were too quiet: ${placed} ${downs}`);
});

test('point order, a JSON round trip and a second run change nothing', () => {
  for (let seed = 200; seed < 220; seed++) {
    const base = new Table(), shuffled = new Table(), saved = new Table(), r = seeded(seed * 7);
    let n = 0;
    for (const f of rough(seed, 400)) {
      const a = base.step(f.points, f.dt);
      const b = shuffled.step([...f.points].reverse().sort(() => r() - 0.5), f.dt);
      if (n % 7 === 0) { const json = JSON.parse(JSON.stringify(saved.state)); assert.deepStrictEqual(json, saved.state, `seed ${seed} frame ${n}: state is not plain JSON`); saved.state = json; }
      const c = saved.step(f.points, f.dt);
      assert.ok(isDeepStrictEqual(a, b), `seed ${seed} frame ${n}: order changed the result ${JSON.stringify([a.events, b.events])}`);
      assert.ok(isDeepStrictEqual(a, c), `seed ${seed} frame ${n}: round trip changed the result ${JSON.stringify([a.events, c.events])}`);
      n++;
    }
  }
});

test('startTable is a fresh plain state each time', () => {
  const a = startTable(SET);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), a);
  assert.deepStrictEqual(startTable(SET), a);
});

test('garbage never throws', () => {
  const r = seeded(999);
  const nums = [NaN, Infinity, -Infinity, -1e12, 1e12, 0, 100, 100.5, 140];
  const pick = () => nums[Math.floor(r() * nums.length)]!;
  for (let run = 0; run < 30; run++) {
    let state = startTable(SET), t = 0;
    const open = new Set<number>();
    for (let i = 0; i < 300; i++) {
      t += r() < 0.02 ? 1e7 : r() < 0.02 ? 0 : HZ;
      const points = Array.from({ length: r() < 0.2 ? 0 : Math.floor(r() * 14) }, () => ({ id: Math.floor(r() * 6), x: pick(), y: pick() }));
      const res = stepTable(SET, state, freeze({ t, points }));
      state = res.state;
      for (const e of res.events) if (e.kind === 'finger') {
        if (e.phase === 'down') { assert.ok(!open.has(e.id), `run ${run}: two downs`); open.add(e.id); }
        else { assert.ok(open.has(e.id), `run ${run}: ${e.phase} without down`); if (e.phase !== 'move') open.delete(e.id); }
        assert.ok(Number.isFinite(e.at.x) && Number.isFinite(e.at.y), `run ${run}: non-number position given out`);
      }
      assert.ok(res.pucks.every(p => [p.at.x, p.at.y, p.angle, p.turned].every(Number.isFinite)), `run ${run}: bad pose`);
    }
    for (let i = 0; i < 90; i++) { t += HZ; const res = stepTable(SET, state, { t, points: [] }); state = res.state; for (const e of res.events) if (e.kind === 'finger' && e.phase !== 'move') open.delete(e.id); }
    assert.equal(open.size, 0, `run ${run}: left open`);
  }
});

test('a long gap between frames does not strand anything', () => {
  const w = new World(40);
  w.put(1, { x: 300, y: 300 }); const id = w.touch({ x: 600, y: 600 });
  w.run(300);
  w.table.step(w.points(), 60_000);
  w.run(100);
  assert.equal(w.table.pucks.length, 1); assert.deepEqual(w.table.phases(id), ['down']);
  w.table.step([], 60_000);
  for (let i = 0; i < 90; i++) w.table.step([]);
  assert.equal(w.table.open.size, 0); assert.equal(w.table.pucks.length, 0);
});

test('a lost puck seen again by only two feet at its place goes on without an event', () => {
  const w = new World(41);
  const d = w.put(1, { x: 300, y: 300 }, 75);
  w.run(300);
  w.discs = []; w.run(100);
  d.ids = [w.next++, w.next++, null]; w.discs = [d]; w.run(900);
  assert.equal(w.table.log.length, 1, JSON.stringify(w.table.log));
  assert.equal(w.table.puck(1)!.state, 'here');
  near(w.table.puck(1)!.at, d.at, 5); degNear(w.table.puck(1)!.angle, 75, 6);
});

test('a foot id reused far away between two frames does not drag the puck', () => {
  for (let i = 0; i < 3; i++) {
    const w = new World(42 + i);
    const d = w.put(1, { x: 300, y: 300 }, 30);
    w.run(300);
    const reused = d.ids[i]!;
    d.ids[i] = null; w.fingers.set(reused, { x: 800, y: 600 });
    w.run(500, () => { near(w.table.puck(1)!.at, d.at, 5, 'dragged'); degNear(w.table.puck(1)!.angle, 30, 6); });
  }
});

// Not said by the contract, but a hand must not become a puck: a finger resting for long plus two new ones.
test('an old resting finger and two new ones are not a new puck', () => {
  const w = new World(45);
  const [a, b, c] = feet(ONE, { x: 300, y: 300 }, 0) as [Point, Point, Point];
  w.touch(a); w.run(3000);
  w.touch(b); w.touch(c); w.run(500);
  assert.equal(w.table.of('placed').length, 0);
  assert.equal(w.table.open.size, 3);
});

test('point order changes nothing, also with far too many points or repeated ids', () => {
  const tri = feet(ONE, { x: 500, y: 500 }, 0);
  const many = Array.from({ length: 27 }, (_, i) => ({ id: i + 1, x: (i % 9) * 200, y: Math.floor(i / 9) * 1500 }));
  const cases = [[...many, ...tri.map((p, i) => ({ id: 100 + i, ...p }))], [...tri.map((p, i) => ({ id: i + 1, ...p })), { id: 1, x: 900, y: 900 }]];
  for (const points of cases) {
    const run = (pts: TouchFrame['points']) => { const t = new Table(); return Array.from({ length: 12 }, () => t.step(pts)); };
    assert.deepStrictEqual(run([...points].reverse()), run(points));
  }
});
