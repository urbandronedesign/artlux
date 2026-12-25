// What a closed test may have of the project: by its content. A text never passes, whatever it is called and however it begins.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { kindOf } from '../src/try-page/given.ts';

const text = (s: string) => new TextEncoder().encode(s), root = new URL('../../../', import.meta.url), file = (p: string) => new Uint8Array(readFileSync(new URL(p, root)));
test('a text is not given, by no name and with no first word', () => {
  for (const s of ['a plain text', 'The wide sea', 'The moov and the mdat', 'abcdftypisom', 'true,1,2', 'true SECRET words', 'OTTO wrote it', 'ttcf', 'wOFF', 'wOF2 and more', 'glTF is a format', 'RIFF raff', '{"asset":{}}', '\u0001\u0002\u0003\u0004wide sea and more words']) for (const n of ['a.txt', 'a.png', 'a.mp4', 'a.ttf', 'a.glb', 'a.svg']) assert.equal(kindOf(`assets/${n}`, text(s)), null, `${n}: ${s}`);
  assert.equal(kindOf('assets/code.js', text('const x = "<svg >";')), null); assert.equal(kindOf('assets/a.png', new Uint8Array()), null);
});
test('real files are known by what is in them', () => {
  assert.equal(kindOf('assets/x', file('packages/ix-scene/test/films/count.mp4')), 'film');
  for (const e of ['woff', 'woff2']) assert.equal(kindOf('assets/x', file(`node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.${e}`)), 'font', e);
  const b = (...x: (number | string)[]) => Uint8Array.from(x.flatMap(v => (typeof v === 'string' ? [...v].map(c => c.charCodeAt(0)) : [v])));
  assert.equal(kindOf('x', b('OTTO', 0, 12, 0, 128)), 'font'); assert.equal(kindOf('x', b(0, 1, 0, 0, 0, 12)), 'font'); assert.equal(kindOf('x', b('glTF', 2, 0, 0, 0)), 'model'); assert.equal(kindOf('x', b(0, 0, 0, 20, 'ftypqt  ')), 'film'); assert.equal(kindOf('x', b(0, 0, 0, 8, 'wide', 0, 0, 0, 0)), 'film');
  assert.equal(kindOf('x', b(0x89, 'PNG')), 'picture'); assert.equal(kindOf('x', b(0xff, 0xd8, 0xff)), 'picture'); assert.equal(kindOf('x', b('RIFF', 1, 0, 0, 0, 'WEBP')), 'picture'); assert.equal(kindOf('x', b(0, 0, 0, 28, 'ftypavif')), 'picture');
  assert.equal(kindOf('assets/a.svg', text('<?xml version="1.0"?>\n<svg xmlns="x">')), 'drawing');
});
