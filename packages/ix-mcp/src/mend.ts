// A small model writes the name of a node where its id is wanted, "film.Film" for a pin, a bare number for an input. When only ONE thing can be meant, it is
// taken; what could be two things is refused as before. Only an edit that was refused comes here, so a right one is never touched.
import { ID, inEnglish, knows, LIBRARY, libraryPins, NEW_THING } from '@artlux/ix-contracts';
import type { Graph, PinSpec, Pins, Project } from '@artlux/ix-contracts';
import { applyEdits, graphAt, graphs, nodeName, pinsOfNode, playedNodes } from '@artlux/ix-project';
import { machineAt } from './place.ts';
import { channelNames, deviceNames, graphNames, graphOf, nodeNames, objectNames, outputNames, stateNames } from './say.ts';
import { asStates } from './states.ts';
import { bare, id as word, json, only, pin, quote, refuse } from './text.ts';
import type { Named } from './text.ts';

type Obj = Record<string, any>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const pins = (l: PinSpec[] | undefined): Named[] => (l ?? []).map(x => ({ id: x.name, name: `${x.name} ${x.kind}` })); // As find writes it: "Background colour = …".

const only1 = <T>(l: T[]): T | undefined => (l.length === 1 ? l[0] : undefined);
export const idFrom = (s: string): string | undefined => s.normalize('NFD').toLowerCase().replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '') || undefined;
/** What each of the common edits can say. The last thing that is tried: another name for a field has been understood before. */
export const FIELDS: Record<string, string[]> = { addPart: ['as', 'part'], addNode: ['graph', 'id', 'node'], removeNode: ['graph', 'id'], renameNode: ['graph', 'id', 'name'], setInput: ['graph', 'id', 'name', 'input'], setSetting: ['graph', 'id', 'name', 'value'], connect: ['graph', 'from', 'to'], disconnect: ['graph', 'from', 'to'],
  addState: ['machine', 'id', 'state'], changeState: ['machine', 'id', 'change'], removeState: ['machine', 'id'], setFirst: ['machine', 'id'], addArrow: ['machine', 'arrow', 'before'], changeArrow: ['machine', 'id', 'change'], removeArrow: ['machine', 'id'], removePart: ['as', 'id'] };
