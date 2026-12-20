#!/usr/bin/env node
// EVERY WORKSPACE CONTEXT, IN THE PACKAGED APP — each one entered from the rail, on both shell paths and with the
// engine on and off, and judged by what an operator would see go wrong. Written 2026-12-19 (v0.39.0-rc.4) at the
// owner's request: "install it and test all the contexts".
//
//   node scripts/test-contexts.cjs --packaged <ArtLux.exe> --project <file.artlux> [--out <dir>] [--only dock,nodock,off]
//
// The project is COPIED (its whole folder) into <out>; the original is never opened. Runs (one launch each):
//   dock    the default shell (docking ON), engine as the build ships it
//   nodock  the fallback shell (localStorage artlux.docking = '0') — CLAUDE.md: "when you change the shell, check
//           both paths"
//   off     docking on, Preferences ▸ Engine off (the macOS / Linux drawing path)
// Per context: the rail tab becomes aria-selected; no page error, no console error, no panel crash card ("Reload
// just this panel") and no app crash card; the workbench shows something (text or a sized canvas); the wire stays
// alive (packets on every universe the project sends). In 3D the engine's own 3D window is opened and closed too.
// Writes <out>/<run>-<context>.png, <out>/events.jsonl (every console message / error, timestamped) and summary.md.
// Own scratch profile, own pid tree, ARTLUX_NVWARP_PRETEND set.
const { spawn, execSync } = require('node:child_process');
const dgram = require('node:dgram'); const fs = require('node:fs'); const http = require('node:http');
const os = require('node:os'); const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const EXE = arg('--packaged') && path.resolve(arg('--packaged'));
const SRC = arg('--project') && path.resolve(arg('--project'));
if (!EXE || !SRC) { console.error('usage: node scripts/test-contexts.cjs --packaged <ArtLux.exe> --project <file.artlux> [--out dir] [--only dock,nodock,off]'); process.exit(2); }
const OUT = path.resolve(arg('--out', path.join(os.tmpdir(), 'artlux-contexts', new Date().toISOString().replace(/[:.]/g, '-'))));
const ONLY = arg('--only', 'dock,nodock,off').split(',');
const PORT = 6497, CDP = 9337;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const puppeteer = require(path.join(ROOT, 'node_modules', 'puppeteer-core'));
fs.mkdirSync(OUT, { recursive: true });
const PROJDIR = path.join(OUT, 'project'); fs.cpSync(path.dirname(SRC), PROJDIR, { recursive: true });
const PROJECT = path.join(PROJDIR, path.basename(SRC));
// appendFileSync, not a write stream: verify:invariants reads http.get + a write stream as a hand-rolled download.
const T0 = Date.now(); const EVENTS = path.join(OUT, 'events.jsonl'); fs.writeFileSync(EVENTS, '');
const ev = (kind, d) => fs.appendFileSync(EVENTS, JSON.stringify({ t: Date.now() - T0, kind, ...d }) + '\n');

// The wire: packets per universe since the last read.
const wire = new Map();
const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
sock.on('message', (m) => { if (m.length >= 18 && m.toString('latin1', 0, 7) === 'Art-Net' && m.readUInt16LE(8) === 0x5000) { const u = m.readUInt16LE(14); wire.set(u, (wire.get(u) || 0) + 1); } });
const takeWire = () => { const o = Object.fromEntries(wire); wire.clear(); return o; };

let fails = 0; const lines = [];
const note = (ok, what, detail = '') => { if (!ok) fails++; const l = `${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` — ${detail}` : ''}`; lines.push(l); console.log(l); ev('verdict', { ok, what, detail }); };

