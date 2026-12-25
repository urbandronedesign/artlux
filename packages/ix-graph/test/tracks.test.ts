// The Timeline with tracks: what it shows, what it fires, and the author's hand on its head.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Order, Picture, Track, Value } from '@artlux/ix-contracts';
import { event, json, n, near, play, project, rate, run, visit } from './help.ts';
import * as graph from '../src/index.ts';

const pics = (id: string, clips: object[], more: object = {}): Track => ({ id, name: id, kind: 'pictures', clips, ...more }) as Track;
const marks = (name: string, ...t: number[]): Track => ({ id: `t${name}`, name, kind: 'events', marks: t.map((x, i) => ({ id: `${name}${i}`, t: x })) }) as Track;
const tracks = (inputs: string[], ...l: Track[]) => JSON.stringify({ inputs, tracks: l });
const tl = (Tracks: string, set: object = {}, inputs: Record<string, Value> = {}) => n('timeline', { set: { Length: 10000, Tracks, ...set }, in: Object.fromEntries(Object.entries(inputs).map(([k, value]) => [k, { value }])) as never });
const files = { A: 'a.mp4', B: 'b.mp4' }, head = (t: number, at: number, playing: boolean): Order => ({ t, kind: 'head', run: 0, node: 't', at, playing });
type Stack = Extract<Picture, { kind: 'stack' }>;
const layers = (v: Value | undefined) => (v as Stack | null)?.layers.map(l => { const p = l.picture as Extract<Picture, { kind: 'film' }>; return [p.kind === 'film' ? `${p.player.split('/')[2]} ${Math.round(p.time)}${p.playing ? '' : ' stands'}` : p.kind, Math.round(l.opacity * 1000) / 1000]; }) ?? null;
const show = (t: ReturnType<typeof tl>, times: number[], more: object = {}, w = '', o: object = {}) => play(project({ t, ...more }, w), visit(), times, o);
const pic = (p: ReturnType<typeof play>, k: number) => layers(p.frames[k]!.values['0/t']!.Picture);

