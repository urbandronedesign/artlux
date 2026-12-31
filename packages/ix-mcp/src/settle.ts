// What `mend` cannot do with one edit in the place of one: an edit that asks for what is there already, or takes away what is gone, does nothing; one that says two things becomes two.
// Only an edit that was refused comes here. What could be two things, or a slip of the pen, stays refused; what was done instead is always said.
import { libraryPins } from '@artlux/ix-contracts';
import type { Graph, Machine, PinSpec, Project } from '@artlux/ix-contracts';
import { freshId, graphAt, pinsOfNode } from '@artlux/ix-project';
import { machineAt } from './place.ts';
import { nodeNames, outputNames, stateNames } from './say.ts';
import { id as word, json, line, only, pin, slip, some } from './text.ts';

type Obj = Record<string, any>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v), has = (o: object | undefined, k: unknown): k is string => !!o && typeof k === 'string' && Object.hasOwn(o, k);
/** All that is written stands there already. Places on the canvas say nothing. */
export const within = (given: unknown, is: unknown): boolean => (isObj(given) ? isObj(is) && Object.entries(given).every(([k, v]) => k === 'at' || within(v, is[k])) : Array.isArray(given) ? Array.isArray(is) && given.length === is.length && given.every((v, i) => within(v, is[i])) : given === is);
/** The levels of an Automata, each with the states to go through. */
function levels(m: Machine | undefined, way: string[] = []): { m: Machine; way: string[] }[] { return m ? [{ m, way }, ...Object.entries(m.states).flatMap(([k, s]) => (way.length > 40 ? [] : levels(s.inside, [...way, k])))] : []; }

const FILM = /\.(mp4|mov|m4v|webm)$/i, IMAGE = /\.(png|jpe?g|webp|svg|gif)$/i, DRAWING = /\.svg$/i, MODEL = /\.(glb|gltf)$/i, SKY = /\.hdr$/i;
/** "assets/hills.jpg" for a pin that takes a picture: the nodes that open this file, and their wires. The one that opens it already, also in the edits `before`, is used again. Null: this file cannot come in there. */
export function fromFile(p: Project, to: [string, string], kind: unknown, file: unknown, before: Obj[] = []): Obj[] | null {
  if (typeof file !== 'string') return null;
  const [use, out] = FILM.test(file) && (kind === 'content' || kind === 'picture') ? ['video-file', 'Film'] : IMAGE.test(file) && kind === 'picture' ? ['image-file', 'Picture'] : MODEL.test(file) && kind === 'entity' ? ['model-file', 'Entity'] : SKY.test(file) && kind === 'entity' ? ['skybox-light', 'Entity'] : DRAWING.test(file) && kind === 'layer' ? ['svg-file', 'Layer'] : []; if (!use) return null;
  const had = new Set([...Object.keys(p.root.nodes), ...before.map(e => String(e.id))]), fresh = (s: string) => { const id = freshId([...had], s); had.add(id); return id; }, name = slug(file.replace(/^.*[\\/]|\.\w+$/g, '')) || use;
  const old = Object.keys(p.root.nodes).find(k => p.root.nodes[k]!.use === `artlux/${use}@1` && p.root.nodes[k]!.set?.File === file) ?? before.find(e => e.do === 'addNode' && e.graph === 'root' && e.node?.use === `artlux/${use}@1` && e.node.set?.File === file)?.id as string | undefined, id = old ?? fresh(name), wire = (from: string[], at: string[]) => ({ do: 'connect', graph: 'root', from, to: at });
  const opens = old ? [] : [{ do: 'addNode', graph: 'root', id, node: { use: `artlux/${use}@1`, set: { File: file } } }];
  if (use !== 'video-file' || kind === 'content') return [...opens, wire([id, out!], to)];
  const plays = fresh(`${name}-plays`); return [...opens, { do: 'addNode', graph: 'root', id: plays, node: { use: 'artlux/timeline@1', set: { Sound: true } } }, wire([id, out!], [plays, 'Film 1']), wire([plays, 'Picture'], to)];
}

