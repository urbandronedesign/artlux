import './hook.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mapping } from '@artlux/ix-contracts';
import type * as M from '../src/mapping.ts';
const { cornerOf, edgeAt, edgeLine, flat, fromShow, gridLines, mesh, movePoint, nudge, onProjector, pointName, points, setColour, setEdge, straight, tidy, toCorners, toCurve, toShow } = await import('../src/mapping.ts') as typeof M;

const key: Mapping = { cornerPin: { tl: [0.05, 0.1], tr: [0.93, 0.02], br: [0.97, 0.95], bl: [0.02, 0.88] } }, size = { width: 1920, height: 1080 };
const near = (a: readonly number[], b: readonly number[], by = 1e-9) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]!) < by, `${a} is not ${b}`));

test('what changes nothing is left out, and nothing at all is absent', () => {
  assert.equal(tidy(flat()), undefined);
  assert.equal(tidy({ ...flat(), warp: null, gamma: 1, softEdge: { left: 0, right: 0, top: 0, bottom: 0, gamma: 2.2 }, colorGain: [1, 1, 1], blackLift: [0, 0, 0], projMask: { polys: [] } }), undefined);
  assert.deepEqual(tidy({ ...flat(), gamma: 1.2, warp: null }), { ...flat(), gamma: 1.2 });
  assert.ok(tidy(nudge(flat(), 0, 0.1, 0, { width: 8192, height: 8192 })), 'a tenth of a pixel is a change, also on the largest picture');
  assert.ok(tidy(toCurve(flat())), 'the 16 points stay when one asked for them');
  assert.deepEqual(tidy({ ...key, later: 1 } as Mapping), { ...key, later: 1 }, 'what a newer version wrote stays');
});

test('points: the hand moves one, inside the picture, and never by something that is no number', () => {
  const a = movePoint(key, 1, [2, -1]); assert.deepEqual(a.cornerPin.tr, [1, 0]); assert.deepEqual(a.cornerPin.tl, key.cornerPin.tl); assert.deepEqual(key.cornerPin.tr, [0.93, 0.02]);
  assert.equal(movePoint(key, 1, [NaN, 0]), key); assert.equal(nudge(key, 99, 1, 1, size), key);
  near(nudge(key, 0, 1, -10, size).cornerPin.tl, [0.05 + 1 / 1920, 0.1 - 10 / 1080]);
  const c = toCurve(key), d = movePoint(c, 5, [0.4, 0.5]); assert.deepEqual(d.warp!.points[5], [0.4, 0.5]); assert.equal(d.warp!.points.filter((p, i) => p !== c.warp!.points[i]).length, 1); assert.deepEqual(d.cornerPin, key.cornerPin);
  assert.deepEqual([0, 1, 2, 3].map(i => pointName(key, i)), ['Top left', 'Top right', 'Bottom right', 'Bottom left']); assert.deepEqual([0, 3, 15, 12, 5].map(i => pointName(c, i)), ['Top left', 'Top right', 'Bottom right', 'Bottom left', 'Point 2, 2']); assert.equal(cornerOf(c, 5), -1);
});

test('from corners to curve and back nothing jumps', () => {
  const c = toCurve(key); near(points(c)[0]!, key.cornerPin.tl); near(points(c)[15]!, key.cornerPin.br); assert.equal(toCurve(c), c);
  for (const u of [0, 1 / 3, 1]) for (const v of [0, 2 / 3, 1]) near(points(c)[Math.round(v * 3) * 4 + Math.round(u * 3)]!, onProjector(key)(u, v));
  for (const k of ['tl', 'tr', 'br', 'bl'] as const) near(toCorners(c).cornerPin[k], key.cornerPin[k]);
  assert.equal(toCorners(c).warp, undefined);
  assert.equal(tidy(straight(key)), undefined); assert.ok(straight(c).warp); near(onProjector(straight(c))(0.3, 0.8), [0.3, 0.8]);
});

