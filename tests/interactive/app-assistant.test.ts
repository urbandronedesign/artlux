// The door for an assistant and what it does with a piece, over real HTTP, with a false window: no Electron, a random port, a file of its own for the key.
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { createServer, request } from 'node:http';
import { connect } from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, test } from 'node:test';
import type { Project } from '../../packages/ix-contracts/src/index.ts';
import { autumn } from '../../packages/ix-contracts/src/fixtures.ts';
import { applyEdits, createHistory, did, undo } from '../../packages/ix-project/src/index.ts';
import type { History } from '../../packages/ix-project/src/index.ts';
import { hasFile } from '../../packages/ix-files/src/index.ts';
import { libraryPins } from '../../packages/ix-contracts/src/index.ts';
import { playFrame, startPlay } from '../../packages/ix-play/src/index.ts';
import { createAssistant } from '../../src/interactive/main/assistant.ts';
import type { TryCode } from '../../packages/ix-mcp/src/index.ts';
import type { AssistantNow } from '../../src/interactive/preload/assistant.ts';
import { createDesk, difference } from '../../src/interactive/renderer/proposal.ts';

const V = '2026-07-28', META = 'io.modelcontextprotocol/', tmp = await mkdtemp(join(tmpdir(), 'ix-assistant-'));
/** A test that fails must not leave its door open: the run would never end. */
const doors: { stop(): void }[] = [];
afterEach(() => { for (const d of doors.splice(0)) d.stop(); });
after(() => rm(tmp, { recursive: true, force: true }));
type Reply = { status: number; body: any; headers: Record<string, unknown> };
/** The app has one fixed port, and it may be in use by the app of whoever runs this. Free ones for the tests, each used once. */
const ports: number[] = [];
{ const held = await Promise.all(Array.from({ length: 80 }, () => new Promise<ReturnType<typeof createServer>>(r => { const x = createServer(); x.listen(0, '127.0.0.1', () => r(x)); }))); for (const x of held) ports.push((x.address() as { port: number }).port); await Promise.all(held.map(x => new Promise(r => x.close(r)))); }
/** Not `fetch`: that one does not let us lie about Host and Origin. */
const http = (port: number, headers: Record<string, string>, body?: string | Buffer, o: { method?: string; path?: string } = {}) => new Promise<Reply>((res, rej) => {
  const q = request({ host: '127.0.0.1', port, method: o.method ?? 'POST', path: o.path ?? '/mcp', headers, agent: false }, r => { let t = ''; r.setEncoding('utf8').on('data', d => { t += d; }).on('end', () => res({ status: r.statusCode!, body: t ? JSON.parse(t) : null, headers: r.headers })); });
  q.on('error', rej); q.end(body);
});

