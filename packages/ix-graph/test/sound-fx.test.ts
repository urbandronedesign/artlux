// The sounds that are computed: what the graph says of them, and the samples themselves, without any sound card.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MADE, MAKES, MOST_NUMBERS } from '@artlux/ix-contracts';
import type { GraphNode, MadeKind, Making, Order, Project, Value } from '@artlux/ix-contracts';
import { evaluateFrame, registry, startFrame, wantsOf } from '../src/index.ts';
import { between, createMaker } from '../src/make-sound.ts';
import { event, freeze, json, n, near, part, project, rate, run, visit } from './help.ts';

const R = 48000, is = (i: Record<string, Value>): Partial<GraphNode> => ({ in: Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])) });
/** The usual numbers of each. */
const USUAL: Record<MadeKind, number[]> = { wind: [0.5, 0.2], turbine: [0, 1 / 6, 0.5, 0.3, 200], water: [0.35, 0, 0.5, 0], deep: [0.5, 0.5, 0.4, 0.2, 0.2], engine: [900, 0.4, 3], noise: [200, 4000, 0, 0, 0, 0, 0.01, 1], tone: [440, 0, 0, 0, 0, 0, 0.01, 1] };
const MOST: Record<MadeKind, number[]> = { wind: [1, 1], turbine: [0, 0.2, 1, 1, 0], water: [1, 1, 1, 1], deep: [1, 0, 1, 1, 1], engine: [3000, 1, 12], noise: [10, 20000, 1, 1, 0, 0, 0.002, 1], tone: [16000, 3, 0, 0, 0, 0, 0.002, 1] };
function sound(kind: MadeKind, p: number[] | ((t: number) => number[]), s: number, o: { seed?: number; block?: number; rate?: number } = {}) {
  const r = o.rate ?? R, m = createMaker(kind, r, o.seed ?? 1), a = new Float32Array(Math.round(s * r)), b = new Float32Array(a.length), n = o.block ?? 128;
  for (let i = 0; i < a.length; i += n) m.render(a.subarray(i, i + n), b.subarray(i, i + n), typeof p === 'function' ? p(i / r) : p); return [a, b] as const;
}
const turns = (speed: number, ...more: number[]) => (t: number) => [t * speed % 1, speed, ...more];
const rms = (d: Float32Array, a = 0, b = d.length / R): number => { let q = 0, c = 0; for (let i = Math.round(a * R); i < b * R && i < d.length; i++) { q += d[i]! ** 2; c++; } return Math.sqrt(q / c); }, dB = (x: number): number => 20 * Math.log10(x + 1e-12), peak = (d: Float32Array): number => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
/** How loud it is around `hz`, in dB. */
function band(d: Float32Array, hz: number, q = 1.4): Float32Array { const g = Math.tan(Math.PI * hz / R), k = 1 / q, a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2; let a = 0, b = 0; return d.map(x => { const c = x - b, u = a1 * a + a2 * c, v = b + a2 * a + a3 * c; a = 2 * u - a; b = 2 * v - b; return k * u; }); }
const at = (d: Float32Array, hz: number, q?: number): number => dB(rms(band(d, hz, q), 0.5));
/** What repeats in its loudness: the strongest beat in Hz, and how many dB it goes up and down. */
function beat(d: Float32Array): [hz: number, depth: number] {
  const hop = R / 20, e = Array.from({ length: Math.floor(d.length / hop) }, (_, i) => dB(rms(d.subarray(i * hop, (i + 1) * hop)))).slice(10), m = e.reduce((a, b) => a + b) / e.length; let best: [number, number] = [0, 0];
  for (let f = 0.25; f < 3; f += 0.01) { let c = 0, s = 0; e.forEach((x, i) => { const w = 1 - Math.cos(2 * Math.PI * i / e.length); c += w * (x - m) * Math.cos(2 * Math.PI * f * i / 20); s += w * (x - m) * Math.sin(2 * Math.PI * f * i / 20); }); const v = 4 * Math.hypot(c, s) / e.length; if (v > best[1]) best = [f, v]; } return best;
}

