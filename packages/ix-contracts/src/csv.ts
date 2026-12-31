// A sheet of a *TableFile*: read here from the bytes of a CSV file, once for the app, the checks and the assistant. It takes what Excel and LibreOffice write, on a French and on an English PC. No date is read: nobody can know which number is the month.
import type { Colour } from './values.ts';

export interface CsvTable {
  /** The first line, each name once. */ names: string[];
  /** As they are written, and each as long as `names`. */ rows: string[][];
  /** The row of each as Excel counts it: the names are row 1. */ at: number[];
  /** `3,5` is three and a half. */ comma: boolean;
  /** What is not as somebody expects it, in sentences. */ says: string[];
}
export const CSV_BYTES = 2_000_000, CSV_ROWS = 10_000, CSV_COLUMNS = 200;
export type CellKind = 'text' | 'number' | 'switch' | 'colour';

// ── no CSV at all ───────────────────────────────────────────────────
const SAVE = 'In Excel: File, Save As, choose "CSV UTF-8", then bring that file.';
/** The endings of programs that keep a sheet in another way. A person brings these first, so they get an answer and not "cannot be used". */
export const OFFICE = ['xlsx', 'xlsm', 'xlsb', 'xls', 'ods', 'numbers'];
/** Why this file is no table, by its name and, when they are there, its first letters. Null: it may be one. */
export function notCsv(file: string, b?: Uint8Array): string | null {
  const name = file.split(/[\\/]/).at(-1)!, end = /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? '';
  if (end === 'ods') return `"${name}" is a file of LibreOffice. There: File, Save As, choose "Text CSV", then bring that file.`;
  if (end === 'numbers') return `"${name}" is a file of Numbers. There: File, Export To, CSV, then bring that file.`;
  // A zip, and the box of the old Excel: also one whose name was changed to .csv.
  const box = b && (b[0] === 0x50 && b[1] === 0x4b && b[2]! < 9 || b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0);
  return box || OFFICE.includes(end) ? `"${name}" is an Excel file. ${SAVE}` : null;
}

// ── letters ─────────────────────────────────────────────────────────
function lettersOf(b: Uint8Array): string | null {
  const two = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : null;
  if (two) return new TextDecoder(two).decode(b);
  if (b.subarray(0, 4096).includes(0)) return null;
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}

// ── rows ────────────────────────────────────────────────────────────
/** `most`: no more rows than this. A break inside of quotes belongs to the text. */
function cut(s: string, sep: string, most: number): { rows: string[][]; open: boolean } {
  const rows: string[][] = [], end = s.length; let row: string[] = [], i = 0;
  while (i < end && rows.length < most) {
    let k = i; while (s[k] === ' ') k++;
    let cell: string;
    if (s[k] === '"') {
      cell = '';
      for (i = k + 1; ;) { const q = s.indexOf('"', i); if (q < 0) return { rows: [...rows, [...row, cell + s.slice(i)]], open: true }; cell += s.slice(i, q); i = q + 1; if (s[i] !== '"') break; cell += '"'; i++; }
      // What stands behind the last quote still belongs to the cell.
      const from = i; while (i < end && s[i] !== sep && s[i] !== '\n' && s[i] !== '\r') i++; cell += s.slice(from, i).trimEnd();
    } else { const from = i; while (i < end) { const c = s[i]; if (c === sep || c === '\n' || c === '\r') break; i++; } cell = s.slice(from, i); }
    row.push(cell);
    if (i >= end) break;
    if (s[i] === sep) { i++; if (i >= end) row.push(''); continue; }
    if (s[i] === '\r' && s[i + 1] === '\n') i++;
    i++; rows.push(row); row = [];
  }
  if (row.length && rows.length < most) rows.push(row);
  return { rows, open: false };
}
const used = (row: readonly string[]): number => { let n = row.length; while (n && !row[n - 1]!.trim()) n--; return n; };
/** The sign that cuts most of the first lines into as many parts as the names have. None: one column. */
function between(s: string): string {
  const head = s.slice(0, 20_000); let best = '', most = 0;
  for (const sep of [';', '\t', ',']) {
    const rows = cut(head, sep, 21).rows.filter(used), wide = rows[0]?.length ?? 0; if (wide < 2) continue;
    const good = rows.filter(r => r.length === wide).length / rows.length + Math.min(wide, 50) / 1000; if (good > most) { most = good; best = sep; }
  }
  return best;
}

