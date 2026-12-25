// Channels: values with a name. On a page of their own, or docked beside the nodes, where one is dragged onto what must follow it.
import { memo, useContext, useMemo, useRef } from 'react';
import type { Edit, Id, Project } from '@artlux/ix-contracts';
import { gesture, under, useApi, useStore } from './api.ts';
import type { CanvasApi, Side } from './api.ts';
import { Act, ChannelValue } from './fields.tsx';
import { useLive } from './live.ts';
import { ContentPage, showContent } from './library-page.tsx';
import { TimelinePage } from './timeline.tsx';
import { MappingPage } from './mapping.tsx';
import { Outputs } from './windows.tsx';
import { TablePage, useOffered } from './puck.tsx';
import { ShowPage } from './show-page.tsx';
import { codeNodes, roomFor } from './code.ts';
import { CodeArea, CodeName } from './code-page.tsx';
import { channelUses, channelValue, linesOf, machineAt, newChannel, newLine, nameOrder, own, PAGES } from './model.ts';
import type { Docked, Signs, Use } from './model.ts';
import type { MachinePath } from '@artlux/ix-contracts';
import { SignMark } from './sign.tsx';
import { record, trace } from './tip.tsx';

export function addChannel(api: CanvasApi, more?: Parameters<typeof newChannel>[1]): Id | null {
  const { id, channel } = newChannel(api.project, more);
  if (!api.send([{ do: 'setChannel', id, channel }])) return null;
  api.select({ is: 'channel', id });
  return id;
}
export const byName = (p: Project) => Object.keys(p.channels).sort((a, b) => nameOrder(p.channels[a]!.name, p.channels[b]!.name) || nameOrder(a, b));

function Uses({ uses, id }: { uses: Use[]; id: Id }) {
  const api = useApi();
  // One button for each place, with all it does there.
  const by = new Map<string, Use[]>();
  for (const u of uses) by.set(u.name, [...(by.get(u.name) ?? []), u]);
  return <span className="uses">{[...by].map(([name, l]) => <button key={name} title={l.map(u => u.how).join(', ')} onClick={() => api.show(l[0]!.path, l[0]!.node, { ...(l[0]!.machine && { machine: l[0]!.machine }), ...(l[0]!.state !== undefined && { state: l[0]!.state }), ...(l[0]!.arrow !== undefined && { arrow: l[0]!.arrow }) })}>{l.some(u => u.writes) && <i>✎ </i>}{name}</button>)}
    {!uses.length && <><i className="mute">not used</i>{!api.readOnly && <button onClick={() => { if (api.send([{ do: 'removeChannel', id }])) api.select(null); }}>Remove</button>}</>}</span>;
}
function Trace({ id, project }: { id: Id; project: Project }) {
  const pic = useRef<HTMLCanvasElement>(null), points = useRef<[number, number][]>([]), c = project.channels[id]!;
  useLive(f => { const t = f?.visit.now ?? 0; record(points.current, t, channelValue(project, f?.visit, id)); if (pic.current && points.current.length > 1) trace(pic.current, points.current, t, c.min, c.max); }, 'fast');
  return <canvas ref={pic} className="trace" aria-hidden />;
}
const over = (api: CanvasApi, id: Id) => ({ onPointerEnter: () => api.now.set({ channel: id }), onPointerLeave: () => api.now.set({ channel: null }) });