test('the lines on the picture stand where the picture is', () => {
  assert.equal(gridLines(key).length, 10); near(gridLines(key)[0]![0]!, key.cornerPin.tl); assert.equal(gridLines(toCurve(key))[0]!.length, 25);
  for (const m of [flat(), key, toCurve(key)]) for (const side of ['left', 'right', 'top', 'bottom'] as const) { const l = edgeLine(m, side, 0.2), a = side === 'left' || side === 'right', mid = onProjector(m)(...(a ? [side === 'left' ? 0.2 : 0.8, 0.5] : [0.5, side === 'top' ? 0.2 : 0.8]) as [number, number]); assert.ok(l.length >= 2); assert.ok(Math.abs(edgeAt(m, side, mid) - 0.2) < 1e-3, `${side} ${edgeAt(m, side, mid)}`); }
  const line: Mapping = { cornerPin: { tl: [0, 0], tr: [0.5, 0], br: [1, 0], bl: [0.2, 0] } }; assert.ok(gridLines(line).flat(2).every(Number.isFinite), 'corners on one line give no line to nowhere');
  assert.equal(mesh(key), null); assert.equal(mesh(toCurve(key))!.points.length, 625);
});

test('edges and colours stay in their limits', () => {
  assert.equal(setEdge(key, 'left', 3).softEdge!.left, 0.5); assert.equal(setEdge(key, 'left', -1).softEdge!.left, 0); assert.equal(setEdge(key, 'gamma', 0).softEdge!.gamma, 0.1); assert.equal(setEdge(key, 'left', NaN), key);
  assert.deepEqual(setColour(key, 'colorGain', 1, 0.9).colorGain, [1, 0.9, 1]); assert.deepEqual(setColour(key, 'blackLift', 2, 9).blackLift, [0, 0, 0.3]); assert.equal(setColour(key, 'blackLift', 0, NaN), key);
});

test('a projector of ArtLux Show: in, out, and nothing of it is lost', () => {
  const out = { surfaceId: 's1', name: 'Stage left', enabled: true, displayId: 7, displayLabel: 'EPSON', ndiSend: true, hwWarp: true, ...toCurve(key), softEdge: { left: 0, right: 0.12, top: 0, bottom: 0.05, gamma: 1.9 }, gamma: 1.3, colorGain: [1, 0.9, 0.8] as [number, number, number], blackLift: [0.02, 0, 0.01] as [number, number, number], projMask: { polys: [[[0, 0], [1, 0], [0, 1]]] as [number, number][][] } };
  const m = fromShow(out); assert.deepEqual(Object.keys(m).sort(), ['blackLift', 'colorGain', 'cornerPin', 'gamma', 'projMask', 'softEdge', 'warp']);
  assert.deepEqual(toShow(out, m), out); assert.deepEqual(toShow(out, tidy(m)), out); m.warp!.points[0]![0] = 9; assert.notEqual(out.warp!.points[0]![0], 9);
  const { softEdge, gamma, warp, colorGain, projMask, blackLift, cornerPin, ...machine } = out; assert.deepEqual(toShow(out, undefined), { ...machine, ...flat(), warp: null, gamma: 1, softEdge: { left: 0, right: 0, top: 0, bottom: 0, gamma: 2.2 } });
});

test('a curve is drawn with as many steps as on the projector; a corner outside comes in without a jump, and goes no further out', () => {
  assert.equal(gridLines(toCurve(flat()))[0]!.length, 25); assert.equal(mesh(toCurve(flat()))!.cols, 24);
  const m = { cornerPin: { ...flat().cornerPin, br: [1.4, -0.2] as [number, number] } }, br = (to: [number, number]) => movePoint(m, 2, to).cornerPin.br; assert.deepEqual(br([1.3, -0.1]), [1.3, -0.1]); assert.deepEqual(br([1.6, -0.5]), [1.4, -0.2]); assert.deepEqual(br([0.9, 0.5]), [0.9, 0.5]); assert.deepEqual(movePoint(flat(), 2, [1.3, 1.3]).cornerPin.br, [1, 1]);
});
