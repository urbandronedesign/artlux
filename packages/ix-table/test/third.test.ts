// A third puck to choose from: the table knows three, two play. Every table here sees at most ten points, as the real one does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PuckId, PuckShape, TableEvent, TableResult, TouchFrame } from '@artlux/ix-contracts';
import { BEST_THREE, checkShapes, PRINTED_PUCKS, startTable, stepTable, tableSettings, thirdPuck } from '../src/index.ts';
import type { TableState } from '../src/index.ts';

type P = TouchFrame['points'][number];
const HZ = 1000 / 60, SEES = 10;
function random(seed: number) { return () => { seed = seed + 0x6d2b79f5 | 0; let x = Math.imul(seed ^ seed >>> 15, 1 | seed); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }; }
const set = tableSettings(BEST_THREE[0], BEST_THREE[1], SEES, BEST_THREE[2]), [one, two, three] = set.pucks as [PuckShape, PuckShape, PuckShape];
const feet = (s: PuckShape, x: number, y: number, deg = 0, id = s.puck * 100): P[] => { const r = deg * Math.PI / 180; return s.feet.map((f, i) => ({ id: id + i, x: x + f.x * Math.cos(r) - f.y * Math.sin(r), y: y + f.x * Math.sin(r) + f.y * Math.cos(r) })); };
const A = feet(one, 300, 300), B = feet(two, 700, 300, 70), C = feet(three, 500, 600, 200), tip = (n: number): P => ({ id: 900 + n, x: 1000 + 80 * n, y: 700 });
/** `late`: an eleventh point is not seen. `early`: it is, and one that was there vanishes; back with a new number as soon as there is room. */
function table(how: 'late' | 'early' = 'late', seed = 1, s = set, state: TableState = startTable(s)) {
  let t = 0, seen: { of: number; id: number }[] = [], fresh = 5000, last!: TableResult<TableState>; const r = random(seed), log: (TableEvent & { t: number })[] = [];
  const send = (real: P[], noise = 0) => {
    t += HZ; seen = seen.filter(q => real.some(p => p.id === q.of));
    for (const p of real) if (!seen.some(q => q.of === p.id)) {
      if (seen.length >= SEES) { if (how === 'late' || r() > 0.1) continue; seen.splice(Math.floor(r() * seen.length), 1); }
      seen.push({ of: p.id, id: log.some(e => e.kind === 'finger' && e.id === p.id) || t > HZ * 3 && how === 'early' ? fresh++ : p.id });
    }
    const points = seen.map(q => { const p = real.find(p => p.id === q.of)!; return { id: q.id, x: p.x + noise * (r() - 0.5) * 2, y: p.y + noise * (r() - 0.5) * 2 }; });
    assert.ok(points.length <= SEES); last = stepTable(s, state, { t, points }); state = last.state; log.push(...last.events.map(e => ({ ...e, t }))); return last;
  };
  return { send, log, rest(real: P[], ms: number, noise = 0) { for (let a = 0; a < ms; a += HZ) send(real, noise); return last; }, get last() { return last; }, get t() { return t; },
    pucks: () => log.flatMap(e => (e.kind === 'finger' ? [] : [`${e.kind} ${e.puck}`])), fingers: () => log.flatMap(e => (e.kind === 'finger' && e.phase !== 'move' ? [`${e.phase} ${e.id}`] : [])), here: () => last.pucks.map(p => `${p.puck} ${p.state}`), waits: () => (last.waiting ?? []).map(p => p.puck) };
}

test('two pucks are what they were: same settings, and nothing about waiting', () => {
  assert.deepEqual(Object.keys(tableSettings(1, 2, 10)), ['pucks', 'keepMs', 'backMs', 'maxFingers']); assert.equal(tableSettings(1, 2, 10).pucks.length, 2);
  const k = table('late', 1, tableSettings(3, 8, 10)); k.rest([...A, ...B], 400); assert.deepEqual(k.pucks(), ['placed 1', 'placed 2']); assert.deepEqual(Object.keys(k.last), ['state', 'pucks', 'events']); assert.deepEqual(Object.keys(k.last.state), ['t', 'touches', 'taps', 'forming', 'pucks']);
});

test('each puck keeps who it is, in any order: the third one alone, or with one of the others', () => {
  for (const l of [[C], [C, A], [B, C], [A, C]]) { const k = table(); for (let n = 1; n <= l.length; n++) k.rest(l.slice(0, n).flat(), 400); assert.deepEqual(k.pucks(), l.map(f => `placed ${Math.floor(f[0]!.id / 100)}`)); assert.deepEqual(k.waits(), []); }
});