export const ChannelsPage = memo(function ChannelsPage({ project, signs }: { project: Project; signs: Signs }) {
  const api = useApi(), sel = useStore(api.now, n => (n.sel?.is === 'channel' ? n.sel.id : null)), folders = new Map<string, Id[]>();
  for (const id of byName(project)) { const n = project.channels[id]!.name, f = n.includes('/') ? n.slice(0, n.lastIndexOf('/')) : ''; folders.set(f, [...(folders.get(f) ?? []), id]); }
  return <div className="page">{[...folders].map(([f, ids]) => <section key={f}><h4>{f || 'no folder'}</h4>{ids.map(id => { const c = project.channels[id]!; return <div key={id} className={`chr ${sel === id ? 'sel' : ''} ${signs.proposed?.of(`c ${id}`) ? 'proposed' : ''}`} data-channel={id} {...over(api, id)} onClick={e => { if (!(e.target as Element).closest('button,.num,input')) api.select({ is: 'channel', id }); }}>
    <button className="name" title="Its settings" onClick={() => api.select({ is: 'channel', id })}>{c.name.slice(f ? f.length + 1 : 0)}</button><SignMark sign={signs.of(`c ${id}`)} /><ChannelValue id={id} channel={c} />{c.kind === 'number' ? <Trace id={id} project={project} /> : <span className="trace" />}<Uses uses={channelUses(project, id)} id={id} /></div>; })}</section>)}
    <p className="buttons"><Act onClick={() => addChannel(api)}>+ New channel</Act></p></div>;
});

