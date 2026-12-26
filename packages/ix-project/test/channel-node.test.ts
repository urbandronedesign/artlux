// The node Channel in a project: what its pins are, who writes, what the check says, and that a new name of the channel changes nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMAT, LIBRARY, libraryPins } from '@artlux/ix-contracts';
import type { Channel, Edit, GraphNode, Project, Wire } from '@artlux/ix-contracts';
import { applyEdits, checkProject, pinsOfNode } from '../src/index.ts';

const chan = (name: string, more: Partial<Channel> = {}): Channel => ({ name, kind: 'number', start: 0, of: 'table', write: 'all', ...more });
const n = (use: string, more: Partial<GraphNode> = {}): GraphNode => ({ use: `artlux/${use}@1`, at: [0, 0], ...more }), c = (Channel = 'a') => n('channel', { set: { Channel } });
const make = (nodes: Record<string, GraphNode>, wires: Wire[] = [], channels: Project['channels'] = { a: chan('light/a') }): Project => ({ format: FORMAT, name: 'x', root: { nodes, wires }, blocks: {}, pucks: {}, channels, room: { format: FORMAT, outputs: {} } });
const w = (a: string, out: string, b: string, inp: string): Wire => ({ from: [a, out], to: [b, inp] }), says = (p: Project) => checkProject(p, libraryPins).map(x => `${x.level}: ${x.text}`);
const edit = (p: Project, ...l: Edit[]) => { const r = applyEdits(p, l, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };

test('its pins are of the kind of its channel, also when that changes', () => {
  const kinds = (p: Project) => { const x = pinsOfNode(p, 'root', 'n', libraryPins)!; return [x.in[0]!.kind, x.out[0]!.kind]; };
  let p = make({ n: c() }); assert.deepEqual(kinds(p), ['number', 'number']); for (const kind of ['text', 'colour', 'switch', 'point'] as const) assert.deepEqual(kinds(make({ n: c() }, [], { a: chan('a', { kind }) })), [kind, kind]);
  assert.deepEqual(kinds(make({ n: c() }, [], { a: chan('a', { kind: 'choice', choices: ['x'], start: 'x' }) })), ['text', 'text']); assert.deepEqual(kinds(make({ n: c('gone') })), ['number', 'number']);
  p = make({ n: c(), t: n('fill-paint') }, [w('n', 'Value', 't', 'Opacity')]); p = edit(p, { do: 'setChannel', id: 'a', channel: chan('light/a', { kind: 'text', start: '' }) }); assert.match(says(p).join(), /gives a text|gives text/, 'a wire that no longer fits is said');
});
test('the check: no channel, one that is gone, a locked one, one of a puck, and two that write', () => {
  const t = n('stopwatch'); assert.deepEqual(says(make({ n: c() })), []); assert.match(says(make({ n: n('channel') })).join(), /warning: "Channel" has no channel yet/); assert.match(says(make({ n: c('gone') })).join(), /error: .*not there \("gone"\)/);
  const lock = { a: chan('a', { write: 'logic' }) }; assert.deepEqual(says(make({ n: c() }, [], lock)), [], 'to read is allowed'); assert.match(says(make({ n: c(), t }, [w('t', 'Time', 'n', 'Value')], lock)).join(), /warning: .*writes nothing: only the logic/);
  assert.match(says(make({ n: c() }, [], { a: chan('a', { of: 'puck' }) })).join(), /error: .*must stand in a puck UI/);
  const two = make({ n: c(), o: c(), t }, [w('t', 'Time', 'n', 'Value'), w('t', 'Time', 'o', 'Value')]); assert.match(says(two).join(), /warning: "Channel" and "Channel" both write into "light\/a": the last change wins/);
  assert.deepEqual(says(make({ n: c(), o: c(), t, k: n('threshold') }, [w('t', 'Time', 'n', 'Value'), w('t', 'Time', 'o', 'Value'), w('k', 'Goes Above', 'o', 'Write')])).filter(x => /both/.test(x)), [], 'one of them only at an event');
});
test('another name of the channel changes no node, and a channel that a node uses cannot go', () => {
  const p = make({ n: c() }), q = edit(p, { do: 'setChannel', id: 'a', channel: chan('room/other') }); assert.deepEqual(q.root, p.root); assert.deepEqual(says(q), []);
  const r = applyEdits(p, [{ do: 'removeChannel', id: 'a' }], libraryPins); assert.ok(!r.ok && /is used by "Channel" in/.test(r.reason)); const bad = applyEdits(p, [{ do: 'setSetting', graph: 'root', id: 'n', name: 'Channel', value: 'zz' }], libraryPins); assert.ok(!bad.ok && /There is no channel "zz"/.test(bad.reason));
});
test('a ring through a Channel is allowed, as through a FrameDelay', () => {
  const p = make({ n: c(), plus: n('add') }); assert.deepEqual(says(edit(p, { do: 'connect', graph: 'root', from: ['n', 'Value'], to: ['plus', 'A'] }, { do: 'connect', graph: 'root', from: ['plus', 'Result'], to: ['n', 'Value'] })), []);
});
test('Route is the Switch of before: an old file opens, keeps the name a person gave, and the new Switch is another node', () => {
  const p = make({ s: n('switch', { name: 'My way' }), t: n('switch') }); assert.deepEqual(says(p), []); assert.equal(LIBRARY['artlux/switch@1']!.name, 'Route'); assert.equal(LIBRARY['artlux/choose@1']!.name, 'Switch'); assert.equal(p.root.nodes.s!.name, 'My way');
});
