import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FrameResult, Output, Picture, Project, Value } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { evaluateRoom, toUniverses } from '../src/index.ts';

type Strip = Extract<Output, { kind: 'strip' }>;
type Values = FrameResult['values'];
const film = (file: string, player = `0/${file}/1`): Picture => ({ kind: 'film', player, file, time: 10, playing: true });
const fill = (r: number, g: number, b: number): Picture => ({ kind: 'fill', colour: { r, g, b } });
const mix = (a: Picture | null, b: Picture | null, amount: number): Picture => ({ kind: 'mix', a, b, amount });
const deep = <T>(o: T): T => { if (o && typeof o === 'object') { Object.values(o).forEach(deep); Object.freeze(o); } return o; };
// Seeded, so a failure can be run again.
const rng = (s: number) => () => (s = (s * 48271) % 2147483647) / 2147483647;

const screen = (p: unknown) => {
  const f = evaluateRoom(autumn(), { '0/wall': { Picture: p as Value } }, 5);
  return { layers: f.screens.wall!, problems: f.problems, frame: f };
};
const stripped = (colour: unknown, more: Partial<Strip> = {}) => {
  const p = autumn(); Object.assign(p.room.outputs.strip!, { count: 3, ...more });
  const f = evaluateRoom(p, { '0/strip': { Colour: colour as Value } }, 0);
  return { bytes: f.strips.strip!, problems: f.problems };
};

test('a plain picture is one opaque layer, nothing is no layer', () => {
  const a = screen(film('x')).layers, b = screen(film('y')).layers;
  assert.equal(a.length, 1); assert.equal(a[0]!.opacity, 1); assert.deepEqual(a[0]!.picture, film('x'));
  assert.equal(a[0]!.key, 'film:0/x/1'); assert.equal(b[0]!.key, 'film:0/y/1'); assert.equal(screen(fill(1, 0, 0)).layers[0]!.key, 'fill:one');
  assert.deepEqual(screen(null).layers, []);
  assert.deepEqual(screen(undefined).problems, []);
});

test('a mix: bottom first, nothing is black, opacity 0 stays, amounts clamped', () => {
  const l = screen(mix(film('x'), null, 0.25)).layers;
  assert.deepEqual(l.map(x => [x.key, x.opacity]), [['film:0/x/1', 1], ['fill:b', 0.25]]);
  assert.deepEqual(l[1]!.picture, fill(0, 0, 0));
  assert.deepEqual(screen(mix(film('x'), film('y'), 0)).layers.map(x => x.opacity), [1, 0]);
  assert.deepEqual(screen(mix(film('x'), film('y'), 7)).layers.map(x => x.opacity), [0, 1]);
  assert.deepEqual(screen(mix(film('x'), film('y'), -7)).layers.map(x => x.opacity), [1, 0]);
  const n = screen(mix(mix(film('x'), film('y'), 0.5), mix(null, film('z'), 0.5), 0.5)).layers;
  assert.deepEqual(n.map(x => x.key), ['film:0/x/1', 'film:0/y/1', 'fill:b/a', 'film:0/z/1']);
  assert.deepEqual(n.map(x => x.opacity), [1, 0.5, 1 / 3, 0.25]);
});

