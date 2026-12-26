// What `make` is given beside THREE, without a page: noise, the camera, merged and rounded shapes. The rest is in fingers.cjs, in a browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { HAND, UNITS_PER_MM } from '@artlux/ix-contracts';
import { registry } from '@artlux/ix-graph';
import { helpersFor } from '../src/helpers.ts';
import { cells, clouds, noise } from '../src/noise.ts';
import { Orbit } from '../src/orbit.ts';
import { Fingers } from '../src/touch.ts';

test('noise is soft, between 0 and 1, the same each time, and wants numbers', () => {
  let low = 1, high = 0, step = 0;
  for (let i = 0; i < 20000; i++) { const v = noise(i * 0.01, i * 0.003, i * 0.001); low = Math.min(low, v); high = Math.max(high, v); step = Math.max(step, Math.abs(v - noise((i + 1) * 0.01, (i + 1) * 0.003, (i + 1) * 0.001))); assert.ok(clouds(i * 0.01, 4) >= 0 && clouds(i * 0.01, 4, 2) <= 1); }
  assert.ok(low >= 0 && low < 0.25 && high <= 1 && high > 0.75, `${low} ${high}`); assert.ok(step < 0.05, `${step}`);
  assert.equal(noise(1.5, 2.5), noise(1.5, 2.5)); assert.notEqual(noise(1.5, 2.5), noise(1.5, 2.5, 0)); assert.ok(Number.isFinite(noise(-1e6 + 0.5, 3e5)));
  const c = cells(3.2, 1.7); assert.ok(c.x >= 0 && c.y >= 0 && c.z >= 0 && c.z < 1);
  assert.throws(() => noise(undefined as never), /noise\(x, y\)/); assert.throws(() => clouds(1, NaN), /clouds/);
});
test('orbit moves as TouchOrbit does: one finger around, two zoom, three move it', () => {
  // The node itself, with the same hand.
  const def = registry['artlux/touch-orbit@1']!, all = { ...Object.fromEntries(def.in.map(p => [p.name, p.value ?? 0])), 'Min Distance': 250, 'Max Distance': 3000, Distance: 1000, 'Pan Limit': 400 }, camera = new Orbit({ distance: 5 }, 16 / 9);
  let memory: unknown = null, t = 0, ups: number[] = []; const down = new Map<number, { x: number; y: number }>();
  const put = (id: number, x: number, y: number) => { camera.press(down.has(id) ? 'move' : 'down', id, { x, y }); down.set(id, { x, y }); }, lift = (id: number) => { camera.press('up', id, down.get(id)!); down.delete(id); ups.push(id); };
  const image = () => { t += 16; camera.step(t, 16); const r = def.update({ t, dt: 16, since: 0, set: { Where: 's', 'Orbit With': '1', 'Zoom With': '2', 'Pan With': '3', Reach: 500 }, touches: [], screens: [...down].map(([id, p]) => ({ id, output: 's', ...p })), ups, events: [], pucks: [], resumed: false } as never, all as never, memory as never); memory = r.memory; ups = []; return r.out as Record<string, number>; };
  const same = (o: Record<string, number>) => { const away = camera.position.distanceTo(camera.target); assert.ok(Math.abs(away - o.Distance! / 200) < 1e-6, `${away} ${o.Distance}`); assert.ok(Math.abs(Math.asin((camera.position.y - camera.target.y) / away) / Math.PI / 2 - o.Pitch!) < 1e-6); assert.ok(Math.abs(camera.target.x - o['Target X']! / 200) < 1e-6); };
  image(); const first = camera.position.clone();
  put(1, 0, 0); for (let i = 0; i < 20; i++) { put(1, i * 15, i * 2); same(image()); }
  assert.ok(camera.position.distanceTo(first) > 1, 'around'); assert.ok(Math.abs(camera.position.length() - 5) < 0.01, 'as far away as before'); lift(1); for (let i = 0; i < 60; i++) image();
  put(1, -50, 0); put(2, 50, 0); for (let i = 0; i < 30; i++) { put(1, -50 - i * 5, 0); put(2, 50 + i * 5, 0); same(image()); } for (let i = 0; i < 60; i++) same(image()); assert.ok(camera.position.length() < 3, 'nearer'); lift(1); lift(2); image();
  put(1, -50, 0); put(2, 50, 0); put(3, 0, 60); for (let i = 0; i < 30; i++) { put(1, -50 + i * 5, 0); put(2, 50 + i * 5, 0); put(3, i * 5, 60); same(image()); } assert.ok(camera.target.length() > 0.1, 'moved'); lift(1); lift(2); lift(3);
  camera.reset(); for (let i = 0; i < 400; i++) { t += 16; camera.step(t, 16); } assert.ok(camera.position.distanceTo(first) < 0.01, 'and back');
  assert.throws(() => new Orbit({ distanse: 3 } as never, 1), /Did you mean "distance"/); assert.throws(() => new Orbit({ distance: 'far' } as never, 1), /must be a number/); assert.throws(() => new Orbit({ target: 3 } as never, 1), /\[x, y, z\]/);
  assert.equal(new Orbit({ target: new THREE.Vector3(1, 2, 3) }, 1).target.y, 2);
});
test('only what the code names is loaded; shapes from anywhere are merged', async () => {
  const h = await helpersFor('roundedBox mergeShapes', 1, () => {}), box = h.roundedBox(2, 1, 1, 0.2);
  box.computeBoundingBox(); assert.ok(Math.abs(box.boundingBox!.max.x - 1) < 1e-6 && Math.abs(box.boundingBox!.max.y - 0.5) < 1e-6);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.5)); ball.position.x = 5;
  const all = h.mergeShapes([box, ball, new THREE.BoxGeometry()]); all.computeBoundingBox(); assert.ok(Math.abs(all.boundingBox!.max.x - 5.5) < 1e-6); assert.deepEqual(Object.keys(all.attributes).sort(), ['normal', 'position', 'uv']); assert.equal(ball.geometry.boundingBox, null, 'what was given stays as it was');
  assert.throws(() => h.mergeShapes([]), /at least one/); assert.throws(() => h.mergeShapes([box, {} as never]), /Number 2/); assert.throws(() => h.roundedBox('1' as never), /wants numbers/); assert.throws(() => h.textShape('a'), /whole name/);
});
test('a tap is what a tap is for Touches, also in the units of a picture', () => {
  for (const mm of [1, UNITS_PER_MM]) for (const [far, ms, taps] of [[HAND.tap - 0.1, 100, 1], [HAND.tap + 0.1, 100, 0], [0, HAND.tapMs, 1], [0, HAND.tapMs + 1, 0]] as const) {
    const f = new Fingers<string>(), e = (phase: 'down' | 'move' | 'up', x: number, t: number) => f.event({ kind: 'finger', phase, id: 1, at: { x, y: 0 } } as never, t, () => 'x', mm);
    e('down', 0, 0); e('move', far * mm, ms / 2); assert.equal(e('up', far * mm, ms).filter(a => a.kind === 'tap').length, taps, `${mm} ${far} ${ms}`);
  }
});
