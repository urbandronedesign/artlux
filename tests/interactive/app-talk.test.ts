// The devices of the room over real sockets, only on 127.0.0.1 and only on free ports. The boards are made up here.
import '../../packages/ix-map/test/hook.ts';
import { after, test } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { createSocket } from 'node:dgram';
import type { Socket } from 'node:dgram';
import { connect, createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { createServer as createHttp } from 'node:http';
import type { IncomingMessage } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { Edit, Project, RoomDevice, TalkValue } from '@artlux/ix-contracts';
import { libraryPins } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { openDropped, openRecovery, openState, find } from '../../src/interactive/main/keep.ts';
import { createProjects } from '../../src/interactive/main/projects.ts';
import { createTalk, fromPage, MOST, needOf, readMessage, readOsc, writeMessage, writeOsc } from '../../src/interactive/main/talk.ts';
import type { TalkBatch } from '../../src/interactive/preload/talk.ts';

/** Stands for the network, and is still only this computer. */
const WIDE = '127.0.0.2';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)), ends: (() => unknown)[] = [];
after(async () => { for (const f of ends.reverse()) await f(); });
const until = async (what: string, f: () => unknown, ms = 30_000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) assert.fail(`never: ${what}`); await sleep(5); } };
const freeTcp = () => new Promise<number>(r => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => r(port)); }); });
const udp = () => new Promise<Socket>(r => { const s = createSocket('udp4'); s.bind(0, '127.0.0.1', () => r(s)); ends.push(() => { try { s.close(); } catch { /* It is closed. */ } }); });
const freeUdp = async () => { const s = await udp(), { port } = s.address(); await new Promise<void>(r => s.close(() => r())); return port; };
function talk(devices: Record<string, RoomDevice>, more: { live?: boolean; path?: string | null; deaf?: boolean } = {}) {
  const is = { live: more.live ?? true, kept: null as unknown }, batches: TalkBatch[] = [], heard: Record<string, { name: string; value: TalkValue }[]> = {}, now: Record<string, Record<string, TalkValue>> = {}, logs: string[] = [], open: Record<string, boolean> = {};
  const t = createTalk({ live: () => is.live, allowed: () => is.kept, allow: (_p, k) => { is.kept = k; }, mine: () => ['10.0.0.9'], wide: WIDE, log: x => logs.push(x), tell: () => {}, ms: { again: 60, beat: 60 },
    give: b => { batches.push(b); for (const [id, d] of Object.entries(b.devices)) { (heard[id] ??= []).push(...d.heard ?? []); now[id] = { ...(d.fresh ? {} : now[id]), ...d.now }; open[id] = d.open; } if (!more.deaf) setTimeout(() => t.hear({ is: 'got', turn: b.turn }), 1); } });
  ends.push(() => t.stop()); t.opened(1, more.path === undefined ? 'C:/piece' : more.path, false); t.room(1, { format: 1, outputs: {}, devices }); t.hear({ is: 'ready', session: 1 });
  return { t, is, batches, heard, now, logs, open, room: (d: Record<string, RoomDevice>) => t.room(1, { format: 1, outputs: {}, devices: d }), say: (device: string, name: string, value: TalkValue) => t.hear({ is: 'said', session: 1, said: [{ device, name, value }] }) };
}
const board = (port: number, headers: Record<string, string> = {}, host = '127.0.0.1') => { const got: string[] = [], ws = new (WebSocket as unknown as new (u: string, o: object) => WebSocket)(`ws://${host}:${port}`, { headers }); let is = 'opens'; ws.on('open', () => { is = 'open'; }); ws.on('message', (d: Buffer) => got.push(d.toString())); ws.on('error', () => { is = 'refused'; }); ws.on('close', () => { if (is === 'open') is = 'closed'; }); ends.push(() => ws.terminate()); return { ws, got, get is() { return is; } }; };
const wsIn = (port: number, name = 'Board'): RoomDevice => ({ kind: 'websocket', name, way: 'in', port });

