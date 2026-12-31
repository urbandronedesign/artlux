// Tables as Excel and LibreOffice write them, on a French and on an English PC. The bytes are written here by hand; the last test has files of a real Excel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { colourIn, CSV_BYTES, CSV_ROWS, kindIn, noAnswer, notCsv, numberIn, readCsv, switchIn, type CsvTable } from '../src/index.ts';

const utf8 = (s: string, mark = false) => new TextEncoder().encode((mark ? '\ufeff' : '') + s);
/** Windows-1252, as the plain "CSV" of Excel. */
const old = (s: string) => Uint8Array.from([...s].map(c => ({ 'œ': 0x9c, '€': 0x80, '’': 0x92 })[c] ?? c.charCodeAt(0)));
/** "Unicode text": UTF-16 with its mark. */
const wide = (s: string, big = false) => { const b = new Uint8Array(2 + 2 * s.length), v = new DataView(b.buffer); v.setUint16(0, 0xfeff, !big); for (let i = 0; i < s.length; i++) v.setUint16(2 + 2 * i, s.charCodeAt(i), !big); return b; };
const read = (b: Uint8Array | string, file?: string): CsvTable => { const r = readCsv(typeof b === 'string' ? utf8(b) : b, file); assert.ok(!('wrong' in r), 'wrong' in r ? r.wrong : ''); return r; };
const wrong = (b: Uint8Array | string, file?: string): string => { const r = readCsv(typeof b === 'string' ? utf8(b) : b, file); assert.ok('wrong' in r); return r.wrong; };
const numbers = (t: CsvTable, c: number) => t.rows.map(r => numberIn(r[c]!, t.comma));

