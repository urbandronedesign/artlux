// Fingers on the windows of the screens, from the line of the engine to what the visit hears: false monitors, a false engine, no window.
import '../../packages/ix-map/test/hook.ts';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Id, Project } from '@artlux/ix-contracts';
import type { Fingers } from '../../src/interactive/main/touch.ts';
import { startRoomEngine } from '../../packages/ix-engine/src/index.ts';
import { stage } from '../../packages/ix-engine/test/help.ts';
const { createTouch } = await import('../../src/interactive/main/touch.ts'), { createOutputs } = await import('../../src/interactive/main/outputs.ts');

type Room = Project['room']; type Screen = Extract<Room['outputs'][string], { kind: 'screen' }>;
const pin = { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] } as const, wall = (more: Partial<Screen> = {}): Room => ({ format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080, ...more } } });
function bench(r = wall()) {
  const s = stage(), said: [number, Fingers][] = [], box = { x: 0, y: 0, width: 1920, height: 1080 };
  const o = createOutputs({ monitors: () => [{ id: 'a', name: 'Desk', bounds: box, work: box, main: true, app: true }], nowhere: 'none', kept: () => undefined, keep: () => {}, tell: () => {}, now: s.clock.now, touch: createTouch, fingers: (n, f) => { said.push([n, structuredClone(f)]); }, engine: e => startRoomEngine({ ...e, ...s.options, on: e.on }) });
  let t = 0; const play = () => { for (let i = 0; i < 4; i++) { s.clock.go(20); const f = s.made.at(-1); if (f && !f.dead && !f.of('doc').length) f.hello(); o.frame(1, { t: t += 20, screens: { wall: [] }, strips: {}, problems: [] }); } };
  o.opened(1, 'p', false); o.room(1, r); o.act(1, { do: 'place', output: 'wall', place: { open: true, as: 'window' } }); play();
  const hears = (points: [number, number, number][], ups: number[] = [], id: Id = 'wall') => { said.length = 0; s.made.at(-1)!.say({ type: 'fingers', id, points, ups }); return said.at(-1)?.[1] ?? null; };
  return { ...s, o, said, play, hears };
}
test('each finger has its own number and its place in units; lifted and taken back are two things', () => {
  const b = bench(), f = b.hears([[5, 0.5, 0.5]])!; const [p] = f.points; assert.deepEqual({ ...p, id: 0 }, { id: 0, x: 0, y: 0, output: 'wall' }); assert.ok(p!.id >= 1e9);
  const two = b.hears([[5, 1, 0], [6, 0, 1]])!; assert.equal(two.points[0]!.id, p!.id); assert.ok(Math.abs(two.points[0]!.x - 1000 * 960 / 1080) < 1e-9 && two.points[0]!.y === -500);
  assert.deepEqual(b.hears([[6, 0, 1]], [5]), { points: [two.points[1]], ups: [p!.id] }); assert.deepEqual(b.hears([]), { points: [], ups: [] });
  assert.notEqual(b.hears([[5, 0.5, 0.5]])!.points[0]!.id, p!.id, 'a number is never used twice'); assert.equal(b.said[0]![0], 1);
  assert.equal(b.hears([[1, 0, 0]], [], 'other')?.points.length ?? 0, 0, 'a window that nobody knows');
});
test('beside every picture it is nobody, also when it comes in; held by a slice it goes on beside it, and over another one', () => {
  const b = bench(wall({ pieces: [{ name: 'L', input: 'Film', part: [0, 0, 0.5, 1], cornerPin: { tl: [0, 0], tr: [0.4, 0], br: [0.4, 1], bl: [0, 1] } }, { name: 'R', cornerPin: { tl: [0.6, 0], tr: [1, 0], br: [1, 1], bl: [0.6, 1] } }] }));
  assert.deepEqual(b.hears([[1, 0.5, 0.5]])!.points, []); assert.deepEqual(b.hears([[1, 0.2, 0.5]])!.points, []); assert.deepEqual(b.hears([], [1])!.ups, [], 'and it was never up');
  assert.equal(b.hears([[2, 0.2, 0.5]])!.points[0]!.input, 'Film'); const out = b.hears([[2, 0.7, 0.5]])!.points[0]!; assert.equal(out.input, 'Film'); assert.ok(out.x > 0); assert.equal(b.hears([[2, 0.7, 0.5], [3, 0.7, 0.5]])!.points[1]!.input, 'R');
  // So far away that the bend says nothing: it stays where it was.
  const last = b.hears([[2, 0.79, 0.5]])!.points[0]!; assert.deepEqual(b.hears([[2, 3, 0.5]])!.points[0], last);
});
test('the author changes the mapping, another project comes, the window closes, the engine dies: taken back, and only a new touch counts', () => {
  const b = bench(); assert.equal(b.hears([[1, 0.5, 0.5]])!.points.length, 1); b.o.room(1, wall({ mapping: { cornerPin: { ...pin, tl: [0.1, 0.1] } as never } })); assert.deepEqual(b.hears([[1, 0.5, 0.5]]), { points: [], ups: [] }); assert.deepEqual(b.hears([[1, 0.6, 0.5]])!.points, []); assert.equal(b.hears([[1, 0.6, 0.5], [2, 0.5, 0.5]])!.points.length, 1);
  b.said.length = 0; b.o.opened(2, 'q', false); assert.deepEqual(b.said.at(-1), [1, { points: [], ups: [] }], 'told to the one before');
  const c = bench(); c.hears([[1, 0.5, 0.5]]); c.said.length = 0; c.made.at(-1)!.say({ type: 'outputClosed', id: 'wall' }); assert.deepEqual(c.said.at(-1)![1], { points: [], ups: [] });
  const d = bench(); d.hears([[1, 0.5, 0.5]]); d.said.length = 0; d.made.at(-1)!.exit(1); assert.deepEqual(d.said.at(-1)![1], { points: [], ups: [] });
});
test('a dark screen has nothing to touch, and a finger that lies there then is nobody when the light comes back', () => {
  const b = bench(); b.hears([[1, 0.5, 0.5]]); b.o.act(1, { do: 'dark', on: true }); assert.deepEqual(b.hears([[1, 0.5, 0.5], [2, 0.1, 0.1]]), { points: [], ups: [] }); b.o.act(1, { do: 'dark', on: false }); assert.deepEqual(b.hears([[1, 0.5, 0.5], [2, 0.1, 0.1]])!.points, []); assert.equal(b.hears([[2, 0.1, 0.1], [3, 0.2, 0.2]])!.points.length, 1);
});
test('nonsense from the other side does no harm', () => {
  const b = bench(), say = (m: object) => { b.said.length = 0; b.made.at(-1)!.say(m); return b.said.at(-1)?.[1].points.length ?? 0; };
  assert.equal(say({ type: 'fingers', id: 'wall', points: [[1, 'x', 0], null, [2], [3, 0.5, 0.5]], ups: 'no' }), 1); assert.equal(say({ type: 'fingers', id: 'wall', points: 7 }), 0); assert.ok(say({ type: 'fingers', id: 'wall', points: Array.from({ length: 5000 }, (_, i) => [i, 0.5, 0.5]) }) <= 64);
});
test('through a calibration file: only the points that are asked are read', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ix-touch-')); try {
    const w = 32, h = 18, uv = new Float32Array(w * h * 3); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) uv.set(i < 3 ? [NaN, NaN, NaN] : [0.5 * (i + 0.5) / w, (j + 0.5) / h, 1], (j * w + i) * 3);
    const file = join(dir, 'a.uv'); writeFileSync(file, Buffer.from(uv.buffer)); const all: Fingers[] = [], t = createTouch(f => { all.push(f); }), o = { ...wall().outputs.wall as Screen, calibrated: { file: 'a', region: 'r' } }, baked = { key: 'k', w, h, uv: file };
    t.heard('win', 'wall', o, baked, [{ id: 1, x: 0.5, y: 0.25 }], []); const p = all.at(-1)!.points[0]!; assert.ok(Math.abs(p.x - (0.25 - 0.5) * 1000 * 16 / 9) < 0.01 && Math.abs(p.y + 250) < 0.01, JSON.stringify(p));
    t.heard('win', 'wall', o, baked, [{ id: 2, x: 0.02, y: 0.5 }], []); assert.equal(all.at(-1)!.points.length, 0); t.heard('win', 'wall', o, { ...baked, key: 'l', uv: join(dir, 'gone') }, [{ id: 3, x: 0.5, y: 0.5 }], []); assert.equal(all.at(-1)!.points.length, 0); t.heard('win', 'wall', o, undefined, [{ id: 4, x: 0.5, y: 0.5 }], []); assert.equal(all.at(-1)!.points.length, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
