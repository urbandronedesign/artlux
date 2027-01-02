// Takes of the sensor (main/takes.ts, take-play.ts) with the real door and the real process that hears, only on 127.0.0.1 and free ports: what is recorded plays with the same
// people at the same places and the same taps, the files are those of ArtLux Show, and nothing from a file or a name leaves the folder of the takes.
import '../../packages/ix-map/test/hook.ts';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { createSocket } from 'node:dgram';
import type { Socket } from 'node:dgram';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { open, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encodeTyped } from '../../src/interactive/main/osc.js';
import { listContent } from '../../src/interactive/main/content.ts';
import { createHands } from '../../src/interactive/main/hands.ts';
import { createSensorDoor } from '../../src/interactive/main/hears.ts';
import type { HearsProcess } from '../../src/interactive/main/hears.ts';
import { createPlayer } from '../../src/interactive/main/take-play.ts';
import { createTakes, MOST_BYTES, readTake, takeName } from '../../src/interactive/main/takes.ts';
import type { TakesOptions } from '../../src/interactive/main/takes.ts';
import type { HandsAt, HearsTold, TakeRow } from '../../src/interactive/preload/hears.ts';
import type { TrackingSnapshot } from '@artlux/ix-puck';

// What ArtLux Show reads a take with. Named so that the stricter type check of this app does not follow it (see main/osc.js).
const SHOW = '../../packages/tracking/src/index.ts';
const { applySnapshot, frameAt, newBlobStore, parse } = await import(SHOW);

const ends: (() => unknown)[] = [];
after(async () => { for (const f of ends.reverse()) await f(); });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (what: string, f: () => unknown, ms = 20_000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) assert.fail(`never: ${what}`); await sleep(5); } };
const temp = () => { const d = mkdtempSync(join(tmpdir(), 'ix-takes-')); ends.push(() => rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })); return d; };
const holds = (port: number) => new Promise<Socket | null>(done => { const s = createSocket('udp4'); s.once('error', () => { s.close(); done(null); }); s.bind({ port, address: '127.0.0.1', exclusive: true }, () => done(s)); });
const release = (s: Socket) => new Promise<void>(r => s.close(() => r()));
const freePort = async () => { const s = (await holds(0))!, { port } = s.address(); await release(s); return port; };
const DEMO = join(import.meta.dirname, '../../examples/lidar-tracking/assets/tracking/demo.lblob');
const SHIM = 'data:text/javascript,process.parentPort={postMessage:m=>process.connected&&process.send(m),on:(n,f)=>process.on(n,d=>f({data:d}))}';
const start = (arg: string): HearsProcess => {
  const p = fork(join(import.meta.dirname, '../../src/interactive/main/hears.worker.ts'), [arg], { execArgv: ['--import', SHIM, '--import', new URL('../../packages/ix-map/test/hook.ts', import.meta.url).href], stdio: 'inherit' });
  p.on('error', () => {}); // EPIPE, as in app-hears.test.ts: a word to a process that has just died.
  ends.push(() => p.kill());
  return { pid: p.pid, postMessage: m => { if (p.connected) p.send(m as object); }, on: (n: 'message' | 'exit', f: (x: any) => void) => p.on(n, f), kill: () => p.kill() };
};

