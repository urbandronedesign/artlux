// A *TableFile*: which columns of a sheet become outputs, and of what kind. The setting Columns has one column on each line: `Name`, `Year: number`. The sheet itself is read in csv.ts.
import { kindIn, type CellKind, type CsvTable } from './csv.ts';
import type { TableLook } from './content.ts';
import type { LibraryPins } from './library.ts';
import type { Pins, PinSpec } from './nodes.ts';
import type { Value } from './values.ts';

export const TABLE_FILE = 'artlux/table-file@1', MAX_TABLE_PINS = 32;
/** The sheets of the project, by file in SMALL letters, as `Films`. `wrong`: it is there and is no table, in one sentence. */
export type Tables = Readonly<Record<string, CsvTable | { wrong: string }>>;
export interface TableColumn { /** As the sheet calls it. */ column: string; kind: CellKind; /** The name of its output. */ pin: string }

const KINDS: readonly string[] = ['text', 'number', 'switch', 'colour'] satisfies CellKind[], ZERO: Record<CellKind, Value> = { text: '', number: 0, switch: false, colour: { r: 0, g: 0, b: 0 } };
/** One name for two that a person takes for the same: large and small letters, and an é in two signs. */
export const sameName = (s: string): string => s.normalize('NFC').replace(/[\s\u00a0]+/g, ' ').trim().toLowerCase();
/** What is written in Columns. `more`: lines that are too many. A name may have a `:` of its own: only one of the four kinds behind the last one counts as a kind. */
export function readColumns(text: unknown): { columns: TableColumn[]; more: number } {
  const columns: TableColumn[] = [], had = new Set(['row', 'is', 'count']); let more = 0;
  for (const line of typeof text === 'string' ? text.split(/\r\n|\r|\n/) : []) {
    const all = line.replace(/[\s\u00a0]+/g, ' ').trim(); if (!all) continue;
    if (columns.length === MAX_TABLE_PINS) { more++; continue; }
    const at = all.lastIndexOf(':'), said = at > 0 ? all.slice(at + 1).trim().toLowerCase().replace(/^color$/, 'colour') : '', is = KINDS.includes(said), column = is ? all.slice(0, at).trim() : all;
    // The outputs of a node and its inputs have different names, or a wire would not know which one is meant.
    let name = column in Object.prototype || column === 'prototype' ? `Column ${column}` : column; for (let k = 2; had.has(sameName(name)); k++) name = `${column} ${k}`;
    had.add(sameName(name)); columns.push({ column, kind: is ? said as CellKind : 'text', pin: name });
  }
  return { columns, more };
}
/** A column as it stands in Columns: a text needs no word, unless its name ends as if it had one. */
export const columnLine = (name: string, kind: CellKind): string => (kind === 'text' && !KINDS.includes(name.slice(name.lastIndexOf(':') + 1).trim().toLowerCase()) ? name : `${name}: ${kind}`);
/** All columns of a sheet, as one would write them. */
export const columnsIn = (t: CsvTable): string[] => t.names.map((n, i) => columnLine(n, kindIn(t, i)));
/** What stands about it in a list of files: its columns and its first rows. */
export const tableLook = (t: CsvTable, rows = 20): TableLook => ({ columns: columnsIn(t), rows: t.rows.slice(0, rows).map(r => r.map(c => (c.length > 60 ? `${c.slice(0, 59)}…` : c))), count: t.rows.length });
/** What a new node gets when its file is chosen. */
export const FIRST_COLUMNS = 4;

const pin = (name: string, kind: PinSpec['kind'], value: Value, about: string, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind, value, about, ...more });
const NODE: LibraryPins = {
  name: 'TableFile', category: 'List', about: 'A table of the project, saved as CSV by Excel or another program. Each column is an output: a list of all rows, or the values of one row.',
  tags: 'table, csv, spreadsheet, excel, sheet, data, database, read file, filereader, rows, columns, quiz questions, translations, names and texts, open data, statistics'.split(', '),
  in: [pin('Row', 'number', 0, 'With One row: which one of the rows that are left. 0 is the first. After the last it begins again.', { optional: true }), pin('Is', 'text', '', 'Only rows where the column of Only Where has this text. Empty: all rows.'), pin('Other File', 'content', null, 'In place of File, from outside. For a block whose table is chosen where the block is used.', { optional: true })],
  out: [pin('Count', 'number', 0, 'How many rows are left.')],
  set: [
    pin('File', 'content', null, 'The table: a CSV file of the project. In Excel: File, Save As, CSV UTF-8.'),
    pin('Columns', 'text', '', 'One column on each line, as the first row of the sheet calls it. For a number write Year: number. Also: switch, colour.', { lines: true }),
    pin('May Be Missing', 'text', '', 'Columns that a table need not have, one on each line. Then they are empty, and no error comes.', { lines: true, optional: true }),
    pin('Give', 'choice', 'All rows', 'All rows: each output is a list. One row: each output is one value, and Row says which.', { choices: ['All rows', 'One row'] }),
    pin('Only Where', 'text', '', 'The column in which Is is looked for.'),
    pin('Sort By', 'text', '', 'The column that orders the rows. With - before it the largest comes first: -Year.'),
  ],
};
export const TABLE_NODE: Record<string, LibraryPins> = { [TABLE_FILE]: NODE };
export const TABLE_PINS: Record<string, (set: Record<string, Value>) => Pins> = {
  [TABLE_FILE]: set => {
    const one = set.Give === 'One row', own = readColumns(set.Columns).columns.map(({ pin: name, kind, column }) => pin(name, kind, ZERO[kind], `The column ${column}${one ? ' of this row' : ', as a list'}.`, one ? {} : { also: ['list'] }));
    return { ...NODE, in: one ? NODE.in.map(p => (p.name === 'Row' ? (({ optional: _, ...q }) => q)(p) : p)) : NODE.in, out: [...own, ...NODE.out] };
  },
};
