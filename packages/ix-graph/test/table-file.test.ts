// TableFile: from the bytes of a sheet to the outputs, in the way they go in the app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readCsv, readColumns, PINS_BY_SETTINGS, TABLE_FILE, type CsvTable, type Tables, type Value } from '@artlux/ix-contracts';
import { evaluateFrame, registry, startFrame } from '../src/index.ts';
import { n, project, visit } from './help.ts';

const sheet = (s: string): CsvTable | { wrong: string } => readCsv(new TextEncoder().encode(s), 'towns.csv');
const TOWNS = sheet('Town;Year;People;Open;Paint\nParis;-52;2,1;oui;#ff0000\nOslo;1048;0,7;non;#00ff00\nRoma;-753;2,8;oui;#0000ff\nBath;60;0,1;oui;\nRiga;1201;0,6;non;#ffffff\n');
const ALL = 'Town\nYear: number\nOpen: switch\nPaint: colour';
const run = (set: Record<string, Value>, given: Record<string, Value> = {}, tables: Tables | undefined = { 'assets/towns.csv': TOWNS }) => {
  const r = evaluateFrame(project({ t: n('table-file', { set: { File: 'assets/Towns.csv', ...set }, in: Object.fromEntries(Object.entries(given).map(([k, value]) => [k, { value }])) }) }), registry, visit(), startFrame(), { t: 16, orders: [], pucks: [], touches: [], ...(tables && { tables }) });
  return { ...r.values['0/t'] as Record<string, any>, says: r.problems.map(p => p.text) } as Record<string, any>;
};

