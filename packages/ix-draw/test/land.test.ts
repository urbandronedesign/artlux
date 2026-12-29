// The form of the land on the processor: the same for the same seed, on every system; no step in it; and its layers say how finely they can be seen. That the card says the same is in land-real.cjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type * as THREE from 'three';
import { Pictures } from '../src/sdf/land-pictures.ts';
import { groundAt, LAND, LAND_FRAMES, LAND_KINDS, landAt, landKept, landPlan, type LandForm } from '@artlux/ix-contracts';

const places = Array.from({ length: 400 }, (_, k) => [(k * 7919 % 20011 - 10005) * 1.37, (k * 104729 % 20011 - 10005) * 1.61] as const), form = (kind: LandForm['kind'], seed = 1): LandForm => ({ ...LAND.form, kind, seed });
test('land: the same seed is the same land, another seed another', () => {
  for (const kind of LAND_KINDS) {
    const a = landPlan(form(kind, 5)), b = landPlan({ ...form(kind, 5) }), c = landPlan(form(kind, 6)); let other = 0; assert.equal(a, b, 'and it is counted once');
    for (const [x, z] of places) { const h = landAt(a, x, z, 1); for (const v of Object.values(h)) assert.ok(Number.isFinite(v)); if (Math.abs(h.h1 - landAt(c, x, z, 1).h1) > 1) other++; }
    assert.ok(other > places.length * 0.8, `${kind}: ${other}`);
  }
});
test('land: these heights stay as they are, or saved projects would get another land', () => {
  const at = Object.fromEntries(LAND_KINDS.map(kind => [kind, [[0, 0], [1234.5, -777], [100000, 50000]].map(([x, z]) => +(groundAt({ ...LAND, form: form(kind) }, x!, z!, 1).y.toFixed(2)) || 0)]));
  assert.deepEqual(at, GOLD);
});
test('land: no step in the height, near to each other means nearly as high; before the rain as after it', () => {
  for (const kind of LAND_KINDS) { const p = landPlan(form(kind)); for (const [x, z] of places) { const a = landAt(p, x, z, 1), b = landAt(p, x + 0.01, z, 1); assert.ok(Math.abs(a.h0 - b.h0) < 0.25 && Math.abs(a.h1 - b.h1) < 0.25, `${kind} at ${x} ${z}`); } }
});
test('land: what is finer than the places can tell is left out, slowly', () => {
  const p = landPlan(LAND.form); for (let i = 0; i < LAND_FRAMES; i++) { assert.equal(landKept(p, i, p.long[i]! / 2), 0); assert.equal(landKept(p, i, p.long[i]! / 5), 1); }
});
test('land: the plan that is used stays, whoever else comes', () => {
  const a = landPlan(LAND.form); for (let i = 0; i < 30; i++) { landPlan(form('hills', 500 + i)); assert.equal(landPlan(LAND.form), a); }
});
test('land: an eye out of all measure, or nowhere, ends the count of pages and leaves good numbers', () => {
  const r = { getRenderTarget: () => null, setRenderTarget() {}, render() {}, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, shadowMap: {} } as unknown as THREE.WebGLRenderer, p = new Pictures(landPlan(LAND.form), { step: 1, levels: 6, size: 1024 });
  for (const x of [1e9, 3e18, -1e22, 1e300, Infinity, -Infinity, NaN]) { const was = p.made; p.all(r, x, -x); assert.ok(p.made - was <= 6 * 64 && p.due === 0, `${x}`); assert.ok(p.reach.every(Number.isFinite), `${x}`); }
  p.all(r, 0, 0); assert.equal(p.due, 0); p.dispose();
});
const GOLD = { hills: [0, -14.31, -214.66], mountains: [-0.06, 335.96, -80.9], dunes: [0, -93.47, -141.01], islands: [-1.53, 133.33, -182.55], canyon: [0, -14.63, 6.96] };
