import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Layer, Output, RoomFrame } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { mediaIn, probe, startRoomEngine, toEngine } from '../src/index.ts';
import { stage } from './help.ts';
import type { Fake } from './help.ts';
/** Processor time of this process, in ms: what others do on the PC does not count, slow code does. */
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

const dir = mkdtempSync(join(tmpdir(), 'ix-engine-t-')); mkdirSync(join(dir, 'assets')); after(() => rmSync(dir, { recursive: true, force: true }));
const box = (type: string, ...inside: (Buffer | number[])[]) => { const b = Buffer.concat(inside.map(x => Buffer.from(x as Buffer))), h = Buffer.alloc(8); h.writeUInt32BE(b.length + 8); h.write(type, 4, 'latin1'); return Buffer.concat([h, b]); };
const u32 = (...n: number[]) => { const b = Buffer.alloc(n.length * 4); n.forEach((x, i) => b.writeUInt32BE(x, i * 4)); return b; };
/** The skeleton of a film: 120 images, 25 per second. */
const entry = (codec: string, w = 640) => { const b = Buffer.alloc(78); b.writeUInt16BE(w, 24); b.writeUInt16BE(360, 26); return box(codec, b, codec === 'avc1' ? box('avcC', [1]) : codec === 'hvc1' ? box('hvcC', [1]) : []); };
const movie = (codec: string, before: Buffer = Buffer.alloc(0), w = 640) => Buffer.concat([box('ftyp', u32(0)), before, box('mdat', Buffer.alloc(100)), box('moov',
  box('trak', box('mdia', box('mdhd', u32(0, 0, 0, 48000, 0)), box('hdlr', u32(0, 0), Buffer.from('soun')))),
  box('trak', box('mdia', box('mdhd', u32(0, 0, 0, 600, 0)), box('hdlr', u32(0, 0), Buffer.from('vide')), box('minf', box('stbl', box('stsd', u32(0, 1), entry(codec, w)), box('stts', u32(0, 2, 100, 24, 20, 24)))))))]);
const put = (name: string, b: Buffer) => { const p = join(dir, 'assets', name); writeFileSync(p, b); return p; };
const piece = (type: string, ...n: number[]) => Buffer.concat([u32(n.length), Buffer.from(type), Buffer.from(n), u32(0)]);
const png = (type: number, w = 8, h = 8) => Buffer.concat([u32(0x89504e47, 0x0d0a1a0a), piece('IHDR', ...u32(w, h), 8, type, 0, 0, 0), piece('IDAT', 1, 2, 3), piece('IEND')]);
const jpg = (w: number, h: number) => Buffer.from([255, 216, 255, 224, 0, 4, 9, 9, 255, 255, 194, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 0, 0]);
const webp = (type: string, ...n: number[]) => { const b = Buffer.concat([Buffer.from(`RIFF0000WEBP${type}0000`), Buffer.from(n), Buffer.alloc(8)]); b.writeUInt32LE(b.length - 8, 4); return b; };

test('files are known by their bytes', () => {
  assert.deepEqual(probe(put('a.mp4', movie('avc1'))), { kind: 'mp4', alpha: false, wide: 16 / 9 }); assert.deepEqual(probe(put('b.mov', movie('hvc1'))), { kind: 'mp4', alpha: false, wide: 16 / 9 });
  assert.deepEqual(probe(put('h.mov', movie('Hap5'))), { kind: 'hap', alpha: true, lastMs: 4780, wide: 16 / 9 }); assert.equal((probe(put('h1.mov', movie('Hap1'))) as any).alpha, false);
  assert.match(String(probe(put('q.mov', movie('HapM')))), /HapM/); assert.match(String(probe(put('p.mov', movie('apcn')))), /apcn/); assert.match(String(probe(put('f.mp4', movie('avc1', box('moof', u32(0)))))), /fragments/);
  assert.match(String(probe(put('cut.mp4', movie('avc1').subarray(0, 60)))), /not complete/); assert.match(String(probe(put('empty.mp4', Buffer.alloc(0)))), /not a film/); assert.equal(probe(join(dir, 'no.mp4')), 'is missing');
  assert.deepEqual(probe(put('a.png', png(6))), { kind: 'image', alpha: true, wide: 1 }); assert.deepEqual(probe(put('b.png', png(2))), { kind: 'image', alpha: false, wide: 1 }); assert.deepEqual(probe(put('c.jpg', jpg(640, 480))), { kind: 'image', alpha: false, wide: 4 / 3 });
});

test('a file outside the project is not read; one that is replaced is looked at again', () => {
  let t = 0; const m = mediaIn(dir, () => t);
  for (const f of ['../x.mp4', 'C:/Windows/win.ini', '', 'assets/../../x.mp4']) assert.match(String(m(f)), /not in the project folder/);
  assert.match(String(m('assets/new.mp4')), /missing/); put('new.mp4', movie('avc1')); t = 500; assert.match(String(m('assets/new.mp4')), /missing/); t = 1500; assert.match(String(m('assets/new.mp4')), /missing/); t = 2500; assert.equal((m('assets/new.mp4') as any).kind, 'mp4');
  m.mark(join(dir, 'assets', 'new.mp4'), 'no'); t = 9999; assert.equal(m('assets/new.mp4'), 'no'); put('new.mp4', movie('hvc1', Buffer.alloc(0)).subarray(0)); put('new.mp4', Buffer.concat([movie('avc1'), box('free')])); t = 20_000; assert.equal(m('assets/new.mp4'), 'no'); t = 21_000; assert.equal((m('assets/new.mp4') as any).kind, 'mp4');
});

