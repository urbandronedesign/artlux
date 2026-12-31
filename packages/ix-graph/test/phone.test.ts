// Phone without any phone: who is here and what they did becomes the lists, the votes and the taps, and the page that the phones show.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FrameResult, GraphNode, PhoneFacts, PhonePress, PhoneState, Value } from '@artlux/ix-contracts';
import { evaluateFrame, PHONE_NODE, registry, startFrame } from '../src/index.ts';
import { freeze, json, n, project, visit } from './help.ts';

const reg = { ...registry, [PHONE_NODE.use]: PHONE_NODE };
const node = (set: Record<string, Value> = {}, i: Record<string, Value> = {}): GraphNode => n('phone', { set, in: Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])) });
/** As a phone says it: on the page of the node `a`, not reset yet. */
const P = (id: number, more: Partial<PhoneState> = {}): PhoneState => ({ id, key: '0/a', round: 0, ...more });
const tap = (id: number, which: number, more: Partial<PhonePress> = {}): PhonePress => ({ id, which, key: '0/a', round: 0, ...more });
const F = (here: PhoneState[] = [], presses: PhonePress[] = [], more: Partial<PhoneFacts> = {}): PhoneFacts => ({ running: true, address: 'http://pc/#secretkey', here, ...(presses.length && { presses }), ...more });
/** One image for each of the facts, 10 ms apart. The first one only shows the page: nothing can have been done on it. */
function go(a: GraphNode | ((t: number) => GraphNode), facts: (PhoneFacts | undefined)[], events: Record<number, string> = {}, nodes: Record<string, GraphNode> = {}) {
  let state = startFrame();
  const frames: FrameResult[] = facts.map((phones, k) => {
    const t = k * 10, p = project({ a: typeof a === 'function' ? a(t) : a, ...nodes }), v = visit();
    const orders = events[k] ? [{ t, kind: 'event' as const, run: 0, node: 'a', pin: events[k]! }] : [];
    const r = evaluateFrame(freeze(p), reg, freeze(v), freeze(state), freeze({ t, orders, pucks: [], touches: [], ...(phones && { phones }) }));
    assert.deepEqual(json(r.state), r.state, 'it can be saved'); state = json(r.state); return r;
  });
  return {
    frames,
    of: (pin: string, id = 'a') => frames.map(f => f.values[`0/${id}`]![pin]),
    fired: frames.map(f => [...f.inputs].flatMap(i => i.kind === 'fired' ? [i] : []).sort((x, y) => x.t - y.t).map(i => i.data).join(' ')),
    pages: frames.map(f => f.phone),
    problems: frames.flatMap(f => f.problems.map(p => p.text)),
  };
}
const last = <T>(l: T[]) => l.at(-1)!;
const choices = (i: Record<string, Value> = {}) => node({ Page: 'Choices' }, { Words: ['Red', 'Green', 'Blue'], ...i });

