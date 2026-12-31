// ForEach and Repeat in one edit: around nodes that are there, cut up and carried as asked, with the words that say what became of each wire.
import { COUNT, KEY, libraryPins, PART_FORMAT, REGION_LEAST, REGION_NAMES, REGION_RUNS } from '@artlux/ix-contracts';
import type { Edit, Id, Pin, PinRef, Project, RegionKind } from '@artlux/ix-contracts';
import { applyEdits, graphAt, nodeName, pinsOfNode, wrapNodes } from '@artlux/ix-project';
import { among, id as word, line, only, pin as pinWord, some } from './text.ts';

type Loose = Record<string, any>;
export const FRAMES: Record<string, RegionKind> = { makeForEach: 'each', makeRepeat: 'repeat' };
export const MAKE_FRAME = '{"do":"makeForEach","name":"Fish","nodes":["glide","box"],"split":["glide.Target"]}  (the inside runs once for each item, each run with its own memory: twenty glides, counters, buttons. nodes: ids that are there; graph: root, or "block:<id>". "split" makes an input that takes a list and gives each run one item; then wire the list into it: {"do":"connect","from":"goals.Values","to":"fish.Target"}. Everything else that is wired in goes to all runs, and what comes out is a list: what is wired already, and what "out" names. {"do":"makeRepeat","nodes":["sum"],"count":8,"carry":[{"in":"sum.A","out":"sum.Result"}]} runs a number of times, and carry gives what one round made to the next one. For plain copies of a shape no frame is needed: a list on its pin makes them)';
/** What stands before a model in every request: only that it exists. */
export const FRAME_SHORT = '{"do":"makeForEach","nodes":["glide"],"split":["glide.Target"]}  (once for each item of a list, each with its own memory; makeRepeat: n times. First find "makeForEach")';

