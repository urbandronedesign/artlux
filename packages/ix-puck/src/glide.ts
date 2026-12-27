// How things on a page get to their new places: never faster than the eye follows. A dial that changes its form goes out and comes back in the new one.
// `React` draws where they shall be; this says where they are now. A page that is held by a finger stands still.
import { isRing } from './layout.ts';
import type { Thing } from './layout.ts';

/** mm in one second: less than 3 mm from one image to the next. */
const FASTEST = 150, FADE_MS = 120, /** Further than this it does not cross the page, over the puck and the hand: it goes out, and comes in there. In mm. */ FAR = 180;
/** After a pause of the browser nothing makes up for the time it lost. */
const LONGEST_MS = 1000 / 60;
interface Now { x: number; y: number; /** Of a ring: the form that is seen, and how much of it. */ form?: Thing; seen: number }
const formOf = (t: Thing) => JSON.stringify([t.w, t.arc, t.arc || t.turns ? t.more : t.gap]);

export function createGlide() {
  const now = new Map<string, Now>(), looks = new Map<string, { from: readonly Thing[]; key: string; out: Thing[] }>();
  return {
    /** `page`: its key. `ms` Infinity: all is there at once. Returns true when something must be drawn anew: a dial has its new form. */
    step(page: string, things: readonly Thing[], ms: number, held: boolean): boolean {
      const dt = Math.min(LONGEST_MS, Math.max(0, ms)); let changed = false;
      for (const t of things) {
        const key = `${page}/${t.node}`, n = now.get(key);
        // Another widget in its place, in *Details*: it has no form of the old one to come from.
        if (!n || (n.form && n.form.kind !== t.kind)) { now.set(key, { x: t.x, y: t.y, seen: 1, ...(isRing(t) && { form: t }) }); continue; }
        if (ms === Infinity) { if (n.form && formOf(n.form) !== formOf(t)) changed = true; now.set(key, { x: t.x, y: t.y, seen: 1, ...(isRing(t) && { form: t }) }); continue; }
        if (held) continue;
        const dx = t.x - n.x, dy = t.y - n.y, d = Math.hypot(dx, dy);
        if (!isRing(t)) { if (d > FAR) { n.seen -= dt / FADE_MS; if (n.seen <= 0) { n.seen = 0; n.x = t.x; n.y = t.y; } continue; } n.seen = Math.min(1, n.seen + dt / FADE_MS); }
        // Slower at the end: it lands and does not stop dead.
        const by = Math.min(d, Math.max(0.12, Math.min(FASTEST * dt / 1000, d * dt / 90)));
        if (d < 0.05) { n.x = t.x; n.y = t.y; } else if (dt > 0) { n.x += dx / d * by; n.y += dy / d * by; }
        if (!isRing(t)) continue;
        if (n.form && formOf(n.form) !== formOf(t)) { n.seen -= dt / FADE_MS; if (n.seen <= 0) { n.seen = 0; n.form = t; changed = true; } } else { n.form = t; n.seen = Math.min(1, n.seen + dt / FADE_MS); }
      }
      return changed;
    },
    at: (page: string, node: string): Readonly<Now> | undefined => now.get(`${page}/${node}`),
    /** The things as they are to be drawn: a dial that is going out has still its old form. The same answer is the same object. */
    look(page: string, things: readonly Thing[]): readonly Thing[] {
      const old = things.map(t => { const f = now.get(`${page}/${t.node}`)?.form; return f && f.kind === t.kind && formOf(f) !== formOf(t) ? f : null; });
      if (old.every(f => f === null)) return things;
      const key = old.map(f => (f ? formOf(f) : '')).join(), was = looks.get(page);
      if (was?.from === things && was.key === key) return was.out;
      const out = things.map((t, i): Thing => { const f = old[i]; return f ? { ...t, w: f.w, h: f.h, band: f.band, arc: f.arc, more: f.more, turns: f.turns, ...(f.gap !== undefined && { gap: f.gap }) } : t; });
      looks.set(page, { from: things, key, out });
      return out;
    },
    /** Pages that are gone begin anew when they come back. */
    keep(pages: ReadonlySet<string>) { for (const k of now.keys()) if (!pages.has(k.slice(0, k.lastIndexOf('/')))) now.delete(k); for (const k of looks.keys()) if (!pages.has(k)) looks.delete(k); },
  };
}
