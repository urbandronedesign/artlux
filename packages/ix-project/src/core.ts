// Small things every file here needs. Kept together so the rules about names exist once.
import { ID, LIBRARY, REF_KINDS } from '@artlux/ix-contracts';
import type { Graph, GraphNode, Machine, PinKind, PinSpec, Project, RefKind, State } from '@artlux/ix-contracts';

/** Never `rec[k]`: an id such as `toString` would find something on every object. */
export const get = <T>(rec: Record<string, T> | undefined, k: string): T | undefined => (rec && Object.hasOwn(rec, k) ? rec[k] : undefined);
export const sorted = (rec: object): string[] => Object.keys(rec).sort();
export const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** `__proto__`, `constructor`, `toString`…: as a key they do something else than name a thing. */
export const badName = (s: string): boolean => s in Object.prototype || s === 'prototype';
export const isId = (s: unknown): s is string => typeof s === 'string' && ID.test(s) && !badName(s);
/** A part is a file name, and Windows keeps some names for devices. */
export const isDeviceName = (s: string): boolean => /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s);

export const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isPlain = (v: unknown): v is Record<string, unknown> => isObj(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);

/** A fade of more than a minute is a typing mistake (seconds for milliseconds). */
const MAX_FADE = 60_000;
export const fadeBad = (ms: number | undefined): boolean => ms !== undefined && !(ms >= 0 && ms <= MAX_FADE);

const MAX_DEPTH = 100;
/** A private copy of what a caller hands in: no `undefined` keys (they vanish on disk), no -0, nothing the caller can still change. */
export function clean<T>(v: T, depth = 0): T {
  if (depth > MAX_DEPTH) throw new Error('nested too deeply');
  if (Array.isArray(v)) return v.map(x => clean(x, depth + 1)) as T;
  if (isPlain(v)) return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, clean(x, depth + 1)])) as T;
  return (Object.is(v, -0) ? 0 : v) as T;
}

/** Null when `v` survives a save and an open unchanged. */
export function jsonBad(v: unknown, at = '', depth = 0): string | null {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? null : `${at || 'value'} is not a finite number`;
  if (depth > MAX_DEPTH) return `${at} is nested too deeply`;
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) { const e = jsonBad(v[i], `${at}[${i}]`, depth + 1); if (e) return e; }
    return null;
  }
  if (!isPlain(v)) return `${at || 'value'} is not plain data`;
  for (const k of Object.keys(v)) {
    if (badName(k)) return `${at || 'the top'} has the reserved name "${k}"`;
    const e = jsonBad(v[k], at ? `${at}.${k}` : k, depth + 1);
    if (e) return e;
  }
  return null;
}

/** Does a constant of this kind look right? Constants are never converted: only wires are. */
export function fits(v: unknown, kind: PinKind): boolean {
  const nums = (...keys: string[]) => isObj(v) && keys.every(k => Number.isFinite(v[k]));
  switch (kind) {
    case 'number': return Number.isFinite(v);
    case 'switch': return typeof v === 'boolean';
    case 'text': case 'choice': return typeof v === 'string';
    case 'colour': return nums('r', 'g', 'b');
    case 'point': return nums('x', 'y');
    case 'list': return Array.isArray(v);
    case 'content': return v === null || typeof v === 'string';
    case 'picture': return v === null || (isObj(v) && typeof v.kind === 'string');
    case 'transform': return v === null || (isObj(v) && v.kind === 'transform' && Array.isArray(v.m) && v.m.length === 16 && v.m.every(x => Number.isFinite(x)));
    // Names of things that are drawn are made while the piece runs: nobody writes one.
    default: return isRefKind(kind) && v === null;
  }
}

export const isRefKind = (k: PinKind): k is RefKind => (REF_KINDS as PinKind[]).includes(k);
/** The conversions of build.md §5, and no other. */
export function canWire(from: PinKind, to: PinKind): boolean {
  if (from === to) return true;
  if (from === 'event' || to === 'event') return false;
  return to === 'list' || (from === 'number' && (to === 'colour' || to === 'switch')) || (from === 'switch' && to === 'number');
}

