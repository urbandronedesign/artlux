// The category Tracking, and the one list of the nodes that hear the sensor.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hearsSensor, HEARS_SENSOR, inEnglish, isPeople, knows, LIBRARY, PEOPLE, PLACES, SHELVES } from '../src/index.ts';
import type { Project } from '../src/index.ts';

test('Tracking stands right behind Input, People stands there alone of the two, and all that stands there hears the sensor', () => {
  const names = SHELVES.map(s => s.name), mine = SHELVES.find(s => s.name === 'Tracking')!;
  assert.equal(names.indexOf('Tracking'), names.indexOf('Input') + 1);
  assert.equal(PLACES.get(PEOPLE)!.shelf, 'Tracking'); assert.equal(mine.groups[0]!.name, 'Who is there');
  assert.ok(!SHELVES.find(s => s.name === 'Input')!.groups.some(g => g.name === 'People'));
  assert.deepEqual(mine.groups.flatMap(g => g.uses).filter(u => !HEARS_SENSOR.has(u)), [], 'a node of the category that is not in HEARS_SENSOR: a project with it alone hears nothing');
  assert.deepEqual([...HEARS_SENSOR].filter(u => !LIBRARY[u] || PLACES.get(u)?.shelf !== 'Tracking'), []);
  for (const w of ['tracking', 'lidar', 'sensor', 'controls', 'people']) assert.ok(mine.groups[0]!.words!.includes(w), w);
});
test('a node that hears the sensor counts in the project, in a block and in a puck UI', () => {
  const g = (use?: string) => ({ nodes: use ? { a: { use, at: [0, 0] } } : {}, wires: [] });
  const p = (root?: string, block?: string, puck?: string) => ({ root: g(root), blocks: { b: { graph: g(block) } }, pucks: { u: { graph: g(puck) } } }) as unknown as Project;
  assert.equal(hearsSensor(p('artlux/circle@1')), false);
  for (const q of [p(PEOPLE), p(undefined, PEOPLE), p(undefined, undefined, PEOPLE)]) assert.equal(hearsSensor(q), true);
});
test('a kept visit may say that an area is a wall, and nothing else in that place', () => {
  const area = (touch?: unknown) => ({ Wall: { width: 6, height: 3, heard: true, people: [], ...(touch !== undefined && { touch }) } });
  assert.ok(isPeople(area()) && isPeople(area(true))); assert.ok(!isPeople(area('yes')) && !isPeople(area(false)));
});
test('the French words of the library', () => {
  const known = knows(Object.values(LIBRARY));
  for (const [f, e] of [['télémètre laser', 'lidar'], ['traçage', 'tracking'], ['plancher', 'floor'], ['foule', 'crowd'], ['zone de déclenchement', 'zone'], ['occupé', 'occupied'], ['vide', 'empty'], ['reste', 'stays'], ['comète', 'comet'], ['traîne', 'tail'], ['le plus proche', 'nearest'], ['passant', 'visitor']] as const) assert.equal(inEnglish(f, known).text, e, f);
});
