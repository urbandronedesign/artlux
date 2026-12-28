import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAIN_LIGHTS } from '@artlux/ix-contracts';
import type { Layer, Output, Picture, Project, RoomFrame, Value } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { evaluateRoom } from '@artlux/ix-room';
import { frameToEngine, startMemory, toEngine } from '../src/index.ts';
import type { EngineOptions, FrameMessages, Media } from '../src/index.ts';

const media = (file: string): Media | string => file.includes('gone') ? `${file} is missing: black there.` : file.endsWith('.mp4') ? { path: `C:/p/${file}`, kind: 'mp4', alpha: false } : file.endsWith('.mov') ? { path: `C:/p/${file}`, kind: 'hap', alpha: true, lastMs: 9900 } : { path: `C:/p/${file}`, kind: 'image', alpha: file.endsWith('.png') };
const film = (file: string, opacity = 1, time = 1000, player = file): Layer => ({ key: `film:${player}`, picture: { kind: 'film', player, file, time, playing: true }, opacity });
const fill = (r: number, g: number, b: number, opacity = 1, key = 'fill:one'): Layer => ({ key, picture: { kind: 'fill', colour: { r, g, b } }, opacity });
const image = (file: string, opacity = 1): Layer => ({ key: `image:${file}`, picture: { kind: 'image', file }, opacity });

const player = (more: Partial<EngineOptions> = {}, p: Project = autumn()) => {
  const o: EngineOptions = { media, ...more }, base = toEngine(p, o); let m = startMemory(), sources: any = {};
  return { base, send(now: number, wall: Layer[], side: Layer[] = [], strips: RoomFrame['strips'] = {}): FrameMessages & { stack: [string, number, string][]; colours: any; times: any } {
    const r = frameToEngine(base, m, { t: 0, screens: { wall, side }, strips, problems: [] }, now, o); m = r.memory;
    if (r.doc) sources = (r.doc.doc as any).sources; const t = r.tick as any;
    // What the engine draws on the wall: each layer with its opacity; a colour source as its colour.
    const stack = sources['screen:wall'].layers.map((l: any) => [l.key.startsWith('layer:colour') ? t.shader[l.key].in[0].slice(0, 3).join() : l.key.slice(6), t.comp['screen:wall'][l.key], l.blend]);
    for (const l of [...sources['screen:wall'].layers, ...sources['screen:side'].layers]) assert.ok(sources[l.key], `a layer without a source: ${l.key}`);
    return { ...r, stack, colours: t.shader, times: { ...t.mp4, ...t.hapc } };
  } };
};

test('the whole test project: screens, a strip as lights, no window without a display', () => {
  const b = toEngine(autumn(), { media }), f = b.fixed as any;
  assert.deepEqual(b.screens.map(s => s.id), ['side', 'wall']); assert.deepEqual(f.projectors, []); assert.deepEqual(b.problems, []);
  assert.deepEqual(f.lights, ['strip:0']); assert.equal(f.port, 6454); assert.equal(f.controllers[0].broadcast, false); assert.equal(b.output.broadcast, false);
  const d = toEngine(autumn(), { media, displays: { wall: { x: 1920, y: 0, width: 1920, height: 1080 } } }).fixed as any;
  assert.deepEqual(d.projectors.map((p: any) => [p.id, p.surfaceId, p.bounds.x]), [['wall', 'screen:wall', 1920]]);
});

test('strips: our bytes, cut as ix-room cuts them, each at its place', () => {
  const p = autumn(); Object.assign(p.room.outputs.strip!, { count: 400, channel: 100, universe: 3 });
  const bytes = Array.from({ length: 1200 }, (_, i) => i * 7 % 256), pl = player({}, p), t = pl.send(0, [], [], { strip: bytes }).tick as any, fix = (pl.base.fixed as any).fixtures;
  assert.deepEqual(fix.map((f: any) => [f.id, f.universe, f.startAddress, f.controllerId]), [['strip:0', 3, 100, 'strip'], ['strip:1', 4, 1, 'strip'], ['strip:2', 5, 1, 'strip']]);
  assert.deepEqual(fix.flatMap((f: any) => t.lights[f.id]), bytes);
});

test('a strip without a valid address is left out, and it is said', () => {
  for (const host of ['', 'lamps.local', '300.1.1.1', '1.2.3', '1.2.3.4.5', ' 1.2.3.4', undefined as never]) {
    const p = autumn(); Object.assign(p.room.outputs.strip!, { host }); const b = toEngine(p, { media });
    assert.deepEqual((b.fixed as any).fixtures, []); assert.match(b.problems[0]!.text, /address/); assert.equal(b.problems[0]!.output, 'strip');
  }
  for (const host of ['127.0.0.1', '10.0.0.255', '192.168.1.40']) { const p = autumn(); Object.assign(p.room.outputs.strip!, { host }); assert.deepEqual(toEngine(p, { media }).problems, []); }
});

