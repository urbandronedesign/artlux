// 20,000 edits, mostly near to right, some nonsense. Whatever is accepted must save, open again the same, and be undone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { libraryPins, LIBRARY } from '@artlux/ix-contracts';
import type { Edit, Graph, Machine, Project } from '@artlux/ix-contracts';
import { applyEdits, createHistory, did, openProject, pinsOfNode, redo, saveProject, undo } from '../src/index.ts';
import { freeze, project, sortWires } from './help.ts';

function dice(seed: number) {
  const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const int = (n: number) => Math.floor(next() * n);
  const of = <T>(list: readonly T[], miss?: T): T => (!list.length || (miss !== undefined && next() < 0.06) ? miss as T : list[int(list.length)]!);
  return { next, int, of };
}
type Dice = ReturnType<typeof dice>;

const IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'water', 'rest', 'a1', 'hour', '__proto__', 'x.y', 'constructor'] as const;
const NAMES = ['one', 'two', 'start', 'finished', 'State', 'Strip', 'Wall', 'Film 1', 'go', 'toString', ''] as const;
const KINDS = ['number', 'switch', 'colour', 'content', 'picture', 'text', 'event', 'list'] as const;

function paths(p: Project): [string, Graph][] {
  return [['root', p.root], ...Object.values(p.blocks).map(b => [`block:${b.id}`, b.graph] as [string, Graph]), ...Object.values(p.pucks).map(b => [`puck:${b.id}`, b.graph] as [string, Graph])];
}

function edit(p: Project, r: Dice): Edit {
  const [graph, g] = r.of(paths(p)), nodes = Object.keys(g.nodes), id = r.of(nodes, 'zz'), newId = () => r.of(IDS) + (r.next() < 0.6 ? String(r.int(30)) : '');
  const channels = Object.keys(p.channels), channel = () => r.of(channels, 'zz'), outputs = Object.keys(p.room.outputs);
  const automata = paths(p).flatMap(([path, gr]) => Object.entries(gr.nodes).filter(([, n]) => n.machine).map(([nid, n]) => ({ path, gr, nid, n })));
  const au = r.of(automata, { path: 'root', gr: p.root, nid: 'zz', n: { use: 'automata', at: [0, 0] as [number, number], machine: { first: '', states: {}, arrows: [] } as Machine } });
  let m: Machine = au.n.machine!;
  const inside: string[] = [];
  while (r.next() < 0.3) {
    const deeper = Object.entries(m.states).filter(([, s]) => s.inside);
    if (!deeper.length) break;
    const [sid, s] = r.of(deeper);
    inside.push(sid); m = s.inside!;
  }
  const machine = { graph: au.path, node: au.nid, inside };
  const states = Object.keys(m.states), state = () => r.of(states, 'zz'), arrows = m.arrows.map(a => a.id), arrow = () => r.of(arrows, 'zz');
  const blocks = Object.entries(au.gr.nodes).filter(([, n]) => n.use.startsWith('block:')).map(([nid]) => nid);
  const cond = () => ({ all: [{ channel: channel(), op: r.of(['is', 'above'] as const), value: r.of([1, true, 'x']) }] });
  const when = () => r.of<any>([{ word: r.of(NAMES) }, { after: r.of([0, 100]) }, { block: 'finished' }, { states: 'finished' }, { value: cond() }]);
  const pins = () => Array.from({ length: r.int(3) }, () => ({ name: r.of(NAMES), kind: r.of(KINDS) }));
  const as = r.of(['block', 'puck'] as const), parts = Object.keys(as === 'block' ? p.blocks : p.pucks), part = () => r.of(parts, 'zz');
  const uses = [...Object.keys(LIBRARY), ...Object.keys(p.blocks).map(b => `block:${b}`), ...Object.keys(p.blocks).map(b => `block:${b}`), 'puck:menu', 'in', 'out', 'automata'];
  const at = (): [number, number] => [r.int(500), r.next() < 0.02 ? NaN : -0];
  const wire = () => {
    const ends = (side: 'in' | 'out') => nodes.flatMap(n => (pinsOfNode(p, graph, n, libraryPins)?.[side] ?? []).map(x => ({ n, pin: x.name, kind: x.kind })));
    const from = r.of(ends('out'), { n: 'zz', pin: 'x', kind: 'number' }), all = ends('in');
    const to = r.of(r.next() < 0.8 ? all.filter(x => x.kind === from.kind) : all, { n: 'zz', pin: 'x', kind: 'number' });
    return { graph, from: [from.n, from.pin] as [string, string], to: [to.n, to.pin] as [string, string] };
  };
  const existing = () => r.of(g.wires, { from: ['zz', 'x'], to: ['zz', 'y'] });
  const kinds: (() => Edit)[] = [
    () => { const use = r.of(uses); return { do: 'addNode', graph, id: newId(), node: { use, at: at(), ...(use === 'automata' ? { machine: { first: 's', states: { s: { name: 'S', at: [0, 0] as [number, number] } }, arrows: [] } } : {}), ...(use === 'artlux/dial@1' ? { set: { Channel: channel() } } : {}) } }; },
    () => ({ do: 'removeNode', graph, id }),
    () => ({ do: 'moveNode', graph, id, at: at() }),
    () => ({ do: 'renameNode', graph, id, name: r.of(NAMES) }),
    () => ({ do: 'setPuck', graph, id: r.next() < 0.5 ? 'puck' : id, puck: r.of([1, 2, null]) }),
    () => { const spec = pinsOfNode(p, graph, id, libraryPins)?.set?.[0]; return { do: 'setSetting', graph, id, name: spec?.name ?? 'x', value: spec?.kind === 'number' ? r.int(100) : spec?.kind === 'content' ? r.of(['a.mp4', null]) : r.of(['wall', 'hour', 'table']) }; },
    () => ({ do: 'setInput', graph, id, name: r.of(pinsOfNode(p, graph, id, libraryPins)?.in.map(x => x.name) ?? [], 'zz'), input: r.of<any>([null, { value: r.int(9) }, { value: null }, { channel: channel() }]) }),
    () => ({ do: 'connect', ...wire() }),
    () => ({ do: 'connect', ...wire() }),
    () => { const w = existing(); return { do: 'disconnect', graph, from: w.from as [string, string], to: w.to as [string, string] }; },
    () => ({ do: 'addState', machine, id: newId(), state: { name: r.of(NAMES), at: at(), ...(r.next() < 0.3 ? { play: r.of(blocks, 'zz') } : {}), ...(r.next() < 0.2 ? { inside: { first: '', states: {}, arrows: [] } } : {}), ...(r.next() < 0.2 ? { sets: [{ channel: channel(), add: 1 }] } : {}) } }),
    () => ({ do: 'changeState', machine, id: state(), change: r.of<any>([{ name: 'n' }, { at: at() }, { end: r.of([true, null]) }, { play: r.of([...blocks, null], 'zz') }, { inside: r.of<any>([null, { first: '', states: {}, arrows: [] }]) }, { sets: r.of<any>([null, [{ channel: channel(), to: 1 }]]) }]) }),
    () => ({ do: 'removeState', machine, id: state() }),
    () => ({ do: 'setFirst', machine, id: state() }),
    () => ({ do: 'addArrow', machine, arrow: { id: newId(), from: state(), to: state(), when: when(), ...(r.next() < 0.1 ? { if: cond() } : {}) }, ...(r.next() < 0.3 ? { before: arrow() } : {}) }),
    () => ({ do: 'changeArrow', machine, id: arrow(), change: r.of<any>([{ to: state() }, { from: state() }, { when: when() }, { if: r.of<any>([null, cond()]) }]) }),
    () => ({ do: 'moveArrow', machine, id: arrow(), before: r.next() < 0.3 ? null : arrow() }),
    () => ({ do: 'removeArrow', machine, id: arrow() }),
    () => ({ do: 'addPart', as, part: { format: 1, id: newId(), name: 'P', inputs: pins(), outputs: pins(), graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [9, 9] } }, wires: [] } } }),
    () => ({ do: 'removePart', as, id: part() }),
    () => ({ do: 'renamePart', as, id: part(), name: r.of(NAMES) }),
    () => ({ do: 'setPins', as, id: part(), ...(r.next() < 0.5 ? { inputs: pins() } : { outputs: pins() }) }),
    () => { const side = r.of(['in', 'out'] as const), x = (as === 'block' ? p.blocks : p.pucks)[part()]; return { do: 'renamePin', as, id: x?.id ?? 'zz', side, from: r.of((side === 'in' ? x?.inputs : x?.outputs)?.map(q => q.name) ?? [], 'zz'), to: r.of(NAMES) }; },
    () => ({ do: 'renameWord', graph: au.path, node: au.nid, from: r.of(au.n.machine!.arrows.flatMap(a => ('word' in a.when ? [a.when.word] : [])), 'zz'), to: r.of(NAMES) }),
    () => { const kind = r.of(['number', 'switch', 'content', 'colour'] as const); return { do: 'setChannel', id: r.next() < 0.5 ? channel() : newId(), channel: { name: `c/${r.int(20)}`, kind, start: { number: 1, switch: false, content: null, colour: { r: 0, g: 0, b: 0 } }[kind], of: r.of(['table', 'puck'] as const), write: 'all' } }; },
    () => ({ do: 'removeChannel', id: channel() }),
    () => ({ do: 'setOutput', id: r.next() < 0.5 ? r.of(outputs, 'zz') : newId(), output: r.of<any>([{ kind: 'screen', name: 'S', width: 9, height: 9 }, { kind: 'strip', name: 'L', count: 3, host: '', universe: 0, channel: r.of([1, 511, 600]), order: 'rgb', protocol: 'sacn' }]) }),
    () => ({ do: 'removeOutput', id: r.of(outputs, 'zz') }),
  ];
  return r.of(kinds)();
}

