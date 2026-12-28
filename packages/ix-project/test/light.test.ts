// Lights in the room: what is said when two use the same channels or a file is damaged, and that a project without them is written as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keptProfile, LIGHT, libraryPins, PLAIN_LIGHTS, plainProfile } from '@artlux/ix-contracts';
import type { LightOut, Output, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, checkProject, openProject, saveProject } from '../src/index.ts';

const light = (more: Partial<LightOut> = {}): LightOut => ({ kind: 'light', name: 'Par', profile: PLAIN_LIGHTS.find(l => l.id === 'plain/dimmer-rgb')!, mode: 'all', host: '10.0.0.1', universe: 0, channel: 1, protocol: 'artnet', ...more });
const room = (outputs: Record<string, Output>): Project => ({ format: 1, name: 'P', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs } });
const said = (outputs: Record<string, Output>) => checkProject(room(outputs), libraryPins).filter(p => p.output !== undefined && p.level === 'error').map(p => p.text);
const strip = (more: object = {}): Output => ({ kind: 'strip', name: 'Tape', count: 10, host: '10.0.0.1', universe: 0, channel: 1, order: 'rgb', protocol: 'artnet', ...more });

test('channels that overlap, also with a strip, between lamps, and over the end of a universe', () => {
  assert.deepEqual(said({ a: light(), b: light({ name: 'Two', channel: 5 }) }), []);
  assert.deepEqual(said({ a: light(), b: light({ name: 'Two', channel: 4 }) }), ['"Par" and "Two" use the same channels']);
  assert.deepEqual(said({ a: light({ channel: 28 }), b: strip() }), ['"Par" and "Tape" use the same channels']); assert.deepEqual(said({ a: light({ channel: 31 }), b: strip() }), []);
  assert.deepEqual(said({ a: light({ count: 3, step: 10 }), b: light({ name: 'Two', channel: 5, count: 3, step: 10 }) }), [], 'the gaps of one hold the other');
  assert.deepEqual(said({ a: light({ channel: 505, count: 3 }), b: light({ name: 'Two', universe: 1, channel: 1 }) }), ['"Par" and "Two" use the same channels'], 'the third one begins universe 1');
  for (const more of [{ host: '10.0.0.2' }, { protocol: 'sacn', universe: 1 }, { protocol: 'enttec', host: 'USB' }] as Partial<LightOut>[]) assert.deepEqual(said({ a: light(), b: light({ name: 'Two', ...more }) }), []);
  assert.equal(said({ a: light({ protocol: 'enttec', host: 'USB' }), b: light({ name: 'Two', protocol: 'enttec', host: 'USB' }) }).length, 1, 'one box, one universe');
});
test('what cannot be sent is said', () => {
  const one = (more: object) => said({ a: light(more as Partial<LightOut>) }).join('|');
  assert.match(one({ mode: 'gone' }), /has no mode "gone"/); assert.match(one({ count: 0 }), /number of lights/); assert.match(one({ count: 513 }), /number of lights/); assert.match(one({ step: 2 }), /4 to 512/);
  assert.match(one({ channel: 513 }), /channel must be/); assert.match(one({ protocol: 'sacn' }), /universe 0 does not exist/); assert.match(one({ protocol: 'enttec', universe: 1 }), /one universe/); assert.match(one({ protocol: 'enttec', count: 200 }), /512 channels/); assert.match(one({ protocol: 'osc' }), /protocol must be/);
});
test('it is saved with its profile, opened again the same, and a damaged one is refused in words', () => {
  const p = room({ a: light({ profile: keptProfile(plainProfile(3, ['Fan', 'Heat'])), count: 2 }) }), files = saveProject(p), back = openProject(files);
  assert.ok(back.ok); assert.deepEqual(back.project.room, p.room); assert.deepEqual(saveProject(back.project), files);
  const text = files['room.json']!, damaged = (f: (o: any) => void) => { const r = JSON.parse(text); f(r.outputs.a); const q = openProject({ ...files, 'room.json': JSON.stringify(r) }); return q.ok ? checkProject(q.project, libraryPins).map(x => x.text).join('|') || 'nothing' : q.reason; };
  for (const [name, f] of Object.entries<(o: any) => void>({ 'no profile': o => { delete o.profile; }, 'profile is a text': o => { o.profile = 'x'; }, 'no modes': o => { o.profile.modes = 'x'; }, 'slot is a number': o => { o.profile.modes[0].slots[0] = 7; }, 'no channel': o => { o.profile.channels = [null]; }, 'default is a text': o => { o.profile.channels[0].default = 'x'; }, 'universe is a text': o => { o.universe = '1'; }, 'a mode of a million channels': o => { o.profile.modes[0].slots = new Array(1e5).fill(null); }, 'a lost channel': o => { o.profile.channels.pop(); }, 'no mode': o => { delete o.mode; } })) assert.notEqual(damaged(f), 'nothing', name);
});
test('a project without a light is written byte for byte as before', () => {
  const files = saveProject(autumn()), back = openProject(files); assert.ok(back.ok); assert.deepEqual(saveProject(back.project), files); assert.doesNotMatch(Object.values(files).join(), /profile|"step"/);
});
test('the inputs of the node are those of the lamp, and a wire to one that another lamp does not have is said', () => {
  const p = room({ a: light() }), q = applyEdits(p, [{ do: 'addNode', graph: 'root', id: 'l', node: { use: LIGHT, at: [0, 0], set: { Output: 'a' }, in: { Dimmer: { value: 1 } } } }, { do: 'addNode', graph: 'root', id: 'w', node: { use: 'artlux/lfo@1', at: [0, 0] } }, { do: 'connect', graph: 'root', from: ['w', 'Wave'], to: ['l', 'Colour'] }], libraryPins);
  if (!q.ok) assert.match(q.reason, /Colour/);
  const r = applyEdits(p, [{ do: 'addNode', graph: 'root', id: 'l', node: { use: LIGHT, at: [0, 0], set: { Output: 'a' } } }, { do: 'addNode', graph: 'root', id: 'w', node: { use: 'artlux/lfo@1', at: [0, 0] } }, { do: 'connect', graph: 'root', from: ['w', 'Wave'], to: ['l', 'Dimmer'] }, { do: 'setOutput', id: 'a', output: light({ profile: plainProfile(2) }) }], libraryPins);
  assert.ok(r.ok, r.ok ? '' : r.reason); assert.match(checkProject(r.project, libraryPins).map(x => x.text).join('|'), /Dimmer/);
});
