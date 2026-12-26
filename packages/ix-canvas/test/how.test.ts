// What is no node but can be made, found by the words of the person who looks for it, with the patches as they are shipped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HELP, LESSONS } from '@artlux/ix-help';
import { findHow, helpFits, lessonFits } from '../src/helps.ts';

const how = (text: string) => findHow(HELP, text).map(h => h.key);
test('a plain word brings the patch that shows how it is made', () => {
  for (const [key, words] of Object.entries({ 'how:chart': 'chart, graph, diagram, bars', 'how:snow': 'snow, rain, particles, falling snow, confetti', 'how:slides': 'slideshow, slide show, gallery', 'how:score': 'score, points, progress, game', 'how:chance': 'by chance, luck, random story', 'how:colour': 'colour picker, color picker, choose a colour, hue', 'how:land': 'terrain, landscape, mountains, heightmap', 'screen:slices': 'slices' }))
    for (const w of words.split(', ')) assert.ok(how(w).includes(key), `${w}: ${how(w)}`);
});
test('it does not push itself in', () => { for (const w of ['', 'co', 'lfo', 'damper', 'xyzzy', 'the', 'snow midi']) assert.deepEqual(how(w), [], w); for (const w of ['light', 'colour', 'film']) assert.ok(how(w).length <= 3, w); });
test('Learn keeps what fits, and all without a word', () => {
  const left = (t: string) => Object.keys(HELP).filter(k => helpFits(k, HELP[k], 'Shelf', t));
  assert.equal(left('').length, Object.keys(HELP).length); assert.ok(left('snow').includes('how:snow') && left('snow').length < 5); assert.ok(left('slow').includes('artlux/damper@1')); assert.deepEqual(left('xyzzy'), []);
  assert.ok(helpFits('artlux/lfo@1', HELP['artlux/lfo@1'], 'Time', 'time'), 'by its shelf'); assert.ok(LESSONS.some(l => lessonFits(l, 'meadow')) && !LESSONS.every(l => lessonFits(l, 'meadow')));
});
