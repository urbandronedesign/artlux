// Many nodes that show the same thing become one node with lists: each copy keeps its place, size and colour. Written by hand, a model puts them into a new grid, and the author's own places are gone.
import { libraryPins, MAX_COPIES } from '@artlux/ix-contracts';
import type { Edit, Graph, Id, InputValue, Project, Value } from '@artlux/ix-contracts';
import { graphAt, nodeName } from '@artlux/ix-project';
import { among, id as word, line, only, plural, some } from './text.ts';

type Loose = Record<string, any>;
export const MAKE_ONE = '{"do":"makeOne","nodes":["flower1"],"name":"Flowers"}  (this node and all that are like it become ONE node with lists: each keeps its place, size and colour, and all are one drawing. Only some of them: name them all in nodes)';
/** Written once more, in the order of its names: two inputs with the same value are the same. */
const print = (v: unknown): string => JSON.stringify(v, (_, x: unknown) => (typeof x === 'object' && x !== null && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x)) ?? '';
class Unlike extends Error {}

/** The wires by their ends. Made once: every node of a kind is asked if it is like the first. */
function wiring(g: Graph) {
  const into = new Map<Id, Map<string, Id[]>>(), uses = new Map<Id, Set<Id>>(), outs = new Map<Id, string[]>(), from = new Map<string, string>();
  for (const w of g.wires) {
    const m = into.get(w.to[0]) ?? into.set(w.to[0], new Map()).get(w.to[0])!; m.set(w.to[1], [...m.get(w.to[1]) ?? [], w.from[0]]); from.set(`${w.to.join('\n')}\n${w.from[0]}`, w.from[1]);
    (uses.get(w.from[0]) ?? uses.set(w.from[0], new Set()).get(w.from[0])!).add(w.to[0]); (outs.get(w.from[0]) ?? outs.set(w.from[0], []).get(w.from[0])!).push(print([w.from[1], w.to]));
  }
  return { into, uses, from, outs: (k: Id) => (outs.get(k) ?? []).sort().join('\n') };
}
/** The edits that make one of these, or the reason why not. The first one stays, so a wire or a word that speaks of it is still right. */
function joined(path: string, g: Graph, { into, uses, from, outs }: ReturnType<typeof wiring>, ids: readonly Id[], name: string, fresh: (want: string) => Id, probe = false): { edits: Edit[]; lists: string[] } | string {
  const edits: Edit[] = [], gone = new Set<Id>(), ours = new Set<Id>(ids), lists: string[] = [];
  /** One for all of these. `first`: the node that stays; null: a new one, for the old ones serve others too. */
  const merge = (l: readonly Id[], called: string, deep: number): Id => {
    const a = g.nodes[l[0]!], say = (t: string): never => { throw new Unlike(t); }; if (!a || deep > 6) return say('what stands before them is too deep');
    if (a.machine || !a.use.startsWith('artlux/')) say(`${word(l[0]!)} is no node of the library`);
    const pins = libraryPins(a.use, a.set ?? {})?.in ?? [], odd = l.find(k => g.nodes[k]?.use !== a.use || print(g.nodes[k]!.set ?? {}) !== print(a.set ?? {}) || g.nodes[k]!.puck !== a.puck); if (odd) say(`${word(odd)} is another kind of node than ${word(l[0]!)}, or has other settings`);
    const stays = !deep || [...new Set(l)].every(k => [...uses.get(k) ?? []].every(u => ours.has(u))), me = stays ? l[0]! : fresh(called), values: Record<string, InputValue> = {}, wires: Edit[] = [];
    if (stays) for (const k of l) ours.add(k);
    for (const pin of pins) {
      const src = l.map(k => into.get(k)?.get(pin.name) ?? []), wired = src.filter(s => s.length).length;
      if (wired && wired < l.length) say(`only some of them have a wire into ${pin.name}`);
      if (wired) {
        const same = src.every((s, i) => print(s.map(k => [k, from.get(`${l[i]}\n${pin.name}\n${k}`)])) === print(src[0]!.map(k => [k, from.get(`${l[0]}\n${pin.name}\n${k}`)])));
        if (same) { if (!stays) for (const k of src[0]!) wires.push({ do: 'connect', graph: path, from: [k, from.get(`${l[0]}\n${pin.name}\n${k}`)!], to: [me, pin.name] }); continue; }
        if (src.some(s => s.length !== 1)) say(`several wires go into ${pin.name}`);
        const out = from.get(`${l[0]}\n${pin.name}\n${src[0]![0]}`)!; if (src.some((s, i) => from.get(`${l[i]}\n${pin.name}\n${s[0]}`) !== out)) say(`different outputs go into ${pin.name}`);
        const up = merge(src.map(s => s[0]!), pin.kind === 'transform' ? `${name}: places` : pin.kind === 'material' ? `${name}: colours` : `${name}: ${pin.name}`, deep + 1);
        if (up !== src[0]![0] || !stays) { if (stays) wires.push({ do: 'disconnect', graph: path, from: [src[0]![0]!, out], to: [me, pin.name] }); wires.push({ do: 'connect', graph: path, from: [up, out], to: [me, pin.name] }); }
        continue;
      }
      const all = l.map(k => g.nodes[k]!.in?.[pin.name] ?? { value: pin.value ?? null }); if (all.every(v => print(v) === print(all[0]))) { if (!stays && a.in?.[pin.name]) values[pin.name] = a.in[pin.name]!; continue; }
      if (!pin.also?.includes('list')) say(`${pin.name} is not the same in all of them, and it takes no list`);
      if (all.some(v => !('value' in v) || Array.isArray(v.value) || v.value === null)) say(`${pin.name} is a list or a channel already in some of them`);
      values[pin.name] = { value: all.map(v => (v as { value: Value }).value) as unknown as Value }; lists.push(`${called}: ${pin.name}`);
    }
    if (stays) { for (const [k, input] of Object.entries(values)) edits.push({ do: 'setInput', graph: path, id: me, name: k, input }); edits.push({ do: 'renameNode', graph: path, id: me, name: called }); }
    else edits.push({ do: 'addNode', graph: path, id: me, node: { use: a.use, at: a.at, name: called, ...(a.set && { set: a.set }), in: values } } as Edit);
    edits.push(...wires); if (stays) for (const k of new Set(l)) if (k !== me) gone.add(k);
    return me;
  };
  try {
    const odd = ids.find(k => outs(k) !== outs(ids[0]!)); if (odd) throw new Unlike(`${word(odd)} goes somewhere else than ${word(ids[0]!)}`);
    merge(ids, name, 0); if (!lists.length) throw new Unlike('nothing in them is different, so all of them stand in the same place: take out all but one');
    // What served only them, further up, goes with them.
    for (let more = !probe; more;) { more = false; for (const [k, u] of uses) if (!gone.has(k) && [...u].every(x => gone.has(x)) && !g.nodes[k]?.machine) { gone.add(k); more = true; } }
    return { edits: [...edits, ...[...gone].map((id): Edit => ({ do: 'removeNode', graph: path, id }))], lists };
  } catch (e) { if (e instanceof Unlike) return e.message; throw e; }
}
/** All that can be joined with this one. */
export function alike(p: Project, path: string, first: Id): Id[] {
  const g = graphAt(p, path), a = g?.nodes[first]; if (!g || !a) return [];
  const w = wiring(g), l = Object.keys(g.nodes).filter(k => k === first || (g.nodes[k]!.use === a.use && typeof joined(path, g, w, [first, k], 'x', s => s, true) !== 'string'));
  return l.sort((x, y) => (g.nodes[x]!.at[1] - g.nodes[y]!.at[1]) || (g.nodes[x]!.at[0] - g.nodes[y]!.at[0])).slice(0, MAX_COPIES);
}
export function makeOne(now: Project, x: Loose, id: (name: string) => Id, no: (t: string) => never): { edits: Edit[]; said: string } {
  const path = String(x.graph ?? 'root'), g = graphAt(now, path) ?? no(`there is no graph ${line(path, 80)}.`), all = Object.entries(g.nodes).map(([k, n]) => ({ id: k, name: n.name }));
  const given = [...new Set([x.nodes ?? x.id ?? x.node ?? []].flat().map((n: unknown): Id => { const t = String(n), s = t.startsWith(`${path}/`) ? t.slice(path.length + 1) : t; return only(s, all) ?? no(among('node', s, all)); }))]; if (!given.length) no('"nodes" is one of the nodes that are alike, or a list of them.');
  const ids = given.length > 1 ? given : alike(now, path, given[0]!), name = line(String(x.name ?? nodeName(now, g.nodes[ids[0]!]!, ids[0]!)), 60);
  if (ids.length < 2) no(`no other node can be joined with ${word(given[0]!)}: the same kind of node, with the same settings and wires to the same place. Name two of them in "nodes", and it says what is different.`);
  const taken = new Set<string>(), r = joined(path, g, wiring(g), ids, name, want => { let k = id(want); for (let i = 2; taken.has(k); i++) k = `${id(want)}-${i}`; taken.add(k); return k; }); if (typeof r === 'string') return no(`${r}. Leave those out, or change them first.`);
  return { edits: r.edits, said: `${plural(ids.length, 'node')} are one now, ${word(ids[0]!)} ("${name}"), each copy as it was. The lists: ${some(r.lists, 8)}. Copy 1 is the first of each list. Look at it with see.` };
}
