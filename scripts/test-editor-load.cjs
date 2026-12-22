// WHAT THE ENGINE TICK RATE COSTS THE EDITOR — the owner's truck scan in the 3D workbench, playing, at each
// Preferences ▸ Engine rate given (2026-12-20: "default 60 fps when the engine is on, measure the editor first").
//
//   node scripts/test-editor-load.cjs --packaged <ArtLux.exe> --project <truck-scan.artlux> [--rates 30,60]
//        [--seconds 30] [--out <dir>]
//
// The project is COPIED (never written where it lives): its film made absolute, three rows of LEDs added on its
// surface (Art-Net to 127.0.0.1), the timeline looping its first 14.2 s as the owner had it. Per rate, one launch —
// a VISIBLE editor (the load is the editor's), scratch profile, own process tree only — entered into the 3D
// context, played over OSC, then measured for --seconds:
//   - the editor window's frame pacing: a requestAnimationFrame counter injected into the page (p50 / p99 / max
//     interval, frames over 25 ms) — what the 3D view and the UI feel like;
//   - the app's own tick: Prometheus artlux_render_work_p99_ms, artlux_ui_blocked_ms, artlux_ui_long_tasks;
//   - the engine: ticks dropped (main coalesces a tick the engine is too busy to take), its own tick time;
//   - the GPU: nvidia-smi utilisation, sampled every 500 ms (the whole GPU: other apps count too);
//   - the wire: picture changes per second and hitches over 70 ms (the film is 29.97 fps).
const { spawn, execSync, execFile } = require('node:child_process');
const dgram = require('node:dgram');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require(path.join(__dirname, '..', 'node_modules', 'puppeteer-core'));

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const EXE = arg('--packaged') && path.resolve(arg('--packaged'));
const SRC = arg('--project') && path.resolve(arg('--project'));
if (!EXE || !SRC) { console.error('usage: node scripts/test-editor-load.cjs --packaged <ArtLux.exe> --project <file.artlux> [--rates 30,60] [--seconds 30] [--out dir]'); process.exit(2); }
const RATES = arg('--rates', '30,60').split(',').map(Number);
const SECONDS = Number(arg('--seconds', '30'));
const OUT = path.resolve(arg('--out', path.join(os.tmpdir(), `artlux-editor-load-${Date.now()}`)));
fs.mkdirSync(OUT, { recursive: true });
const PORT = 6499, OSC_PORT = 10009, CDP = 9339, METRICS = 9479;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (url) => new Promise((res, rej) => { http.get(url, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej); });
const pad = (s) => { const raw = Buffer.from(s, 'utf8'); const b = Buffer.alloc((Math.floor(raw.length / 4) + 1) * 4); raw.copy(b); return b; };
const oscOut = dgram.createSocket('udp4');
const fire = (a) => new Promise((r) => oscOut.send(Buffer.concat([pad(a), pad(',')]), OSC_PORT, '127.0.0.1', () => r()));
const q = (v, p) => { if (!v.length) return 0; const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.round((s.length - 1) * p))]; };

function project(dir) {
  const p = JSON.parse(fs.readFileSync(SRC, 'utf8'));
  const base = path.dirname(SRC);
  for (const c of p.timeline?.clips ?? []) if (c.path && !path.isAbsolute(c.path)) c.path = path.join(base, c.path);
  for (const a of p.assets ?? []) if (a.path && !path.isAbsolute(a.path)) a.path = path.join(base, a.path);
  const sid = p.surfaces[0].id;
  p.fixtures = [0.3, 0.5, 0.7].map((y, u) => ({ id: `f${u}`, name: `row ${u}`, surfaceId: sid, x: 0.02, y, width: 0.96, height: 0.01, rotation: 0, ledCount: 170, universe: u, startAddress: 1, colorOrder: 'RGB', channelsPerPixel: 3 }));
  p.controllers = [{ id: 'c_local', name: 'Art-Net (this PC)', protocol: 'artnet', ip: '127.0.0.1', broadcast: false }];
  p.timeline.inPoint = 0; p.timeline.outPoint = 14.2; p.timeline.loop = true;
  const f = path.join(dir, path.basename(SRC)); fs.writeFileSync(f, JSON.stringify(p, null, 2)); return f;
}

