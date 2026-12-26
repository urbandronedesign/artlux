// Which model a node shows, and a line for each of its parts: what model-parts.tsx shows, without the page.
import type { GraphNode, GraphPath, Id, Project } from '@artlux/ix-contracts';
import { graphAt } from './model.ts';

export const FILE = 'artlux/model-file@1', PARTS = 'artlux/model-parts@1';
export const DRAWING = 'artlux/svg-file@1';
/** The model that a node shows: its own file, or what comes over the first wires of things. A block in between hides it. */
export function modelFile(p: Project, path: GraphPath, id: Id): string {
  const g = graphAt(p, path);
  for (let at: Id | undefined = id, i = 0; g && at && i < 8; i++) {
    const n: GraphNode | undefined = g.nodes[at]; if (n?.use === FILE) return typeof n.set?.File === 'string' ? n.set.File : '';
    at = g.wires.find(w => w.to[0] === at && w.to[1] === 'Entities')?.from[0];
  }
  return '';
}
/** `Words` with a line for each part that has none yet. */
export function withLines(words: string, names: readonly string[]): string {
  const had = new Set(words.split('\n').map(l => l.split(':')[0]!.trim().toLowerCase())), more = names.filter(n => !had.has(n.toLowerCase())).map(n => `${n}: `);
  return [...(words.trim() ? [words.replace(/\n+$/, '')] : []), ...more].join('\n');
}
