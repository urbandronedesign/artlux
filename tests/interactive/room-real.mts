// THE ENTIRE CHAIN, by hand (under 90 s): node tests/interactive/room-real.mts
// autumn() + small generated films → @artlux/ix-play in real time → the REAL native engine → Art-Net heard on 127.0.0.1.
// No window (no display is named), nothing leaves this PC, never port 6454. ARTLUX_ENGINE names another engine.
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import dgram from 'node:dgram';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { autumn } from '../../packages/ix-contracts/src/fixtures.ts';
import type { Hand, Project, RoomFrame } from '../../packages/ix-contracts/src/index.ts';
import { startPlay, playFrame } from '../../packages/ix-play/src/index.ts';
import { startRoomEngine } from '../../packages/ix-engine/src/index.ts';
import type { EngineEvent } from '../../packages/ix-engine/src/index.ts';

process.env.ARTLUX_NVWARP_PRETEND = '1';
const EXE = process.env.ARTLUX_ENGINE ?? fileURLToPath(new URL('../../engine/target/release/artlux-engine.exe', import.meta.url));
if (!existsSync(EXE)) { console.log(`no engine at ${EXE}`); process.exit(1); }
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const folder = mkdtempSync(join(tmpdir(), 'ix-chain-'));
mkdirSync(join(folder, 'assets'));
let films = 0;
for (const [name, colour] of [['dunes', 'orange'], ['sea', 'blue'], ['forest', 'green']]) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `color=c=${colour}:s=320x180:r=25:d=6`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-y', join(folder, 'assets', `${name}.mp4`)], { windowsHide: true });
  if (r.status === 0) films++;
}

const faults: string[] = [];
const check = (ok: boolean, what: string) => { console.log(`${ok ? 'ok ' : 'BAD'} ${what}`); if (!ok) faults.push(what); };

interface Packet { at: number; data: number[] }
const packets: Packet[] = [];
const socket = dgram.createSocket('udp4');
socket.on('message', m => {
  if (m.length < 18 || m.toString('latin1', 0, 7) !== 'Art-Net' || m.readUInt16LE(8) !== 0x5000 || m.readUInt16LE(14) !== 0) return;
  packets.push({ at: performance.now(), data: [...m.subarray(18, 18 + 360)] });
});
do { await new Promise<void>(r => socket.bind(0, '127.0.0.1', r)); } while (socket.address().port === 6454);
const port = socket.address().port;

const events: EngineEvent[] = [], children: ChildProcess[] = [];
const start = () => startRoomEngine({
  path: EXE, folder, artnetPort: port, on: e => { events.push(e); },
  spawn: (path, args) => { const c = spawn(path, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }); children.push(c); return c; },
});

let project: Project = autumn();
let room = start();
let played = startPlay(project, 0);
interface Sent { at: number; strip: number[] }
const sent: Sent[] = [];
const t0 = performance.now();
const due: { at: number; hand: (t: number) => Hand | null }[] = [
  { at: 8000, hand: t => ({ t, kind: 'press', run: 0, node: 'puck', pin: 'Start' }) },
  { at: 24000, hand: t => quizPress(t) },
  { at: 31000, hand: t => ({ t, kind: 'set', channel: 'hour', value: 19 }) },
  { at: 31500, hand: t => ({ t, kind: 'press', run: 0, node: 'puck', pin: 'Start' }) },
];
function quizPress(t: number): Hand | null {
  const run = Object.values(played.play.visit.runs).find(r => r.part === 'block:quiz');
  return run ? { t, kind: 'press', run: run.id, node: 'square', pin: 'Pressed' } : null;
}
const step = 1000 / 60;
for (let n = 0; ; n++) {
  const wait = t0 + n * step - performance.now();
  if (wait > 0) await sleep(wait);
  const t = performance.now() - t0;
  if (t >= 40000) break;
  const hands: Hand[] = [];
  while (due.length && due[0]!.at <= t) { const h = due.shift()!.hand(t); if (h) hands.push(h); else check(false, 'the quiz is running when its button is pressed'); }
  played = playFrame(played.play, { t, touch: [], hands });
  const frame: RoomFrame = played.out.room;
  room.show(project, frame);
  sent.push({ at: performance.now(), strip: frame.strips.strip ?? [] });
}
const running = packets.length;
const stats = { ...room.engine.stats };
await room.stop({ dark: true });
await sleep(100);

