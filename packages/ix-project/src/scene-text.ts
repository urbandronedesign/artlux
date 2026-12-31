// A scene of nodes as a short text that any language model can write, and that a person pastes on the canvas (packages/ix-code/skill/node-scenes).
//
//   { "scene": "Seven boxes",
//     "nodes": { "row": { "use": "linear-spread", "in": { "Count": 7 } }, "place": { "use": "transform-3d" } },
//     "wires": [ "row.Values -> place.Translate X" ] }
//
// Reading forgives what models really write, as long as only ONE thing can be meant, and says in plain words what it left out: nothing is lost in silence.
// The text may come from anywhere, so its size and depth have an end, and a name such as __proto__ never becomes a key.
import { bornSet, layerPins, LIBRARY, libraryPins, MAX_CODE, PUCKS, readTracks, TABLE_OBJECT, TALKS, THREE_CODE, wiresInto } from '@artlux/ix-contracts';
import type { Colour, Graph, GraphNode, Id, InputValue, Machine, PinKind, PinRef, Pins, PinsOf, PinSpec, Project, PuckId, Value, Wire } from '@artlux/ix-contracts';
import { applyEdits } from './apply.ts';
import { aroundPucks } from './around.ts';
import { checkProject } from './check.ts';
import { pasteNodes } from './clip.ts';
import type { Clip } from './clip.ts';
import { aKind, allStates, badName, clean, get, graphAt, holds, isId, isObj, isRefKind, same, sorted, splitUse, takes, wayOut } from './core.ts';
import { pinsOfNode } from './pins.ts';
import { gridUp, nodeSize, over, placeItems } from './place.ts';
import type { Box, XY } from './place.ts';
import * as shape from './shape.ts';

const MAX_TEXT = 2_000_000, MAX_DEPTH = 60, MAX_NODES = 1000, MAX_WIRES = 10_000, MAX_NOTES = 20;

