// The rule for three fingers against a puck (scene-contract §6), a test for each of its lines. The hands and the feet are made here, without the code under test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Point, PuckShape, TableEvent, TableSettings, TouchFrame } from '@artlux/ix-contracts';
import { BEGUN_MM, DECIDE_MS, glassWords, PRINTED_PUCKS, SETTLED_MS, startTable, stepTable, tableSettings, TOGETHER_MS } from '../src/index.ts';

type P = TouchFrame['points'][number];
const HZ = 1000 / 60, MM = 1;
function random(seed: number) { return () => { seed = seed + 0x6d2b79f5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }; }
const turn = (p: Point, r: number): Point => ({ x: p.x * Math.cos(r) - p.y * Math.sin(r), y: p.x * Math.sin(r) + p.y * Math.cos(r) });
const feet = (s: PuckShape, x: number, y: number, deg = 0, id = 100): P[] => s.feet.map((f, i) => { const o = turn(f, deg * Math.PI / 180); return { id: id + i, x: x + o.x, y: y + o.y }; });
const set = tableSettings(1, 2), one = set.pucks[0]!, two = set.pucks[1]!;
/** Three finger tips: side by side, or two and a thumb. */
function hand(u: (a: number, b: number) => number): Point[] {
  const a = u(18, 45), b = u(18, 45), mid = u(0, 18), r = u(0, 6.2832), m = u(0, 1) < 0.5 ? -1 : 1;
  return (u(0, 1) < 0.35 ? [{ x: 0, y: 0 }, { x: u(18, 40), y: 9 - mid }, { x: u(-55, 0), y: u(35, 90) }] : [{ x: -a, y: 0 }, { x: 0, y: -mid }, { x: b, y: u(-14, 10) }]).map(p => turn({ x: m * p.x, y: p.y }, r));
}
function table(s: TableSettings = set) {
  let state = startTable(s), t = 0; const log: (TableEvent & { t: number })[] = [];
  const send = (points: P[], dt = HZ) => { t += dt; const r = stepTable(s, state, { t, points }); state = r.state; log.push(...r.events.map(e => ({ ...e, t }))); return r; };
  send([]);
  return { log, send, rest(points: P[], ms: number) { let r = send(points); for (let a = HZ; a < ms; a += HZ) r = send(points); return r; }, said: () => log.filter(e => e.kind !== 'finger' || e.phase !== 'move').map(e => e.kind === 'finger' ? `${e.phase} ${e.id}` : `${e.kind} ${e.puck}`), get t() { return t; } };
}
const by = (ps: P[], x: number, y = 0) => ps.map(p => ({ ...p, x: p.x + x, y: p.y + y }));

test('1. what stands under a puck is no finger, until the puck is lifted', () => {
  const k = table(); k.rest(feet(one, 500, 300), 300);
  for (let x = 0; x < 300; x += 6) k.send(feet(one, 500 + x, 300, x));
  assert.deepEqual(k.said(), ['placed 1']);
});

test('2. a puck: landed together, the triangle of a puck that is not there yet, and still so after the wait', () => {
  const k = table(); k.rest(feet(one, 500, 300), 115); assert.deepEqual(k.said(), [], 'undecided: nobody is told'); k.rest(feet(one, 500, 300), 40); assert.deepEqual(k.said(), ['placed 1']);
  // The same triangle beside it is a hand: this puck is here already.
  k.rest([...feet(one, 500, 300), ...feet(one, 900, 300, 40, 200)], 300); assert.deepEqual(k.said(), ['placed 1', 'down 200', 'down 201', 'down 202']);
  // Not together: only after lying still, as a slow foot does.
  const s = table(), f = feet(one, 500, 300); s.rest(f.slice(0, 2), TOGETHER_MS + 50); s.rest(f, SETTLED_MS - 100); assert.equal(s.said().includes('placed 1'), false); s.rest(f, 400); assert.equal(s.said().includes('placed 1'), true);
});

