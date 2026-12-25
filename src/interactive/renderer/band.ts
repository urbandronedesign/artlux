// Where each light of a strip reads in the preview. Pure, so that a test can hold it against the engine (packages/ix-engine/src/strip.ts, `place`).
import { bandOf } from '@artlux/ix-canvas/room';
import type { Sampled } from '@artlux/ix-contracts';

/** From a picture that is `wide` broad and 1 high to a row of `n` pixels, one for each light and the band one pixel high: light 1 reads at the beginning of the line, the last one at its end. As a canvas takes it. */
export function rowOf(line: Pick<Sampled, 'from' | 'to' | 'width'>, wide: number, n: number): [number, number, number, number, number, number] {
  const b = bandOf(line, wide), along = n > 1 ? (n - 1) / Math.max(1e-3, b.length) : 1 / Math.max(2e-3, 2 * b.half), across = 1 / Math.max(2e-3, 2 * b.half), c = Math.cos(b.angle), s = Math.sin(b.angle), x = b.from.x * wide, y = b.from.y;
  return [along * c, -across * s, along * s, across * c, 0.5 - along * (c * x + s * y), 0.5 - across * (c * y - s * x)];
}