/** A `many` pin takes one of its kind, or a list of them. `also`: as they are, never converted. */
export const takes = (pin: PinSpec, from: PinKind): boolean => canWire(from, pin.kind) || !!pin.also?.includes(from) || (!!pin.many && from === 'list');
export const holds = (pin: PinSpec, v: unknown): boolean => fits(v, pin.kind) || ((!!pin.many || !!pin.also?.includes('list')) && Array.isArray(v) && v.every(x => fits(x, pin.kind)));
/** In a sentence: "an entity". */
export const aKind = (k: PinKind): string => k === 'effects' || k === 'points' ? k : /^[aeiou]/.test(k) ? `an ${k}` : `a ${k}`;
/** What to do when the two do not fit, where a plain answer exists; or nothing. */
export function wayOut(from: PinKind, into: PinSpec): string {
  if (from === 'content' && into.kind === 'picture') return '. A film needs a Timeline between them: it plays it';
  if (into.kind === 'picture' && (from === 'entity' || from === 'layer')) return `. A Renderer between them makes a picture of it`;
  if (from === 'picture' && into.kind === 'entity') return '. A Quad between them puts a picture into a 3D scene';
  if (from === 'picture' && into.kind === 'layer') return '. DrawPicture between them puts a picture on a 2D sheet';
  if (from === 'sdf' && into.kind === 'entity') return '. An SDFThing between them puts the shape into a 3D scene';
  if (from === 'entity' && into.kind === 'sdf') return '. Take a shape of the shelf SDF instead: a mesh has no distance in it';
  if (from === 'points' && into.kind === 'entity') return '. CopyToPoints between them puts a thing on each point';
  if (from === 'entity' && into.kind === 'points') return '. A Scatter between them lays points on the thing';
  if (from === 'colour' && into.kind === 'paint') return '. A Fill between them paints with a colour';
  if (from === 'colour' && into.kind === 'material') return '. A ColourMaterial between them makes a material of it';
  // GetSlice knows values, no things: those are held together.
  if (from === 'list' && (into.kind === 'entity' || into.kind === 'layer')) return '. A Group between them makes one thing of them';
  return from === 'list' && ['number', 'text', 'switch', 'colour', 'point', 'transform'].includes(into.kind) ? '. It takes one value: GetSlice picks one of a list' : '';
}

/** A value a channel can really hold: of its kind, and for a choice one of its choices. */
export const channelFits = (c: { kind: PinKind; choices?: string[] }, v: unknown): boolean =>
  fits(v, c.kind) && (c.kind !== 'choice' || !c.choices || c.choices.includes(v as string));

/** Equal as data. Shared parts are recognised at once, so comparing a project with its edited copy is cheap. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && same(a[k], b[k]));
}

/** The nodes of a graph that some state plays. */
export const playedNodes = (graph: Graph): Set<string> =>
  new Set(Object.values(graph.nodes).flatMap(n => (n.machine ? allStates(n.machine) : []).flatMap(s => (s.play === undefined ? [] : [s.play]))));

/** The known name closest to a mistyped one: the fewest letters to change. */
export function nearest(word: string, known: readonly string[]): string | undefined {
  const distance = (a: string, b: string): number => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + Number(a[i - 1] !== b[j - 1])));
      row = next;
    }
    return row[b.length]!;
  };
  const near = [...known].sort().map(k => [distance(word.toLowerCase(), k.toLowerCase()), k] as const).sort((a, b) => a[0] - b[0])[0];
  return near?.[1];
}
/** The end of a "there is no such name" message: nothing to suggest, nothing said. */
export const hint = (word: string, known: readonly string[]): string => (known.length ? `: do you mean ${nearest(word, known)}?` : '');
/** A value inside a message: never `[object Object]`. */
export const show = (v: unknown): string => JSON.stringify(v) ?? String(v);

