// A light in the outputs of this PC: with a false engine, and then on the real wire of 127.0.0.1 as the browser output sends it. No lamp, no serial port, no window.
import '../../packages/ix-browser/test/hook.ts';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PLAIN_LIGHTS } from '../../packages/ix-contracts/src/index.ts';
import type { LightOut, Output, Project, RoomFrame } from '../../packages/ix-contracts/src/index.ts';
import { frameToEngine, startMemory, startRoomEngine, toEngine } from '../../packages/ix-engine/src/index.ts';
import { stage } from '../../packages/ix-engine/test/help.ts';
import { openState } from '../../src/interactive/main/keep.ts';
import { createLamps as library, isPort, portsIn, portsOf } from '../../src/interactive/main/lights.ts';
import { createOutputs } from '../../src/interactive/main/outputs.ts';
import type { OutputAct, OutputsNow } from '../../src/interactive/preload/bridge.ts';

const { createLamps } = await import('../../packages/ix-browser/src/lamps.ts');
const profile = PLAIN_LIGHTS.find(l => l.id === 'plain/dimmer-rgb')!, pars = (more: Partial<LightOut> = {}): LightOut => ({ kind: 'light', name: 'Pars', profile, mode: 'all', count: 2, host: '127.0.0.9', universe: 0, channel: 1, protocol: 'artnet', ...more });
const strip: Output = { kind: 'strip', name: 'Strip', count: 2, host: '127.0.0.9', universe: 0, channel: 9, order: 'rgb', protocol: 'artnet' }, room = (outputs: Record<string, Output>): Project['room'] => ({ format: 1, outputs });
const ON = [255, 200, 0, 0, 128, 0, 0, 255];

function bench(outputs: Record<string, Output>, ports: Record<string, string> = {}) {
  const s = stage(), now: { is: OutputsNow } = { is: null! }; let t = 0, bytes: number[] = ON;
  const o = createOutputs({ monitors: () => [{ id: 'a', name: 'Desk', bounds: { x: 0, y: 0, width: 1000, height: 800 }, work: { x: 0, y: 0, width: 1000, height: 800 }, main: true, app: true }], nowhere: 'none', kept: () => undefined, keep: () => {}, tell: v => { now.is = structuredClone(v); }, now: s.clock.now,
    ports: { of: () => ports, set: (box, port) => { if (port === null) delete ports[box]; else ports[box] = port; } }, engine: e => startRoomEngine({ ...e, ...s.options, on: e.on }) });
  o.opened(1, 'p', false); o.room(1, room(outputs));
  const play = (ms = 60) => { for (const end = t + ms; t < end; t += 20) { s.clock.go(20); const f = s.made.at(-1); if (f && !f.dead && !f.of('ping').length && !f.of('doc').length) f.hello(); o.frame(1, { t, screens: {}, strips: { pars: bytes, strip: [1, 2, 3, 4, 5, 6] }, problems: [] } as RoomFrame); } };
  return { ...s, o, now, ports, play, give: (b: number[]) => { bytes = b; }, act: (a: OutputAct) => { o.act(1, a); play(); }, room: (r: Record<string, Output>) => { o.room(1, room(r)); play(); }, sent: (id = 'pars:0') => s.made.at(-1)?.of('tick').at(-1)?.lights[id] as number[], doc: () => s.made.at(-1)?.of('doc').at(-1)?.doc };
}

