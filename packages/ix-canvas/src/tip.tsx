// Pointing at a wire: its value now and its last five seconds. Only what is pointed at is measured (parts.md).
import { useContext, useEffect, useRef } from 'react';
import type { Id } from '@artlux/ix-contracts';
import { useApi, useStore } from './api.ts';
import { wiresOf } from './cable.ts';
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
  if (!wire || !graphAt(api.project, wire.path)) return null;
  const T = wiresOf(wire.id).length > 1 ? CableTip : Tip;
  return <T key={`${wire.path} ${wire.id}`} path={wire.path} id={wire.id} trail={wire.trail ?? trailOf(wire.path)} />;
}
/** It stays beside the pointer, and inside the window. */
const place = (box: { current: HTMLDivElement | null }) => {
  const f = (e: PointerEvent) => { const b = box.current; if (b) { b.style.left = `${Math.min(e.clientX + 16, innerWidth - b.offsetWidth - 8)}px`; b.style.top = `${Math.min(e.clientY + 16, innerHeight - b.offsetHeight - 8)}px`; b.style.visibility = 'visible'; } };
  addEventListener('pointermove', f);
  return () => removeEventListener('pointermove', f);
};
/** So many lines can be read in passing. The inspector has them all. */
const LINES = 14;
/** What is in a cable, by name, with the values it carries now. */
function CableTip({ path, id, trail }: { path: string; id: string; trail: Id[] }) {
  const api = useApi(), box = useRef<HTMLDivElement>(null), run = useRun(trail), all = wiresOf(id), nodes = graphAt(api.project, path)?.nodes, outs = pinsOfNode(api.project, path, all[0]!.from[0], api.pins)?.out ?? [], who = (id: Id) => { const n = own(nodes, id); return n ? nodeName(api.project, n, id) : '?'; };
  const group = outs.find(p => p.name === all[0]!.from[1])?.group ?? pinsOfNode(api.project, path, all[0]!.to[0], api.pins)?.in.find(p => p.name === all[0]!.to[1])?.group;
  useEffect(() => place(box), []);
  useLive(f => {
    const r = run(), now = f?.visit.now ?? 0;
    box.current?.querySelectorAll<HTMLElement>('b[data-v]').forEach(e => {
      const { from } = all[Number(e.dataset.v)]!, t = api.painter.fired.get(`${r}/${from.join('.')}`);
      if (outs.find(p => p.name === from[1])?.kind === 'event') write(e, t === undefined ? 'an event' : ago(now - t) || 'an event'); else if (r === undefined) write(e, '–'); else writeValue(e, outputNow(f, r, ...from));
    });
  }, 'fast');
  return <div ref={box} className="tip cable" style={{ visibility: 'hidden' }}><span>{who(all[0]!.from[0])} → {who(all[0]!.to[0])}{group && ` · ${group}`}</span><dl>{all.slice(0, LINES).map((w, i) => <div key={i}><dt>{pinName(w.from[1])}</dt><dd><b data-v={i} /></dd></div>)}</dl>{all.length > LINES && <span>+ {all.length - LINES} more</span>}</div>;
}
function Tip({ path, id, trail }: { path: string; id: string; trail: Id[] }) {
  const api = useApi(), box = useRef<HTMLDivElement>(null), text = useRef<HTMLElement>(null), pic = useRef<HTMLCanvasElement>(null), points = useRef<[number, number][]>([]), run = useRun(trail);
  const [node, pin] = (JSON.parse(id) as [[Id, string], unknown])[0], n = own(graphAt(api.project, path)?.nodes, node), kind = pinsOfNode(api.project, path, node, api.pins)?.out.find(p => p.name === pin)?.kind;
  const looks = useContext(LooksContext), alone = !!looks && kind !== undefined && DRAWN_ALONE.has(kind), frame = useRef<HTMLDivElement>(null);
  useEffect(() => place(box), []);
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
