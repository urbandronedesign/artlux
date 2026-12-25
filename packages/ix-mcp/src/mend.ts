// A small model writes the name of a node where its id is wanted, "film.Film" for a pin, a bare number for an input. When only ONE thing can be meant, it is
// taken; what could be two things is refused as before. Only an edit that was refused comes here, so a right one is never touched.
import { LIBRARY, libraryPins } from '@artlux/ix-contracts';
import type { PinSpec, Project } from '@artlux/ix-contracts';
import { graphAt, graphs, pinsOfNode } from '@artlux/ix-project';
import { machineAt } from './place.ts';
import { channelNames, graphNames, graphOf, nodeNames, outputNames, stateNames } from './say.ts';
import { only } from './text.ts';
import type { Named } from './text.ts';

type Obj = Record<string, any>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const pins = (l: PinSpec[] | undefined): Named[] => (l ?? []).map(x => ({ id: x.name, name: `${x.name} ${x.kind}` })); // As find writes it: "Background colour = …".

/** What each of the common edits can say. The last thing that is tried: another name for a field has been understood before. */
const FIELDS: Record<string, string[]> = { addPart: ['as', 'part'], addNode: ['graph', 'id', 'node'], removeNode: ['graph', 'id'], renameNode: ['graph', 'id', 'name'], setInput: ['graph', 'id', 'name', 'input'], setSetting: ['graph', 'id', 'name', 'value'], connect: ['graph', 'from', 'to'], disconnect: ['graph', 'from', 'to'],
  addState: ['machine', 'id', 'state'], changeState: ['machine', 'id', 'change'], removeState: ['machine', 'id'], setFirst: ['machine', 'id'], addArrow: ['machine', 'arrow', 'before'], changeArrow: ['machine', 'id', 'change'], removeArrow: ['machine', 'id'] };
