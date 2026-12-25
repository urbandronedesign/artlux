// Acceptance tests of the room, written from build.md §5 and the contracts, without reading the code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRoom, toUniverses } from '../src/index.ts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import type { Layer, Output, Picture, Project, RoomFrame, Value } from '@artlux/ix-contracts';

type Strip = Extract<Output, { kind: 'strip' }>;
type Vals = Record<string, Record<string, Value>>;

let seed = 7;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

const film = (player: string, time = 0): Picture => ({ kind: 'film', player, file: `assets/${player}.mp4`, time, playing: true });
const fill = (r: number, g: number, b: number): Picture => ({ kind: 'fill', colour: { r, g, b } });
const mix = (a: Picture | null, b: Picture | null, amount: number): Picture => ({ kind: 'mix', a, b, amount });

// The compositor of this test: every picture but a fill is one solid colour of its own.
type RGB = [number, number, number];
const palette = new Map<string, RGB>();
function colourOf(p: Exclude<Picture, { kind: 'mix' | 'placed' | 'stack' | 'live' }>): RGB {
  if (p.kind === 'fill') return [p.colour.r, p.colour.g, p.colour.b];
  const k = p.kind === 'film' ? `f${p.player}` : p.kind === 'image' ? `i${p.file}` : p.kind === 'scene' ? `s${p.run}/${p.node}` : `p${p.run}/${p.page}`;
  if (!palette.has(k)) palette.set(k, [rnd(), rnd(), rnd()]);
  return palette.get(k)!;
}
const formula = (p: Picture | null): RGB => {
  if (!p) return [0, 0, 0];
  if (p.kind === 'placed') return formula(p.picture);   // where it stands is tested in place.test.ts
  if (p.kind === 'stack' || p.kind === 'live') throw new Error('stack.test.ts has these');
  if (p.kind !== 'mix') return colourOf(p);
  const a = formula(p.a), b = formula(p.b);
  return [0, 1, 2].map(i => a[i]! * (1 - p.amount) + b[i]! * p.amount) as RGB;
};
const composite = (layers: Layer[]): RGB => layers.reduce<RGB>((under, l) => {
  const c = colourOf(l.picture as Parameters<typeof colourOf>[0]);
  return under.map((u, i) => u * (1 - l.opacity) + c[i]! * l.opacity) as RGB;
}, [0, 0, 0]);
const near = (a: RGB, b: RGB, say: string) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]!) < 1e-6, `${say}: ${a} is not ${b}`));
const sound = (layers: Layer[]) => {
  assert.equal(new Set(layers.map(l => l.key)).size, layers.length, 'keys are unique');
  for (const l of layers) {
    assert.ok(Number.isFinite(l.opacity) && l.opacity >= 0 && l.opacity <= 1, `opacity ${l.opacity}`);
    assert.notEqual((l.picture as { kind: string }).kind, 'mix');
  }
};

const strip = (more: Partial<Strip> = {}): Strip => ({ kind: 'strip', name: 'S', count: 4, host: '127.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet', ...more });
function room(outputs: Record<string, Output>, nodes: Record<string, [string, string]>): Project {
  return {
    format: 1, name: 't', blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs },
    root: { wires: [], nodes: Object.fromEntries(Object.entries(nodes).map(([id, [use, out]]) => [id, { use: `artlux/${use}@1`, at: [0, 0] as [number, number], set: { Output: out } }])) },
  };
}
const screenRoom = () => room({ w: { kind: 'screen', name: 'W', width: 10, height: 10 } }, { n: ['screen', 'w'] });
const show = (picture: unknown): RoomFrame => evaluateRoom(screenRoom(), { '0/n': { Picture: picture as Value } }, 0);
const light = (colour: unknown, more: Partial<Strip> = {}): number[] =>
  evaluateRoom(room({ s: strip(more) }, { n: ['led-strip', 's'] }), { '0/n': { Colour: colour as Value } }, 0).strips['s']!;
const deepFreeze = <T>(o: T): T => { if (o && typeof o === 'object') { Object.values(o).forEach(deepFreeze); Object.freeze(o); } return o; };
const shuffle = <T>(o: T): T => {
  if (Array.isArray(o)) return o.map(shuffle) as T;
  if (!o || typeof o !== 'object') return o;
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [rnd(), k, shuffle(v)] as const).sort((a, b) => a[0] - b[0]).map(([, k, v]) => [k, v])) as T;
};

