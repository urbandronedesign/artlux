// Pictures that a hidden page draws: their places on the sheet, the way of each paint to the engine, and what the outputs show. The real thing: tests/interactive/scenes-real.cjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Layer, RoomFrame, WantedScene } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { frameToEngine, startMemory, toEngine } from '../src/index.ts';
import type { EngineOptions } from '../src/index.ts';
import { createScenes } from '../src/scenes.ts';
import { AREA, arrange, bounds } from '../src/sheet.ts';
import type { Box, Size } from '../src/sheet.ts';

const rng = (s: number) => () => (s = (s * 48271) % 2147483647) / 2147483647;
const want = (key: string, shown = true, width = 100, height = 50): WantedScene => ({ key, run: +key.split('/')[0]!, node: key.split('/')[1]!, width, height, shown });

test('places: never over each other, inside the sheet, and who has one keeps it as long as it can', () => {
  const r = rng(5), hit = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  let was = new Map<string, Box>(), stayed = 0, moved = 0; const all = new Map<string, Size>();
  for (let i = 0; i < 1500; i++) {
    const k = `k${Math.floor(r() * 12)}`; if (all.has(k)) all.delete(k); else all.set(k, r() < 0.2 ? { w: 3840, h: 2160 } : r() < 0.6 ? { w: 1920, h: 1080 } : { w: 16 + Math.floor(r() * 1500), h: 16 + Math.floor(r() * 1500) });
    const now = arrange([...all], was), list = [...now.values()];
    for (const [k, b] of now) { const s = all.get(k)!, r = b.w / s.w; assert.ok(r <= 1 && Math.abs(b.h - s.h * r) < 1.5); assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 8192 && b.y + b.h <= 8192); }
    const whole = bounds([...now.values()]); assert.ok(whole.w * whole.h <= AREA); assert.equal(now.size, all.size, 'room for all');
    list.forEach((a, i) => list.slice(i + 1).forEach(b => assert.ok(!hit(a, b))));
    if ([...all.values()].reduce((n, s) => n + s.w * s.h, 0) < AREA / 2) for (const [k, b] of now) assert.equal(b.w, all.get(k)!.w, 'as large as asked');
    for (const [k, b] of now) if (was.has(k)) { if (was.get(k) === b) stayed++; else moved++; }
    was = now;
  }
  assert.ok(moved < stayed / 4, `${moved} moved, ${stayed} stayed`);
  // Ten of 1080p and two of 4K.
  const many = [...Array(10)].map((_, i): [string, Size] => [`a${i}`, { w: 1920, h: 1080 }]).concat([['b', { w: 3840, h: 2160 }], ['c', { w: 3840, h: 2160 }]]), at = arrange(many, new Map()), b = bounds([...at.values()]);
  assert.equal(at.size, 12); assert.ok(b.w * b.h <= AREA); assert.equal(at.get('a3')!.w, 1920); assert.ok(at.get('b')!.w > 3840 * .7, `only the largest are smaller: ${at.get('b')!.w}`);
  const four = arrange([...Array(4)].map((_, i): [number, Size] => [i, { w: 3840, h: 2160 }]), new Map()); assert.ok([...four.values()].every(b => b.w === 3840));
});

/** A page and an engine that do what they are told. */
const stage = () => {
  let t = 1000, up = true, held = 0; const said: any[] = [], done: number[] = [];
  const s = createScenes({ now: () => t, pid: 7, send: m => { if (up) said.push(m); return up; } }); let paints = 0;
  return { s, said, done, held: () => held, at: (ms: number) => { t = ms; }, up: (v: boolean) => { up = v; if (!v) s.down(); },
    paint(width = 4000, height = 4000) { const id = ++paints; held++; s.painted({ handle: new Uint8Array([id, 1, 0, 0, 0, 0, 0, 0]), width, height, release: () => { assert.ok(!done.includes(id), 'released twice'); done.push(id); held--; } }); return id; },
    last: () => said.at(-1), free: (why = '') => s.free(said.findLast(m => m.of).n, why) };
};