const film = (n: string): Layer => ({ key: `film:${n}`, picture: { kind: 'film', player: n, file: `assets/${n}.mp4`, time: 1000, playing: true }, opacity: 1 });
const frame = (...wall: Layer[]): RoomFrame => ({ t: 0, screens: { wall, side: [] }, strips: { strip: new Array<number>(360).fill(9) }, problems: [] });

test('the room survives the engine: a new one hears settings, document and the last frame, before anything new', () => {
  put('a.mp4', movie('avc1')); const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn();
  r.show(p, frame(film('a'))); s.now().hello(); assert.deepEqual(s.now().heard.map(m => m.type), ['output', 'doc', 'tick']);
  r.show(p, frame(film('a'))); assert.equal(s.now().of('doc').length, 1); s.now().exit(1); r.show(p, frame(film('a'))); s.clock.go(200); s.now().hello();
  const h = s.now().heard; assert.deepEqual(h.map(m => m.type), ['output', 'doc', 'tick']); assert.equal(h[1]!.doc.rev, h[2]!.rev); assert.equal(h[2]!.mp4['layer:film:a'], 1_000_000); assert.deepEqual(h[2]!.lights['strip:0'], new Array(360).fill(9));
  r.show(p, frame(film('a'))); assert.equal(s.now().of('doc').length, 1); assert.equal(s.now().of('tick').at(-1)!.rev, h[1]!.doc.rev);
});

test('a file the engine cannot open is left out, the rest goes on', () => {
  put('a.mp4', movie('avc1')); put('bad.mp4', movie('avc1')); const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(), both = () => r.show(p, frame(film('a'), film('bad')));
  both(); s.now().hello(); assert.deepEqual(both(), []); s.now().print('artlux-engine: frame failed: surface layer:film:bad: MP4 no avcC');
  assert.match(both()[0]!.text, /bad\.mp4 cannot be shown/); const d = s.now().of('doc').at(-1)!.doc.sources; assert.ok(d['layer:film:a']); assert.ok(!d['layer:film:bad']); assert.ok(!s.events.some(e => e.kind === 'failed')); assert.match(s.texts('problem')[0]!, /left out/);
  s.now().print('artlux-engine: frame failed: something else'); assert.deepEqual(s.texts('failed'), ['something else']);
});

test('another room sends new settings; other displays open windows; dark goes first when asked', async () => {
  const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(); r.show(p, frame()); s.now().hello();
  r.show({ ...p, name: 'x' }, frame()); assert.equal(s.now().of('doc').length, 1);
  r.displays({ wall: { x: 0, y: 0, width: 10, height: 10 } }); r.show(p, frame()); assert.equal(s.now().of('doc').at(-1)!.doc.projectors.length, 1); assert.equal(s.now().of('output').length, 2);
  const e = r.stop({ dark: true }); s.clock.go(150); await e; const last = s.now().of('tick').at(-1)!; assert.ok(last.lights['strip:0'].every((b: number) => b === 0)); assert.equal(s.alive(), 0);
});