// ── reading JSON as models write it ─────────────────────────────────
// Also: comments, a comma too many or too few, keys without quotes, ' ` and “ ” as quotes, a line break in a text, True and None.
class Bad extends Error { at: number; end: boolean; constructor(text: string, at: number, end = false) { super(text); this.at = at; this.end = end; } }
const PAIR: Record<string, string> = { '"': '"', "'": "'", '`': '`', '“': '”', '„': '“' };
/** `cost`: what all tries together may read, so that a text full of brackets ends. */
function parse(src: string, from: number, cost: { left: number }, note: (s: string) => void): { value: unknown; end: number; nodes: boolean } {
  let i = from, nodes = false;
  const bad = (text: string): never => { throw new Bad(text, i, i >= src.length); };
  const skip = () => {
    for (;;) {
      while (i < src.length && /\s/.test(src[i]!)) i++;
      if (src.startsWith('//', i) || /^#\s/.test(src.slice(i, i + 2))) { const e = src.indexOf('\n', i); i = e < 0 ? src.length : e; } else if (src.startsWith('/*', i)) { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; } else return;
    }
  };
  const text = (): string => {
    const open = src[i++]!, close = PAIR[open]!;
    let out = '';
    for (;;) {
      const c = src[i++];
      if (c === undefined) return bad('a text has no end');
      if (c === close || (open === '“' && c === '"')) return out;
      if (c !== '\\') { out += c; continue; }
      const e = src[i++] ?? '';
      if (e === 'u') { const h = src.slice(i, i + 4); if (!/^[\da-f]{4}$/i.test(h)) return bad('\\u needs four signs behind it'); out += String.fromCharCode(parseInt(h, 16)); i += 4; } else out += ({ n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '\n': '' } as Record<string, string>)[e] ?? e;
    }
  };
  const word = () => { const m = /[^\s,:{}[\]"'`]+/y; m.lastIndex = i; const w = m.exec(src)?.[0] ?? ''; i += w.length; return w; };
  const value = (deep: number): unknown => {
    if ((cost.left -= 1) < 0) return bad('it is too long');
    if (deep > MAX_DEPTH) return bad('it is nested too deeply');
    skip();
    const c = src[i];
    if (c === undefined) return bad('it stops in the middle');
    if (Object.hasOwn(PAIR, c)) return text();
    if (c === '[') {
      const list: unknown[] = [];
      for (i++; ;) { skip(); if (src[i] === ']') { i++; return list; } if (src[i] === ',') { i++; continue; } list.push(value(deep + 1)); }
    }
    if (c === '{') {
      const keys = new Map<string, unknown>();
      for (i++; ;) {
        skip();
        if (src[i] === '}') { i++; return Object.fromEntries(keys); }
        if (src[i] === ',') { i++; continue; }
        if (src[i] === undefined) return bad('it stops in the middle');
        const k = Object.hasOwn(PAIR, src[i]!) ? text() : word();
        skip();
        if (src[i] !== ':' || !k) return bad(k ? `a colon is missing after ${say(k)}` : 'the name of something is missing');
        i++;
        if (deep === 0 && k === 'nodes') nodes = true;
        const v = value(deep + 1);
        if (badName(k)) note(`${say(k)} cannot be used as a name: it is left out.`);
        else { if (keys.has(k)) note(`${say(k)} is written twice in the same place: the last one counts.`); keys.set(k, v); }
      }
    }
    const w = word(), n = Number(w);
    if (w === 'true' || w === 'True') return true;
    if (w === 'false' || w === 'False') return false;
    if (w === 'null' || w === 'None' || w === 'undefined') return null;
    if (w && Number.isFinite(n)) return n;
    // A word without quotes is a text; what it may be, the pin says.
    if (/^[\w#][\w#.%-]*$/.test(w)) return w;
    return bad(w ? `${say(w)} needs quotes` : `${say(src[i] ?? '')} is not expected here`);
  };
  try { const v = value(0); return { value: v, end: i, nodes }; } catch (e) { if (e instanceof Bad) (e as Bad & { nodes?: boolean }).nodes = nodes; throw e; } finally { cost.left -= i - from; }
}
/** A piece of the text in a message: short, on one line, nothing invisible. */
const say = (s: unknown): string => { const t = String(s).replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' '); return `"${t.length > 48 ? `${t.slice(0, 48)}…` : t}"`; };
const list = (l: string[], max = 24): string => (l.length > max ? `${l.slice(0, max).join(', ')} and ${l.length - max} more` : l.join(', '));

type Obj = Record<string, unknown>;
const NODES = ['nodes', 'Nodes'], WIRES = ['wires', 'Wires', 'connections', 'links', 'edges'];
const first = (o: Obj, keys: string[]): unknown => { for (const k of keys) if (Object.hasOwn(o, k)) return o[k]; return undefined; };
/** The scene in an answer: words may stand around it. */
function find(src: string, note: (s: string) => void): Obj | { reason: string } {
  const cost = { left: src.length * 4 + 100_000 }, bare: Obj[] = [];
  let hit: { o: Obj; notes: string[] } | undefined, more = 0, wrong: (Bad & { nodes?: boolean }) | undefined;
  for (let i = src.indexOf('{'); i >= 0 && cost.left > 0; ) {
    const notes: string[] = [];
    let next = i + 1;
    try {
      const { value, end } = parse(src, i, cost, s => { if (notes.length < MAX_NOTES) notes.push(s); });
      if (isObj(value)) {
        if (first(value, NODES) !== undefined) { next = end; if (hit) more++; else hit = { o: value, notes }; }
        // Only the nodes, without the rest around them.
        else if (Object.keys(value).length && Object.values(value).every(v => isObj(v) && typeof v.use === 'string')) { next = end; bare.push({ nodes: value }); }
      }
    } catch (e) { if (!(e instanceof Bad)) throw e; if ((e as { nodes?: boolean }).nodes && !wrong) wrong = e; }
    i = src.indexOf('{', next);
  }
  if (hit) { hit.notes.forEach(note); if (more) note(`There are ${more + 1} scenes in this text: the first one is taken.`); return hit.o; }
  if (wrong) return { reason: wrong.end ? 'This scene stops in the middle. Ask the assistant for the whole scene again' : `This scene cannot be read: in line ${src.slice(0, wrong.at).split('\n').length}, ${wrong.message}` };
  return bare[0] ?? { reason: 'There is no scene of nodes in this text' };
}

// ── names ───────────────────────────────────────────────────────────
/** Capitals, spaces and signs do not count, nor how English is written on the other side of the sea. */
const plain = (s: string): string => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').replace(/color/g, 'colour').replace(/gray/g, 'grey').replace(/center/g, 'centre');
const single = (s: string): string => s.replace(/ies$/, 'y').replace(/s$/, '');
const only = <T>(l: T[]): T | undefined => (l.length === 1 ? l[0] : undefined);
function pinNamed<T extends PinSpec>(pins: readonly T[], word: string): T | undefined {
  const w = plain(word), exact = pins.find(p => p.name === word);
  if (exact || !w) return exact;
  const near = pins.filter(p => plain(p.name) === w);
  return near.length ? only(near) : only(pins.filter(p => single(plain(p.name)) === single(w)));
}
const shortOf = (use: string): string => /^artlux\/(.+)@1$/.exec(use)?.[1] ?? use;
const SIGNS: Record<string, string> = { '*': 'multiply', '+': 'add', '-': 'subtract', '−': 'subtract', '/': 'divide', '×': 'multiply' };
/** Every way to write each node of the library: its short id, the name that one sees, and that name with its category. */
const WRITTEN: ReadonlyMap<string, string[]> = (() => {
  const m = new Map<string, Set<string>>(), ids = Object.entries(LIBRARY).filter(([, l]) => l.category !== 'SDF').map(([u]) => shortOf(u));
  for (const [use, l] of Object.entries(LIBRARY)) {
    const id = shortOf(use);
    // "Box" and "Transform" alone are the nodes they always were. Those of the wire `sdf` are written `sdf-box` or "Box [SDF]".
    if (l.category === 'SDF' && ids.some(i => i === plain(l.name) || i.startsWith(`${plain(l.name)}-`))) { for (const s of [use, id, l.name + l.category, l.category + l.name]) m.set(plain(s), new Set([use])); continue; }
    for (const s of [use, id, id.replace(/-fx$/, ''), l.name, l.name + l.category, l.category + l.name, ...(l.category === 'Shader' ? [`${l.name}fx`, `${l.name}shader`] : [])]) { const k = plain(s); if (k) m.set(k, (m.get(k) ?? new Set()).add(use)); }
  }
  return new Map([...m].map(([k, v]) => [k, [...v]]));
})();
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + Number(a[i - 1] !== b[j - 1]))); row = next; }
  return row[b.length]!;
}
/** For a name that no node has: those with this word as a tag ("cube" is a box), then those written nearly so. */
function nearNodes(word: string, may: (use: string) => boolean): string[] {
  const w = plain(word).slice(0, 40), uses = Object.keys(LIBRARY).filter(may), tag = uses.filter(u => LIBRARY[u]!.tags.some(t => plain(t) === w || plain(t) === single(w)));
  const far = (u: string) => Math.min(distance(w, plain(shortOf(u))), distance(w, plain(LIBRARY[u]!.name)));
  const near = uses.filter(u => !tag.includes(u)).map(u => [far(u), u] as const).filter(([d, u]) => d <= Math.max(2, w.length * 0.4) || (w.length > 3 && plain(shortOf(u)).includes(w))).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  return [...tag, ...near].slice(0, 5).map(shortOf);
}

