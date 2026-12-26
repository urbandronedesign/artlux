import './hook.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mapping, Piece } from '@artlux/ix-contracts';
import type * as M from '../src/mapping.ts';
import type * as T from '../src/touch.ts';
const { flat, movePoint, onProjector, toCurve } = await import('../src/mapping.ts') as typeof M;
const { fromBaked, fromGlass, inUnits } = await import('../src/touch.ts') as typeof T;

let seed = 11; const chance = (a = 0, b = 1) => { seed = (seed * 1103515245 + 12345) % 2147483648; return a + (b - a) * seed / 2147483648; };
type S = [number, number];
/** Four corners by chance that make a shape one could light: inside a box, each a little off. `turn`: by quarters, `flip`: mirrored. */
function lay(turn = 0, flip = false, box: [number, number, number, number] = [chance(0, 0.4), chance(0, 0.4), chance(0.3, 0.6), chance(0.3, 0.6)]): Pick<Mapping, 'cornerPin' | 'warp'> {
  const [x, y, w, h] = box, off = () => chance(-0.12, 0.12), c: S[] = ([[0, 0], [1, 0], [1, 1], [0, 1]] as S[]).map(([a, b]) => [x + (a + off()) * w, y + (b + off()) * h]); if (flip) c.reverse();
  const [tl, tr, br, bl] = [0, 1, 2, 3].map(i => c[(i + turn) % 4]!) as [S, S, S, S]; return { cornerPin: { tl, tr, br, bl } };
}
const near = (a: readonly number[], b: readonly number[], by = 1e-6) => a.every((v, i) => Math.abs(v - b[i]!) < by);

