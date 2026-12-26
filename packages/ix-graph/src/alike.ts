// Are two values the same? Looked at quickly, and never by the object alone. Used by the frame (evaluate.ts) and by the nodes that watch a value.
import { MAX_COPIES } from '@artlux/ix-contracts';

/** An edit makes all settings of its graph anew, and a list is often made again with the same in it: what did not change must not look changed. */
export function alike(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.length <= MAX_COPIES && a.every((v, i) => alike(v, b[i]));
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) || Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>, k = Object.keys(x);
  return k.length === Object.keys(y).length && k.every(n => { const p = x[n], q = y[n]; return p === q || (Array.isArray(p) && Array.isArray(q) ? p.length <= 16 && p.length === q.length && p.every((v, i) => alike(v, q[i])) : alike(p, q)); });
}