// ── values ──────────────────────────────────────────────────────────
const NAMED: Record<string, string> = { black: '000000', white: 'ffffff', red: 'ff0000', green: '008000', lime: '00ff00', blue: '0000ff', yellow: 'ffff00', orange: 'ffa500', purple: '800080', pink: 'ffc0cb', cyan: '00ffff', magenta: 'ff00ff', grey: '808080', gray: '808080', brown: 'a52a2a', gold: 'ffd700', turquoise: '40e0d0', violet: 'ee82ee', navy: '000080' };
function colourOf(v: unknown): Colour | undefined {
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase(), hex = Object.hasOwn(NAMED, s) ? NAMED[s]! : /^(?:#|0x)?((?:[\da-f]{3}){1,2}|[\da-f]{8})$/.exec(s)?.[1], rgb = /^rgba?\(([^)]*)\)$/.exec(s)?.[1];
    if (hex) { const h = hex.length === 3 ? [...hex].map(c => c + c).join('') : hex, n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255; return { r: n(0), g: n(2), b: n(4) }; }
    if (rgb !== undefined) { const n = rgb.split(/[\s,/]+/).filter(Boolean).slice(0, 3).map(x => (x.endsWith('%') ? parseFloat(x) / 100 : Number(x) / 255)); return n.length === 3 && n.every(Number.isFinite) ? { r: n[0]!, g: n[1]!, b: n[2]! } : undefined; }
    return undefined;
  }
  if (typeof v === 'number') return Number.isFinite(v) ? { r: v, g: v, b: v } : undefined;
  const n = Array.isArray(v) ? v.slice(0, 3) : isObj(v) ? [v.r ?? v.R, v.g ?? v.G, v.b ?? v.B] : [];
  if (n.length !== 3 || !n.every(x => Number.isFinite(x))) return undefined;
  const [r, g, b] = n as number[], k = Math.max(r!, g!, b!) > 1 && n.every(x => Number.isInteger(x)) && Math.max(r!, g!, b!) <= 255 ? 255 : 1;
  return { r: r! / k, g: g! / k, b: b! / k };
}
const pair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every(x => Number.isFinite(x));
/** One value of this kind; undefined when it is none. */
function valueOf(v: unknown, kind: PinKind, spec: PinSpec): Value | undefined {
  switch (kind) {
    case 'number': { const n = typeof v === 'string' && /^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?\s*$/i.test(v) ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) ? n : undefined; }
    case 'switch': return typeof v === 'boolean' ? v : v === 1 || v === 0 ? v === 1 : typeof v === 'string' && /^(true|on|yes|false|off|no)$/i.test(v) ? /^(true|on|yes)$/i.test(v) : undefined;
    case 'choice': { if (typeof v !== 'string' && typeof v !== 'number') return undefined; const s = String(v), l = spec.choices ?? []; return l.includes(s) ? s : only(l.filter(c => plain(c) === plain(s))); }
    case 'text':
      if (typeof v === 'string') return v;
      if (typeof v === 'number' || typeof v === 'boolean') return String(v);
      // Pins and Tracks are JSON in a text; Items has one in each line.
      if ((spec.name === 'Pins' || spec.name === 'Tracks') && typeof v === 'object' && v !== null) return JSON.stringify(v);
      return Array.isArray(v) && v.every(x => typeof x === 'string' || typeof x === 'number') && (spec.lines || spec.name === 'Items') ? v.join('\n') : undefined;
    case 'colour': return colourOf(v);
    case 'point': return pair(v) ? { x: v[0], y: v[1] } : isObj(v) && Number.isFinite(v.x) && Number.isFinite(v.y) ? { x: v.x as number, y: v.y as number } : undefined;
    // Nothing says what is in it: what looks like a place or a colour is one.
    case 'list': return Array.isArray(v) ? v.map((x): Value => (pair(x) ? { x: x[0], y: x[1] } : typeof x === 'string' && x.startsWith('#') ? colourOf(x) ?? x : x as Value)) : undefined;
    case 'content': return typeof v === 'string' ? v : undefined;
    case 'transform': case 'picture': return holds({ name: '', kind }, v) ? v as Value : undefined;
    default: return undefined;
  }
}
function fit(v: unknown, spec: PinSpec): Value | undefined {
  const one = Array.isArray(v) && spec.kind === 'text' && spec.also?.includes('list') ? undefined : valueOf(v, spec.kind, spec);
  if (one !== undefined || !Array.isArray(v) || !(spec.many || spec.also?.includes('list'))) return one;
  const all = v.map(x => valueOf(x, spec.kind, spec));
  return all.every(x => x !== undefined) ? all as Value[] : undefined;
}
const wants = (s: PinSpec): string => (s.kind === 'choice' ? `one of ${list(s.choices ?? [])}` : s.kind === 'colour' ? 'a colour, such as "#ff8800"' : s.kind === 'point' ? 'a point, such as { "x": 0, "y": 100 }' : aKind(s.kind)) + (s.also?.includes('list') ? ', or a list of them' : '');

// ── the reader ──────────────────────────────────────────────────────
export interface SceneRead { /** What the scene is called. */ title?: string; clip: Clip; /** What was left out or could not be done, in plain words. Empty: all of it is there. */ notes: string[] }
export interface SceneHere { /** The project it goes into. Without one: an empty one. */ project?: Project; /** `root`, `block:…` or `puck:…`. */ path?: string; pins?: PinsOf }
const isPuck = (v: unknown): v is PuckId => (PUCKS as readonly unknown[]).includes(v);
const EMPTY: Project = { format: 1, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } };
/** The same project with another graph at this place. */
function withGraph(p: Project, path: string, graph: Graph): Project {
  if (path === 'root') return { ...p, root: graph };
  const [kind, id] = splitUse(path), key = kind === 'puck' ? 'pucks' : 'blocks';
  return { ...p, [key]: { ...p[key], [id]: { ...p[key][id]!, graph } } };
}
/** What Ctrl+C puts there, and not a text that somebody wrote: every node says its place. */
export const isClip = (v: unknown): v is Clip => isObj(v) && isObj(v.nodes) && Array.isArray(v.wires) && Object.keys(v.nodes).length > 0 && Object.values(v.nodes).every(n => isObj(n) && Array.isArray(n.at)) && v.wires.every(w => isObj(w) && Array.isArray(w.from) && Array.isArray(w.to));

/** What the wire says of one end: which node, and which pin, if it says one. */
interface End { id: Id; pin?: string }
interface Raw { raw: string; id: Id; body: Obj; use?: string }
const IGNORED = new Set(['use', 'type', 'node', 'id', 'name', 'in', 'inputs', 'set', 'settings', 'at', 'position', 'pos', 'comment', 'about', 'description', 'machine', 'puck', 'out', 'outputs', 'title', 'label', 'params', 'values']);
const ARROW = /\s*(?:-+>|=+>|→|⟶|⇒|➔|➜|➝)\s*/, BACK = /\s*(?:<-+|←|⟵)\s*/;

