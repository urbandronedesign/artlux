// The four nodes that speak with devices, without any device: what a message becomes, when something is sent, and what the author reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { DeviceFact, FrameResult, GraphNode, Order, Said, TalkFacts, TalkValue, Value } from '@artlux/ix-contracts';
import { asKind, asSaid } from '../src/talk.ts';
import { BAD } from '../src/convert.ts';
import { evaluateFrame, registry, startFrame } from '../src/index.ts';
import { event, freeze, json, n, project, rate, visit } from './help.ts';

const ws = (more: Partial<DeviceFact> = {}): TalkFacts => ({ board: { kind: 'websocket', there: true, open: true, ...more } });
const hears = (set: Record<string, Value> = {}, i: Record<string, Value> = {}): GraphNode => n('websocket-receiver', { set: { Device: 'board', Name: 'distance', ...set }, in: Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])) });
function go(a: GraphNode | ((t: number) => GraphNode), times: number[], talk: (t: number) => TalkFacts | undefined, o: { orders?: Order[]; wires?: string; more?: Record<string, GraphNode> } = {}) {
  let state = startFrame(), left = [...o.orders ?? []];
  const frames: FrameResult[] = times.map(t => {
    const orders = left.filter(x => x.t <= t), facts = talk(t); left = left.filter(x => x.t > t);
    const r = evaluateFrame(freeze(project({ a: typeof a === 'function' ? a(t) : a, ...o.more }, o.wires ?? '')), registry, freeze(visit()), freeze(state), freeze({ t, orders, pucks: [], touches: [], ...(facts && { talk: facts }) }));
    assert.deepEqual(json(r.state), r.state, 'it can be saved'); state = json(r.state); return r;
  });
  return { frames, of: (pin: string) => frames.map(f => f.values['0/a']![pin]), fired: frames.map(f => f.inputs.filter(i => i.kind === 'fired' && i.pin === 'Received').length), said: frames.flatMap((f, i) => (f.said ?? []).map(s => ({ t: times[i]!, ...s }))), problems: frames.flatMap(f => f.problems.map(p => p.text)) };
}
const one = (name: string, ...values: TalkValue[]): Partial<DeviceFact> => ({ now: { [name]: values.at(-1)! }, heard: values.map(value => ({ name, value })) });

test('a message becomes a number, a switch, a text, a list; what cannot be one is no value', () => {
  const as: [TalkValue, string, unknown][] = [[12.5, 'Number', 12.5], ['12.5', 'Number', 12.5], [true, 'Number', 1], ['abc', 'Number', BAD], ['', 'Number', BAD], [[], 'Number', undefined], [[3, 4], 'Number', 3], ['Infinity', 'Number', BAD],
    [1, 'Switch', true], [0, 'Switch', false], ['on', 'Switch', true], ['OFF', 'Switch', false], ['maybe', 'Switch', BAD], [3, 'Text', '3'], [[1, 'a'], 'Text', '1 a'], [false, 'Text', 'off'], [7, 'List', [7]], [[1, 2], 'List', [1, 2]], [[], 'List', []]];
  for (const [v, kind, to] of as) assert.deepEqual(asKind(v, kind), to, `${JSON.stringify(v)} as ${kind}`);
  assert.deepEqual([asSaid(3), asSaid({ x: 1, y: 2 }), asSaid({ r: 1, g: 0, b: 0.5 }), asSaid([1, 'a', { x: 3, y: 4 }]), asSaid(null)], [3, [1, 2], [1, 0, 0.5], [1, 'a', 3, 4], []]);
  assert.equal((asSaid(Array.from({ length: 5000 }, () => 1)) as unknown[]).length, 1000);
});
test('a receiver gives the last value and keeps it; each message is an event, also with the same value', () => {
  const r = go(hears(), [0, 10, 20, 30], t => (t === 10 ? ws(one('distance', 5, 5, 7)) : t === 20 ? ws({ now: { distance: 7 } }) : t === 30 ? ws({ there: false, now: {} }) : ws()));
  assert.deepEqual(r.of('Value'), [0, 7, 7, 7]); assert.deepEqual(r.fired, [0, 3, 0, 0]); assert.deepEqual(r.of('Connected'), [true, true, true, false]);
  assert.deepEqual(go(hears(), [0], () => ws({ now: { distance: 3 } })).of('Value'), [3], 'a block that begins later knows it at once');
  assert.deepEqual(go(hears({ Name: '' }), [0], () => ws({ now: { value: 4 } })).of('Value'), [4], 'a plain number');
  assert.deepEqual(go(hears({}, { Enabled: false }), [0], () => ws(one('distance', 9))).of('Value'), [0]);
  assert.deepEqual(go(hears({ Name: '__proto__' }), [0], () => ws()).of('Value'), [0]);
});
test('an Event: a button that goes down, and not the one that comes up; a flood has an end', () => {
  const r = go(hears({ Name: 'button', Kind: 'Event' }), [0, 10], t => (t ? ws(one('button', true, false, true)) : ws()));
  assert.deepEqual(r.fired, [0, 2]); assert.ok(!('Value' in r.frames[0]!.values['0/a']!));
  assert.deepEqual(go(hears(), [0], () => ws(one('distance', ...Array.from({ length: 5000 }, (_, i) => i)))).fired, [100]);
});
test('what is wrong is said on the node, and the last good value stays', () => {
  const r = go(hears(), [0, 10], t => ws(one('distance', t ? 'far' : 2)));
  assert.deepEqual(r.of('Value'), [2, 2]); assert.match(r.problems[0]!, /"distance" came as "far"/);
  assert.match(go(hears(), [0], () => ws({ wrong: 'port 8090 is taken' })).problems[0]!, /port 8090 is taken/);
  assert.deepEqual(go(hears(), [0], () => ({ board: { kind: 'osc', there: true, open: true, now: { distance: 3 } } })).of('Value'), [0], 'a device of the other kind');
});
test('OSC: the address, with or without its first stroke', () => {
  const osc: TalkFacts = { board: { kind: 'osc', there: true, open: true, ...one('/a/b', [1, 2]) } }, a = (Kind: string) => n('osc-receiver', { set: { Device: 'board', Address: 'a/b', Kind } });
  assert.deepEqual(go(a('Number'), [0], () => osc).of('Value'), [1]); assert.deepEqual(go(a('List'), [0], () => osc).of('Value'), [[1, 2]]);
});

