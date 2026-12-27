// What floats on a Sea [3D]: the graph and the page count the same wave, so a boat is on it in the same image.
import test from 'node:test';
import assert from 'node:assert/strict';
import { waveAt, wavesOf, type Transform, type Value } from '@artlux/ix-contracts';
import { n, play, project, visit } from './help.ts';

const at = (x: number, y: number, z: number): Transform => ({ kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1] });
const afloat = (i: Record<string, Value>, t = 1) => { const r = play(project({ s: n('sea-3d', { in: Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])) }) }), visit(), [t]); assert.deepEqual(r.problems, []); return r.last.values['0/s']!.Afloat as Transform[]; };
const near = (a: number, b: number, by = 1e-9) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);

test('a place is lifted by the wave that is there, and leans as much as it is told', () => {
  const o = { height: 40, scale: 270, time: 7.3, speed: 1, direction: 20 }, w = waveAt(wavesOf(o), 50, -60, { cut: 0, left: -100000, right: 587, soft: 108 }), more = { Level: -66, 'Wave Height': 40, Scale: 270, Time: 7.3, Direction: 20, Right: 587, Places: [at(50, 4, -60)] };
  const [flat] = afloat({ ...more, Lean: 0 }), [lean] = afloat({ ...more, Lean: 1 }); near(flat!.m[13]!, -66 + w.y + 4); assert.deepEqual(flat!.m.slice(0, 12), at(0, 0, 0).m.slice(0, 12)); assert.ok(Math.abs(w.y) > 0.1);
  // Up is then where the water points: straight out of it.
  near(lean!.m[4]! / lean!.m[5]!, -w.dx); near(lean!.m[6]! / lean!.m[5]!, -w.dz); for (const c of [0, 4, 8]) near(Math.hypot(lean!.m[c]!, lean!.m[c + 1]!, lean!.m[c + 2]!), 1);
});
test('one place without a list, many places, points too; nothing wired is an empty list', () => {
  assert.deepEqual(afloat({}), []); assert.equal(afloat({ Places: at(7, 0, -10) })[0]!.m[12], 7); assert.equal(afloat({ Places: [at(0, 0, -10), at(9, 0, -10)] }).length, 2); assert.equal(afloat({ Places: [{ x: 5, y: -20 }] as Value })[0]!.m[14], -20);
});
test('the wave: steep as it says, flat at the land and far away, never higher than told, the same after days', () => {
  const o = { height: 40, scale: 270, time: 12, speed: 1, direction: 0 }, all = wavesOf(o), e = 0.01;
  for (let k = 0; k < 400; k++) { const x = k * 37.7 - 8000, z = -(k * 11.3), w = waveAt(all, x, z); assert.ok(Math.abs(w.y) <= 40 * 0.9, String(w.y)); if (z > -300) near(w.dx, (waveAt(all, x + e, z).y - waveAt(all, x - e, z).y) / (2 * e), 1e-4); }
  near(waveAt(all, 587, -20, { right: 587, soft: 100 }).y, 0); near(waveAt(all, 0, -50000).y, 0);
  for (const w of wavesOf({ ...o, time: 86400 * 30 })) assert.ok(w.phase >= 0 && w.phase < Math.PI * 2);
});