test('the first track is in front, a gap shows what is below, nothing at all is null', () => {
  const t = tl(tracks(['A', 'B'], pics('up', [{ id: 'u', in: 'B', start: 2000, length: 1000 }]), pics('low', [{ id: 'l', in: 'A', start: 0, length: 4000, from: 500 }])), {}, files), p = show(t, [1000, 2000, 2999, 3000, 3999, 4000]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(k => pic(p, k)), [[['l 1500', 1], ['u 0 stands', 0]], [['l 2500', 1], ['u 0', 1]], [['l 3499', 1], ['u 999', 1]], [['l 3500', 1]], [['l 4499', 1]], null]);
  assert.equal((p.frames[0]!.values['0/t']!.Picture as Stack).layers[0]!.picture.kind, 'film');
  assert.equal(((p.frames[0]!.values['0/t']!.Picture as Stack).layers[0]!.picture as { player: string }).player, '0/t/l');
});
test('fades: in and out, and nothing between', () => {
  const p = show(tl(tracks(['A'], pics('x', [{ id: 'c', in: 'A', start: 1000, length: 4000, fadeIn: 1000, fadeOut: 2000 }])), {}, files), [1000, 1250, 2000, 3000, 4000, 4999]);
  assert.deepEqual(p.frames.map((_, k) => pic(p, k)![0]![1]), [0, 0.25, 1, 1, 0.5, 0.001]);
});
test('the next film gets ready on its first picture, also over the loop, and only the next one', () => {
  const t = (Loop: boolean) => tl(tracks(['A', 'B'], pics('x', [{ id: 'one', in: 'A', start: 1000, length: 3000, from: 700 }, { id: 'two', in: 'B', start: 5000, length: 500 }, { id: 'three', in: 'B', start: 5500, length: 500 }])), { Loop }, files);
  const at = [5000 - graph.READY_MS - 1, 5000 - graph.READY_MS, 5100, 9500, 11000];
  assert.deepEqual(at.map((_, k) => pic(show(t(true), at), k)), [[['one 2699', 1]], [['two 0 stands', 0], ['one 2700', 1]], [['three 0 stands', 0], ['two 100', 1]], [['one 700 stands', 0]], [['one 700', 1]]]);
  assert.equal(pic(show(t(false), at), 3), null);
});
test('at the end the last picture stays, whole, and stands; what is past the Length is not played', () => {
  const p = show(tl(tracks(['A', 'B'], pics('x', [{ id: 'c', in: 'A', start: 9000, length: 1000 }, { id: 'late', in: 'B', start: 10000, length: 500 }]), pics('y', [{ id: 'long', in: 'B', start: 8000, length: 9000 }])), {}, files), [9999, 10000, 60000]);
  assert.deepEqual([pic(p, 0), pic(p, 1), pic(p, 2)], [[['long 1999', 1], ['c 999', 1]], [['long 2000 stands', 1], ['c 1000 stands', 1]], [['long 2000 stands', 1], ['c 1000 stands', 1]]]);
  assert.equal(p.last.values['0/t']!.Position, 10);
});
test('again: from `from` to the end of the film, round and round; without its length it plays on', () => {
  const t = (more: object) => tl(tracks(['A'], pics('x', [{ id: 'c', in: 'A', start: 0, length: 10000, from: 500, again: true, ...more }])), {}, files), times = [1000, 1500, 2600, 9999, 10000];
  assert.deepEqual(times.map((_, k) => pic(show(t({ span: 2000 }), times), k)![0]![0]), ['c 1500', 'c 500', 'c 1600', 'c 1499', 'c 1500 stands']);
  assert.equal(pic(show(t({}), times), 2)![0]![0], 'c 3100');
  // Exactly at the end of a round.
  assert.equal(pic(show(tl(tracks(['A'], pics('x', [{ id: 'c', in: 'A', start: 0, length: 3000, from: 500, again: true, span: 2000 }])), { Length: 3000 }, files), [3000]), 0)![0]![0], 'c 2000 stands');
});
test('a hidden track shows nothing and its film goes on; an image, a live feed and another picture come as they are', () => {
  const p = show(tl(tracks(['A', 'I', 'L'], pics('h', [{ id: 'c', in: 'A', start: 0, length: 5000 }], { hidden: true }), pics('i', [{ id: 'd', in: 'I', start: 0, length: 5000 }]), pics('l', [{ id: 'e', in: 'L', start: 0, length: 5000 }])), {}, { A: 'a.mp4' }), [100],
    { im: n('image-file', { set: { File: 'i.png' } }), rx: n('ndi-receiver', { set: { Source: ' PC (Camera) ' } }) }, 'im.Picture > t.I; rx.Picture > t.L');
  assert.deepEqual(p.problems, []);
  assert.deepEqual((p.last.values['0/t']!.Picture as Stack).layers, [{ picture: { kind: 'live', from: 'ndi', source: 'PC (Camera)' }, opacity: 1 }, { picture: { kind: 'image', file: 'i.png' }, opacity: 1 }, { picture: { kind: 'film', player: '0/t/c', file: 'a.mp4', time: 100, playing: true }, opacity: 0 }]);
});
test('a receiver without a name gives nothing', () => {
  const p = play(project({ a: n('ndi-receiver'), b: n('spout-receiver', { set: { Source: '  ' } }), c: n('spout-receiver', { set: { Source: 'Desk' } }) }), visit(), [10]);
  assert.deepEqual([p.last.values['0/a']!.Picture, p.last.values['0/b']!.Picture, p.last.values['0/c']!.Picture], [null, null, { kind: 'live', from: 'spout', source: 'Desk' }]);
});
test('values and colours: before the first key, on the way, after the last, and for a track without keys', () => {
  const l = [{ id: 'v', name: 'Light', kind: 'value', min: 0, max: 10, keys: [{ id: 'k2', t: 3000, v: 8 }, { id: 'k1', t: 1000, v: 4 }] }, { id: 'e', name: 'Empty', kind: 'value', min: 2, max: 3, keys: [] }, { id: 'c', name: 'Tint', kind: 'colour', keys: [{ id: 'q', t: 1000, v: { r: 0, g: 0, b: 1 }, ease: 'hold' }, { id: 'r', t: 2000, v: { r: 1, g: 0, b: 0 } }] }] as Track[];
  const p = show(tl(tracks([], ...l)), [500, 1500, 2000, 9000]);
  assert.deepEqual(p.of('0/t', 'Light'), [4, 5, 6, 8]);
  assert.deepEqual(p.of('0/t', 'Empty'), [2, 2, 2, 2]);
  assert.deepEqual(p.of('0/t', 'Tint'), [{ r: 0, g: 0, b: 1 }, { r: 0, g: 0, b: 1 }, { r: 1, g: 0, b: 0 }, { r: 1, g: 0, b: 0 }]);
});

