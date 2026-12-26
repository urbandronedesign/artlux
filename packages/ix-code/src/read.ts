// What the code says about its pins, and where it cannot be read. Pure: read again half a second after the last key.
import { javascriptLanguage } from '@codemirror/lang-javascript';
import type { SyntaxNode } from '@lezer/common';
import type { ValueKind } from '@artlux/ix-contracts';

export type Side = 'input' | 'output' | 'event';
/** One place where the code names a pin. `from`, `to`: what a rename replaces; `at`: the name itself, for the eye. */
export interface Use { side: Side; name: string; from: number; to: number; at: [number, number]; how: 'dot' | 'text' | 'short' | 'key'; guess: ValueKind | null; choices?: string[]; start?: number }
export interface Fault { line: number; from: number; to: number; text: string }
export interface Read { fault: Fault | null; uses: Use[]; /** `inputs[name]`: which one cannot be told, so none is called unused. */ any: boolean }

export const parse = (code: string) => javascriptLanguage.parser.parse(code);
export const lineOf = (code: string, at: number): number => { let n = 1; for (let i = code.indexOf('\n'); i >= 0 && i < at; i = code.indexOf('\n', i + 1)) n++; return n; };
export const plain = (name: string): boolean => /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u.test(name);
export const quoted = (name: string, q = "'"): string => q + name.replace(/[\\\n\r]/g, c => (c === '\\' ? '\\\\' : c === '\n' ? '\\n' : '\\r')).replaceAll(q, `\\${q}`) + q;

const OPEN: Record<string, string> = { '(': ')', '[': ']', '{': '}', InterpolationStart: 'InterpolationEnd' }, CLOSE = new Set(Object.values(OPEN));
const shown = (s: string) => s.replace('InterpolationStart', '${').replace('InterpolationEnd', '}');

