// A picture with a Transform on a screen: the six numbers, the black, and that nothing but the tick changes while it moves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Layer, Transform } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { frameToEngine, startMemory, toEngine } from '../src/index.ts';
import type { EngineOptions, Media } from '../src/index.ts';
import { placeOf } from '../src/place.ts';
import { filmFailed, filmIsReady } from '../src/translate.ts';

const media = (file: string): Media => ({ path: `C:/p/${file}`, kind: file.endsWith('.mp4') ? 'mp4' : 'image', alpha: file.endsWith('.png') });
/** What the nodes Transform (SRT) 2D and 3D give, by their own formula (ix-graph, `srt`): clockwise, 0 as a size is a millionth. */
const node = (set: Record<string, number>, use = '2d'): Transform => {
  const v = (k: string, d = 0) => set[k] ?? d, size = (x: number) => Math.abs(x) < 1e-6 ? 1e-6 : x, cs = (d: number) => [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)] as const, flat = use === '2d';
  const [cx, nx] = cs(v('Rotate X')), [cy, ny] = cs(flat ? v('Rotation') : v('Rotate Y')), [cz, nz] = cs(v('Rotate Z')), a = size(v('Scale X', 1)), b = flat ? 1 : size(v('Scale Y', 1)), c = size(flat ? v('Scale Y', 1) : v('Scale Z', 1));
  return { kind: 'transform', m: [(cy * cz - ny * nx * nz) * a, -cx * nz * a, (ny * cz + cy * nx * nz) * a, 0, (cy * nz + ny * nx * cz) * b, cx * cz * b, (ny * nz - cy * nx * cz) * b, 0, -ny * cx * c, nx * c, cy * cx * c, 0, v('Translate X'), flat ? 0 : v('Translate Y'), flat ? v('Translate Y') : v('Translate Z'), 1] };
};
const image = (file: string, transform?: Transform, opacity = 1): Layer => ({ key: `image:${file}`, picture: { kind: 'image', file }, opacity, ...transform && { transform } });
const film = (file: string, transform?: Transform, opacity = 1): Layer => ({ key: `film:${file}`, picture: { kind: 'film', player: file, file, time: 0, playing: true }, opacity, ...transform && { transform } });
const stage = (o: Partial<EngineOptions> = {}, strip = false) => { const p = autumn(); if (!strip) delete p.room.outputs.strip; Object.assign(p.room.outputs.wall!, { width: 1920, height: 1080 }); const all = { media, ...o }, base = toEngine(p, all); let m = startMemory(), docs = 0, doc: any; return { get doc() { return doc; }, get docs() { return docs; }, ready: (f: string) => { m = filmIsReady(m, `layer:film:${f}`, `C:/p/${f}`); }, send(t: number, layers: Layer[]) { const r = frameToEngine(base, m, { t, screens: { wall: layers }, strips: {}, problems: [] }, t, all); m = r.memory; if (r.doc) { docs++; doc = r.doc.doc; } return r.tick as any; } }; };
const round = (a: number[]) => a.map(v => Math.round(v * 1e6) / 1e6 + 0);

test('the six numbers: a turn is clockwise, down is down, 1000 units are the height, whatever the resolution', () => {
  const s = stage(), at = (t: Transform) => round(s.send(0, [image('a.jpg', t)]).compPlace['screen:wall']['layer:image:a.jpg']);
  assert.deepEqual(at(node({ 'Translate X': 250, 'Translate Y': 100 })), [1, 0, 0, 1, 270, 108]);
  // x' = a·x + c·y, y' = b·x + d·y: turned by 90 the right edge (1, 0) goes down (0, 1).
  assert.deepEqual(at(node({ Rotation: 90, 'Scale X': 2, 'Scale Y': 3 })), [0, 2, -3, 0, 0, 0]);
  assert.deepEqual(at(node({ 'Rotate Y': 90, 'Translate X': 500, 'Translate Y': 9999, 'Translate Z': -500 }, '3d')), [0, 1, -1, 0, 540, -540]);
  // Seen from above, a tilt only makes it narrower.
  assert.deepEqual(at(node({ 'Rotate X': 60 }, '3d')), [1, 0, 0, 0.5, 0, 0]);
  assert.deepEqual([1080, 2160].map(h => (placeOf(node({ 'Translate Y': 100 }).m, h) as number[])[5]), [108, 216]);
});