// ── the dock ────────────────────────────────────────────────────────
/** A page goes beside the nodes. */
export function toDock(api: CanvasApi, what: Docked): void {
  if (what === 'content') return showContent(api);
  const v = api.view.get();
  api.view.set({ ...(what === 'code' && { dockSize: roomFor(v.dockSize, api.small) }), ...((what === 'table' || what === 'outputs' || what === 'mapping' || what === 'timeline' || what === 'show') && { dockSize: { bottom: Math.max(v.dockSize.bottom, 300), side: Math.max(v.dockSize.side, 360) } }), dock: v.dock ?? v.lastDock, docked: what, panes: v.panes.map(p => (p.at === what ? { at: 'graph', trail: [] } : p)) });
}
type Landing = { e: HTMLElement; edits: () => Edit[]; then: () => void };
/** Where a carried channel would land: an input, a dial, a state, an arrow. Null: nowhere. */
function landing(api: CanvasApi, id: Id, ev: { clientX: number; clientY: number }): Landing | null {
  const p = api.project, c = p.channels[id]!, at = (e: Element) => JSON.parse(e.closest<HTMLElement>('.abi')!.dataset.at!) as MachinePath, trail = (e: Element) => JSON.parse(e.closest<HTMLElement>('[data-trail]')?.dataset.trail ?? '[]') as Id[], now = channelValue(p, api.painter.now?.visit, id);
  const l = under(ev.clientX, ev.clientY, '[data-lb]');
  if (l) {
    const m = at(l), a = machineAt(p, m)?.arrows.find(a => a.id === l.dataset.lb);
    if (!a) return null;
    const line = newLine(p, id, now), old = 'value' in a.when ? a.when.value : a.if, next = old && linesOf(old).length ? ('all' in old ? { all: [...old.all, line] } : { any: [...old.any, line] }) : { all: [line] };
    return { e: l, edits: () => [{ do: 'changeArrow', machine: m, id: a.id, change: 'value' in a.when ? { when: { ...a.when, value: next } } : { if: next } }], then: () => api.select({ is: 'arrow', at: m, trail: trail(l), id: a.id }) };
  }
  const s = under(ev.clientX, ev.clientY, '[data-state]');
  if (s) {
    const m = at(s), state = own(machineAt(p, m)?.states, s.dataset.state!);
    if (!state) return null;
    return { e: s, edits: () => [{ do: 'changeState', machine: m, id: s.dataset.state!, change: { sets: [...(state.sets ?? []), { channel: id, to: now ?? c.start }] } }], then: () => api.select({ is: 'state', at: m, trail: trail(s), id: s.dataset.state! }) };
  }
  const r = under(ev.clientX, ev.clientY, '[data-side]'), pane = r?.closest<HTMLElement>('[data-path]');
  if (!r || !pane) return null;
  const graph = pane.dataset.path!, node = r.dataset.node!, then = () => api.select({ is: 'nodes', path: graph, trail: trail(r), ids: [node] });
  if (r.dataset.side === 'in') return { e: r, edits: () => [{ do: 'setInput', graph, id: node, name: r.dataset.pin!, input: { channel: id } }], then };
  if (r.dataset.side === 'set' && r.dataset.pin === 'Channel') return { e: r, edits: () => [{ do: 'setSetting', graph, id: node, name: 'Channel', value: id }], then };
  return null;
}
export function carry(api: CanvasApi, id: Id, e: React.PointerEvent): void {
  const ghost = document.createElement('div'), root = (e.target as Element).closest('.ixc')!;
  let lit: HTMLElement | null = null;
  ghost.className = 'ghost'; ghost.textContent = api.project.channels[id]!.name;
  const light = (x: HTMLElement | null) => { if (x !== lit) { lit?.classList.remove('land'); x?.classList.add('land'); lit = x; } }, end = () => { light(null); ghost.remove(); root.classList.remove('carry'); };
  gesture(e, {
    move: ev => { if (!ghost.isConnected) { root.append(ghost); root.classList.add('carry'); } ghost.style.translate = `${ev.clientX + 12}px ${ev.clientY + 8}px`; light(landing(api, id, ev)?.e ?? null); },
    up: (ev, moved) => { end(); const l = moved ? landing(api, id, ev) : null; if (!moved) api.select({ is: 'channel', id }); else if (l && api.send(l.edits())) l.then(); },
    cancel: end,
  });
}
export const Dock = memo(function Dock({ project, side, signs, what }: { project: Project; side: Side; signs: Signs; what: Docked }) {
  const api = useApi(), offered = useOffered(), sel = useStore(api.now, n => (n.sel?.is === 'channel' ? n.sel.id : null)), ids = useMemo(() => byName(project), [project]);
  const move = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('button')) return;
    const mid = (e.target as Element).closest('.mid')!, was = api.view.get();
    gesture(e, { move: ev => { const r = mid.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height, to: Side = y > 0.7 ? 'bottom' : x < 0.5 ? 'left' : 'right'; if (to !== api.view.get().dock) api.view.set({ dock: to, lastDock: to }); }, cancel: () => api.view.set({ dock: was.dock, lastDock: was.lastDock }) });
  };
  return <aside className={`dock ${side}`}><header onPointerDown={move} title="Drag to the left, to the right, or to the bottom">{PAGES.map(p => p.dock && (offered(p.at) && (p.at !== 'code' || what === 'code' || codeNodes(project).length > 0)) && (p.at === what ? <b key={p.at}>{p.name}</b> : <button key={p.at} className="tab" onClick={() => toDock(api, p.at)}>{p.name}</button>))}<span className="sp" />{what === 'code' && <CodeName project={project} />}<button className="x" title="Open as a page" onClick={() => { api.view.set({ dock: null }); api.go({ at: what }); }}>⤢</button><button className="x" title="Close" onClick={() => api.view.set({ dock: null })}>✕</button></header>
    {what === 'timeline' ? <TimelinePage project={project} /> : what === 'show' ? <ShowPage /> : what === 'code' ? <CodeArea project={project} /> : what === 'content' ? <ContentPage project={project} /> : what === 'table' ? <TablePage project={project} /> : what === 'mapping' ? <MappingPage project={project} signs={signs} /> : what === 'outputs' ? <Outputs project={project} signs={signs} area="dock" /> : <div className="cards">{ids.map(id => { const c = project.channels[id]!; return <div key={id} className={`chc ${sel === id ? 'sel' : ''} ${signs.proposed?.of(`c ${id}`) ? 'proposed' : ''}`} data-channel={id} {...over(api, id)}>
      <span className="grip" title="Drag onto an input, a state or an arrow" onPointerDown={e => { e.preventDefault(); carry(api, id, e); }} /><button className="name" onClick={() => api.select({ is: 'channel', id })}>{c.name}</button><SignMark sign={signs.of(`c ${id}`)} /><ChannelValue id={id} channel={c} /><Uses uses={channelUses(project, id)} id={id} /></div>; })}
      <Act onClick={() => addChannel(api)}>+ New channel</Act></div>}</aside>;
});