test('3. no fit: fingers, told as if nothing had been in doubt: where and when they landed', () => {
  const k = table(), f = feet(one, 500, 300), at = k.t + HZ;
  k.rest(f, 80); const open = f.map((p, i) => ({ ...p, x: p.x + [-14, 14, 0][i]! })); k.rest(open, 300);
  const downs = k.log.filter(e => e.kind === 'finger' && e.phase === 'down') as (TableEvent & { kind: 'finger'; t: number })[];
  assert.deepEqual(downs.map(e => [e.at.x, e.at.y, e.since]), f.map(p => [p.x, p.y, at]));
  for (const e of downs) assert.ok(e.t - at <= DECIDE_MS + HZ, `${e.t - at}`);
});

test('undecided ends, always: hands that tremble just at the edge of the shape of a puck', () => {
  for (const hz of [60, 120]) for (let seed = 1; seed <= 400; seed++) {
    const r = random(seed), u = (a: number, b: number) => a + (b - a) * r(), k = table(), f = feet(one, 500, 300, u(0, 360)).map((p, i) => ({ ...p, x: p.x + [-1, 1, 0][i]! * u(2, 4) })), land = f.map(() => u(0, 60)), t0 = k.t;
    while (k.t - t0 < 700) k.send(f.filter((_, i) => k.t - t0 >= land[i]!).map(p => ({ ...p, x: p.x + u(-MM, MM), y: p.y + u(-MM, MM) })), 1000 / hz);
    const placed = k.said().includes('placed 1');
    for (const p of f) { const e = k.log.find(e => e.kind === 'finger' && e.phase === 'down' && e.id === p.id); assert.ok(e || placed, `${p.id} was never told, seed ${seed}`); if (e) assert.ok(e.t - t0 - 60 <= DECIDE_MS + 2 * HZ, `${e.t - t0} ms, seed ${seed}`); }
  }
});

test('4. who has begun keeps it: fingers that have gone their way never become a puck, however exact and still they then lie', () => {
  for (const s of [one, two]) for (let deg = 0; deg < 360; deg += 40) {
    const k = table(), f = feet(s, 500, 300, deg), wide = f.map((p, i) => ({ ...p, x: p.x + [-20, 20, 0][i]!, y: p.y + [0, 0, 20][i]! }));
    k.rest(wide, 200); for (let n = 0; n <= 10; n++) k.send(wide.map((p, i) => ({ ...p, x: p.x + (f[i]!.x - p.x) * n / 10, y: p.y + (f[i]!.y - p.y) * n / 10 })));
    k.rest(f, 4000); assert.equal(k.said().some(x => x.startsWith('placed')), false, `${deg}`);
    k.rest([], 200); k.rest(feet(s, 500, 300, deg, 300), 300); assert.equal(k.said().at(-1), `placed ${s.puck}`, 'decided anew after they lifted');
  }
});

test('5. a puck whose feet move apart was a hand: taken back, and those fingers do nothing until they lift', () => {
  const k = table(), f = feet(one, 500, 300); k.rest(f, 250);
  for (let n = 1; n < 60; n++) k.send(f.map((p, i) => ({ ...p, x: p.x + [-1, 1, 0][i]! * n * 0.6 + n * 4 })));
  k.rest([], 200); assert.deepEqual(k.said(), ['placed 1', 'lifted 1']);
  k.rest([{ id: 100, x: 500, y: 300 }], 100); assert.deepEqual(k.said().slice(2), ['down 100']);
});

test('a real puck beside a hand of three that pulls: each keeps its own, at every distance and with swapped and lost ids', () => {
  let near = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const r = random(seed), u = (a: number, b: number) => a + (b - a) * r(), k = table(), f = feet(one, 500, 300, u(0, 360)), far = u(110, 400), way = u(0, 6.28), h = hand(u).map((p, i): P => ({ id: i + 1, x: 500 + far * Math.cos(way) + p.x, y: 300 + far * Math.sin(way) + p.y })), noise = (ps: P[]) => ps.map(p => ({ ...p, x: p.x + u(-MM, MM), y: p.y + u(-MM, MM) }));
    for (let n = 0; n < 20; n++) k.send(noise(f));
    if (far < 150) near++;
    for (let n = 0; n < 60; n++) { const lost = n === 30 ? 1 : 0, g = noise(f); if (n > 40) [g[0]!.id, g[1]!.id] = [g[1]!.id, g[0]!.id]; k.send([...g.slice(lost), ...noise(by(h, Math.cos(way) * 3 * n, Math.sin(way) * 3 * n))]); }
    assert.deepEqual(k.said().filter(s => s.includes('ed ') || s.includes('cancel')), ['placed 1'], `seed ${seed}`);
    assert.deepEqual(k.said().filter(s => s.startsWith('down')).sort(), ['down 1', 'down 2', 'down 3'], `seed ${seed}`);
  }
  assert.ok(near > 20);
});

