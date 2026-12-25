// MAPPING WITH THE REAL ENGINE, by hand: node tests/interactive/map-real.mts            (a minute; no window at all)
//   node tests/interactive/map-real.mts window <file for the answers>   real windows of the engine: ONLY from a desktop of their own, that nobody sees
// 1. the same picture through Show's own ProjectorGL (in a hidden browser) and through the engine  2. dots where Show's formula says  3. test pictures and calibration files.
// ONE engine at a time: look first whether another test has one. ARTLUX_ENGINE names another engine.
import { fileURLToPath } from 'node:url';
import '../../packages/ix-map/test/hook.ts';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Layer, Mapping, Project } from '../../packages/ix-contracts/src/index.ts';
import type * as MapPure from '../../packages/ix-map/src/mapping.ts';
import type * as Files from '../../packages/ix-map/src/calibration.ts';
import { frameToEngine, startMemory, startRoomEngine, toEngine } from '../../packages/ix-engine/src/index.ts';
import type { Child, EngineOptions } from '../../packages/ix-engine/src/index.ts';

process.env.ARTLUX_NVWARP_PRETEND = '1';
const EXE = process.env.ARTLUX_ENGINE ?? fileURLToPath(new URL('../../engine/target/release/artlux-engine.exe', import.meta.url)), need = createRequire(import.meta.url), { PNG } = need('pngjs');
const { flat, movePoint, onProjector, setEdge, toCurve } = await import('../../packages/ix-map/src/mapping.ts') as typeof MapPure, { readCalibration } = await import('../../packages/ix-map/src/calibration.ts') as typeof Files;
const { buildMpcdi } = await import('../../src/main/mpcdi.ts') as { buildMpcdi(r: object[], date?: string): Buffer };
const windowed = process.argv[2] === 'window', log = windowed ? process.argv[3]! : '', say = (t: string) => { if (log) appendFileSync(log, `${t}\n`); console.log(t); };
let bad = 0; const ok = (good: boolean, text: string) => { if (!good) bad++; say(`${good ? 'ok  ' : 'FAIL'} ${text}`); };
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms)), until = async (f: () => boolean, ms: number) => { const t = performance.now(); while (!f() && performance.now() - t < ms) await sleep(2); return f(); };
const dir = mkdtempSync(join(tmpdir(), 'ix-mapreal-')); mkdirSync(join(dir, 'assets'));