test('nothing before the switch; Blackout and a fade take the light and leave the rest; a test lights one lamp', () => {
  const b = bench({ pars: pars(), strip }); b.play(); assert.equal(b.made.length, 0, 'no engine and no address before "Send to the room"');
  b.act({ do: 'light', output: 'pars', rgb: [1, 1, 1], at: 0 }); assert.equal(b.made.length, 0, 'also not for a test');
  b.act({ do: 'live', on: true }); assert.deepEqual(b.sent(), ON); assert.deepEqual(b.now.is.states.pars, { state: 'sending' });
  b.act({ do: 'dark', on: true }); assert.deepEqual([b.sent()[0], b.sent()[4]], [0, 0]); b.act({ do: 'dark', on: false }); assert.deepEqual(b.sent(), ON);
  void b.o.fade(0.5, 0); b.play(); assert.deepEqual([b.sent()[0], b.sent()[1], b.sent()[4]], [128, 200, 64], 'half of it by the dimmer, the colour stays'); void b.o.fade(1, 0); b.play();
  b.act({ do: 'light', output: 'pars', rgb: [0, 0, 1], at: 1 }); assert.deepEqual(b.sent().slice(4), [255, 0, 0, 255]); assert.equal(b.sent()[0], 0); assert.deepEqual(b.sent('strip:0'), [1, 2, 3, 4, 5, 6]);
  b.act({ do: 'light', output: 'pars', rgb: null }); assert.deepEqual(b.sent(), ON);
  b.give([9, 9, 9]); b.play(); assert.deepEqual(b.sent(), [0, 0, 0, 0, 0, 0, 0, 0], 'bytes for another mode are never sent'); b.give(ON);
  b.room({ strip }); assert.deepEqual(b.sent().filter((_, i) => i % 4 === 0), [0, 0], 'removed: dark');
  b.act({ do: 'live', on: false });
});
test('a head never swings because its light is taken away: removed, sent elsewhere, or no longer sent', () => {
  const head: LightOut = { ...pars({ count: 1 }), profile: { id: 'x/head', manufacturer: 'X', model: 'Head', channels: ['pan', 'tilt', 'dimmer'].map(role => ({ key: role, label: role, role, resolution: 1, default: 0 })), modes: [{ key: 'all', name: '3ch', footprint: 3, slots: ['pan', 'tilt', 'dimmer'].map(channelKey => ({ channelKey, byte: 0 })) }] } };
  const go = () => { const b = bench({ pars: head, strip }); b.give([90, 160, 255]); b.act({ do: 'live', on: true }); assert.deepEqual(b.sent(), [90, 160, 255]); return b; };
  const a = go(); a.room({ strip }); assert.deepEqual(a.sent(), [90, 160, 0], 'removed');
  const c = go(); c.room({ pars: { ...head, host: '127.0.0.8' }, strip }); const tick = c.made.at(-1)!.of('tick').at(-1)!.lights as Record<string, number[]>, old = Object.keys(tick).find(k => k.includes('~'))!; assert.deepEqual([tick['pars:0'], tick[old]], [[90, 160, 255], [90, 160, 0]], 'the old address goes dark, and stands');
  for (const x of [a, c]) x.act({ do: 'live', on: false });
});
test('a box on USB: only its name is in the project, the port comes from this PC, and a wrong one is not taken', () => {
  const b = bench({ pars: pars({ protocol: 'enttec', host: 'USB' }) }); b.act({ do: 'live', on: true });
  assert.equal(b.now.is.states.pars!.state, 'problem'); assert.match(b.now.is.states.pars!.text!, /USB box "USB"/); assert.deepEqual(b.doc()?.controllers ?? [], []);
  for (const port of ['../x', 'COM', '10.0.0.1', 'C:\\x', '']) b.act({ do: 'port', box: 'USB', port }); assert.deepEqual(b.ports, {});
  b.act({ do: 'port', box: 'USB', port: 'COM250' }); assert.deepEqual(b.ports, { USB: 'COM250' }); assert.deepEqual(b.now.is.ports, { USB: 'COM250' }); assert.equal(b.doc().controllers[0].port, 'COM250'); assert.deepEqual(b.sent(), ON); assert.deepEqual(b.now.is.states.pars, { state: 'sending' });
  b.act({ do: 'port', box: 'USB', port: null }); assert.equal(b.now.is.states.pars!.state, 'problem');
});
test('the port is kept on this PC, and nothing that is no port', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ix-lights-'));
  try { const k = await openState(dir); k.box('USB', 'COM7'); k.box('Left', '/dev/ttyUSB0'); k.box('Left', null); await k.flush(); assert.deepEqual((await openState(dir)).state.boxes, { USB: 'COM7' });
    writeFileSync(join(dir, 'state.json'), JSON.stringify({ boxes: { a: 'COM3', b: 7, c: '\\\\server\\x', d: 'rm -rf' } })); assert.deepEqual((await openState(dir)).state.boxes, { a: 'COM3' }); } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('the names of serial ports are read, never opened', () => {
  assert.deepEqual(portsIn('\r\nHKEY_LOCAL_MACHINE\\HARDWARE\\DEVICEMAP\\SERIALCOMM\r\n    \\Device\\VCP0    REG_SZ    COM12\r\n    \\Device\\Serial0    REG_SZ    COM3\r\n\r\n'), ['COM3', 'COM12']); assert.deepEqual(portsIn(''), []);
  const dev = ['cu.usbserial-AB', 'tty.usbserial-AB', 'cu.Bluetooth-Incoming-Port', 'ttyUSB0', 'ttyACM1', 'ttyS0', 'null']; assert.deepEqual(portsOf(dev, 'darwin'), ['/dev/cu.usbserial-AB']); assert.deepEqual(portsOf(dev, 'linux'), ['/dev/ttyACM1', '/dev/ttyUSB0']);
  for (const p of ['COM3', '/dev/cu.usbserial-AB', '/dev/ttyUSB0']) assert.ok(isPort(p)); for (const p of ['/dev/../etc/passwd', '/etc/x', 'COM', null, 3]) assert.ok(!isPort(p));
});
test('the library is read one maker at a time, and an id cannot leave its folder', async () => {
  const l = library(fileURLToPath(new URL('../../resources/fixture-library', import.meta.url))), rows = await l.list(); assert.ok(rows.length > 500);
  assert.equal((await l.get(rows[0]!.id))!.id, rows[0]!.id); for (const id of ['../package', '../../package/x', 'no-such/one', '', null, 'index/x', 'C:/x']) assert.equal(await l.get(id), null);
  const none = library('no such folder'); assert.deepEqual(await none.list(), []); assert.equal(await none.get('adb/europe-105'), null);
});

// ── the wire ────────────────────────────────────────────────────────
interface Packet { is: 'artnet' | 'sacn'; universe: number; data: number[] }
const read = (b: Buffer): Packet | null => (b.toString('latin1', 0, 7) === 'Art-Net' && b.readUInt16LE(8) === 0x5000 ? { is: 'artnet', universe: b.readUInt16LE(14), data: [...b.subarray(18)] } : b.toString('latin1', 4, 13) === 'ASC-E1.17' ? { is: 'sacn', universe: b.readUInt16BE(113), data: [...b.subarray(126)] } : null);
/** sACN has one port, for everybody: another program that listens there keeps it, and this part is left out. */
const receiver = async (at = 0): Promise<{ port: number; got: Packet[]; close: () => void } | null> => { for (;;) { const s = dgram.createSocket('udp4'), got: Packet[] = []; s.on('message', m => { const p = read(m); if (p) got.push(p); }); if (!await new Promise<boolean>(r => { s.once('error', () => r(false)); s.bind({ port: at, address: '127.0.0.1', exclusive: true }, () => r(true)); })) return null; const { port } = s.address(); if (at || ![6454, 5568, 5199, 5217, 41870].includes(port)) return { port, got, close: () => s.close() }; s.close(); } };
interface Addon { configure(broadcast: boolean, fps: number, keepAlive: boolean, sync: boolean): void; pushFrame(f: Buffer): void }
const addon = [process.env.ARTLUX_IX_ADDONS, fileURLToPath(new URL('../../native/output-engine', import.meta.url))].flatMap(d => (d ? [join(d, 'output-engine.node')] : [])).find(existsSync);
test('on 127.0.0.1, as Mac and Linux send it: a strip and two rows of lamps on one universe are ONE packet, in Art-Net and in sACN', { skip: addon ? false : 'output-engine.node is not built here (ARTLUX_IX_ADDONS)' }, async t => {
  const native = createRequire(import.meta.url)(addon!) as Addon; native.configure(false, 44, false, false);
  for (const protocol of ['artnet', 'sacn'] as const) {
    const r = await receiver(protocol === 'sacn' ? 5568 : 0); if (!r) { t.diagnostic(`${protocol}: its port is taken`); continue; }
    // Far from what a room uses.
    const first = protocol === 'sacn' ? 63990 : 700, host = '127.0.0.1', all: Record<string, Output> = { pars: pars({ host, protocol, universe: first }), more: pars({ name: 'More', host, protocol, universe: first, channel: 509, count: 2 }), strip: { ...strip, host, protocol, universe: first } as Output };
    const p = { format: 1, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: room(all) } as Project, o = { media: () => 'none', artnetPort: r.port }, f: RoomFrame = { t: 0, screens: {}, strips: { pars: ON, more: [1, 2, 3, 4, 5, 6, 7, 8], strip: [11, 12, 13, 14, 15, 16] }, problems: [] };
    const m = frameToEngine(toEngine(p, o), startMemory(), f, 0, o); let pushed = 0; const lamps = createLamps({ push: b => { pushed++; native.pushFrame(Buffer.from(b)); }, now: () => 0, after: () => () => {} });
    lamps.doc((m.doc as unknown as { doc: Record<string, unknown> }).doc); lamps.tick(null, (m.tick as unknown as { lights: Record<string, number[]> }).lights, {});
    for (let i = 0; i < 100 && new Set(r.got.map(g => g.universe)).size < 2; i++) await new Promise(ok => setTimeout(ok, 20)); await new Promise(ok => setTimeout(ok, 100));
    r.close(); assert.equal(pushed, 1); assert.deepEqual(r.got.map(g => [g.is, g.universe]).sort(), [[protocol, first], [protocol, first + 1]], 'each universe once');
    assert.deepEqual(r.got.find(g => g.universe === first)!.data.slice(0, 14), [...ON, 11, 12, 13, 14, 15, 16]); assert.deepEqual(r.got.find(g => g.universe === first)!.data.slice(508, 512), [1, 2, 3, 4]); assert.deepEqual(r.got.find(g => g.universe === first + 1)!.data.slice(0, 4), [5, 6, 7, 8]);
  }
});
