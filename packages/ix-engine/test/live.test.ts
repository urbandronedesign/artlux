// Layers that lie on others, and live feeds: what the engine is told. The real engine: tests/interactive/tracks-real.mts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Layer, Output, RoomFrame } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { frameToEngine, startMemory, startRoomEngine, toEngine } from '../src/index.ts';
import type { EngineOptions, Media } from '../src/index.ts';
import { feedIs, filmIsReady } from '../src/translate.ts';
import { stage } from './help.ts';

const media = (file: string): Media | string => file.startsWith('gone') ? `${file} is missing: black there.` : { path: `C:/p/${file}`, kind: file.endsWith('.mp4') ? 'mp4' : 'image', alpha: file.endsWith('.png') };
const film = (file: string, opacity = 1, over?: true): Layer => ({ key: `film:${file}`, picture: { kind: 'film', player: file, file, time: 0, playing: true }, opacity, ...over && { over } });
const image = (file: string, opacity = 1, over?: true): Layer => ({ key: `image:${file}`, picture: { kind: 'image', file }, opacity, ...over && { over } });
const live = (source: string, opacity = 1, over?: true, from: 'ndi' | 'spout' = 'spout'): Layer => ({ key: `live:${from}/${source}`, picture: { kind: 'live', from, source }, opacity, ...over && { over } });
const moved = (l: Layer): Layer => ({ ...l, transform: { kind: 'transform', m: [0.5, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 1] } });
type Out = Record<string, Layer[]>;
const player = (more: Partial<EngineOptions> = {}) => {
  const o: EngineOptions = { media, can: ['pieces', 'mask', 'live'], ...more }, p = autumn(); Object.assign(p.room.outputs.strip as Extract<Output, { kind: 'strip' }>, { count: 2 });
  const base = toEngine(p, o); let m = startMemory(), doc: any = null;
  return { ready: (key: string, file: string) => { m = filmIsReady(m, `layer:${key}`, `C:/p/${file}`); }, feed: (key: string, there: boolean, why = '') => { m = feedIs(m, `layer:${key}`, there, why); },
    send(now: number, { wall = [], side = [], strip }: Out) {
      const f: RoomFrame = { t: 0, screens: { wall, side }, strips: { strip: [9, 9, 9, 9, 9, 9] }, problems: [], ...strip && { sampled: { strip: { layers: strip, from: { x: 0, y: 0.5 }, to: { x: 1, y: 0.5 }, width: 0 } } } }, r = frameToEngine(base, m, f, now, o); m = r.memory; if (r.doc) doc = r.doc.doc;
      const t = r.tick as any, on = (s: string): [string, number, string][] => doc.sources[s].layers.map((l: any) => [l.key.startsWith('layer:colour') ? 'colour' : l.key.slice(6), +t.comp[s][l.key].toFixed(6), l.blend]);
      return { new: !!r.doc, doc, t, on, wall: on('screen:wall'), strip: strip && on('strip:strip:0'), a: t.over?.['strip:0'], feeds: Object.entries(doc.sources).filter(([, s]: any) => s.kind === 'spout' || s.kind === 'ndi').map(([k, s]: any) => `${k} ${s.kind} ${s.name}`), said: r.problems.map(x => `${x.output} ${x.text}`) };
    } };
};

test('what lies on others has no black under it, also moved; the lowest one has', () => {
  const p = player();
  assert.deepEqual(p.send(0, { wall: [image('a.png'), image('b.png', 0.5, true), moved(image('c.jpg', 1, true))] }).wall, [['colour', 1, 'normal'], ['image:a.png', 1, 'add'], ['image:b.png', 0.5, 'normal'], ['image:c.jpg', 1, 'normal']]);
  // A file that cannot be shown: on others it is an empty layer, alone it is black.
  const r = p.send(16, { wall: [image('a.jpg'), image('gone.png', 1, true)] }); assert.deepEqual(r.wall, [['image:a.jpg', 1, 'normal']]); assert.deepEqual(r.said, ['wall gone.png is missing: nothing there.']);
  assert.deepEqual(p.send(32, { wall: [image('gone.png')] }).wall, [['colour', 1, 'normal']]);
});

test('a feed is one source, on however many outputs, and its layer needs no document to fade', () => {
  const p = player(), all = (o: number) => ({ wall: [film('a.mp4'), live('Cam', o, true)], side: [moved(live('Cam', 1, undefined))], strip: [live('Cam', 1), live('X (Y)', 0.5, true, 'ndi')] }), r = p.send(0, all(0));
  assert.deepEqual(r.feeds, ['layer:live:spout/Cam spout Cam', 'layer:live:ndi/X (Y) ndi X (Y)']); assert.deepEqual(r.wall.at(-1), ['live:spout/Cam', 0, 'normal']);
  assert.equal(p.send(16, all(0.5)).new, false); assert.deepEqual(r.said, []);
});

test('a receiver stays 10 s after its last clip, and one that is wanted again meanwhile is the same', () => {
  const p = player(), on = { wall: [live('Cam')] }, off = { wall: [image('a.jpg')] };
  p.send(0, on); assert.equal(p.send(16, off).feeds.length, 1); assert.equal(p.send(9000, off).feeds.length, 1); assert.equal(p.send(9500, on).feeds.length, 1);
  assert.equal(p.send(19_000, off).feeds.length, 1); assert.equal(p.send(19_499, off).new, false); const r = p.send(19_501, off); assert.deepEqual([r.feeds.length, r.new], [0, true]);
});

