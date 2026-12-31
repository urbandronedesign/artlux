// The node browser: at the pointer, by category (the code says shelf), by name or by a plain word.
import { Fragment, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Edit, GraphNode, Id, Part, PinRef, PinSpec } from '@artlux/ix-contracts';
import { freshSet, REGION_NAMES, SHADER, SHADER_MATERIAL, SHADER_STARTERS, STARTERS, THREE_CODE } from '@artlux/ix-contracts';
import { applyEdits, pinsOfNode } from '@artlux/ix-project';
import { gesture, useApi } from './api.ts';
import type { Adding, CanvasApi } from './api.ts';
import { snap } from './geometry.ts';
import type { XY } from './geometry.ts';
import { HelpContext, HelpMark } from './helper.tsx';
import { emptyFrame, wrap } from './region-make.ts';
import { FamilyMark } from './icons.tsx';
import { addChannel } from './channels.tsx';
import { family, freeOutput, freshId, freshName, graphAt, mayConnect, newMachine, newOutputs, NOTE, pinName } from './model.ts';
import { BEST, findNodes, jump, LAST, leads, nothing, shelves } from './search.ts';
import type { Found, ShelfView, Thing, What } from './search.ts';

/** What is written in code begins with one that runs. */
const firstCode = (use: string): Pick<GraphNode, 'set'> => (use === THREE_CODE ? { set: { Pins: STARTERS['3D'].pins, Code: STARTERS['3D'].code } } : use === SHADER ? { set: { Code: SHADER_STARTERS.shader } } : use === SHADER_MATERIAL ? { set: { Code: SHADER_STARTERS.material } } : {});
const firstSet = (use: string, more?: GraphNode['set']): Pick<GraphNode, 'set'> => { const set = { ...freshSet(use), ...firstCode(use).set, ...more }; return Object.keys(set).length ? { set } : {}; };

/** The edits that add it, wired to the end that waits when there is one. */
export function make(api: CanvasApi, a: Pick<Adding, 'path' | 'at' | 'waiting'> & Partial<Pick<Adding, 'trail'>>, what: Thing): { edits: Edit[]; id: Id; /** Where the waiting wire goes. */ pin?: string } {
  const { project: p, pins } = api, g = graphAt(p, a.path)!, edits: Edit[] = [], at: [number, number] = [snap(a.at[0]), snap(a.at[1])];
  let node: GraphNode, base: string;
  if ('make' in what && (what.make === 'each' || what.make === 'repeat')) {
    const f = emptyFrame(api, { ...a, at }, what.make), id = freshId(g.nodes, REGION_NAMES[what.make].toLowerCase()), w = f.wire(id);
    return { edits: [...f.edits, { do: 'addNode', graph: a.path, id, node: f.node }, ...(w ? [w.edit] : [])], id, ...(w && { pin: w.pin }) };
  } else if ('make' in what) {
    const kind = what.make as 'block' | 'puck', block = kind === 'block', all = block ? p.blocks : p.pucks, name = freshName(Object.values(all).map(x => x.name), block ? 'NewBlock' : 'PuckUI').replace(' ', ''), id = freshId(all, name);
    const outputs: Part['outputs'] = block ? newOutputs(p) : [{ name: 'Start', kind: 'event' }, { name: 'Puck UI', kind: 'picture' }];
    edits.push({ do: 'addPart', as: kind, part: { format: 1, id, name, inputs: [], outputs, graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [640, 0] } }, wires: [] } } });
    node = { use: `${what.make}:${id}`, at }; base = id;
  } else if (what.use === 'automata') { node = { use: 'automata', at, machine: newMachine() }; base = 'automata'; }
  else { const o = freeOutput(p, what.use); node = { use: what.use, at, ...(o !== undefined && { name: p.room.outputs[o]!.name }), ...firstSet(what.use, o !== undefined ? { Output: o } : {}) }; base = /^artlux\/([a-z0-9-]+)@/.exec(what.use)?.[1]?.replace(/-(.)/g, (_, c: string) => c.toUpperCase()) ?? what.use.replace(/^\w+:/, ''); }
  const id = freshId(g.nodes, base);
  edits.push({ do: 'addNode', graph: a.path, id, node });
  const w = a.waiting, tried = w && applyEdits(p, edits, pins);
  if (w && tried?.ok) {
    const spec = pinsOfNode(tried.project, a.path, id, pins), mine: PinRef = [w.node, w.pin];
    // What one sees comes before what is folded away, and the same kind before one that is changed on the way.
    const rank = (p: PinSpec) => (p.optional ? 2 : 0) + (p.kind === w.kind ? 0 : 1);
    for (const pin of [...((w.side === 'out' ? spec?.in : spec?.out) ?? [])].sort((a, b) => rank(a) - rank(b))) {
      const other: PinRef = [id, pin.name], [from, to] = w.side === 'out' ? [mine, other] : [other, mine];
      if (mayConnect(tried.project, a.path, from, to, pins).ok) { edits.push({ do: 'connect', graph: a.path, from, to }); return { edits, id, pin: pin.name }; }
    }
  }
  return { edits, id };
}

