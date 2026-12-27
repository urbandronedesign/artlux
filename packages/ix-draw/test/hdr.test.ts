// A sky with real light, read without a graphics card: the sun is found, taken out of the picture and told as a lamp.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { lowAt, lowOf, readHdr, skyOf } from '../src/core/hdr.ts';
import { between } from '../src/three-d/around.ts';

const W = 256, H = 128, half = THREE.DataUtils.toHalfFloat, real = THREE.DataUtils.fromHalfFloat;
const sky = (at?: [number, number], bright = 60_000) => { const d = new Uint16Array(W * H * 4).fill(half(0.5)); if (at) for (let k = 0; k < 3; k++) d[(at[1] * W + at[0]) * 4 + k] = half(bright * (k ? 1 : 2) / 2); return d; };
test('the sun: its place, its colour and all its light; the picture keeps no white dot', () => {
  const d = sky([192, 32]), s = skyOf(W, H, d)!; assert.ok(s);
  // u 0.75 is behind who looks at the middle (z), v a quarter down is 45 degrees high.
  assert.ok(s.way.distanceTo(new THREE.Vector3(-0.01, 0.7, 0.71)) < 0.03, s.way.toArray().join()); assert.ok(s.light.r > s.light.g * 1.9 && s.light.g === s.light.b);
  const area = Math.PI / H * 2 * Math.PI / W * Math.cos(Math.PI / 4); assert.ok(Math.abs(s.light.r / (60_000 * area) - 1) < 0.02, `${s.light.r}`); assert.ok(d.every(v => real(v) <= 16.01));
});
test('an overcast sky, a lamp and a light under the horizon are no sun', () => { assert.equal(skyOf(W, H, sky()), null); assert.equal(skyOf(W, H, sky([10, 30], 40)), null); const d = sky(); assert.ok(skyOf(W, H, d) === null && d.every(v => v === half(0.5))); });
test('the haze is what stands at the horizon, there where one looks', () => {
  const d = sky(); for (let y = 0; y < H; y++) for (let x = W / 2; x < W; x++) d[(y * W + x) * 4] = half(4); const all = lowOf(W, H, d), c = new THREE.Color(); assert.equal(all.length, 16);
  assert.equal(lowAt(all, 0.75, c).r, 4); assert.equal(lowAt(all, 1.75, c).r, 4); assert.equal(lowAt(all, -0.75, c).r, 0.5); const r = lowAt(all, 0.5, c).r; assert.ok(r > 2 && r < 2.5);
});
test('a file that is no sky says so', async () => { await assert.rejects(readHdr(new TextEncoder().encode('hello').buffer as ArrayBuffer), /This is no sky/); });

test('from one sky to another there is one sun: it moves, fades and turns with its sky', () => {
  const part = (way: [number, number, number] | null, light = 1, turn = 0) => ({ picture: null as never, low: [], turn, sun: way && { way: new THREE.Vector3(...way).normalize(), light: new THREE.Color(light, light, light) } }), east = part([1, 0, 0]), up = part([0, 1, 0], 3), none = part(null);
  assert.equal(between(none, none, 0.5), null); assert.equal(between(east, none, 1), null); assert.ok(Math.abs(between(east, none, 0.25)!.light.r - 0.75) < 1e-6); assert.ok(between(east, none, 0.25)!.way.distanceTo(new THREE.Vector3(1, 0, 0)) < 1e-6);
  const s = between(east, up, 0.5)!; assert.ok(Math.abs(s.light.r - 2) < 1e-6); assert.ok(s.way.y > s.way.x && s.way.x > 0);
  // Counted as the first sky stands: the second is turned by 90 more.
  const t = between(part(null, 1, 30), part([1, 0, 0], 1, 120), 1)!; assert.ok(Math.abs(Math.atan2(t.way.z, t.way.x) * 180 / Math.PI - 90) < 1e-4);
});
