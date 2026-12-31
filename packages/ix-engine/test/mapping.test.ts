import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Layer, Mapping, Piece, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { frameToEngine, startMemory, startRoomEngine, toEngine } from '../src/index.ts';
import type { EngineOptions } from '../src/index.ts';
import { Fake, Hand } from './help.ts';

const displays = { wall: { x: 0, y: 0, width: 1024, height: 768 } }, media = (f: string) => ({ path: `C:/p/${f}`, kind: 'image' as const, alpha: false });
const corners: Mapping['cornerPin'] = { tl: [0.1, 0.05], tr: [0.9, 0], br: [1, 0.95], bl: [0, 1] };
const full: Mapping = { cornerPin: corners, warp: { points: Array.from({ length: 16 }, (_, i) => [i % 4 / 3, Math.floor(i / 4) / 3 * 0.9]) }, softEdge: { left: 0.1, right: 0, top: 0, bottom: 0.2, gamma: 1.8 }, gamma: 1.2, colorGain: [1, 0.9, 0.8], blackLift: [0.01, 0, 0.02] };
const mapped = (m?: Mapping): Project => { const p = autumn(); if (m) (p.room.outputs.wall as { mapping?: Mapping }).mapping = m; return p; };
const sent = (m?: Mapping, more: Partial<EngineOptions> = {}) => (toEngine(mapped(m), { media, displays, ...more }).fixed as any).projectors[0];

test('the same numbers in, the same words to the engine as from ArtLux Show', () => {
  // Show's own two pieces of code, taken out of its file: when they change there, this says so.
  const src = readFileSync(new URL('../../../src/renderer/engine/nativeLink.ts', import.meta.url), 'utf8').replace(/\r/g, ''), f = /function effectiveOutput\(o: ProjectorOutput\) \{[\s\S]*?\n\}/.exec(src), out = /output: (\(\(\{ blend: _b, \.\.\.x \}\) => x\)\(effectiveOutput\(o\)\)),/.exec(src);
  assert.ok(f && out, 'Show makes its message in another way now: look again');
  const show = new Function('o', `${stripTypeScriptTypes(`const projHw = new Set<string>(); ${f[0]} const say = (o: ProjectorOutput) => JSON.stringify(${out[1]});`)} return say(o);`) as (o: object) => string;
  const { softEdge: _, ...some } = full;
  for (const m of [full, { cornerPin: corners }, { ...some, warp: null }] as Mapping[]) assert.deepEqual(JSON.parse(JSON.stringify(sent(m).output)), JSON.parse(show({ surfaceId: 's', name: 'x', enabled: true, displayId: 1, hwWarp: true, ...m })));
});

test('without a mapping nothing changes; a mask goes to an engine that knows it, and is said to another', () => {
  assert.deepEqual(sent().output, {}); assert.ok(!('baked' in sent()));
  const m = { ...full, projMask: { polys: [[[0, 0], [1, 0], [1, 1]]] as [number, number][][] } }; assert.deepEqual(sent(m).output, { ...sent(full).output, projMask: m.projMask }); assert.deepEqual(sent(m, { can: [] }).output, sent(full).output);
  assert.match(toEngine(mapped(m), { media, displays, can: [] }).problems[0]!.text, /cannot draw masks/); assert.deepEqual(toEngine(mapped(m), { media, displays, can: ['mask'] }).problems, []);
});

test('it holds at every size: only the places and the pixels of the window change', () => {
  const p = mapped(full), other = toEngine(p, { media, displays: { wall: { x: 1920, y: 0, width: 3840, height: 2160 } } }).fixed as any; assert.deepEqual(other.projectors[0].output, sent(full).output);
});

