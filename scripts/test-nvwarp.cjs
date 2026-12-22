#!/usr/bin/env node
// THE NVIDIA SCANOUT WARP IS SENT IN PIXELS (src/renderer/projector/nvwarpApply.ts). The driver answers NVAPI_OK to
// 0..1 coordinates too, and the projector then goes black: seen on an RTX 6000 Ada, 2026-12-22 (v0.39.0-rc.8), and
// no screen capture can show it. Pure maths on the payload the app sends: no NVAPI call, nothing reaches a display.
//
//   npm run test:nvwarp
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-nvwarp-')), file = path.join(dir, 'nvwarpApply.cjs');
let failed = 0;
const ok = (cond, what, got = '') => { if (!cond) failed++; console.log(`  ${cond ? 'OK  ' : 'FAIL'} ${what}${cond ? '' : `   (got ${got})`}`); };
try {
  require('esbuild').buildSync({ entryPoints: [path.join(ROOT, 'src/renderer/projector/nvwarpApply.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: file, logLevel: 'error' });
  const { outputToNvwarp } = require(file);
  // A second display at 125 % scaling: its physical rect starts at x = 1920 and is 2560 x 1440.
  const display = { id: 2, bounds: { x: 1536, y: 0, width: 2048, height: 1152 }, scaleFactor: 1.25 };
  const range = (v, k) => { const c = v.filter((_, i) => i % 6 === k); return `${Math.min(...c)}..${Math.max(...c)}`; };
  const is = (v, k, want, what) => ok(range(v, k) === want, what, range(v, k));

  const flat = outputToNvwarp({ surfaceId: 's' }, display).verts;
  is(flat, 0, '0..2560', "an unwarped output covers the display's full width, in its own pixels");
  is(flat, 1, '0..1440', '...and its full height');
  is(flat, 2, '1920..4480', 'its picture is read from its own place on the desktop (x)');
  is(flat, 3, '0..1440', '...and (y)');
  is(flat, 4, '0..0', 'R = 0'); is(flat, 5, '1..1', 'Q = 1');

  const bent = outputToNvwarp({ surfaceId: 's', cornerPin: { tl: [0.1, 0.05], tr: [1, 0], br: [1, 1], bl: [0, 1] } }, display).verts;
  ok(Math.abs(bent[0] - 256) < 1e-6 && Math.abs(bent[1] - 72) < 1e-6, 'a corner-pin moves its corner by that share of the display', `${bent[0]}, ${bent[1]}`);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log(failed ? `\n${failed} FAILURE(S)\n` : '\nall scanout warp checks passed\n');
process.exit(failed ? 1 : 0);