test('TableFile: all rows are lists, in the kinds that Columns says', () => {
  const r = run({ Columns: ALL }); assert.deepEqual(r.says, []); assert.equal(r.Count, 5);
  assert.deepEqual(r.Town, ['Paris', 'Oslo', 'Roma', 'Bath', 'Riga']); assert.deepEqual(r.Year, [-52, 1048, -753, 60, 1201]); assert.deepEqual(r.Open, [true, false, true, true, false]); assert.deepEqual(r.Paint[3], { r: 0, g: 0, b: 0 });
});
test('TableFile: one row by its number, which goes round, and by a name', () => {
  const one = { Columns: ALL, Give: 'One row' };
  for (const [Row, town] of [[0, 'Paris'], [4, 'Riga'], [5, 'Paris'], [-1, 'Riga'], [1.9, 'Oslo']] as const) assert.equal(run(one, { Row }).Town, town);
  const r = run({ ...one, 'Only Where': 'town' }, { Is: ' ROMA ' }); assert.deepEqual([r.Town, r.Year, r.Count, r.says], ['Roma', -753, 1, []]);
  const none = run({ ...one, 'Only Where': 'Town' }, { Is: 'Lima' }); assert.deepEqual([none.Town, none.Year, none.Open, none.Paint, none.Count, none.says], ['', 0, false, { r: 0, g: 0, b: 0 }, 0, []]);
  assert.equal(run({ ...one, 'Only Where': 'Town' }).Count, 5, 'an empty Is lets all through'); assert.deepEqual(run({ Columns: 'Town', 'Only Where': 'Open' }, { Is: 'non' }).Town, ['Oslo', 'Riga']);
});
test('TableFile: sorted by numbers and by words, an empty cell at the end', () => {
  const by = (s: string, Columns = 'Town') => run({ Columns, 'Sort By': s }).Town; assert.deepEqual(by('Year'), ['Roma', 'Paris', 'Bath', 'Oslo', 'Riga']); assert.deepEqual(by('-Year'), ['Riga', 'Oslo', 'Bath', 'Paris', 'Roma']);
  assert.deepEqual(by('Town'), ['Bath', 'Oslo', 'Paris', 'Riga', 'Roma']); assert.equal(by('Paint').at(-1), 'Bath'); assert.equal(by('-Paint').at(-1), 'Bath');
  assert.equal(run({ Columns: 'Town', 'Sort By': '-Year', Give: 'One row' }).Town, 'Riga');
  const t = { 'assets/towns.csv': sheet('A,-A\n1,9\n2,8\n') }; assert.deepEqual(run({ Columns: 'A: number', 'Sort By': '-A' }, {}, t).A, [2, 1], 'a column that really is called -A');
});
test('TableFile: a column that may be missing is empty, and one that is needed still says it', () => {
  const Columns = 'Town\nWhy\nHeight: number', r = run({ Columns, 'May Be Missing': ' why \nHeight: number\nLand' }); assert.deepEqual(r.says, []); assert.deepEqual([r.Why, r.Height], [['', '', '', '', ''], [0, 0, 0, 0, 0]], 'as long as the other lists');
  assert.deepEqual(run({ Columns, 'May Be Missing': 'Why\nHeight', 'Only Where': 'Open' }, { Is: 'non' }).Why, ['', '']);
  const one = run({ Columns, 'May Be Missing': 'Why\nHeight', Give: 'One row' }, { Row: 1 }); assert.deepEqual([one.Town, one.Why, one.Height, one.says], ['Oslo', '', 0, []]);
  assert.match(run({ Columns, 'May Be Missing': 'Why' }).says[0]!, /^.*there is no column "Height"/); assert.deepEqual(run({ Columns: 'Town', 'May Be Missing': 'Town' }).Town.length, 5, 'one that is there is read');
  assert.match(run({ Columns: 'Town', 'May Be Missing': 'Land', 'Sort By': 'Land' }).says[0]!, /Sort By: there is no column "Land"/);
});
test('TableFile: what it says, and it goes on', () => {
  const says = (set: Record<string, Value>, given = {}, tables?: Tables) => run(set, given, tables).says[0] as string;
  assert.match(says({ Columns: 'Town\nHeight' }), /there is no column "Height". There are: Town, Year, People, Open, Paint/); assert.deepEqual(run({ Columns: 'Town\nHeight' }).Height, []); assert.equal(run({ Columns: 'Town\nHeight' }).Town.length, 5);
  assert.match(says({ Columns: 'Town: number' }), /row 2, Town: "Paris" is no number/); assert.match(says({}), /write in Columns what you need/); assert.match(says({ Columns: 'Town' }, { Is: 'x' }), /write in Only Where/);
  assert.match(says({ Columns: 'Town', 'Only Where': 'Land' }, { Is: 'x' }), /Only Where: there is no column "Land"/); assert.equal(run({ Columns: 'Town', 'Only Where': 'Land' }, { Is: 'x' }).Count, 0);
  assert.match(says({ Columns: 'Town', 'Sort By': '-Land' }), /Sort By: there is no column "Land"/);
  assert.match(says({ Columns: 'Town' }, {}, {}), /"Towns.csv" is not in the project/); assert.match(says({ Columns: 'Town', File: 'assets/a.png' }, {}, {}), /its name ends with .csv/);
  assert.match(says({ Columns: 'Town' }, {}, { 'assets/towns.csv': readCsv(Uint8Array.of(0x50, 0x4b, 3, 4), 'towns.csv') }), /is an Excel file/);
  const early = evaluateFrame(project({ t: n('table-file', { set: { File: 'assets/towns.csv', Columns: 'Town' } }) }), registry, visit(), startFrame(), { t: 16, orders: [], pucks: [], touches: [] }); assert.deepEqual(early.values['0/t']!.Town, []); assert.deepEqual(early.problems, [], 'not read yet is no fault');
  assert.deepEqual(run({ File: null }).says, []);
});
test('TableFile: names of outputs. Count, Row and Is belong to the node, and a name twice gets a number', () => {
  const pins = (s: string) => PINS_BY_SETTINGS[TABLE_FILE]!({ Columns: s }).out.map(p => `${p.name}/${p.kind}`);
  assert.deepEqual(pins('Count: number\nIs\nTown\nTown: colour\n\n Phone  number \nTime: start\nWho: text: text'), ['Count 2/number', 'Is 2/text', 'Town/text', 'Town 2/colour', 'Phone number/text', 'Time: start/text', 'Who: text/text', 'Count/number']);
  assert.deepEqual(run({ Columns: 'Count: number' }, {}, { 'assets/towns.csv': sheet('Name,Count\na,7\nb,8\n') })['Count 2'], [7, 8]); assert.deepEqual(readColumns('constructor').columns[0]!.pin, 'Column constructor');
  const l = readColumns(Array.from({ length: 40 }, (_, i) => `C${i}`).join('\n')); assert.deepEqual([l.columns.length, l.more], [32, 8]);
});
test('TableFile: ten thousand rows are worked out once, and the lists stay the same objects', () => {
  const t = sheet('A;B\n' + Array.from({ length: 10_000 }, (_, i) => `x${i};${(i * 7919) % 10_007}`).join('\n')), set = { Columns: 'A\nB: number', 'Sort By': 'B' }, tables = { 'assets/towns.csv': t };
  const a = run(set, {}, tables), took: number[] = []; for (let k = 0; k < 100; k++) { const t0 = performance.now(); assert.equal(run(set, {}, tables).A, a.A); took.push(performance.now() - t0); }
  // The tenth fastest of 100: a busy PC only makes a time longer, and rows worked out again make all of them long.
  took.sort((x, y) => x - y); assert.ok(took[9]! < 5, `${took[9]} ms`); assert.equal(a.Count, 10_000); assert.equal(a.B[0], 0);
});
test('TableFile: Other File wins over File, and an empty one does not', () => {
  const tables: Tables = { 'assets/towns.csv': TOWNS, 'assets/other.csv': sheet('Town\nLima\n') };
  assert.deepEqual(run({ Columns: 'Town' }, { 'Other File': 'assets/Other.csv' }, tables).Town, ['Lima']); assert.equal(run({ Columns: 'Town' }, { 'Other File': '' }, tables).Count, 5);
  assert.match(run({ Columns: 'Town' }, { 'Other File': 'assets/gone.csv' }, tables).says[0], /"gone.csv" is not in the project/);
});
