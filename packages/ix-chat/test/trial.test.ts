// The trial itself is tried: a model that does it right is counted as right, one that does nothing or something else is not. So a bad number is the model's, and not that of the trial.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tryWish, unloader } from '../bin/trial.ts';
import { firstPiece, FRESH, WISHES } from '../bin/wishes.ts';
import { libraryPins } from '@artlux/ix-contracts';
import { apart } from '@artlux/ix-mcp';
import { checkProject } from '@artlux/ix-project';
import { createCheck } from '../src/index.ts';
import { falseModel } from './false-model.ts';
import type { Answer } from './false-model.ts';

const m = { graph: 'root', node: 'logic' }, set = (id: string, name: string, input: unknown) => ({ do: 'setInput', id, name, input }), arrow = (id: string, from: string, to: string, when: object, before?: string) => ({ do: 'addArrow', machine: m, arrow: { id, from, to, when }, ...(before && { before }) });
const FRESH_RIGHT: (object[] | string)[] = [
  [{ do: 'addBlock', name: 'Attract', play: true }, set('attract_2', 'Title', 'Thank you for coming'), { do: 'changeArrow', machine: m, id: 'back', change: { to: 'attract_2' } }, arrow('end', 'attract_2', 'attract', { after: 10_000 })],
  [set('film', 'Ground', { r: 0.02, g: 0.05, b: 0.3 })],
  [{ do: 'addNode', id: 'hand', node: { use: 'artlux/puck@1' } }, arrow('put', 'attract', 'film', { word: 'placed' }), { do: 'connect', from: ['hand', 'Placed'], to: ['logic', 'placed'] }],
  'Go to Content and bring it in from this computer.', [{ do: 'removeArrow', machine: m, id: 'back' }],
];
/** One right answer to each wish. */
const RIGHT: (object[] | string)[] = [
  [{ do: 'addBlock', name: 'Quiz', play: true }, { do: 'changeArrow', machine: m, id: 'back', change: { to: 'quiz' } }, arrow('end', 'quiz', 'attract', { block: 'finished' })],
  [{ do: 'addBlock', name: 'Quiz', play: true }, { do: 'changeArrow', machine: m, id: 'back', change: { to: 'quiz' } }, arrow('end', 'quiz', 'attract', { block: 'finished' }), ...[1, 2, 3].map(n => set('quiz', `Question ${n}`, `La mer ${n} ?`))],
  [set('film', 'Title', 'The sea at night')], [set('film', 'Title for', 10)], [set('attract', 'Colour', { r: 1, g: 0.9, b: 0.1 })], [set('attract', 'Title', 'Come and play')],
  [{ do: 'addState', machine: m, id: 'pause', state: { name: 'Pause' } }, { do: 'changeArrow', machine: m, id: 'back', change: { to: 'pause' } }, arrow('on', 'pause', 'attract', { after: 5000 })], [arrow('idle', 'film', 'attract', { after: 60_000 })],
  [{ do: 'addBlock', name: 'Slides', play: true }, { do: 'changeArrow', machine: m, id: 'go', change: { to: 'slides' } }, arrow('on', 'slides', 'film', { block: 'finished' })],
  [arrow('home', 'film', 'attract', { word: 'home' }), { do: 'connect', from: ['menu', 'Back'], to: ['logic', 'home'] }],
  [{ do: 'setOutput', id: 'strip', output: { kind: 'strip', name: 'Strip', count: 60, host: '127.0.0.1', universe: 0, channel: 1, order: 'grb', protocol: 'artnet' } }, { do: 'addNode', id: 'lights', node: { use: 'artlux/led-strip@1', set: { Output: 'strip' }, in: { Colour: { value: { r: 0, g: 0.1, b: 1 } } } } }],
  [{ do: 'addRecipe', name: 'A 3D scene on a screen, with nodes' }, { do: 'connect', from: ['view', 'Picture'], to: ['wall', 'Picture'] }, { do: 'removeNode', id: 'wall2' }], [{ do: 'renameNode', id: 'film', name: 'Ocean' }], [{ do: 'removeState', machine: m, id: 'film' }], [arrow('self', 'attract', 'film', { after: 20_000 })],
  'It calls people, then it plays a film.', 'Parce que le film est fini.', 'You do that with the button Save.', 'You do that on the page Outputs.', 'I cannot touch your files.',
];
test('the piece of the trial is a sound one', async () => { const p = await firstPiece(); assert.deepEqual(checkProject(p, libraryPins).filter(x => x.level === 'error'), []); assert.deepEqual(Object.keys(p.root.nodes).sort(), ['attract', 'film', 'logic', 'menu', 'table', 'wall']); assert.equal(WISHES.length, 20); });
// What is counted is tried here, not how fast the PC is: a busy one needs more than the 6 s that the app gives a visit, and a right answer was then refused.
const visit = apart(new URL('../../ix-mcp/src/worker.ts', import.meta.url)), check = createCheck((p, script, o) => visit(p, script, { ...o, maxMs: 60_000 }));
test('what is right is counted as right, and a wrong answer is not', async () => {
  for (const [i, w] of [...WISHES, ...FRESH].entries()) {
    const right = [...RIGHT, ...FRESH_RIGHT][i]!, good = (a: object[] | string, n: boolean): Answer => (typeof a === 'string' ? { text: a } : n ? { text: 'So.' } : { calls: [{ name: 'edit', args: { why: 'x', edits: a } }] });
    // First something else, then the right one: it is right at the second attempt.
    const s = await falseModel(q => { const n = q.messages.at(-1).role === 'tool', said = JSON.stringify(q.messages).includes('No, not like this'); return said ? good(right, n) : typeof right === 'string' ? good([set('film', 'Seconds', 3)], n) : { text: 'I can do that, wait for me.' }; });
    const r = await tryWish({ kind: 'openai', url: s.url, model: 'false' }, w, { check }); s.stop();
    // A proposal that nobody wanted cannot be taken back by words.
    assert.equal(r.at, typeof right === 'string' ? 0 : 2, `${i + 1} ${w.say}: ${JSON.stringify(r)}`);
    if (typeof right === 'string') { const t = await falseModel(() => ({ text: right })), x = await tryWish({ kind: 'openai', url: t.url, model: 'false' }, w, { check }); t.stop(); assert.equal(x.at, 1, w.say); }
  }
});
test('a model that was loaded for the trial is taken off the card again, and one that was there is left alone', async () => {
  let on: string[] = ['theirs']; const got: unknown[] = [], s = createServer((q, r) => { let t = ''; q.on('data', d => { t += d; }).on('end', () => { if (q.url === '/api/generate') { got.push(JSON.parse(t)); on = on.filter(m => m !== 'mine'); } r.end(JSON.stringify({ models: on.map(name => ({ name })) })); }); });
  await new Promise<void>(ok => s.listen(0, '127.0.0.1', ok)); const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}/v1`;
  assert.equal(await unloader(url, 'theirs'), null); const off = await unloader(url, 'mine'); on.push('mine'); assert.equal(await off!(), true); assert.deepEqual(got, [{ model: 'mine', keep_alive: 0 }]); assert.deepEqual(on, ['theirs']); s.closeAllConnections(); s.close();
  assert.equal(await unloader('http://127.0.0.1:1/v1', 'x'), null);
});
