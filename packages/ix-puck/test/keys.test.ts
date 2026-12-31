// The keys in a visit of the simulated table: they reach the images, a kept visit plays them again, and a damaged file is refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasKeyIn, isKeys, KEY_IN, keysAsked } from '@artlux/ix-contracts';
import type { KeyFacts, PlayIn, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { createFeed } from '../src/shown.ts';
import { createSim } from '../src/sim.ts';

const down = { code: 'Space', char: ' ', down: true, value: 1 };
const rest: KeyFacts = { Keyboard: { there: true, now: [] }, Reader: { there: true } };
test('what the keys say goes into each image, and a kept visit says it again, what happened only once', () => {
  let real = 0, keys: KeyFacts | undefined = rest, asks = 0;
  const sim = createSim({ feed: createFeed(), table: { w: 1660, h: 930 }, clock: () => real, keys: () => { asks++; return keys; } });
  const images = (ms: number) => { real += ms; return [...sim.frames()]; };
  assert.equal(images(100)[0]!.keys, rest);
  sim.record(); images(100);
  keys = { Keyboard: { there: true, now: [down], changes: [down] }, Reader: { there: true, codes: ['4711'] } }; images(100);
  keys = { Keyboard: { there: true, now: [down] }, Reader: { there: true } }; images(100); images(500); sim.stop();
  const kept = JSON.parse(JSON.stringify(sim.recording));
  assert.equal(kept.items.filter((i: object) => 'keys' in i).length, 3, 'only when something else is said');
  keys = { Keyboard: { there: true, now: [], changes: [{ ...down, down: false, value: 0 }] } };
  assert.equal(sim.load(kept), true); sim.replay(1);
  const before = asks, all: PlayIn[] = []; for (let n = 0; sim.speed !== null; n++) { all.push(...images(50)); assert.ok(n < 2000); }
  assert.ok(asks > before, 'what is typed during a replay is taken, or it would come after it');
  const said = all.flatMap(f => (f.keys ? [f.keys] : []));
  assert.equal(said.flatMap(k => k.Keyboard?.changes ?? []).length, 1, 'the press of the kept visit, and nothing of the keys of now');
  assert.deepEqual(said.flatMap(k => k.Reader?.codes ?? []), ['4711']);
  assert.deepEqual(said.at(-1)!.Keyboard!.now, [down]);
});
test('a file with keys that are none is refused', () => {
  for (const bad of [null, [], { Keys: { there: true } }, { Keyboard: null }, { Keyboard: {} }, { Keyboard: { there: true, wrong: 1 } }, { Keyboard: { there: true, quiet: false } }, { Keyboard: { there: true, now: [{}] } },
    { Keyboard: { there: true, changes: [{ ...down, value: null }] } }, { Keyboard: { there: true, changes: [{ ...down, char: 1 }] } }, { Keyboard: { there: true, now: down } }, { Reader: { there: true, codes: [1] } }]) assert.equal(isKeys(bad), false, JSON.stringify(bad));
  assert.equal(isKeys(rest), true); assert.equal(isKeys({ Keyboard: { there: false, wrong: 'no', quiet: true } }), true);
  const sim = createSim({ feed: createFeed(), table: { w: 1660, h: 930 } });
  assert.equal(sim.load({ format: 1, length: 5, items: [{ t: 0, keys: { Keyboard: 1 } }] }), false); assert.equal(sim.load({ format: 1, length: 5, items: [{ t: 0, keys: rest }] }), true);
});
test('a KeyIn anywhere in a project is found, also one with no key yet', () => {
  const p: Project = autumn(); assert.equal(hasKeyIn(p), false);
  p.root.nodes.k = { use: KEY_IN, at: [0, 0] }; assert.equal(hasKeyIn(p), true); assert.deepEqual(keysAsked(p).keys.Keyboard, []);
  delete p.root.nodes.k; const block = Object.values(p.blocks)[0] ?? Object.values(p.pucks)[0]!; block.graph.nodes.k = { use: KEY_IN, at: [0, 0] }; assert.equal(hasKeyIn(p), true);
});