/** Never throws. The nodes stand left to right along the wires, from 0, 0: `sceneSpot` says where there is room for them. */
export function readScene(text: string, here: SceneHere = {}): SceneRead | { reason: string } {
  try { return read(String(text), here); } catch (e) { return { reason: `This scene cannot be read (${(e as Error).message})` }; }
}
function read(text: string, here: SceneHere): SceneRead | { reason: string } {
  if (text.length > MAX_TEXT) return { reason: 'This text is too long for a scene' };
  if (/^name: node-scenes$/m.test(text)) return { reason: 'This is what the assistant must read. Paste it into the assistant, and paste its answer here' };
  const notes: string[] = [], seen = new Set<string>(), pins = here.pins ?? libraryPins, path = here.path ?? 'root', project = here.project ?? EMPTY;
  let lost = 0;
  // A function, because the nearest name is only looked for when it is shown.
  const note = (s: string | (() => string)) => { if (notes.length >= MAX_NOTES) { lost++; return; } const t = typeof s === 'string' ? s : s(); if (!seen.has(t)) { seen.add(t); notes.push(t); } };
  if (!graphAt(project, path)) return { reason: `There is no graph "${path}"` };
  const found = find(text, note);
  if (typeof found.reason === 'string') return { reason: found.reason };
  const doc = found as Obj;

  // ---- the nodes, and their ids
  const given = first(doc, NODES), pairs: [string, unknown][] = Array.isArray(given) ? given.map((n, i): [string, unknown] => [isObj(n) && (typeof n.id === 'string' || typeof n.id === 'number') ? String(n.id) : isObj(n) && typeof n.name === 'string' ? n.name : `n${i + 1}`, n]) : isObj(given) ? Object.entries(given) : [];
  if (!pairs.length) return { reason: 'This scene has no nodes' };
  if (pairs.length > MAX_NODES) return { reason: `This scene has ${pairs.length} nodes: ${MAX_NODES} at most` };
  const raws = new Map<string, Raw>(), ids = new Set<string>(), loose = new Map<string, Raw[]>();
  for (const [raw, n] of pairs) {
    if (raws.has(raw)) { note(`Two nodes have the id ${say(raw)}: only the first is there.`); continue; }
    let base = raw.replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 60);
    if (!isId(base)) base = `n_${base}`;
    let id = base; for (let k = 2; ids.has(id); k++) id = `${base}_${k}`;
    ids.add(id);
    const r: Raw = { raw, id, body: typeof n === 'string' ? { use: n } : isObj(n) ? n : {} };
    raws.set(raw, r); loose.set(plain(raw), [...loose.get(plain(raw)) ?? [], r]);
  }
  const byId = new Map([...raws.values()].map(r => [r.id, r])), nodeAt = (s: string): Raw | undefined => raws.get(s) ?? only(loose.get(plain(s)) ?? []);
  const end = (v: unknown, pin?: unknown): End | string => {
    if (Array.isArray(v)) return end(v[0], v[1]);
    if (isObj(v)) return end(v.node ?? v.id, v.pin ?? v.port ?? v.name ?? v.output ?? v.input);
    if (typeof v !== 'string') return say(v);
    const s = v.trim(), whole = raws.get(s) ?? (typeof pin === 'string' ? nodeAt(s) : undefined);
    if (whole) return { id: whole.id, ...(typeof pin === 'string' && { pin: pin.trim() }) };
    for (const m of s.matchAll(/[./:]/g)) { const r = nodeAt(s.slice(0, m.index).trim()); if (r) return { id: r.id, pin: s.slice(m.index + 1).trim() }; }
    const r = nodeAt(s);
    return r ? { id: r.id } : s.split(/[./:]/)[0]!.trim();
  };

  // ---- the wires as they are written
  const wished: { from: End; to: End; says: string }[] = [], asked = new Map<Id, Set<string>>(), ask = (e: End) => { if (e.pin) asked.set(e.id, (asked.get(e.id) ?? new Set()).add(e.pin)); };
  const wish = (a: unknown, b: unknown, says: string) => {
    if (wished.length >= MAX_WIRES) { note(`Only the first ${MAX_WIRES} wires are there.`); return; }
    const from = end(a), to = end(b);
    for (const e of [from, to]) if (typeof e === 'string') { note(`The wire ${say(says)} is left out: there is no node ${e.startsWith('"') ? e : say(e)}.`); return; }
    ask(from as End); ask(to as End); wished.push({ from: from as End, to: to as End, says });
  };
  const given2 = first(doc, WIRES), rows: unknown[] = Array.isArray(given2) ? given2 : typeof given2 === 'string' ? given2.split(/[\n;]+/).filter(s => s.trim()) : isObj(given2) ? Object.entries(given2).flatMap(([a, b]) => [b].flat().map(x => [a, x])) : [];
  if (given2 !== undefined && given2 !== null && !rows.length && !Array.isArray(given2)) note('The wires cannot be read: they are lines such as "box.Entity -> view.Scene".');
  for (const w of rows.slice(0, MAX_WIRES + 1)) {
    if (typeof w === 'string') {
      const ahead = w.split(ARROW), parts = ahead.length > 1 ? ahead : w.split(BACK).reverse();
      if (parts.length < 2) note(`The wire ${say(w)} cannot be read: write it as "box.Entity -> view.Scene".`);
      for (let i = 0; i + 1 < parts.length; i++) {
        // In "a.Out -> b.In -> c.In" the middle one is named by its input: what goes on from there is its output.
        const a = i ? end(parts[i]) : parts[0]!; wish(typeof a === 'string' ? a : [byId.get(a.id)!.raw], parts[i + 1]!, w);
      }
    } else if (Array.isArray(w) && w.length === 4) wish([w[0], w[1]], [w[2], w[3]], w.join(' '));
    else if (Array.isArray(w) && w.length === 2) wish(w[0], w[1], JSON.stringify(w));
    else if (isObj(w)) {
      const a = w.from ?? w.source ?? w.fromNode, b = w.to ?? w.target ?? w.toNode, p = w.output ?? w.fromPin ?? w.sourceHandle ?? w.out, q = w.input ?? w.toPin ?? w.targetHandle ?? w.in;
      wish(typeof a === 'string' && typeof p === 'string' ? [a, p] : a, typeof b === 'string' && typeof q === 'string' ? [b, q] : b, JSON.stringify(w));
    } else note(`The wire ${say(JSON.stringify(w))} cannot be read: write it as "box.Entity -> view.Scene".`);
  }

  // ---- which node of the library each one is
  const around = aroundPucks(project).has(path), tables = path === 'root' && Object.values(project.root.nodes).some(n => n.use === 'artlux/table@1');
  const nodes: Record<Id, GraphNode> = {}, now = withGraph(project, path, { nodes, wires: [] }), read = new Map<Id, { set: unknown; pins: Pins | null }>();
  // Asked for each wire and each value: long code is read for its pins only when it changed.
  const pinsAt = (id: Id): Pins | null => { const n = get(nodes, id), had = read.get(id); if (!n) return null; if (had && had.set === n.set) return had.pins; const p = pinsOfNode(now, path, id, pins); read.set(id, { set: n.set, pins: p }); return p; };
  const may = (use: string): boolean => { const place = LIBRARY[use]?.place; return place === undefined || (place === 'root' ? path === 'root' : around); };
  const has = (use: string, body: Obj, id: Id): number => {
    const p = pins(use, {}), all = p ? [...p.in, ...p.out, ...p.set ?? []] : [];
    return [...asked.get(id) ?? [], ...entriesOf(body).map(e => e.key)].filter(k => pinNamed(all, k)).length;
  };
  const useOf = (r: Raw): string | undefined => {
    const word = [r.body.use, r.body.type, r.body.node].find(x => typeof x === 'string') as string | undefined;
    if (word === undefined) { note(`${say(r.raw)} is left out: it does not say which node it is ("use").`); return undefined; }
    const [kind, part] = splitUse(word);
    if (word.includes(':') && (kind === 'block' || kind === 'puck')) { if (get(kind === 'block' ? project.blocks : project.pucks, part) && (kind === 'block' || path === 'root')) return word; note(`${say(r.raw)} is left out: there is no ${kind === 'block' ? 'block' : 'puck UI'} ${say(part)} here.`); return undefined; }
    if (word === 'in' || word === 'out') { note(`${say(r.raw)} is left out: In and Out are the edge of a block, and are there already.`); return undefined; }
    if (plain(word) === 'automata') { if (r.body.machine && shape.machine(r.body.machine, '', {}) === null) return 'automata'; note(`${say(r.raw)} is left out: an Automata needs its states, and those are made on the canvas.`); return undefined; }
    const id = Object.hasOwn(SIGNS, word.trim()) ? SIGNS[word.trim()]! : word.trim(), exact = [id, `artlux/${id}@1`, `artlux/${id.toLowerCase()}@1`].find(u => Object.hasOwn(LIBRARY, u));
    const all = [...new Set([...(exact ? [exact] : []), ...WRITTEN.get(plain(id)) ?? []])], l = all.filter(may);
    if (!l.length) {
      const root = all.some(u => LIBRARY[u]!.place === 'root');
      note(() => { const near = nearNodes(word, may); return all.length ? `${say(r.raw)} is left out: ${say(word)} stands ${root ? 'on the first page of the project only' : 'on the page of a puck only'}.` : `${say(r.raw)} is left out, with its wires: there is no node ${say(word)}.${near.length ? ` Near to it: ${near.join(', ')}.` : ''}`; });
      return undefined;
    }
    // "Text" is a node in 2D and one in 3D: the pins that the scene uses say which.
    const score = l.map(u => has(u, r.body, r.id)), best = Math.max(...score), top = l.filter((_, i) => score[i] === best);
    if (exact && top.includes(exact)) return exact;
    if (top.length > 1) note(`${say(r.raw)} is left out: ${say(word)} can mean ${top.map(shortOf).join(' or ')}. Say which one.`);
    return only(top);
  };
  for (const r of raws.values()) {
    const use = useOf(r);
    if (use === undefined) continue;
    if (use === 'artlux/table@1' && tables) { note('This project has its Table already: it stays as it is, and the one of the scene is left out.'); continue; }
    r.use = use;
    nodes[r.id] = { use, at: [0, 0], ...(typeof r.body.name === 'string' && r.body.name && Array.isArray(given) === false && { name: r.body.name }), ...(isPuck(r.body.puck) && splitUse(use)[0] === 'puck' && { puck: r.body.puck }), ...(use === 'automata' && { machine: clean(r.body.machine as Machine) }) };
  }
  // A state may only play a block that came along.
  for (const [id, n] of Object.entries(nodes)) if (n.machine && allStates(n.machine).some(s => s.play !== undefined && !get(nodes, s.play)?.use.startsWith('block:'))) { note(`${say(id)} is left out: one of its states plays a block that is not in this scene.`); delete nodes[id]; }
  if (!Object.keys(nodes).length) return { reason: `Nothing of this scene can be made. ${notes.join(' ')}` };

  // ---- what stands in the nodes
  const inside: { from: End; to: End; says: string }[] = [];
  for (const r of byId.values()) { const n = get(nodes, r.id); if (n) fill(r, n); }
  function fill(r: Raw, n: GraphNode): void {
    const set: [string, Value][] = [], ins = new Map<string, InputValue>(), title = say(r.raw);
    // The code of a ThreeJS node says its own pins.
    const code = r.use === THREE_CODE ? entriesOf(r.body).find(e => e.key === 'Code')?.value : undefined, said = typeof code === 'string' && !entriesOf(r.body).some(e => e.key === 'Pins') ? /\/\*\s*pins\b([^]*?)\*\//.exec(code)?.[1] : undefined;
    let left = entriesOf(r.body);
    if (said) try { left.push({ key: 'Pins', value: parse(said, Math.max(0, said.indexOf('{')), { left: 100_000 }, () => {}).value, in: false }); } catch { note(`The pins in the code of ${title} cannot be read: open its code and look.`); }
    // Some settings make pins, so what is not known yet is asked again after them.
    for (let before = -1; left.length && left.length !== before;) {
      before = left.length;
      left = left.filter(e => {
        // "Colour" and "Colours" may both be there: the whole name goes before one that is only nearly the same.
        const p = pinsAt(r.id) ?? { in: [], out: [] }, i = pinNamed(p.in, e.key), s = pinNamed(p.set ?? [], e.key), whole = (x?: PinSpec) => !!x && plain(x.name) === plain(e.key), asIn = whole(i) !== whole(s) ? (whole(i) ? i : undefined) : e.in || !s ? i : undefined;
        if (asIn) { input(asIn, e.value); return false; }
        if (!s) return true;
        setting(s, e.value);
        if (set.length) n.set = Object.fromEntries(set);
        return false;
      });
    }
    for (const e of left) note(() => { const p = pinsAt(r.id), all = [...p?.in ?? [], ...p?.set ?? []].map(x => x.name); return `${title} (${shortOf(n.use)}) has no input ${say(e.key)}. ${all.length ? `It has: ${list(all)}.` : 'It has none.'}`; });
    const all = bornSet(n.use, set.length ? Object.fromEntries(set) : undefined); if (all) n.set = all;
    if (ins.size) n.in = Object.fromEntries(ins);

    function input(s: PinSpec, v: unknown): void {
      if (isObj(v) && typeof v.channel === 'string') {
        const word = v.channel, c = get(project.channels, word) ? word : only(sorted(project.channels).filter(k => project.channels[k]!.name === word));
        if (c !== undefined && takes(s, project.channels[c]!.kind)) ins.set(s.name, { channel: c, ...(isPuck(v.puck) && { puck: v.puck }) }); else note(`${say(s.name)} of ${title} follows no channel: ${c === undefined ? `there is no channel ${say(word)}` : `${say(word)} is ${aKind(project.channels[c]!.kind)}`}.`);
        return;
      }
      const wrapped = isObj(v) && Object.keys(v).join() === 'value';
      if (wrapped && holds(s, v.value)) { ins.set(s.name, { value: v.value as Value }); return; }
      const x = wrapped ? v.value : v;
      if (x === null) return;
      // A wire that stands where the value should be: "row.Values", or ["row", "Values"].
      const wires = (typeof x === 'string' || (Array.isArray(x) && x.length === 2 && x.every(y => typeof y === 'string') && raws.has(x[0] as string)) ? [x] : Array.isArray(x) && x.length && x.every(y => typeof y === 'string') ? x : []).map(y => wireIn(y));
      if (wires.length && wires.every(w => w !== undefined)) { for (const from of wires) inside.push({ from: from!, to: { id: r.id, pin: s.name }, says: `${byId.get(from!.id)!.raw}.${from!.pin} -> ${r.raw}.${s.name}` }); return; }
      const value = s.kind === 'event' || isRefKind(s.kind) || s.kind === 'picture' ? undefined : fit(x, s);
      if (value !== undefined) ins.set(s.name, { value }); else note(`${say(s.name)} of ${title} ${s.kind === 'event' || isRefKind(s.kind) || s.kind === 'picture' ? `is ${aKind(s.kind)}: it takes a wire, not a value` : `needs ${wants(s)}: ${say(JSON.stringify(x))} is left out`}.`);
    }
    function setting(s: PinSpec, v: unknown): void {
      const wrapped = isObj(v) && Object.keys(v).join() === 'value', x = wrapped ? v.value : v;
      if (x === null || (x === '' && s.kind !== 'text')) return;
      const value = wrapped && holds(s, x) ? x as Value : fit(x, s);
      if (value === undefined) { note(`${say(s.name)} of ${title} needs ${wants(s)}: ${say(JSON.stringify(x))} is left out.`); return; }
      if (s.name === 'Output' && value !== '' && LIBRARY[n.use]?.place === 'root' && !get(project.room.outputs, value as string)) { note(`${title}: there is no output ${say(value)} here. Choose one in the Inspector.`); return; }
      if (s.name === 'Device' && Object.hasOwn(TALKS, n.use) && value !== '' && !get(project.room.devices, value as string)) { note(`${title}: there is no device ${say(value)} here. Choose one in the Inspector.`); return; }
      if (s.name === 'Object' && n.use === TABLE_OBJECT && value !== '' && !get(project.room.objects, value as string)) { note(`${title}: there is no object ${say(value)} here. Choose one in the Inspector.`); return; }
      if (s.name === 'Channel' && value !== '' && !get(project.channels, value as string)) { note(`${title}: there is no channel ${say(value)} here. Choose one in the Inspector.`); return; }
      const wrong = s.name === 'Pins' ? layerPins(value).wrong : s.name === 'Tracks' ? readTracks(value).wrong : s.name === 'Code' && (value as string).length > MAX_CODE ? `The code is longer than ${MAX_CODE} letters` : null;
      if (wrong) { note(`${title}: ${wrong}.`); return; }
      set.push([s.name, value]);
    }
  }
  /** Only what is written exactly: a text such as "Hello. World" is no wire. */
  function wireIn(v: unknown): End | undefined {
    const e = Array.isArray(v) || (typeof v === 'string' && v.includes('.') && raws.has(v.slice(0, v.indexOf('.')).trim())) ? end(v) : undefined;
    return typeof e === 'object' && e.pin && pinsAt(e.id)?.out.some(p => p.name === e.pin) ? e as End : undefined;
  }

  // ---- the wires
  const wires: Wire[] = [], into = new Map<string, string>(), there = new Set<string>(), played = new Set(Object.values(nodes).flatMap(n => (n.machine ? allStates(n.machine) : []).map(s => s.play)));
  const ANY = /^(out|output|outputs|in|input|inputs|result|value|values)$/;
  /** The pin that is meant. Without a name, or with one such as "Output": the only one that fits. */
  const pick = (l: readonly PinSpec[], word: string | undefined, fits: (p: PinSpec) => boolean): PinSpec | undefined => (word !== undefined && pinNamed(l, word)) || (word === undefined || ANY.test(plain(word)) ? only(l.filter(fits)) ?? only([...l]) : undefined);
  for (const w of [...wished, ...inside]) {
    const a = pinsAt(w.from.id), b = pinsAt(w.to.id);
    // Its node is left out, and that was said.
    if (!a || !b) continue;
    let from = w.from, to = w.to, target = pick(b.in, w.to.pin, p => a.out.some(o => takes(p, o.kind))), source = pick(a.out, w.from.pin, p => (target ? takes(target, p.kind) : b.in.some(i => takes(i, p.kind))));
    if (!source && !target && w.from.pin && w.to.pin) { const s = pinNamed(b.out, w.to.pin), t = pinNamed(a.in, w.from.pin); if (s && t) { [from, to] = [w.to, w.from]; source = s; target = t; } }
    const nameOf = (e: End) => `${say(byId.get(e.id)!.raw)} (${shortOf(nodes[e.id]!.use)})`, none = (e: End, l: readonly PinSpec[], what: string) => note(`The wire ${say(w.says)} is left out: ${e.pin === undefined ? `it does not say which ${what} of ${nameOf(e)}` : `${nameOf(e)} has no ${what} ${say(e.pin)}`}. ${l.length ? `It has: ${list(l.map(p => p.name))}.` : 'It has none.'}`);
    if (!source) { none(from, a.out, 'output'); continue; }
    if (!target) { none(to, b.in, 'input'); continue; }
    if (!takes(target, source.kind)) { note(`The wire ${say(w.says)} is left out: ${say(source.name)} gives ${aKind(source.kind)}, and ${say(target.name)} takes ${aKind(target.kind)}${wayOut(source.kind, target)}.`); continue; }
    if (played.has(from.id)) { note(`The wire ${say(w.says)} is left out: a state plays this block, so the wire comes from the Automata.`); continue; }
    const wire: Wire = { from: [from.id, source.name], to: [to.id, target.name] }, key = JSON.stringify(wire.to), all = JSON.stringify(wire);
    if (there.has(all)) continue;
    if (target.kind !== 'event' && !target.many && into.has(key)) { note(`The wire ${say(w.says)} is left out: ${say(target.name)} of ${nameOf(to)} takes one wire, and ${say(into.get(key)!)} is there already.`); continue; }
    // A value on the same input stays, as on the canvas: it counts again when the wire is gone.
    there.add(all); into.set(key, w.says); wires.push(wire);
  }
  layOut(now, path, { nodes, wires }, pinsAt, note);

  // ---- the last word is that of the edits themselves
  const clip: Clip = { nodes, wires }, edits = pasteNodes(project, path, clip, [0, 0], pins);
  if (!Array.isArray(edits)) return edits;
  const done = applyEdits(project, edits, pins);
  if (!done.ok) return { reason: done.reason };
  const added = new Set(edits.flatMap(e => (e.do === 'addNode' ? [e.id] : [])));
  for (const x of checkProject(done.project, pins)) if (x.level === 'error' && x.node !== undefined && added.has(x.node) && (x.part ?? 'root') === path) note(x.text.endsWith('.') ? x.text : `${x.text}.`);
  if (lost) notes.push(`And ${lost} more.`);
  const title = doc.scene ?? doc.title ?? doc.name;
  return { ...(typeof title === 'string' && title && { title: title.slice(0, 200) }), clip, notes };
}
/** All that a node says of its pins, wherever it says it. `in`: written as an input. */
function entriesOf(body: Obj): { key: string; value: unknown; in: boolean }[] {
  const of = (o: unknown, isIn: boolean) => (isObj(o) ? Object.entries(o).map(([key, value]) => ({ key, value, in: isIn })) : []);
  return [...of(body.set, false), ...of(body.settings, false), ...of(body.in, true), ...of(body.inputs, true), ...of(body.params, true), ...of(body.values, true), ...Object.entries(body).filter(([k]) => !IGNORED.has(k)).map(([key, value]) => ({ key, value, in: true }))];
}

