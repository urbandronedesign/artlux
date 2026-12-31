import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEdits } from '@artlux/ix-project';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { apart } from '@artlux/ix-mcp';
import { addressOf, createCheck, farmHost, farmOf, Trouble, wordsOf } from '../src/index.ts';
import { namesSaid } from '../src/loop.ts';

test('an address, as a person writes it', () => {
  const ok = (s: string) => { const r = addressOf(s); assert.ok(r.ok, s); return r.url; }, no = (s: string) => { const r = addressOf(s); assert.ok(!r.ok, s); return r.reason; };
  assert.equal(ok('127.0.0.1:4000'), 'http://127.0.0.1:4000/v1'); assert.equal(ok(' http://localhost:11434/v1/ '), 'http://localhost:11434/v1'); assert.equal(ok('https://example.org/api/v1/chat/completions'), 'https://example.org/api/v1');
  assert.match(no('http://example.org'), /https/); assert.match(no('http://8.8.8.8:4000'), /https/); assert.match(no('https://a:b@example.org'), /password/); no(''); no('file:///c:/x'); no('http://'); no('javascript:alert(1)');
  // Only the IP address, or the name of a PC: the port of a LlmOnLan. What says its port or its way keeps it.
  assert.equal(ok('192.168.1.20'), 'http://192.168.1.20:4000/v1'); assert.equal(ok(' studio-pc '), 'http://studio-pc:4000/v1'); assert.equal(ok('10.0.0.4/v1'), 'http://10.0.0.4:4000/v1'); assert.equal(ok('192.168.1.20:80'), 'http://192.168.1.20/v1'); assert.equal(ok('http://192.168.1.20/v1'), 'http://192.168.1.20/v1'); assert.match(no('8.8.8.8'), /https/);
  for (const s of ['192.168.1.20', '192.168.1.20:4000', 'http://192.168.1.20', 'http://192.168.1.20:4000/v1']) assert.equal(farmHost(s), '192.168.1.20', s);
  assert.equal(farmHost('[fd00::1]'), '[fd00::1]'); for (const s of ['', '192.168.1.20:11434', '192.168.1.20:80', 'https://192.168.1.20', '8.8.8.8', '192.168.1.20/other']) assert.equal(farmHost(s), null, s);
});
test('a farm on the network: only its name, its port and its models are taken, and the address is the one it spoke from', () => {
  const s = { v: 1, id: 'x', name: 'Class\u202e\n<b>', proxyPort: 4000, openaiBaseUrl: 'http://evil.example/v1', requiresKey: true, models: [{ id: 'small' }, { id: 'big', default: true }, { id: 'a b"c' }], healthy: true, backend: { contextPerSlot: 65536 } };
  assert.deepEqual(farmOf(JSON.stringify(s), '127.0.0.1'), { name: 'Class <b>', url: 'http://127.0.0.1:4000/v1', models: ['big', 'small'], locked: true, room: 65536, healthy: true });
  for (const bad of ['', '[]', 'null', '{"v":2}', JSON.stringify({ ...s, proxyPort: 99999 }), JSON.stringify({ ...s, models: [] }), 'x'.repeat(70_000)]) assert.equal(farmOf(bad, '127.0.0.1'), null);
  assert.equal(farmOf(JSON.stringify(s), '8.8.8.8'), null);
  const real = farmOf(JSON.stringify({ ...s, models: [{ id: 'assistant', underlying: 'C:\\models\\Big One-Q4.gguf' }, { id: 'same', underlying: 'same' }], capacity: { slots: 2, busy: 2, queued: 1, clients: ['x'] } }), '127.0.0.1')!; assert.deepEqual([real.real, real.full, real.waiting], [{ assistant: 'Big One-Q4' }, true, 1]);
  for (const odd of [{ capacity: 'x' }, { capacity: { slots: -1, busy: {} } }, { models: [{ id: 'a', underlying: 7 }] }]) assert.equal(farmOf(JSON.stringify({ ...s, ...odd }), '127.0.0.1')!.full, undefined);
  // Another port could be any service: only a test may use one. And of the keys that a beacon carries, none is kept.
  const other = JSON.stringify({ ...s, proxyPort: 4001, imageKey: 'sk-of-another', services: { image: { key: 'sk-of-another', url: 'http://10.0.0.1:1' } } }); assert.equal(farmOf(other, '127.0.0.1'), null); assert.ok(!JSON.stringify(farmOf(other, '127.0.0.1', null)).match(/sk-|10\.0/));
});
test('every trouble has words', () => { for (const c of ['offline', 'no-answer', 'key', 'no-model', 'no-tools', 'too-long', 'busy', 'money', 'server', 'cut', 'odd', 'refused', 'far', 'small'] as const) { assert.match(wordsOf(new Trouble(c), 'The model'), /^[A-Z].*[.?]$/); const fr = wordsOf(new Trouble(c), 'Le modèle', 'fr'); assert.match(fr, /^\p{Lu}.*[.?]$/u); assert.notEqual(fr, wordsOf(new Trouble(c), 'Le modèle')); } });
test('a proposal is tried before a person sees it', async () => {
  const check = createCheck(apart(new URL('../../ix-mcp/src/worker.ts', import.meta.url))), was = autumn(), to = (edits: Edit[]): Project => { const r = applyEdits(was, edits, libraryPins); assert.ok(r.ok, JSON.stringify(r)); return r.project; };
  assert.equal(await check(was, was, []), null);
  assert.equal(await check(was, to([{ do: 'renameNode', graph: 'root', id: 'eve', name: 'Evening' }]), []), null);
  assert.match((await check(was, to([{ do: 'setSetting', graph: 'root', id: 'sea', name: 'File', value: 'assets/none.mp4' }]), ['assets/none.mp4']))!, /new error/);
  // What a visit says, as ix-mcp writes it: a stop, a new fault, and one that was there before.
  const says = (now: string, before = '') => createCheck(async p => (p === was ? before : now)), other = to([{ do: 'renameNode', graph: 'root', id: 'eve', name: 'Evening' }]), faults = (...l: string[]) => ['0.0 s: begins', 'problems while it played:', ...l].join('\n');
  assert.match((await says('2.0 s: STOPPED: it takes too long. What follows is not played.')(was, other, []))!, /to its end with it: it takes too long/);
  assert.match((await says(faults('error: a', 'error: b'), faults('error: a'))(was, other, []))!, /^while a visit plays: error: b$/); assert.equal(await says(faults('error: a'), faults('error: a'))(was, other, []), null);
  assert.match((await createCheck(async () => { throw new Error('too large'); })(was, other, []))!, /too large/);
});
test('the names that a person gives to screens and strips are heard, and what is no name is not', () => {
  for (const [t, n] of [['J’ai un écran Mur et un ruban de LED Ruban avec 60 points.', ['Mur', 'Ruban']], ['I have two screens Left and Right, a LED strip Edge with 60 lights', ['Left', 'Right', 'Edge']], ['Ich habe einen Bildschirm Halle und einen LED-Streifen Rand', ['Halle', 'Rand']], ['a screen called "Hall"', ['Hall']], ['Screen Hall shows rain. Écran Mur. Strip Edge glows.', ['Hall', 'Mur', 'Edge']], ['The screen shows Rain, the LED strip is red. Put it on the screen.', []]] as const) assert.deepEqual(namesSaid(t), n, t);
});
