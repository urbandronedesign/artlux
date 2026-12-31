// Path [3D]: what is filled, holes, sides, and paths that are broken.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRAW } from '@artlux/ix-contracts';
import type * as THREE from 'three';
import { sheetOf, solid } from '../src/three-d/path.ts';
/** Processor time of this process, in ms: what others do on the PC does not count, slow code does. */
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

const box = (x: number, y: number, s: number, back = false) => back ? `M${x} ${y}v${s}h${s}v${-s}z` : `M${x} ${y}h${s}v${s}h${-s}z`;
/** The front of a flat shape, and whether each triangle looks to the front. */
const front = (g: THREE.BufferGeometry) => { const p = g.attributes.position!, n = g.index!; let a = 0, back = 0; for (let i = 0; i < n.count; i += 3) { const [A, B, C] = [0, 1, 2].map(k => [p.getX(n.getX(i + k)), p.getY(n.getX(i + k))]) as [number[], number[], number[]], t = ((B[0]! - A[0]!) * (C[1]! - A[1]!) - (C[0]! - A[0]!) * (B[1]! - A[1]!)) / 2; a += Math.abs(t); if (t < 0) back++; } return { area: a, back }; };
const flat = (d: string) => front(solid(sheetOf(d), false, true)).area;
/** Closed and the right way out: the volume of its triangles. */
const volume = (g: THREE.BufferGeometry) => { const p = g.attributes.position!, n = g.index!; let v = 0; for (let i = 0; i < n.count; i += 3) { const [a, b, c] = [0, 1, 2].map(k => { const j = n.getX(i + k); return [p.getX(j), p.getY(j), p.getZ(j)]; }) as [number[], number[], number[]]; v += (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) + a[1]! * (b[2]! * c[0]! - b[0]! * c[2]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)) / 6; } return v; };

test('holes are what a drawing program leaves open', () => {
  assert.equal(flat(box(0, 0, 100)), 10000);
  assert.equal(flat(box(0, 0, 100) + box(25, 25, 50, true)), 7500, 'a hole');
  assert.equal(flat(box(0, 0, 100, true) + box(25, 25, 50)), 7500, 'drawn the other way round');
  assert.equal(flat(box(0, 0, 100) + box(25, 25, 50)), 10000, 'the same way round: no hole');
  assert.equal(flat(box(0, 0, 100) + box(20, 20, 60, true) + box(40, 40, 20)), 6800, 'an island in the hole');
  assert.equal(flat(box(0, 0, 100) + box(200, 0, 100) + box(225, 25, 50, true)), 17500, 'the hole belongs to the second');
  assert.equal(flat(box(25, 25, 50, true) + box(0, 0, 100)), 7500, 'the hole comes first');
  assert.equal(sheetOf(box(0, 0, 100) + box(25, 25, 50, true)).faces[0]!.holes.length, 1);
});
test('a thick shape is closed, looks outwards, and is one unit deep', () => {
  for (const d of [box(0, 0, 100) + box(25, 25, 50, true), box(0, 0, 100, true) + box(25, 25, 50)]) { const v = volume(solid(sheetOf(d), true, true)); assert.ok(Math.abs(v - 7500) < 1e-2, String(v)); }
  const start = DRAW['artlux/path-3d@1']!.in.find(p => p.name === 'SVG Path')!.value as string, s = sheetOf(start); assert.equal(s.wrong, undefined); assert.equal(s.faces.length, 1); assert.equal(s.faces[0]!.holes.length, 1); assert.ok(!solid(s, true, false).userData.crossed);
  assert.equal(front(solid(s, false, false)).back, 0);
});
test('round is round, a corner is a corner', () => {
  const g = solid(sheetOf('M-50 0A50 50 0 0 1 50 0A50 50 0 0 1 -50 0Z'), true, true), p = g.attributes.position!, n = g.attributes.normal!;
  for (let i = 0; i < p.count; i++) if (Math.abs(n.getZ(i)) < 0.5) assert.ok((p.getX(i) * n.getX(i) + p.getY(i) * n.getY(i)) / 50 > 0.999);
  const b = solid(sheetOf(box(0, 0, 10)), true, true).attributes.normal!; for (let i = 0; i < b.count; i++) assert.equal(Math.abs(b.getX(i)) + Math.abs(b.getY(i)) + Math.abs(b.getZ(i)), 1);
});
test('it stands where it was drawn, or around its middle', () => {
  const at = (centre: boolean) => { const g = solid(sheetOf(box(1000, 500, 100)), true, centre); g.computeBoundingBox(); const { min, max } = g.boundingBox!; return [min.x, min.y, max.x, max.y]; };
  assert.deepEqual(at(false), [1000, -600, 1100, -500]); assert.deepEqual(at(true), [-50, -50, 50, 50]);
});
test('what cannot be drawn is said', () => {
  const wrong = (d: string, w: RegExp) => { const s = sheetOf(d); assert.match(s.wrong ?? '', w); assert.equal(solid(s, true, true).attributes.position!.count, 0); };
  wrong('', /no path/); wrong('hello', /starts with M/); wrong('M0 0 L', /needs 2 numbers/); wrong('M0 0', /only one place/); wrong('M0 0L100 0', /without an inside/); wrong('M0 0L1e400 0L0 9z', /./); wrong(`M0 0${'L1 1'.repeat(200_000)}`, /too long/);
  wrong(`M0 0${Array.from({ length: 65_000 }, (_, i) => `L${i % 2 ? 100 : 0} ${i}`).join('')}z`, /too fine|too long/);
  assert.ok(solid(sheetOf('M0 -100L59 81L-95 -31L95 -31L-59 81z'), true, true).userData.crossed);
});
test('a map with thousands of places is quick', () => {
  const ring = (cx: number, cy: number, r: number, n: number) => `M${Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI, q = r * (1 + 0.1 * Math.sin(i * 0.7)); return `${(cx + q * Math.cos(a)).toFixed(2)} ${(cy + q * Math.sin(a)).toFixed(2)}`; }).join('L')}z`, d = Array.from({ length: 200 }, (_, i) => ring(i % 20 * 50, Math.floor(i / 20) * 50, 20, 60)).join(''), t = cpu(), s = sheetOf(d), g = solid(s, true, true);
  assert.equal(s.faces.length, 200); assert.ok(!g.userData.crossed); assert.ok(cpu() - t < 1000, `${cpu() - t} ms`);
});
