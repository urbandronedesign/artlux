import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAIN_LIGHTS, plainProfile } from '@artlux/ix-contracts';
import type { GraphNode, LightOut, Output, Project, Value } from '@artlux/ix-contracts';
import { atRest, dimmed, evaluateRoom, toUniverses } from '../src/index.ts';

const profile = (id: string) => PLAIN_LIGHTS.find(p => p.id === `plain/${id}`)!, light = (id = 'dimmer-rgb', more: Partial<LightOut> = {}): LightOut => ({ kind: 'light', name: 'Par', profile: profile(id), mode: 'all', host: '127.0.0.1', universe: 0, channel: 1, protocol: 'artnet', ...more });
const room = (outputs: Record<string, Output>, node: Partial<GraphNode> = {}, wires: Project['root']['wires'] = []) => ({ format: 1, name: 'P', channels: {}, blocks: {}, pucks: {}, room: { format: 1, outputs }, root: { nodes: { n: { use: 'artlux/dmx-light@1', at: [0, 0], set: { Output: 'a' }, ...node } }, wires } }) as unknown as Project;
const run = (p: Project, values: Record<string, Value>) => evaluateRoom(p, { '0/n': values }, 0), at0 = { Dimmer: 0, Colour: { r: 0, g: 0, b: 0 } };

test('a light is dark until its node is used: what only stands on a pin does not count', () => {
  const o = { a: light() };
  assert.deepEqual(run(room(o), at0).strips, { a: [0, 0, 0, 0] });
  assert.deepEqual(run(room(o, { in: { Dimmer: { value: 1 } } }), { ...at0, Dimmer: 1 }).strips, { a: [255, 255, 255, 255] });
  assert.deepEqual(run(room(o, {}, [{ from: ['x', 'Colour'], to: ['n', 'Colour'] }]), { ...at0, Colour: { r: 0, g: 0, b: 1 } }).strips, { a: [255, 0, 0, 255] });
  assert.deepEqual(evaluateRoom(room(o, { use: 'artlux/screen@1' }), {}, 0).strips, { a: [0, 0, 0, 0] });
  assert.deepEqual(run(room({ a: light('dimmer', { mode: 'gone' }) }), at0).strips, { a: [] });
});
test('a wrong value is said, and the lamp is dark', () => {
  const f = run(room({ a: light() }, { in: { Dimmer: { value: 1 }, Colour: { value: 1 } } }), { Dimmer: 1, Colour: ['red'] });
  assert.deepEqual(f.strips.a, [0, 0, 0, 0]); assert.match(f.problems[0]!.text, /"Par" got something on Colour/);
  assert.match(run(room({ a: light(), b: { kind: 'strip', name: 'S', count: 1, host: '', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet' } }, { set: { Output: 'b' } }), at0).problems[0]!.text, /DMXLight cannot use "S"/);
});
test('on the wire: one after the other, no light is cut at the end of a universe', () => {
  const slices = (o: LightOut) => toUniverses(o, atRest(o)).map(s => [s.universe, s.start, s.bytes.length]);
  assert.deepEqual(slices(light('dimmer-rgb', { count: 3, channel: 10 })), [[0, 10, 12]]);
  assert.deepEqual(slices(light('dimmer-rgb', { count: 3, channel: 10, step: 10 })), [[0, 10, 4], [0, 20, 4], [0, 30, 4]]);
  assert.deepEqual(slices(light('dimmer-rgb', { count: 3, channel: 506, universe: 7 })), [[7, 506, 4], [8, 1, 8]]);
  assert.deepEqual(slices(light('dimmer', { channel: 512 })), [[0, 512, 1]]);
  assert.deepEqual(toUniverses(light('dimmer', { count: 2, step: 3 }), [7, 9]).map(s => s.bytes), [[7], [9]]);
});
test('less light', () => {
  assert.deepEqual(dimmed(light(), [200, 255, 0, 0], 0.5), [100, 255, 0, 0]); assert.deepEqual(dimmed(light(), [200, 255, 0, 0], 0), [0, 0, 0, 0]);
  assert.deepEqual(dimmed(light('rgb'), [200, 100, 0], 0.5), [100, 50, 0]);
  assert.deepEqual(dimmed({ kind: 'strip', name: 'S', count: 1, host: '', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet' }, [200, 100, 3], 0.5), [100, 50, 2]);
  const fan: LightOut = { ...light(), profile: plainProfile(2) }; assert.deepEqual(dimmed(fan, [200, 10], 0), [0, 0]);
});