const times = (p: ReturnType<typeof play>, pin = 'M') => p.fired.filter(f => f.pin === pin).map(f => f.t);
test('a mark is fired once at its exact time, whatever the frame rate, and once each round', () => {
  for (const hz of [7, 25, 60, 144]) {
    assert.deepEqual(times(show(tl(tracks([], marks('M', 0, 1, 2, 3333.3, 10000, 10001))), rate(hz, 25000))), [0, 1, 2, 3333.3, 10000], `${hz}`);
    assert.deepEqual(times(show(tl(tracks([], marks('M', 0, 50, 999.5)), { Length: 1000, Loop: true }), rate(hz, 3200), {}, '', { save: true })), [0, 50, 999.5, 1000, 1050, 1999.5, 2000, 2050, 2999.5, 3000, 3050], `${hz}`);
  }
});
test('several in one frame come in order, and Finished after the mark at the end', () => {
  const p = show(tl(tracks([], marks('Zulu', 100, 5), marks('Alpha', 50)), { Length: 100 }), [500]);
  assert.deepEqual(p.fired.map(f => [f.pin, f.t]), [['Zulu', 5], ['Alpha', 50], ['Finished', 100], ['Zulu', 100]]);   // of one moment: by name, as everywhere
});
test('a mark at 0 at each Start; a Start in the middle leaves the rest of the round unheard', () => {
  const p = show(tl(tracks([], marks('M', 0, 1000, 3000))), rate(30, 9000), { b: n('button') }, 'b.Pressed > t.Start', { orders: [event(500, 0, 't', 'Start'), event(2000, 0, 't', 'Start'), event(2005, 0, 't', 'Start')] });
  assert.deepEqual(times(p), [500, 1500, 2000, 2005, 3005, 5005]);
  assert.equal(p.frames[3]!.values['0/t']!.Picture, null);
});
test('a mark that lies exactly on a frame is not fired twice', () => {
  const all: number[] = []; for (let t = 0.1; t < 400; t += 0.1) all.push(t);
  assert.equal(times(show(tl(tracks([], marks('M', ...all.filter((_, i) => i % 7 === 0)))), all)).length, all.filter((_, i) => i % 7 === 0).length);
});
test('nothing is told again after a restart, nor for the time a node was not there', () => {
  const p = project({ t: tl(tracks([], marks('M', 0, 100, 200, 300, 400))) }), v = visit(), f = (q: typeof p, t: number, s: ReturnType<typeof graph.startFrame>) => graph.evaluateFrame(q, graph.registry, v, s, { t, orders: [], pucks: [], touches: [] });
  assert.deepEqual(times(play(p, v, [150, 250, 350], { save: true })), [0, 100, 200, 300]);
  // Taken out and brought back by an Undo: it goes on, and what it missed stays missed.
  const a = f(p, 150, graph.startFrame()), b = f(project({}), 250, a.state), c = f(p, 350, b.state), d = f(p, 450, c.state);
  assert.deepEqual([a, b, c, d].map(r => r.inputs.map(i => i.t)), [[0, 100], [], [], [400]]);
});
test('tracks written while it plays: the head goes on, and no old mark is told', () => {
  const v = visit(), a = project({ t: tl('', {}, { 'Film 1': 'a.mp4' }) }), b = project({ t: tl(tracks([], marks('M', 0, 100, 600))) });
  let s = play(a, v, [500]).last.state; assert.deepEqual(json(s.memory), { '0/t': { sig: 'artlux/timeline@1', m: { start: 0, done: false, length: 10000 } } });
  const f = (p: typeof a, t: number) => { const r = graph.evaluateFrame(p, graph.registry, v, s, { t, orders: [], pucks: [], touches: [] }); s = r.state; return r; };
  assert.deepEqual(f(b, 550).inputs, []); assert.deepEqual(f(b, 700).inputs.map(i => i.t), [600]); assert.equal(f(b, 800).values['0/t']!.Position, 0.8);
});

