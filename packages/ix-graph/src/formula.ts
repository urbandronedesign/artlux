// What a *Formula* gives. The text is read in ix-contracts (formula.ts); here only its tree is worked out, once for each copy.
// The same numbers as the single nodes: Sine takes turns, Modulo follows B, Round forgets the dust of a calculation. Only a division by 0 differs: it gives 0, for a formula remembers nothing.
import { FORMULA, readFormula } from '@artlux/ix-contracts';
import type { FormulaTree, NodeDef, Value } from '@artlux/ix-contracts';
import { cosSin, turn } from './circle.ts';
import { each } from './lists.ts';

type Row = Record<string, Value>;
/** The first thing that went wrong in this image. */
interface Said { text?: string }
const same = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
/** 0.3 / 0.1 is a little less than 3: floor must not make 2 of it. */
const whole = (v: number, f: (v: number) => number): number => { const r = Math.round(v); return same(v, r) ? r : f(v); };
const rest = (a: number, b: number): number => { const r = b === 0 ? 0 : a - Math.floor(a / b) * b; return b === 0 || Math.abs(r) >= Math.abs(b) || !Number.isFinite(r) ? 0 : r; };

function work(t: FormulaTree, row: Row, said: Said): number {
  const go = (x: FormulaTree) => work(x, row, said);
  switch (t.is) {
    case 'number': return t.value;
    case 'input': return row[t.name] as number;
    case 'minus': return -go(t.of);
    case 'not': return go(t.of) ? 0 : 1;
    case 'sign': {
      const a = go(t.a); if (t.sign === 'and') return a && go(t.b) ? 1 : 0; if (t.sign === 'or') return a || go(t.b) ? 1 : 0;
      const b = go(t.b);
      switch (t.sign) {
        case '+': return a + b; case '-': return a - b; case '*': return a * b; case '%': return rest(a, b);
        case '/': if (b) return a / b; said.text ??= `${t.b.is === 'input' ? `${t.b.name} is 0 here` : 'It divides by 0 here'}: a number divided by 0 gives 0`; return 0;
        case '^': { const r = a ** b; if (Number.isFinite(r)) return r; said.text ??= 'a power here has no answer: it gives 0'; return 0; }
        case '=': return same(a, b) ? 1 : 0; case '<>': return same(a, b) ? 0 : 1;
        case '<': return a < b && !same(a, b) ? 1 : 0; case '>': return a > b && !same(a, b) ? 1 : 0;
        case '<=': return a < b || same(a, b) ? 1 : 0; case '>=': return a > b || same(a, b) ? 1 : 0;
      }
    }
    case 'word': {
      if (t.word === 'if') return go(t.of[0]!) ? go(t.of[1]!) : go(t.of[2]!);   // only the way that is taken: if(B = 0, 0, A / B)
      const v = t.of.map(go), [x, y, z] = v as [number, number, number];
      switch (t.word) {
        case 'abs': return Math.abs(x); case 'floor': return whole(x, Math.floor); case 'ceil': return whole(x, Math.ceil); case 'round': return whole(x, u => Math.floor(u + 0.5));
        case 'sqrt': if (x >= 0) return Math.sqrt(x); said.text ??= 'the root of a number below 0 gives 0'; return 0;
        case 'sin': return cosSin(turn(x, 1) * 360)[1]; case 'cos': return cosSin(turn(x, 1) * 360)[0];
        case 'min': return Math.min(...v); case 'max': return Math.max(...v);
        case 'mix': return z < 0.5 ? x + (y - x) * z : y - (y - x) * (1 - z);
        case 'clamp': return Math.min(Math.max(y, z), Math.max(Math.min(y, z), x));
        case 'smooth': { if (y === z) return x < y ? 0 : 1; const u = Math.min(1, Math.max(0, (x - y) / (z - y))); return u * u * (3 - 2 * u); }
      }
    }
  }
}

export const FORMULA_CODE: Record<string, Pick<NodeDef, 'update'>> = {
  [FORMULA]: { update: (ctx, i) => {
    const { tree } = readFormula(ctx.set.Formula), said: Said = {};
    // A wrong one gives a 0 for each copy, so what is drawn behind it keeps their number.
    const Result = each({ A: i.A!, B: i.B!, C: i.C!, D: i.D! }, tree ? row => { const v = work(tree, row, said); if (Number.isFinite(v)) return v + 0; said.text ??= 'the number is too large: it gives 0'; return 0; } : () => 0);
    // That it cannot be read is said by the check (ix-project), once: it is known before anything plays.
    return { out: { Result }, ...(said.text && { problem: said.text }) };
  } },
};
