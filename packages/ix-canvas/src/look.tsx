// One live picture: on a node, in a window, at a wire, in Details. The app draws it (`LooksSide`); here is only who looks, how large, and how often. Nothing of it passes React.
import { createContext, useContext, useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { Id, Value } from '@artlux/ix-contracts';
import { useApi } from './api.ts';
import { useLive, write } from './live.ts';
import type { Look, LooksSide, LookSize } from './looks.ts';
import { useRun } from './machine.tsx';
import { outputNow } from './values.ts';

export const LooksContext = createContext<LooksSide | undefined>(undefined);

// All of them are asked together a few times in a second: is it on the page, and how large is it there?
const all = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
function watch(f: () => void): () => void {
  all.add(f); timer ??= setInterval(() => { for (const g of [...all]) g(); }, 150); f();
  return () => { all.delete(f); if (!all.size) { clearInterval(timer); timer = undefined; } };
}
/** Steps, so that a zoom does not ask for another size in each image. */
const STEP = 32, SMALL = 40;
export function seen(e: HTMLElement, most: number): LookSize {
  const r = e.getBoundingClientRect(), in_ = (a: { left: number; top: number; right: number; bottom: number }) => r.right > a.left && r.left < a.right && r.bottom > a.top && r.top < a.bottom, room = e.closest('.cv, .viewers, .insp')?.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
  const there = r.width >= SMALL && !document.hidden && !e.closest('[inert]') && in_({ left: 0, top: 0, right: innerWidth, bottom: innerHeight }) && (!room || in_(room)), width = Math.max(STEP, Math.ceil((r.width * d) / STEP) * STEP);
  return { width, height: Math.max(1, Math.round((width * r.height) / Math.max(1, r.width))), fps: there ? Math.min(most, r.width < 130 ? 12 : r.width < 260 ? 20 : 60) : 0 };
}
export interface LiveLook { trail: Id[]; node: Id; pin: string; /** Images in a second, at most. */ most?: number; canvas?: RefObject<HTMLCanvasElement | null>; /** The value now, and the run: whoever holds this picture says more about it. Not in every image. */ onNow?: (v: Value | undefined, run: number | undefined) => void }
/** Fills its place; whoever holds it gives that its shape. */
export function LookView({ trail, node, pin, most = 20, canvas, onNow }: LiveLook) {
  const api = useApi(), side = useContext(LooksContext), mine = useRef<HTMLCanvasElement>(null), box = canvas ?? mine, words = useRef<HTMLElement>(null), run = useRun(trail), held = useRef<{ key: string; look: Look; size: string } | null>(null);
  const end = () => { held.current?.look.close(); held.current = null; };
  const ask = () => { const e = box.current, h = held.current; if (!e || !h) return; const s = seen(e, most), k = `${s.width} ${s.height} ${s.fps}`; if (k !== h.size) { h.size = k; h.look.size(s); } };
  useLive(f => {
    const r = run(), v = outputNow(f, r, node, pin), key = r === undefined ? null : `${r}/${node} ${pin}`, e = box.current, there = v !== undefined && v !== null;
    if (held.current && held.current.key !== key) end();
    if (side && e && r !== undefined && there && !held.current) { const s = seen(e, most); held.current = { key: key!, look: side.look({ run: r, node, pin }, e, s), size: `${s.width} ${s.height} ${s.fps}` }; }
    if (!there) end();
    e?.classList.toggle('still', r === undefined || !there);
    write(words.current, !side ? 'No picture here' : r === undefined ? 'Not playing' : there ? '' : 'Nothing yet');
    onNow?.(v, r);
  });
  useEffect(() => { const stop = watch(ask); return () => { stop(); end(); }; }, [side, node, pin, most]);
  return <><canvas ref={box} className="look-c" /><em ref={words} className="look-w" /></>;
}