export const RECENT = 6;
/** The node browser. Nothing written: the categories, and what stands in the chosen one, whose groups are named under it. A word searches everything. The keys
 *  stay in the field: up and down in a list, left and right between the two, Ctrl with up and down (or the page keys) from group to group. */
export function AddNode({ adding }: { adding: Adding }) {
  const api = useApi(), help = useContext(HelpContext), w = adding.waiting, root = useRef<HTMLDivElement>(null), me = useId(), ghost = useRef<HTMLDivElement>(null), [text, setText] = useState(''), [at, setAt] = useState(0), [held, setHeld] = useState<Found | null>(null);
  // Tried on the document itself, once for each: only what would really be wired is offered.
  const fits = useRef(new Map<string, string>()).current, goes = (what: What) => { const k = JSON.stringify(what); let y = fits.get(k); if (y === undefined) fits.set(k, y = 'make' in what && what.make === 'channel' ? '' : make(api, adding, what as Thing).pin ?? ''); return y; }, accepts = w && ((what: What) => goes(what) !== '');
  const found = useMemo(() => (text.trim() ? findNodes(api.project, adding.path, api.lib, text, accepts, w?.kind) : null), [text, adding, api]);
  const all = useMemo(() => shelves(api.project, adding.path, api.lib, api.view.get().recent, accepts, w?.side === 'out' ? w.kind : undefined), [adding, api]);
  // What waits for a film is a Timeline: its shelf is open then. Else the last used, or the first one.
  const film = w?.side === 'out' && leads(w.kind) || w?.kind === 'content', [shelf, setShelf] = useState(() => { const best = all[0]?.name === BEST ? BEST : film ? findNodes(api.project, adding.path, api.lib, '', accepts, w.kind)[0]?.shelf : undefined; return Math.max(0, all.findIndex(s => s.name === best)); }), [inNodes, setInNodes] = useState(film || all[shelf]?.name === LAST);
  const hows = useMemo(() => (w ? [] : help?.find?.(text) ?? []), [help, text, w]), open = all[shelf], groups: ShelfView['groups'] = found ? [{ items: found }] : open?.groups ?? [], items = groups.flatMap(g => g.items), can = items.filter(f => !f.not), chosen = found || inNodes ? can[at] : undefined;
  /* The groups of the open category, where one can jump between them, and the one of the chosen node. */
  const subs = !found && groups.length > 1 ? groups : [], here = chosen ? subs.findIndex(g => g.items.includes(chosen)) : -1;
  useEffect(() => { root.current?.querySelector('.found .on')?.scrollIntoView({ block: 'nearest' }); }, [chosen]);
  // The chosen category with as many of its groups as there is room for, and always the one that one is in.
  useEffect(() => { const n = root.current?.querySelector('.names'); if (n) for (const e of [[...n.querySelectorAll('.sub')].at(-1), n.querySelector('.on'), n.querySelector('.here')]) e?.scrollIntoView({ block: 'nearest' }); }, [shelf, here, found]);
  /** The first of that group, and its name on top of the list. */
  const toGroup = (to: { group: number; at: number } | null) => {
    if (!to) return;
    setInNodes(true); setAt(to.at);
    const list = root.current?.querySelector('.found'), g = list?.querySelectorAll('[role=group]')[to.group];
    if (list && g) requestAnimationFrame(() => { list.scrollTop += g.getBoundingClientRect().top - list.getBoundingClientRect().top; });
  };
  const usable = () => subs.map(g => g.items.filter(f => !f.not).length);
  const close = () => { api.now.set({ adding: null }); };
  const add = (f: Found, to?: XY) => {
    if (f.not) return;
    close();
    const what = f.what, v = api.view.get(), known = () => api.view.set({ recent: [f.key, ...(v.recent ?? []).filter(k => k !== f.key)].slice(0, RECENT) });
    if ('make' in what && what.make === 'channel') { if (addChannel(api) && !v.panes.some(p => p.at === 'channels')) api.view.set({ dock: v.dock ?? v.lastDock, docked: 'channels' }); known(); return; }
    // Several are chosen: they are what is to run many times.
    const sel = api.now.get().sel;
    if ('make' in what && (what.make === 'each' || what.make === 'repeat') && !w && !to && sel?.is === 'nodes' && sel.path === adding.path && sel.ids.length > 1) { if (wrap(api, sel.path, sel.trail, sel.ids, what.make)) known(); return; }
    const { edits, id } = make(api, to ? { ...adding, at: to } : adding, what as Thing);
    if (!api.send(edits)) return;
    api.select({ is: 'nodes', path: adding.path, trail: adding.trail, ids: [id] }); known();
    if (f.key === NOTE) api.now.set({ write: id });
  };
  /** Out of the list with the hand, onto the canvas. */
  const drag = (f: Found) => (e: React.PointerEvent) => {
    if (e.button || f.not || ('make' in f.what && f.what.make === 'channel')) return;
    const pane = root.current!.closest('.ixc')!.querySelectorAll('.pane')[adding.pane], over = (ev: PointerEvent) => document.elementsFromPoint(ev.clientX, ev.clientY).some(x => x.matches('.cv') && x.closest('.pane') === pane);
    gesture(e, {
      move: ev => { setHeld(f); const g = ghost.current; if (g) { g.style.translate = `${ev.clientX}px ${ev.clientY}px`; g.classList.toggle('no', !over(ev)); } },
      up: (ev, moved) => { if (!moved) return; if (over(ev)) add(f, [adding.at[0] + (ev.clientX - adding.x) / adding.zoom, adding.at[1] + (ev.clientY - adding.y) / adding.zoom]); else setHeld(null); }, cancel: () => setHeld(null),
    });
  };
  const show = (i: number) => { setShelf(Math.min(all.length - 1, Math.max(0, i))); setInNodes(false); setAt(0); };
  const key = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0, side = text ? 0 : e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const hop = e.key === 'PageDown' ? 1 : e.key === 'PageUp' ? -1 : e.ctrlKey || e.metaKey ? by : 0;
    if (hop && subs.length) toGroup(jump(usable(), chosen ? at : -1, hop)); else if (e.key === 'Escape') close(); else if (by && (found || inNodes)) setAt(Math.min(can.length - 1, Math.max(0, at + by))); else if (by) show(shelf + by);
    else if (side) { if (side > 0 ? can.length > 0 && !inNodes : inNodes) { setInNodes(side > 0); setAt(0); } }
    else if (e.key === 'Enter') { if (chosen) add(chosen); else if (!found && can.length) setInNodes(true); } else if (e.key === 'F1') { if (help) { close(); help.open(chosen ? (help.has(chosen.key) ? chosen.key : null) : hows[0]?.key ?? null); } } else return;
    e.preventDefault();
  };
  const option = (f: Found) => `${me}-${f.key.replace(/[^\w-]/g, '_')}`;
  const same = found ? undefined : open?.not;
  return <><div className="away" onPointerDown={close} /><div ref={root} className={`add ${held ? 'gone' : ''}`} role="dialog" aria-label="Add a node" style={{ left: `max(8px, min(${adding.x}px, 100vw - 512px))`, top: `max(8px, min(${adding.y}px, 100vh - 432px))` }}>
    <input autoFocus value={text} role="combobox" aria-expanded aria-autocomplete="list" aria-controls={found || inNodes || !all.length ? `${me}-found` : `${me}-shelves`} aria-activedescendant={chosen ? option(chosen) : !found && open ? `${me}-shelf-${shelf}` : undefined} placeholder={w ? `What ${w.side === 'out' ? 'takes' : 'gives'} this ${w.kind}?` : 'Search: smooth, film, button…'} aria-label="Search a node" spellCheck={false} onChange={e => { setText(e.currentTarget.value); setAt(0); }} onKeyDown={key} />
    {hows.length > 0 && <div className="how" onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}><span>How it is made:</span>{hows.map(h => <button key={h.key} className="bt" data-how={h.key} title={h.title} onClick={() => { close(); help!.open(h.key); }}>{h.name}</button>)}</div>}
    <div className="shelves">{!found && all.length > 0 && <div className="names" role="listbox" id={`${me}-shelves`} aria-label="Categories">{all.map((s, i) => <Fragment key={s.name}><button id={`${me}-shelf-${i}`} role="option" tabIndex={-1} aria-selected={i === shelf} title={s.about} className={`${i === shelf ? 'on' : ''} ${i === shelf && !inNodes ? 'keys' : ''} ${s.not ? 'none-here' : ''}`} onPointerDown={e => { e.preventDefault(); show(i); }}>{s.name}</button>
      {i === shelf && subs.map((g, k) => <button key={g.name ?? k} role="option" tabIndex={-1} aria-selected={k === here} className={`sub ${k === here ? 'here' : ''}`} title={g.name} onPointerDown={e => { e.preventDefault(); const n = usable(); if (n[k]) toGroup({ group: k, at: n.slice(0, k).reduce((a, b) => a + b, 0) }); }}>{g.name}</button>)}</Fragment>)}</div>}
      <div className="found" role="listbox" id={`${me}-found`} aria-label={found ? 'Found' : open?.name ?? 'Nodes'}>{same && <p className="mute">Not here: {same}</p>}{groups.map((g, k) => <div key={g.name ?? k} role="group" aria-label={g.name}>{g.name && <h4>{g.name}</h4>}{g.items.map(f => <div key={f.key} className="item" role="presentation"><button id={option(f)} role="option" aria-selected={f === chosen} tabIndex={-1} className={f === chosen ? 'on' : ''} data-key={f.key} disabled={!!f.not} onPointerMove={() => { const i = can.indexOf(f); if (!f.not && (i !== at || !inNodes)) { setAt(i); setInNodes(true); } }} onPointerDown={drag(f)} onClick={() => add(f)}>
        <FamilyMark of={'use' in f.what ? family(f.what.use, api.lib) : f.what.make === 'channel' ? 'value' : f.what.make === 'puck' ? 'puck' : 'block'} /><b>{f.name}</b>{f.bracket && <span className="kd">[{f.bracket}]</span>}{w && goes(f.what) && <span className="kd to">{w.side === 'out' ? '→' : '←'} {pinName(goes(f.what))}</span>}{found && !w && <span className="kd at">{f.shelf}</span>}{!same && <small>{f.not ? `Not here: ${f.not}` : short(f.about)}</small>}</button><HelpMark use={f.key} row /></div>)}</div>)}
        {!items.length && <p className="mute">{!found ? 'Nothing takes it' : w ? 'Nothing by that name takes it' : nothing(text)}</p>}</div></div>
  </div>{held && <div ref={ghost} className="ghost-node"><b>{held.name}</b></div>}</>;
}
/** The first sentence. */
export const short = (s: string) => /^.*?[.:](?= |$)/.exec(s)?.[0].replace(/:$/, '.') ?? s;