const says = (value: number, set: Record<string, Value> = {}): GraphNode => n('websocket-sender', { set: { Device: 'board', Name: 'led', ...set }, in: { Value: { value } } });
const plain = (l: (Said & { t: number })[]) => l.map(s => [s.t, s.value]);
test('a sender sends its first value, each new one, and the one of now when the device is back', () => {
  const r = go(t => says(t < 200 ? 1 : 2), [0, 100, 200, 300, 400, 500], t => ws({ open: t < 300 || t >= 500 }));
  assert.deepEqual(plain(r.said), [[0, 1], [200, 2], [500, 2]]); assert.deepEqual([r.said[0]!.device, r.said[0]!.name], ['board', 'led']);
  assert.deepEqual(plain(go(says(1), [0, 50, 100, 150], t => ws({ links: t < 100 ? 1 : 2 })).said), [[0, 1], [100, 1]], 'a second board gets the value of now');
  assert.deepEqual(go(says(1), [0, 10], () => ws({ open: false })).said, [], 'the room is off');
  assert.deepEqual(go(says(1, { Device: '' }), [0], () => undefined).said, []);
  assert.deepEqual(plain(go(says(1), [0, 10], () => undefined).said), [[0, 1]], 'a rehearsal says what it would send');
});
test('never more than Most Per Second, at any frame rate, and the last value always goes', () => {
  for (const hz of [30, 60, 144]) {
    const times = rate(hz, 2000), r = go(t => says(Math.min(t, 1500)), times, () => ws());
    assert.ok(r.said.length <= 47 && r.said.length >= 40, `${hz}: ${r.said.length}`); assert.equal(r.said.at(-1)!.value, 1500);
  }
});
test('with a wire on Send only an event sends, also the same value; an event while the room is off is over', () => {
  const press = (t: number) => event(t, 0, 'a', 'Send'), o = { more: { go: n('button') }, wires: 'go.Pressed > a.Send', orders: [press(100), press(300), press(500)] };
  assert.deepEqual(plain(go(t => says(t), [0, 100, 200, 300, 400, 500], t => ws({ open: t !== 300 }), o).said), [[100, 100], [500, 500]]);
});
test('a device that nobody has allowed: the node that sends says so, and one that only hears by OSC does not', () => {
  const osc: TalkFacts = { board: { kind: 'osc', there: true, open: false, asks: true, ...one('/value', 1) } }, node = (use: string) => n(use, { set: { Device: 'board' } });
  const r = go(node('osc-sender'), [0], () => osc); assert.match(r.problems[0]!, /Not allowed on this PC/); assert.deepEqual(r.said, []); assert.deepEqual(go(node('osc-receiver'), [0], () => osc).problems, []); assert.match(go(hears(), [0], () => ws({ there: false, open: false, asks: true })).problems[0]!, /Not allowed/);
});