test('compositing the layers equals the mix formula, for random nested mixes', () => {
  const r = rng(7), rgb = (p: Picture) => (p as Extract<Picture, { kind: 'fill' }>).colour;
  const make = (d: number): Picture | null => {
    const x = r();
    if (d > 5 || x < 0.3) return x < 0.05 ? null : fill(r(), r(), r());
    const k = r();
    return mix(make(d + 1), make(d + 1), k < 0.2 ? 0 : k < 0.4 ? 1 : r() * 1.4 - 0.2);
  };
  const want = (p: Picture | null): number[] => {
    if (!p) return [0, 0, 0];
    if (p.kind !== 'mix') { const c = rgb(p); return [c.r, c.g, c.b]; }
    const m = Math.min(1, Math.max(0, p.amount)), a = want(p.a), b = want(p.b);
    return a.map((v, i) => v * (1 - m) + b[i]! * m);
  };
  for (let i = 0; i < 1500; i++) {
    const p = make(0), { layers } = screen(p);
    let out = [0, 0, 0];
    for (const l of layers) { const c = rgb(l.picture), o = l.opacity; assert.ok(o >= 0 && o <= 1); out = out.map((v, j) => v * (1 - o) + [c.r, c.g, c.b][j]! * o); }
    want(p).forEach((v, j) => assert.ok(Math.abs(v - out[j]!) < 1e-9, `${i}: ${v} / ${out[j]}`));
    const keys = layers.map(l => l.key);
    assert.equal(new Set(keys).size, keys.length, keys.join());
  }
});

test('one layer per source, weights added, the key never changes', () => {
  const x = film('x'), img: Picture = { kind: 'image', file: 'i.png' }, S: Picture = { kind: 'scene', run: 1, node: 's', width: 640, height: 360 }, P: Picture = { kind: 'page', run: 2, page: 'p' };
  const list = (p: Picture) => screen(p).layers.map(l => [l.key, l.opacity]);
  for (const p of [x, mix(x, film('y'), 0.5), mix(film('y'), x, 0.5), mix(mix(null, mix(x, null, 0.1), 0.5), film('y'), 0.5), mix(film('y'), mix(film('z'), x, 0), 1), x])
    assert.equal(screen(p).layers.filter(l => l.key === 'film:0/x/1').length, 1);
  assert.deepEqual(list(mix(x, x, 0.5)), [['film:0/x/1', 1]]);
  assert.deepEqual(list(mix(mix(x, img, 0.5), x, 0.5)), [['film:0/x/1', 1], ['image:i.png', 0.25]]);
  assert.deepEqual(list(mix(mix(img, x, 0), img, 1)), [['image:i.png', 1], ['film:0/x/1', 0]]);
  assert.deepEqual(list(mix(S, P, 0.25)), [['scene:1/s', 1], ['page:2/p', 0.25]]);
  assert.deepEqual(list(mix(S, P, 1)), [['scene:1/s', 0], ['page:2/p', 1]]);
});

test('wrong pictures are black and said', () => {
  for (const bad of [3, 'x', [], {}, { kind: 'film', player: 'p', file: 'x', time: NaN, playing: true }, fill(NaN, 0, 0)]) {
    const s = screen(bad);
    assert.deepEqual(s.layers.map(l => l.picture), [fill(0, 0, 0)], JSON.stringify(bad));
    assert.deepEqual(s.problems.map(p => [p.node, p.level]), [['wall', 'warning']]);
  }
  const s = screen({ kind: 'mix', a: film('x'), b: 4, amount: 0.5 });
  assert.equal(s.layers[0]!.picture.kind, 'film'); assert.equal(s.problems.length, 1);
});

test('an amount that is not a number counts as 0; a missing side is nothing', () => {
  for (const amount of [NaN, undefined, null, '0.5', true, Infinity]) {
    const s = screen({ kind: 'mix', a: film('x'), b: film('y'), amount });
    assert.deepEqual(s.layers.map(l => [l.key, l.opacity]), [['film:0/x/1', 1], ['film:0/y/1', 0]], String(amount));
    assert.deepEqual(s.problems.map(p => p.level), ['warning']);
  }
  const s = screen({ kind: 'mix', a: film('x'), amount: 0.5 });
  assert.deepEqual(s.layers.map(l => l.key), ['film:0/x/1', 'fill:b']);
  assert.deepEqual(s.problems, []);
});