test('a document only when films or layers change, not for time, opacity or colour', () => {
  const p = player({ settleMs: 0 }), docs: boolean[] = [];
  const go = (now: number, ...l: Layer[]) => { const r = p.send(now, l); docs.push(!!r.doc); return r; };
  const a = go(0, film('a.mp4'), fill(1, 0, 0, 0.5, 'fill:b')); go(16, film('a.mp4', 1, 1016), fill(0, 1, 0, 0.7, 'fill:b')); const c = go(32, film('a.mp4', 1, 1032), film('b.mp4', 0, 0)); go(48, film('a.mp4', 0, 1048), film('b.mp4', 1, 16));
  assert.deepEqual(docs, [true, false, true, false]); assert.equal(a.tick.rev, 1); assert.equal(c.tick.rev, 2); assert.equal((c.doc!.doc as any).rev, 2);
  assert.deepEqual(c.stack, [['film:a.mp4', 1, 'normal'], ['film:b.mp4', 0, 'normal']]); assert.equal(c.times['layer:film:b.mp4'], 0); assert.equal(c.times['layer:film:a.mp4'], 1_032_000);
});

test('a new film: what was there stays under it until it had time to open, chains included', () => {
  const p = player({ settleMs: 1000 });
  assert.deepEqual(p.send(0, [fill(1, 1, 0)]).stack, [['1,1,0', 1, 'normal']]);
  assert.deepEqual(p.send(16, [film('a.mp4')]).stack, [['1,1,0', 1, 'normal'], ['film:a.mp4', 1, 'normal']]);
  assert.deepEqual(p.send(500, [film('b.mp4')]).stack.map(l => l[0]), ['1,1,0', 'film:a.mp4', 'film:b.mp4']);
  assert.ok(p.send(1499, [film('b.mp4')]).stack.length === 3); assert.deepEqual(p.send(1500, [film('b.mp4')]).stack, [['film:b.mp4', 1, 'normal']]);
  // Listed silent before: ready, so nothing stays under it. And colours, images and nothing at all are there at once.
  p.send(1600, [film('b.mp4'), film('c.mp4', 0)]); assert.deepEqual(p.send(2700, [film('b.mp4', 0), film('c.mp4')]).stack.map(l => l[1]), [0, 1]);
  p.send(2800, [film('d.mp4')]); assert.deepEqual(p.send(2816, [fill(0, 0, 1)]).stack, [['0,0,1', 1, 'normal']]); p.send(2832, [film('e.mp4')]); assert.deepEqual(p.send(2848, []).stack, []);
});

test('a cut inside one list: the old film, now silent, stays under the new one and goes on moving', () => {
  const p = player(); p.send(0, [film('a.mp4', 1, 100)]); const r = p.send(16, [film('a.mp4', 0, 116), film('b.mp4', 1, 0)]);
  assert.deepEqual(r.stack, [['film:a.mp4', 1, 'normal'], ['film:b.mp4', 1, 'normal']]); assert.equal(r.times['layer:film:a.mp4'], 116_000);
});

test('what stays keeps the opacity it had, and a flood of cuts does not pile up', () => {
  const p = player(); p.send(0, [film('a.mp4'), fill(1, 0, 0, 0.4, 'fill:b')]);
  assert.deepEqual(p.send(16, [film('a.mp4', 0), film('m.mp4', 0.99)]).stack.map(l => l[1]), [1, 0.4, 0.99]);
  let r = p.send(20, []); for (let i = 0; i < 40; i++) r = p.send(30 + i, [film(`${i}.mp4`)]);
  assert.ok(r.stack.length <= 9); assert.equal(r.stack.at(-1)![0], 'film:39.mp4');
});

test('a transparent picture stands on black; one that is not does not pay for it', () => {
  assert.deepEqual(player().send(0, [fill(0, 0, 1), image('x.png', 0.5)]).stack, [['0,0,1', 1, 'normal'], ['0,0,0', 0.5, 'normal'], ['image:x.png', 0.5, 'add']]);
  assert.deepEqual(player().send(0, [image('x.jpg', 0.5)]).stack, [['image:x.jpg', 0.5, 'normal']]);
});

test('two screens: one film is opened once, each has its own opacity and its own colours', () => {
  const r = player().send(0, [fill(1, 0, 0), film('a.mp4', 0.2, 5000)], [fill(0, 1, 0), film('a.mp4', 0.9, 5000)]), t = r.tick as any, s = (r.doc!.doc as any).sources;
  assert.equal(Object.keys(s).filter(k => k.includes('a.mp4')).length, 1); assert.equal(t.comp['screen:wall']['layer:film:a.mp4'], 0.2); assert.equal(t.comp['screen:side']['layer:film:a.mp4'], 0.9);
  const c = (id: string) => t.shader[s[id].layers[0].key].in[0]; assert.deepEqual([c('screen:wall'), c('screen:side')], [[1, 0, 0, 1], [0, 1, 0, 1]]);
});

