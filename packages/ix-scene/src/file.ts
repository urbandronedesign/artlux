// The text files of a scene: what it says it offers, the values it gets, and its code. Pure.
import { fitsPin } from '@artlux/ix-contracts';
import type { PinSpec, Value, ValueKind } from '@artlux/ix-contracts';

/** `scene.json`. */
export interface SceneAbout { scene: 1; name: string; inputs: PinSpec[]; outputs: PinSpec[]; events: string[] }

const KINDS: ValueKind[] = ['number', 'switch', 'text', 'choice', 'colour', 'point', 'list'];
/** The pins every *Layer* and *ThreeJS* has already. */
const TAKEN = { inputs: ['Scene', 'Transform', '3D Scene', 'Picture'], outputs: ['3D Scene', 'Picture'], events: ['3D Scene', 'Picture'] };
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const rec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Is it a value of this kind? What is not is never given to a scene file. */
export function fits(v: unknown, spec: PinSpec): v is Value {
  switch (spec.kind) {
    case 'number': return num(v);
    case 'switch': return typeof v === 'boolean';
    case 'text': return typeof v === 'string';
    case 'choice': return typeof v === 'string' && (!spec.choices || spec.choices.includes(v));
    case 'colour': return rec(v) && num(v.r) && num(v.g) && num(v.b);
    case 'point': return rec(v) && num(v.x) && num(v.y);
    case 'list': return Array.isArray(v) && plain(v, budget(5e6)); // It comes from the patch.
    case 'picture': return rec(v) && typeof v.kind === 'string' && v.kind !== 'transform';
    default: return false;
  }
}
/** Classes whose fields are all there is to them: a colour of an input (colour.ts). */
export const PLAIN_TOO = new WeakSet<object>();
/** How much may still be looked at. A list that holds one list thirty times, and that one another … is small in memory and without an end on a wire. */
export interface Budget { n: number }
export const budget = (n = 60_000): Budget => ({ n });
/** What can travel on a wire: plain JSON, and not too much of it. A 3D object given with an event would drag the whole scene along. */
export function plain(v: unknown, left: Budget = budget(), depth = 0): v is Value {
  if ((left.n -= typeof v === 'string' ? 1 + (v.length >> 5) : 1) < 0) return false;
  if (v === null || typeof v === 'string' || typeof v === 'boolean' || num(v)) return true;
  if (depth > 8 || typeof v !== 'object') return false;
  if (Array.isArray(v)) return v.length <= left.n && v.every(x => plain(x, left, depth + 1));
  const of = Object.getPrototypeOf(v) as object | null;
  return (of === Object.prototype || of !== null && PLAIN_TOO.has(of)) && Object.values(v as object).every(x => plain(x, left, depth + 1));
}
const ZERO: Partial<Record<PinSpec['kind'], Value>> = { number: 0, switch: false, text: '', choice: '', colour: { r: 0, g: 0, b: 0 }, point: { x: 0, y: 0 }, list: [], picture: null };
/** What `out()` was given, as it may travel: a THREE.Color or a Vector2 is taken for what it says. Undefined: it is not of this kind. */
export function outOf(v: unknown, spec: PinSpec): Value | undefined {
  if (!fitsPin(v, spec) || spec.kind === 'list' && !plain(v)) return undefined;
  if (spec.kind === 'colour') { const { r, g, b } = v as { r: number; g: number; b: number }; return { r, g, b }; }
  if (spec.kind === 'point') { const { x, y } = v as { x: number; y: number }; return { x, y }; }
  return typeof v === 'object' ? structuredClone(v) : v;
}

