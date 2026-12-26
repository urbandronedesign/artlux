// noise, clouds and cells of the shaders (ix-draw, shaders/lib.ts), for code: the same names, and the same numbers. The hash counts in whole numbers there and here; a shader then goes on with 7 digits and this with 16. Pure.
const M = 1664525, A = 1013904223;
/** ixRandom: three numbers, 0 to 1, of a corner. */
const R: [number, number, number] = [0, 0, 0];
function corner(a: number, b: number, c: number): void {
  let x = Math.imul(a, M) + A | 0, y = Math.imul(b, M) + A | 0, z = Math.imul(c, M) + A | 0;
  x = x + Math.imul(y, z) | 0; y = y + Math.imul(z, x) | 0; z = z + Math.imul(x, y) | 0;
  x ^= x >>> 16; y ^= y >>> 16; z ^= z >>> 16;
  x = x + Math.imul(y, z) | 0; y = y + Math.imul(z, x) | 0; z = z + Math.imul(x, y) | 0;
  R[0] = (x >>> 8) / 16777216; R[1] = (y >>> 8) / 16777216; R[2] = (z >>> 8) / 16777216;
}
const at = (a: number, b: number, c: number, x: number, y: number, z: number): number => { corner(a, b, c); return (R[0] * 2 - 1) * x + (R[1] * 2 - 1) * y + (R[2] * 2 - 1) * z; };
const fade = (f: number): number => f * f * f * (f * (f * 6 - 15) + 10), mix = (a: number, b: number, k: number): number => a + (b - a) * k, unit = (v: number): number => Math.min(1, Math.max(0, v)), soft = (v: number): number => v * v * (3 - 2 * v);
/** ixNoise and ixNoise2 at a place; `more` goes to the number of the cell. */
function solid(x: number, y: number, z: number, more: number): number {
  const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), f = x - a, g = y - b, h = z - c, i = a + more, j = b + more, k = c + more, u = fade(f), v = fade(g), w = fade(h);
  return mix(mix(mix(at(i, j, k, f, g, h), at(i + 1, j, k, f - 1, g, h), u), mix(at(i, j + 1, k, f, g - 1, h), at(i + 1, j + 1, k, f - 1, g - 1, h), u), v),
    mix(mix(at(i, j, k + 1, f, g, h - 1), at(i + 1, j, k + 1, f - 1, g, h - 1), u), mix(at(i, j + 1, k + 1, f, g - 1, h - 1), at(i + 1, j + 1, k + 1, f - 1, g - 1, h - 1), u), v), w);
}
function sheet(x: number, y: number, k: number): number {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = fade(f);
  return mix(mix(at(i, j, k, f, g, 0), at(i + 1, j, k, f - 1, g, 0), u), mix(at(i, j + 1, k, f, g - 1, 0), at(i + 1, j + 1, k, f - 1, g - 1, 0), u), fade(g));
}
/** Something that is no number would quietly make everything NaN, and nobody sees a thing. */
const sure = (name: string, x: unknown, y: unknown, z: unknown): void => { if (!Number.isFinite(x) || !Number.isFinite(y) || z !== undefined && !Number.isFinite(z)) throw new Error(`${name}(x, y) or ${name}(x, y, z) wants numbers.`); };

/** Soft chance, 0 to 1. The third number can be the time. */
export function noise(x: number, y = 0, z?: number): number { sure('noise', x, y, z); return z === undefined ? unit(0.5 + 0.9 * sheet(x, y, 3)) : unit(0.5 + 0.8 * solid(x, y, z, 0)); }
/** Noise with fine parts, 0 to 1. */
export function clouds(x: number, y = 0, z?: number): number {
  sure('clouds', x, y, z);
  let n = 0, a = 0.5, w = z ?? 0;
  // ixTurn * p: the columns of the matrix are (0.8, 0.6) and (-0.6, 0.8).
  for (let i = 0; i < 5; i++) { n += a * (z === undefined ? sheet(x, y, i * 57) : solid(x, y, w, i * 57)); const p = x; x = (0.8 * p - 0.6 * y) * 2; y = (0.6 * p + 0.8 * y) * 2; w *= 1.6; a *= 0.5; }
  return soft(unit(0.5 + (z === undefined ? 1.3 : 1.2) * n));
}
/** Cells: how far to the middle of the one here, how far to its border, and its own number, 0 to 1. With a third number they move. */
export function cells(x: number, y = 0, t = 0): { x: number; y: number; z: number } {
  sure('cells', x, y, t);
  const a = Math.floor(x), b = Math.floor(y), f = x - a, g = y - b;
  const place = (i: number, j: number): [number, number] => { corner(a + i, b + j, 0); const s = t * (0.6 + R[2]); return [i + 0.5 + 0.38 * Math.sin(6.28318531 * R[0] + s) - f, j + 0.5 + 0.38 * Math.sin(6.28318531 * R[1] + s) - g]; };
  let d = 64, border = 64, nx = 0, ny = 0, wi = 0, wj = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const [p, q] = place(i, j), m = p * p + q * q; if (m < d) { d = m; nx = p; ny = q; wi = i; wj = j; } }
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const [p, q] = place(wi + i, wj + j), u = p - nx, v = q - ny, l = u * u + v * v; if (l > 1e-5) border = Math.min(border, (0.5 * (nx + p) * u + 0.5 * (ny + q) * v) / Math.sqrt(l)); }
  corner(a + wi, b + wj, 7);
  return { x: Math.sqrt(d), y: border, z: R[2] };
}
