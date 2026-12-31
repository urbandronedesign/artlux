import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { MODERN, serve } from '../src/index.ts';
import type { Transport } from '../src/index.ts';
import { big } from './big.ts';
import { Desk } from './help.ts';

const META = { 'io.modelcontextprotocol/protocolVersion': MODERN, 'io.modelcontextprotocol/clientCapabilities': {} };
class Line implements Transport {
  hear: (t: string) => void = () => {}; out: any[] = []; server;
  constructor(d = new Desk(autumn())) { this.server = serve(d.tools, this); }
  send(t: string) { assert.ok(!t.includes('\n')); this.out.push(JSON.parse(t)); }
  onMessage(f: (t: string) => void) { this.hear = f; }
  async raw(t: string) { const n = this.out.length; this.hear(t); for (const end = performance.now() + 30_000; this.out.length === n && performance.now() < end;) await new Promise(r => setTimeout(r, 2)); return this.out[n]; }
  ask(id: unknown, method: string, params?: object) { return this.raw(JSON.stringify({ jsonrpc: '2.0', id, method, ...(params && { params }) })); }
}
test('the version of 2026-07-28: no handshake, each request carries its version', async () => {
  const l = new Line(), d = await l.ask('a', 'server/discover', { _meta: META });
  assert.equal(d.id, 'a'); assert.deepEqual(d.result.supportedVersions, [MODERN]); assert.equal(d.result.resultType, 'complete'); assert.deepEqual(d.result.capabilities, { tools: {} }); assert.equal(d.result._meta['io.modelcontextprotocol/serverInfo'].name, 'artlux-interactive'); assert.match(d.result.instructions, /BLOCKS/);
  const t = await l.ask(1, 'tools/list', { _meta: META }); assert.deepEqual(t.result.tools.map((x: any) => x.name), ['look', 'find', 'edit', 'write_code', 'check', 'simulate', 'undo']); assert.ok(t.result.ttlMs > 0); assert.equal(t.result.cacheScope, 'private');
  const c = await l.ask(2, 'tools/call', { _meta: META, name: 'check', arguments: {} }); assert.equal(c.result.isError, false); assert.equal(c.result.resultType, 'complete'); assert.match(c.result.content[0].text, /No problem found/);
  const old = await l.ask(3, 'tools/list', { _meta: { ...META, 'io.modelcontextprotocol/protocolVersion': '2030-01-01' } }); assert.equal(old.error.code, -32022); assert.deepEqual(old.error.data, { supported: [MODERN], requested: '2030-01-01' });
  assert.equal((await l.ask(4, 'tools/list', { _meta: { 'io.modelcontextprotocol/protocolVersion': MODERN } })).error.code, -32602); assert.equal((await l.ask(5, 'ping', { _meta: META })).error.code, -32601); assert.equal((await l.ask(6, 'initialize', { _meta: META })).error.code, -32601);
});
test('the versions before it: initialize first', async () => {
  const l = new Line(); assert.equal((await l.ask(0, 'tools/list')).error.code, -32602); assert.deepEqual((await l.ask(1, 'ping')).result, {});
  const i = await l.ask(2, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } }); assert.equal(i.result.protocolVersion, '2025-06-18'); assert.equal(i.result.serverInfo.name, 'artlux-interactive'); assert.ok(i.result.instructions);
  assert.equal((await new Line().ask(1, 'initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion, '2025-11-25');
  const n = l.out.length; l.hear('{"jsonrpc":"2.0","method":"notifications/initialized"}'); await new Promise(r => setTimeout(r, 10)); assert.equal(l.out.length, n, 'a notification has no answer');
  const t = await l.ask(3, 'tools/list'); assert.equal(t.result.tools.length, 7); assert.equal(t.result.resultType, undefined);
  const bad = await l.ask(4, 'tools/call', { name: 'look', arguments: { at: ['root/x'] } }); assert.equal(bad.result.isError, true); assert.match(bad.result.content[0].text, /no node "x"/);
  assert.equal((await l.ask(5, 'tools/call', { name: 'look' })).result.isError, false); assert.equal((await l.ask(50, 'tools/call', { name: 'functions.Look' })).result.isError, false, 'the same tool, written otherwise');
  assert.equal((await l.ask(6, 'tools/call', { name: 'delete_all' })).error.code, -32602); assert.equal((await l.ask(7, 'tools/call', {})).error.code, -32602); assert.equal((await l.ask(8, 'resources/list')).error.code, -32601);
});
test('what is not a message is answered with its error, and the next one works', async () => {
  const l = new Line();
  for (const [t, code] of [['{', -32700], ['[]', -32600], ['3', -32600], ['{"id":1,"method":"ping"}', -32600], ['{"jsonrpc":"2.0","id":null,"method":"ping"}', -32600], ['{"jsonrpc":"2.0","id":1.5,"method":"ping"}', -32600], ['{"jsonrpc":"2.0","id":1,"method":7}', -32600], ['{"jsonrpc":"2.0","id":1,"method":"ping","params":[]}', -32600], [`"${'x'.repeat(2_000_001)}"`, -32600]] as const) assert.equal((await l.raw(t)).error.code, code, t.slice(0, 60));
  const n = l.out.length; l.hear('{"jsonrpc":"2.0","id":9,"result":{}}'); await new Promise(r => setTimeout(r, 5)); assert.equal(l.out.length, n);
  assert.deepEqual((await l.ask(9, 'ping')).result, {});
});
test('a cancelled request gets no answer; an id in use is refused; too many wait', async () => {
  const l = new Line(new Desk(big(10))), call = (id: number) => JSON.stringify({ jsonrpc: '2.0', id, method: 'tools/call', params: { _meta: META, name: 'simulate', arguments: { script: [{ wait: 600 }] } } });
  l.hear(call(1)); assert.match((await l.raw(call(1))).error.message, /still in use/);
  for (let i = 2; i <= 32; i++) l.hear(call(i)); assert.equal((await l.raw(call(33))).error.code, -32603);
  for (let i = 1; i <= 32; i++) l.hear(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: i } }));
  await new Promise(r => setTimeout(r, 200));
  // On a busy PC the cancelled ones need longer to stop: asked again until there is room, 10 s at most.
  let id = 40, c = await l.ask(id, 'tools/call', { _meta: META, name: 'check' }); while (c.error?.code === -32603 && id < 90) { await new Promise(r => setTimeout(r, 200)); c = await l.ask(++id, 'tools/call', { _meta: META, name: 'check' }); }
  assert.equal(c.id, id); assert.equal(c.result.isError, false); assert.deepEqual(l.out.map(x => x.id).filter(x => (x as number) < 40), [1, 33]);
});
