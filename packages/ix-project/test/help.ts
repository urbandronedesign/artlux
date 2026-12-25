import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, checkProject } from '../src/index.ts';

/** Saving sorts the wires: compare projects without their order. */
export function sortWires(p: Project): Project {
  const q: Project = JSON.parse(JSON.stringify(p));
  for (const g of [q.root, ...Object.values(q.blocks).map(b => b.graph), ...Object.values(q.pucks).map(b => b.graph)]) g.wires.sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
  return q;
}
export function freeze<T>(v: T): T {
  if (typeof v === 'object' && v !== null && !Object.isFrozen(v)) { Object.freeze(v); for (const x of Object.values(v)) freeze(x); }
  return v;
}
/** The fixture shares some objects between its parts and between calls: take a copy that shares nothing. */
const copy = (): Project => JSON.parse(JSON.stringify(autumn()));
export const project = (): Project => freeze(copy());
export function ok(p: Project, ...edits: Edit[]): Project {
  const r = applyEdits(p, freeze(edits), libraryPins);
  assert.ok(r.ok, r.ok ? '' : r.reason);
  return freeze(r.project);
}
export function refused(p: Project, edit: Edit, reason: RegExp): void {
  const r = applyEdits(p, [edit], libraryPins);
  assert.ok(!r.ok, `accepted: ${JSON.stringify(edit)}`);
  assert.match(r.reason, reason);
}
export const problems = (p: Project, has?: (f: string) => boolean) => checkProject(p, libraryPins, has);
/** A broken copy, made by hand as a text editor would. */
export function broken(change: (p: any) => void): Project { const p: any = copy(); change(p); return freeze(p); }
export const wire = (p: Project, graph: string, from: string, to: string) => {
  const g = graph === 'root' ? p.root : graph.startsWith('block:') ? p.blocks[graph.slice(6)]!.graph : p.pucks[graph.slice(5)]!.graph;
  return g.wires.some(w => w.from.join('.') === from && w.to.join('.') === to);
};