test('too large a mix keeps what was gathered, says an error, and cannot hang', () => {
  const errors = (s: ReturnType<typeof screen>) => s.problems.map(p => p.level);
  const doubled = (times: number) => { let p: Picture = film('dup'); for (let i = 0; i < times; i++) p = mix(p, p, 0.5); return p; };
  let r = screen(mix(doubled(20), film('main'), 0.5));
  assert.deepEqual([r.layers.map(l => l.key), errors(r)], [['film:0/dup/1', 'film:0/main/1'], ['error']]);
  assert.ok(r.layers.every(l => l.opacity > 0));
  // Deeper than the limit everywhere: there is no leaf to count, and it must still end.
  const p = doubled(60);
  assert.deepEqual(errors(screen(p)), ['error']);
  // The huge side is silent, on either side and also below the heavier one: the visible films stay.
  for (const q of [mix(film('main'), p, 0), mix(p, film('main'), 1), mix(mix(film('main'), p, 0), film('other'), 0.4)]) {
    r = screen(q);
    assert.ok(r.layers.some(l => l.key === 'film:0/main/1' && l.opacity > 0), 'main');
    if (q.kind === 'mix' && q.amount === 0.4) assert.equal(r.layers.find(l => l.key === 'film:0/other/1')?.opacity, 0.4);
  }
  // More than 256 sources: the first 256 places are shown.
  const many = (from: number, n: number): Picture => n === 1 ? film(`f${from}`) : mix(many(from, n >> 1), many(from + (n >> 1), n - (n >> 1)), 0.5);
  r = screen(many(0, 300));
  assert.equal(r.layers.length, 256); assert.equal(r.layers[0]!.key, 'film:0/f0/1'); assert.deepEqual(errors(r), ['error']);
  // Deeper than 32 mixes: the part above the limit is shown.
  let d: Picture = film('deep');
  for (let i = 0; i < 20000; i++) d = mix(d, film('top'), 0.5);
  r = screen(d);
  assert.deepEqual([r.layers.map(l => l.key), errors(r)], [['film:0/top/1'], ['error']]);
});

test('strip: fill, grey, stretch, order, clamp, rounding', () => {
  assert.deepEqual(stripped({ r: 1, g: 0.5, b: 0 }).bytes, [255, 128, 0, 255, 128, 0, 255, 128, 0]);
  assert.deepEqual(stripped({ r: 1, g: 0.5, b: 0 }, { order: 'grb', count: 1 }).bytes, [128, 255, 0]);
  for (const [order, bytes] of [['rbg', [255, 0, 128]], ['gbr', [128, 0, 255]], ['brg', [0, 255, 128]], ['bgr', [0, 128, 255]]] as const) assert.deepEqual(stripped({ r: 1, g: 0.5, b: 0 }, { order, count: 1 }).bytes, bytes);
  assert.deepEqual(stripped({ r: 1, g: 0.5, b: 0 }, { order: 'bgr', count: 1 }).bytes, [0, 128, 255]);
  assert.deepEqual(stripped(0.5, { count: 1 }).bytes, [128, 128, 128]);
  assert.deepEqual(stripped([0, 1]).bytes, [0, 0, 0, 128, 128, 128, 255, 255, 255]);
  assert.deepEqual(stripped([0, 5]).bytes, stripped([0, 1]).bytes);
  assert.deepEqual(stripped([-3], { count: 1 }).bytes, [0, 0, 0]);
  assert.deepEqual(stripped([1, 0, 1], { count: 5 }).bytes.filter((_, i) => i % 3 === 0), [255, 128, 0, 128, 255]);
  assert.deepEqual(stripped([0, 0.2, 0.4, 0.6], { count: 2 }).bytes, [0, 0, 0, 153, 153, 153]);
  assert.deepEqual(stripped([1]).bytes, stripped(1).bytes);
  assert.deepEqual(stripped([]).bytes, new Array(9).fill(0));
  assert.deepEqual(stripped(null).problems, []);
});

test('strip: wrong things are black and said once', () => {
  for (const bad of [NaN, Infinity, 'red', true, { r: 1, g: NaN, b: 0 }, {}, [[1]], [NaN, NaN, NaN]]) {
    const s = stripped(bad);
    assert.deepEqual(s.bytes, new Array(9).fill(0), String(bad)); assert.equal(s.problems.length, 1);
  }
  assert.deepEqual(stripped([1, 'x', 1]).bytes, [255, 255, 255, 0, 0, 0, 255, 255, 255]);
});