test('one message, read: names, a plain value, and what is none', () => {
  assert.deepEqual(readMessage('{"distance": 12.3, "button": true, "w":"a", "l":[1,"b",{}], "n":null, "o":{"x":1}}'), [{ name: 'distance', value: 12.3 }, { name: 'button', value: true }, { name: 'w', value: 'a' }, { name: 'l', value: [1, 'b'] }, { name: 'n', value: [] }]);
  assert.deepEqual([readMessage('12.5'), readMessage('hello you'), readMessage('"x"'), readMessage('[1,2]'), readMessage('')], [12.5, 'hello you', 'x', [1, 2], ''].map(value => [{ name: 'value', value }]));
  for (const bad of ['{"distance": 12', '[1,', '\u0000\u0001', '1e999', '"half']) assert.equal(readMessage(bad), null, bad);
  assert.deepEqual(readMessage('{"__proto__": 1, "constructor": 2}'), [{ name: 'constructor', value: 2 }]); assert.equal(({} as { polluted?: 1 }).polluted, undefined);
  assert.equal(readMessage(JSON.stringify(Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`k${i}`, i]))))!.length, MOST.fields); assert.equal((readMessage(JSON.stringify('x'.repeat(50_000)))![0]!.value as string).length, 10_000);
  assert.deepEqual([writeMessage({ name: 'led', value: true }), writeMessage({ name: '', value: 3 }), writeMessage({ name: '__proto__', value: 1 })], ['{"led":true}', '3', '{"__proto__":1}']);
  assert.equal(writeOsc({ name: '/a', value: 1 }).toString('hex'), '2f6100002c6600003f800000'); assert.equal(writeOsc({ name: '/a', value: [true, 'b'] }).toString('hex'), '2f6100002c697300' + '00000001' + '62000000'); assert.deepEqual(readOsc(writeOsc({ name: '/a', value: [0.5, 'b'] })), [{ name: '/a', value: [0.5, 'b'] }]);
});
test('who may connect: a board, and never a page', () => {
  const h = (x: IncomingMessage['headers']) => fromPage(x);
  assert.deepEqual([h({}), h({ origin: 'file://', 'user-agent': 'arduino-WebSocket-Client' })], [false, false]);
  assert.deepEqual([h({ origin: 'https://a.example' }), h({ origin: 'null' }), h({ origin: 'http://127.0.0.1:80' }), h({ origin: 'file://', 'user-agent': 'Mozilla/5.0' }), h({ 'sec-fetch-mode': 'websocket' }), h({ origin: '' })], [true, true, true, true, true, true]);
  assert.deepEqual([needOf(wsIn(8090)), needOf({ kind: 'websocket', name: 'a', way: 'out', url: 'ws://127.0.0.1:81' }), needOf({ kind: 'websocket', name: 'a', way: 'out', url: 'ws://a.local:81' }), needOf({ kind: 'osc', name: 'a', host: 'x' })], ['websocket in 8090', null, 'websocket out ws://a.local:81', null]);
});
test('a board connects to us: both ways, and the value of now for the next one', async () => {
  const port = await freeTcp(), r = talk({ b: wsIn(port) }); await sleep(30);
  const a = board(port, { Origin: 'file://', 'User-Agent': 'arduino-WebSocket-Client' }); await until('it is open', () => r.open.b && a.is === 'open');
  a.ws.send('{"distance": 1}'); a.ws.send('{"distance": 2, "button": true}'); await until('heard', () => r.heard.b!.length === 3);
  assert.deepEqual(r.now.b, { distance: 2, button: true }); r.say('b', 'led', true); await until('said', () => a.got.length); assert.deepEqual(a.got, ['{"led":true}']);
  const links = r.batches.at(-1)!.devices.b?.links; const c = board(port); await until('the second', () => c.is === 'open' && r.t.now().b!.links === 2); await sleep(20); assert.ok((r.batches.at(-1)!.devices.b!.links) > (links ?? 0), 'a sender hears of it');
  const n = r.t.now().b!; assert.equal(n.is, 'there'); assert.equal(n.heard!.text, 'distance 2, button true'); assert.deepEqual(n.at, [`ws://127.0.0.1:${port}`]); assert.equal(n.allowed, false);
  a.ws.close(); c.ws.close(); await until('nobody', () => r.t.now().b!.is === 'waits');
});
test('a page of a browser is refused, and so is one board too many', async () => {
  const port = await freeTcp(), r = talk({ b: wsIn(port) }); await sleep(30);
  const page = board(port, { Origin: 'https://evil.example' }); await until('refused', () => page.is === 'refused');
  const all = Array.from({ length: MOST.links }, () => board(port)); await until('all', () => all.every(b => b.is === 'open')); const more = board(port); await until('refused', () => more.is === 'refused');
  assert.match(r.logs.join(), /browser.*refused/); assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 426);
});
test('we connect to a board, that is not there, comes, goes and comes back', async () => {
  const port = await freeTcp(), r = talk({ b: { kind: 'websocket', name: 'Far', way: 'out', url: `ws://127.0.0.1:${port}/` } });
  await until('says why', () => r.t.now().b!.is === 'wrong'); assert.match(r.t.now().b!.why!, /nothing listens/);
  const make = () => { const got: string[] = [], h = createHttp(), s = new WebSocketServer({ noServer: true }), l = new Set<WebSocket>(); h.on('upgrade', (q, so, he) => s.handleUpgrade(q, so, he, ws => { l.add(ws); ws.on('message', (d: Buffer) => got.push(d.toString())); ws.send('{"n":1}'); })); h.listen(port, '127.0.0.1'); const stop = () => new Promise<void>(k => { for (const x of l) x.terminate(); h.close(() => k()); h.closeAllConnections(); }); ends.push(stop); return { got, stop }; };
  const one = make(); await until('there', () => r.open.b && r.heard.b!.length === 1); r.say('b', 'led', 1); await until('said', () => one.got.length);
  await one.stop(); await until('gone', () => r.open.b === false); const two = make(); await until('back', () => r.open.b && r.heard.b!.length === 2); r.say('b', 'led', 2); await until('said', () => two.got.length); assert.deepEqual(two.got, ['{"led":2}']);
});
test('a board that is pulled out without a word is gone after a while', async () => {
  const port = await freeTcp(), r = talk({ b: wsIn(port) }); await sleep(30);
  const s = connect(port, '127.0.0.1'); s.on('error', () => {}); ends.push(() => s.destroy());
  s.write('GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n'); await until('there', () => r.t.now().b!.links === 1);
  await until('gone', () => r.t.now().b!.links === 0);
});
test('OSC both ways, several devices on one port, and a port that is taken until it is free', async () => {
  const listen = await freeUdp(), far = await udp(), got: Buffer[] = []; far.on('message', b => got.push(b));
  const taken = createSocket('udp4'); await new Promise<void>(k => taken.bind({ port: listen, address: '127.0.0.1', exclusive: true }, () => k()));
  const r = talk({ d: { kind: 'osc', name: 'Desk', host: '127.0.0.1', port: far.address().port, listen }, e: { kind: 'osc', name: 'Other', host: '10.1.2.3', port: 9, listen } });
  await until('taken', () => r.t.now().d!.is === 'wrong'); assert.match(r.t.now().d!.why!, /taken by another program/); await until('told', () => r.batches.some(b => /"Desk": port \d+ is taken/.test(b.devices.d?.wrong ?? '')));
  await new Promise<void>(k => taken.close(() => k())); await until('free', () => r.t.now().d!.is === 'waits');
  far.send(writeOsc({ name: '/sensor/distance', value: 7 }), listen, '127.0.0.1'); await until('heard', () => r.heard.d?.length); assert.deepEqual(r.heard.d, [{ name: '/sensor/distance', value: 7 }]); assert.equal(r.heard.e?.length ?? 0, 0, 'it hears only its own address');
  r.say('d', 'cue/1', [1, 'go']); await until('sent', () => got.length); assert.deepEqual(readOsc(got[0]!), [{ name: '/cue/1', value: [1, 'go'] }]);
});
test('the room is off: nothing goes out, by nobody; it still hears', async () => {
  const far = await udp(), port = await freeTcp(); let n = 0; far.on('message', () => n++);
  const r = talk({ d: { kind: 'osc', name: 'Desk', host: '127.0.0.1', port: far.address().port }, b: wsIn(port) }, { live: false }); await sleep(30); const a = board(port); await until('there', () => a.is === 'open' && r.t.now().b!.links === 1);
  r.say('d', '/a', 1); r.say('b', 'a', 1); r.t.act(1, { do: 'try', device: 'd', name: '/a', value: 1 }); a.ws.send('5'); await until('heard', () => r.heard.b!.length); await sleep(50); assert.equal(n, 0); assert.deepEqual(a.got, []); assert.equal(r.open.b, false);
  r.is.live = true; r.t.changed(); await until('open', () => r.open.b && r.open.d); r.t.act(1, { do: 'try', device: 'd', name: '/a', value: 1 }); await until('sent', () => n === 1);
  r.t.hear({ is: 'said', session: 2, said: [{ device: 'd', name: '/a', value: 1 }] }); await sleep(30); assert.equal(n, 1, 'a visit that has not the room');
});
test('only this computer until the person here says so; another port is another question', { skip: process.platform === 'darwin' && 'a Mac has no 127.0.0.2' }, async () => {
  const port = await freeTcp(), next = await freeTcp(), r = talk({ b: wsIn(port), o: { kind: 'websocket', name: 'Out', way: 'out', url: 'ws://nobody.invalid:81' } }); await sleep(40);
  assert.equal(r.t.now().o!.is, 'asks'); assert.equal(r.t.now().b!.allowed, false); const early = board(port, {}, WIDE); await until('not from there', () => early.is === 'refused');
  r.t.act(1, { do: 'allow', device: 'b', on: true }); assert.deepEqual(r.is.kept, { name: '', ok: { b: [`websocket in ${port}`] } }); assert.deepEqual(r.t.now().b!.at, [`ws://10.0.0.9:${port}`]); await sleep(60); const a = board(port, {}, WIDE); await until('open again', () => a.is === 'open');
  r.room({ b: wsIn(next) }); assert.equal(r.t.now().b!.allowed, false); await until('the old one is closed', () => a.is === 'closed'); await sleep(40); const c = board(port); await until('nobody there', () => c.is === 'refused');
});
test('a flood: the batches stay small, the last value counts, and the window sets the pace', async () => {
  const port = await freeTcp(), r = talk({ b: wsIn(port) }, { deaf: true }); await sleep(30); const a = board(port); await until('open', () => a.is === 'open' && r.t.now().b!.links === 1); await until('first', () => r.batches.length); const before = r.batches.length;
  for (let i = 1; i <= 20_000; i++) a.ws.send(`{"n":${i}}`); await new Promise(k => a.ws.once('pong', k).ping()); await sleep(50);
  assert.ok(r.batches.length <= before + 1, 'nothing more until the window has read'); r.t.hear({ is: 'got', turn: r.batches.at(-1)!.turn }); await sleep(30); if (r.now.b!.n !== 20_000) { r.t.hear({ is: 'got', turn: r.batches.at(-1)!.turn }); await sleep(30); }
  assert.equal(r.now.b!.n, 20_000); assert.ok(r.batches.every(b => (b.devices.b?.heard?.length ?? 0) <= MOST.batch)); assert.ok(r.logs.length < 5, r.logs.join());
  for (let i = 0; i < MOST.names + 200; i++) a.ws.send(`{"x${i}":1}`); await sleep(100); r.t.hear({ is: 'got', turn: r.batches.at(-1)!.turn }); await sleep(50); assert.ok(Object.keys(r.now.b!).length <= MOST.names);
});
test('garbage, half a frame, a message too large: that connection ends, and the others go on', async () => {
  const port = await freeTcp(), listen = await freeUdp(), r = talk({ b: wsIn(port), d: { kind: 'osc', name: 'Desk', listen } }); await sleep(30); const good = board(port), big = board(port); await until('open', () => good.is === 'open' && big.is === 'open');
  big.ws.send('x'.repeat(MOST.size + 1)); await until('closed', () => big.is === 'closed');
  let seed = 9; const byte = () => (seed = (seed * 1103515245 + 12345) % 2147483648) >> 8 & 255, noise = (n: number) => Buffer.from(Array.from({ length: n }, byte)), u = await udp();
  const HELLO = 'GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n';
  for (let i = 0; i < 60; i++) { const s = connect(port, '127.0.0.1'); s.on('error', () => {}); if (i % 3) s.write(HELLO); s.write(i % 3 === 1 ? Buffer.from([0x81, 0xfe, 0x01]) : noise(1 + i * 5)); setTimeout(() => s.destroy(), 30); u.send(noise(1 + i * 9), listen, '127.0.0.1'); u.send(Buffer.concat([Buffer.from('#bundle\0'), noise(i)]), listen, '127.0.0.1'); await sleep(2); }
  for (let i = 0; i < 300; i++) good.ws.send(noise(i).toString('latin1')); good.ws.send(`${'['.repeat(60_000)}`); good.ws.send('{"n":1}'); u.send(writeOsc({ name: '/n', value: 2 }), listen, '127.0.0.1');
  await until('still hears', () => r.now.b?.n === 1 && r.now.d?.['/n'] === 2); assert.equal(good.is, 'open');
  for (const bad of [null, 5, { is: 'said' }, { is: 'said', session: 1, said: [null, 1, {}, { device: '__proto__', name: 'a', value: 1 }, { device: 'b', name: 'a', value: { x: 1 } }, { device: 'd', name: '/a b', value: 1 }] }, { is: 'got' }]) r.t.hear(bad as never); for (const bad of [null, {}, { do: 'allow' }, { do: 'allow', device: 'constructor', on: true }, { do: 'x', device: 'b' }]) r.t.act(1, bad as never); assert.equal(r.is.kept, null);
});
test('another project: its values are none of the one before; a board that both know stays connected', async () => {
  const port = await freeTcp(), r = talk({ b: wsIn(port) }); await sleep(30); const a = board(port); await until('open', () => a.is === 'open'); a.ws.send('{"n":1}'); await until('heard', () => r.heard.b?.length);
  r.t.hear({ is: 'ready', session: 2 }); r.t.opened(2, 'C:/next', false, '', { format: 1, outputs: {}, devices: { z: wsIn(port, 'Same') } }); await until('it hears at once', () => r.batches.at(-1)!.session === 2 && r.open.z); assert.deepEqual(r.now.z, {}); assert.equal(a.is, 'open');
  a.ws.send('{"n":2}'); await until('goes on', () => r.now.z!.n === 2); r.t.opened(-1, null, false); await until('closed', () => a.is === 'closed');
});
test('OSC to a name: while it is looked up the last value of each address waits, and not the first one', async () => {
  const far = await udp(), got: { name: string; value: TalkValue }[] = []; far.on('message', b => got.push(...readOsc(b)));
  const r = talk({ d: { kind: 'osc', name: 'Desk', host: 'localhost', port: far.address().port } }); for (const v of [1, 2, 3]) r.say('d', '/a', v); r.say('d', '/b', 7);
  await until('both', () => got.some(m => m.name === '/b')); await sleep(50); assert.deepEqual(got.sort((x, y) => (x.name < y.name ? -1 : 1)), [{ name: '/a', value: 3 }, { name: '/b', value: 7 }]);
});
test('a flood of many names: the last value of each one counts, not only that of the last message', async () => {
  const port = await freeTcp(), r = talk({ b: wsIn(port) }); await sleep(30); const a = board(port); await until('open', () => r.open.b && a.is === 'open');
  for (let i = 1; i <= MOST.second * 2; i++) a.ws.send(`{"noise":${i}}`); a.ws.send('{"fader":1}'); for (let i = 1; i <= 500; i++) a.ws.send(`{"noise":${-i}}`);
  await until('the noise', () => r.now.b!.noise === -500); assert.equal(r.now.b!.fader, 1); assert.ok(r.heard.b!.some(m => m.name === 'fader'), 'also as an event');
});
test('who is refused and stays on the line does not take the place of a board', async () => {
  const port = await freeTcp(), r = talk({ b: wsIn(port) }); await sleep(30);
  for (let i = 0; i < MOST.links * 2; i++) { const s = connect({ port, host: '127.0.0.1', allowHalfOpen: true }); s.on('error', () => {}); s.resume(); ends.push(() => s.destroy()); s.write('GET / HTTP/1.1\r\nHost: x\r\nOrigin: https://evil.example\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n'); }
  await sleep(900); const a = board(port); await until('it is in', () => a.is === 'open'); assert.equal(r.t.now().b!.links, 1);
});
test('one that asks and never listens is sent away before its answers fill the memory', async () => {
  const port = await freeTcp(), r = talk({ b: wsIn(port) }); await sleep(30); const s = connect(port, '127.0.0.1'); s.on('error', () => {}); s.pause(); ends.push(() => s.destroy());
  s.write('GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n'); await until('there', () => r.t.now().b!.links === 1);
  const ping = Buffer.alloc(131); ping[0] = 0x89; ping[1] = 0x80 | 125; const many = Buffer.concat(Array.from({ length: 8000 }, () => ping)); let i = 0; for (; i < 200 && r.t.now().b!.links; i++) { s.write(many); await sleep(5); }
  assert.ok(i < 200, 'while it still asks');
});
test('one that pings much and reads its answers stays; one that never reads gets no more than the last values, whatever we say', async () => {
  const port = await freeTcp(), r = talk({ b: wsIn(port) }); await sleep(30); const good = board(port); await until('open', () => good.is === 'open'); let pongs = 0; good.ws.on('pong', () => { pongs++; });
  for (let k = 0; k < 20; k++) { for (let i = 0; i < 40; i++) good.ws.ping(); await until('answered', () => pongs === (k + 1) * 40); } assert.equal(good.is, 'open'); good.ws.terminate(); await until('gone', () => !r.t.now().b!.links);
  const s = connect(port, '127.0.0.1'); s.on('error', () => {}); s.pause(); ends.push(() => s.destroy()); s.write('GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n'); await until('there', () => r.t.now().b!.links === 1);
  const real = WebSocket.prototype.send; let most = 0, sent = 0; WebSocket.prototype.send = function (this: WebSocket, ...a: unknown[]) { (real as (...a: unknown[]) => void).apply(this, a); sent++; most = Math.max(most, this.bufferedAmount); } as typeof real;
  try { const long = 'x'.repeat(9000); for (let i = 0; i < 6000; i++) { r.say('b', `n${i % 5}`, `${i}${long}`); if (i % 200 === 0) await sleep(1); } } finally { WebSocket.prototype.send = real; }
  assert.ok(sent > 5 && sent < 3000, `it went out ${sent} times`); assert.ok(most < 100_000, `${most} bytes waited`);
});

