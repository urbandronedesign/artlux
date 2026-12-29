// The check of the document and the edits answer as the runtime does: patches that feed each other are no loop when their nodes are none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { GraphNode, Part, Project } from '@artlux/ix-contracts';
import { applyEdits } from '../src/apply.ts';
import { checkProject } from '../src/check.ts';
import { extractBlock } from '../src/clip.ts';
import { valueLoops } from '../src/loops.ts';

const n = (use: string, x = 0): GraphNode => ({ use: use === 'in' || use === 'out' ? use : `artlux/${use}@1`, at: [x, 0] });
const w = (list: string) => list.split(';').map(s => { const [a, b] = s.trim().split(' > ').map(p => p.split('.') as [string, string]); return { from: a!, to: b! }; });
const two = (id: string): Part => ({ format: 1, id, name: id, inputs: [{ name: 'a', kind: 'number' }, { name: 'b', kind: 'number' }], outputs: [{ name: 'x', kind: 'number' }, { name: 'y', kind: 'number' }], graph: { nodes: { in: n('in'), out: n('out'), one: n('add'), ten: n('add') }, wires: w('in.a > one.A; one.Result > out.x; in.b > ten.A; ten.Result > out.y') } });
const project = (nodes: Record<string, GraphNode>, wires: string, blocks: Record<string, Part> = {}): Project => ({ format: 1, name: 'P', root: { nodes, wires: w(wires) }, blocks, pucks: {}, channels: {}, room: { format: 1, outputs: {} } });
const bad = (p: Project) => checkProject(p, libraryPins).filter(x => /loop/.test(x.text));

test('patches that feed each other pass, a real loop through them does not', () => {
  const blocks = { p: two('p'), q: two('q') }, nodes = { p: { use: 'block:p', at: [0, 0] as [number, number] }, q: { use: 'block:q', at: [200, 0] as [number, number] } };
  const fine = project(nodes, 'p.x > q.a; q.x > p.b', blocks), real = project(nodes, 'p.x > q.a; q.x > p.a', blocks);
  assert.deepEqual(valueLoops(fine, 'root', libraryPins), []); assert.deepEqual(bad(fine), []);
  assert.deepEqual(valueLoops(real, 'root', libraryPins), [['p', 'q']]); assert.match(bad(real)[0]!.text, /FrameDelay/);
});
test('a patch may be made of nodes that the others feed both ways, and the edit is taken', () => {
  // a > m > b > k: {a, b} as one patch and {m, k} as another feed each other.
  const flat = project({ a: n('add', 0), m: n('add', 200), b: n('add', 400), k: n('add', 600) }, 'a.Result > m.A; m.Result > b.A; b.Result > k.A');
  let p = flat;
  for (const [ids, name] of [[['a', 'b'], 'first'], [['m', 'k'], 'second']] as const) {
    const edits = extractBlock(p, 'root', [...ids], name, name); assert.ok(Array.isArray(edits), JSON.stringify(edits));
    const r = applyEdits(p, edits, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); p = r.project;
  }
  assert.deepEqual(bad(p), []); assert.equal(p.root.wires.length, 3);
});
