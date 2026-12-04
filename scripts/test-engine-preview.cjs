#!/usr/bin/env node
// THE EDITOR SHOWS THE ENGINE'S PREVIEW OF A FILM INSTEAD OF DECODING IT (engine preview.rs, main enginePreview.ts,
// the SDK's createEnginePreviews in plugins/hap and plugins/mp4). A 4K film — HAP Q by default, or `--mp4 <film>` — on a
// surface sampled by a strip of LEDs, the output on (Art-Net to 127.0.0.1), the native engine owning the wire — run twice:
//   A  ARTLUX_ENGINE_PREVIEW=0: the editor decodes the film itself (as before);
//   B  the default: the engine sends the editor its preview and the editor decodes nothing.
// Checked: B turns previews on and delivers frames (main's and the renderer's own lines); the app's processes (not the
// engine) use far less CPU in B than in A (HAP: the decode was the CPU's; MP4: the GPU's VIDEO DECODER is measured
// too — nvidia-smi, the whole machine, engine included — and is lower in B); the Stage still shows the film in B.
//
//   node scripts/test-engine-preview.cjs --packaged <ArtLux.exe> [--hap <4K HAP .mov> | --mp4 <4K .mp4>] [--keep]
'use strict';
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

if (process.platform !== 'win32') { console.log('Windows only — skipped'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..');
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const EXE = arg('--packaged') ? path.resolve(arg('--packaged')) : null;
const MP4 = arg('--mp4') ? path.resolve(arg('--mp4')) : null;
const FILM = MP4 ?? path.resolve(arg('--hap') ?? process.env.ARTLUX_HAP_4K ?? 'E:/zaki/artlux-engine-test/H4K-heavy-hour/media/h4k_hapq.mov');
if (!EXE || !fs.existsSync(FILM)) { console.error('usage: node scripts/test-engine-preview.cjs --packaged <ArtLux.exe> [--hap <4K HAP .mov> | --mp4 <4K .mp4>]'); process.exit(2); }
/** The GPU's video decoder load (%, nvidia-smi — the whole machine), or NaN without one. */
function decoderLoad() { try { return Number(execSync('nvidia-smi --query-gpu=utilization.decoder --format=csv,noheader,nounits').toString().trim().split(String.fromCharCode(10))[0].trim()); } catch { return NaN; } }
const KEEP = process.argv.includes('--keep');
// `--soak <s>`: run each mode this much longer before measuring (a GPU process that dies does so within seconds to minutes).
const SOAK = Number(arg('--soak') ?? 0);
const CDP_PORT = '9394';
const WORK = path.join(os.tmpdir(), 'artlux-engine-preview');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));

const failures = [];
const note = (ok, label, detail) => { console.log(`   ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`); if (!ok) failures.push(label); };

function buildProject() {
  const file = path.join(WORK, 'preview.artlux');
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z',
    surfaces: [{ id: 'sF', name: 'Film', x: 0.1, y: 0.1, width: 0.8, height: 0.45, rotation: 0, zIndex: 0, content: { type: 'VIDEO', url: FILM, opacity: 1 } }],
    fixtures: [{ id: 'strip', name: 'Strip', surfaceId: 'sF', x: 0.1, y: 0.3, width: 0.8, height: 0.05, rotation: 0, ledCount: 120, universe: 0, startAddress: 1, colorOrder: 'RGB', channelsPerPixel: 3, controllerId: 'ctl' }],
    controllers: [{ id: 'ctl', name: 'Pixels', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0 }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    // An hour long: at the end of a 60 s timeline the show stops and the film pauses (a soak once measured that as the
    // app's CPU "falling" at +60–90 s, previews or not).
    timeline: { layers: [], clips: [], duration: 3600, fps: 30, markers: [], inPoint: null, outPoint: null, loop: false, trackingTakes: [], lightingTakes: [], lightingSequences: [] },
    schedule: [], assets: [], projectorOutputs: [], projectorFpsCap: 0, projectorBrightness: 1,
  }, null, 2));
  return file;
}

/** CPU seconds of every ArtLux process of THIS run (its scratch profile on the command line) — never the owner's. By
 *  the launched exe's own name: the dev line's is "ArtLux Dev.exe" (docs/BRANCHES.md), and "ArtLux.exe" read 0 % there. */
