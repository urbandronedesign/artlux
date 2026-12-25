// A strip that reads a picture: the line it reads along, drawn on the picture itself, and what its lights then show.
import { memo, useContext, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Edit, Id, Layer, Point, Project } from '@artlux/ix-contracts';
import { gesture, stepOf, useApi } from './api.ts';
import { Num } from './fields.tsx';
import { useLive } from './live.ts';
import { own } from './model.ts';
import { OutputsContext, paintLayers, placeOf, urlOf } from './picture.ts';
import { bandOf, lineOf, LINES, moveEnd, moveLine, readerOf } from './room.ts';
import type { OutputsSide, ReadLine } from './room.ts';

const WIDE = 16 / 9, ratios = new Map<string, number>();
/** The proportions of a file, once its picture is there. The engine reads along the line in these too. */
function wideOf(side: OutputsSide | undefined, l: Layer): number {
  const file = 'file' in l.picture ? l.picture.file : '', url = file && urlOf(side, l);
  if (!url) return WIDE;
  if (!ratios.has(file)) { ratios.set(file, WIDE); const i = new Image(); i.onload = () => { if (i.naturalHeight) ratios.set(file, i.naturalWidth / i.naturalHeight); }; i.src = url; }
  return ratios.get(file)!;
}

/** Over the row of lights: each layer, cut along the line and laid flat. Where nothing covers it, the colour of the strip is seen. A preview: a lamp averages its part, and has a light of its own. */
export const Cut = memo(function Cut({ id }: { id: Id }) {
  const side = useContext(OutputsContext), box = useRef<HTMLDivElement>(null);
  useLive(f => {
    const e = box.current, s = f?.room?.sampled && own(f.room.sampled, id);
    if (!e) return;
    paintLayers(e, s?.layers ?? [], side, true);
    s?.layers.forEach((l, i) => {
      const d = e.children[i] as HTMLElement;
      if (l.picture.kind === 'fill') { d.style.width = d.style.height = d.style.transform = ''; return; }
      const wide = wideOf(side, l), b = bandOf(s, wide), long = Math.max(b.length, 1e-3) * 100;
      Object.assign(d.style, { width: `${wide * 100}px`, height: '100px', transform: `translate(0, ${e.clientHeight / 2}px) scale(${e.clientWidth / long}, ${e.clientHeight / (b.half * 200)}) rotate(${-b.angle}rad) translate(${-b.from.x * wide * 100}px, ${-b.from.y * 100}px) ${placeOf(l, wide * 100, 100)}` });
    });
  }, 'fast');
  return <div ref={box} className="layers cut" />;
});

const lineEdits = (node: Id, l: Partial<ReadLine>): Edit[] => ([['From', l.from], ['To', l.to], ['Width', l.width]] as const).flatMap(([name, value]) => (value === undefined ? [] : [{ do: 'setSetting', graph: 'root', id: node, name, value } as Edit]));
/** The picture with the line on it. The ends are taken with the hand, and so is the line between them. */
export const Reads = memo(function Reads({ project, id }: { project: Project; id: Id }) {
  const api = useApi(), side = useContext(OutputsContext), node = readerOf(project, id), pic = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), [wide, setWide] = useState(WIDE);
  useLive(f => {
    const layers = (f?.room?.sampled && own(f.room.sampled, id))?.layers ?? [], top = layers.findLast(l => l.opacity > 0 && l.picture.kind !== 'fill'), now = top ? wideOf(side, top) : WIDE;
    if (!pic.current) return;
    paintLayers(pic.current, layers, side, true);
    if (now !== wide) setWide(now);
  }, 'fast');
  const live = useMemo(() => side?.reads?.(id, w => setWide(w > 0 && Number.isFinite(w) ? w : WIDE)), [side?.reads, id]);
  if (!node) return null;
  const line = lineOf(node.set), band = bandOf(line, wide).corners.map(p => `${p.x * wide * 100},${p.y * 100}`).join(' ');
  const put = (l: Partial<ReadLine>, merge?: string) => api.send(lineEdits(node.id, l), merge);
  const grab = (what: 'from' | 'to' | 'both') => (e: React.PointerEvent) => {
    if (e.button || api.readOnly) return;
    e.stopPropagation();
    const r = box.current!.getBoundingClientRect(), next = (dx: number, dy: number, free: boolean) => { const by = { x: dx / r.width, y: dy / r.height }; return what === 'both' ? moveLine(line, by) : { [what]: moveEnd(line[what], by, free) }; };
    let last: Partial<ReadLine> | null = null;
    gesture(e, {
      move: (ev, dx, dy) => { if (!last) api.hold(); put(last = next(dx, dy, ev.altKey)); },
      up: () => { if (last) api.release(true); }, cancel: () => { if (last) api.release(false); },
    });
  };
  const keys = (what: 'from' | 'to') => (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], n = e.shiftKey ? 0.1 : 0.01;
    if (!by || api.readOnly) return;
    e.preventDefault(); e.stopPropagation(); put({ [what]: moveEnd(line[what], { x: by[0]! * n, y: by[1]! * n }, true) }, stepOf(`line ${id} ${what}`));
  };
  const end = (what: 'from' | 'to', name: string) => <i className={`end ${what}`} role="button" tabIndex={0} aria-label={name} title={`${name}: drag it. Alt: anywhere`} style={{ left: `${line[what].x * 100}%`, top: `${line[what].y * 100}%` }} onPointerDown={grab(what)} onKeyDown={keys(what)} />;
  return <div className="reads" ref={box} style={{ aspectRatio: wide, '--w': wide } as CSSProperties}><div className="scr">{live ? <div className="live-in">{live}</div> : <div ref={pic} className="layers" />}
    <svg viewBox={`0 0 ${wide * 100} 100`} preserveAspectRatio="none" aria-hidden><polygon points={band} /><line x1={line.from.x * wide * 100} y1={line.from.y * 100} x2={line.to.x * wide * 100} y2={line.to.y * 100} /><polygon className="take" points={band} onPointerDown={grab('both')} /></svg></div>
    {end('to', 'Last light')}{end('from', 'First light')}</div>;
});

/** The same with the usual lines and the width of the band: in the inspector. */
export function ReadsPanel({ project, id }: { project: Project; id: Id }) {
  const api = useApi(), node = readerOf(project, id);
  if (!node) return null;
  const line = lineOf(node.set), same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
  return <><h4>Reads the picture</h4><Reads project={project} id={id} />
    {!api.readOnly && <div className="lines">{LINES.map(l => <button key={l.name} aria-label={l.name} title={l.name} aria-pressed={(same(line.from, l.from) && same(line.to, l.to)) || (same(line.from, l.to) && same(line.to, l.from))} onClick={() => api.send(lineEdits(node.id, { from: l.from, to: l.to }))}><svg viewBox="0 0 26 18" aria-hidden><path d="M1.5 1.5h23v15h-23z" /><path className="in" d={`M${2.5 + l.from.x * 21} ${2.5 + l.from.y * 13}L${2.5 + l.to.x * 21} ${2.5 + l.to.y * 13}`} /></svg></button>)}
      <button aria-label="Turn round" title="Turn round: the first light becomes the last one" onClick={() => api.send(lineEdits(node.id, { from: line.to, to: line.from }))}><svg viewBox="0 0 26 18" aria-hidden><path d="M5 6h15l-3-3M21 12H6l3 3" /></svg></button></div>}
    <div className="row"><span className="k" title="How broad a band each light averages, as a part of the height">Width</span><Num label="Width" value={line.width} min={0} max={1} onChange={(width, g) => api.send(lineEdits(node.id, { width }), g)} /></div></>;
}
