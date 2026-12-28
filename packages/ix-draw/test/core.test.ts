// The core without a graphics card: what is kept, and where a finger on a filter or a mix lies on the pictures in it. In the real thing: test/three-d-real.cjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRAW, type Picture, type Value } from '@artlux/ix-contracts';
import { partsOf, THROUGH, under } from '../src/core/picture.ts';
import { Targets, weight } from '../src/core/targets.ts';
import { Files, floats } from '../src/core/files.ts';
import * as THREE from 'three';

const near = (a: { x: number; y: number } | undefined, x: number, y: number) => assert.ok(a && Math.abs(a.x - x) < 1e-6 && Math.abs(a.y - y) < 1e-6, `${JSON.stringify(a)} is not ${x}, ${y}`);
const pic = (node: string): Picture => ({ kind: 'scene', run: 0, node }), move = (x: number, z: number, s = 1) => ({ kind: 'transform' as const, m: [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, 0, z, 1] });

test('the pool: dragging a size keeps a bounded amount, the oldest goes first, and the steps of this image stay', () => {
  const p = new Targets(10e6), gone: number[] = [];
  for (let i = 0; i < 60; i++) { const t = p.take(1000 + i, 1000), s = p.step(500 + i, 1000, { half: true }); t.addEventListener('dispose', () => gone.push(i)); p.give(t); p.end(); assert.ok((p as unknown as { bytes: number }).bytes <= 10e6 + weight(s), `image ${i}`); }
  assert.ok(gone.length > 50); assert.deepEqual(gone, gone.slice().sort((a, b) => a - b));
  // More steps than the limit, the same in each image: they are not made again.
  const q = new Targets(1e6), many = () => { const l = Array.from({ length: 8 }, () => q.step(1000, 1000)); q.end(); return new Set(l); }, a = many(), b = many(); assert.deepEqual([...b].filter(t => !a.has(t)), []);
});
test('a broken picture is said, and its good parts stay', () => {
  const good = pic('a'), wrong = (p: unknown) => { const r = partsOf(p as Picture); return [r.parts.length, r.wrong]; };
  assert.deepEqual(wrong({ kind: 'stack' }), [0, true]); assert.deepEqual(wrong({ kind: 'stack', layers: [null, { picture: good, opacity: 1 }] }), [1, true]); assert.deepEqual(wrong({ kind: 'placed', picture: good }), [0, true]); assert.deepEqual(wrong({ kind: 'fill', colour: { r: NaN, g: 1, b: 1 } }), [0, true]);
  assert.deepEqual(wrong({ kind: 'mix', a: 5, b: good, amount: NaN }), [1, true]); assert.deepEqual(wrong({ kind: 'mix', a: null, b: good, amount: 1 }), [1, false]); assert.deepEqual(wrong({ kind: 'stack', layers: [] }), [0, false]);
});
test('a finger follows the picture through Crop, Kaleidoscope, Blend and Dissolve', () => {
  const go = (use: string, i: Record<string, Value>, x: number, y: number, wide = 1.6, other = wide) => THROUGH[`artlux/${use}@1`]!({ ...Object.fromEntries(DRAW[`artlux/${use}@1`]!.in.map(p => [p.name, p.value])), ...i } as Record<string, Value>, { x, y }, wide, other);
  near(go('transform-fx', { X: -300 }, 0, 0)[0]!.at, -300, 0); near(go('transform-fx', { Y: 100, Zoom: 2 }, 100, 50)[0]!.at, 50, 125); near(go('transform-fx', { Turn: 90 }, 100, 0)[0]!.at, 0, -100);
  assert.deepEqual(go('transform-fx', { X: -700 }, -300, 0), [], 'beside the picture there is nothing'); near(go('transform-fx', { X: -700, Outside: 'Repeat' }, -300, 0)[0]!.at, 600, 0); near(go('transform-fx', { X: -700, Outside: 'Mirror' }, -300, 0)[0]!.at, -600, 0);
  near(go('kaleidoscope-fx', {}, 0, -200)[0]!.at, 0, -200); near(go('kaleidoscope-fx', { Slices: 2 }, 0, 200)[0]!.at, 0, -200);
  assert.deepEqual(go('blend-fx', {}, 10, 20).map(p => p.pin), ['Picture 2', 'Picture']); near(go('blend-fx', {}, 100, 100, 1, 0.5)[0]!.at, 50, 50); assert.deepEqual(go('blend-fx', { Fader: 0 }, 0, 0).map(p => p.pin), ['Picture']); assert.deepEqual(go('dissolve-fx', { Fader: 0.3 }, 0, 0).map(p => p.pin), ['Picture', 'Picture 2']);
});
test('a finger on a mix: the larger part of a fade, the upper layer of a stack, and where a Transform put it', () => {
  const a = pic('a'), b = pic('b'), size = (p: Picture) => (p as { node: string }).node === 'a' ? { w: 160, h: 90 } : { w: 100, h: 100 }, go = (p: Picture, x: number, y: number) => under(p, { x, y }, { w: 160, h: 90 }, size).map(r => [(r.picture as { node: string }).node, Math.round(r.at.x), Math.round(r.at.y)]);
  assert.deepEqual(go({ kind: 'mix', a, b, amount: 0.3 }, 10, 20), [['a', 10, 20]]); assert.deepEqual(go({ kind: 'mix', a, b, amount: 0.6 }, 10, 20), [['b', 10, 20]]); assert.deepEqual(go({ kind: 'mix', a: null, b, amount: 0.2 }, 0, 0), []);
  assert.deepEqual(go({ kind: 'stack', layers: [{ picture: a, opacity: 1 }, { picture: b, opacity: 1 }] }, 0, 0), [['b', 0, 0], ['a', 0, 0]]); assert.deepEqual(go({ kind: 'stack', layers: [{ picture: a, opacity: 1 }, { picture: b, opacity: 0 }] }, 0, 0), [['a', 0, 0]]);
  assert.deepEqual(go({ kind: 'placed', picture: a, transform: move(100, 50, 0.5) }, 150, 100), [['a', 100, 100]]); assert.deepEqual(go({ kind: 'placed', picture: b, transform: move(0, 0) }, 700, 0), [], 'beside a square there is nothing');
});

