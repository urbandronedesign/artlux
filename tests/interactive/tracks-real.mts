// THE TRACKS OF A TIMELINE, WITH THE REAL ENGINE, by hand (about a minute): node tests/interactive/tracks-real.mts
// Films, an image, a picture with holes and a Spout sender of its own → Timeline with tracks → the native engine → strips that read it, heard
// on 127.0.0.1. Each source has a colour of its own, and a film gets lighter all along, so each packet tells which picture it is and when.
// No window, never port 6454, nothing on the network: NDI is as on a machine that has none (ARTLUX_ENGINE_TEST_NO_NDI).
// ONE engine at a time on a PC: look first. ARTLUX_ENGINE names another engine. IX_ONLY=13: only those parts.
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import dgram from 'node:dgram';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Clip, Project } from '../../packages/ix-contracts/src/index.ts';
import { playFrame, startPlay } from '../../packages/ix-play/src/index.ts';
import { startRoomEngine } from '../../packages/ix-engine/src/index.ts';
import type { Child } from '../../packages/ix-engine/src/index.ts';

process.env.ARTLUX_NVWARP_PRETEND = '1'; process.env.ARTLUX_ENGINE_TEST_NO_NDI = '1';
const EXE = process.env.ARTLUX_ENGINE ?? fileURLToPath(new URL('../../engine/target/release/artlux-engine.exe', import.meta.url));
if (!existsSync(EXE)) { console.log(`no engine at ${EXE}`); process.exit(1); }
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms)), folder = mkdtempSync(join(tmpdir(), 'ix-tracks-')), at: [number, number] = [0, 0];
mkdirSync(join(folder, 'assets'));
const ff = (...a: string[]) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { windowsHide: true, encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); };
// From 130 to 250 in its colour, over its whole length.
const ramp = (name: string, c: 'r' | 'g' | 'b', s: number) => ff('-f', 'lavfi', '-i', `color=black:s=640x360:r=30:d=${s},format=gbrp,geq=${['r', 'g', 'b'].map(k => `${k}='${k === c ? `130+120*N/${s * 30}` : '0'}'`).join(':')}`, '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-g', '30', '-bf', '2', '-qp', '4', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', join(folder, 'assets', name));
ramp('red.mp4', 'r', 6); ramp('green.mp4', 'g', 6); ramp('short.mp4', 'g', 2);
ff('-f', 'lavfi', '-i', 'color=0x0000FF:s=640x360,format=rgb24', '-frames:v', '1', join(folder, 'assets/blue.png'));
// The left half is not there.
ff('-f', 'lavfi', '-i', "color=black:s=640x360,format=rgba,geq=r=0:g=0:b=255:a='255*gte(X,320)'", '-frames:v', '1', join(folder, 'assets/half.png'));

const track = (id: string, ...clips: Omit<Clip, 'id'>[]) => ({ id, name: id, kind: 'pictures', clips: clips.map((c, i) => ({ id: `${id}${i}`, ...c })) });
type Node = { use: string; at: [number, number]; set?: Record<string, unknown> };
const make = (tracks: object[], length: number, loop: boolean, more: { nodes?: Record<string, Node>; wires?: object[]; strips?: number } = {}): Project => {
  const n = more.strips ?? 1, names = Array.from({ length: n }, (_, i) => `strip${i}`), files: [string, string, string, string][] = [['red', 'video-file', 'Film', 'red.mp4'], ['green', 'video-file', 'Film', 'green.mp4'], ['short', 'video-file', 'Film', 'short.mp4'], ['blue', 'image-file', 'Picture', 'blue.png'], ['half', 'image-file', 'Picture', 'half.png']];
  return { format: 1, name: 'Tracks', blocks: {}, pucks: {}, channels: {}, root: { nodes: {
    ...Object.fromEntries(files.map(([k, use, , f]) => [k, { use: `artlux/${use}@1`, at, set: { File: `assets/${f}` } }])), ...more.nodes,
    tl: { use: 'artlux/timeline@1', at, set: { Length: length, Loop: loop, Tracks: JSON.stringify({ inputs: [...files.map(f => f[0]), 'feed'], tracks }) } },
    ...Object.fromEntries(names.map(s => [s, { use: 'artlux/led-strip@1', at, set: { Output: s } }])) },
    wires: [...files.map(([k, , pin]) => ({ from: [k, pin], to: ['tl', k] })), ...more.wires ?? [], ...names.map(s => ({ from: ['tl', 'Picture'], to: [s, 'Picture'] }))] },
    room: { format: 1, outputs: Object.fromEntries(names.map((s, i) => [s, { kind: 'strip', name: s, protocol: 'artnet', host: '127.0.0.1', universe: i, channel: 1, count: 10, order: 'rgb' }])) } } as unknown as Project;
};
let bad = 0; const ok = (good: boolean, what: string) => { console.log(`${good ? 'ok  ' : 'BAD '} ${what}`); if (!good) { bad++; process.exitCode = 1; } };
const part = (n: number) => !process.env.IX_ONLY || process.env.IX_ONLY.includes(String(n));

interface Packet { t: number; u: number; b: Buffer }
/** Plays a project for `ms` and gives back all that was heard, with the times of the piece. */
async function play(p: Project, ms: number, o: { hands?: (t: number) => object[]; each?: (t: number) => void } = {}): Promise<{ heard: Packet[]; told: string[]; errors: string[]; log: string }> {
  const heard: Packet[] = [], socket = dgram.createSocket('udp4'), told: string[] = [], errors = new Set<string>(); let t0 = 0, log = '';
  socket.on('message', m => { if (m.length > 18 && m.readUInt16LE(8) === 0x5000) heard.push({ t: performance.now() - t0, u: m.readUInt16LE(14), b: Buffer.from(m.subarray(18)) }); });
  do { await new Promise<void>(r => socket.bind(0, '127.0.0.1', r)); } while (socket.address().port === 6454);
  const room = startRoomEngine({ path: EXE, folder, artnetPort: socket.address().port, on: e => { if (e.kind === 'problem' || e.kind === 'failed' || (e.kind === 'lamps' && !e.owns)) told.push(e.text); }, spawn: (exe, a) => { const c = spawn(exe, a, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }); c.stderr.on('data', d => { log += d; }); return c as unknown as Child; } });
  // The engine first: this is about cuts, not about its start.
  const from = performance.now(); while (room.engine.state !== 'up' && performance.now() - from < 20_000) await sleep(20);
  told.length = 0;   // what was before the engine is no news
  let played = startPlay(p, 0); t0 = performance.now();
  for (let n = 0; ; n++) { const w = t0 + n * 1000 / 60 - performance.now(); if (w > 0) await sleep(w); const t = performance.now() - t0; if (t > ms) break; o.each?.(t); played = playFrame(played.play, { t, touch: [], hands: (o.hands?.(t) ?? []) as never }); for (const x of room.show(p, played.out.room)) errors.add(x.text); }
  const said = [...told];   // not that it stops
  await room.stop({ dark: false }); socket.close(); return { heard: heard.filter(h => h.t < ms), told: said, errors: [...errors], log };
}
const rgb = (h: Packet, light = 9) => [...h.b.subarray(light * 3, light * 3 + 3)] as [number, number, number], name = ([r, g, b]: number[]) => r! + g! + b! < 20 ? 'black' : r! > 20 && g! < 9 && b! < 9 ? 'red' : g! > 20 && r! < 9 && b! < 9 ? 'green' : b! > 200 && r! < 9 && g! < 9 ? 'blue' : 'mixed';
/** The sequence of pictures: name, when it came, the light of its first and its last packet. */
const runs = (heard: Packet[], light = 9) => { const out: { name: string; t: number; first: number; last: number; n: number }[] = []; for (const h of heard) { const c = rgb(h, light), n = name(c), v = Math.max(...c), l = out.at(-1); if (l?.name === n) { l.last = v; l.n++; } else out.push({ name: n, t: h.t, first: v, last: v, n: 1 }); } return out; };
const G = (v: number) => Math.round((v / 255) ** 2.2 * 255), tell = (r: ReturnType<typeof runs>) => r.map(x => `${x.name}@${x.t.toFixed(0)}(${x.first}…${x.last})`).join(' ');
/** A film just begun: not further than some images. */
const fresh = (v: number) => v <= G(130 + 120 * 0.25 / 6) + 3, LATE = 130;
const cuts = (r: ReturnType<typeof runs>, want: [string, number][], what: string) => {
  const from = r.slice(r.findIndex(x => x.name === want[0]![0]));
  ok(from.length === want.length && from.every((x, i) => x.name === want[i]![0]), `${what}: ${want.map(w => w[0]).join(' > ')}, nothing between them`);
  const late = from.slice(1).map((x, i) => x.t - (want[i + 1]?.[1] ?? NaN)); ok(late.every(l => l > -5 && l < LATE), `   each at its time, on the wire ${late.map(l => l.toFixed(0)).join(', ')} ms later`);
  if (bad) console.log(`     ${tell(r)}`); return from;
};