test('strip: a count that cannot be trusted still ends dark', () => {
  for (const [count, size] of [['300', 900], ['x', 510], [undefined, 510], [null, 510], [-1, 510], [0, 510], [NaN, 510], [2.5, 510], [1e12, 300000]] as [number, number][]) {
    const s = stripped(1, { count });
    assert.deepEqual([s.bytes.length, s.bytes.every(b => b === 0), s.problems.map(p => p.level)], [size, true, ['error']], String(count));
  }
});

test('outputs with no node are dark; a table is not listed', () => {
  const p = autumn(); p.root.nodes = {};
  const f = evaluateRoom(p, {}, 42);
  assert.deepEqual(f.screens, { side: [], wall: [] });
  assert.deepEqual(f.strips.strip, new Array(360).fill(0));
  assert.deepEqual([f.t, f.problems], [42, []]);
});

test('problems with Output, and two nodes on one output', () => {
  const run = (change: (p: Project) => void) => { const p = autumn(); change(p); return evaluateRoom(p, { '0/wall': { Picture: film('w') }, '0/side': { Picture: film('s') } }, 0); };
  for (const Output of [undefined, '', 'nope', 'constructor', 'strip', 'table', 5 as unknown as string]) {
    const f = run(p => { p.root.nodes.wall!.set = Output === undefined ? {} : { Output }; });
    assert.deepEqual(f.screens.wall, []);
    assert.deepEqual(f.problems.map(x => [x.node, x.level]), [['wall', 'error']], String(Output));
  }
  assert.equal(run(p => { p.root.nodes.strip!.set = { Output: 'wall' }; }).problems[0]!.node, 'strip');
  const f = run(p => { p.root.nodes.wall!.set = { Output: 'side' }; });
  assert.deepEqual(f.screens.side![0]!.picture, film('s'));
  assert.deepEqual(f.problems.map(x => x.node), ['wall']);
  // Character codes: "Z" comes before "side"; a language would say the opposite.
  const g = run(p => { p.root.nodes.Z = { ...p.root.nodes.wall!, set: { Output: 'side' } }; });
  assert.deepEqual(g.screens.side, []);
  assert.deepEqual(g.problems.map(x => x.node), ['side']);
});

test('universes: from the start channel, no light cut in two', () => {
  const s = (universe: number, channel: number): Strip => ({ kind: 'strip', name: 's', count: 0, host: '', universe, channel, order: 'rgb', protocol: 'artnet' });
  const bytes = Array.from({ length: 600 }, (_, i) => i % 256);
  const a = toUniverses(s(2, 1), bytes);
  assert.deepEqual(a.map(u => [u.universe, u.start, u.bytes.length]), [[2, 1, 510], [3, 1, 90]]);
  assert.deepEqual(a.flatMap(u => u.bytes), bytes);
  assert.deepEqual(toUniverses(s(0, 510), bytes.slice(0, 6)).map(u => [u.universe, u.start, u.bytes.length]), [[0, 510, 3], [1, 1, 3]]);
  assert.deepEqual(toUniverses(s(0, 511), bytes.slice(0, 3)).map(u => [u.universe, u.start]), [[1, 1]]);
  assert.deepEqual(toUniverses(s(0, 1), []), []);
  for (let channel = 1; channel <= 512; channel++) {
    const u = toUniverses(s(0, channel), bytes);
    assert.deepEqual(u.flatMap(x => x.bytes), bytes);
    for (const x of u) assert.ok(x.bytes.length % 3 === 0 && x.start + x.bytes.length - 1 <= 512);
  }
});