test('each maker: heard, never too loud, the same for the same seed and any length of block, another one for another seed', () => {
  assert.equal(Object.keys(MAKES).length, Object.keys(MADE).length); for (const l of Object.values(MADE)) assert.ok(l.length <= MOST_NUMBERS);
  for (const kind of Object.keys(MADE) as MadeKind[]) {
    const [a, b] = sound(kind, USUAL[kind], 3), level = dB(rms(a, 1)); assert.ok(level > -36 && level < -11, `${kind}: ${level}`);
    assert.deepEqual(sound(kind, USUAL[kind], 0.5, { block: 128 })[0], sound(kind, USUAL[kind], 0.5, { block: 100 })[0], kind);
    assert.deepEqual(sound(kind, USUAL[kind], 3)[1], b, kind); if (kind !== 'tone') assert.notDeepEqual(sound(kind, USUAL[kind], 3, { seed: 2 })[0], a, kind);
    const mean = Math.abs(a.reduce((x, y) => x + y, 0) / a.length); assert.ok(mean < 0.004, `${kind}: it stands beside the middle by ${mean}`);
    for (const s of [1, 2, 3]) for (const d of sound(kind, MOST[kind], 8, { seed: s })) { assert.ok(peak(d) < 1, `${kind}, all at the most: ${peak(d)}`); assert.ok(d.every(Number.isFinite), kind); }
    const [low] = sound(kind, USUAL[kind], 3, { rate: 44100 }); assert.ok(Math.abs(dB(rms(low, 1)) - level) < 2.5, `${kind} at 44100: ${dB(rms(low, 1))}, ${level}`);
  }
});
test('nothing to hear: silent', () => {
  for (const [kind, p] of [['wind', [0, 1]], ['turbine', [0.3, 0, 1, 1, 0]], ['water', [0, 0, 0, 0]], ['deep', [0, 1, 0, 0, 0]], ['engine', [0, 1, 3]], ['noise', [200, 4000, 0, 0, 1, 0, 0.01, 1]], ['tone', [440, 0, 0, 0, 1, 0, 0.01, 1]]] as [MadeKind, number[]][]) assert.ok(rms(sound(kind, p, 2)[0], 0.5) < 1e-5, `${kind}: ${rms(sound(kind, p, 2)[0], 0.5)}`);
});
test('a turbine beats three times in a turn, follows the angle it is given, and is duller far away', () => {
  for (const rpm of [6, 10, 15]) { const [d] = sound('turbine', turns(rpm / 60, 0.5, 0, 100), 40), [hz, deep] = beat(band(d, 800)); near(hz, rpm / 20, 0.02); assert.ok(deep > 4 && deep < 11, `${deep} dB`); }
  const calm = beat(band(sound('turbine', turns(1 / 6, 0, 0, 100), 40)[0], 800))[1], strong = beat(band(sound('turbine', turns(1 / 6, 1, 0, 100), 40)[0], 800))[1]; assert.ok(calm < 4 && strong > 9, `${calm}, ${strong}`);
  // It is loudest when a blade is on its way down: a quarter of a turn, and a third of a turn later again.
  const [d] = sound('turbine', turns(1 / 6, 1, 0, 0), 24), l = band(d, 800), part = (a: number) => { let q = 0; for (let k = 1; k < 10; k++) q += rms(l, 2 * k + 2 * a, 2 * k + 2 * a + 0.2) ** 2; return dB(Math.sqrt(q / 9)); }; assert.ok(part(0.7) - part(0.35) > 6, `${part(0.7)}, ${part(0.35)}`); assert.equal(between(0), 0); near(between(0.62), 1);
  const [close] = sound('turbine', turns(1 / 6, 0.5, 0.3, 50), 8), [far] = sound('turbine', turns(1 / 6, 0.5, 0.3, 2000), 8); assert.ok(at(close, 250) - at(far, 250) < 18); assert.ok(at(close, 4000) - at(far, 4000) > 30);
  const hum = sound('turbine', turns(1 / 6, 0, 1, 0), 8)[0]; assert.ok(at(hum, 200, 30) > at(hum, 160, 30) + 8, 'its tone: 1200 times its turns');
  // Told only five times a second, it does not stumble.
  const slow = (t: number) => turns(1 / 6, 1, 0, 0)(Math.floor(t * 5) / 5); near(beat(band(sound('turbine', slow, 40)[0], 800))[0], 0.5, 0.02);
});
test('an engine fires once for each cylinder in two turns, and wind and water get darker or lighter as they should', () => {
  for (const [rpm, c] of [[900, 3], [1800, 4], [1500, 1]] as const) { const [d] = sound('engine', [rpm, 0.4, c], 6), hz = rpm / 120 * c; assert.ok(at(d, hz, 40) > Math.max(at(d, hz * 0.8, 40), at(d, hz * 1.25, 40)) + (c === 1 ? 2 : 8), `${rpm} with ${c}`); }
  const wind = (s: number) => sound('wind', [s, 0], 6)[0], w = [wind(0.2), wind(0.5), wind(1)], level = w.map(d => dB(rms(d, 1))); assert.ok(level[1]! - level[0]! > 7 && level[2]! - level[1]! > 6, String(level)); assert.ok(at(w[2]!, 4000) - at(w[2]!, 250) > at(w[0]!, 4000) - at(w[0]!, 250), 'a storm hisses more'); assert.ok(at(w[1]!, 1000) - at(w[1]!, 8000) > 9);
  const whistles = sound('wind', [0.8, 1], 6)[0], plain = sound('wind', [0.8, 0], 6)[0]; assert.ok(rms(whistles, 1) > rms(plain, 1));
  // Measured at the shore: the hump goes from about 1000 Hz to about 300 when the waves are tall, and above 2000 it falls by 5 to 6 dB an octave (in bands of the same share).
  const low = sound('water', [0.2, 0, 0, 0], 12)[0], tall = sound('water', [1, 0, 0, 0], 12)[0]; assert.ok(at(tall, 300) - at(tall, 1000) > at(low, 300) - at(low, 1000) + 3); for (const d of [low, tall]) { const f = at(d, 3000) - at(d, 6000); assert.ok(f > 3 && f < 9, `${f} dB an octave`); }
});
test('under water: darker with depth, small animals crackle above 2000 Hz, a fish is low, and more life is louder', () => {
  const deep = (...p: number[]) => sound('deep', p, 20)[0], high = deep(1, 0, 0, 0, 0), low = deep(1, 1, 0, 0, 0); assert.ok(at(high, 1000) - at(low, 1000) > 8, `${at(high, 1000)}, ${at(low, 1000)}`); assert.ok(at(low, 100) >= at(high, 100) - 1);
  const snaps = deep(0, 0.5, 1, 0, 0), fish = deep(0, 0.5, 0, 1, 0), air = deep(0, 0.5, 0, 0, 1); assert.ok(at(snaps, 3500) > at(snaps, 300) + 15); assert.ok(at(fish, 250) > at(fish, 2500) + 15); assert.ok(at(air, 1000) > at(air, 100) + 10);
  assert.ok(peak(snaps) > 8 * rms(snaps), 'single snaps stand out'); const empty = dB(rms(deep(0.3, 0.5, 0.05, 0, 0))), full = dB(rms(deep(0.3, 0.5, 1, 1, 0.3))); assert.ok(full > empty + 3, `${empty}, ${full}`);
});
test('its numbers may jump and nothing clicks: a pure tone would show it', () => {
  const [d] = sound('tone', t => [t < 1 ? 220 : 440, t < 0.5 ? 0 : t < 1.5 ? 1 : 0, 0, 0, 0, 0, 0.01, 1], 2); let j = 0; for (let i = 1; i < d.length; i++) j = Math.max(j, Math.abs(d[i]! - d[i - 1]!)); assert.ok(j < 0.05, String(j));
  const hits = sound('tone', t => [440, 0, 0, 0, 1, t < 0.5 ? 0 : t < 0.6 ? 1 : 2, 0.005, 0.3], 1.5)[0]; assert.ok(rms(hits, 0, 0.5) < 1e-7); assert.ok(rms(hits, 0.51, 0.7) > 0.05); assert.ok(rms(hits, 1.2, 1.5) < 1e-3);
});
test('a day of it costs no more than its beginning: nothing gets so small that the processor is slow', () => {
  for (const [kind, p] of [['engine', (t: number) => [t < 1 ? 900 : 0, 0.5, 3]], ['tone', () => [440, 0, 0, 0, 1, 1, 0.01, 0.1]], ['water', (t: number) => (t < 1 ? [1, 1, 1, 1] : [0, 0, 0, 0])], ['deep', (t: number) => (t < 1 ? [1, 0, 1, 1, 1] : [0, 0, 0, 0, 0])]] as [MadeKind, (t: number) => number[]][]) { const d = sound(kind, p, 12)[0]; assert.ok(d.subarray(11 * R).every(x => x === 0 || Math.abs(x) > 1e-37), kind); }
});