test('a screen in a window: moved and resized by hand, kept in shape, not opened again once closed', async () => {
  const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), at = { x: 5, y: 6, width: 960, height: 540 }, doc = () => s.now().of('doc').at(-1)!.doc, places = () => s.events.filter(e => e.kind === 'place'); let p = autumn();
  Object.assign(p.room.outputs.wall!, { width: 1920, height: 1080 }); r.displays({ wall: { ...at, window: true } }); r.show(p, frame()); s.now().hello();
  assert.deepEqual(doc().projectors[0].window, at); assert.equal(doc().projectors[0].bounds, undefined); assert.equal(doc().projectors[0].title, p.room.outputs.wall!.name);
  const move = (x: number, y: number, w: number, h: number) => { s.now().say({ type: 'outputPlace', id: 'wall', x, y, w, h }); r.show(p, frame()); return doc().projectors[0].window; };
  assert.deepEqual(move(-300, 0, 960, 540), { x: -300, y: 0, width: 960, height: 540 });
  const is = (x: number, y: number, width: number, height: number) => ({ x, y, width, height }), later = () => s.clock.go(2000, () => { r.show(p, frame()); }); later();
  // One edge pulled: right, left, bottom, top. What nobody moved stays.
  assert.deepEqual(move(-300, 0, 1280, 540), is(-300, 0, 1280, 720)); later(); assert.deepEqual(move(20, 0, 960, 720), is(20, 0, 960, 540)); later();
  assert.deepEqual(move(20, 0, 960, 720), is(20, 0, 1280, 720)); later(); assert.deepEqual(move(20, 180, 1280, 540), is(20, 180, 960, 540)); later();
  // Corners: bottom right, top left; maximised.
  assert.deepEqual(move(20, 180, 1000, 900), is(20, 180, 1000, 563)); later(); assert.deepEqual(move(120, 283, 900, 460), is(202, 283, 818, 460)); later(); assert.deepEqual(move(0, 23, 1794, 1009), is(0, 23, 1794, 1009)); later();
  // Never lost.
  assert.deepEqual(move(0, 23, 300, 5), is(0, 23, 160, 90)); later();
  for (let w = 1; w < 700; w += 3) { const one = move(0, 0, w, 333), two = move(0, 0, one.width, one.height); assert.deepEqual(two, one); assert.ok(one.width >= 160); later(); }
  // Other proportions: the window follows, and the app hears of it. A very flat one does not shrink when it is moved.
  const shaped = (width: number, height: number) => { p = { ...p, room: { ...p.room, outputs: { ...p.room.outputs, wall: { ...p.room.outputs.wall!, width, height } as never } } }; r.show(p, frame()); return doc().projectors[0].window; };
  move(0, 0, 960, 540); later(); assert.deepEqual(shaped(1080, 1920), is(0, 0, 304, 540)); assert.deepEqual((places().at(-1) as any).place, is(0, 0, 304, 540));
  shaped(4000, 100); move(0, 0, 1531, 38); later(); const flat = move(0, 0, 1531, 38); assert.deepEqual(move(50, 9, flat.width, flat.height), { ...flat, x: 50, y: 9 }); later(); shaped(1920, 1080);
  // Something that refuses our size: it ends.
  const start = s.now().of('doc').length; for (let i = 0; i < 30; i++) { move(0, 0, 500, 100 + i % 2); s.clock.go(400); }
  const sent = s.now().of('doc').slice(start + 10).map(d => d.doc.projectors[0].window); assert.ok(sent.every(w => w.width === 500 && w.height <= 101)); later();
  assert.equal(r.front('wall'), true); assert.deepEqual(s.now().of('outputFront').at(-1), { type: 'outputFront', id: 'wall' }); assert.equal(r.front('side'), false);
  const n = places().length; s.now().say({ type: 'outputPlace', id: 'wall', x: 1, y: 1, w: 0, h: 5 }); s.now().say({ type: 'outputPlace', id: 'other', x: 1, y: 1, w: 5, h: 5 }); assert.equal(places().length, n);
  s.now().say({ type: 'outputClosed', id: 'wall' }); assert.equal((places().at(-1) as any).place, null); s.now().exit(1); while (!s.alive()) s.clock.go(50); s.now().hello(); assert.deepEqual(doc().projectors, []); r.show(p, frame()); assert.deepEqual(doc().projectors, []);
  s.now().say({ type: 'outputPlace', id: 'wall', x: 1, y: 1, w: 5, h: 5 }); r.show(p, frame()); assert.deepEqual(doc().projectors, []);
  r.displays({ wall: at }); r.show(p, frame()); assert.deepEqual(doc().projectors[0].bounds, at); assert.equal(doc().projectors[0].window, undefined);
  await Promise.all([r.stop(), s.clock.go(10)]);
});

test('moving a window does not bring back the pictures that killed the engine', () => {
  put('a.mp4', movie('avc1')); const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(), show = () => r.show(p, frame(film('a')));
  r.displays({ wall: { x: 0, y: 0, width: 960, height: 540, window: true } }); show(); s.now().hello();
  for (let i = 0; i < 3; i++) { s.now().exit(1); while (!s.alive()) s.clock.go(50); s.now().hello(); show(); }
  assert.match(show().map(x => x.text).join(), /falls each time/); s.now().say({ type: 'outputPlace', id: 'wall', x: 9, y: 9, w: 960, h: 540 }); show(); assert.match(show().map(x => x.text).join(), /falls each time/);
});

test('too large, damaged or cut off: found before the engine hears of it', () => {
  const says = (n: string, b: Buffer) => String(probe(put(n, b)) as string);
  assert.match(says('w.png', png(2, 8193, 8)), /8193 × 8.*8192/); assert.match(says('t.jpg', jpg(8, 9000)), /8 × 9000/); assert.match(says('w.mp4', movie('avc1', undefined, 9000)), /9000 × 360/);
  assert.match(says('x.webp', webp('VP8X', 0, 0, 0, 0, 0, 32, 0, 7, 0, 0)), /8193 × 8/); assert.match(says('l.webp', webp('VP8L', 47, 0, 32, 0, 0)), /8193 × 1/); assert.match(says('v.webp', webp('VP8 ', 0, 0, 0, 157, 1, 42, 1, 32, 8, 0)), /8193 × 8/);
  assert.deepEqual(probe(put('ok.webp', webp('VP8X', 0, 0, 0, 0, 255, 31, 0, 7, 0, 0))), { kind: 'image', alpha: true, wide: 1024 }); assert.deepEqual(probe(put('ok.png', png(2, 8192, 8192))), { kind: 'image', alpha: false, wide: 1 });
  assert.match(says('c.png', png(2).subarray(0, 50)), /not complete/); assert.match(says('z.png', Buffer.concat([png(2).subarray(0, 33), Buffer.alloc(40)])), /damaged/); assert.match(says('c2.jpg', jpg(8, 8).subarray(0, 8)), /not complete/);
  const q = structuredClone(autumn()); Object.assign(q.room.outputs.wall!, { width: 8193 }); const b = toEngine(q, { media: mediaIn(dir, () => 0) }); assert.match(b.problems[0]!.text, /8193.*8192/); assert.ok(!b.screens.some(s => s.id === 'wall'));
});