// ── places ──────────────────────────────────────────────────────────
/** Left to right along the wires. On an input that takes several, what is higher on the canvas comes first (`wiresInto`): so the sources stand in the order of the wires. */
function layOut(p: Project, path: string, g: Graph, pinsAt: (id: Id) => Pins | null, note: (s: string) => void): void {
  const ids = Object.keys(g.nodes), before = new Map<Id, Id[]>(ids.map(id => [id, []])), size = new Map(ids.map(id => [id, nodeSize(p, path, g, id)]));
  for (const w of g.wires) before.get(w.to[0])!.push(w.from[0]);
  for (const [id, n] of Object.entries(g.nodes)) for (const s of n.machine ? allStates(n.machine) : []) if (s.play !== undefined) before.get(id)!.push(s.play);
  const at = placeItems(ids.map(id => ({ id, ...size.get(id)!, before: before.get(id)!, gap: 48 })), 32), boxes = new Map(ids.map((id): [Id, Box] => [id, { x: at.get(id)![0], y: at.get(id)![1], ...size.get(id)! }]));
  // Who must stand above whom.
  const under = new Map<Id, Set<Id>>(), above = new Map<Id, Set<Id>>(), last = new Map<string, Id>();
  for (const w of g.wires) {
    const pin = pinsAt(w.to[0])?.in.find(x => x.name === w.to[1]), key = JSON.stringify(w.to), prev = last.get(key);
    if (!pin?.many) continue;
    last.set(key, w.from[0]);
    if (prev === undefined || prev === w.from[0]) continue;
    // Two inputs that want it the other way round cannot both have their order.
    if (reaches(under, w.from[0], prev)) { if (pin.kind !== 'entity') note(`The order of the wires into ${say(w.to[1])} of ${say(w.to[0])} is not quite as written: what stands higher on the canvas comes first.`); continue; }
    under.set(prev, (under.get(prev) ?? new Set()).add(w.from[0])); above.set(w.from[0], (above.get(w.from[0]) ?? new Set()).add(prev));
  }
  const left = new Map([...above].map(([id, s]) => [id, s.size])), ready = [...under.keys()].filter(id => !above.has(id)), all = [...boxes.values()];
  while (ready.length) {
    const id = ready.shift()!, me = boxes.get(id)!;
    const low = Math.max(-Infinity, ...[...above.get(id) ?? []].map(a => boxes.get(a)!.y));
    if (me.y <= low) { me.y = gridUp(low + 1); for (let hit; (hit = all.find(b => b !== me && over(me, b, 31)));) me.y = gridUp(hit.y + hit.h + 32); }
    for (const u of under.get(id) ?? []) { const n = left.get(u)! - 1; left.set(u, n); if (!n) ready.push(u); }
  }
  const x = Math.min(...all.map(b => b.x)), y = Math.min(...all.map(b => b.y));
  for (const [id, b] of boxes) g.nodes[id]!.at = [b.x - x, b.y - y];
}
function reaches(next: Map<Id, Set<Id>>, from: Id, to: Id): boolean {
  const seen = new Set([from]), stack = [from];
  while (stack.length) { const id = stack.pop()!; if (id === to) return true; for (const n of next.get(id) ?? []) if (!seen.has(n)) { seen.add(n); stack.push(n); } }
  return false;
}
/** How far to move the nodes of `readScene` so that they lie on nothing: at `near` (their top left corner), or below it. The `offset` for `pasteNodes`. */
export function sceneSpot(project: Project, path: string, clip: Clip, near?: XY): XY {
  const g = graphAt(project, path), old = Object.keys(g?.nodes ?? {}).map((id): Box => ({ x: g!.nodes[id]!.at[0], y: g!.nodes[id]!.at[1], ...nodeSize(project, path, g!, id) }));
  const graph: Graph = { nodes: clip.nodes, wires: [] }, there = withGraph(project, path, graph), mine = Object.keys(clip.nodes).map((id): Box => ({ x: clip.nodes[id]!.at[0], y: clip.nodes[id]!.at[1], ...nodeSize(there, path, graph, id) }));
  if (!mine.length) return [0, 0];
  const x = Math.min(...mine.map(b => b.x)), y = Math.min(...mine.map(b => b.y)), box: Box = { x: gridUp(near?.[0] ?? Math.min(0, ...old.map(b => b.x))), y: gridUp(near?.[1] ?? Math.min(0, ...old.map(b => b.y))), w: Math.max(...mine.map(b => b.x + b.w)) - x, h: Math.max(...mine.map(b => b.y + b.h)) - y };
  for (let hit; (hit = old.find(b => over(box, b, 47)));) box.y = gridUp(hit.y + hit.h + 48);
  return [box.x - x, box.y - y];
}