const STRAY = new Set([...Object.values(FIELDS).flat(), 'play', 'as', 'to', 'from', 'settings']);
// ── values, as a model writes them ─────────────────────────────────
type RGB = { r: number; g: number; b: number };
const COLOURS: [string, number, number, number][] = [['red rouge', 1, 0, 0], ['green vert', 0, 1, 0], ['blue bleu', 0, 0, 1], ['yellow jaune', 1, 1, 0], ['orange', 1, 0.5, 0], ['purple violet', 0.5, 0, 0.5], ['pink rose', 1, 0.4, 0.7], ['white blanc', 1, 1, 1], ['black noir', 0, 0, 0], ['grey gray gris', 0.5, 0.5, 0.5], ['brown marron', 0.6, 0.3, 0.1], ['turquoise', 0.25, 0.88, 0.82]];
const colourSaid = (c: RGB) => json(Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Math.round(v * 100) / 100])));
/** {"r":255,"g":128,"b":0}: whole numbers to 255, one of them 2 or more, can only be counted to 255. Null: it is not that. */
function fromBytes(v: unknown, said: string[]): RGB | null {
  if (!isObj(v) || Object.keys(v).sort().join() !== 'b,g,r') return null;
  const l = [v.r, v.g, v.b]; if (!l.every(x => Number.isInteger(x) && x >= 0 && x <= 255) || !l.some(x => x >= 2)) return null;
  const c = { r: v.r / 255, g: v.g / 255, b: v.b / 255 };
  said.push(`Taken as ${colourSaid(c)}: a colour goes from 0 to 1.`); return c;
}
/** A comma and three digits is a thousand for one person and a fraction for the next: not taken. */
const NUMBER = /^-?(\d+(\.\d+)?|\d+,(\d\d?|\d{4,})|0,\d+)$/;
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), pair = (x: unknown): x is [number, number] => Array.isArray(x) && x.length === 2 && x.every(isNum);
/** What a pin of this kind can only mean by it. Anything else comes back as it is, to be refused. */
function value(v: unknown, s: PinSpec | undefined, said: string[]): unknown {
  if (!s) return v;
  if (isObj(v) && 'value' in v) return { ...v, value: value(v.value, s, said) };
  const many = !!s.many || !!s.also?.includes('list'), each = () => (many ? (v as unknown[]).map(x => value(x, s, said)) : v), took = (c: RGB, why?: string) => { said.push(`Taken as ${colourSaid(c)}${why ? `: ${why}` : ''}.`); return c; };
  if (s.kind === 'colour') {
    if (Array.isArray(v)) return v.length === 3 && v.every(x => isNum(x) && x >= 0 && x <= 1) ? took({ r: v[0], g: v[1], b: v[2] }) : each();
    if (typeof v === 'string') {
      const t = v.trim().toLowerCase(), long = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(t); if (long) return { r: parseInt(long[1]!, 16) / 255, g: parseInt(long[2]!, 16) / 255, b: parseInt(long[3]!, 16) / 255 };
      const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(t); if (short) return took({ r: parseInt(short[1]!, 16) / 15, g: parseInt(short[2]!, 16) / 15, b: parseInt(short[3]!, 16) / 15 });
      const fn = /^rgb\(\s*(\d+)(?:\s*,\s*|\s+)(\d+)(?:\s*,\s*|\s+)(\d+)\s*\)$/.exec(t), l = fn?.slice(1).map(Number); if (l && l.every(x => x <= 255)) return took({ r: l[0]! / 255, g: l[1]! / 255, b: l[2]! / 255 });
      const named = COLOURS.find(c => c[0].split(' ').includes(t)); return named ? took({ r: named[1], g: named[2], b: named[3] }, t) : v;
    }
    // Half a colour: what is not said is dark.
    const full = isObj(v) && !('channel' in v) && Object.keys(v).length && Object.keys(v).every(k => 'rgb'.includes(k)) ? { r: 0, g: 0, b: 0, ...v } : v;
    return fromBytes(full, said) ?? full;
  }
  if (Array.isArray(v)) {
    if (s.kind === 'point') return pair(v) ? { x: v[0], y: v[1] } : many && v.length && v.every(pair) ? v.map(([x, y]) => ({ x, y })) : each();
    if (s.kind === 'number' && !many && v.length === 1) { const one = value(v[0], s, said); return isNum(one) ? one : v; }
    return each();
  }
  if (s.kind === 'number' && typeof v === 'string' && NUMBER.test(v.trim())) return Number(v.trim().replace(',', '.'));
  if (s.kind === 'switch' && (v === 'true' || v === 'false')) return v === 'true';
  return v;
}
/** The pins of a block or puck UI of the project, or of one that the list makes. */
function partPins(p: Project, use: string, list: unknown[] = []): Pins | null {
  const m = /^(block|puck):(.+)$/.exec(use); if (!m) return null;
  const made = (list as (Obj | null)[]).find(e => e?.do === 'addPart' && e.as === m[1] && e.part?.id === m[2])?.part, had = p[`${m[1] as 'block' | 'puck'}s`], part = made ?? (Object.hasOwn(had, m[2]!) ? had[m[2]!] : undefined);
  // A part that the model has written may be anything at all.
  const named = (l: unknown) => (Array.isArray(l) ? l.filter(x => isObj(x) && typeof x.name === 'string') : []) as PinSpec[];
  return part ? { in: named(part.inputs), out: named(part.outputs) } : null;
}
/** A colour counted to 255 is taken by the contract as it is, and then glows white: so this one looks at every edit, not only at a refused one. */
export function colours(p: Project, list: unknown[], say: (k: number, s: string) => void): unknown[] {
  const nodes = new Map<string, Obj>();
  const pinsOf = (n: Obj | undefined): Pins | null => (typeof n?.use !== 'string' ? null : partPins(p, n.use, list) ?? libraryPins(n.use, isObj(n.set) ? n.set : {}));
  return list.map((given, k) => {
    if (!isObj(given)) return given;
    const said: string[] = [], colour = (v: unknown, s: PinSpec | undefined): unknown => {
      if (s?.kind !== 'colour') return v;
      if (Array.isArray(v)) return v.map(x => colour(x, s));
      if (isObj(v) && 'value' in v) { const is = colour(v.value, s); return is === v.value ? v : { ...v, value: is }; }
      return fromBytes(v, said) ?? v;
    };
    const side = (o: unknown, specs: PinSpec[] | undefined) => (isObj(o) ? Object.fromEntries(Object.entries(o).map(([n, v]) => [n, colour(v, specs?.find(x => x.name === n))])) : o);
    const node = (n: Obj) => { const l = pinsOf(n); return l ? { ...n, ...(n.in !== undefined && { in: side(n.in, l.in) }), ...(n.set !== undefined && { set: side(n.set, l.set) }) } : n; };
    let e: Obj = given;
    if (e.do === 'addNode' && isObj(e.node)) { nodes.set(`${e.graph ?? 'root'} ${e.id}`, e.node); e = { ...e, node: node(e.node) }; }
    else if (e.do === 'addPart' && isObj(e.part?.graph?.nodes)) e = { ...e, part: { ...e.part, graph: { ...e.part.graph, nodes: Object.fromEntries(Object.entries(e.part.graph.nodes as Obj).map(([n, x]) => [n, isObj(x) ? node(x) : x])) } } };
    else if (e.do === 'setInput' || e.do === 'setSetting') {
      const path = String(e.graph ?? 'root'), there = graphAt(p, path)?.nodes, l = pinsOf(nodes.get(`${path} ${e.id}`) ?? (there && Object.hasOwn(there, String(e.id)) ? there[String(e.id)] : undefined));
      if (l) e = e.do === 'setInput' ? { ...e, input: colour(e.input, l.in.find(x => x.name === e.name)) } : { ...e, value: colour(e.value, l.set?.find(x => x.name === e.name)) };
    }
    for (const s of said) say(k, s);
    return said.length ? e : given;
  });
}

