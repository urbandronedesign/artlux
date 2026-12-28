// The devices of the room: in the file, in an edit, in the check, and what a copy takes along.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badDevice, isHere, libraryPins as pins, socketHost } from '@artlux/ix-contracts';
import type { Edit, GraphNode, Project, RoomDevice } from '@artlux/ix-contracts';
import { applyEdits, checkProject, copyNodes, openProject, pasteNodes, saveProject } from '../src/index.ts';

const empty = (): Project => ({ format: 1, name: 'Piece', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } });
const board: RoomDevice = { kind: 'websocket', name: 'Board', way: 'in', port: 8090 }, desk: RoomDevice = { kind: 'osc', name: 'Desk', host: 'desk.local', port: 53000, listen: 9000 }, far: RoomDevice = { kind: 'websocket', name: 'Far', way: 'out', url: 'ws://sensor.local:81/ws' };
const node = (use: string, set: GraphNode['set']): GraphNode => ({ use: `artlux/${use}@1`, at: [0, 0], ...(set && { set }) });
const yes = (p: Project, ...e: Edit[]): Project => { const r = applyEdits(p, e, pins); if (!r.ok) assert.fail(r.reason); return r.project; }, no = (p: Project, ...e: Edit[]): string => { const r = applyEdits(p, e, pins); assert.ok(!r.ok); return r.reason; };
const set = (id: string, device: RoomDevice): Edit => ({ do: 'setDevice', id, device }), add = (id: string, n: GraphNode): Edit => ({ do: 'addNode', graph: 'root', id, node: n });
const texts = (p: Project) => checkProject(p, pins).map(x => `${x.level}: ${x.text}`);

test('a project without devices has the same file as ever, also after the last one went; with them it comes back the same', () => {
  const old = saveProject(empty())['room.json'];
  assert.ok(!old!.includes('devices'));
  const p = yes(empty(), set('desk', desk), set('board', board), set('far', far)), files = saveProject(p), r = openProject(files);
  assert.ok(r.ok); assert.deepEqual(r.project.room.devices, p.room.devices); assert.deepEqual(saveProject(r.project), files);
  assert.equal(saveProject(yes(p, ...['desk', 'board', 'far'].map((id): Edit => ({ do: 'removeDevice', id }))))['room.json'], old);
});
test('a damaged file says where; a wrong port can be opened and repaired', () => {
  const file = (devices: unknown) => { const f = saveProject(empty()); return openProject({ ...f, 'room.json': JSON.stringify({ format: 1, outputs: {}, devices }) }); };
  for (const bad of [[], 'x', { a: null }, { a: { kind: 'serial', name: 'x' } }, { a: { kind: 'osc' } }, { a: { ...board, port: '80' } }, { a: { ...far, url: 7 } }, { 'a b': desk }, { a: { ...board, way: 'up' } }]) assert.ok(!file(bad).ok, JSON.stringify(bad));
  const r = file({ a: { ...board, port: 80 } }); assert.ok(r.ok); assert.match(texts(r.project).join(), /error: The device "Board": The port of this PC/);
});
test('an edit refuses what is no address, a second one of the name, and one that is used', () => {
  assert.match(no(empty(), set('a', { ...board, port: 99999 })), /port/); assert.match(no(empty(), set('a', { ...far, url: 'http://x' })), /ws:/); assert.match(no(empty(), set('a', { ...desk, host: 'a b' })), /no address/);
  assert.match(no(yes(empty(), set('a', board)), set('b', board)), /already named/); assert.match(no(yes(empty(), set('a', board)), set('a', desk)), /stays WebSocket/); assert.ok(no(empty(), set('a', { ...board, baud: 1 } as never)));
  const p = yes(empty(), set('a', board), add('in', node('websocket-receiver', { Device: 'a' })));
  assert.match(no(p, { do: 'removeDevice', id: 'a' }), /used by/); assert.match(no(p, add('b', node('osc-sender', { Device: 'ghost' }))), /no device "ghost".*Outputs/);
});
test('the check: no device, the other kind, no address yet, one port twice', () => {
  const p = yes(empty(), set('board', board), set('desk', { kind: 'osc', name: 'Desk' }), add('a', node('websocket-receiver', {})), add('b', node('osc-receiver', { Device: 'desk' })), add('c', node('osc-sender', { Device: 'desk' })), add('d', node('osc-sender', { Device: 'board' })), add('e', node('osc-sender', { Device: 'desk', Address: '/with space' })), set('two', { ...board, name: 'Two' }));
  const all = texts(p).join('\n');
  for (const want of [/"WebSocketReceiver" has no device chosen/, /hears nothing/, /sends nothing/, /needs an OSC device, but "Board" is a WebSocket/, /cannot be sent/, /wait on the same port 8090/]) assert.match(all, want);
  assert.deepEqual(texts(yes(empty(), set('board', board), add('a', node('websocket-receiver', { Device: 'board' })))).filter(t => /device|Device/.test(t)), []);
});
test('a copy into another project finds the device of the same name, or makes one that sends nowhere', () => {
  const p = yes(empty(), set('desk', desk), set('far', far), add('a', node('osc-sender', { Device: 'desk' })), add('b', node('websocket-sender', { Device: 'far' }))), clip = copyNodes(p, 'root', ['a', 'b'], 'here');
  const there = yes(empty(), set('d1', { ...desk, host: '127.0.0.1' })), r = pasteNodes(there, 'root', clip, [0, 0], pins, { from: 'other' }); assert.ok(Array.isArray(r));
  const q = yes(there, ...r), l = Object.values(q.root.nodes).map(n => n.set!.Device);
  assert.ok(l.includes('d1')); assert.deepEqual(Object.values(q.room.devices!).map(d => ('url' in d ? d.url : 'host' in d ? d.host : '')).sort(), ['', '127.0.0.1']);
});
test('addresses: what is one, and what is only this computer', () => {
  for (const [url, host] of [['ws://a.local:81', 'a.local'], ['wss://a.local/x?y=1', 'a.local'], ['ws://[::1]:81', '::1'], ['ws://127.0.0.1:1', '127.0.0.1'], ['ws://me:secret@a.local', null], ['http://a', null], ['ws://a:99999', null], ['ws://a b', null], ['ws://', null], ['ws://a#b', null]] as const) assert.equal(socketHost(url), host, url);
  assert.deepEqual(['localhost', '127.0.0.1', '::1', '127.evil.com', '127.0.0.1.evil.com', '0.0.0.0'].map(isHere), [true, true, true, false, false, false]);
  assert.equal(badDevice({ ...far, url: '' }), null);
});
test('OSC goes only to IPv4: another address is refused in words, and one in a file is said', () => {
  for (const host of ['::1', 'fe80::1', '2001:db8::7']) { assert.match(badDevice({ ...desk, host })!, /IPv6/); assert.match(no(empty(), set('a', { ...desk, host })), /IPv6/); }
  assert.equal(badDevice({ ...desk, host: '192.0.2.10' }), null); assert.equal(badDevice({ ...far, url: 'ws://[::1]:81' }), null, 'a WebSocket can');
});