test('a place is read only when the page said that it drew it, a moment before', () => {
  const g = stage(); g.s.want([want('0/a')]);
  assert.deepEqual(g.s.sheet, { n: 1, width: 100, height: 50, places: [{ key: '0/a', run: 0, node: 'a', x: 0, y: 0, w: 100, h: 50 }] });
  g.paint(); assert.equal(g.said.length, 0); g.s.drew(1); g.at(1050); g.paint(); assert.equal(g.said.length, 0); assert.equal(g.held(), 1);
  // Nothing new is painted, so the last one is taken when its time has come.
  g.at(1100); g.s.want([want('0/a')]);
  assert.deepEqual(g.last(), { type: 'scene', n: 1, pid: 7, handle: '0x0000000000000102', of: [{ key: '0/a', x: 0, y: 0, w: 100, h: 50 }] });
  assert.equal(g.s.look('0/a').there, false); g.free(); assert.equal(g.s.look('0/a').there, true); assert.equal(g.held(), 1);
  g.at(1200); g.s.want([want('0/a')]); assert.equal(g.said.length, 1, 'once');
  // A second one: the first goes on in its place. A window that has not grown yet does not have it whole.
  const two = [want('0/a'), want('0/b', false)]; g.s.want(two); assert.equal(g.s.sheet!.n, 2); assert.equal(g.s.sheet!.places[0]!.x, 0);
  g.s.drew(1); g.at(1400); g.s.want(two); g.paint(100, 50); assert.deepEqual(g.last().of.map((x: any) => x.key), ['0/a']); g.free();
  g.s.drew(2); g.at(1501); g.paint(100, 50); assert.deepEqual(g.last().of.map((x: any) => x.key), ['0/a']); g.free(); g.paint(200, 50); assert.deepEqual(g.last().of.map((x: any) => x.key), ['0/a', '0/b']);
});

test('an image that the page of the browser output keeps goes by its number, without a texture of Windows', () => {
  const g = stage(), l = [want('0/a')]; g.s.want(l); g.s.drew(1); g.at(1200);
  g.s.painted({ image: 9, width: 100, height: 50, release: () => {} });
  assert.deepEqual(g.last(), { type: 'scene', n: 1, image: 9, of: [{ key: '0/a', x: 0, y: 0, w: 100, h: 50 }] });
});

test('the page never waits for the engine: at most three images are held, the newest is the next, each is given back once', () => {
  const g = stage(), l = [want('0/a')]; g.s.want(l); g.s.drew(1); g.at(1200); g.s.want(l);
  const a = g.paint(); g.paint(); g.paint(); const d = g.paint(); assert.equal(g.said.length, 1); assert.equal(g.held(), 2); g.free(); assert.equal(g.said.length, 2); assert.equal(g.last().handle.slice(-2), `0${d}`); assert.equal(g.held(), 2); assert.ok(!g.done.includes(a), 'kept until the next has arrived');
  g.free(); assert.ok(g.done.includes(a)); assert.equal(g.held(), 1);
  // An answer that nobody waits for.
  g.s.free(99, ''); g.s.free(1, 'late'); assert.equal(g.held(), 1);
  // Of a sheet that is not wanted any more nothing stays.
  g.at(6100); g.s.drew(1); g.s.want([]); assert.notEqual(g.s.sheet, null); g.at(6300); g.s.want([]); assert.equal(g.s.sheet, null); assert.deepEqual(g.last(), { type: 'scene', key: '0/a', gone: true }); assert.equal(g.held(), 0); g.paint(); assert.equal(g.held(), 0);
});

test('an engine that starts again gets the last image, although nothing moves', () => {
  const g = stage(), l = [want('0/a')]; g.s.want(l); g.s.drew(1); g.at(1200); g.paint(); g.free(); g.paint(); g.paint();
  g.up(false); assert.equal(g.held(), 1); assert.equal(g.s.look('0/a').there, false); g.at(1300); g.s.want(l); const p = g.paint(); assert.equal(g.held(), 1);
  g.up(true); const n = g.said.length; g.at(1400); g.s.want(l); assert.equal(g.said.length, n + 1); assert.equal(g.last().handle.slice(-2), `0${p}`); g.free(); assert.equal(g.s.look('0/a').there, true);
});