function randomPicture(depth: number): Picture | null {
  const r = rnd();
  if (depth > 0 && r < 0.6) {
    const q = rnd(), amount = q < 0.15 ? 0 : q < 0.3 ? 1 : rnd();
    return mix(randomPicture(depth - 1), randomPicture(depth - 1), amount);
  }
  const leaf = Math.floor(rnd() * 6), n = Math.floor(rnd() * 3);
  return leaf === 0 ? null : leaf === 1 ? fill(n / 2, 1 - n / 2, 0.25) : leaf === 2 ? { kind: 'image', file: `i${n}.png` }
    : leaf === 3 ? { kind: 'scene', run: n, node: 'x', width: 640, height: 360 } : leaf === 4 ? { kind: 'page', run: 1, page: `p${n}` } : film(`0/t/${n}`);
}

test('layers of random nested mixes give the mix formula', () => {
  for (let i = 0; i < 1500; i++) {
    const p = randomPicture(4), layers = show(p).screens['w']!;
    sound(layers);
    near(composite(layers), formula(p), `case ${i} ${JSON.stringify(p)}`);
  }
});

test('the ends of a mix, and nothing as black', () => {
  const a = fill(1, 0.5, 0.25);
  for (const p of [mix(a, null, 0.3), mix(null, a, 0.3), mix(null, null, 0.5), mix(a, null, 1), mix(null, a, 0), mix(mix(a, null, 0.5), null, 0.5), a, null])
    near(composite(show(p).screens['w']!), formula(p), JSON.stringify(p));
});

test('film keys stay the same through fades, and a silent film stays in the list', () => {
  const A = '0/t/1', B = '0/t/2';
  for (const amount of [0, 0.001, 0.5, 0.999, 1]) {
    const layers = show(mix(film(A, 4200), film(B, 10), amount)).screens['w']!;
    assert.deepEqual(layers.map(l => l.key), [`film:${A}`, `film:${B}`], `at ${amount}`);
    assert.deepEqual(layers[0]!.picture, film(A, 4200));
    if (amount === 0) assert.equal(layers[1]!.opacity, 0);
  }
  // Alone, then under a fade, then on the other side of it: one key.
  for (const p of [film(A), mix(film(A), film(B), 0.5), mix(film(B), film(A), 0.5), mix(mix(film(A), null, 0.2), film(B), 0.5), mix(fill(1, 1, 1), film(A), 0.4)])
    assert.ok(show(p).screens['w']!.some(l => l.key === `film:${A}`), JSON.stringify(p));
  for (const amount of [0, 0.5, 1])
    assert.deepEqual(show(mix(film(A), film(A), amount)).screens['w']!.map(l => l.key), [`film:${A}`]);
});

test('strip: fill, grey number, empty, garbage', () => {
  assert.deepEqual(light({ r: 1, g: 0, b: 0 }), [255, 0, 0, 255, 0, 0, 255, 0, 0, 255, 0, 0]);
  assert.deepEqual(light(0), Array(12).fill(0));
  assert.deepEqual(light(1), Array(12).fill(255));
  const half = light(0.5);
  assert.ok(half.length === 12 && half.every(v => v === half[0] && (v === 127 || v === 128)), `${half}`);
  assert.deepEqual(light(7), Array(12).fill(255));
  assert.deepEqual(light(-3), Array(12).fill(0));
  assert.deepEqual(light({ r: 9, g: -9, b: 1 }), [255, 0, 255, 255, 0, 255, 255, 0, 255, 255, 0, 255]);
  for (const nothing of [null, [], undefined]) assert.deepEqual(light(nothing), Array(12).fill(0));
  for (const junk of ['red', true, false, NaN, Infinity, -Infinity, {}, { r: 'x' }, { r: NaN, g: 1, b: 1 }, { x: 1, y: 2 }, [null], ['a', {}], [[1]], [NaN, 1], film('0/a/1')]) {
    const bytes = light(junk);
    assert.equal(bytes.length, 12, `${String(junk)}`);
    assert.ok(bytes.every(v => Number.isInteger(v) && v >= 0 && v <= 255), `${JSON.stringify(junk)} gave ${bytes}`);
  }
  for (const more of [{ count: 0 }, { count: -1 }, { count: NaN }, { count: 2.5 }, { order: 'xyz' as 'rgb' }]) {
    const bytes = light({ r: 1, g: 1, b: 1 }, more);
    assert.ok(bytes.length % 3 === 0 && bytes.every(v => Number.isInteger(v) && v >= 0 && v <= 255), JSON.stringify(more));
  }
});