let files = 0;
const keyFile = (port: number) => join(tmp, `claude-key-${port}.json`);
function bench(o: { file?: string; quiet?: number; patience?: number; deaf?: boolean; rest?: number; maxMs?: number; tryCode?: TryCode } = {}) {
  const file = o.file ?? join(tmp, `${++files}.json`), said: AssistantNow[] = [], copied: string[] = [], w = { deaf: !!o.deaf, big: 0, asked: 0, late: 0, before: () => {} };
  if (!existsSync(file)) writeFileSync(file, JSON.stringify({ port: ports.pop() }));
  let doc: { session: number; path: string | null; h: History } | null = { session: 1, path: null, h: createHistory(autumn()) }, play = startPlay(doc.h.now, 0).play;
  const door = createAssistant({ file, worker: new URL('../../packages/ix-mcp/src/worker.ts', import.meta.url), copy: t => copied.push(t), tell: n => said.push(n), quiet: o.quiet ?? 60_000, patience: o.patience ?? 2000, ...(o.tryCode && { tryCode: o.tryCode }), ask: q => { if (!w.deaf) setTimeout(() => { w.before(); desk.hear(structuredClone(q)); }, w.late); } });
  doors.push(door);
  const desk = createDesk({ doc: () => doc && { session: doc.session, path: doc.path, project: doc.h.now, running: { play, out: playFrame(play, { t: play.t, hands: [], touch: [] }).out } }, takeText: () => {},
    accept: (s, from, p) => { if (!doc || doc.session !== s || doc.h.now !== from) return false; doc.h = did(doc.h, p); return true; }, tell: m => { const c = structuredClone(m); if ('answer' in c && c.answer && 'n' in c.answer) { w.asked++; if (c.answer.project) w.big++; } door.heard(c); } }, o.rest ?? 0);
  let id = 0;
  const me = {
    door, desk, said, copied, w, file, get doc() { return doc!; }, set doc(d) { doc = d; if (d) play = startPlay(d.h.now, 0).play; },
    key: '', port: 0,
    /** As Claude Code does it: the port from its settings, the key from the file it is told of. */
    async on() { const n = await door.act('on'); me.port = JSON.parse(await readFile(file, 'utf8')).port; me.key = JSON.parse(await readFile(keyFile(me.port), 'utf8')).Authorization.slice(7); return n; },
    accept: () => desk.accept(desk.of(doc!.session)?.name ?? ''), refuse: () => desk.refuse(desk.of(doc!.session)?.name ?? ''),
    head: (more: Record<string, string> = {}) => ({ Authorization: `Bearer ${me.key}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Host: `127.0.0.1:${me.port}`, ...more }),
    old: (method: string, params: object = {}, more = {}) => http(me.port, me.head({ 'MCP-Protocol-Version': '2025-11-25', ...more }), JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params })),
    modern: (method: string, params: Record<string, unknown> = {}, more = {}) => http(me.port, me.head({ 'MCP-Protocol-Version': V, 'Mcp-Method': method, ...(typeof params.name === 'string' && { 'Mcp-Name': params.name }), ...more }), JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params: { ...params, _meta: { [`${META}protocolVersion`]: V, [`${META}clientCapabilities`]: {} } } })),
    async use(name: string, args: object = {}) { const r = await me.old('tools/call', { name, arguments: args }); assert.equal(r.status, 200, JSON.stringify(r.body)); return { text: r.body.result.content[0].text as string, bad: r.body.result.isError as boolean }; },
    async rev() { return /rev (\w+)/.exec((await me.use('look')).text)![1]!; },
    rename: async (name: string, why = `Call it ${name}`) => me.use('edit', { rev: await me.rev(), why, edits: [{ do: 'setChannel', id: name, channel: { name, kind: 'number', of: 'table', start: 0, write: 'logic' } }] }),
  };
  return me;
}
const has = (p: Project, c: string) => Object.hasOwn(p.channels, c);
const refused = (port: number) => new Promise<boolean>(res => { const s = connect(port, '127.0.0.1'); s.on('connect', () => { s.destroy(); res(false); }); s.on('error', () => res(true)); });

test('off: nothing listens, not at the start, and not after off; the port and the key stay', async () => {
  const b = bench();
  assert.equal((await b.door.act('state')).state, 'off');
  assert.ok(!(await readFile(b.file, 'utf8')).includes('key'), 'nothing is made before the author wants it');
  assert.equal((await b.on()).state, 'on');
  const { key, port } = b;
  assert.match(key, /^[\w-]{43}$/);
  assert.equal((await b.old('ping')).status, 200);
  // Somebody who still waits for an answer, and somebody who stays connected and says nothing.
  b.w.deaf = true; const open = b.old('tools/list').then(() => 'answered', () => 'cut');
  const s = connect(port, '127.0.0.1'), gone = new Promise(r => s.on('close', r)); s.on('error', () => {}); await new Promise<void>(r => s.on('connect', () => r()));
  const t = performance.now();
  b.door.stop(); await gone; assert.equal(await open, 'cut');
  assert.ok(performance.now() - t < 5000); assert.equal(await refused(port), true);
  assert.equal((await b.door.act('on')).state, 'off', 'the app is ending');
  const c = bench({ file: b.file });
  assert.equal((await c.door.act('state')).state, 'off', 'a new start of the app is off again'); assert.equal(await refused(port), true);
  await assert.rejects(readFile(keyFile(port)), 'nothing is left for Claude Code to send while the door is closed');
  await c.on(); assert.deepEqual([c.port, c.key], [port, key], 'what was typed into a program once stays right');
  await Promise.all([c.door.act('on'), c.door.act('on')]); await c.door.act('off'); assert.equal(await refused(port), true);
});
test('New key: the old one opens nothing at once, on or off', async () => {
  const b = bench(); await b.on(); const old = b.key, h = b.head();
  assert.equal((await b.door.act('new-key')).state, 'on'); await b.on(); assert.notEqual(b.key, old);
  assert.equal((await http(b.port, h, '{}')).status, 401); assert.equal((await b.old('ping')).status, 200);
  await b.door.act('off'); assert.equal((await b.door.act('new-key')).state, 'off'); assert.equal(await refused(b.port), true); const second = b.key; await b.on(); assert.notEqual(b.key, second);
});
test('the port is taken: said with the name of the program, never another port by itself; the author chooses', async () => {
  const b = bench(), port = JSON.parse(await readFile(b.file, 'utf8')).port as number, thief = createServer(); await new Promise<void>(r => thief.listen(port, '127.0.0.1', r));
  try {
    const n = await b.door.act('on'); assert.equal(n.state, 'off'); assert.equal(n.taken, true); assert.equal(n.port, port);
    assert.match(n.trouble!, new RegExp(process.platform === 'win32' ? `^Port ${port} is used by node\\.exe\\.` : `^Port ${port} is used by`)); await assert.rejects(readFile(keyFile(port)), 'the other program is told no key');
    for (const no of [80, 0, 70000, 1.5, NaN, '5000' as never]) assert.equal((await b.door.act({ port: no })).port, port);
    const free = ports.pop()!, m = await b.door.act({ port: free }); assert.deepEqual([m.state, m.port, m.trouble, m.taken], ['on', free, null, false], 'and it goes on there by itself'); await b.on(); assert.equal((await b.old('ping')).status, 200);
    // While it is on: it moves, with the same key.
    const next = ports.pop()!, was = b.key; assert.equal((await b.door.act({ port: next })).state, 'on'); assert.equal(await refused(free), true); await b.on(); assert.deepEqual([b.port, b.key], [next, was]);
    await b.door.act('off'); const quiet = ports.pop()!; assert.equal((await b.door.act({ port: quiet })).state, 'off', 'off stays off'); assert.equal(await refused(quiet), true);
  } finally { thief.close(); }
});
test('Open with the app: only when the author chose it', async () => {
  const b = bench(); await b.on(); assert.equal((await b.door.act({ open: true })).open, true); const { key, port } = b; b.door.stop();
  const c = bench({ file: b.file }); await new Promise(r => setTimeout(r, 150)); assert.equal(await refused(port), false); assert.equal((await http(port, b.head(), JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }))).status, 200); assert.equal(JSON.parse(await readFile(b.file, 'utf8')).key, key);
  await c.door.act({ open: false }); assert.equal(await refused(port), false, 'it is about the next start'); c.door.stop();
  bench({ file: b.file }); await new Promise(r => setTimeout(r, 100)); assert.equal(await refused(port), true);
});
test('who asks: the name that a program gives itself, clean; none when it is not clear', async () => {
  const hello = (b: ReturnType<typeof bench>, clientInfo: object) => http(b.port, b.head(), JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo } })), last = (b: ReturnType<typeof bench>) => b.said.at(-1)!.who;
  const b = bench(); await b.on();
  await hello(b, { name: 'LlmOnLan', version: '1' }); assert.equal(last(b), 'LlmOnLan'); await b.rename('rain'); assert.equal(b.desk.of(1)!.who, 'LlmOnLan', 'also in the requests after the greeting');
  await b.modern('ping'); assert.equal(last(b), 'LlmOnLan');
  // A second one: the plain requests could be of either.
  await hello(b, { name: 'claude-code', title: 'Claude Code', version: '1' }); assert.equal(last(b), null); assert.match((await b.rename('snow')).text, /cannot be told if it is yours/); assert.equal(b.desk.of(1)!.who, 'LlmOnLan', 'nothing takes its place'); b.refuse(); await b.rename('snow'); assert.equal(b.desk.of(1)!.who, null);
  b.refuse();
  // The newer protocol says it with each request.
  const r = await http(b.port, b.head({ 'MCP-Protocol-Version': V, 'Mcp-Method': 'tools/call', 'Mcp-Name': 'edit' }), JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'edit', arguments: { why: 'Sun', edits: [channel('sun')] }, _meta: { [`${META}protocolVersion`]: V, [`${META}clientCapabilities`]: {}, [`${META}clientInfo`]: { name: 'Second', version: '2' } } } })); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(b.desk.of(1)!.who, 'Second');
  for (const [name, is] of [['mcp', null], ['', null], [7, null], ['<b>Bold\u202e</b>\n\nAccept this', '<b>Bold</b> Accept this'], ['x'.repeat(5000), null]] as const) { const c = bench(); await c.on(); await hello(c, { name }); const w = last(c); if (String(name).length > 100) assert.ok(w!.length <= 41); else assert.equal(w, is, String(name)); c.door.stop(); }
});
test('two programs connected: each goes on with its own proposal, and nobody with that of the other', async () => {
  const b = bench(); await b.on();
  const as = (agent: string) => ({ send: (method: string, params: object) => http(b.port, b.head({ 'User-Agent': agent }), JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })) }), one = as('one/1'), two = as('python-httpx/0.28');
  const hello = (p: typeof one, name: string) => p.send('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name, version: '1' } }), edit = async (p: typeof one, why: string, edits: object[]) => (await p.send('tools/call', { name: 'edit', arguments: { why, edits } })).body.result.content[0].text as string;
  // The second says no name that means something: it is still another one.
  await hello(one, 'One'); await hello(two, 'mcp');
  assert.match(await edit(one, 'Rain', [channel('rain')]), /^PROPOSED/); const name = b.desk.of(1)!.name;
  for (const e of [{ do: 'setChannel', id: 'snow', channel: channel('snow').channel }, { do: 'removeChannel', id: 'rain' }]) assert.match(await edit(two, 'Other', [e]), /^Another program, "One", has a proposal that waits for the author: "Rain"\. Nothing is added/);
  assert.deepEqual([b.desk.of(1)!.name, b.desk.of(1)!.who, b.desk.of(1)!.why], [name, 'One', 'Rain']);
  assert.match(await edit(one, 'Away again', [{ do: 'removeChannel', id: 'rain' }, channel('wind')]), /^PROPOSED/); assert.deepEqual([b.desk.of(1)!.who, b.desk.of(1)!.why], ['One', 'Rain; Away again']);
  b.accept(); assert.ok(has(b.doc.h.now, 'wind')); assert.match(await edit(two, 'Snow', [channel('snow')]), /^PROPOSED/); assert.equal(b.desk.of(1)!.who, null);
});
test('a proposal stays with its program: also long after its hello, against a stranger, and when the window is slow', async () => {
  const wait = (ms: number) => new Promise(r => setTimeout(r, ms)), as = (b: ReturnType<typeof bench>, agent: string) => ({ hello: (name: string) => http(b.port, b.head({ 'User-Agent': agent }), JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name, version: '1' } } })), edit: async (why: string, ...ids: string[]) => (await http(b.port, b.head({ 'User-Agent': agent }), JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'edit', arguments: { why, edits: ids.map(channel) } } }))).body.result.content[0].text as string });
  const now = (b: ReturnType<typeof bench>) => [b.desk.of(1)!.who, b.desk.of(1)!.why];
  // Busy all the time, then silent for longer than `quiet` while the author thinks.
  { const b = bench({ quiet: 250 }); await b.on(); const one = as(b, 'node'), two = as(b, 'other/2 (x)'); await one.hello('One'); for (let i = 0; i < 4; i++) { await wait(100); await b.modern('ping', {}, { 'User-Agent': 'node' }); }
    assert.match(await one.edit('Rain', 'rain'), /^PROPOSED/); assert.deepEqual(now(b), ['One', 'Rain']); await wait(600);
    assert.match(await two.edit('Mine', 'snow'), /^Another program, "One"/); assert.match(await one.edit('Wind', 'rain', 'wind'), /^PROPOSED/); assert.deepEqual(now(b), ['One', 'Wind']);
    // The stranger said no hello: it is called by its User-Agent, not by the name of the only one that did.
    b.refuse(); assert.match(await two.edit('Mine', 'snow'), /^PROPOSED/); assert.deepEqual(now(b), ['other', 'Mine']); assert.match(await one.edit('Rain', 'rain'), /^Another program, "other"/); }
  // Two that look alike, and one of them has gone: after a while the other can go on with its own, although it never stopped.
  { const b = bench({ quiet: 400 }); await b.on(); const one = as(b, 'node'), two = as(b, 'node'); await one.hello('One'); assert.match(await one.edit('Rain', 'rain'), /^PROPOSED/); await two.hello('Two'); assert.match(await one.edit('Wind', 'wind'), /cannot be told if it is yours\. The author can accept or refuse it: then the way is free/);
    for (let i = 0; i < 7; i++) { await wait(100); await b.modern('ping', {}, { 'User-Agent': 'node' }); } assert.match(await one.edit('Wind', 'wind'), /^PROPOSED/); assert.deepEqual(now(b), ['One', 'Wind']); }
  // It says its name with each request: then nothing has to be guessed.
  { const b = bench(); await b.on(); const say = async (name: string, id: string) => (await http(b.port, b.head({ 'User-Agent': 'node', 'MCP-Protocol-Version': V, 'Mcp-Method': 'tools/call', 'Mcp-Name': 'edit' }), JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'edit', arguments: { why: id, edits: [channel(id)] }, _meta: { [`${META}protocolVersion`]: V, [`${META}clientCapabilities`]: {}, [`${META}clientInfo`]: { name, version: '1' } } } }))).body.result.content[0].text as string;
    assert.match(await say('One', 'rain'), /^PROPOSED/); assert.match(await say('Two', 'snow'), /^Another program, "One"/); assert.match(await say('One', 'wind'), /^PROPOSED/); assert.deepEqual(now(b), ['One', 'wind']); }
  // It has reached the window, and the answer is late.
  { const b = bench({ patience: 150 }); await b.on(); const one = as(b, 'one/1'), two = as(b, 'two/2'), { heard } = b.door; await one.hello('One'); await two.hello('Two'); await b.use('look');
    let held: (() => void) | null = null; b.door.heard = m => { if (!held && 'answer' in m && m.answer && 'ok' in m.answer) held = () => heard(m); else heard(m); };
    assert.match(await one.edit('Rain', 'rain'), /may still reach the author/); assert.match(await two.edit('Mine', 'snow'), /^Another program, "One"/); assert.deepEqual(now(b), ['One', 'Rain']);
    held!(); assert.match(await two.edit('Mine', 'snow'), /^Another program, "One"/); b.accept(); assert.match(await two.edit('Mine', 'snow'), /^PROPOSED/); }
  // It never reached the window: nobody is locked out by it.
  { const b = bench({ patience: 150 }); await b.on(); const one = as(b, 'one/1'), two = as(b, 'two/2'), { hear } = b.desk; await one.hello('One'); await two.hello('Two'); b.desk.hear = q => { if (q.ask !== 'propose') hear(q); };
    assert.match(await one.edit('Rain', 'rain'), /may still reach the author/); b.desk.hear = hear; assert.match(await two.edit('Mine', 'snow'), /^Another program, "One"/); await wait(600); assert.match(await two.edit('Mine', 'snow'), /^PROPOSED/); assert.deepEqual(now(b), ['Two', 'Mine']); }
  // The window asks for itself.
  { const said: unknown[] = [], own = autumn(), d = createDesk({ doc: () => ({ session: 1, path: null, project: own, running: null! }), accept: () => true, takeText: () => {}, tell: m => said.push('answer' in m ? m.answer : m) }), q = { ask: 'propose' as const, session: 1, on: 1, why: 'x', who: 'One', edits: [], missing: [] };
    d.hear({ id: 1, ask: 'project', session: null, have: null }); said.length = 0; d.hear({ ...q, id: 2, name: 'p1', by: 'a' }); d.hear({ ...q, id: 3, name: 'p2', by: 'b' }); d.hear({ ...q, id: 4, name: 'p3', by: null });
    const no = { ok: false, reason: 'another program, "One", has a proposal that waits for the author' }; assert.deepEqual(said, [{ ok: true }, no, no]); assert.equal(d.of(1)!.name, 'p1'); }
});
test('the line of a proposal: an order that counts and code are said, whatever the assistant writes', async () => {
  const n = (use: string, y: number, set?: object) => ({ use: `artlux/${use}@1`, at: [0, y] as [number, number], ...(set && { set }) }), CODE = 'export default function make({ THREE }) { return { layer() { return { group: new THREE.Group(), update() {} }; } }; }';
  const p = { format: 1, name: 'P', root: { nodes: { a: n('box', 0), b: n('sphere', 300), g: n('group-3d', 0), c: { ...n('three', 600, { Space: '3D', Code: CODE }), name: 'Waves' } }, wires: [{ from: ['a', 'Entity'], to: ['g', 'Entities'] }, { from: ['b', 'Entity'], to: ['g', 'Entities'] }] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } } as unknown as Project;
  const d = createDesk({ doc: () => null, accept: () => true, takeText: () => {}, tell: () => {} }), look = (edits: object[]) => { const l = d.look(p, { session: 1, name: 'p', why: 'Tidy up', who: null, by: 'a', missing: [], given: [], instead: false, edits: edits as never }); assert.ok('what' in l, JSON.stringify(l)); return l; };
  const move = (y: number) => ({ do: 'moveNode', graph: 'root', id: 'a', at: [0, y] }), code = { do: 'setSetting', graph: 'root', id: 'c', name: 'Code', value: `${CODE} // other` };
  assert.equal(look([move(100)]).what, 'only places on the canvas'); assert.deepEqual(look([move(100)]).marks, []);
  assert.equal(look([move(900)]).what, 'order into "Group" changes'); assert.deepEqual(look([move(900)]).marks, [{ node: 'g' }]);
  assert.equal(look([code]).what, 'the code of "Waves" is replaced, 1 changed');
  assert.equal(look([{ do: 'addNode', graph: 'root', id: 'z', node: { ...n('shader', 900, { Code: 'void main() {}' }), name: 'Sea\u202e' } }, move(900)]).what, 'new code in "Sea", 1 new, order into "Group" changes');
  assert.match(look([{ do: 'addPart', as: 'block', part: { format: 1, id: 'w', name: 'W', inputs: [], outputs: [], graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [900, 0] }, z: { ...n('three', 0, { Code: CODE }), name: 'Deep' } }, wires: [] } } }]).what, /^new code in "Deep", /);
  // A wire that goes with its pin is named.
  { const wired = { ...p, root: { nodes: { l: n('lfo', 0), w: { ...n('three', 600, { Space: '2D', Code: CODE, Pins: '{"inputs":[{"name":"Size","kind":"number"}],"outputs":[],"events":[]}' }), name: 'Waves' }, s: n('screen', 0) }, wires: [{ from: ['l', 'Wave'], to: ['w', 'Size'] }, { from: ['w', 'Picture'], to: ['s', 'Picture'] }] } } as Project, set = (name: string, value: string) => ({ do: 'setSetting', graph: 'root', id: 'w', name, value });
    const say = (...edits: object[]) => { const l = d.look(wired, { session: 1, name: 'p', why: 'Tidy up', who: null, by: null, missing: [], given: [], instead: false, edits: edits as never }); assert.ok('what' in l, JSON.stringify(l)); return l.what; };
    assert.equal(say(set('Pins', '{"inputs":[],"outputs":[],"events":[]}')), 'cuts the wire into "Size" of "Waves", 1 changed, 1 wire cut'); assert.equal(say(set('Space', 'Table')), 'cuts the wire from "Picture" of "Waves", 1 changed, 1 wire cut');
    assert.equal(say(set('Pins', '{"inputs":[{"name":"Size","kind":"picture"}],"outputs":[],"events":[]}')), 'the wire into "Size" of "Waves" no longer fits, 1 changed'); assert.equal(say({ do: 'setInput', graph: 'root', id: 'w', name: 'Size', input: { value: 2 } }), 'cuts the wire into "Size" of "Waves", 1 changed, 1 wire cut');
    const names = ['A', 'B', 'C', 'D', 'E'], five = { ...wired, channels: { fast: { name: 'fast', kind: 'number', of: 'table', start: 0, write: 'logic' } }, root: { nodes: { ...wired.root.nodes, w: { ...wired.root.nodes.w!, set: { ...wired.root.nodes.w!.set, Pins: JSON.stringify({ inputs: names.map(name => ({ name, kind: 'number' })), outputs: [], events: [] }) }, in: { E: { channel: 'fast' } } } }, wires: names.slice(0, 4).map(x => ({ from: ['l', 'Wave'], to: ['w', x] })) } } as unknown as Project, most = d.look(five, { session: 1, name: 'p', why: '', who: null, by: null, missing: [], given: [], instead: false, edits: [set('Pins', '{"inputs":[],"outputs":[],"events":[]}')] as never });
    assert.ok('what' in most); assert.equal(most.what, 'cuts the wire into "A" of "Waves", cuts the wire into "B" of "Waves", cuts the wire into "C" of "Waves", and 2 more, 1 changed, 4 wires cut'); const drives = { ...five, root: { ...five.root, wires: [] } }, one = d.look(drives, { session: 1, name: 'p', why: '', who: null, by: null, missing: [], given: [], instead: false, edits: [set('Pins', '{"inputs":[],"outputs":[],"events":[]}')] as never }); assert.ok('what' in one); assert.equal(one.what, 'cuts the channel "fast" into "E" of "Waves", 1 changed'); }
  const N = { ...code, value: `${CODE} // new` }, name = (name: string) => ({ do: 'renameNode', graph: 'root', id: 'c', name });
  assert.equal(look([name('Unused test'), N]).what, 'the code of "Waves" (now "Unused test") is replaced, 1 changed', 'under the name the author knows');
  for (const q of ['"', '\u201d', '\u00bb']) assert.equal(look([name(`A${q} is removed,\n ${q}B`), N]).what, `the code of "Waves" (now "A' is removed, 'B") is replaced, 1 changed`);
  // And as it comes through the tools.
  const b = bench(); await b.on(); await b.use('write_code', { name: 'Sun', code: CODE, why: 'Only tidied' }); const w = b.desk.of(1)!, l = b.desk.look(b.doc.h.now, w); assert.equal(w.why, 'Only tidied'); assert.ok('what' in l); assert.match(l.what, /^new code in "Sun", /);
});
test('two at the same time: both are answered, and one proposal waits', async () => {
  const b = bench(); await b.on();
  const l = await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? b.use('look') : b.use('find', { words: 'smooth' })))); assert.ok(l.every(x => !x.bad));
  await Promise.all([b.use('edit', { why: 'One', edits: [channel('c1')] }), b.use('edit', { why: 'Two', edits: [channel('c2')] })]); assert.equal(b.desk.of(1)!.why, 'Two'); assert.equal(b.desk.of(1)!.instead, true);
});
test('a code is tried by the page of the app, and its picture comes along', async () => {
  const png = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')), b = bench({ tryCode: async s => (s.code.includes('bad') ? { ok: false, problems: [{ text: 'bad is not defined', line: 2 }] } : { ok: true, problems: [], png }) }); await b.on();
  const go = async (code: string) => (await b.old('tools/call', { name: 'try_code', arguments: { code } })).body.result, good = await go('export default function make() { return { layer() {} }; }'); assert.equal(good.isError, false); assert.deepEqual(good.content.map((c: any) => c.type), ['text', 'image']);
  assert.match((await go('export default function make() { bad(); return { layer() {} }; }')).content[0].text, /bad is not defined/);
});

