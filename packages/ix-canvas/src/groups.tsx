// The line of a group on its node, and the small menu of a pin: what one does with groups without the inspector.
import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import type { Id } from '@artlux/ix-contracts';
import { MAX_GROUP_NAME } from '@artlux/ix-contracts';
import { useApi, useStore } from './api.ts';
import type { CanvasApi, PinMenu } from './api.ts';
import { groupKey } from './geometry.ts';
import type { GroupRow } from './geometry.ts';
import { freeGroup, groupOwner, inGroup } from './groups.ts';
import { graphAt, nodeName, own, pinName } from './model.ts';

export function openGroup(api: CanvasApi, key: string, open: boolean): void { const { [key]: _, ...others } = api.view.get().folds ?? {}; api.view.set({ folds: open ? { ...Object.fromEntries(Object.entries(others).slice(-500)), [key]: true } : others }); }
/** One word for all pins that have the old one, on this side of this part. */
export function renameGroup(api: CanvasApi, path: string, node: Id, side: 'in' | 'out', from: string, to: string): boolean {
  const o = groupOwner(api.project, path, node, side), name = to.trim().slice(0, MAX_GROUP_NAME);
  if (!o || !name || name === from) return false;
  if (o.pins.some(p => p.group === name)) { api.say(`There is a ${name} already`); return false; }
  if (!api.send([{ do: 'setPins', as: o.as, id: o.id, [o.key]: inGroup(o.pins, p => p.group === from, name) }])) return false;
  const k = groupKey(path, node, side, from); if (api.view.get().folds?.[k]) { openGroup(api, k, false); openGroup(api, groupKey(path, node, side, name), true); }
  return true;
}

