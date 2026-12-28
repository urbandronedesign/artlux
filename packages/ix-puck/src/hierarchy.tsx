// The tree of one page: what stands on it, in its order, and what stands in what. The order is that of the patch.
import { useRef, useState } from 'react';
import type { Edit, Id, Part } from '@artlux/ix-contracts';
import { pathOf, regroup } from './design.ts';
import { Sign } from './disc.tsx';
import type { Thing } from './element.ts';
import { Art, artOf } from './widgets/signs.tsx';
import { Words } from './words.tsx';

export interface HierarchyProps { part: Part; page: string; things: readonly Thing[]; chosen: readonly Id[]; locked: readonly Id[]; /** Locked, or in something that is. */ still: readonly Id[]; readOnly: boolean; send: (edits: Edit[]) => boolean; select: (ids: Id[]) => void; lock: (id: Id) => void }
const START_PX = 4;
/** `at`: the row where the line is drawn. */
type Drop = { into: Id | null; before: Id | null; at: Id; how: 'above' | 'below' | 'in' };

export function Hierarchy({ part, page, things, chosen, locked, still, readOnly, send, select, lock }: HierarchyProps) {
  const [drop, setDrop] = useState<Drop | null>(null), [writes, setWrites] = useState<Id | null>(null), list = useRef<HTMLDivElement>(null);
  const rows: { t: Thing; deep: number }[] = [];
  const walk = (of: Id | undefined, deep: number) => { for (const t of things) if (t.in === of) { rows.push({ t, deep }); if (t.group) walk(t.node, deep + 1); } };
  walk(undefined, 0);
  const rename = (id: Id, name: string | null) => { setWrites(null); list.current?.querySelector<HTMLElement>(`[data-row="${id}"]`)?.focus(); if (name?.trim() && name.trim() !== part.graph.nodes[id]?.name) send([{ do: 'renameNode', graph: pathOf(part.id), id, name: name.trim() }]); };
  /** The logic decides whether it is shown: the eye must not cut that. */
  const wired = (id: Id) => { const s = part.graph.nodes[id]?.in?.Show; return part.graph.wires.some(w => w.to[0] === id && w.to[1] === 'Show') || (!!s && !('value' in s)); };
  const eye = (id: Id) => { const s = part.graph.nodes[id]?.in?.Show, off = !!s && 'value' in s && s.value === false; send([{ do: 'setInput', graph: pathOf(part.id), id, name: 'Show', input: { value: off } }]); };
  /** The upper part of a row = above it, the lower part = below; the middle of a group = into it. */
  const find = (y: number, ids: readonly Id[]): Drop | null => {
    const all = [...list.current!.querySelectorAll<HTMLElement>('[data-row]')], e = all.find(r => y < r.getBoundingClientRect().bottom) ?? all.at(-1), t = rows.find(r => r.t.node === e?.dataset.row)?.t;
    if (!e || !t || ids.includes(t.node)) return null;
    const r = e.getBoundingClientRect(), u = (y - r.top) / r.height, siblings = (of: Id | undefined) => things.filter(x => x.in === of).map(x => x.node), same = siblings(t.in), next = same.slice(same.indexOf(t.node) + 1).find(id => !ids.includes(id)) ?? null, full = siblings(t.node);
    if (t.group && u > 0.28 && (u < 0.75 || full.length)) return { into: t.node, before: u < 0.75 ? null : full.find(id => !ids.includes(id)) ?? null, at: t.node, how: 'in' };
    return { into: t.in ?? null, before: u < 0.5 ? t.node : next, at: t.node, how: u < 0.5 ? 'above' : 'below' };
  };
  const take = (t: Thing) => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as Element).closest('button, input')) return;
    const more = e.shiftKey || e.ctrlKey || e.metaKey, was = chosen.includes(t.node), ids = more ? (was ? chosen.filter(i => i !== t.node) : [...chosen, t.node]) : was ? [...chosen] : [t.node], x0 = e.clientX, y0 = e.clientY, w = e.currentTarget.ownerDocument.defaultView!;
    if (more || !was) select(ids);
    // Taken by a locked one, nothing moves; of several, the locked ones stay.
    const free = ids.filter(id => !still.includes(id));
    if (more || readOnly || still.includes(t.node)) { if (!more && was && chosen.length > 1) select([t.node]); return; }
    let began = false, now: Drop | null = null;
    // The button is up already, or another window is in front: it was let go where nobody saw it, and the next click would move them.
    const move = (ev: PointerEvent) => { if (ev.pointerId === e.pointerId && !ev.buttons) return end(false); if (ev.pointerId !== e.pointerId || (!began && Math.hypot(ev.clientX - x0, ev.clientY - y0) < START_PX)) return; began = true; now = find(ev.clientY, free); setDrop(now); };
    const end = (keep: boolean) => { w.removeEventListener('pointermove', move); w.removeEventListener('pointerup', up); w.removeEventListener('pointercancel', no); w.removeEventListener('blur', no); w.removeEventListener('keydown', esc, true); setDrop(null); if (!keep) return; if (began && now) send(regroup(part, things, free, now.into, now.before)); else if (!began && was && chosen.length > 1) select([t.node]); };
    const up = (ev: PointerEvent) => { if (ev.pointerId === e.pointerId) end(true); }, no = () => end(false), esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.stopPropagation(); end(false); } };
    w.addEventListener('pointermove', move); w.addEventListener('pointerup', up); w.addEventListener('pointercancel', no); w.addEventListener('blur', no); w.addEventListener('keydown', esc, true);
  };
  /** Up and down go through the rows, left to the group, right into it, as in every tree. The row that has the keyboard is the one that is chosen. */
  const at = rows.findIndex(r => r.t.node === chosen.at(-1)), key = (e: React.KeyboardEvent) => {
    if ((e.target as Element).tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
    const own = (e.target as Element).tagName === 'BUTTON', id = (e.target as Element).closest<HTMLElement>('[data-row]')?.dataset.row, i = rows.findIndex(r => r.t.node === id), row = rows[i];
    if (!row) return;
    const to = e.key === 'ArrowDown' ? rows[i + 1] : e.key === 'ArrowUp' ? rows[i - 1] : e.key === 'Home' ? rows[0] : e.key === 'End' ? rows.at(-1) : e.key === 'ArrowLeft' ? rows.find(r => r.t.node === row.t.in) : e.key === 'ArrowRight' ? rows.find(r => r.t.in === row.t.node) : undefined;
    if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') { if (to) { select(e.shiftKey ? [...chosen.filter(c => c !== to.t.node), to.t.node] : [to.t.node]); list.current!.querySelector<HTMLElement>(`[data-row="${to.t.node}"]`)?.focus(); } }
    else if (!own && (e.key === 'Enter' || e.key === 'F2')) { if (!readOnly && !still.includes(row.t.node)) setWrites(row.t.node); }
    else if (!own && e.key === ' ') select([row.t.node]);
    else return;
    // On the page the same arrows would push the thing.
    e.preventDefault(); e.stopPropagation();
  };
  return <div ref={list} onKeyDown={key} className="tree scrolls" role="tree" aria-label={`On the page ${page}`}>
    {rows.map(({ t, deep }, i) => { const id = t.node, shut = locked.includes(id), name = part.graph.nodes[id]?.name || t.text; return <div key={id} data-row={id} role="treeitem" tabIndex={i === Math.max(0, at) ? 0 : -1} aria-level={deep + 1} aria-selected={chosen.includes(id)} className={`row ${chosen.includes(id) ? 'on' : ''} ${t.hidden ? 'pale' : ''} ${drop?.at === id ? drop.how : ''}`} style={{ paddingLeft: 8 + deep * 14 }} onPointerDown={take(t)} onDoubleClick={e => { if (!readOnly && !still.includes(id) && !(e.target as Element).closest('button')) setWrites(id); }}>
      <Art of={artOf(t.use, part.graph.nodes[id]?.set)} />{writes === id ? <Words text={name} label="Name" done={n => rename(id, n)} /> : <span className="nm">{name}</span>}
      {!readOnly && writes !== id && <><button className={`tiny ${shut ? 'on' : ''}`} aria-label={`Lock ${name}`} aria-pressed={shut} title={shut ? 'Unlock' : 'Lock: it cannot be moved by accident'} onClick={() => lock(id)}><Sign of={shut ? 'lock' : 'open'} /></button>
        <button className={`tiny ${t.hidden ? 'on' : ''}`} aria-label={`Show ${name}`} aria-pressed={!t.hidden} disabled={wired(id)} title={wired(id) ? 'The logic shows and hides it' : t.hidden ? 'Show' : 'Hide'} onClick={() => eye(id)}><Sign of={t.hidden ? 'shut' : 'eye'} /></button></>}
    </div>; })}
    {!rows.length && <p className="mute">Nothing yet</p>}
  </div>;
}
