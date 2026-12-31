// A block that a state plays gives its picture through the Automata: its own output has no wire, and that is right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loose } from '../src/loose.ts';
import { Desk, empty } from './help.ts';

const told = (d: Desk) => [...loose(d.now).values()].join('\n'), steps = { graph: 'root', node: 'steps' };
const play = (state: string, block: string | null) => ({ do: 'changeState', machine: steps, id: state, change: { play: block } });
async function twoScreens(): Promise<Desk> { const d = new Desk(empty()); const t = await d.edit([{ do: 'addRecipe', name: 'Screens one after the other' }]); assert.doesNotMatch(t, /goes nowhere/); return d; }

test('a played block is not told, by one state or several; the Automata is, when its own picture is not wired', async () => {
  const d = await twoScreens();
  assert.doesNotMatch(told(d), /goes nowhere/);
  const u = await d.edit([{ do: 'disconnect', from: 'steps.Wall', to: 'wall.Picture' }]);
  assert.match(u, /\(root\/steps\) goes nowhere/); assert.doesNotMatch(u, /root\/(hello|more)\) goes nowhere/);
  // "more" is played by two states now, "hello" by none.
  await d.edit([play('first', 'more')]);
  assert.match(told(d), /root\/hello\) goes nowhere/); assert.doesNotMatch(told(d), /root\/more\) goes nowhere/);
});
test('a block that nobody plays is told, and the same holds inside a block', async () => {
  const d = await twoScreens();
  const t = await d.edit([play('second', null)]);
  assert.match(t, /"Wall" of "More" \(root\/more\) goes nowhere/); assert.doesNotMatch(t, /root\/hello\) goes nowhere/);
  await d.edit([play('second', 'more'), { do: 'makeBlock', name: 'Show', nodes: ['steps', 'hello', 'more'] }]);
  assert.doesNotMatch(told(d), /goes nowhere/);
});