test('a page that is silent: its picture stays 2 s, then it is empty and said; it comes back without a new paint', () => {
  const g = stage(), l = [want('0/a')], to = (from: number, ms: number) => { for (let t = from; t <= ms; t += 100) { g.at(t); g.s.want(l); } };
  g.s.want(l); g.s.drew(1); to(1000, 1100); g.paint(); g.free(); to(1200, 3000); assert.equal(g.s.look('0/a').there, true);
  to(3100, 3200); assert.deepEqual(g.last(), { type: 'scene', key: '0/a', gone: true }); assert.deepEqual(g.s.look('0/a'), { there: false, why: 'has stopped: its page gives no sign of life.' });
  g.s.drew(1); g.s.want(l); assert.ok(g.last().of); g.free(); assert.equal(g.s.look('0/a').there, true);
  // We were asleep ourselves: that is not its silence.
  g.at(60_000); g.s.want(l); assert.equal(g.s.look('0/a').there, true);
  // Its process ends: all is given back at once, and a new page must say that it drew.
  g.s.closed(); assert.equal(g.held(), 0); assert.equal(g.s.look('0/a').there, true); const n = g.said.length; g.at(60_100); g.paint(); g.s.want(l); assert.equal(g.said.length, n); g.s.drew(1); g.at(60_300); g.s.want(l); assert.equal(g.said.length, n + 1);
});

test('an engine that cannot take it says why, and it is tried again, not in every frame', () => {
  const g = stage(), l = [want('0/a')]; g.s.want(l); g.s.drew(1); g.at(1200); g.paint(); g.free('another graphics card'); assert.equal(g.s.look('0/a').why, 'does not reach the engine: another graphics card.');
  const n = g.said.length; g.at(1300); g.s.want(l); assert.equal(g.said.length, n); g.at(2201); g.s.drew(1); g.s.want(l); assert.equal(g.said.length, n + 1); g.free(); assert.deepEqual(g.s.look('0/a'), { there: true, why: '' });
});

test('on the outputs: transparent on black alone, on others not; empty while it is not there; no document when it comes on others', () => {
  const p = autumn(); let is = { there: false, why: '' }; const o: EngineOptions = { media: f => ({ path: `C:/p/${f}`, kind: 'image', alpha: false }), can: ['pieces', 'mask', 'live', 'scene'], scenes: () => is };
  const scene = (opacity: number, over?: true): Layer => ({ key: 'scene:0/a', picture: { kind: 'scene', run: 0, node: 'a', width: 200, height: 100 }, opacity, ...over && { over } }), below: Layer = { key: 'image:a.jpg', picture: { kind: 'image', file: 'a.jpg' }, opacity: 1 };
  const play = (o: EngineOptions) => { const base = toEngine(p, o); let m = startMemory(), doc: any = null; return (now: number, wall: Layer[]) => { const f: RoomFrame = { t: 0, screens: { wall }, strips: { strip: [] }, problems: [] }, r = frameToEngine(base, m, f, now, o); m = r.memory; if (r.doc) doc = r.doc.doc; return { layers: doc.sources['screen:wall'].layers.map((l: any) => [l.key.startsWith('layer:colour') ? 'colour' : l.key, (r.tick.comp as any)['screen:wall'][l.key], l.blend]), source: doc.sources['layer:scene:0/a'], fresh: !!r.doc, said: r.problems.map(x => x.text) }; }; };
  const go = play(o); let r = go(0, [below, scene(0.5, true)]);
  assert.deepEqual(r.source, { kind: 'scene', name: '0/a' }); assert.deepEqual(r.layers, [['layer:image:a.jpg', 1, 'normal'], ['layer:scene:0/a', 0.5, 'normal']]); assert.deepEqual(r.said, []);
  is = { there: false, why: 'has stopped.' }; assert.deepEqual(go(10, [below, scene(0.5, true)]).said, ['A drawn picture (3D, 2D, shader) has stopped. Its layer is empty until it comes.']); assert.deepEqual(go(15, [below, scene(0, true)]).said, []);
  is = { there: true, why: '' }; r = go(20, [below, scene(1, true)]); assert.equal(r.fresh, false); assert.deepEqual(r.said, []);
  assert.deepEqual(go(30, [scene(0.5)]).layers, [['colour', 0.5, 'normal'], ['layer:scene:0/a', 0.5, 'add']]);
  // An engine of before.
  r = play({ ...o, can: ['pieces', 'mask', 'live'] })(0, [below, scene(1, true)]); assert.deepEqual(r.layers, [['layer:image:a.jpg', 1, 'normal']]); assert.deepEqual(r.said, ['This engine cannot show a drawn picture (3D, 2D, shader): nothing there.']);
});
