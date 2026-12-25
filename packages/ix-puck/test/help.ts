import type { GraphNode, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { thingsOf, turned } from '../src/layout.ts';
import type { Thing, Where } from '../src/layout.ts';

/** The test project with these nodes, and only these, on the page *Menu* of its puck UI. */
export function withNodes(nodes: Record<string, Partial<GraphNode> & { use: string }>): Project {
  const p = autumn(), g = p.pucks.menu!.graph;
  for (const [id, n] of Object.entries(g.nodes)) if (/button|dial/.test(n.use)) delete g.nodes[id];
  g.wires = g.wires.filter(w => g.nodes[w.from[0]] && g.nodes[w.to[0]]);
  Object.entries(nodes).forEach(([id, n], i) => { g.nodes[id] = { at: [0, 400 + i * 96], ...n, use: `artlux/${n.use}@1` }; });
  return p;
}
export const things = (p: Project, page = 'Menu') => thingsOf(p, p.pucks.menu!.graph, page);
export const NAMES = ['Start', 'Light', 'A rather long name for a button', 'Back', 'Où sommes-nous maintenant ?', 'Next', 'Donaudampfschifffahrtsgesellschaft', 'Map', 'x', 'Tell me more', 'Close', 'Music'];
export const buttons = (n: number, more: Partial<GraphNode> = {}) => withNodes(Object.fromEntries(NAMES.slice(0, n).map((name, i) => [`b${i}`, { use: 'button', name, ...more }])));
/** How far the worst corner of it stands from the edge of the table, below 0: outside. */
export const room = (t: Thing, w: Where) => Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const p = turned({ x: t.x + i! * t.w / 2, y: t.y + j! * t.h / 2 }, w.angle), x = w.at.x + p.x, y = w.at.y + p.y; return Math.min(x, y, w.w - x, w.h - y); }));
