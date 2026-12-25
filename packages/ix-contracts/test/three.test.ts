import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeScene, layerPins, LIBRARY, libraryPins, MAX_SIDE, SPACES, STARTERS, THREE_CODE } from '@artlux/ix-contracts';

test('a code node has the pins its author wrote, beside its own', () => {
  for (const space of SPACES) {
    const p = layerPins(STARTERS[space].pins);
    assert.equal(p.wrong, null);
    const pins = libraryPins(THREE_CODE, { Pins: STARTERS[space].pins })!;
    assert.deepEqual(pins.out.map(x => x.name), ['Picture', ...p.out.map(x => x.name), ...p.events]);
    assert.deepEqual(pins.in, p.in);
    for (const o of p.out) assert.ok(STARTERS[space].code.includes(`out('${o.name}'`));
  }
});
test('one fault, and only the fixed pins are there', () => {
  for (const [pins, why] of [['{"outputs":[{"name":"Picture","kind":"number"}]}', /Picture/], ['{"outputs":[{"name":"A","kind":"picture"}]}', /kind of "A"/], ['{"outputs":[{"name":"A","kind":"number"}],"events":["A"]}', /"A" is there twice/], ['{"outputs":3}', /lists/], ['{"inputs":[{"name":"A","kind":"number"}],"outputs":[{"name":"A","kind":"number"}]}', /an input and an output/], ['{"inputs":[{"name":"__proto__","kind":"number"}]}', /cannot be a name/], ['{"events":["constructor"]}', /cannot be a name/]] as const) {
    assert.match(layerPins(pins).wrong ?? '', why);
    assert.deepEqual(libraryPins(THREE_CODE, { Pins: pins })!.out, LIBRARY[THREE_CODE]!.out);
  }
  assert.deepEqual(layerPins('{"inputs":[{"name":"Film","kind":"picture"}]}').in, [{ name: 'Film', kind: 'picture', value: null }]);
});
test('settings that make no sense become some that do', () => {
  assert.deepEqual(codeScene(undefined), { space: '3D', code: '', width: 1920, height: 1080 });
  assert.deepEqual(codeScene({ Space: 'x', Width: 1e9, Height: 'a', Code: 3 }), { space: '3D', code: '', width: MAX_SIDE, height: 1080 });
});