test('black lies behind it on the whole screen, unmoved, so a small picture dims what it replaces', () => {
  const s = stage(), t = s.send(0, [image('back.jpg'), image('a.jpg', node({ 'Scale X': 0.5, 'Scale Y': 0.5 }), 0.4)]), l = s.doc.sources['screen:wall'].layers.map((x: any) => [x.key.replace(/\d+$/, ''), x.blend]);
  assert.deepEqual(l, [['layer:image:back.jpg', 'normal'], ['layer:colour', 'normal'], ['layer:image:a.jpg', 'add']]); const black = s.doc.sources['screen:wall'].layers[1].key;
  assert.deepEqual(t.shader[black].in, [[0, 0, 0, 1]]); assert.equal(t.comp['screen:wall'][black], 0.4); assert.equal(t.comp['screen:wall']['layer:image:a.jpg'], 0.4); assert.deepEqual(Object.keys(t.compPlace['screen:wall']), ['layer:image:a.jpg']);
  // A plain colour has a place too, and a black of its own.
  const f = stage(), u = f.send(0, [{ key: 'fill:one', picture: { kind: 'fill', colour: { r: 1, g: 0, b: 0 } }, opacity: 1, transform: node({ 'Translate X': 100 }) }]), [b, c] = f.doc.sources['screen:wall'].layers.map((x: any) => x.key); assert.deepEqual(u.shader[b].in[0], [0, 0, 0, 1]); assert.deepEqual(u.shader[c].in[0], [1, 0, 0, 1]); assert.deepEqual(Object.keys(u.compPlace['screen:wall']), [c]);
});

test('at rest it is not named; moving and resting make no new document; `compPlace` is there from the first tick', () => {
  const s = stage(); assert.deepEqual(s.send(0, []).compPlace, {}); const n = s.docs;
  assert.deepEqual(s.send(16, [image('a.jpg')]).compPlace, {}); assert.equal(s.docs, n + 1);
  for (let i = 0; i <= 60; i++) { const t = s.send(32 + i * 16, [image('a.jpg', node({ 'Translate X': i % 20, Rotation: i % 20 }))]); assert.equal(Object.keys(t.compPlace).length, i % 20 ? 1 : 0, `${i}`); }
  assert.equal(s.docs, n + 2); assert.deepEqual(stage({}, true).send(0, []).compPlace, {});
});

test('no size, huge numbers, NaN: never on the wire, the picture is not seen, its film stays open', () => {
  const s = stage(), m = (f: (m: number[]) => void): Transform => { const t = node({}), n = [...t.m]; f(n); return { kind: 'transform', m: n }; };
  for (const t of [node({ 'Scale X': 0 }), node({ 'Scale X': 1e300 }), node({ 'Translate X': -1e300 }), m(n => { n[0] = NaN; }), m(n => { n[14] = Infinity; }), m(n => { n.fill(0); })]) {
    const r = s.send(0, [film('a.mp4', t)]); assert.deepEqual(r.compPlace, {}); assert.equal(r.comp['screen:wall']['layer:film:a.mp4'], 0); assert.ok(!/null/.test(JSON.stringify(r))); assert.ok(s.doc.sources['layer:film:a.mp4']);
  }
});

test('the old picture under a film that opens goes on moving while it is listed', () => {
  const s = stage(); s.send(0, [image('a.jpg', node({ 'Translate X': 100 }))]); const t = s.send(16, [image('a.jpg', node({ 'Translate X': 200 }), 0), film('b.mp4')]);
  assert.equal(t.comp['screen:wall']['layer:image:a.jpg'], 1); assert.equal(t.compPlace['screen:wall']['layer:image:a.jpg'][4], 216);
});

test('a moved film that opens hides nothing: its black comes with its first picture, or when the wait is over', () => {
  const s = stage(), small = node({ 'Scale X': 0.5, 'Scale Y': 0.5 }), name = (k: string) => k.replace(/^(layer:colour)\d+$/, '$1');
  s.send(0, [image('back.jpg')]);
  const seen = (t: number) => { const c = s.send(t, [film('a.mp4', small)]).comp['screen:wall']; return Object.fromEntries(Object.entries(c).map(([k, v]) => [name(k), v])); };
  assert.deepEqual(seen(10), { 'layer:image:back.jpg': 1, 'layer:colour': 0, 'layer:film:a.mp4': 1 });
  s.ready('a.mp4'); assert.equal(seen(20)['layer:colour'], 1);
  const w = stage(); w.send(0, [image('back.jpg')]); w.send(10, [film('a.mp4', small)]); const late = w.send(60000, [film('a.mp4', small)]).comp['screen:wall']; assert.deepEqual(Object.values(late), [1, 1]);
});
test('a film that comes after a failure is no longer said to fail', () => {
  const m = filmFailed(filmFailed(startMemory(), 'layer:a', 'x.mp4', 'busy'), 'layer:b', 'y.mp4', 'broken'), r = filmIsReady(m, 'layer:a', 'x.mp4');
  assert.deepEqual([...r.failed.keys()], ['layer:b|y.mp4']); assert.ok(r.ready.has('layer:a|x.mp4'));
});