test('a film that left one screen does not disturb its time on the other', () => {
  const p = player(); p.send(0, [film('a.mp4', 1, 100)], [film('a.mp4', 1, 100)]);
  assert.equal(p.send(50, [film('n.mp4')], [film('a.mp4', 1, 150)]).times['layer:film:a.mp4'], 150_000);
  const q = player(); q.send(0, [film('a.mp4', 1, 100)], [film('a.mp4', 1, 100)]);
  assert.equal(q.send(50, [film('a.mp4', 1, 150)], [film('n.mp4')]).times['layer:film:a.mp4'], 150_000);
});

test('a HAP film never goes past its end, no film before its start', () => {
  const r = player().send(0, [film('h.mov', 1, 10_000), film('m.mp4', 0.5, -5)]); assert.equal(r.times['layer:film:h.mov'], 9_900_000); assert.equal(r.times['layer:film:m.mp4'], 0);
});

test('what cannot be shown is black at its own opacity, and said on the screen', () => {
  const odd: Layer[] = [film('gone.mp4'), { key: 'scene:1/x', picture: { kind: 'scene', run: 1, node: 'x' }, opacity: 0.5 }, { key: 'page:1/x', picture: { kind: 'page', run: 1, page: 'x' }, opacity: 0.2 }, image('a.mp4', 0.1), film('a.png', 0.1)];
  const r = player().send(0, odd); assert.deepEqual(r.stack.map(l => [l[0], l[1]]), [['0,0,0', 1], ['0,0,0', 0.5], ['0,0,0', 0.2], ['0,0,0', 0.1], ['0,0,0', 0.1]]);
  assert.equal(r.problems.length, 5); assert.ok(r.problems.every(p => p.output === 'wall'));
});

test('colour sources are lent and given back; more are made only when all are used', () => {
  const p = player(), many = (n: number, from = 0) => Array.from({ length: n }, (_, i) => fill(i / 100, 0, 0, 0.5, `fill:${from + i}`));
  assert.ok(p.send(0, many(8)).doc); let r = p.send(10, many(8, 100)); assert.equal(Object.keys(r.colours).length, 8); assert.equal(r.doc, null);
  r = p.send(20, many(12)); assert.equal(Object.keys(r.colours).length, 12); assert.deepEqual(r.stack.map(l => l[0]), Array.from({ length: 12 }, (_, i) => `${i / 100},0,0`));
});

test('after a restart everything is sent again, with a new number', () => {
  const o: EngineOptions = { media }, b = toEngine(autumn(), o), f: RoomFrame = { t: 0, screens: { wall: [film('a.mp4')] }, strips: {}, problems: [] };
  const one = frameToEngine(b, startMemory(), f, 0, o), two = frameToEngine(b, startMemory(one.memory), f, 5000, o);
  assert.ok(two.doc); assert.equal(two.tick.rev, one.tick.rev + 1); assert.deepEqual((two.doc!.doc as any).sources, (one.doc!.doc as any).sources);
});

test('random mixes from ix-room: the engine draws the same colour as the formula; nothing given is changed', () => {
  let s = 11; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647, p = player();
  const make = (d: number): Picture | null => rnd() < 0.05 ? null : d > 3 || rnd() < 0.3 ? { kind: 'fill', colour: { r: rnd(), g: rnd(), b: rnd() } } : { kind: 'mix', a: make(d + 1), b: make(d + 1), amount: rnd() };
  const want = (x: Picture | null): number[] => !x ? [0, 0, 0] : x.kind === 'fill' ? [x.colour.r, x.colour.g, x.colour.b] : x.kind === 'mix' ? want(x.a).map((v, i) => v * (1 - x.amount) + want(x.b)[i]! * x.amount) : [];
  for (let i = 0; i < 300; i++) {
    const pic = make(0), f = evaluateRoom(autumn(), { '0/wall': { Picture: pic as Value } }, 0), copy = structuredClone(f), r = p.send(i * 16, f.screens.wall!);
    const out = r.stack.reduce((d, [c, o]) => d.map((v, k) => v * (1 - o) + Number(c.split(',')[k]) * o), [0, 0, 0]);
    want(pic).forEach((w, k) => assert.ok(Math.abs(w - out[k]!) < 1e-9)); assert.deepEqual(f, copy);
  }
});