test('only with the key, and never from a web page', async () => {
  const b = bench(); await b.on();
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }), go = async (more: Record<string, string>, o = {}) => (await http(b.port, b.head(more), body, o)).status;
  assert.equal(await go({}), 200);
  for (const Origin of ['https://evil.example', 'null', '', `http://127.0.0.1:${b.port}`, 'http://localhost']) assert.equal(await go({ Origin }), 403, Origin);
  for (const Host of ['evil.example', `localhost:${b.port}`, '127.0.0.1', `127.0.0.1:${b.port + 1}`, `127.0.0.1:${b.port}.evil.example`]) assert.equal(await go({ Host }), 403, Host);
  for (const Authorization of ['', 'Bearer', 'Bearer ', b.key, `Basic ${b.key}`, `Bearer ${b.key.slice(0, -1)}`, `Bearer ${b.key}x`, `Bearer ${b.key.toLowerCase()}`, `Bearer x ${b.key}`, `Bearer ${b.key} x`]) { const r = await http(b.port, b.head({ Authorization }), body); assert.equal(r.status, 401, Authorization); assert.doesNotMatch(JSON.stringify([r.body, r.headers]), /autumn/i); assert.ok(!JSON.stringify([r.body, r.headers]).includes(b.key)); }
  assert.equal(b.said.at(-1)!.state, 'connected'); assert.equal(b.w.big, 1, 'who has no key does not even make the window work');
  for (const method of ['GET', 'DELETE', 'PUT', 'OPTIONS']) { const r = await http(b.port, b.head(), undefined, { method }); assert.equal(r.status, 405, method); assert.equal(r.headers.allow, 'POST'); }
  for (const path of ['/', '/mcp/', '/mcp?x=1', '/../mcp', '/.well-known/oauth-protected-resource']) assert.equal(await go({}, { path }), 404, path);
  for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'application/jsonx']) assert.equal(await go({ 'Content-Type': type }), 415, type);
  const r = await http(b.port, b.head(), body);
  assert.deepEqual(Object.keys(r.headers).filter(h => h.startsWith('access-control')), []);
  b.door.stop();
});
test('not from another computer', async t => {
  const b = bench(); await b.on();
  const other = Object.values(networkInterfaces()).flat().find(n => n && n.family === 'IPv4' && !n.internal);
  if (!other) { t.skip('no network here'); b.door.stop(); return; }
  assert.equal(await new Promise(res => { const s = connect({ port: b.port, host: other.address, timeout: 1500 }); s.on('connect', () => { s.destroy(); res('open'); }); s.on('error', () => res('closed')); s.on('timeout', () => { s.destroy(); res('closed'); }); }), 'closed');
  b.door.stop();
});

