#!/usr/bin/env node
// THE 3D VIEW'S OWN WINDOW SURVIVES A RESIZE UNDER LOAD, AND A DEAD RENDER THREAD (engine windows.rs `configure`,
// outputs.rs `revive_view`). wgpu wants the whole device idle for an instant to size a swapchain; another engine thread
// submitting just then is an error, and uncaptured it killed the view's thread: a white window on opening, a frozen one
// on a maximise (the owner, 2026-12-22). A HEAVY project is needed for the race — films, a Virtual camera, a key.
//   1. opened and closed 6 times, then resized 300 times and maximised / restored 12 times: no panic in the log, and the
//      window still draws (it follows an orbit: the picture changes);
//   2. with ARTLUX_VIEW3D_CRASH_TEST its thread is killed: the window is opened again by itself, and draws.
//
//   node scripts/test-engine-view-resize.cjs --packaged <ArtLux.exe> --project <heavy.artlux> [--only resize|crash]
'use strict';
const { spawn, spawnSync, execSync } = require('node:child_process');
const fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path');
if (process.platform !== 'win32') { console.log('Windows only — skipped'); process.exit(0); }
const ROOT = path.resolve(__dirname, '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const EXE = arg('--packaged') && path.resolve(arg('--packaged')), SRC = arg('--project') && path.resolve(arg('--project')), ONLY = arg('--only');
if (!EXE || !SRC) { console.error('usage: node scripts/test-engine-view-resize.cjs --packaged <ArtLux.exe> --project <heavy.artlux> [--only resize|crash]'); process.exit(2); }
const PORT = '9417', WORK = path.join(os.tmpdir(), 'artlux-engine-view-resize');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));
const failures = [];
const note = (ok, label, detail) => { console.log(`   ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`); if (!ok) failures.push(label); };

const PS = path.join(WORK, 'win.ps1');
const PS_SRC = `param([string]$do, [string]$out)
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public class W { [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int g, uint f);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref P p);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  public struct R { public int L, T, Rt, B; } public struct P { public int X, Y; } }
"@
[W]::SetProcessDPIAware() | Out-Null
$h = [W]::FindWindow([NullString]::Value, "ArtLux $([char]0x2014) 3D view (engine)")
if ($h -eq [IntPtr]::Zero) { "NOWINDOW"; exit }
if ($do -eq 'stress') {
  for ($i = 0; $i -lt 300; $i++) { [W]::SetWindowPos($h, [IntPtr]::Zero, 80, 80, 900 + 37 * ($i % 14), 600 + 23 * ($i % 11), 0x14) | Out-Null; Start-Sleep -Milliseconds 45 }
  for ($i = 0; $i -lt 12; $i++) { [W]::ShowWindow($h, 3) | Out-Null; Start-Sleep -Milliseconds 350; [W]::ShowWindow($h, 9) | Out-Null; Start-Sleep -Milliseconds 350 }
  "OK"
} else {
  [W]::keybd_event(0x12,0,0,[UIntPtr]::Zero); [W]::keybd_event(0x12,0,2,[UIntPtr]::Zero); [W]::SetForegroundWindow($h) | Out-Null; Start-Sleep -Milliseconds 400
  $r = New-Object W+R; [W]::GetClientRect($h, [ref]$r) | Out-Null; $p = New-Object W+P; [W]::ClientToScreen($h, [ref]$p) | Out-Null
  $b = New-Object System.Drawing.Bitmap $r.Rt, $r.B; $g = [System.Drawing.Graphics]::FromImage($b); $g.CopyFromScreen($p.X, $p.Y, 0, 0, $b.Size); $b.Save($out); "OK"
}`;
const win = (what, out = '') => spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', PS, what, out], { encoding: 'utf8' }).stdout.trim();
/** Mean |Δ| per channel of two captures, and whether one is blank (a single colour). */
function compare(a, b) {
  const [p, q] = [a, b].map((f) => PNG.sync.read(fs.readFileSync(f)));
  if (p.width !== q.width || p.height !== q.height) return { diff: 0, blank: false, sizes: `${p.width}x${p.height} / ${q.width}x${q.height}` };
  let s = 0, spread = 0; const n = p.width * p.height;
  for (let i = 0; i < n * 4; i += 4) { for (let c = 0; c < 3; c++) { s += Math.abs(p.data[i + c] - q.data[i + c]); spread += Math.abs(q.data[i + c] - q.data[c]); } }
  return { diff: s / (n * 3), blank: spread / (n * 3) < 1 };
}