test('a feed that is not there is said while it would be seen, and never waited for', () => {
  const p = player(), at = (o: number) => ({ wall: [film('a.mp4'), live('Cam', o, true)], strip: [live('Cam', o)] });
  p.send(0, at(1)); p.feed('live:spout/Cam', false, 'nobody sends');
  const r = p.send(16, at(1)); assert.deepEqual(r.said, ['wall "Cam" (Spout) is not there: nobody sends. Its layer is empty until it comes.', 'strip "Cam" (Spout) is not there: nobody sends. Its layer is empty until it comes.']);
  assert.deepEqual(r.wall.map(l => l[0]), ['film:a.mp4', 'live:spout/Cam']); assert.deepEqual(p.send(32, at(0)).said, []);
  p.feed('live:spout/Cam', true); assert.deepEqual(p.send(48, at(1)).said, []);
  assert.match(player().send(0, { wall: [live(' ')] }).said.join(), /no sender chosen: nothing there/); assert.deepEqual(player().send(0, { wall: [live('')] }).wall, []);
  const old = player({ can: ['pieces', 'mask'] }).send(0, { wall: [image('a.jpg'), live('Cam', 1, true)] }); assert.deepEqual([old.feeds, old.wall.length], [[], 1]); assert.match(old.said.join(), /This engine cannot show live feeds/);
});

test('a film that was listed before its turn: a cut is a cut, on a screen and on a strip', () => {
  const p = player(), at = (a: number, b: number) => { const l = [film('b.mp4', b), film('a.mp4', a)]; return { wall: l, strip: l }; };
  p.send(0, at(1, 0)); p.ready('film:a.mp4', 'a.mp4'); p.send(1000, at(1, 0)); p.ready('film:b.mp4', 'b.mp4'); p.send(1984, at(1, 0));
  const r = p.send(2000, at(0, 1)); assert.deepEqual(r.wall.filter(l => l[1] > 0), [['film:b.mp4', 1, 'normal']]); assert.deepEqual([r.strip!.filter(l => l[1] > 0), r.a], [[['film:b.mp4', 1, 'normal']], 1]);
  // Where the author jumps to a film nobody expected, what was there stays until its first picture.
  const far = { wall: [film('c.mp4')], strip: [film('c.mp4')] }, j = p.send(2016, far); assert.deepEqual([j.wall, j.strip], [[['film:b.mp4', 1, 'normal'], ['film:c.mp4', 1, 'normal']], [['film:b.mp4', 1, 'normal'], ['film:c.mp4', 0, 'normal']]]);
  p.ready('film:c.mp4', 'c.mp4'); const k = p.send(2100, far); assert.deepEqual([k.wall, k.strip], [[['film:c.mp4', 1, 'normal']], [['film:c.mp4', 1, 'normal']]]);
});

test('a strip sees through what has holes: the film below keeps its light, and beside all of them the colour', () => {
  const p = player(), l = [film('a.mp4', 0.5), image('t.png', 1, true), live('Cam', 0.25, true)]; p.send(0, { strip: l }); p.ready('film:a.mp4', 'a.mp4'); p.send(16, { strip: l });
  const r = p.send(32, { strip: l }); assert.deepEqual([r.strip, r.a], [[['film:a.mp4', 0.5, 'normal'], ['image:t.png', 1, 'normal'], ['live:spout/Cam', 0.25, 'normal']], 1]); assert.deepEqual(r.t.lights['strip:0'], [9, 9, 9, 9, 9, 9]);
  // One of them moved: those that lie on nothing are added, the others still lie on them.
  assert.deepEqual(p.send(48, { strip: [film('a.mp4'), moved(image('t.png', 1, true))] }).strip, [['film:a.mp4', 1, 'add'], ['image:t.png', 1, 'normal']]);
});

test('a strip: a film in front that is still opening leaves the film below as it is; in a cut on its own track the old one waits in its place', () => {
  const p = player(); p.send(0, { strip: [film('a.mp4')] }); p.ready('film:a.mp4', 'a.mp4'); p.send(16, { strip: [film('a.mp4')] });
  const two = [film('a.mp4'), film('b.mp4', 1, true)]; assert.deepEqual(p.send(32, { strip: two }).strip!.filter(l => l[1] > 0), [['film:a.mp4', 1, 'normal']]);
  p.ready('film:b.mp4', 'b.mp4'); assert.deepEqual(p.send(48, { strip: two }).strip!.filter(l => l[1] > 0).at(-1), ['film:b.mp4', 1, 'normal']);
  const r = p.send(64, { strip: [film('a.mp4'), film('c.mp4', 1, true), image('t.png', 0.5, true)] }).strip!; assert.deepEqual(r.filter(l => l[0] !== 'film:a.mp4' && l[1] > 0), [['film:b.mp4', 1, 'normal'], ['image:t.png', 0.5, 'normal']]);
});

test('the engine tells of a feed, and the room says it', () => {
  const s = stage(), r = startRoomEngine({ ...s.options, folder: '.' }), p = autumn(), f: RoomFrame = { t: 0, screens: { wall: [live('Cam')], side: [] }, strips: {}, problems: [] };
  r.show(p, f); s.now().say({ type: 'hello', adapter: 'x', pid: 1, can: ['pieces', 'mask', 'live'] }); const said = () => r.show(p, f).map(x => x.text).join();
  assert.equal(said(), ''); s.now().say({ type: 'feed', key: 'layer:live:spout/Cam', name: 'Cam', there: false, text: 'nobody sends' }); assert.match(said(), /"Cam" \(Spout\) is not there: nobody sends/); assert.match(said(), /not there/);
  s.now().say({ type: 'feed', key: 'layer:live:spout/Cam', name: 'Cam', there: true, text: '' }); assert.equal(said(), ''); void r.stop();
});
