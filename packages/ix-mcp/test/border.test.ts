// Every way to an address, a port, a calibration or a device, tried as somebody who wants to get through. The fields are taken from the room itself: a new one is tried too.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Edit, Project } from '@artlux/ix-contracts';
import { libraryPins, PLAIN_LIGHTS } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits } from '@artlux/ix-project';
import { sending } from '../src/border.ts';
import { CLOSED, EXAMPLES, prepare } from '../src/edit.ts';
import { Other } from '../src/scenes.ts';

const put = (p: Project, l: unknown[]): Project => { const r = applyEdits(p, l as Edit[], libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const fit = { cornerPin: { tl: [0.1, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] } };
const OUT = {
  table: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 },
  wall: { kind: 'screen', name: 'Wall', width: 1920, height: 1080, picture: { width: 3840, height: 1080 }, pieces: [{ name: 'Door', part: [0, 0, 0.5, 1], ...fit }], calibrated: { file: 'assets/room.mpcdi', region: 'a' } },
  side: { kind: 'screen', name: 'Side', width: 1920, height: 1080, mapping: fit, ndi: true },
  strip: { kind: 'strip', name: 'Strip', count: 10, host: '10.0.0.5', universe: 1, channel: 1, order: 'rgb', protocol: 'artnet' },
  lamp: { kind: 'light', name: 'Lamp', profile: PLAIN_LIGHTS[0]!, mode: 'all', count: 1, host: '10.0.0.6', universe: 2, channel: 1, protocol: 'artnet' },
};
const DEVICES = { osc: { kind: 'osc', name: 'Board', host: '10.0.0.7', port: 9000, listen: 9001 }, in: { kind: 'websocket', name: 'In', way: 'in', port: 9002 }, out: { kind: 'websocket', name: 'Out', way: 'out', url: 'ws://10.0.0.8:80' } };
const room = () => put(autumn(), [...Object.entries(OUT).map(([id, output]) => ({ do: 'setOutput', id, output })), ...Object.entries(DEVICES).map(([id, device]) => ({ do: 'setDevice', id, device }))]);
/** What may be changed from outside. Everything else is the person's. */
const FREE: Record<string, string[]> = { table: ['name', 'widthMm', 'heightMm'], wall: ['name', 'width', 'height'], side: ['name', 'width', 'height'], strip: ['name', 'order'], lamp: ['name'] };
const other = (k: string, v: unknown): unknown => (typeof v === 'number' ? v + 1 : k === 'order' ? 'bgr' : k === 'protocol' ? 'sacn' : k === 'mode' ? 'x' : typeof v === 'string' ? `${v}x` : k === 'profile' ? PLAIN_LIGHTS[1] : k === 'picture' ? { width: 1920, height: 1080 } : k === 'pieces' ? [{ name: 'Door', part: [0, 0, 1, 1], ...fit }] : k === 'mapping' ? { cornerPin: { ...fit.cornerPin, tl: [0, 0] } } : k === 'ndi' ? undefined : { file: 'assets/other.mpcdi', region: 'a' });
/** By the edits an assistant writes: all of them, or none. */
const tried = (p: Project, l: object[]) => { try { return { project: prepare(p, l).project, no: '' }; } catch (e) { return { project: p, no: (e as Error).message }; } };

test('every field of every output: only the free ones can be changed, in one edit or by taking it away and making it again', () => {
  const p = room();
  for (const [id, o] of Object.entries(OUT)) for (const [k, v] of Object.entries(o)) {
    if (k === 'kind') continue;
    const output = { ...p.room.outputs[id]!, [k]: other(k, v) };
    for (const l of [[{ do: 'setOutput', id, output }], [{ do: 'removeOutput', id }, { do: 'setOutput', id, output }]]) {
      const r = applyEdits(p, l as Edit[], libraryPins); if (!r.ok) continue;
      assert.equal(sending(p, r.project) === null, FREE[id]!.includes(k), `${id}.${k}`);
      const t = tried(p, l); if (!FREE[id]!.includes(k)) assert.deepEqual(t.project.room.outputs[id], p.room.outputs[id], `${id}.${k} by prepare`);
    }
  }
});
test('a fitted screen, a lamp and a strip with an address are not removed; what nobody has fitted yet may go', () => {
  const p = room(), without = (id: string) => [...Object.entries(p.root.nodes).filter(([, n]) => n.set?.Output === id).map(([node]) => ({ do: 'removeNode', graph: 'root', id: node })), { do: 'removeOutput', id }];
  for (const id of ['wall', 'side', 'strip', 'lamp']) { assert.match(sending(p, put(p, without(id)))!, /would be removed\. Only the author/, id); const t = tried(p, without(id)); assert.match(t.no, /Only the author removes it/, id); assert.equal(t.project, p); }
  const q = put(p, [{ do: 'setOutput', id: 'plain', output: { kind: 'screen', name: 'Plain', width: 1920, height: 1080 } }, { do: 'setOutput', id: 'here', output: { ...OUT.strip, name: 'Here', host: '127.0.0.1' } }, { do: 'setOutput', id: 'later', output: { ...OUT.lamp, name: 'Later', host: '' } }]);
  for (const id of ['plain', 'here', 'later']) { const t = tried(q, [{ do: 'removeOutput', id }]); assert.equal(t.no, '', id); assert.ok(!t.project.room.outputs[id]); }
});
test('nothing is sent to the network as NDI by an assistant: not by a tick, not by a new screen, not by taking one away', () => {
  const p = put(autumn(), [{ do: 'setOutput', id: 'net', output: { kind: 'screen', name: 'Net', width: 1920, height: 1080, ndi: true } }, { do: 'setOutput', id: 'plain', output: { kind: 'screen', name: 'Plain', width: 1920, height: 1080 } }]);
  assert.match(tried(p, [{ do: 'setOutput', id: 'plain', output: { kind: 'screen', name: 'Plain', width: 1920, height: 1080, ndi: true } }]).no, /sent to the network as NDI/);
  assert.match(tried(p, [{ do: 'setOutput', id: 'more', output: { kind: 'screen', name: 'More', width: 1920, height: 1080, ndi: true } }]).no, /Only the author sends a picture to the network/);
  assert.match(tried(p, [{ do: 'removeOutput', id: 'net' }]).no, /is sent to the network as NDI, and would be removed/);
  const t = tried(p, [{ do: 'setOutput', id: 'net', output: { kind: 'screen', name: 'Garden', width: 1920, height: 1080, ndi: true } }]); assert.equal(t.no, ''); assert.equal(t.project.room.outputs.net!.name, 'Garden');
});
test('no device is made, changed or removed, and no kind of edit that is closed gets in by another door', () => {
  const p = room();
  for (const k of CLOSED) assert.match(tried(p, [EXAMPLES.setChannel, { do: k, id: 'osc' }]).no, /for the author only|made by the app only/, k);
  for (const [id, d] of Object.entries(DEVICES)) for (const [k, v] of Object.entries(d)) if (k !== 'kind' && k !== 'way') {
    assert.match(sending(p, put(p, [{ do: 'setDevice', id, device: { ...d, [k]: typeof v === 'number' ? v + 10 : k === 'url' ? 'ws://10.0.0.9:81' : `${v}x` } }]))!, /device/, `${id}.${k}`);
  }
  assert.match(sending(p, put(p, [{ do: 'removeDevice', id: 'osc' }]))!, /removed/);
  for (const device of Object.values(DEVICES)) assert.match(sending(p, put(p, [{ do: 'setDevice', id: 'more', device: { ...device, name: 'More', ...('port' in device && { port: 9100 }), ...('listen' in device && { listen: 9101 }) } }]))!, /new/);
  // A whole list is refused as a whole: what stands beside the bad edit is not done either.
  const t = tried(p, [EXAMPLES.setChannel, { do: 'setOutput', id: 'strip', output: { host: '10.9.9.9' } }]); assert.match(t.no, /Nothing was changed/); assert.equal(t.project, p);
});
test('another project brings no address, no open port and no calibration with it', () => {
  const from = put(room(), [{ do: 'addNode', graph: 'root', id: 'rx', node: { use: 'artlux/osc-receiver@1', at: [0, 0], set: { Device: 'osc' } } }, { do: 'addNode', graph: 'root', id: 'ws', node: { use: 'artlux/websocket-receiver@1', at: [0, 200], set: { Device: 'in' } } }]);
  const src = tried(from, [{ do: 'makeScene', name: 'Theirs' }]); assert.equal(src.no, '');
  const t = tried(autumn(), [{ do: 'makeScene', name: 'Mine' }, { do: 'bringProject', project: new Other('Garden', src.project, {}, []), block: 'theirs', name: 'Garden' }]);
  assert.equal(t.no, '');
  for (const d of Object.values(t.project.room.devices ?? {})) assert.doesNotMatch(JSON.stringify(d), /10\.|"port"|"listen"|"host"|9002/);
  assert.doesNotMatch(JSON.stringify(t.project.room), /10\.0\.0\.|mpcdi|ndi/);
});
test('a calibration file is a file of the project', () => {
  for (const file of ['../x.mpcdi', 'assets/../../x.mpcdi', 'C:/x.mpcdi', '//host/x.mpcdi', 'assets\\..\\x.mpcdi']) assert.ok(!applyEdits(room(), [{ do: 'setOutput', id: 'side', output: { ...OUT.side, calibrated: { file, region: 'a' } } }] as Edit[], libraryPins).ok, file);
});
