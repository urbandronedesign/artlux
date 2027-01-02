// The door for sensors (main/hears.ts, hears.worker.ts) over real sockets, only on 127.0.0.1 (and 127.0.0.2 for the try on all cards) and only on free ports. The tracking program is made up here.
import '../../packages/ix-map/test/hook.ts';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { fork, spawn } from 'node:child_process';
import { createSocket } from 'node:dgram';
import type { Socket } from 'node:dgram';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encodeTyped } from '../../src/interactive/main/osc.js';
import { createEar, createGate, MOST, takenWords, udpHolders } from '../../src/interactive/main/hears.worker.ts';
import type { EarOptions } from '../../src/interactive/main/hears.worker.ts';
import { createHears, createSensorDoor } from '../../src/interactive/main/hears.ts';
import type { HearsOptions, HearsProcess } from '../../src/interactive/main/hears.ts';
import { openState, sensorPlace } from '../../src/interactive/main/keep.ts';
import type { HearsAsk, HearsNow, HearsPlace, HearsTold } from '../../src/interactive/preload/hears.ts';
import { createSeeing } from '../../packages/ix-puck/src/seen.ts';
import type { PeopleFacts, Project } from '@artlux/ix-contracts';

const ends: (() => unknown)[] = [];
after(async () => { for (const f of ends.reverse()) await f(); });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (what: string, f: () => unknown, ms = 20_000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) assert.fail(`never: ${what}`); await sleep(5); } };
/** A socket on 127.0.0.1 that is bound like another program would. Null: the port is not free. */
const holds = (port: number, o: { reuseAddr?: boolean; address?: string } = {}) => new Promise<Socket | null>(done => {
  const s = createSocket({ type: 'udp4', reuseAddr: o.reuseAddr ?? false }), close = () => { try { s.close(); } catch { /* It is closed. */ } };
  s.once('error', () => { close(); done(null); }); s.bind({ port, address: o.address ?? '127.0.0.1', exclusive: !o.reuseAddr }, () => { ends.push(close); done(s); });
});
const release = (s: Socket) => new Promise<void>(r => s.close(() => r()));
const freePort = async () => { const s = (await holds(0))!, { port } = s.address(); await release(s); return port; };
/** Who waits for it hears that it failed. Who does not (the made-up program, many times a second) loses a packet, as on a network: it must not end the whole file. */
const sender = async () => { const s = (await holds(0))!; return (b: Buffer, port: number) => { const p = new Promise<void>((r, no) => s.send(b, port, '127.0.0.1', e => (e ? no(e) : r()))); p.catch(() => {}); return p; }; };

const f = (address: string, v: number) => encodeTyped(address, [{ t: 'f', v }]), i = (address: string, v: number) => encodeTyped(address, [{ t: 'i', v }]);
const specs = (s: string, w = 6, h = 3) => [f(`/${s}/specs/Scalex`, w), f(`/${s}/specs/Scaley`, h)];
const dot = (s: string, slot: number, id: number, x = 0, y = 0) => [i(`/${s}/blobs/blob${slot}/id`, id), f(`/${s}/blobs/blob${slot}/tx`, x), f(`/${s}/blobs/blob${slot}/ty`, y)];
const bundle = (parts: Buffer[]) => Buffer.concat([Buffer.from('#bundle\0'), Buffer.alloc(8), ...parts.flatMap(p => { const n = Buffer.alloc(4); n.writeInt32BE(p.length); return [n, p]; })]);
const deep = (p: Buffer, levels: number): Buffer => (levels ? deep(bundle([p]), levels - 1) : p);
const gate = (from?: string) => { const g = createGate(from), take = (l: Buffer[], t = 0, sender = '127.0.0.1') => { for (const b of l) g.take(b, sender, t); }; return { take, now: (t = 0) => g.now(t) }; };

