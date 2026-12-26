// AudioPlayer, VideoIn and AudioIn without any device: what should sound, when it is over, and what the author reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AvFacts, FrameResult, GraphNode, Order, Playing, Project, Value } from '@artlux/ix-contracts';
import { evaluateFrame, fadeOf, registry, startFrame, wantsOf } from '../src/index.ts';
import { event, freeze, json, n, near, part, project, rate, run, visit } from './help.ts';

const SEA = 'assets/sounds/Sea.wav', KEY = SEA.toLowerCase(), one: AvFacts = { sounds: { [KEY]: { ms: 1000, level: Array.from({ length: 50 }, (_, i) => (i < 25 ? 0.8 : 0.2)) } } };
const node = (set: Record<string, Value> = {}, i: Record<string, Value> = {}): GraphNode => n('audio-player', { set: { File: SEA, ...set }, in: Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])) });
/** Play and Stop are wired from the outside of a block. */
const inside = (a: GraphNode, wired = true): Project => project({ b: n('block:b') }, '', { blocks: { b: part('b', [], [], { a, Go: n('button'), End: n('button') }, wired ? 'Go.Pressed > a.Play; End.Pressed > a.Stop' : '') } });
const inBlock = visit([run(1, 'block:b', 'b')]);
function go(p: Project | ((t: number) => Project), times: number[], o: { av?: AvFacts | ((t: number) => AvFacts | undefined); orders?: Order[]; v?: ReturnType<typeof visit>; save?: boolean } = {}) {
  let state = startFrame(), left = [...o.orders ?? []];
  const frames: FrameResult[] = times.map(t => {
    const orders = left.filter(x => x.t <= t), av = typeof o.av === 'function' ? o.av(t) : o.av ?? one; left = left.filter(x => x.t > t);
    const r = evaluateFrame(freeze(typeof p === 'function' ? p(t) : p), registry, freeze(o.v ?? visit()), freeze(state), freeze({ t, orders, pucks: [], touches: [], ...(av && { av }) }));
    assert.deepEqual(json(r.state), r.state, 'it can be saved'); state = o.save ? json(r.state) : r.state; return r;
  });
  const fired = frames.flatMap(f => f.inputs.flatMap(i => (i.kind === 'fired' ? [`${i.pin} ${Math.round(i.t)}`] : [])));
  return { frames, fired, last: frames.at(-1)!, of: (pin: string, key = '0/a') => frames.map(f => f.values[key]![pin]), voices: (k = frames.length - 1) => [...wantsOf(frames[k]!.values, frames[k]!.state.memory).sounds.values()].flatMap(s => s.voices), problems: frames.flatMap(f => f.problems.map(q => q.text)) };
}
const press = (t: number, pin = 'Play') => event(t, 1, 'a', pin);

