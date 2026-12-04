#!/usr/bin/env node
// VP1 END TO END — the whole chain in the real app: FreeD packets on UDP → the engine (trackin.rs) → main
// (engineHost `vpPose`) → the renderer's Virtual Production context. scripts/test-freed.cjs proves the engine alone;
// this proves the wiring a unit test cannot see: the project's cameras reach the engine as `vp`, the poses come back,
// the inspector shows them, and a silent tracker turns "Stale".
//
//   node scripts/test-vp-e2e.cjs --packaged node_modules/electron/dist/electron.exe   (after electron-vite build + build-engine)
//
// Scratch profile, its own CDP port, and it kills only the app it started (never the owner's session).
'use strict';
const { spawn, execSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const dgram = require('node:dgram');
const { encode } = require('./lib/freed.cjs');
const { appArgs, ROOT } = require('./lib/test-app.cjs');

if (process.platform !== 'win32') { console.log('Windows only (the engine is) — skipped'); process.exit(0); }
const args = process.argv.slice(2);
const EXE = args[args.indexOf('--packaged') + 1] && args.includes('--packaged') ? path.resolve(args[args.indexOf('--packaged') + 1]) : path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
const CDP_PORT = '9361';
const PORT = 40150;                       // not Mars's usual 40000: a real Mars on the LAN must not feed the test
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-vp-e2e-'));
const PROFILE = path.join(WORK, 'profile');
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });

