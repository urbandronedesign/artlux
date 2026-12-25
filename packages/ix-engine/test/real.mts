// By hand, with the REAL engine: node packages/ix-engine/test/real.mts [path of artlux-engine.exe]   (or ARTLUX_ENGINE; about a minute)
//               node packages/ix-engine/test/real.mts cases [path]   the bad days: broken and replaced files, lamps that move, dark (half a minute)
// Opens no window (no screen has a display) and sends only to 127.0.0.1, on a free port that is not Art-Net's.
// The picture is read back through the engine's bake: the same drawing as for a window, written to a small film that ffmpeg reads.
import { spawn, spawnSync } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import dgram from 'node:dgram';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';
import type { Layer, Output, Project, RoomFrame } from '@artlux/ix-contracts';
import { toUniverses } from '@artlux/ix-room';
import { frameToEngine, mediaIn, startEngine, startMemory, startRoomEngine, toEngine } from '../src/index.ts';
import type { Child, EngineEvent, EngineOptions } from '../src/index.ts';

process.env.ARTLUX_NVWARP_PRETEND = '1'; delete process.env.ARTLUX_ENGINE_HOLD;
const cases = process.argv[2] === 'cases', exe = process.argv[cases ? 3 : 2] ?? process.env.ARTLUX_ENGINE ?? fileURLToPath(new URL('../../../engine/target/release/artlux-engine.exe', import.meta.url));
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const until = async (f: () => boolean, ms: number) => { const t = performance.now(); while (!f() && performance.now() - t < ms) await sleep(5); return f() ? performance.now() - t : NaN; };
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const fast = (path: string, args: string[]) => spawn(path, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }) as unknown as Child;
const project = (outputs: Record<string, Output>): Project => ({ format: 1, name: 't', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs } });

