// A project with another node of the sensor and no People is a project with people: the check and the things that still lack ask the list.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HEARS_SENSOR, libraryPins } from '@artlux/ix-contracts';
import { checkProject, lacking } from '../src/index.ts';
import { project } from './help.ts';

// Stands for a node that is to come: no People in the project.
const OTHER = 'artlux/hit-zone@1';
(HEARS_SENSOR as Set<string>).add(OTHER);

test('Where names an area that the room has not', () => {
  const p = structuredClone(project()) as any;
  p.root.nodes.who = { use: OTHER, at: [0, 0], set: { Where: 'Stage' } };
  p.room.areas = { floor: { name: 'Floor', from: '', kind: 'people', screens: [], place: { by: 'numbers', width: 6, height: 3, x: 0, y: 0, turn: 0, mirror: false } } };
  const said = checkProject(p, libraryPins).map(x => x.text);
  assert.ok(said.some(t => t.includes('watches the area "Stage"')), JSON.stringify(said));
});
test('a block that needs people finds them', () => {
  const p = structuredClone(project()) as any, lacks = () => lacking(p, libraryPins).some(l => l.text.endsWith('needs people on a floor'));
  const block = Object.values(p.root.nodes as Record<string, { use: string }>).find(n => n.use.startsWith('block:'))!.use.slice(6);
  p.blocks[block].sheet = { needs: ['people'] };
  assert.equal(lacks(), true);
  p.root.nodes.who = { use: OTHER, at: [0, 0] };
  assert.equal(lacks(), false);
});
