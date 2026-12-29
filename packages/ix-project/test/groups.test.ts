import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Edit, Pin, Project } from '@artlux/ix-contracts';
import { applyEdits, extractBlock, openProject, pinsOfNode, saveProject } from '../src/index.ts';
import { libraryPins } from '@artlux/ix-contracts';
import { ok, project } from './help.ts';

const set = (outputs: Pin[], id = 'grp'): Edit => ({ do: 'setPins', as: 'block', id, outputs });
const num = (name: string, group?: string): Pin => ({ name, kind: 'number', ...(group !== undefined && { group }) });
/** A block with four outputs, wired into four nodes. */
const piece = (group?: string): Project => ok(project(),
  { do: 'addPart', as: 'block', part: { format: 1, id: 'grp', name: 'Hands', inputs: [], outputs: ['A', 'B', 'C', 'D'].map(n => num(n, n === 'D' ? undefined : group)), graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [200, 0] } }, wires: [] } } },
  { do: 'addNode', graph: 'root', id: 'hands', node: { use: 'block:grp', at: [0, 900] } },
  ...['A', 'B', 'C', 'D'].flatMap((n): Edit[] => [{ do: 'addNode', graph: 'root', id: `m${n}`, node: { use: 'artlux/multiply@1', at: [300, 900] } }, { do: 'connect', graph: 'root', from: ['hands', n], to: [`m${n}`, 'A'] }]));

test('groups are written, saved and read again, and take no wire away', () => {
  const p = piece(), q = ok(p, set([num('A', 'Left'), num('B', 'Left'), num('C'), num('D')]));
  assert.deepEqual(q.root.wires, p.root.wires);
  const r = openProject(saveProject(q)); assert.ok(r.ok); assert.deepEqual(r.project.blocks.grp!.outputs, q.blocks.grp!.outputs);
  assert.deepEqual(pinsOfNode(r.project, 'root', 'hands', libraryPins)!.out.map(x => x.group), ['Left', 'Left', undefined, undefined]);
  assert.equal(ok(q, { do: 'renamePin', as: 'block', id: 'grp', side: 'out', from: 'A', to: 'Z' }).blocks.grp!.outputs[0]!.group, 'Left');
});
test('a name of nothing, or of a mile, is refused', () => {
  for (const g of ['', '  ', 'x'.repeat(61)]) assert.ok(!applyEdits(piece(), [set([num('A', g)])], libraryPins).ok);
});
test('a patch made of nodes that hear many wires of one node has them as a group', () => {
  const made = (p: Project) => { const e = extractBlock(p, 'root', ['mA', 'mB', 'mC', 'mD'], 'made', 'Made'); assert.ok(Array.isArray(e)); return ok(p, ...e).blocks.made!; };
  assert.deepEqual(made(piece()).inputs.map(x => x.group), ['Hands', 'Hands', 'Hands', 'Hands']);
  assert.deepEqual(made(piece('Left')).inputs.map(x => x.group), ['Left', 'Left', 'Left', undefined]);
});
