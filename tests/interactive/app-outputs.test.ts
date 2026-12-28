// The outputs of this PC, with false monitors, a false engine and a clock moved by hand: no window, no packet.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import type { Id, Layer, Line, Project, RoomFrame } from '../../packages/ix-contracts/src/index.ts';
import { startRoomEngine } from '../../packages/ix-engine/src/index.ts';
import { place, reading } from '../../packages/ix-engine/src/strip.ts';
import { stage } from '../../packages/ix-engine/test/help.ts';
import { isShown } from '../../packages/ix-canvas/src/room.ts';
import type { ScreenPlace } from '../../packages/ix-canvas/src/room.ts';
import { rowOf } from '../../src/interactive/renderer/band.ts';
import { createOutputs, placeOf } from '../../src/interactive/main/outputs.ts';
import type { Monitor, TableSays, TableShow } from '../../src/interactive/main/outputs.ts';
import { find, openState } from '../../src/interactive/main/keep.ts';
import type { OutputsNow } from '../../src/interactive/preload/bridge.ts';

type Room = Project['room'];
const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const A: Monitor = { id: 'a', name: 'Desk', bounds: box(0, 0, 2560, 1440), work: box(0, 0, 2560, 1392), main: true, app: true }, B: Monitor = { id: 'b', name: 'Beamer', bounds: box(2560, 0, 1920, 1080), work: box(2560, 0, 1920, 1032), main: false, app: false };
const room = (): Room => ({ format: 1, outputs: { table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 }, wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, side: { kind: 'screen', name: 'Side', width: 1080, height: 1920 }, strip: { kind: 'strip', name: 'Strip', count: 2, host: '127.0.0.9', universe: 0, channel: 1, protocol: 'artnet', order: 'grb' } } });
const frame = (t: number): RoomFrame => ({ t, screens: { wall: [], side: [] }, strips: { strip: [10, 20, 30, 40, 50, 60] }, problems: [] });
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };

function bench(kept: Record<string, unknown> = {}, way = { is: true }, more: Partial<Parameters<typeof createOutputs>[0]> = {}) {
  const s = stage(), all = { is: [A, B] }, now: { is: OutputsNow } = { is: null! }, folders: string[] = [], /** What the engine was shown last. */ given: { is: RoomFrame } = { is: null! };
  const o = createOutputs({ monitors: () => all.is, nowhere: 'none', kept: p => kept[p], keep: (p, v) => { /* The very object: whoever keeps it must not find it changed later. */ kept[p] = v; }, way: () => way.is, tell: v => { now.is = structuredClone(v); }, now: s.clock.now, ...more,
    engine: e => { folders.push(e.folder); const r = startRoomEngine({ ...e, ...s.options, on: e.on }); /* It has getters: a copy would keep their first answer. */ return Object.assign(Object.create(r) as typeof r, { show: (p: Project, f: RoomFrame) => { given.is = f; return r.show(p, f); } }); } });
  let n = 0, t = 0;
  const up = () => { const f = s.made.at(-1); if (f && !f.dead && !f.of('ping').length && !f.of('doc').length) f.hello(); }, play = (ms = 40) => { for (const end = t + ms; t < end; t += 20) { s.clock.go(20); up(); o.frame(n, frame(t)); } };
  const outs = () => { const d = s.made.at(-1)?.of('doc').at(-1)?.doc; return Object.fromEntries((d?.projectors ?? []).map((p: { id: string; bounds?: object; window?: object }) => [p.id, p])) as Record<Id, { bounds?: object; window?: { x: number; y: number; width: number; height: number } }>; };
  const values = () => JSON.stringify(s.made.at(-1)?.of('tick').at(-1) ?? null);
  return { ...s, o, all, now, given, kept, folders, play, outs, values, open: (path: string | null, r = room(), again = false) => { o.opened(++n, path, again); o.room(n, r); }, room: (r: Room) => o.room(n, r), place: (output: Id, place: ScreenPlace) => { o.act(n, { do: 'place', output, place }); play(); }, act: (a: Parameters<typeof o.act>[1]) => { o.act(n, a); play(); },
    /** Until the engine that was left is gone. */
    rest: async () => { for (let i = 0; i < 60; i++) { s.clock.go(50); await settle(); } play(); } };
}
const window = (more = {}): ScreenPlace => ({ open: true, as: 'window', ...more }), full = (display: string): ScreenPlace => ({ open: true, as: 'full', display });

