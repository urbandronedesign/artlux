// The setting Where of the nodes that hear the sensor: which area it is, for people and for hands.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NodeCtx, NumberedArea, NumberedPeople } from '@artlux/ix-contracts';
import { areaFor } from '../src/index.ts';

const area = (more: Partial<NumberedArea> = {}): NumberedArea => ({ width: 6, height: 3, heard: true, people: [], ...more });
const Floor = area(), Back = area(), Wall = area({ touch: true }), Side = area({ touch: true }), Sim = area({ all: true });
const ask = (people: NumberedPeople | undefined, kind: 'people' | 'touch', Where = '') => areaFor({ people, set: { Where } } as unknown as NodeCtx, kind);

test('an empty name takes the first of its kind, a name takes its area', () => {
  const room = { Floor, Back, Wall, Side };
  assert.equal(ask(room, 'people').area, Floor); assert.equal(ask(room, 'touch').area, Wall);
  assert.equal(ask({ Wall, Floor }, 'people').area, Floor);
  for (const kind of ['people', 'touch'] as const) for (const [name, a] of Object.entries(room)) assert.equal(ask(room, kind, ` ${name} `).area, a);
});
test('a room with a wall alone: people take it too, and hands find no wall in a room with a floor alone', () => {
  assert.equal(ask({ Wall }, 'people').area, Wall);
  assert.deepEqual(ask({ Floor }, 'touch'), { problem: 'there is no wall for hands in the room yet: Outputs ▸ Sensor' });
});
test('the simulated floor stands for every floor that is named, and for no wall', () => {
  assert.equal(ask({ SOL: Sim }, 'people', 'Stage').area, Sim);
  assert.equal(ask({ SOL: Sim }, 'touch').area, undefined);
  assert.deepEqual(ask({ SOL: Sim }, 'touch', 'Wall'), { problem: 'there is no area "Wall" in the room' });
  assert.equal(ask({ SOL: Sim, Wall }, 'touch').area, Wall);
});
test('what the author is told', () => {
  assert.deepEqual(ask(undefined, 'people'), {});
  assert.match(ask({}, 'people').problem!, /^no sensor yet/); assert.match(ask({}, 'touch', 'Wall').problem!, /^no sensor yet/);
  assert.equal(ask({ Floor }, 'people', 'Stage').problem, 'there is no area "Stage" in the room');
  assert.equal(ask({ Floor: area({ heard: false }) }, 'people').problem, 'the sensor is silent, so nobody is there');
  assert.equal(ask({ Floor: area({ says: 'not adjusted' }) }, 'people').problem, 'not adjusted');
});
