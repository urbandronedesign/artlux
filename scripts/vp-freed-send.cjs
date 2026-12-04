#!/usr/bin/env node
// VP0/VP1 — a FreeD source without the hardware: a synthetic moving camera, or a replay of a real Mars recording
// made by scripts/vp-freed-logger.cjs (same timing, same bytes). Lets VP1 be built and tested anywhere.
//
//   node scripts/vp-freed-send.cjs [--to 127.0.0.1:40000] [--fps 50] [--camera 1] [--seconds N]   (synthetic orbit)
//   node scripts/vp-freed-send.cjs --replay file.freed.jsonl [--to host:port] [--loop]             (replay)
//
// The synthetic camera walks a 2 m circle at 1.6 m height, panning to keep a point at the origin in view, with a slow
// zoom/focus ramp — every field moves, so an axis or scale mistake shows immediately.
'use strict';
const dgram = require('node:dgram');
const fs = require('node:fs');
const { encode } = require('./lib/freed.cjs');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const [host, portS] = String(opt('--to', '127.0.0.1:40000')).split(':');
const port = Number(portS || 40000);
const sock = dgram.createSocket('udp4');
const send = (b) => sock.send(b, port, host);
const seconds = Number(opt('--seconds', 0));
if (seconds > 0) setTimeout(() => process.exit(), seconds * 1000);

const replay = opt('--replay', null);
if (replay) {
  const recs = fs.readFileSync(replay, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  if (!recs.length) { console.error('[freed-send] empty recording'); process.exit(1); }
  console.log(`[freed-send] replaying ${recs.length} packets (${((recs.at(-1).t - recs[0].t) / 1000).toFixed(1)} s) → ${host}:${port}${args.includes('--loop') ? ', looping' : ''}`);
  const run = () => {
    const start = Date.now(), base = recs[0].t;
    let i = 0;
    const step = () => {
      const el = Date.now() - start;
      while (i < recs.length && recs[i].t - base <= el) send(Buffer.from(recs[i++].hex, 'hex'));
      if (i < recs.length) setTimeout(step, 1);
      else if (args.includes('--loop')) run(); else setTimeout(() => process.exit(), 50);
    };
    step();
  };
  run();
} else {
  const fps = Number(opt('--fps', 50)), camera = Number(opt('--camera', 1));
  console.log(`[freed-send] synthetic camera ${camera} at ${fps} Hz → ${host}:${port}`);
  const t0 = Date.now();
  setInterval(() => {
    const t = (Date.now() - t0) / 1000, a = t * 0.3;                  // ~21 s per orbit
    const x = 2000 * Math.cos(a), y = 2000 * Math.sin(a), z = 1600;    // mm, Z up (FreeD)
    const pan = (Math.atan2(-y, -x) * 180) / Math.PI;                  // face the origin
    const tilt = (Math.atan2(-z + 1000, 2000) * 180) / Math.PI;        // look at 1 m height
    send(encode({ camera, pan, tilt, roll: 2 * Math.sin(t), x, y, z,
      zoom: Math.round(30000 + 20000 * Math.sin(t * 0.2)), focus: Math.round(40000 + 10000 * Math.cos(t * 0.15)), user: 0 }));
  }, 1000 / fps);
}