test('a film that fades in from black starts on black: the old one does not shine through', () => {
  const p = player(); p.send(0, [film('a.mp4')]);
  for (const [t, o] of [[5016, 0.01], [6000, 0.3], [7000, 0.94], [7900, 1], [9000, 1]] as const) assert.deepEqual(p.send(t, [film('b.mp4', o)]).stack.map(l => l[0]), ['film:b.mp4']);
});

test('after a fade to black, or out of a half-faded film, nothing flashes up under the new one', () => {
  for (const o of [0.01, 0.5]) {
    const p = player(); p.send(0, [film('a.mp4')]); p.send(9000, [film('a.mp4', o)]);
    for (const t of [9016, 9032, 9500]) assert.deepEqual(p.send(t, [film('b.mp4')]).stack.map(l => l.slice(0, 2)), [['film:a.mp4', o], ['film:b.mp4', 1]]);
    // Still listed, or with something new under the film: the old picture as it was.
    const q = player(); q.send(0, [film('a.mp4', o), fill(1, 0, 0, 0.3, 'fill:b')]);
    for (const t of [16, 32]) assert.deepEqual(q.send(t, [fill(0, 1, 0, 1, 'fill:new'), film('a.mp4', 1), film('b.mp4'), fill(0, 0, 1, 0.2, 'fill:top')]).stack.map(l => l.slice(0, 2)), [['0,1,0', 0], ['film:a.mp4', o], ['1,0,0', 0.3], ['film:b.mp4', 1], ['0,0,1', 0.2]]);
  }
  // Nothing before: what lies under the film is there at once.
  assert.deepEqual(player().send(0, [image('x.jpg'), film('b.mp4')]).stack.map(l => l[1]), [1, 1]);
});
test('lights: their bytes on the wire of the strips, a box on USB by its port, and none without one', () => {
  const profile = PLAIN_LIGHTS.find(l => l.id === 'plain/dimmer-rgb')!, light = { kind: 'light', name: 'Pars', profile, mode: 'all', count: 2, step: 6, host: '127.0.0.1', universe: 3, channel: 500, protocol: 'artnet' } as Output;
  const p = autumn(); Object.assign(p.room.outputs.strip!, { universe: 3, channel: 1, count: 100, host: '127.0.0.1' }); p.room.outputs.pars = light; p.room.outputs.box = { ...light, name: 'Box', protocol: 'enttec', host: 'USB', universe: 0, channel: 1 } as Output;
  const without = toEngine(p, { media }); assert.match(without.problems.map(x => x.text).join(), /"Box" goes to the USB box "USB", and nobody has said yet/); assert.equal((without.fixed as any).controllers.length, 2);
  const pl = player({ ports: { USB: 'COM250' } }, p), f = pl.base.fixed as any; assert.deepEqual(pl.base.problems, []);
  const of = (id: string) => f.fixtures.filter((x: any) => x.controllerId === id).map((x: any) => [x.universe, x.startAddress]), to = (id: string) => f.controllers.find((c: any) => c.id === id);
  assert.deepEqual(of('pars'), [[3, 500], [3, 506]]); assert.deepEqual(of('box'), [[0, 1], [0, 7]]);
  assert.deepEqual([to('box').protocol, to('box').ip, to('box').port], ['enttec', 'COM250', 'COM250']); assert.deepEqual([to('pars').ip, to('pars').protocol], [to('strip').ip, to('strip').protocol], 'one box for the strip and the lamps');
  const t = pl.send(0, [], [], { pars: [1, 2, 3, 4, 5, 6, 7, 8] }).tick as any; assert.deepEqual([t.lights['pars:0'], t.lights['pars:1'], t.lights['box:0']], [[1, 2, 3, 4], [5, 6, 7, 8], [0, 0, 0, 0]]);
});

test('NDI: a name for each, also when two screens are called the same; never larger than the screen nor than 1920 x 1080', () => {
  const screen = (name: string, width: number, height: number): Output => ({ kind: 'screen', name, width, height, ndi: true }), p = autumn(); p.room.outputs = { a: screen('Wall', 3840, 2160), b: screen('Wall', 1080, 1920), c: screen('Small', 801, 600), d: { ...screen('Quiet', 1920, 1080), ndi: undefined } as unknown as Output };
  const place = { x: 0, y: 0, width: 640, height: 360, window: true }, f = toEngine(p, { media, displays: { a: place, b: place, c: place, d: place } }).fixed as any;
  assert.deepEqual(f.projectors.map((x: any) => [x.id, x.ndi]), [['a', { name: 'ArtLux Interactive - Wall', maxW: 1920, maxH: 1080 }], ['b', { name: 'ArtLux Interactive - Wall 2', maxW: 1080, maxH: 1920 }], ['c', { name: 'ArtLux Interactive - Small', maxW: 802, maxH: 600 }], ['d', undefined]]);
});
