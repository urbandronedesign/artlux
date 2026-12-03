// G8 (plans/engine-g-gaussian-splats.md) — WHAT A SCAN COSTS: the engine's 3D window at 4K (a maximised 1080p window ×
// render scale 2, Upscaling Auto), orbiting a scan, once per configuration — the default, the captured look, without the
// scan's shadows, without rays seeing it, and at splat budgets of 1M / 2M / 8M. Prints the GPU stages from the engine's
// stats lines (p50 / p99 ms): the frame, the sort, the splat pass, the consolidation, the lighting, the fringe, DLSS.
//
//   node scripts/bench-splats.cjs [project.artlux] [run,run,…]
//
// The project defaults to $PROJECT or the atelier scan of the engine test folder. Runs this tree's build (`.` +
// engine/target/release) in a scratch profile and kills only its own process: an open ArtLux is left alone.
'use strict';
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs'); const http = require('node:http'); const os = require('node:os'); const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const EXE = path.join(ROOT, 'node_modules/electron/dist/electron.exe');
const PROJECT = (process.argv[2] && process.argv[2].endsWith('.artlux') ? process.argv[2] : null) || process.env.PROJECT || 'E:/zaki/artlux-engine-test/G1-splat-demo/atelier-scan.artlux';
const WORK = path.join(os.tmpdir(), 'artlux-bench-splats'); fs.mkdirSync(WORK, { recursive: true });
const PROFILE = path.join(WORK, 'profile'); const CDP = '9392';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));

function maximise(appPid) {
  const ps = path.join(WORK, 'max.ps1');
  fs.writeFileSync(ps, `
Add-Type @"
using System; using System.Text; using System.Runtime.InteropServices;
public class W4 { public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c); }
"@
function Kids($id) { Get-CimInstance Win32_Process -Filter "ParentProcessId = $id" | ForEach-Object { $_; Kids $_.ProcessId } }
$eng = Kids ${appPid} | Where-Object { $_.Name -eq 'artlux-engine.exe' } | Select-Object -First 1
if (-not $eng) { Write-Output "NOENGINE"; exit 0 }
$epid = [uint32]$eng.ProcessId; $script:h = [IntPtr]::Zero
[W4]::EnumWindows({ param($hw, $l) $p = 0; [W4]::GetWindowThreadProcessId($hw, [ref]$p) | Out-Null; if ($p -eq $epid -and [W4]::IsWindowVisible($hw)) { $sb = New-Object Text.StringBuilder 256; [W4]::GetWindowText($hw, $sb, 256) | Out-Null; if ($sb.ToString() -match '3D view') { $script:h = $hw; return $false } }; return $true }, [IntPtr]::Zero) | Out-Null
if ($script:h -eq [IntPtr]::Zero) { Write-Output "NOWINDOW"; exit 0 }
[W4]::ShowWindow($script:h, 3) | Out-Null
Write-Output "OK"
`);
  return execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${ps}"`).toString().trim();
}

