// The pixels of a screenshot (PNG, 8 bits, RGB or RGBA): for the tests only.
import { inflateSync } from 'node:zlib';
export function decode(b) {
  const width = b.readUInt32BE(16), height = b.readUInt32BE(20), n = b[25] === 6 ? 4 : 3, parts = []; if (b[24] !== 8 || b[25] !== 6 && b[25] !== 2) throw new Error('not such a PNG');
  for (let i = 8; i < b.length;) { const l = b.readUInt32BE(i); if (b.toString('latin1', i + 4, i + 8) === 'IDAT') parts.push(b.subarray(i + 8, i + 8 + l)); i += l + 12; }
  const raw = inflateSync(Buffer.concat(parts)), row = width * n, px = new Uint8Array(row * height), data = new Uint8Array(width * height * 4).fill(255);
  for (let y = 0; y < height; y++) { const f = raw[y * (row + 1)]; for (let x = 0; x < row; x++) { const a = x >= n ? px[y * row + x - n] : 0, u = y ? px[(y - 1) * row + x] : 0, c = x >= n && y ? px[(y - 1) * row + x - n] : 0, q = a + u - c, A = Math.abs(q - a), U = Math.abs(q - u), C = Math.abs(q - c); px[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, a, u, (a + u) >> 1, A <= U && A <= C ? a : U <= C ? u : c][f]; } }
  for (let i = 0; i < width * height; i++) for (let k = 0; k < n; k++) data[i * 4 + k] = px[i * n + k];
  return { width, height, data };
}
