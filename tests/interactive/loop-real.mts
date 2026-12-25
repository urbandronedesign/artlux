// A FILM THAT LOOPS, WITH THE REAL ENGINE, by hand (20 s): node tests/interactive/loop-real.mts
// A 4 s film that goes evenly from dark to light → Timeline with Loop → the native engine → a strip that reads it, heard on 127.0.0.1.
// No window, never port 6454. ONE engine at a time on a PC: look first. ARTLUX_ENGINE names another engine.
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import dgram from 'node:dgram';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Project } from '../../packages/ix-contracts/src/index.ts';
import { playFrame, startPlay } from '../../packages/ix-play/src/index.ts';
import { startRoomEngine } from '../../packages/ix-engine/src/index.ts';

process.env.ARTLUX_NVWARP_PRETEND = '1';
const EXE = process.env.ARTLUX_ENGINE ?? fileURLToPath(new URL('../../engine/target/release/artlux-engine.exe', import.meta.url));
if (!existsSync(EXE)) { console.log(`no engine at ${EXE}`); process.exit(1); }
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms)), folder = mkdtempSync(join(tmpdir(), 'ix-loop-')), LENGTH = 4000;
mkdirSync(join(folder, 'assets'));
const made = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', "color=c=black:s=640x360:r=30:d=4,format=yuv420p,geq=lum='60+N*140/120':cb=128:cr=128", '-c:v', 'libx264', '-g', '30', '-bf', '2', '-pix_fmt', 'yuv420p', '-y', join(folder, 'assets/ramp.mp4')], { windowsHide: true, encoding: 'utf8' });
if (made.status !== 0) { console.log(`no film: ${made.stderr}`); process.exit(1); }
const at: [number, number] = [0, 0];
const project = { format: 1, name: 'Loop', blocks: {}, pucks: {}, channels: {}, root: { nodes: {
  f: { use: 'artlux/video-file@1', at, set: { File: 'assets/ramp.mp4' } }, tl: { use: 'artlux/timeline@1', at, set: { Length: LENGTH, Loop: true } }, s: { use: 'artlux/led-strip@1', at, set: { Output: 'strip' } } },
  wires: [{ from: ['f', 'Film'], to: ['tl', 'Film 1'] }, { from: ['tl', 'Picture'], to: ['s', 'Picture'] }] },
  room: { format: 1, outputs: { strip: { kind: 'strip', name: 'Strip', protocol: 'artnet', host: '127.0.0.1', universe: 0, channel: 1, count: 10, order: 'rgb' } } } } as unknown as Project;
const heard: { t: number; v: number }[] = [], socket = dgram.createSocket('udp4');
let t0 = 0;
socket.on('message', m => { if (m.length > 18 && m.readUInt16LE(8) === 0x5000) heard.push({ t: performance.now() - t0, v: m[18]! }); });
do { await new Promise<void>(r => socket.bind(0, '127.0.0.1', r)); } while (socket.address().port === 6454);
const told: string[] = [], room = startRoomEngine({ path: EXE, folder, artnetPort: socket.address().port, on: e => { if (e.kind === 'problem' || e.kind === 'failed') told.push(e.text); }, spawn: (p, a) => spawn(p, a, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }) });
let played = startPlay(project, 0);
t0 = performance.now();
for (let n = 0; ; n++) { const w = t0 + n * 1000 / 60 - performance.now(); if (w > 0) await sleep(w); const t = performance.now() - t0; if (t > 18000) break; played = playFrame(played.play, { t, touch: [], hands: [] }); room.show(project, played.out.room); }
await room.stop({ dark: true }); socket.close();
const l = heard.filter(h => h.t > 2500 && h.t < 17900), low = Math.min(...l.map(h => h.v)), high = Math.max(...l.map(h => h.v)), jumps: string[] = [];
let longest = 0, since = l[0]!;
for (const [i, h] of l.entries()) { const b = l[i - 1]; if (!b) continue; if (h.v !== b.v) { longest = Math.max(longest, h.t - since.t); since = h; } if (h.v < b.v - 40) jumps.push(`${(h.t % LENGTH > LENGTH / 2 ? h.t % LENGTH - LENGTH : h.t % LENGTH).toFixed(0)} ms: ${b.v} → ${h.v}`); }
const ok = (good: boolean, what: string) => { console.log(`${good ? 'ok ' : 'BAD'} ${what}`); if (!good) process.exitCode = 1; };
console.log(`${l.length} packets, light ${low}…${high}; it begins again: ${jumps.join(', ')}`);
ok(jumps.length === 4, `4 rounds, 4 times from light to dark and never else (${jumps.length})`);
ok(low >= 5, `never black (the first image of the film gives 7) (${low})`);
ok(longest < 120, `no picture stands longer than 120 ms (${longest.toFixed(0)})`);
ok(told.length === 0, `no problem said ${told.join(' | ').slice(0, 300)}`);
rmSync(folder, { recursive: true, force: true });