test('a file of fill bytes or of tiny boxes does not hold up the app', () => {
  const fill = Buffer.alloc(4 << 20, 0xff); fill[1] = 0xd8;
  const tiny = Buffer.alloc(32 << 20); for (let at = 0; at < tiny.length; at += 8) { tiny.writeUInt32BE(8, at); tiny.write('free', at + 4); }
  const plain = jpg(640, 480), filled = Buffer.concat([plain.subarray(0, 2), Buffer.alloc(100_000, 0xff), plain.subarray(2)]);
  put('fill.jpg', fill); put('tiny.mp4', tiny); put('filled.jpg', filled);
  const from = cpu();
  assert.match(String(probe(join(dir, 'assets', 'fill.jpg'))), /not complete/); assert.match(String(probe(join(dir, 'assets', 'tiny.mp4'))), /not a film/);
  assert.deepEqual(probe(join(dir, 'assets', 'filled.jpg')), { kind: 'image', alpha: false, wide: 4 / 3 });
  assert.ok(cpu() - from < 3000, `${cpu() - from} ms`);
});

const image = (n: string): Layer => ({ key: `image:${n}`, picture: { kind: 'image', file: `assets/${n}` }, opacity: 1 });
const lit = (f: Fake, id = 'strip:0') => f.of('tick').at(-1)!.lights[id] as number[] | undefined;

test('an engine that falls without pictures too: they are not blamed, the pauses grow, and the reason is said', () => {
  put('k.png', png(2)); const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(), show = () => r.show(p, frame(image('k.png'))); let n = 0, ill = true;
  const live = (ms: number) => { for (let t = 0; t < ms; t += 50) { s.clock.go(50); if (s.alive() && r.engine.state !== 'up') { n++; s.now().hello(); show(); if (ill) { s.now().say({ type: 'ends', why: 'It cannot draw: x.' }); s.now().exit(1); } } show(); } };
  show(); live(30_000); assert.ok(n >= 4 && n <= 6, `${n} starts`); assert.match(s.texts('state').at(-1)!, /It cannot draw: x\. It starts again in 60 s/); assert.ok(!show().some(x => /falls each time/.test(x.text)));
  const was = n; live(120_000); assert.ok(n - was <= 2, 'once a minute');
  ill = false; live(61_000); assert.equal(r.engine.state, 'up'); assert.equal(s.now().of('doc').at(-1)!.doc.surfaces.length, 2, 'the pictures are back by themselves');
});

test('two files that the engine cannot open, from the start: the lamps come, both are left out', () => {
  put('i1.png', png(2)); put('i2.png', png(2)); put('i3.png', png(2)); const s = stage(), p = autumn();
  // As serve.rs: a bad file in the document stops every frame, and only the first is said.
  s.next.with = f => { let said = false; const write = f.stdin.write; f.stdin.write = l => {
    const m = JSON.parse(l); if (m.type !== 'tick') return write(l);
    const bad = Object.entries(f.of('doc').at(-1)!.doc.sources as Record<string, { path?: string }>).find(([, x]) => /i[123]/.test(x.path ?? '')); f.draws = !bad; write(l);
    if (bad && !said) { said = true; s.clock.after(5, () => f.print(`artlux-engine: frame failed: surface ${bad[0]}: ${bad[1].path}: bad`)); } }; };
  const q = startRoomEngine({ ...s.options, folder: dir }); const show = () => q.show(p, frame(image('i1.png'), image('i2.png'), image('i3.png')));
  show(); s.now().hello(); for (let t = 0; t < 2000 && !(s.now().draws && s.now().of('tick').length); t += 20) { s.clock.go(20); show(); if (q.engine.state !== 'up' && s.alive()) s.now().hello(); }
  assert.equal(show().length, 3); assert.equal(lit(s.now())![0], 9); assert.equal(q.engine.stats.frames > 0, true); assert.ok(s.clock.t <= 1100, `${s.clock.t} ms`);
});

test('pictures that kill the engine at each start: the lamps go on without them, until the pictures change', () => {
  put('k.png', png(2)); put('fine.png', png(2)); const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(), show = (n: string) => r.show(p, frame(image(n))); let n = 0;
  const live = (what: string) => { for (let t = 0; t < 4000; t += 50) { s.clock.go(50); if (s.alive() && r.engine.state !== 'up') { n++; s.now().hello(); } show(what); if (r.engine.state === 'up' && s.now().of('doc').some(m => JSON.stringify(m).includes('k.png'))) s.now().exit(70); } };
  show('k.png'); live('k.png'); assert.equal(n, 4); assert.equal(r.engine.state, 'up'); const d = s.now().of('doc').at(-1)!.doc; assert.deepEqual([d.surfaces, d.projectors], [[], []]); assert.equal(lit(s.now())![0], 9);
  assert.match(show('k.png').map(x => x.text).join(), /black until they change/); assert.ok(s.texts('problem').some(t => t.includes('falls each time')));
  live('fine.png'); assert.equal(n, 4); assert.equal(s.now().of('doc').at(-1)!.doc.surfaces.length, 2); assert.deepEqual(show('fine.png'), []);
  // The same ones again: known.
  live('k.png'); assert.equal(n, 4); assert.equal(s.now().of('doc').at(-1)!.doc.surfaces.length, 0);
});