test('the third one waits: no placed, no finger, no tap; also when it is carried, turned, lost, or taken away again', () => {
  for (const order of [[A, B, C], [C, A, B], [B, C, A]]) {
    const k = table(), id = (f: P[]) => Math.floor(f[0]!.id / 100), [p, q, w] = order as [P[], P[], P[]]; k.rest(p, 400); k.rest([...p, ...q], 400); const was = k.last.pucks; k.rest([...p, ...q, ...w], 400);
    assert.deepEqual(k.waits(), [id(w)]); const shape = set.pucks[id(w) - 1]!;
    for (let n = 0; n < 60; n++) k.send([...p, ...q, ...feet(shape, w[0]!.x + n * 3, 800, n * 6)]);
    assert.equal(k.last.waiting![0]!.state, 'here'); k.rest([...p, ...q], 200); assert.equal(k.last.waiting![0]!.state, 'lost'); k.rest([...p, ...q], 1500); assert.deepEqual(k.waits(), []);
    assert.deepEqual(k.pucks(), [`placed ${id(p)}`, `placed ${id(q)}`]); assert.deepEqual(k.fingers(), []); assert.deepEqual(k.last.pucks.map(x => [x.at, x.angle]), was.map(x => [x.at, x.angle]));
  }
});

test('the waiting third one is not seen for a moment and is found where it lay: it goes on waiting', () => {
  for (const ms of [34, 200, 700]) for (const left of [0, 1]) { const k = table(); k.rest([...A, ...B], 400); k.rest([...A, ...B, ...C], 400); k.rest([...A, ...B, ...C.slice(0, left)], ms); k.rest([...A, ...B, ...C], 400); assert.deepEqual([k.here(), k.waits(), k.pucks()], [['1 here', '2 here'], [3], ['placed 1', 'placed 2']], `${ms} ms, ${left} foot left`); }
});

test('one is lifted beside a third that lies there: the third plays as soon as it counts as lifted, turned by nothing yet', () => {
  const k = table(); k.rest([...A, ...B], 400); k.rest([...A, ...B, ...C], 400); for (let n = 0; n < 60; n++) k.send([...A, ...B, ...feet(three, 500, 600, 200 + n)]);
  const from = k.t; const D = feet(three, 500, 600, 259); k.rest([...A, ...D], 1300); assert.deepEqual(k.pucks(), ['placed 1', 'placed 2', 'lifted 2', 'placed 3']);
  const at = k.log.filter(e => e.t > from).map(e => e.t); assert.equal(at[0], at[1], 'in the same image'); assert.ok(Math.abs(at[0]! - from - set.keepMs) < 3 * HZ); const p = k.last.pucks.find(p => p.puck === 3)!; assert.ok(Math.abs(p.turned) < 1 && Math.abs(p.angle - 259) < 0.5, `${p.turned} ${p.angle}`); assert.deepEqual(k.fingers(), []);
});

test('a quick swap: one is lifted and another laid down at once, also on the same spot. It plays when it is known for sure, not a second later', () => {
  for (const gap of [0, 50, 200, 600]) for (const where of [[700, 300, 70], [500, 600, 0], [330, 420, 10]] as [number, number, number][]) {
    const k = table(), now = feet(three, ...where); k.rest([...A, ...B], 400); if (gap) k.rest(A, gap); const from = k.t; k.rest([...A, ...now], 1500);
    assert.deepEqual(k.pucks(), ['placed 1', 'placed 2', 'lifted 2', 'placed 3'], `${gap} ${where}`); const at = k.log.find(e => e.kind === 'placed' && e.puck === 3)!.t; assert.ok(at - from < 200, `${at - from} ms after ${gap}`); assert.deepEqual(k.fingers(), []);
  }
});

test('a third one lies there and the table does not see an active one for a moment: it keeps its place', () => {
  for (const ms of [34, 200, 700]) for (const gone of [A, B]) { const k = table(), rest = gone === A ? B : A; k.rest([...A, ...B], 400); k.rest([...A, ...B, ...C], 400); k.rest([...rest, ...C], ms); assert.deepEqual(k.waits(), [3]); k.rest([...A, ...B, ...C], 1500); assert.deepEqual(k.pucks(), ['placed 1', 'placed 2'], `${ms}`); assert.deepEqual(k.here(), ['1 here', '2 here']); }
  // One foot is left: over the edge of the table. It is not gone.
  const k = table(); k.rest([...A, ...B], 400); k.rest([...A, B[0]!], 300); k.rest([...A, B[0]!, ...C], 1500); assert.deepEqual(k.pucks(), ['placed 1', 'placed 2']); assert.deepEqual(k.waits(), [3]);
});