// ── what was heard ──
const first = packets[0]?.at ?? Infinity;
check(packets.length > 0, `the lamps hear the engine (${films} films generated)`);
console.log(`first packet after ${((first - t0) / 1000).toFixed(2)} s, ${running} packets while running, engine stats ${JSON.stringify(stats)}`);
const bySecond = new Map<number, number>();
for (const p of packets.slice(0, running)) { const s = Math.floor((p.at - t0) / 1000); bySecond.set(s, (bySecond.get(s) ?? 0) + 1); }
const rates = [...bySecond].filter(([s]) => s >= 2 && s < 39).map(([, n]) => n);
const missing = 37 - rates.length;
check(missing === 0 && Math.min(...rates) >= 40, `at least 40 frames a second (min ${Math.min(...rates)}, mean ${(rates.reduce((a, b) => a + b, 0) / rates.length).toFixed(1)}, silent seconds ${missing})`);

const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);
let at = 0, unknown = 0, worstLag = 0;
for (const p of packets.slice(0, running)) {
  while (at + 1 < sent.length && sent[at + 1]!.at <= p.at) at++;
  // The newest frame, shown up to half a second before, whose bytes these are.
  let j = at; while (j >= 0 && p.at - sent[j]!.at < 500 && !same(p.data, sent[j]!.strip)) j--;
  if (j < 0 || !same(p.data, sent[j]!.strip)) unknown++; else worstLag = Math.max(worstLag, p.at - sent[j]!.at);
}
check(unknown === 0, `every packet's bytes are those of a RoomFrame (${unknown} unknown; oldest ${worstLag.toFixed(0)} ms)`);
const heard = (from: number, to: number) => packets.filter(p => p.at - t0 >= from && p.at - t0 < to).map(p => p.data);
const grey = (d: number[]) => d.every((v, i) => v === d[i - i % 3]);
const levels = (list: number[][]) => [...new Set(list.map(d => d[0]!))];
const uniform = (list: number[][]) => list.length > 0 && list.every(d => d.every(v => v === d[0]));
for (const [name, from, to] of [['rest', 1000, 7900], ['day', 8500, 17500], ['quiz', 18800, 23900], ['rest again', 29000, 30900], ['evening', 32000, 39900]] as const) {
  const l = heard(from, to), v = levels(l);
  console.log(`${name}: ${l.length} packets, ${v.length} levels ${Math.min(...v)}…${Math.max(...v)}, grey ${l.every(grey)}`);
}
check(uniform(heard(1000, 7900)) && levels(heard(1000, 7900)).length > 20, 'rest: one grey that moves (the wave)');
check(uniform(heard(8500, 17500)) && levels(heard(8500, 17500)).length === 1 && levels(heard(8500, 17500))[0]! > 0, 'day: one steady light');
check(uniform(heard(18800, 23900)) && levels(heard(18800, 23900)).join() === '0', 'quiz: the strip is dark');
check(levels(heard(29000, 30900)).length > 10, 'rest again after the quiz: the wave');
const day = levels(heard(8500, 17500))[0], eve = levels(heard(32000, 39900));
check(uniform(heard(32000, 39900)) && eve.length === 1 && eve[0]! > 0 && eve[0] !== day, `evening: another steady light (day ${day}, evening ${eve.join()})`);
check(packets.at(-1)!.data.every(v => v === 0), 'stop({dark}): the last packet is black');
const bad = events.filter(e => e.kind === 'problem' || e.kind === 'failed');
check(bad.length === 0, `the engine reports no problem (${bad.map(e => e.text).join(' | ').slice(0, 300)})`);

// ── an output taken out of the room goes dark ──
room = start();
const lit: RoomFrame = { t: 0, screens: {}, strips: { strip: new Array<number>(360).fill(200) }, problems: [] };
for (let i = 0; i < 180; i++) { room.show(project, lit); await sleep(step); }
check(packets.at(-1)!.data.every(v => v === 200), 'a second engine lights the strip');
project = structuredClone(project); delete project.room.outputs.strip;
const removedAt = performance.now();
for (let i = 0; i < 180; i++) { room.show(project, { ...lit, strips: {} }); await sleep(step); }
const after = packets.filter(p => p.at > removedAt + 100);
const lastData = packets.at(-1)!.data;
check(lastData.every(v => v === 0), `a removed strip goes dark (${after.length} packets after it, last level ${lastData[0]})`);
await room.stop();
await sleep(200);
check(children.every(c => c.exitCode !== null || c.signalCode !== null), `no engine is left (${children.map(c => `${c.pid}: ${c.exitCode ?? c.signalCode}`).join(', ')})`);
for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill();
socket.close();
try { rmSync(folder, { recursive: true, force: true }); } catch { /* the engine may still hold a film */ }
console.log(faults.length ? `${faults.length} BAD` : 'ALL OK');
process.exit(faults.length ? 1 : 0);
