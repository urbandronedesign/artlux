// Pictures over each other (`stack`) and live feeds: the layers they become, and the picture these give, reckoned again here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Layer, Picture, Value } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { evaluateRoom } from '../src/index.ts';

type Stack = Extract<Picture, { kind: 'stack' }>;
const film = (n: string, ext = 'mp4'): Picture => ({ kind: 'film', player: `0/${n}/1`, file: `${n}.${ext}`, time: 0, playing: true });
const image = (file: string): Picture => ({ kind: 'image', file });
const live = (source: string, from: 'ndi' | 'spout' = 'spout'): Picture => ({ kind: 'live', from, source });
const fill = (r: number, g: number, b: number): Picture => ({ kind: 'fill', colour: { r, g, b } });
const mix = (a: Picture | null, b: Picture | null, amount: number): Picture => ({ kind: 'mix', a, b, amount });
const stack = (...l: [Picture | null, number][]): Stack => ({ kind: 'stack', layers: l.map(([picture, opacity]) => ({ picture: picture as Picture, opacity })) });
const placed = (picture: Picture, x = 0): Picture => ({ kind: 'placed', picture, transform: { kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1] } });
const rng = (s: number) => () => (s = (s * 48271) % 2147483647) / 2147483647;
const show = (p: unknown) => { const f = evaluateRoom(autumn(), { '0/wall': { Picture: p as Value }, '0/strip': { Picture: p as Value } }, 5); return { layers: f.screens.wall!, strip: f.sampled?.strip?.layers ?? [], texts: f.problems.filter(x => x.node === 'wall').map(x => x.text) }; };
const brief = (l: Layer[]) => l.map(x => `${x.key} ${+x.opacity.toFixed(6)}${x.over ? ' over' : ''}`);

// The compositor of this test. A source is a colour that carries its transparency. What is not over others stands on black.
type RGBA = [number, number, number, number];
const none: RGBA = [0, 0, 0, 0], lay = (top: RGBA, o: number, under: RGBA) => top.map((v, i) => v * o + under[i]! * (1 - top[3] * o)) as RGBA, on = (p: RGBA) => lay(p, 1, [0, 0, 0, 1]);
const seen = (layers: Layer[], of: (p: Picture) => RGBA) => layers.reduce((r, l) => lay(l.over ? of(l.picture) : on(of(l.picture)), l.opacity, r), [0, 0, 0, 1] as RGBA);
/** What is meant. Each side of a mix is a whole screen, black where it has nothing; in a stack it lets what is below be seen. */
const meant = (p: Picture | null, of: (p: Picture) => RGBA, inside = false): RGBA => {
  if (!p) return none;
  if (p.kind === 'placed') return meant(p.picture, of, inside);
  if (p.kind === 'stack') return p.layers.reduce((r, l, i) => lay(i > p.layers.findIndex(x => x.opacity > 0 && x.picture) ? meant(l.picture, of, true) : l.picture && ['mix', 'stack'].includes(l.picture.kind) ? meant(l.picture, of, true) : l.picture ? on(of(l.picture)) : none, l.opacity, r), none);
  if (p.kind === 'mix') { const side = (q: Picture | null) => inside ? meant(q, of, true) : on(meant(q, of)), a = side(p.a), b = side(p.b); return a.map((v, i) => v * (1 - p.amount) + b[i]! * p.amount) as RGBA; }
  return of(p);
};
const colours = (r: () => number, alpha: (p: Picture) => number) => { const m = new Map<string, RGBA>(); return (p: Picture): RGBA => { if (p.kind === 'fill') return [p.colour.r, p.colour.g, p.colour.b, 1]; const k = JSON.stringify(p); if (!m.has(k)) { const a = alpha(p); m.set(k, [r() * a, r() * a, r() * a, a]); } return m.get(k)!; }; };
const far = (a: RGBA, b: RGBA) => Math.max(...a.map((v, i) => Math.abs(v - b[i]!)));

test('a stack is its layers, lowest first, each with its own opacity; the ones that lie on others say so', () => {
  const s = show(stack([film('a'), 0.5], [image('t.png'), 1], [live('Cam', 'ndi'), 0.25], [film('next'), 0]));
  assert.deepEqual(brief(s.layers), ['film:0/a/1 0.5', 'image:t.png 1 over', 'live:ndi/Cam 0.25 over', 'film:0/next/1 0 over']);
  assert.deepEqual(brief(s.strip), brief(s.layers)); assert.deepEqual(s.texts, []);
  assert.deepEqual(show(live('Cam')).layers, [{ key: 'live:spout/Cam', picture: live('Cam'), opacity: 1 }]);
  // Hidden completely: its own opacity all the same, because the film above it may not be there yet.
  assert.deepEqual(brief(show(stack([film('a'), 0.7], [film('b'), 1])).layers), ['film:0/a/1 0.7', 'film:0/b/1 1 over']);
  // One that waits below is nothing to lie on.
  assert.deepEqual(brief(show(stack([film('next'), 0], [image('t.png'), 1])).layers), ['film:0/next/1 0', 'image:t.png 1']);
  // More than nine keep their order.
  assert.deepEqual(show(stack(...Array.from({ length: 32 }, (_, i): [Picture, number] => [film(`f${i}`), 1]))).layers.map(l => l.key), Array.from({ length: 32 }, (_, i) => `film:0/f${i}/1`));
  for (const empty of [stack(), stack([null, 1]), stack([null, 1], [null, 0])]) assert.deepEqual([show(empty).layers, show(empty).strip, show(empty).texts], [[], [], []]);
});