test('two surfaces, their sizes and their dots; one that leaves, and silence', () => {
  const g = gate();
  g.take([...specs('SOL', 6, 3), ...specs('MUR', 4, 2), ...dot('SOL', 0, 7, 1, 1), ...dot('SOL', 1, 8), ...dot('MUR', 0, 9)]);
  assert.deepEqual(g.now().surfaces, [{ surface: 'SOL', width: 6, height: 3, dots: 2 }, { surface: 'MUR', width: 4, height: 2, dots: 1 }]);
  assert.equal(g.now().there, true);
  g.take([i('/SOL/blobs/blob1/id', 0)], 10); assert.equal(g.now(10).surfaces[0]!.dots, 1);
  assert.equal(g.now(1300).there, false); assert.deepEqual(g.now(1300).surfaces.map(s => s.dots), [0, 0]);
  assert.deepEqual(g.now(20_000).surfaces, [], 'a surface that says nothing is forgotten');
});
test('broken and hostile packets leave nothing behind, and nothing throws', () => {
  const g = gate(), good = specs('A')[0]!;
  g.take([Buffer.alloc(0), good.subarray(0, good.length - 2), Buffer.from('/A/specs/Scalex'), Buffer.from('#bundle\0'), bundle([good]).subarray(0, 19), Buffer.concat([good, Buffer.alloc(9000)]), deep(good, MOST.depth + 1), deep(good, 3000).subarray(0, MOST.size),
    f('/A/specs/Scalex', NaN), f('/A/specs/Scalex', Infinity), f('/A/specs/Scalex', 0.05), f('/A/specs/Scaley', 101), f('/A/specs/Scalex', -4), encodeTyped('/A/specs/Scalex', [{ t: 's', v: '6' }]), f('/A/other', 1), f('/artlux/play', 1), f(`/${'x'.repeat(MOST.name + 1)}/specs/Scalex`, 6), f(`/A/blobs/blob${MOST.slots}/id`, 1), f('/A/blobs/blob99999999999999999999/id', 1)]);
  assert.deepEqual(g.now(), { there: false, perSecond: 0, dropped: 0, surfaces: [] });
  g.take([deep(good, MOST.depth)]); assert.deepEqual(g.now().surfaces, [{ surface: 'A', width: 6, height: 0, dots: 0 }], 'as deep as allowed is read');
});
test('no more than 256 places and 16 surfaces, and a dot far from the floor is none', () => {
  const g = gate();
  g.take(Array.from({ length: 300 }, (_, k) => i(`/A/blobs/blob${k}/id`, k + 1))); assert.equal(g.now().surfaces[0]!.dots, 256);
  g.take(Array.from({ length: 20 }, (_, k) => specs(`S${k}`)[0]!)); assert.equal(g.now().surfaces.length, MOST.surfaces);
  const h = gate(); h.take([...specs('B', 4, 2), ...dot('B', 0, 1, 2.9, 0), ...dot('B', 1, 2, 3.1, 0), ...dot('B', 2, 3, 0, -1.6), ...dot('B', 3, 4, -2.9, 1.4)]); assert.equal(h.now().surfaces[0]!.dots, 2);
});
test('80,000 messages in one second: 60,000 are read, the rest is counted, and the next second is as before', () => {
  const g = gate(), m = specs('A')[0]!;
  for (let k = 0; k < 80_000; k++) g.take([m], k / 100);
  assert.equal(g.now(999).dropped, 20_000); assert.equal(g.now(1001).perSecond, MOST.second);
  g.take([...specs('A', 9)], 1500); assert.equal(g.now(1500).surfaces[0]!.width, 9); assert.equal(g.now(1500).dropped, 20_000);
});
test('only from the address that was asked for', () => {
  const g = gate('127.0.0.5');
  g.take(specs('A')); assert.deepEqual(g.now().surfaces, []);
  g.take(specs('A'), 0, '127.0.0.5'); assert.equal(g.now().surfaces.length, 1);
});