/** The devices, the projects and what is kept, wired as in main/index.ts, with a disk of their own. `wide` is 127.0.0.2. */
async function pc(profile = mkdtempSync(join(tmpdir(), 'ix-talk-p-'))) {
  ends.push(() => rmSync(profile, { recursive: true, force: true }));
  const keeper = await openState(profile), recovery = openRecovery(profile), t = createTalk({ live: () => false, allowed: p => find(keeper.state.nets, p), allow: (p, k) => keeper.nets(p, k), mine: () => ['10.0.0.9'], wide: WIDE, log: () => {}, tell: () => {}, give: () => {} });
  const projects = createProjects(keeper, recovery, openDropped(profile), { opened: (n, p, again, name) => t.opened(n, p, again, name), moved: (p, name) => t.moved(p, name) });
  let quiet = false; const stop = async () => { if (quiet) return; quiet = true; await t.stop(); await keeper.flush(); }; ends.push(stop);
  let session = 0, is: Project | null = null;
  const show = (r: Awaited<ReturnType<typeof projects.open>>) => { assert.ok(r.ok, r.ok ? '' : r.reason); session = r.opened.session; is = r.opened.project; t.room(session, is.room); return is; };
  return { t, projects, profile, recovery, stop, get project() { return is!; }, open: async (dir: string) => show(await projects.open(dir)), start: async () => show(await projects.start('new')), recover: async () => show(await projects.recover(false)),
    edit(...e: Edit[]) { const r = applyEdits(is!, e, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); is = r.project; t.room(session, is.room); projects.keep({ session, project: is }); }, undo(p: Project) { is = p; t.room(session, p.room); },
    save: async (to: string | null = null) => { const r = await projects.save({ session, project: is! } as never, to); assert.ok(r.ok, JSON.stringify(r)); is = { ...is!, name: r.name }; }, yes: (device: string) => t.act(session, { do: 'allow', device, on: true }), ok: (id: string) => t.now()[id]?.allowed };
}
const folder = (name: string) => { const d = mkdtempSync(join(tmpdir(), 'ix-talk-d-')); ends.push(() => rmSync(d, { recursive: true, force: true })); return join(d, name); };
const reaches = async (port: number, host = WIDE) => { const b = board(port, {}, host); await until('an answer', () => b.is !== 'opens'); const yes = b.is === 'open'; b.ws.terminate(); return yes; };
const noMac = { skip: process.platform === 'darwin' && 'a Mac has no 127.0.0.2' }, dev = (id: string, device: RoomDevice): Edit => ({ do: 'setDevice', id, device });