try {
  if (part(1)) {
    const r = await play(make([track('a', { in: 'red', start: 0, length: 2500 }, { in: 'green', start: 2500, length: 2500 }, { in: 'blue', start: 5000, length: 1500 }, { in: 'red', start: 6500, length: 2500, from: 0 })], 9000, true), 17_500);
    const l = cuts(runs(r.heard), [['red', 0], ['green', 2500], ['blue', 5000], ['red', 6500], ['green', 11_500], ['blue', 14_000], ['red', 15_500]], 'film > film > image > film, and round again (red to red)');
    ok(l.slice(1).filter(x => x.name !== 'blue').every(x => fresh(x.first)), `   each film begins with its first picture (${l.slice(1).filter(x => x.name !== 'blue').map(x => x.first).join(', ')}; the first is ${G(130)})`);
    // From red to red: the one falls back to its beginning, and nothing dark lies between.
    const seam = r.heard.filter(h => h.t > 8900 && h.t < 9200).map(h => rgb(h)[0]), low = Math.min(...seam), fall = seam.filter((v, i) => i && v < seam[i - 1]! - 8).length;
    ok(low >= G(130) - 3 && fall === 1, `   the round: one step back, never darker than the first picture (${fall}, ${low})`); ok(!r.told.length && !r.errors.length, `   nothing said ${[...r.told, ...r.errors].join(' | ')}`);
  }
  if (part(2)) {
    // A crossfade is two tracks: the one in front comes in over the other.
    const r = await play(make([track('front', { in: 'green', start: 2500, length: 3500, fadeIn: 1000 }), track('back', { in: 'red', start: 0, length: 3500 })], 6000, false), 5500), s = r.heard.filter(h => h.t > 2400 && h.t < 3800).map(h => rgb(h));
    const from = s.findIndex(c => c[1] > 0), fade = s.slice(from, from + 40), up = fade.every((c, i) => !i || c[1] >= fade[i - 1]![1] - 2), down = fade.every((c, i) => !i || c[0] <= fade[i - 1]![0] + 2);
    ok(up && down && fade.length > 30, `a crossfade of two tracks: green only rises, red only falls (${fade.filter((_, i) => i % 6 === 0).map(c => `${c[0]}/${c[1]}`).join(' ')})`);
    ok(Math.min(...s.map(c => c[0] + c[1])) > 20, `   never black (${Math.min(...s.map(c => c[0] + c[1]))})`); ok(runs(r.heard).at(-1)!.name === 'green', '   and at the end green alone');
  }
  if (part(3)) {
    const r = await play(make([track('a', { in: 'short', start: 0, length: 7000, again: true, span: 2000 })], 7000, false), 6800), l = r.heard.filter(h => h.t > 500).map(h => ({ t: h.t, v: rgb(h)[1] })), falls = l.filter((h, i) => i && h.v < l[i - 1]!.v - 40).map(h => h.t);
    ok(falls.length === 3 && falls.every((t, i) => t - (i + 1) * 2000 > -5 && t - (i + 1) * 2000 < LATE), `again: a film of 2 s begins anew at ${falls.map(t => t.toFixed(0)).join(', ')}`); ok(Math.min(...l.map(h => h.v)) >= G(130) - 3, `   never black (${Math.min(...l.map(h => h.v))})`);
  }
  if (part(4)) {
    // To the middle of a film that is not open, back, and to a place where nothing is.
    const p = make([track('a', { in: 'red', start: 0, length: 4000 }, { in: 'green', start: 8000, length: 5000 })], 14_000, false), jumps = [[2000, 10_000], [4000, 1000], [5000, 6000], [5500, 9000]] as const; let k = 0;
    const r = await play(p, 7500, { hands: t => k < jumps.length && t >= jumps[k]![0] ? [{ t, kind: 'head', run: 0, node: 'tl', at: jumps[k++]![1], playing: true }] : [] }), l = runs(r.heard).filter(x => x.t > 100);
    console.log(`     ${tell(l)}`);
    const names = runs(r.heard.filter(h => h.t > 500)).map(x => x.name); ok(names.join() === 'red,green,red,black,green', `the author's jumps: ${names.join(' > ')}`);
    ok(l.filter(x => x.name === 'green' || x.name === 'red').slice(1).every((x, i) => { const j = [2000, 4000, 5500][i]!; return x.t - j < 700; }), `   each picture within 0.7 s (${l.slice(1).map(x => x.t.toFixed(0)).join(', ')})`);
  }
  if (part(5)) {
    // A Spout sender of our own over a film, on two strips: killed, and started again.
    const who = `artlux-ix-${process.pid}`; let sender: ChildProcess | null = null; const marks: [number, string][] = [];
    const start = () => { sender = spawn(EXE, ['--spout-send', who, '--image', join(folder, 'assets/blue.png')], { stdio: 'ignore', windowsHide: true }); };
    const plan: [number, string, () => void][] = [[3000, 'starts', start], [6000, 'killed', () => { sender!.kill('SIGKILL'); }], [8000, 'starts', start]];
    try {
      const p = make([track('front', { in: 'feed', start: 0, length: 4500 }, { in: 'feed', start: 5000, length: 9000 }), track('back', { in: 'red', start: 0, length: 14_000 })], 14_000, false, { strips: 2, nodes: { live: { use: 'artlux/spout-receiver@1', at, set: { Source: who } } }, wires: [{ from: ['live', 'Picture'], to: ['tl', 'feed'] }] });
      const r = await play(p, 11_000, { each: t => { while (plan.length && t >= plan[0]![0]) { const x = plan.shift()!; x[2](); marks.push([t, x[1]]); } } });
      for (const u of [0, 1]) { const l = runs(r.heard.filter(h => h.u === u && h.t > 500)); console.log(`     strip ${u}: ${tell(l)}`); ok(l.map(x => x.name).join() === 'red,blue,red,blue,red,blue', `a live feed on strip ${u}: the film below until it comes, in the gap of its clip, and while its sender is dead`); }
      const l = r.heard.filter(h => h.t > 500 && h.u === 0); let gap = 0; for (let i = 1; i < l.length; i++) gap = Math.max(gap, l[i]!.t - l[i - 1]!.t);
      ok(gap < 120, `   the wire never waits (${gap.toFixed(0)} ms at most)`); ok(r.told.length === 0 && r.errors.length === 1 && /is not there: nobody sends/.test(r.errors[0]!), `   said: ${[...r.told, ...r.errors].join(' | ')}`);
      const back = runs(r.heard.filter(h => h.u === 0 && h.t > 500))[3]!; ok(back.t - 5000 < LATE, `   after the gap of its clip it is there at once (${(back.t - 5000).toFixed(0)} ms): its receiver was kept`);
    } finally { sender?.kill('SIGKILL'); }
  }
  if (part(6)) {
    const r = await play(make([track('front', { in: 'feed', start: 0, length: 9000 }), track('back', { in: 'red', start: 0, length: 6000 })], 9000, false, { nodes: { live: { use: 'artlux/ndi-receiver@1', at, set: { Source: 'NOBODY (x)' } } }, wires: [{ from: ['live', 'Picture'], to: ['tl', 'feed'] }] }), 3000), l = runs(r.heard.filter(h => h.t > 500));
    ok(l.length === 1 && l[0]!.name === 'red' && !r.told.length, `NDI on a machine without it: the film below is seen (${tell(l)})`); ok(r.errors.length === 1 && /runtime is not installed/.test(r.errors[0]!), `   said: ${r.errors.join(' | ')}`);
  }
  if (part(7)) {
    // A picture with holes in front of a film.
    const r = await play(make([track('front', { in: 'half', start: 1500, length: 2000 }), track('back', { in: 'red', start: 0, length: 5000 })], 5000, false), 4500);
    ok(runs(r.heard.filter(h => h.t > 500), 0).map(x => x.name).join() === 'red', 'where the picture has a hole: the film below, all the time');
    cuts(runs(r.heard.filter(h => h.t > 500), 9), [['red', 0], ['blue', 1500], ['red', 3500]], 'where it has none');
  }
} finally { await sleep(300); rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
console.log(bad ? `${bad} BAD` : 'all good');