test('strip: a list is stretched along it', () => {
  const list = [{ r: 1, g: 0, b: 0 }, { r: 0, g: 1, b: 0 }, { r: 0, g: 0, b: 1 }];
  assert.deepEqual(light(list, { count: 3 }), [255, 0, 0, 0, 255, 0, 0, 0, 255]);
  assert.deepEqual(light([{ r: 0, g: 0, b: 1 }]), light({ r: 0, g: 0, b: 1 }));
  assert.deepEqual(light([0, 1], { count: 2 }), [0, 0, 0, 255, 255, 255]);
  for (const count of [2, 7, 30, 200]) {
    const bytes = light([0, 0.5, 1], { count }), grey = bytes.filter((_, i) => i % 3 === 0);
    assert.equal(bytes.length, count * 3);
    assert.equal(grey[0], 0, 'starts with the first item');
    assert.equal(grey.at(-1), 255, 'ends with the last item');
    assert.ok(grey.every((v, i) => !i || v >= grey[i - 1]!), `in order: ${grey}`);
    if (count >= 7) assert.ok(grey.some(v => v > 100 && v < 160), 'the middle item is there');
  }
  // Every item gets its share of the lights, not only a tail at the last one.
  const two = light([0, 1], { count: 4 });
  assert.ok(two[3]! <= 128 && two[6]! >= 127, `${two}`);
  // A list longer than the strip is squeezed onto it, not cut off.
  const long = light(Array.from({ length: 100 }, (_, i) => i / 99), { count: 5 });
  assert.ok(long[0]! < 30 && long[12]! > 220, `${long}`);
});

test('strip: colour orders', () => {
  const c = { r: 1, g: 0.2, b: 0 };
  assert.deepEqual(light(c, { count: 1, order: 'rgb' }), [255, 51, 0]);
  assert.deepEqual(light(c, { count: 1, order: 'grb' }), [51, 255, 0]);
  assert.deepEqual(light(c, { count: 1, order: 'bgr' }), [0, 51, 255]);
  assert.deepEqual(light([c, 0], { count: 2, order: 'grb' }), [51, 255, 0, 0, 0, 0]);
});

test('what nothing feeds is black', () => {
  const p = room({ w: { kind: 'screen', name: 'W', width: 1, height: 1 }, w2: { kind: 'screen', name: 'W2', width: 1, height: 1 }, s: strip(), s2: strip({ count: 2 }) },
    { a: ['screen', 'w'], b: ['led-strip', 's'] });
  for (const values of [{}, { '0/a': {}, '0/b': {} }, { '0/a': { Picture: null }, '0/b': { Colour: null } }] as Vals[]) {
    const f = evaluateRoom(p, values, 123);
    assert.equal(f.t, 123);
    for (const id of ['w', 'w2']) { assert.ok(f.screens[id], id); near(composite(f.screens[id]!), [0, 0, 0], id); }
    assert.deepEqual(f.strips['s'], Array(12).fill(0));
    assert.deepEqual(f.strips['s2'], Array(6).fill(0));
  }
});

test('two nodes on one output: an error, and the first by id wins', () => {
  const values: Vals = { '0/a': { Picture: film('0/a/1'), Colour: { r: 1, g: 0, b: 0 } }, '0/b': { Picture: film('0/b/1'), Colour: { r: 0, g: 1, b: 0 } } };
  for (const ids of [['a', 'b'], ['b', 'a']]) {
    const w = evaluateRoom(room({ w: { kind: 'screen', name: 'W', width: 1, height: 1 } }, Object.fromEntries(ids.map(i => [i, ['screen', 'w']]))), values, 0);
    assert.deepEqual(w.screens['w']!.map(l => l.key), ['film:0/a/1']);
    assert.ok(w.problems.some(x => x.level === 'error'));
    const s = evaluateRoom(room({ s: strip({ count: 1 }) }, Object.fromEntries(ids.map(i => [i, ['led-strip', 's']]))), values, 0);
    assert.deepEqual(s.strips['s'], [255, 0, 0]);
    assert.ok(s.problems.some(x => x.level === 'error'));
  }
});

const autumnValues = (): Vals => ({
  '0/table': { '3D Scene': null, 'Puck UI': [] }, '0/strip': { Colour: 0.5 }, '0/wall': { Picture: mix(film('0/day/1'), film('0/day/2'), 0.25) }, '0/side': { Picture: null },
});

