// The first part of *Details*: where a thing stands. An angle and a distance from the puck, or a place in a group. The inspector of the canvas shows it for everything on a page.
import { hasItems, itemsOf } from '@artlux/ix-contracts';
import type { Edit, Id, Project } from '@artlux/ix-contracts';
import { automatic, leadsTo, leadTo, pagesOf, placeAt, regroup } from './design.ts';
import { Sign } from './disc.tsx';
import type { Grouping } from './element.ts';
import { Swap } from './widgets/swap.tsx';
import { angleOf, arrange, isRing, KINDS, thingsOf } from './layout.ts';

export interface DesignSlotProps { project: Project; /** `puck:<id>`. */ path: string; /** Several: only what they have in common. */ node: Id | readonly Id[]; send: (edits: Edit[], merge?: string) => boolean | void; readOnly?: boolean | undefined }
const LAYOUTS = ['Ring', 'Arc', 'Row', 'Stack', 'Free'] as const;
export function DesignSlot({ node, ...p }: DesignSlotProps) { return typeof node === 'string' ? <One {...p} node={node} /> : node.length === 1 ? <One {...p} node={node[0]!} /> : <Several {...p} nodes={node} />; }
function Several({ project, path, nodes, send, readOnly = false }: Omit<DesignSlotProps, 'node'> & { nodes: readonly Id[] }) {
  const part = path.startsWith('puck:') ? project.pucks[path.slice(5)] : undefined, on = part?.graph.nodes[nodes[0] ?? '']?.set?.['On Page'];
  if (!part) return null;
  const things = thingsOf(project, part.graph, typeof on === 'string' ? on : '').filter(t => nodes.includes(t.node) && !isRing(t)), some = things.some(t => t.placed);
  return things.length ? <div className="ixp-slot"><div className="line"><span>Place</span><button className={some ? '' : 'on'} disabled={readOnly} aria-pressed={!some} title="They find their places by themselves" onClick={() => { if (some) send(automatic(part.id, things, nodes)); }}>automatic</button></div></div> : null;
}
/** Where a button leads, or each item of a menu: one of the pages. It belongs to its events. Nothing for other nodes, and nothing when there is one page only. */
export function DesignLeads({ project, path, node, send, readOnly = false }: Omit<DesignSlotProps, 'node'> & { node: Id }) {
  const part = path.startsWith('puck:') ? project.pucks[path.slice(5)] : undefined, n = part?.graph.nodes[node];
  if (!part || !n || !(KINDS[n.use] === 'button' || hasItems(n.use))) return null;
  // Only a page of the Automata can be gone to. A name that no state has is a page of nobody.
  const { machine } = pagesOf(part.graph), names = machine ? Object.values(machine.machine.states).map(s => s.name) : [], here = n.set?.['On Page'];
  if (names.length < 2) return null;
  const row = (pin: string, word: string, name: string) => { const to = leadsTo(part.graph, node, pin); return <label key={pin} className="line"><span title={word}>{word}</span><select aria-label={name} disabled={readOnly} value={to ?? ''} onChange={e => send(leadTo(part, node, e.target.value || null, pin))}><option value="">no page</option>{names.filter(o => o !== here || o === to).map(o => <option key={o}>{o}</option>)}</select></label>; };
  return <div className="ixp-slot leads">{hasItems(n.use) ? <><p>Goes to</p>{itemsOf(n.set?.Items).items.map(i => row(i, i, `${i} goes to`))}</> : row('Pressed', 'Goes to', 'Goes to')}</div>;
}
function One({ project, path, node, send, readOnly = false }: Omit<DesignSlotProps, 'node'> & { node: Id }) {
  const part = path.startsWith('puck:') ? project.pucks[path.slice(5)] : undefined, n = part?.graph.nodes[node];
  if (!part || !n || !KINDS[n.use]) return null;
  const page = typeof n.set?.['On Page'] === 'string' ? n.set['On Page'] : '', things = arrange(thingsOf(project, part.graph, page)), t = things.find(t => t.node === node);
  if (!t) return null;
  const g = t.group, round = g?.layout === 'Ring' || g?.layout === 'Arc', parent = things.find(o => o.node === t.in), groups = things.filter(o => o.group && o.node !== node), name = (id: Id) => part.graph.nodes[id]?.name || id;
  const set = (name: string, value: string | number) => send([{ do: 'setSetting', graph: path, id: node, name, value }]), free = !isRing(t) && !round && (!parent || parent.group!.layout === 'Free');
  const turn = Math.round(angleOf(t)), angle = turn > 180 ? turn - 360 : turn, far = Math.round(Math.hypot(t.x, t.y)), to = (a: number, d: number) => send(placeAt(part.id, things, node, a, d));
  return <div className="ixp-slot">
    <Swap project={project} part={part} node={node} send={send} readOnly={readOnly} />
    {g && <div className="opts" role="group" aria-label="Layout">{LAYOUTS.map(l => <button key={l} className={g.layout === l ? 'on' : ''} aria-pressed={g.layout === l} disabled={readOnly} onClick={() => set('Layout', l)}><Sign of={l.toLowerCase() as Lowercase<Grouping['layout']>} />{l}</button>)}</div>}
    {(groups.length > 0 || parent) && <label className="line"><span>In</span><select aria-label="In" disabled={readOnly} value={t.in ?? ''} onChange={e => send(regroup(part, things, [node], e.target.value || null, null))}><option value="">the page</option>{groups.map(o => <option key={o.node} value={o.node}>{name(o.node)}</option>)}</select></label>}
    {free && <><div className="line"><span>Place</span><button className={t.placed ? '' : 'on'} disabled={readOnly} aria-pressed={!t.placed} title="Finds its place by itself" onClick={() => { if (t.placed) send(automatic(part.id, things, [node])); }}>automatic</button></div>
      <Num label="Angle" unit="°" value={angle} disabled={readOnly} put={v => to(v, far)} /><Num label="Distance" unit="mm" value={far} disabled={readOnly} put={v => to(angle, v)} /></>}
    {isRing(t) && <p>Around the puck</p>}
    {g && round && <><Num label="Angle" unit="°" value={g.angle} disabled={readOnly} put={v => set('Angle', v)} />{g.layout === 'Arc' && <Num label="Span" unit="°" value={g.span} disabled={readOnly} put={v => set('Span', v)} />}
      <Num label="Distance" unit="mm" value={g.distance} none="automatic" disabled={readOnly} put={v => set('Distance', Math.max(0, v))} /></>}
    {g && g.layout !== 'Free' && <Num label="Gap" unit="mm" value={g.gap} disabled={readOnly} put={v => set('Gap', Math.max(0, v))} />}
  </div>;
}
/** `none`: what 0 means. */
function Num({ label, unit, value, none, put, disabled }: { label: string; unit: string; value: number; none?: string; put: (v: number) => void; disabled: boolean }) {
  const shown = none && value === 0 ? '' : String(Math.round(value * 10) / 10);
  return <label className="line"><span>{label}</span><input key={shown} aria-label={label} inputMode="decimal" defaultValue={shown} placeholder={none} disabled={disabled} onFocus={e => e.currentTarget.select()}
    onBlur={e => { const s = e.currentTarget.value.trim().replace(',', '.'), v = s === '' && none ? 0 : Number(s); if (s === shown) return; if ((s === '' && !none) || !Number.isFinite(v)) { e.currentTarget.value = shown; return; } put(v); }}
    onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); else if (e.key === 'Escape') { e.currentTarget.value = shown; e.currentTarget.blur(); } }} /><i>{unit}</i></label>;
}