test('dark means dark: with show() going on, with other displays, and with an engine that is starting again', async () => {
  for (const how of ['show', 'displays', 'restart', 'gone'] as const) {
    const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(); r.show(p, frame()); s.now().hello(); r.show(p, frame());
    if (how === 'displays') r.displays({}); if (how === 'restart' || how === 'gone') s.now().exit(1);
    let done = false; const e = r.stop({ dark: true }).then(() => { done = true; });
    if (how === 'restart') { s.clock.go(1000); assert.equal(s.made.length, 2); s.now().hello(); }
    for (let i = 0; i < (how === 'gone' ? 400 : 12); i++) { s.clock.go(16); assert.deepEqual(r.show(p, frame()), []); }
    await e; assert.ok(done); assert.equal(s.alive(), 0);
    if (how === 'gone') assert.match(s.texts('problem').join(), /could not be darkened/); else { assert.ok(lit(s.now())!.every(b => b === 0), how); assert.ok(s.now().of('tick').at(-1)!.lights['strip:0'].length === 360); assert.deepEqual(s.texts('problem'), []); }
  }
});

test('lamps that leave the room get black for a second, also when the engine was away; what is still used is not touched', () => {
  const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(), doc = () => s.now().of('doc').at(-1)!.doc; r.show(p, frame()); s.now().hello();
  const move = (o: object) => { const q = structuredClone(p); Object.assign(q.room.outputs.strip!, o); return q; }, a = move({ host: '127.0.0.9' });
  r.show(a, frame()); const lights = s.now().of('tick').at(-1)!.lights, f = doc().fixtures; assert.deepEqual(f.map((x: any) => doc().controllers.find((c: any) => c.id === x.controllerId).ip), ['127.0.0.9', (p.room.outputs.strip as any).host]);
  assert.equal(lights[f[0].id][0], 9); assert.deepEqual(lights[f[1].id], new Array(360).fill(0)); assert.deepEqual(doc().lights, f.map((x: any) => x.id));
  s.clock.go(999); r.show(a, frame()); assert.equal(doc().fixtures.length, 2); s.clock.go(1); r.show(a, frame()); assert.equal(doc().fixtures.length, 1);
  // Moved by 10 channels, in the same box: only the 10 that are free now.
  const start = (p.room.outputs.strip as any).channel, b = move({ host: '127.0.0.9', channel: start + 10 }); r.show(b, frame()); assert.deepEqual(doc().fixtures.slice(1).map((x: any) => x.startAddress), [start]); assert.equal(s.now().of('tick').at(-1)!.lights[doc().fixtures[1].id].length, 10);
  // Taken away while the engine is not there: the next one still owes the black.
  s.now().exit(1); const none = structuredClone(b); delete none.room.outputs.strip; r.show(none, frame()); s.clock.go(5000); r.show(none, frame()); s.now().hello(); r.show(none, frame()); assert.ok(Object.values(s.now().of('tick').at(-1)!.lights).flat().every(x => x === 0)); assert.ok(doc().fixtures.length >= 1);
  s.clock.go(1000); r.show(none, frame()); assert.equal(doc().fixtures.length, 0);
  // An edit that changes no address costs one document, not two.
  const docs = s.now().of('doc').length; const same = structuredClone(none); r.show(same, frame()); s.clock.go(2000); r.show({ ...same }, frame()); assert.equal(s.now().of('doc').length, docs + 1);
});

test('a replaced file is another one for the engine: another path to the same place, once it lies still', () => {
  let t = 0; const m = mediaIn(dir, () => t), seen = new Set<string>(); put('r.png', png(2)); seen.add((m('assets/r.png') as any).path);
  for (let i = 1; i <= 20; i++) {
    put('r.png', Buffer.concat([png(2), Buffer.alloc(i)])); t += 1000; assert.ok(seen.has((m('assets/r.png') as any).path)); t += 1000; const now = m('assets/r.png') as any;
    assert.equal(now.version, i); assert.ok(!seen.has(now.path)); assert.equal(resolve(now.path), join(dir, 'assets', 'r.png')); assert.equal((probe(now.path) as any).kind, 'image'); seen.add(now.path);
  }
  m.mark([...seen].at(-1)!, 'no'); assert.equal(m('assets/r.png'), 'no');
  // In a film's place the old one stays under the new one while that opens.
  const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(); put('f.mp4', movie('avc1')); s.now().hello(); r.show(p, frame(film('f'))); s.clock.go(5000); r.show(p, frame(film('f'))); put('f.mp4', Buffer.concat([movie('avc1'), box('free')]));
  for (let i = 0; i < 2; i++) { s.clock.go(1000); r.show(p, frame(film('f'))); } assert.deepEqual(s.now().of('doc').at(-1)!.doc.sources['screen:wall'].layers.map((l: any) => l.key), ['layer:film:f', 'layer:film:f~1']);
});

