// The places that push the copies of a crowd away: fingers and pucks, over time. Here each place gets a trail, so that what was pushed comes back softly;
// how a trail pushes a copy is in crowd.ts, for the card and for the processor. Pure: no picture, no clock of its own.
// The trail is a chain of five knots. The first lies under the finger, each other one runs after the one before it, and pushes less. So a copy that the
// finger has left is let go little by little, and no copy needs a memory: the card gets some numbers and nothing has to be read back from it.

/** A place in this image. `id`: the same one keeps its trail; without it the nearest one of the image before is the same. `flat`: on the table, where nothing has a height. */
export interface Place { x: number; y: number; z: number; strength: number; id?: string; flat?: boolean }
export const KNOTS = 5;
/** So many places for one node, and for all that stand in a row together: the card has little room for such numbers. */
export const MOST_SPOTS = 16, MOST_IN_ROW = 32;
/** `at`: for each place its knots, four numbers each: x, y, z; the fourth says for the first knot how strong, for the second whether it is flat, for the third how far the last knots are away. */
export interface Spots { at: Float32Array; count: number }
export const NOWHERE: Spots = { at: new Float32Array(0), count: 0 };

interface Trail { id: string | undefined; flat: boolean; knots: Float64Array; /** Where the first knot goes in this image. */ to: [number, number, number]; /** 0 to 1: how much of it is there. */ level: number; strength: number; here: boolean }
const LANDS = 0.15, STEP = 1 / 60, soft = (v: number): number => v * v * (3 - 2 * v);
export class Trails {
  private all: Trail[] = [];
  /** Something still moves back: ask again for the next image. */ busy = false; /** So many places had no room. */ left = 0;

  /** `dt`: seconds since the image before. `back`: in so many seconds everything stands again as it did. `reach`: a place that goes farther than twice this in one image was lifted and put down. */
  next(places: readonly Place[], dt: number, back: number, reach: number): Spots {
    const free = new Set(this.all.filter(t => t.here)), found = new Map<Place, Trail>(), here = places.filter(p => p.strength !== 0 && Number.isFinite(p.x + p.y + p.z + p.strength)), far = reach * 2;
    const way = (t: Trail, p: Place): number => Math.hypot(t.knots[0]! - p.x, t.knots[1]! - p.y, t.knots[2]! - p.z);
    for (const p of here) if (p.id !== undefined) for (const t of free) if (t.id === p.id) { free.delete(t); if (way(t, p) <= far) found.set(p, t); break; }
    // Those without a name: the two that are nearest to each other first. So another order of the list, or one finger less, changes nothing.
    const pairs = here.filter(p => p.id === undefined).flatMap(p => [...free].filter(t => t.id === undefined).map(t => ({ p, t, d: way(t, p) }))).filter(x => x.d <= far).sort((a, b) => a.d - b.d);
    for (const { p, t } of pairs) if (free.has(t) && !found.has(p)) { free.delete(t); found.set(p, t); }
    for (const t of this.all) t.here = false;
    this.left = 0;
    for (const p of here) {
      let t = found.get(p);
      if (!t) {
        // Those that are leaving make room: a finger that is there counts more.
        if (this.all.length >= MOST_SPOTS) { let k = -1; this.all.forEach((x, j) => { if (!x.here && ![...found.values()].includes(x) && (k < 0 || x.level < this.all[k]!.level)) k = j; }); if (k < 0) { this.left++; continue; } this.all.splice(k, 1); }
        this.all.push(t = { id: p.id, flat: !!p.flat, knots: Float64Array.from({ length: KNOTS * 3 }, (_, k) => [p.x, p.y, p.z][k % 3]!), to: [p.x, p.y, p.z], level: 0, strength: p.strength, here: true });
      }
      t.here = true; t.flat = !!p.flat; t.to = [p.x, p.y, p.z];
      t.strength += (p.strength - t.strength) * (Math.abs(p.strength - t.strength) < 0.002 ? 1 : 1 - Math.exp(-dt / 0.08));
    }
    // In small steps, so that a slow PC shows the same trail.
    const time = Math.min(dt, back * 4 + 1), steps = Math.max(1, Math.ceil(time / STEP - 1e-6)), k = back > 0 ? 1 - Math.exp(-time / steps / (back / (KNOTS - 1))) : 1; this.busy = false;
    for (const t of this.all) {
      const n = t.knots, was = [n[0]!, n[1]!, n[2]!]; for (let s = 1; s <= steps; s++) { for (let c = 0; c < 3; c++) n[c] = s === steps ? t.to[c]! : was[c]! + (t.to[c]! - was[c]!) * s / steps; for (let j = 3; j < n.length; j++) n[j]! += (n[j - 3]! - n[j]!) * k; }
      let off = 0; for (let j = 3; j < n.length; j++) off = Math.max(off, Math.abs(n[j]! - n[j - 3]!)); if (off < reach / 2000) for (let j = 3; j < n.length; j++) n[j] = n[j - 3]!; else this.busy = true;
      t.level = t.here ? Math.min(1, t.level + dt / LANDS) : back > 0 ? Math.max(0, t.level - dt / back) : 0; if (t.here ? t.level < 1 : t.level > 0) this.busy = true;
    }
    for (const p of here) { const t = found.get(p); if (t && t.strength !== p.strength) this.busy = true; }
    this.all = this.all.filter(t => t.here || t.level > 0);
    const at = new Float32Array(this.all.length * KNOTS * 4);
    this.all.forEach((t, i) => {
      let far = 0; for (let j = 0; j < KNOTS; j++) { const o = (i * KNOTS + j) * 4; for (let c = 0; c < 3; c++) at[o + c] = t.knots[j * 3 + c]!; far = Math.max(far, Math.hypot(t.knots[j * 3]! - t.knots[0]!, t.knots[j * 3 + 1]! - t.knots[1]!, t.knots[j * 3 + 2]! - t.knots[2]!)); }
      const o = i * KNOTS * 4; at[o + 3] = t.strength * soft(t.level); at[o + 7] = +t.flat; at[o + 11] = far;
    });
    return { at, count: this.all.length };
  }
  clear(): void { this.all = []; this.busy = false; this.left = 0; }
}