test('the hand: it stands where it was put, plays from there, tells no mark on the way, and Finished as usual', () => {
  const t = tl(tracks(['A'], pics('x', [{ id: 'c', in: 'A', start: 0, length: 10000 }]), marks('M', 0, 4000, 6000, 9000)), {}, files);
  const p = show(t, [100, 200, 300, 1300, 1400, 3400, 3500, 4400, 4500], {}, '', { save: true, orders: [head(150, 5000, false), head(1350, 5000, true)] });
  assert.deepEqual(p.frames.map((_, k) => pic(p, k)![0]![0]), ['c 100', 'c 5000 stands', 'c 5000 stands', 'c 5000 stands', 'c 5000', 'c 7000', 'c 7100', 'c 8000', 'c 8100']);
  assert.deepEqual(p.of('0/t', 'Position').slice(1, 5), [5, 5, 5, 5]);
  assert.deepEqual(times(p), [0, 2400]);
  const q = show(t, [100, 200, 5000, 6000], {}, '', { orders: [head(150, 5000, true)] });
  assert.deepEqual(q.fired.map(f => [f.pin, f.t]), [['M', 0], ['M', 1200], ['M', 4200], ['Finished', 5200]]);
  assert.equal(q.last.values['0/t']!.Position, 10);
});
test('the hand on the simple node, on one that waits, on one that has ended, and in a loop', () => {
  const s = tl('', {}, { 'Film 1': 'a.mp4' }), at = (p: ReturnType<typeof play>, k: number) => { const f = p.frames[k]!.values['0/t']!.Picture as { time: number; playing: boolean } | null; return f && [f.time, f.playing]; };
  const waits = show(s, [100, 200, 300, 400, 500], { b: n('button') }, 'b.Pressed > t.Start', { save: true, orders: [head(150, 3000, false), head(250, 3000, true), event(350, 0, 't', 'Start')] });
  assert.deepEqual([0, 1, 2, 3, 4].map(k => at(waits, k)), [null, [3000, false], [3000, true], [50, true], [150, true]]);
  const ended = show(s, [10000, 10100, 10200, 10300], {}, '', { orders: [head(10050, 9900, true)] });
  assert.deepEqual(ended.fired.map(f => f.t), [10000, 10200]); assert.deepEqual(at(ended, 1), [9900, true]);
  const end = show(s, [100, 200, 300], {}, '', { orders: [head(150, 99999, false), head(250, 10000, true)] });
  assert.deepEqual([at(end, 1), at(end, 2), end.fired], [[10000, false], [10000, false], []]);
  const loop = show(tl('', { Loop: true }, { 'Film 1': 'a.mp4' }), [100, 200, 1200, 1300], {}, '', { orders: [head(150, 9500, true)] });
  assert.deepEqual([1, 2, 3].map(k => at(loop, k)), [[9500, true], [500, true], [600, true]]);
});
test('the last word counts: a Start after the hand plays from the beginning, a hand after the Start wins', () => {
  const t = tl(tracks([], marks('M', 0, 20))), b = { b: n('button') }, w = 'b.Pressed > t.Start';
  const a = show(t, [100, 200], b, w, { orders: [head(110, 5000, false), event(120, 0, 't', 'Start')] });
  assert.equal(a.last.values['0/t']!.Position, 0.08); assert.deepEqual(times(a), [120, 140]);
  const c = show(t, [100, 200, 300], b, w, { orders: [event(110, 0, 't', 'Start'), head(120, 5000, false)] });
  assert.equal(c.last.values['0/t']!.Position, 5); assert.deepEqual(times(c), [110]);
});
test('the Length made shorter or longer under a head that was moved', () => {
  const v = visit(), p = (Length: number) => project({ t: tl('', { Length }, { 'Film 1': 'a.mp4' }) }); let s = graph.startFrame();
  const f = (Length: number, t: number, orders: Order[] = []) => { const r = graph.evaluateFrame(p(Length), graph.registry, v, s, { t, orders, pucks: [], touches: [] }); s = r.state; return [r.values['0/t']!.Position, r.inputs.length]; };
  f(10000, 100); assert.deepEqual(f(10000, 200, [head(200, 8000, true)]), [8, 0]);
  assert.deepEqual(f(5000, 300), [5, 1]); assert.deepEqual(f(5000, 400), [5, 0]);
  assert.deepEqual(f(5000, 500, [head(500, 4000, false)]), [4, 0]); assert.deepEqual(f(3000, 600), [3, 0]); assert.deepEqual(f(10000, 700), [4, 0]);
});
test('broken tracks are said, and nobody is stopped', () => {
  const p = show(tl('{"inputs":[1]}', {}, { 'Film 1': 'a.mp4' }), [10, 20]);
  assert.match(p.problems[0]!.text, /cannot be used/); assert.equal((p.last.values['0/t']!.Picture as { kind: string }).kind, 'film');
});
test('one file in several clips has one player for each clip; two runs do not share', () => {
  const t = tracks(['A'], pics('x', [{ id: 'c', in: 'A', start: 0, length: 5000 }]), pics('y', [{ id: 'd', in: 'A', start: 0, length: 5000 }])), blocks = { b: { format: 1, id: 'b', name: 'b', inputs: [], outputs: [], graph: { nodes: { in: n('in'), out: n('out'), t: tl(t, {}, files) }, wires: [] } } } as never;
  const p = play(project({ k: n('block:b') }, '', { blocks }), visit([run(4, 'block:b', 'k')]), [100]);
  assert.deepEqual((p.last.values['4/t']!.Picture as Stack).layers.map(l => (l.picture as { player: string }).player), ['4/t/d', '4/t/c']);
  near(p.last.values['4/t']!.Position, 0.1);
});