test('20,000 random edits', () => {
  const r = dice(7), start = project(), accepted = new Map<string, number>();
  let count = 0;
  let h = createHistory(start);
  for (let i = 0; i < 20000; i++) {
    // Now and then from the start again, so the project neither empties nor grows without end.
    if (i % 1500 === 0) h = createHistory(start);
    const before = h.now, e = freeze(edit(before, r));
    const res = applyEdits(before, [e], libraryPins);
    if (!res.ok) {
      assert.ok(res.reason && !res.reason.startsWith('This edit is not well formed'), `${res.reason}: ${JSON.stringify(e)}`);
      continue;
    }
    const after = freeze(res.project);
    accepted.set(e.do, (accepted.get(e.do) ?? 0) + 1);
    h = did(h, after);
    if (after === before) continue;
    assert.equal(undo(h).now, before);
    assert.equal(redo(undo(h)).now, after);
    // Opening also checks the whole project.
    const files = saveProject(after);
    const opened = openProject(files);
    assert.ok(opened.ok, `${opened.ok ? '' : opened.reason} after ${JSON.stringify(e)}`);
    assert.ok(isDeepStrictEqual(sortWires(opened.project), sortWires(after)), `not the same after ${JSON.stringify(e)}`);
    if (count++ % 4 === 0) assert.deepEqual(saveProject(opened.project), files);
  }
  // A kind of edit that is never accepted is not tested by this.
  assert.equal(accepted.size, 27, JSON.stringify([...accepted]));
});