test('nothing and nonsense in a stack is nothing there, not black', () => {
  const s = show({ kind: 'stack', layers: [{ picture: film('a'), opacity: 1 }, { picture: null, opacity: 1 }, { picture: { kind: 'live', from: 'tv', source: 'x' }, opacity: 1 }, 7, { picture: film('b'), opacity: NaN }] });
  assert.deepEqual(brief(s.layers), ['film:0/a/1 1', 'film:0/b/1 0 over']); assert.equal(s.texts.length, 2); assert.match(s.texts.join(), /nothing there.*opacity that is not a number/);
  assert.match(show({ kind: 'stack', layers: 'x' }).texts.join(), /not a picture: black there/);
  const loop: Stack = stack([film('a'), 1]); let p: Picture = loop; for (let i = 0; i < 40; i++) p = stack([p, 1], [p, 1]); assert.match(show(p).texts.join(), /too large/);
});

test('a stack alone, and beside a single picture in a mix, is exact whatever is transparent', () => {
  const r = rng(5), pic = (n: number): Picture => r() < 0.3 ? fill(r(), r(), r()) : r() < 0.5 ? film(`v${n}`) : r() < 0.5 ? placed(live(`l${n}`)) : image(`i${n}.png`), leaf = (p: Picture): Picture => p.kind === 'placed' ? p.picture : p;
  for (let i = 0; i < 1000; i++) {
    const of = colours(r, p => p.kind === 'fill' || p.kind === 'film' ? 1 : r()), s = stack(...Array.from({ length: 1 + Math.floor(r() * 5) }, (_, n): [Picture, number] => [pic(n), r() < 0.3 ? Math.round(r()) : r()])), single = pic(9);
    // A placed one has black only where it lies on nothing; here it is a source like another.
    for (const p of [s, mix(s, single, r()), mix(single, s, r()), mix(null, s, r())]) { const l = show(p).layers; assert.ok(far(seen(l, q => of(leaf(q))), on(meant(p, q => of(leaf(q))))) < 1e-9, `${i}: ${JSON.stringify(p)}`); }
  }
});

test('any tree of stacks and mixes is exact when its pictures hide what is under them, and strips get the same', () => {
  const r = rng(77); let n = 0;
  const make = (d: number): Picture | null => { const x = r(); return d > 3 || x < 0.3 ? x < 0.05 ? null : film(`v${n++}`) : x < 0.65 ? mix(make(d + 1), make(d + 1), r() < 0.2 ? Math.round(r()) : r()) : stack(...Array.from({ length: Math.floor(r() * 4) }, (): [Picture | null, number] => [make(d + 1), r() < 0.3 ? Math.round(r()) : r()])); };
  for (let i = 0; i < 1500; i++) { n = 0; const p = make(0), of = colours(r, () => 1), l = show(p).layers; assert.ok(far(seen(l, of), on(meant(p, of))) < 1e-7, `${i}: ${JSON.stringify(p)}`); for (const x of [...l, ...show(p).strip]) assert.ok(x.opacity >= 0 && x.opacity <= 1); }
});

test('where it is not exact, both ends are, and nothing jumps on the way', () => {
  const r = rng(13), of = colours(r, () => 0.2 + 0.6 * r()), A = stack([film('a'), 1], [image('a.png'), 1]), B = stack([film('b'), 1], [image('b.png'), 0.8]);
  for (const make of [(k: number) => mix(A, B, k), (k: number) => stack([film('c'), 1], [mix(image('d.png'), image('e.png'), k), 1])]) {
    let was: RGBA | null = null, most = 0, off = 0;
    for (let i = 0; i <= 1000; i++) { const p = make(i / 1000), now = seen(show(p).layers, of); if (was) most = Math.max(most, far(was, now)); was = now; const d = far(now, on(meant(p, of))); if (i % 1000 === 0) assert.ok(d < 1e-9); off = Math.max(off, d); }
    assert.ok(most < 0.005, `a step of ${most}`); assert.ok(off < 0.26, `${off} off`);
  }
});

test('one source is one layer, also in a stack and alone: at the highest place where it is seen', () => {
  assert.deepEqual(brief(show(stack([image('x.png'), 1], [film('a'), 1], [image('x.png'), 0.5])).layers), ['film:0/a/1 1 over', 'image:x.png 0.5 over']);
  // The next clip has the same picture: it waits, and what is seen stays where it is.
  assert.deepEqual(brief(show(stack([live('C'), 1], [film('a'), 0.5], [live('C'), 0])).layers), ['live:spout/C 1', 'film:0/a/1 0.5 over']);
  assert.deepEqual(brief(show(mix(film('a'), stack([film('a'), 1], [image('t.png'), 1]), 0.5)).layers), ['film:0/a/1 1', 'image:t.png 0.5 over']);
  assert.deepEqual(brief(show(mix(stack([film('a'), 1], [image('s.png'), 1]), stack([film('a'), 1], [image('t.png'), 1]), 0.25)).layers), ['film:0/a/1 1', 'image:s.png 0.75 over', 'image:t.png 0.25 over']);
});

test('no key changes while the head goes through a cut, a crossfade and a gap', () => {
  const at = (t: number) => stack([film('a'), t < 40 ? 1 : 0], [t < 60 ? film('b') : film('c'), t < 20 ? 0 : t < 30 ? (t - 20) / 10 : 1]);
  let was = new Map<string, number>();
  for (let t = 0; t < 100; t += 0.5) { const now = new Map(show(at(t)).layers.map(l => [l.key, l.opacity])); for (const [k, o] of was) if (o > 0 && !(k === 'film:0/b/1' && t === 60)) assert.ok(now.has(k), `${k} at ${t}`); was = now; }
});
