// Whoever is at an address in the network may send what they like, and as much: the app stays alive, and small.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { ask, bodyOf, createTalk, listModels, reach, Trouble } from '../src/index.ts';
/** Processor time of this process, in ms: what others do on the PC does not count, slow code does. */
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

const q = { system: 's', tools: [], turns: [{ who: 'person' as const, text: 'x' }] };
async function at<T>(answer: (r: ServerResponse) => void, use: (url: string) => Promise<T>): Promise<{ sent: () => number; error: unknown; still: number }> {
  let bytes = 0; const s = createServer((x, r) => { const w = r.write.bind(r); r.write = ((b: string | Buffer) => { bytes += b.length; return w(b); }) as typeof r.write; x.resume(); answer(r); });
  await new Promise<void>(ok => s.listen(0, '127.0.0.1', ok));
  let still = 0, last = cpu(), error: unknown; /* The longest work between two beats, in processor time: a stall that others make does not count. */ const beat = setInterval(() => { const t = cpu(); still = Math.max(still, t - last); last = t; }, 5);
  try { await use(`http://127.0.0.1:${(s.address() as AddressInfo).port}/v1`); } catch (e) { error = e; }
  await new Promise(ok => setTimeout(ok, 10)); clearInterval(beat); s.closeAllConnections(); s.close();
  return { sent: () => bytes, error, still };
}
const head = (r: ServerResponse, status: number, type: string) => r.writeHead(status, { 'content-type': type });
/** Sends until nobody listens any more. */
const forEver = (r: ServerResponse) => { const b = Buffer.alloc(1 << 18, 32), go = () => { while (!r.destroyed && r.write(b)); }; r.on('drain', go); go(); };
const says = (e: unknown, code: string) => { assert.ok(e instanceof Trouble, String(e)); assert.equal(e.code, code); };

test('a list, a complaint and an answer without end are cut off, not collected', async () => {
  const model = (url: string) => ({ kind: 'openai' as const, url, model: 'm' });
  const list = await at(r => { head(r, 200, 'application/json'); forEver(r); }, url => listModels({ kind: 'openai', url })); says(list.error, 'odd'); assert.ok(list.sent() < 30e6, String(list.sent()));
  for (const status of [500, 404]) { const x = await at(r => { head(r, status, 'text/plain'); forEver(r); }, url => ask(model(url), q)); assert.ok(x.error instanceof Trouble); assert.ok(x.sent() < 30e6, String(x.sent())); }
  assert.deepEqual(await bodyOf(new Response('é'.repeat(10)), 100), { text: 'é'.repeat(10), whole: true }); assert.deepEqual(await bodyOf(new Response('abcdef'), 3), { text: 'abc', whole: false });
});
test('words that are made to be slow do not hold the app', async () => {
  const words = await at(r => { head(r, 500, 'text/plain'); r.end(`tool ${'require '.repeat(100_000)}`); }, url => listModels({ kind: 'openai', url })); says(words.error, 'server'); assert.ok(words.still < 500, `${words.still} ms`);
  const calls = await at(r => { head(r, 200, 'text/event-stream'); r.end(Array.from({ length: 20_000 }, (_, i) => `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: i, id: `i${i}`, function: { name: 'x' } }] } }] })}\n\n`).join('')); }, url => ask({ kind: 'openai', url, model: 'm' }, q)); says(calls.error, 'odd'); assert.ok(calls.still < 500, `${calls.still} ms`);
  const talk = createTalk({ model: { kind: 'openai', url: 'x', model: 'm' }, system: '', tools: async () => ({ list: [], call: async () => ({ text: '', isError: false }) }) as never, ask: async () => ({ text: `\`\`\`${'a'.repeat(200_000)}`, calls: [], end: 'done', size: 1 }) } as never), t = cpu();
  await talk.say('x'); assert.ok(cpu() - t < 500);
});
test('http:// goes to this network only, and to the address that was looked at', async () => {
  const at = (...l: string[]) => async () => l.map(address => ({ address })), far = (p: Promise<unknown>) => assert.rejects(p, (e: unknown) => e instanceof Trouble && e.code === 'far');
  assert.equal(await reach('http://box:4000/v1', undefined, at('fe80::1', '192.168.7.7')), 'http://192.168.7.7:4000/v1'); assert.equal(await reach('http://localhost:1/v1'), 'http://localhost:1/v1'); assert.equal(await reach('https://example.org/v1', undefined, at('8.8.8.8')), 'https://example.org/v1');
  await far(reach('http://box.lan:4000/v1', undefined, at('8.8.8.8'))); assert.equal(await reach('http://box:4000/v1', undefined, at('8.8.8.8', '192.168.7.7')), 'http://192.168.7.7:4000/v1'); assert.equal(await reach('http://box:4000/v1', undefined, at('fd00::7')), 'http://[fd00::7]:4000/v1'); await far(reach('http://box:4000/v1', undefined, at('fe80::1%12'))); await far(reach('http://8.8.8.8/v1')); await far(reach('http://box/v1', undefined, at()));
});
test('a key that the other side repeats is not shown', async () => {
  const x = await at(r => { head(r, 200, 'text/event-stream'); r.end('event: error\ndata: {"type":"error","error":{"type":"api_error","message":"bad key sk-one-two"}}\n\n'); }, url => ask({ kind: 'claude', url, model: 'claude-opus-5-6', key: 'sk-one-two' }, q)); assert.ok(x.error instanceof Trouble); assert.doesNotMatch(x.error.detail, /sk-one/); assert.match(x.error.detail, /bad key/);
});
test('arguments that are nested without end are not run', async () => {
  const deep = `{"a":${'['.repeat(5000)}${']'.repeat(5000)}}`, x: { calls?: { broken?: string }[] } = {};
  const e = await at(r => { head(r, 200, 'text/event-stream'); r.end(`data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'a', function: { name: 'edit', arguments: deep } }] }, finish_reason: 'tool_calls' }] })}\n\ndata: [DONE]\n\n`); }, async url => { Object.assign(x, await ask({ kind: 'openai', url, model: 'm' }, q)); }); assert.equal(e.error, undefined); assert.ok(x.calls![0]!.broken);
});