test('there and back: cut, turned, mirrored, bent; each place of the slice is found again', () => {
  for (let n = 0; n < 300; n++) {
    const curve = n % 3 === 0, m = lay(n % 4, n % 5 === 0) as Mapping; let bent = curve ? toCurve(m) : m;
    if (curve) for (const i of [5, 6, 9, 10, 1, 13]) { const p = bent.warp!.points[i]!; bent = movePoint(bent, i, [p[0] + chance(-0.02, 0.02), p[1] + chance(-0.02, 0.02)]); }
    const part: Piece['part'] = n % 2 ? [chance(0, 0.5), chance(0, 0.5), chance(0.1, 0.5), chance(0.1, 0.5)] : undefined, there = onProjector(bent), back = fromGlass({ pieces: [{ name: 'A', input: 'Film', ...bent, ...part && { part } }] });
    for (let k = 0; k < 8; k++) {
      const u = chance(0.02, 0.98), v = chance(0.02, 0.98), hit = back(...there(u, v)), [x, y, w, h] = part ?? [0, 0, 1, 1];
      // A curve is drawn in 24 × 24 straight cells: what one sees is a hair beside the curve itself.
      assert.ok(hit && near(hit.at, [x + u * w, y + v * h], curve ? 3e-3 : 1e-6), `${n}: ${JSON.stringify(hit)} for ${x + u * w}, ${y + v * h}`); assert.equal(hit.input, 'Film');
    }
  }
});
test('the slice on top gets the finger, a hidden one never, and beside all of them there is nothing', () => {
  const pieces: Piece[] = [{ name: 'Low', cornerPin: { tl: [0, 0], tr: [0.6, 0], br: [0.6, 1], bl: [0, 1] }, part: [0, 0, 0.6, 1] }, { name: 'High', input: 'Low', cornerPin: { tl: [0.4, 0], tr: [0.9, 0], br: [0.9, 1], bl: [0.4, 1] }, part: [0.5, 0, 0.5, 1] }], back = fromGlass({ pieces });
  assert.equal(back(0.5, 0.5)!.piece, 'High'); assert.ok(near(back(0.5, 0.5)!.at, [0.6, 0.5])); assert.equal(back(0.3, 0.5)!.piece, 'Low'); assert.equal(back(0.95, 0.5), null); assert.equal(back(NaN, 0.5), null);
  assert.equal(fromGlass({ pieces: [pieces[0]!, { ...pieces[1]!, hidden: true }] })(0.5, 0.5)!.piece, 'Low');
  // Held: it stays with what it came down on, also under another one and beside its own edge.
  assert.equal(back(0.5, 0.5, 'Low')!.piece, 'Low'); assert.ok(near(back(0.7, 0.5, 'Low')!.at, [0.7, 0.5])); assert.equal(back(0.5, 0.5, 'gone'), null);
});
test('a mask: only where there is light, black shapes let the one below have it', () => {
  const box: S[] = [[0.25, 0.25], [0.75, 0.25], [0.75, 0.75], [0.25, 0.75]], low: Piece = { name: 'Low', ...flat() };
  const keep = fromGlass({ pieces: [low, { name: 'High', ...flat(), projMask: { polys: [box], keep: true } }] }), hole = fromGlass({ pieces: [low, { name: 'High', ...flat(), projMask: { polys: [box] } }] });
  assert.deepEqual([keep(0.5, 0.5)!.piece, keep(0.1, 0.5)!.piece, hole(0.5, 0.5)!.piece, hole(0.1, 0.5)!.piece], ['High', 'Low', 'Low', 'High']);
  assert.equal(fromGlass({ pieces: [{ name: 'A', ...flat(), projMask: { polys: [[[0, 0], [1, 1]]], keep: true } }] })(0.5, 0.5)!.piece, 'A', 'a shape of two points is none');
  assert.equal(keep(0.9, 0.5, 'High')!.piece, 'High', 'held');
});
test('two screens with an overlap show one picture: the same place on both', () => {
  const left = fromGlass({ pieces: [{ name: 'P', cornerPin: flat().cornerPin, part: [0, 0, 0.55, 1] }] }), right = fromGlass({ pieces: [{ name: 'P', cornerPin: flat().cornerPin, part: [0.45, 0, 0.55, 1] }] });
  assert.ok(near(left(0.5 / 0.55, 0.3)!.at, right(0.05 / 0.55, 0.3)!.at));
  assert.deepEqual(inUnits([0.5, 0.5], { width: 3840, height: 1080 }), { x: 0, y: 0 }); assert.deepEqual(inUnits([1, 0], { width: 2000, height: 1000 }), { x: 1000, y: -500 }); assert.deepEqual(inUnits([1, 0], { width: 200, height: 100 }), { x: 1000, y: -500 });
});
test('a screen without mapping is straight; corners on one line give nothing', () => {
  assert.deepEqual(fromGlass({})(0.25, 0.75), { piece: 'Picture', input: 'Picture', at: [0.25, 0.75] });
  assert.equal(fromGlass({ mapping: { cornerPin: { tl: [0, 0], tr: [0.5, 0], br: [1, 0], bl: [0.2, 0] } } })(0.5, 0), null);
  // Very slanted, and pulled far out: a place, or none; never one that is wild.
  const back = fromGlass({ mapping: { cornerPin: { tl: [0.4, 0.1], tr: [0.6, 0.1], br: [1, 1], bl: [0, 1] } } }); for (let i = 0; i < 500; i++) { const h = back(chance(-2, 3), chance(-2, 3), 'Picture'); assert.ok(!h || h.at.every(v => v >= -1 && v <= 2)); }
});
test('through a calibration file: the lowest row first, v from the bottom, nothing where there is no light', () => {
  const w = 40, h = 30, uv = new Float32Array(w * h * 3), of = (x: number, y: number): S => [0.1 + 0.7 * x + 0.1 * y, 0.05 + 0.8 * y];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const [u, v] = of((i + 0.5) / w, 1 - (j + 0.5) / h), dark = i < 4; uv.set(dark ? [NaN, NaN, NaN] : [u, 1 - v, 1], (j * w + i) * 3); }
  const at = (k: number): S => [uv[k * 3]!, uv[k * 3 + 1]!], back = fromBaked(w, h, at); for (let n = 0; n < 200; n++) { const x = chance(0.15, 0.97), y = chance(0.03, 0.97); assert.ok(near(back(x, y)!.at, of(x, y), 1e-5)); }
  assert.equal(back(0.02, 0.5), null); assert.equal(back(1.1, 0.5), null); assert.equal(fromBaked(w, h, at, { polys: [[[0, 0], [1, 0], [1, 1], [0, 1]]] })(0.5, 0.5), null, 'under a black shape');
});
