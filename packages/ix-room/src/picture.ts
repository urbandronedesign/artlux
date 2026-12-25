// A picture (a tree of mixes and stacks) → a flat stack of layers, bottom first (build.md §5, "The room").
import type { Layer } from '@artlux/ix-contracts';
import { isRef } from '@artlux/ix-contracts';
import { chain, isPlace, moved } from './place.ts';

type Leaf = Layer['picture'];
// Values are plain JSON and small, but the same picture can feed both sides of a mix again and again (2^n leaves). These limits
// keep that from hanging the app: what was gathered is shown and an error is said.
const MAX_DEPTH = 32, MAX_LAYERS = 256, MAX_LEAVES = 4096;

const rec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown): v is string => typeof v === 'string';
export const colour = (v: unknown): v is { r: number; g: number; b: number } => rec(v) && num(v.r) && num(v.g) && num(v.b);

/** A half-made film (no file, a time that is not a number) would reach the engine as nonsense, so every field is looked at. */
function leaf(p: Record<string, unknown>): boolean {
  switch (p.kind) {
    case 'film': return str(p.player) && str(p.file) && num(p.time) && typeof p.playing === 'boolean';
    case 'image': return str(p.file);
    case 'fill': return colour(p.colour);
    case 'scene': return num(p.run) && str(p.node);
    case 'page': return num(p.run) && str(p.page);
    case 'live': return (p.from === 'ndi' || p.from === 'spout') && str(p.source);
    default: return false;
  }
}
const isMix = (p: unknown): p is Record<string, unknown> => rec(p) && p.kind === 'mix';
const isStack = (p: unknown): p is Record<string, unknown> & { layers: unknown[] } => rec(p) && p.kind === 'stack' && Array.isArray(p.layers);
const deep = (p: unknown) => isMix(p) || isPlaced(p) || isStack(p);
const isPlaced = (p: unknown): p is Record<string, unknown> => rec(p) && p.kind === 'placed';
/** Only what the first look tells: a mix can feed itself on both sides, and a full search would never end. */
const stacked = (p: unknown): boolean => { for (let i = 0; i < MAX_DEPTH && isPlaced(p); i++) p = p.picture; return isStack(p); };
/** Whether two places in the tree part in a stack, whose steps are numbers, and not in a mix. */
const oneStack = (x: string, y: string) => { const p = x.split('/'), q = y.split('/'); return /^\d/.test(p[p.findIndex((s, i) => s !== q[i])] ?? ''); };
/** Without a place it hides all that is under it. Of a file only the name is known here: an MP4 and a JPEG have no transparency. A live feed may be absent. */
const hides = (p: Leaf) => p.kind === 'fill' || (p.kind === 'film' && /\.(mp4|m4v)$/i.test(p.file)) || (p.kind === 'image' && /\.jpe?g$/i.test(p.file));
const black = (): Leaf => ({ kind: 'fill', colour: { r: 0, g: 0, b: 0 } });

/** What makes two leaves one source: one player, one file, one scene or page. A plain colour has only its place. */
function sourceKey(p: Leaf, path: string): string {
  switch (p.kind) {
    case 'film': return `film:${p.player}`;
    case 'image': return `image:${p.file}`;
    case 'scene': return `scene:${p.run}/${p.node}`;
    case 'page': return `page:${p.run}/${p.page}`;
    case 'live': return `live:${p.from}/${p.source}`;
    // A colour alone has no path, so it gets a word that no path can be.
    case 'fill': return `fill:${path || 'one'}`;
  }
}

/** `wrong`: something was not a picture (black there). `amount`: an amount was not a number. `full`: part of it was left out.
 * `gap`: the same in a stack, where nothing is there instead. `opacity`: one in a stack was not a number.
 * `unread`: a page, which nobody can read for a strip yet. `lost`: a Transform that is none; the picture is as without it.
 * `things`: something of a 3D scene or of a 2D sheet came, which is no picture before a Renderer made one. `layer`: a scene of the table came, which has no size of its own. */