const STRAY = new Set([...Object.values(FIELDS).flat(), 'play', 'as', 'to', 'from', 'settings']);
/** `p`: the piece with the edits before this one. `left`: gets the fields that were left out. The same object when nothing can be put right. */
export function mend(p: Project, given: unknown, left: string[] = []): unknown {
  if (!isObj(given)) return given;
  const e = structuredClone(given) as Obj;
  const fix = (o: unknown, k: string, known: Named[]) => { if (isObj(o) && typeof o[k] === 'string') o[k] = only(o[k], known) ?? o[k]; };
  const channels = channelNames(p), condition = (c: unknown): unknown => {
    // "hour above 18 and score is 3"
    const l = typeof c === 'string' ? c.split(/\s+and\s+/i).map(x => /^\s*(.+?)\s*(is not|not|is|above|below|==?|!=|>(?!=)|<(?!=))\s*(.+?)\s*$/i.exec(x)) : [null];
    return l.every(x => x) ? { all: l.map(x => ({ channel: x![1], op: ({ 'is not': 'not', '=': 'is', '==': 'is', '!=': 'not', '>': 'above', '<': 'below' } as Record<string, string>)[x![2]!.toLowerCase()] ?? x![2]!.toLowerCase(), value: /^-?\d+(\.\d+)?$/.test(x![3]!) ? Number(x![3]) : /^(true|false)$/.test(x![3]!) ? x![3] === 'true' : x![3]!.replace(/^(["'])(.*)\1$/, '$2') })) } : c;
  }, cond = (c: unknown) => { if (isObj(c)) for (const l of [c.all, c.any].flat()) { fix(l, 'channel', channels); if (isObj(l)) test(l); } };
  /** One comparison: signs for words, and 1 or 0 for a switch. */
  const test = (l: Obj) => {
    const kind = typeof l.channel === 'string' && Object.hasOwn(p.channels, l.channel) ? p.channels[l.channel]!.kind : undefined, op = String(l.op ?? 'is').trim().toLowerCase();
    if (l.op === undefined && 'is' in l && !('value' in l)) { l.value = l.is; delete l.is; }
    l.op = ({ '=': 'is', '==': 'is', '===': 'is', equals: 'is', equal: 'is', eq: 'is', '!=': 'not', '!==': 'not', 'is not': 'not', ne: 'not', '>': 'above', gt: 'above', greater: 'above', '<': 'below', lt: 'below', less: 'below' } as Obj)[op] ?? op;
    // "At least 3" is above a little less than 3.
    if (/^(>=|gte|<=|lte)$/.test(op) && typeof l.value === 'number') { l.op = /^(>=|gte)$/.test(op) ? 'above' : 'below'; l.value += l.op === 'above' ? -0.001 : 0.001; }
    // What is always or never true of 0 and 1 stays as it is, and is refused.
    if (kind === 'switch' && typeof l.value === 'number') { const v = l.value; if (l.op === 'above' ? v >= 0 && v < 1 : l.op === 'below' && v > 0 && v <= 1) { l.value = l.op === 'above'; l.op = 'is'; } else if (l.op !== 'above' && l.op !== 'below') l.value = v !== 0; }
    if (kind === 'switch' && (l.value === 'true' || l.value === 'false')) l.value = l.value === 'true';
  };
  /** What is meant to be a condition: one comparison alone, or a list of them. */
  const asCond = (c: unknown): unknown => (typeof c === 'string' ? condition(c) : Array.isArray(c) ? { all: c } : isObj(c) && 'channel' in c ? { all: [c] } : c);
  /** An arrow as small models write it: the condition in the place of `when`, or alone, or inside of it. */
  const arrowRight = (arrow: Obj, whole: boolean) => {
    if (isObj(arrow.when)) { const { if: cnd, ...when } = arrow.when; if (cnd !== undefined && arrow.if === undefined) { arrow.if = cnd; arrow.when = when; } if ('all' in when || 'any' in when || 'channel' in when) arrow.when = { value: when }; }
    if (typeof arrow.when === 'string') arrow.when = { word: arrow.when };
    if (Array.isArray(arrow.when)) arrow.when = { value: { all: arrow.when } };
    if ('if' in arrow && arrow.if !== null) arrow.if = asCond(arrow.if);
    if (isObj(arrow.when) && 'value' in arrow.when) arrow.when.value = asCond(arrow.when.value);
    // Only "if": as soon as that is true.
    if (whole && (arrow.when === undefined || arrow.when === null || isObj(arrow.when) && !Object.keys(arrow.when).length) && isObj(arrow.if)) { arrow.when = { value: arrow.if }; delete arrow.if; }
    cond(arrow.if); if (isObj(arrow.when)) cond(arrow.when.value);
  };
  /** `{"value": …}` around a value that stands alone. */
  /** Half a colour, or one as the web writes it. */
  const colour = (v: unknown, kind: unknown): unknown => {
    if (kind !== 'colour') return v;
    if (isObj(v) && 'value' in v) return { ...v, value: colour(v.value, kind) };
    const h = typeof v === 'string' ? /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(v) : null; if (h) return { r: parseInt(h[1]!, 16) / 255, g: parseInt(h[2]!, 16) / 255, b: parseInt(h[3]!, 16) / 255 };
    return isObj(v) && !('channel' in v) && Object.keys(v).length && Object.keys(v).every(k => 'rgb'.includes(k)) ? { r: 0, g: 0, b: 0, ...v } : v;
  };
  const input = (v: unknown) => { if (isObj(v) && 'channel' in v) { fix(v, 'channel', channels); return v; } return isObj(v) && 'value' in v || v === null ? v : { value: v }; };
  /** What a state writes, as a small model says it: {"score": 0}, or under another name. */
  const sets = (s: unknown): void => {
    if (!isObj(s)) return;
    if (s.sets === undefined) for (const k of ['writes', 'write', 'set', 'channels']) if (typeof s[k] === 'object' && s[k] !== null) { s.sets = s[k]; delete s[k]; break; }
    if (isObj(s.sets)) s.sets = 'channel' in s.sets ? [s.sets] : Object.entries(s.sets).map(([channel, to]) => ({ channel, to }));
    if (Array.isArray(s.sets)) for (const x of s.sets) if (isObj(x)) { if (!('to' in x) && !('add' in x) && 'value' in x) { x.to = x.value; delete x.value; } fix(x, 'channel', channels); }
    machine(s.inside);
  }, machine = (x: unknown): void => { if (!isObj(x) || !isObj(x.states)) return; /* Of the edit, or of the node. */ for (const k of ['node', 'use', 'graph', 'id', 'name']) delete x[k]; for (const [k, s] of Object.entries(x.states)) { if (s === null || s === undefined) x.states[k] = {}; sets(s); }
    // Its arrows too: in a new Automata they were the most frequent reason for a refusal.
    const names = Object.entries(x.states).map(([id, s]) => ({ id, name: isObj(s) && typeof s.name === 'string' ? s.name : id }));
    if (x.arrows === undefined) x.arrows = []; if (typeof x.first !== 'string' && names.length) x.first = names[0]!.id; fix(x, 'first', names);
    if (Array.isArray(x.arrows)) for (const a of x.arrows) if (isObj(a)) { fix(a, 'from', names); fix(a, 'to', names); arrowRight(a, true); a.id ??= fresh(x.arrows); }
  };
  const fresh = (l: unknown[]) => { const had = new Set(l.map(a => (isObj(a) ? a.id : undefined))); let n = 1; while (had.has(`a${n}`)) n++; return `a${n}`; };
  const node = (n: unknown) => {
    if (!isObj(n)) return;
    machine(n.machine);
    if (typeof n.use === 'string') n.use = only(n.use, [...Object.keys(LIBRARY).flatMap(id => [{ id, name: LIBRARY[id]!.name }, { id, name: id.replace(/^artlux\/|@.*$/g, '') }]), { id: 'automata' }, ...graphNames(p).slice(1)]) ?? n.use;
    if (isObj(n.set)) for (const [k, known] of [['Channel', channels], ['Output', outputNames(p)]] as const) fix(n.set, k, known);
    const l = Object.hasOwn(LIBRARY, String(n.use)) ? libraryPins(n.use, isObj(n.set) ? n.set : {}) : null;
    if (!l) return;
    // Entries, not `set[k] = v`: a key called __proto__ must arrive, to be refused.
    const set: [string, unknown][] = [], ins: [string, unknown][] = [];
    for (const [from, side] of [[n.set, 'set'], [n.in, 'in']] as const) for (const [k, v] of Object.entries(isObj(from) ? from : {})) {
      const asIn = only(k, pins(l.in)), asSet = only(k, pins(l.set)), into = side === 'in' ? (asIn ?? !asSet) : !asSet && asIn;
      if (into) ins.push([asIn ?? k, input(colour(v, l.in.find(y => y.name === asIn)?.kind))]); else set.push([asSet ?? k, colour(isObj(v) && Object.keys(v).join() === 'value' ? v.value : v, l.set?.find(y => y.name === asSet)?.kind)]);
    }
    if (set.length) n.set = Object.fromEntries(set); else delete n.set;
    if (ins.length) n.in = Object.fromEntries(ins); else delete n.in;
  };

  const graph = (o: Obj) => { if (typeof o.graph === 'string') o.graph = graphOf(p, o.graph) ?? o.graph; };
  // A part stands in no graph.
  if (e.do === 'addPart') delete e.graph;
  if ('graph' in e) graph(e);
  // The graph was forgotten, and what is named stands in one other graph only.
  if (e.graph === 'root' && e.do !== 'addNode') {
    const ids = e.do === 'connect' || e.do === 'disconnect' ? [e.from, e.to].map(x => (Array.isArray(x) ? x[0] : undefined)) : [e.id], has = (nodes: object, x: unknown) => typeof x === 'string' && Object.hasOwn(nodes, x);
    if (ids.some(x => typeof x === 'string' && !has(p.root.nodes, x))) { const l = graphs(p).filter(y => y.path !== 'root' && ids.some(x => x !== 'in' && x !== 'out') && ids.every(x => x === 'in' || x === 'out' || has(y.graph.nodes, x))); if (l.length === 1) e.graph = l[0]!.path; }
  }
  // {"do": "setFirst", "id": "logic", "value": "rest"}: the Automata where the state is wanted, and the state somewhere else.
  if (/^((add|change|remove|move)(State|Arrow)|setFirst)$/.test(String(e.do)) && e.machine === undefined) {
    const all = Object.entries(graphAt(p, String(e.graph ?? 'root'))?.nodes ?? {}).filter(([, n]) => n.machine).map(([k]) => k), at = typeof e.node === 'string' ? e.node : e.do === 'setFirst' && all.includes(String(e.id)) ? String(e.id) : all.length === 1 ? all[0] : undefined;
    if (at !== undefined) { if (e.id === at) delete e.id; e.machine = { graph: e.graph ?? 'root', node: at }; delete e.graph; delete e.node; }
  }
  if (e.do === 'setFirst' && e.id === undefined) { const s = [e.state, e.value, e.first, e.to].find(x => typeof x === 'string'); if (s !== undefined) { e.id = s; delete e.state; } }
  if (e.do === 'setFirst' && typeof e.id === 'string') delete e.state;
  // The graph alone, where the machine is wanted: there is mostly one Automata in it.
  if (/^((add|change|remove|move)(State|Arrow)|setFirst)$/.test(String(e.do)) && !isObj(e.machine) && typeof e.graph === 'string') { const l = Object.entries(graphAt(p, e.graph)?.nodes ?? {}).filter(([, n]) => n.machine).map(([k]) => k), node = typeof e.node === 'string' ? e.node : typeof e.machine === 'string' ? e.machine : l.length === 1 ? l[0] : undefined; if (node !== undefined) { e.machine = { graph: e.graph, node }; delete e.graph; delete e.node; } }
  const m = isObj(e.machine) ? e.machine : null;
  if (m) { if (m.graph === undefined && e.graph === undefined) { const l = graphs(p).filter(x => x.graph.nodes[String(m.node)]?.machine); if (l.length === 1) m.graph = l[0]!.path; } m.graph ??= e.graph ?? 'root'; delete e.graph; graph(m); }
  const path = String(m ? m.graph : e.graph), g = graphAt(p, path);
  if (e.do === 'addNode') node(e.node);
  if (e.do === 'addPart' && isObj(e.part?.graph?.nodes)) for (const n of Object.values(e.part.graph.nodes)) node(n);
  if (g && !m) {
    const nodes = nodeNames(p, g), of = (id: unknown) => (typeof id === 'string' && Object.hasOwn(g.nodes, id) ? pinsOfNode(p, path, id, libraryPins) : null);
    if (e.do !== 'addNode') { fix(e, 'id', nodes); fix(e, 'node', nodes); }
    if (e.do === 'connect' || e.do === 'disconnect') for (const [k, side] of [['from', 'out'], ['to', 'in']] as const) {
      const end = e[k], at = typeof end === 'string' ? end.search(/[./]/) : -1, l: unknown[] = Array.isArray(end) ? [...end] : typeof end === 'string' ? (at < 0 ? [end] : [end.slice(0, at), end.slice(at + 1)]) : [];
      if (typeof l[0] !== 'string') continue;
      // A pin of the block itself, by its name alone.
      const edge = k === 'from' ? 'in' : 'out', own = l.length === 1 && path !== 'root' && !Object.hasOwn(g.nodes, l[0]) ? only(l[0], pins(of(edge)?.[side])) : undefined; if (own !== undefined) { e[k] = [edge, own]; continue; }
      // "puck:menu.Rose" for the node that shows this puck UI.
      if (/^(puck|block):/.test(l[0]) && !Object.hasOwn(g.nodes, l[0])) { const same = Object.keys(g.nodes).filter(k => g.nodes[k]!.use === l[0]); if (same.length === 1) l[0] = same[0]!; }
      l[0] = only(String(l[0]), nodes) ?? l[0];
      const have = of(l[0])?.[side];
      // Only one pin there: no other can be meant.
      if (typeof l[1] === 'string') l[1] = only(l[1], pins(have)) ?? l[1]; else if (l.length === 1 && have?.length === 1) l[1] = have[0]!.name;
      e[k] = l;
    }
    // From a channel: the input reads it, no wire is needed.
    if (e.do === 'connect' && Array.isArray(e.from) && Array.isArray(e.to) && e.to.length === 2 && !Object.hasOwn(g.nodes, String(e.from[0]))) { const c = only(String(given.from).includes('/') || !Array.isArray(given.from) ? String(given.from) : String(e.from[0]), channels) ?? only(String(e.from[0]), channels); if (c !== undefined) { e.do = 'setInput'; e.id = e.to[0]; e.name = e.to[1]; e.input = { channel: c }; delete e.from; delete e.to; } }
    if (e.do === 'setInput' || e.do === 'setSetting') {
      const have = of(e.id), v = e.do === 'setInput' ? e.input : e.value;
      const asIn = typeof e.name === 'string' ? only(e.name, pins(have?.in)) : undefined, asSet = typeof e.name === 'string' ? only(e.name, pins(have?.set)) : undefined;
      if (asIn !== undefined && (e.do === 'setInput' || asSet === undefined)) { e.do = 'setInput'; e.name = asIn; e.input = input(colour(v ?? e.value ?? null, have?.in.find(y => y.name === asIn)?.kind)); delete e.value; }
      else if (asSet !== undefined) { e.do = 'setSetting'; e.name = asSet; e.value = colour(isObj(v) && Object.keys(v).join() === 'value' ? v.value : v, have?.set?.find(y => y.name === asSet)?.kind); delete e.input; if (asSet === 'Channel') fix(e, 'value', channels); if (asSet === 'Output') fix(e, 'value', outputNames(p)); }
    }
  }
  // What changes is written like what is made, or under the name of the thing.
  for (const [kind, had] of [['Arrow', 'arrow'], ['State', 'state'], ['Channel', 'channel']] as const) if (e.do === `change${kind}` && isObj(e[had]) && e.change === undefined) { const { id, ...change } = e[had]; e.change = change; if (e.id === undefined && id !== undefined) e.id = id; delete e[had]; }
  // The id beside the arrow instead of in it, and what changes beside `change` instead of in it.
  if (e.do === 'addArrow' && isObj(e.arrow) && e.arrow.id === undefined && e.id !== undefined) { e.arrow.id = e.id; delete e.id; }
  if (e.do === 'changeArrow' || e.do === 'changeState') for (const k of e.do === 'changeArrow' ? ['from', 'to', 'when', 'if'] : ['name', 'play', 'sets', 'end', 'inside']) if (k in e && (e.change === undefined || isObj(e.change) && !(k in e.change))) { e.change = { ...e.change, [k]: e[k] }; delete e[k]; }
  if (m && e.do === 'addState' && isObj(e.state)) { const { id, ...s } = e.state; e.state = s; if (e.id === undefined) e.id = id ?? (typeof s.name === 'string' ? s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '') || undefined : undefined); }
  // The states inside of a state, written beside its name.
  for (const s of [e, e.change, e.state]) if (/^(addState|changeState)$/.test(e.do) && isObj(s) && isObj(s.states) && s.inside === undefined) { const { first, states, arrows } = s; const machine = { first: first ?? Object.keys(states as object)[0], states, arrows: arrows ?? [] }; for (const k of ['first', 'states', 'arrows']) delete s[k]; if (s !== e) s.inside = machine; else { const k = e.do === 'addState' ? 'state' : 'change'; e[k] = { ...(isObj(e[k]) ? e[k] : {}), inside: machine }; } }
  if (m && /^(setFirst|removeState|changeState)$/.test(e.do) && e.id === undefined) { const s = isObj(e.state) ? e.state.id : e.state; if (typeof s === 'string') { e.id = s; if (!isObj(e.state)) delete e.state; else { delete e.state.id; if (e.do !== 'changeState') delete e.state; } } }
  // "The Automata both", which is a state of one: what is meant stands inside of that state.
  if (g && m && typeof m.node === 'string' && !Object.hasOwn(g.nodes, m.node)) {
    const l: { node: string; inside: string[] }[] = [], down = (x: Obj | undefined, node: string, way: string[]): void => { for (const [k, s] of Object.entries((x?.states ?? {}) as Obj)) { if (k === m.node || String(s.name).toLowerCase() === String(m.node).toLowerCase()) l.push({ node, inside: [...way, k] }); down(s.inside, node, [...way, k]); } };
    for (const [k, n] of Object.entries(g.nodes)) down(n.machine, k, []);
    if (l.length === 1 && !nodeNames(p, g).some(n => n.name === m.node && g.nodes[n.id]!.machine)) { m.node = l[0]!.node; m.inside = [...l[0]!.inside, ...(Array.isArray(m.inside) ? m.inside : [])]; }
  }
  if (g && m) {
    fix(m, 'node', nodeNames(p, g).filter(n => g.nodes[n.id]!.machine)); { const l = Object.keys(g.nodes).filter(k => g.nodes[k]!.machine); if (l.length === 1 && !Object.hasOwn(g.nodes, String(m.node))) m.node = l[0]; }
    const at = machineAt(g, String(m.node), Array.isArray(m.inside) ? m.inside.map(String) : []);
    if (at) {
      const states = stateNames(at), arrow = isObj(e.arrow) ? e.arrow : e.do === 'changeArrow' ? e.change : null, state = isObj(e.state) ? e.state : e.do === 'changeState' ? e.change : null;
      if (e.do === 'changeState' || e.do === 'removeState' || e.do === 'setFirst') fix(e, 'id', states);
      if (isObj(arrow)) {
        arrowRight(arrow, e.do === 'addArrow'); if (e.do === 'addArrow') arrow.id ??= fresh(at.arrows);
        const old = e.do === 'addArrow' ? at.arrows.find(x => x.id === arrow.id) : undefined;
        fix(arrow, 'from', states); fix(arrow, 'to', states);
        // "Add" one that is there, between the same two states: it is a change of that one.
        if (old && old.from === arrow.from && old.to === arrow.to) { const { id, from: _f, to: _t, ...change } = arrow; e.do = 'changeArrow'; e.id = id; e.change = change; delete e.arrow; delete e.before; }
      }
      if (isObj(state)) { fix(state, 'play', nodeNames(p, g).filter(n => g.nodes[n.id]!.use.startsWith('block:'))); sets(state); }
    }
  }
  if ((e.as === 'block' || e.as === 'puck') && e.do !== 'addPart') { const l = p[`${e.as as 'block' | 'puck'}s`]; fix(e, 'id', Object.keys(l).map(id => ({ id, name: l[id]!.name }))); }
  // Lists of pins, as `look` shows them: what is there keeps its kind, or a wire inside would hang on something else.
  if (e.do === 'setPins') { const part = p[`${e.as as 'block' | 'puck'}s`]?.[e.id]; if (part) for (const k of ['inputs', 'outputs'] as const) if (Array.isArray(e[k])) e[k] = e[k].map((x: unknown) => { const had = isObj(x) ? part[k]?.find(y => y.name === x.name) : undefined; return had && (x as Obj).kind === 'list' ? { ...x as Obj, kind: had.kind } : x; }); }
  if (e.do === 'removeChannel') fix(e, 'id', channels);
  if (e.do === 'removeOutput') fix(e, 'id', outputNames(p));
  // A field of ANOTHER edit says nothing here: it is left out, and the answer tells it. A word that no edit has is a slip of the pen, and refused: what was meant is not known.
  const known = FIELDS[String(e.do)];
  if (known) for (const k of Object.keys(e)) if (k !== 'do' && !known.includes(k) && typeof e[k] !== 'object' && STRAY.has(k)) { left.push(`${e.do}: ${JSON.stringify({ [k]: e[k] }).slice(0, 120)}`); delete e[k]; }
  return JSON.stringify(e) === JSON.stringify(given) ? given : e;
}
