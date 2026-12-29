// How two distances meet. Quadratic smooth minimum with compact support: where the two differ by `soft` or more, the answer is EXACTLY
// the hard one. The cells count on this: a shape farther than `soft` from another changes nothing there. It lowers by soft/4 at most.
//
// THIRD-PARTY NOTICE. The smooth minimum, and how the colour goes along with it, are written after Inigo Quilez, https://iquilezles.org/articles/smin/
// The MIT License. Copyright © Inigo Quilez
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the
// "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish,
// distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
// following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
// Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
// MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
// CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
// SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import { abs, max, min } from './common.ts';

/** mode: JOIN of api.ts. `a` is all that stands before, `b` the new shape. Gives (distance, share of b for the colour). */
export const JOIN_GLSL = `vec2 sdfSmin(float a, float b, float soft) {
  float h = soft > 0.0 ? max(soft - abs(a - b), 0.0) / soft : 0.0, s = 0.5 * h * h;
  return vec2(min(a, b) - 0.25 * soft * h * h, a < b ? s : 1.0 - s);
}
vec2 sdfJoin(int mode, float a, float b, float soft) {
  if (mode == 0) return sdfSmin(a, b, soft);
  vec2 r = mode == 1 ? sdfSmin(-a, b, soft) : sdfSmin(-a, -b, soft);
  return vec2(-r.x, r.y);
}
`;
/** The share of b of the last `smin` or `joinDistance`; a field and not a pair, so that walking a ray makes no garbage. */
export const last = { share: 0 };
export function smin(a: number, b: number, soft: number): number {
  const h = soft > 0 ? max(soft - abs(a - b), 0) / soft : 0, s = 0.5 * h * h;
  last.share = a < b ? s : 1 - s;
  return min(a, b) - 0.25 * soft * h * h;
}
export const joinDistance = (mode: number, a: number, b: number, soft: number): number => (mode === 0 ? smin(a, b, soft) : mode === 1 ? -smin(-a, b, soft) : -smin(-a, -b, soft));