async function run(tag, extra, body) {
  const profile = path.join(WORK, `profile-${tag}`), logf = path.join(WORK, `${tag}.log`);
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'artlux-prefs.json'), JSON.stringify({ appSettings: { outputEnabled: false } }));
  // A copy beside the source, so its relative assets resolve; the source is never written.
  const project = path.join(path.dirname(SRC), `_view-resize-${tag}.artlux`);
  fs.copyFileSync(SRC, project);
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env, ARTLUX_CDP_PORT: PORT, ARTLUX_NVWARP_PRETEND: '1', ...extra };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(EXE, [...require('./lib/test-app.cjs').appArgs(EXE), `--user-data-dir=${profile}`, '--native-engine', `--project=${project}`], { env, stdio: ['ignore', log, log] });
  let browser = null;
  try {
    let ver = null;
    for (let i = 0; i < 120 && !ver; i++) { try { ver = JSON.parse(await get(`http://127.0.0.1:${PORT}/json/version`)); } catch { await sleep(500); } }
    if (!ver) throw new Error('no CDP endpoint');
    browser = await puppeteer.connect({ browserWSEndpoint: ver.webSocketDebuggerUrl, defaultViewport: null });
    let page = null;
    for (let i = 0; i < 60 && !page; i++) { page = (await browser.pages()).find((p) => /index\.html/.test(p.url())) ?? null; if (!page) await sleep(500); }
    const tab = () => page.evaluate(() => { const b = [...document.querySelectorAll('[role="tablist"] button')].find((x) => (x.textContent || '').trim() === '3D'); b?.click(); return !!b; });
    for (let i = 0; i < 60 && !await tab(); i++) await sleep(500);
    await sleep(4000);
    const button = (re) => page.evaluate((r) => { const b = [...document.querySelectorAll('button')].find((x) => new RegExp(r).test(x.getAttribute('title') || '')); b?.click(); return !!b; }, re);
    await button('^Rendered look'); await sleep(2000);
    const cam = (x) => page.evaluate((e) => window.artlux.nativeEngineView3d(true, { position: e, target: [0, 0, 0], fov: 50 }), [x, 1.5, 6]);
    /** Two cameras, two pictures: a dead window shows the same one (or white). */
    const draws = async (name) => {
      const [a, b] = ['a', 'b'].map((k) => path.join(WORK, `${tag}-${name}-${k}.png`));
      await cam(-3); await sleep(1500); const w1 = win('shot', a); await cam(3); await sleep(1500); const w2 = win('shot', b);
      if (w1 !== 'OK' || w2 !== 'OK') return { ok: false, why: `${w1} ${w2}` };
      const c = compare(a, b); return { ok: !c.blank && c.diff > 3, why: `mean |Δ| ${c.diff.toFixed(1)}${c.blank ? ', BLANK' : ''}${c.sizes ? ', ' + c.sizes : ''}` };
    };
    await body({ button, draws, log: () => fs.readFileSync(logf, 'utf8') });
  } catch (e) { note(false, `${tag}: the run`, e.message); }
  finally {
    if (browser) try { await browser.disconnect(); } catch { /* */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* */ }
    await sleep(1500);
    try { fs.unlinkSync(project); } catch { /* */ }
  }
}
const count = (s, re) => (s.match(re) ?? []).length;

(async () => {
  for (let i = 0; ; i++) { try { fs.rmSync(WORK, { recursive: true, force: true }); break; } catch (e) { if (i >= 20) throw e; await sleep(500); } }
  fs.mkdirSync(WORK, { recursive: true });
  fs.writeFileSync(PS, '\ufeff' + PS_SRC);
  if (ONLY !== 'crash') await run('resize', {}, async ({ button, draws, log }) => {
    for (let i = 0; i < 6; i++) { await button('^Open the 3D view in its own window'); await sleep(1200); if (i < 5) { await button('^Close the 3D view in its own window'); await sleep(500); } }
    await sleep(3000);
    const before = await draws('before');
    note(before.ok, 'opened (6 times), the window draws', before.why);
    const s = win('stress');
    note(s === 'OK', 'resized 300 times, maximised and restored 12 times', s);
    await sleep(1000);
    const after = await draws('after');
    const l = log(), panics = count(l, /thread 'present:view3d'[^\n]*panicked/g);
    note(after.ok, 'the window still draws after it', after.why);
    note(panics === 0, 'its render thread never died', `${panics} panic(s); the swapchain was retried ${count(l, /3D view: swapchain \S+ configured after/g)} time(s)`);
  });
  if (ONLY !== 'resize') await run('crash', { ARTLUX_VIEW3D_CRASH_TEST: '6' }, async ({ button, draws, log }) => {
    await button('^Open the 3D view in its own window');
    for (let i = 0; i < 40 && !/3D view's crash test/.test(log()); i++) await sleep(500);
    note(/3D view's crash test/.test(log()), 'its render thread was killed');
    await sleep(5000);
    note(/its render thread died — opening it again \(1\)/.test(log()), 'the window was opened again by itself');
    const d = await draws('revived');
    note(d.ok, '… and draws', d.why);
  });
  console.log(failures.length ? `engine view resize: ${failures.length} FAILED` : 'engine view resize: all passed');
  process.exit(failures.length ? 1 : 0);
})();
