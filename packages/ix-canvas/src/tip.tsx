// Pointing at a wire: its value now and its last five seconds. Only what is pointed at is measured (parts.md).
import { useContext, useEffect, useRef } from 'react';
import type { Id } from '@artlux/ix-contracts';
import { useApi, useStore } from './api.ts';
import { useLive, write } from './live.ts';
import { useRun } from './machine.tsx';
import { graphAt, nodeName, own, pinName } from './model.ts';
import { LooksContext, LookView } from './look.tsx';
import { DRAWN_ALONE, ratioNow } from './looks.ts';
import { ago, writeValue } from './node.tsx';
import { outputNow } from './values.ts';
import { pinsOfNode } from '@artlux/ix-project';

const W = 180, H = 40, KEEP = 5000;
/** Draws the last seconds of a number. Between two limits when it has them, else between what was seen. */
export function trace(c: HTMLCanvasElement, points: readonly [number, number][], now: number, min?: number, max?: number): void {
  const d = Math.min(2, window.devicePixelRatio || 1), w = c.clientWidth || W, h = c.clientHeight || H;
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
  const x = c.getContext('2d')!, vs = points.map(p => p[1]), lo = min ?? Math.min(...vs), hi = max ?? Math.max(...vs);
  x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h);
  x.strokeStyle = getComputedStyle(c).color; x.lineWidth = 1.5; x.beginPath();
  for (const [t, v] of points) x.lineTo(w - ((now - t) / KEEP) * w, hi - lo < 1e-9 ? h / 2 : h - 2 - ((v - lo) / (hi - lo)) * (h - 4));
  x.stroke();
}
export const record = (points: [number, number][], t: number, v: unknown): void => {
  if (points.length && t < points.at(-1)![0]) points.length = 0;
  if (typeof v === 'number' && t !== points.at(-1)?.[0]) points.push([t, v]);
  while (points.length && t - points[0]![0] > KEEP) points.shift();
};

export function WireTip({ trailOf }: { trailOf: (path: string) => Id[] }) {
  const api = useApi(), wire = useStore(api.now, n => n.wire);
  return wire && graphAt(api.project, wire.path) ? <Tip key={`${wire.path} ${wire.id}`} path={wire.path} id={wire.id} trail={wire.trail ?? trailOf(wire.path)} /> : null;
}
function Tip({ path, id, trail }: { path: string; id: string; trail: Id[] }) {
  const api = useApi(), box = useRef<HTMLDivElement>(null), text = useRef<HTMLElement>(null), pic = useRef<HTMLCanvasElement>(null), points = useRef<[number, number][]>([]), run = useRun(trail);
  const [node, pin] = (JSON.parse(id) as [[Id, string], unknown])[0], n = own(graphAt(api.project, path)?.nodes, node), kind = pinsOfNode(api.project, path, node, api.pins)?.out.find(p => p.name === pin)?.kind;
  const looks = useContext(LooksContext), alone = !!looks && kind !== undefined && DRAWN_ALONE.has(kind), frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const place = (e: PointerEvent) => { const b = box.current; if (b) { b.style.left = `${Math.min(e.clientX + 16, innerWidth - b.offsetWidth - 8)}px`; b.style.top = `${Math.min(e.clientY + 16, innerHeight - b.offsetHeight - 8)}px`; b.style.visibility = 'visible'; } };
    addEventListener('pointermove', place);
    return () => removeEventListener('pointermove', place);
  }, []);
  useLive(f => {
    const r = run(), t = f?.visit.now ?? 0;
    if (kind === 'event') { const at = api.painter.fired.get(`${r}/${node}.${pin}`); write(text.current, at === undefined ? 'an event' : ago(t - at) || 'more than a minute ago'); return; }
    const v = outputNow(f, r, node, pin);
    if (frame.current) { frame.current.style.display = r === undefined || v === null || v === undefined ? 'none' : ''; frame.current.style.aspectRatio = String(Math.min(3, Math.max(0.75, ratioNow(v) ?? (kind === 'picture' ? 16 / 9 : 1.4)))); }
    if (text.current) { if (r === undefined) write(text.current, 'not playing'); else writeValue(text.current, v); }
    record(points.current, t, v);
    if (pic.current) { pic.current.style.display = points.current.length > 1 ? '' : 'none'; if (points.current.length > 1) trace(pic.current, points.current, t); }
  }, 'fast');
  return <div ref={box} className="tip" style={{ visibility: 'hidden' }}><b ref={text} /><span>{n ? nodeName(api.project, n, node) : '?'} · {pinName(pin)}</span><canvas ref={pic} width={W} height={H} />{alone && <div ref={frame} className="look"><LookView trail={trail} node={node} pin={pin} most={30} /></div>}</div>;
}