test('a fade between two Timelines: both stacks are in the mix, the old films go on and never start again', () => {
  const T = tracks(['A'], pics('x', [{ id: 'c', in: 'A', start: 0, length: 5000 }, { id: 'd', in: 'A', start: 5000, length: 5000 }]));
  const part = (id: string) => ({ format: 1, id, name: id, inputs: [], outputs: [{ name: 'P', kind: 'picture' }], graph: { nodes: { in: n('in'), out: n('out'), t: tl(T, {}, files) }, wires: [{ from: ['t', 'Picture'], to: ['out', 'P'] }] } });
  const machine = { first: 'a', states: { a: { name: 'a', at: [0, 0], play: 'ka' }, b: { name: 'b', at: [0, 0], play: 'kb' } }, arrows: [{ id: 'x', from: 'a', to: 'b', when: { word: 'go' }, fade: 1000 }] };
  const p = project({ ka: n('block:a'), kb: n('block:b'), au: n('automata', { machine } as never) }, '', { blocks: { a: part('a'), b: part('b') } as never });
  const state = (at: string, since: number, fade = 0) => ({ 'root/au': { at, since, was: {}, ...(fade && { fade }) }, '0/au': { at, since, was: {}, ...(fade && { fade }) } });
  const early = visit([run(1, 'block:a', null, { by: '0/au/a' } as never)], { machines: state('a', 0) as never }), late = visit([run(2, 'block:b', null, { by: '0/au/b', since: 3500 } as never)], { machines: state('b', 3500, 1000) as never });
  const r = play(p, t => t < 3500 ? early : late, [3400, 3600, 4000, 4600], { save: true, orders: [{ t: 3500, kind: 'start', run: 2 } as never] }), of = (k: number) => r.frames[k]!.values['0/au']!.P as { kind: string; amount: number; a: Picture; b: Picture };
  assert.equal(of(0).kind, 'stack'); assert.equal(of(1).kind, 'mix'); near(of(2).amount, 0.5);
  assert.deepEqual([layers(of(2).a), layers(of(2).b)], [[['d 0 stands', 0], ['c 4000', 1]], [['c 500', 1]]].map(l => l.filter(([, o]) => o !== 0)));
  assert.equal(of(3).kind, 'stack');
});
test('during a fade, a film that another node still plays has the time of that node, not one of its own', () => {
  const P = [{ name: 'P', kind: 'picture' }], part = (id: string, w: object[]) => ({ format: 1, id, name: id, inputs: P, outputs: P, graph: { nodes: { in: n('in'), out: n('out') }, wires: w } });
  const machine = { first: 'a', states: { a: { name: 'a', at: [0, 0], play: 'ka' }, b: { name: 'b', at: [0, 0], play: 'kb' } }, arrows: [{ id: 'x', from: 'a', to: 'b', when: { word: 'go' }, fade: 1000 }] };
  const p = project({ t: tl(tracks(['A'], pics('x', [{ id: 'c', in: 'A', start: 0, length: 10000 }])), {}, files), ka: n('block:a'), kb: n('block:b'), au: n('automata', { machine } as never) }, 't.Picture > ka.P', { blocks: { a: part('a', [{ from: ['in', 'P'], to: ['out', 'P'] }]), b: part('b', []) } as never });
  const at = (s: string, since: number) => ({ '0/au': { at: s, since, was: {}, ...(since && { fade: 1000 }) } }) as never, v = (t: number) => t < 500 ? visit([run(1, 'block:a', 'ka', { by: '0/au/a' } as never)], { machines: at('a', 0) }) : visit([run(2, 'block:b', 'kb', { by: '0/au/b', since: 500 } as never)], { machines: at('b', 500) });
  const r = play(p, v, [400, 700, 900], { orders: [head(800, 7000, true)] }), mix = (k: number) => (r.frames[k]!.values['0/au']!.P as { a: Picture }).a;
  assert.deepEqual([layers(mix(1)), layers(mix(2))], [[['c 700', 1]], [['c 7000', 1]]]);
});
test('small things that no other test here would miss', () => {
  // A clip that is on, and also the first of the next round, is there once.
  assert.deepEqual(pic(show(tl(tracks(['A'], pics('x', [{ id: 'c', in: 'A', start: 0, length: 10000 }])), { Loop: true }, files), [9500]), 0), [['c 9500', 1]]);
  // A clip that begins at the very end never comes.
  assert.equal(pic(show(tl(tracks(['A'], pics('x', [{ id: 'c', in: 'A', start: 10000, length: 10 }])), {}, files), [10500]), 0), null);
  assert.deepEqual(show(tl(tracks([], marks('M', 300, 50)), { Length: 100 }), [500]).fired.map(f => [f.pin, f.t]), [['M', 50], ['Finished', 100]]);
  // Put at the end of a loop it shows the end, not the beginning of the next round.
  const end = show(tl(tracks(['A'], pics('x', [{ id: 'c', in: 'A', start: 0, length: 10000 }])), { Loop: true }, files), [100, 200], {}, '', { orders: [head(150, 10000, false)] });
  assert.deepEqual([end.last.values['0/t']!.Position, pic(end, 1)], [10, [['c 10000 stands', 1]]]);
  // What lies between the last image and the hand was not passed by the head any more.
  assert.deepEqual(times(show(tl(tracks([], marks('M', 180))), [100, 200, 300], {}, '', { orders: [head(190, 5000, true)] })), []);
});