test('hands of three in many places, shapes and speeds: hardly ever a puck, never once they pull', t => {
  let pulls = 0, rests = 0; const N = 1500;
  for (const pull of [false, true]) for (let seed = 1; seed <= N; seed++) {
    const r = random(seed + (pull ? 1e6 : 0)), u = (a: number, b: number) => a + (b - a) * r(), k = table(), x = u(100, 1500), y = u(100, 800), h = hand(u), land = h.map(() => u(0, 70)), way = u(0, 6.28), v = u(0.1, 0.8), start = u(60, 200), own = h.map(() => ({ x: u(-0.08, 0.08), y: u(-0.08, 0.08) })), t0 = k.t;
    while (k.t - t0 < 800) { const t = k.t - t0, d = pull ? v * Math.max(0, t - start) : 0; k.send(h.flatMap((p, i) => t < land[i]! ? [] : [{ id: i + 1, x: x + p.x + d * (Math.cos(way) + own[i]!.x) + u(-MM, MM), y: y + p.y + d * (Math.sin(way) + own[i]!.y) + u(-MM, MM) }]), seed % 2 ? HZ : HZ / 2); }
    if (k.said().some(s => s.startsWith('placed'))) pull ? pulls++ : rests++;
  }
  t.diagnostic(`of ${N}: at rest ${rests}, pulled ${pulls}`);
  assert.ok(rests <= N * 0.005, `${rests}`); assert.ok(pulls <= N * 0.002, `${pulls}`);
});

test('a single tap and a single finger are told as soon as ever', () => {
  const k = table(); k.rest([{ id: 1, x: 200, y: 200 }], 100); assert.ok((k.log[0] as { t: number }).t - 2 * HZ <= 60 + HZ); assert.equal('since' in k.log[0]!, false);
  assert.ok(BEGUN_MM > 2);
});

test('points run out: pucks keep theirs, a finger too many does not exist, also not later', () => {
  assert.equal(tableSettings(1, 2, 10).maxFingers, 4); assert.equal(tableSettings(1, 2, 40).maxFingers, 34); assert.equal(tableSettings(1, 2).maxFingers, 4);
  const k = table(), pucks = [...feet(one, 300, 300), ...feet(two, 900, 300, 0, 200)], f = [1, 2, 3, 4, 5].map(id => ({ id, x: 200 * id, y: 700 }));
  k.rest(pucks, 300); k.rest([...pucks, ...f], 200); k.rest([...pucks, ...f.slice(1)], 200); k.rest([...pucks, f[4]!], 200); k.rest(pucks, 200);
  assert.deepEqual(k.said().filter(s => s.endsWith(' 5')), []); assert.equal(k.said().filter(s => s.startsWith('up')).length, 4);
});

test('what the author is told about the glass', () => {
  assert.equal(glassWords(10), 'This glass sees 10 points. Two pucks use 6. 4 are left for fingers.');
  assert.equal(glassWords(6), 'This glass sees 6 points. Two pucks use 6. None is left for fingers.');
  assert.equal(glassWords(10, 1), 'This glass sees 10 points. One puck uses 3. 7 are left for fingers.');
  assert.equal(glassWords(5), 'This glass sees 5 points. Two pucks use 6. That is too few: use one puck.');
  assert.equal(glassWords(1, 1), 'This glass sees 1 point. One puck uses 3. That is too few: no puck can be seen.');
  assert.equal(glassWords(0), null); assert.equal(glassWords(undefined), null); assert.equal(PRINTED_PUCKS.length, 10);
});