export interface Flat { layers: Layer[]; wrong: boolean; gap: boolean; amount: boolean; opacity: boolean; full: boolean; unread: boolean; lost: boolean; things: boolean; layer: boolean }

/** `over`: for something that lies over a colour (a strip). What is not there is then a hole and not black: nothing, a thing that is
 * no picture, a page. A hole keeps its share of the light, so the lowest layer may be less than opaque: the rest is the colour.
 *
 * A Transform goes to every leaf under it, the inner one first. One source is ONE layer, so a film that stands at two places in a mix is
 * decoded once and stands between them, by the weights: when its place changes during a fade it travels there. As two layers it would
 * open a second time and one of the two would have to disappear at the end.
 *
 * A STACK keeps the opacity of each of its layers, and what lies on others of it says so (`over`). In a mix each side has its
 * share of the light. A stack beside a single picture is exact whatever is in it: the single one is laid on last. With two stacks in
 * one mix, or a mix inside a stack, the ends are exact (one side alone), and so is every picture that hides what is under it
 * (`hides`); a transparent one lets a little more or less through in the middle of the fade. It never jumps. */
export function flatten(picture: unknown, over = false): Flat {
  // `leaves` counts every end of the walk, also where it stops for depth: otherwise a deep doubling mix has no end to count.
  let wrong = false, gap = false, amountWrong = false, opacity = false, full = false, unread = false, lost = false, things = false, layer = false, leaves = 0, hole = 0, stack = false;
  /** `path` names it, `rank` puts it in order. `own`: its share as if nothing hid it. */
  interface Way { path: string; rank: string; weight: number; own: number; depth: number; place: number[] | undefined; /** Inside a stack, and there on others. */ inside: boolean; over: boolean }
  const found = new Map<string, { picture: Leaf; rank: string; weight: number; own: number; at: number[] | undefined; over: boolean }>();
  const solid = (f: { picture: Leaf; at?: number[] | undefined; over: boolean }) => !f.over || (!f.at && hides(f.picture));
  // Two passes: first only what is seen, so that a side with amount 0, however large, cannot use up the limits before the
  // visible side; then what is silent, which is listed to get ready. Given back: how much of what is under it is hidden, 0 to 1.
  const walk = (p: unknown, w: Way, silent: boolean): number => {
    if (leaves >= MAX_LEAVES) { full = true; return 0; }
    const { path, weight, own, place } = w, at = path ? `${path}/` : '', rank = w.rank ? `${w.rank}/` : '', depth = w.depth + 1;
    if (deep(p) && w.depth >= MAX_DEPTH) { leaves++; full = true; return 0; }
    if (isPlaced(p)) {
      const m = (p.transform as { m?: unknown } | null | undefined)?.m;
      if (!isPlace(m)) lost = true;
      // The way to the leaf stays what it is without the Transform, and so does the key of a plain colour.
      return walk(p.picture, { ...w, depth, place: isPlace(m) ? place ? chain(place, m) : m : place }, silent);
    }
    if (isStack(p)) {
      stack = true;
      // From the top: each one has what those above it leave.
      let left = 1;
      // What only waits below, silent, is nothing to lie on: a picture alone keeps its black when the next one gets ready.
      const lowest = p.layers.findIndex(l => rec(l) && num(l.opacity) && l.opacity > 0 && rec(l.picture));
      for (let i = p.layers.length; i--;) {
        if (leaves >= MAX_LEAVES) { full = true; break; }
        const l = p.layers[i], o = rec(l) && num(l.opacity) ? Math.min(1, Math.max(0, l.opacity)) : 0;
        if (!rec(l)) { leaves++; gap = true; continue; }
        if (!num(l.opacity)) opacity = true;
        if (!silent && !(own * o > 0)) { leaves++; continue; }
        left *= 1 - o * walk(l.picture, { path: `${at}${i + 1}`, rank: `${rank}${String(i).padStart(9, '0')}`, weight: weight * o * left, own: own * o, depth, place, inside: true, over: w.over || (lowest >= 0 && i > lowest) }, silent);
      }
      return 1 - left;
    }
    if (isMix(p)) {
      if (!num(p.amount)) amountWrong = true;
      const amount = num(p.amount) ? Math.min(1, Math.max(0, p.amount)) : 0;
      // Which side lies below is not seen, as long as both only cover each other by their shares. A stack does more, so the single picture goes on top of it.
      const last = stacked(p.b) && !stacked(p.a);
      const side = (q: unknown, name: 'a' | 'b', k: number) => silent || own * k > 0 ? k * walk(q, { ...w, path: at + name, rank: rank + (last && name === 'a' ? 'c' : name), weight: weight * k, own: own * k, depth }, silent) : 0;
      // A single picture beside a mix is looked at first, so that a huge mix cannot use up the limits before it.
      return deep(p.a) && !deep(p.b) ? side(p.b, 'b', amount) + side(p.a, 'a', 1 - amount) : side(p.a, 'a', 1 - amount) + side(p.b, 'b', amount);
    }
    leaves++;
    if (silent && own > 0) return 0;
    const ofTable = rec(p) && p.kind === 'scene' && leaf(p) && !(num(p.width) && num(p.height)), good = rec(p) && leaf(p) && !ofTable;
    if (isRef(p)) things = true; else if (ofTable) layer = true; else if (!good && p !== null && p !== undefined) { if (w.inside) gap = true; else wrong = true; }
    if (over || w.inside) {
      const far = over && good && (p as Leaf).kind === 'page';
      if (far) unread = true;
      if (far || !good) { hole += weight; return 0; }
    }
    const shown = good ? p as unknown as Leaf : black(), key = sourceKey(shown, path), same = found.get(key), it = { picture: shown, rank: w.rank, weight, own, at: place, over: w.over };
    if (!same) { if (found.size >= MAX_LAYERS) full = true; else found.set(key, it); }
    else {
      same.weight = Math.min(1, same.weight + weight); same.own = Math.min(1, same.own + own);
      // Two in one stack: the higher one that is seen, because there it hides the most. Two
      // sides of a mix: the lower one, where it hides nothing of the other side (it would come out with a jump at the end of the fade).
      const high = oneStack(w.rank, same.rank);
      if (!high && weight > 0) same.at = moved(same.at, place, weight / same.weight);
      if (high ? w.rank > same.rank && (own > 0 || same.own <= 0) : w.rank < same.rank) { same.rank = w.rank; same.picture = shown; same.over = w.over; if (high) same.at = place; }
    }
    return solid(it) ? 1 : 0;
  };
  // Nothing at all is no layer; nothing inside a mix is black, because it takes its share of the light.
  if (picture !== null && picture !== undefined) {
    const all: Way = { path: '', rank: '', weight: 1, own: 1, depth: 0, place: undefined, inside: false, over: false };
    walk(picture, all, false);
    leaves = 0;
    walk(picture, all, true);
  }
  // Ranks of leaves compare like their places in the mix: bottom first. The opacity is the share of everything so far that is
  // this layer, so compositing one over the other gives the weighted sum; 0/0 (nothing seen yet) is nothing to show.
  const order = [...found].sort(([, x], [, y]) => x.rank < y.rank ? -1 : x.rank > y.rank ? 1 : 0), shares = new Map<string, number>();
  if (stack) {
    // The same from the top, where only what hides something takes from those under it. What is hidden completely keeps its own
    // opacity: nobody sees it, unless the film above it is not there yet.
    let left = 1;
    for (const [key, f] of [...order].reverse()) { shares.set(key, Math.min(1, left > 1e-9 ? f.weight / left : f.own)); if (solid(f)) left -= f.weight; }
  } else { let sum = hole; for (const [key, f] of order) { sum += f.weight; shares.set(key, sum > 0 ? f.weight / sum : 0); } }
  const layers = order.map(([key, f]): Layer => ({ key, picture: f.picture, opacity: shares.get(key)!, ...f.at && { transform: { kind: 'transform', m: f.at } }, ...f.over && { over: true } }));
  return { layers, wrong, gap, amount: amountWrong, opacity, full, unread, lost, things, layer };
}
