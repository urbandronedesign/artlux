// By hand, with the REAL engine: node packages/ix-engine/test/placed-real.mts [path of artlux-engine.exe]   (some seconds)
// A picture with a Transform on a screen, read back pixel by pixel through the engine's bake. Opens no window, sends nothing to lamps.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Layer, Project, Transform } from '@artlux/ix-contracts';
import { frameToEngine, startEngine, startMemory, toEngine } from '../src/index.ts';
import type { Child, EngineOptions } from '../src/index.ts';
import { mediaIn } from '../src/media.ts';
import { filmIsReady } from '../src/translate.ts';

process.env.ARTLUX_NVWARP_PRETEND = '1'; delete process.env.ARTLUX_ENGINE_HOLD;
const exe = process.argv[2] ?? process.env.ARTLUX_ENGINE ?? fileURLToPath(new URL('../../../engine/target/release/artlux-engine.exe', import.meta.url));
if (!existsSync(exe)) { console.log(`no engine at ${exe}`); process.exit(1); }
const W = 640, H = 360, dir = mkdtempSync(join(process.env.IX_TMP ?? tmpdir(), 'ix-placed-')), sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms)); let bad = 0;
const ok = (good: boolean, text: string) => { if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`); };
const ff = (...a: string[]) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { windowsHide: true, maxBuffer: 1 << 30 }); if (r.status) throw new Error(String(r.stderr)); return r.stdout; };
// Four fields: red and green above, blue and white below.
const four = `color=black:s=${W}x${H}:r=30:d=6,format=gbrp,geq=r='255*(lt(X,${W / 2})*lt(Y,${H / 2})+gte(X,${W / 2})*gte(Y,${H / 2}))':g='255*gte(X,${W / 2})':b='255*gte(Y,${H / 2})'`;
ff('-f', 'lavfi', '-i', four, '-frames:v', '1', join(dir, 'four.png')); ff('-f', 'lavfi', '-i', four, '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-qp', '4', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', join(dir, 'four.mp4'));
const T = (x: number, y: number, sx = 1, sy = sx, turn = 0): Transform => { const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180); return { kind: 'transform', m: [c * sx, 0, s * sx, 0, 0, 1, 0, 0, -s * sy, 0, c * sy, 0, x, 0, y, 1] }; };
const cases = [[0, 0, 1, 1, 0], [250, 100, 1, 1, 0], [0, 0, 0.5, 0.5, 0], [0, 0, 1, 1, 90], [-200, 0, 0.6, 0.4, 30], [0, 0, -1, 1, 0], [300, -200, 2, 2, -60], [0, 0, 0, 1, 0]] as const;
const layer = (kind: string, t: number, c: typeof cases[number], opacity = 1): Layer => ({ ...kind === 'film' ? { key: 'film:p', picture: { kind: 'film', player: 'p', file: 'four.mp4', time: t, playing: true } } : { key: 'image:four', picture: { kind: 'image', file: 'four.png' } }, opacity, transform: T(...c) } as Layer);
const plan = (['image', 'film'] as const).flatMap(kind => cases.map(c => ({ what: `${kind} ${c}`, c, o: 1, layers: (t: number): Layer[] => [layer(kind, t, c)] })));
plan.push({ what: 'image at 0.5 over white', c: cases[2], o: 0.5, layers: () => [{ key: 'fill:one', picture: { kind: 'fill', colour: { r: 1, g: 1, b: 1 } }, opacity: 1 }, layer('image', 0, cases[2], 0.5)] });
const EACH = 10, LEAD = 60, out = join(dir, 'out.mp4');

const project = { format: 1, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { outputs: { wall: { kind: 'screen', name: 'Wall', width: W, height: H } } } } as unknown as Project;
const opt: EngineOptions = { media: mediaIn(dir, () => performance.now()) }, base = toEngine(project, opt); let mem = startMemory(), up = false, req = 0, pid = 0; const answers = new Map<number, (m: { ok: boolean; error?: string }) => void>();
const eng = startEngine({ path: exe, greet: () => [base.output], on: e => { up ||= e.kind === 'state' && e.state === 'up'; if (e.kind === 'film') mem = filmIsReady(mem, e.source, e.path); if (e.kind === 'failed') ok(false, e.text); }, spawn: (a, b) => { const c = spawn(a, b, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }); pid = c.pid!; let rest = ''; c.stdout.on('data', (d: Buffer) => { const l = (rest + d).split('\n'); rest = l.pop()!; for (const x of l) if (x.includes('"bake"')) { const m = JSON.parse(x); answers.get(m.req)?.(m); } }); return c as unknown as Child; } });
try {
  eng.start(); for (let i = 0; i < 1000 && !up; i++) await sleep(10);
  const ask = async (m: object) => { const id = ++req, a = new Promise<{ ok: boolean; error?: string }>(r => answers.set(id, r)); eng.send({ ...m, req: id }); const r = await a; if (!r.ok) throw new Error(r.error); };
  for (let i = 0; i < LEAD + plan.length * EACH; i++) {
    // At first both, at rest: then they are open.
    const t = i * 1000 / 60, layers = i < LEAD ? [layer('image', 0, cases[0]), layer('film', t, cases[0])] : plan[Math.floor((i - LEAD) / EACH)]!.layers(t);
    // The one that is not shown stays listed, silent.
    for (const k of ['image', 'film']) { const l = layer(k, t, cases[0], 0); if (!layers.some(x => x.key === l.key)) layers.unshift(l); }
    const m = frameToEngine(base, mem, { t, screens: { wall: layers }, strips: {}, problems: [] }, performance.now(), opt); mem = m.memory; if (m.doc) eng.send(m.doc);
    if (!i) await ask({ type: 'bakeBegin', surface: 'screen:wall', path: out, w: W, h: H, fps: 60, bitrate: 60_000_000, audio: false });
    await ask({ type: 'bakeFrame', tick: { ...m.tick, ph: 0 } }); if (i < LEAD) await sleep(16);
  }
  await ask({ type: 'bakeEnd' });
} finally { await eng.stop(); await sleep(200); try { process.kill(pid, 0); process.kill(pid); } catch { /* gone */ } }

const px = ff('-i', out, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'), size = W * H * 3; ok(px.length === size * (LEAD + plan.length * EACH), `${px.length / size} images read back`);
plan.forEach(({ what, c: [x, y, sx, sy, turn], o }, n) => {
  const at = (LEAD + n * EACH + EACH - 1) * size, r = turn * Math.PI / 180, field = (u: number, v: number) => u < 0.5 ? v < 0.5 ? [255, 0, 0] : [0, 0, 255] : v < 0.5 ? [0, 255, 0] : [255, 255, 255]; let wrong = 0, points = 0, lit = 0, first = '';
  for (let py = 4; py < H; py += 7) for (let qx = 4; qx < W; qx += 7) {
    const X = qx + 0.5 - W / 2 - x * H / 1000, Y = py + 0.5 - H / 2 - y * H / 1000, u = (Math.cos(r) * X + Math.sin(r) * Y) / sx / W + 0.5, v = (-Math.sin(r) * X + Math.cos(r) * Y) / sy / H + 0.5;
    // Beside every edge the film of the bake is soft: 5 pixels are left out.
    const m = [[u, sx * W], [u - 1, sx * W], [v, sy * H], [v - 1, sy * H], [u - 0.5, sx * W], [v - 0.5, sy * H]].some(([d, s]) => Math.abs(d! * s!) < 5); if (sx !== 0 && m) continue;
    const inside = sx !== 0 && u > 0 && u < 1 && v > 0 && v < 1, want = (inside ? field(u, v) : [0, 0, 0]).map(q => o === 1 ? q : 255 * (1 - o) + q * o), p = at + (py * W + qx) * 3; points++; if (inside) lit++;
    if (want.some((q, i) => Math.abs(q - px[p + i]!) > 14)) { wrong++; first ||= ` at ${qx},${py}: ${[...px.subarray(p, p + 3)]}, not ${want}`; }
  }
  ok(!wrong, `${what}: ${points} points, ${lit} on the picture, ${wrong} wrong${first}`);
});
if (!process.env.IX_SHOW) rmSync(dir, { recursive: true, force: true });
console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
