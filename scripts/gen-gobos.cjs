#!/usr/bin/env node
// D5b — THE GOBOS, FOR THE ENGINE (plans/engine-d5-volumetrics-gobos.md): every image in resources/fixture-library/gobos
// (OFL's, PNG and SVG) rasterised once to a SIZE × SIZE grey level — how much light the gobo passes there — and packed
// into engine/artlux-engine/assets/gobos.bin, which the engine embeds (as it embeds room-env.png) and uploads as a
// texture array keyed by the gobo's key (ProfileRange.goboKey: the file name without its extension).
//
//   node scripts/gen-gobos.cjs            (re-run when the library's gobos change; the output is committed)
//
// The convention, measured on the library: black is the metal (blocks), white or transparent is the opening (passes) —
// a PNG is a black disc with white openings on a white surround, an SVG black shapes on a transparent ground. So: the
// image composited over WHITE, its luminance is the light passed. The surround outside the disc reads white, which is
// harmless: the beam's cone maps to the image's inscribed circle.
//
// Format (little-endian): "GOBO" · u32 version 1 · u32 size · u32 count · per gobo: u16 key length, key (utf-8),
// size × size bytes (row 0 at the top).
'use strict';
const fs = require('fs');
const path = require('path');
const { PNG } = require('pngjs');
const { Resvg } = require('@resvg/resvg-js');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'resources', 'fixture-library', 'gobos');
const OUT = path.join(ROOT, 'engine', 'artlux-engine', 'assets', 'gobos.bin');
const SIZE = 256;

/** RGBA (w × h) → SIZE × SIZE grey, composited over white, area-averaged. */
function toGrey(rgba, w, h) {
  const out = Buffer.alloc(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const x0 = Math.floor(x * w / SIZE), x1 = Math.max(x0 + 1, Math.floor((x + 1) * w / SIZE));
    const y0 = Math.floor(y * h / SIZE), y1 = Math.max(y0 + 1, Math.floor((y + 1) * h / SIZE));
    let s = 0, n = 0;
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
      const k = (yy * w + xx) * 4, a = rgba[k + 3] / 255;
      const lum = (0.2126 * rgba[k] + 0.7152 * rgba[k + 1] + 0.0722 * rgba[k + 2]) / 255;
      s += lum * a + (1 - a); n++;
    }
    out[y * SIZE + x] = Math.round(255 * s / n);
  }
  return out;
}

const files = fs.readdirSync(DIR).filter((f) => /\.(png|svg)$/i.test(f)).sort();
const parts = [];
const head = Buffer.alloc(16);
head.write('GOBO', 0, 'ascii'); head.writeUInt32LE(1, 4); head.writeUInt32LE(SIZE, 8); head.writeUInt32LE(files.length, 12);
parts.push(head);
for (const f of files) {
  const key = f.replace(/\.(png|svg)$/i, '');
  let grey;
  if (/\.svg$/i.test(f)) {
    const r = new Resvg(fs.readFileSync(path.join(DIR, f)), { fitTo: { mode: 'width', value: SIZE * 2 }, background: 'rgba(0,0,0,0)' }).render();
    grey = toGrey(r.pixels, r.width, r.height);
  } else {
    const p = PNG.sync.read(fs.readFileSync(path.join(DIR, f)));
    grey = toGrey(p.data, p.width, p.height);
  }
  const kb = Buffer.from(key, 'utf8'), kl = Buffer.alloc(2);
  kl.writeUInt16LE(kb.length, 0);
  parts.push(kl, kb, grey);
}
fs.writeFileSync(OUT, Buffer.concat(parts));
console.log(`[gobos] ${files.length} gobos, ${SIZE}² → ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
