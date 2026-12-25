// Which help there is, in which order, and what one sees first of it. Pure.
import { SHELVES } from '@artlux/ix-contracts';
import type { HelpPatch, Lesson } from '@artlux/ix-contracts';
import { graphs } from '@artlux/ix-project';
import { bounds, clamp, nodeBox } from './geometry.ts';
import { lookOf } from './looks.ts';
import { family, graphAt, kindName, own, trailTo } from './model.ts';
import type { Place } from './model.ts';

type Patches = Readonly<Record<string, HelpPatch>>;
/** A part of the project has the help of its kind. */
export const helpKey = (use: string): string => /^(?:new )?(block|puck|channel)(?::|$)/.exec(use)?.[1] ?? (use === 'in' || use === 'out' ? 'block' : use);
const PARTS: Record<string, string> = { block: 'Block', puck: 'Puck UI', channel: 'Channel' };
export const helpName = (key: string): string => own(PARTS, key) ?? kindName(key);
export const markOf = (key: string) => (key === 'block' || key === 'puck' ? key : key === 'channel' ? 'value' : family(key));
/** What there is, by shelf, in the one order. */
export function helpShelves(patches: Patches): { name: string; keys: string[] }[] {
  const seen = new Set<string>(), fresh = (l: string[]) => l.filter(k => own(patches, k) && !seen.has(k) && !!seen.add(k)), l = SHELVES.map(s => ({ name: s.name, keys: fresh(s.groups.flatMap(g => g.uses.map(helpKey))) }));
  return [...l, { name: 'More', keys: fresh(Object.keys(patches).sort()) }].filter(s => s.keys.length);
}
/** Two halves in a small place: beside each other or one over the other, whatever leaves the patch larger. `box`: all of the patch. */
export function arrange(box: { w: number; h: number }, w: number, h: number, /** The least that what stands beside it can be used at. */ least: { w: number; h: number } = { w: 360, h: 230 }): { stack: boolean; split: number } {
  const { w: wide, h: high } = least, HEAD = 28, M = 28, z = (w: number, h: number) => Math.min(1, (w - M) / box.w, (h - HEAD - M) / box.h), beside = z(w - wide, h), under = z(w, h - high);
  const stack = beside < 0.72 && under > beside + 0.04, all = stack ? h : w, other = stack ? high : wide, want = stack ? box.h * Math.min(0.9, z(w, 1e6)) + M + HEAD : box.w * Math.min(0.9, z(1e6, h)) + M;
  return { stack, split: clamp(clamp(want, all * 0.4, all - other) / all, 0.2, 0.8) };
}
/** The page around a puck is touched, and so is the table: that needs more than a picture. */
function leastOf(patch: HelpPatch, at: Place['at']): { w: number; h: number } {
  const l = Object.values(patch.project.room.outputs), count = (kind: string) => l.filter(o => o.kind === kind).length;
  return at === 'look' ? { w: 330, h: 230 } : at === 'puck' ? { w: 400, h: 300 } : at === 'table' ? { w: 330, h: 270 } : { w: 330, h: 80 + (count('table') ? 220 : count('screen') ? 150 : 0) + count('strip') * 62 };
}
/** The picture that this patch is about: one that no other node takes; of several, the last to the right. */
function pictureOf(p: HelpPatch['project']): string | undefined {
  const { nodes, wires } = p.root, taken = new Set(wires.map(w => w.from[0]));
  return Object.keys(nodes).filter(id => lookOf(nodes[id]!) && !taken.has(id)).sort((a, b) => nodes[b]!.at[0] - nodes[a]!.at[0])[0];
}
/** What stands beside the canvas, and which graph is open first. */
export function helpView(patch: HelpPatch): { graph: Place; beside: Place; /** Open in the designer. */ part: string | undefined; /** All of that graph. */ box: { w: number; h: number }; least: { w: number; h: number }; /** It is about channels: they are open from the start. */ channels: boolean } {
  const p = patch.project, path = (patch.use !== undefined && graphs(p).find(g => Object.values(g.graph.nodes).some(n => n.use === patch.use))?.path) || 'root', table = patch.show === 'table' && Object.values(p.room.outputs).every(o => o.kind === 'table');
  const g = graphAt(p, path), box = g && bounds(Object.keys(g.nodes).map(id => nodeBox(p, path, g, id)));
  // Without any output the page of the outputs would be empty: the picture itself then, large enough to be touched.
  const seen = patch.show !== 'puck' && !Object.keys(p.room.outputs).length ? pictureOf(p) : undefined, at = seen !== undefined ? 'look' as const : patch.show === 'puck' ? 'puck' as const : table ? 'table' as const : 'outputs' as const;
  return { box: box ?? { w: 1, h: 1 }, least: leastOf(patch, at), channels: patch.use === 'channel' || ('steps' in patch && (patch as Lesson).steps.some(s => /\bChannels\b/.test(s))), graph: { at: 'graph', trail: trailTo(p, path) ?? [] }, beside: at === 'look' ? { at, path: 'root', node: seen!, trail: [] } : { at }, part: path.startsWith('puck:') ? path.slice(5) : Object.keys(p.pucks).sort()[0] };
}