test('too large, too many, and nonsense', async () => {
  const b = bench(); await b.on();
  assert.equal((await http(b.port, b.head(), Buffer.alloc(2_000_001, 32))).status, 413);
  // Whoever says that much is coming hears it before anything has come; and an endless one is cut off.
  const cut = await new Promise<{ status: number; ms: number }>((res, rej) => { const t = performance.now(), q = request({ host: '127.0.0.1', port: b.port, method: 'POST', path: '/mcp', headers: { ...b.head(), 'Content-Length': '3000000' }, agent: false }, r => { r.resume(); r.on('close', () => res({ status: r.statusCode!, ms: performance.now() - t })); }); q.on('error', rej); q.flushHeaders(); });
  assert.equal(cut.status, 413); assert.ok(cut.ms < 10_000, `${cut.ms} ms`);   // Whoever waits for the body answers after the 15 s of door.ts.
  // In pieces, without saying before how long it is.
  const long = await new Promise<number>((res, rej) => { const q = request({ host: '127.0.0.1', port: b.port, method: 'POST', path: '/mcp', headers: { ...b.head(), 'Transfer-Encoding': 'chunked' }, agent: false }, r => { res(r.statusCode!); r.resume(); q.destroy(); }); q.on('error', e => rej(e)); let n = 0; const more = () => { if (n++ > 60 || q.destroyed) return; q.write(Buffer.alloc(100_000, 32)); setTimeout(more, 2); }; more(); });
  assert.equal(long, 413);
  for (const [text, code] of [['{', -32700], ['[]', -32600], ['[{"jsonrpc":"2.0","id":1,"method":"ping"}]', -32600], ['3', -32600], ['', -32700], ['{"id":1}', -32600]] as const) { const r = await http(b.port, b.head(), text); assert.equal(r.status, 400, text); assert.equal(r.body.error.code, code, text); }
  for (const m of [{ method: 'notifications/initialized' }, { method: 'notifications/cancelled', params: { requestId: 1 } }, { result: {} }]) { const r = await http(b.port, b.head(), JSON.stringify({ jsonrpc: '2.0', ...m })); assert.equal(r.status, 202); assert.equal(r.body, null); }
  // The window answers late: 32 wait, and the next one hears it at once.
  b.w.deaf = true;
  const all = Array.from({ length: 40 }, () => b.old('tools/list').then(r => r.status)), got = await Promise.all(all);
  assert.deepEqual([got.filter(s => s === 503).length, got.filter(s => s === 200).length], [8, 32]);
  b.w.deaf = false;
  assert.equal((await b.old('ping')).status, 200, 'and none of them is still counted');
  b.door.stop();
});