export function readAbout(text: string): { about: SceneAbout | null; wrong: string[] } {
  let j: unknown;
  try { j = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) { return { about: null, wrong: [`scene.json cannot be read: ${(e as Error).message}`] }; }
  const wrong: string[] = [];
  if (!rec(j)) return { about: null, wrong: ['scene.json must be an object: { "scene": 1, … }.'] };
  if (j.scene !== 1) return { about: null, wrong: [typeof j.scene === 'number' && j.scene > 1 ? `This scene was written for a newer app (scene ${j.scene}).` : 'scene.json must begin with "scene": 1.'] };
  if (typeof j.name !== 'string' || !j.name.trim()) wrong.push('scene.json has no "name".');
  const names = new Set<string>(), inputs: PinSpec[] = [], outputs: PinSpec[] = [], events: string[] = [];
  const name = (n: unknown, what: 'inputs' | 'outputs' | 'events'): n is string => {
    if (typeof n !== 'string' || !n.trim()) { wrong.push(`One of the ${what} has no name.`); return false; }
    if (TAKEN[what].includes(n)) { wrong.push(`"${n}" is already a pin of every Layer: choose another name.`); return false; }
    if (what === 'events' && names.has(`outputs/${n}`)) { wrong.push(`"${n}" is already an output.`); return false; }
    if (names.has(`${what}/${n}`)) { wrong.push(`"${n}" stands twice in the ${what}.`); return false; }
    names.add(`${what}/${n}`); return true;
  };
  const lists: ['inputs' | 'outputs', string, PinSpec[], ValueKind[]][] = [['inputs', 'input', inputs, [...KINDS, 'picture']], ['outputs', 'output', outputs, KINDS]];
  for (const [what, one, list, kinds] of lists) if (j[what] !== undefined && !Array.isArray(j[what])) wrong.push(`"${what}" must be a list.`); else for (const i of (j[what] ?? []) as unknown[]) {
    if (!rec(i)) { wrong.push(`An ${one} must be written { "name": …, "kind": …, "value": … }.`); continue; }
    if (!name(i.name, what)) continue;
    if (!kinds.includes(i.kind as ValueKind)) { wrong.push(`The ${one} "${i.name}" has the kind "${String(i.kind)}". It can be: ${kinds.join(', ')}.`); continue; }
    const spec: PinSpec = { name: i.name, kind: i.kind as ValueKind };
    if (num(i.min)) spec.min = i.min;
    if (num(i.max)) spec.max = i.max;
    if (typeof i.unit === 'string') spec.unit = i.unit;
    if (spec.kind === 'choice') {
      if (!Array.isArray(i.choices) || !i.choices.length || !i.choices.every(c => typeof c === 'string')) { wrong.push(`The ${one} "${i.name}" is a choice: it needs "choices", a list of words.`); continue; }
      spec.choices = i.choices as string[];
    }
    const zero = spec.kind === 'choice' ? spec.choices![0]! : ZERO[spec.kind]!;
    if (i.value !== undefined && i.value !== null && !fits(i.value, spec)) wrong.push(`The "value" of the ${one} "${i.name}" is not a ${spec.kind}.`);
    spec.value = fits(i.value, spec) ? i.value : zero;
    if (spec.min !== undefined && spec.max !== undefined && spec.min > spec.max) wrong.push(`The ${one} "${i.name}" has a "min" above its "max".`);
    list.push(spec);
  }
  if (j.events !== undefined && !Array.isArray(j.events)) wrong.push('"events" must be a list of names.');
  for (const e of Array.isArray(j.events) ? j.events as unknown[] : []) if (name(e, 'events')) events.push(e);
  return { about: { scene: 1, name: typeof j.name === 'string' ? j.name : '', inputs, outputs, events }, wrong };
}

/** The inputs a layer gets: every one of its file, always of the right kind and inside its limits. A pin it does not know is not given. */
export function valuesFor(about: SceneAbout, given: Record<string, Value>): { inputs: Record<string, Value>; wrong: string[] } {
  const inputs: Record<string, Value> = {}, wrong: string[] = [];
  for (const spec of about.inputs) {
    const v = Object.hasOwn(given, spec.name) ? given[spec.name] : undefined;
    let use: Value = spec.value!;
    if (v !== undefined && v !== null) { if (fits(v, spec)) use = v; else wrong.push(`It expects a ${spec.kind} for "${spec.name}": it keeps its own value.`); }
    if (typeof use === 'number') use = Math.min(spec.max ?? Infinity, Math.max(spec.min ?? -Infinity, use));
    inputs[spec.name] = typeof use === 'object' ? structuredClone(use) : use; // What a scene file does to it must not reach the others.
  }
  for (const k of Object.keys(given)) if (!TAKEN.inputs.includes(k) && !Object.hasOwn(inputs, k)) wrong.push(`It has no input "${k}": its value is not sent.`);
  return { inputs, wrong };
}

/** A path as written in a scene file → a path inside its folder, or null if it leaves it. */
export function inside(path: string, from = ''): string | null {
  if (/^[a-z][a-z0-9+.-]*:|^[\\/]/i.test(path) || path.includes('\\')) return null;
  const at = from.split('/').slice(0, -1);
  for (const p of path.split('/')) { if (p === '..') { if (!at.length) return null; at.pop(); } else if (p && p !== '.') at.push(p); }
  return at.length ? at.join('/') : null;
}