/** The door and the takes as main/index.ts joins them, and a window that keeps what it is told. */
function app(port: number, o: Partial<TakesOptions> = {}) {
  const dir = temp(), bin = join(dir, 'bin'), root = join(dir, 'piece');
  mkdirSync(root);
  const at = { root: root as string | null, open: 1, show: false };
  const dots: (TrackingSnapshot | null)[] = [], moments: HandsAt[] = [];
  let status: Extract<HearsTold, { is: 'status' }> | undefined;
  const takes = createTakes({ root: () => at.root, current: () => at.open, shows: () => at.show, ear: () => door, ms: { watch: 30, flush: 50 },
    trash: async p => { mkdirSync(bin, { recursive: true }); await rename(p, join(bin, String(readdirSync(bin).length))); }, ...o });
  const door = createSensorDoor({ takes, start, devices: () => [], placeOf: () => ({ place: { port, card: null }, chosen: false }), ms: { again: 80, tell: 20, send: 16 }, wait: { look: 30, again: [50] },
    give: m => { if (m.is === 'status') status = m; else { dots.push(m.snap); moments.push(...m.hands ?? []); door.hear({ do: 'got' }); } } });
  ends.push(async () => { await takes.stop(); await door.stop(); });
  door.hear({ do: 'hello' }); door.hear({ do: 'watch', n: 1, messages: false });
  const folder = join(root, 'assets', 'tracking');
  return { takes, door, at, dots, moments, root, folder, bin, status: () => status, files: () => (existsSync(folder) ? readdirSync(folder).sort() : []),
    list: async () => { const r = await takes.act(1, { do: 'list' }); assert.ok(r.ok); return r.takes!; } };
}

const f = (address: string, v: number) => encodeTyped(address, [{ t: 'f', v }]), i = (address: string, v: number) => encodeTyped(address, [{ t: 'i', v }]);
const specs = (s: string) => [f(`/${s}/specs/Scalex`, 5.825), f(`/${s}/specs/Scaley`, 3.125)];
const dot = (s: string, slot: number, id: number, x = 0, y = 0) => [i(`/${s}/blobs/blob${slot}/id`, id), f(`/${s}/blobs/blob${slot}/tx`, x), f(`/${s}/blobs/blob${slot}/ty`, y)];
/** A tracking program: the wall first, then a person of two dots on the floor, 25 times a second. `hand`: where the one hand is. */
async function program(port: number) {
  const s = (await holds(0))!, is = { x: 1.5, hand: null as [number, number] | null, silent: false };
  const t = setInterval(() => { if (is.silent) return; for (const b of [...specs('MUR'), ...dot('MUR', 0, is.hand ? 1 : 0, ...is.hand ?? []), ...specs('SOL'), ...dot('SOL', 0, 3, is.x, 0.9), ...dot('SOL', 1, 4, is.x + 0.2, 0.9)]) s.send(b, port, '127.0.0.1'); }, 40);
  const end = () => { clearInterval(t); try { s.close(); } catch { /* Closed. */ } };
  ends.push(end);
  return { is, end };
}
/** Every hand that came, where it came down, and whether it was lifted: what a tap is made of. */
function taps(l: HandsAt[]) {
  const all = new Map<number, { x: number; y: number; lifted: boolean }>();
  for (const m of l) { for (const h of m.hands) if (h.surface === 'MUR' && !all.has(h.n)) all.set(h.n, { x: h.x, y: h.y, lifted: false }); for (const n of m.ups) if (all.has(n)) all.get(n)!.lifted = true; }
  return [...all.values()];
}
/** Where the person on the floor has stood, to 1 cm. */
const stood = (l: (TrackingSnapshot | null)[]) => [...new Set(l.flatMap(s => s?.surfaces.find(x => x.surface === 'SOL')?.blobs.filter(b => b.slot === 0).map(b => b.tx.toFixed(2)) ?? []))];

