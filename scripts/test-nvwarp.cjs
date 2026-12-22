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
  const { outputToNvwarp, fineIntensity } = require(file);
  // A second display at 125 % scaling: its physical rect starts at x = 1920 and is 2560 x 1440.
  const display = { id: 2, bounds: { x: 1536, y: 0, width: 2048, height: 1152 }, scaleFactor: 1.25, physical: { x: 1920, y: 0, width: 2560, height: 1440 } };
  const range = (v, k) => { const c = v.filter((_, i) => i % 6 === k); return `${Math.min(...c)}..${Math.max(...c)}`; };
  const is = (v, k, want, what) => ok(range(v, k) === want, what, range(v, k));

  const flat = outputToNvwarp({ surfaceId: 's' }, display).verts;
  is(flat, 0, '0..2560', "an unwarped output covers the display's full width, in its own pixels");
  is(flat, 1, '0..1440', '...and its full height');
  is(flat, 2, '1920..4480', 'its picture is read from its own place on the desktop (x)');
  is(flat, 3, '0..1440', '...and (y)');
  is(flat, 4, '0..0', 'R = 0'); is(flat, 5, '1..1', 'Q = 1');

  // A 100 % projector right of a 4K screen at 150 %: DIP x = 2560, but its pixels start at 3840. bounds x scaleFactor
  // would show the operator's own desktop on the projector.
  const mixed = outputToNvwarp({ surfaceId: 's' }, { id: 5, bounds: { x: 2560, y: 0, width: 1920, height: 1080 }, scaleFactor: 1, physical: { x: 3840, y: 0, width: 1920, height: 1080 } }).verts;
  is(mixed, 2, '3840..5760', 'beside a display with another scaling, it still reads its own pixels');
  // ...and main gets that rect from Windows, not from the scale factor.
  require('esbuild').buildSync({ entryPoints: [path.join(ROOT, 'src/main/displayRect.ts')], bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(dir, 'displayRect.cjs'), logLevel: 'error' });
  const Module = require('node:module'), load = Module._load;
  Module._load = (id, ...rest) => (id === 'electron' ? { screen: { dipToScreenRect: (_w, r) => ({ ...r, x: 3840 }) } } : load(id, ...rest));
  const { physicalBounds } = require(path.join(dir, 'displayRect.cjs'));
  Module._load = load;
  if (process.platform === 'win32') ok(physicalBounds({ bounds: { x: 2560, y: 0, width: 1920, height: 1080 }, scaleFactor: 1 }).x === 3840, "a display's pixel rect comes from Windows");

  const bent = outputToNvwarp({ surfaceId: 's', cornerPin: { tl: [0.1, 0.05], tr: [1, 0], br: [1, 1], bl: [0, 1] } }, display).verts;
  ok(Math.abs(bent[0] - 256) < 1e-6 && Math.abs(bent[1] - 72) < 1e-6, 'a corner-pin moves its corner by that share of the display', `${bent[0]}, ${bent[1]}`);

  // The driver does not smooth the blend map: a coarse one shows as stripes.
  const soft = { surfaceId: 's', softEdge: { left: 0, right: 0.5, top: 0, bottom: 0, gamma: 2.2 } }, quick = (o) => outputToNvwarp(o, display).intensity;
  const step = (m) => { let s = 0; for (let x = 1; x < m.w; x++) s = Math.max(s, Math.abs(m.rgb[x * 3] - m.rgb[x * 3 - 3])); return s * 255; };
  const hd = { id: 3, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1, physical: { x: 0, y: 0, width: 1920, height: 1080 } }, fine = fineIntensity(soft, hd, null, quick(soft));
  ok(fine.w === 1920 && fine.h === 1080, "a settled blend has the display's own resolution", `${fine.w}x${fine.h}`);
  ok(step(fine) < 12 && step(quick(soft)) > 50, '...and no step over 12 of 255, where the quick map jumps by 50', `${step(fine)}, ${step(quick(soft))}`);
  const big = fineIntensity(soft, { id: 4, bounds: { x: 0, y: 0, width: 3840, height: 2160 }, scaleFactor: 1, physical: { x: 0, y: 0, width: 3840, height: 2160 } }, null, quick(soft));
  ok(big.w === 1920 && big.h === 1080, 'a 4K output is held to 1920 cells across', `${big.w}x${big.h}`);
  ok(fineIntensity({ surfaceId: 's' }, hd, null, quick({ surfaceId: 's' })) === null, 'an output with no blend sends no second map');
  const dot = { surfaceId: 's', projMask: { polys: [[[0.501, 0.501], [0.504, 0.501], [0.504, 0.504], [0.501, 0.504]]] } };
  ok(fineIntensity(dot, hd, null, quick(dot))?.rgb.includes(0), 'a mask smaller than a quick cell is still cut out');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log(failed ? `\n${failed} FAILURE(S)\n` : '\nall scanout warp checks passed\n');
process.exit(failed ? 1 : 0);