// ── one cell ────────────────────────────────────────────────────────
const SPACES = /[\s\u00a0\u2009\u202f]/, GAPS = /(?<=\d)[\s\u00a0\u2009\u202f'’](?=\d{3}(?!\d))/g;
const threes = (s: string, sign: string): string | null => { const l = s.split(sign); return l.length > 1 && /^\d{1,3}$/.test(l[0]!) && l.slice(1).every(x => /^\d{3}$/.test(x)) ? l.join('') : null; };
/** The number in a cell as a person or Excel writes it: `1 234,5`, `$1,234.50`, `12 %` (0.12). Null: there is none. */
export function numberIn(cell: string, comma: boolean): number | null {
  let s = cell.trim().replace(GAPS, '').replace(/[−–]/g, '-'); if (!s) return null;
  const share = s.endsWith('%'); if (share) s = s.slice(0, -1).trimEnd();
  s = s.replace(/^([+-]?)\s*[€$£¥]\s*/, '$1').replace(/\s*[€$£¥]$/, ''); if (SPACES.test(s)) return null;
  const m = /^([+-]?)([\d.,]*\d[.,]?)(e[+-]?\d+)?$/i.exec(s); if (!m) return null;
  let n: string | null = m[2]!; const c = n.lastIndexOf(','), p = n.lastIndexOf('.');
  if (c >= 0 && p >= 0) { const [thousand, point] = c > p ? ['.', ','] : [',', '.'], [whole, part, more] = n.split(point); n = more !== undefined ? null : threes(whole!, thousand); if (n !== null) n += `.${part}`; }
  else if (c >= 0) n = !comma && threes(n, ',') || (n.split(',').length > 2 ? threes(n, ',') : n.replace(',', '.'));
  else if (n.split('.').length > 2) n = threes(n, '.');
  const v = n === null ? NaN : Number(`${m[1]}${n}${m[3] ?? ''}`);
  // 12 % is 0.12 and not 0.12000000000000001.
  return Number.isFinite(v) ? share ? Number((v / 100).toPrecision(15)) : v : null;
}
const YES = new Set(['true', 'vrai', 'yes', 'oui', 'on', '1', 'x', '✓']), NO = new Set(['false', 'faux', 'no', 'non', 'off', '0', '']);
export const switchIn = (cell: string): boolean | null => { const s = cell.trim().toLowerCase(); return YES.has(s) ? true : NO.has(s) ? false : null; };
/** `#ff8800`, `#f80`, and without the sign when it has six. */
export function colourIn(cell: string): Colour | null {
  const h = /^(?:#([\da-f]{3})|#?([\da-f]{6}))$/i.exec(cell.trim()); if (!h) return null;
  const s = h[2] ?? [...h[1]!].map(c => c + c).join(''), n = (i: number): number => parseInt(s.slice(i, i + 2), 16) / 255; return { r: n(0), g: n(2), b: n(4) };
}
/** What Excel writes when a formula has no answer, in English and in French. It counts as an empty cell. */
export const noAnswer = (cell: string): boolean => /^#(?:N\/A|N\/D|REF!|VALUE!|VALEUR!|NAME\?|NOM\s?\?|NUM!|NOMBRE!|NULL!|NUL!|DIV\/0\s?!|SPILL!|CALC!)$/i.test(cell.trim());
/** What a column seems to hold. A number that begins with 0, such as a postcode, is a text: as a number it would lose the 0. */
export function kindIn(table: CsvTable, column: number): CellKind {
  const l = table.rows.map(r => r[column] ?? '').filter(c => c.trim() && !noAnswer(c)); if (!l.length) return 'text';
  if (l.every(c => numberIn(c, table.comma) !== null && !/^\s*0\d/.test(c))) return 'number';
  return l.every(c => /^\s*#/.test(c) && colourIn(c)) ? 'colour' : l.every(c => switchIn(c) !== null) ? 'switch' : 'text';
}

// ── the whole ───────────────────────────────────────────────────────
const big = (n: number): string => String(n).replace(/\B(?=(?:\d{3})+$)/g, ',');
/** The table in these bytes, or one sentence why there is none. */
export function readCsv(b: Uint8Array, file = 'This file'): CsvTable | { wrong: string } {
  const no = notCsv(file, b), name = file.split(/[\\/]/).at(-1)!; if (no) return { wrong: no };
  if (b.length > CSV_BYTES) return { wrong: `"${name}" has ${(b.length / 1e6).toFixed(1)} MB. A table may have 2 MB.` };
  let s = lettersOf(b); if (s === null) return { wrong: `"${name}" is no text, so it is no CSV file.` };
  s = s.replace(/^\ufeff/, '');
  const told = /^"?sep=(.)"?[;,\t]*(?:\r\n|\r|\n|$)/i.exec(s), sep = told ? told[1]! : between(s); if (told) s = s.slice(told[0].length);
  const { rows: all, open } = cut(s, sep, Infinity), says: string[] = [], first = all.findIndex(used); if (first < 0 || !/[^\s;,"]/.test(s)) return { wrong: `"${name}" is empty.` };
  if (open) says.push(`A cell has a " and no second one: all that follows is in this cell, from row ${all.length}. Save the file again.`);
  const head = all[first]!, body: string[][] = [], at: number[] = []; let wide = used(head), long = 0;
  for (let i = first + 1; i < all.length; i++) { const r = all[i]!, n = used(r); if (!n) continue; if (body.length === CSV_ROWS) { long++; continue; } if (n > wide) wide = n; body.push(r); at.push(i + 1); }
  if (long) says.push(`It has ${big(CSV_ROWS + long)} rows. The first ${big(CSV_ROWS)} are used.`);
  if (wide > CSV_COLUMNS) { says.push(`It has ${wide} columns. The first ${CSV_COLUMNS} are used.`); wide = CSV_COLUMNS; }
  const names: string[] = [], had = new Set<string>();
  for (let c = 0; c < wide; c++) { const n = (head[c] ?? '').replace(/[\s\u00a0]+/g, ' ').trim() || `Column ${c + 1}`; let one = n; for (let k = 2; had.has(one.toLowerCase()); k++) one = `${n} ${k}`; had.add(one.toLowerCase()); names.push(one); }
  const rows = body.map(r => { if (r.length === wide) return r; const x = r.slice(0, wide); while (x.length < wide) x.push(''); return x; });
  // With ; between the cells a comma is free for the numbers. With a comma it is not. Else the numbers themselves say it.
  const comma = sep === ';' || sep !== ',' && rows.some(r => r.some(c => /^\s*[+-]?\d+,(?:\d{1,2}|\d{4,})\s*%?$/.test(c)));
  return { names, rows, at, comma, says };
}
