// PictureFolder: which picture of a folder comes out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { foldersOf, type Folders, type Value } from '@artlux/ix-contracts';
import { evaluateFrame, registry, startFrame } from '../src/index.ts';
import { n, project, visit } from './help.ts';

const FILES = ['assets/Birds/10 wren.png', 'assets/Birds/2 jay.JPG', 'assets/Birds/1 owl.webp', 'assets/Birds/old/crow.jpg', 'assets/Birds/notes.txt', 'assets/Birds/~.gif', 'assets/top.png', 'assets/.references/sketch.png', 'assets/empty/a.csv'], ALL = foldersOf(FILES);
const run = (given: Record<string, Value> = {}, folders: Folders | undefined = ALL, Folder: Value = 'assets/birds') => {
  const r = evaluateFrame(project({ t: n('picture-folder', { set: { Folder }, in: Object.fromEntries(Object.entries(given).map(([k, value]) => [k, { value }])) }) }), registry, visit(), startFrame(), { t: 16, orders: [], pucks: [], touches: [], ...(folders && { folders }) }), o = r.values['0/t'] as Record<string, any>;
  return { file: o.Picture?.file?.split('/').at(-1) ?? null, name: o.Name, count: o.Count, says: r.problems.map(p => p.text).join() };
};

test('which files count: images that lie in the folder itself, however the names are written', () => {
  assert.deepEqual(Object.keys(ALL).sort(), ['assets/birds', 'assets/birds/old']); assert.equal(ALL['assets/birds']!.length, 3); assert.equal(run().count, 3);
});
test('Index goes in the order of the names, 2 before 10, and goes round', () => {
  for (const [Index, file] of [[0, '1 owl.webp'], [1, '2 jay.JPG'], [2, '10 wren.png'], [3, '1 owl.webp'], [-1, '10 wren.png'], [1.9, '2 jay.JPG'], [3e9, '1 owl.webp']] as const) assert.equal(run({ Index }).file, file);
  assert.equal(run({ Index: 1 }).name, '2 jay');
});
test('By Name wins, with or without its ending; one that is not there gives nothing, and says so', () => {
  for (const Name of ['2 jay', ' 2 JAY ', '2 jay.jpg']) assert.deepEqual(run({ 'By Name': Name, Index: 2 }), { file: '2 jay.JPG', name: '2 jay', count: 3, says: '' });
  assert.deepEqual(run({ 'By Name': 'eagle' }), { file: null, name: '', count: 3, says: 't: no picture is called "eagle"' }); assert.equal(run({ 'By Name': '  ', Index: 2 }).file, '10 wren.png');
  const two = foldersOf(['assets/x/a.png', 'assets/x/a.jpg', 'assets/x/a.png.jpg']); assert.equal(run({ 'By Name': 'a.png' }, two, 'assets/x').file, 'a.png'); assert.equal(run({ 'By Name': 'a' }, two, 'assets/x').file, 'a.jpg');
});
test('nothing there: it says what is missing; not read yet: it says nothing', () => {
  assert.match(run({}, ALL, 'assets/empty').says, /there is no picture in the folder "empty": it takes/); assert.match(run({}, ALL, 'assets').says, /a folder of their own/);
  assert.deepEqual(run({}, ALL, null), { file: null, name: '', count: 0, says: '' }); assert.equal(run({}, undefined).says, ''); assert.equal(run({}, ALL, 'constructor').file, null);
});
test('a picture that comes during the visit is there in the next image; of very many only the first 1,000', () => {
  assert.equal(run({ Index: 1 }, foldersOf([...FILES, 'assets/Birds/1b tit.png'])).file, '1b tit.png');
  const r = run({ Index: -1 }, foldersOf(Array.from({ length: 1500 }, (_, i) => `assets/m/${1500 - i}.jpg`)), 'assets/m'); assert.deepEqual([r.file, r.count], ['1000.jpg', 1000]); assert.match(r.says, /has 1500 pictures: only the first 1000/);
});
test('Other Folder wins over Folder, and an empty one does not', () => {
  assert.deepEqual(run({ 'Other Folder': 'assets/Birds/old' }), { file: 'crow.jpg', name: 'crow', count: 1, says: '' }); assert.equal(run({ 'Other Folder': '' }).count, 3); assert.equal(run({ 'Other Folder': 'assets/birds' }, ALL, null).count, 3);
});