type Pic = { width: number; height: number; data: Uint8Array };
const at = (p: Pic, x: number, y: number) => { const i = (Math.round(y) * p.width + Math.round(x)) * 4; return [p.data[i]!, p.data[i + 1]!, p.data[i + 2]!]; };
const paint = (w: number, h: number, f: (x: number, y: number) => number[]): Pic => { const p = new PNG({ width: w, height: h }); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = f(x, y); p.data.set([r!, g!, b!, 255], (y * w + x) * 4); } return p; };
const write = (name: string, p: Pic) => { const f = join(dir, name); writeFileSync(f, PNG.sync.write(p as never)); return f; };
const fromUrl = (u: string): Pic => PNG.sync.read(Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'));
// White dots on black, 5 × 5, at places Show's formula can be asked for.
const W = 1280, H = 720, places = [0.1, 0.3, 0.5, 0.7, 0.9].flatMap(v => [0.1, 0.3, 0.5, 0.7, 0.9].map(u => [u, v] as [number, number]));
const dots = write('assets/dots.png', paint(W, H, (x, y) => places.some(([u, v]) => Math.hypot(x + 0.5 - u * W, y + 0.5 - v * H) < 7) ? [255, 255, 255] : [0, 0, 0]));
/** How far each dot lies from its place, in pixels: the largest, and how many were found. */
const off = (p: Pic, place: (u: number, v: number) => [number, number]) => { let worst = 0, found = 0; for (const [u, v] of places) { const [cx, cy] = place(u, v).map((q, i) => q * (i ? p.height : p.width)) as [number, number]; let sx = 0, sy = 0, s = 0; for (let y = Math.max(0, Math.floor(cy - 14)); y < Math.min(p.height, cy + 14); y++) for (let x = Math.max(0, Math.floor(cx - 14)); x < Math.min(p.width, cx + 14); x++) { const l = at(p, x, y)[0]!; sx += (x + 0.5) * l; sy += (y + 0.5) * l; s += l; } if (s > 255 * 8) { found++; worst = Math.max(worst, Math.hypot(sx / s - cx, sy / s - cy)); } } return { worst, found }; };
const apart = (a: Pic, b: Pic) => { let most = 0, sum = 0, many = 0; for (let i = 0; i < a.data.length; i++) { if (i % 4 === 3) continue; const d = Math.abs(a.data[i]! - b.data[i]!); most = Math.max(most, d); sum += d; if (d > 8) many++; } return { most, mean: sum / a.data.length * 4 / 3, many: many / a.data.length * 4 / 3 * 100 }; };

const pin: Mapping = { cornerPin: { tl: [0.08, 0.12], tr: [0.9, 0.04], br: [0.96, 0.93], bl: [0.03, 0.85] } };
const curve = [[5, 0.42, 0.42], [1, 0.36, 0.02], [14, 0.6, 0.99]].reduce((m, [i, x, y]) => movePoint(m, i!, [x!, y!]), toCurve(pin));
const soft = setEdge(setEdge(setEdge(flat(), 'left', 0.2), 'bottom', 0.15), 'gamma', 1.8), colours: Mapping = { ...pin, gamma: 1.4, colorGain: [1, 0.8, 0.6], blackLift: [0.05, 0, 0.02] };
const all: Mapping = { ...curve, softEdge: { left: 0.1, right: 0.25, top: 0.1, bottom: 0, gamma: 2.2 }, gamma: 0.8, colorGain: [0.9, 1.1, 1], blackLift: [0, 0.03, 0] };
const crossed: Mapping = { cornerPin: { tl: [0.9, 0.1], tr: [0.1, 0.1], br: [0.9, 0.9], bl: [0.1, 0.9] } }, nothing: Mapping = { cornerPin: { tl: [0.5, 0.5], tr: [0.5, 0.5], br: [0.5, 0.5], bl: [0.5, 0.5] } }, line: Mapping = { cornerPin: { tl: [0, 0], tr: [0.5, 0], br: [1, 0], bl: [0.2, 0] } };
const project = (mapping?: Mapping, width = W, height = H): Project => ({ format: 1, name: 't', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width, height, ...mapping && { mapping } } } } });
const picture = (file: string): Layer => ({ key: `image:${file}`, picture: { kind: 'image', file: `assets/${file}` }, opacity: 1 });
const media = (f: string) => ({ path: join(dir, f), kind: 'image' as const, alpha: false }), output = (m: Mapping | undefined) => (toEngine(project(m), { media, displays: { wall: { x: 0, y: 0, width: W, height: H } } }).fixed as { projectors: { output: object }[] }).projectors[0]!.output;
/** A calibration as a camera would find it: the map of `m`, turned round, for each pixel of the projector. */
function calibrated(m: Mapping, w: number, h: number): string {
  const c = m.cornerPin, xyz = new Float32Array(w * h * 3).fill(NaN), A = (u: number, v: number) => [c.tl[0] + (c.tr[0] - c.tl[0]) * u + (c.bl[0] - c.tl[0]) * v, c.tl[1] + (c.tr[1] - c.tl[1]) * u + (c.bl[1] - c.tl[1]) * v];
  const [ax, ay] = A(1, 0).map((q, i) => q - A(0, 0)[i]!) as [number, number], [bx, by] = A(0, 1).map((q, i) => q - A(0, 0)[i]!) as [number, number], det = ax * by - bx * ay;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const px = (x + 0.5) / w - c.tl[0], py = (y + 0.5) / h - c.tl[1], u = (px * by - bx * py) / det, v = (ax * py - px * ay) / det; if (u >= 0 && u <= 1 && v >= 0 && v <= 1) xyz.set([u, 1 - v, 0], ((h - 1 - y) * w + x) * 3); }   // as Show writes and plays its files: the lowest row first, v upwards
  const f = join(dir, 'hall.mpcdi'); writeFileSync(f, buildMpcdi([{ id: 'north', projW: w, projH: h, geo: { w, h, xyz, kind: 'uv' }, alpha: { w: 16, h: 9, data: new Uint8Array(144).fill(255) } }])); return f;
}
const slanted: Mapping = { cornerPin: { tl: [0.1, 0.1], tr: [0.8, 0.2], br: [0.9, 0.9], bl: [0.2, 0.8] } };   // a parallelogram: straight both ways
const file = readCalibration(calibrated(slanted, W, H)); if (!file.ok) throw new Error(file.reason);
const cal = file.ready('north', join(dir, 'cal')); if (typeof cal === 'string') throw new Error(cal);