test('frozen inputs and shuffled files give the same result', () => {
  const values: Values = { '0/wall': { Picture: mix(film('x'), null, 0.5) }, '0/side': { Picture: film('y') }, '0/strip': { Colour: [1, { r: 0, g: 1, b: 0 }] } };
  const flip = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).reverse()) as T;
  const p = autumn(); p.root.nodes.wall2 = { ...p.root.nodes.wall! }; p.root.nodes.a = { ...p.root.nodes.strip!, set: {} };
  const q = structuredClone(p); q.root.nodes = flip(q.root.nodes); q.room.outputs = flip(q.room.outputs);
  assert.equal(JSON.stringify(evaluateRoom(deep(p), deep(values), 1)), JSON.stringify(evaluateRoom(deep(q), deep(flip(values)), 1)));
});

test('fuzz: garbage never throws and bytes stay bytes', () => {
  const r = rng(99), pick = <T>(a: T[]) => a[Math.floor(r() * a.length)]!;
  const junk = (d: number): unknown => pick<() => unknown>([
    () => null, () => undefined, () => r() * 4 - 2, () => NaN, () => -Infinity, () => 'a', () => true, () => ({}),
    () => d > 4 ? [] : Array.from({ length: Math.floor(r() * 4) }, () => junk(d + 1)),
    () => d > 4 ? {} : { kind: pick(['mix', 'film', 'image', 'fill', 'scene', 'page', 'z']), a: junk(d + 1), b: junk(d + 1), amount: junk(d + 1), colour: junk(d + 1), file: junk(d + 1), r: junk(d + 1), g: junk(d + 1), b2: 1 },
  ])();
  for (let i = 0; i < 2000; i++) {
    const p = autumn(); Object.assign(p.room.outputs.strip!, { count: 4 });
    const v = { '0/wall': pick([undefined, { Picture: junk(0) }]), '0/strip': { Colour: junk(0), Picture: junk(0) } } as unknown as Values;
    const f = evaluateRoom(p, v, i);
    assert.equal(f.strips.strip!.length, 12);
    for (const b of f.strips.strip!) assert.ok(Number.isInteger(b) && b >= 0 && b <= 255);
    for (const l of [...f.screens.wall!, ...f.sampled?.strip?.layers ?? []]) assert.ok(l.opacity >= 0 && l.opacity <= 1 && l.picture.kind);
  }
});

const reading = (picture: unknown, set: Record<string, unknown> = {}, colour: unknown = { r: 0, g: 0, b: 1 }, more: Partial<Strip> = {}) => {
  const p = autumn(); Object.assign(p.room.outputs.strip!, { count: 2, ...more }); p.root.nodes.strip!.set = { Output: 'strip', ...set } as never;
  const f = evaluateRoom(p, { '0/strip': { Colour: colour as Value, Picture: picture as Value } }, 0);
  return { ...f.sampled?.strip, bytes: f.strips.strip!, has: 'sampled' in f, texts: f.problems.map(x => `${x.level} ${x.node} ${x.text}`) };
};

test('a strip with a picture: the layers of a screen, the line, and the colour under it as it always was', () => {
  const r = reading(film('x'));
  assert.deepEqual([r.layers, r.from, r.to, r.width], [[{ key: 'film:0/x/1', picture: film('x'), opacity: 1 }], { x: 0, y: 0.5 }, { x: 1, y: 0.5 }, 0.1]);
  assert.deepEqual([r.bytes, r.texts], [[0, 0, 255, 0, 0, 255], []]);
  assert.deepEqual(reading(mix(film('x'), film('y'), 0.25)).layers, screen(mix(film('x'), film('y'), 0.25)).layers);
  for (const nothing of [null, undefined, mix(null, null, 0.3)]) { const n = reading(nothing); assert.deepEqual([n.has, n.bytes, n.texts], [false, [0, 0, 255, 0, 0, 255], []]); }
  // Nothing is known of how many lights there are: dark, not a film.
  const bad = reading(film('x'), {}, 1, { count: -1 }); assert.deepEqual([bad.has, bad.bytes.some(b => b)], [false, false]);
});

