import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skill } from '../src/skill.ts';
import { SKILLS } from '../src/skills.ts';

// A part is often given alone ("ThreeJS 2D"): who reads only it must not take `t` for seconds.
test('each part of the ThreeJS skill that speaks of time says that it is in milliseconds', () => {
  for (const part of SKILLS['threejs-node']!.split(/^(?=##+ )/m)) if (/\bupdate\(\{[^}]*\bt\b|\bseconds [*%+] \d|\(seconds\b/.test(part)) assert.match(part, /\(t - since\) \/ 1000|milliseconds/i, part.split('\n')[0]);
  for (const words of ['ThreeJS 2D', 'ThreeJS table', 'ThreeJS many things']) assert.match(skill(words, 'write_code')!, /\(t - since\) \/ 1000|milliseconds/i, words);
});