test('a permission goes with its device: a new one on the same port is asked, and so is the one that Undo brings back', noMac, async () => {
  const port = await freeTcp(), r = talk({ b: wsIn(port) }); r.t.act(1, { do: 'allow', device: 'b', on: true }); r.room({ b: wsIn(port, 'Other name') }); assert.equal(r.t.now().b!.allowed, true, 'a name is no question');
  r.room({}); r.room({ c: wsIn(port, 'New') }); assert.equal(r.t.now().c!.allowed, false); r.room({ b: wsIn(port) }); assert.equal(r.t.now().b!.allowed, false); await sleep(60); assert.equal(await reaches(port), false); assert.equal(await reaches(port, '127.0.0.1'), true);
  // The port that another device had once is not its own any more.
  const next = await freeTcp(); r.t.act(1, { do: 'allow', device: 'b', on: true }); r.room({ b: wsIn(next), c: wsIn(port, 'New') }); assert.deepEqual([r.t.now().b!.allowed, r.t.now().c!.allowed], [false, false]); r.room({ b: wsIn(port) }); assert.equal(r.t.now().b!.allowed, true, 'the same device, with its port again');
});
test('saving, renaming, editing and Save As ask nothing again; another project in the same folder does', async () => {
  const port = await freeTcp(), dir = folder('Pond'), a = await pc(); await a.start(); a.edit(dev('b', wsIn(port))); a.yes('b'); await a.save(dir); assert.equal(a.ok('b'), true, 'the first save');
  a.edit({ do: 'renameProject', name: 'Lake' }, dev('c', wsIn(port + 1, 'Two'))); await a.save(); await a.save(); assert.deepEqual([a.ok('b'), a.ok('c')], [true, false]); await a.open(dir); assert.equal(a.ok('b'), true, 'opened again');
  a.edit({ do: 'renameProject', name: 'Sea' }); await a.open(dir); assert.equal(a.project.name, 'Lake'); assert.equal(a.ok('b'), true, 'a name that was not saved');
  const copy = folder('Copy'); await a.save(copy); assert.equal(a.ok('b'), true, 'Save As'); await a.open(copy); assert.equal(a.ok('b'), true); await a.stop();
  // Somebody else's project comes to lie there: the same device, the same port.
  const far = await pc(); await far.start(); far.edit(dev('b', wsIn(port))); rmSync(dir, { recursive: true }); await far.save(folder('Foreign')); far.edit({ do: 'renameProject', name: 'Foreign' }); const from = far.project; await far.stop();
  const x = await pc(); await x.start(); x.undo(from); await x.save(dir); await x.stop(); const { writeFileSync, readFileSync } = await import('node:fs'), f = join(dir, 'project.json'); writeFileSync(f, readFileSync(f, 'utf8').replace(/"name": ?"Pond"/, '"name": "Foreign"')); assert.match(readFileSync(f, 'utf8'), /Foreign/);
  const b = await pc(a.profile); await b.open(dir); assert.equal(b.ok('b'), false, 'another project'); await b.open(copy); assert.equal(b.ok('b'), true, 'after a new start of the app'); await b.stop();
});
test('a crash: recovery asks nothing new and opens nothing new', noMac, async () => {
  const [port, next] = [await freeTcp(), await freeTcp()], dir = folder('Pond'), a = await pc(); await a.start(); a.edit(dev('b', wsIn(port))); await a.save(dir); a.yes('b'); a.edit({ do: 'renameProject', name: 'Not saved' }, dev('c', wsIn(next, 'Two')));
  await a.recovery.settle(); await a.stop();   // The app is gone, and its work stays behind.
  const b = await pc(a.profile); await b.recover(); assert.equal(b.project.name, 'Not saved'); assert.deepEqual([b.ok('b'), b.ok('c')], [true, false]); await sleep(60); assert.deepEqual([await reaches(port), await reaches(next), await reaches(next, '127.0.0.1')], [true, false, true]);
  // Only the window died: the same goes on.
  await b.recovery.settle(); const board1 = board(port, {}, WIDE); await until('it is there', () => board1.is === 'open'); await b.recover(); await sleep(60); assert.equal(board1.is, 'open', 'its line stays'); assert.deepEqual([b.ok('b'), b.ok('c')], [true, false]); await b.stop();
});
test('a show: the next project closes what was open, and opens only what it was allowed', noMac, async () => {
  const [one, two, three] = [await freeTcp(), await freeTcp(), await freeTcp()], hears = await freeUdp(), nets: Record<string, unknown> = {}, t = createTalk({ live: () => true, allowed: p => nets[p], allow: (p, k) => { nets[p] = k; }, mine: () => [], wide: WIDE, log: () => {}, tell: () => {}, give: () => {} }); ends.push(() => t.stop());
  const room = (devices?: Record<string, RoomDevice>): Project['room'] => ({ format: 1, outputs: {}, ...(devices && { devices }) }), A = room({ b: wsIn(one), o: { kind: 'osc', name: 'Desk', listen: hears } }), B = room({ b: wsIn(two), x: wsIn(three, 'Two') });
  // Allowed by the author, one after the other: both call their device the same.
  t.opened(1, 'C:/A', false, 'A'); t.room(1, A); t.act(1, { do: 'allow', device: 'b', on: true }); t.opened(2, 'C:/B', false, 'B'); t.room(2, B); t.act(2, { do: 'allow', device: 'x', on: true });
  t.opened(101, 'C:/A', false, 'A', A); await sleep(80); assert.deepEqual([await reaches(one), await reaches(two, '127.0.0.1'), await reaches(three, '127.0.0.1')], [true, false, false]); const b = board(one, {}, WIDE); await until('it is there', () => b.is === 'open');
  t.opened(102, 'C:/B', false, 'B', B); await until('the board of the one before is sent away', () => b.is === 'closed'); await sleep(80);
  assert.deepEqual([await reaches(one, '127.0.0.1'), await reaches(two), await reaches(two, '127.0.0.1'), await reaches(three)], [false, false, true, true]); const free = createSocket('udp4'); await new Promise<void>((k, no) => { free.on('error', no); free.bind({ port: hears, address: '127.0.0.1', exclusive: true }, () => k()); }); await new Promise<void>(k => free.close(() => k()));
  t.room(101, A); t.act(101, { do: 'allow', device: 'b', on: true }); assert.deepEqual([t.now().b!.allowed, Object.keys(t.now())], [false, ['b', 'x']], 'the one before has no word any more');
  t.opened(103, 'C:/none', false, 'C', room()); await sleep(80); assert.deepEqual([await reaches(two, '127.0.0.1'), await reaches(three)], [false, false]);
});