test('the line: as set, inside the picture, and the usual one for what is damaged', () => {
  const r = reading(film('x'), { From: { x: 1, y: 0 }, To: { x: -2, y: 7 }, Width: 3 }); assert.deepEqual([r.from, r.to, r.width], [{ x: 1, y: 0 }, { x: 0, y: 1 }, 1]);
  assert.equal(reading(film('x'), { Width: 0 }).width, 0);
  for (const junk of [null, 'x', {}, { x: NaN, y: 0 }, { x: 1 }]) { const j = reading(film('x'), { From: junk, To: junk, Width: junk }); assert.deepEqual([j.from, j.to, j.width], [{ x: 0, y: 0.5 }, { x: 1, y: 0.5 }, 0.1]); }
});

test('nothing in a mix for a strip is a hole: laying the layers over the colour gives the mix, for random mixes', () => {
  const r = rng(21), rgb = (p: Picture) => (p as Extract<Picture, { kind: 'fill' }>).colour, under = [0.2, 0.9, 0.4];
  const holes = [null, 7, { kind: 'page', run: 1, page: 'p' }] as (Picture | null)[];
  const make = (d: number): Picture | null => { const x = r(); return d > 4 || x < 0.4 ? x < 0.2 ? holes[Math.floor(r() * 3)]! : fill(r(), r(), r()) : mix(make(d + 1), make(d + 1), x < 0.5 ? Math.round(r()) : r()); };
  const want = (p: Picture | null): number[] => { if (!p || (p as unknown) === 7 || p.kind === 'page') return under; if (p.kind !== 'mix') { const c = rgb(p); return [c.r, c.g, c.b]; } const a = want(p.a), b = want(p.b); return a.map((v, i) => v * (1 - p.amount) + b[i]! * p.amount); };
  for (let i = 0; i < 1500; i++) {
    const p = make(0); let out = under;
    for (const l of reading(p).layers ?? []) { const c = rgb(l.picture), o = l.opacity; assert.ok(o >= 0 && o <= 1); out = out.map((v, j) => v * (1 - o) + [c.r, c.g, c.b][j]! * o); }
    want(p).forEach((v, j) => assert.ok(Math.abs(v - out[j]!) < 1e-9, `${i}: ${v} / ${out[j]}`));
  }
  // Faded out completely: still there, to be ready.
  assert.deepEqual(reading(mix(film('x'), null, 1)).layers!.map(l => l.opacity), [0]); assert.deepEqual(reading(mix(film('x'), null, 0.25)).layers!.map(l => l.opacity), [0.75]);
});

test('a strip says what it cannot read, and shows its colour', () => {
  const s: Picture = { kind: 'page', run: 1, page: 's' };
  for (const [p, what] of [[s, /warning strip .*a page/], [7, /not a picture/]] as const) { const r = reading(p); assert.equal(r.has, false); assert.match(r.texts.join(), what); assert.equal(r.texts.length, 1); }
  const r = reading(mix(s, film('x'), 0.25)); assert.deepEqual(r.layers!.map(l => [l.key, l.opacity]), [['film:0/x/1', 0.25]]); assert.equal(r.texts.length, 1);
});
test('slices: one list of layers for each input, however many read it, also of hidden ones', () => {
  const p = autumn(), at = { cornerPin: { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] } }; (p.room.outputs.wall as { pieces?: object[] }).pieces = [{ name: 'A', input: 'Picture', part: [0, 0, 0.5, 1], ...at }, { name: 'B', input: 'Picture', ...at }, { name: 'C', hidden: true, ...at }];
  const f = evaluateRoom(p, { '0/wall': { Picture: film('a.mp4') as Value, C: fill(1, 0, 0) as Value, A: fill(0, 1, 0) as Value } }, 0);
  assert.deepEqual(Object.keys(f.pieces!.wall!), ['Picture', 'C']); assert.equal(f.pieces!.wall!.Picture![0]!.picture.kind, 'film'); assert.equal(f.pieces!.wall!.C![0]!.picture.kind, 'fill'); assert.deepEqual(f.screens.wall, []);
});