const FRENCH = 'Ville;Été moyen;Habitants;Ouvert\r\nNantes;19,5;320 732;VRAI\r\n"Le ""Croisic""";18;4 000,5;FAUX\r\nSœur-Île;17,25;12 €;VRAI\r\n;;;\r\n;;;\r\n', TABS = FRENCH.replaceAll(';', '\t');
const ENGLISH = 'Town,Mean summer,People,Open\r\nNantes,19.5,"320,732",TRUE\r\n"Le ""Croisic""",18,"4,000.5",FALSE\r\nBath,17.25,$12,TRUE\r\n,,,\r\n,,,\r\n';
test('the same small table, saved in each way on both PCs', () => {
  for (const [how, b] of Object.entries({ 'CSV UTF-8': utf8(FRENCH, true), 'UTF-8 without a mark': utf8(FRENCH), CSV: old(FRENCH), 'Unicode text': wide(TABS), 'the other way round': wide(TABS, true), 'line ends of a Mac': utf8(FRENCH.replaceAll('\r\n', '\r')), Linux: utf8(FRENCH.replaceAll('\r\n', '\n')) })) {
    const t = read(b); assert.deepEqual(t.names, ['Ville', 'Été moyen', 'Habitants', 'Ouvert'], how); assert.deepEqual(t.rows.map(r => r[0]), ['Nantes', 'Le "Croisic"', 'Sœur-Île'], how); assert.deepEqual(t.at, [2, 3, 4]); assert.deepEqual(t.says, []);
    assert.deepEqual(numbers(t, 1), [19.5, 18, 17.25], how); assert.deepEqual(numbers(t, 2), [320732, 4000.5, 12], how); assert.deepEqual(t.rows.map(r => switchIn(r[3]!)), [true, false, true]); assert.deepEqual([0, 1, 2, 3].map(c => kindIn(t, c)), ['text', 'number', 'number', 'switch'], how);
  }
  for (const b of [utf8(ENGLISH, true), utf8(ENGLISH), old(ENGLISH), wide('Town\tMean summer\tPeople\tOpen\r\nNantes\t19.5\t"320,732"\tTRUE\r\nLe\t18\t"4,000.5"\tFALSE\r\nBath\t17.25\t$12\tTRUE\r\n')]) {
    const t = read(b); assert.equal(t.comma, false); assert.deepEqual(numbers(t, 1), [19.5, 18, 17.25]); assert.deepEqual(numbers(t, 2), [320732, 4000.5, 12]); assert.deepEqual([0, 1, 2, 3].map(c => kindIn(t, c)), ['text', 'number', 'number', 'switch']);
  }
});
test('what stands between the cells', () => {
  assert.deepEqual(read('sep=;\r\nA;B\r\n1;2\r\n').names, ['A', 'B']); assert.deepEqual(read('sep=|\nA|B\n1|2').rows, [['1', '2']]); assert.deepEqual(read('sep=;\nA;B\n1;2').at, [2], 'this line is no row for Excel');
  // A comma in the texts and in the numbers, and still ; is right.
  assert.deepEqual(read('Name;Rate\nHer, him;3,5\nAll, now;4,5\nLast;5,5').rows[0], ['Her, him', '3,5']); assert.deepEqual(read('Name,Say\nA,"one; two; three"\nB,"four; five; six"').names, ['Name', 'Say']);
  // One column: nothing is cut.
  assert.deepEqual(read('Say\nHello, you\nGood night; sleep').rows, [['Hello, you'], ['Good night; sleep']]); assert.equal(read('Rate\n3,5\n1,234').comma, true); assert.equal(read('Rate\n1,234\n5').comma, false);
});
test('quotes, breaks inside of a cell, and rows that are not alike', () => {
  assert.deepEqual(read('A;B\r\n"one\ntwo; ""three""";x\r\ny;z').rows, [['one\ntwo; "three"', 'x'], ['y', 'z']]); assert.deepEqual(read('A;B\n 5" pipe;x').rows, [[' 5" pipe', 'x']]); assert.deepEqual(read('A;B\n "in";x').rows, [['in', 'x']]);
  const t = read('A;B\n1\n1;2;3\n\n;;\n4;5;\n'); assert.deepEqual([t.names, t.rows, t.at], [['A', 'B', 'Column 3'], [['1', '', ''], ['1', '2', '3'], ['4', '5', '']], [2, 3, 6]]);
  assert.match(read('A;B\n1;"open\n2;3').says[0]!, /no second one.*from row 2/); assert.deepEqual(read('Name;name;;Name 2\n1;2;3;4').names, ['Name', 'name 2', 'Column 3', 'Name 2 2']); assert.deepEqual(read(' First\u00a0name ;"Two\nlines"\n1;2').names, ['First name', 'Two lines']);
  assert.deepEqual(read('A;B').rows, [], 'only a head');
});
test('no table: one sentence that says what to do', () => {
  const zip = Uint8Array.from([0x50, 0x4b, 3, 4, 0, 0]), box = Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1]), say = '"visitors.xlsx" is an Excel file. In Excel: File, Save As, choose "CSV UTF-8", then bring that file.';
  assert.equal(notCsv('C:\\my\\visitors.xlsx'), say); for (const end of ['XLSX', 'xls', 'xlsm', 'xlsb']) assert.match(notCsv(`a.${end}`)!, /is an Excel file/); assert.match(notCsv('a.ods')!, /LibreOffice.*Text CSV/); assert.match(notCsv('a.numbers')!, /Export To, CSV/);
  assert.match(wrong(zip, 'renamed.csv'), /^"renamed\.csv" is an Excel file/); assert.match(wrong(box, 'renamed.csv'), /is an Excel file/); assert.equal(notCsv('a.csv', utf8('PKW;Baujahr\n')), null, 'a word that begins so'); assert.equal(notCsv('a.csv'), null);
  assert.match(wrong('', 'a.csv'), /is empty/); assert.match(wrong(' \r\n;;\r\n', 'a.csv'), /is empty/); assert.match(wrong(Uint8Array.from([1, 0, 0, 7]), 'a.csv'), /is no text/); assert.match(wrong(new Uint8Array(CSV_BYTES + 1).fill(65), 'a.csv'), /2\.0 MB\. A table may have 2 MB/);
});
test('numbers as people write them', () => {
  for (const [s, comma, v] of [['3,5', true, 3.5], ['3.5', true, 3.5], ['3,5', false, 3.5], ['1,234', false, 1234], ['1,234', true, 1.234], ['1 234,5', true, 1234.5], ['1\u00a0234,5', true, 1234.5], ['12\u202f345\u202f678', true, 12345678], ['1.234,5', true, 1234.5], ['1,234,567.25', false, 1234567.25], ["1'234", false, 1234], ['12 %', true, 0.12], ['12,5%', true, 0.125], ['3,50 €', true, 3.5], ['$3.50', false, 3.5], ['-$3', false, -3], ['−4', true, -4], ['1,23E+09', true, 1.23e9], ['+7', true, 7], ['.5', false, 0.5], ['5.', false, 5], ['0', true, 0],
    ['', true, null], [' ', true, null], ['about 1900', true, null], ['31/12/2026', true, null], ['2026-12-31', true, null], ['12:30', true, null], ['06 12 34 56 78', true, null], ['1.2.3', true, null], ['1,2,3', true, null], ['12 m', true, null], ['-', true, null], ['e5', true, null], ['Infinity', true, null]] as const) assert.equal(numberIn(s, comma), v, `${s} ${comma}`);
  for (const s of ['VRAI', 'true', 'Oui', 'yes', '1', 'x']) assert.equal(switchIn(s), true, s); for (const s of ['FAUX', 'False', 'non', 'NO', '0', '']) assert.equal(switchIn(s), false, s); assert.equal(switchIn('maybe'), null);
  assert.deepEqual(colourIn('#ff0000'), { r: 1, g: 0, b: 0 }); assert.deepEqual(colourIn('#0f0'), { r: 0, g: 1, b: 0 }); assert.deepEqual(colourIn('0000ff'), { r: 0, g: 0, b: 1 }); assert.equal(colourIn('red'), null);
  for (const s of ['#N/A', '#DIV/0!', '#VALEUR!', '#NOM?', '#REF!']) assert.ok(noAnswer(s), s); assert.ok(!noAnswer('#fff')); assert.ok(!noAnswer('N/A'));
});
test('what a column holds: a postcode stays a text, and one word makes all of it a text', () => {
  const t = read('Post;Year;About;Tone;Yes;Empty;Share\n04100;1900;1900;#f80;oui;;12 %\n44000;#N/A;about 1900;#001122;;;5 %\n75001;;1850;;non;;'); assert.deepEqual(t.names.map((_, i) => kindIn(t, i)), ['text', 'number', 'text', 'colour', 'switch', 'text', 'number']);
});
test('a long one: what is too much is said, and it is quick', () => {
  const rows = Array.from({ length: 10_001 }, (_, i) => `Town ${i};${i},5;"a ""b"" ${i}";VRAI;#ff8800;Some words that are longer than others`), b = utf8(`A;B;C;D;E;F\r\n${rows.join('\r\n')}`, true); let best = Infinity, t!: CsvTable;
  for (let k = 0; k < 5; k++) { const from = performance.now(); t = read(b); best = Math.min(best, performance.now() - from); } assert.equal(t.rows.length, CSV_ROWS); assert.deepEqual(t.says, ['It has 10,001 rows. The first 10,000 are used.']); /* 30 ms on a quiet PC. This only finds a reader that got slow with the square of the rows. */ assert.ok(best < 500, `${best} ms`);
  const many = read(`${Array.from({ length: 300 }, (_, i) => `C${i}`).join(';')}\n1;2`); assert.equal(many.names.length, 200); assert.match(many.says[0]!, /300 columns/); assert.equal(many.rows[0]!.length, 200);
});

