// Many small pictures in one: one way from the graphics card to the app instead of twenty. Pure.
export interface Box { width: number; height: number }
/** In rows, the high ones first. Each gets its corner; what does not fit into `most` gets none, and comes next time. */
export function pack(boxes: readonly Box[], wide: number, most: number): { at: ({ x: number; y: number } | null)[]; width: number; height: number } {
  const at: ({ x: number; y: number } | null)[] = boxes.map(() => null), order = boxes.map((_, i) => i).sort((a, b) => boxes[b]!.height - boxes[a]!.height || a - b);
  let x = 0, y = 0, row = 0, width = 0;
  for (const i of order) {
    const { width: w, height: h } = boxes[i]!;
    if (x > 0 && x + w > wide) { x = 0; y += row; row = 0; }
    if (y + h > most) continue;
    at[i] = { x, y }; x += w; row = Math.max(row, h); width = Math.max(width, x);
  }
  return { at, width, height: y + row };
}
