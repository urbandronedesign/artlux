// The frame of ForEach and Repeat on the canvas: its head with the run one looks at, its two edges, and the corner. What stands inside is a level of its own (pane.tsx).
import { memo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { COUNT, INDEX, REGION_LEAST, REGION_MOST } from '@artlux/ix-contracts';
import type { Id, Part } from '@artlux/ix-contracts';
import { gesture, useApi, useStore } from './api.ts';
import { Num } from './fields.tsx';
import { clamp, ROW, snap } from './geometry.ts';
import type { NodeBox, Row } from './geometry.ts';
import { FamilyMark } from './icons.tsx';
import { useLive, write } from './live.ts';
import { own, partOf, pinName, shapeOf } from './model.ts';
import type { Sign } from './model.ts';
import { seenAt, nextMark, runsAt, wayOf } from './region.ts';
import { SignMark } from './sign.tsx';

const dotOf = (row: Row, i: number) => <span className={`s ${row.side === 'new' ? 'new' : shapeOf(row.pin.kind)} ${row.pin.many ? 'many' : ''} ${row.wired ? 'on' : ''}`} data-s={i} />;
export const foldOf = (path: string, id: Id) => `${path} ${id}`;
export function useFold(path: string, id: Id): (open: boolean) => void { const api = useApi(); return open => api.view.set({ folds: { ...Object.fromEntries(Object.entries(api.view.get().folds ?? {}).slice(-500)), [foldOf(path, id)]: open } }); }

/** `‹ 12 of 20 ›`. The first run is 1 here, and its Index is 0. */
export const Runs = memo(function Runs({ way, rounds }: { way: Id[]; rounds: boolean }) {
  const api = useApi(), text = useRef<HTMLButtonElement>(null), root = useRef<HTMLSpanElement>(null), [writes, setWrites] = useState(false), k = wayOf(way), what = rounds ? 'round' : 'run';
  useLive(f => {
    const ids = runsAt(f, way, api.looked), i = ids?.length ? seenAt(ids, api.looked.get(k)) : -1;
    // One that is looked at stays with its item, also when the order changes.
    if (ids && i >= 0 && api.looked.has(k)) api.looked.set(k, { id: ids[i]!, at: i });
    write(text.current, !ids ? '–' : !ids.length ? `0 ${what}s` : `${i + 1} of ${ids.length}`);
    root.current?.closest('.n')?.classList.toggle('none', !ids?.length);
  });
  const go = (at: (now: number, many: number) => number) => { const ids = runsAt(api.painter.now, way, api.looked); if (!ids?.length) return; const i = clamp(at(seenAt(ids, api.looked.get(k)), ids.length), 0, ids.length - 1); api.looked.set(k, { id: ids[i]!, at: i }); api.painter.all(); };
  const done = (v: string) => { setWrites(false); const n = Math.round(Number(v)); if (v.trim() && Number.isFinite(n)) go(() => n - 1); };
  return <span ref={root} className="runs" title={`Which ${what} one looks at here. Nothing on the screens changes`}><button className="x" aria-label={`The ${what} before`} onClick={() => go((i, n) => (i + n - 1) % n)}>‹</button>
    {writes ? <input autoFocus aria-label={`Which ${what}`} onFocus={e => e.currentTarget.select()} defaultValue={text.current?.textContent?.split(' ')[0] ?? ''} onBlur={e => done(e.currentTarget.value)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') done(e.currentTarget.value); if (e.key === 'Escape') setWrites(false); }} /> : <button ref={text} className="of" onClick={() => setWrites(true)} />}
    <button className="x" aria-label={`The next ${what}`} onClick={() => go((i, n) => (i + 1) % n)}>›</button></span>;
});

interface Props { box: NodeBox; path: string; trail: Id[]; sign: Sign | undefined; proposed: boolean; children: ReactNode }
export const FrameView = memo(function FrameView({ box, path, trail, sign, proposed, children }: Props) {
  const api = useApi(), { node, id } = box, frame = box.frame!, root = useRef<HTMLDivElement>(null), fold = useFold(path, id), rounds = frame.kind === 'repeat';
  const sel = useStore(api.now, n => n.sel?.is === 'nodes' && n.sel.path === path && n.sel.ids.includes(id));
  const cell = (row: Row, i: number) => {
    const { pin, side } = row, into = side === 'in', set = into ? own(node.in, pin.name) : undefined, count = rounds && into && pin.name === COUNT;
    // The names of the author stand once, on the inner side. Only what the inner side has not is said here.
    const says = pin.name === 'Key' || count || (!into && pin.name.endsWith(` ${INDEX}`) && partOf(api.project, node.use)?.outputs.every(o => o.name !== pin.name));
    return <div key={`${side} ${pin.name}`} className={`r ${into ? 'i' : 'o'}`} style={{ top: row.y - ROW / 2 - 1 }} data-side={side} data-node={id} data-pin={pin.name} data-i={i} title={pin.about}>{into && dotOf(row, i)}{says && <span className="k">{pinName(pin.name)}</span>}
      {count && !row.wired && <Num label={COUNT} min={0} {...(pin.max !== undefined && { max: pin.max })} value={set && 'value' in set && typeof set.value === 'number' ? set.value : (pin.value as number)} onChange={(v, m) => api.send([{ do: 'setInput', graph: path, id, name: COUNT, input: { value: Math.round(v) } }], m)} />}{!into && dotOf(row, i)}</div>;
  };
  const corner = (e: React.PointerEvent) => {
    if (e.button || api.readOnly) return;
    e.stopPropagation();
    const by = root.current!.getBoundingClientRect().width / box.w, { w, h } = frame.room; let held = false;
    gesture(e, { move: (_, dx, dy) => { if (!held) { held = true; api.hold(); } api.send([{ do: 'setRegion', id: frame.part, change: { size: [clamp(snap(w + dx / by), REGION_LEAST[0], REGION_MOST), clamp(snap(h + dy / by), REGION_LEAST[1], REGION_MOST)] } }]); }, up: () => { if (held) api.release(true); }, cancel: () => { if (held) api.release(false); } });
  };
  return <div ref={root} className={`n fr ${sel ? 'sel' : ''} ${proposed ? 'proposed' : ''} ${sign?.level ?? ''}`} data-n={id} style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>
    <div className="h" title={`${box.title} · ${box.kind}`}><FamilyMark of={box.family} /><span className="nm">{box.title}</span>{box.title !== box.kind && <small className="kd">{box.kind}</small>}<span className="sp" /><SignMark sign={sign} /><Runs way={trail} rounds={rounds} />
      <button className="x fold" aria-expanded title="Make it small" onClick={() => fold(false)}>▾</button><button className="x" title="Open the inside alone (or double-click)" onClick={() => api.go({ at: 'graph', trail })}>⤢</button></div>
    {children}
    {box.rows.map(cell)}
    <i className="corner" title="The size of the frame" onPointerDown={corner} /></div>;
});

/** The inner side of an edge: the names, and what each pin does for the runs. */
export const EdgeView = memo(function EdgeView({ box, path, part }: { box: NodeBox; path: string; part: Part }) {
  const api = useApi(), into = box.edge === 'in', rounds = part.region!.kind === 'repeat';
  return <div className={`fr-edge ${box.edge}`} data-edge={box.edge} data-node={box.id} style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>{box.rows.map((row, i) => {
    const { pin, side } = row, data = { 'data-side': side, 'data-node': box.id, 'data-pin': pin.name, 'data-i': i }, style = { top: row.y - ROW / 2 }, cls = `r ${into ? 'o' : 'i'}`;
    if (side === 'new') return <div key="new" className={`${cls} new`} style={style} {...data} title={into ? 'Drop a wire here: a new input of the frame' : 'Drop a wire here: a new output of the frame'}>{dotOf(row, i)}</div>;
    const next = into ? nextMark(part, pin.name) : null, mark = (into ? part.inputs : part.outputs).find(p => p.name === pin.name)?.edge;
    return <div key={pin.name} className={cls} style={style} {...data}>{!into && dotOf(row, i)}{next && <button className={`mark ${mark ?? 'whole'}`} title={next.title} aria-label={next.title} onClick={() => api.send([next.edit])} />}{!into && mark === 'carry' && <i className="mark carry" title="Given to the next round. After the last one it goes out" />}{!(into && rounds && pin.name === COUNT) && <span className="k" title={pin.about ? `${pinName(pin.name)}\n${pin.about}` : pinName(pin.name)}>{pinName(pin.name)}</span>}{into && dotOf(row, i)}</div>;
  })}</div>;
});
