// One thing on the table as the page that draws it tells it (things.ts), read by the app. Without three.js, for the app has none here.
import type { Id, RunId } from '@artlux/ix-contracts';

/** In mm on the table. `seen`: how much of its outline no other thing covers, 0 to 1. `tap`: where a finger would really meet it. `pose`: changes when it moves, shows itself or takes another colour. */
export interface Thing { key: string; run: RunId | null; node: Id | null; name: string; touch: boolean; x: number; y: number; w: number; h: number; /** From its foot to its top. */ high: number; seen: number; tap: { x: number; y: number } | null; /** What covers most of the rest: the key of that thing, "edge", or "many" small ones. */ by?: string; /** Nothing of it is drawn: only a place for fingers. */ ghost?: true; pose: string }
export const MOST = 60;
/** Nothing that a page says is believed: code of the author runs in it. */
export function readThings(x: unknown): { things: Thing[]; cut: boolean } {
  const o = (typeof x === 'object' && x !== null ? x : {}) as { things?: unknown; cut?: unknown }, num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v), text = (v: unknown): v is string => typeof v === 'string';
  const things = (Array.isArray(o.things) ? o.things as Partial<Thing>[] : []).slice(0, MOST).flatMap((t): Thing[] => (t && text(t.key) && text(t.name) && text(t.pose) && [t.x, t.y, t.w, t.h, t.high, t.seen].every(num) ? [{ key: t.key.slice(0, 200), run: Number.isInteger(t.run) ? t.run! : null, node: text(t.node) ? t.node.slice(0, 100) : null, name: t.name.replace(/[^\p{L}\p{N} _.-]/gu, ' ').slice(0, 40), touch: t.touch === true, x: t.x!, y: t.y!, w: t.w!, h: t.h!, high: t.high!, seen: Math.min(1, Math.max(0, t.seen!)), tap: t.tap && num(t.tap.x) && num(t.tap.y) ? { x: t.tap.x, y: t.tap.y } : null, ...(text(t.by) && { by: t.by.slice(0, 200) }), ...(t.ghost === true && { ghost: true as const }), pose: t.pose.slice(0, 20) }] : []));
  return { things, cut: o.cut === true };
}