test('recorded and played: the same dots at the same places and the same taps, and the port is closed meanwhile', async () => {
  const port = await freePort(), a = app(port), send = await program(port);
  await until('heard', () => a.status()?.now.is === 'there');
  assert.ok((await a.takes.act(1, { do: 'record' })).ok); assert.ok(a.status()!.take!.rec);
  // The page is left: a take that is recorded or played keeps the door open.
  a.door.hear({ do: 'watch', n: null, messages: false });
  const from = a.moments.length, was = a.dots.length;
  const tap = async (at: [number, number]) => { const n = taps(a.moments.slice(from)).filter(t => t.lifted).length; send.is.hand = at; await sleep(300); send.is.hand = null; await until('lifted', () => taps(a.moments.slice(from)).filter(t => t.lifted).length > n); };
  await sleep(150); await tap([-1.5, 0.5]); send.is.x = -1; await sleep(200); await tap([1, -0.5]);
  // A hand whose sensor goes silent is lost: no tap, live and played.
  send.is.hand = [0, 0]; await until('a third hand', () => taps(a.moments.slice(from)).length === 3); send.is.silent = true; await until('nobody', () => a.dots.at(-1) === null); await sleep(150);
  const live = taps(a.moments.slice(from)), places = stood(a.dots.slice(was));
  assert.deepEqual(live.map(t => t.lifted), [true, true, false]); assert.deepEqual(places, ['1.50', '-1.00']);
  assert.ok((await a.takes.act(1, { do: 'keep' })).ok);
  assert.equal(a.status()!.take!.said, 'Kept as Take 1.'); assert.deepEqual(a.files(), ['Take 1.lblob']);
  const [row] = await a.list(); assert.ok(row!.seconds > 1 && row!.curve.some(n => n === 3) && !row!.wrong, JSON.stringify(row));

  // The sensor goes on to say something else: the take stands in for it, and the port is free for another program.
  send.is.silent = false; send.is.x = 2.5; send.is.hand = [2, 1]; await sleep(300);
  // As from the page: the sensor is heard live, with a hand on the wall, when Play is pressed.
  a.door.hear({ do: 'watch', n: 1, messages: false }); await until('live again', () => a.status()!.now.is === 'there' && a.status()!.now.surfaces.some(s => s.surface === 'MUR' && s.dots === 1));
  const nowThere = () => a.moments.at(-1)?.hands.find(h => h.surface === 'MUR' && h.x > 1.9);
  await until('the live hand', nowThere); const live2 = nowThere()!.n;
  const then = a.moments.length, after = a.dots.length;
  assert.ok((await a.takes.act(1, { do: 'play', name: 'Take 1' })).ok);
  await until('playing', () => a.status()!.now.play !== undefined);
  const other = await (async () => { for (let k = 0; k < 100; k++) { const s = await holds(port); if (s) return s; await sleep(20); } return null; })(); assert.ok(other, 'the port is closed while a take plays'); await release(other);
  send.end();
  // The first moment takes away who was there live, without a tap.
  await until('the three hands again', () => taps(a.moments.slice(then)).filter(t => t.x < 1.9).length === 3, 30_000);
  await until('the round is over', () => a.dots.at(-1) === null, 30_000);
  const played = taps(a.moments.slice(then)).filter(t => t.x < 1.9).slice(0, 3);
  assert.ok(a.moments.slice(then).every(m => !m.ups.includes(live2)), 'who was there live is not tapped by the take');
  assert.deepEqual(played.map(t => t.lifted), [true, true, false]);
  for (const [k, t] of played.entries()) assert.ok(Math.hypot(t.x - live[k]!.x, t.y - live[k]!.y) < 0.02, `${k}: ${JSON.stringify(t)} ${JSON.stringify(live[k])}`);
  assert.deepEqual(stood(a.dots.slice(after)).filter(x => x !== '2.50'), places);
  // Over and over, and one can jump.
  const rounds = taps(a.moments.slice(then)).length; await until('again', () => taps(a.moments.slice(then)).length > rounds, 30_000);
  await a.takes.act(1, { do: 'seek', at: 0 }); await until('at the start', () => a.status()!.now.play! < 0.6);

  // A show begins: the take ends, and the sensor is heard again.
  a.at.show = true; await until('ended', () => a.status()!.take!.play === null);
  await until('the sensor again', () => a.status()!.now.play === undefined && a.status()!.now.is === 'waits');
  const no = await a.takes.act(1, { do: 'play', name: 'Take 1' }); assert.ok(!no.ok && /show plays/.test(no.reason));
  a.at.show = false; const s2 = await program(port); s2.is.x = 0.7; await until('live', () => stood(a.dots.slice(-3)).includes('0.70')); s2.end();

  // Show reads it: its own reader, and its own store.
  const take = parse(readFileSync(join(a.folder, 'Take 1.lblob')))!, store = newBlobStore();
  assert.equal(take.version, 1); assert.equal(take.duration, row!.seconds); assert.ok(take.frames.length > 20);
  applySnapshot(store, frameAt(take, 0.1), 5); assert.deepEqual([store.get('SOL')!.blobs.size, store.get('SOL')!.scaleX], [2, 5.825]);
});

