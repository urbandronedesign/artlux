// v210 (10-bit 4:2:2) and the `.v210plate` file, for tests — the JS twin of engine/artlux-engine/src/v210.rs `ycc_of` /
// `pack` and plate.rs `write_header` (BT.709 limited range; chroma co-sited on the even pixel; rows padded to 48 px).
'use strict';

const stride = (w) => Math.ceil(w / 48) * 128;

/** R'G'B' 0..1 → 10-bit Y'CbCr code values (BT.709, limited range). */
function yccOf([r, g, b]) {
  const kr = 0.2126, kb = 0.0722, kg = 1 - kr - kb;
  const y = kr * r + kg * g + kb * b;
  const cb = (b - y) / (2 * (1 - kb)), cr = (r - y) / (2 * (1 - kr));
  const q = (v) => Math.min(1019, Math.max(4, Math.round(v)));
  return { y: q(64 + 876 * y), cb: q(512 + 896 * cb), cr: q(512 + 896 * cr) };
}

/** One frame: `px(x, y)` → R'G'B' 0..1. Returns a Buffer of stride(w) × h bytes. */
function pack(w, h, px) {
  const st = stride(w);
  const out = Buffer.alloc(st * h);
  for (let row = 0; row < h; row++) {
    const at = (x) => yccOf(px(Math.min(x, w - 1), row));
    const w3 = (a, b, c) => ((a & 0x3ff) | ((b & 0x3ff) << 10) | ((c & 0x3ff) << 20)) >>> 0;
    for (let g = 0, x = 0; g < st / 16; g++, x += 6) {
      const p = [0, 1, 2, 3, 4, 5].map((i) => at(x + i));
      const o = row * st + g * 16;
      out.writeUInt32LE(w3(p[0].cb, p[0].y, p[0].cr), o);
      out.writeUInt32LE(w3(p[1].y, p[2].cb, p[2].y), o + 4);
      out.writeUInt32LE(w3(p[2].cr, p[3].y, p[4].cb), o + 8);
      out.writeUInt32LE(w3(p[4].y, p[4].cr, p[5].y), o + 12);
    }
  }
  return out;
}

/** A `.v210plate` header: one JSON line padded to 4096 bytes. */
function plateHeader({ w, h, fps = [25, 1], tc = '00:00:00:00' }) {
  const b = Buffer.alloc(4096, 0x20);
  b.write(JSON.stringify({ type: 'artluxPlate', version: 1, w, h, fps, tc }));
  b[4095] = 0x0a;
  return b;
}

module.exports = { stride, yccOf, pack, plateHeader };
