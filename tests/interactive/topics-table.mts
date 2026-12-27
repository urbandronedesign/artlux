// Two pucks through the MCP, as an assistant builds them: one shows cards, the other a ring of topics with drawings of the project. Then looked at with the pucks, and tried. node tests/interactive/topics-table.mts [--out <folder>]
import assert from 'node:assert/strict';
import { openClient } from './eyes-client.mts';

const c = openClient('Topics'), svg = (d: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#0a7" d="${d}"/></svg>`);
try {
  await c.ask('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'topics-test', version: '1' } });
  const found = await c.call('find', { words: 'round buttons with icons to choose a topic' }); assert.match(found.text, /ButtonRing/);
  c.put('assets/fish.svg', svg('M2 12c4-7 11-7 15-1l5-4v10l-5-4c-4 6-11 6-15-1z')); c.put('assets/leaf.svg', svg('M4 20C3 9 9 3 21 3c0 12-6 18-15 16l-1 2z'));
  const made = await c.edit('Topics around puck 2, a card beside puck 1', [
    { do: 'setOutput', id: 'table', output: { kind: 'table', name: 'Table', widthMm: 1660, heightMm: 930 } },
    { do: 'addNode', graph: 'root', id: 'table', node: { use: 'artlux/table@1', set: { Output: 'table' } } },
    { do: 'makePuck', puck: 1, name: 'Story', things: [{ use: 'card', name: 'The lake', in: { Text: { value: 'In spring the water is high. The fish come to the reeds.' } }, Side: 'Right', Look: 'Light', 'Title Letters': 8, 'Text Letters': 5.5 }], set: { Faces: 'South' } },
    { do: 'makePuck', puck: 2, name: 'Topics', things: [{ use: 'button-ring', name: 'Ring', items: ['Fish', 'Plants', 'Wind', 'Boats', 'People'], icons: ['assets/fish.svg', 'assets/leaf.svg', 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h7a3 3 0 1 1-3 3', 'M2 15h20l-3 6H5zM11 2v11H4zM13 5v8h7z', 'Person'], words: ['Poissons', 'Plantes', 'Vent', 'Bateaux', 'Habitants'], Tap: 'Choose or let go' }], set: { Faces: 'South' } }]);
  assert.doesNotMatch(made.text, /LOOKS WRONG/); console.log(made.text.split('\n').filter(l => /measured/.test(l)).join('\n'));
  const both = [{ place: 1, at: [500, 465] }, { place: 2, at: [1150, 465] }], tap = { press: 'puck:topics/ring/Plants' };
  await c.call('see', { script: [...both, { wait: 1 }, { look: true }], output: 'table', width: 1280, pucks: true }); await c.call('see', { script: [...both, { wait: 0.5 }, tap, { wait: 1 }, { look: true }], output: 'table', width: 1280, pucks: true });
  const t = await c.call('simulate', { script: [{ place: 2 }, tap, { wait: 0.2 }, { values: ['puck:topics/ring'] }, tap, { wait: 0.2 }, { values: ['puck:topics/ring'] }] }); assert.match(t.text, /Plants/); console.log(t.text.slice(0, 900));
  console.log(c.table.join('\n'));
} finally { await c.end(); }
