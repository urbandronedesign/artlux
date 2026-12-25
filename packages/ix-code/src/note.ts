// The note `/* pins { … } */` at the top of a code, made into pins. It is promised in skill/threejs-node/SKILL.md; models keep it only nearly, so what is clear is forgiven, and what is not is said with its line. Pure, and without the editor: an assistant's door may read it too.
import { layerPins, MAX_SIDE, MIN_SIDE, SPACES } from '@artlux/ix-contracts';
import type { Space, Value, ValueKind } from '@artlux/ix-contracts';
import { readPins, unhex, writePins } from './pins.ts';
import type { Pin, PinSet } from './pins.ts';

export interface Brought { /** The code without the note. */ code: string; pins: string; space?: Space; width?: number; height?: number }
export interface BadPins { line: number; text: string }

const lineOf = (s: string, at: number): number => s.slice(0, at).split('\n').length;

// ── JSON as people and models write it ──
class Bad extends Error { readonly at: number; constructor(at: number, text: string) { super(text); this.at = at; } }
const QUOTES: Record<string, string> = { '"': '"', "'": "'", '`': '`', '\u201c': '\u201d', '\u201d': '\u201d', '\u2018': '\u2019' };
const WORDS: Record<string, unknown> = { true: true, false: false, null: null, undefined: undefined };
/** One value from `i` on. Forgiven: notes, a comma too much or too few, names without quotes, other quotes, a * before each line. */
export function loose(s: string, i: number): { value: unknown; end: number } {
  const skip = () => { for (;;) { const m = /[\s\uFEFF]+(?:\*(?![/*]))?|\/\/[^\n]*|\/\*[^]*?\*\//y; m.lastIndex = i; const r = m.exec(s); if (!r) return; i += r[0].length; } };
  const text = (): string => {
    const from = i, q = QUOTES[s[i]!]!; let out = ''; i++;
    for (; i < s.length && s[i] !== q && s[i] !== '\n'; i++) {
      if (s[i] !== '\\') { out += s[i]; continue; }
      const c = s[++i] ?? '', u = c === 'u' ? /^[0-9a-f]{4}/i.exec(s.slice(i + 1, i + 5)) : null;
      if (u) { out += String.fromCharCode(parseInt(u[0], 16)); i += 4; } else out += ({ n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' } as Record<string, string>)[c] ?? c;
    }
    if (s[i] !== q) throw new Bad(from, `a text has no ${q} at its end`);
    i++; return out;
  };
  const word = () => { const m = /[\p{L}_$][\p{L}\p{N}_$]*/uy; m.lastIndex = i; const r = m.exec(s); if (r) i += r[0].length; return r?.[0]; };
  const value = (deep: number): unknown => {
    skip();
    const from = i, c = s[i];
    if (deep > 20) throw new Bad(from, 'it is nested too deep');
    if (c === undefined || s.startsWith('*/', i)) throw new Bad(from, 'it ends too early');
    if (QUOTES[c]) return text();
    if (c === '{' || c === '[') {
      const list: unknown[] = [], o: Record<string, unknown> = {}, close = c === '{' ? '}' : ']'; i++;
      for (;;) {
        skip(); while (s[i] === ',') { i++; skip(); }
        if (s[i] === close) { i++; return c === '{' ? o : list; }
        if (s[i] === undefined || s.startsWith('*/', i)) throw new Bad(from, `this ${c} is never closed`);
        if (s[i] === '}' || s[i] === ']') throw new Bad(i, `${close} is expected here, not ${s[i]}`);
        if (c === '[') { list.push(value(deep + 1)); continue; }
        const at = i, name = QUOTES[s[i]!] ? text() : word();
        if (name === undefined) throw new Bad(at, `a name is expected here, not ${s[i]}`);
        skip(); if (s[i] !== ':') throw new Bad(i, `a : is missing after "${name}"`);
        i++; const v = value(deep + 1);
        // Not by assignment: "__proto__" would do something else.
        Object.defineProperty(o, name, { value: v, enumerable: true, configurable: true, writable: true });
      }
    }
    const n = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/iy; n.lastIndex = i;
    const m = n.exec(s); if (m) { i += m[0].length; return Number(m[0]); }
    const w = word();
    if (w && Object.hasOwn(WORDS, w)) return WORDS[w];
    throw new Bad(from, w ? `"${w}" needs quotes` : `a value is expected here, not ${c}`);
  };
  const v = value(0);
  return { value: v, end: i };
}

// ── Pins as models name them ──
const KIND: Record<string, ValueKind> = { color: 'colour', rgb: 'colour', boolean: 'switch', bool: 'switch', toggle: 'switch', checkbox: 'switch', string: 'text', float: 'number', int: 'number', integer: 'number', slider: 'number', range: 'number', vec2: 'point', vector2: 'point', vector: 'point', position: 'point', texture: 'picture', image: 'picture', video: 'picture', film: 'picture', enum: 'choice', select: 'choice', dropdown: 'choice', array: 'list' };
const rec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** `{ "Size": { "kind": … } }` is as clear as a list. */
const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : rec(v) ? Object.entries(v).map(([name, x]) => (rec(x) ? { name, ...x } : { name, value: x })) : []);
function valueOf(v: unknown, kind: string): unknown {
  if (kind === 'colour') {
    if (typeof v === 'string' && /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) { const h = v.replace('#', ''); return unhex(`#${h.length === 3 ? [...h].map(x => x + x).join('') : h}`); }
    const c = Array.isArray(v) ? { r: v[0], g: v[1], b: v[2] } : v;
    // 0 to 255, as on the web: no colour of ours goes above 1.
    if (rec(c) && [c.r, c.g, c.b].every(x => typeof x === 'number')) { const [r, g, b] = [c.r, c.g, c.b] as [number, number, number], by = Math.max(r, g, b) > 2 ? 255 : 1; return { r: +(r / by).toFixed(4), g: +(g / by).toFixed(4), b: +(b / by).toFixed(4) }; }
    return v;
  }
  if (kind === 'point' && Array.isArray(v)) return { x: v[0], y: v[1] };
  if (kind === 'number' && typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v);
  if (kind === 'switch' && (v === 0 || v === 1)) return v === 1;
  return v;
}
const guess = (v: unknown): ValueKind => (typeof v === 'boolean' ? 'switch' : typeof v === 'string' ? (/^#[0-9a-f]{6}$/i.test(v) ? 'colour' : 'text') : Array.isArray(v) ? 'list' : rec(v) ? ('r' in v ? 'colour' : 'point') : 'number');
const limit = (n: unknown) => { const y = typeof n === 'string' && n.trim() ? Number(n) : n; return typeof y === 'number' && Number.isFinite(y) ? y : undefined; };
function pinOf(x: unknown): Pin {
  if (typeof x === 'string') return { name: x.trim(), kind: 'number' };
  const p = rec(x) ? x : {}, some = p.choices ?? p.options, choices = Array.isArray(some) ? some.map(String) : undefined, first = p.value ?? p.default;
  const said = String(p.kind ?? p.type ?? (choices ? 'choice' : guess(first))).trim().toLowerCase(), kind = Object.hasOwn(KIND, said) ? KIND[said]! : said as ValueKind, v = kind === 'picture' ? undefined : valueOf(first, kind), min = limit(p.min), max = limit(p.max), number = kind === 'number';
  return { name: String(p.name ?? '').trim(), kind, ...(v !== undefined && v !== null && { value: (kind === 'choice' && choices?.length && !choices.includes(v as string) ? choices[0] : v) as Value }), ...(number && min !== undefined && { min }), ...(number && max !== undefined && { max }), ...(typeof p.unit === 'string' && { unit: p.unit }), ...(kind === 'choice' && choices && { choices }) };
}
/** `have`: the pins until now. A list that is left out says nothing about them, so they stay; one that is empty says that there are none. */
function setOf(j: Record<string, unknown>, have: PinSet): PinSet {
  const fires = (x: unknown) => rec(x) && /^(event|trigger|bang)$/i.test(String(x.kind ?? x.type ?? '')), outs = listOf(j.outputs), nameOf = (x: unknown) => String(rec(x) ? x.name ?? '' : x).trim();
  const said = { inputs: listOf(j.inputs).map(pinOf), outputs: outs.filter(x => !fires(x)).map(pinOf), events: [...new Set([...listOf(j.events), ...outs.filter(fires)].map(nameOf))] };
  // A name that now stands in another list has gone there.
  const taken = new Set([...said.inputs, ...said.outputs].map(x => x.name).concat(said.events)), stay = <T,>(key: string, now: T[], old: T[], name: (x: T) => string) => (j[key] === undefined || j[key] === null ? [...now, ...old.filter(x => !taken.has(name(x)))] : now);
  return { inputs: stay('inputs', said.inputs, have.inputs, x => x.name), outputs: stay('outputs', said.outputs, have.outputs, x => x.name), events: stay('events', said.events, have.events, x => x) };
}

/** Where the note with the pins stands. `// pins:` over several lines becomes a text of the same length without its `//`, so that every place stays. */
export function note(code: string): { from: number; json: number; text: string } | null {
  const b = /\/\*+[\s*]*pins\b[\s:=*]*(?=[{["'])/i.exec(code);
  if (b) return { from: b.index, json: b.index + b[0].length, text: code };
  const l = /^[ \t]*\/\/[ \t]*pins\b[ \t:=]*(?=(?:\n[ \t]*\/\/[ \t]*)*[{["'])/im.exec(code);
  if (!l) return null;
  const end = l.index + /^[^\n]*(?:\n[ \t]*\/\/[^\n]*)*/.exec(code.slice(l.index))![0].length;
  return { from: l.index, json: l.index + l[0].length, text: code.slice(0, end).replace(/^[ \t]*\/\/+/gm, m => ' '.repeat(m.length)) };
}
/** The pins that the code brings itself. Null: it brings none. `have`: the setting Pins until now, for the lists that it leaves out. Several notes are put together, of two that name the same list the last one counts; none stays in the code. */
export function pinsIn(code: string, have = ''): Brought | BadPins | null {
  const lines = (s: string) => s.split('\n').length;
  let got: Brought | null = null;
  for (let n = 0; ; n++) {
    const text: string = got ? got.code : code, b: Brought | BadPins | null = first(text, readPins(got ? got.pins : have).pins);
    if (!b) return got;
    if ('line' in b) return { line: b.line + lines(code) - lines(text), text: b.text };
    if (n > 8) return { line: 1, text: 'there are too many notes with pins' };
    got = { ...(got ?? {}), ...b };
  }
}
function first(code: string, have: PinSet): Brought | BadPins | null {
  const n = note(code);
  if (!n) return null;
  try {
    const { value, end } = loose(n.text, n.json), j = Array.isArray(value) ? { inputs: value } : value;
    if (!rec(j) || !['inputs', 'outputs', 'events'].some(k => k in j)) throw new Bad(n.json, 'write { "inputs": [ … ], "outputs": [ … ], "events": [ … ] }');
    const pins = writePins(setOf(j, have)), { wrong } = layerPins(pins);
    if (wrong) { const name = /"([^"]+)"/.exec(wrong)?.[1], at = name === undefined ? -1 : n.text.indexOf(name, n.json); throw new Bad(at < 0 || at > end ? n.json : at, wrong.replace(/^Pins cannot be used: /, '')); }
    let after = end;
    if (n.text === code) { const close = code.indexOf('*/', end); if (close < 0) throw new Bad(n.from, 'the note has no */ at its end'); if (code.slice(end, close).replace(/[\s*;]/g, '')) throw new Bad(end, 'something stands behind the last }'); after = close + 2; }
    const side = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(MAX_SIDE, Math.max(MIN_SIDE, v))) : undefined), space = SPACES.find(s => s.toLowerCase() === String(j.space).toLowerCase()), width = side(j.width), height = side(j.height), head = code.slice(0, n.from), rest = code.slice(after).replace(/^[ \t;]*\n?/, '');
    return { code: head.trim() ? head + rest : rest.replace(/^(?:[ \t]*\n)+/, ''), pins, ...(space && { space }), ...(width !== undefined && { width }), ...(height !== undefined && { height }) };
  } catch (e) { if (!(e instanceof Bad)) throw e; return { line: lineOf(code, e.at), text: e.message }; }
}
export const isBad = (b: Brought | BadPins | null): b is BadPins => b !== null && 'line' in b;