// ── connect, names and ids, before the edits are read ───────────────
/** `connect` as other programs write it. An end that is said twice could be either. `where`: how a refusal begins. */
export function ends(given: unknown, where: string): unknown {
  if (!isObj(given) || given.do !== 'connect' && given.do !== 'disconnect') return given;
  const e: Obj = { ...given }, twice = (a: string, b: string) => refuse(`${where}"${a}" and "${b}" say the same end: send one of them. Nothing was changed.`);
  for (const [other, k] of [['source', 'from'], ['target', 'to']] as const) if (other in e) { if (k in e) twice(k, other); e[k] = e[other]; delete e[other]; }
  if (typeof e.wire === 'string') { const l = e.wire.split(/\s*-?>\s*/); if (l.length === 2) { for (const k of ['from', 'to']) if (k in e) twice(k, 'wire'); [e.from, e.to] = l; delete e.wire; } }
  // Several wires in one: each becomes a connect of its own, under the number of this edit.
  if (Array.isArray(e.wires) && e.wires.every(isObj)) { for (const k of ['from', 'to']) if (k in e) twice(k, 'wires'); const { do: of, ...rest } = e; return { ...rest, do: 'wires', of }; }
  for (const k of ['from', 'to']) { const x = e[k]; if (isObj(x) && Object.keys(x).length === 2 && typeof x.node === 'string' && typeof x.pin === 'string') e[k] = [x.node, x.pin]; }
  return e;
}
const english = knows(Object.values(LIBRARY));
const libraryNames = (): Named[] => Object.keys(LIBRARY).flatMap(id => [{ id, name: LIBRARY[id]!.name }, { id, name: id.replace(/^artlux\/|@.*$/g, '') }]);
/** Two nodes of one name need more than the name to be told apart. */
const BLURB: Record<string, string> = { 'artlux/text-2d@1': 'flat words', 'artlux/text-3d@1': 'words in a 3D scene' };
/** The node of the library that a name can only mean: another version of it, or its French word. Null: leave it. */
function nodeMeant(p: Project, use: string, taken: ReadonlySet<string>, where: string): string | null {
  if (Object.hasOwn(LIBRARY, use) || ['automata', 'in', 'out'].includes(use) || taken.has(use)) return null;
  const other = /^artlux\/([\w-]+)(?:@\d+)?$/.exec(use); if (other) return Object.hasOwn(LIBRARY, `artlux/${other[1]}@1`) ? `artlux/${other[1]}@1` : null;
  if (/[/:]/.test(use) || only(use, [...libraryNames(), ...graphNames(p).slice(1)]) !== undefined) return null;
  const called = (w: string) => [...new Set(libraryNames().filter(x => bare(x.name!) === bare(w)).map(x => x.id))].sort();
  let hits = called(use);
  if (!hits.length) { const { text, read, sure } = inEnglish(use, english); hits = read.length && sure ? called(text) : []; }
  if (hits.length > 1) refuse(`${where}${quote(use, 60)} can be ${hits.map(k => `${k} (${BLURB[k] ?? LIBRARY[k]!.category})`).join(' or ')}. Nothing was changed.`);
  return hits[0] ?? null;
}
const MAKES = /^(add(Node|State|Block)|make[A-Z]\w*|set(Channel|Output|Object))$/;
/** "éclair", "3d" and 3 cannot be ids, and what each can only become is plain. Put right in the whole list, wherever it is named; and a node by another name. `say`: for the edit k, what was done instead. */
export function putRight(p: Project, given: unknown[], where: (k: number, e: Obj) => string, say: (k: number, s: string) => void): unknown[] {
  const l = given as (Obj | null)[], there = graphs(p).flatMap(g => Object.keys(g.graph.nodes));
  const declared = l.flatMap((e, k) => (!isObj(e) ? [] : [e.do === 'addPart' ? e.part?.id : e.do === 'addArrow' ? e.arrow?.id : MAKES.test(String(e.do)) ? e.id : undefined].flatMap(x => (typeof x === 'string' || typeof x === 'number' ? [{ k, x }] : []))));
  const taken = new Set([...there, ...[p.channels, p.blocks, p.pucks, p.room.outputs, p.room.objects ?? {}].flatMap(r => Object.keys(r)), ...declared.map(d => String(d.x))]), now = new Map<string, string>();
  for (const { k, x } of declared) {
    const old = String(x); if (now.has(old) || typeof x === 'string' && ID.test(x)) continue;
    const plain = old.normalize('NFD').replace(/\p{M}/gu, ''), want = /^\d/.test(plain) ? `n${plain}` : plain;
    if (want === old || !ID.test(want) || taken.has(want)) continue;
    taken.add(want); now.set(old, want); say(k, `Taken as ${want}: an id has letters, digits, - and _, and begins with a letter.`);
  }
  /** Only where an id or a pin of one stands: a text "3" stays a text. */
  const id = (v: unknown): unknown => (typeof v === 'string' || typeof v === 'number' ? now.get(String(v)) ?? v : v);
  const end = (v: unknown): unknown => { if (Array.isArray(v)) return v.length === 2 && typeof v[1] === 'string' ? [id(v[0]), v[1]] : v.map(end); if (typeof v !== 'string') return walk(v); const dot = v.indexOf('.'); return now.get(v) ?? (dot > 0 && now.has(v.slice(0, dot)) ? now.get(v.slice(0, dot)) + v.slice(dot) : v); };
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    // Not the project that stands on a makeScene: it is no plain text of the model.
    if (!isObj(v) || Object.getPrototypeOf(v) !== Object.prototype) return v;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ['id', 'node', 'play', 'first', 'channel', 'Channel', 'Output', 'Object'].includes(k) && !isObj(x) ? id(x) : ['from', 'to', 'nodes', 'split', 'out', 'key', 'in'].includes(k) && !isObj(x) ? end(x) : (k === 'use' || k === 'graph') && typeof x === 'string' ? x.replace(/^(block|puck):(.+)$/, (s, as: string, n: string) => (now.has(n) ? `${as}:${now.get(n)}` : s)) : walk(x)]));
  };
  // A place where "from" and "to" are words and not nodes.
  const renamed = !now.size ? l : l.map(e => (!isObj(e) || /^rename/.test(String(e.do)) ? e : walk(e) as Obj));
  const names = new Set([...there, ...declared.map(d => now.get(String(d.x)) ?? String(d.x))]);
  return renamed.map((e, k) => {
    if (!isObj(e)) return e;
    const use = (n: unknown): unknown => { if (!isObj(n) || typeof n.use !== 'string') return n; const meant = nodeMeant(p, n.use, names, where(k, e)); if (meant === null) return n; say(k, `Taken as ${meant}.`); return { ...n, use: meant }; };
    if (e.do === 'addNode') return isObj(e.node) ? { ...e, node: use(e.node) } : use(e);
    if (e.do === 'addPart' && isObj(e.part?.graph?.nodes)) return { ...e, part: { ...e.part, graph: { ...e.part.graph, nodes: Object.fromEntries(Object.entries(e.part.graph.nodes as Obj).map(([n, x]) => [n, use(x)])) } } };
    return e;
  });
}