function appCpu(profile) {
  const ps = path.join(WORK, 'cpu.ps1');
  fs.writeFileSync(ps, `
$tag = '${profile.split(String.fromCharCode(92)).join('/')}'.ToLower()
$sum = 0.0
Get-CimInstance Win32_Process -Filter "Name='${path.basename(EXE)}'" | ForEach-Object {
  $cl = ("" + $_.CommandLine).Replace([char]92, '/').ToLower()
  if ($cl.Contains($tag)) { $p = Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue; if ($p) { $sum += $p.TotalProcessorTime.TotalSeconds } }
}
Write-Output $sum.ToString([System.Globalization.CultureInfo]::InvariantCulture)
`);
  return Number(execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${ps}"`).toString().trim());
}

async function run(name, env0) {
  const profile = path.join(WORK, `profile-${name}`);
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: true } }));
  const logf = path.join(WORK, `app-${name}.log`);
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env, ARTLUX_CDP_PORT: CDP_PORT, ...env0 };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(EXE, [...require('./lib/test-app.cjs').appArgs(EXE), `--user-data-dir=${profile}`, '--native-engine', `--project=${buildProject()}`], { env, stdio: ['ignore', log, log] });
  let browser = null;
  const out = { cpu: NaN, stage: NaN, dec: NaN, console: [] };
  try {
    let ver = null;
    for (let i = 0; i < 90 && !ver; i++) { try { ver = JSON.parse(await get(`http://127.0.0.1:${CDP_PORT}/json/version`)); } catch { await sleep(1000); } }
    if (!ver) throw new Error('no CDP endpoint');
    browser = await puppeteer.connect({ browserWSEndpoint: ver.webSocketDebuggerUrl, defaultViewport: null });
    let page = null;
    for (let i = 0; i < 60 && !page; i++) { page = (await browser.pages()).find((p) => /index\.html/.test(p.url())) ?? null; if (!page) await sleep(1000); }
    page.on('console', (m) => out.console.push(m.text()));
    for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!document.querySelector('[role="tablist"] button'))) break; await sleep(1000); }
    await sleep(12000);   // the film opened, the engine owning the wire, previews (B) flowing
    // A soak: the app's CPU every 30 s, so a film that stopped playing (an occluded window stops its rAF) shows itself.
    for (let t = 0; t < SOAK; t += 30) {
      const s0 = appCpu(profile); await sleep(30000);
      console.log(`   ${name} +${t + 30} s: the app ${((appCpu(profile) - s0) / 30 * 100).toFixed(0)} % of a core, the GPU's video decoder ${decoderLoad()} %`);
    }
    const c0 = appCpu(profile), t0 = Date.now();
    const decs = [];
    for (let i = 0; i < 10; i++) { await sleep(1000); decs.push(decoderLoad()); }
    out.dec = decs.reduce((a, x) => a + x, 0) / decs.length;
    out.cpu = (appCpu(profile) - c0) / ((Date.now() - t0) / 1000) * 100;
    // The Stage: the largest canvas on the page, its mean brightness.
    const rect = await page.evaluate(() => { let best = null; for (const c of document.querySelectorAll('canvas')) { const r = c.getBoundingClientRect(); if (!best || r.width * r.height > best.width * best.height) best = { x: r.x, y: r.y, width: r.width, height: r.height }; } return best; });
    if (rect && rect.width > 50) {
      const shot = path.join(WORK, `stage-${name}.png`);
      await page.screenshot({ path: shot, clip: rect });
      const img = PNG.sync.read(fs.readFileSync(shot));
      let s = 0; for (let k = 0; k < img.data.length; k += 4) s += 0.2126 * img.data[k] + 0.7152 * img.data[k + 1] + 0.0722 * img.data[k + 2];
      out.stage = s / (img.data.length / 4);
      console.log(`   screenshot: ${shot}`);
    }
  } catch (e) {
    note(false, `run ${name}`, e.message);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* */ }
  }
  await sleep(2000);
  out.log = fs.readFileSync(logf, 'utf8');
  return out;
}

(async () => {
  for (let i = 0; ; i++) { try { fs.rmSync(WORK, { recursive: true, force: true }); break; } catch (e) { if (i >= 20) throw e; await sleep(500); } }
  fs.mkdirSync(WORK, { recursive: true });
  const a = await run('decode', { ARTLUX_ENGINE_PREVIEW: '0' });
  const b = await run('preview', {});
  console.log(`   ${MP4 ? 'MP4' : 'HAP'} ${path.basename(FILM)}`);
  console.log(`   A (the editor decodes): the app ${a.cpu.toFixed(0)} % of a core, the GPU's video decoder ${a.dec.toFixed(1)} %, the Stage ${a.stage.toFixed(1)}`);
  console.log(`   B (the engine's preview): the app ${b.cpu.toFixed(0)} % of a core, the GPU's video decoder ${b.dec.toFixed(1)} %, the Stage ${b.stage.toFixed(1)}`);
  note(/owns the wire/.test(b.log), 'the engine owns the wire');
  note(/the editor previews the engine's films/.test(b.log) && /preview: first frame delivered/.test(b.log), 'previews on, and frames delivered to the editor');
  note(b.console.some((l) => /showing the engine's preview/.test(l)), 'the editor shows the preview (not its own decode)');
  note(!/the editor previews the engine's films/.test(a.log), 'ARTLUX_ENGINE_PREVIEW=0: no previews (the editor decodes)');
  // The first version shared bare D3D12 textures: Chromium's GPU process died 1–3 times in EVERY preview run (exit_code=34)
  // — the Stage went dark, the app's CPU "fell". The keyed-mutex texture (preview.rs) is what this holds.
  const exits = (l) => (l.match(/GPU process exited unexpectedly/g) || []).length;
  note(exits(b.log) === 0 && exits(a.log) === 0, 'the Chromium GPU process never died', `with the preview ${exits(b.log)}, decoding ${exits(a.log)}`);
  if (MP4) {
    // WebCodecs decodes on the GPU: the saving is the editor's decoder SESSION — the video engine does one film's work, not two.
    // Within noise: the decode it saves was the GPU's, and a soak's 30 s samples swing 15–28 % either way.
    note(b.cpu <= a.cpu + 10, 'the app uses no more CPU with the preview (within 10 points)', `${b.cpu.toFixed(0)} vs ${a.cpu.toFixed(0)} %`);
    note(Number.isFinite(a.dec) && b.dec < 0.8 * a.dec, 'the GPU video decoder does less work with the preview (one decode of the film, not two)', `${b.dec.toFixed(1)} vs ${a.dec.toFixed(1)} %`);
  } else {
    note(b.cpu < 0.5 * a.cpu, 'the app uses far less CPU with the preview', `${b.cpu.toFixed(0)} vs ${a.cpu.toFixed(0)} %`);
  }
  note(b.stage > 5 && Math.abs(b.stage - a.stage) < 0.25 * a.stage + 3, 'the Stage still shows the film', `${b.stage.toFixed(1)} vs ${a.stage.toFixed(1)}`);
  if (!KEEP) await sleep(200);
  console.log(failures.length ? `engine preview: ${failures.length} FAILED` : 'engine preview: all passed');
  process.exit(failures.length ? 1 : 0);
})();
