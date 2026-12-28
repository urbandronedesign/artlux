// The pictures that a hidden page draws (Renderer, shader, ThreeJS): how large, and which are needed for the outputs now or soon.
import { MAX_SIDE, MIN_SIDE } from '@artlux/ix-contracts';
import type { Layer, WantedScene } from '@artlux/ix-contracts';

const side = (n: number) => Math.round(Math.min(MAX_SIDE, Math.max(MIN_SIDE, n)));
/** Each one once, however many outputs show it. `sent`: what goes to other programs, and is drawn only while it goes there. */
export function wanted(layers: Layer[], sent: Layer[] = []): WantedScene[] {
  const all = new Map<string, WantedScene>();
  for (const [list, more] of [[layers, {}], [sent, { sent: true }]] as const) for (const { picture: p, opacity } of list) {
    if (p.kind !== 'scene' || p.width === undefined || p.height === undefined) continue;
    const key = `${p.run}/${p.node}`, same = all.get(key);
    if (same) same.shown ||= opacity > 0; else all.set(key, { key, run: p.run, node: p.node, width: side(p.width), height: side(p.height), shown: opacity > 0, ...more });
  }
  return [...all.values()].sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
}