/** Written by Excel 16 on a French PC, not by us: made-up words, in the three ways that keep all letters. */
const EXCEL: Record<string, string> = {
  'CSV UTF-8': '77u/UXVlc3Rpb247UsOpcG9uc2UgQTtQcml4O1BhcnQ7VnJhaTtDb3VsZXVyO0RhdGU7R3JhbmQNCiJPw7kgdml0IGxlIGLDqWLDqSA7IGljaSA/IjtjxZN1ciwg4oKsOzMsNTsyNSU7VlJBSTsjZmY4ODAwOzE1LzAzLzIwMjM7MSAyMzQgNTY3LDg5DQoiSWwgZGl0ICIib3VpIiIiOyJkZXV4CmxpZ25lcyI7LTAsMTI1OzEwMCU7RkFVWDtyZWQ7MTYvMDMvMjAyMzsxMiwwMA0KOzs7Ozs7Ow0KQWZ0ZXIgYW4gZW1wdHkgcm93OzsjRElWLzAhOzs7OzsNCg==',
  'CSV': 'UXVlc3Rpb247Uulwb25zZSBBO1ByaXg7UGFydDtWcmFpO0NvdWxldXI7RGF0ZTtHcmFuZA0KIk/5IHZpdCBsZSBi6WLpIDsgaWNpID8iO2OcdXIsIIA7Myw1OzI1JTtWUkFJOyNmZjg4MDA7MTUvMDMvMjAyMzsxIDIzNCA1NjcsODkNCiJJbCBkaXQgIiJvdWkiIiI7ImRldXgKbGlnbmVzIjstMCwxMjU7MTAwJTtGQVVYO3JlZDsxNi8wMy8yMDIzOzEyLDAwDQo7Ozs7Ozs7DQpBZnRlciBhbiBlbXB0eSByb3c7OyNESVYvMCE7Ozs7Ow0K',
  'Unicode text': '//5RAHUAZQBzAHQAaQBvAG4ACQBSAOkAcABvAG4AcwBlACAAQQAJAFAAcgBpAHgACQBQAGEAcgB0AAkAVgByAGEAaQAJAEMAbwB1AGwAZQB1AHIACQBEAGEAdABlAAkARwByAGEAbgBkAA0ACgAiAE8A+QAgAHYAaQB0ACAAbABlACAAYgDpAGIA6QAgADsAIABpAGMAaQAgAD8AIgAJAGMAUwF1AHIALAAgAKwgCQAzACwANQAJADIANQAlAAkAVgBSAEEASQAJACMAZgBmADgAOAAwADAACQAxADUALwAwADMALwAyADAAMgAzAAkAMQAgADIAMwA0ACAANQA2ADcALAA4ADkADQAKACIASQBsACAAZABpAHQAIAAiACIAbwB1AGkAIgAiACIACQAiAGQAZQB1AHgACgBsAGkAZwBuAGUAcwAiAAkALQAwACwAMQAyADUACQAxADAAMAAlAAkARgBBAFUAWAAJAHIAZQBkAAkAMQA2AC8AMAAzAC8AMgAwADIAMwAJADEAMgAsADAAMAANAAoACQAJAAkACQAJAAkACQANAAoAQQBmAHQAZQByACAAYQBuACAAZQBtAHAAdAB5ACAAcgBvAHcACQAJACMARABJAFYALwAwACEACQAJAAkACQAJAA0ACgA=',
};
test('what a real Excel on a French PC has saved', () => {
  for (const [way, b] of Object.entries(EXCEL)) {
    const t = readCsv(new Uint8Array(Buffer.from(b, 'base64')), 'a.csv'); assert.ok(!('wrong' in t), way);
    assert.deepEqual(t.names, ['Question', 'Réponse A', 'Prix', 'Part', 'Vrai', 'Couleur', 'Date', 'Grand'], way); assert.deepEqual(t.at, [2, 3, 5], way);
    assert.deepEqual(t.rows[0]!.slice(0, 2), ['Où vit le bébé ; ici ?', 'cœur, €'], way); assert.deepEqual(t.rows[1]!.slice(0, 2), ['Il dit "oui"', 'deux\nlignes'], way);
    assert.deepEqual(t.names.map((_, i) => kindIn(t, i)), ['text', 'text', 'number', 'number', 'switch', 'text', 'text', 'number'], way);
    assert.deepEqual([2, 3, 7].map(i => numberIn(t.rows[0]![i]!, t.comma)), [3.5, 0.25, 1234567.89], way); assert.equal(numberIn(t.rows[1]![2]!, t.comma), -0.125, way);
  }
});
