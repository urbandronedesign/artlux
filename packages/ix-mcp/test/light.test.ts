// A light of the room and an assistant: it uses one that is there and reads what the lamp can do. It never adds one, and never changes where it is sent or which lamp it is.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Edit, LightOut, Project } from '@artlux/ix-contracts';
import { LIGHT, libraryPins, PLAIN_LIGHTS } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { sending } from '../src/border.ts';
import { prepare } from '../src/edit.ts';
import { search } from '../src/library.ts';
import { detail, overview } from '../src/outline.ts';
import { simulate } from '../src/simulate.ts';
import { createTools } from '../src/tools.ts';
import { empty } from './help.ts';

const put = (p: Project, l: Edit[]): Project => { const r = applyEdits(p, l, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const PARS: LightOut = { kind: 'light', name: 'Pars', profile: PLAIN_LIGHTS.find(l => l.id === 'plain/dimmer-rgb')!, mode: 'all', count: 3, host: '10.1.2.3', universe: 4, channel: 77, protocol: 'artnet' };
const room = (o: LightOut = PARS) => put(empty(), [{ do: 'setOutput', id: 'pars', output: o }]);

test('only its name can be changed, and none is made', () => {
  const p = room(), to = (more: Partial<LightOut>) => sending(p, room({ ...PARS, ...more } as LightOut));
  assert.equal(to({}), null); assert.equal(to({ name: 'Front' }), null);
  for (const more of [{ host: '10.1.2.4' }, { host: '127.0.0.1' }, { universe: 5 }, { channel: 1 }, { protocol: 'sacn' }, { protocol: 'enttec', host: 'USB' }, { count: 4 }, { step: 8 }, { profile: PLAIN_LIGHTS[1]! }, { mode: 'other' }] as Partial<LightOut>[]) assert.match(to(more)!, /real lamp/, JSON.stringify(more));
  for (const host of ['10.1.2.3', '127.0.0.1', 'USB']) assert.match(sending(empty(), room({ ...PARS, host }))!, /would be a new light/);
  assert.equal(sending(empty(), room({ ...PARS, host: '' })), null, 'one that came with another project goes nowhere');
  assert.throws(() => prepare(p, [{ do: 'setOutput', id: 'pars', output: { host: '10.9.9.9' } }]), /real lamp/);
  assert.throws(() => prepare(empty(), [{ do: 'setOutput', id: 'pars', output: { ...PARS } }]), /new light/);
});
test('no lamp comes in by a file that it names', () => {
  for (const more of [{ gdtf: 'C:/x.gdtf' }, { file: 'C:/x.gdtf' }, { profile: 'C:/x.gdtf' }, { profile: { gdtf: 'C:/x.gdtf' } }]) assert.throws(() => prepare(room(), [{ do: 'setOutput', id: 'pars', output: more }]), JSON.stringify(more));
  assert.doesNotMatch(JSON.stringify(createTools({ project: room, propose: () => ({ ok: true as const, id: '1' }) }).list), /gdtf|import a lamp/i);
});
test('it finds the light that is there, and hears when there is none', () => {
  const add = [{ do: 'addNode', id: 'l', use: LIGHT, in: { Dimmer: { value: 1 } } }];
  assert.equal(prepare(room(), add).project.root.nodes.l!.set!.Output, 'pars');
  const none = prepare(empty(), add).project; assert.deepEqual(Object.values(none.room.outputs).filter(o => o.kind === 'light'), []);
  assert.match(search(room(), 'dmx moving head', 3), /DMXLight[\s\S]*Output is one of: "pars"/);
  assert.match(search(empty(), 'dimmer fixture', 3), /DMXLight[\s\S]*no light yet\. Only the author adds one/);
});
test('it reads what the lamp can do, not where it is; and a tried visit says what it does', async () => {
  const p = put(room(), [{ do: 'addNode', graph: 'root', id: 'l', node: { use: LIGHT, at: [0, 0], set: { Output: 'pars' }, in: { Dimmer: { value: 0.5 }, Colour: { value: { r: 1, g: 0, b: 0 } } } } }]), told = [...overview(p, []), ...detail(p, 'room', null)].join('\n');
  assert.match(told, /pars "Pars": DMX light, "Generic Dimmer \+ RGB", 3 equal ones.*Dimmer number 0\.\.1.*Colour colour/); assert.doesNotMatch(told, /10\.1\.2\.3|77/);
  const text = await simulate(p, [{ wait: 0.2 }, { look: true }] as never, { maxMs: 10_000, now: () => performance.now() });
  assert.match(text, /pars \(DMX light\): rgb 255,0,0 at 50 %, all 3/);
});
