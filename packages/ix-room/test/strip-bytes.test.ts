// The bytes of a strip, one by one, against the plain way to say them: the loop of `paint` is written for speed, and a lamp shows every slip of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lights, paint } from '../src/strip.ts';
import type { Strip } from '../src/strip.ts';

const ORDERS = ['rgb', 'rbg', 'grb', 'gbr', 'brg', 'bgr'] as const;
// Seeded, so a failure can be run again.
const rng = (s: number) => () => (s = (s * 48271) % 2147483647) / 2147483647;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
function plain(strip: Strip, value: unknown): number[] {
  const { count, wrong } = lights(strip.count), order = (ORDERS as readonly string[]).includes(strip.order) ? strip.order : 'rgb';
  const items = (wrong ? [] : Array.isArray(value) ? value : [value]).map(v => {
    if (typeof v === 'number' && Number.isFinite(v)) return { r: clamp(v), g: clamp(v), b: clamp(v) };
    const c = v as { r?: unknown; g?: unknown; b?: unknown } | null | undefined, ok = !!c && typeof c === 'object' && [c.r, c.g, c.b].every(x => typeof x === 'number' && Number.isFinite(x));
    return ok ? { r: clamp(c.r as number), g: clamp(c.g as number), b: clamp(c.b as number) } : { r: 0, g: 0, b: 0 };
  });
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const at = count > 1 ? i * (items.length - 1) / (count - 1) : 0, k = Math.floor(at), f = at - k;
    for (const channel of order as string) {
      const c = channel as 'r' | 'g' | 'b';
      out.push(items.length ? Math.round(clamp(items[k]![c] + (items[Math.min(k + 1, items.length - 1)]![c] - items[k]![c]) * f) * 255) : 0);
    }
  }
  return out;
}

test('every byte of a strip, over many strips, colours, orders and counts', () => {
  const r = rng(20261231), one = (): unknown => { const x = r(); return x < 0.6 ? { r: r() * 1.4 - 0.2, g: r(), b: r() } : x < 0.85 ? r() * 2 - 0.5 : x < 0.92 ? null : x < 0.96 ? 'red' : NaN; };
  for (let k = 0; k < 4000; k++) {
    const count = r() < 0.05 ? [0, -3, 2.5, 'x', undefined][Math.floor(r() * 5)] : r() < 0.1 ? 1 : 1 + Math.floor(r() * 90);
    const order = r() < 0.05 ? 'toString' : ORDERS[Math.floor(r() * ORDERS.length)]!;
    const value = r() < 0.3 ? one() : Array.from({ length: Math.floor(r() * 40) }, one);
    const strip = { kind: 'strip', name: 'S', count, order, universe: 0, channel: 1 } as unknown as Strip;
    assert.deepEqual(paint(strip, value).bytes, plain(strip, value), `strip ${k}: ${count} lights, ${order}`);
  }
});