const NDI = { kind: 'live', from: 'ndi', source: 'S' }, SPOUT = { ...NDI, from: 'spout' }, IMAGE = { kind: 'image', file: 'i.png' }, SCENE = { kind: 'scene', run: 0, node: 's' }, FILL = { kind: 'fill', colour: { r: 1, g: 0, b: 0 } };
const wait = (what: object, at: number, set: object = {}, start = 5000) => { const s = pic(show(tl(tracks(['A', 'X'], pics('p', [{ id: 'a', in: 'A', start: 0, length: 2000 }, { id: 'x', in: 'X', start, length: 1000 }])), set, { A: 'a.mp4', X: what as Value }), [at]), 0); return s?.filter(l => l[1] === 0).map(l => l[0]) ?? []; };
test('an image, a live picture and a scene are there unseen before their turn too; NDI a second earlier', () => {
  for (const [what, lead] of [[IMAGE, 2000], [SPOUT, 2000], [SCENE, 2000], [NDI, 3000], [{ kind: 'placed', picture: NDI, transform: { kind: 'transform', m: Array(16).fill(0) } }, 3000]] as [object, number][]) { const kind = (what as { kind: string }).kind; assert.deepEqual(wait(what, 5000 - lead - 1), [], kind); assert.deepEqual(wait(what, 5000 - lead), [kind]); assert.deepEqual(wait(what, 4999), [kind]); assert.deepEqual(wait(what, 5000), []); }
  assert.deepEqual(wait(FILL, 4000), [], 'a plain colour needs no time'); assert.deepEqual(wait(NDI, 9500, { Loop: true }, 2000), ['a 0 stands', 'live'], 'in the next round'); assert.deepEqual(wait(NDI, 9500, {}, 2000), []);
});
test('one film, one live picture and one of the others get ready, the nearest ones', () => {
  const l = (id: string, i: string, k: number) => ({ id, in: i, start: 5000 + k * 100, length: 100 }), s = pic(show(tl(tracks(['A', 'B', 'N', 'I', 'J'], pics('p', [l('b1', 'B', 0), l('b2', 'B', 1), l('n1', 'N', 2), l('i1', 'I', 3), l('i2', 'J', 4), l('n2', 'N', 5)])), {}, { ...files, N: NDI, I: IMAGE, J: { ...IMAGE, file: 'j.png' } } as never), [4500]), 0);
  assert.deepEqual(s?.map(x => [String(x[0]).split(' ')[0], x[1]]), [['b1', 0], ['live', 0], ['image', 0]]);
});
test('Ends After: the length from a wire, in seconds; 0 is the setting, and it may become known later', () => {
  const t = n('timeline', { set: { Length: 10000 }, in: { 'Film 1': { value: 'a.mp4' } } }), go = (ends: number[], times: number[], set: object = {}) => { let s = graph.startFrame(); const got: number[] = [], fin: number[] = []; times.forEach((at, k) => { const q = graph.evaluateFrame(project({ t: { ...t, set: { ...t.set, ...set }, in: { ...t.in, 'Ends After': { value: ends[k]! } } } }), graph.registry, visit(), s, { t: at, orders: [], pucks: [], touches: [] }); s = json(q.state); got.push(q.values['0/t']!.Position as number); for (const i of q.inputs) if (i.kind === 'fired') fin.push(i.t); }); return { got, fin }; };
  assert.deepEqual(go([4, 4, 4, 4], [1000, 3999, 4500, 9000]), { got: [1, 3.999, 4, 4], fin: [4000] }); assert.deepEqual(go([0, 0], [4500, 10500]), { got: [4.5, 10], fin: [10000] });
  assert.deepEqual(go([0, 0, 4, 4], [1000, 2000, 2010, 4100]), { got: [1, 2, 2.01, 4], fin: [4000] }, 'known while it plays'); assert.deepEqual(go([4, 4, 4], [1000, 5000, 9000], { Loop: true }), { got: [1, 1, 1], fin: [] });
  const wired = project({ t: { ...tl(tracks(['A'], pics('x', [{ id: 'c', in: 'A', start: 0, length: 10000 }])), {}, files), in: { A: { value: 'a.mp4' }, 'Ends After': { value: 3 } } } as never }); assert.equal(play(wired, visit(), [1000, 5000]).frames.at(-1)!.values['0/t']!.Position, 3, 'also with tracks');
});