const image: Layer = { key: 'image:a.png', picture: { kind: 'image', file: 'a.png' }, opacity: 0.7 };
const play = (more: Partial<EngineOptions>, m: Mapping = full) => { const o: EngineOptions = { media, displays, ...more }, base = toEngine(mapped(m), o), r = frameToEngine(base, startMemory(), { t: 0, screens: { wall: [image], side: [image] }, strips: {}, problems: [] }, 0, o); return { p: (base.fixed as any).projectors[0], src: (r.doc!.doc as any).sources, comp: (r.tick as any).comp }; };
test('a test picture alone: the size of the light, straight, and the piece goes on unseen', () => {
  const { p, src, comp } = play({ aids: { wall: { path: 'C:/t/grid.png' } }, calibrations: { wall: { key: 'k', w: 2, h: 2, uv: 'C:/t/uv' } } }), s = src['screen:wall'], keys = s.layers.map((l: any) => l.key);
  assert.deepEqual(p.output, {}); assert.ok(!p.baked); assert.deepEqual([s.w, s.h], [1024, 768]); assert.equal(keys.at(-1), 'layer:aid:wall'); assert.deepEqual(src['layer:aid:wall'], { kind: 'image', path: 'C:/t/grid.png' });
  assert.equal(comp['screen:wall'][keys.at(-1)], 1); assert.equal(comp['screen:wall'][keys.at(-2)], 1); assert.ok(keys.slice(0, -2).every((k: string) => comp['screen:wall'][k] === 0)); assert.ok(!('layer:aid:side' in src));
});
test('a test picture that follows: bent, never faded or corrected, over the dimmed piece', () => {
  const { p, src, comp } = play({ aids: { wall: { path: 'C:/t/grid.png', over: 0.9 } } }), s = src['screen:wall'], keys = s.layers.map((l: any) => l.key), wall = autumn().room.outputs.wall as any;
  assert.deepEqual(p.output, { cornerPin: full.cornerPin, warp: full.warp }); assert.deepEqual([s.w, s.h], [wall.width, wall.height]); assert.equal(comp['screen:wall'][keys.at(-2)], 0.9); assert.ok(Object.values(comp['screen:wall']).includes(0.7));
  const at = toEngine(mapped(full), { media, aids: { wall: { path: 'x' } } }); assert.ok(!at.screens.some(x => x.aid), 'a screen that is not open has none');
});
test('a calibration file goes to the engine with its name', () => { const c = { key: 'k1', w: 2, h: 2, uv: 'C:/t/uv', alpha: { w: 1, h: 1, file: 'C:/t/a' } }; assert.deepEqual(sent(full, { calibrations: { wall: c } }).baked, c); });