test('ten points: two that play, a third that waits, and 0 to 4 fingers that come and go. The two stay where they are', () => {
  let held = 0;
  for (const how of ['late', 'early'] as const) for (let seed = 1; seed <= 60; seed++) for (const n of [0, 1, 2, 4]) {
    const r = random(seed * 10 + n), k = table(how, seed), all = [...A, ...B, ...C]; k.rest([...A, ...B], 400, 0.5); k.rest(all, 400, 0.5); assert.deepEqual(k.waits(), [3]);
    const up = Array.from({ length: n }, () => Math.floor(r() * 30)); let on: P[] = [];
    for (let i = 0; i < 240; i++) {
      on = [0, 1, 2, 3].slice(0, n).filter(f => (i + up[f]!) % 60 < 35).map(f => ({ ...tip(f), id: 900 + f + 10 * Math.floor((i + up[f]!) / 60) }));
      const o = k.send([...all, ...on], 0.5);
      for (const [p, x, y, a] of [[1, 300, 300, 0], [2, 700, 300, 70]] as const) { const q = o.pucks.find(q => q.puck === p); assert.ok(q, `puck ${p} is gone: ${how} ${seed} ${n}`); assert.ok(Math.hypot(q.at.x - x, q.at.y - y) < 2 && Math.abs((q.angle - a + 540) % 360 - 180) < 4, `puck ${p} jumps: ${JSON.stringify(q)}, ${how} ${seed} ${n}`); if (k.last.state.touches.length === 10) held++; }
    }
    assert.deepEqual(k.pucks(), ['placed 1', 'placed 2'], `${how} ${seed} ${n}`);
    for (const e of k.log) if (e.kind === 'finger' && e.phase === 'down') assert.ok(e.at.x > 950, `a foot is told as a finger: ${JSON.stringify(e)}, ${how} ${seed} ${n}`);
    if (how === 'late' && n) assert.ok(k.fingers().length, 'the one finger that is left is heard');
  }
  assert.ok(held > 1000, 'the glass was full');
});

test('two pucks and five or more fingers on ten points: no foot is lost for good, nothing jumps', () => {
  for (const how of ['late', 'early'] as const) for (let seed = 1; seed <= 40; seed++) { const k = table(how, seed); k.rest([...A, ...B], 400, 0.5); for (let i = 0; i < 200; i++) { const o = k.send([...A, ...B, ...Array.from({ length: 6 }, (_, n) => tip(n)).slice(0, i % 100 < 60 ? 6 : 0)], 0.5); assert.deepEqual(o.pucks.map(p => p.puck), [1, 2]); for (const [n, x] of [[0, 300], [1, 700]] as const) assert.ok(Math.abs(o.pucks[n]!.at.x - x) < 2); } assert.deepEqual(k.pucks(), ['placed 1', 'placed 2']); }
});

test('side by side: two that touch each other and the third beside them, turned in any way', () => {
  for (let seed = 1; seed <= 150; seed++) { const r = random(seed), [p, q, w] = [r() * 360, r() * 360, r() * 360], a = feet(one, 500, 400, p), b = feet(two, 571, 400, q), c = feet(three, 535, 462, w), k = table(); k.rest(a, 400, 0.5); k.rest([...a, ...b], 400, 0.5); k.rest([...a, ...b, ...c], 600, 0.5); assert.deepEqual([k.pucks(), k.waits()], [['placed 1', 'placed 2'], [3]], `${seed}`); assert.ok(Math.abs(k.last.pucks[1]!.at.x - 571) < 1.5); assert.deepEqual(k.fingers(), []); }
});

test('after a restart the two that played go on, whichever they were and whatever lies there; one that is not found gives its place away', () => {
  const all = [A, B, C];
  for (const [p, q, w] of [[1, 3, 2], [2, 3, 1], [1, 2, 3]] as [PuckId, PuckId, PuckId][]) {
    const k = table('late', 1, set, startTable(set, [p, q])), of = (n: number) => all[n - 1]!; k.rest([...of(w), ...of(p)], 200); assert.deepEqual(k.pucks(), [`placed ${p}`], 'the third one does not take the place of one that is found later');
    k.rest(all.flat(), 1500); assert.deepEqual(k.pucks(), [`placed ${p}`, `placed ${q}`]); assert.deepEqual(k.waits(), [w]); assert.equal(k.last.state.kept, undefined);
    const gone = table('late', 1, set, startTable(set, [p, q])); gone.rest([...of(w), ...of(p)], 1500); assert.deepEqual(gone.pucks(), [`placed ${p}`, `placed ${w}`]); assert.ok(gone.log.at(-1)!.t >= set.keepMs);
  }
  const k = table(); k.rest(all.flat(), 300); assert.deepEqual([k.here(), k.waits()], [['1 here', '2 here'], [3]], 'nobody played before: the lower numbers');
});

test('which printed pucks: all three can be told apart, and there is always a good third one', () => {
  assert.deepEqual(checkShapes(set.pucks), []); assert.throws(() => tableSettings(1, 2, 0, 2)); assert.throws(() => tableSettings(1, 2, 0, 11)); assert.equal(set.maxFingers, 4); assert.equal(tableSettings(1, 2, 40, 3).maxFingers, 34);
  for (const { number: a } of PRINTED_PUCKS) for (const { number: b } of PRINTED_PUCKS) if (a !== b) { const c = thirdPuck(a, b); assert.ok(c !== a && c !== b); assert.deepEqual(checkShapes(tableSettings(a, b, 0, c).pucks), []); }
  assert.equal(thirdPuck(1, 2), 10);
});
