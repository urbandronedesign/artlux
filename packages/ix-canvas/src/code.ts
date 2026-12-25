// The code of a node, opened: *ThreeJS*, *Shader*, *ShaderMaterial*. What its page needs to know of the project, and the edits it makes. Pure.
import { SHADER, SHADER_MATERIAL } from '@artlux/ix-contracts';
import type { Edit, Id, Project, PinRef, Wire } from '@artlux/ix-contracts';
import { graphs } from '@artlux/ix-project';
import type { CanvasApi } from './api.ts';
import { hasCode } from './looks.ts';
import { graphAt, nodeName, own, partOf } from './model.ts';

export interface CodeHere { path: string; node: Id; trail: Id[] }
export type Language = 'three' | 'shader' | 'material';
export const languageOf = (use: string): Language => (use === SHADER ? 'shader' : use === SHADER_MATERIAL ? 'material' : 'three');
/** Opened with a hand: then the keys go to the text. */
let wanted = false;
export const takeKeys = (): boolean => { const w = wanted; wanted = false; return w; };
/** The one door to the page: double-click, Enter and *Open the code* come here. In the drawer, unless a half shows it already. */
export function openCode(api: CanvasApi, here: CodeHere): void {
  const v = api.view.get(); wanted = true;
  api.view.set({ code: { path: here.path, node: here.node, trail: here.trail }, ...(!v.panes.some(p => p.at === 'code') && { dock: v.dock ?? v.lastDock, docked: 'code', dockSize: roomFor(v.dockSize, api.small) }) });
}
export const roomFor = (s: { bottom: number; side: number }, small: boolean) => ({ bottom: Math.max(s.bottom, small ? 280 : 360), side: Math.max(s.side, small ? 320 : 460) });

export interface CodeNode { path: string; node: Id; name: string }
/** All that have a code, the main canvas first. */
export const codeNodes = (p: Project): CodeNode[] => graphs(p).flatMap(({ path, graph }) => Object.keys(graph.nodes).sort().filter(id => hasCode(graph.nodes[id]!.use)).map(node => ({ path, node, name: `${path === 'root' ? '' : `${partOf(p, path)?.name ?? '?'} › `}${nodeName(p, graph.nodes[node]!, node)}` })));

export interface Renamed { side: 'input' | 'output' | 'event'; from: string; to: string }
/** Pins have other names: their wires and their values go with them. `p`: before the edits that rename them; these come after those, in the same step. All at once, so that two may change their names with each other. */
export function movePins(p: Project, path: string, id: Id, list: readonly Renamed[]): Edit[] {
  const g = graphAt(p, path), n = own(g?.nodes, id), edits: Edit[] = [], on = (input: boolean) => new Map(list.filter(r => (r.side === 'input') === input && r.from !== r.to).map(r => [r.from, r.to])), ins = on(true), outs = on(false);
  if (!g || !n || !(ins.size + outs.size)) return edits;
  const from = (w: Wire): PinRef => (w.from[0] === id ? [id, outs.get(w.from[1]) ?? w.from[1]] : w.from), to = (w: Wire): PinRef => (w.to[0] === id ? [id, ins.get(w.to[1]) ?? w.to[1]] : w.to);
  // Into an input of many wires their order counts: all of them are taken off and put back one after the other.
  const into = new Set(g.wires.filter(w => from(w)[1] !== w.from[1] || to(w)[1] !== w.to[1]).map(w => JSON.stringify(w.to))), all = g.wires.filter(w => into.has(JSON.stringify(w.to)));
  for (const w of all) edits.push({ do: 'disconnect', graph: path, from: w.from, to: w.to });
  const values = [...ins].flatMap(([a, b]) => { const v = own(n.in, a); return v ? [[a, b, v] as const] : []; });
  for (const [a] of values) edits.push({ do: 'setInput', graph: path, id, name: a, input: null });
  for (const [, b, v] of values) edits.push({ do: 'setInput', graph: path, id, name: b, input: v });
  // Last: a value that is set takes the wire of its input away.
  for (const w of all) edits.push({ do: 'connect', graph: path, from: from(w), to: to(w) });
  return edits;
}
/** Does something arrive at this input, or leave this output or event? A channel counts, and one of a puck. */
export function isWired(p: Project, path: string, id: Id, side: Renamed['side'], name: string): boolean {
  const g = graphAt(p, path), v = side === 'input' ? own(own(g?.nodes, id)?.in, name) : undefined;
  return (!!v && 'channel' in v) || !!g?.wires.some(w => { const end = side === 'input' ? w.to : w.from; return end[0] === id && end[1] === name; });
}