// ── with sockets ──
function ear(place: Partial<HearsPlace> & { port: number }, more: Partial<EarOptions> = {}, cards?: () => Record<string, string>) {
  const got: HearsNow[] = [], e = createEar({ place: { card: null, ...place }, ms: { again: 80, tell: 20 }, ...more }, n => got.push(n), cards);
  ends.push(() => e.stop());
  return { e, got, now: () => got.at(-1) };
}
test('a stream over the socket, a flood after it, and the port is free when it stops', async () => {
  const port = await freePort(), a = ear({ port }), send = await sender();
  await until('open', () => a.now()?.is === 'waits');
  for (const b of [...specs('SOL'), ...specs('MUR'), ...dot('SOL', 0, 1), Buffer.alloc(9000), Buffer.from('junk')]) await send(b, port);
  await until('heard', () => a.now()?.is === 'there' && a.now()!.surfaces.length === 2 && a.now()!.surfaces[0]!.dots === 1);
  // Far more than 60,000 messages in a second. A moment between the packets: the buffer of a socket is small on Linux, and what the system throws away there nobody counts.
  const many = bundle(Array.from({ length: 250 }, () => specs('SOL')[0]!)); assert.ok(many.length <= MOST.size);
  for (const t = Date.now(); !a.now()!.dropped && Date.now() - t < 10_000;) { for (let k = 0; k < 4; k++) await send(many, port); await new Promise(r => setImmediate(r)); }
  await until('dropped', () => a.now()!.dropped > 0, 1000);
  await sleep(1100); await send(specs('SOL', 9)[0]!, port); await until('it lives', () => a.now()!.surfaces[0]?.width === 9);
  await a.e.stop(); assert.ok(await holds(port), 'the port is free again');
});
test('a port that another program holds, shared or not, is said, and taken when it is free', async () => {
  for (const reuseAddr of [false, true]) {
    const port = await freePort(), other = (await holds(port, { reuseAddr }))!, a = ear({ port });
    await until(`taken (${reuseAddr ? 'shared' : 'not shared'})`, () => a.now()?.is === 'taken'); assert.equal(a.now()!.why, takenWords(port));
    await release(other); await until('mine', () => a.now()!.is === 'waits' && a.now()!.why === null); await a.e.stop();
  }
});
/** A Mac has only 127.0.0.1, and the whole network is not opened for a test. */
const twoOwn = { skip: process.platform === 'darwin' && 'a Mac has no 127.0.0.2' };
test('with a network card the port is tried on all cards first; a card that is not there is said', twoOwn, async () => {
  // 127.0.0.2 stands for "all cards": nothing is opened to the network.
  const port = await freePort(), other = (await holds(port, { address: '127.0.0.2' }))!;
  let cards: Record<string, string> = { 'Test card': '127.0.0.1' };
  const a = ear({ port, card: 'Test card' }, { wide: '127.0.0.2' }, () => cards);
  await until('the try finds it', () => a.now()?.is === 'taken'); await release(other); await until('open', () => a.now()!.is === 'waits');
  cards = {}; await until('the card is gone', () => a.now()!.is === 'wrong'); assert.equal(a.now()!.why, 'The network card "Test card" is not there.');
  cards = { 'Test card': '127.0.0.1' }; await until('back', () => a.now()!.is === 'waits');
  // *This PC only* is not tried: Windows might ask about the firewall.
  const p2 = await freePort(); await holds(p2, { address: '127.0.0.2' }); const b = ear({ port: p2 }, { wide: '127.0.0.2' });
  await until('open', () => b.now()?.is === 'waits'); await sleep(100); assert.equal(b.now()!.is, 'waits');
  const c = ear({ port: p2 }, { wide: '127.0.0.2', probeThisPc: true }); await until('the switch', () => c.now()?.is === 'taken');
});