test('nothing runs until a screen is open; windows open at half size, each a little further', async () => {
  const b = bench(); b.open('p'); b.play(200);
  assert.equal(b.made.length, 0); assert.deepEqual([b.now.is.wants, b.now.is.live, b.now.is.dark, b.now.is.places], [false, false, false, {}]);
  b.place('wall', window()); assert.equal(b.made.length, 1); assert.equal(b.now.is.wants, true);
  const w = b.outs().wall!.window!; assert.deepEqual([w.width, w.height], [960, 540]); assert.ok(w.y >= 40);
  b.place('side', window()); const s = b.outs().side!.window!, half = (r: typeof w) => r.x + r.width / 2;
  assert.ok(s.y + s.height <= A.work.height && s.height / s.width > 1.77, 'inside the work area'); assert.ok(half(s) - half(w) >= 30);
  assert.deepEqual(b.kept.p, b.now.is.places, 'kept for this PC');
  b.place('wall', { ...b.now.is.places.wall!, open: false }); b.place('side', { ...b.now.is.places.side!, open: false }); await b.rest();
  assert.equal(b.alive(), 0, 'the last one closed: no engine'); assert.equal(b.made.length, 1); assert.equal(b.now.is.wants, false);
});
test('the lamps and the other monitor wait for the switch, and it is off again for the next project', async () => {
  const b = bench(); b.open('p'); b.place('wall', window()); b.place('side', full('b'));
  assert.deepEqual(Object.keys(b.outs()), ['wall'], 'only the window'); assert.doesNotMatch(JSON.stringify(b.made[0]!.heard), /127\.0\.0\.9/, 'no address of a lamp before the switch');
  b.act({ do: 'live', on: true }); assert.deepEqual(b.outs().side!.bounds, B.bounds); assert.match(JSON.stringify(b.made[0]!.heard), /127\.0\.0\.9/); assert.deepEqual(b.now.is.states.strip, { state: 'sending' }); assert.equal(b.made.length, 1);
  b.act({ do: 'live', on: false }); assert.deepEqual(Object.keys(b.outs()), ['wall']); assert.equal(b.now.is.states.strip, undefined);
  b.act({ do: 'live', on: true }); b.open('q'); assert.equal(b.now.is.live, false); await b.rest(); assert.equal(b.alive(), 0);
  b.open('p'); assert.equal(b.now.is.live, false); b.play(); assert.deepEqual(Object.keys(b.outs()), ['wall'], 'its window comes back, the monitor waits');
});
test('what opens is what the page says is open', () => {
  for (const live of [false, true]) for (const p of [window(), { ...window(), open: false }, full('a'), full('b'), full('gone'), { ...full('b'), open: false }] as ScreenPlace[]) {
    const b = bench(); b.open('p'); b.act({ do: 'live', on: live }); b.place('wall', p); assert.equal('wall' in b.outs(), isShown(b.now.is, 'wall'), JSON.stringify([live, p]));
  }
});
test('a window moved by hand is kept and not sent back; closed from its title bar it stays closed', async () => {
  const b = bench(); b.open('p'); b.place('wall', window()); b.place('side', window()); const e = b.made[0]!, docs = () => e.of('doc').length;
  b.play(4000); const before = docs();
  e.say({ type: 'outputPlace', id: 'wall', x: 5000, y: 300, w: 640, h: 360 }); b.play(200);
  assert.deepEqual(b.now.is.places.wall, { open: true, as: 'window', x: 5000, y: 300, width: 640, height: 360 }, 'also out of sight: the hand is still on it'); assert.deepEqual((b.kept.p as OutputsNow['places']).wall, b.now.is.places.wall); assert.ok(docs() <= before + 1);
  assert.deepEqual(b.outs().wall!.window, box(5000, 300, 640, 360));
  e.say({ type: 'outputClosed', id: 'wall' }); b.play(200); assert.equal(b.now.is.places.wall!.open, false); assert.deepEqual(Object.keys(b.outs()), ['side']);
  e.say({ type: 'outputClosed', id: 'side' }); await b.rest(); assert.equal(b.alive(), 0); assert.equal(b.made.length, 1);
});
test('a place that no monitor has any more comes back to the middle of the main one', () => {
  const b = bench({ p: { wall: { open: true, as: 'window', x: 3000, y: 200, width: 960, height: 540 }, side: { open: true, as: 'full', display: 'b' }, evil: 7, table: { open: 'yes' } } });
  b.all.is = [A]; b.open('p'); b.play(); assert.deepEqual(b.outs().wall!.window, { ...box(800, 446, 960, 540) }); assert.deepEqual(b.now.is.places.side, full('b'), 'remembered until its monitor comes back');
  b.act({ do: 'live', on: true }); b.all.is = [A, B]; b.o.monitors(); b.play(); assert.deepEqual(b.outs().side!.bounds, B.bounds);
  b.all.is = [A]; b.o.monitors(); b.play(); assert.deepEqual(Object.keys(b.outs()), ['wall']);
});
test('a size asked for is given, and a new shape of the picture is followed', async () => {
  const b = bench(); b.open('p'); b.place('wall', window({ width: 1920, height: 1080 })); assert.deepEqual([b.outs().wall!.window!.width, b.outs().wall!.window!.height], [1920, 1080]);
  const r = room(); r.outputs.wall = { kind: 'screen', name: 'Wall', width: 1920, height: 960 }; b.room(r); b.play(); assert.deepEqual([b.outs().wall!.window!.width, b.outs().wall!.window!.height], [1920, 960]);
  const { wall: _, ...others } = r.outputs; b.room({ ...r, outputs: others }); await b.rest(); assert.equal(b.alive(), 0, 'its output was removed');
});
test('one monitor shows one screen; the one that covers the app has a way out', () => {
  const b = bench(); b.open('p'); b.act({ do: 'live', on: true }); b.place('wall', full('b')); b.place('side', full('b')); assert.deepEqual([b.now.is.places.wall!.open, Object.keys(b.outs())], [false, ['side']]);
  assert.equal(b.o.covered(), false); b.place('wall', full('a')); assert.equal(b.o.covered(), true); b.o.uncover(); assert.equal(b.o.covered(), false); assert.equal(b.now.is.places.wall!.open, false);
});
test('blackout wins; identify blinks and ends; the colour test sends in the order of the strip', () => {
  const b = bench(); b.open('p'); b.act({ do: 'live', on: true }); const plays = b.values;
  const lamps = () => { const m = b.made[0]!.of('tick').at(-1)!; return JSON.stringify(m); }, normal = lamps();
  assert.match(normal, /10,20,30/); b.act({ do: 'light', output: 'strip', rgb: [1, 0, 0] }); assert.match(lamps(), /0,255,0,0,255,0/); b.act({ do: 'light', output: 'strip', rgb: null }); assert.match(plays(), /10,20,30/);
  b.act({ do: 'identify', output: 'strip' }); const seen = new Set<string>(); for (let i = 0; i < 100; i++) { b.play(20); seen.add(/255,255,255/.test(lamps()) ? 'white' : /10,20,30/.test(lamps()) ? 'piece' : 'black'); } assert.deepEqual([...seen], ['white', 'black', 'piece']);
  b.act({ do: 'light', output: 'strip', rgb: [1, 1, 1] }); b.act({ do: 'dark', on: true }); assert.doesNotMatch(lamps(), /255,255,255|10,20,30/); b.act({ do: 'dark', on: false }); b.act({ do: 'light', output: 'strip', rgb: null }); assert.match(lamps(), /10,20,30/);
});
test('only the window of the app dies: the room goes on. Another folder: a new engine, never two', async () => {
  const b = bench(); b.open('p'); b.act({ do: 'live', on: true }); b.place('wall', window()); b.open('p', room(), true); b.play(); assert.deepEqual([b.made.length, b.now.is.live, b.alive()], [1, true, 1]);
  b.o.moved('q'); assert.deepEqual(b.kept.q, b.kept.p); await b.rest(); assert.deepEqual([b.made.length, b.alive(), b.folders], [2, 1, ['p', 'q']]); assert.equal(b.now.is.live, true); assert.ok(b.outs().wall);
});
test('a window comes to the front when it is asked for', () => {
  const b = bench(); b.open('p'); b.act({ do: 'front', output: 'wall' }); assert.equal(b.made.length, 0, 'nothing is open'); b.place('wall', window());
  b.act({ do: 'front', output: 'wall' }); assert.deepEqual(b.made[0]!.of('outputFront').map(m => m.id), ['wall']); b.act({ do: 'front', output: 'side' }); assert.equal(b.made[0]!.of('outputFront').length, 1, 'closed: nothing to bring');
});
test('a late word of another project is not heard, nor what makes no sense', () => {
  const b = bench(); b.open('p'); b.o.act(0, { do: 'live', on: true }); b.o.room(0, { format: 1, outputs: {} }); assert.equal(b.now.is.live, false);
  b.act({ do: 'place', output: '__proto__', place: window() }); b.act({ do: 'place', output: 'strip', place: window() }); b.act({ do: 'place', output: 'wall', place: { open: true, as: 'moon' } as never }); assert.equal(b.made.length, 0);
  for (const v of [null, 1, {}, { open: 1, as: 'window' }, { open: true, as: 'full' }]) assert.equal(placeOf(v), null); assert.deepEqual(placeOf({ open: true, as: 'window', x: 1, y: NaN, width: 5, height: 5 }), { open: true, as: 'window', width: 5, height: 5 });
});
test('the end: lamps black first, then no engine; and a missing engine is said', async () => {
  const b = bench(); b.open('p'); b.act({ do: 'live', on: true }); b.play(200); const e = b.made[0]!; let done = false; void b.o.stop().then(() => { done = true; });
  for (let i = 0; i < 40 && !done; i++) { b.clock.go(50); await settle(); } assert.ok(done); assert.equal(b.alive(), 0); assert.ok(e.heard.at(-1)!.quit); assert.doesNotMatch(JSON.stringify(e.of('tick').at(-1)), /10,20,30/);
  const c = bench(); c.next.with = f => setImmediate(() => f.fail('ENOENT')); c.open('p'); c.o.act(1, { do: 'place', output: 'wall', place: window() }); await settle(); assert.deepEqual(c.now.is.states.wall, { state: 'problem', text: 'The engine that plays the outputs is not installed' });
});
test('Save As: the places of the first project stay as they were', () => {
  const b = bench(); b.open('p'); b.place('wall', full('b')); b.o.moved('q'); b.place('wall', { ...full('b'), open: false });
  assert.deepEqual([b.kept.p, b.kept.q], [{ wall: full('b') }, { wall: { ...full('b'), open: false } }]);
});
test('the key Escape is only taken while a screen really covers the app', async () => {
  const b = bench(); b.open('p'); b.o.act(1, { do: 'place', output: 'wall', place: full('a') }); assert.equal(b.o.covered(), false, 'the engine is still starting'); b.play(); assert.equal(b.o.covered(), true);
  b.made[0]!.say({ type: 'projOwns', owns: false, owned: [], kept: ['wall'], why: 'the monitor is taken' }); assert.equal(b.now.is.states.wall!.state, 'problem'); assert.equal(b.o.covered(), false, 'refused: it is not there');
  const c = bench(); c.next.with = f => setImmediate(() => f.fail('ENOENT')); c.open('p'); c.o.act(1, { do: 'place', output: 'wall', place: full('a') }); await settle(); assert.equal(c.now.is.states.wall!.state, 'problem'); assert.equal(c.o.covered(), false, 'no engine: nothing covers it');
});
test('without a way out the monitor of the app is not covered, and it is said', () => {
  const way = { is: false }, b = bench({}, way); b.open('p'); b.act({ do: 'live', on: true }); b.place('wall', full('a')); b.place('side', full('b'));
  assert.deepEqual(Object.keys(b.outs()), ['side'], 'the other monitor may be'); assert.equal(b.now.is.states.wall!.state, 'problem'); assert.match(b.now.is.states.wall!.text!, /Escape/); assert.equal(b.o.covered(), false);
  way.is = true; b.act({ do: 'live', on: true }); assert.deepEqual(Object.keys(b.outs()).sort(), ['side', 'wall']); assert.equal(b.o.covered(), true);
});
test('a screen that waits for the switch never falls over the app by itself', () => {
  const on = (id: string) => [A, B].map(m => ({ ...m, app: m.id === id })), b = bench(); b.open('p'); b.place('wall', full('b')); assert.equal(b.now.is.places.wall!.open, true, 'it waits');
  b.all.is = on('b'); b.o.monitors(); b.play(); assert.equal(b.made.length, 0); assert.deepEqual([b.now.is.places.wall!.open, (b.kept.p as OutputsNow['places']).wall!.open], [false, false]);
  b.place('wall', full('b')); assert.equal(b.o.covered(), true, 'asked for: it opens'); b.o.uncover();
  const c = bench({ p: { wall: full('a') } }); c.open('p'); c.play(); assert.equal(c.made.length, 0, 'nor when a project opens');
  const d = bench(); d.open('p'); d.act({ do: 'live', on: true }); d.place('wall', full('b')); d.all.is = on('b'); d.o.monitors(); d.play(); assert.deepEqual(Object.keys(d.outs()), ['wall'], 'the room is on: it goes on');
});
test('one folder, however its capitals are written; on Linux those are two', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ix-keep-'));
  try {
    const k = await openState(dir); k.room('C:\\Show', { wall: 1 }); k.table('C:\\Show', { t: 1 }); k.view('C:\\Show', 1); k.room('c:\\show', { wall: 2 }); k.view('c:\\show', 2);
    assert.deepEqual([Object.keys(k.state.rooms), find(k.state.rooms, 'C:\\SHOW'), find(k.state.tables, 'c:\\show'), find(k.state.views, 'C:\\Show'), find(k.state.rooms, 'C:\\Other')], process.platform === 'linux' ? [['C:\\Show', 'c:\\show'], undefined, undefined, 1, undefined] : [['c:\\show'], { wall: 2 }, { t: 1 }, 2, undefined]);
    if (process.platform !== 'linux') { k.remember('C:\\Show', 'Show'); assert.equal(Object.keys(k.state.views).length, 1, 'still in the recent list'); }
    await k.flush();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('a strip that reads a picture obeys blackout, identify and the colour test too', () => {
  const b = bench(); b.open('p'); b.act({ do: 'live', on: true });
  const f: RoomFrame = { ...frame(1), sampled: { strip: { layers: [{ key: 'x', picture: { kind: 'fill', colour: { r: 1, g: 1, b: 1 } }, opacity: 1 }], from: { x: 0, y: 0 }, to: { x: 1, y: 0 }, width: 0 } } };
  const reads = () => { b.o.frame(1, f); return Object.keys(b.given.is.sampled ?? {}); }, bytes = () => b.given.is.strips.strip;
  assert.deepEqual(reads(), ['strip']);
  b.act({ do: 'dark', on: true }); assert.deepEqual(reads(), []); assert.deepEqual(bytes(), [0, 0, 0, 0, 0, 0]); b.act({ do: 'dark', on: false }); assert.deepEqual(reads(), ['strip']);
  b.act({ do: 'light', output: 'strip', rgb: [1, 0, 0] }); assert.deepEqual(reads(), []); assert.deepEqual(bytes(), [0, 255, 0, 0, 255, 0]); b.act({ do: 'light', output: 'strip', rgb: null }); assert.deepEqual(reads(), ['strip']);
  b.act({ do: 'identify', output: 'strip' }); assert.deepEqual(reads(), []); b.play(2000); assert.deepEqual(reads(), ['strip'], 'and it comes back');
});
test('a projector with several objects: their pictures go on, blackout darkens them, identify lights them', () => {
  const b = bench(), pin = { tl: [0, 0], tr: [0.4, 0], br: [0.4, 1], bl: [0, 1] } as { tl: [number, number]; tr: [number, number]; br: [number, number]; bl: [number, number] }, r = room(), wall = r.outputs.wall!; b.open('p');
  b.room({ ...r, outputs: { ...r.outputs, wall: { ...wall, pieces: [{ name: 'Door', cornerPin: pin }, { name: 'Arch', cornerPin: pin }] } as typeof wall } }); b.place('wall', window());
  const red: Layer[] = [{ key: 'x', picture: { kind: 'fill', colour: { r: 1, g: 0, b: 0 } }, opacity: 1 }], show = () => { b.o.frame(1, { ...frame(1), pieces: { wall: { Door: red, Arch: [] } } }); return b.given.is.pieces?.wall; };
  assert.deepEqual(show(), { Door: red, Arch: [] });
  b.act({ do: 'dark', on: true }); assert.equal(show(), undefined); b.act({ do: 'dark', on: false }); assert.ok(show());
  b.act({ do: 'identify', output: 'wall' }); const w = show()!; assert.deepEqual([Object.keys(w), w.Arch![0]!.key], [['Door', 'Arch'], 'fill:identify']);
});
test('a screen that is removed loses its window and its place; another one with its id does not find it', async () => {
  const b = bench(); b.open('p'); b.place('wall', window()); b.place('side', window()); const all = room(), { wall, ...others } = all.outputs, was = b.now.is.places.wall!;
  const as = (outputs: Room['outputs']) => { b.room({ ...all, outputs }); b.play(); };
  as(others); assert.deepEqual(Object.keys(b.outs()), ['side']); assert.deepEqual([Object.keys(b.now.is.places), Object.keys(b.kept.p as object)], [['side'], ['side']]);
  as({ ...others, wall: { kind: 'screen', name: 'Screen', width: 1920, height: 1080 } }); assert.deepEqual(Object.keys(b.outs()), ['side'], 'another one'); assert.equal(b.now.is.places.wall, undefined);
  as(all.outputs); b.place('wall', was); as(others); as({ ...others, wall: wall! }); assert.deepEqual(b.now.is.places.wall, { ...was, open: false }, 'undo: where it was, but closed'); assert.deepEqual(Object.keys(b.outs()), ['side']);
  const c = bench({ p: { ghost: window() } }); c.open('p'); c.play(); c.room({ ...all, outputs: { ...all.outputs, ghost: { kind: 'screen', name: 'Ghost', width: 100, height: 100 } } }); c.play(); assert.equal(c.made.length, 0, 'nor one of last time');
});

test('a test picture lies on its own screen, goes with a blackout, and with the window that sent it; a calibration file is the one the document names', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'ix-lines-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), uv = join(dir, 'a.uv'), here: Record<string, Record<Id, Line>> = { old: { wall: { file: 'C:\\room\\left.mpcdi', region: 'P1' } } }, asked: [string, string | null][] = [];
  writeFileSync(uv, Buffer.alloc(2 * 2 * 12));
  let n = 0; const unused: string[] = [];
  const b = bench({}, { is: true }, { untest: f => { unused.push(basename(f)); }, test: p => { const f = join(dir, `test${++n}.png`); writeFileSync(f, p); return f; },
    lines: { old: p => here[p ?? ''] ?? {}, keep: (p, l) => { here[p] = l; }, ready: (l, root) => { asked.push([l.file, root]); return l.region === 'P1' ? { key: 'k', w: 2, h: 2, uv } : 'There is no such projector'; } } });
  const seen = (text: string) => JSON.stringify(b.made.at(-1)?.of('doc').at(-1) ?? null).includes(text) || b.values().includes(text), test_ = (png: Uint8Array | null) => { b.act({ do: 'test', output: 'wall', test: png && { png } }); b.play(); };
  b.open('p'); b.place('wall', window()); test_(png); assert.ok(seen('test1.png'));
  test_(png); assert.ok(seen('test2.png') && !seen('test1.png'), 'a new picture is a new file');
  // While a mapping is dragged a picture comes with each step: the one before must not stay until the app ends.
  assert.deepEqual(unused, ['test1.png']); test_(null); assert.deepEqual(unused, ['test1.png', 'test2.png']); test_(png); n = 1; test_(png);
  b.act({ do: 'dark', on: true }); b.play(); assert.ok(!seen('test2.png'), 'black is black'); b.act({ do: 'dark', on: false }); b.play(); assert.ok(seen('test2.png'));
  b.o.hello(); b.play(); assert.ok(!seen('test2.png'), 'the window that asked for it is a new one');
  assert.deepEqual(b.now.is.lines, {}); assert.deepEqual(asked, []);
  const line = (region = 'P1'): Line => ({ file: 'assets/calibration/left.mpcdi', region }), lit = (calibrated?: Line | true): Room => { const r = room(), w = r.outputs.wall!; return { ...r, outputs: { ...r.outputs, wall: { ...w, ...calibrated && { calibrated } } as typeof w } }; };
  b.room(lit(line())); b.play(); assert.deepEqual(b.now.is.lines, { wall: 'left.mpcdi' }); assert.ok(seen('a.uv')); assert.deepEqual(asked, [['assets/calibration/left.mpcdi', 'p']]);
  b.room(lit(line())); b.play(); assert.equal(asked.length, 1, 'read once'); b.act({ do: 'dark', on: true }); b.play(); assert.ok(seen('a.uv'), 'a blackout keeps the shape'); b.act({ do: 'dark', on: false });
  b.room(lit()); b.play(); assert.deepEqual(b.now.is.lines, {}); assert.ok(!seen('a.uv'), 'undo'); b.room(lit(line())); b.play(); assert.ok(seen('a.uv'), 'redo');
  b.o.files(1, ['assets/sea.mp4']); assert.equal(asked.length, 2); b.o.files(1, ['assets/calibration']); assert.equal(asked.length, 3, 'its folder came back');
  b.o.moved('p2'); assert.deepEqual(asked.at(-1), ['assets/calibration/left.mpcdi', 'p2'], 'Save As'); assert.deepEqual(Object.keys(here), ['old'], 'this PC keeps nothing of it');
  b.room(lit(line('P9'))); await b.rest(); assert.match(b.now.is.states.wall?.text ?? '', /no such projector/); assert.deepEqual(b.now.is.lines, { wall: 'left.mpcdi' });
  // An older project: this PC knows the file; another project, or another screen, does not get it.
  b.open('q', lit(true)); assert.deepEqual(b.now.is.lines, {}); await b.rest(); b.open('old', lit(true)); b.place('wall', window()); b.play(); await b.rest(); assert.deepEqual(asked.at(-1), ['C:\\room\\left.mpcdi', null]); assert.deepEqual(b.now.is.lines, { wall: 'left.mpcdi' }); assert.ok(seen('a.uv'));
  b.o.moved('new'); assert.deepEqual(here.new, here.old, 'what could not be brought in is known in the new folder too'); b.room(lit()); assert.deepEqual(b.now.is.lines, {});
});
test('the preview of a strip reads each picture where the engine reads it, whatever the shape of the file', () => {
  const n = 60, strip = { kind: 'strip', name: 'S', count: n, order: 'rgb' } as unknown as Parameters<typeof reading>[1], slices = [{ bytes: new Array(n * 3).fill(0) }] as unknown as Parameters<typeof reading>[2];
  const lines = [{ from: { x: 0, y: 0.5 }, to: { x: 1, y: 0.5 }, width: 0.1 }, { from: { x: 0.1, y: 0.9 }, to: { x: 0.8, y: 0.2 }, width: 0.2 }, { from: { x: 0.5, y: 0 }, to: { x: 0.5, y: 1 }, width: 0.05 }, { from: { x: 1, y: 0 }, to: { x: 0, y: 1 }, width: 0 }];
  for (const wide of [9 / 16, 4 / 3, 16 / 9, 3]) for (const line of lines) {
    const piece = reading('s', strip, slices, line).pieces[0]!, m = place(piece, n, line, wide) as number[], [a, b, c, d, e, f] = rowOf(line, wide, n), det = a * d - b * c;
    for (const i of [0, 17, n - 1]) {
      // The point of the picture under the middle of light i in the preview, and where the engine puts that point.
      const u = i + 0.5 - e, v = 0.5 - f, x = ((d * u - c * v) / det / wide - 0.5) * piece.w, y = ((a * v - b * u) / det - 0.5) * piece.h, X = m[0]! * x + m[2]! * y + m[4]!, Y = m[1]! * x + m[3]! * y + m[5]!;
      const off = (X + piece.w / 2 - (2 * i + 0.5) * piece.fine) / (2 * piece.fine);
      assert.ok(Math.abs(off) < 0.6, `${wide} light ${i}: ${off} lights beside it`); assert.ok(Math.abs(Y) < piece.h * 0.1, `${wide} light ${i}: ${Y} across`);
    }
  }
});
/** Plays the window of the table: what it was told last, and what the author does to it. */
function tabled(kept: Record<string, unknown> = {}, way = { is: true }) {
  const now: { is: TableShow | null; shown: number; ids: number; says: (e: TableSays) => void } = { is: null, shown: 0, ids: 0, says: () => {} };
  const b = bench(kept, way, { table: on => { now.says = on; return { show: s => { now.is = structuredClone(s); now.shown++; }, identify: () => { now.ids++; }, front() {} }; } });
  return { ...b, table: now };
}
test('the table is an output like a screen, and needs no engine', async () => {
  const b = tabled(); b.open('p'); assert.equal(b.table.is, null);
  b.place('table', window()); const s = b.table.is!; assert.deepEqual([s.full, s.title], [null, 'Table']); assert.ok(Math.abs(s.place.width / s.place.height - 1660 / 930) < 0.01); assert.ok(Math.abs(s.wide - 1660 / 930) < 1e-9);
  assert.equal(b.made.length, 0, 'no engine for it'); assert.equal(b.now.is.wants, false); assert.deepEqual(b.kept.p, b.now.is.places);
  { const n = JSON.stringify(b.table.is); b.act({ do: 'dark', on: true }); assert.equal(JSON.stringify(b.table.is), n, 'a blackout is for the room around it'); b.act({ do: 'dark', on: false }); } b.act({ do: 'identify', output: 'table' }); assert.equal(b.table.ids, 1);
  // Moved, and closed from its title bar.
  b.table.says({ kind: 'place', place: box(10, 60, 800, 448) }); assert.deepEqual(b.now.is.places.table, { open: true, as: 'window', x: 10, y: 60, width: 800, height: 448 }); assert.deepEqual((b.kept.p as Record<Id, unknown>).table, b.now.is.places.table);
  b.table.says({ kind: 'place', place: null }); assert.equal(b.now.is.places.table!.open, false); assert.equal(b.table.is, null);
  // Beside a screen the engine is told only of the screen, and moving the table tells it nothing.
  b.place('wall', window()); b.place('table', { ...b.now.is.places.table!, open: true }); assert.deepEqual(b.table.is!.place, box(10, 60, 800, 448)); assert.deepEqual(Object.keys(b.outs()), ['wall']);
  const docs = b.made[0]!.of('doc').length; b.table.says({ kind: 'place', place: box(20, 70, 800, 448) }); b.act({ do: 'front', output: 'table' }); b.play(200); assert.equal(b.made[0]!.of('doc').length, docs);
  b.place('wall', { ...b.now.is.places.wall!, open: false }); await b.rest(); assert.equal(b.alive(), 0); assert.notEqual(b.table.is, null, 'it stays without the engine');
  b.table.says({ kind: 'trouble', text: 'It stops' }); assert.deepEqual(b.now.is.states.table, { state: 'problem', text: 'It stops' });
  b.o.stop(); assert.equal(b.table.is, null, 'the end takes it along');
});
test('its window follows when the mm are changed, and only then', () => {
  const b = tabled(); b.open('p'); b.o.monitors(); b.place('table', window()); b.table.says({ kind: 'place', place: box(10, 60, 800, 448) }); const mm = (w: number, h: number) => b.room({ ...room(), outputs: { ...room().outputs, table: { kind: 'table', name: 'Table', widthMm: w, heightMm: h } } });
  mm(1660, 930); assert.deepEqual(b.table.is!.place, box(10, 60, 800, 448)); mm(1600, 1000); assert.deepEqual(b.table.is!.place, box(10, 60, 800, 500)); assert.equal(b.table.is!.wide, 1.6); assert.deepEqual(b.now.is.places.table, { open: true, as: 'window', x: 10, y: 60, width: 800, height: 500 });
  // The author has made it another shape: that stays, until the mm change again.
  b.table.says({ kind: 'place', place: box(10, 60, 900, 300) }); b.o.monitors(); assert.deepEqual(b.table.is!.place, box(10, 60, 900, 300));
  // Too high for the screen of the app: smaller, and in the middle.
  mm(200, 1000); const p = b.table.is!.place; assert.ok(p.height < A.work.height && Math.abs(p.width / p.height - 0.2) < 0.01, JSON.stringify(p));
});
test('a window that goes with the whole app was not closed by the author', () => {
  for (const closing of [true, false]) {
    const b = bench({}, { is: true }, { closing: () => closing }); b.open('p'); b.place('wall', window()); b.play(200); b.made[0]!.say({ type: 'outputClosed', id: 'wall' }); b.play(200);
    assert.equal(b.now.is.places.wall!.open, closing); assert.equal((b.kept.p as Record<Id, ScreenPlace>).wall!.open, closing);
  }
});
test('the table on a display: it waits for the switch, goes with the cable and comes back, and shares it with nobody', async () => {
  const b = tabled(); b.open('p'); b.place('table', full('b')); assert.equal(b.table.is, null, 'not sent yet'); b.act({ do: 'live', on: true }); assert.deepEqual([b.table.is!.full, b.table.is!.place], ['b', B.bounds]);
  b.all.is = [A]; b.o.monitors(); assert.equal(b.table.is, null, 'pulled'); assert.equal(b.now.is.places.table!.open, true); b.all.is = [A, { ...B, bounds: box(2560, 0, 3840, 2160) }]; b.o.monitors(); assert.deepEqual(b.table.is!.place, box(2560, 0, 3840, 2160), 'back, with another scaling');
  b.place('wall', full('b')); assert.equal(b.table.is, null, 'the last one that asked has it'); assert.equal(b.now.is.places.table!.open, false); assert.deepEqual(Object.keys(b.outs()), ['wall']);
  b.place('table', full('b')); assert.equal(b.table.is!.full, 'b'); assert.equal(b.now.is.places.wall!.open, false); assert.deepEqual(Object.keys(b.outs()), []);
  // Only the window of the app dies: nobody in the room sees it. Another project: it waits again.
  const n = b.table.shown; b.open('p', undefined, true); assert.equal(b.table.is!.full, 'b'); assert.ok(b.table.shown >= n); b.open('q'); assert.equal(b.table.is, null); b.open('p'); assert.equal(b.table.is, null); assert.equal(b.now.is.live, false); await b.rest();
});
test('over the app the table has the same way out, and none is no cover', () => {
  const way = { is: true }, b = tabled({}, way); b.open('p'); b.place('table', full('a')); assert.ok(b.o.covered()); b.o.uncover(); assert.equal(b.table.is, null); assert.equal(b.o.covered(), false); assert.equal(b.now.is.places.table!.open, false);
  way.is = false; b.place('table', full('a')); assert.equal(b.table.is, null); assert.match(b.now.is.states.table!.text!, /Escape/); b.o.uncover(); way.is = true;
  // The app is pulled to the display where the table waits: it must not vanish under it.
  b.place('table', full('b')); b.all.is = [{ ...A, app: false }, { ...B, app: true }]; b.o.monitors(); assert.equal(b.table.is, null); assert.equal(b.now.is.places.table!.open, false);
});
test('the table that is removed, and brought back by undo, finds its place, closed', () => {
  const b = tabled(); b.open('p'); b.place('table', window()); const { table: _, ...rest } = room().outputs; b.room({ ...room(), outputs: rest }); assert.equal(b.table.is, null); b.room(room()); assert.equal(b.table.is, null); assert.equal(b.now.is.places.table!.open, false);
});

// ---- A show: projects come and go, the windows stay ----
const other = (): Room => ({ format: 1, outputs: { a: { kind: 'screen', name: 'Front', width: 1920, height: 1080 }, strip: { ...room().outputs.strip!, host: '127.0.0.8' } as Room['outputs'][string] } });
const lit = (b: ReturnType<typeof tabled>, id: Id) => (b.given.is.screens[id] ?? []).map(l => [l.key, Math.round(l.opacity * 100)]);
test('a show: the engine and its windows stay from one project to the next; what one lacks is black, what one adds opens', async () => {
  const b = tabled({ p: { wall: full('b'), table: window({ x: 100, y: 100, width: 800, height: 448 }) }, q: { a: full('b') }, r: { a: window({ x: 50, y: 90, width: 960, height: 540 }) } });
  b.open('e'); b.o.swap(100, 'p', room(), true); b.o.frame(100, frame(0)); b.play(); b.o.frame(100, frame(0));
  assert.equal(b.made.length, 1); assert.equal(b.now.is.live, true); const [wall] = Object.keys(b.outs()); assert.deepEqual(b.outs()[wall!]!.bounds, B.bounds); assert.equal(b.table.is!.title, 'Table');
  // Its fade: over the pictures and the lamps, and done when it is black, also when no image comes.
  const l: Layer = { key: 'x', picture: { kind: 'fill', colour: { r: 1, g: 1, b: 1 } }, opacity: 1 }; b.o.frame(100, { ...frame(1), screens: { wall: [l] } });
  let done = false; void b.o.fade(0, 1000).then(() => { done = true; }); b.clock.go(500); b.o.frame(100, { ...frame(1), screens: { wall: [l] } }); assert.deepEqual(lit(b, wall!), [['x', 100], ['fill:veil', 50]]); assert.deepEqual(b.given.is.strips['lamps~strip'], [5, 10, 15, 20, 25, 30]);
  b.clock.go(500); for (const end = performance.now() + 30_000; !done && performance.now() < end;) await new Promise(r => setTimeout(r, 5)); assert.ok(done); assert.deepEqual(b.given.is.strips['lamps~strip'], [0, 0, 0, 0, 0, 0]);
  // The other project gives its screen another name, and wants it at the same place: the same window. It has no table: that stays too.
  b.o.swap(101, 'q', other(), false); assert.deepEqual(b.o.waits(), ['the first image']); b.o.frame(100, { ...frame(2), screens: { wall: [l] } }); assert.deepEqual(lit(b, wall!), [], 'a late image of the old one is nobody\'s'); b.o.frame(101, { ...frame(0), screens: { a: [l] } }); b.play();
  assert.deepEqual(Object.keys(b.outs()), [wall]); assert.equal(b.outs()[wall!]!.bounds && true, true); assert.ok(b.table.is, 'black, and there'); assert.deepEqual(b.folders.length, 1); assert.deepEqual(lit(b, wall!), [['x', 100], ['fill:veil', 100]], 'still black'); assert.deepEqual(b.o.waits(), []);
  void b.o.fade(1, 0); b.o.frame(101, { ...frame(0), screens: { a: [l] } }); assert.deepEqual(lit(b, wall!), [['x', 100]]);
  // The third one has a window at the desk: it opens, and the monitor stays black. The one of before comes back to its own.
  b.o.swap(102, 'r', other(), false); b.o.frame(102, { ...frame(0), screens: { a: [l] } }); const now = b.outs(), desk = Object.keys(now).find(k => k !== wall)!; assert.equal(Object.keys(now).length, 2); assert.deepEqual(now[wall!]!.bounds, B.bounds); assert.equal(now[desk]!.window!.x, 50); assert.deepEqual(lit(b, wall!), []); assert.deepEqual(lit(b, desk), [['x', 100]]);
  b.o.swap(103, 'p', room(), false); b.o.frame(103, { ...frame(0), screens: { wall: [l] } }); assert.deepEqual(Object.keys(b.outs()).sort(), [wall, desk].sort()); assert.deepEqual(lit(b, wall!), [['x', 100]]); assert.deepEqual(lit(b, desk), []); assert.equal(b.made.length, 1, 'one engine for all');
  // Nothing plays any more: all of it black, all of it there.
  b.o.swap(104, null, { format: 1, outputs: {} }, false); assert.equal(Object.keys(b.outs()).length, 2); assert.ok(b.table.is); assert.equal(b.alive(), 1);
  // The editor has it back: as when a project is opened.
  b.o.opened(105, 'e', false); b.o.room(105, room()); assert.equal(b.table.is, null); assert.equal(b.now.is.live, false); await b.rest(); assert.equal(b.alive(), 0);
});
test('a show over the monitor of the app: Escape is the way out, also of a window that is only kept black', () => {
  const b = tabled({ p: { wall: full('a') } }); b.o.swap(100, 'p', room(), true); b.o.frame(100, frame(0)); b.play(); b.o.frame(100, frame(0)); assert.ok(b.o.covered());
  b.o.swap(101, 'q', other(), false); b.o.frame(101, frame(0)); assert.ok(b.o.covered(), 'black, and still over the app'); b.o.uncover(); assert.equal(b.o.covered(), false); assert.deepEqual(Object.keys(b.outs()), []);
});
test('what the author had open keeps the places of its outputs over a show, also when it was never saved', () => {
  const p = window({ x: 60, y: 70, width: 640, height: 360 }), b = tabled({}), stop = (n: number, path: string | null) => { b.o.opened(-1, null, false); b.o.opened(n, path, false); b.o.room(n, room()); };
  b.o.opened(7, null, false); b.o.room(7, room()); b.o.act(7, { do: 'place', output: 'wall', place: p }); b.o.swap(100, 'p', room(), true); b.o.swap(101, 'q', other(), false); stop(7, null); assert.deepEqual(b.now.is.places.wall, p);
  // Its first save ends while the show plays.
  b.o.swap(102, 'p', room(), true); b.o.asideMoved('new'); stop(7, 'new'); assert.deepEqual(b.now.is.places.wall, p); b.o.opened(8, 'new', false); b.o.room(8, room()); assert.deepEqual(b.now.is.places.wall, p, 'and it is written');
  // Another project never gets them.
  b.o.swap(103, 'p', room(), true); stop(9, null); assert.equal(b.now.is.places.wall, undefined);
});
test('the sound goes with the light: Blackout at the desk, the fade of a show, and a change of project in it', async () => {
  const said: [number, number][] = [], b = bench({}, { is: true }, { hush: (to, ms) => said.push([to, ms]) }), heard = () => said.splice(0); b.open('p'); b.place('wall', window()); assert.deepEqual(heard(), [], 'nothing is said while nothing changes'); assert.equal(b.o.hush, 1);
  // At the desk the picture is cut; a sound that is cut would click.
  b.act({ do: 'dark', on: true }); assert.deepEqual(heard(), [[0, 400]]); assert.equal(b.o.hush, 0); b.act({ do: 'dark', on: true }); b.act({ do: 'live', on: true }); assert.deepEqual(heard(), []); b.act({ do: 'dark', on: false }); assert.deepEqual(heard(), [[1, 400]]);
  // As a show does it (stage.ts): it fades, then it is dark, and the fade is put back behind it.
  void b.o.fade(0, 1000); assert.deepEqual(heard(), [[0, 1000]]); b.play(1100); b.o.dark(true); void b.o.fade(1, 0); b.play(60); assert.deepEqual(heard(), [], 'silent all the time'); assert.equal(b.o.hush, 0);
  void b.o.fade(0, 0); b.play(40); b.o.dark(false); assert.deepEqual(heard(), []); void b.o.fade(1, 800); assert.deepEqual(heard(), [[1, 800]]); b.play(900);
  // Half way back: the rest takes the rest of the time.
  void b.o.fade(0, 1000); b.play(500); heard(); void b.o.fade(1, 1000); const [[to, ms]] = heard() as [[number, number]]; assert.equal(to, 1); assert.ok(ms > 400 && ms < 600, `${ms}`); b.play(1100);
  b.act({ do: 'dark', on: true }); heard(); b.open('z'); assert.deepEqual(heard(), [[1, 400]], 'another project begins with light, and with sound');
  void b.o.fade(0, 500); b.play(600); heard(); b.o.swap(7, 'q', room(), false); assert.deepEqual(heard(), [], 'the next project begins unheard'); void b.o.fade(1, 500); assert.deepEqual(heard(), [[1, 500]]); b.play(600);
  await b.rest();
});
test('NDI: nothing is told of it before the switch, then its name and size; off again with the switch, and never where it cannot', () => {
  const r = room(); (r.outputs.wall as { ndi?: true }).ndi = true; type Ndi = { ndi?: { name: string; maxW: number; maxH: number } };
  const b = bench(); b.open('p', r); b.place('wall', window()); b.place('side', window());
  assert.doesNotMatch(JSON.stringify(b.made[0]!.heard), /ndi/i, 'nothing before the switch');
  b.act({ do: 'live', on: true }); assert.deepEqual((b.outs().wall as Ndi).ndi, { name: 'ArtLux Interactive - Wall', maxW: 1920, maxH: 1080 }); assert.equal((b.outs().side as Ndi).ndi, undefined); assert.equal(b.now.is.noNdi, undefined);
  b.act({ do: 'dark', on: true }); assert.ok((b.outs().wall as Ndi).ndi, 'Blackout: it sends black, and the others do not lose it'); b.act({ do: 'dark', on: false });
  b.act({ do: 'live', on: false }); assert.equal((b.outs().wall as Ndi).ndi, undefined);
  const c = bench({}, { is: true }, { ndi: 'Not here' }); c.open('p', r); c.place('wall', window()); c.act({ do: 'live', on: true }); assert.doesNotMatch(JSON.stringify(c.made[0]!.heard), /ndi/i); assert.equal(c.now.is.noNdi, 'Not here');
});
test('NDI: in a show it goes with the project that plays, and the next one without the tick sends nothing', () => {
  const r = room(); (r.outputs.wall as { ndi?: true }).ndi = true;
  const b = bench({ p: { wall: window({ x: 100, y: 100, width: 960, height: 540 }) }, q: { wall: window({ x: 100, y: 100, width: 960, height: 540 }) } }); b.o.swap(1, 'p', r, true); b.play(); b.o.frame(1, frame(0)); b.play();
  const all = () => Object.values(b.outs()) as { ndi?: { name: string } }[]; assert.deepEqual(all().map(x => x.ndi?.name).filter(Boolean), ['ArtLux Interactive - Wall']);
  b.o.swap(2, 'q', room(), false); b.play(); assert.deepEqual(all().map(x => x.ndi?.name).filter(Boolean), []);
});
test('what goes to other programs: an engine of its own while it may go out, and why not where it cannot', async () => {
  const scene = (node: string, sent?: true) => ({ key: `0/${node}`, run: '0', node, width: 640, height: 360, shown: true, ...(sent && { sent }) }), layer = (node: string): Layer => ({ key: `s:${node}`, picture: { kind: 'scene', run: '0', node, width: 640, height: 360 }, opacity: 1 } as unknown as Layer);
  const shown: { p: Project; f: RoomFrame }[] = [], asked: Record<string, { by: string; name: string }>[] = []; let made = 0, stopped = 0, ended = 0;
  const b = bench({}, { is: true }, { send: { no: { spout: 'Spout exists only on Windows' }, end: () => { ended++; }, engine: () => { made++; return { show: (p: Project, f: RoomFrame) => { shown.push({ p, f }); return []; }, sends: (x: typeof asked[0]) => { asked.push(x); }, stop: async () => { stopped++; }, folder() {}, scenes: { sheet: null, painted() {}, drew() {}, closed() {} } } as unknown as ReturnType<NonNullable<Parameters<typeof createOutputs>[0]['engine']>>; } } });
  const r = room(); r.outputs.stream = { kind: 'sender', name: 'Stream', by: 'ndi', width: 640, height: 360 }; r.outputs.local = { kind: 'sender', name: 'Local', by: 'spout', width: 640, height: 360 };
  b.open('p', r); b.place('wall', window()); const give = () => { b.o.frame(1, { t: 0, screens: { wall: [layer('a')], side: [], stream: [layer('b')], local: [] }, strips: { strip: [0, 0, 0, 0, 0, 0] }, scenes: [scene('a'), scene('b', true)], problems: [] } as unknown as RoomFrame); };
  give(); assert.equal(made, 0); assert.deepEqual(b.given.is.scenes!.map(s => s.node), ['a'], 'not drawn for nobody'); b.o.act(1, { do: 'place', output: 'stream', place: window() }); assert.equal(b.now.is.places.stream, undefined, 'it never gets a window');
  b.o.act(1, { do: 'live', on: true }); give(); assert.equal(made, 1); assert.deepEqual(asked.at(-1), { stream: { by: 'ndi', name: 'ArtLux Interactive - Stream' } });
  assert.deepEqual(shown.at(-1)!.f.scenes!.map(s => s.node), ['b']); assert.equal(shown.at(-1)!.p.room.outputs.stream!.kind, 'screen'); assert.equal(shown.at(-1)!.p.room.outputs.wall, undefined); assert.deepEqual(b.given.is.scenes!.map(s => s.node), ['a', 'b'], 'the first one says where each picture stands');
  assert.deepEqual(b.now.is.states.local, { state: 'problem', text: 'Spout exists only on Windows' }); assert.equal(b.now.is.states.stream, undefined, 'not said before it is so');
  const name = 'ArtLux Interactive - Stream'; b.o.sent({ by: 'ndi', name, why: null, n: 1 }); assert.deepEqual(b.now.is.states.stream, { state: 'sending' }); b.o.sent({ by: 'ndi', name, why: 'NDI is not on this PC.', n: 1 }); assert.deepEqual(b.now.is.states.stream as object, { state: 'problem', text: 'NDI is not on this PC.' }); b.o.sent({ by: 'ndi', name: null, why: null, n: 0 }); assert.ok(!('stream' in b.now.is.states), 'its process ended');
  b.o.act(1, { do: 'dark', on: true }); give(); assert.deepEqual(shown.at(-1)!.f.screens.stream, []); b.o.act(1, { do: 'dark', on: false });
  b.o.act(1, { do: 'live', on: false }); assert.equal(ended, 1, 'at once'); await settle(); assert.equal(stopped, 1); give(); assert.deepEqual(b.given.is.scenes!.map(s => s.node), ['a']); assert.equal(made, 1);
  b.o.act(1, { do: 'live', on: true }); assert.equal(made, 2); b.o.opened(9, 'q', false); await settle(); assert.deepEqual([made, stopped, ended], [2, 2, 2], 'another project: off again');
});
