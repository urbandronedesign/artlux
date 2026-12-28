// *While*: a puck UI, a button or any switch that is there only while a state is active. One field for all of them, so that nobody needs a channel and a wire for it.
import type { ReactNode } from 'react';
import type { GraphNode, GraphPath, Id, InputValue, PinSpec, Project, StateRef } from '@artlux/ix-contracts';
import { stateAt, stateKey, stateName, statesFor } from '@artlux/ix-project';
import { useApi } from './api.ts';
import { Cross, Pick } from './fields.tsx';
import { own } from './model.ts';

/** What a list says for each state: `Scenes: Quiz`. */
export const stateOptions = (p: Project, path: GraphPath, not: readonly StateRef[] = []): [string, string][] => { const had = new Set(not.map(r => stateKey(r, path))); return statesFor(p, path).filter(r => !had.has(stateKey(r, path))).map(r => [stateKey(r, path), stateName(p, r, path)]); };
export const stateOf = (p: Project, path: GraphPath, key: string): StateRef | undefined => statesFor(p, path).find(r => stateKey(r, path) === key);

/** The states that are chosen, and one more. The last one taken away: null. */
export function States({ project, path, refs, label, onChange }: { project: Project; path: GraphPath; refs: readonly StateRef[]; label: string; onChange: (refs: StateRef[] | null) => void }) {
  const api = useApi(), more = stateOptions(project, path, refs);
  return <span className="states">{refs.map(r => { const k = stateKey(r, path), gone = !stateAt(project, r, path), name = stateName(project, r, path); return <span key={k} className={`chip ${gone ? 'gone' : ''}`} title={gone ? `${name}: there is no such state any more` : name}>{name}<Cross title={`Not while ${name}`} onClick={() => { const l = refs.filter(x => x !== r); onChange(l.length ? l : null); }} /></span>; })}
    {!api.readOnly && more.length > 0 && <Pick label={`${label}: or while another state is active`} pale value="" options={[['', 'or…'], ...more]} onPick={k => { const r = stateOf(project, path, k); if (r) onChange([...refs, r]); }} />}</span>;
}
/** One row: always, or while. `also`: what else can be chosen here, such as a scene. */
export function While({ project, path, refs, also = [], value = '', title, onChange, onAlso, children }: { project: Project; path: GraphPath; refs: readonly StateRef[] | undefined; also?: [string, string][]; value?: string; title: string; onChange: (refs: StateRef[] | null) => void; onAlso?: (v: string) => void; children?: ReactNode }) {
  return <div className="row while"><span className="k" title={title}>While</span>{refs?.length ? <States project={project} path={path} refs={refs} label="While" onChange={onChange} />
    : <Pick label="While" value={value} pale={!value} options={[['', 'always'], ...(value && !also.some(o => o[0] === value) ? [[value, `${value} (gone)`] as [string, string]] : []), ...also, ...stateOptions(project, path)]} onPick={v => { const r = stateOf(project, path, v); if (r) onChange([r]); else onAlso?.(v); }} />}{children}</div>;
}

const HOW = [['Show', 'shown', 'Only then it is there'], ['Enabled', 'works', 'It is always there. Only then a finger does something']] as const;
/** Which of its two switches follows a state. */
export const heldBy = (node: GraphNode): 'Show' | 'Enabled' | undefined => HOW.map(h => h[0]).find(k => { const v = own(node.in, k); return !!v && 'states' in v; });
export const canWait = (pins: readonly PinSpec[]): boolean => HOW.every(([k]) => pins.some(p => p.name === k && p.kind === 'switch'));
/** For one thing of a puck UI: when, and what then. */
export function WhileOf({ project, path, id, node }: { project: Project; path: GraphPath; id: Id; node: GraphNode }) {
  const api = useApi(), pin = heldBy(node), held = pin && own(node.in, pin), refs = held && 'states' in held ? held.states : undefined, set = (name: string, input: InputValue | null) => ({ do: 'setInput' as const, graph: path, id, name, input });
  if (!pin && !statesFor(project, path).length) return null;
  return <While project={project} path={path} refs={refs} title="In which state it is there. Without a channel, and without a wire" onChange={r => api.send([set(pin ?? 'Show', r && { states: r })])}>
    {pin && <span className="seg" role="group" aria-label="What happens in this state">{HOW.map(([k, word, says]) => <button key={k} type="button" className={k === pin ? 'on' : ''} aria-pressed={k === pin} title={says} disabled={api.readOnly} onClick={() => { if (k !== pin) api.send([set(pin, null), set(k, { states: refs! })]); }}>{word}</button>)}</span>}
  </While>;
}