test('lamps alone: a rename or a moved strip does not try the pictures again; another screen does, and one death ends that', () => {
  put('k.png', png(2)); const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }); let p = autumn(), dark = 0;
  const live = (ms: number) => { for (let t = 0; t < ms; t += 16) { if (s.alive() && r.engine.state !== 'up') s.now().hello(); r.show(p, frame(image('k.png'))); if (r.engine.state !== 'up') dark += 16; else if (JSON.stringify(s.now().of('doc').at(-1)).includes('k.png')) s.now().exit(70); s.clock.go(16); } };
  live(8000); const n = s.made.length; assert.equal(n, 4); dark = 0;
  for (const o of [{ name: 'other' }, { host: '127.0.0.8' }]) { p = structuredClone(p); Object.assign(p.room.outputs.strip!, o); live(5000); } assert.equal(s.made.length, n); assert.equal(dark, 0);
  p = structuredClone(p); Object.assign(p.room.outputs.wall!, { width: 1000 }); live(5000); assert.equal(s.made.length, n + 1); assert.ok(dark <= 300, `${dark} ms`); assert.equal(s.now().of('doc').at(-1)!.doc.surfaces.length, 0);
});

test('stop called twice is one stop: the dark image still gets its time', async () => {
  const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(); r.show(p, frame()); s.now().hello(); r.show(p, frame());
  const a = r.stop({ dark: true }); assert.equal(r.stop({ dark: true }), a); assert.equal(r.stop(), a); s.clock.go(100); assert.ok(!s.now().ended); s.clock.go(50); await a;
  assert.ok(lit(s.now())!.every(b => b === 0)); assert.equal(s.now().of('tick').length, 3); assert.deepEqual(s.texts('problem'), []); assert.equal(s.now().heard.filter(m => m.quit).length, 1);
});

const over = (l: Layer[], colour = 9): RoomFrame => ({ t: 0, screens: {}, strips: { strip: new Array<number>(360).fill(colour) }, sampled: { strip: { layers: l, from: { x: 0, y: 0 }, to: { x: 1, y: 0 }, width: 0 } }, problems: [] });
test('a strip that reads a film: it waits for the word of the engine, also of a new one, and goes dark like the others', async () => {
  put('a.mp4', movie('avc1')); const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(), a = () => { r.show(p, over([film('a')])); return s.now().of('tick').at(-1)!.over['strip:0']; }, there = () => s.now().say({ type: 'filmReady', key: 'layer:film:a', path: s.now().of('doc').at(-1)!.doc.sources['layer:film:a'].path });
  r.show(p, over([film('a')])); s.now().hello(); assert.equal(s.now().of('doc')[0]!.doc.filmReady, true); assert.equal(a(), 0); there(); assert.equal(a(), 1);
  assert.equal(s.now().of('doc').length, 1); assert.equal(s.events.filter(e => (e.kind as string) === 'film').length, 0);
  s.now().exit(1); while (!s.alive()) s.clock.go(50); s.now().hello(); assert.equal(s.now().of('tick').at(-1)!.over['strip:0'], 0); assert.deepEqual(lit(s.now()), new Array(360).fill(9)); there(); assert.equal(a(), 1);
  const e = r.stop({ dark: true }); s.clock.go(150); await e; const t = s.now().of('tick').at(-1)!; assert.ok(lit(s.now())!.every(b => b === 0)); assert.ok(!t.over['strip:0']);
});

test('a film that the engine says it cannot open: its name is said, the strip keeps its light, no document goes again', () => {
  put('d.mp4', movie('avc1')); const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(); r.show(p, over([], 200)); s.now().hello(); r.show(p, over([film('d')], 0));
  const n = s.now().of('doc').length, path = s.now().of('doc').at(-1)!.doc.sources['layer:film:d'].path; assert.equal(s.now().of('doc').at(-1)!.doc.windowsAsAsked, true); s.now().say({ type: 'filmFailed', key: 'layer:film:d', path, text: 'no picture in it' });
  const said = r.show(p, over([film('d')], 0)); assert.deepEqual(said.map(x => [x.output, x.text]), [['strip', 'd.mp4 cannot be shown: no picture in it. The strip keeps what it had.']]); assert.equal(lit(s.now())![0], 200); assert.equal(s.now().of('doc').length, n);
});

