// The node *Formula*: one line of maths with A, B, C and D. Here it is read, once for the node, the check and the assistant, so that all three say the same sentence. What it gives is worked out in ix-graph (formula.ts).
// Never `eval`: a word is looked up in a list of ours and in nothing else, so there is no way out of a formula. No loops either: it always ends.
export const FORMULA = 'artlux/formula@1', MAX_FORMULA = 200;
const DEEP = 32, MOST = 8;
const INPUTS = ['A', 'B', 'C', 'D'] as const;
export type FormulaInput = (typeof INPUTS)[number];
/** What a function wants, by the names of its values; `…`: 2 to 8 of them. */
export const FORMULA_WORDS = { abs: 'x', floor: 'x', ceil: 'x', round: 'x', sqrt: 'x', sin: 'x', cos: 'x', min: 'x, y, …', max: 'x, y, …', mix: 'from, to, amount', clamp: 'x, low, high', smooth: 'x, low, high', if: 'test, yes, no' } as const;
export type FormulaWord = keyof typeof FORMULA_WORDS;
export type FormulaSign = '+' | '-' | '*' | '/' | '%' | '^' | '<' | '<=' | '>' | '>=' | '=' | '<>' | 'and' | 'or';
export type FormulaTree = { is: 'number'; value: number } | { is: 'input'; name: FormulaInput } | { is: 'minus' | 'not'; of: FormulaTree } | { is: 'sign'; sign: FormulaSign; a: FormulaTree; b: FormulaTree } | { is: 'word'; word: FormulaWord; of: FormulaTree[] };
export type FormulaRead = { tree: FormulaTree; wrong?: undefined } | { tree?: undefined; /** One sentence for whoever wrote it. */ wrong: string };

class Wrong extends Error {}
const no = (say: string): never => { throw new Wrong(say); };
interface Token { t: 'number' | 'name' | 'sign'; s: string }
const NAMES = 'The inputs are A, B, C and D.', TIMES = 'For times write';
/** What other programs write, and how it is written here. */
const ELSE: Record<string, string> = { '&&': 'Write and.', '&': 'Write and.', '||': 'Write or.', '|': 'Write or.', '!': 'Write not.', '!=': 'Write <>.', '**': 'Write ^.', '×': `${TIMES} *.`, '·': `${TIMES} *.`, '÷': 'Write /.', ':': 'Write /.', '−': 'Write -.', '[': 'Write brackets as ( ).', ']': 'Write brackets as ( ).', '{': 'Write brackets as ( ).', '}': 'Write brackets as ( ).', ';': 'Write a comma between values.' };
const OTHER: Record<string, string> = {
  ...Object.fromEntries(['time', 't', 'seconds', 'now'].map(w => [w, 'Wire a Stopwatch or an LFO into A.'])), ...Object.fromEntries(['random', 'rand', 'rnd'].map(w => [w, 'Wire a Random into A.'])),
  x: `${NAMES} ${TIMES} *.`, pow: 'For a power write A ^ 2.', mod: 'Write %.', fract: 'Write A % 1.', lerp: 'Write mix.', smoothstep: 'Write smooth.', int: 'Write floor.', trunc: 'Write floor.', avg: 'Write (A + B) / 2.', average: 'Write (A + B) / 2.', sum: 'Write A + B.', else: 'Write if(test, yes, no).', then: 'Write if(test, yes, no).',
};
const isInput = (s: string): s is FormulaInput => (INPUTS as readonly string[]).includes(s), isWord = (s: string): s is FormulaWord => Object.hasOwn(FORMULA_WORDS, s);

function tokens(text: string): Token[] {
  const out: Token[] = [], re = /\s+|(\d+(?:\.\d+)?|\.\d+)|([\p{L}_][\p{L}\p{N}_.]*)|(<=|>=|<>|!=|===?|\*\*|&&|\|\||[^])/gu;
  for (const m of text.matchAll(re)) {
    if (m[1] !== undefined) out.push({ t: 'number', s: m[1] });
    else if (m[2] !== undefined) out.push({ t: 'name', s: m[2] });
    else if (m[3] !== undefined) {
      const s = m[3][0] === '=' ? '=' : m[3];
      if (s === '?') { const p = /^([^?]+)\?([^?:]+):([^?:]+)$/.exec(text); no(p ? `Write if(${p.slice(1).map(x => x.trim()).join(', ')}).` : 'Write if(test, yes, no).'); }
      if (Object.hasOwn(ELSE, s)) no(ELSE[s]!);
      if (!/^(?:[-+*/%^(),<>=]|<=|>=|<>)$/.test(s)) no(`I do not know the sign ${s}`);
      out.push({ t: 'sign', s });
    }
  }
  return out;
}

