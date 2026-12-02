#!/usr/bin/env node
// G1-2 (plans/engine-g-gaussian-splats.md) — WHAT "COLLECT ASSETS" COPIES FOR A SPLAT CAPTURE. A multi-file capture is
// no capture in one file: XGRIDS LCC (meta.lcc + index.bin + data.bin + shcoef.bin …), an unzipped SOG (meta.json + its
// WebP images) and LCC2 (an index whose chunk files may sit BESIDE its folder: ../data/3dgs/…) are copied as their whole
// folder; a single-file capture (.ply .splat .spz .sog .glb) is copied as a file. src/main/splatFiles.ts decides; this
// runs it on real folder layouts (Node runs the TypeScript as it is).
//   node scripts/test-splat-collect.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { captureFolder, SPLAT_EXTS } = require('../src/main/splatFiles.ts');

const W = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-splat-collect-'));
const failures = [];
const note = (ok, label, detail) => { console.log(`   ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`); if (!ok) failures.push(label); };
const touch = (p, body = '') => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); return p; };
try {
  const lcc = touch(path.join(W, 'Venue LCC', 'meta.lcc'), '{}');
  touch(path.join(W, 'Venue LCC', 'data.bin'));
  note(captureFolder(lcc) === path.dirname(lcc), 'an LCC is its folder', captureFolder(lcc));
  const sog = touch(path.join(W, 'Venue SOG', 'meta.json'), '{}');
  note(captureFolder(sog) === path.dirname(sog), 'an unzipped SOG is its folder', captureFolder(sog));
  // An LCC2 whose chunks sit beside its folder (scene/scene.lcc2 → ../data/3dgs/…): the folder holding both.
  const root = path.join(W, 'Venue LCC2');
  const l2 = touch(path.join(root, 'scene', 'scene.lcc2'), JSON.stringify({ totalLevels: 1, totalSplats: 1, lodSplats: [1], root: { splatFiles: ['../data/3dgs/0.sog', '../data/3dgs/1.sog'] } }) + '\n');
  note(captureFolder(l2) === root, 'an LCC2 with chunks beside it is the folder holding both', captureFolder(l2));
  // Chunks inside its own folder (and trailing commas, which real indexes carry): its folder.
  const l2b = touch(path.join(W, 'Flat LCC2', 'scene.lcc2'), '{ "root": { "splatFiles": ["data/0.sog", ], }, }');
  note(captureFolder(l2b) === path.dirname(l2b), 'an LCC2 with its chunks inside is its folder (trailing commas read)', captureFolder(l2b));
  for (const f of ['scan.ply', 'scan.splat', 'scan.spz', 'scan.sog', 'scan.glb']) note(captureFolder(path.join(W, f)) === null, `${f} is one file`);
  note(['ply', 'splat', 'spz', 'sog', 'lcc', 'lcc2'].every((e) => SPLAT_EXTS.includes(e)), 'every capture extension is an asset type', SPLAT_EXTS.join(' '));
} finally { fs.rmSync(W, { recursive: true, force: true }); }
console.log(failures.length ? `\nFAILED: ${failures.join('; ')}` : '\nall collect checks passed');
process.exit(failures.length ? 1 : 0);