/** `p`: the piece before this edit. `said`: gets what was done instead. Null: nothing can be put right. */
export function settle(p: Project, given: unknown, said: string[]): unknown[] | null {
  if (!isObj(given)) return null;
  const e = given, m = isObj(e.machine) ? e.machine : null, g = graphAt(p, String(m ? m.graph : e.graph ?? 'root')), at = m && g ? machineAt(g, String(m.node), Array.isArray(m.inside) ? m.inside.map(String) : []) : undefined;
  /** Not there, and nothing has nearly this name: it is gone, which is what was asked for. */
  const gone = (what: string, id: unknown, known: string[]) => { if (typeof id !== 'string' || slip(id, known)) return null; said.push(`There was no ${what} ${word(line(id, 80))}, so nothing had to be removed.`); return []; };
  const there = (what: string, id: string) => { said.push(`The ${what} ${word(id)} was there already, just like this.`); return []; };
  // A state or an arrow of another level of the same Automata, where only one level has it.
  if (m && at && g) {
    const all = levels(g.nodes[String(m.node)]?.machine), a = isObj(e.arrow) ? e.arrow : null, state = /State$|^setFirst$/.test(e.do) && e.do !== 'addState', arrow = /^(change|remove|move)Arrow$/.test(e.do);
    const mine = (l: Machine) => (state ? has(l.states, e.id) : arrow ? l.arrows.some(x => x.id === e.id) : a ? has(l.states, a.from) && has(l.states, a.to) : false), l = all.filter(x => mine(x.m));
    if ((state || arrow || a) && !mine(at) && l.length === 1) { const { inside: _, ...top } = m; return [{ ...e, machine: { ...top, ...(l[0]!.way.length && { inside: l[0]!.way }) } }]; }
    const c = isObj(e.change) ? e.change : null;
    // It has all of a new one, and there is none with this id.
    if (e.do === 'changeArrow' && c && !l.length && has(at.states, c.from) && has(at.states, c.to) && isObj(c.when) && typeof e.id === 'string') { said.push(`There was no arrow ${word(e.id)}, so it is a new one.`); const { if: only_, ...rest } = c; return [{ do: 'addArrow', machine: m, arrow: { id: e.id, ...rest, ...(isObj(only_) && { if: only_ }) } }]; }
    if (e.do === 'removeArrow' && !l.length) { said.push(`There was no arrow ${word(line(String(e.id), 80))}, so nothing had to be removed. Those that are there: ${some(at.arrows.map(x => `${word(x.id)} (${word(x.from)} to ${word(x.to)})`), 12)}.`); return []; }
    if (e.do === 'removeState' && !l.length) return gone('state', e.id, stateNames(at).flatMap(x => [x.id, x.name ?? x.id]));
    // The arrows of a state stand beside the states, not in them.
    const s = e.do === 'addState' ? e.state : e.do === 'changeState' ? c : null;
    if (isObj(s) && Array.isArray(s.arrows) && s.inside === undefined && s.states === undefined && s.arrows.every(x => isObj(x) && typeof (x.from ?? e.id) === 'string' && typeof x.to === 'string')) {
      const { arrows, ...rest } = s, own = e.do === 'addState' || Object.keys(rest).length ? [{ ...e, [e.do === 'addState' ? 'state' : 'change']: rest }] : [];
      return [...own, ...(arrows as Obj[]).map(x => { const { id, ...y } = { from: e.id, ...x } as Obj; return id !== undefined && at.arrows.some(z => z.id === id) ? { do: 'changeArrow', machine: m, id, change: y } : { do: 'addArrow', machine: m, arrow: { ...(id !== undefined && { id }), ...y } }; })];
    }
    if (e.do === 'addState' && has(at.states, e.id) && isObj(e.state) && within(e.state, at.states[e.id])) return there('state', e.id);
    if (a && e.do === 'addArrow' && at.arrows.some(x => x.id === a.id && within(a, x))) return there('arrow', a.id);
  }
  // An arrow hears events. A switch into a word of an Automata can only mean: when it goes on.
  if (e.do === 'connect' && g) { const l = switched(p, e, said); if (l) return l; }
  if (e.do === 'removeNode' && g && !has(g.nodes, e.id)) {
    // "logic/rest": a state, written as look writes its place.
    const [node, ...way] = String(e.id).split('/'), last = way.pop(); if (last !== undefined && has(g.nodes, node) && g.nodes[node]!.machine) return [{ do: 'removeState', machine: { graph: e.graph ?? 'root', node, ...(way.length && { inside: way }) }, id: last }];
    return gone('node', e.id, nodeNames(p, g).flatMap(x => [x.id, x.name ?? x.id]));
  }
  if (e.do === 'removeChannel' && !has(p.channels, e.id)) return gone('channel', e.id, Object.entries(p.channels).flatMap(([k, c]) => [k, c.name]));
  if (e.do === 'removeOutput' && !has(p.room.outputs, e.id)) return gone('output', e.id, outputNames(p).flatMap(x => [x.id, x.name ?? x.id]));
  if (e.do === 'removePart' && (e.as === 'block' || e.as === 'puck')) { const l = p[`${e.as as 'block' | 'puck'}s`], id = e.id ?? (isObj(e.part) ? e.part.id : e.part); if (typeof id === 'string' && (e.id === undefined || 'part' in e)) return [{ do: 'removePart', as: e.as, id: id.replace(/^(block|puck):/, '') }]; if (l && !has(l, e.id)) return gone(e.as === 'puck' ? 'puck UI' : 'block', e.id, Object.entries(l).flatMap(([k, x]) => [k, x.name])); }
  if (e.do === 'disconnect' && g) {
    const ends = [e.from, e.to].map(x => (Array.isArray(x) ? x.map(String).filter(Boolean) : typeof x === 'string' && x ? [x] : [])) as [string[], string[]];
    if (ends.some(x => x[0] !== undefined && !has(g.nodes, x[0]) && slip(x[0], nodeNames(p, g).flatMap(n => [n.id, n.name ?? n.id])))) return null;
    const fits = (x: string[], w: readonly string[]) => x.every((v, i) => v === w[i]), l = g.wires.filter(w => fits(ends[0], w.from) && fits(ends[1], w.to));
    // One end only, or a node without its pin: the one wire that this can be.
    if (l.length === 1) return [{ ...e, from: [...l[0]!.from], to: [...l[0]!.to] }];
    // The wire that was made of it, through a node between: that one is cut, or the switch would still be heard.
    const via = !l.length ? throughNode(g, ends) : [];
    if (via.length === 1) { said.push(`Taken as ${word(via[0]!.from[0])}.${pin(via[0]!.from[1])} > ${word(via[0]!.to[0])}.${pin(via[0]!.to[1])}: that is the wire of this switch.`); return [{ ...e, from: [...via[0]!.from], to: [...via[0]!.to] }]; }
    // Several, or another wire between the same two: which one was meant is the question.
    if (l.length || !ends[0].length || !ends[1].length || g.wires.some(w => w.from[0] === ends[0][0] && w.to[0] === ends[1][0])) return null;
    said.push(`There was no wire ${line(ends.map(x => x.map(pin).join('.')).join(' > '), 160)}, so nothing had to be cut.`); return [];
  }
  if (e.do === 'addNode' && g && isObj(e.node)) {
    if (has(g.nodes, e.id)) return within(e.node, g.nodes[e.id]) ? there('node', e.id) : null;
    // {"Transform": {"node": "place"}}, or "place.Transform" where no text is wanted: what is meant is a wire.
    const pins = libraryPins(String(e.node.use), isObj(e.node.set) ? e.node.set : {})?.in ?? pinsOfPart(p, String(e.node.use)), keep: [string, unknown][] = [], wires: Obj[] = [];
    for (const [k, v] of Object.entries(isObj(e.node.in) ? e.node.in : {})) {
      const x = isObj(v) && 'value' in v ? v.value : v, kind = pins.find(y => y.name === k)?.kind, dot = typeof x === 'string' && kind !== undefined && !['text', 'choice', 'content'].includes(kind) ? /^([\w-]+)\.(.+)$/.exec(x) : null, node = dot ? dot[1] : isObj(x) && typeof x.node === 'string' ? x.node : undefined, out = dot ? dot[2] : isObj(x) ? x.pin ?? x.output : undefined;
      const opened = g === p.root ? fromFile(p, [String(e.id), k], kind, x, [{ id: e.id }, ...wires]) : null;
      if (opened) { wires.push(...opened); said.push(`${line(String(x), 100)} comes to ${word(String(e.id))}.${pin(k)} through a node of its own.`); }
      else if (node !== undefined && (!dot || has(g.nodes, node))) wires.push({ do: 'connect', graph: e.graph ?? 'root', from: typeof out === 'string' ? [node, out] : [node], to: [e.id, k] }); else keep.push([k, v]);
    }
    if (wires.length) { const { in: _, ...node } = e.node; return [{ ...e, node: { ...node, ...(keep.length && { in: Object.fromEntries(keep) }) } }, ...wires]; }
  }
  if (e.do === 'setInput' && g === p.root && has(p.root.nodes, e.id)) {
    const x = isObj(e.input) && 'value' in e.input ? e.input.value : e.input, l = fromFile(p, [e.id, String(e.name)], pinsOfNode(p, 'root', e.id, libraryPins)?.in.find(y => y.name === e.name)?.kind, x);
    if (l) { said.push(`${line(String(x), 100)} comes to ${word(e.id)}.${pin(String(e.name))} through a node of its own.`); return l; }
  }
  if (e.do === 'addPart' && (e.as === 'block' || e.as === 'puck') && isObj(e.part) && has(p[`${e.as as 'block' | 'puck'}s`], e.part.id) && within(e.part, p[`${e.as as 'block' | 'puck'}s`][e.part.id])) return there(e.as === 'puck' ? 'puck UI' : 'block', e.part.id);
  return null;
}
/** The node that fires when a switch goes on: Limit 0.5 is crossed as 0 becomes 1. */
const ON = 'artlux/threshold@1', GOES = 'Goes Above';
/** One that does just this with this switch already: its Limit and Margin as they come. */
const goesOn = (g: Graph, from: readonly string[]): string | undefined => Object.keys(g.nodes).find(k => { const n = g.nodes[k]!, limit = n.in?.Limit, margin = n.in?.Margin, into = g.wires.filter(w => w.to[0] === k); return n.use === ON && (!limit || 'value' in limit && limit.value === 0.5) && (!margin || 'value' in margin && !margin.value) && into.length === 1 && into[0]!.to[1] === 'Value' && into[0]!.from[0] === from[0] && into[0]!.from[1] === from[1]; });
/** The wires out of such a node that carry the switch of `ends[0]` to the word of `ends[1]`. */
function throughNode(g: Graph, [from, to]: [string[], string[]]): Graph['wires'] {
  const k = from.length === 2 && to.length === 2 ? goesOn(g, from) : undefined;
  return k === undefined ? [] : g.wires.filter(w => w.from[0] === k && w.from[1] === GOES && w.to[0] === to[0] && w.to[1] === to[1]);
}
/** A switch wired to a word of an Automata. Null: something else; a number or a list stays refused, and so does any other input that takes an event. */
function switched(p: Project, e: Obj, said: string[]): Obj[] | null {
  const path = String(e.graph ?? 'root'), g = graphAt(p, path), from = e.from, to = e.to;
  if (!g || !Array.isArray(from) || !Array.isArray(to) || !has(g.nodes, from[0]) || !has(g.nodes, to[0]) || !g.nodes[to[0]]!.machine) return null;
  if (pinsOfNode(p, path, from[0], libraryPins)?.out.find(x => x.name === from[1])?.kind !== 'switch' || pinsOfNode(p, path, to[0], libraryPins)?.in.find(x => x.name === to[1])?.kind !== 'event') return null;
  const old = goesOn(g, from), id = old ?? freshId(Object.keys(g.nodes), slug(`${from[0]}-${to[1]}`) || 'goes-on'), graph = e.graph ?? 'root';
  const wire = (a: string[], b: string[]) => ({ do: 'connect', graph, from: a, to: b });
  said.push(`Taken as ${word(from[0])}.${pin(String(from[1]))} > ${word(id)}.Value and ${word(id)}.${pin(GOES)} > ${word(to[0])}.${pin(String(to[1]))}: an arrow hears an event, and this Threshold${old ? ', which is there,' : ''} fires when the switch goes on.`);
  return [...(old ? [] : [{ do: 'addNode', graph, id, node: { use: ON } }]), wire([...from], [id, 'Value']), wire([id, GOES], [...to])];
}
/** The same for any other input that takes an event, to be done by the one who asks: the node and its two wires. */
export function byThreshold(p: Project, e: Obj): string | null {
  const path = String(e.graph ?? 'root'), g = graphAt(p, path), [from, to] = [e.from, e.to];
  if (!g || !Array.isArray(from) || !Array.isArray(to) || !has(g.nodes, from[0])) return null;
  const id = freshId(Object.keys(g.nodes), slug(`${from[0]}-${from[1]}`) || 'goes-on'), graph = path === 'root' ? {} : { graph: path };
  return `An event fires when a switch goes on through a Threshold: ${json({ do: 'addNode', ...graph, id, use: ON })}, then ${json({ do: 'connect', ...graph, from: from.join('.'), to: `${id}.Value` })} and ${json({ do: 'connect', ...graph, from: `${id}.${GOES}`, to: to.join('.') })}.`;
}
function pinsOfPart(p: Project, use: string): PinSpec[] { const [as, id] = use.split(':') as [string, string?], l = as === 'block' ? p.blocks : as === 'puck' ? p.pucks : undefined; return l && has(l, id) ? l[id]!.inputs as PinSpec[] : []; }

