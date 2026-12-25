/** Of one colour: no page of ours ever is. Null: nobody can tell. `bgra`: as `toBitmap` gives it. */
export function blank(bgra: Uint8Array): boolean | null {
  const n = bgra.length >> 2;
  if (n < 64) return null;
  // Every pixel of a small window, a quarter million of a large one: text is thin.
  const step = Math.max(1, Math.floor(n / 250_000)) | 1, lo = [255, 255, 255], hi = [0, 0, 0];
  for (let i = 0; i < n; i += step) for (let c = 0; c < 3; c++) { const v = bgra[i * 4 + c]!; if (v < lo[c]!) lo[c] = v; if (v > hi[c]!) hi[c] = v; }
  return Math.max(...hi.map((h, c) => h - lo[c]!)) < 12;
}