if (process.argv[2] === 'orphan') {   // a parent that is killed while its engine hangs
  startEngine({ path: process.argv[3]!, spawn: fast, greet: () => [], on: e => { if (e.kind === 'state' && e.state === 'up') console.log(e.pid); } }).start();
  await sleep(60_000); process.exit();
}
if (process.argv[2] === 'window') {   // OPENS A FULL SCREEN: node test/real.mts window <engine> <folder with assets/a.mp4 and b.mp4> <x,y,width,height of a free display>
  const [x, y, width, height] = process.argv[5]!.split(',').map(Number) as [number, number, number, number], p = project({ wall: { kind: 'screen', name: 'Wall', width, height } });
  const r = startRoomEngine({ path: process.argv[3]!, folder: process.argv[4]!, displays: { wall: { x, y, width, height } }, on: e => console.log(e) }), t0 = performance.now();
  for (let k = 0; performance.now() - t0 < 60_000;) {
    const t = performance.now() - t0; k = Math.floor(t / 600);
    const what: Layer[] = k % 3 === 1 ? [{ key: 'fill:one', picture: { kind: 'fill', colour: { r: 1, g: 1, b: 0 } }, opacity: 1 }] : [{ key: `film:${k}`, picture: { kind: 'film', player: `${k}`, file: `assets/${k % 3 ? 'b' : 'a'}.mp4`, time: t % 600, playing: true }, opacity: 1 }];
    r.show(p, { t, screens: { wall: what }, strips: {}, problems: [] }); await sleep(16);
  }
  console.log(r.engine.stats); await r.stop(); process.exit();
}
let bad = 0;
const ok = (good: boolean, text: string) => { if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`); };
const dir = mkdtempSync(join(tmpdir(), 'ix-engine-')), assets = join(dir, 'assets');
mkdirSync(assets);
const ff = (...a: string[]) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a]); if (r.status) throw new Error(String(r.stderr)); return r.stdout; };
// The brightness tells the time of the film (50 + the number of the image), the tint tells which film.
const make = (name: string, cb: number, cr: number, size: string, ...codec: string[]) => ff('-f', 'lavfi', '-i', `color=black:s=${size}:r=30:d=4,format=yuv444p,geq=lum=50+N:cb=${cb}:cr=${cr}`, ...codec, join(assets, name));
const h264 = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
make('a.mp4', 90, 180, '1280x720', ...h264); make('b.mp4', 180, 90, '1280x720', ...h264); make('hap.mov', 90, 90, '640x360', '-c:v', 'hap', '-format', 'hap');
ff('-f', 'lavfi', '-i', 'color=white@0.5:s=64x64,format=rgba', '-frames:v', '1', join(assets, 'half.png'));
ff('-f', 'lavfi', '-i', 'testsrc2=s=3840x2160:r=30:d=6', ...h264, join(assets, 'big.mp4'));
// Well formed, with nonsense for pixels: our look finds nothing wrong, only the engine does.
const piece = (type: string, b: Buffer) => { const x = Buffer.concat([Buffer.from(type), b]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(b.length); c.writeUInt32BE(crc32(x)); return Buffer.concat([n, x, c]); };
for (const n of ['broken', 'broken2', 'broken3']) writeFileSync(join(assets, `${n}.png`), Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), piece('IHDR', Buffer.from('00000040000000400806000000', 'hex')), piece('IDAT', Buffer.alloc(60, 7)), piece('IEND', Buffer.alloc(0))]));
const film = (file: string, player: string, time: number, opacity = 1): Layer => ({ key: `film:${player}`, picture: { kind: 'film', player, file: `assets/${file}`, time, playing: true }, opacity });
const fill = (r: number, g: number, b: number, opacity = 1): Layer => ({ key: 'fill:one', picture: { kind: 'fill', colour: { r, g, b } }, opacity });
const image = (file: string, opacity = 1): Layer => ({ key: `image:${file}`, picture: { kind: 'image', file: `assets/${file}` }, opacity });

// ── 1. strips: the bytes on the wire are ours; then the engine is killed, hangs, stalls, and comes back ──
const got = new Map<number, Buffer>(), udp = dgram.createSocket('udp4'); let packets = 0;
await new Promise<void>(r => udp.bind(0, '127.0.0.1', r));
const port = udp.address().port;
if (port === 6454) throw new Error('that is the port of real lamps');
udp.on('message', m => { if (m.toString('latin1', 0, 7) === 'Art-Net' && m.readUInt16LE(8) === 0x5000) { packets++; got.set(m.readUInt16LE(14), Buffer.from(m.subarray(18))); } });
const strip = (count: number, universe: number, channel: number): Extract<Output, { kind: 'strip' }> => ({ kind: 'strip', name: 's', count, host: '127.0.0.1', universe, channel, order: 'grb', protocol: 'artnet' });
const strips = { a: strip(120, 0, 1), b: strip(400, 1, 100), c: strip(20, 0, 400) };
const wall: Output = { kind: 'screen', name: 'Wall', width: 1920, height: 1080 };
let seed = 7; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
const bytes = () => Object.fromEntries(Object.entries(strips).map(([id, s]) => [id, Array.from({ length: s.count * 3 }, () => Math.floor(rnd() * 256))]));
const same = (want: Record<string, number[]>) => Object.entries(strips).every(([id, s]) => toUniverses(s, want[id]!).every(u => { const b = got.get(u.universe); return !!b && u.bytes.every((x, i) => b[u.start - 1 + i] === x); }));
const is = (kind: string, [r, g, b]: number[]) => kind === 'a' ? r! > b! + 30 && g! < r! : kind === 'b' ? b! > r! + 30 : r! > 200 && g! > 200 && b! < 60;
if (cases) {
  const box2 = new Map<number, Buffer>(), udp2 = dgram.createSocket('udp4'); let at2 = 0; await new Promise<void>(r => udp2.bind(port, '127.0.0.2', r));
  udp2.on('message', m => { at2 = performance.now(); box2.set(m.readUInt16LE(14), Buffer.from(m.subarray(18))); });
  const one = strip(10, 0, 1), P = (host = '127.0.0.1', width = 1920) => project({ s: { ...one, host }, wall: { ...wall, width } as Output });
  const play = () => {
    const x = { p: P(), layers: [] as Layer[], level: 50, problems: [] as string[], heard: [] as EngineEvent[] }, r = startRoomEngine({ path: exe, folder: dir, artnetPort: port, on: e => { x.heard.push(e); } }), t0 = performance.now();
    const go = setInterval(() => { x.problems = r.show(x.p, { t: performance.now() - t0, screens: { wall: x.layers }, strips: { s: new Array<number>(30).fill(x.level) }, problems: [] }).map(y => y.text); }, 16);
    return Object.assign(x, { r, end: async (dark = false) => { await r.stop({ dark }); clearInterval(go); }, follow: async (level: number, box = got) => { x.level = level; return until(() => box.get(0)?.[0] === level, 15_000); } });
  };
  const x = play(); x.layers = [image('broken.png'), image('broken2.png'), image('broken3.png')];
  let ms = await x.follow(60); ok(ms < 6000 && x.problems.length === 3, `three broken images from the start: lamps after ${ms.toFixed(0)} ms, ${x.problems.length} left out`);
  for (const [i, n] of ['later1', 'later2', 'later3'].entries()) { copyFileSync(join(assets, 'broken.png'), join(assets, `${n}.png`)); x.layers = [...x.layers, image(`${n}.png`)]; await sleep(50); ms = await x.follow(70 + i); ok(ms < 3500, `a broken image comes later, number ${i + 1}: lamps follow again after ${ms.toFixed(0)} ms`); }
  x.layers = [fill(1, 0, 0)]; x.p = P('127.0.0.2'); ms = await x.follow(90, box2); await sleep(300); ok(got.get(0)![0] === 0, `a strip moves to another box: lit there after ${ms.toFixed(0)} ms, the old one is dark`);
  await sleep(1200); packets = 0; x.p = project({ wall }); await sleep(300); ok(packets === 0 && box2.get(0)![0] === 0, 'a strip is taken away: dark, and the box before it hears nothing'); await sleep(1500); ok(performance.now() - at2 > 400, `then nothing: last packet ${(performance.now() - at2).toFixed(0)} ms ago`);
  x.p = P('127.0.0.1', 10_000); await x.follow(95); ok(x.r.engine.state === 'up' && x.problems.some(y => y.includes('10000')), 'a screen 10000 pixels wide is refused, lamps go on');
  x.p = P(); await x.follow(100); const pid = x.r.engine.pid!; process.kill(pid); await until(() => x.r.engine.pid !== pid, 3000); await x.end(true); await sleep(50); ok(got.get(0)![0] === 0 && x.r.engine.pid === null, 'stop({ dark }) while the engine starts again: dark');
  const y = play(); y.layers = [fill(1, 0, 0)]; await y.follow(110); await y.end(true); await sleep(50); ok(got.get(0)![0] === 0, 'stop({ dark }) while the app goes on with show(): dark');
  // Out of a fade, by pixels: at 1 % and at half, then a new film. The old one must not flash up.
  for (const o of [0, 0.5]) {
    const s = await record(`out${o}`, 150, undefined, i => ({ what: '', layers: [i < 90 ? film('a.mp4', 'out', i * 1000 / 60, i < 60 ? 1 : Math.max(o || 0.01, 1 - (i - 60) / 28)) : film('b.mp4', 'in', (i - 90) * 1000 / 60)] }));
    const held = s[89]!.rgb[0], most = Math.max(...s.slice(90).map(q => q.rgb[0])); ok(s[55]!.rgb[0] > 60 && most <= Math.max(held, s.at(-1)!.rgb[0]) + 6 && is('b', s.at(-1)!.rgb), `a film at ${o || 0.01} of its light, then another: red ${s[55]!.rgb[0]} before the fade, ${held} after it, never above ${most} from then on`);
  }
  // A file that is replaced while it is shown: seen by the picture, read back.
  for (const [kind, name, l] of [['png', 'red', () => image('v.png')], ['mp4', 'red', (t: number) => film('v.mp4', 'v', t % 3000)]] as const) {
    for (const c of ['red', 'blue']) ff('-f', 'lavfi', '-i', `color=${c}:s=640x360:r=30:d=4`, ...kind === 'mp4' ? h264 : ['-frames:v', '1'], join(assets, `${c}.${kind}`));
    copyFileSync(join(assets, `${name}.${kind}`), join(assets, `v.${kind}`)); let how = 'renamed over';
    const s = await record(`swap-${kind}`, 420, undefined, i => { if (i === 120) { copyFileSync(join(assets, `blue.${kind}`), join(assets, 'tmp')); try { renameSync(join(assets, 'tmp'), join(assets, `v.${kind}`)); } catch { how = 'copied over'; copyFileSync(join(assets, `blue.${kind}`), join(assets, `v.${kind}`)); } } return { what: '', layers: [l(i * 1000 / 60)] }; });
    const blue = s.findIndex((q, i) => i > 120 && q.rgb[2] > 200 && q.rgb[0] < 40), black = s.slice(60).filter(q => Math.max(...q.rgb) < 45).length;
    ok(s[110]!.rgb[0] > 200 && blue > 0 && black === 0 && s.at(-1)!.rgb[2] > 200, `${kind} replaced (${how}): the new one after ${((blue - 120) / 60).toFixed(1)} s, ${black} black images`);
  }
  udp.close(); udp2.close(); await sleep(300); try { rmSync(dir, { recursive: true, force: true }); } catch { /* left in temp */ }
  console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
}
const events: EngineEvent[] = [], hang = join(dir, 'hang'), stall = join(dir, 'stall');
process.env.ARTLUX_ENGINE_TEST_STALL_FILE = stall; process.env.ARTLUX_ENGINE_TEST_HANG_FILE = hang;
const room = startRoomEngine({ path: exe, folder: dir, artnetPort: port, on: e => { events.push(e); if (process.env.IX_SHOW) console.log(e); } });
const p1 = project({ ...strips, wall });
let want = bytes(), layers: Layer[] = [fill(1, 0, 0)], problems: string[] = [], t = 0;
const loop = setInterval(() => { t += 16; problems = room.show(p1, { t, screens: { wall: layers }, strips: want, problems: [] }).map(x => x.text); }, 16);
ok(!Number.isNaN(await until(() => same(want), 15_000)), 'the first bytes arrive');
let right = 0, worst = 0;
for (let i = 0; i < 50; i++) { want = bytes(); const ms = await until(() => same(want), 1000); if (!Number.isNaN(ms)) { right++; worst = Math.max(worst, ms); } }
ok(right === 50, `strips: ${right} of 50 random frames (540 lights, 4 universes) arrive byte for byte, the slowest after ${worst.toFixed(0)} ms, engine pace 44/s`);
const again = async (what: string, hurt: () => void, limit: number) => {
  const pid = room.engine.pid!; hurt();
  const down = await until(() => room.engine.pid !== pid, limit); want = bytes();
  const back = await until(() => same(want), 20_000);
  ok(!Number.isNaN(back) && !alive(pid), `${what}: noticed after ${down.toFixed(0)} ms, lamps right again ${back.toFixed(0)} ms later, old process gone`);
};
await again('killed', () => process.kill(room.engine.pid!), 5000);
await again('the drawing stalls', () => writeFileSync(stall, ''), 10_000);
writeFileSync(hang, ''); await again('killed, and the next one hangs', () => process.kill(room.engine.pid!), 5000);
// The fourth death within a minute: now it rests, unless somebody switches it off and on.
const hung = room.engine.pid!; ok(!Number.isNaN(await until(() => room.engine.pid === null, 15_000)) && !alive(hung) && events.some(e => e.kind === 'state' && /again in 60 s/.test(e.text)), 'the one that hung is stopped, and after so many deaths the next one waits a minute');
await room.engine.stop(); room.engine.start(); ok(!Number.isNaN(await until(() => room.engine.state === 'up', 10_000)), 'switched off and on: it starts at once');
// A file that passes our look but not the engine's: without care it stops every lamp.
layers = [fill(1, 0, 0), image('broken.png', 0.5)]; await until(() => problems.some(x => x.includes('broken.png')), 5000);
want = bytes(); ok(!Number.isNaN(await until(() => same(want), 5000)), `a broken image is left out and the lamps go on: "${problems.find(x => x.includes('broken.png'))?.slice(0, 90)}"`);

// ── 2. 4K, live: two films in a mix, on one screen ──
layers = [film('big.mp4', '9/big/1', 0), film('big.mp4', '9/big/2', 0, 0)]; await sleep(1500);
const s0 = { ...room.engine.stats }, from = performance.now(); clearInterval(loop);
const big = project({ ...strips, wall: { ...wall, width: 3840, height: 2160 } as Output });
for (let i = 0; i < 300; i++) { const ms = i * 1000 / 60; room.show(big, { t: ms, screens: { wall: [film('big.mp4', '9/big/1', ms), film('big.mp4', '9/big/2', ms + 500, 0.5 + Math.sin(i / 20) / 2)] }, strips: want, problems: [] }); while (performance.now() - from < (i + 1) * 1000 / 60) await sleep(1); }
const drawn = room.engine.stats.frames - s0.frames, lost = room.engine.stats.dropped - s0.dropped;
ok(drawn >= 290, `two 4K films mixed on a 4K screen, no window: ${drawn} of 300 frames drawn in 5 s, ${lost} skipped`);
await room.stop({ dark: true }); await sleep(50);
ok([...got.values()].every(b => b.every(x => x === 0)), 'stop({ dark }) leaves every lamp at 0');
ok(room.engine.pid === null, 'stop: the process is gone'); packets = 0; await sleep(1200); ok(packets === 0, 'nothing on the wire after stop');

// ── 3. pictures: read back ──
interface Shot { at: number; from: number; rgb: [number, number, number]; what: string }
async function record(name: string, count: number, settleMs: number | undefined, plan: (i: number) => { layers: Layer[]; what: string }): Promise<Shot[]> {
  let raw: ChildProcess | null = null, req = 0; const answers = new Map<number, (m: { ok: boolean; error?: string }) => void>(), out = join(dir, `${name}.mp4`);
  const opt: EngineOptions = { media: mediaIn(dir, () => performance.now()), ...settleMs !== undefined && { settleMs } }, p = project({ wall }), base = toEngine(p, opt);
  let up = false;
  const eng = startEngine({ path: exe, greet: () => [base.output], on: e => { up ||= e.kind === 'state' && e.state === 'up'; if (e.kind === 'failed') console.log('     ', e.text); if (process.env.IX_LOG && e.kind === 'state' && e.state === 'off') console.log(eng.log().join('\n')); }, spawn: (a, b) => { const c = fast(a, b); raw = c as unknown as ChildProcess; let rest = ''; raw.stdout!.on('data', (d: Buffer) => { const l = (rest + d).split('\n'); rest = l.pop()!; for (const x of l) if (x.includes('"bake"')) { const m = JSON.parse(x); answers.get(m.req)?.(m); } }); return c; } });
  eng.start(); await until(() => up, 10_000);
  const ask = async (m: object) => { const id = ++req; const a = new Promise<{ ok: boolean; error?: string }>(r => answers.set(id, r)); eng.send({ ...m, req: id }); const r = await a; if (!r.ok) throw new Error(r.error); };
  let mem = startMemory(), begun = false; const shots: Omit<Shot, 'rgb'>[] = [], t0 = performance.now();
  for (let i = 0; i < count; i++) {
    const { layers, what } = plan(i), f: RoomFrame = { t: i * 1000 / 60, screens: { wall: layers }, strips: {}, problems: [] }, m = frameToEngine(base, mem, f, performance.now(), opt);
    mem = m.memory; if (m.doc) eng.send(m.doc);
    if (!begun) { begun = true; await ask({ type: 'bakeBegin', surface: 'screen:wall', path: out, w: 320, h: 180, fps: 60, bitrate: 8_000_000, audio: false }); }
    const a = performance.now(); await ask({ type: 'bakeFrame', tick: { ...m.tick, ph: 0 } }); shots.push({ at: performance.now() - t0, from: performance.now() - a, what });
    while (performance.now() - t0 < (i + 1) * 1000 / 60) await sleep(1);
  }
  await ask({ type: 'bakeEnd' }); await eng.stop();
  const px = ff('-i', out, '-vf', 'scale=1:1:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-').subarray(0), n = px.length / 3;
  if (n !== count) ok(false, `${name}: ${n} images for ${count} frames`);
  return shots.map((s, i) => ({ ...s, rgb: [px[i * 3]!, px[i * 3 + 1]!, px[i * 3 + 2]!] }));
}
// Every change makes a NEW player, as a block that starts again does: the film is opened each time.
const EVERY = 24, kinds = ['a', 'fill', 'b'] as const;
// The first film of a new engine takes about 0.4 s, and there is nothing before it: a colour and that first film come before the count.
const LEAD = 96;
const changes = async (cuts: number, settle?: number) => (await record(`changes${settle ?? ''}`, LEAD + cuts * EVERY, settle, n => {
  if (n < LEAD) return { what: 'lead', layers: n < 30 ? [fill(0, 1, 0)] : [film('b.mp4', 'lead', (n - 30) * 1000 / 60)] };
  const i = n - LEAD;
  const k = Math.floor(i / EVERY), kind = kinds[k % 3]!, ms = i % EVERY * 1000 / 60;
  return { what: `${k}:${kind}`, layers: kind === 'fill' ? [fill(1, 1, 0)] : [film(`${kind}.mp4`, `${k}/n/1`, ms)] };
})).slice(LEAD);
const dark = (s: Shot) => Math.max(...s.rgb) < 45;
const run = await changes(100), blacks = run.filter(dark).length, waits: number[] = [];
let missed = 0;
for (let k = 0; k < 100; k++) { const part = run.slice(k * EVERY, (k + 1) * EVERY), kind = kinds[k % 3]!, at = part.findIndex(s => is(kind, s.rgb)); if (at < 0) missed++; else if (kind !== 'fill') waits.push(at); }
if (blacks || missed) console.log('     black at', run.map((s, i) => dark(s) ? `${i}(${s.what} ${s.rgb})` : '').filter(Boolean).slice(0, 30).join(' '));
waits.sort((a, b) => a - b); const slow = run.map(s => s.from).sort((a, b) => a - b);
ok(blacks === 0 && missed === 0, `100 cuts film A > colour > film B, a new player each time: ${blacks} black images of ${run.length}, ${missed} changes never seen`);
console.log(`     a film is seen ${waits[waits.length >> 1]} images after its cut (median), ${waits.at(-1)} at worst (one image = 16.7 ms); drawing and reading back one image ${slow[slow.length >> 1]!.toFixed(1)} ms, worst ${slow.at(-1)!.toFixed(0)} ms`);
const plain = await changes(12, 0); console.log(`     without the old picture under a new film: ${plain.filter(dark).length} black images in 12 changes`);
const fade = await record('fade', 240, undefined, i => { const f = Math.min(1, Math.max(0, (i - 60) / 90)); return { what: '', layers: i < 30 ? [film('a.mp4', '1/n/1', i * 1000 / 60)] : [film('a.mp4', '1/n/1', i * 1000 / 60), film('b.mp4', '1/n/2', Math.max(0, i - 60) * 1000 / 60, f)] }; });
const start = fade.findIndex(s => !dark(s)); console.log(`     the first film of a new engine, with nothing before it, is seen after ${start} images`);
ok(!fade.slice(start).some(dark) && start < 60 && fade.slice(155).every(s => is('b', s.rgb)), 'a fade from A to B, B listed at opacity 0 before: never black');
const step = Math.max(...fade.slice(61).map((s, i) => Math.abs(s.rgb[2] - fade[60 + i]!.rgb[2]))); ok(step < 12, `the fade has no jump (largest step ${step} of 255)`);
// Opacity and black behind: half-transparent white over black, then at half opacity over blue. Values in 0…255.
const alpha = await record('alpha', 60, undefined, i => ({ what: '', layers: i < 30 ? [image('half.png')] : [fill(0, 0, 1), image('half.png', 0.5)] }));
ok(Math.abs(alpha[20]!.rgb[2] - 128) < 8 && Math.abs(alpha[50]!.rgb[0] - 64) < 8 && Math.abs(alpha[50]!.rgb[2] - 192) < 8, `a transparent image stands on black, then its opacity: ${alpha[20]!.rgb} and ${alpha[50]!.rgb} (wanted 128,128,128 and 64,64,192)`);
// 1.6 s for the first film of a new engine: on a busy PC it needs up to 1 s to open.
const time = await record('time', 210, undefined, i => ({ what: '', layers: [film(i < 135 ? 'a.mp4' : 'hap.mov', i < 135 ? 't/1' : 't/2', i < 100 ? 1000 : i < 135 ? 3000 : i < 170 ? 2000 : 4000)] }));
const lum = (s: Pick<Shot, 'rgb'>) => 0.2126 * s.rgb[0] + 0.7152 * s.rgb[1] + 0.0722 * s.rgb[2];
const full = (n: number) => { const b = ff('-i', join(assets, 'a.mp4'), '-vf', `select=eq(n\\,${n}),scale=1:1:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'); return lum({ rgb: [b[0]!, b[1]!, b[2]!] }); };
const [t1, t3, h2, h4] = [95, 134, 169, 209].map(i => lum(time[i]!)) as [number, number, number, number];
ok(Math.abs(t1 - full(30)) < 4 && Math.abs(t3 - full(90)) < 4, `an MP4 shows the image of its time: brightness ${t1.toFixed(0)}, ${t3.toFixed(0)} (ffmpeg finds ${full(30).toFixed(0)}, ${full(90).toFixed(0)})`);
ok(h4 - h2 > 50, `a HAP film too, and asked for its very end it holds the last image (${h2.toFixed(0)} at 2 s, ${h4.toFixed(0)} at 4 s)`);

// ── 4. the parent dies while its engine hangs ──
rmSync(stall, { force: true }); writeFileSync(hang, '');
const parent = spawn(process.execPath, [fileURLToPath(import.meta.url), 'orphan', exe], { stdio: ['pipe', 'pipe', 'inherit'] }); let said = '';
parent.stdout.on('data', d => { said += d; }); await until(() => /\d+\s/.test(said), 15_000); const pid = Number(said.trim().split(/\s/)[0]);
await sleep(2300); process.kill(parent.pid!); const ends = await until(() => !alive(pid), 5000);
ok(pid > 0 && !Number.isNaN(ends), `the parent is killed while its engine hangs: the engine is gone ${ends.toFixed(0)} ms later`);
if (alive(pid)) process.kill(pid);
udp.close();
for (let i = 0; i < 20 && existsSync(dir); i++) { try { rmSync(dir, { recursive: true, force: true }); } catch { await sleep(200); } }
console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
