// The whole piece as a tree: from the content to the room, blocks and states opened as deep as one wants.
import { memo, useMemo, useRef } from 'react';
import type { Graph, Id, Machine, Project } from '@artlux/ix-contracts';
import { useApi, useStore } from './api.ts';
import { useLive } from './live.ts';
import { FamilyMark } from './icons.tsx';
import { family, graphAt, isPart, machineKey, nodeName, runOf, stateKey } from './model.ts';
import type { Family, Signs } from './model.ts';
import { placeOfWay } from './region.ts';
import { SignMark } from './sign.tsx';

interface Item { key: string; name: string; level: number; family: Family | null; path: string; trail: Id[]; node: Id; inside?: Id[]; state?: Id; more: boolean }
const ORDER: Family[] = ['content', 'puck', 'block', 'logic', 'value', 'room', 'edge'];
function items(p: Project, open: ReadonlySet<string>, lib: Parameters<typeof family>[1]): Item[] {
  const out: Item[] = [];
  const states = (m: Machine, base: Omit<Item, 'key' | 'name' | 'more' | 'state'>, key: string) => {
    for (const id of Object.keys(m.states).sort((a, b) => m.states[a]!.at[0] - m.states[b]!.at[0] || m.states[a]!.at[1] - m.states[b]!.at[1])) {
      const s = m.states[id]!, k = `${key}/${id}`;
      out.push({ ...base, key: k, name: s.name, state: id, more: !!s.inside });
      if (s.inside && open.has(k)) states(s.inside, { ...base, level: base.level + 1, inside: [...base.inside!, id] }, k);
    }
  };
  const graph = (g: Graph, path: string, trail: Id[], level: number, key: string) => {
    // A part that contains itself would never end; the document refuses it, a file edited by hand may still have it.
    if (level > 40) return;
    const list = Object.keys(g.nodes).map(id => ({ id, n: g.nodes[id]!, f: family(g.nodes[id]!.use, lib) })).filter(x => x.f !== 'edge').sort((a, b) => ORDER.indexOf(a.f) - ORDER.indexOf(b.f) || a.n.at[1] - b.n.at[1] || (a.id < b.id ? -1 : 1));
    for (const { id, n, f } of list) {
      const k = `${key}/${id}`, inner = isPart(n.use) ? graphAt(p, n.use) : undefined;
      out.push({ key: k, name: nodeName(p, n, id), level, family: f, path, trail, node: id, more: !!inner || !!n.machine });
      if (!open.has(k)) continue;
      if (inner) graph(inner, n.use, [...trail, id], level + 1, k);
      if (n.machine) states(n.machine, { level: level + 1, family: null, path, trail, node: id, inside: [] }, k);
    }
  };
  graph(p.root, 'root', [], 0, 'root');
  return out;
}
export const Tree = memo(function Tree({ project, signs }: { project: Project; signs: Signs }) {
  const api = useApi(), open = useStore(api.view, v => v.open), root = useRef<HTMLDivElement>(null), list = useMemo(() => items(project, new Set(open), api.lib), [project, open, api.lib]);
  const sel = useStore(api.now, n => { const s = n.sel; return s?.is === 'nodes' && s.ids.length === 1 ? `${s.trail.join('/')}|${s.ids[0]}` : s?.is === 'state' ? `${s.trail.join('/')}|${[s.at.node, ...s.at.inside ?? [], s.id].join('/')}` : ''; });
  const idOf = (i: Item) => `${i.trail.join('/')}|${[i.node, ...(i.state !== undefined ? [...i.inside ?? [], i.state] : [])].join('/')}`;
  useLive(f => {
    const rows = root.current?.children;
    if (!rows) return;
    list.forEach((i, k) => {
      const r = runOf(f?.visit, i.trail), on = r !== undefined && !!f && (i.state !== undefined ? f.visit.machines[machineKey(r, { node: i.node, inside: i.inside ?? [] })]?.at === i.state : i.family === 'block' && Object.values(f.visit.runs).some(x => x.parent === r && x.node === i.node && x.by !== undefined));
      rows[k]?.classList.toggle('act', on);
    });
  });
  const toggle = (k: string) => api.view.set({ open: open.includes(k) ? open.filter(x => x !== k) : [...open, k] });
  const go = (i: Item) => {
    if (i.state !== undefined) { api.go({ at: 'graph', trail: i.trail, ...(i.inside?.length && { machine: { node: i.node, inside: i.inside } }) }); api.select({ is: 'state', at: { graph: i.path, node: i.node, inside: i.inside ?? [] }, trail: i.trail, id: i.state }); }
    else { api.go({ at: 'graph', trail: placeOfWay(project, i.trail, api.view.get().folds) }); api.select({ is: 'nodes', path: i.path, trail: i.trail, ids: [i.node] }); }
  };
  const signOf = (i: Item) => (i.state !== undefined ? signs.of(stateKey(i.path, i.node, i.state)) : signs.node(i.path, i.node));
  return <aside className="tree"><header><button className={`all ${sel ? '' : 'here'}`} onClick={() => { api.go({ at: 'graph', trail: [] }); api.select(null); }}>{project.name}</button><button className="x" title="Close" onClick={() => api.view.set({ tree: false })}>✕</button></header>
    <div ref={root} className="rows" role="tree" aria-label="The piece">{list.map(i => <div key={i.key} role="treeitem" aria-level={i.level + 1} aria-selected={sel === idOf(i)} {...(i.more && { 'aria-expanded': open.includes(i.key) })} className={`tr-row ${sel === idOf(i) ? 'sel' : ''}`} style={{ paddingLeft: 4 + i.level * 14 }} onDoubleClick={() => i.more && toggle(i.key)}>
      {i.more ? <button className={`fold ${open.includes(i.key) ? 'open' : ''}`} aria-label={open.includes(i.key) ? 'Close' : 'Open'} onClick={() => toggle(i.key)}>›</button> : <i className="fold" />}
      <button className="go-to" onClick={() => go(i)}>{i.family ? <FamilyMark of={i.family} /> : <i className="pill" />}<span>{i.name}</span></button><SignMark sign={signOf(i)} /></div>)}</div></aside>;
});