async function one(label, extraEnv) {
  const logf = path.join(WORK, `app-${label}.log`); const log = fs.openSync(logf, 'w');
  const env = { ...process.env }; for (const k of Object.keys(env)) if (k.startsWith('ARTLUX_VIEW3D_')) delete env[k]; delete env.ELECTRON_RUN_AS_NODE;
  Object.assign(env, { ARTLUX_CDP_PORT: CDP, ARTLUX_ENGINE_STATS: '1', ARTLUX_NVWARP_PRETEND: '1', ARTLUX_VIEW3D_RENDER_SCALE: '2' }, extraEnv);
  const child = spawn(EXE, ['.', `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${PROJECT}`], { env, stdio: ['ignore', log, log], cwd: ROOT });
  let browser;
  try {
    let ver = null; for (let i = 0; i < 90 && !ver; i++) { try { ver = JSON.parse(await get(`http://127.0.0.1:${CDP}/json/version`)); } catch { await sleep(1000); } }
    browser = await puppeteer.connect({ browserWSEndpoint: ver.webSocketDebuggerUrl, defaultViewport: null });
    let page = null; for (let i = 0; i < 60 && !page; i++) { page = (await browser.pages()).find((p) => /index\.html/.test(p.url())) ?? null; if (!page) await sleep(1000); }
    for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!document.querySelector('[role="tablist"] button'))) break; await sleep(1000); }
    await sleep(4000);
    await page.evaluate(() => { [...document.querySelectorAll('[role="tablist"] button')].find((x) => (x.textContent || '').trim() === '3D')?.click(); });
    await sleep(4000);
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Rendered look/.test(x.getAttribute('title') || '')); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
    await page.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /^Back to one view/.test(x.getAttribute('title') || ''))?.click(); });
    await sleep(1000);
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /in its own window/.test(x.getAttribute('title') || '') && /^Open/.test(x.getAttribute('title') || '')); b?.click(); });
    for (let i = 0; i < 120 && !/view3d splats — \d+ drawn/.test(fs.readFileSync(logf, 'utf8')); i++) await sleep(500);
    await sleep(2000);
    const mx = maximise(child.pid);
    let ang = 0;
    const orbit = setInterval(() => { ang += 0.01; page.evaluate((a) => window.artlux.nativeEngineView3d(true, { position: [4 * Math.sin(a), 2, 4 * Math.cos(a)], target: [0, 1, 0], fov: 50 }), ang).catch(() => {}); }, 30);
    await sleep(20000);
    const mark = fs.readFileSync(logf, 'utf8').length;
    await sleep(16000);
    clearInterval(orbit);
    const t = fs.readFileSync(logf, 'utf8').slice(mark);
    const all = fs.readFileSync(logf, 'utf8');
    const line = t.split('\n').filter((l) => /stats view3d/.test(l)).slice(-1)[0] || '';
    const pick = (k) => { const m = line.match(new RegExp(`${k.replace(/\./g, '\\.')} \\d+× p50 ([\\d.]+) p99 ([\\d.]+)`)); return m ? `${m[1]}/${m[2]}` : '-'; };
    const sz = (all.match(/renders? at[^\n]*/gi) || []).slice(-1)[0] || '';
    const cut = (line.match(/splat\.cutK \d+× p50 ([\d.]+)/) || [])[1];
    console.log(`${label.padEnd(10)} ${mx} cut ${cut ? Math.round(+cut) + 'k' : '-'} | frame ${pick('gpu.frame')} | sort ${pick('gpu.splat.sort')} draw ${pick('gpu.splat.draw')} consol ${pick('gpu.splat.consolidate')} light ${pick('gpu.light')} fringe ${pick('gpu.splat.fringe')} shadow ${pick('gpu.shadow')} dlss ${pick('gpu.dlss')}`);
    if (process.env.DEBUG) console.log(line.slice(0, 2000), '\n', sz);
    fs.writeFileSync(path.join(WORK, `${label}.txt`), t);
  } finally {
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* */ }
    await sleep(2000);
  }
}

(async () => {
  const runs = [['default', {}], ['captured', { ARTLUX_VIEW3D_SPLAT_RELIT: '0' }], ['noshadow', { ARTLUX_VIEW3D_SPLAT_SHADOWS: '0' }], ['norays', { ARTLUX_VIEW3D_SPLAT_RAYS: '0' }], ['b1M', { ARTLUX_VIEW3D_SPLAT_BUDGET: '1000000' }], ['b2M', { ARTLUX_VIEW3D_SPLAT_BUDGET: '2000000' }], ['b8M', { ARTLUX_VIEW3D_SPLAT_BUDGET: '8000000' }]];
  const list = process.argv.slice(2).find((a) => !a.endsWith('.artlux'));
  const only = list ? list.split(',') : null;
  for (const [l, e] of runs) if (!only || only.includes(l)) await one(l, e);
})();