test('with nothing on Play it begins with its block, and says when it is over, at its exact time and once', () => {
  for (const hz of [7, 60, 240]) {
    const r = go(project({ a: node() }), rate(hz, 2000)); assert.deepEqual(r.fired, ['Finished 1000'], String(hz));
    assert.equal(r.of('Playing')[0], true); assert.equal(r.of('Playing').at(-1), false); assert.equal(r.of('Position').at(-1), 0); assert.equal(r.of('Duration')[0], 1); assert.deepEqual(r.problems, []);
  }
  const half = go(project({ a: node({}, { Speed: 2, Start: 0.5 }) }), rate(60, 1000)); assert.deepEqual(half.fired, ['Finished 250'], 'half of it, twice as fast');
});
test('a Button starts it: again from the beginning, or over it; Stop ends it softly and without Finished', () => {
  const two = [press(100), press(400)], times = rate(100, 2000), k = times.findIndex(t => t >= 450), once = go(inside(node()), times, { v: inBlock, orders: two });
  assert.deepEqual(go(inside(node()), times, { v: inBlock }).voices(20), [], 'silent until somebody plays it');
  assert.equal(once.voices(k).length, 1); assert.deepEqual(once.fired, ['Finished 1400']); near(once.of('Position', '1/a')[k] as number, (times[k]! - 400) / 1000);
  const both = go(inside(node({ Again: 'Over it' })), times, { v: inBlock, orders: two }); assert.equal(both.voices(k).length, 2); assert.deepEqual(both.fired, ['Finished 1100', 'Finished 1400']);
  const end = go(inside(node()), times, { v: inBlock, orders: [press(100), press(500, 'Stop')] }), l = end.voices(times.findIndex(t => t >= 600)); assert.deepEqual(end.fired, []); assert.equal(l.length, 1); near(fadeOf(l[0]!, { fadeIn: 0, fadeOut: 200 }), 0.5); assert.deepEqual(end.voices(times.findIndex(t => t >= 720)), []); assert.equal(end.of('Playing', '1/a')[times.findIndex(t => t >= 510)], false);
});
test('never more voices than there may be, and a Play while a voice fades out begins a new one', () => {
  const many = Array.from({ length: 40 }, (_, i) => press(10 + i)), r = go(inside(node({ Again: 'Over it' })), [100], { v: inBlock, orders: many }); assert.equal(r.voices().length, 16); assert.equal(new Set(r.voices().map(v => v.n)).size, 16);
  assert.equal(go(inside(node()), [150], { v: inBlock, orders: [press(10), press(100, 'Stop'), press(120)] }).voices().length, 2);
});
test('Loop: it goes round from Start, for ever, and never says Finished', () => {
  const r = go(project({ a: node({ Loop: true }, { Start: 0.4 }) }), rate(50, 5000)); assert.deepEqual(r.fired, []); assert.equal(r.voices().length, 1); near(r.voices()[0]!.pos, 400 + 5000 % 600, 0.01);
  assert.ok(r.of('Position').every(v => (v as number) >= 0.4 - 1e-9 && (v as number) < 1)); assert.equal(r.voices()[0]!.age, 5000);
  assert.equal(go(project({ a: node({ Loop: true }, { Start: 4 }) }), rate(50, 500)).voices().length, 1, 'a Start behind the end is the beginning');
});
test('Enabled: off fades it out and Play does nothing; on again it begins again', () => {
  const p = (on: boolean) => project({ a: node({}, { Enabled: on }) }), on = p(true), off = p(false), r = go(t => (t > 200 && t <= 600 ? off : on), rate(100, 900));
  assert.equal(r.voices(30).length, 1); assert.equal(r.voices(50).length, 0); near(r.voices()[0]!.pos, 300, 11); assert.deepEqual(r.fired, []);
  assert.deepEqual(go(inside(node({}, { Enabled: false })), rate(50, 500), { v: inBlock, orders: [press(100)] }).voices(), []);
});
test('Level is what one hears: the file, Volume and the fades', () => {
  const r = go(project({ a: node({}, { Volume: 0.5, 'Fade In': 0.2 }) }), [100, 300, 700]); near(r.of('Level')[0]!, 0.8 * 0.5 * 0.5); near(r.of('Level')[1]!, 0.4); near(r.of('Level')[2]!, 0.1);
  assert.equal(go(project({ a: node() }), [100], { av: { sounds: { [KEY]: { ms: 1000 } } } }).last.values['0/a']!.Level, 0, 'its levels are not read yet');
});
test('a file that cannot be played does not keep the piece waiting; one that nobody knows yet plays on; none is silent', () => {
  const bad = go(project({ a: node() }), rate(50, 300), { av: { sounds: { [KEY]: { ms: 0, wrong: 'is not in the project' } } } }); assert.deepEqual(bad.fired, ['Finished 0']); assert.ok(bad.problems[0]!.includes('"Sea.wav" is not in the project'), bad.problems[0]); assert.deepEqual(bad.voices(), []);
  const late = go(project({ a: node() }), rate(50, 3000), { av: t => (t < 500 ? undefined : one) }); assert.deepEqual(late.fired, ['Finished 1000']);
  const none = go(project({ a: n('audio-player') }), rate(50, 300)); assert.deepEqual([none.fired, none.voices(), none.problems], [[], [], []]);
});
test('another file while it plays: the old one fades out, the new one begins', () => {
  const other = 'assets/b.wav', av: AvFacts = { sounds: { ...one.sounds, [other]: { ms: 5000 } } }, a = project({ a: node() }), b = project({ a: node({ File: other }) }), r = go(t => (t > 300 ? b : a), rate(100, 800), { av });
  assert.deepEqual(r.voices(32).map(v => v.file).sort(), [other, SEA].sort()); assert.deepEqual(r.voices().map(v => v.file), [other]); assert.deepEqual(r.fired, []);
});
test('a restart goes on where it was, and a node that is deleted or whose block has ended wants nothing', () => {
  const p = project({ a: node() }), plain = go(p, rate(60, 900)), saved = go(p, rate(60, 900), { save: true }); assert.deepEqual(saved.voices(), plain.voices());
  const gone = go(t => (t > 300 ? project({}) : p), rate(60, 500)); assert.deepEqual(gone.voices(), []);
  let state = startFrame(); const q = inside(node(), false), first = evaluateFrame(q, registry, inBlock, state, { t: 100, orders: [], pucks: [], touches: [], av: one }); state = first.state; assert.equal(wantsOf(first.values, state.memory).sounds.size, 1);
  const after = evaluateFrame(q, registry, visit(), state, { t: 200, orders: [], pucks: [], touches: [], av: one }); assert.equal(wantsOf(after.values, after.state.memory).sounds.size, 0);
});