function parse(text: string): FormulaTree {
  const l = tokens(text); let i = 0, deep = 0;
  // "Result = A + B", but not "A = B": that asks if they are the same.
  if (l[0]?.t === 'name' && l[1]?.s === '=' && !isInput(l[0].s.toUpperCase()) && !isWord(l[0].s.toLowerCase()) && !/^(pi|not)$/i.test(l[0].s)) no('Write only what comes after the =.');
  const sign = (...s: string[]): string | null => { const k = l[i]; if (!k || k.t === 'number') return null; const w = k.t === 'name' ? k.s.toLowerCase() : k.s; return s.includes(w) ? (i++, w) : null; };
  const inside = <T>(f: () => T): T => { if (++deep > DEEP) no(`Too many brackets in each other: ${DEEP} at most.`); const r = f(); deep--; return r; };
  const both = (next: () => FormulaTree, ...signs: FormulaSign[]) => (): FormulaTree => { let a = next(); for (let s = sign(...signs); s; s = sign(...signs)) a = { is: 'sign', sign: s as FormulaSign, a, b: next() }; return a; };
  const unknown = (s: string): never => {
    const w = s.toLowerCase(), plain = w.replace(/^math\./, '');
    if (plain !== w && isWord(plain)) return no(`Write ${plain} without "${s.slice(0, 5)}"`);
    const two = /^([abcd])x?([abcd])$/.exec(w); if (two) return no(`I do not know "${s}". ${TIMES} ${two[1]!.toUpperCase()} * ${two[2]!.toUpperCase()}.`);
    return no(`I do not know "${s}". ${Object.hasOwn(OTHER, w) ? OTHER[w] : NAMES}`);
  };
  function value(): FormulaTree {
    const k = l[i++]; if (!k) return no('Something is missing at the end.');
    if (k.t === 'number') return { is: 'number', value: Number(k.s) };
    if (k.t === 'name') {
      const w = k.s.toLowerCase(), up = k.s.toUpperCase();
      if (isInput(up)) return { is: 'input', name: up };
      if (w === 'pi') return { is: 'number', value: Math.PI };
      if (!isWord(w)) { if (w === 'and' || w === 'or') return no(`Something is missing before "${w}".`); return unknown(k.s); }
      const wants = FORMULA_WORDS[w], form = `${w}(${wants})`; if (!sign('(')) return no(`Write brackets behind ${w}: ${form}.`);
      const of: FormulaTree[] = inside(() => { const v: FormulaTree[] = []; if (sign(')')) return v; do v.push(all()); while (sign(',')); if (!sign(')')) end(')'); return v; });
      const n = wants.split(', ').length, many = wants.endsWith('…');
      if (many ? of.length < 2 || of.length > MOST : of.length !== n) return no(`${w} needs ${many ? `2 to ${MOST}` : n} value${n > 1 ? 's' : ''}: ${form}.`);
      return { is: 'word', word: w, of };
    }
    if (k.s === '(') { const v = inside(all); if (!sign(')')) end(')'); return v; }
    const before = l[i - 2]; if (k.s === ')' && before?.s === '(') return no('There is nothing in the brackets.');
    return no(`Something is missing ${before ? `between ${before.s} and ${k.s}` : `before ${k.s}`}.`);
  }
  function power(): FormulaTree { const a = value(); return sign('^') ? { is: 'sign', sign: '^', a, b: minus() } : a; }
  function minus(): FormulaTree { return sign('-') ? { is: 'minus', of: minus() } : sign('+') ? minus() : power(); }
  const times = both(minus, '*', '/', '%'), plus = both(times, '+', '-');
  function compare(): FormulaTree {
    const signs = ['<', '<=', '>', '>=', '=', '<>'], a = plus(), s = sign(...signs); if (!s) return a;
    const b = plus(); if (l[i] && signs.includes(l[i]!.s)) no('Two comparisons in a row: write A > 1 and A < 5.');
    return { is: 'sign', sign: s as FormulaSign, a, b };
  }
  function not(): FormulaTree { return sign('not') ? { is: 'not', of: not() } : compare(); }
  const all = both(both(not, 'and'), 'or');
  /** What stands here does not go on: say why. */
  function end(open = ''): never {
    const k = l[i], a = l[i - 1]; if (!k) return no(open ? 'A bracket is not closed.' : 'Something is missing at the end.');
    if (k.s === ')') return no('One bracket ) is too many.');
    if (k.s === ',') { const b = l[i + 1]; return no(a?.t === 'number' && b?.t === 'number' && !/\./.test(a.s + b.s) ? `Write ${a.s}.${b.s} with a point. A comma stands only inside a function.` : 'A comma stands only inside a function.'); }
    if (k.t === 'name' && !isInput(k.s.toUpperCase()) && !isWord(k.s.toLowerCase()) && !/^(pi|not)$/i.test(k.s)) return unknown(k.s);
    return no(`Something is missing between ${a!.s} and ${k.s}. ${TIMES} ${k.s === '(' ? '*' : `${a!.s === ')' ? '…)' : a!.s} * ${k.s}`}.`);
  }
  const tree = all(); if (i < l.length) end();
  return tree;
}

/** Each text is read once. A few hundred are kept: no piece has more, and somebody who types makes a new one with each letter. */
const seen = new Map<string, FormulaRead>();
export function readFormula(text: unknown): FormulaRead {
  const s = typeof text === 'string' ? text : ''; let r = seen.get(s); if (r) return r;
  if (!s.trim()) r = { wrong: 'Write a formula, such as A * 2 + B.' };
  else if (s.length > MAX_FORMULA) return { wrong: `This formula has ${s.length} letters, ${MAX_FORMULA} at most. Make two of it.` };
  else { try { r = { tree: parse(s) }; } catch (e) { if (!(e instanceof Wrong)) throw e; r = { wrong: e.message }; } }
  if (seen.size > 500) seen.clear();
  seen.set(s, r); return r;
}