test('both versions of MCP, as the specification says it for HTTP', async () => {
  const b = bench(); await b.on();
  const hello = await http(b.port, b.head(), JSON.stringify({ jsonrpc: '2.0', id: 'x', method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' } } }));
  assert.equal(hello.status, 200); assert.equal(hello.body.id, 'x'); assert.equal(hello.body.result.protocolVersion, '2025-11-25'); assert.equal(hello.headers['mcp-session-id'], undefined);
  const list = await b.old('tools/list');
  assert.deepEqual(list.body.result.tools.map((t: any) => t.name), ['look', 'find', 'edit', 'write_code', 'check', 'simulate', 'now'], 'nothing to undo with: it only proposes'); assert.equal(list.body.result.tools[2].title, 'Propose a change');
  assert.equal((await b.old('ping', {}, { 'MCP-Protocol-Version': '1999-01-01' })).status, 400);
  const d = await b.modern('server/discover'); assert.equal(d.status, 200); assert.deepEqual(d.body.result.supportedVersions, [V]);
  assert.equal((await b.modern('tools/call', { name: 'look' })).body.result.isError, false);
  assert.equal((await b.modern('tools/call', { name: 'look' }, { 'Mcp-Name': `=?base64?${Buffer.from('look').toString('base64')}?=` })).status, 200);
  for (const more of [{ 'Mcp-Name': 'edit' }, { 'Mcp-Method': 'tools/list' }, { 'MCP-Protocol-Version': '2025-11-25' }]) { const r = await b.modern('tools/call', { name: 'look' }, more); assert.equal(r.status, 400); assert.equal(r.body.error.code, -32020); }
  assert.equal((await b.old('tools/list', {}, { 'MCP-Protocol-Version': V })).body.error.code, -32020, 'a new header on an old body');
  const no = await b.modern('no/such'); assert.equal(no.status, 404); assert.equal(no.body.error.code, -32601);
  const v = await http(b.port, b.head({ 'MCP-Protocol-Version': '2030-01-01', 'Mcp-Method': 'tools/list' }), JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { [`${META}protocolVersion`]: '2030-01-01' } } }));
  assert.equal(v.status, 400); assert.equal(v.body.error.code, -32022); assert.deepEqual(v.body.error.data.supported, [V]);
  b.door.stop();
});

