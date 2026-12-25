// A picture (a tree of mixes) → a flat stack of layers, bottom first (build.md §5, "The room").
import type { Layer } from '@artlux/ix-contracts';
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
    default: return false;
  }
}
const isMix = (p: unknown): p is Record<string, unknown> => rec(p) && p.kind === 'mix';
const deep = (p: unknown) => isMix(p) || isPlaced(p);
const isPlaced = (p: unknown): p is Record<string, unknown> => rec(p) && p.kind === 'placed';
const black = (): Leaf => ({ kind: 'fill', colour: { r: 0, g: 0, b: 0 } });

/** What makes two leaves one source: one player, one file, one scene or page. A plain colour has only its place. */
function sourceKey(p: Leaf, path: string): string {
  switch (p.kind) {
    case 'film': return `film:${p.player}`;
    case 'image': return `image:${p.file}`;
    case 'scene': return `scene:${p.run}/${p.node}`;
    case 'page': return `page:${p.run}/${p.page}`;
    // A colour alone has no path, so it gets a word that no path can be.
    case 'fill': return `fill:${path || 'one'}`;
  }
}

/** `wrong`: something was not a picture (black there). `amount`: an amount was not a number. `full`: part of it was left out.
 * `unread`: a 3D scene or a page, which nobody can read for a strip yet. `lost`: a Transform that is none; the picture is as without it. */
export interface Flat { layers: Layer[]; wrong: boolean; amount: boolean; full: boolean; unread: boolean; lost: boolean }

/** `over`: for something that lies over a colour (a strip). What is not there is then a hole and not black: nothing, a thing that is
 * no picture, a 3D scene. A hole keeps its share of the light, so the lowest layer may be less than opaque: the rest is the colour.
 *
 * A Transform goes to every leaf under it, the inner one first. One source is ONE layer, so a film that stands at two places in a mix is
 * decoded once and stands between them, by the weights: when its place changes during a fade it travels there. As two layers it would
 * open a second time and one of the two would have to disappear at the end. */
export function flatten(picture: unknown, over = false): Flat {
  // `leaves` counts every end of the walk, also where it stops for depth: otherwise a deep doubling mix has no end to count.
  let wrong = false, amountWrong = false, full = false, unread = false, lost = false, leaves = 0, hole = 0;
  const found = new Map<string, { picture: Leaf; path: string; weight: number; at: number[] | undefined }>();
  // Two passes: first only what is seen, so that a side with amount 0, however large, cannot use up the limits before the
  // visible side; then what is silent, which is listed to get ready.
  const walk = (p: unknown, path: string, weight: number, depth: number, silent: boolean, place?: number[]): void => {
    if (leaves >= MAX_LEAVES) { full = true; return; }
    if (isPlaced(p)) {
      if (depth >= MAX_DEPTH) { leaves++; full = true; return; }
      const m = (p.transform as { m?: unknown } | null | undefined)?.m;
      if (!isPlace(m)) lost = true;
      // The way to the leaf stays what it is without the Transform, and so does the key of a plain colour.
      walk(p.picture, path, weight, depth + 1, silent, isPlace(m) ? place ? chain(place, m) : m : place);
      return;
    }
    if (isMix(p)) {
      if (depth >= MAX_DEPTH) { leaves++; full = true; return; }
      if (!num(p.amount)) amountWrong = true;
      const amount = num(p.amount) ? Math.min(1, Math.max(0, p.amount)) : 0, at = path ? `${path}/` : '';
      const a = weight * (1 - amount), b = weight * amount;
      const side = (q: unknown, name: string, w: number) => { if (silent || w > 0) walk(q, at + name, w, depth + 1, silent, place); };
      // A single picture beside a mix is looked at first, so that a huge mix cannot use up the limits before it.
      if (deep(p.a) && !deep(p.b)) { side(p.b, 'b', b); side(p.a, 'a', a); }
      else { side(p.a, 'a', a); side(p.b, 'b', b); }
      return;
    }
    leaves++;
    if (silent && weight > 0) return;
    const good = rec(p) && leaf(p);
    if (!good && p !== null && p !== undefined) wrong = true;
    if (over) {
      const far = good && ((p as Leaf).kind === 'scene' || (p as Leaf).kind === 'page');
      if (far) unread = true;
      if (far || !good) { hole += weight; return; }
    }
    const shown = good ? p as unknown as Leaf : black(), key = sourceKey(shown, path), same = found.get(key);
    if (same) {
      same.weight += weight;
      if (weight > 0) same.at = moved(same.at, place, weight / same.weight);
      // The place is that of the first appearance in the mix, not of the first one visited.
      if (path < same.path) { same.path = path; same.picture = shown; }
    } else if (found.size >= MAX_LAYERS) full = true;
    else found.set(key, { picture: shown, path, weight, at: place });
  };
  // Nothing at all is no layer; nothing inside a mix is black, because it takes its share of the light.
  if (picture !== null && picture !== undefined) {
    walk(picture, '', 1, 0, false);
    leaves = 0;
    walk(picture, '', 1, 0, true);
  }
  // Paths of leaves compare like their places in the mix: bottom first. The opacity is the share of everything so far that is
  // this layer, so compositing one over the other gives the weighted sum; 0/0 (nothing seen yet) is nothing to show.
  let sum = hole;
  const layers = [...found].sort(([, x], [, y]) => x.path < y.path ? -1 : x.path > y.path ? 1 : 0).map(([key, f]): Layer => {
    sum += f.weight;
    return { key, picture: f.picture, opacity: sum > 0 ? f.weight / sum : 0, ...f.at && { transform: { kind: 'transform', m: f.at } } };
  });
  return { layers, wrong, amount: amountWrong, full, unread, lost };
}
