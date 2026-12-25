import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blank } from '../../src/interactive/main/blank.ts';

const picture = (w: number, h: number, at: (x: number, y: number) => [number, number, number]) => { const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set([...at(x, y), 255], (y * w + x) * 4); return d; };
test('a window of one colour is empty, and one with a line of text is not', () => {
  for (const [w, h] of [[320, 180], [1440, 900], [3840, 2160]] as const) {
    assert.equal(blank(picture(w, h, () => [13, 13, 13])), true); assert.equal(blank(picture(w, h, () => [255, 255, 255])), true);
    assert.equal(blank(picture(w, h, (x, y) => (y > 100 && y < 112 && x > 100 && x < 200 && (x + y) % 3 ? [230, 230, 230] : [13, 13, 13]))), false, `${w}`);
  }
  assert.equal(blank(new Uint8Array(0)), null);
});
