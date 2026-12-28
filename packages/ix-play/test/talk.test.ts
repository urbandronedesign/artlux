// A room without its devices: what is sent to one comes back from it, once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Project, Said } from '@artlux/ix-contracts';
import { echo } from '../src/index.ts';

const devices: Project['room']['devices'] = { board: { kind: 'websocket', name: 'Board', way: 'in', port: 8090 }, desk: { kind: 'osc', name: 'Desk' } };
test('what is said comes back in the next image, is forgotten as a message, and stays as the last value', () => {
  assert.equal(echo(undefined, undefined, [{ device: 'board', name: 'a', value: 1 }]), undefined);
  const a = echo(devices, undefined)!; assert.deepEqual(a.board, { kind: 'websocket', there: true, open: true, links: 1 }); assert.equal(echo(devices, a), a, 'nothing new is the same object');
  const said: Said[] = [{ device: 'board', name: 'led', value: true }, { device: 'board', name: 'led', value: false }, { device: 'board', name: '', value: 3 }, { device: 'desk', name: '/a', value: [true, 'x'] }, { device: 'gone', name: 'x', value: 1 }];
  const b = echo(devices, a, said)!; assert.deepEqual(b.board!.heard, [{ name: 'led', value: true }, { name: 'led', value: false }, { name: 'value', value: 3 }]); assert.deepEqual(b.board!.now, { led: false, value: 3 });
  assert.deepEqual(b.desk!.now, { '/a': [1, 'x'] }, 'OSC says a switch as 1 or 0'); assert.ok(!('gone' in b));
  const c = echo(devices, b)!; assert.equal(c.board!.heard, undefined); assert.deepEqual(c.board!.now, { led: false, value: 3 }); assert.equal(echo(devices, c), c);
  assert.deepEqual(Object.keys(echo({ desk: devices.desk! }, c)!), ['desk'], 'a device that was removed is gone');
});
