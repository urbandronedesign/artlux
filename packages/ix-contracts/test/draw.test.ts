import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRAW, LIBRARY, libraryPins, makesPicture, RENDERER_3D, SHADER, shaderPins, SHELVES } from '@artlux/ix-contracts';

test('every node that draws has good pins, and stands on exactly one shelf', () => {
  const on = SHELVES.flatMap(s => s.groups.flatMap(g => g.uses));
  for (const [use, d] of Object.entries(DRAW)) {
    assert.equal(LIBRARY[use], d); assert.equal(on.filter(u => u === use).length, 1, use);
    const names = [...d.in, ...(d.set ?? [])].map(p => p.name);
    assert.equal(new Set(names).size, names.length, `${use}: a pin is there twice`);
    for (const p of [...d.in, ...(d.set ?? [])]) {
      if (typeof p.value === 'number') assert.ok(p.value >= (p.min ?? -Infinity) && p.value <= (p.max ?? Infinity), `${use} ${p.name}`);
      if (p.kind === 'choice') assert.ok(p.choices!.includes(p.value as string));
    }
  }
  assert.ok(makesPicture(RENDERER_3D) && makesPicture(SHADER) && !makesPicture('artlux/box@1') && !makesPicture('toString'));
});
test('the uniforms of a shader are its pins', () => {
  const code = 'uniform vec2 resolution;\nuniform float Speed; // 1, 0 to 5\n  uniform highp float Far_Away;\nuniform float Low; // -2 to 2\nuniform vec3 Tint; // colour 1 0.5 0\nuniform sampler2D Film;\nuniform bool On; // on\n// uniform float No;\n/* uniform float Hidden;\n*/ void main() {}';
  assert.deepEqual(shaderPins(code), [
    { name: 'Speed', kind: 'number', value: 1, min: 0, max: 5 }, { name: 'Far Away', kind: 'number', value: 0 }, { name: 'Low', kind: 'number', value: 0, min: -2, max: 2 },
    { name: 'Tint', kind: 'colour', value: { r: 1, g: 0.5, b: 0 } }, { name: 'Film', kind: 'picture', value: null }, { name: 'On', kind: 'switch', value: true }]);
  assert.deepEqual(libraryPins(SHADER, { Code: code })!.in.map(p => p.name), ['Speed', 'Far Away', 'Low', 'Tint', 'Film', 'On']);
  assert.deepEqual(shaderPins(3), []);
});