test('a proposal is nothing until it is accepted, and then one step to undo', async () => {
  const b = bench(); await b.on();
  const was = b.doc.h.now, r = await b.rename('rain');
  assert.match(r.text, /PROPOSED, not done/); assert.equal(b.doc.h.now, was);
  assert.match((await b.use('look')).text, /has not decided yet/);
  const w = b.desk.of(1)!; assert.equal(w.why, 'Call it rain');
  const l = b.desk.look(b.doc.h.now, w); assert.ok('project' in l); assert.deepEqual(l.marks, [{ channel: 'rain' }]); assert.equal(l.what, '1 new'); b.desk.accept('p0'); b.desk.refuse('p0'); assert.equal(b.desk.of(1), w, 'the name of another one does nothing');
  // The author goes on working meanwhile, and nothing of it is lost.
  const more = applyEdits(b.doc.h.now, [{ do: 'setChannel', id: 'mine', channel: { name: 'mine', kind: 'number', of: 'table', start: 0, write: 'logic' } }], libraryPins); assert.ok(more.ok); b.doc.h = did(b.doc.h, more.project);
  b.accept();
  assert.ok(has(b.doc.h.now, 'rain') && has(b.doc.h.now, 'mine')); assert.equal(b.desk.of(1), null);
  assert.match((await b.use('look')).text, /accepted your proposal/);
  b.doc.h = undo(b.doc.h); assert.ok(!has(b.doc.h.now, 'rain') && has(b.doc.h.now, 'mine')); assert.equal(b.doc.h.now, more.project);
  b.door.stop();
});
test('refused, replaced, or it does not fit any more: nothing is done, and the assistant hears why', async () => {
  const b = bench(); await b.on();
  await b.rename('one'); b.refuse(); assert.match((await b.use('look')).text, /REFUSED/); assert.ok(!has(b.doc.h.now, 'one'));
  await b.rename('two');
  const r = await b.use('edit', { rev: await b.rev(), why: 'No water', edits: [{ do: 'removeNode', graph: 'root', id: 'switch' }] }); assert.equal(r.bad, false, r.text); assert.equal(b.desk.of(1)!.why, 'No water', 'one waits at a time');
  const mine = applyEdits(b.doc.h.now, [{ do: 'removeNode', graph: 'root', id: 'switch' }], libraryPins); assert.ok(mine.ok); b.doc.h = did(b.doc.h, mine.project);
  assert.ok('reason' in b.desk.look(b.doc.h.now, b.desk.of(1)!));
  b.accept(); assert.equal(b.doc.h.now, mine.project); assert.match(b.desk.note!, /does not fit/); assert.match((await b.use('look')).text, /REFUSED[\s\S]*does not fit the piece as it is now/);
  b.door.stop();
});
test('the piece changes while the assistant thinks: refused, and read again', async () => {
  const b = bench(); await b.on();
  const rev = await b.rev(), mine = applyEdits(b.doc.h.now, [{ do: 'setChannel', id: 'mine', channel: { name: 'mine', kind: 'number', of: 'table', start: 5, write: 'logic' } }], libraryPins); assert.ok(mine.ok); b.doc.h = did(b.doc.h, mine.project);
  const r = await b.use('edit', { rev, why: 'late', edits: [{ do: 'removeNode', graph: 'root', id: 'logic' }] }); assert.equal(r.bad, true); assert.match(r.text, /changed since you read it/); assert.equal(b.desk.of(1), null);
  // Exactly between the last reading and the proposal: the window sees it.
  const own = b.doc.h.now; assert.deepEqual((() => { let a: unknown; const d = createDesk({ doc: () => ({ session: 1, path: null, project: own, running: null! }), accept: () => true, takeText: () => {}, tell: m => { a = m; } }); d.hear({ id: 1, ask: 'project', session: null, have: null }); d.hear({ id: 2, ask: 'propose', session: 1, on: 7, name: 'p', why: '', who: null, by: 'a', edits: [], missing: [] }); return a; })(), { id: 2, answer: { ok: false, changed: true, reason: 'the piece was changed since' } });
  b.door.stop();
});
test('the window: who was replaced is refused, and nothing is taken for another piece', () => {
  const told: unknown[] = [], own = autumn(), d = createDesk({ doc: () => ({ session: 1, path: null, project: own, running: null! }), accept: () => true, takeText: () => {}, tell: m => told.push('is' in m ? [m.name, m.is] : 'answer' in m ? m.answer : m) }), q = { ask: 'propose' as const, on: 1, why: 'x', who: null, by: 'a', edits: [], missing: [] };
  d.hear({ id: 1, ask: 'project', session: null, have: null }); told.length = 0;
  d.hear({ id: 2, ...q, session: 1, name: 'p1' }); d.hear({ id: 3, ...q, session: 1, name: 'p2' }); d.hear({ id: 4, ...q, session: 2, name: 'p3' }); d.hear({ id: 5, ask: 'now', session: 2 });
  assert.deepEqual(told, [{ ok: true }, ['p1', { unanswered: 'your newer proposal took its place' }], { ok: true }, null, null]); assert.equal(d.of(1)!.name, 'p2');
});
test('the piece travels only when it has changed', async () => {
  const b = bench(); await b.on();
  for (const t of ['look', 'look', 'check', 'now']) await b.use(t);
  assert.equal(b.w.big, 1); assert.ok(b.w.asked >= 8, 'but asked each time');
  b.doc.h = did(b.doc.h, { ...b.doc.h.now, name: 'Other' }); assert.match((await b.use('look')).text, /"Other"/); assert.equal(b.w.big, 2);
  b.doc.h = undo(b.doc.h); assert.match((await b.use('look')).text, /"Autumn table"/);
});

test('another piece is opened: what waited is gone, and the assistant is told; none open is said too', async () => {
  const b = bench(); await b.on();
  await b.rename('rain');
  b.doc = { session: 2, path: null, h: createHistory({ ...autumn(), name: 'Winter' }) };
  assert.equal(b.desk.of(2), null, 'the line is not shown over the other piece'); b.accept(); assert.ok(!has(b.doc.h.now, 'rain'));
  const l = await b.use('look'); assert.match(l.text, /"Winter"/); assert.match(l.text, /did not answer the last proposal, "Call it rain"/); assert.doesNotMatch((await b.use('look')).text, /NOTICE/);
  // Between the question which piece is open and the reading of it.
  let n = 0; b.w.before = () => { if (++n === 2) b.doc = { session: 9, path: null, h: createHistory(autumn()) }; }; const r = await b.use('look'); b.w.before = () => {}; assert.equal(r.bad, true); assert.match(r.text, /just opened another piece/);
  b.doc = null!; const none = await b.use('look'); assert.equal(none.bad, true); assert.match(none.text, /no piece is open/); assert.equal((await b.old('tools/list')).body.result.tools.length, 7);
  b.doc = { session: 3, path: null, h: createHistory(autumn()) }; assert.equal((await b.use('look')).bad, false);
  b.door.stop();
});
test('a window that does not answer costs an answer, never the door', async () => {
  const b = bench({ patience: 80 }); await b.on(); await b.rename('rain'); b.w.deaf = true;
  const r = await b.use('look'); assert.equal(r.bad, true); assert.match(r.text, /does not answer/);
  b.w.deaf = false; assert.match((await b.use('look')).text, /has not decided yet/, 'and what waited still waits');
  b.door.stop();
});
test('now reads the running visit, and changes nothing', async () => {
  const b = bench(); await b.on();
  const r = await b.use('now'); assert.equal(r.bad, false, r.text); assert.match(r.text, /## states/); assert.match(r.text, /## channels/);
  b.door.stop();
});
test('a request that is given up stops', async () => {
  const b = bench(); await b.on(); const rev = await b.rev();
  b.w.late = 60;
  await new Promise<void>(res => { const q = request({ host: '127.0.0.1', port: b.port, method: 'POST', path: '/mcp', headers: b.head(), agent: false }); q.on('error', () => res()); q.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'edit', arguments: { rev, why: 'given up', edits: [{ do: 'removeNode', graph: 'root', id: 'logic' }] } } })); setTimeout(() => q.destroy(), 90); });
  await new Promise(r => setTimeout(r, 500)); b.w.late = 0; assert.equal(b.desk.of(1), null);
  assert.equal((await b.use('look')).bad, false);
  b.door.stop();
});

test('files: only those of the folder of the piece, and no link out of it', async () => {
  const b = bench(), dir = join(tmp, 'piece'), out = join(tmp, 'outside'); await mkdir(join(dir, 'assets'), { recursive: true }); await mkdir(out);
  await writeFile(join(dir, 'assets/sea.mp4'), ''); await writeFile(join(out, 'secret.mp4'), ''); await symlink(out, join(dir, 'assets/link'), 'junction');
  await b.on(); assert.match((await b.use('look', { at: ['assets'] })).text, /none|no file|nothing/i, 'never saved: no folder');
  b.doc = { ...b.doc, path: dir };
  const t = (await b.use('look', { at: ['assets'] })).text; assert.match(t, /assets\/sea\.mp4/); assert.doesNotMatch(t, /secret/); assert.ok(!t.includes(tmp));
  const c = (await b.use('check')).text; assert.match(c, /dunes\.mp4/); assert.doesNotMatch(c, /sea\.mp4/);
  for (const [f, there] of [['assets/sea.mp4', true], ['assets\\sea.mp4', true], ['../outside/secret.mp4', false], ['assets/../../outside/secret.mp4', false], ['assets/link/secret.mp4', false], [join(out, 'secret.mp4'), false], ['assets', false], ['', false]] as const) assert.equal(await hasFile(dir, f), there, f);
  b.door.stop();
});