say(`engine ${EXE}, built ${statSync(EXE).mtime.toISOString()}`);
if (!windowed) {
  const { start, open } = need('../../packages/ix-map/test/browser.cjs'), b = await start(); let shows: Record<string, Pic> = {}; const tests: Record<string, Pic> = {};
  // A picture with everything: fine lines, soft tones, plain colours.
  const card = paint(W, H, (x, y) => x % 160 === 0 || y % 120 === 0 ? [255, 255, 255] : y < H / 2 ? [x / W * 255, y / H * 510, 128] : (Math.floor(x / 80) + Math.floor(y / 60)) % 2 ? [230, 60, 30] : [20, 90, 200]), cardFile = write('assets/card.png', card), cases = { flat: flat(), pin, curve, soft, colours, all, crossed, nothing, line };
  const plain = write('assets/plain.png', paint(W, H, (x, y) => (Math.floor(x / 160) + Math.floor(y / 120)) % 2 ? [240, 240, 240] : [40, 160, 90])), quad = (x: number, y: number, w: number, h: number): Mapping => ({ cornerPin: { tl: [x, y], tr: [x + w, y + 0.03], br: [x + w - 0.02, y + h], bl: [x + 0.02, y + h - 0.04] } });
  const shape = { polys: [[[0.1, 0.1], [0.9, 0.2], [0.7, 0.9], [0.2, 0.7]]] as [number, number][][] }, keep = { ...shape, keep: true as const }, outputLight = (l: Partial<Mapping>) => output({ ...flat(), ...l });
  const layouts: Record<string, { list: { file: string; m: Mapping }[]; light: Partial<Mapping> }> = {
    'one alone': { list: [{ file: cardFile, m: pin }], light: {} }, 'side by side': { list: [{ file: cardFile, m: quad(0.05, 0.1, 0.4, 0.7) }, { file: plain, m: quad(0.55, 0.2, 0.4, 0.6) }], light: {} },
    'one over another, faded': { list: [{ file: cardFile, m: flat() }, { file: plain, m: { ...quad(0.3, 0.2, 0.5, 0.6), softEdge: { left: 0.3, right: 0, top: 0.2, bottom: 0, gamma: 2.2 } } }], light: { gamma: 1.3, colorGain: [1, 0.8, 0.9], blackLift: [0.06, 0.04, 0.05] } },
    'masks and a curve': { list: [{ file: cardFile, m: { ...curve, projMask: shape } }, { file: plain, m: { ...quad(0.2, 0.2, 0.5, 0.6), projMask: keep } }], light: {} },
    'one mask, inside': { list: [{ file: cardFile, m: { ...curve, projMask: keep } }], light: {} }, 'one mask, outside': { list: [{ file: cardFile, m: { ...pin, projMask: shape } }], light: {} },
  }, stacks: Record<string, Pic> = {};
  try {
    const p = await open(b, 800, 600, '?only&still'), url = (f: string) => `data:image/png;base64,${readFileSync(f).toString('base64')}`;
    for (const [n, m] of Object.entries(cases)) shows[n] = fromUrl(await p.page.evaluate((u: string, m: object, w: number, h: number) => (globalThis as any).demo.through(u, m, w, h), url(cardFile), m, W, H));
    for (const [n, { list, light }] of Object.entries(layouts)) stacks[n] = fromUrl(await p.page.evaluate((l: object, g: object, w: number, h: number) => (globalThis as any).demo.stacked(l, g, w, h), list.map(({ file, m }) => ({ url: url(file), m })), light, W, H));
    { const d = apart(stacks['one alone']!, shows.pin!); ok(d.mean < 0.5 && d.many < 0.5, `the editor: one object as an object is the picture of today, ${d.mean.toFixed(3)} on average, at most ${d.most}`); }
    for (const pattern of ['grid', 'blend', 'focus', 'grey', 'bars', 'checker', 'white', 'black']) for (const follow of [false, true]) if (!follow || !['checker', 'white', 'black'].includes(pattern)) tests[`${pattern}${follow ? '+' : ''}`] = fromUrl(await p.page.evaluate((t: object, s: object, m: object) => (globalThis as any).demo.test1(t, 'Left wall', s, m), { pattern, follow }, { width: W, height: H }, all));
  } finally { await b.stop(); }
  const once = (picture: string, list: object[]) => { const i = join(dir, 'in.json'), o = join(dir, 'out.json'); writeFileSync(i, JSON.stringify({ width: W, height: H, picture, cases: list })); const r = spawnSync(EXE, ['--project-once', i, o], { windowsHide: true, encoding: 'utf8', timeout: 60_000 }); if (r.status !== 0) throw new Error(`the engine says ${r.status} ${r.stderr}`); return Object.fromEntries((JSON.parse(readFileSync(o, 'utf8')).cases as { name: string; rgba: string }[]).map(c => [c.name, { width: W, height: H, data: new Uint8Array(Buffer.from(c.rgba, 'base64')) } as Pic])); };
  const got = once(cardFile, Object.entries(cases).map(([name, m]) => ({ name, output: output(m), brightness: 1, aa: 4 })));
  for (const n of Object.keys(cases)) { const d = apart(got[n]!, shows[n]!); ok(d.mean < 1 && d.many < 1, `${n}: engine and Show's own drawing differ by ${d.mean.toFixed(3)} of 255 on average, ${d.many.toFixed(2)} % by more than 8, at most ${d.most}`); }
  // Several objects and masks: the editor's own drawing against the engine's.
  const hello = spawnSync(EXE, ['--serve'], { input: '{"quit":true}\n', windowsHide: true, encoding: 'utf8', timeout: 20_000 }).stdout, can = (hello.split('\n').flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } }).find(m => Array.isArray(m.can))?.can ?? []) as string[];
  if (!can.includes('pieces') || !can.includes('mask')) say(`skip several objects and masks: this engine says it can ${JSON.stringify(can)}`);
  else for (const [n, { list, light }] of Object.entries(layouts)) {
    const e = once(cardFile, [{ name: n, brightness: 1, aa: 4, output: n.startsWith('one mask') ? { ...output(list[0]!.m), projMask: list[0]!.m.projMask } : outputLight(light), ...!n.startsWith('one mask') && { pieces: list.map(({ file, m: { cornerPin, warp, softEdge, projMask } }, i) => ({ id: `p${i}`, picture: file, cornerPin, warp: warp ?? null, ...softEdge && { softEdge }, ...projMask && { mask: projMask } })) } }])[n]!, d = apart(e, stacks[n]!);
    ok(d.mean < 1.2 && d.many < 1.5, `${n}: engine and editor differ by ${d.mean.toFixed(3)} of 255 on average, ${d.many.toFixed(2)} % by more than 8, at most ${d.most}`);
    if (process.env.IX_KEEP) for (const [who, x] of [['engine', e], ['editor', stacks[n]!]] as const) writeFileSync(join(dir, `${who}-${n.replaceAll(' ', '-')}.png`), PNG.sync.write(Object.assign(new PNG({ width: W, height: H }), { data: Buffer.from(x.data) })));
  }
  const near = once(cardFile, [{ name: 'near', output: output(movePoint(pin, 0, [0.08 + 0.5 / W, 0.12])), brightness: 1, aa: 4 }]).near!, n0 = apart(near, shows.pin!), n1 = apart(got.pin!, shows.flat!); ok(n0.most > 8 && n1.mean > 5, `and the comparison sees a corner half a pixel away: ${n0.mean.toFixed(3)} on average, at most ${n0.most}`);
  if (process.env.IX_KEEP) for (const n of Object.keys(cases)) { writeFileSync(join(dir, `engine-${n}.png`), PNG.sync.write(Object.assign(new PNG({ width: W, height: H }), { data: Buffer.from(got[n]!.data) }))); writeFileSync(join(dir, `show-${n}.png`), PNG.sync.write(shows[n] as never)); }
  const d = once(dots, [...Object.entries({ flat: flat(), pin, curve }).map(([name, m]) => ({ name, output: output(m), brightness: 1, aa: 4 })), { name: 'file', output: {}, brightness: 1, baked: cal }]);
  for (const [n, m] of Object.entries({ flat: flat(), pin, curve, file: slanted })) { const r = off(d[n]!, onProjector(m)); ok(r.found === 25 && r.worst < 0.6, `${n}: ${r.found} of 25 dots where Show's formula puts them, the farthest ${r.worst.toFixed(2)} px away`); }
  for (const [n, p] of Object.entries(tests)) writeFileSync(join(dir, `test-${n.replace('+', '-follows')}.png`), PNG.sync.write(p as never));
  // The test pictures as the engine shows them on a screen: read back from its bake, of the very messages the room sends.
  let up = false, req = 0, rest = ''; const answers = new Map<number, (m: { ok: boolean; error?: string }) => void>(), c = spawn(EXE, ['--serve'], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  c.stdout!.on('data', (x: Buffer) => { up = true; const l = (rest + x).split('\n'); rest = l.pop()!; for (const y of l) if (y.includes('"req"')) { const m = JSON.parse(y); answers.get(m.req)?.(m); } });
  const send = (m: object) => c.stdin!.write(`${JSON.stringify(m)}\n`), ask = (m: object) => new Promise<void>((y, n) => { const id = ++req; answers.set(id, r => r.ok ? y() : n(new Error(r.error))); send({ ...m, req: id }); });
  await until(() => up, 10_000);
  const show = async (name: string, aid: { path: string; over?: number }) => {
    const o: EngineOptions = { media, displays: { wall: { x: 0, y: 0, width: W, height: H } }, aids: { wall: aid } }, base = toEngine(project(all), o); base.fixed = { ...base.fixed, projectors: [] };   // no window here
    let mem = startMemory(); const out = join(dir, `${name}.mp4`);
    for (let i = 0; i < 40; i++) { const m = frameToEngine(base, mem, { t: i * 16, screens: { wall: [picture('card.png')] }, strips: {}, problems: [] }, i * 16, o); mem = m.memory; if (m.doc) send(m.doc); if (!i) await ask({ type: 'bakeBegin', surface: 'screen:wall', path: out, w: W, h: H, fps: 60, bitrate: 60_000_000, audio: false }); await ask({ type: 'bakeFrame', tick: { ...m.tick, ph: 0 } }); await sleep(8); }
    await ask({ type: 'bakeEnd' }); const raw = spawnSync('ffmpeg', ['-v', 'error', '-sseof', '-0.1', '-i', out, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e8, windowsHide: true }).stdout; return { width: W, height: H, data: new Uint8Array(raw) } as Pic;
  };
  try {
    for (const [n, t] of Object.entries(tests)) {
      const follow = n.endsWith('+'), path = join(dir, `test-${n.replace('+', '-follows')}.png`), p = await show(n.replace('+', '_'), { path, ...follow && { over: 0.9 } });
      // Behind it, black or a tenth of the piece.
      const want = paint(W, H, (x, y) => { const i = (y * W + x) * 4, a = t.data[i + 3]! / 255, k = at(card, x, y); return [0, 1, 2].map(j => t.data[i + j]! * a + (follow ? k[j]! * 0.1 : 0) * (1 - a)); }), d = apart(p, want);
      // The film between them blurs colour: fine patterns are held by their mean and by what is far off.
      ok(p.data.length === W * H * 4 && (n === 'checker' || n.startsWith('focus') ? d.mean < 12 : d.mean < 3.5), `${n}: on the screen as it was drawn, ${d.mean.toFixed(2)} of 255 on average`);
    }
  } finally { send({ quit: true }); await sleep(500); c.kill(); }
} else {
  // ── the whole way: the room's messages → a window of the engine → the pixels of that window ──
  const hold = join(dir, 'hold'); process.env.ARTLUX_ENGINE_HOLD = hold; let pids = 0, rest = ''; const taken: number[] = [];
  const spawned = (path: string, args: string[]) => { pids++; const c = spawn(path, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }); c.stdout!.on('data', (d: Buffer) => { const l = (rest + d).split('\n'); rest = l.pop()!; for (const x of l) if (x.includes('"owns"')) taken.push(performance.now()); }); return c as unknown as Child; };
  let place = { x: 20, y: 20, width: W, height: H, window: true }, p = project(pin), layers = [picture('dots.png')], t = 0, heard: string[] = [];
  const r = startRoomEngine({ path: EXE, folder: dir, displays: { wall: place }, spawn: spawned, on: e => heard.push(JSON.stringify(e).slice(0, 200)) }), frame = () => r.show(p, { t: t += 16, screens: { wall: layers }, strips: {}, problems: [] }).map(x => x.text);
  let problems: string[] = []; const loop = setInterval(() => { problems = frame(); }, 16);
  const seen = (): (Pic & { seq: number }) | null => { const f = `${hold}.proj-wall`; if (!existsSync(f)) return null; const b = readFileSync(f); if (b.length < 64 || b.toString('latin1', 0, 8) !== 'ALPROJ01') return null; const w = b.readUInt32LE(20), h = b.readUInt32LE(24), len = b.readUInt32LE(28), o = 64 + b.readUInt32LE(16) * len; return b.length < o + len ? null : { width: w, height: h, data: new Uint8Array(b.subarray(o, o + len)), seq: Number(b.readBigUInt64LE(8)) }; };
  /** The window once it has settled: two readings that are the same as `good` wants, or the last one after the time is over. */
  const settled = async (good: (p: Pic) => boolean) => { const end = performance.now() + 8000; let p: Pic | null = null; while (performance.now() < end) { await sleep(300); p = seen(); if (p && good(p)) return p; } return p; };
  const holds = async (what: string, m: Mapping, w = W, h = H) => { p = project(m, p.room.outputs.wall!.kind === 'screen' ? p.room.outputs.wall!.width : W, H); let x = { worst: 99, found: 0 }; const s = await settled(q => { x = off(q, onProjector(m)); return q.width === w && q.height === h && x.found === 25 && x.worst < 1; }); ok(!!s && s.width === w && s.height === h && x.found === 25 && x.worst < 1, `${what}: ${x.found} of 25 dots in the window (${s?.width} × ${s?.height}), the farthest ${x.worst.toFixed(2)} px away`); };
  try {
    await holds('four corners', pin); await holds('a curve', curve);
    const first = r.engine.pid;
    // A drag: a new place each 16 ms. How long until the engine has taken it, and how many pictures were lost?
    clearInterval(loop); await sleep(300); const waits: number[] = [], before = { ...r.engine.stats }; let late = 0;
    for (let i = 0; i < 300; i++) { const from = performance.now(), n = taken.length; p = project(movePoint(curve, 5, [0.42 + Math.sin(i / 20) / 10, 0.42 + Math.cos(i / 20) / 10])); frame(); if (!await until(() => taken.length > n, 200)) late++; else waits.push(taken[n]! - from); while (performance.now() - from < 16) await sleep(1); }
    waits.sort((a, b) => a - b); ok(late === 0 && waits.at(-1)! < 50, `a drag of 300 steps: taken by the engine after ${waits[150]?.toFixed(1)} ms (middle), ${waits[296]?.toFixed(1)} ms (99 of 100), ${waits.at(-1)?.toFixed(1)} ms at most; ${r.engine.stats.frames - before.frames} frames drawn, ${r.engine.stats.dropped - before.dropped} skipped`);
    ok(r.engine.pid === first && pids === 1, 'the same engine all the time');
    const again = setInterval(() => { problems = frame(); }, 16);
    try {
      place = { ...place, width: 960, height: 600 }; r.displays({ wall: place }); await holds('another size of the window: the shape holds', pin, 960, 600);
      p = project(pin, 1920, H); await holds('another size of the screen: its window takes the new proportions, the shape holds', pin, 960, 360);
      place = { ...place, width: W, height: H }; r.displays({ wall: place });
      for (const [n, m] of Object.entries({ crossed, nothing, line, 'not a number': { cornerPin: { ...pin.cornerPin, tl: [NaN, 0.1] } } as Mapping })) { p = project(m); await sleep(700); ok(r.engine.pid === first && r.engine.state === 'up', `${n}: the engine lives`); }
      await holds('and after them all is right again', pin);
      const grid = write('grid1.png', paint(W, H, (x, y) => x < 40 && y < 40 ? [255, 0, 0] : [0, 60, 0])); r.aids({ wall: { path: grid } }); let q = await settled(s => at(s, 10, 10)[0]! > 200); ok(!!q && at(q, 10, 10)[0]! > 200 && Math.abs(at(q, W - 5, H - 5)[1]! - 60) < 4, `a test picture alone stands straight in the corner of the light (${q && at(q, 10, 10)}), while corners are set`);
      r.aids({ wall: { path: grid, over: 0.9 } }); const [cx, cy] = onProjector(pin)(0.015, 0.025).map((v, i) => v * (i ? H : W)) as [number, number]; q = await settled(s => at(s, 10, 10)[0]! < 10 && at(s, cx, cy)[0]! > 200); ok(!!q && at(q, 10, 10)[0]! < 10 && at(q, cx, cy)[0]! > 200, `following: its corner is at ${cx.toFixed(0)}, ${cy.toFixed(0)}, where the corner of the piece is`);
      r.aids({}); await holds('taken away: the piece again', pin);
      const left = r.calibrations({ wall: cal }); ok(!Object.keys(left).length, 'the calibration file is taken'); let x = { worst: 99, found: 0 }; await settled(s => (x = off(s, onProjector(slanted))).found === 25 && x.worst < 1.5); ok(x.found === 25 && x.worst < 1.5, `a calibration file: ${x.found} of 25 dots where its map says, the farthest ${x.worst.toFixed(2)} px away`);
      r.calibrations({}); await holds('without the file: the corners again', pin);
      ok(pids === 1 && !problems.length, `one engine from the beginning to the end, no problem said${problems.length ? `: ${problems}` : ''}`);
    } finally { clearInterval(again); }
  } catch (e) { ok(false, String((e as Error).stack)); } finally { clearInterval(loop); await r.stop(); if (bad) say(heard.slice(-12).join('\n')); }
}
await sleep(200); if (process.env.IX_KEEP) say(`kept in ${dir}`); else try { rmSync(dir, { recursive: true, force: true }); } catch { /* left in temp */ }
say(bad ? `${bad} FAILED` : 'ALL GOOD'); process.exit(bad ? 1 : 0);