// ── the writer ──────────────────────────────────────────────────────
const hex = (c: Colour): string => `#${[c.r, c.g, c.b].map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
/** As short as the reader takes it back unchanged. */
function bare(v: Value, s: PinSpec, wire: (x: unknown) => boolean): unknown {
  const short = (x: Value): unknown => { const h = s.kind === 'colour' && fitsColour(x) ? hex(x) : undefined; return h !== undefined && same(colourOf(h), x) ? h : x; };
  const b = Array.isArray(v) ? v.map(short) : s.kind === 'text' && s.name === 'Pins' && typeof v === 'string' ? tree(v) : short(v);
  // What looks like a wire, or like something else than it is, says that it is a value.
  return same(fit(b, s), v) && !wire(v) && !(Array.isArray(v) && v.length && (v.every(wire) || (v.length === 2 && wire(v[0])))) ? b : { value: v };
}
const fitsColour = (x: unknown): x is Colour => isObj(x) && typeof x.r === 'number';
const tree = (v: string): unknown => { try { const j: unknown = JSON.parse(v); return isObj(j) && JSON.stringify(j) === v ? j : v; } catch { return v; } };
const line = (v: unknown): string => JSON.stringify(v, null, 1).replace(/\n\s*/g, ' ');
/**
 * A page, or the chosen nodes of it, in the same form: for an assistant to look at and to change. Places are not in it, and In and Out are not: the page has them.
 * What an Automata does stands in it as it is saved. What the library does not know (of a newer version) is not in it.
 */
export function writeSceneText(project: Project, path: string, chosen?: readonly Id[], pins: PinsOf = libraryPins): string {
  const g = graphAt(project, path) ?? { nodes: {}, wires: [] }, take = new Set(chosen ?? Object.keys(g.nodes));
  // An Automata takes the blocks it plays, as in a copy.
  for (const id of [...take]) { const m = get(g.nodes, id)?.machine; for (const s of m ? allStates(m) : []) if (s.play !== undefined) take.add(s.play); }
  const known = new Map<Id, Pins>();
  for (const id of take) { const n = get(g.nodes, id), p = n && n.use !== 'in' && n.use !== 'out' ? pinsOfNode(project, path, id, pins) : null; if (p) known.set(id, p); }
  const ids = [...known.keys()].sort((a, b) => { const x = g.nodes[a]!.at, y = g.nodes[b]!.at; return x[0] - y[0] || x[1] - y[1] || (a < b ? -1 : 1); });
  const wire = (x: unknown) => typeof x === 'string' && (known.has(x) || known.has(x.slice(0, Math.max(0, x.indexOf('.'))).trim()));
  const nodes = ids.map(id => {
    const n = g.nodes[id]!, p = known.get(id)!, ins: Obj = {}, set: Obj = {}, /* Read again, it stays as it is, and does not begin as a new one does. */ own = bornSet(n.use, n.set) === n.set;
    for (const s of p.set ?? []) { const v = get(n.set, s.name) ?? (!own && s.fresh !== undefined ? s.value : undefined); if (v !== undefined && v !== null && holds(s, v)) (p.in.some(i => i.name === s.name) ? set : ins)[s.name] = bare(v, s, wire); }
    for (const s of p.in) { const v = get(n.in, s.name); if (v && (!('value' in v) || (v.value !== null && holds(s, v.value)))) ins[s.name] = !('value' in v) ? v : bare(v.value, s, wire); }
    return `    ${JSON.stringify(id)}: ${line({ use: shortOf(n.use), ...(n.name && { name: n.name }), ...(n.puck && { puck: n.puck }), ...(Object.keys(set).length && { set }), ...(Object.keys(ins).length && { in: ins }), ...(n.machine && { machine: n.machine }) })}`;
  });
  const end = ([id, pin]: PinRef) => `${id}.${pin}`, odd = (s: string) => s !== s.trim() || s.split(ARROW).length > 1 || BACK.test(s), outs = (id: Id) => known.get(id)?.out.map(p => p.name) ?? [];
  const wires = ids.flatMap(id => known.get(id)!.in.flatMap(p => wiresInto(g, [id, p.name], outs).filter(f => outs(f[0]).includes(f[1])).map((from): string => { const to: PinRef = [id, p.name]; return `    ${odd(from[1]) || odd(p.name) ? line([from[0], from[1], id, p.name]) : JSON.stringify(`${end(from)} -> ${end(to)}`)}`; })));
  const name = path === 'root' ? project.name : get(splitUse(path)[0] === 'puck' ? project.pucks : project.blocks, splitUse(path)[1])?.name;
  return `{ "scene": ${JSON.stringify(name ?? '')},\n  "nodes": {${nodes.length ? `\n${nodes.join(',\n')}\n  ` : ''}},\n  "wires": [${wires.length ? `\n${wires.join(',\n')}\n  ` : ''}] }\n`;
}
/** All that an assistant in a chat needs, for the button *Copy for an assistant*: the rules (`skill`, the text of node-scenes-in-one-file.md, or the short node-scenes/SKILL.md), the nodes as they are, what is wrong with them, and room for the wish. */
export function askForScene(skill: string, project: Project, path: string, chosen: readonly Id[] | undefined, wrong: readonly string[], pins: PinsOf = libraryPins): string {
  const g = graphAt(project, path), some = Object.keys(g?.nodes ?? {}).some(id => !['in', 'out'].includes(g!.nodes[id]!.use) && (!chosen || chosen.includes(id)));
  return `${skill.trim()}\n\n---\n\n${some ? `# ${chosen ? 'The nodes I have chosen' : 'My nodes'}\n\n\`\`\`json\n${writeSceneText(project, path, chosen, pins)}\`\`\`\n\n` : ''}${wrong.length ? `# What is wrong now\n\n${wrong.slice(0, 20).map(w => `- ${w.replace(/\s+/g, ' ').slice(0, 400)}`).join('\n')}\n\n` : ''}# What I want:\n\n`;
}