/** `p`: the piece with the edits before this one. `left`: gets the fields that were left out, `said` what was understood in another way than it stands there. The same object when nothing can be put right. */
export function mend(p: Project, given: unknown, left: string[] = [], said: string[] = []): unknown {
  if (!isObj(given)) return given;
  const e = structuredClone(given) as Obj;
  const fix = (o: unknown, k: string, known: Named[]) => { if (isObj(o) && typeof o[k] === 'string') o[k] = only(o[k], known) ?? o[k]; };
  const channels = channelNames(p), condition = (c: unknown): unknown => {
    // "hour above 18 and score is 3"
    const l = typeof c === 'string' ? c.split(/\s+and\s+/i).map(x => /^\s*(.+?)\s*(is not|not|is|above|below|==?|!=|>(?!=)|<(?!=))\s*(.+?)\s*$/i.exec(x)) : [null];
    return l.every(x => x) ? { all: l.map(x => ({ channel: x![1], op: ({ 'is not': 'not', '=': 'is', '==': 'is', '!=': 'not', '>': 'above', '<': 'below' } as Record<string, string>)[x![2]!.toLowerCase()] ?? x![2]!.toLowerCase(), value: /^-?\d+(\.\d+)?$/.test(x![3]!) ? Number(x![3]) : /^(true|false)$/.test(x![3]!) ? x![3] === 'true' : x![3]!.replace(/^(["'])(.*)\1$/, '$2') })) } : c;
  }, cond = (c: unknown) => { if (isObj(c)) for (const k of ['all', 'any']) if (Array.isArray(c[k])) c[k] = c[k].map(other); if (isObj(c)) for (const l of [c.all, c.any].flat()) { fix(l, 'channel', channels); if (isObj(l)) test(l); } };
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
    // "Above true" of a switch can only mean: it is on.
    if (kind === 'switch' && typeof l.value === 'boolean' && (l.op === 'above' && l.value || l.op === 'below' && !l.value)) l.op = 'is';
  };
  /** {"not": one comparison} is that comparison the other way round. */
  const other = (x: unknown): unknown => {
    const inner = isObj(x) && Object.keys(x).join() === 'not' && isObj(x.not) ? x.not : null, one = inner && (Array.isArray(inner.all) && inner.all.length === 1 ? inner.all[0] : Array.isArray(inner.any) && inner.any.length === 1 ? inner.any[0] : 'channel' in inner ? inner : null); if (!isObj(one) || !('channel' in one)) return x;
    const l = { ...one }; fix(l, 'channel', channels); test(l);
    return l.op === 'is' || l.op === 'not' ? { ...l, op: l.op === 'is' ? 'not' : 'is' } : typeof l.value === 'number' && (l.op === 'above' || l.op === 'below') ? { ...l, op: l.op === 'above' ? 'below' : 'above', value: l.value + (l.op === 'above' ? 0.001 : -0.001) } : x;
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
    // An arrow on a value has one condition: what stands beside it belongs to it.
    if (isObj(arrow.when) && isObj(arrow.when.value) && Array.isArray(arrow.when.value.all) && isObj(arrow.if) && Array.isArray(arrow.if.all)) { const had = new Set(arrow.when.value.all.map((x: unknown) => JSON.stringify(x))); arrow.when = { ...arrow.when, value: { all: [...arrow.when.value.all, ...arrow.if.all.filter((x: unknown) => !had.has(JSON.stringify(x)))] } }; delete arrow.if; said.push(`An arrow on a value has one condition: what stood in "if" of ${JSON.stringify(arrow.id ?? 'the arrow').slice(0, 60)} is in "when" now.`); }
  };
  /** `{"value": …}` around a value that stands alone. */
  const input = (v: unknown, path: string) => { if (isObj(v) && ('states' in v || 'while' in v)) return { states: asStates(p, v.states ?? v.while, path) }; if (isObj(v) && 'channel' in v) { fix(v, 'channel', channels); return v; } return isObj(v) && 'value' in v || v === null ? v : { value: v }; };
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
    if (Array.isArray(x.arrows)) for (const a of x.arrows) if (isObj(a)) { fix(a, 'from', names); fix(a, 'to', names); if (a.if === null) delete a.if; arrowRight(a, true); a.id ??= fresh(x.arrows); }
  };
  const fresh = (l: unknown[]) => { const had = new Set(l.map(a => (isObj(a) ? a.id : undefined))); let n = 1; while (had.has(`a${n}`)) n++; return `a${n}`; };
  const node = (n: unknown, path: string) => {
    if (!isObj(n)) return;
    if (n.states !== undefined) n.states = asStates(p, n.states, path);
    machine(n.machine);
    if (typeof n.use === 'string') n.use = only(n.use, [...Object.keys(LIBRARY).flatMap(id => [{ id, name: LIBRARY[id]!.name }, { id, name: id.replace(/^artlux\/|@.*$/g, '') }]), { id: 'automata' }, ...graphNames(p).slice(1)]) ?? n.use;
    if (isObj(n.set)) for (const [k, known] of [['Channel', channels], ['Output', outputNames(p)], ['Device', deviceNames(p)], ['Object', objectNames(p)]] as const) fix(n.set, k, known);
    const l = Object.hasOwn(LIBRARY, String(n.use)) ? libraryPins(n.use, isObj(n.set) ? n.set : {}) : partPins(p, String(n.use));
    if (!l) return;
    // Entries, not `set[k] = v`: a key called __proto__ must arrive, to be refused.
    const set: [string, unknown][] = [], ins: [string, unknown][] = [];
    for (const [from, side] of [[n.set, 'set'], [n.in, 'in']] as const) for (const [k, v] of Object.entries(isObj(from) ? from : {})) {
      const asIn = only(k, pins(l.in)), asSet = only(k, pins(l.set)), into = side === 'in' ? (asIn ?? !asSet) : !asSet && asIn;
      // An empty field for what takes no words, or an empty channel: nothing stands there yet.
      if (into && (isObj(v) && v.channel === '' || (isObj(v) ? v.value : v) === '' && !['text', undefined].includes(l.in.find(y => y.name === asIn)?.kind))) continue;
      if (into) ins.push([asIn ?? k, input(value(v, l.in.find(y => y.name === asIn), said), path)]); else set.push([asSet ?? k, value(isObj(v) && Object.keys(v).join() === 'value' ? v.value : v, l.set?.find(y => y.name === asSet), said)]);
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
    const all = Object.entries(graphAt(p, String(e.graph ?? 'root'))?.nodes ?? {}).filter(([, n]) => n.machine).map(([k]) => k), at = typeof e.node === 'string' ? e.node : e.do === 'setFirst' && all.includes(String(e.id)) ? String(e.id) : all.length === 1 ? all[0] : isObj(e.arrow) ? only1(all.filter(k => ['from', 'to'].every(x => Object.hasOwn(graphAt(p, String(e.graph ?? 'root'))!.nodes[k]!.machine!.states, String(e.arrow[x]))))) : undefined;
    if (at !== undefined) { if (e.id === at) delete e.id; e.machine = { graph: e.graph ?? 'root', node: at }; delete e.graph; delete e.node; }
  }
  if (e.do === 'setFirst' && e.id === undefined) { const s = [e.state, e.value, e.first, e.to].find(x => typeof x === 'string'); if (s !== undefined) { e.id = s; delete e.state; } }
  if (e.do === 'setFirst' && typeof e.id === 'string') delete e.state;
  // The graph alone, where the machine is wanted: there is mostly one Automata in it.
  if (/^((add|change|remove|move)(State|Arrow)|setFirst)$/.test(String(e.do)) && !isObj(e.machine) && typeof e.graph === 'string') { const l = Object.entries(graphAt(p, e.graph)?.nodes ?? {}).filter(([, n]) => n.machine).map(([k]) => k), node = typeof e.node === 'string' ? e.node : typeof e.machine === 'string' ? e.machine : l.length === 1 ? l[0] : undefined; if (node !== undefined) { e.machine = { graph: e.graph, node }; delete e.graph; delete e.node; } }
  const m = isObj(e.machine) ? e.machine : null;
  if (m) { if (m.graph === undefined && e.graph === undefined) { const l = graphs(p).filter(x => x.graph.nodes[String(m.node)]?.machine); if (l.length === 1) m.graph = l[0]!.path; } m.graph ??= e.graph ?? 'root'; delete e.graph; graph(m); }
  const path = String(m ? m.graph : e.graph), g = graphAt(p, path);
  if (e.do === 'addNode') node(e.node, path);
  if (e.do === 'addPart' && isObj(e.part?.graph?.nodes)) for (const n of Object.values(e.part.graph.nodes)) node(n, `${e.as ?? 'block'}:${e.part.id}`);
  if (e.do === 'setPuck' && e.states === undefined && e.while !== undefined) { e.states = e.while; delete e.while; }
  if (e.do === 'setPuck' && e.states !== undefined && e.states !== null) e.states = asStates(p, e.states, path);
  if (g && !m) {
    const nodes = nodeNames(p, g), of = (id: unknown) => (typeof id === 'string' && Object.hasOwn(g.nodes, id) ? pinsOfNode(p, path, id, libraryPins) : null);
    if (e.do !== 'addNode') { fix(e, 'id', nodes); fix(e, 'node', nodes); }
    // Only when it is there was said: whose it is stays.
    if (e.do === 'setPuck' && e.puck === undefined && (e.states !== undefined || e.during !== undefined) && Object.hasOwn(g.nodes, String(e.id))) e.puck = g.nodes[String(e.id)]!.puck ?? null;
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
    // One end without its pin: the one that takes what comes, if there is only one such. Two numbers of a node are two things.
    if (e.do === 'connect' && Array.isArray(e.from) && Array.isArray(e.to) && e.from.length + e.to.length === 3) {
      const [a, b] = [e.from, e.to] as [string[], string[]], goes = (from: string[], to: string[]) => applyEdits(p, [{ do: 'connect', graph: path, from: from as [string, string], to: to as [string, string] }], libraryPins).ok;
      if (b.length === 1) { const l = (of(b[0])?.in ?? []).filter(i => goes(a, [b[0]!, i.name])); if (l.length === 1) e.to = [b[0], l[0]!.name]; } else { const l = (of(a[0])?.out ?? []).filter(o => goes([a[0]!, o.name], b)); if (l.length === 1) e.from = [a[0], l[0]!.name]; }
    }
    if (e.do === 'connect' && Array.isArray(e.from) && Array.isArray(e.to) && e.from.length === 2 && e.to.length === 2) {
      // A frame has an Index of its own inside, so the pin that was asked for as "Index" is called "Index 2".
      const [to, name] = e.to as [string, string], use = Object.hasOwn(g.nodes, to) ? g.nodes[to]!.use : '', part = use.startsWith('block:') && Object.hasOwn(p.blocks, use.slice(6)) ? p.blocks[use.slice(6)]! : null;
      if (part?.region && typeof name === 'string' && !of(to)?.in.some(x => x.name === name)) {
        const l = part.inputs.filter(x => x.name.toLowerCase().startsWith(`${name.toLowerCase()} `) && /^\d+$/.test(x.name.slice(name.length + 1)));
        if (l.length === 1) { e.to = [to, l[0]!.name]; said.push(`Taken as ${word(to)}.${pin(l[0]!.name)}.`); }
      }
      // A block that a state plays has no wires of its own: what it gives leaves by the Automata that plays it.
      const [from, out] = e.from as [string, string];
      if (Object.hasOwn(g.nodes, from) && typeof out === 'string' && playedNodes(g).has(from)) {
        const autos = Object.keys(g.nodes).filter(k => g.nodes[k]!.machine && playedNodes({ nodes: { [k]: g.nodes[k]! }, wires: [] } as Graph).has(from)), spec = of(from)?.out.find(x => x.name === out);
        if (autos.length === 1 && spec && (spec.kind !== 'event' || out === 'finished') && of(autos[0])?.out.some(x => x.name === out)) { e.from = [autos[0]!, out]; said.push(`Taken as ${word(autos[0]!)}.${pin(out)}: ${quote(nodeName(p, g.nodes[from]!, from), 60)} is played by a state.`); }
      }
    }
    // From a channel: the input reads it, no wire is needed.
    if (e.do === 'connect' && Array.isArray(e.from) && Array.isArray(e.to) && e.to.length === 2 && !Object.hasOwn(g.nodes, String(e.from[0]))) { const said = String(Array.isArray(given.from) && given.from.length > 1 && !String(given.from).includes('/') ? given.from[0] : given.from).replace(/^channels?[:/]/, ''), c = only(said, channels) ?? only(said.replace(/\.(Value|Output)$/i, ''), channels) ?? only(String(e.from[0]), channels); if (c !== undefined) { e.do = 'setInput'; e.id = e.to[0]; e.name = e.to[1]; e.input = { channel: c }; delete e.from; delete e.to; } }
    if (e.do === 'setInput' || e.do === 'setSetting') {
      const have = of(e.id), v = e.do === 'setInput' ? e.input : e.value;
      const asIn = typeof e.name === 'string' ? only(e.name, pins(have?.in)) : undefined, asSet = typeof e.name === 'string' ? only(e.name, pins(have?.set)) : undefined;
      if (asIn !== undefined && (e.do === 'setInput' || asSet === undefined)) { e.do = 'setInput'; e.name = asIn; e.input = input(value(v ?? e.value ?? null, have?.in.find(y => y.name === asIn), said), path); delete e.value; }
      else if (asSet !== undefined) { e.do = 'setSetting'; e.name = asSet; e.value = value(isObj(v) && Object.keys(v).join() === 'value' ? v.value : v, have?.set?.find(y => y.name === asSet), said); delete e.input; if (asSet === 'Channel') fix(e, 'value', channels); if (asSet === 'Output') fix(e, 'value', outputNames(p)); }
    }
  }
  // What changes is written like what is made, or under the name of the thing.
  for (const [kind, had] of [['Arrow', 'arrow'], ['State', 'state'], ['Channel', 'channel']] as const) if (e.do === `change${kind}` && isObj(e[had]) && e.change === undefined) { const { id, ...change } = e[had]; e.change = change; if (e.id === undefined && id !== undefined) e.id = id; delete e[had]; }
  // The id beside the arrow instead of in it, and what changes beside `change` instead of in it.
  if (e.do === 'addArrow' && isObj(e.arrow) && e.arrow.id === undefined && e.id !== undefined) { e.arrow.id = e.id; delete e.id; }
  if (e.do === 'changeArrow' || e.do === 'changeState') for (const k of e.do === 'changeArrow' ? ['from', 'to', 'when', 'if'] : ['name', 'play', 'sets', 'end', 'inside']) if (k in e && (e.change === undefined || isObj(e.change) && !(k in e.change))) { e.change = { ...e.change, [k]: e[k] }; delete e[k]; }
  if (m && e.do === 'addState' && isObj(e.state)) { const { id, ...s } = e.state; e.state = s; if (e.id === undefined) e.id = id ?? (typeof s.name === 'string' ? idFrom(s.name) : undefined); }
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
      // "block:quiz" for the node that is this block, if there is one such.
      if (isObj(state) && typeof state.play === 'string' && state.play.startsWith('block:')) state.play = only1(Object.keys(g.nodes).filter(k => g.nodes[k]!.use === state.play)) ?? state.play;
      if (isObj(state)) { fix(state, 'play', nodeNames(p, g).filter(n => g.nodes[n.id]!.use.startsWith('block:'))); sets(state); }
    }
  }
  if ((e.as === 'block' || e.as === 'puck') && e.do !== 'addPart') { const l = p[`${e.as as 'block' | 'puck'}s`]; fix(e, 'id', Object.keys(l).map(id => ({ id, name: l[id]!.name }))); }
  // Lists of pins, as `look` shows them: what is there keeps its kind, or a wire inside would hang on something else.
  if (e.do === 'setPins') { const part = p[`${e.as as 'block' | 'puck'}s`]?.[e.id]; if (part) for (const k of ['inputs', 'outputs'] as const) if (Array.isArray(e[k])) e[k] = e[k].map((x: unknown) => { const had = isObj(x) ? part[k]?.find(y => y.name === x.name) : undefined; return had && (x as Obj).kind === 'list' ? { ...x as Obj, kind: had.kind } : x; }); }
  // Only states write it: said with the name of their Automata. And a value of all is one for the table.
  if (e.do === 'setChannel' && isObj(e.channel)) { if (typeof e.channel.write === 'string' && graphs(p).some(x => x.graph.nodes[e.channel.write]?.machine)) e.channel.write = 'logic'; if (e.channel.of === 'all') e.channel.of = 'table'; }
  // An output that is there keeps what is not said again; a new one gets its id from its name.
  if (e.do === 'setOutput' && isObj(e.output)) { if (e.id === undefined && typeof e.output.name === 'string') e.id = only(e.output.name, outputNames(p)) ?? idFrom(e.output.name); else fix(e, 'id', outputNames(p)); const old = typeof e.id === 'string' && Object.hasOwn(p.room.outputs, e.id) ? p.room.outputs[e.id] : undefined; if (old && (e.output.kind === undefined || e.output.kind === old.kind)) e.output = { ...old, ...e.output }; }
  if (e.do === 'setObject' && isObj(e.object)) { if (e.id === undefined && typeof e.object.name === 'string') e.id = only(e.object.name, objectNames(p)) ?? idFrom(e.object.name); const old = typeof e.id === 'string' && Object.hasOwn(p.room.objects ?? {}, e.id) ? p.room.objects![e.id] : { width: NEW_THING, depth: NEW_THING }; e.object = { ...old, ...e.object }; }
  if (e.do === 'removeChannel') fix(e, 'id', channels);
  if (e.do === 'removeOutput') fix(e, 'id', outputNames(p));
  // A field of ANOTHER edit says nothing here: it is left out, and the answer tells it. A word that no edit has is a slip of the pen, and refused: what was meant is not known.
  const known = FIELDS[String(e.do)];
  if (known) for (const k of Object.keys(e)) if (k !== 'do' && !known.includes(k) && typeof e[k] !== 'object' && STRAY.has(k)) { left.push(`${e.do}: ${JSON.stringify({ [k]: e[k] }).slice(0, 120)}`); delete e[k]; }
  return JSON.stringify(e) === JSON.stringify(given) ? given : e;
}
