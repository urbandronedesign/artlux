// By hand, on Windows: the browser output of the app, on the processor, in four parts side by side (half a minute; IX_PART=2,4 for some of them). With IX_CARD=1 beside the REAL native engine, both on the graphics card: with outputs that engine knows no processor.
// node tests/interactive/output-same.mts <folder of a built app (ARTLUX_IX_OUT)> <folder with output-engine.node and hap.node> [path of artlux-engine.exe]
// First the native engine plays all steps and ends, then the browser output. Colours set by hand must give the same bytes; of those read from a picture one in a hundred may be one step of the picture away. No window is shown, nothing leaves this PC.
import { fork, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { alone } from '../../packages/ix-browser/test/alone.mts';
import type { Child } from '../../packages/ix-engine/src/index.ts';

process.env.ARTLUX_NVWARP_PRETEND = '1';
const here = fileURLToPath(new URL('.', import.meta.url)), [app, addons, exe = join(here, '../../engine/target/release/artlux-engine.exe')] = process.argv.slice(2).map(p => resolve(p)) as [string, string, string?];
if (!app || !addons || !existsSync(join(app, 'output/index.html'))) { console.log('Which built app? npm run build:interactive with ARTLUX_IX_OUT first.'); process.exit(1); }
const require = createRequire(import.meta.url), esbuild = require('esbuild') as typeof import('esbuild'), dir = mkdtempSync(join(tmpdir(), 'ix-same-')), assets = join(dir, 'assets'); mkdirSync(assets);
const pack = (from: string, to: string, more: object) => esbuild.build({ entryPoints: [join(here, from)], outfile: to, bundle: true, platform: 'node', target: 'node22', logLevel: 'error', ...more });
const ff = (...a: string[]) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { windowsHide: true }); if (r.status) throw new Error(String(r.stderr)); };
// `setparams`: the options for the encoder alone leave two of the three tags away.
const h264 = ['-vf', 'scale=out_color_matrix=bt709:out_range=tv,setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv', '-c:v', 'libx264', '-preset', 'ultrafast', '-qp', '4', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
const map = "geq=r='X*255/1279':g='Y*255/719':b='128'", four = "geq=r='255*(lt(X,320)*lt(Y,180)+gte(X,320)*gte(Y,180))':g='255*gte(X,320)':b='255*gte(Y,180)'";
/** One step of a bright picture is 3 of 255 on a lamp, after its gamma. */
const STEP = 3, SHARE = 0.01;
let bytes = 0, other = 0;
/** On the real card: one at a time on this PC. IX_KEEP: a folder for the answers of both. */
const CARD = !!process.env.IX_CARD || !!process.env.IX_COST, keep = (who: string, a: object | null) => { if (process.env.IX_KEEP && a) writeFileSync(join(process.env.IX_KEEP, `${who}-${CARD ? 'card' : 'processor'}.json`), JSON.stringify(a)); };
let bad = 0; const ok = (good: boolean, text: string) => { if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${text}`); };
try {
  ff('-f', 'lavfi', '-i', `color=black:s=1280x720,format=gbrp,${map}`, '-frames:v', '1', join(assets, 'map.png'));
  ff('-f', 'lavfi', '-i', "color=black:s=1000x500,format=gbrp,geq=r='255*lt(abs(Y-250),50)':g='255*lt(Y,50)':b='255*lt(X,50)'", '-frames:v', '1', join(assets, 'bands.png'));
  ff('-f', 'lavfi', '-i', `color=black:s=640x360,format=gbrp,${four}`, '-frames:v', '1', join(assets, 'four.png'));
  ff('-loop', '1', '-i', join(assets, 'map.png'), '-t', '2', '-r', '30', ...h264, join(assets, 'map.mp4')); ff('-loop', '1', '-i', join(assets, 'map.png'), '-t', '2', '-r', '30', '-c:v', 'hap', join(assets, 'map.mov'));
  ff('-loop', '1', '-i', join(assets, 'four.png'), '-t', '2', '-r', '30', ...h264, join(assets, 'four.mp4')); ff('-loop', '1', '-i', join(assets, 'four.png'), '-t', '2', '-r', '30', '-c:v', 'hap', join(assets, 'four.mov'));
  ff('-f', 'lavfi', '-i', 'color=red:s=640x360:r=30:d=2,format=gbrp', ...h264, join(assets, 'red.mp4'));
  // Red for a second, then green. And an image that takes a while to read.
  ff('-f', 'lavfi', '-i', 'color=red:s=640x360:r=30:d=1', '-f', 'lavfi', '-i', 'color=lime:s=640x360:r=30:d=1', '-filter_complex', '[0][1]concat', '-c:v', 'hap', join(assets, 'turn.mov')); ff('-f', 'lavfi', '-i', "nullsrc=s=6000x4000,format=rgb24,noise=alls=100:allf=t", '-frames:v', '1', join(assets, 'large.png'));
  // Without its tags, and one of the old kind: how each output reads a small film that does not say what it is.
  ff('-i', join(assets, 'four.mp4'), '-c:v', 'libx264', '-qp', '4', '-vf', 'setparams=colorspace=unknown:color_primaries=unknown:color_trc=unknown', join(assets, 'untagged.mp4'));
  ff('-i', join(assets, 'four.mp4'), '-c:v', 'libx264', '-qp', '4', '-vf', 'setparams=colorspace=smpte170m:color_primaries=smpte170m:color_trc=smpte170m', join(assets, 'old.mp4'));
  // Every point another colour: a row or a column too far would be seen at once.
  ff('-f', 'lavfi', '-i', "color=black:s=1280x720,format=gbrp,geq=r='random(1)*255':g='random(2)*255':b='random(3)*255'", '-frames:v', '1', join(assets, 'noise.png'));
  if (process.env.IX_COST) for (const [n, size] of [['big', '1920x1080'], ['huge', '3840x2160']] as const) { ff('-f', 'lavfi', '-i', `testsrc2=s=${size}:r=30:d=10`, ...h264.map(x => (x === '4' ? '22' : x)), join(assets, `${n}.mp4`)); ff('-f', 'lavfi', '-i', `testsrc2=s=${size}:r=30:d=10`, '-c:v', 'hap', join(assets, `${n}.mov`)); }
  // Whole outside, nothing in it.
  writeFileSync(join(assets, 'broken.png'), Buffer.concat([readFileSync(join(assets, 'four.png')).subarray(0, 60), Buffer.alloc(200, 7)]));
  let native: Record<string, number[]> | null = null;
  if (CARD && !process.env.IX_COST) {
    alone();
    await pack('output-steps.ts', join(dir, 'steps.mjs'), { format: 'esm', external: [] });
    const { answers, lamps, room } = await import(pathToFileURL(join(dir, 'steps.mjs')).href) as typeof import('./output-steps.ts'), l = await lamps(), pids: number[] = [];
    const p = room(dir, l, (path, args) => { const c = spawn(path, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }); pids.push(c.pid!); return c as unknown as Child; }, exe);
    try { native = await answers(p, l); keep('native', native); } finally { await p.stop(); l.close(); await new Promise(r => setTimeout(r, 300)); for (const pid of pids) try { process.kill(pid); console.log(`     the engine ${pid} was still there`); } catch { /* It has ended. */ } }
  }
  await pack('output-main.ts', join(app, 'main/output-main.js'), { format: 'cjs', external: ['electron'], plugins: [{ name: 'look', setup(b: import('esbuild').PluginBuild) { b.onResolve({ filter: /^electron$/ }, a => (/browser-output\.ts$/.test(a.importer) ? { path: join(here, 'output-electron.ts') } : null)); } }] });
  const env = { ...process.env, ARTLUX_IX_ADDONS: addons, IX_FAKE_NDI: join(here, 'fake-ndi.cjs'), ...!CARD && { ARTLUX_IX_SOFTWARE: '1' } }; delete (env as NodeJS.ProcessEnv).ELECTRON_RUN_AS_NODE;
  const run = async (part: number) => {
  const c = fork(join(app, 'main/output-main.js'), [`--user-data-dir=${join(dir, `profile${part}`)}`, dir], { execPath: require('electron') as unknown as string, env: { ...env, IX_PART: String(part) }, silent: false, windowsHide: true } as object);
  const late = setTimeout(() => { ok(false, 'it does not end'); c.kill(); }, 240_000); let end = false;
  await new Promise<void>(r => { c.on('exit', () => r()); c.on('message', (m: { ok?: boolean; text?: string; up?: number; answers?: Record<string, number[]>; fail?: string; end?: true }) => {
    if (m.text !== undefined) ok(m.ok!, m.text); if (m.up !== undefined) console.log(`     up after ${m.up.toFixed(0)} ms`); if (m.fail) ok(false, m.fail); if (m.end) end = true;
    if (m.answers) keep('browser', m.answers);
    if (m.answers && native) for (const [name, a] of Object.entries(native)) { const b = m.answers[name]!, d = a.map((v, i) => Math.abs(v - b[i]!)), most = Math.max(...d), n = d.filter(Boolean).length; const read = !/^(colours|black|a broken)/.test(name); if (read) { bytes += a.length; other += n; } ok(a.length === b.length && most <= (read ? STEP : 0), `${name}: ${n ? `${n} of ${a.length} bytes differ, at most by ${most}` : `${a.length} bytes, the same`}${a.some(Boolean) || name === 'black' ? '' : ' (BLACK)'}`); if (process.env.IX_BYTES && n) console.log(`       ${a.slice(0, 24)}\n       ${b.slice(0, 24)}`); }
  }); }); clearTimeout(late); if (!end) ok(false, `part ${part} ended too early`);
  };
  // On the processor side by side; the card has one at a time.
  const parts = process.env.IX_COST || process.env.IX_STEPS ? [0] : (process.env.IX_PART ?? '1,2,3,4').split(',').map(Number);
  if (CARD) for (const n of parts) await run(n); else await Promise.all(parts.map(run));
  if (native) ok(other <= bytes * SHARE, `of ${bytes} bytes read from pictures ${other} differ`);
} finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }); }
console.log(bad ? `\n${bad} FAILED` : '\nALL GOOD'); process.exit(bad ? 1 : 0);
