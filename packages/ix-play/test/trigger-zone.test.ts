// TriggerZone → Channel → an arrow of the Automata: what counts when somebody stands there already, and when somebody comes while a film plays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Arrow, PeopleFacts, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { playFrame, startPlay } from '../src/index.ts';

const facts = (there: boolean): PeopleFacts => ({ Floor: { width: 6.4, height: 3.6, heard: true, people: there ? [{ id: 1, x: 0, y: 0, speed: 0, direction: 0 }] : [] } });
const here = (already?: true): Arrow['when'] => ({ value: { all: [{ channel: 'here', op: 'is', value: true }] }, ...(already && { already }) });
/** `film` lasts 3 s, then `wait`. `comes`: from when on somebody stands in the zone. Returns the state after each second. */
function states(comes: number, arrows: Arrow[], seconds = 6): string[] {
  const base = autumn(), node = (use: string, more = {}) => ({ use, at: [0, 0] as [number, number], ...more });
  const p: Project = { ...base, channels: { here: { name: 'here', kind: 'switch', start: false, of: 'table', write: 'all' } }, blocks: {}, pucks: {}, root: { nodes: {
    zone: node('artlux/trigger-zone@1'), tell: node('artlux/channel@1', { set: { Channel: 'here' } }),
    logic: node('automata', { machine: { first: 'film', states: Object.fromEntries(['film', 'wait', 'seen'].map(s => [s, { name: s, at: [0, 0] }])), arrows } }),
  }, wires: [{ from: ['zone', 'Inside'], to: ['tell', 'Value'] }] } };
  let { play } = startPlay(p, 0, { people: facts(comes === 0) }); const said: string[] = [];
  for (let t = 50; t <= seconds * 1000; t += 50) { play = playFrame(play, { t, touch: [], hands: [], people: facts(t >= comes) }).play; if (t % 1000 === 0) said.push(play.visit.machines['0/logic']!.at); }
  return said;
}
const film: Arrow = { id: 'end', from: 'film', to: 'wait', when: { after: 3000 } };

test('an arrow that waits for the zone: who stands there already does not take it, who comes later does', () => {
  const arrows = [film, { id: 'go', from: 'wait', to: 'seen', when: here() }];
  assert.deepEqual(states(0, arrows).at(-1), 'wait');
  assert.deepEqual(states(4000, arrows), ['film', 'film', 'wait', 'wait', 'seen', 'seen'], 'read after each second: In After is 0.2 s');
});
test('who came during the film and still stands there: an arrow that "becomes true" does not count them, "also if already true" does', () => {
  assert.deepEqual(states(1000, [film, { id: 'go', from: 'wait', to: 'seen', when: here() }]).at(-1), 'wait');
  assert.deepEqual(states(1000, [film, { id: 'go', from: 'wait', to: 'seen', when: here(true) }]).at(-1), 'seen');
});
test('one arrow at the end of the film, only if somebody is there: who came during it goes on with it', () => {
  const arrows: Arrow[] = [{ id: 'go', from: 'film', to: 'seen', when: { after: 3000 }, if: { all: [{ channel: 'here', op: 'is', value: true }] } }];
  assert.deepEqual(states(1000, arrows), ['film', 'film', 'seen', 'seen', 'seen', 'seen']);
  // Nobody when it ends: it stays ready, and the next one takes it at once.
  assert.deepEqual(states(4000, arrows), ['film', 'film', 'film', 'film', 'seen', 'seen']);
});
