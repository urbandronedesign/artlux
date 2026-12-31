// People on a floor and an assistant: it finds the node, lets somebody come, walk and leave, and is told when nothing follows.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Edit, Project } from '@artlux/ix-contracts';
import { libraryPins } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { search } from '../src/library.ts';
import { rehearse } from '../src/rehearse.ts';
import { simulate } from '../src/simulate.ts';
import { people } from '../src/people.ts';
import { empty } from './help.ts';

const put = (p: Project, l: Edit[]): Project => { const r = applyEdits(p, l, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; }, text = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v)), o = { maxMs: 20_000, now: () => performance.now() };
const alone = () => put(empty(), [{ do: 'addNode', graph: 'root', id: 'who', node: { use: 'artlux/people@1', at: [0, 0] } }]);
const piece = () => put(alone(), [
  { do: 'addNode', graph: 'root', id: 'logic', node: { use: 'automata', name: 'Logic', at: [300, 0], machine: { first: 'rest', states: { rest: { name: 'Rest', at: [0, 0] }, story: { name: 'Story', at: [200, 0] } }, arrows: [{ id: 'a1', from: 'rest', to: 'story', when: { word: 'came' } }] } } },
  { do: 'connect', graph: 'root', from: ['who', 'Entered'], to: ['logic', 'came'] }]);

test('it is found by what people say', () => { for (const w of ['people on the floor', 'lidar', 'visitors walk', 'how many people are there']) assert.match(text(search(empty(), w, 4000)), /People/, w); });
test('simulate: somebody comes, walks and leaves', async () => {
  const r = text(await simulate(piece(), [{ person: 'ana', at: [-500, 250] }, { look: true, values: ['root/who'] }, { person: 'ana', at: [500, 250], within: 2 }, { person: 'ben' }, { look: true, values: ['root/who'] }, { take: 'ana' }, { look: true, values: ['root/who'] }] as never, o));
  assert.match(r, /ana comes on the floor to -500, 250/); assert.match(r, /Story/); assert.match(r, /ana walks/); assert.match(r, /Count\W+1\b/); assert.match(r, /Count\W+2\b/); assert.match(r, /ana leaves the floor/); assert.doesNotMatch(r, /problem/);
  await assert.rejects(async () => simulate(piece(), [{ person: 'ana', at: [2000, 0] }] as never, o), /beside the floor/); await assert.rejects(async () => simulate(empty(), [{ person: 'ana' }] as never, o), /People/); await assert.rejects(async () => simulate(piece(), [{ take: 'ana' }] as never, o), /no object/);
});
test('a rehearsal lets two people come, and says when nothing follows', async () => {
  assert.ok((await rehearse(alone(), o)).hints.some(h => /Two people/.test(h))); assert.ok(!(await rehearse(piece(), o)).hints.some(h => /Two people/.test(h)));
});

test('a room with two screens of 1920 x 1080 and no table: nothing asks for one, and the floor is as wide as both', async () => {
  const screen = (name: string) => ({ kind: 'screen' as const, name, width: 1920, height: 1080 }), base = piece(), p: Project = { ...base, room: { ...base.room, outputs: { left: screen('Left'), right: screen('Right') } } };
  const r = text(await simulate(p, [{ person: 'ana', at: [-1500, 0] }, { look: true, values: ['root/who'] }, { person: 'ana', at: [1500, 0], within: 2 }, { look: true }] as never, o)); assert.match(r, /Story/); assert.match(r, /-1500/); assert.doesNotMatch(r, /table|puck/i);
  const all = await rehearse(p, o); assert.ok(!all.hints.some(h => /Two people/.test(h))); assert.doesNotMatch(JSON.stringify(all), /table/i);
  await assert.rejects(async () => simulate(p, [{ person: 'ana', at: [1900, 0] }] as never, o), /-1778/);
});

test('People beside an Idle that does not hear of them: a hint, until Somebody is wired', () => {
  const idle = put(piece(), [{ do: 'addNode', graph: 'root', id: 'rest', node: { use: 'artlux/idle@1', at: [0, 200] } }]), hint = (p: Project) => people(p).filter(h => h.key.startsWith('somebody'));
  assert.equal(hint(idle).length, 1); assert.match(hint(idle)[0]!.text, /Threshold.*Somebody/); assert.equal(hint(piece()).length, 0, 'no Idle');
  assert.equal(hint(put(idle, [{ do: 'addNode', graph: 'root', id: 'some', node: { use: 'artlux/threshold@1', at: [0, 300] } }, { do: 'connect', graph: 'root', from: ['who', 'Count'], to: ['some', 'Value'] }, { do: 'connect', graph: 'root', from: ['some', 'Above'], to: ['rest', 'Somebody'] }])).length, 0);
});