test('OSC to another PC: nothing leaves before the person here says so, also not by Try; this PC asks nothing', noMac, async () => {
  const far = createSocket('udp4'), got: { name: string; value: TalkValue }[] = []; far.on('message', b => got.push(...readOsc(b))); await new Promise<void>(k => far.bind(0, WIDE, () => k())); ends.push(() => far.close()); const { port } = far.address(), here = await udp(); let near = 0; here.on('message', () => near++);
  const osc = (host: string, p = port): RoomDevice => ({ kind: 'osc', name: 'Desk', host, port: p }), r = talk({ d: osc('192.0.2.10'), n: { ...osc('desk.invalid'), name: 'Named' }, h: { ...osc('127.0.0.1', here.address().port), name: 'Here' } });
  assert.deepEqual([needOf(osc('192.0.2.10'), true), needOf(osc('desk.local'), true), needOf(osc('127.0.0.1'), true), needOf(osc('localhost'), true)], [`osc out 192.0.2.10:${port}`, `osc out desk.local:${port}`, null, null]);
  for (const id of ['d', 'n', 'h']) { r.say(id, '/a', 1); r.t.act(1, { do: 'try', device: id, name: '/try', value: 1 }); } await until('to this PC', () => near === 2); await sleep(300); assert.deepEqual(got, []);
  let now = r.t.now(); assert.deepEqual(['d', 'n', 'h'].map(id => [now[id]!.is, now[id]!.sends, r.open[id]]), [['asks', false, false], ['asks', false, false], ['there', null, true]]); assert.equal(r.batches.some(b => b.devices.d?.asks), true); assert.equal(r.logs.filter(l => l.startsWith('Desk: ')).length, 1, r.logs.join());
  r.t.act(1, { do: 'allow', device: 'd', on: true, sends: true }); assert.deepEqual(r.is.kept, { name: '', ok: { d: [`osc out 192.0.2.10:${port}`] } }); await until('it is open', () => r.open.d); r.say('d', '/a', 2); await until('it goes', () => got.length); assert.deepEqual(got, [{ name: '/a', value: 2 }]); assert.equal(r.t.now().n!.sends, false, 'only this one');
  // Another address or port is asked, and Undo of that is not; a device that is removed is.
  for (const other of [osc('192.0.2.11'), osc('192.0.2.10', port === 9 ? 10 : 9)]) { r.room({ d: other }); assert.equal(r.t.now().d!.sends, false); } r.room({ d: osc('192.0.2.10') }); assert.equal(r.t.now().d!.sends, true); r.room({}); r.room({ d: osc('192.0.2.10') }); assert.equal(r.t.now().d!.sends, false);
  r.say('d', '/a', 3); await sleep(50); assert.equal(got.length, 1);
});
test('in a show: OSC goes only where this project was allowed to send', noMac, async () => {
  const far = createSocket('udp4'); let n = 0; far.on('message', () => n++); await new Promise<void>(k => far.bind(0, WIDE, () => k())); ends.push(() => far.close()); const room: Project['room'] = { format: 1, outputs: {}, devices: { d: { kind: 'osc', name: 'Desk', host: '192.0.2.10', port: far.address().port } } }, logs: string[] = [];
  const nets: Record<string, unknown> = {}, t = createTalk({ live: () => true, allowed: p => nets[p], allow: (p, k) => { nets[p] = k; }, mine: () => [], wide: WIDE, log: x => logs.push(x), tell: () => {}, give: () => {} }), say = (session: number) => t.hear({ is: 'said', session, said: [{ device: 'd', name: '/a', value: 1 }] }); ends.push(() => t.stop());
  t.opened(1, 'C:/A', false, 'A'); t.room(1, room); t.act(1, { do: 'allow', device: 'd', on: true, sends: true }); t.opened(101, 'C:/B', false, 'B', room); say(101); await sleep(300); assert.equal(n, 0); assert.equal(logs.length, 1, logs.join()); t.opened(102, 'C:/A', false, 'A', room); say(102); await until('it goes', () => n === 1);
});