export const GroupLine = memo(function GroupLine({ path, node, g }: { path: string; node: Id; g: GroupRow }) {
  const api = useApi(), key = groupKey(path, node, g.side, g.name), names = useStore(api.now, n => n.naming === key), done = useRef(false), many = g.many === 1 ? '1 pin' : `${g.many} pins`;
  useEffect(() => { if (names) done.current = false; }, [names]);
  const root = useRef<HTMLDivElement>(null);
  // Open, the node is longer and may lie on the one below: no node moves for what is only looked at. So a click elsewhere on the canvas closes it. A drag does not: that is a wire on its way, or the view.
  useEffect(() => {
    if (!g.open) return;
    let at: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => { const t = e.target as Element; at = e.button || !t.closest?.('.cv') || root.current?.closest('.n')?.contains(t) ? null : { x: e.clientX, y: e.clientY }; }, up = (e: PointerEvent) => { if (at && Math.hypot(e.clientX - at.x, e.clientY - at.y) < 4) openGroup(api, key, false); at = null; };
    addEventListener('pointerdown', down, true); addEventListener('pointerup', up, true);
    return () => { removeEventListener('pointerdown', down, true); removeEventListener('pointerup', up, true); };
  }, [g.open, key, api]);
  const end = (to: string | null) => { if (done.current) return; done.current = true; api.now.set({ naming: null }); if (to !== null) renameGroup(api, path, node, g.side, g.name, to); };
  const dot = <span className={`s grp ${g.wired ? 'on' : ''}`} data-gs="" title={`Drag ${g.name}: its ${many} go where their names are`} />;
  return <div ref={root} className={`r g ${g.side === 'in' ? 'i' : 'o'} ${g.open ? 'open' : ''}`} data-g={g.name} data-gside={g.side} data-node={node}>{g.side === 'in' && dot}
    {names ? <input autoFocus defaultValue={g.name} maxLength={MAX_GROUP_NAME} aria-label="Name of the group" spellCheck={false} onFocus={e => e.currentTarget.select()} onBlur={e => end(e.currentTarget.value)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') end(e.currentTarget.value); if (e.key === 'Escape') end(null); }} />
      : <button aria-expanded={g.open} title={`${g.name}: ${many}. ${g.open ? 'Close it' : 'Open it'}`} onClick={() => openGroup(api, key, !g.open)} onDoubleClick={e => e.stopPropagation()}><i>{g.open ? '▾' : '▸'}</i><span className="k">{g.name}</span><small>{g.many}</small></button>}
    {g.side === 'out' && dot}</div>;
});

/** By a right click, or the menu key: only on the pins of a patch, for only the author of a patch has names to give. */
export function PinMenuView({ at }: { at: PinMenu }) {
  const api = useApi(), box = useRef<HTMLDivElement>(null), o = groupOwner(api.project, at.path, at.node, at.side), close = () => api.now.set({ menu: null });
  useLayoutEffect(() => { const e = box.current; if (!e) return; const r = e.getBoundingClientRect(); e.style.left = `${Math.max(4, Math.min(at.x, innerWidth - r.width - 4))}px`; e.style.top = `${Math.max(4, Math.min(at.y, innerHeight - r.height - 4))}px`; }, [at]);
  useEffect(() => {
    const e = box.current, was = document.activeElement, away = (p: PointerEvent) => { if (!e?.contains(p.target as Node)) close(); };
    e?.querySelector('button')?.focus({ preventScroll: true }); addEventListener('pointerdown', away, true); addEventListener('wheel', close, true);
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('wheel', close, true); if (was instanceof HTMLElement && was.isConnected && document.activeElement === document.body) was.focus({ preventScroll: true }); };
  }, []);
  if (!o) return null;
  const put = (which: (p: { name: string; group?: string }) => boolean, group: string | null) => api.send([{ do: 'setPins', as: o.as, id: o.id, [o.key]: inGroup(o.pins, which, group) }]), pin = o.pins.find(p => p.name === at.pin), groups = [...new Set(o.pins.flatMap(p => p.group ?? []))], key = (name: string) => groupKey(at.path, at.node, at.side, name);
  /** Named after the node at the other end of its wire: that is mostly what it is. */
  const fresh = () => {
    const g = graphAt(api.project, at.path)!, w = g.wires.find(w => (at.side === 'in' ? w.to : w.from).join('\n') === `${at.node}\n${at.pin}`), other = w && (at.side === 'in' ? w.from : w.to)[0], n = other === undefined ? undefined : own(g.nodes, other), name = freeGroup(o.pins, n && n.use !== 'in' && n.use !== 'out' ? nodeName(api.project, n, other!) : 'Group');
    if (put(p => p.name === at.pin, name)) api.now.set({ naming: key(name) });
  };
  const items: [string, () => void][] = at.group !== undefined
    ? [[api.view.get().folds?.[key(at.group)] ? 'Close' : 'Open', () => openGroup(api, key(at.group!), !api.view.get().folds?.[key(at.group!)])], ...(api.readOnly ? [] : [['Rename', () => api.now.set({ naming: key(at.group!) })], ['Take apart', () => put(p => p.group === at.group, null)]] as [string, () => void][])]
    : [['New group', fresh], ...groups.filter(g => g !== pin?.group).map((g): [string, () => void] => [`Into ${g}`, () => { put(p => p.name === at.pin, g); }]), ...(pin?.group !== undefined ? [[`Out of ${pin.group}`, () => { put(p => p.name === at.pin, null); }] as [string, () => void]] : [])];
  const keys = (e: React.KeyboardEvent) => {
    const l = [...box.current!.querySelectorAll('button')], i = l.indexOf(document.activeElement as HTMLButtonElement), to = { ArrowDown: i + 1, ArrowUp: i - 1 }[e.key];
    if (e.key === 'Escape' || e.key === 'Tab') close(); else if (to !== undefined) l[(to + l.length) % l.length]?.focus(); else if (e.key !== 'Enter' && e.key !== ' ') return;
    e.stopPropagation(); if (e.key !== 'Enter' && e.key !== ' ') e.preventDefault();
  };
  return <div ref={box} className="menu pin-menu" role="menu" aria-label={at.group ?? pinName(at.pin!)} onKeyDown={keys} onContextMenu={e => e.preventDefault()}>{items.map(([t, f]) => <button key={t} role="menuitem" onClick={() => { close(); f(); }}>{t}</button>)}</div>;
}