const ref = (v: unknown): PinRef | null => { if (Array.isArray(v) && v.length === 2) return [String(v[0]), String(v[1])]; const m = typeof v === 'string' ? /^([^.\s"]+)\.(?:"(.+)"|(.+))$/s.exec(v) : null; return m ? [m[1]!, m[2] ?? m[3]!] : null; };
const same = (a: PinRef, b: PinRef) => a[0] === b[0] && a[1] === b[1];

/** `no`: says what is wrong and never comes back. `id`: a free one for a block, made from a name. */
export function makeFrame(now: Project, x: Loose, id: (name: string) => Id, no: (t: string) => never): { edits: Edit[]; said: string } {
  const kind = FRAMES[String(x.do)]!, title = REGION_NAMES[kind], graph = String(x.graph ?? 'root'), g = graphAt(now, graph) ?? no(`there is no graph ${line(graph, 80)}.`), all = Object.entries(g.nodes).map(([k, n]) => ({ id: k, name: n.name }));
  const find = (n: unknown): Id => { const t = String(n), s = t.startsWith(`${graph}/`) ? t.slice(graph.length + 1) : t; return only(s, all) ?? no(among('node', s, all)); };
  const ids = [...new Set([x.nodes ?? []].flat().map(find))]; if (!ids.length) no('"nodes" is the list of the ids that go into it.');
  const name = line(String(x.name ?? title), 60), me = typeof x.id === 'string' && /^[A-Za-z][\w-]*$/.test(x.id) && !Object.hasOwn(now.blocks, x.id) ? x.id : id(String(x.name ?? title));
  const r = wrapNodes(now, graph, ids, me, name, kind, libraryPins); if ('reason' in r) return no(`${r.reason}.`);
  const edits = [...r.edits], given = applyEdits(now, edits, libraryPins); if (!given.ok) return no(`${given.reason}.`);
  const place = edits.find(e => e.do === 'addNode' && e.graph === graph && e.node.use === `block:${me}`) as { id: Id } | undefined; if (!place) return no('it cannot be made here.');
  const inside = `block:${me}`, part = given.project.blocks[me]!, wires = part.graph.wires, inputs: Pin[] = structuredClone(part.inputs), outputs: Pin[] = structuredClone(part.outputs), more: Edit[] = [], back: Edit[] = [], kept = new Set<string>();
  const inner = (v: unknown, side: 'in' | 'out') => {
    const f = ref(v) ?? no(`${line(JSON.stringify(v) ?? '', 80)} is no pin. Write "node.Pin Name".`), node = find(f[0]); if (!ids.includes(node)) no(`${word(node)} is not one of "nodes".`);
    const l = pinsOfNode(now, graph, node, libraryPins)?.[side] ?? [], spec = l.find(y => y.name === f[1]) ?? l.find(y => y.name === only(f[1], l.map(z => ({ id: z.name })))) ?? no(`${word(node)} has no ${side === 'in' ? 'input' : 'output'} "${line(f[1], 60)}". It has: ${l.map(y => pinWord(y.name)).join(', ') || 'none'}.`);
    return { at: [node, spec.name] as PinRef, spec };
  };
  const free = (l: Pin[], want: string) => { const taken = new Set([...l.map(y => y.name), COUNT, KEY, 'Index', 'start']); let n = want; for (let i = 2; taken.has(n); i++) n = `${want} ${i}`; return n; };
  /** The input that already feeds this pin, or a new one. */
  const entry = (v: unknown, want?: string): Pin => {
    const { at, spec } = inner(v, 'in'), w = wires.find(y => same(y.to, at));
    if (w && part.graph.nodes[w.from[0]]?.use !== 'in') return no(`${word(at[0])}.${pinWord(at[1])} gets its value from ${word(w.from[0])}, inside.`);
    const had = w && inputs.find(p => p.name === w.from[1]); if (had) return Object.assign(had, { kind: spec.kind });
    const set = g.nodes[at[0]]!.in?.[at[1]], start = set && 'value' in set ? set.value : spec.value, p: Pin = { name: free(inputs, want ?? at[1]), kind: spec.kind, ...(start !== undefined && start !== null && spec.kind !== 'content' && { value: start }) };
    const door = Object.keys(part.graph.nodes).find(k => part.graph.nodes[k]!.use === 'in')!; inputs.push(p); more.push({ do: 'connect', graph: inside, from: [door, p.name], to: at }); return p;
  };
  for (const v of [x.split ?? []].flat()) { const p = inputs.find(y => y.name === v) ?? entry(v); p.edge = 'split'; }
  const renames: Edit[] = [], exit = Object.keys(part.graph.nodes).find(k => part.graph.nodes[k]!.use === 'out')!, leaves = (at: PinRef) => outputs.find(o => [...wires, ...more.flatMap(e => (e.do === 'connect' ? [e] : []))].some(w => same(w.from, at) && w.to[0] === exit && w.to[1] === o.name));
  for (const v of [x.out ?? []].flat()) { const { at, spec } = inner(v, 'out'); if (leaves(at)) continue; const o: Pin = { name: free(outputs, at[1]), kind: spec.kind }; outputs.push(o); more.push({ do: 'connect', graph: inside, from: at, to: [exit, o.name] }); }
  for (const c of [x.carry ?? []].flat() as unknown[]) {
    const { in: a, out: b, name: called } = (c ?? {}) as Loose; if (a === undefined || b === undefined) no('one of "carry" is {"in": "node.Input", "out": "node.Output"}: what comes out of a round, and where it goes in the next one.');
    const p = entry(a, called === undefined ? undefined : line(String(called), 60)), { at, spec } = inner(b, 'out'); p.edge = 'carry';
    if (p.kind !== spec.kind) no(`${pinWord(p.name)} is ${p.kind}, and ${word(at[0])}.${pinWord(at[1])} gives ${spec.kind}: what is carried has one kind.`);
    const had = leaves(at);
    if (had && had.name !== p.name) { if (outputs.some(o => o.name === p.name)) no(`two outputs would be called ${pinWord(p.name)}: give "carry" a "name".`); renames.push({ do: 'renamePin', as: 'block', id: me, side: 'out', from: had.name, to: p.name }); had.name = p.name; }
    if (had) had.edge = 'carry'; else { outputs.push({ name: p.name, kind: spec.kind, edge: 'carry' }); more.push({ do: 'connect', graph: inside, from: at, to: [exit, p.name] }); }
    // The last round gives one value and not a list: wires that a list would have lost are there again.
    for (const w of g.wires) if (same(w.from, at) && !ids.includes(w.to[0])) { back.push({ do: 'connect', graph: graph as 'root', from: [place.id, p.name], to: w.to }); kept.add(w.to[0]); }
  }
  if (more.length || renames.length || [...inputs, ...outputs].some(p => p.edge)) edits.push(...renames, { do: 'setPins', as: 'block', id: me, inputs, outputs }, ...more, ...back);
  for (const [k, v] of [[COUNT, kind === 'repeat' ? x.count : undefined], [KEY, kind === 'each' ? x.key : undefined]] as const) if (v !== undefined) { const w = ref(v); edits.push(w ? { do: 'connect', graph: graph as 'root', from: w, to: [place.id, k] } : { do: 'setInput', graph: graph as 'root', id: place.id, name: k, input: { value: v } }); }
  const of = (e?: Pin['edge']) => inputs.filter(p => p.edge === e).map(p => pinWord(p.name)), cut = of('split'), whole = of(), carried = of('carry'), lists = outputs.filter(p => p.edge !== 'carry').map(p => pinWord(p.name));
  const lost = r.lost.filter(l => ![...kept].some(k => l.endsWith(`to "${nodeName(now, g.nodes[k]!, k)}"`)));
  return { edits, said: `${title}: node ${word(place.id)}, its inside is ${inside}, made of ${some(ids.map(word), 12)}. ${cut.length ? `One item for each run: ${cut.join(', ')}.` : kind === 'each' ? `Nothing is cut up yet, so it runs once: name an input with "split", and wire a list into it.` : ''}${whole.length ? ` The same for all runs: ${whole.join(', ')}.` : ''}${carried.length ? ` From round to round: ${carried.join(', ')}.` : ''}${lists.length ? ` It gives lists: ${lists.join(', ')}.` : outputs.length ? '' : ' Nothing comes out of it yet: name it with "out".'} Inside, the node in also gives Index (the first is 0), Count and start.${lost.length ? ` These wires are gone, because a list does not fit there: ${lost.join('; ')}.` : ''}` };
}
/** What makeFrame would call the input that cuts up this pin, and its node: asked of it, so that what is said and what is made cannot differ. Null: no frame goes around it. */
export function splitName(now: Project, graph: string, node: string, pin: string, name: string, id: (name: string) => Id): [node: Id, pin: string] | null {
  const stop = Symbol(), x = { do: 'makeForEach', name, graph, nodes: [node], split: [`${node}.${/^[\w+*-]+$/.test(pin) ? pin : `"${pin}"`}`] };
  try {
    const made = applyEdits(now, makeFrame(now, x, id, () => { throw stop; }).edits, libraryPins); if (!made.ok) return null;
    for (const [k, n] of Object.entries(graphAt(made.project, graph)?.nodes ?? {})) {
      const part = n.use.startsWith('block:') && !graphAt(now, graph)?.nodes[k] ? made.project.blocks[n.use.slice(6)] : undefined, wire = part?.graph.wires.find(w => w.to[0] === node && w.to[1] === pin && part.graph.nodes[w.from[0]]?.use === 'in');
      if (wire) return [k, wire.from[1]];
    }
    return null;
  } catch (e) { if (e === stop) return null; throw e; }
}
/** A frame written with addPart: only its kind is needed. */
export function wholeFrame(part: Loose): void {
  if (part.region === undefined) return;
  if (typeof part.region === 'string') part.region = { kind: ({ foreach: 'each', repeat: 'repeat' } as Record<string, string>)[part.region.toLowerCase()] ?? part.region };
  if (typeof part.region !== 'object' || part.region === null) return;
  part.region.size ??= [...REGION_LEAST]; part.format = PART_FORMAT;
}
export const FRAME_TEXT = `FRAMES makeForEach {name, nodes: [ids], graph?, split?: ["node.Pin"], out?: ["node.Pin"], key?: "node.List"}, makeRepeat {name, nodes, graph?, count, split?, out?, carry?: [{in: "node.Pin", out: "node.Pin", name?}]} put nodes that are there into a frame which runs its inside many times: ForEach once for each item, Repeat count times. ${REGION_RUNS} runs at most. A frame is a block node whose part has "region": {"kind": "each" | "repeat"}. Its inputs may have "edge": "split" (a list is cut up, one item for each run) or "carry" (on both edges: what a round gives goes into the next one); without edge all runs get the same. Its outputs are lists, those with carry one value. The longest list that is cut up says how many runs; a shorter one begins again. Each run has its own memory; with key it belongs to its item, also when the order changes. Change the inside with "graph": "block:<id>", the edges with setPins, the kind with setRegion {id, change: {kind}}. Films, image files, sounds, channels of a puck, buttons and outputs stay outside`;
