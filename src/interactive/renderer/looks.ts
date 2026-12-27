// The live pictures on the nodes, in their windows and at the wires of the canvas (ix-canvas, looks.ts): what an output gives now, before any screen shows it.
// A picture is laid together as for a screen (preview.tsx); a thing, a layer, a paint or a material is drawn alone by the studio.
import type { LookOf, LookSize, LooksSide } from '@artlux/ix-canvas';
import { isRef } from '@artlux/ix-contracts';
import type { Value } from '@artlux/ix-contracts';
import { flatten } from '@artlux/ix-room';
import type { Pictures } from './preview.tsx';
import type { Running } from './visit.ts';

interface One { /** Of the picture it showed last, and how many it had in this second. */ n: number; count: number; of: LookOf; canvas: HTMLCanvasElement; size: LookSize; next: number; c: CanvasRenderingContext2D | null }
const own = <T,>(r: Record<string, T> | undefined, k: string): T | undefined => (r && Object.hasOwn(r, k) ? r[k] : undefined);

export function createLooks(running: Running, pictures: Pictures): LooksSide & { stop(): void } {
  const all = new Set<One>();
  const draw = (x: One, v: Value | undefined) => {
    const { canvas: e, size: s } = x, c = x.c ??= e.getContext('2d')!;
    // A new size empties it, so only together with a new picture.
    const fresh = () => { if (e.width !== s.width || e.height !== s.height) { e.width = s.width; e.height = s.height; } else c.clearRect(0, 0, e.width, e.height); };
    if (isRef(v)) {
      const l = running.studio.lookAt(v, s.width);
      if (!l.image || !l.width) return;
      fresh();
      const k = Math.min(e.width / l.width, e.height / l.height), w = l.width * k, h = l.height * k;
      c.drawImage(l.image, l.x, l.y, l.w, l.h, (e.width - w) / 2, (e.height - h) / 2, w, h);
      return;
    }
    const { layers } = flatten(v ?? null);
    // What stands alone and is not ready yet leaves the last picture: an empty flash says nothing.
    const p = layers.length === 1 ? layers[0]!.picture : null;
    if (p?.kind === 'scene') { const l = running.studio.look(p.run, p.node, s.width, true); if (!l.image) return; if (l.n !== x.n) { x.n = l.n; x.count++; } }
    fresh(); pictures.draw(c, layers, false, true);
  };
  /** The picture under a finger, and how to say a place on it in units. A Preview only hands its picture on: whose it is stands in the value. With others over it, or in another place, nobody knows what is under the finger. */
  const whose = (of: LookOf) => {
    const { layers } = flatten(own(own(running.out.values, `${of.run}/${of.node}`), of.pin) ?? null), one = layers.length === 1 ? layers[0]! : null, p = one?.picture;
    if (p?.kind !== 'scene' || one!.transform) return null;
    const l = running.studio.look(p.run, p.node), width = p.width ?? l.width, height = p.height ?? l.height;
    return width > 0 && height > 0 ? { run: p.run, node: p.node, at: ({ x, y }: { x: number; y: number }) => ({ x: ((x - 0.5) * 1000 * width) / height, y: (y - 0.5) * 1000 }) } : null;
  };
  let second = performance.now();
  const rates = new Map<string, number>();
  const stop = running.subscribe(() => {
    const t = performance.now();
    if (t - second >= 1000) { rates.clear(); for (const x of all) { const k = `${x.of.run}/${x.of.node}`; rates.set(k, Math.max(rates.get(k) ?? 0, (x.count * 1000) / (t - second))); x.count = 0; } second = t; }
    for (const x of all) {
      // A little early, or 60 in a second would become 30 when the clocks do not meet.
      if (x.size.fps <= 0 || t < x.next - 4) continue;
      x.next = Math.max(t, x.next + 1000 / x.size.fps);
      draw(x, own(own(running.out.values, `${x.of.run}/${x.of.node}`), x.of.pin));
    }
  });
  return {
    look(of, canvas, size) { const x: One = { n: -1, count: 0, of, canvas, size, next: 0, c: null }; all.add(x); return { size(s) { x.size = s; x.next = 0; }, close() { all.delete(x); } }; },
    tap(of, at) { const p = whose(of); if (p) running.studio.tap(p.run, p.node, p.at(at)); },
    hold(of, at, finger) {
      // It keeps the picture that it came down on, also when another one comes meanwhile.
      const p = whose(of), h = p && running.studio.hold(p.run, p.node, p.at(at), finger);
      return h ? { move: to => h.move(p!.at(to)), up: to => h.up(to && p!.at(to)) } : null;
    },
    view: (key, v) => running.studio.view(key, v),
    // How long the graphics page needs is known for all of them together.
    stats: key => { const m = running.studio.measure, fps = rates.get(key), drawn = running.sizes[key] ?? m?.sizes?.[key]; return m && fps !== undefined ? { fps, ms: m.gpu ?? m.image, copies: m.copies, triangles: m.triangles, calls: m.calls, ...(drawn !== undefined && { drawn }), ...(running.bytes && { bytes: running.bytes }) } : null; },
    stop() { stop(); all.clear(); },
  };
}
