// Devices of the room and an assistant: it may use one that is there, says which one is missing, and never adds, changes or removes one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Edit, Project, RoomDevice } from '@artlux/ix-contracts';
import { libraryPins, WS_IN, WS_OUT } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { sending } from '../src/border.ts';
import { prepare } from '../src/edit.ts';
import { search } from '../src/library.ts';
import { detail, overview } from '../src/outline.ts';
import { simulate } from '../src/simulate.ts';
import { Other, sceneEdits } from '../src/scenes.ts';
import { empty } from './help.ts';

const put = (p: Project, l: Edit[]): Project => { const r = applyEdits(p, l, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const BOARD: RoomDevice = { kind: 'websocket', name: 'Board', way: 'in', port: 8090 };
const room = (devices: Record<string, RoomDevice> = { board: BOARD, desk: { kind: 'osc', name: 'Desk', host: 'desk.local', port: 9001, listen: 9000 } }) => put(empty(), Object.entries(devices).map(([id, device]) => ({ do: 'setDevice', id, device })));

test('an assistant adds, changes and removes no device', () => {
  const p = room();
  for (const e of [{ do: 'setDevice', id: 'x', device: BOARD }, { do: 'setDevice', id: 'board', device: { ...BOARD, port: 9999 } }, { do: 'removeDevice', id: 'board' }]) assert.throws(() => prepare(p, [e]), /for the author only, with the button Devices.*Nothing was changed/);
  // Also when the edit came some other way: the result is what is looked at.
  const same = (d: Record<string, RoomDevice>) => sending(p, { ...p, room: { ...p.room, devices: d } }), d = p.room.devices!;
  assert.equal(same({ ...d }), null);
  assert.match(same({ ...d, board: { ...BOARD, port: 9999 } })!, /"board" would be changed/);
  assert.match(same({ ...d, desk: { ...d.desk!, host: 'other.local' } as RoomDevice })!, /"desk" would be changed/);
  assert.match(same({ board: BOARD })!, /"desk" would be removed/);
  assert.match(same({ ...d, new: { ...BOARD, name: 'New', port: 9100 } })!, /"new" would be new/);
  assert.match(same({ ...d, new: { kind: 'osc', name: 'New', listen: 9100 } })!, /"new" would be new/);
  assert.equal(same({ ...d, new: { kind: 'osc', name: 'New' } }), null);
  assert.equal(same({ ...d, new: { kind: 'websocket', name: 'New', way: 'out', url: '' } }), null);
  const gone: Project = { ...p, room: { format: 1, outputs: p.room.outputs } };
  assert.match(sending(p, gone)!, /would be removed/);
});
test('it uses one that is there, also by its name, and hears what is missing', () => {
  const p = room(), add = (Device?: string) => [{ do: 'addNode', id: 'near', use: WS_IN, set: { Name: 'distance', ...(Device !== undefined && { Device }) } }];
  assert.equal(prepare(p, add('board')).project.root.nodes.near!.set!.Device, 'board');
  assert.equal(prepare(p, add('Board')).project.root.nodes.near!.set!.Device, 'board');
  assert.match(search(p, 'WebSocketReceiver', 1), /Device is one of: "board" \(Board\)/);
  const none = empty(); assert.match(search(none, 'esp32 sensor', 5), /no WebSocket device yet.*tell the author/s);
  assert.equal(prepare(none, add()).project.root.nodes.near!.set!.Device, undefined);
  const told = [...overview(p, []), ...detail(p, 'room', null)].join('\n');
  assert.match(told, /board "Board": WebSocket/); assert.match(told, /desk "Desk": OSC, can be heard and can be sent to/);
  assert.doesNotMatch(told, /desk\.local|8090|9000|9001/);
  assert.doesNotMatch(overview(none, []).join('\n'), /device/);
});
test('a visit is tried with messages that are made up', async () => {
  const p = put(room(), [
    { do: 'addNode', graph: 'root', id: 'near', node: { use: WS_IN, at: [0, 0], set: { Device: 'board', Name: 'distance' } } },
    { do: 'addNode', graph: 'root', id: 'led', node: { use: WS_OUT, at: [300, 0], set: { Device: 'board', Name: 'led' } } },
    { do: 'connect', graph: 'root', from: ['near', 'Value'], to: ['led', 'Value'] }]);
  const go = (script: object[]) => simulate(p, script as never, { maxMs: 10_000, now: () => performance.now() });
  const text = await go([{ message: 'Board/distance', to: 12.5 }, { wait: 0.2 }, { look: true, values: ['root/near'] }, { message: 'board/distance', to: 40 }, { wait: 0.2 }]);
  assert.match(text, /the device board says "distance": 12\.5/); assert.match(text, /sent to devices: board "led" = 12\.5[\s\S]*sent to devices: board "led" = 40/);
  await assert.rejects(go([{ message: 'boat/distance', to: 1 }]), /Do you mean board/); await assert.rejects(go([{ message: 'board/distance', to: { a: 1 } }]), /"to" is a number/);
  await assert.rejects(simulate(empty(), [{ message: 'board/x' }], { maxMs: 1000, now: () => 0 }), /no device/);
});
test('a project that is brought in brings its devices without an address, and no port is opened', () => {
  const there = put(room(), [{ do: 'addNode', graph: 'root', id: 'near', node: { use: WS_IN, at: [0, 0], set: { Device: 'board', Name: 'distance' } } }]);
  const r = sceneEdits(empty(), { do: 'bringProject', project: new Other('Pond', there, {}, []) } as never, ((m: string) => { throw new Error(m); }) as never), made = put(empty(), r.edits as never);
  assert.deepEqual(Object.values(made.room.devices!), [{ kind: 'websocket', name: 'Board', way: 'out', url: '' }]); assert.match(r.said, /DEVICES WITHOUT AN ADDRESS: "Board"/);
  assert.equal(sending(empty(), made), null);
});