let fails = 0;
const check = (ok, what, detail = '') => { if (!ok) fails++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`); };

// The pose sent, and what ArtLux must show for it ('freed-zup': x = X, y = Z, z = −Y, mm → m).
const POSE = { camera: 1, pan: 30, tilt: -10, roll: 5, x: 1000, y: -2000, z: 1500, zoom: 1234, focus: 5678 };
const WANT = { X: 1.0, Y: 1.5, Z: 2.0, 'Pan °': 30, 'Tilt °': -10, 'Roll °': 5 };   // operator signs: + pan = right

function project() {
  const file = path.join(WORK, 'vp-e2e.artlux');
  fs.writeFileSync(file, JSON.stringify({
    version: '1.2', timestamp: '2026-01-01T00:00:00.000Z', surfaces: [], fixtures: [], controllers: [],
    globalBrightness: 1, groups: [], scenes: [], cueBanks: [],
    timeline: { layers: [], clips: [], duration: 60, fps: 30, markers: [], inPoint: null, outPoint: null, loop: false, trackingTakes: [], lightingTakes: [], lightingSequences: [] },
    schedule: [], assets: [], projectorOutputs: [], projectorFpsCap: 0, projectorBrightness: 1,
    vp: { cameras: [{ id: 'cam1', name: 'Camera 1', source: { kind: 'freed', port: PORT }, axes: 'freed-zup' }], lenses: [] },
  }, null, 2));
  return file;
}

/** The inspector's live numbers, by their labels (VpPanels `Stat`). */
const readout = (page) => page.evaluate(() => {
  const o = {};
  for (const el of document.querySelectorAll('span')) {
    const v = el.nextElementSibling;
    if (v && el.parentElement?.childElementCount === 2 && /^(Rate|Age|Bad packets|X|Y|Z|Pan °|Tilt °|Roll °)$/.test(el.textContent || '')) o[el.textContent] = v.textContent;
  }
  o.state = [...document.querySelectorAll('span')].map((s) => s.textContent).find((t) => t === 'Receiving' || t === 'Stale') ?? null;
  return o;
});

(async () => {
  const logf = path.join(WORK, 'app.log');
  const log = fs.openSync(logf, 'w');
  const env = { ...process.env, ARTLUX_CDP_PORT: CDP_PORT, ARTLUX_NVWARP_PRETEND: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(EXE, [...appArgs(EXE), `--user-data-dir=${PROFILE}`, '--native-engine', `--project=${project()}`], { env, stdio: ['ignore', log, log] });
  const sock = dgram.createSocket('udp4');
  let sending = null, browser = null;
  try {
    let ver = null;
    for (let i = 0; i < 90 && !ver; i++) { try { ver = JSON.parse(await get(`http://127.0.0.1:${CDP_PORT}/json/version`)); } catch { await sleep(1000); } }
    if (!ver) throw new Error('no CDP endpoint');
    browser = await puppeteer.connect({ browserWSEndpoint: ver.webSocketDebuggerUrl, defaultViewport: null });
    let page = null;
    for (let i = 0; i < 60 && !page; i++) { page = (await browser.pages()).find((p) => /index\.html/.test(p.url())) ?? null; if (!page) await sleep(1000); }
    if (!page) throw new Error('no editor window');
    for (let i = 0; i < 60; i++) { if (/"type":"hello"|engine.*hello|native engine/i.test(fs.readFileSync(logf, 'utf8'))) break; await sleep(500); }
    await sleep(3000);
    const railed = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Virtual Production/.test(x.getAttribute('title') || '')); b?.click(); return !!b; });
    check(railed, 'the Virtual Production context is on the rail');
    await sleep(1500);
    const before = await readout(page);
    check(before.state === null, 'before any packet the inspector says nothing was received', JSON.stringify(before));

    sending = setInterval(() => sock.send(encode(POSE), PORT, '127.0.0.1'), 20);   // 50 Hz
    let r = null;
    for (let i = 0; i < 20; i++) { await sleep(500); r = await readout(page); if (r.state === 'Receiving') break; }
    check(r?.state === 'Receiving', 'packets → engine → main → inspector: "Receiving"', JSON.stringify(r));
    await sleep(2000);                    // the engine's rate is a 1 s window: read it once the window is full
    r = await readout(page);
    const hz = parseFloat(r?.Rate);
    check(hz > 40 && hz < 60, 'the rate the engine measured', `${r?.Rate}`);
    for (const [k, want] of Object.entries(WANT)) {
      const got = parseFloat(r?.[k]);
      check(Number.isFinite(got) && Math.abs(got - want) < (k.includes('°') ? 0.15 : 0.002), `${k} = ${want}`, `shows ${r?.[k]}`);
    }
    check(r?.['Bad packets'] === '0', 'no bad packets');
    // UX1: the status-bar chip reads the live tracker, and clicking it opens VP Health, whose verdict names the rate.
    const chip = await page.evaluate(() => { const c = document.querySelector('[data-testid="vp-status-chip"]'); return c ? { state: c.getAttribute('data-state'), text: c.textContent } : null; });
    check(!!chip && /tracking \d+ Hz/.test(chip.text) && chip.state !== 'bad', 'the VP status chip says tracking, with the rate', JSON.stringify(chip));
    await page.evaluate(() => document.querySelector('[data-testid="vp-status-chip"]')?.click());
    let verdict = null;
    for (let i = 0; i < 10; i++) { await sleep(300); verdict = await page.evaluate(() => document.querySelector('[data-testid="vp-health-verdict"]')?.textContent ?? null); if (verdict && /Hz/.test(verdict)) break; }
    const vhz = parseFloat(/(\d+(?:\.\d+)?) Hz/.exec(verdict ?? '')?.[1] ?? 'NaN');
    check(vhz > 40 && vhz < 60 && /^Tracking steady:/.test(verdict ?? ''), 'the VP Health verdict names ~50 Hz', verdict ?? 'no verdict (Health tab not shown?)');
    const shot = path.join(WORK, 'vp-receiving.png');
    await page.screenshot({ path: shot });

    clearInterval(sending); sending = null;
    // UX1 gate: a pulled tracker is noticed within 1 s, from the status bar (chip red + a toast).
    const t0 = Date.now();
    let lost = null;
    while (Date.now() - t0 < 1000) {
      lost = await page.evaluate(() => {
        const c = document.querySelector('[data-testid="vp-status-chip"]');
        const toast = [...document.querySelectorAll('[role="status"], [role="alert"], div')].some((d) => d.childElementCount <= 3 && /^Tracking lost: Camera 1/.test((d.textContent || '').trim()));
        return { state: c?.getAttribute('data-state') ?? null, text: c?.textContent ?? null, toast };
      });
      if (lost.state === 'bad' && lost.toast) break;
      await sleep(100);
    }
    const ms = Date.now() - t0;
    check(lost?.state === 'bad' && /tracking lost/.test(lost?.text ?? ''), `the chip turns "tracking lost" within 1 s (${ms} ms)`, JSON.stringify(lost));
    check(!!lost?.toast, 'a "Tracking lost" toast appeared', JSON.stringify(lost));
    let s = null;
    for (let i = 0; i < 10; i++) { await sleep(500); s = await readout(page); if (s.state === 'Stale') break; }
    check(s?.state === 'Stale', 'a silent tracker turns "Stale"', JSON.stringify(s));
    const errs = fs.readFileSync(logf, 'utf8').split('\n').filter((l) => /trackin|vp\b|vpPose/i.test(l) && /error|panic|fail/i.test(l));
    check(errs.length === 0, 'no tracking errors in the log', errs.slice(0, 3).join(' | '));
    console.log(`  screenshot: ${shot}\n  log: ${logf}`);
  } catch (e) {
    check(false, 'the run', e.message);
  } finally {
    if (sending) clearInterval(sending);
    sock.close();
    try { await browser?.disconnect(); } catch { /* gone */ }
    try { execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* already gone */ }
  }
  console.log(fails ? `\ntest:vp-e2e FAILED (${fails})` : '\ntest:vp-e2e OK');
  process.exit(fails ? 1 : 0);
})();
