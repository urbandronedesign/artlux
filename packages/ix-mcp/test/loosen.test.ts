import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import type { Project } from '@artlux/ix-contracts';
import { loosen, toolName } from '../src/loosen.ts';
import { wrong } from '../src/text.ts';
import { Desk, empty } from './help.ts';

const desk = (p: Project = autumn()) => new Desk(p);
/** The call as it is meant gives the answer of the right one. */
async function same(name: string, loose: unknown, right: object, tool = name, more = ''): Promise<void> {
  const a = await desk().tools.call(tool, loose), b = await desk().tools.call(name, right);
  assert.equal(b.isError, false, b.text); assert.equal(a.text, b.text + more, JSON.stringify(loose)); assert.equal(a.isError, false);
}
const no = async (name: string, args: unknown, re: RegExp) => assert.match(await desk().no(name, args), re, JSON.stringify(args));

test('the name of a tool: capitals, prefixes and the missing _ are no other tool', async () => {
  for (const t of ['Look', 'LOOK', 'functions.look', 'functions/look', 'mcp__x__look']) await same('look', {}, {}, t);
  const names = desk().tools.list.map(t => t.name);
  for (const t of ['writeCode', 'write-code', 'WriteCode']) assert.equal(toolName(t, names), 'write_code', t);
  for (const t of ['add_node', 'functions.', 'code', 'mcp__x__', 'toString']) { assert.equal(toolName(t, names), undefined, t); await no(t, {}, /There is no tool "/); }
});
test('the arguments as one text, or once more around themselves', async () => {
  const right = { at: ['root'] };
  await same('look', '{"at":["root"]}', right); await same('look', { arguments: right }, right); await same('look', { input: right }, right);
  await no('look', 'root', /must be an object/); await no('look', '["root"]', /must be an object/); await no('look', '{"at":', /must be an object/);
  await no('look', { arguments: right, from: 0 }, /cannot have "arguments"/);
});
test('find: another word for words, a list of words, and a max that is too much', async () => {
  for (const k of ['query', 'q', 'text', 'name']) await same('find', { [k]: 'blur' }, { words: 'blur' });
  await same('find', { words: ['blur', 'text'] }, { words: 'blur text' }); await same('find', { words: 'blur', max: '2' }, { words: 'blur', max: 2 });
  await same('find', { words: 'blur', max: 50 }, { words: 'blur', max: 10 }, 'find', '\nTaken as max 10, the most.');
  await no('find', { words: 'blur', query: 'text' }, /cannot have "query"/); await no('find', { query: 'blur', q: 'text' }, /cannot have "query"/);
  await no('find', { words: ['blur', 3] }, /words must be a string/); await no('find', { words: 'blur', max: 'two' }, /max must be a whole number/); await no('find', { words: 'blur', max: -1 }, /max must be from 1 to 10/);
});
test('switches and numbers as text, where the schema asks for them', async () => {
  await same('check', { visits: 'true' }, { visits: true });
  for (const v of ['yes', 1]) await no('check', { visits: v }, /visits must be a boolean/);
  await same('simulate', { script: [{ wait: '2' }, { look: 'true' }] }, { script: [{ wait: 2 }, { look: true }] });
  await same('simulate', { script: [{ wait: '0,5' }] }, { script: [{ wait: 0.5 }] });
  for (const v of ['2 s', '1,000']) await no('simulate', { script: [{ wait: v }] }, /script\[0\]\.wait must be a number/);
  // The values of nodes are not touched here.
  const edits = [{ do: 'addNode', id: 'n', use: 'artlux/lfo@1', in: { Speed: '0.5' } }];
  assert.deepEqual((loosen('edit', { why: 'x', edits }, desk().tools.list.find(t => t.name === 'edit')!.inputSchema).args as { edits: unknown }).edits, edits);
});
test('simulate and see: other words for the script, and moves written otherwise', async () => {
  const two = { script: [{ wait: 2 }] };
  for (const k of ['steps', 'moves', 'actions']) { await same('simulate', { [k]: two.script }, two); assert.deepEqual(loosen('see', { [k]: two.script }, { type: 'object' }).args, two); }
  await no('simulate', { steps: two.script, moves: two.script }, /cannot have "steps"/); await no('simulate', { script: two.script, steps: two.script }, /cannot have "steps"/);
  for (const [loose, right] of [
    [{ place: 'Puck 1' }, { place: 1 }], [{ place: '1' }, { place: 1 }], [{ lift: 'puck 1' }, { lift: 1 }], [{ press: 'puck:menu/start', puck: 'Puck 1' }, { press: 'puck:menu/start', puck: 1 }],
    [{ do: 'wait', seconds: 2 }, { wait: 2 }], [{ action: 'press', target: 'puck:menu/start' }, { press: 'puck:menu/start' }], [{ do: 'place', puck: 'Puck 1' }, { place: 1 }], [{ do: 'look' }, { look: true }],
    ['place 1', { place: 1 }], ['place puck 1', { place: 1 }], ['wait 2', { wait: 2 }], ['look', { look: true }], ['lift 1', { lift: 1 }], ['press puck:menu/start', { press: 'puck:menu/start' }], ['{"wait":2}', { wait: 2 }],
  ] as const) await same('simulate', { script: [{ place: 1 }, loose] }, { script: [{ place: 1 }, right] });
  await same('simulate', { script: 'wait 2' }, two);
  await no('simulate', { script: [{ place: 'menu' }] }, /script\[0\]\.place must be a whole number/);
  for (const m of [{ do: 'jump', seconds: 2 }, { do: 'wait', seconds: 2, target: 3 }, { do: 'wait', minutes: 2 }, { do: 'wait', within: 2 }, { do: 'wait', press: 'x' }, { do: 'wait' }]) await no('simulate', { script: [m] }, /script\[0\] cannot have "do"/);
  for (const m of ['press the start button', 'press start', 'wait', 'place menu']) await no('simulate', { script: [m] }, /script\[0\] must be an object/);
});
const name = { do: 'renameNode', id: 'eve', name: 'E' };
async function edited(edits: unknown[]): Promise<Project> { const d = desk(); await d.edit(edits); return d.now; }
const refused = async (e: unknown, re: RegExp) => assert.match(await desk().noEdit([e]), re, JSON.stringify(e));

test('edits: a text, the name of the edit written otherwise or elsewhere', async () => {
  const right = await edited([name]);
  for (const e of [JSON.stringify(name), { ...name, do: 'RenameNode' }, { ...name, do: 'rename_node' }, { ...name, do: 'rename-node' }, { ...name, do: 'renamenode' },
    ...['type', 'action', 'op', 'edit', 'kind'].map(k => ({ [k]: 'renameNode', id: 'eve', name: 'E' })), { type: 'rename_node', id: 'eve', name: 'E' }, { renameNode: { id: 'eve', name: 'E' } }])
    assert.deepEqual(await edited([e]), right, JSON.stringify(e));
  await refused('rename eve', /edits\[0\] must be an object/); await refused('[1]', /edits\[0\] must be an object/);
  await refused({ ...name, do: 'rename' }, /There is no edit "rename"/);
  await refused({ type: 'rename', id: 'eve', name: 'E' }, /edits\[0\]\.do is missing/);
  await refused({ renameNode: { id: 'eve', name: 'E' }, extra: 1 }, /edits\[0\]\.do is missing/);
});
test('the example after a wrong call keeps what was right', async () => {
  const again = async (tool: string, args: object) => JSON.parse(/again like this: (.*)$/.exec(await desk().no(tool, args))![1]!) as Record<string, unknown>;
  assert.deepEqual(await again('check', { visits: true, frm: 1 }), { visits: true });
  assert.deepEqual(await again('check', { visits: 'yes' }), {});
  assert.deepEqual(await again('find', { words: 'blur', max: 'two' }), { words: 'blur' });
  const e = await again('edit', { rev: 'abc', edits: [name] });
  assert.equal(e.rev, 'abc'); assert.deepEqual(e.edits, [name]); assert.equal(e.why, 'Evening starts later');
  const long = await again('edit', { rev: 'abc', edits: Array(9).fill(name), why: 7 }); assert.equal(long.edits, 'as you sent it'); assert.equal(long.why, 'Evening starts later');
  assert.equal(((await again('look', { at: ['root'], from: 1.5 })).at as string[])[0], 'root');
});
test('look: an output by its name, and what there is when nothing is meant', async () => {
  const d = desk(), wall = await d.ok('look', { at: ['output:wall'] });
  for (const at of ['écran Wall', 'screen Wall', 'mur wall']) assert.equal(await d.ok('look', { at: [at] }), `${wall}\nTaken as output:wall.`, at);
  // A node of this name comes first, as it always did; where there is none, the name alone is the output.
  assert.match(await d.ok('look', { at: ['Wall'] }), /## node root\/wall/);
  const bare = empty(); bare.room.outputs.wall = autumn().room.outputs.wall!;
  assert.match(await new Desk(bare).ok('look', { at: ['WALL'] }), /## wall "Wall": screen[^]*\nTaken as output:wall\./);
  for (const at of ['strip Wall', 'écran Mur', 'Nothing']) assert.match(await d.no('look', { at: [at] }), /there is no graph[^]*The outputs of the room: [^\n]*output:wall "Wall"/, at);
  assert.doesNotMatch(await d.no('look', { at: ['root/nothing'] }), /The outputs of the room/);
  assert.match(await d.no('look', { at: ['puck:1'] }), /^There is no puck UI "1": pucks have numbers, their pages have names\. There is: puck:menu "PuckUI"\./);
  assert.match(await new Desk(empty()).no('look', { at: ['puck:2'] }), /There is none yet\./);
  assert.match(await d.no('look', { at: ['puck:pages'] }), /there is no graph/);
});
test('a right call is not touched, and answers as before', async () => {
  const d = desk(), schema = (n: string) => d.tools.list.find(t => t.name === n)!.inputSchema, rev = await d.rev();
  const calls: [string, Record<string, unknown>, RegExp][] = [
    ['look', {}, /^Piece "Autumn table", rev /], ['look', { at: ['root/logic', 'block:quiz'] }, /## node root\/logic "Logic"/], ['look', { at: ['output:wall', 'channel:hour'] }, /## wall "Wall"[^]*## hour/], ['find', { words: 'blur' }, /artlux\//], ['find', { words: 'smooth a value', max: 2 }, /Damper/], ['check', {}, /rev /], ['check', { visits: true }, /REHEARSED:/],
    ['simulate', {}, /Simulated/], ['simulate', { script: [{ place: 1 }, { press: 'puck:menu/start' }, { until: 'root/logic/quiz', within: 20 }, { look: true }] }, /Simulated/], ['simulate', { edits: [name], script: [{ wait: 1 }] }, /with your edits/],
    ['edit', { rev, why: 'x', edits: [name] }, /^Done: 1 edit: renamed root\/eve to "E"\. Now rev \w+\.\nProblems: 0 new, 0 solved, 0 in all\.$/], ['undo', {}, /./],
  ];
  for (const [tool, args, re] of calls) {
    const l = loosen(tool, args, schema(tool)); assert.deepEqual(l, { args, said: [] }, tool); assert.equal(wrong(l.args, schema(tool).properties?.edits ? { type: 'object' } : schema(tool)), null);
    const t = (await d.tools.call(tool, args)).text; assert.match(t, re, tool); assert.doesNotMatch(t, /Taken as/);
  }
});
