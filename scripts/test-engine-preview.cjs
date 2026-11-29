#!/usr/bin/env node
// THE EDITOR SHOWS THE ENGINE'S PREVIEW OF A FILM INSTEAD OF DECODING IT (engine preview.rs, main enginePreview.ts,
// plugins/hap enginePreview.ts). A 4K HAP Q film on a surface sampled by a strip of LEDs, the output on (Art-Net to
// 127.0.0.1), the native engine owning the wire — run twice:
//   A  ARTLUX_ENGINE_PREVIEW=0: the editor decodes the film itself (as before);
//   B  the default: the engine sends the editor its preview and the editor decodes nothing.
// Checked: B turns previews on and delivers frames (main's and the renderer's own lines); the app's processes (not the
// engine) use far less CPU in B than in A; and the Stage still shows the film in B (its canvas as bright as in A).
//
//   node scripts/test-engine-preview.cjs --packaged <ArtLux.exe> [--hap <4K HAP .mov>] [--keep]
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
const HAP = path.resolve(arg('--hap') ?? process.env.ARTLUX_HAP_4K ?? 'E:/zaki/artlux-engine-test/H4K-heavy-hour/media/h4k_hapq.mov');
if (!EXE || !fs.existsSync(HAP)) { console.error('usage: node scripts/test-engine-preview.cjs --packaged <ArtLux.exe> --hap <4K HAP .mov>'); process.exit(2); }
const KEEP = process.argv.includes('--keep');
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
    surfaces: [{ id: 'sF', name: 'Film', x: 0.1, y: 0.1, width: 0.8, height: 0.45, rotation: 0, zIndex: 0, content: { type: 'VIDEO', url: HAP, opacity: 1 } }],
    fixtures: [{ id: 'strip', name: 'Strip', surfaceId: 'sF', x: 0.1, y: 0.3, width: 0.8, height: 0.05, rotation: 0, ledCount: 120, universe: 0, startAddress: 1, colorOrder: 'RGB', channelsPerPixel: 3, controllerId: 'ctl' }],
    controllers: [{ id: 'ctl', name: 'Pixels', protocol: 'artnet', ip: '127.0.0.1', broadcast: false, startUniverse: 0 }],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    timeline: { layers: [], clips: [], duration: 60, fps: 30, markers: [], inPoint: null, outPoint: null, loop: false, trackingTakes: [], lightingTakes: [], lightingSequences: [] },
    schedule: [], assets: [], projectorOutputs: [], projectorFpsCap: 0, projectorBrightness: 1,
  }, null, 2));
  return file;
}

/** CPU seconds of every ArtLux process of THIS run (its scratch profile on the command line) — never the owner's. */
function appCpu(profile) {
  const ps = path.join(WORK, 'cpu.ps1');
  fs.writeFileSync(ps, `
$tag = '${profile.split(String.fromCharCode(92)).join('/')}'.ToLower()
$sum = 0.0
Get-CimInstance Win32_Process -Filter "Name='ArtLux.exe'" | ForEach-Object {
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
  const child = spawn(EXE, [`--user-data-dir=${profile}`, '--native-engine', `--project=${buildProject()}`], { env, stdio: ['ignore', log, log] });
  let browser = null;
  const out = { cpu: NaN, stage: NaN, console: [] };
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
    const c0 = appCpu(profile), t0 = Date.now();
    await sleep(10000);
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
  console.log(`   A (the editor decodes): the app ${a.cpu.toFixed(0)} % of a core, the Stage ${a.stage.toFixed(1)}`);
  console.log(`   B (the engine's preview): the app ${b.cpu.toFixed(0)} % of a core, the Stage ${b.stage.toFixed(1)}`);
  note(/owns the wire/.test(b.log), 'the engine owns the wire');
  note(/the editor previews the engine's films/.test(b.log) && /preview: first frame delivered/.test(b.log), 'previews on, and frames delivered to the editor');
  note(b.console.some((l) => /showing the engine's preview/.test(l)), 'the editor shows the preview (not its own decode)');
  note(!/the editor previews the engine's films/.test(a.log), 'ARTLUX_ENGINE_PREVIEW=0: no previews (the editor decodes)');
  note(b.cpu < 0.5 * a.cpu, 'the app uses far less CPU with the preview', `${b.cpu.toFixed(0)} vs ${a.cpu.toFixed(0)} %`);
  note(b.stage > 5 && Math.abs(b.stage - a.stage) < 0.25 * a.stage + 3, 'the Stage still shows the film', `${b.stage.toFixed(1)} vs ${a.stage.toFixed(1)}`);
  if (!KEEP) await sleep(200);
  console.log(failures.length ? `engine preview: ${failures.length} FAILED` : 'engine preview: all passed');
  process.exit(failures.length ? 1 : 0);
})();