test('the pool: what is given back in the middle of an image is taken again, and only once', () => {
  const p = new Targets(), before = p.lentNow, a = p.step(64, 64), b = p.step(64, 64); a.scissorTest = true; p.done(a.texture); assert.equal(p.lentNow, before + 1);
  const c = p.step(64, 64); assert.equal(c, a); assert.equal(c.scissorTest, false); p.done(b.texture); p.done(b.texture);
  const d = p.step(64, 64), e = p.step(64, 64); assert.equal(d, b); assert.notEqual(e, a); assert.notEqual(e, b);
  p.back(before); assert.equal(p.lentNow, before); p.end(); p.dispose();
});

test('a model: whole numbers become floats, or Direct3D writes the shader anew in the first drawing; what is normalized stays', () => {
  const g = new THREE.BufferGeometry(), colour = new THREE.BufferAttribute(new Uint8Array([255, 0, 128, 255]), 4, true), place = new THREE.BufferAttribute(new Float32Array([1, 2, 3]), 3);
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array([0, 7, 200, 3]), 4)); g.setAttribute('color', colour); g.setAttribute('position', place);
  const mixed = new THREE.InterleavedBuffer(new Uint16Array([9, 1, 300, 9]), 4); g.setAttribute('joint', new THREE.InterleavedBufferAttribute(mixed, 2, 1));
  floats(new THREE.Group().add(new THREE.Mesh(g)));
  const s = g.getAttribute('skinIndex'); assert.ok(s.array instanceof Float32Array); assert.deepEqual([...s.array], [0, 7, 200, 3]); assert.deepEqual([...g.getAttribute('joint').array], [1, 300]);
  assert.equal(g.getAttribute('color'), colour); assert.equal(g.getAttribute('position'), place);
});
test('after the graphics context was lost, files are still prepared beforehand', async () => {
  const came: string[] = [], f = new Files(async () => new TextEncoder().encode('x'), id => came.push(id)), soon = () => new Promise(r => setTimeout(r, 50));
  f.ask('a', 'text', true); await Promise.resolve(); await Promise.resolve();
  // Its turn is set, and has not come.
  f.dispose(); f.ask('b', 'text', true); await soon();
  assert.deepEqual(came, ['text b']);
});