const IMPORT = /(?:(?:import|export)\b(?:[\w*{}\s,$]*?\bfrom)?\s*|import\s*\(\s*)(['"])([^'"\n]+)\1/y;
/**
 * Goes through code and leaves out what is not code: comments, texts, patterns. `code`: the same text with spaces there, so the
 * lines stay. An "import" in a sentence or in a comment is no import.
 */
export function readCode(text: string): { code: string; imports: { path: string; at: number; end: number }[] } {
  const imports: { path: string; at: number; end: number }[] = [], out: string[] = [], braces: number[] = [];
  let i = 0, depth = 0, last = '';
  const blank = (to: number) => { out.push(text.slice(i, to).replace(/[^\n]/g, ' ')); i = to; };
  const quoted = (from: number, q: string) => { let k = from + 1; while (k < text.length && text[k] !== q && text[k] !== '\n') k += text[k] === '\\' ? 2 : 1; return Math.min(text.length, k + 1); };
  // A text between backticks can hold code, which can hold such a text.
  const template = (from: number) => {
    let k = from;
    while (k < text.length) {
      if (text[k] === '\\') k += 2;
      else if (text[k] === '`') { blank(k + 1); last = '`'; return; }
      else if (text[k] === '$' && text[k + 1] === '{') { blank(k + 2); braces.push(depth++); last = '{'; return; }
      else k++;
    }
    blank(text.length);
  };
  while (i < text.length) {
    const c = text[i]!;
    if (c === '/' && text[i + 1] === '/') { const e = text.indexOf('\n', i); blank(e < 0 ? text.length : e); }
    else if (c === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); blank(e < 0 ? text.length : e + 2); }
    else if (c === '"' || c === "'") { blank(quoted(i, c)); last = c; }
    else if (c === '`') template(i + 1);
    else if (c === '/' && (last === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(last) || /\b(?:return|typeof|case|of|in)\s*$/.test(out.slice(-9).join('')))) {
      let k = i + 1, set = false;
      while (k < text.length && text[k] !== '\n' && (set || text[k] !== '/')) { if (text[k] === '\\') k++; else if (text[k] === '[') set = true; else if (text[k] === ']') set = false; k++; }
      blank(Math.min(text.length, k + 1)); last = '/';
    }
    else if (c === '}' && braces.length && braces.at(-1) === depth - 1) { braces.pop(); depth--; out.push(c); i++; template(i); }
    else if (/[\w$]/.test(c)) {
      const word = /[\w$]+/y; word.lastIndex = i;
      const w = word.exec(text)![0];
      if ((w === 'import' || w === 'export') && last !== '.') { IMPORT.lastIndex = i; const m = IMPORT.exec(text); if (m) { const end = i + m[0].length; imports.push({ path: m[2]!, at: end - 1 - m[2]!.length, end: end - 1 }); } }
      out.push(w); i += w.length; last = 'w';
    }
    else { if (c === '{') depth++; else if (c === '}') depth--; if (c.trim()) last = c; out.push(c); i++; }
  }
  return { code: out.join(''), imports };
}
/** What a piece of code imports. `scene.js` may be cut into files; the host puts them together, because it runs them from memory. */
export const importsOf = (code: string): string[] => [...new Set(readCode(code).imports.map(m => m.path))];
export const relink = (code: string, to: (path: string) => string | undefined): string => readCode(code).imports.reduceRight((s, m) => { const url = to(m.path); return url === undefined ? s : s.slice(0, m.at) + url + s.slice(m.end); }, code);

/** Each input at its two ends, or at each of its choices: what an author should have looked at, and what the host makes ready. */
export function endsOf(about: SceneAbout, max = 24): Record<string, Value>[] {
  const out: Record<string, Value>[] = [];
  for (const i of about.inputs) for (const v of i.kind === 'number' ? [i.min ?? -1000, i.max ?? 1000] : i.kind === 'switch' ? [false, true] : i.kind === 'choice' ? i.choices ?? [] : i.kind === 'colour' ? [{ r: 0, g: 0, b: 0 }, { r: 1, g: 1, b: 1 }] : []) out.push({ [i.name]: v });
  return out.slice(0, max);
}

const far = (a: string, b: string): number => {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let k = 1; k <= b.length; k++) next.push(Math.min(row[k]! + 1, next[k - 1]! + 1, row[k - 1]! + (a[i - 1] === b[k - 1] ? 0 : 1))); row = next; }
  return row.at(-1)!;
};
/** The name that was probably meant, or undefined. */
export function nearest(name: string, all: readonly string[]): string | undefined {
  const n = name.toLowerCase(), [best] = all.map(a => ({ a, d: far(n, a.toLowerCase()) })).sort((x, y) => x.d - y.d);
  return best && best.d <= Math.max(1, Math.floor(name.length / 3)) ? best.a : undefined;
}
/** The same thing, but asking for a field that is not there throws `wrong(field)`, where JavaScript would quietly give `undefined`. For authors at work, never for a visitor. */
export function strict<T extends object>(o: T, wrong: (field: string) => string): T {
  return new Proxy(o, { get(x, k) { if (typeof k === 'string' && !(k in x) && k !== 'toJSON' && k !== 'then') throw new Error(wrong(k)); return Reflect.get(x, k); } });
}
/** The words for it. `more`: for a field that is often looked for in the wrong place. */
export const lacks = (what: string, fields: readonly string[], more: Record<string, string> = {}) => (k: string): string => { const near = nearest(k, fields); return Object.hasOwn(more, k) ? more[k]! : `${what} has no "${k}". ${near ? `Did you mean "${near}"?` : `It has: ${fields.join(', ')}.`}`; };

/** `stones/scene.js, line 12`, from the trace of an error; '' when the fault is not in this file. */
export function whereIn(stack: string | undefined, folder: string): string {
  // A name with a space in it stands encoded in the trace: with the space, the browser would not take it.
  const name = encodeURI(`${folder.split('/').at(-1)}/`), i = stack?.indexOf(name) ?? -1;
  const m = i < 0 ? null : /^([^:\n]+):(\d+)/.exec(stack!.slice(i));
  return m ? `${decodeURI(m[1]!)}, line ${m[2]}` : '';
}