test('a file of a strip that the engine cannot open: left out by name, whichever way it says so, and a second one too', () => {
  for (const n of ['s1', 's2']) put(`${n}.png`, png(2)); const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(), show = () => r.show(p, over([image('s1.png'), image('s2.png')])); show(); s.now().hello(); show();
  const path = (n: string) => s.now().of('doc').at(-1)!.doc.sources[`layer:image:${n}.png`]?.path;
  s.now().say({ type: 'owns', rev: 1, owns: false, why: `surface 'strip:strip:0': timeline clip: ${path('s1')}: bad` }); assert.match(show().map(x => x.text).join(), /s1\.png cannot be shown/); assert.equal(path('s1'), undefined); assert.ok(path('s2'));
  s.now().print(`artlux-engine: frame failed: surface layer:image:s2.png: ${path('s2')}: bad`); assert.equal(show().length, 2); assert.equal(path('s2'), undefined); assert.equal(lit(s.now())![0], 9); assert.ok(!s.events.some(e => e.kind === 'failed'));
});

test('pictures of a strip that kill the engine at each start: the strip goes on with its colour', () => {
  put('k.png', png(2)); const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(), show = () => r.show(p, over([image('k.png')]));
  show(); for (let t = 0; t < 4000; t += 50) { s.clock.go(50); if (s.alive() && r.engine.state !== 'up') s.now().hello(); show(); if (r.engine.state === 'up' && JSON.stringify(s.now().of('doc').at(-1)).includes('k.png')) s.now().exit(70); }
  assert.equal(r.engine.state, 'up'); assert.equal(lit(s.now())![0], 9); assert.match(show().map(x => `${x.output} ${x.text}`).join(), /strip .*shows its colour until they change/);
});

test('a test picture that vanished is taken away and said; the screens go on, and the next one comes', () => {
  const s = stage(), r = startRoomEngine({ ...s.options, folder: dir, displays: { wall: { x: 0, y: 0, width: 100, height: 100 } } }), p = autumn(), a = put('test.png', png(2)), show = () => r.show(p, frame()), top = () => s.now().of('doc').at(-1)!.doc.sources['layer:aid:wall'];
  show(); s.now().hello(); show(); assert.deepEqual(r.aids({ wall: { path: a, over: 0.9 } }), {}); show(); assert.equal(top().path, a, 'on in the next frame');
  rmSync(a); s.now().print(`artlux-engine: frame failed: surface layer:aid:wall: ${a}: not found`); assert.equal(top(), undefined, 'at once, not with the next frame'); assert.deepEqual(s.texts('failed'), []);
  assert.deepEqual(show().filter(x => x.output === 'wall').map(x => /test picture cannot be shown/.test(x.text)), [true]); assert.equal(s.alive(), 1);
  put('test.png', png(2)); assert.deepEqual(r.aids({ wall: { path: a } }), {}); assert.deepEqual(show(), []); assert.equal(top().path, a); r.aids({}); show(); assert.equal(top(), undefined);
});

test('a calibration file: there in the next frame, gone in the next; its limit; and one that is missing on this PC', () => {
  const s = stage(), r = startRoomEngine({ ...s.options, folder: dir, displays: { wall: { x: 0, y: 0, width: 100, height: 100 } } }), p = autumn(), uv = put('uv', Buffer.alloc(48)), baked = () => s.now().of('doc').at(-1)!.doc.projectors[0].baked, c = { key: 'k', w: 2, h: 2, uv };
  r.show(p, frame()); s.now().hello(); r.show(p, frame()); assert.deepEqual(r.calibrations({ wall: c }), {}); r.show(p, frame()); assert.deepEqual(baked(), c); r.calibrations({}); r.show(p, frame()); assert.equal(baked(), undefined);
  assert.match(r.calibrations({ wall: { ...c, w: 9000, h: 1 } }).wall!, /8192/); assert.match(r.calibrations({ wall: { ...c, alpha: { w: 1, h: 8193, file: uv } } }).wall!, /8192/);
  (p.room.outputs.wall as { calibrated?: true }).calibrated = true; const q = { ...p, room: { ...p.room } }; assert.match(r.show(q, frame()).find(x => x.output === 'wall')!.text, /not on this PC/); r.calibrations({ wall: c }); assert.deepEqual(r.show(q, frame()), []);
});

test('bending the picture does not bring them back either: how it is mapped is no other room', () => {
  put('a.mp4', movie('avc1')); const s = stage(), r = startRoomEngine({ ...s.options, folder: dir, displays: { wall: { x: 0, y: 0, width: 960, height: 540 } } }), p = autumn(), show = (x: number) => r.show({ ...p, room: { ...p.room, outputs: { ...p.room.outputs, wall: { ...p.room.outputs.wall!, mapping: { cornerPin: { tl: [x, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] } } } as never } } }, frame(film('a')));
  show(0); s.now().hello(); for (let i = 0; i < 3; i++) { s.now().exit(1); while (!s.alive()) s.clock.go(50); s.now().hello(); show(0); }
  assert.match(show(0).map(x => x.text).join(), /falls each time/); assert.match(show(0.1).map(x => x.text).join(), /falls each time/);
});