/**
 * States inside states beyond this would no longer open again (jsonBad stops at 100 levels of JSON, a state takes 3),
 * and the functions here that walk a machine call themselves. Above MAX_DEPTH of the contract: that one is the check's.
 */
export const MAX_STATES = 28;
/** No recursion: this is asked before anything that has it. */
export function tooNested(p: Project): boolean {
  const stack: [Machine, number][] = [p.root, ...Object.values(p.blocks).map(b => b.graph), ...Object.values(p.pucks).map(b => b.graph)]
    .flatMap(g => Object.values(g.nodes).flatMap(n => (n.machine ? [[n.machine, 0] as [Machine, number]] : [])));
  while (stack.length) {
    const [m, level] = stack.pop()!;
    if (level > MAX_STATES) return true;
    for (const s of Object.values(m.states)) if (s.inside) stack.push([s.inside, level + 1]);
  }
  return false;
}

export interface GraphRef { path: string; graph: Graph; kind: 'root' | 'block' | 'puck'; id: string }
/** Root, then blocks, then pucks, by id: everything that walks a project walks it in the same order. */
export function graphs(p: Project): GraphRef[] {
  return [{ path: 'root', graph: p.root, kind: 'root', id: '' },
    ...(['block', 'puck'] as const).flatMap(kind => {
      const parts = kind === 'block' ? p.blocks : p.pucks;
      return sorted(parts).map((id): GraphRef => ({ path: `${kind}:${id}`, graph: parts[id]!.graph, kind, id }));
    })];
}
export function splitUse(use: string): [kind: string, id: string] {
  const i = use.indexOf(':');
  return i < 0 ? [use, ''] : [use.slice(0, i), use.slice(i + 1)];
}
export function graphAt(p: Project, path: string): Graph | undefined {
  if (path === 'root') return p.root;
  const [kind, id] = splitUse(path);
  return kind === 'block' ? get(p.blocks, id)?.graph : kind === 'puck' ? get(p.pucks, id)?.graph : undefined;
}
export const playedBlockPart = (p: Project, graph: Graph, state: State) => {
  const node = state.play === undefined ? undefined : get(graph.nodes, state.play);
  const [kind, id] = node ? splitUse(node.use) : ['', ''];
  return kind === 'block' ? get(p.blocks, id) : undefined;
};

/** Every machine inside one, itself included. `chain` is the states gone through. */
export function machines(m: Machine, chain: string[] = []): { machine: Machine; chain: string[] }[] {
  return [{ machine: m, chain }, ...sorted(m.states).flatMap(id => {
    const inner = m.states[id]!.inside;
    return inner ? machines(inner, [...chain, id]) : [];
  })];
}
export const allStates = (m: Machine): State[] => machines(m).flatMap(x => sorted(x.machine.states).map(id => x.machine.states[id]!));
export const words = (m: Machine): string[] =>
  [...new Set(machines(m).flatMap(x => x.machine.arrows.flatMap(a => ('word' in a.when ? [a.when.word] : []))))].sort();

/** What the author calls a node: its own name, else its part's, else its kind's. */
/** What plays or shows one file is called as that file, until the author gives it a name: choose another one, and the title follows. */
export function fileTitle(use: string, file: unknown): string | undefined {
  const l = get(LIBRARY, use);
  return typeof file === 'string' && file && l && l.place !== 'puck' && l.set?.some(s => s.name === 'File' && s.kind === 'content') ? file.split(/[\\/]/).pop() || undefined : undefined;
}
export function nodeName(p: Project, node: GraphNode, id: string): string {
  if (node.name) return node.name;
  const file = fileTitle(node.use, get(node.set, 'File'));
  if (file) return file;
  const [kind, part] = splitUse(node.use);
  const found = kind === 'block' ? get(p.blocks, part)?.name : kind === 'puck' ? get(p.pucks, part)?.name : undefined;
  return found ?? get(LIBRARY, node.use)?.name ?? (node.use === 'in' ? 'In' : node.use === 'out' ? 'Out' : node.use === 'automata' ? 'Automata' : id);
}