// ── the process ──
/** The worker as a process of Node, with the port of a utility process in front of it. */
const SHIM = 'data:text/javascript,process.parentPort={postMessage:m=>process.connected&&process.send(m),on:(n,f)=>process.on(n,d=>f({data:d}))}';
const start = (arg: string): HearsProcess => {
  const p = fork(join(import.meta.dirname, '../../src/interactive/main/hears.worker.ts'), [arg], { execArgv: ['--import', SHIM, '--import', new URL('../../packages/ix-map/test/hook.ts', import.meta.url).href], stdio: 'inherit' });
  // A word to a process that has just died: EPIPE, before its `exit` is here. Node throws it, after the test, and then the file fails with no test named.
  p.on('error', () => {});
  ends.push(() => p.kill());
  return { pid: p.pid, postMessage: m => { if (p.connected) p.send(m as object); }, on: (n: 'message' | 'exit', f: (x: any) => void) => p.on(n, f), kill: () => p.kill() };
};
function door(place: () => HearsPlace, more: Partial<HearsOptions> = {}) {
  const told: HearsNow[] = [], logs: string[] = [], h = createHears({ place, devices: () => [], start, tell: n => told.push(n), log: t => logs.push(t), ms: { again: 80, tell: 20 }, wait: { look: 30, again: [50] }, ...more });
  ends.push(() => h.stop());
  return { h, told, logs };
}
test('closed until somebody needs it, started again when it is killed, closed with its port', async () => {
  const port = await freePort(), send = await sender(), a = door(() => ({ port, card: null }));
  assert.equal(a.h.now().is, 'off'); assert.equal(a.h.pid(), undefined); assert.ok(await holds(port).then(async s => { if (s) await release(s); return s; }), 'nothing is open before');
  void a.h.need(true);
  const hear = async (what: string) => { let k = 0; await until(what, () => { if (k++ % 20 === 0) for (const b of specs('A')) void send(b, port); return a.h.now().is === 'there'; }); };
  await hear('heard');
  const first = a.h.pid()!; process.kill(first);
  await until('it is seen', () => a.logs.length === 1); assert.equal(a.h.now().is, 'waits');
  await until('another one', () => a.h.pid() && a.h.pid() !== first); await hear('heard again');
  await a.h.need(false); assert.equal(a.h.now().is, 'off'); assert.ok(await holds(port), 'the port is free');
  assert.ok(a.told.some(n => n.is === 'there')); assert.equal(a.told.at(-1)!.is, 'off');
});
test('a process that says nothing is killed and started again', async () => {
  let started = 0, killed = 0;
  const a = door(() => ({ port: 20_000, card: null }), { start: () => { started++; return { postMessage: () => {}, on: () => {}, kill: () => { killed++; } }; }, wait: { look: 20, hung: 100, again: [40] } });
  void a.h.need(true); await until('again', () => started >= 3); assert.ok(killed >= 2); assert.match(a.logs[0]!, /does not answer/); assert.equal(a.h.now().is, 'waits');
  await a.h.stop();
});
test('a port of a device of the room is left to it, and another place opens another door', async () => {
  const port = await freePort(), next = await freePort(), send = await sender();
  let devices = [{ port, name: 'Board' }], place: HearsPlace = { port, card: null };
  const a = door(() => place, { devices: () => devices });
  void a.h.need(true); await until('taken', () => a.h.now().is === 'taken'); assert.match(a.h.now().why!, new RegExp(`"Board".*port ${port}`)); assert.equal(a.h.pid(), undefined);
  devices = []; await until('open', () => a.h.pid());
  place = { port: next, card: null }; let k = 0; await until('at the new port', () => { if (k++ % 20 === 0) for (const b of specs('A')) void send(b, next); return a.h.now().is === 'there'; });
  await a.h.need(false); assert.ok(await holds(next)); assert.ok(await holds(port));
});

