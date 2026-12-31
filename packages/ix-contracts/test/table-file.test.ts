// What stands in Columns of a TableFile, read as a person writes it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { columnLine, columnsIn, libraryPins, MAX_TABLE_PINS, readColumns, readCsv, TABLE_FILE } from '../src/index.ts';

const of = (text: string) => readColumns(text).columns.map(c => [c.column, c.kind, c.pin]);
test('one column on each line, with its kind behind it', () => {
  assert.deepEqual(of('Town\r\n\r\n  Year :  Number \nOpen: switch\nPaint: color\nInk:colour'), [['Town', 'text', 'Town'], ['Year', 'number', 'Year'], ['Open', 'switch', 'Open'], ['Paint', 'colour', 'Paint'], ['Ink', 'colour', 'Ink']]);
  for (const none of ['', ' \n ', null, 12, undefined]) assert.deepEqual(readColumns(none), { columns: [], more: 0 });
});
test('a name with a colon of its own stays whole', () => {
  assert.deepEqual(of('Time: from\nTime: from: number\n: number'), [['Time: from', 'text', 'Time: from'], ['Time: from', 'number', 'Time: from 2'], [': number', 'text', ': number']]);
  assert.equal(columnLine('Rate: number', 'text'), 'Rate: number: text'); assert.deepEqual(of('Rate: number: text'), [['Rate: number', 'text', 'Rate: number']]);
});
test('no output has the name of another pin, or of something of JavaScript', () => {
  assert.deepEqual(of('Count: number\nrow\nIs\nTown\ntown\nconstructor\n__proto__').map(l => l[2]), ['Count 2', 'row 2', 'Is 2', 'Town', 'town 2', 'Column constructor', 'Column __proto__']);
});
test('too many lines are counted, and the pins stay few', () => {
  const r = readColumns(Array.from({ length: 40 }, (_, i) => `C${i}`).join('\n')); assert.equal(r.columns.length, MAX_TABLE_PINS); assert.equal(r.more, 8);
});
test('the lines that the app writes give the same columns again', () => {
  const t = readCsv(new TextEncoder().encode('Name;Born;Open;Paint;Rate: number\nAda;1815;yes;#ff0000;a\nBen;1900;no;#00ff00;b\n'), 'x.csv'); assert.ok(!('wrong' in t));
  const l = columnsIn(t); assert.deepEqual(l, ['Name', 'Born: number', 'Open: switch', 'Paint: colour', 'Rate: number: text']); assert.deepEqual(of(l.join('\n')).map(x => x[0]), t.names);
});
test('its pins follow what is written: lists of all rows, or the values of one', () => {
  const all = libraryPins(TABLE_FILE, { Columns: 'Name\nBorn: number' })!, one = libraryPins(TABLE_FILE, { Columns: 'Name\nBorn: number', Give: 'One row' })!;
  assert.deepEqual(all.out.map(p => [p.name, p.kind, !!p.also]), [['Name', 'text', true], ['Born', 'number', true], ['Count', 'number', false]]); assert.deepEqual(one.out.map(p => !!p.also), [false, false, false]);
  assert.deepEqual([all, one].map(x => x.in.find(p => p.name === 'Row')!.optional), [true, undefined], 'Row stands under More where it does nothing');
});
