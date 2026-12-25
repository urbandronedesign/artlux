// A small model writes the name of a node where its id is wanted, "film.Film" for a pin, a bare number for an input. When only ONE thing can be meant, it is
// taken; what could be two things is refused as before. Only an edit that was refused comes here, so a right one is never touched.
import { LIBRARY, libraryPins } from '@artlux/ix-contracts';
import type { PinSpec, Project } from '@artlux/ix-contracts';
import { graphAt, pinsOfNode } from '@artlux/ix-project';
import { machineAt } from './place.ts';
import { channelNames, graphNames, graphOf, nodeNames, outputNames, stateNames } from './say.ts';
import { only } from './text.ts';
import type { Named } from './text.ts';

type Obj = Record<string, any>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const pins = (l: PinSpec[] | undefined): Named[] => (l ?? []).map(x => ({ id: x.name }));

/** `p`: the piece with the edits before this one. The same object when nothing can be put right. */
export function mend(p: Project, given: unknown): unknown {
  if (!isObj(given)) return given;
  const e = structuredClone(given) as Obj;
  const fix = (o: unknown, k: string, known: Named[]) => { if (isObj(o) && typeof o[k] === 'string') o[k] = only(o[k], known) ?? o[k]; };
  const channels = channelNames(p), condition = (c: unknown): unknown => {
    // "hour above 18 and score is 3"
    const l = typeof c === 'string' ? c.split(/\s+and\s+/i).map(x => /^\s*(.+?)\s*(is not|not|is|above|below|==?|!=|>(?!=)|<(?!=))\s*(.+?)\s*$/i.exec(x)) : [null];
    return l.every(x => x) ? { all: l.map(x => ({ channel: x![1], op: ({ 'is not': 'not', '=': 'is', '==': 'is', '!=': 'not', '>': 'above', '<': 'below' } as Record<string, string>)[x![2]!.toLowerCase()] ?? x![2]!.toLowerCase(), value: /^-?\d+(\.\d+)?$/.test(x![3]!) ? Number(x![3]) : /^(true|false)$/.test(x![3]!) ? x![3] === 'true' : x![3]!.replace(/^(["'])(.*)\1$/, '$2') })) } : c;
  }, cond = (c: unknown) => { if (isObj(c)) for (const l of [c.all, c.any].flat()) fix(l, 'channel', channels); };
  /** `{"value": …}` around a value that stands alone. */
  const input = (v: unknown) => { if (isObj(v) && 'channel' in v) { fix(v, 'channel', channels); return v; } return isObj(v) && 'value' in v || v === null ? v : { value: v }; };
  const node = (n: unknown) => {
    if (!isObj(n)) return;
    if (typeof n.use === 'string') n.use = only(n.use, [...Object.keys(LIBRARY).flatMap(id => [{ id, name: LIBRARY[id]!.name }, { id, name: id.replace(/^artlux\/|@.*$/g, '') }]), { id: 'automata' }, ...graphNames(p).slice(1)]) ?? n.use;
    if (isObj(n.set)) for (const [k, known] of [['Channel', channels], ['Output', outputNames(p)]] as const) fix(n.set, k, known);
    const l = Object.hasOwn(LIBRARY, String(n.use)) ? libraryPins(n.use, isObj(n.set) ? n.set : {}) : null;
    if (!l) return;
    // Entries, not `set[k] = v`: a key called __proto__ must arrive, to be refused.
    const set: [string, unknown][] = [], ins: [string, unknown][] = [];
    for (const [from, side] of [[n.set, 'set'], [n.in, 'in']] as const) for (const [k, v] of Object.entries(isObj(from) ? from : {})) {
      const asIn = only(k, pins(l.in)), asSet = only(k, pins(l.set)), into = side === 'in' ? (asIn ?? !asSet) : !asSet && asIn;
      if (into) ins.push([asIn ?? k, input(v)]); else set.push([asSet ?? k, isObj(v) && Object.keys(v).join() === 'value' ? v.value : v]);
    }
    if (set.length) n.set = Object.fromEntries(set); else delete n.set;
    if (ins.length) n.in = Object.fromEntries(ins); else delete n.in;
  };

  const graph = (o: Obj) => { if (typeof o.graph === 'string') o.graph = graphOf(p, o.graph) ?? o.graph; };
  if ('graph' in e) graph(e);
  // The graph alone, where the machine is wanted: there is mostly one Automata in it.
  if (/^((add|change|remove|move)(State|Arrow)|setFirst)$/.test(String(e.do)) && !isObj(e.machine) && typeof e.graph === 'string') { const l = Object.entries(graphAt(p, e.graph)?.nodes ?? {}).filter(([, n]) => n.machine).map(([k]) => k), node = typeof e.node === 'string' ? e.node : typeof e.machine === 'string' ? e.machine : l.length === 1 ? l[0] : undefined; if (node !== undefined) { e.machine = { graph: e.graph, node }; delete e.graph; delete e.node; } }
  const m = isObj(e.machine) ? e.machine : null;
  if (m) graph(m);
  const path = String(m ? m.graph : e.graph), g = graphAt(p, path);
  if (e.do === 'addNode') node(e.node);
  if (g && !m) {
    const nodes = nodeNames(p, g), of = (id: unknown) => (typeof id === 'string' && Object.hasOwn(g.nodes, id) ? pinsOfNode(p, path, id, libraryPins) : null);
    if (e.do !== 'addNode') { fix(e, 'id', nodes); fix(e, 'node', nodes); }
    if (e.do === 'connect' || e.do === 'disconnect') for (const [k, side] of [['from', 'out'], ['to', 'in']] as const) {
      const end = e[k], at = typeof end === 'string' ? end.search(/[./]/) : -1, l: unknown[] = Array.isArray(end) ? [...end] : typeof end === 'string' ? (at < 0 ? [end] : [end.slice(0, at), end.slice(at + 1)]) : [];
      if (typeof l[0] !== 'string') continue;
      l[0] = only(l[0], nodes) ?? l[0];
      const have = of(l[0])?.[side];
      // Only one pin there: no other can be meant.
      if (typeof l[1] === 'string') l[1] = only(l[1], pins(have)) ?? l[1]; else if (l.length === 1 && have?.length === 1) l[1] = have[0]!.name;
      e[k] = l;
    }
    if (e.do === 'setInput' || e.do === 'setSetting') {
      const have = of(e.id), v = e.do === 'setInput' ? e.input : e.value;
      const asIn = typeof e.name === 'string' ? only(e.name, pins(have?.in)) : undefined, asSet = typeof e.name === 'string' ? only(e.name, pins(have?.set)) : undefined;
      if (asIn !== undefined && (e.do === 'setInput' || asSet === undefined)) { e.do = 'setInput'; e.name = asIn; e.input = input(v ?? e.value ?? null); delete e.value; }
      else if (asSet !== undefined) { e.do = 'setSetting'; e.name = asSet; e.value = isObj(v) && Object.keys(v).join() === 'value' ? v.value : v; delete e.input; if (asSet === 'Channel') fix(e, 'value', channels); if (asSet === 'Output') fix(e, 'value', outputNames(p)); }
    }
  }
  // What changes is written like what is made, or under the name of the thing.
  for (const [kind, had] of [['Arrow', 'arrow'], ['State', 'state'], ['Channel', 'channel']] as const) if (e.do === `change${kind}` && isObj(e[had]) && e.change === undefined) { const { id, ...change } = e[had]; e.change = change; if (e.id === undefined && id !== undefined) e.id = id; delete e[had]; }
  // The id beside the arrow instead of in it, and what changes beside `change` instead of in it.
  if (e.do === 'addArrow' && isObj(e.arrow) && e.arrow.id === undefined && e.id !== undefined) { e.arrow.id = e.id; delete e.id; }
  if (e.do === 'changeArrow' || e.do === 'changeState') for (const k of e.do === 'changeArrow' ? ['from', 'to', 'when', 'if'] : ['name', 'play', 'sets', 'end', 'inside']) if (k in e && (e.change === undefined || isObj(e.change) && !(k in e.change))) { e.change = { ...e.change, [k]: e[k] }; delete e[k]; }
  if (g && m) {
    fix(m, 'node', nodeNames(p, g).filter(n => g.nodes[n.id]!.machine));
    const at = machineAt(g, String(m.node), Array.isArray(m.inside) ? m.inside.map(String) : []);
    if (at) {
      const states = stateNames(at), arrow = isObj(e.arrow) ? e.arrow : e.do === 'changeArrow' ? e.change : null, state = isObj(e.state) ? e.state : e.do === 'changeState' ? e.change : null;
      if (e.do === 'changeState' || e.do === 'removeState' || e.do === 'setFirst') fix(e, 'id', states);
      if (isObj(arrow)) {
        // The condition inside of `when`, or alone in the place of `when`.
        if (isObj(arrow.when)) { const { if: cnd, ...when } = arrow.when; if (cnd !== undefined && arrow.if === undefined) { arrow.if = cnd; arrow.when = when; } if ('all' in when || 'any' in when) arrow.when = { value: when }; }
        const old = e.do === 'addArrow' ? at.arrows.find(x => x.id === arrow.id) : undefined;
        fix(arrow, 'from', states); fix(arrow, 'to', states); if (typeof arrow.when === 'string') arrow.when = { word: arrow.when }; if ('if' in arrow) arrow.if = condition(arrow.if); if (isObj(arrow.when) && 'value' in arrow.when) arrow.when.value = condition(arrow.when.value); cond(arrow.if); if (isObj(arrow.when)) cond(arrow.when.value);
        // "Add" one that is there, between the same two states: it is a change of that one.
        if (old && old.from === arrow.from && old.to === arrow.to) { const { id, from: _f, to: _t, ...change } = arrow; e.do = 'changeArrow'; e.id = id; e.change = change; delete e.arrow; delete e.before; }
      }
      if (isObj(state)) { fix(state, 'play', nodeNames(p, g).filter(n => g.nodes[n.id]!.use.startsWith('block:'))); for (const s of Array.isArray(state.sets) ? state.sets : []) fix(s, 'channel', channels); }
    }
  }
  if ((e.as === 'block' || e.as === 'puck') && e.do !== 'addPart') { const l = p[`${e.as as 'block' | 'puck'}s`]; fix(e, 'id', Object.keys(l).map(id => ({ id, name: l[id]!.name }))); }
  if (e.do === 'removeChannel') fix(e, 'id', channels);
  if (e.do === 'removeOutput') fix(e, 'id', outputNames(p));
  return JSON.stringify(e) === JSON.stringify(given) ? given : e;
}
