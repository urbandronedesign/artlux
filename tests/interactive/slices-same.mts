// By hand, on Windows, all on the processor and without any window: SLICES, one picture that a projector cuts (plans/artlux-interactive/slices.md).
// node tests/interactive/slices-same.mts <path of artlux-engine.exe> [<folder of a built app (ARTLUX_IX_OUT)> <folder with its addons>]
// 1. One picture, three slices (corners, a curve, a mask with a soft edge), from the document through the native engine and through the browser output, compared point by point.
//    The same for slices of any shape: a polygon in a curve, an ellipse on slanted corners, one with a hole, the two halves of a cut, and sixteen at once.
// 2. With a built app: the whole way to the window of its browser output, against what each point must be, with test pictures on one slice. IX_TMP: keep the pictures there.
import { fork, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { alone } from '../../packages/ix-browser/test/alone.mts';
import { toEngine } from '../../packages/ix-engine/src/index.ts';
import type { Piece, Project } from '../../packages/ix-contracts/src/index.ts';

process.env.ARTLUX_NVWARP_PRETEND = '1';
const here = fileURLToPath(new URL('.', import.meta.url)), [exe, app, addons] = process.argv.slice(2).map(p => resolve(p)); if (!exe) { console.log('Which engine?'); process.exit(1); }
const need = createRequire(import.meta.url), { PNG } = need('pngjs'), keep = process.env.IX_TMP, dir = keep ?? mkdtempSync(join(tmpdir(), 'ix-slices-')); mkdirSync(join(dir, 'assets'), { recursive: true });
let bad = 0; const ok = (good: boolean, text: string) => { if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`); };
const paint = (name: string, w: number, h: number, f: (x: number, y: number) => number[]) => { const p = new PNG({ width: w, height: h }); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.data.set([...f(x, y), 255].slice(0, 4).map(Math.round), (y * w + x) * 4); writeFileSync(join(dir, name), PNG.sync.write(p)); };
const W = 640, H = 360, STEP = 3, SHARE = 0.005;
try {
  paint('assets/chart.png', 1280, 360, (x, y) => [x * 255 / 1279, y * 255 / 359, (x >> 4 ^ y >> 4) & 1 ? 230 : 30]);
  const quad = (x: number, y: number, w: number, h: number): Piece['cornerPin'] => ({ tl: [x, y + 0.05], tr: [x + w, y], br: [x + w - 0.03, y + h], bl: [x + 0.02, y + h - 0.04] }), net = { points: Array.from({ length: 16 }, (_, i): [number, number] => { const u = i % 4 / 3, v = (i >> 2) / 3; return [0.36 + 0.28 * u, 0.1 + 0.75 * v + 0.06 * Math.sin(u * 3)]; }) }, flat = { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] } as Piece['cornerPin'];
  const pieces: Piece[] = [{ name: 'Corners', input: 'Picture', part: [0, 0, 1 / 3, 1], cornerPin: quad(0.02, 0.1, 0.32, 0.8) }, { name: 'Curve', input: 'Picture', part: [1 / 3, 0, 1 / 3, 1], cornerPin: flat, warp: net }, { name: 'Column', input: 'Picture', part: [0.6, 0.15, 0.4, 0.7], cornerPin: quad(0.6, 0.05, 0.38, 0.9), softEdge: { left: 0.25, right: 0, top: 0.1, bottom: 0, gamma: 1.8 }, projMask: { polys: [[[0, 0], [1, 0.1], [0.9, 1], [0.1, 0.8]]], keep: true } }];
  const inside = (s: [number, number][]) => ({ projMask: { polys: [s], keep: true as const } }), round = Array.from({ length: 96 }, (_, i): [number, number] => [0.5 + 0.5 * Math.cos(i / 48 * Math.PI), 0.5 + 0.5 * Math.sin(i / 48 * Math.PI)]), five: [number, number][] = [[0, 0.35], [0.5, 0], [1, 0.3], [0.85, 1], [0.1, 0.9]], hole: [number, number][] = [[0.4, 0.4], [0.62, 0.45], [0.5, 0.7]];
  const lean = quad(0.1, 0.1, 0.8, 0.8), half = (side: 1 | -1) => { const f = ([x, y]: [number, number]) => side * (x * 0.9 + y * 0.2 - 0.55) + 2 / W; return round.flatMap((p, i) => { const q = round[(i + 1) % round.length]!, a = f(p), b = f(q), t = a / (a - b); return [...a >= 0 ? [p] : [], ...(a >= 0) !== (b >= 0) ? [[p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] as [number, number]] : []]; }); };
  const shapes: Record<string, Piece[]> = { 'a polygon in a curve': [{ ...pieces[1]!, ...inside(five) }], 'an ellipse': [{ ...pieces[0]!, part: [0.2, 0.1, 0.5, 0.8], cornerPin: lean, ...inside(round) }], 'a hole': [{ ...pieces[0]!, part: [0.2, 0.1, 0.5, 0.8], cornerPin: lean, ...inside([...round, round[0]!, ...hole, hole[0]!, round[0]!]) }], 'two halves': ([1, -1] as const).map((k, i) => ({ name: `Half ${i}`, input: 'Picture', part: [0.2, 0.1, 0.5, 0.8], cornerPin: lean, ...inside(half(k)) })),
    'sixteen shapes': Array.from({ length: 16 }, (_, k) => ({ name: `S${k}`, input: 'Picture', part: [k % 4 / 4, (k >> 2) / 4, 0.25, 0.25], cornerPin: quad(k % 4 / 4 + 0.01, (k >> 2) / 4 + 0.01, 0.22, 0.2), ...k % 2 ? { warp: { points: net.points.map(([x, y]): [number, number] => [(x - 0.36) * 0.8 + k % 4 / 4 + 0.01, (y - 0.1) * 0.24 + (k >> 2) / 4 + 0.01]) } } : {}, ...inside(k % 3 ? round : five) })) };
  const project = (list: Piece[]): Project => ({ format: 1, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: { wall: { kind: 'screen', name: 'Wall', width: W, height: H, picture: { width: 1280, height: 360 }, pieces: list } } } });
  const told = (list: Piece[], to: string) => (toEngine(project(list), { media: () => null as never, displays: { wall: { x: 0, y: 0, width: W, height: H } } }).fixed as any).projectors[0].pieces.map(({ surfaceId, ...p }: any) => ({ ...p, picture: to }));
  const sets: Record<string, Piece[]> = { 'three slices': pieces, ...Object.fromEntries(pieces.map(p => [`${p.name} alone`, [p]])), ...shapes }, job = (to: string) => ({ width: W, height: H, picture: to, cases: Object.entries(sets).map(([name, l]) => ({ name, output: {}, pieces: told(l, to) })) });
  alone(); writeFileSync(join(dir, 'in.json'), JSON.stringify(job(join(dir, 'assets/chart.png'))));
  const r = spawnSync(exe, ['--project-once', join(dir, 'in.json'), join(dir, 'out.json'), '--allow-software', '--software'], { encoding: 'utf8', windowsHide: true }); if (r.status) throw new Error(`the engine: ${r.stderr}`);
  const native = JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8')) as { adapter: string; cases: { name: string; rgba: string; why?: object }[] }, w = await need('../../packages/ix-browser/test/window.cjs').open('draw.html', dir);
  try {
    console.log(`     native: ${native.adapter}\n     browser: ${await w.run('window.adapter')}`);
    const mine = await w.run('window.draw', job('/files/assets/chart.png')) as typeof native.cases;
    native.cases.forEach((n, i) => {
      const m = mine[i]!, a = Buffer.from(n.rgba, 'base64'), b = Buffer.from(m.rgba, 'base64'); let over = 0, most = 0, other = 0, lit = 0;
      for (let k = 0; k < a.length; k += 4) { const d = Math.max(...[0, 1, 2].map(c => Math.abs(a[k + c]! - b[k + c]!))); if (d) other++; if (d > STEP) over++; most = Math.max(most, d); if (a[k]! + a[k + 1]! + a[k + 2]!) lit++; }
      const of = W * H; ok(a.length === b.length && lit > of / 10 && over <= of * SHARE && !Object.keys(n.why ?? {}).length && !Object.keys(m.why ?? {}).length, `${n.name}: ${other} of ${of} points differ at all, ${over} by more than ${STEP} of 255, at most ${most}; ${(lit / of * 100).toFixed(0)} % is lit ${JSON.stringify([n.why, m.why])}`);
      if (keep) for (const [who, x] of [['native', a], ['browser', b]] as const) writeFileSync(join(keep, `${i}-${who}.png`), PNG.sync.write(Object.assign(new PNG({ width: W, height: H }), { data: x })));
    });
    for (const e of w.errors) ok(false, e);
  } finally { await w.stop(); }
  if (app && addons) {
    paint('assets/wide.png', 1280, 360, (x, y) => [(x + 0.5) * 255 / 1280, (y + 0.5) * 255 / 360, 128]); paint('assets/square.png', 360, 360, (x, y) => [(x + 0.5) * 255 / 360, (y + 0.5) * 255 / 360, 128]);
    paint('aid.png', 640, 360, x => (x < 320 ? [255, 0, 0, 255] : [0, 0, 0, 0]));
    await (need('esbuild') as typeof import('esbuild')).build({ entryPoints: [join(here, 'slices-main.ts')], outfile: join(app, 'main/slices-main.js'), bundle: true, platform: 'node', target: 'node22', logLevel: 'error', format: 'cjs', external: ['electron'], plugins: [{ name: 'look', setup(b) { b.onResolve({ filter: /^electron$/ }, a => (/browser-output\.ts$/.test(a.importer) ? { path: join(here, 'output-electron.ts') } : null)); } }] });
    const env: NodeJS.ProcessEnv = { ...process.env, ARTLUX_IX_ADDONS: addons, ARTLUX_IX_SOFTWARE: '1' }; delete env.ELECTRON_RUN_AS_NODE;
    const c = fork(join(app, 'main/slices-main.js'), [`--user-data-dir=${join(dir, 'profile')}`, dir], { execPath: need('electron') as string, env, windowsHide: true } as object), late = setTimeout(() => { ok(false, 'it does not end'); c.kill(); }, 120_000); let end = false;
    await new Promise<void>(q => { c.on('exit', () => q()); c.on('message', (m: { ok?: boolean; text?: string; fail?: string; end?: true }) => { if (m.text !== undefined) ok(m.ok!, m.text); if (m.fail) ok(false, m.fail); if (m.end) end = true; }); }); clearTimeout(late); if (!end) ok(false, 'it ended too early');
  }
} finally { if (!keep) rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); }
console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