function typeScript(code: string, top: SyntaxNode, first: number | null): { from: number; to: number } | null {
  let at: { from: number; to: number } | null = null;
  top.cursor().iterate(n => {
    if (at) return false;
    if (n.name === 'TypeAnnotation' || n.name === 'Optional' || n.name === 'as' && n.node.parent?.name === 'BinaryExpression') at = { from: n.from, to: n.to };
    // "b!" at the end of a line can also be the beginning of the next one.
    else if (n.name === 'LogicOp' && n.node.parent?.name === 'PostfixExpression' && code[n.from] === '!' && /^![ \t]*[;,.)\]]/.test(code.slice(n.from, n.from + 20))) at = { from: n.from, to: n.to };
  });
  if (first === null || at && (at as { from: number }).from < first) return at;
  // A word that begins something of TypeScript is taken for a name: the fault is right behind it.
  const start = code.lastIndexOf('\n', first - 1) + 1, line = code.slice(start).split('\n', 1)[0]!, m = /^(\s*(?:export\s+)?(?:declare\s+)?)(interface|type|enum|namespace|abstract)\s+[\p{ID_Start}$_]/u.exec(line) ?? /^(.*?\b)(private|public|protected|readonly|satisfies|implements)\s+[\p{ID_Start}$_]/u.exec(line) ?? /^(.*?\bnew\s+(?:Map|Set|Array|Promise|WeakMap))(<[\w\s,.[\]<>]+>)\s*\(/.exec(line);
  return m && start + m[1]!.length <= first + 1 ? { from: start + m[1]!.length, to: start + m[1]!.length + m[2]!.length } : at;
}
function faultOf(code: string, top: SyntaxNode): Fault | null {
  let first: { from: number; to: number } | null = null;
  const open: { name: string; from: number }[] = [];
  let wrong: Fault | null = null;
  const say = (from: number, to: number, text: string): Fault => ({ line: lineOf(code, from), from, to, text });
  // The parser takes such a quote for a letter of a name.
  let fat = -1;
  top.cursor().iterate(n => { if (fat < 0 && (n.type.isError || !n.node.firstChild && !/^(String|TemplateString|Interpolation|LineComment|BlockComment|RegExp|Escape)/.test(n.name))) { const i = code.slice(n.from, n.to).search(/[‘’“”„]/); if (i >= 0) fat = n.from + i; } });
  if (fat >= 0) return say(fat, fat + 1, `${code[fat]} is a quote for reading. Code needs a straight one: ' or "`);
  top.cursor().iterate(n => {
    if (n.type.isError) first ??= { from: n.from, to: n.to };
    if (wrong || n.to === n.from) return;
    if ((n.name === 'String' || n.name === 'TemplateString') && (n.to - n.from < 2 || code[n.to - 1] !== code[n.from])) { wrong = say(n.from, n.to, `This text has no ${code[n.from]} at its end`); return; }
    if (OPEN[n.name]) open.push({ name: n.name, from: n.from });
    else if (CLOSE.has(n.name)) { const o = open.pop(); if (!o) wrong = say(n.from, n.to, `This ${shown(n.name)} closes nothing`); else if (OPEN[o.name] !== n.name) wrong = say(o.from, o.from + 1, `This ${shown(o.name)} is not closed before the ${shown(n.name)} in line ${lineOf(code, n.from)}`); }
  });
  // The parser takes much of TypeScript without a word, and the browser takes none of it.
  const type = typeScript(code, top, (first as { from: number } | null)?.from ?? null);
  if (type) return say(type.from, type.to, `"${code.slice(type.from, Math.min(type.to, type.from + 30))}" is TypeScript, and only JavaScript runs here: take it away`);
  if (!first) return null;
  // A bracket that is missing is noticed far below: where it was opened is what helps.
  if (wrong) return wrong;
  const last = open.at(-1);
  if (last) return say(last.from, last.from + 1, `This ${shown(last.name)} is never closed`);
  const { from, to } = first as { from: number; to: number }, rest = code.slice(from), word = /^\s*(?:[\p{ID_Continue}$]+|\S)/u.exec(rest)?.[0].trim() ?? '', at = from + rest.indexOf(word);
  if (/^['"`]/.test(word)) return say(at, Math.max(to, at + 1), `This text has no ${word[0]} at its end`);
  return word ? say(at, at + word.length, to > from ? `"${word}" does not fit here` : `Something is missing before "${word}"`) : say(Math.max(0, from - 1), from, 'Something is missing at the end');
}

const kids = (n: SyntaxNode): SyntaxNode[] => { const l: SyntaxNode[] = []; for (let c = n.firstChild; c; c = c.nextSibling) if (c.name !== 'LineComment' && c.name !== 'BlockComment') l.push(c); return l; };
export { kids };

const BY_NAME: [RegExp, ValueKind][] = [[/colou?r|tint|\bhue$/i, 'colour'], [/picture|image|photo|film|video|texture|feed/i, 'picture'], [/^(is|show|use|has)(?=[A-Z _]|$)|^(on|off|visible|enabled|active|loop|play|playing)$/i, 'switch'], [/^(text|title|label|word|caption|message)s?$/i, 'text'], [/^(points|values|list|heights|colou?rs)$/i, 'list']];

export function read(code: string): Read {
  const top = parse(code).topNode, uses: Use[] = [], s = (n: SyntaxNode) => code.slice(n.from, n.to);
  let any = false;
  /** A text that is written out, or null. */
  const text = (n: SyntaxNode | null | undefined): string | null => {
    if (!n || (n.name !== 'String' && n.name !== 'TemplateString') || n.getChild('Interpolation')) return null;
    const t = s(n);
    return t.length < 2 || t.at(-1) !== t[0] ? null : t.slice(1, -1).replace(/\\(.)/g, (_, c: string) => (c === 'n' ? '\n' : c));
  };
  /** Is this the word `inputs`, also as `frame.inputs`? */
  const is = (n: SyntaxNode | null | undefined, word: string): boolean => !!n && (n.name === 'VariableName' ? s(n) === word : n.name === 'MemberExpression' && n.lastChild?.name === 'PropertyName' && s(n.lastChild) === word);

  /** What the code does with an input tells its kind. */
  const guess = (n: SyntaxNode, name: string): Pick<Use, 'guess' | 'choices' | 'start'> => {
    const p = n.parent, say = (guess: ValueKind | null, more: object = {}) => ({ guess, ...more });
    if (p) {
      const all = kids(p), i = all.findIndex(c => c.from === n.from && c.to === n.to), next = all[i + 1];
      if (p.name === 'MemberExpression' && i === 0) {
        const prop = p.lastChild!.name === 'PropertyName' ? s(p.lastChild!) : '';
        if (/^([rgb]|alpha)$/.test(prop)) return say('colour');
        if (/^[xy]$/.test(prop)) return say('point');
        if (/^(to(Upper|Lower)Case|trim|split|charAt|padStart|slice|replace)$/.test(prop)) return say('text');
        if (/^(length|map|forEach|filter|reduce|at)$/.test(prop) || next?.name === '[') return say('list');
        if (/^(image|colorSpace|needsUpdate|wrapS|wrapT|repeat|offset)$/.test(prop)) return say('picture');
      }
      if (p.name === 'VariableDeclaration') { const pat = all.slice(0, i).findLast(c => c.name === 'ObjectPattern' || c.name === 'ArrayPattern'); if (pat && all[i - 2] && pat.from === all[i - 2]!.from) { if (pat.name === 'ArrayPattern') return say('list'); const names = kids(pat).filter(c => c.name === 'PatternProperty').map(c => s(c.firstChild!)); if (names.some(x => /^[rgb]$/.test(x))) return say('colour'); if (names.some(x => /^[xy]$/.test(x))) return say('point'); } }
      if (p.name === 'UnaryExpression' && s(p)[0] === '!') return say('switch');
      if (p.name === 'ConditionalExpression' && i === 0) return say('switch');
      if (p.name === 'ParenthesizedExpression' && /^(IfStatement|WhileStatement)$/.test(p.parent?.name ?? '')) return say('switch');
      if (p.name === 'ForOfSpec') return say('list');
      if (p.name === 'BinaryExpression') {
        const op = all[1] ? s(all[1]) : '', other = all[i === 0 ? 2 : 0], word = text(other);
        if (/^[!=]==?$/.test(op)) { if (word !== null) return say('choice', { choices: [word] }); if (other?.name === 'BooleanLiteral') return say('switch'); }
        if ((op === '??' || op === '||') && other) { if (other.name === 'Number') return say('number', { start: Number(s(other)) }); if (word !== null) return say('text'); if (other.name === 'BooleanLiteral') return say('switch'); }
        else if (op === '&&' || op === '||') return say('switch');
      }
      if (p.name === 'AssignmentExpression' && i > 0) { const to = s(all[0]!); if (/\.(\w*[mM]ap|background|environment)$/.test(to) || /(texture|picture|image|map)\w*\.value$/i.test(to)) return say('picture'); if (/\.(fillStyle|strokeStyle|shadowColor|color|emissive)$/.test(to)) return say('colour'); if (/\.visible$/.test(to)) return say('switch'); }
      if (p.name === 'ArgList') { const f = p.prevSibling ? s(p.prevSibling) : ''; if (/\.(fillText|strokeText|measureText)$/.test(f) && i === 1) return say('text'); if (/\.drawImage$/.test(f) && i === 1) return say('picture'); if (/\b(color|emissive|background)\.(set|copy)$/i.test(f) && i === 1) return say('colour'); }
      if (p.name === 'SwitchStatement' || (p.name === 'ParenthesizedExpression' && p.parent?.name === 'SwitchStatement')) { const words = [...s(p.parent!.name === 'SwitchStatement' ? p.parent! : p).matchAll(/\bcase\s+(['"`])(.*?)\1/g)].map(m => m[2]!); return words.length ? say('choice', { choices: words }) : say(null); }
    }
    return say(BY_NAME.find(([re]) => re.test(name))?.[1] ?? null);
  };
  /** What is given to `out` tells the kind of the output. */
  const given = (n: SyntaxNode | undefined): ValueKind | null => {
    if (!n) return null;
    if (n.name === 'Number') return 'number';
    if (n.name === 'String' || n.name === 'TemplateString') return 'text';
    if (n.name === 'BooleanLiteral' || (n.name === 'UnaryExpression' && s(n)[0] === '!') || (n.name === 'BinaryExpression' && /^([!=]==?|[<>]=?|&&)$/.test(s(kids(n)[1]!)))) return 'switch';
    if (n.name === 'ArrayExpression') return 'list';
    if (n.name === 'ObjectExpression') { const names = kids(n).filter(c => c.name === 'Property').map(c => s(c.firstChild!)); return names.includes('r') ? 'colour' : names.includes('x') ? 'point' : null; }
    return null;
  };

  /** `{ Size, 'Two Words': two }` taken out of the inputs. */
  const taken = (pat: SyntaxNode) => {
    for (const p of kids(pat)) {
      if (p.name === '...' || p.name === 'Spread') any = true;
      if (p.name !== 'PatternProperty') continue;
      const c = p.firstChild!, short = c.name === 'VariableDefinition', name = short || c.name === 'PropertyName' ? s(c) : text(c), to = p.lastChild!;
      if (name === null) { any = true; continue; }
      const inner = to.name === 'ObjectPattern' ? kids(to).filter(x => x.name === 'PatternProperty').map(x => s(x.firstChild!)) : [], after = kids(p).findIndex(x => x.name === 'Equals'), or = after > 0 ? kids(p)[after + 1] : undefined;
      uses.push({ side: 'input', name, from: c.from, to: c.to, at: [c.from, c.to], how: short ? 'short' : 'key', guess: inner.some(x => /^[rgb]$/.test(x)) ? 'colour' : inner.some(x => /^[xy]$/.test(x)) ? 'point' : given(or) ?? BY_NAME.find(([re]) => re.test(name))?.[1] ?? null, ...(or?.name === 'Number' && { start: Number(s(or)) }) });
    }
  };
  top.cursor().iterate(c => {
    if (c.name === 'MemberExpression') {
      const n = c.node, all = kids(n);
      if (!is(all[0], 'inputs')) return;
      const last = n.lastChild!;
      if (last.name === 'PropertyName') { const name = s(last); uses.push({ side: 'input', name, from: all[1]!.from, to: last.to, at: [last.from, last.to], how: 'dot', ...guess(n, name) }); return; }
      const key = all.find(x => x.name === 'String' || x.name === 'TemplateString'), name = all.length === (all[1]?.name === '?.' ? 5 : 4) ? text(key) : null;
      if (name === null) any = true; else uses.push({ side: 'input', name, from: key!.from, to: key!.to, at: [key!.from, key!.to], how: 'text', ...guess(n, name) });
    } else if (c.name === 'CallExpression') {
      const all = kids(c.node), side = is(all[0], 'out') ? 'output' as const : is(all[0], 'emit') ? 'event' as const : null, args = all.at(-1);
      if (!side || args?.name !== 'ArgList') return;
      const a = kids(args).filter(x => !['(', ')', ','].includes(x.name)), name = text(a[0]);
      if (name === null) any ||= side !== 'event'; else uses.push({ side, name, from: a[0]!.from, to: a[0]!.to, at: [a[0]!.from, a[0]!.to], how: 'text', guess: side === 'output' ? given(a[1]) ?? BY_NAME.find(([re, k]) => k !== 'picture' && re.test(name))?.[1] ?? null : null });
    } else if (c.name === 'ObjectPattern') {
      const n = c.node, p = n.parent, all = p ? kids(p) : [], i = all.findIndex(x => x.from === n.from);
      if (p?.name === 'PatternProperty' && p.firstChild!.name === 'PropertyName' && s(p.firstChild!) === 'inputs') taken(n);
      else if (p?.name === 'VariableDeclaration' && all[i + 1]?.name === 'Equals' && is(all[i + 2], 'inputs')) taken(n);
    }
  });
  return { fault: faultOf(code, top), uses, any };
}

/** Names in the code that have no pin, each once, with the best guess of its kind and the pin it is nearly the name of. */
export interface Missing { side: Side; name: string; kind: ValueKind; near: string | null; line: number; choices?: string[]; start?: number }
export function missing(code: string, r: Read, has: Record<Side, string[]>): Missing[] {
  const out = new Map<string, Missing>();
  for (const u of r.uses) {
    // An event may also be fired by `out`? No: the host says so. Each side has its own names.
    if (!u.name.trim() || has[u.side].includes(u.name)) continue;
    const key = `${u.side} ${u.name}`, was = out.get(key), flat = (x: string) => x.toLowerCase().replace(/[\s_-]/g, '');
    if (!was) out.set(key, { side: u.side, name: u.name, kind: u.guess ?? 'number', near: has[u.side].find(n => flat(n) === flat(u.name)) ?? has[u.side].find(n => n.length > 3 && oneOff(n.toLowerCase(), u.name.toLowerCase())) ?? null, line: lineOf(code, u.from), ...(u.choices && { choices: [...u.choices] }), ...(u.start !== undefined && { start: u.start }) });
    else {
      if (u.guess && u.guess !== 'number' && was.kind === 'number') was.kind = u.guess;
      for (const c of u.choices ?? []) if (!(was.choices ??= []).includes(c)) was.choices.push(c);
      was.start ??= u.start;
    }
  }
  return [...out.values()];
}
/** One letter more, less or other, or two that changed places. */
function oneOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x.length > 1 && x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

/** The same name everywhere in the code, as one change. The rest of the text is not touched. */
export function renameUses(code: string, side: Side, from: string, to: string, uses = read(code).uses): string {
  const key = plain(to) ? to : quoted(to);
  let out = '', at = 0;
  for (const u of uses.filter(u => u.side === side && u.name === from).sort((a, b) => a.from - b.from)) {
    const was = code.slice(u.from, u.to), q = was[0] === '"' || was[0] === '`' ? was[0] : "'";
    const now = u.how === 'dot' ? (plain(to) ? was.slice(0, was.indexOf('.') + 1) + to : `${was.startsWith('?.') ? '?.' : ''}[${quoted(to)}]`) : u.how === 'text' ? quoted(to, q) : u.how === 'short' ? `${key}: ${from}` : key;
    out += code.slice(at, u.from) + now; at = u.to;
  }
  return out + code.slice(at);
}
