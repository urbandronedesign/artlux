// FreeD type D1 — the 29-byte camera-tracking packet VIVE Mars (and Mo-Sys, Stype, the Sony FR7…) send over UDP.
// Shared by the VP0 tools (scripts/vp-freed-logger.cjs, scripts/vp-freed-send.cjs). The engine gets its own Rust
// reader in VP1 (plans/virtual-production.md §2.1); this file is the reference the Rust one is tested against, so keep
// it boring and exact.
//
// Layout (big-endian):  0 type 0xD1 | 1 camera id | 2-4 pan | 5-7 tilt | 8-10 roll  (signed 24-bit, 1/32768 degree)
//                       11-13 X | 14-16 Y | 17-19 Z  (signed 24-bit, 1/64 mm) | 20-22 zoom | 23-25 focus (unsigned raw)
//                       26-27 user/spare (16-bit — what Mars puts here is one of the things VP0 finds out) | 28 checksum
// Checksum = (0x40 − sum of bytes 0..27) mod 256.
'use strict';

const LEN = 29;
const ANGLE = 32768; // counts per degree
const POS = 64;      // counts per millimetre

function s24(b, o) { const v = (b[o] << 16) | (b[o + 1] << 8) | b[o + 2]; return v & 0x800000 ? v - 0x1000000 : v; }
function u24(b, o) { return (b[o] << 16) | (b[o + 1] << 8) | b[o + 2]; }
function w24(b, o, v) { v = Math.round(v) & 0xffffff; b[o] = v >> 16 & 255; b[o + 1] = v >> 8 & 255; b[o + 2] = v & 255; }
function checksum(b) { let s = 0x40; for (let i = 0; i < LEN - 1; i++) s -= b[i]; return s & 0xff; }

/** Decode one datagram. Returns null for anything that is not a D1 packet; `ok` is false on a bad checksum
 *  (the packet is still returned, because a logger must show bad packets, not hide them). */
function decode(buf) {
  if (!buf || buf.length < LEN || buf[0] !== 0xd1) return null;
  return {
    camera: buf[1],
    pan: s24(buf, 2) / ANGLE, tilt: s24(buf, 5) / ANGLE, roll: s24(buf, 8) / ANGLE,       // degrees
    x: s24(buf, 11) / POS, y: s24(buf, 14) / POS, z: s24(buf, 17) / POS,                    // millimetres
    zoom: u24(buf, 20), focus: u24(buf, 23),                                                // raw encoder counts
    user: (buf[26] << 8) | buf[27],
    ok: checksum(buf) === buf[28],
    extra: buf.length - LEN,                                                                // >0: more than one packet / padding
  };
}

/** Encode a pose (same units as decode) — for the synthetic sender and for round-trip tests. */
function encode(p) {
  const b = Buffer.alloc(LEN);
  b[0] = 0xd1; b[1] = (p.camera ?? 1) & 255;
  w24(b, 2, (p.pan ?? 0) * ANGLE); w24(b, 5, (p.tilt ?? 0) * ANGLE); w24(b, 8, (p.roll ?? 0) * ANGLE);
  w24(b, 11, (p.x ?? 0) * POS); w24(b, 14, (p.y ?? 0) * POS); w24(b, 17, (p.z ?? 0) * POS);
  w24(b, 20, p.zoom ?? 0); w24(b, 23, p.focus ?? 0);
  b[26] = (p.user ?? 0) >> 8 & 255; b[27] = (p.user ?? 0) & 255;
  b[28] = checksum(b);
  return b;
}

module.exports = { LEN, decode, encode, checksum };
