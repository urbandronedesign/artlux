// By hand, with the REAL engine: node packages/ix-engine/test/strip-real.mts [path of artlux-engine.exe]   (or ARTLUX_ENGINE; about two minutes)
// Strips that read films and images: what is on the wire, light by light. Opens no window (no screen has a display) and sends only
// to 127.0.0.1, on a free port that is not Art-Net's. IX_TMP: where the test films go. IX_ONLY=45: only those parts.
import { spawn, spawnSync } from 'node:child_process';
import dgram from 'node:dgram';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';
import type { Layer, Output, Project, RoomFrame, Sampled } from '@artlux/ix-contracts';
import { toUniverses } from '@artlux/ix-room';
import { startRoomEngine } from '../src/index.ts';
import type { Child, EngineEvent } from '../src/index.ts';

process.env.ARTLUX_NVWARP_PRETEND = '1'; delete process.env.ARTLUX_ENGINE_HOLD;
const exe = process.argv[2] ?? process.env.ARTLUX_ENGINE ?? fileURLToPath(new URL('../../../engine/target/release/artlux-engine.exe', import.meta.url));
if (!existsSync(exe)) { console.log(`no engine at ${exe}`); process.exit(1); }
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const until = async (f: () => boolean, ms: number) => { const t = performance.now(); while (!f() && performance.now() - t < ms) await sleep(4); return f() ? performance.now() - t : NaN; };
let bad = 0;
const part = (n: number | string) => !process.env.IX_ONLY || process.env.IX_ONLY.includes(String(n));
const ok = (good: boolean, text: string) => { if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`); };

const dir = mkdtempSync(join(process.env.IX_TMP ?? tmpdir(), 'ix-strip-')), assets = join(dir, 'assets'); mkdirSync(assets);
const ff = (...a: string[]) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { windowsHide: true }); if (r.status) throw new Error(String(r.stderr)); };
const h264 = ['-c:v', 'libx264', '-preset', 'ultrafast', '-qp', '4', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
const to709 = 'scale=out_color_matrix=bt709:out_range=tv';
// Red tells the place across, green the place down.
ff('-f', 'lavfi', '-i', "color=black:s=1920x1080,format=gbrp,geq=r='X*255/1919':g='Y*255/1079':b=0", '-frames:v', '1', join(assets, 'map.png'));
ff('-f', 'lavfi', '-i', "color=black:s=1920x1080:r=30:d=6,format=gbrp,geq=r='X*255/1919':g='Y*255/1079':b=0", '-vf', to709, ...h264, join(assets, 'map.mp4'));
for (const [n, c] of [['red', '0xFF0000'], ['green', '0x00FF00'], ['blue', '0x0000FF']] as const) ff('-f', 'lavfi', '-i', `color=${c}:s=1280x720:r=30:d=8,format=gbrp`, '-vf', to709, ...h264, join(assets, `${n}.mp4`));
// A white bar, a tenth of the width, that crosses in 4 s.
ff('-f', 'lavfi', '-i', "color=black:s=640x360:r=30:d=4,format=gbrp,geq=r='255*lt(abs(X-640*N/120),32)':g='255*lt(abs(X-640*N/120),32)':b='255*lt(abs(X-640*N/120),32)'", '-vf', to709, ...h264, join(assets, 'bar.mp4'));
ff('-f', 'lavfi', '-i', "color=black:s=1000x500,format=gbrp,geq=r='255*lt(abs(Y-250),50)':g='255*lt(Y,50)':b='255*lt(X,50)'", '-frames:v', '1', join(assets, 'bands.png'));
ff('-f', 'lavfi', '-i', 'testsrc2=s=3840x2160:r=30:d=8', ...h264.map(x => x === '4' ? '20' : x), join(assets, 'big.mp4'));
const piece = (type: string, b: Buffer) => { const x = Buffer.concat([Buffer.from(type), b]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(b.length); c.writeUInt32BE(crc32(x)); return Buffer.concat([n, x, c]); };
writeFileSync(join(assets, 'broken.png'), Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), piece('IHDR', Buffer.from('00000040000000400806000000', 'hex')), piece('IDAT', Buffer.alloc(60, 7)), piece('IEND', Buffer.alloc(0))]));
copyFileSync(join(assets, 'red.mp4'), join(assets, 'red2.mp4'));
// Whole outside, so that it is accepted, and nothing in it that can be decoded.
{ const b = readFileSync(join(assets, 'red.mp4')), at = b.indexOf('mdat'); b.fill(0x5a, at + 4, at - 4 + b.readUInt32BE(at - 4)); writeFileSync(join(assets, 'damaged.mp4'), b); }

const film = (file: string, player: string, time: number, opacity = 1): Layer => ({ key: `film:${player}`, picture: { kind: 'film', player, file: `assets/${file}`, time, playing: true }, opacity });
const image = (file: string, opacity = 1): Layer => ({ key: `image:${file}`, picture: { kind: 'image', file: `assets/${file}` }, opacity });
type Strip = Extract<Output, { kind: 'strip' }>;
const strip = (count: number, universe = 0, channel = 1, order: Strip['order'] = 'rgb'): Strip => ({ kind: 'strip', name: 's', count, host: '127.0.0.1', universe, channel, order, protocol: 'artnet' });
const project = (outputs: Record<string, Output>): Project => ({ format: 1, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { outputs } }) as unknown as Project;
const G = (v: number) => Math.round((Math.min(255, Math.max(0, v)) / 255) ** 2.2 * 255);

const got = new Map<number, Buffer>(); let all: { at: number; u: number; b: Buffer }[] | null = null, packets = 0;
const udp = dgram.createSocket('udp4'); do { if (packets++) udp.close(); await new Promise<void>(r => udp.bind(0, '127.0.0.1', r)); } while (udp.address().port === 6454); packets = 0;
const port = udp.address().port;
udp.on('message', m => { if (m.toString('latin1', 0, 7) === 'Art-Net' && m.readUInt16LE(8) === 0x5000) { const u = m.readUInt16LE(14), b = Buffer.from(m.subarray(18)); packets++; got.set(u, b); all?.push({ at: performance.now(), u, b }); } });
const heard = (s: Strip): number[] => toUniverses(s, new Array<number>(s.count * 3).fill(0)).flatMap(u => [...(got.get(u.universe) ?? Buffer.alloc(512)).subarray(u.start - 1, u.start - 1 + u.bytes.length)]);

const events: EngineEvent[] = []; let now: (t: number) => { p: Project } & Partial<RoomFrame> = () => ({ p: project({}) }), problems: string[] = [], shows = 0;
const pids: number[] = [];
const room = startRoomEngine({ path: exe, folder: dir, artnetPort: port, lampFps: 44, on: e => { events.push(e); if (process.env.IX_SHOW) console.log(e); }, spawn: (path, args) => { const c = spawn(path, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }); pids.push(c.pid!); return c as unknown as Child; } });
const t0 = performance.now(), loop = setInterval(() => { const t = performance.now() - t0, { p, ...f } = now(t); shows++; problems = room.show(p, { t, screens: {}, strips: {}, problems: [], ...f }).map(x => x.text); }, 1000 / 60);
const L = (layers: Layer[], x0 = 0, y0 = 0.5, x1 = 1, y1 = 0.5, width = 0): Sampled => ({ layers, from: { x: x0, y: y0 }, to: { x: x1, y: y1 }, width });
/** Plays one thing long enough for the engine to have it on the wire. */
const settle = async (f: typeof now, ms = 350) => { now = f; await sleep(ms); };
const zero = (s: Strip) => new Array<number>(s.count * 3).fill(0);
const far = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i]!)));

try {
  // ── 1. the right colour at the right light ──
  { const s = strip(4); await settle(() => ({ p: project({ s }), strips: { s: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] } }), 100); ok(!Number.isNaN(await until(() => heard(s).join() === '1,2,3,4,5,6,7,8,9,10,11,12', 15_000)), 'the engine runs, a plain strip has its bytes'); }
  const lines: [string, number, number, number, number][] = [['left to right', 0, 0.5, 1, 0.5], ['right to left', 1, 0.5, 0, 0.5], ['left edge, up', 0, 1, 0, 0], ['right edge, down', 1, 0, 1, 1], ['diagonal', 0, 0, 1, 1], ['a slope', 0.9, 0.2, 0.3, 0.7]];
  let worst = 0, few = 0, seen = 0;
  if (part(1)) for (const count of [1, 120, 170, 171, 600]) for (const [order, channel, universe] of [['rgb', 1, 0], ['grb', 100, 3]] as const) for (const [name, x0, y0, x1, y1] of lines) {
    const s = strip(count, universe, channel, order), p = project({ s }), under = zero(s).map(() => 77); got.clear();
    await settle(() => ({ p, strips: { s: under }, sampled: { s: L([image('map.png')], x0, y0, x1, y1) } }), 200);
    const at = (i: number) => count > 1 ? i / (count - 1) : 0, want = Array.from({ length: count }, (_, i) => { const c = { r: G(255 * (x0 + (x1 - x0) * at(i))), g: G(255 * (y0 + (y1 - y0) * at(i))), b: 0 }; return [...order].map(k => c[k as 'r']); }).flat();
    const d = far(heard(s), want); seen++; worst = Math.max(worst, d); if (d > 4) { few++; if (few < 6) console.log(`     ${count} ${order} ${name}: ${d} off, ${heard(s).slice(0, 9)} … ${heard(s).slice(-3)}, wanted ${want.slice(0, 9)} … ${want.slice(-3)}`); }
  }
  if (part(1)) ok(few === 0, `an image, ${seen} strips (1, 120, 170, 171, 600 lights; rgb from channel 1, grb from channel 100; six lines): every light within ${worst} of 255`);
  if (part(1)) { const s = strip(120), p = project({ s }); await settle(t => ({ p, strips: { s: zero(s) }, sampled: { s: L([film('map.mp4', 'm', t % 5000)]) } }), 1200); const d = far(heard(s).filter((_, i) => i % 3 === 0), Array.from({ length: 120 }, (_, i) => G(255 * i / 119))); ok(d <= 8, `the same from an MP4: within ${d} (its colours are coarser)`); }
  // Nothing before the first channel, nothing behind the last.
  if (part(1)) { const s = strip(171, 3, 100, 'grb'); got.clear(); await settle(() => ({ p: project({ s }), strips: { s: zero(s) }, sampled: { s: L([image('map.png')], 1, 1, 1, 1) } }), 300); const a = got.get(3)!, b = got.get(4)!; ok(a.subarray(0, 99).every(x => !x) && [...a.subarray(99, 510)].every((x, i) => i % 3 === 2 ? !x : x > 250) && a.subarray(510).every(x => !x) && [...b.subarray(0, 102)].every((x, i) => i % 3 === 2 ? !x : x > 250) && b.subarray(102).every(x => !x), 'cut as ix-room cuts: 137 lights from channel 100, 34 in the next universe, nothing beside them'); }

  // ── 2. Width ──
  if (part(2)) { const s = strip(20), p = project({ s }), read = async (l: Sampled) => { await settle(() => ({ p, strips: { s: zero(s) }, sampled: { s: l } }), 250); return heard(s).slice(30, 33); }, B = [image('bands.png')];
    // The red band is the middle fifth, green the top tenth, blue the first twentieth of the width.
    const thin = await read(L(B)), same = await read(L(B, 0, 0.5, 1, 0.5, 0.18)), twice = await read(L(B, 0, 0.5, 1, 0.5, 0.4)), most = await read(L(B, 0, 0.5, 1, 0.5, 1)), top = await read(L(B, 0, 0, 1, 0, 0.09)), left = await read(L(B, 0, 1, 0, 0, 0.09));
    ok(thin[0] === 255 && same[0] === 255 && Math.abs(twice[0]! - G(127.5)) < 12 && Math.abs(most[0]! - G(51)) < 6 && Math.abs(most[1]! - G(25.5)) < 4, `Width across the line: ${thin[0]}, ${same[0]}, half the band ${twice[0]} (wanted ${G(127.5)}), the whole height ${most[0]} and ${most[1]} (wanted ${G(51)}, ${G(25.5)})`);
    ok(top[1] === 255 && left[2] === 255, `at an edge the band is moved inside, not half in the dark: top ${top[1]}, left ${left[2]}`); }

  // ── 3. the colour under it ──
  if (part(3)) { const s = strip(171, 0, 7, 'grb'), p = project({ s }), own = Array.from({ length: 513 }, (_, i) => i * 37 % 256); let wrong = 0; const reports: string[] = [];
    for (const o of [0, 0.25, 0.5, 0.8, 1]) { await settle(t => ({ p, strips: { s: own }, sampled: { s: L([film('red.mp4', 'c', t % 7000, o)]) } }), o ? 250 : 1200); const d = far(heard(s), own.map((b, i) => Math.floor(b * (1 - o) + (i % 3 === 1 ? 255 : 0) * o + 0.5))); reports.push(`${o}: ${d}`); if (d > (o ? 2 : 0)) wrong++; }
    ok(wrong === 0, `513 different bytes under a red film, at each opacity the largest difference: ${reports.join(', ')} (0 = to the byte)`);
    await settle(() => ({ p, strips: { s: own }, sampled: { s: L([]) } })); ok(far(heard(s), own) === 0, 'and to the byte again without the film'); }

  // ── 4. one film on two strips and a screen: one time ──
  if (part(4)) { const a = strip(100), b = strip(100, 1), wall: Output = { kind: 'screen', name: 'Wall', width: 1920, height: 1080 }, p = project({ a, b, wall }), from = performance.now() - t0; let docs = 0;
    await settle(t => { const f = film('bar.mp4', 'bar', (t - from) % 3800); docs++; return { p, screens: { wall: [f] }, strips: { a: zero(a), b: zero(b) }, sampled: { a: L([f]), b: L([f], 1, 0.5, 0, 0.5) } }; }, 1500);
    const middle = (x: number[]) => { let n = 0, m = 0; for (let i = 0; i < 100; i++) { n += x[i * 3]!; m += i * x[i * 3]!; } return n ? m / n : NaN; }; let most = 0, moved = new Set<number>();
    for (let i = 0; i < 40; i++) { await sleep(25); const x = middle(heard(a)), y = 99 - middle(heard(b)); if (x > 12 && x < 87) { most = Math.max(most, Math.abs(x - y)); moved.add(Math.round(x)); } }
    ok(moved.size > 8 && most < 1.5, `a moving bar on two strips, one reversed: ${moved.size} places seen, never more than ${most.toFixed(2)} lights apart`); }

  // ── 5. no black, no wrong image in thousands of changes ──
  if (part(5)) { const s = strip(10), p = project({ s }), green = zero(s).map((_, i) => i % 3 === 1 ? 200 : 0), start = performance.now() - t0, EVERY = 800, kinds = ['colour', 'red', 'blue', 'red', 'colour', 'blue'] as const; let cut = true;
    const plan = (t: number): Partial<RoomFrame> => {
      const k = Math.floor((t - start) / EVERY), ms = (t - start) % EVERY, kind = kinds[k % 6]!, was = kinds[(k + 5) % 6]!, f = (n: string, i: number, time: number, o: number) => film(`${n}.mp4`, `${i}`, time, o);
      // A cut: a NEW player each time, as a block that starts again. The colour goes at the same moment.
      if (cut) return kind === 'colour' ? { strips: { s: green } } : { strips: { s: zero(s) }, sampled: { s: L([f(kind, k, ms, 1)]) } };
      // A fade of half the time, as ix-room gives it; from or to a colour, the film alone has an opacity.
      const w = Math.min(1, ms / (EVERY / 2)), l = [...was !== 'colour' && w < 1 ? [f(was, k - 1, EVERY + ms, kind === 'colour' ? 1 - w : 1)] : [], ...kind !== 'colour' ? [f(kind, k, ms, w)] : []];
      return { strips: { s: green }, ...l.length && { sampled: { s: L(l) } } };
    };
    await settle(() => ({ p, strips: { s: green } }), 500);
    const run = async (how: string, ms: number, good: (b: Buffer) => boolean) => { all = []; now = t => ({ p, ...plan(t) }); await sleep(ms); const list = all.filter(x => x.u === 0); all = null; const wrong = list.filter(x => !good(x.b)), kindsSeen = [0, 1, 2].map(c => list.filter(x => x.b[c]! > 150 && [0, 1, 2].every(o => o === c || x.b[o]! < 60)).length); ok(wrong.length === 0 && list.length > ms / 1000 * 38 && kindsSeen.every(n => n > list.length / 12), `${how}: ${wrong.length} wrong of ${list.length} images on the wire (red ${kindsSeen[0]}, green ${kindsSeen[1]}, blue ${kindsSeen[2]})${wrong.length ? ` such as ${wrong.slice(0, 5).map(x => `[${[...x.b.subarray(0, 3)]}]`).join(' ')}` : ''}`); };
    // Only this strip's universe: those of the parts before go dark meanwhile, as they must. 0.8 s, for a film takes up to 0.4 s to open here.
    const pure = (b: Buffer) => { const m = [...b.subarray(0, 30)], one = [[255, 0, 0], [0, 200, 0], [0, 0, 255]]; return one.some(c => m.every((v, i) => Math.abs(v - c[i % 3]!) <= 5)); };
    await run('cuts colour > film > film, a new player each time', 40_000, pure);
    cut = false;
    // Two pictures at half are each 56 after the gamma: the darkest moment there may be. Black would be 0, 0, 0.
    await run('fades colour > film > film', 40_000, b => b[0]! + b[1]! + b[2]! >= 100); }

  // ── A. a fade of a second to a film that opens on the way ──
  if (part('A')) for (let n = 0; n < 6; n++) { const s = strip(10), p = project({ s }), own = zero(s).map(() => 200); await settle(() => ({ p, strips: { s: own } }), 400); all = []; const from = performance.now() - t0 + 100;
    await settle(t => { const w = Math.min(1, Math.max(0, (t - from) / 1000)); return { p, strips: { s: own }, ...w > 0 && { sampled: { s: L([film('blue.mp4', `fade${n}`, t - from, w)]) } } }; }, 2600);
    const list = all.filter(x => x.u === 0); all = null; let jump = 0; for (let i = 1; i < list.length; i++) jump = Math.max(jump, Math.abs(list[i]!.b[0]! - list[i - 1]!.b[0]!) / Math.max(1, Math.round((list[i]!.at - list[i - 1]!.at) / 22.7)));
    const seen = list.findIndex(x => x.b[0] !== 200), end = list.findIndex(x => x.b[0] === 0); ok(jump <= 200 * 0.0333 * 1.5 + 2 && end > 0, `a fade of 1 s from a colour to a film that opens meanwhile: 200 to 0 in ${end < 0 ? '?' : (list[end]!.at - list[seen]!.at).toFixed(0)} ms, the largest step from one image to the next ${jump.toFixed(1)}`); }

  // ── B. a film that cannot be decoded ──
  if (part('B')) { const s = strip(8), p = project({ s }), own = zero(s).map(() => 200); await settle(() => ({ p, strips: { s: own } }), 400); all = [];
    await settle(t => ({ p, strips: { s: zero(s) }, sampled: { s: L([film('damaged.mp4', 'd', t % 7000)]) } }), 0); const said = await until(() => problems.some(x => x.includes('damaged.mp4')), 12_000), why = problems.find(x => x.includes('damaged.mp4')); await sleep(3000); const list = all.filter(x => x.u === 0); all = null;
    ok(list.length > 150 && list.every(x => x.b.subarray(0, 24).every(v => v === 200)), `a damaged film: the strip keeps its colour in all ${list.length} images`); ok(why !== undefined, `and it is said after ${(said / 1000).toFixed(1)} s (the engine by itself at once, else ours after 10): "${why ?? ''}"`); }

  // ── C. a picture with a Transform ──
  if (part('C')) { const s = strip(120), p = project({ s }), own = zero(s).map((_, i) => i * 29 % 256); let inside = 0, beside = 0, off = 0, colour = 0;
    for (const file of ['map.png', 'map.mp4']) for (const [x, y, size, turn] of [[250, 0, 1, 0], [0, 100, 0.5, 0], [-200, 0, 0.6, 30], [100, 0, 0.7, -90]] as const) {
      const c = Math.cos(turn * Math.PI / 180), n = Math.sin(turn * Math.PI / 180), l = { ...file === 'map.png' ? image(file) : film(file, 'c', 1000), transform: { kind: 'transform' as const, m: [c * size, 0, n * size, 0, 0, 1, 0, 0, -n * size, 0, c * size, 0, x, 0, y, 1] } };
      await settle(() => ({ p, strips: { s: own }, sampled: { s: L([l]) } }), 900); const b = heard(s);
      for (let i = 0; i < 120; i++) { const X = (i / 119 - 0.5) * 16 / 9 - x / 1000, Y = -y / 1000, u = (c * X + n * Y) / size / (16 / 9) + 0.5, v = (-n * X + c * Y) / size + 0.5, edge = Math.min(u, 1 - u, v, 1 - v);
        if (edge > 0.05) { inside++; off = Math.max(off, Math.abs(b[i * 3]! - G(255 * u)), Math.abs(b[i * 3 + 1]! - G(255 * v)), b[i * 3 + 2]!); } else if (edge < -0.05) { beside++; for (let k = 0; k < 3; k++) if (b[i * 3 + k] !== own[i * 3 + k]) { colour++; break; } } } }
    ok(off <= 8 && inside > 200, `pictures and films that are moved, sized and turned: ${inside} lights on them, within ${off}`); ok(colour === 0 && beside > 100, `beside them ${beside} lights, ${colour} without their exact colour`); }

  // ── 6. the engine is killed ──
  if (part(6)) { const s = strip(171), p = project({ s }), own = zero(s).map((_, i) => i % 3 === 1 ? 90 : 0); await settle(t => ({ p, strips: { s: own }, sampled: { s: L([film('blue.mp4', 'k', t % 7000)]) } }), 1000); const blue = () => heard(s).every((v, i) => i % 3 === 2 ? v > 250 : v < 5), was = blue(), pid = room.engine.pid!; all = []; process.kill(pid); await until(() => room.engine.pid !== pid && room.engine.state === 'up', 8000); got.clear(); const ms = await until(blue, 8000); await sleep(300); const list = all; all = null; const none = list.filter(x => x.b.subarray(0, 102).every(v => v === 0)).length;
    ok(was && !Number.isNaN(ms) && none === 0, `the engine is killed: the film is back on the strip ${ms.toFixed(0)} ms after the new one runs, its colour until then, ${none} black images`); }

  // ── 7. files that cannot be opened, blackout ──
  if (part(7)) { const s = strip(8), o = strip(8, 1), p = project({ s, o }), own = zero(s).map(() => 40); await settle(() => ({ p, strips: { s: own, o: own.map(() => 60) }, sampled: { s: L([image('broken.png')]) } }), 1500); ok(heard(s).every(v => v === 40) && heard(o).every(v => v === 60) && problems.some(x => x.includes('broken.png')), `a broken image on a strip: left out, both strips have their colour: "${problems[0]?.slice(0, 80)}"`);
    await settle(t => ({ p, strips: { s: own, o: own }, sampled: { s: L([film('red.mp4', 'z', t % 7000)]) } }), 900); const lit = heard(s)[0]! > 250; await settle(() => ({ p, strips: { s: zero(s), o: zero(o) } }), 200); ok(lit && heard(s).every(v => !v), 'a blackout (no picture, colour 0): dark'); }

  // ── 8. what it costs ──
  if (part(8)) { const eight = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`s${i}`, strip(i % 2 ? 600 : 170, i * 4)])), wall: Output = { kind: 'screen', name: 'Wall', width: 3840, height: 2160 }, p = project({ ...eight, wall }), dark = Object.fromEntries(Object.entries(eight).map(([k, s]) => [k, zero(s)]));
    const cost = async (n: number) => { const f = (t: number) => film('big.mp4', 'big', t % 7500); await settle(t => ({ p, screens: { wall: [f(t)] }, strips: dark, sampled: Object.fromEntries(Object.keys(eight).slice(0, n).map((k, i) => [k, L([f(t)], 0, i / 8, 1, i / 8, 0.1)])) }), 2000); const a = { ...room.engine.stats }, from = shows; await sleep(5000); const b = room.engine.stats; const lines = room.engine.log().filter(x => /ms/.test(x)).slice(-3); return { drawn: b.frames - a.frames, asked: shows - from, lost: b.dropped - a.dropped, lines }; };
    const none = await cost(0), full = await cost(8); if (process.env.IX_SHOW) console.log(full.lines.join('\n'));
    ok(full.drawn >= full.asked * 0.97, `a 4K film on a 4K screen, 5 s: without strips ${none.drawn} of ${none.asked} frames drawn, with 8 strips (3080 lights) ${full.drawn} of ${full.asked}, ${full.lost} skipped`);
    // ── 9. the end ──
    await room.stop({ dark: true }); await sleep(80); ok([...got].filter(([u]) => u < 32).every(([, b]) => b.every(x => !x)), 'stop({ dark }) with 8 strips that read a film: every lamp at 0'); }
} finally {
  clearInterval(loop); await room.stop(); udp.close();
  await sleep(300); for (const pid of pids) { try { process.kill(pid, 0); process.kill(pid); console.log(`     process ${pid} was still there`); } catch { /* gone */ } }
  if (process.env.IX_LOG) console.log(room.engine.log().slice(-60).join('\n'));
  const said = events.filter(e => (e.kind === 'problem' || e.kind === 'failed' || (e.kind === 'lamps' && !e.owns)) && !/broken|not running|stopped by itself/.test(e.text)); ok(said.length === 0, `the engine had no other complaint${said.length ? `: ${said.slice(0, 3).map(e => e.text)}` : ''}`);
  for (let i = 0; i < 20 && existsSync(dir); i++) { try { rmSync(dir, { recursive: true, force: true }); } catch { await sleep(200); } }
}
console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
