#!/usr/bin/env node
// VP0 — listen for FreeD (VIVE Mars) and say exactly what arrives. plans/virtual-production.md §2 is a table of
// questions about the real device; this tool answers them, and its recording is what VP1 is developed against
// when the Mars is not in the room (scripts/vp-freed-send.cjs --replay).
//
//   node scripts/vp-freed-logger.cjs [--port 40000[,40001,…]] [--record file.freed.jsonl] [--seconds N] [--quiet]
//
// Prints a live line per camera ~4×/s, then a summary on Ctrl+C / --seconds:
//   packet rate + inter-arrival jitter (is it genlocked? a locked stream has a tight spread at 1/fps),
//   bad checksums, which source IP:port, min/max of every field (axis signs: move the camera +X and watch),
//   whether zoom/focus/user ever change (raw encoder counts or calibrated? does Mars put iris in `user`?).
// The recording is JSON lines {t (ms, hrtime), from, port, hex} — plain, diffable, replayable with timing.
'use strict';
const dgram = require('node:dgram');
const fs = require('node:fs');
const { decode } = require('./lib/freed.cjs');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const ports = String(opt('--port', '40000')).split(',').map(Number).filter(Boolean);
const recPath = opt('--record', null);
const seconds = Number(opt('--seconds', 0));
const quiet = args.includes('--quiet');
const rec = recPath ? fs.createWriteStream(recPath) : null;

const now = () => Number(process.hrtime.bigint()) / 1e6;
const t0 = now();
const cams = new Map(); // key `${port}/${camera}` → stats

const FIELDS = ['pan', 'tilt', 'roll', 'x', 'y', 'z', 'zoom', 'focus', 'user'];
function stats(key, from) {
  let s = cams.get(key);
  if (!s) {
    s = { from, n: 0, bad: 0, nonD1: 0, extra: 0, last: null, lastT: 0, gaps: [], min: {}, max: {}, cur: null };
    for (const f of FIELDS) { s.min[f] = Infinity; s.max[f] = -Infinity; }
    cams.set(key, s);
  }
  return s;
}

for (const port of ports) {
  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  sock.on('error', (e) => { console.error(`[freed] port ${port}: ${e.message}`); process.exitCode = 1; });
  sock.on('message', (buf, rinfo) => {
    const t = now();
    rec?.write(JSON.stringify({ t: +(t - t0).toFixed(3), from: `${rinfo.address}:${rinfo.port}`, port, hex: buf.toString('hex') }) + '\n');
    const p = decode(buf);
    if (!p) { stats(`${port}/?`, `${rinfo.address}:${rinfo.port}`).nonD1++; return; }
    const s = stats(`${port}/${p.camera}`, `${rinfo.address}:${rinfo.port}`);
    s.n++; if (!p.ok) s.bad++; if (p.extra) s.extra++;
    if (s.lastT) s.gaps.push(t - s.lastT);
    if (s.gaps.length > 20000) s.gaps.splice(0, 10000);
    s.lastT = t; s.cur = p;
    for (const f of FIELDS) { if (p[f] < s.min[f]) s.min[f] = p[f]; if (p[f] > s.max[f]) s.max[f] = p[f]; }
  });
  sock.bind(port, () => console.log(`[freed] listening on udp ${port}${rec ? ` — recording to ${recPath}` : ''}`));
}

const f2 = (v, d = 2) => (v >= 0 ? ' ' : '') + v.toFixed(d);
if (!quiet) setInterval(() => {
  for (const [key, s] of cams) {
    const p = s.cur; if (!p) continue;
    process.stdout.write(`[${key}] pan${f2(p.pan)} tilt${f2(p.tilt)} roll${f2(p.roll)}°  ` +
      `x${f2(p.x, 1)} y${f2(p.y, 1)} z${f2(p.z, 1)} mm  zoom ${p.zoom} focus ${p.focus} user ${p.user}${p.ok ? '' : '  BAD CHECKSUM'}\n`);
  }
}, 250);

function pct(a, q) { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(q * b.length))]; }
function summary() {
  const dur = (now() - t0) / 1000;
  console.log(`\n[freed] summary after ${dur.toFixed(1)} s`);
  if (!cams.size) console.log('  nothing received — check the Mars FreeD destination IP/port and the Windows firewall (UDP in).');
  for (const [key, s] of cams) {
    console.log(`  ${key} from ${s.from}: ${s.n} D1 packets, ${s.bad} bad checksum, ${s.nonD1} not-D1, ${s.extra} oversized`);
    if (s.gaps.length > 10) {
      const med = pct(s.gaps, 0.5);
      console.log(`    rate ≈ ${(1000 / med).toFixed(3)} Hz (median gap ${med.toFixed(3)} ms) · gap p1 ${pct(s.gaps, 0.01).toFixed(2)} / p99 ${pct(s.gaps, 0.99).toFixed(2)} / max ${Math.max(...s.gaps).toFixed(2)} ms`);
      console.log('    (genlocked = p1..p99 tight around 1/fps; free-running/Wi-Fi = wide)');
    }
    for (const f of FIELDS) if (s.n) console.log(`    ${f.padEnd(5)} ${String(+s.min[f].toFixed(3)).padStart(12)} … ${String(+s.max[f].toFixed(3)).padEnd(12)}${s.min[f] === s.max[f] ? '  (never changed)' : ''}`);
  }
  rec?.end();
  process.exit();
}
process.on('SIGINT', summary);
if (seconds > 0) setTimeout(summary, seconds * 1000);