async function run(mode) {
  console.log(`\n== ${mode}`);
  const PROFILE = path.join(OUT, `profile-${mode}`);
  fs.rmSync(PROFILE, { recursive: true, force: true }); fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ ...(mode === 'off' ? { nativeEngineOff: true } : {}), appSettings: { outputEnabled: true, artNetIp: '127.0.0.1', artNetPort: PORT, broadcast: false, protocol: 'artnet' } }));
  const env = { ...process.env, ARTLUX_CDP_PORT: String(CDP), ARTLUX_AUTOSAVE_DIR: path.join(OUT, 'autosave'), ARTLUX_NVWARP_PRETEND: '1' }; delete env.ELECTRON_RUN_AS_NODE;
  const log = fs.openSync(path.join(OUT, `app-${mode}.log`), 'w');
  const child = spawn(EXE, [...require('./lib/test-app.cjs').appArgs(EXE), `--user-data-dir=${PROFILE}`, `--project=${PROJECT}`], { env, stdio: ['ignore', log, log] });
  let browser = null;
  try {
    for (let i = 0; i < 90; i++) { try { await get(`http://127.0.0.1:${CDP}/json/version`); break; } catch { await sleep(1000); } }
    browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${CDP}`, defaultViewport: null });
    let page = null; for (let i = 0; i < 60 && !page; i++) { page = (await browser.pages()).find((p) => /index\.html/.test(p.url())); if (!page) await sleep(1000); }
    if (!page) throw new Error('no editor page');
    let errs = [];
    const watch = (p) => {
      p.on('console', (m) => { ev('console', { mode, level: m.type(), text: m.text().slice(0, 1500) }); if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
      p.on('pageerror', (e) => { ev('pageerror', { mode, message: e.message }); errs.push(`pageerror: ${e.message}`); });
    };
    watch(page);
    for (let i = 0; i < 60; i++) { if (await page.evaluate(() => document.querySelectorAll('[role="tablist"][aria-label="Workbench"] [role="tab"]').length > 3).catch(() => false)) break; await sleep(1000); }
    if (mode === 'nodock') {
      await page.evaluate(() => localStorage.setItem('artlux.docking', '0'));
      await page.reload(); watch(page);
      for (let i = 0; i < 60; i++) { if (await page.evaluate(() => document.querySelectorAll('[role="tablist"][aria-label="Workbench"] [role="tab"]').length > 3).catch(() => false)) break; await sleep(1000); }
    }
    await sleep(6000);
    const engine = await page.evaluate(() => window.artlux.nativeEngineEnabled?.()).catch(() => null);
    note(mode === 'off' ? engine === false : engine === true, `${mode}: engine ${mode === 'off' ? 'off' : 'on'} as asked`, `nativeEngineEnabled=${engine}`);
    const tabs = await page.evaluate(() => [...document.querySelectorAll('[role="tablist"][aria-label="Workbench"] [role="tab"]')].map((b) => (b.textContent || '').trim()).filter(Boolean));
    ev('tabs', { mode, tabs });
    errs = []; takeWire();
    for (const tab of tabs) {
      const t0 = Date.now();
      const clicked = await page.evaluate((name) => { const b = [...document.querySelectorAll('[role="tablist"][aria-label="Workbench"] [role="tab"]')].find((x) => (x.textContent || '').trim() === name); b?.click(); return !!b; }, tab);
      await sleep(3000);
      const st = await page.evaluate((name) => {
        const b = [...document.querySelectorAll('[role="tablist"][aria-label="Workbench"] [role="tab"]')].find((x) => (x.textContent || '').trim() === name);
        const panelCrash = [...document.querySelectorAll('[role="alert"]')].filter((a) => /Reload just this panel/.test(a.textContent || '')).map((a) => (a.textContent || '').slice(0, 160));
        const appCrash = /ARTLux hit an unexpected error/.test(document.body.innerText);
        const canv = [...document.querySelectorAll('canvas')].filter((c) => { const r = c.getBoundingClientRect(); return r.width > 50 && r.height > 50 && getComputedStyle(c).visibility !== 'hidden'; }).length;
        return { selected: b?.getAttribute('aria-selected') === 'true', panelCrash, appCrash, text: document.body.innerText.length, canvases: canv, buttons: document.querySelectorAll('button').length };
      }, tab);
      const shot = path.join(OUT, `${mode}-${tab.replace(/[^A-Za-z0-9]+/g, '_')}.png`);
      await page.screenshot({ path: shot });
      // 3D: the engine's own 3D window, opened and closed from the header (engine on only).
      let extra = '';
      if (/^3D$/.test(tab) && engine) {
        const t = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Open the 3D view in its own window/.test(x.getAttribute('title') || '')); b?.click(); return !!b; });
        await sleep(4000);
        const t2 = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Close the 3D view in its own window/.test(x.getAttribute('title') || '')); b?.click(); return !!b; });
        await sleep(2000);
        extra = `, engine 3D window opened ${t} / closed ${t2}`;
        note(t && t2, `${mode} ▸ 3D: the engine's 3D window opens and closes from the header`);
      }
      const w = takeWire(); const secs = (Date.now() - t0) / 1000;
      const rates = Object.entries(w).map(([u, n]) => `u${u} ${(n / secs).toFixed(0)}/s`).join(' ');
      const myErrs = errs.splice(0);
      ev('context', { mode, tab, ...st, wire: w, errors: myErrs, shot });
      note(clicked && st.selected, `${mode} ▸ ${tab}: entered (rail tab selected)`);
      note(!st.appCrash && st.panelCrash.length === 0, `${mode} ▸ ${tab}: no crashed panel`, st.panelCrash.join(' | ') + (st.appCrash ? ' APP CRASH CARD' : ''));
      note(myErrs.length === 0, `${mode} ▸ ${tab}: no page / console errors`, [...new Set(myErrs)].slice(0, 3).join(' | '));
      note(st.text > 200 || st.canvases > 0, `${mode} ▸ ${tab}: the workbench shows content`, `${st.text} chars, ${st.canvases} canvases, ${st.buttons} buttons${extra}`);
      note(Object.keys(w).length > 0 && Object.values(w).every((n) => n / secs > 20), `${mode} ▸ ${tab}: the wire stays alive`, rates || 'NOTHING');
    }
  } catch (e) { note(false, `${mode}: ran to the end`, e.stack); }
  finally {
    try { await browser?.disconnect(); } catch { /* gone */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    await sleep(3000);
  }
}

(async () => {
  await new Promise((r) => sock.bind(PORT, '127.0.0.1', r));
  for (const m of ['dock', 'nodock', 'off']) if (ONLY.includes(m)) await run(m);
  sock.close();
  fs.writeFileSync(path.join(OUT, 'summary.md'), [`# Contexts — ${new Date(T0).toISOString()}`, '', `- build: ${EXE}`, `- project: ${SRC} (copied)`, '', ...lines.map((l) => `- ${l}`), '', fails ? `**${fails} FAILED**` : '**ALL OK**', ''].join('\n'));
  console.log(`\nlogs + screenshots: ${OUT}`);
  console.log(fails ? `contexts: ${fails} FAILED` : 'contexts OK');
  process.exit(fails ? 1 : 0);
})();