test('nobody can tell: at rest, and the page is still said', () => {
  const r = go(node(), [undefined, undefined]);
  assert.deepEqual([last(r.of('Count')), last(r.of('Ids')), last(r.of('Votes')), last(r.of('Running')), last(r.of('Address')), last(r.of('Who')), last(r.of('Which'))], [0, [], [0, 0], false, '', 0, -1]);
  assert.deepEqual(last(r.pages), { key: '0/a', round: 0, page: 'Buttons', title: '', words: ['Yes', 'No'] }); assert.deepEqual(r.problems, []);
  assert.deepEqual(go(node(), [F([], [], { running: false, wrong: 'no network', quiet: true })]).problems, ['a: no network']);
});
test('the lists: by number, the lowest first, all the same length', () => {
  const r = go(node(), [F(), F([P(7, { held: 1 }), P(2, { held: 0 }), P(5)])]);
  assert.deepEqual([last(r.of('Count')), last(r.of('Ids')), last(r.of('Value')), last(r.of('Votes')), last(r.of('Address'))], [3, [2, 5, 7], [0, -1, 1], [1, 1], 'http://pc/#secretkey']);
});
test('only what the page offers: taps of its buttons, a choice among its words, its slider on a slider', () => {
  const r = go(node(), [F(), F([P(1, { choice: 1, slider: 0.9 })], [tap(1, 2), tap(1, -1), tap(1, 0.5), tap(1, NaN), tap(0, 0)])]);
  assert.deepEqual([last(r.fired), last(r.of('Value')), last(r.of('Who')), last(r.of('Which'))], ['', [-1], 0, -1]);
  const c = go(choices(), [F(), F([P(1, { choice: 3 }), P(2, { choice: -1 }), P(3, { choice: NaN }), P(4, { held: 1 })])]);
  assert.deepEqual([last(c.of('Value')), last(c.of('Votes'))], [[-1, -1, -1, -1], [0, 0, 0]]);
});
test('no tap is lost in a picture: each fires, in its order; of a slider and a field the last place counts', () => {
  const r = go(node(), [F(), F([P(1)], [tap(1, 0), tap(2, 1), tap(1, 1)]), F([P(1)])]);
  assert.deepEqual(r.fired, ['', '0 1 1', '']); assert.deepEqual([r.of('Who')[1], r.of('Which')[1], last(r.of('Who')), last(r.of('Which'))], [1, 1, 1, 1], 'the last tap stays');
  const s = go(node({ Page: 'Slider' }), [F(), F([P(1, { slider: 0.2 }), P(2)]), F([P(1, { slider: 0.7 }), P(2, { slider: 40 })])]);
  assert.deepEqual(s.of('Value').slice(1), [[0.2, 0.5], [0.7, 1]], 'one that has not moved stands in the middle');
});
test('silent: what it held is let go; its slider, point and choice stay, and it keeps its number', () => {
  const r = go(node(), [F(), F([P(1, { held: 0 })]), F([P(1)])]);
  assert.deepEqual(r.of('Value').slice(1), [[0], [-1]]); assert.deepEqual(r.of('Votes').slice(1), [[1, 0], [0, 0]]);
  const s = go(node({ Page: 'Slider' }), [F(), F([P(1, { slider: 0.9 })]), F([P(1)]), F(), F([P(1)])]);
  assert.deepEqual(s.of('Value').slice(1), [[0.9], [0.9], [], [0.9]]);
  const pad = go(node({ Page: 'Pad' }), [F(), F([P(1, { pad: { x: 1, y: 0, down: true } })]), F([P(1)])]);
  assert.deepEqual(pad.of('Value').slice(1), [[1], [0]]); assert.deepEqual(pad.of('Points').slice(1), [[{ x: 500, y: -500 }], [{ x: 500, y: -500 }]]);
});
test('a vote counts when its phone has gone, until Reset; then the round goes up and late words are not heard', () => {
  const r = go(choices(), [F(), F([P(1, { choice: 2 }), P(2, { choice: 2 })]), F(), F([P(2, { choice: 0 })]), F([P(2, { choice: 0 })], [tap(2, 0)]), F([P(2, { round: 1, choice: 1 })])], { 4: 'Reset' });
  assert.deepEqual(r.of('Votes').slice(1), [[0, 0, 2], [0, 0, 2], [1, 0, 1], [0, 0, 0], [0, 1, 0]]);
  assert.deepEqual(r.of('Count').slice(1), [2, 0, 1, 1, 1]); assert.equal(r.fired[4], '', 'a tap of the round before');
  assert.deepEqual(r.pages.map(p => p!.round), [0, 0, 0, 0, 1, 1]);
});
test('what was done on another page does not count; the node that is not shown hears nothing, and keeps its votes', () => {
  const other = { key: '0/b', round: 0 }, two = { b: n('phone', { set: { Page: 'Choices' }, at: [0, 500] }) };
  // `a` is first: the phones show it, so what names the page of `b` is nobody's.
  const r = go(choices(), [F(), F([P(1, { ...other, choice: 1 })], [tap(1, 0, other)])], {}, two);
  assert.deepEqual(last(r.of('Votes')), [0, 0, 0]); assert.deepEqual(last(r.of('Votes', 'b')), [0, 0]); assert.equal(last(r.pages)!.key, '0/a');
  // `a` goes off: `b` is shown, but only from the next image does it hear.
  const on = [true, true, false, false, true, true];
  const s = go(t => choices({ Enabled: on[t / 10]! }), [F(), F([P(1, { choice: 2 })]), F([P(1, { ...other, choice: 1 })]), F([P(1, { ...other, choice: 1 }), P(2, { choice: 0 })]), F([P(1, { ...other, choice: 0 })]), F([P(1, { choice: 1 })])], {}, two);
  assert.deepEqual(s.pages.map(p => p?.key), ['0/a', '0/a', '0/b', '0/b', '0/a', '0/a']);
  assert.deepEqual(s.of('Votes').slice(1), [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 1, 0]], 'the vote stays while it is not shown');
  assert.deepEqual(s.of('Votes', 'b').slice(1), [[0, 0], [0, 0], [0, 1], [1, 0], [1, 0]]);
  assert.deepEqual(s.of('Count'), [0, 1, 1, 2, 1, 1], 'who is here is here');
});
test('none on: the phones get null; no Phone: nothing is said of them', () => {
  assert.equal(last(go(node({}, { Enabled: false }), [F(), F([P(1, { held: 0 })], [tap(1, 0)])]).pages), null);
  assert.deepEqual(last(go(node({}, { Enabled: false }), [F(), F([P(1, { held: 0 })], [tap(1, 0)])]).of('Value')), [-1]);
  assert.equal(go(n('note'), [F()]).pages[0], undefined);
});
test('switched off it hears no more, also in the image in which the phones still show its page; a slider and a field have no taps', () => {
  const off = go(t => choices({ Enabled: t < 20 }), [F(), F([P(1, { choice: 0 })]), F([P(1, { choice: 2 })], [tap(1, 2)])]);
  assert.deepEqual([last(off.of('Votes')), last(off.fired)], [[1, 0, 0], '']);
  for (const Page of ['Slider', 'Pad']) assert.deepEqual(go(node({ Page }), [F(), F([P(1)], [tap(1, 0)])]).fired, ['', ''], Page);
});
test('a changed Page or Width keeps the votes', () => {
  const r = go(t => node({ Page: t === 20 ? 'Pad' : 'Choices', Width: 500 + t }), [F(), F([P(1, { choice: 1 })]), F(), F([P(1)])]);
  assert.deepEqual(last(r.of('Votes')), [0, 1]);
});
test('words: six at most, one alone is a list; a word that is gone has no vote', () => {
  assert.deepEqual(go(node({}, { Words: ['1', '2', '3', '4', '5', '6', '7'], Title: 'x'.repeat(500) }), [F()]).pages[0]!.words, ['1', '2', '3', '4', '5', '6']);
  assert.equal(go(node({}, { Title: 'x'.repeat(500) }), [F()]).pages[0]!.title.length, 100);
  assert.deepEqual(go(node({}, { Words: 'Go' }), [F()]).pages[0]!.words, ['Go']);
  const w = [['a', 'b', 'c'], ['a', 'b', 'c'], ['a'], ['a', 'b', 'c']];
  const r = go(t => choices({ Words: w[t / 10]! }), [F(), F([P(1, { choice: 2 }), P(2, { choice: 0 })]), F([P(1), P(2)]), F([P(1), P(2)])]);
  assert.deepEqual(r.of('Votes').slice(1), [[1, 0, 1], [1], [1, 0, 1]]); assert.deepEqual(r.of('Value').slice(1), [[2, 0], [-1, 0], [2, 0]]);
});
test('strangers: a number twice counts once, more than 100 phones are 100, junk is left out', () => {
  const many = Array.from({ length: 150 }, (_, i) => P(150 - i, { held: 0 }));
  const r = go(node(), [F(), F(many), F([P(3, { held: 1 }), P(3, { held: 0 }), P(0), P(-2), P(1.5), P(NaN), null as unknown as PhoneState])]);
  assert.equal(r.of('Count')[1], 100); assert.deepEqual(r.of('Votes')[1], [100, 0]); assert.equal((r.of('Ids')[1] as number[]).at(-1), 100);
  assert.deepEqual([last(r.of('Ids')), last(r.of('Value'))], [[3], [1]]); assert.deepEqual(r.problems, []);
});
test('the field: units of the picture, its width as set, the middle for one that has not touched', () => {
  const r = go(node({ Page: 'Pad', Width: 1600 }), [F(), F([P(1, { pad: { x: 0, y: 1, down: false } }), P(2), P(3, { pad: { x: NaN, y: 0, down: true } })])]);
  assert.deepEqual(last(r.of('Points')), [{ x: -800, y: 500 }, { x: 0, y: 0 }, { x: 0, y: 0 }]);
});
