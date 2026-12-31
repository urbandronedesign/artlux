// *TableFile*: the rows of a sheet that somebody wants, and of each one the columns that are outputs. The sheet comes with the image (`FrameIn.tables`), already read; nothing here touches a file.
import { colourIn, kindIn, noAnswer, notCsv, numberIn, readColumns, sameName, switchIn, TABLE_FILE } from '@artlux/ix-contracts';
import type { CellKind, CsvTable, NodeDef, TableColumn, Value } from '@artlux/ix-contracts';
import { made, own } from './convert.ts';
import { compare, keyOf, type Key } from './sort.ts';

const NONE: Record<CellKind, Value> = { text: '', number: 0, switch: false, colour: Object.freeze({ r: 0, g: 0, b: 0 }) };
interface Cells { /** One for each row of the sheet. */ all: Value[]; /** The first cell that is not what was asked for. */ odd?: string }
/** What was made of one sheet. It goes with the sheet: another version of the file is another object. */
interface Work { cells: Map<string, Cells>; rows: Map<string, readonly number[]>; lists: Map<string, Value[]> }
const works = new WeakMap<CsvTable, Work>(), /** Of rows and lists: somebody types into Is, and each letter would leave one behind. Several nodes with 32 columns must fit. */ MOST = 1000;
const workOf = (t: CsvTable): Work => { let w = works.get(t); if (!w) works.set(t, w = { cells: new Map(), rows: new Map(), lists: new Map() }); return w; };
const keep = <T>(m: Map<string, T>, k: string, make: () => T): T => { let v = m.get(k); if (v === undefined) { if (m.size >= MOST) m.clear(); m.set(k, v = make()); } return v; };

const columnOf = (t: CsvTable, name: string): number => { const i = t.names.indexOf(name); return i >= 0 ? i : t.names.findIndex(n => sameName(n) === sameName(name)); };
function cellsOf(t: CsvTable, column: number, kind: CellKind): Cells {
  return keep(workOf(t).cells, `${column}/${kind}`, () => {
    let odd: string | undefined;
    const all = t.rows.map((r, i): Value => {
      const c = r[column]!, none = !c.trim() || noAnswer(c); if (kind === 'text') return noAnswer(c) ? '' : c.trim();
      const v = none ? null : kind === 'number' ? numberIn(c, t.comma) : kind === 'switch' ? switchIn(c) : colourIn(c);
      if (v === null && !none) odd ??= `row ${t.at[i]}, ${t.names[column]}: "${c.trim().slice(0, 30)}" is no ${kind}`;
      return v ?? NONE[kind];
    });
    return { all, ...(odd !== undefined && { odd }) };
  });
}
/** The rows that are left, in their order, as numbers in `t.rows`. */
function rowsOf(t: CsvTable, where: number, is: string, by: number, down: boolean): readonly number[] {
  return keep(workOf(t).rows, `${where}/${by}/${down}/${is}`, () => {
    let l = t.rows.map((_, i) => i);
    if (where >= 0 && is) l = l.filter(i => sameName(t.rows[i]![where]!) === is);
    if (by >= 0) {
      const numbers = kindIn(t, by) === 'number', keys = t.rows.map((r): Key => { const c = r[by]!; return !c.trim() || noAnswer(c) ? { is: 2 } : keyOf(numbers ? numberIn(c, t.comma)! : c); });
      // An empty cell stands at the end, whatever the order.
      l.sort((a, b) => keys[a]!.is - keys[b]!.is || (down ? -1 : 1) * compare(keys[a]!, keys[b]!) || a - b);
    }
    return Object.freeze(l) as readonly number[];
  });
}
const names = (t: CsvTable): string => { const l = t.names.slice(0, 12); return l.join(', ') + (t.names.length > l.length ? ' and others' : ''); };

export const TABLE_CODE: Record<string, Pick<NodeDef, 'update' | 'live'>> = {
  [TABLE_FILE]: { live: true, update: (ctx, i) => {
    const { columns, more } = readColumns(ctx.set.Columns), one = ctx.set.Give === 'One row', file = [i['Other File'], ctx.set.File].find((f): f is string => typeof f === 'string' && f !== '') ?? '';
    const nothing = (problem?: string) => ({ out: { ...Object.fromEntries(columns.map(c => [c.pin, one ? NONE[c.kind] : made([], c.kind)])), Count: 0 }, ...(problem && { problem }) });
    // Not read yet: the next images have it.
    if (!file || !ctx.tables) return nothing();
    const t = own(ctx.tables, file.toLowerCase()), short = file.split('/').at(-1)!;
    if (!t) return nothing(notCsv(short) ?? (/\.(csv|tsv)$/i.test(file) ? `"${short}" is not in the project` : `"${short}" is no table: its name ends with .csv`));
    if ('wrong' in t) return nothing(t.wrong);
    const said: string[] = [], text = (k: string): string => (typeof ctx.set[k] === 'string' ? ctx.set[k].trim() : ''), may = new Set(readColumns(ctx.set['May Be Missing']).columns.map(c => sameName(c.column))), find = (name: string, pin: string): number => { const c = columnOf(t, name); if (c < 0 && (pin || !may.has(sameName(name)))) said.push(`${pin ? `${pin}: ` : ''}there is no column "${name}". There are: ${names(t)}`); return c; };
    const order = text('Sort By'), whole = order ? columnOf(t, order) : -1, down = whole < 0 && order.startsWith('-'), is = sameName(i.Is as string), where = text('Only Where');
    const at = columns.map((c): [TableColumn, number] => [c, find(c.column, '')]), from = where ? find(where, 'Only Where') : -1, by = !order ? -1 : whole >= 0 ? whole : find(down ? order.slice(1).trim() : order, 'Sort By');
    if (!columns.length) said.push(`write in Columns what you need. The table has: ${names(t)}`);
    if (is && !where) said.push('Is does nothing yet: write in Only Where in which column it is looked for');
    // A column that is not there finds nothing; it must not look as if all rows had the text.
    const rows = is && where && from < 0 ? [] : rowsOf(t, from, is, by, down), n = rows.length, k = Math.floor(i.Row as number), row = n ? rows[(k % n + n) % n]! : -1, out: Record<string, Value> = {};
    for (const [c, column] of at) {
      // One that may be missing is as if each row had an empty cell there: so its list stays as long as the others.
      if (column < 0) { out[c.pin] = one ? NONE[c.kind] : made(may.has(sameName(c.column)) ? rows.map(() => NONE[c.kind]) : [], c.kind); continue; }
      const cells = cellsOf(t, column, c.kind); if (cells.odd) said.push(cells.odd);
      out[c.pin] = one ? row < 0 ? NONE[c.kind] : cells.all[row]! : keep(workOf(t).lists, `${column}/${c.kind}/${from}/${by}/${down}/${is}`, () => made(rows.map(r => cells.all[r]!), c.kind));
    }
    out.Count = n;
    if (more) said.push(`Columns has too many lines: the first ${columns.length} are used`);
    said.push(...t.says);
    return { out, ...(said.length && { problem: said[0] }) };
  } },
};