test('a hand that is lifted taps in a take too, when its surface says nothing after it', () => {
  // The sender said "no dot" at 190 ms, the image was taken at 200 ms, and the wall was quiet from then on. The turns of the replay fall as those of the door: every 16 ms.
  const wall = (t: number, heard: number, there: boolean) => ({ t: t / 1000, snap: { surfaces: [{ surface: 'MUR', scaleX: 6, scaleY: 3, heard, blobs: there ? [{ slot: 0, id: 1, tx: 1, ty: 0, u: 0, v: 0, updatedAt: heard }] : [] }] } });
  const player = createPlayer([wall(0, 0, true), wall(50, 40, true), wall(100, 90, true), wall(200, 190, false), wall(900, 190, false)], 1000), hands = createHands(1), log: HandsAt[] = [];
  for (let now = 1000; now < 1800; now += 16) { player.step(now); hands.step(now, player.snap, player.heard); log.push(...hands.take()); }
  assert.deepEqual(taps(log).map(t => t.lifted), [true]);
});

test('the take of ArtLux Show is brought in and plays; broken, cut off and too large ones are refused and nothing is copied', async () => {
  const a = app(await freePort()), bytes = readFileSync(DEMO), give = temp();
  const put = (name: string, b: Uint8Array | string) => { const p = join(give, name); writeFileSync(p, b); return p; };
  const no = async (from: string, why: RegExp) => { const r = await a.takes.act(1, { do: 'bring', from }); assert.ok(!r.ok && why.test(r.reason), JSON.stringify(r)); };
  await no(put('cut.lblob', bytes.subarray(0, bytes.length / 2)), /not a take, or it is damaged/);
  await no(put('large.lblob', Buffer.alloc(51e6, '{')), /larger than 50 MB/);
  await no(put('words.lblob', '{"version":1,"frames":[{"t":0,"snap":{"surfaces":[{"surface":"SOL","scaleX":"5","scaleY":3,"blobs":[]}]}}]}'), /damaged/);
  await no(put('back.lblob', '{"version":1,"frames":[{"t":1,"snap":{"surfaces":[]}},{"t":0,"snap":{"surfaces":[]}}]}'), /damaged/);
  await no(put('other.txt', 'x'), /ends with \.lblob/);
  assert.deepEqual(a.files(), []);
  assert.deepEqual(await a.takes.act(1, { do: 'bring', from: DEMO }), { ok: true, name: 'demo' });
  assert.deepEqual(await a.takes.act(1, { do: 'bring', from: DEMO }), { ok: true, name: 'demo 2' });
  assert.deepEqual(a.files(), ['demo 2.lblob', 'demo.lblob']);
  assert.deepEqual((await a.list()).map(r => [r.name, r.seconds > 17 && r.seconds <= 18, r.curve.length]), [['demo', true, 60], ['demo 2', true, 60]]);
  assert.ok((await a.takes.act(1, { do: 'play', name: 'demo' })).ok);
  await until('its people', () => a.dots.at(-1)?.surfaces.find(s => s.surface === 'SOL')?.blobs.length);
  await a.takes.act(1, { do: 'stop' }); await until('over', () => a.status()!.take!.play === null);
  // One that lies there by hand appears, a damaged one with its word.
  writeFileSync(join(a.folder, 'by hand.lblob'), bytes); writeFileSync(join(a.folder, 'torn.lblob'), bytes.subarray(0, 99));
  assert.deepEqual((await a.list()).map(r => [r.name, !!r.wrong]), [['by hand', false], ['demo', false], ['demo 2', false], ['torn', true]]);
  const torn = await a.takes.act(1, { do: 'play', name: 'torn' }); assert.ok(!torn.ok && /damaged/.test(torn.reason));
  assert.equal(readTake(Buffer.alloc(MOST_BYTES + 1)), null);
  // The page *Content* shows no empty folder for them.
  assert.deepEqual((await listContent(a.root)).folders, []);
});