async function run(rate) {
  const dir = path.join(OUT, `rate-${rate}`); fs.mkdirSync(dir, { recursive: true });
  const PROFILE = path.join(dir, 'profile'); fs.rmSync(PROFILE, { recursive: true, force: true }); fs.mkdirSync(PROFILE, { recursive: true });
  fs.writeFileSync(path.join(PROFILE, 'artlux-prefs.json'), JSON.stringify({ appSettings: {
    outputEnabled: true, artNetIp: '127.0.0.1', artNetPort: PORT, broadcast: false, protocol: 'artnet', engineFps: rate,
    oscEnabled: true, oscListenPort: OSC_PORT, oscListenAddress: '', oscControlPrefix: '/artlux' } }));
  const proj = project(dir);
  const T0 = Date.now(); const now = () => Date.now() - T0;
  const log = []; const changes = []; let last = null;
  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  sock.on('message', (m) => {
    if (m.length < 18 || m.toString('latin1', 0, 7) !== 'Art-Net' || m.readUInt16LE(8) !== 0x5000 || m.readUInt16LE(14) !== 1) return;
    const hex = m.subarray(18).toString('hex'); if (hex !== last) { changes.push(now()); last = hex; }
  });
  await new Promise((r) => sock.bind(PORT, '127.0.0.1', r));
  const env = { ...process.env, ARTLUX_CDP_PORT: String(CDP), ARTLUX_METRICS_PORT: String(METRICS), ARTLUX_NVWARP_PRETEND: '1', ARTLUX_ENGINE_STATS: '1' }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(EXE, [...require('./lib/test-app.cjs').appArgs(EXE), `--user-data-dir=${PROFILE}`, `--project=${proj}`, '--native-engine'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const take = (d) => { for (const l of String(d).split(/\r?\n/)) if (l.trim()) log.push(`${now()} ${l}`); };
  child.stdout.on('data', take); child.stderr.on('data', take);
  const gpu = []; let smi = null;
  const res = { rate };
  let browser = null;
  try {
    for (let i = 0; i < 90; i++) { try { await get(`http://127.0.0.1:${CDP}/json/version`); break; } catch { await sleep(1000); } }
    browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${CDP}`, defaultViewport: null });
    let page = null; for (let i = 0; i < 60 && !page; i++) { page = (await browser.pages()).find((p) => /index\.html/.test(p.url()) && !/headless/.test(p.url())); if (!page) await sleep(1000); }
    for (let i = 0; i < 60; i++) { if (await page.evaluate(() => !!window.__showHost?.ready?.()).catch(() => false)) break; await sleep(1000); }
    await sleep(3000);
    const entered = await page.evaluate(() => { const b = [...document.querySelectorAll('[role="tablist"][aria-label="Workbench"] [role="tab"]')].find((x) => (x.textContent || '').trim() === '3D'); b?.click(); return !!b; });
    res.entered3d = entered;
    await sleep(8000);   // the splat scan and the HDRI load
    await fire('/artlux/transport/play');
    await sleep(6000);   // past the first frames
    // ── measured window ──
    await page.evaluate(() => { window.__rafs = []; let p = performance.now(); const f = (t) => { window.__rafs.push(t - p); p = t; if (window.__rafs.length < 100000) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    smi = execFile('nvidia-smi', ['--query-gpu=utilization.gpu,utilization.decoder', '--format=csv,noheader,nounits', '-lms', '500'], { windowsHide: true });
    smi.stdout.on('data', (d) => { for (const l of String(d).split(/\r?\n/)) { const m = /^(\d+),\s*(\d+)/.exec(l.trim()); if (m) gpu.push([Number(m[1]), Number(m[2])]); } });
    const m0 = now(); const metrics = [];
    for (let s = 0; s < SECONDS; s++) {
      await sleep(1000);
      try {
        const txt = await get(`http://127.0.0.1:${METRICS}/metrics`);
        const g = (n) => { const m = new RegExp(`^${n} ([\\d.e+-]+)$`, 'm').exec(txt); return m ? Number(m[1]) : null; };
        metrics.push({ work: g('artlux_render_work_p99_ms'), tickFps: g('artlux_render_fps'), blocked: g('artlux_ui_blocked_ms'), longTasks: g('artlux_ui_long_tasks') });
      } catch { /* not up */ }
    }
    const m1 = now();
    const rafs = (await page.evaluate(() => window.__rafs)).slice(1);
    res.raf = { fps: rafs.length / ((m1 - m0) / 1000), p50: q(rafs, 0.5), p99: q(rafs, 0.99), max: Math.max(...rafs), over25: rafs.filter((x) => x > 25).length, over50: rafs.filter((x) => x > 50).length };
    const col = (k) => metrics.map((x) => x[k]).filter((x) => x != null);
    res.app = { tickFps: q(col('tickFps'), 0.5), workP99: q(col('work'), 0.5), workP99max: Math.max(0, ...col('work')), blockedMs: col('blocked').reduce((a, b) => a + b, 0), longTasks: col('longTasks').reduce((a, b) => a + b, 0) };
    const inW = changes.filter((t) => t >= m0 && t <= m1);
    const gaps = inW.slice(1).map((t, i) => t - inW[i]);
    res.wire = { changesPerSec: inW.length / ((m1 - m0) / 1000), hitches: gaps.filter((g) => g > 70).length, maxGap: Math.max(0, ...gaps) };
    res.gpu = { utilP50: q(gpu.map((x) => x[0]), 0.5), utilP90: q(gpu.map((x) => x[0]), 0.9), decP50: q(gpu.map((x) => x[1]), 0.5) };
    await page.screenshot({ path: path.join(dir, '3d.png') }).catch(() => {});
  } catch (e) { res.error = e.message; console.log('HARNESS ERROR', e.message); }
  finally {
    try { smi?.kill(); } catch { /* gone */ }
    try { await browser?.disconnect(); } catch { /* gone */ }
    try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' }); } catch { /* gone */ }
    await sleep(1500); sock.close();
  }
  fs.writeFileSync(path.join(dir, 'app.log'), log.join('\n') + '\n');
  // the engine: its ticks and their cost (the last stats lines), and main's dropped-tick log
  const ticks = log.filter((l) => /stats render:/.test(l)).slice(-3).map((l) => /tick (\d+)× p50 ([\d.]+) p99 ([\d.]+) max ([\d.]+)/.exec(l)).filter(Boolean);
  res.engine = { ticksPer5s: ticks.map((m) => Number(m[1])), tickP99: Math.max(0, ...ticks.map((m) => Number(m[3]))), tickMax: Math.max(0, ...ticks.map((m) => Number(m[4]))),
    dropped: log.filter((l) => /dropped|coalesc/i.test(l)).slice(-2).map((l) => l.slice(0, 200)), restarts: log.filter((l) => /restarting in|render thread stalled/.test(l)).length };
  return res;
}