test('another project in the same engine: its folder counts, nothing of the one before is seen under a film that opens, and what is missing is told', () => {
  const two = mkdtempSync(join(tmpdir(), 'ix-engine-t2-')); after(() => rmSync(two, { recursive: true, force: true })); mkdirSync(join(two, 'assets')); writeFileSync(join(two, 'assets', 'a.mp4'), movie('avc1')); put('a.mp4', movie('avc1'));
  const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(), src = () => s.now().of('doc').at(-1)!.doc.sources;
  assert.deepEqual(r.waits, ['the engine']); r.show(p, frame(film('a'))); s.now().hello(); r.show(p, frame(film('a')));
  assert.deepEqual(r.waits, [join(dir, 'assets', 'a.mp4')]); s.now().say({ type: 'filmReady', key: 'layer:film:a', path: join(dir, 'assets', 'a.mp4') }); assert.deepEqual(r.waits, []); r.show(p, frame(film('a')));
  r.folder(two); r.show(autumn(), frame({ ...film('a'), key: 'film:b' }));
  assert.equal(src()['layer:film:b'].path, join(two, 'assets', 'a.mp4')); assert.equal(src()['layer:film:a'], undefined); assert.deepEqual(r.waits, [join(two, 'assets', 'a.mp4')]);
  assert.equal(s.made.length, 1); s.now().say({ type: 'filmFailed', key: 'layer:film:b', path: join(two, 'assets', 'a.mp4'), text: 'no' }); assert.deepEqual(r.waits, []);
});

test('a lamp that leaves the room, and the end of the app: its light goes out by the profile, and its head stays where it was', async () => {
  const pan = { key: 'pan', label: 'Pan', role: 'pan', resolution: 1, default: 0.5 }, shutter = { key: 'sh', label: 'Shutter', role: 'shutter', resolution: 1, default: 0, ranges: [{ from: 0, to: 99, label: 'Open' }, { from: 100, to: 255, label: 'Closed' }] }, dimmer = { key: 'dimmer', label: 'Dimmer', role: 'dimmer', resolution: 1, default: 0 };
  const head = { kind: 'light', name: 'Head', profile: { id: 'x/head', manufacturer: 'X', model: 'Head', channels: [pan, shutter, dimmer], modes: [{ key: 'all', name: '3ch', footprint: 3, slots: ['pan', 'sh', 'dimmer'].map(channelKey => ({ channelKey, byte: 0 })) }] }, mode: 'all', host: '127.0.0.1', universe: 9, channel: 1, protocol: 'artnet' } as Output;
  const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(); p.room.outputs.head = head; const f = { ...frame(), strips: { ...frame().strips, head: [200, 50, 255] } }, lit = () => s.now().of('tick').at(-1)!.lights as Record<string, number[]>;
  r.show(p, f); s.now().hello(); r.show(p, f); assert.deepEqual(lit()['head:0'], [200, 50, 255]);
  const none = structuredClone(p); delete none.room.outputs.head; r.show(none, frame()); const black = lit()['head:0']!; assert.ok(black[1]! >= 100, `closed: ${black}`); assert.equal(black[2], 0);
  s.clock.go(1000); r.show(none, frame()); assert.equal(lit()['head:0'], undefined);
  r.show(p, f); assert.deepEqual(lit()['head:0'], [200, 50, 255]); const e = r.stop({ dark: true }); for (let i = 0; i < 12; i++) s.clock.go(16); assert.deepEqual([lit()['head:0']![0], lit()['head:0']![2]], [200, 0]); assert.ok(lit()['head:0']![1]! >= 100); for (let i = 0; i < 100; i++) s.clock.go(50); await e;
});
test('a head that nobody turned looks straight ahead from its first image to its last: not used, lit, removed, and at the end of the app', async () => {
  const profile = { id: 'x/idle', manufacturer: 'X', model: 'Idle', channels: [{ key: 'pan', label: 'Pan', role: 'pan', resolution: 2, default: 0, min: 0, max: 540, unit: 'deg' }, { key: 'dimmer', label: 'Dimmer', role: 'dimmer', resolution: 1, default: 0 }], modes: [{ key: 'all', name: '3ch', footprint: 3, slots: [{ channelKey: 'pan', byte: 0 }, { channelKey: 'pan', byte: 1 }, { channelKey: 'dimmer', byte: 0 }] }] };
  const s = stage(), r = startRoomEngine({ ...s.options, folder: dir }), p = autumn(), lit = () => (s.now().of('tick').at(-1)!.lights as Record<string, number[]>)['idle:0'], f = (idle?: number[]) => ({ ...frame(), strips: { ...frame().strips, ...(idle && { idle }) } }); p.room.outputs.idle = { kind: 'light', name: 'Idle', profile, mode: 'all', host: '127.0.0.1', universe: 9, channel: 1, protocol: 'artnet' } as Output;
  r.show(p, f()); s.now().hello(); r.show(p, f()); assert.deepEqual(lit(), [128, 0, 0]); r.show(p, f([128, 0, 255])); assert.deepEqual(lit(), [128, 0, 255]);
  const none = structuredClone(p); delete none.room.outputs.idle; r.show(none, frame()); assert.deepEqual(lit(), [128, 0, 0]); s.clock.go(1000); r.show(p, f());
  const e = r.stop({ dark: true }); for (let i = 0; i < 12; i++) s.clock.go(16); assert.deepEqual(lit(), [128, 0, 0]); for (let i = 0; i < 100; i++) s.clock.go(50); await e;
});
