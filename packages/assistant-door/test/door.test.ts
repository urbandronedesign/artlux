// The door alone, with tools of its own: no app. What it does with a whole piece is in tests/interactive/app-assistant.test.ts.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { HOST, MAX_MESSAGE, MODERN, openDoor, PATH, toolName } from '../src/index.ts';
import type { Client, Door, Tools } from '../src/index.ts';

const open: Door[] = [];
afterEach(() => { for (const d of open.splice(0)) d.close(); });
const KEY = 'a'.repeat(43), info = (name: string) => ({ info: { name, title: name.toUpperCase(), version: '1.2.3' }, instructions: `words of ${name}` });
const tools: Tools = { list: [{ name: 'say_it', description: 'd', inputSchema: { type: 'object' } }], call: async (name, args) => ({ text: `${name} ${JSON.stringify(args)}`, isError: false }) };
async function door(key = KEY, name = 'one', heard: (c: Client) => void = () => {}) { const d = await openDoor({ about: info(name), keyAt: `In ${name}: Key`, key, port: 0, heard: c => { heard(c); return null; }, tools: async () => tools }); open.push(d); return d; }
/** Not `fetch`: that one does not let us lie about Host and Origin. */
const ask = (d: Door, body: unknown, headers: Record<string, string> = {}, more: { path?: string; method?: string } = {}) => new Promise<{ status: number; body: any }>((done, fail) => {
  const text = typeof body === 'string' ? body : JSON.stringify(body), q = request({ host: HOST, port: d.port, path: PATH, method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}`, ...headers }, ...more }, r => { let t = ''; r.on('data', x => { t += x; }); r.on('end', () => done({ status: r.statusCode!, body: t ? JSON.parse(t) : null })); });
  q.on('error', fail); q.end(text);
});
const hello = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', clientInfo: { name: 'x' } } };

test('each door says who answers, and keeps nothing of the other', async () => {
  const other = 'b'.repeat(43), a = await door(), b = await door(other, 'two'), r = (await ask(a, hello)).body.result, s = (await ask(b, hello, { Authorization: `Bearer ${other}` })).body.result;
  assert.deepEqual([r.serverInfo.name, r.instructions], ['one', 'words of one']); assert.deepEqual([s.serverInfo.title, s.instructions], ['TWO', 'words of two']);
  const no = await ask(b, hello); assert.equal(no.status, 401); assert.match(no.body.error.message, /In two: Key/); assert.doesNotMatch(JSON.stringify(no.body), /bbb/);
});
test('no key, no answer; and never for a web page or another name of this PC', async () => {
  let heard = 0; const d = await door(KEY, 'one', () => { heard++; });
  for (const h of ['', 'Bearer', `Bearer ${KEY}x`, `Basic ${KEY}`, KEY]) assert.equal((await ask(d, hello, { Authorization: h })).status, 401, h);
  for (const Origin of ['https://evil.example', 'null', '', `http://${HOST}:${d.port}`]) assert.equal((await ask(d, hello, { Origin })).status, 403, Origin);
  for (const Host of ['evil.example', `localhost:${d.port}`, HOST]) assert.equal((await ask(d, hello, { Host })).status, 403, Host);
  assert.equal((await ask(d, hello, { Authorization: '' }, { path: '/other' })).status, 401, 'the key comes before the path');
  assert.equal(heard, 0);
});
test('what is not a request of MCP', async () => {
  const d = await door();
  assert.equal((await ask(d, hello, {}, { path: '/other' })).status, 404); assert.equal((await ask(d, '', {}, { method: 'GET' })).status, 405); assert.equal((await ask(d, hello, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await ask(d, '{')).status, 400); assert.equal((await ask(d, `"${'x'.repeat(MAX_MESSAGE)}"`)).status, 413);
});
test('a tool is called, in both ages of the protocol', async () => {
  const d = await door(), old = await ask(d, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'functions.SayIt', arguments: { a: 1 } } });
  assert.equal(old.body.result.content[0].text, 'say_it {"a":1}');
  const meta = { _meta: { 'io.modelcontextprotocol/protocolVersion': MODERN, 'io.modelcontextprotocol/clientCapabilities': {} } }, list = await ask(d, { jsonrpc: '2.0', id: 3, method: 'tools/list', params: meta }, { 'MCP-Protocol-Version': MODERN, 'Mcp-Method': 'tools/list' });
  assert.equal(list.body.result.tools[0].name, 'say_it'); assert.equal((await ask(d, { jsonrpc: '2.0', id: 3, method: 'tools/list', params: meta }, { 'MCP-Protocol-Version': MODERN, 'Mcp-Method': 'ping' })).status, 400, 'header and body differ');
});
test('a name that could be two tools is none', () => { assert.equal(toolName('mcp__x__look', ['look', 'find']), 'look'); assert.equal(toolName('ab', ['a_b', 'a-b']), undefined); });