test('the autumn project', () => {
  const f = evaluateRoom(autumn(), autumnValues(), 1000);
  assert.deepEqual(Object.keys(f.screens).sort(), ['side', 'wall']);
  assert.deepEqual(Object.keys(f.strips), ['strip']);
  assert.equal(f.strips['strip']!.length, 360);
  assert.deepEqual(f.screens['wall']!.map(l => l.key), ['film:0/day/1', 'film:0/day/2']);
  near(composite(f.screens['side']!), [0, 0, 0], 'side');
  assert.deepEqual(f.problems.filter(p => p.level === 'error'), []);
  assert.doesNotThrow(() => JSON.stringify(f));
});

test('the order of keys changes nothing', () => {
  const p = autumn(), v = autumnValues(), f = evaluateRoom(p, v, 5);
  // Two nodes on one output, so that there is something for the order to decide.
  const twice = autumn();
  twice.root.nodes['wall2'] = { use: 'artlux/screen@1', at: [0, 0], set: { Output: 'wall' } };
  const tv: Vals = { ...v, '0/wall2': { Picture: fill(1, 1, 1) } }, g = evaluateRoom(twice, tv, 5);
  for (let i = 0; i < 25; i++) {
    assert.deepEqual(evaluateRoom(shuffle(p), shuffle(v), 5), f);
    assert.deepEqual(evaluateRoom(shuffle(twice), shuffle(tv), 5), g);
  }
});

test('frozen inputs, and the same input gives the same result', () => {
  const p = deepFreeze(autumn()), v = deepFreeze<Vals>({ ...autumnValues(), '0/strip': { Colour: [{ r: 1, g: 0, b: 0 }, 1] } });
  assert.deepEqual(evaluateRoom(p, v, 9), evaluateRoom(p, v, 9));
});

test('garbage never throws', () => {
  const junk: unknown[] = [null, undefined, 0, 1.5, NaN, 'x', true, [], [null], [film('0/a/1')], {}, { kind: 'nope' }, { kind: 'mix' }, { kind: 'mix', a: 3, b: 'x', amount: 'y' },
    mix(film('0/a/1'), film('0/b/1'), NaN), mix(film('0/a/1'), null, 5), mix(null, film('0/a/1'), -5), mix(film('0/a/1'), null, Infinity), { kind: 'fill' }, { kind: 'fill', colour: null }, { kind: 'film' }];
  for (const x of junk) {
    const f = show(x);
    sound(f.screens['w']!);
    assert.doesNotThrow(() => light(x));
    assert.doesNotThrow(() => evaluateRoom(screenRoom(), { '0/n': x as Record<string, Value> }, 0));
  }
  for (const out of ['missing', '', 'toString', '__proto__', 5 as unknown as string]) {
    const p = room({ w: { kind: 'screen', name: 'W', width: 1, height: 1 }, s: strip() }, { a: ['screen', out], b: ['led-strip', out], c: ['screen', 's'], d: ['led-strip', 'w'] });
    assert.doesNotThrow(() => evaluateRoom(p, { '0/a': { Picture: film('0/a/1') }, '0/b': { Colour: 1 }, '0/c': { Picture: film('0/c/1') }, '0/d': { Colour: 1 } }, 0));
  }
  const bare = room({}, { a: ['screen', 'w'] });
  delete bare.root.nodes['a']!.set;
  assert.doesNotThrow(() => evaluateRoom(bare, {}, 0));
});

test('universes: 1-based start, 512 each, one light never cut', () => {
  for (const channel of [1, 2, 4, 100, 508, 509, 510, 511, 512]) for (const count of [1, 2, 169, 170, 171, 400, 1000]) {
    const bytes = Array.from({ length: count * 3 }, (_, i) => i % 251);
    const parts = toUniverses(strip({ channel, universe: 3, count }), deepFreeze(bytes));
    const say = `channel ${channel}, ${count} lights`;
    assert.deepEqual(parts.flatMap(p => [...p.bytes]), bytes, say);
    const first = channel <= 510 ? 3 : 4;
    parts.forEach((p, i) => {
      assert.equal(p.universe, first + i, say);
      assert.equal(p.start, i === 0 && channel <= 510 ? channel : 1, say);
      assert.ok(p.bytes.length > 0 && p.bytes.length % 3 === 0 && p.start - 1 + p.bytes.length <= 512, say);
      if (i < parts.length - 1) assert.ok(p.start - 1 + p.bytes.length + 3 > 512, `${say}: room left unused`);
    });
  }
  assert.deepEqual(toUniverses(strip({ count: 0 }), []).flatMap(p => [...p.bytes]), []);
  for (const more of [{ channel: 0 }, { channel: 600 }, { channel: -1 }, { channel: NaN }, { universe: -1 }, { universe: NaN }])
    assert.doesNotThrow(() => toUniverses(strip(more), [1, 2, 3]), JSON.stringify(more));
});