test('the place of a sensor is kept on this PC, by folder, and only what is good in it', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ix-hears-')); ends.push(() => rmSync(dir, { recursive: true, force: true }));
  const one = await openState(dir);
  assert.deepEqual(one.sensorAt('C:/piece'), { port: 10000, card: null });
  one.sensor('C:/piece', { port: 7000, card: 'Ethernet', from: '127.0.0.5', more: 1 }); one.sensor('C:/other', { port: 80, card: 3, from: 'somewhere' }); await one.flush();
  const two = await openState(dir);
  assert.deepEqual(two.sensorAt('C:/piece'), { port: 7000, card: 'Ethernet', from: '127.0.0.5' }); assert.deepEqual(two.sensorAt('C:/other'), { port: 10000, card: null });
  assert.deepEqual([sensorPlace(null), sensorPlace({ port: 1023 }), sensorPlace({ port: 65_536 }), sensorPlace({ port: 1024 })].map(p => p.port), [10000, 10000, 10000, 1024]);
});
test('the door only listens: there is no code that puts a packet on the network', () => {
  for (const file of ['hears.ts', 'hears.worker.ts']) assert.doesNotMatch(readFileSync(join(import.meta.dirname, '../../src/interactive/main', file), 'utf8'), /\bsend(To)?\s*\(|\bconnect\s*\(/, file);
});

// ── up to the pins: the dots of the worker, the door, the side of the window and the tracker of the visit ──
function room(place: (n: number) => HearsPlace, window_: { slow?: boolean } = {}) {
  const got: HearsTold[] = []; let on: ((m: HearsTold) => void) | null = null;
  const d = createSensorDoor({ start, devices: () => [], placeOf: n => ({ place: place(n), chosen: false }), ms: { again: 80, tell: 20, send: 16 }, wait: { look: 30, again: [50] }, give: m => { got.push(m); on?.(m); } });
  ends.push(() => d.stop());
  const win = { onHears: (f: (m: HearsTold) => void) => { on = f; }, hears: (m: HearsAsk) => { if (!(window_.slow && m.do === 'got')) d.hear(m); } };
  return { d, got, win };
}
/** A tracking program as in ArtLux Show: a hand on the wall MUR first, then one person on the floor SOL, twenty times a second. */
const program = async (port: number, x: () => number) => {
  const send = await sender(), t = setInterval(() => void send(bundle([...specs('MUR', 5.825, 3.125), ...dot('MUR', 0, 9, -2, -1), ...specs('SOL', 5.825, 3.125), ...dot('SOL', 0, 3, x(), 0.9), ...dot('SOL', 1, 4, x() + 0.2, 0.9)]), port), 50);
  ends.push(() => clearInterval(t)); return () => clearInterval(t);
};
test('a program on 127.0.0.1 sends, and its person stands in the facts of a visit at the right place; silence takes them away', async () => {
  const port = await freePort(), r = room(() => ({ port, card: null }));
  (globalThis as { window?: unknown }).window = { ix: r.win };
  const { createListening } = await import('../../src/interactive/renderer/hears.ts');
  const project = { room: { format: 1, outputs: { left: { kind: 'screen', name: 'Left', width: 1920, height: 1080 } } }, root: { nodes: { who: { use: 'artlux/people@1', at: [0, 0] } }, wires: [] }, blocks: {}, pucks: {}, channels: {} } as unknown as Project;
  const ears = createListening(1, project), seeing = createSeeing();
  let facts: PeopleFacts = {}, t = 0;
  const images = setInterval(() => { ears.want(true, 'studio'); facts = seeing.step(t += 16, ears.see()); }, 16);
  ends.push(() => { clearInterval(images); ears.stop(); });
  let x = 1.5;
  const end = await program(port, () => x);
  await until('somebody', () => facts.Floor?.people.length === 1);
  await until('at their place', () => Math.abs(facts.Floor!.people[0]!.at!.x - 1.6 / 5.825 * 1920 / 1.08) < 15 && Math.abs(facts.Floor!.people[0]!.at!.y + 288) < 15);
  assert.match(facts.Floor!.says!, /not adjusted/); assert.equal(ears.there(), true);
  const id = facts.Floor!.people[0]!.id; end();
  await until('nobody', () => facts.Floor?.heard === false); assert.equal(facts.Floor!.people.length, 0);
  x = -1.5; const again = await program(port, () => x);
  await until('somebody again', () => facts.Floor?.people.length === 1); assert.notEqual(facts.Floor!.people[0]!.id, id); again();
  // Only the wall sends: its hands are nobody on the floor.
  const send = await sender(), wall = setInterval(() => void send(bundle([...specs('MUR', 5.825, 3.125), ...dot('MUR', 0, 9, -2, -1)]), port), 50); ends.push(() => clearInterval(wall));
  await until('the wall alone', () => /no surface "SOL"/.test(facts.Floor?.says ?? '')); assert.equal(facts.Floor!.people.length, 0); clearInterval(wall);
  // Nobody wants it: the door closes.
  clearInterval(images); ears.want(false, 'studio'); await until('closed', () => r.d.pid() === undefined);
});
test('a project with another node of the sensor and no People is heard too, and its wall is told as a wall', async () => {
  const port = await freePort(), r = room(() => ({ port, card: null }));
  (globalThis as { window?: unknown }).window = { ix: r.win };
  // A copy of the module of its own: the one of the test above holds on to the window that it had.
  const again = '../../src/interactive/renderer/hears.ts?again', { createListening } = await import(again) as typeof import('../../src/interactive/renderer/hears.ts');
  const { HEARS_SENSOR } = await import('@artlux/ix-contracts');
  // Stands for a node that is to come.
  const OTHER = 'artlux/hit-zone@1'; (HEARS_SENSOR as Set<string>).add(OTHER); ends.push(() => (HEARS_SENSOR as Set<string>).delete(OTHER));
  const area = (name: string, kind: string, from: string) => ({ name, kind, from, screens: ['left'], place: { by: 'numbers', width: 5.825, height: 3.125, x: 0, y: 0, turn: 0, mirror: false } });
  const project = { room: { format: 1, outputs: { left: { kind: 'screen', name: 'Left', width: 1920, height: 1080 } }, areas: { a: area('Floor', 'people', 'SOL'), b: area('Wall', 'touch', 'MUR') } }, root: { nodes: { who: { use: OTHER, at: [0, 0] } }, wires: [] }, blocks: {}, pucks: {}, channels: {} } as unknown as Project;
  const ears = createListening(1, project), seeing = createSeeing();
  let facts: PeopleFacts = {}, t = 0;
  const images = setInterval(() => { ears.want(true, 'studio'); facts = seeing.step(t += 16, ears.see()); }, 16);
  ends.push(() => { clearInterval(images); ears.stop(); });
  const end = await program(port, () => 1);
  await until('somebody', () => facts.Floor?.people.length === 1 && facts.Wall?.people.length === 1);
  assert.equal(facts.Wall!.touch, true); assert.equal(facts.Floor!.touch, undefined); end(); ears.want(false, 'studio');
});
test('a window that has not said it has the dots gets no more; a new one begins again', async () => {
  const port = await freePort(), r = room(() => ({ port, card: null }), { slow: true }), dots = () => r.got.filter(m => m.is === 'dots').length;
  r.win.onHears(() => {}); r.win.hears({ do: 'hello' }); r.win.hears({ do: 'need', needs: [{ n: 1, on: true, by: 'studio' }] });
  const end = await program(port, () => 0);
  await until('one', () => dots() === 1); await sleep(600); assert.equal(dots(), 1);
  r.win.hears({ do: 'hello' }); r.win.hears({ do: 'need', needs: [{ n: 1, on: true, by: 'studio' }] }); await until('more', () => dots() >= 2); end();
});
test('the show wins the door, and a visit at another port is told why it hears nothing', async () => {
  const a = await freePort(), b = await freePort(), r = room(n => ({ port: n === 2 ? b : a, card: null }));
  r.d.hear({ do: 'need', needs: [{ n: 1, on: true, by: 'studio' }, { n: 2, on: true, by: 'air' }, { n: 3, on: true, by: 'stage' }] });
  await until('open', () => r.d.pid() !== undefined);
  const s = r.got.filter(m => m.is === 'status').at(-1)!; assert.ok(s.is === 'status');
  assert.deepEqual([Object.keys(s.other), s.other[1]!.includes('another port')], [['1', '3'], true]);
});

// ── another program on all cards: ArtLux Show on the same PC ──
test('the list of netstat is read in any language of the PC', () => {
  const rows = '  UDP    0.0.0.0:53             *:*                                    4804\r\n  UDP    127.0.0.1:49664        *:*                                    77\r\n  UDP    [::]:5353              *:*                                    9\r\n  UDP    [fe80::1%12]:1900      *:*                                    8\r\n';
  const want = [{ address: '0.0.0.0', port: 53, pid: 4804 }, { address: '127.0.0.1', port: 49664, pid: 77 }, { address: '[::]', port: 5353, pid: 9 }, { address: '[fe80::1%12]', port: 1900, pid: 8 }];
  for (const head of ['Active Connections\r\n\r\n  Proto  Local Address          Foreign Address        State\r\n', 'Connexions actives\r\n\r\n  Proto  Adresse locale         Adresse distante       \u00c9tat\r\n', 'Aktive Verbindungen\r\n\r\n  Proto  Lokale Adresse         Remoteadresse          Status\r\n']) assert.deepEqual(udpHolders(head + rows), want);
  assert.equal(udpHolders('netstat: not found'), null); assert.equal(udpHolders(''), null);
});
/** Another process that listens on all cards, as ArtLux Show does, and counts what arrives. */
async function other(port: number) {
  const p = spawn(process.execPath, ['-e', `const s=require('node:dgram').createSocket('udp4');s.on('message',()=>process.stdout.write('m'));s.bind(${port},'0.0.0.0',()=>process.stdout.write('r'))`], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = ''; p.stdout!.on('data', d => { out += d; });
  const gone = new Promise(r => p.on('exit', r));
  ends.push(() => p.kill()); await until('the other program listens', () => out.includes('r'));
  return { got: () => out.split('m').length - 1, end: () => { p.kill(); return gone; } };
}
const reaches = async (o: { got: () => number }, port: number) => { const send = await sender(), was = o.got(); await send(specs('A')[0]!, port); await until('it arrives there', () => o.got() > was, 5000); };
const onWindows = { skip: process.platform !== 'win32' && 'other systems refuse the bind themselves' };
test('a port that another program holds on all cards is left to it, and taken when it is free', onWindows, async () => {
  const port = await freePort(), show = await other(port), a = ear({ port });
  await until('taken', () => a.now()?.is === 'taken'); assert.equal(a.now()!.why, takenWords(port));
  await reaches(show, port);
  await show.end(); await until('open', () => a.now()?.is === 'waits');
});
test('a program that comes later gets the port: the door looks at a slow pace and gives it up', onWindows, async () => {
  const port = await freePort(), a = ear({ port }, { ms: { again: 80, tell: 20, watch: 100 } }), send = await sender();
  await until('open', () => { void send(specs('A')[0]!, port); return a.now()?.is === 'there'; });
  const show = await other(port);
  await until('given up', () => a.now()?.is === 'taken');
  await reaches(show, port);
});

// ── the page *Sensor* ──
test('what arrives is listed while somebody looks, also what is no good for a floor, with how often in a second', () => {
  const g = createGate(), take = (l: Buffer[], t: number) => { for (const b of l) g.take(b, '127.0.0.1', t); };
  take(specs('A'), 0); assert.deepEqual(g.messages(0), [], 'nobody looks');
  g.listing(true); g.messages(0); take([...specs('A'), ...specs('A'), f('/other/thing', 2.5), encodeTyped('/a/word', [{ t: 's', v: 'hello' }])], 10);
  assert.deepEqual(g.messages(1000).map(m => [m.address, m.value, m.perSecond]), [['/A/specs/Scalex', '6', 2], ['/A/specs/Scaley', '3', 2], ['/a/word', 'hello', 1], ['/other/thing', '2.5', 1]]);
  take(Array.from({ length: 300 }, (_, k) => f(`/x/${k}`, 1)), 1100); assert.equal(g.messages(1100).length, MOST.lines);
  g.listing(false); g.listing(true); assert.deepEqual(g.messages(1200), [], 'it begins anew');
});
test('the page opens the door by itself, gets the list and the cards, chooses the place; a visit comes first', async () => {
  const port = await freePort(), other = await freePort(), places: Record<number, HearsPlace> = { 1: { port: other, card: null }, 2: { port: other, card: null } }, got: HearsTold[] = [];
  const d = createSensorDoor({ start, devices: () => [], placeOf: n => ({ place: places[n]!, chosen: false }), setPlace: (n, p) => { places[n] = p; }, cardList: () => [{ name: 'Card', address: '192.0.2.1' }], ms: { again: 80, tell: 20, send: 16, list: 20 }, wait: { look: 30, again: [50] }, give: m => { got.push(m); if (m.is === 'dots') d.hear({ do: 'got' }); } });
  ends.push(() => d.stop());
  const last = () => got.findLast(m => m.is === 'status') as Extract<HearsTold, { is: 'status' }> | undefined;
  d.hear({ do: 'hello' }); assert.equal(d.pid(), undefined);
  d.hear({ do: 'watch', n: 1, messages: true }); d.hear({ do: 'place', n: 1, place: { port, card: null } });
  await until('open at the chosen port', () => last()?.page?.place.port === port && last()!.now.is === 'waits');
  assert.deepEqual(last()!.page!.cards, [{ name: 'Card', address: '192.0.2.1' }]);
  const end = await program(port, () => 1);
  await until('heard and listed', () => last()?.now.is === 'there' && last()!.page!.messages!.some(m => m.address === '/SOL/blobs/blob0/tx' && m.value === '1'));
  // A show that hears elsewhere keeps the door; the page is told why its visit is not heard.
  d.hear({ do: 'need', needs: [{ n: 2, on: true, by: 'air' }] });
  await until('the show has it', () => /the show hears the sensor at another port/.test(last()?.other[1] ?? ''));
  d.hear({ do: 'need', needs: [] }); d.hear({ do: 'watch', n: null, messages: false });
  await until('closed', () => last()?.now.is === 'off' && !d.pid()); assert.equal(last()!.page, null); end();
});