const go = (p: Project, times: number[], o: { v?: ReturnType<typeof visit>; orders?: Order[]; save?: boolean } = {}) => {
  let state = startFrame(), left = [...o.orders ?? []]; freeze(p);
  const frames = times.map(t => { const orders = left.filter(x => x.t <= t); left = left.filter(x => x.t > t); const r = evaluateFrame(p, registry, freeze(o.v ?? visit()), freeze(state), freeze({ t, orders, pucks: [], touches: [] })); state = o.save ? json(r.state) : r.state; assert.deepEqual(json(r.state), r.state); return { r, made: wantsOf(r.values, r.state.memory).made }; });
  return { of: (key: string, pin: string) => frames.map(f => f.r.values[key]![pin] as number), made: (key: string): (Making | undefined)[] => frames.map(f => f.made.get(key)), problems: frames.flatMap(f => f.r.problems.map(p => p.text)) };
};
test('the gust, the rotor and the swell of the picture are those one hears, at every rate of images and after a save', () => {
  const p = project({ w: n('wind-sound', is({ Strength: 0.6, Gusts: 1 })), t: n('turbine-sound', is({ Speed: 12 })), s: n('water-sound') });
  const a = go(p, rate(60, 20000)), b = go(p, rate(25, 20000), { save: true }); assert.deepEqual(a.problems, []);
  near(a.of('0/w', 'Gust').at(-1), b.of('0/w', 'Gust').at(-1)!, 1e-6); near(a.of('0/s', 'Rise').at(-1), b.of('0/s', 'Rise').at(-1)!, 1e-6); near((a.of('0/t', 'Angle').at(-1)! + 90) % 360, 90, 1e-3);
  const g = a.of('0/w', 'Gust'); assert.ok(Math.max(...g) - Math.min(...g) > 0.3 && Math.min(...g) >= 0 && Math.max(...g) <= 1); for (let i = 1; i < g.length; i++) assert.ok(Math.abs(g[i]! - g[i - 1]!) < 0.05, 'it goes softly');
  const last = a.made('0/w').at(-1)!; assert.equal(last.p[0], g.at(-1)); near(a.made('0/t').at(-1)!.p[1], 0.2);
});
test('a rotor that somebody else turns: the sound has its angle and learns its speed, also over 360 and backwards', () => {
  for (const speed of [0.1, -0.25]) { const p = project({ o: n('lfo', is({ Speed: Math.abs(speed) })), m: n('multiply', is({ B: 360 * Math.sign(speed) })), t: n('turbine-sound') }, 'o.Phase > m.A; m.Result > t.Rotor'), r = go(p, rate(60, 6000)), m = r.made('0/t').at(-1)!; near(m.p[1], speed, 0.002); near(r.of('0/t', 'Angle').at(-1), ((speed * 6 % 1) + 1) % 1 * 360, 0.01); }
});
test('it fades in and out, begins anew when it is switched on again, and is gone when its block ends', () => {
  const inside = (i: Record<string, Value>) => project({ b: n('block:b') }, '', { blocks: { b: part('b', [], [], { w: n('wind-sound', is(i)) }) } }), v = visit([run(1, 'block:b', 'b')]);
  const f = go(inside({ 'Fade In': 2 }), rate(50, 3000), { v }).made('1/w'); near(f[49]!.fade, 0.5, 0.011); assert.equal(f.at(-1)!.fade, 1);
  let state = startFrame(); const step = (on: boolean, t: number, here = true) => { const r = evaluateFrame(inside({ Enabled: on, 'Fade In': 0, 'Fade Out': 0.1 }), registry, here ? v : visit(), state, { t, orders: [], pucks: [], touches: [] }); state = r.state; return wantsOf(r.values, state.memory).made.get('1/w'); };
  assert.equal(step(true, 20)!.n, 1); near(step(false, 70)!.fade, 0.5); assert.equal(step(true, 80)!.n, 1, 'not yet silent: the same one goes on'); step(false, 90); assert.equal(step(false, 300), undefined); assert.equal(step(true, 320)!.n, 2); assert.equal(step(true, 340, false), undefined);
});
test('Play: once for each press, and it waits for the first one; without a wire it sounds all the time', () => {
  const p = project({ b: n('block:b') }, '', { blocks: { b: part('b', [], [], { go: n('button'), t: n('tone-sound', is({ Length: 0.2 })), u: n('noise-sound') }, 'go.Pressed > t.Play') } }), r = go(p, rate(100, 1000), { v: visit([run(1, 'block:b', 'b')]), orders: [event(300, 1, 't', 'Play'), event(305, 1, 't', 'Play')] });
  const m = r.made('1/t'); assert.deepEqual([m[10]!.p.slice(4, 6), m[60]!.p.slice(4, 6)], [[1, 0], [1, 2]]); const on = r.of('1/t', 'Playing') as unknown as boolean[]; assert.deepEqual([on[10], on[35], on[60]], [false, true, false]); assert.equal(r.made('1/u')[10]!.p[4], 0);
});
test('SoundPlace: half as loud at twice the distance, silent at Far, right is right, and the camera counts', () => {
  const p = (x: number, z: number, more: Record<string, Value> = {}, cam: Record<string, Value> = { X: 0, Y: 0, Z: 0, 'Target Z': -1 }) => { const r = go(project({ c: n('camera', is(cam)), a: n('transform-3d', is({ 'Translate X': x, 'Translate Z': z })), s: n('sound-place', is({ Near: 100, Far: 100000, ...more })) }, 'c.Camera > s.Camera; a.Transform > s.Place'), [16]); assert.deepEqual(r.problems, []); return ['Volume', 'Pan', 'Distance'].map(k => r.of('0/s', k)[0]!); };
  assert.deepEqual(p(0, -50), [1, 0, 0.5]); near(p(0, -200)[0], 0.5, 1e-3); near(p(0, -400)[0], 0.25, 1e-3); assert.equal(p(0, -5000, { Far: 5000 })[0], 0); assert.ok(p(500, 0)[1]! > 0.8); assert.ok(p(-500, 0)[1]! < -0.8);
  assert.ok(p(500, 0, {}, { X: 0, Y: 0, Z: 0, 'Target Z': 1 })[1]! < -0.8, 'turned round, it is on the left');
  const table = go(project({ a: n('point-join', is({ X: 900, Y: 300 })), e: n('point-join', is({ X: 300, Y: 300 })), s: n('sound-place', is({ Near: 100 })) }, 'a.Point > s.Place; e.Point > s.Listener'), [16]); near(table.of('0/s', 'Distance')[0], 6); assert.ok(table.of('0/s', 'Pan')[0]! > 0.8);
});
test('an engine and a rotor that stand are not playing', () => { for (const [use, v, on] of [['engine-sound', 0, false], ['engine-sound', 700, true], ['turbine-sound', 0, false], ['turbine-sound', 8, true]] as const) assert.equal(go(project({ a: n(use, is({ Speed: v })) }), [16, 32]).of('0/a', 'Playing')[1], on, `${use} ${v}`); });
test('no sound card for it: the author reads it on the node', () => { const r = evaluateFrame(project({ w: n('wind-sound') }), registry, visit(), startFrame(), { t: 16, orders: [], pucks: [], touches: [], av: { maker: 'cannot be heard' } }); assert.match(r.problems[0]!.text, /cannot be heard/); });