test('a name never leaves the folder of the takes; rename and remove', async () => {
  const a = app(await freePort()); await a.takes.act(1, { do: 'bring', from: DEMO });
  for (const bad of ['', '..', '../x', 'a/b', 'a\\b', 'C:', 'con', 'NUL.1', 'com1', ' x', 'x.', 'x '.repeat(50), 'a\nb']) assert.equal(takeName(bad), false, bad);
  assert.equal(takeName('Floor, morning 2'), true);
  writeFileSync(join(a.root, 'assets', 'mine.lblob'), 'keep');
  for (const act of [{ do: 'play', name: '../mine' }, { do: 'remove', name: '../mine' }, { do: 'rename', name: '../mine', to: 'x' }, { do: 'rename', name: 'demo', to: '../../x' }, { do: 'rename', name: 'demo', to: 'con' }] as const) { const r = await a.takes.act(1, act); assert.ok(!r.ok && /letters/.test(r.reason), JSON.stringify([act, r])); }
  assert.equal(readFileSync(join(a.root, 'assets', 'mine.lblob'), 'utf8'), 'keep');
  await a.takes.act(1, { do: 'bring', from: DEMO });
  const taken = await a.takes.act(1, { do: 'rename', name: 'demo', to: 'DEMO 2' }); assert.ok(!taken.ok && /already/.test(taken.reason));
  assert.ok((await a.takes.act(1, { do: 'rename', name: 'demo', to: 'Morning' })).ok); assert.deepEqual(a.files(), ['Morning.lblob', 'demo 2.lblob']);
  assert.ok((await a.takes.act(1, { do: 'remove', name: 'Morning' })).ok); assert.deepEqual(a.files(), ['demo 2.lblob']); assert.equal(readdirSync(a.bin).length, 1);
});

test('the folder of the takes as a link to another place is not followed', async () => {
  const a = app(await freePort()), outside = temp(); writeFileSync(join(outside, 'x.lblob'), readFileSync(DEMO));
  mkdirSync(join(a.root, 'assets')); symlinkSync(outside, a.folder, 'junction');
  for (const act of [{ do: 'list' }, { do: 'record' }, { do: 'remove', name: 'x' }, { do: 'bring', from: DEMO }] as const) { const r = await a.takes.act(1, act); assert.ok(!r.ok && /outside/.test(r.reason), JSON.stringify([act.do, r])); }
  assert.deepEqual(readdirSync(outside), ['x.lblob']);
});

/** An image as the door's process gives it. */
const image = (t: number, blobs = 1) => ({ t, snap: { surfaces: [{ surface: 'SOL', scaleX: 5, scaleY: 3, heard: t * 1000, blobs: Array.from({ length: blobs }, (_, k) => ({ slot: k, id: k + 1, tx: 1, ty: 0, u: 0.5, v: 0.5, updatedAt: t * 1000 })) }] } });