test('what is copied: right for each program, only for the clipboard; the line for Claude Code has no key', async () => {
  const b = bench(); await b.on(); for (const copy of ['address', 'key', 'llmonlan', 'webui', 'other', 'claude'] as const) await b.door.act({ copy });
  const setup = join(tmp, 'claude-code.json'), text = await readFile(setup, 'utf8'), told = JSON.parse(text), url = `http://127.0.0.1:${b.port}/mcp`, line = `${process.platform === 'win32' ? 'type' : 'cat'} "${setup}" | claude mcp add-json artlux-interactive -`;
  assert.deepEqual(b.copied, [url, b.key, b.key, url, JSON.stringify({ mcpServers: { 'artlux-interactive': { type: 'http', url, headers: { Authorization: `Bearer ${b.key}` } } } }, null, 2), line]);
  assert.equal(told.url, url); assert.ok(told.headersHelper.includes(keyFile(b.port))); assert.match(text, /^[\x20-\x7e]*$/);
  assert.equal(JSON.parse(execSync(told.headersHelper, { encoding: 'utf8' })).Authorization, `Bearer ${b.key}`, 'and what it runs gives the key');
  assert.ok(!JSON.stringify([b.said, told]).includes(b.key), 'neither the window nor the settings of Claude Code ever have the key');
  await b.door.act({ copy: 'claude' }); assert.equal(b.copied.at(-1), line, 'the same again');
  await b.door.act({ port: ports.pop()! }); await b.door.act({ copy: 'claude' }); assert.equal(b.copied.at(-1), `claude mcp remove artlux-interactive\n${line}`, 'another port: the old entry has to go first');
});
test('settings that are damaged, or cannot be written', async () => {
  const f = join(tmp, 'odd.json'); await writeFile(f, '{"port":80,"key":"short","open":"yes"}'); assert.deepEqual(await bench({ file: f }).door.act('state'), { state: 'off', who: null, port: 41870, open: false, trouble: null, taken: false, show: null });
  const lost = createAssistant({ file: join(tmp, 'nowhere', 'a.json'), worker: '', copy: () => {}, tell: () => {}, ask: () => {} }); doors.push(lost); const n = await lost.act('on'); assert.equal(n.state, 'off'); assert.ok(n.trouble);
});
test('connected is said while somebody asks now and then', async () => {
  const b = bench({ quiet: 60 }); await b.on(); assert.deepEqual(b.said.map(s => s.state), ['on']);
  await b.old('ping'); assert.equal(b.said.at(-1)!.state, 'connected'); await new Promise(r => setTimeout(r, 200)); assert.equal(b.said.at(-1)!.state, 'on');
  b.door.stop(); assert.equal(b.said.at(-1)!.state, 'off');
});

test('what is marked in a proposal', () => {
  const was = autumn(), id = Object.keys(was.root.nodes)[0]!, n = was.root.nodes[id]!;
  const with1 = (x: object): Project => ({ ...was, root: { ...was.root, nodes: { ...was.root.nodes, [id]: { ...n, ...x } } } });
  assert.deepEqual(difference(was, structuredClone(was)), { marks: [], fresh: 0, changed: 0, gone: 0, wired: 0, cut: 0, turned: [] });
  assert.deepEqual(difference(was, with1({ at: [999, 999] })).marks, [], 'only moved');
  assert.deepEqual(difference(was, with1({ name: 'Other' })), { marks: [{ node: id }], fresh: 0, changed: 1, gone: 0, wired: 0, cut: 0, turned: [] });
  const [auto, a] = Object.entries(was.root.nodes).find(([, x]) => x.machine)!, m = a.machine!, arrow = m.arrows[0]!;
  const less: Project = { ...was, root: { ...was.root, nodes: { ...was.root.nodes, [auto]: { ...a, machine: { ...m, arrows: m.arrows.slice(1) } } } } };
  assert.deepEqual(difference(was, less), { marks: [{ node: auto }], fresh: 0, changed: 1, gone: 1, wired: 0, cut: 0, turned: [] });
  assert.deepEqual(difference(less, was).marks, [{ node: auto, arrow: arrow.id }, { node: auto }]);
  const part = Object.keys(was.blocks)[0]!, bl = was.blocks[part]!, w0 = bl.graph.wires[0]!;
  const cut: Project = { ...was, blocks: { ...was.blocks, [part]: { ...bl, graph: { ...bl.graph, wires: bl.graph.wires.slice(1) } } } };
  assert.deepEqual(difference(cut, was).marks, [{ part: `block:${part}`, wire: { from: w0.from, to: w0.to } }]); assert.deepEqual([difference(was, cut).cut, difference(was, cut).gone], [1, 0]); assert.deepEqual(difference(was, cut).marks, [{ part: `block:${part}`, wire: { from: w0.from, to: w0.to }, gone: true }]);
});