test('the room: a drag goes out in the same frame, bad files come back with words', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ix-map-')), clock = new Hand(); let fake: Fake | null = null;
  try {
    const r = startRoomEngine({ path: 'x', folder: dir, displays, clock, spawn: () => (fake = new Fake()), on: () => {} } as never);
    clock.go(50); const docs = () => fake!.heard.filter(m => m.type === 'doc'); (fake as any).say?.({ type: 'hello', ok: true, v: 1 }); clock.go(200);
    writeFileSync(join(dir, 'bad.png'), 'no'); writeFileSync(join(dir, 'uv'), Buffer.alloc(48));
    assert.match(r.aids({ wall: { path: join(dir, 'bad.png') } }).wall!, /test picture/i); assert.match(r.aids({ wall: { path: join(dir, 'gone.png') } }).wall!, /test picture/i); assert.deepEqual(r.aids({}), {});
    assert.deepEqual(r.calibrations({ wall: { key: 'a', w: 2, h: 2, uv: join(dir, 'uv') } }), {}); assert.match(r.calibrations({ wall: { key: 'b', w: 9, h: 9, uv: join(dir, 'uv') } }).wall!, /not complete/);
    if (r.engine.state === 'up') for (let i = 0; i < 5; i++) { const n = docs().length; r.show(mapped({ cornerPin: { ...corners, tl: [0.1 + i / 100, 0] } }), { t: i, screens: { wall: [image], side: [] }, strips: {}, problems: [] }); assert.equal(docs().length, n + 1); assert.equal((docs().at(-1) as any).doc.projectors[0].output.cornerPin.tl[0], 0.1 + i / 100); clock.go(16); }
    else assert.fail(`the false engine is ${r.engine.state}`);
    void r.stop();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── several objects ──
const quad = (x: number): Mapping['cornerPin'] => ({ tl: [x, 0], tr: [x + 0.3, 0], br: [x + 0.3, 1], bl: [x, 1] });
const three: Piece[] = [{ name: 'Wall', cornerPin: quad(0) }, { name: 'Lamp', cornerPin: quad(0.3), hidden: true }, { name: 'Column', cornerPin: quad(0.6), softEdge: full.softEdge!, projMask: { polys: [[[0, 0], [1, 0], [1, 1]]], keep: true } }];
const lit = (pieces: Piece[] = three, m: Mapping = { cornerPin: quad(0), gamma: 1.3 }): Project => { const p = mapped(m); (p.room.outputs.wall as { pieces?: Piece[] }).pieces = pieces; return p; };
const film = (n: string): Layer => ({ key: `film:${n}`, picture: { kind: 'film', player: n, file: `${n}.mp4`, time: 40, playing: true }, opacity: 1 });
const filmMedia = (f: string) => ({ path: `C:/p/${f}`, kind: f.endsWith('4') ? 'mp4' as const : 'image' as const, alpha: false });
const go = (p: Project, more: Partial<EngineOptions> = {}) => { const o: EngineOptions = { media: filmMedia, displays, ...more }, base = toEngine(p, o), r = frameToEngine(base, startMemory(), { t: 0, screens: { wall: [], side: [] }, pieces: { wall: { Wall: [film('a')], Lamp: [film('b')], Column: [image] } }, strips: {}, problems: [] }, 0, o); return { base, doc: r.doc!.doc as any, tick: r.tick as any, p: (base.fixed as any).projectors[0], problems: base.problems.map(x => x.text) }; };

test('several objects: each with its own picture, the hidden one is not lit but its film is there', () => {
  const { doc, tick, p, problems, base } = go(lit());
  assert.deepEqual(p.pieces, [{ id: 'Wall', surfaceId: 'screen:wall/Wall', cornerPin: quad(0), warp: null }, { id: 'Column', surfaceId: 'screen:wall/Column', cornerPin: quad(0.6), warp: null, softEdge: full.softEdge, mask: three[2]!.projMask }]);
  assert.deepEqual(p.output, { gamma: 1.3 }); assert.deepEqual(problems, []); assert.deepEqual(base.walls.map(w => w.id), ['side', 'wall']);
  assert.deepEqual(doc.sources['screen:wall/Wall'].layers.map((l: any) => l.key), ['layer:film:a']); assert.deepEqual(doc.sources['screen:wall/Column'].layers.map((l: any) => l.key), ['layer:image:a.png']);
  assert.ok(doc.sources['layer:film:b']); assert.equal(tick.mp4['layer:film:b'], 40_000);
  assert.deepEqual(doc.projectors[0].pieces, p.pieces); const o = { media: filmMedia, displays }, bare = (frameToEngine(base, startMemory(), { t: 0, screens: {}, pieces: { wall: { Wall: [image], Column: [] } }, strips: {}, problems: [] }, 0, o).doc!.doc as any).projectors[0].pieces; assert.deepEqual(bare.map((x: any) => x.id), ['Wall'], 'one with no picture covers nothing');
  for (const s of [...p.pieces.map((x: any) => x.surfaceId), 'screen:wall/Lamp']) assert.ok(doc.surfaces.some((x: any) => x.id === s), s);
});
test('all of them hidden: black; and a test picture on one of them, or alone', () => {
  const dark = go(lit([{ ...three[0]!, hidden: true }])); assert.ok(!dark.p.pieces); assert.equal(dark.p.surfaceId, 'screen:wall'); assert.deepEqual(dark.doc.sources['screen:wall'].layers, []); assert.ok(dark.doc.sources['layer:film:a']);
  const on = go(lit(), { aids: { wall: { path: 'C:/t/g.png', over: 0.9, piece: 'Wall' } } }); assert.deepEqual(on.p.output, {}); assert.equal(on.doc.sources['screen:wall/Wall'].layers.at(-1).key, 'layer:aid:wall/Wall'); assert.equal(on.doc.sources['screen:wall/Column'].layers.length, 1);
  const alone = go(lit(), { aids: { wall: { path: 'C:/t/g.png' } } }); assert.ok(!alone.p.pieces); assert.equal(alone.p.surfaceId, 'screen:wall'); assert.equal(alone.doc.sources['screen:wall'].layers.at(-1).key, 'layer:aid:wall'); assert.ok(alone.doc.sources['layer:film:a']);
});
test('an engine that cannot: the first one is lit, and it is said', () => {
  const { p, problems } = go(lit(), { can: [] }); assert.ok(!p.pieces); assert.equal(p.surfaceId, 'screen:wall/Wall'); assert.deepEqual(p.output.cornerPin, quad(0)); assert.equal(p.output.gamma, 1.3); assert.equal(problems.length, 2); assert.ok(problems.some(t => /only "Wall"/.test(t)));
  assert.ok(go(lit(), { calibrations: { wall: { key: 'k', w: 1, h: 1, uv: 'x' } } }).problems.some(t => /calibration file/.test(t)));
});
test('the room asks what the engine can, and says what it leaves out, or that it says nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ix-map-'));
  try {
    for (const can of [undefined, ['pieces', 'mask']]) {
      const clock = new Hand(); let fake!: Fake; const r = startRoomEngine({ path: 'x', folder: dir, displays, clock, spawn: () => (fake = new Fake()), on: () => {} } as never), p = lit();
      const show = () => r.show(p, { t: 0, screens: { wall: [], side: [] }, pieces: { wall: { Wall: [image], Column: [image] } }, strips: {}, problems: [] }).filter(x => x.output === 'wall').map(x => x.text).filter(t => !/a\.png/.test(t)); show();
      fake.say({ type: 'hello', ...can && { can } }); clock.go(10); const doc = () => (fake.heard.filter(m => m.type === 'doc').at(-1) as any).doc.projectors[0];
      if (!can) { assert.ok(!doc().pieces); assert.ok(show().some(t => /cannot light several/.test(t))); }
      else {
        assert.equal(doc().pieces.length, 2); assert.deepEqual(show(), []); for (let i = 0; i < 8; i++) { clock.go(500); show(); } assert.match(show()[0]!, /does not say/);
        fake.say({ type: 'pieces', id: 'wall', drawn: ['Wall'], why: { Column: 'no reason' } }); assert.deepEqual(show(), ['"Column" on "Wall" is not as you made it: no reason']); fake.say({ type: 'pieces', id: 'wall', drawn: ['Wall', 'Column'], why: {} }); assert.deepEqual(show(), []);
        fake.say({ type: 'pieces', id: 'side', why: 7 }); assert.deepEqual(show(), []);
      }
      void r.stop(); clock.go(5000);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── slices ──
const slice = (n: number, more: Partial<Piece> = {}): Piece => ({ name: `Slice ${n}`, input: 'Picture', part: [(n - 1) / 3, 0, 1 / 3, 1], cornerPin: quad((n - 1) * 0.3), ...more });
const cuts = (pieces: Piece[], more: Partial<EngineOptions> = {}, picture?: { width: number; height: number }, layers: Layer[] = [film('a')]) => {
  const p = lit(pieces); if (picture) (p.room.outputs.wall as { picture?: object }).picture = picture;
  const o: EngineOptions = { media: filmMedia, displays, ...more }, base = toEngine(p, o), r = frameToEngine(base, startMemory(), { t: 0, screens: { wall: [], side: [] }, pieces: { wall: { Picture: layers } }, strips: {}, problems: [] }, 0, o), doc = (r.doc as any).doc;
  return { doc, tick: r.tick as any, p: doc.projectors[0], canvases: Object.keys(doc.sources).filter(k => k.startsWith('screen:wall')), problems: base.problems.map(x => x.text) };
};
test('three slices of one picture: it is made once, in its own size, and each takes its part', () => {
  const { p, canvases, doc, problems } = cuts([slice(1), slice(2, { hidden: true }), slice(3)], {}, { width: 3840, height: 1080 }); assert.deepEqual(canvases, ['screen:wall/Picture']); assert.deepEqual(problems, []);
  assert.deepEqual([doc.sources['screen:wall/Picture'].w, doc.sources['screen:wall/Picture'].h], [3840, 1080]); assert.deepEqual(p.pieces.map((x: any) => [x.id, x.surfaceId, x.crop]), [['Slice 1', 'screen:wall/Picture', [0, 0, 1 / 3, 1]], ['Slice 3', 'screen:wall/Picture', [2 / 3, 0, 1 / 3, 1]]]);
  assert.deepEqual(cuts([slice(1)]).p.pieces.length, 1, 'one alone is cut too'); const none = cuts([slice(1), slice(3)], {}, undefined, []); assert.deepEqual(none.p.pieces, []);
  const old = cuts([slice(1), slice(3)], { can: [] }); assert.ok(!old.p.pieces); assert.equal(old.p.surfaceId, 'screen:wall/Picture'); assert.ok(old.problems.some(t => /cannot cut/.test(t)) && old.problems.some(t => /only "Slice 1"/.test(t)));
  assert.match(cuts([slice(1)], {}, { width: 9000, height: 10 }).problems[0]!, /pictures of 9000/);
});
test('a test picture on one slice: whole on it, and the others keep theirs', () => {
  const aids = { wall: { path: 'C:/t/g.png', over: 0.9, piece: 'Slice 3' } }, { p, canvases, doc, tick } = cuts([slice(1), slice(3, { softEdge: full.softEdge! })], { aids }), k = 'screen:wall/Picture/test';
  assert.deepEqual(canvases.sort(), ['screen:wall/Picture', k]); assert.deepEqual(p.pieces.map((x: any) => [x.surfaceId, x.crop, x.softEdge]), [['screen:wall/Picture', [0, 0, 1 / 3, 1], undefined], [k, undefined, undefined]]);
  assert.equal(doc.sources[k].layers.at(-1).key, 'layer:aid:wall/Picture/test'); assert.equal(doc.sources['screen:wall/Picture'].layers.length, 1);
  // Behind it, its own part over all: what was at 5/6 of the picture is in the middle.
  const [a, b, c, d, e, f] = tick.compPlace[k]['layer:film:a'], w = doc.sources[k].w; assert.deepEqual([b, c, d, f], [0, 0, 1, 0]); assert.ok(Math.abs(a - 3) < 1e-9); assert.ok(Math.abs(a * (5 / 6 - 0.5) * w + e) < 1e-6);
  // It is hidden: its test picture is seen nowhere, and not on another one.
  const dark = cuts([slice(1), slice(3, { hidden: true })], { aids }); assert.deepEqual(dark.canvases, ['screen:wall/Picture']); assert.deepEqual(dark.p.pieces.map((x: any) => [x.id, x.surfaceId, x.crop]), [['Slice 1', 'screen:wall/Picture', [0, 0, 1 / 3, 1]]]); assert.equal(dark.doc.sources['screen:wall/Picture'].layers.length, 1);
  // Whole and alone on its input: as an object always was.
  assert.deepEqual(cuts([slice(3, { part: undefined })].map(({ part: _, ...x }) => x as Piece), { aids }).canvases, ['screen:wall/Picture']);
});
test('a slice of any shape is its box, and a mask that keeps the inside: nothing the engine did not know', () => {
  const shape = { polys: [[[0, 0.4], [0.5, 0], [1, 0.3], [0.7, 1]]] as [number, number][][], keep: true as const }, { p, problems } = cuts([slice(1, { projMask: shape }), slice(2)]); assert.deepEqual(problems, []);
  assert.deepEqual(p.pieces[0], { ...cuts([slice(1), slice(2)]).p.pieces[0], mask: shape }); assert.deepEqual(p.pieces[1], cuts([slice(1), slice(2)]).p.pieces[1], 'the others are sent as before');
});

// The marks of a floor are laid on a picture as the piece is (over 1), so that they lie where the piece lies. Three slices of one projector, two of them of the picture.
test('a test picture of the whole lies on every slice that reads it, and on a calibrated screen', () => {
  const slice = (name: string, input: string, part: Piece['part'], x: number): Piece => ({ name, input, part, cornerPin: { tl: [x, 0], tr: [x + 0.3, 0], br: [x + 0.3, 1], bl: [x, 1] }, softEdge: { left: 0.1, right: 0.1, top: 0, bottom: 0, gamma: 2 } });
  const p = autumn(), wall = p.room.outputs.wall as { pieces?: Piece[] };
  wall.pieces = [slice('Left', 'Picture', [0, 0, 0.5, 1], 0), slice('Right', 'Picture', [0.5, 0, 0.5, 1], 0.35), slice('Sign', 'Sign', undefined, 0.7)];
  const o: EngineOptions = { media, displays, aids: { wall: { path: 'C:/t/marks.png', over: 1, whole: true } } }, base = toEngine(p, o), r = frameToEngine(base, startMemory(), { t: 0, screens: {}, pieces: { wall: { Picture: [image], Sign: [image] } }, strips: {}, problems: [] }, 0, o);
  const sent = (base.fixed as any).projectors[0].pieces, sources = (r.doc!.doc as any).sources;
  assert.deepEqual(sent.map((x: any) => [x.id, x.surfaceId, x.crop, !!x.softEdge]), [['Left', 'screen:wall/Picture', [0, 0, 0.5, 1], true], ['Right', 'screen:wall/Picture', [0.5, 0, 0.5, 1], true], ['Sign', 'screen:wall/Sign', undefined, true]]);
  assert.equal(sources['screen:wall/Picture'].layers.at(-1).key, 'layer:aid:wall/Picture'); assert.ok(!sources['screen:wall/Sign'].layers.some((l: any) => l.key.startsWith('layer:aid')));
  // Without slices, the calibration file stays: the test picture goes through it.
  const file = { key: 'k', w: 2, h: 2, uv: 'C:/t/uv' }, q = sent_(file); assert.deepEqual(q.p.baked, file); assert.equal(q.sources['screen:wall'].layers.at(-1).key, 'layer:aid:wall');
  function sent_(c: typeof file) { const o: EngineOptions = { media, displays, calibrations: { wall: c }, aids: { wall: { path: 'C:/t/marks.png', over: 1, whole: true } } }, base = toEngine(autumn(), o), r = frameToEngine(base, startMemory(), { t: 0, screens: { wall: [image] }, strips: {}, problems: [] }, 0, o); return { p: (base.fixed as any).projectors[0], sources: (r.doc!.doc as any).sources }; }
});
