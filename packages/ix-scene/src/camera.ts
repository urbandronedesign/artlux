// Where the camera looks: a mix of what the layers ask for. Pure. Millimetres of the table.
import type { Point } from '@artlux/ix-contracts';

/** The middle of what is seen, and how wide it is. */
export interface View { x: number; y: number; width: number }
export interface TableSize { width: number; height: number }

export const whole = (t: TableSize): View => ({ x: t.width / 2, y: t.height / 2, width: t.width });
export const goodView = (v: unknown): v is View => { const w = v as View | null; return typeof w === 'object' && w !== null && [w.x, w.y, w.width].every(Number.isFinite) && w.width > 0; };

const ease = (x: number): number => Math.abs(x) < 1e-6 ? 1 + x / 2 : Math.expm1(x) / x;
/**
 * The width goes on a logarithm, so a zoom seems even. The middle must then NOT go in a straight line: half way of a zoom on a
 * corner, that corner would be out of the picture. For two views this is the path where everything seen stays between the two
 * frames; `ease` is the same rule written so that it takes any number of views, in any order.
 */
export function mixViews(list: readonly { view: View; weight: number }[]): View {
  const on = list.filter(l => l.weight > 0), sum = on.reduce((a, l) => a + l.weight, 0);
  if (on.length === 1) return { ...on[0]!.view };
  const wide = on.reduce((a, l) => a + l.weight / sum * Math.log(l.view.width), 0);
  let x = 0, y = 0, all = 0;
  for (const { view, weight } of on) {
    const p = weight / sum, k = p * ease(-p / (1 - p) * (Math.log(view.width) - wide));
    x += k * view.x; y += k * view.y; all += k;
  }
  return { x: x / all, y: y / all, width: Math.exp(wide) };
}

type Pull = { view: View | null; weight: number };
/** The background has the first word; a layer with a view pulls by its weight. What nobody asks for is the whole table. */
export function look(background: readonly Pull[], layers: readonly Pull[], table: TableSize): View {
  const all = background.reduce((a, b) => a + b.weight, 0), full = whole(table);
  const base = mixViews([...background.map(b => ({ view: b.view ?? full, weight: b.weight })), { view: full, weight: Math.max(all > 0 ? 0 : 1, 1 - all) }]);
  const pull = layers.filter((l): l is { view: View; weight: number } => l.view !== null && l.weight > 0), sum = pull.reduce((a, l) => a + l.weight, 0);
  return mixViews([{ view: base, weight: Math.max(0, 1 - sum) }, ...pull]);
}

/** A place on the table → the place of the ground (height 0) that is seen there. The same when nothing is zoomed. */
export const toScene = (at: Point, view: View, table: TableSize): Point => { const k = view.width / table.width; return { x: view.x + (at.x - table.width / 2) * k, y: view.y + (at.y - table.height / 2) * k }; };