(async () => {
  console.log(`editor load — ${EXE}\n  project ${SRC} (copied), rates ${RATES.join(', ')}, ${SECONDS} s each, logs ${OUT}\n`);
  const all = [];
  for (const r of RATES) { const x = await run(r); all.push(x); console.log(JSON.stringify(x)); }
  const row = (x) => `| ${x.rate} | ${x.raf ? `${x.raf.fps.toFixed(1)} · ${x.raf.p50.toFixed(1)} / ${x.raf.p99.toFixed(1)} / ${x.raf.max.toFixed(0)} ms · ${x.raf.over25} / ${x.raf.over50}` : '—'} | ${x.app ? `${x.app.tickFps.toFixed(0)} · ${x.app.workP99.toFixed(1)} (max ${x.app.workP99max.toFixed(1)}) ms · ${x.app.blockedMs.toFixed(0)} ms / ${x.app.longTasks}` : '—'} | ${x.engine.ticksPer5s.join('/')} · p99 ${x.engine.tickP99} max ${x.engine.tickMax} ms · restarts ${x.engine.restarts} | ${x.gpu ? `${x.gpu.utilP50} / ${x.gpu.utilP90} % · dec ${x.gpu.decP50} %` : '—'} | ${x.wire ? `${x.wire.changesPerSec.toFixed(1)}/s · ${x.wire.hitches} hitch · max ${x.wire.maxGap} ms` : '—'} |`;
  const md = ['| engine rate | editor frames: fps · p50 / p99 / max · >25 / >50 ms | app tick: rate · work p99 · UI blocked / long tasks | engine ticks per 5 s · tick ms | GPU p50 / p90 · decoder | wire |', '|---|---|---|---|---|---|', ...all.map(row)].join('\n');
  fs.writeFileSync(path.join(OUT, 'summary.md'), md + '\n'); console.log('\n' + md);
  oscOut.close(); process.exit(0);
})();