test('VideoIn: a picture of its size, what the camera gives, and what is wrong in words', () => {
  const p = (set: Record<string, Value> = {}, on = true) => project({ a: n('video-in', { set, in: { Enabled: { value: on } } }) }), cam = (is: string, name = ''): AvFacts => ({ cameras: { [name]: { is: is as never, width: is === 'running' ? 640 : 0, height: is === 'running' ? 480 : 0 } } });
  const ok = go(p(), [16], { av: cam('running') }).last; assert.deepEqual(ok.values['0/a'], { Picture: { kind: 'scene', run: 0, node: 'a', width: 1280, height: 720 }, Size: { x: 640, y: 480 }, Running: true }); assert.deepEqual(ok.problems, []);
  assert.deepEqual([...wantsOf(ok.values, ok.state.memory).cameras.values()], [{ is: 'camera', on: true, name: '', width: 1280, height: 720 }]);
  const off = go(p({}, false), [16], { av: cam('running') }).last; assert.equal(off.values['0/a']!.Picture, null); assert.equal(off.values['0/a']!.Running, false); assert.equal(wantsOf(off.values, off.state.memory).cameras.size, 0, 'the camera is let go');
  for (const [is, word] of [['missing', 'is not on this PC'], ['gone', 'pulled out'], ['busy', 'another program'], ['refused', 'privacy settings']] as const) { const r = go(p({ Camera: 'Left' }), [16], { av: cam(is, 'Left') }).last; assert.ok(r.problems[0]!.text.includes(word) && r.problems[0]!.text.includes('"Left"'), r.problems[0]!.text); }
  assert.ok(go(p(), [16], { av: cam('missing') }).problems[0]!.includes('this PC has no camera')); assert.deepEqual(go(p(), [16], { av: cam('opening') }).problems, []); assert.deepEqual(go(p(), [16], { av: () => undefined }).problems, [], 'in a preview nobody is told that a camera is missing');
});
test('AudioIn: up at once, down slowly, the same at every frame rate; silent when nothing is heard', () => {
  const p = project({ a: n('audio-in', { in: { Gain: { value: 2 }, Smooth: { value: 0.2 } } }) }), av = (t: number): AvFacts => ({ mics: { '': { is: 'running', level: t <= 500 ? 0.4 : 0, bass: 0.1, middle: 0, treble: 0.9 } } });
  const at = (hz: number, end: number) => go(p, rate(hz, end), { av }).last.values['0/a']!;
  near(at(60, 500).Level, 0.8, 0.001); near(at(60, 500).Bass, 0.2, 0.001); near(at(60, 500).Treble, 1, 0.001); assert.equal(at(60, 100).Running, true); assert.ok((at(60, 100).Level as number) > 0.75, 'a clap comes at once');
  near(at(50, 700).Level, 0.8 * Math.exp(-1), 0.01); near(at(200, 700).Level, at(50, 700).Level as number, 0.01); assert.equal(at(60, 5000).Level, 0);
  const none = go(p, rate(60, 100), { av: { mics: { '': { is: 'refused', level: 1, bass: 1, middle: 1, treble: 1 } } } }); assert.equal(none.last.values['0/a']!.Level, 0); assert.ok(none.problems[0]!.includes('privacy settings'));
});
test('what a node remembers of its sounds stays small', () => { const r = go(inside(node({ Again: 'Over it', Loop: true })), rate(60, 3000), { v: inBlock, orders: Array.from({ length: 200 }, (_, i) => press(10 * i + 1)) }), m = Object.values(r.last.state.memory).map(x => (x as { m: Playing }).m).find(x => x?.is === 'sound')!; assert.equal(m.voices.length, 16); assert.ok(JSON.stringify(m).length < 2500); });
