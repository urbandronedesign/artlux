// The page Code: a pin that gets another name takes its wires and its value with it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryPins, STARTERS } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits } from '@artlux/ix-project';
import { codeNodes, isWired, movePins } from '../src/code.ts';

const make = (edits: Edit[], p: Project): Project => { const r = applyEdits(p, edits, libraryPins); assert.ok(r.ok, JSON.stringify(r)); return r.project; };
const add = (id: string, use: string, set?: object, more?: object): Edit => ({ do: 'addNode', graph: 'root', id, node: { use: `artlux/${use}@1`, at: [0, 0], ...(set && { set }), ...more } as never });
const pins = (inputs: object[], outputs: object[] = [], events: string[] = []) => JSON.stringify({ inputs, outputs, events });
const wire = (a: [string, string], b: [string, string]): Edit => ({ do: 'connect', graph: 'root', from: a, to: b });
const wires = (p: Project) => p.root.wires.map(w => `${w.from.join('.')} > ${w.to.join('.')}`);
const bare: Project = { ...autumn(), root: { nodes: {}, wires: [] } };

test('an input takes its wire along, and another its value', () => {
  const one = pins([{ name: 'Size', kind: 'number', value: 1 }, { name: 'Speed', kind: 'number', value: 1 }]), two = one.replace('Size', 'Large').replace('Speed', 'Pace');
  const p = make([add('lfo', 'lfo'), add('own', 'three', { Pins: one, Code: STARTERS['3D'].code }), { do: 'setInput', graph: 'root', id: 'own', name: 'Speed', input: { value: 4 } }, wire(['lfo', 'Wave'], ['own', 'Size'])], bare);
  const q = make([{ do: 'setSetting', graph: 'root', id: 'own', name: 'Pins', value: two }, ...movePins(p, 'root', 'own', [{ side: 'input', from: 'Size', to: 'Large' }, { side: 'input', from: 'Speed', to: 'Pace' }])], p);
  assert.deepEqual(wires(q), ['lfo.Wave > own.Large']); assert.deepEqual(q.root.nodes.own!.in, { Pace: { value: 4 } });
});
test('an output of many wires: the order in the list it goes to stays', () => {
  const one = pins([], [{ name: 'Height', kind: 'number' }]), code = STARTERS['2D'].code;
  const p = make([add('a', 'circle'), add('own', 'three', { Pins: one, Code: code }), add('b', 'circle'), add('sheet', 'renderer-2d'), add('damp', 'damper'), wire(['a', 'Layer'], ['sheet', 'Layers']), wire(['b', 'Layer'], ['sheet', 'Layers']), wire(['own', 'Height'], ['a', 'Radius']), wire(['own', 'Height'], ['damp', 'Input'])], bare);
  const q = make([{ do: 'setSetting', graph: 'root', id: 'own', name: 'Pins', value: one.replace('Height', 'Top') }, ...movePins(p, 'root', 'own', [{ side: 'output', from: 'Height', to: 'Top' }])], p);
  assert.deepEqual(wires(q).sort(), ['a.Layer > sheet.Layers', 'b.Layer > sheet.Layers', 'own.Top > a.Radius', 'own.Top > damp.Input']);
  // The same rule for a list: the middle one stays the middle one.
  const l: Project = { ...p, root: { ...p.root, wires: [{ from: ['a', 'Layer'], to: ['sheet', 'Layers'] }, { from: ['own', 'Old'], to: ['sheet', 'Layers'] }, { from: ['b', 'Layer'], to: ['sheet', 'Layers'] }] } };
  assert.deepEqual(movePins(l, 'root', 'own', [{ side: 'output', from: 'Old', to: 'New' }]).flatMap(e => (e.do === 'connect' ? [e.from.join('.')] : [])), ['a.Layer', 'own.New', 'b.Layer']);
});
test('all codes of a piece, with the block they stand in', () => {
  const p = make([add('own', 'three'), add('sh', 'shader')], autumn());
  assert.deepEqual(codeNodes(p).map(x => x.node), ['own', 'sh']); assert.deepEqual(movePins(p, 'root', 'gone', [{ side: 'input', from: 'a', to: 'b' }]), []);
});
test('two pins that change names with each other; what is wired', () => {
  const p = make([add('lfo', 'lfo'), add('own', 'three', { Pins: pins([{ name: 'A', kind: 'number', value: 1 }, { name: 'B', kind: 'number', value: 1 }]), Code: STARTERS['3D'].code }), wire(['lfo', 'Wave'], ['own', 'A']), { do: 'setInput', graph: 'root', id: 'own', name: 'B', input: { value: 7 } }], bare);
  assert.ok(isWired(p, 'root', 'own', 'input', 'A')); assert.equal(isWired(p, 'root', 'own', 'input', 'B'), false, 'only a value'); assert.ok(isWired(p, 'root', 'lfo', 'output', 'Wave')); assert.equal(isWired(p, 'root', 'gone', 'input', 'A'), false);
  const g = p.root.nodes, by = { ...p, root: { ...p.root, nodes: { ...g, own: { ...g.own!, in: { B: { channel: 'hour' } } } } } }; assert.ok(isWired(by, 'root', 'own', 'input', 'B'), 'a channel');
  const q = make(movePins(p, 'root', 'own', [{ side: 'input', from: 'A', to: 'B' }, { side: 'input', from: 'B', to: 'A' }]), p); assert.deepEqual(q.root.wires.map(w => w.to[1]), ['B']); assert.deepEqual(q.root.nodes.own!.in?.A, { value: 7 });
});