test('a project that was never saved; nothing heard; thrown away; another project opened', async () => {
  const a = app(await freePort());
  a.at.root = null; assert.deepEqual(await a.takes.act(1, { do: 'record' }), { ok: false, reason: 'Save the project first.' }); assert.deepEqual(await a.list(), []); a.at.root = a.root;
  await a.takes.act(1, { do: 'record' }); await a.takes.act(1, { do: 'keep' }); assert.match(a.takes.told().said!, /Nothing was heard/); assert.deepEqual(a.files(), []);
  await a.takes.act(1, { do: 'record' }); a.takes.frame(image(0.01)); await a.takes.act(1, { do: 'drop' }); assert.deepEqual(a.files(), []);
  await a.takes.act(1, { do: 'record' }); a.takes.frame(image(0.01)); a.at.open = 2; await until('kept', () => a.takes.told().said === 'The project changed: kept as Take 1.');
  assert.deepEqual(a.files(), ['Take 1.lblob']); assert.equal(a.takes.holds(), null);
});

test('it stops by itself at so many minutes or MB, and keeps', async () => {
  const short = app(await freePort(), { most: { ms: 200 } });
  await short.takes.act(1, { do: 'record' }); short.takes.frame(image(0.01));
  await until('stopped', () => /It stopped at .*: kept as Take 1\./.test(short.takes.told().said ?? ''));
  const [t] = await short.list(); assert.equal(t!.seconds, 0.2);
  const small = app(await freePort(), { most: { bytes: 20_000 } });
  await small.takes.act(1, { do: 'record' }); for (let k = 0; k < 500 && small.takes.told().rec; k++) small.takes.frame(image(k / 1000, 4));
  await until('stopped', () => /kept as Take 1/.test(small.takes.told().said ?? ''));
  assert.ok(readFileSync(join(small.folder, 'Take 1.lblob')).length <= 20_000); assert.deepEqual(small.files(), ['Take 1.lblob']);
});

test('a disk that gets full: what is whole is kept, or nothing, and never a broken take', async () => {
  for (const room of [100, 2000]) {
    let free = room;
    const a = app(await freePort(), { open: async p => { const h = await open(p, 'wx'); return { close: () => h.close(), truncate: n => h.truncate(n),
      write: (async (b: Buffer, from: number, n: number, at: number) => { if (n > free && !b.toString().startsWith(']')) throw Object.assign(new Error('full'), { code: 'ENOSPC' }); free -= n; return h.write(b, from, n, at); }) as never }; } });
    await a.takes.act(1, { do: 'record' });
    for (let k = 0; k < 40; k++) { a.takes.frame(image(k / 100)); await sleep(10); }
    await until('said', () => /The disk is full/.test(a.takes.told().said ?? ''));
    if (room === 100) { assert.match(a.takes.told().said!, /no take was kept/); assert.deepEqual(a.files(), []); }
    else { assert.match(a.takes.told().said!, /kept as Take 1/); assert.deepEqual(a.files(), ['Take 1.lblob']); assert.ok(!(await a.list())[0]!.wrong); }
  }
});

test('an app that is killed while it records leaves no broken take, and its rest is cleared away at the next recording', async () => {
  const a = app(await freePort()), dead = app(await freePort());
  await dead.takes.act(1, { do: 'record' }); dead.takes.frame(image(0.01)); await until('on the disk', () => dead.files().some(n => readFileSync(join(dead.folder, n)).length > 100));
  // As it lies after a power cut: nobody has ended it.
  const [rest] = dead.files(); mkdirSync(a.folder, { recursive: true }); writeFileSync(join(a.folder, rest!), readFileSync(join(dead.folder, rest!)));
  assert.match(rest!, /^\.take-.*\.part$/); assert.deepEqual(await a.list(), [] as TakeRow[]);
  const old = new Date(Date.now() - 120_000); utimesSync(join(a.folder, rest!), old, old);
  await a.takes.act(1, { do: 'record' }); assert.ok(!a.files().includes(rest!)); await a.takes.act(1, { do: 'drop' });
  // The app ends while it records: it is kept.
  await dead.takes.stop(); assert.deepEqual(dead.files(), ['Take 1.lblob']);
});