const slug = (s: string) => s.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 30);
/** Before anything is tried: a new thing without an id gets one from its name, an id with a space in it is written without, and a choice that is said in other words becomes that choice. */
export function named(p: Project, given: unknown[]): unknown[] {
  const taken = new Set(given.map(e => (isObj(e) ? String(e.id ?? '') : '')));
  const right = (n: unknown): unknown => {
    if (!isObj(n) || typeof n.use !== 'string') return n;
    const l = libraryPins(only(n.use, []) ?? n.use, isObj(n.set) ? n.set : {}); if (!l) return n;
    const side = (o: unknown, specs: PinSpec[] | undefined) => (isObj(o) ? Object.fromEntries(Object.entries(o).map(([k, v]) => { const s = specs?.find(x => x.name === k); return [k, s ? isObj(v) && 'value' in v ? { ...v, value: choice(s, v.value) } : choice(s, v) : v]; })) : o);
    return { ...n, ...(n.set !== undefined && { set: side(n.set, l.set) }), ...(n.in !== undefined && { in: side(n.in, l.in) }) };
  };
  return given.map(e => {
    if (!isObj(e)) return e;
    if (e.do === 'addPart' && isObj(e.part?.graph?.nodes)) return { ...e, part: { ...e.part, graph: { ...e.part.graph, nodes: Object.fromEntries(Object.entries(e.part.graph.nodes).map(([k, n]) => [k, right(n)])) } } };
    if (e.do !== 'addNode' || !isObj(e.node)) return e;
    let id = e.id;
    if (id === undefined || typeof id === 'string' && /\s/.test(id)) { const l = graphAt(p, String(e.graph ?? 'root'))?.nodes ?? {}, want = slug(String(id ?? e.node.name ?? String(e.node.use).replace(/^(artlux\/|block:|puck:)|@.*$/g, ''))) || 'node'; id = id !== undefined && !taken.has(want) ? want : freshId([...Object.keys(l), ...taken], want); taken.add(id); }
    return { ...e, id, node: right(e.node) };
  });
}
/** "Puck 1" for the choice 1: the only one that is a word of what was said. */
export function choice(s: PinSpec, v: unknown): unknown {
  if (s.kind !== 'choice' || !s.choices || typeof v !== 'string' && typeof v !== 'number' || s.choices.includes(v as string)) return v;
  const said = String(v), hit = only(said, s.choices.map(id => ({ id }))) ?? ((l: string[]) => (l.length === 1 ? l[0] : undefined))(s.choices.filter(c => said.toLowerCase().split(/[^\p{L}\p{N}]+/u).includes(c.toLowerCase())));
  return hit ?? v;
}
/** What would be right for an id that is taken by something else: the change of that one, or a second one. */
export function takenBy(p: Project, e: Obj): string[] {
  const g = graphAt(p, String(e.graph ?? 'root')), old = e.do === 'addNode' && g && has(g.nodes, e.id) ? g.nodes[e.id]! : null;
  if (!old || !g) return [];
  const free = freshId(Object.keys(g.nodes), e.id), where = e.graph && e.graph !== 'root' ? { graph: e.graph } : {};
  const pins = pinsOfNode(p, String(e.graph ?? 'root'), e.id, libraryPins), set = old.use === e.node?.use ? [...Object.entries((e.node.in ?? {}) as Obj).filter(([k, v]) => !within(v, old.in?.[k]) && pins?.in.some(x => x.name === k)).map(([name, v]) => ({ do: 'setInput', ...where, id: e.id, name, input: isObj(v) && 'value' in v ? v.value : v })), ...Object.entries((e.node.set ?? {}) as Obj).filter(([k, v]) => !within(v, old.set?.[k]) && pins?.set?.some(x => x.name === k)).map(([name, value]) => ({ do: 'setSetting', ...where, id: e.id, name, value }))] : [];
  return [`${word(e.id)} is there: ${old.use}.${set.length ? ` To change that one: ${json(set.slice(0, 6))}.` : ''} For a second one take another id, which is free: "${free}".`];
}