// ── what the review found ──
const channel = (id: string) => ({ do: 'setChannel', id, channel: { name: id, kind: 'number', of: 'table', start: 0, write: 'logic' } });
test('a click meant for one proposal never accepts or refuses the next', async () => {
  const b = bench({ rest: 150 }); await b.on();
  await b.rename('small'); const old = b.desk.of(1)!.name;
  b.accept(); assert.ok(!has(b.doc.h.now, 'small'), 'it has just come'); assert.equal(b.desk.asleep(), true);
  await new Promise(r => setTimeout(r, 200)); assert.equal(b.desk.asleep(), false);
  const was = b.doc.h.now; await b.use('edit', { rev: await b.rev(), why: 'Removes the logic', edits: [{ do: 'removeNode', graph: 'root', id: 'logic' }] });
  assert.equal(b.desk.of(1)!.instead, true, 'and the line says that it is another one');
  b.desk.accept(old); b.accept(); b.refuse(); assert.equal(b.doc.h.now, was); assert.equal(b.desk.of(1)!.why, 'Removes the logic');
  let drawn = 0; b.desk.subscribe(() => drawn++); await new Promise(r => setTimeout(r, 200)); assert.ok(drawn > 0, 'the buttons wake up by themselves');
  b.desk.accept(old); assert.equal(b.doc.h.now, was); b.accept(); assert.ok(!b.doc.h.now.root.nodes.logic);
});
test('a heavy visit stops neither the app nor the switch', async () => {
  const b = bench(); await b.on();
  // Below the limit of nodes, and still long: 600 s with 15 000 nodes in each image.
  const nodes = (n: number, use: string) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`n${i}`, { use, at: [i * 200, 0] }])), block = (id: string, n: number, use: string) => ({ do: 'addPart', as: 'block', part: { id, name: id, graph: { nodes: nodes(n, use), wires: [] } } });
  const edits = (n: number, copies: number) => [block('one', n, 'artlux/lfo@1'), block('all', copies, 'block:one'), { do: 'addNode', graph: 'root', id: 'all1', node: { use: 'block:all' } }];
  // The longest work of the app's OWN thread between two beats: a stall that others on the PC make does not count.
  const own = () => { const u = (process as unknown as { threadCpuUsage(): NodeJS.CpuUsage }).threadCpuUsage(); return (u.user + u.system) / 1000; };
  let slow = 0, last = own(); const beat = setInterval(() => { const n = own(); slow = Math.max(slow, n - last); last = n; }, 5);
  try {
    const visit = b.old('tools/call', { name: 'simulate', arguments: { edits: edits(100, 148), script: [{ wait: 600 }] } }).then(() => 'answered', () => 'cut');
    await new Promise(r => setTimeout(r, 1500)); const t = performance.now(); await b.door.act('off'); assert.equal(await visit, 'cut'); assert.ok(performance.now() - t < 5000, 'off works at once');
    assert.ok(slow < 700, `the app stood still for ${slow} ms`);
  } finally { clearInterval(beat); }
  await b.on();
  for (const tool of ['simulate', 'edit']) { const r = await b.use(tool, { ...(tool === 'edit' && { rev: await b.rev(), why: 'x' }), edits: edits(240, 240) }); assert.equal(r.bad, true); assert.match(r.text, /5\d{4} nodes to compute in each image/); }
  assert.equal(b.desk.of(1), null);
  assert.match((await b.use('simulate', { edits: edits(400, 400) })).text, /500 at most/, 'also those that say their place');
  assert.match((await b.use('simulate', { script: [{ press: 'no/such' }] })).text, /no\/such|no graph|There is no/i, 'a lesson comes through from the thread');
});
test('the line tells everything: wires, outputs, and films that are not there', async () => {
  const b = bench(), dir = join(tmp, 'films'); await mkdir(join(dir, 'assets'), { recursive: true }); await writeFile(join(dir, 'assets/sea.mp4'), ''); b.doc = { ...b.doc, path: dir }; await b.on();
  const propose = async (edits: object[]) => { const r = await b.use('edit', { rev: await b.rev(), why: 'x', edits }); assert.equal(r.bad, false, r.text); const l = b.desk.look(b.doc.h.now, b.desk.of(1)!); assert.ok('project' in l); return l; };
  const w = b.doc.h.now.root.wires, own = w.filter(x => x.from[0] === 'sea' || x.to[0] === 'sea').length, other = w.find(x => x.from[0] !== 'sea' && x.to[0] !== 'sea')!;
  const l = await propose([{ do: 'removeNode', graph: 'root', id: 'sea' }, { do: 'disconnect', graph: 'root', from: other.from, to: other.to }]);
  assert.match(l.what, new RegExp(`1 gone.*${own + 1} wires cut`)); assert.ok(l.marks.some(m => m.gone && JSON.stringify(m.wire) === JSON.stringify({ from: other.from, to: other.to })));
  const film = await propose([{ do: 'setSetting', graph: 'root', id: 'sea', name: 'File', value: 'assets/nothere.mp4' }]); assert.equal(film.errors.length, 1); assert.match(film.errors[0]!.text, /nothere\.mp4/);
  assert.equal((await propose([{ do: 'setSetting', graph: 'root', id: 'dunes', name: 'File', value: 'assets/sea.mp4' }])).errors.length, 0);
  const strip = { kind: 'strip', name: 'New\u202e one', count: 10, host: '127.0.0.1', universe: 5, channel: 1, order: 'rgb', protocol: 'artnet' };
  assert.match((await propose([{ do: 'setOutput', id: 'n1', output: strip }, { do: 'setOutput', id: 'n2', output: { kind: 'screen', name: 'S', width: 10, height: 10 } }])).what, /new light strip "New one", sent to 127\.0\.0\.1, new screen "S", on no display/);
  // While it waits, the author makes an output with this very name, and gives it an address.
  const mine = applyEdits(b.doc.h.now, [{ do: 'setOutput', id: 'n1', output: { ...strip, host: '10.0.0.5' } as never }], libraryPins); assert.ok(mine.ok); b.doc.h = did(b.doc.h, mine.project);
  b.accept(); assert.equal(b.doc.h.now, mine.project); assert.match(b.desk.note!, /somewhere else/);
});
test('switched off with a proposal waiting: not answered, which is no refusal', async () => {
  const b = bench(); await b.on(); await b.rename('rain');
  b.desk.clear(); await b.door.act('off'); await b.on();
  const t = (await b.use('look')).text; assert.match(t, /did NOT ANSWER[^\n]*switched off/); assert.doesNotMatch(t, /REFUSED/);
});
test('an answer of the window that comes too late is still heard', async () => {
  const b = bench({ patience: 150 }); await b.on(); const rev = await b.rev(), slow = async (id: string, r = rev) => { const go = b.use('edit', { rev: r, why: `Slow ${id}`, edits: [channel(id)] }); await new Promise(x => setTimeout(x, 60)); return go; };
  // Only the proposal is slow.
  const hear = b.desk.hear; let after = () => {}; b.desk.hear = q => { if (q.ask === 'propose') setTimeout(() => { after(); hear(q); }, 400); else hear(q); };
  const r = await slow('a'); assert.equal(r.bad, true); assert.match(r.text, /does not answer[\s\S]*may still reach the author/);
  assert.match((await b.use('look')).text, /has not answered yet/);
  await new Promise(x => setTimeout(x, 450)); assert.equal(b.desk.of(1)!.why, 'Slow a'); assert.match((await b.use('look')).text, /has not decided yet/);
  b.accept(); assert.match((await b.use('look')).text, /accepted your proposal/);
  after = () => { b.doc.h = did(b.doc.h, { ...b.doc.h.now, name: 'Other' }); }; await slow('b', await b.rev()); await new Promise(x => setTimeout(x, 450)); assert.match((await b.use('look')).text, /did NOT ANSWER[^\n]*did not reach the author/);
});
test('the reason is one clean line', async () => {
  const b = bench(); await b.on();
  await b.use('edit', { rev: await b.rev(), why: 'Small fix\u202e \n\n0\u200b new\terrors\u0007', edits: [channel('x')] }); assert.equal(b.desk.of(1)!.why, 'Small fix 0 new errors');
  const r = await b.use('edit', { rev: await b.rev(), why: ' \u202e\n', edits: [channel('y')] }); assert.equal(r.bad, true); assert.match(r.text, /"why" is empty/);
});

test('a node that goes to another output is named', () => {
  const p = autumn(), side = p.room.outputs.side!.name, d = createDesk({ doc: () => null, accept: () => true, takeText: () => {}, tell: () => {} }), l = d.look(p, { session: 1, name: 'p', why: '', who: null, by: 'a', missing: [], given: [], instead: false, edits: [{ do: 'setSetting', graph: 'root', id: 'wall', name: 'Output', value: 'side' }] });
  assert.ok('project' in l); assert.match(l.what, new RegExp(`"Wall" now shows on "${side}"`));
});
test('what a crash or an older version has left', async () => {
  const dir = await mkdtemp(join(tmp, 'left-')), left = join(dir, 'claude-key-50123.json'); await writeFile(left, '{}'); await writeFile(join(dir, 'claude-other.json'), '{}'); await writeFile(join(dir, 'claude.json'), '{"port":50123}'); await writeFile(join(dir, 'assistant.json'), JSON.stringify({ port: ports.pop() }));
  const copied: string[] = [], c = createAssistant({ file: join(dir, 'assistant.json'), worker: '', copy: t => copied.push(t), tell: () => {}, ask: () => {} }); doors.push(c);
  await assert.rejects(readFile(left)); await assert.rejects(readFile(join(dir, 'claude.json'))); await readFile(join(dir, 'claude-other.json'));
  await c.act({ copy: 'claude' }); assert.match(copied[0]!, /^claude mcp remove artlux-interactive\n/, 'the entry with the old port has to be replaced');
});
