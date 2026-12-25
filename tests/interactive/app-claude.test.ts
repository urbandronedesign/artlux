// The door for Claude and what it does with a piece, over real HTTP, with a false window: no Electron, a random port, a file of its own for the key.
import assert from 'node:assert/strict';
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
import { createClaude } from '../../src/interactive/main/claude.ts';
import type { ClaudeNow } from '../../src/interactive/preload/claude.ts';
import { createDesk, difference } from '../../src/interactive/renderer/proposal.ts';

const V = '2026-07-28', META = 'io.modelcontextprotocol/', tmp = await mkdtemp(join(tmpdir(), 'ix-claude-'));
/** A test that fails must not leave its door open: the run would never end. */
const doors: { stop(): void }[] = [];
afterEach(() => { for (const d of doors.splice(0)) d.stop(); });
after(() => rm(tmp, { recursive: true, force: true }));
type Reply = { status: number; body: any; headers: Record<string, unknown> };
/** Not `fetch`: that one does not let us lie about Host and Origin. */
const http = (port: number, headers: Record<string, string>, body?: string | Buffer, o: { method?: string; path?: string } = {}) => new Promise<Reply>((res, rej) => {
  const q = request({ host: '127.0.0.1', port, method: o.method ?? 'POST', path: o.path ?? '/mcp', headers, agent: false }, r => { let t = ''; r.setEncoding('utf8').on('data', d => { t += d; }).on('end', () => res({ status: r.statusCode!, body: t ? JSON.parse(t) : null, headers: r.headers })); });
  q.on('error', rej); q.end(body);
});

let files = 0;
const keyFile = (port: number) => join(tmp, `claude-key-${port}.json`);
function bench(o: { file?: string; quiet?: number; patience?: number; deaf?: boolean; rest?: number; maxMs?: number } = {}) {
  const file = o.file ?? join(tmp, `${++files}.json`), said: ClaudeNow[] = [], copied: string[] = [], w = { deaf: !!o.deaf, big: 0, asked: 0, late: 0, before: () => {} };
  let doc: { session: number; path: string | null; h: History } | null = { session: 1, path: null, h: createHistory(autumn()) }, play = startPlay(doc.h.now, 0).play;
  const claude = createClaude({ file, worker: new URL('../../packages/ix-mcp/src/worker.ts', import.meta.url), copy: t => copied.push(t), tell: n => said.push(n), quiet: o.quiet ?? 60_000, patience: o.patience ?? 2000, ask: q => { if (!w.deaf) setTimeout(() => { w.before(); desk.hear(structuredClone(q)); }, w.late); } });
  doors.push(claude);
  const desk = createDesk({ doc: () => doc && { session: doc.session, path: doc.path, project: doc.h.now, running: { play, out: playFrame(play, { t: play.t, hands: [], touch: [] }).out } }, takeText: () => {},
    accept: (s, from, p) => { if (!doc || doc.session !== s || doc.h.now !== from) return false; doc.h = did(doc.h, p); return true; }, tell: m => { const c = structuredClone(m); if ('answer' in c && c.answer && 'n' in c.answer) { w.asked++; if (c.answer.project) w.big++; } claude.heard(c); } }, o.rest ?? 0);
  let id = 0;
  const me = {
    claude, desk, said, copied, w, file, get doc() { return doc!; }, set doc(d) { doc = d; if (d) play = startPlay(d.h.now, 0).play; },
    key: '', port: 0,
    /** As Claude Code does it: the port from its settings, the key from the file it is told of. */
    async on() { const n = await claude.act('on'); me.port = JSON.parse(await readFile(file, 'utf8')).port; me.key = JSON.parse(await readFile(keyFile(me.port), 'utf8')).Authorization.slice(7); return n; },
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

test('off: nothing listens, not at the start, and not after off; the port stays, the key never does', async () => {
  const b = bench();
  assert.equal((await b.claude.act('state')).state, 'off');
  await assert.rejects(readFile(b.file), 'nothing is made before the author wants it');
  await b.claude.act('copy'); assert.deepEqual(b.copied, []);
  assert.equal((await b.on()).state, 'on');
  const { key, port } = b;
  assert.match(key, /^[\w-]{43}$/); assert.ok(!(await readFile(b.file, 'utf8')).includes(key));
  assert.equal((await b.old('ping')).status, 200);
  // Somebody who still waits for an answer, and somebody who stays connected and says nothing.
  b.w.deaf = true; const open = b.old('tools/list').then(() => 'answered', () => 'cut');
  const s = connect(port, '127.0.0.1'), gone = new Promise(r => s.on('close', r)); s.on('error', () => {}); await new Promise<void>(r => s.on('connect', () => r()));
  const t = performance.now();
  b.claude.stop(); await gone; assert.equal(await open, 'cut');
  assert.ok(performance.now() - t < 500); assert.equal(await refused(port), true);
  assert.equal((await b.claude.act('on')).state, 'off', 'the app is ending');
  const c = bench({ file: b.file });
  assert.equal((await c.claude.act('state')).state, 'off', 'a new start of the app is off again');
  assert.equal(await refused(port), true);
  await assert.rejects(readFile(keyFile(port)), 'no key is left behind');
  await c.on(); assert.equal(c.port, port); assert.notEqual(c.key, key);
  assert.equal((await http(port, c.head({ Authorization: `Bearer ${key}` }), '{}')).status, 401, 'the old key opens nothing');
  const second = c.key; await c.claude.act('off'); await c.on(); assert.notEqual(c.key, second);
  await Promise.all([c.claude.act('on'), c.claude.act('on')]); await c.claude.act('off'); assert.equal(await refused(port), true);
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
  b.claude.stop();
});
test('not from another computer', async t => {
  const b = bench(); await b.on();
  const other = Object.values(networkInterfaces()).flat().find(n => n && n.family === 'IPv4' && !n.internal);
  if (!other) { t.skip('no network here'); b.claude.stop(); return; }
  assert.equal(await new Promise(res => { const s = connect({ port: b.port, host: other.address, timeout: 1500 }); s.on('connect', () => { s.destroy(); res('open'); }); s.on('error', () => res('closed')); s.on('timeout', () => { s.destroy(); res('closed'); }); }), 'closed');
  b.claude.stop();
});

test('too large, too many, and nonsense', async () => {
  const b = bench(); await b.on();
  assert.equal((await http(b.port, b.head(), Buffer.alloc(2_000_001, 32))).status, 413);
  // Whoever says that much is coming hears it before anything has come; and an endless one is cut off.
  const cut = await new Promise<{ status: number; ms: number }>((res, rej) => { const t = performance.now(), q = request({ host: '127.0.0.1', port: b.port, method: 'POST', path: '/mcp', headers: { ...b.head(), 'Content-Length': '3000000' }, agent: false }, r => { r.resume(); r.on('close', () => res({ status: r.statusCode!, ms: performance.now() - t })); }); q.on('error', rej); q.flushHeaders(); });
  assert.equal(cut.status, 413); assert.ok(cut.ms < 2500, `${cut.ms} ms`);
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
  b.claude.stop();
});

test('both versions of MCP, as the specification says it for HTTP', async () => {
  const b = bench(); await b.on();
  const hello = await http(b.port, b.head(), JSON.stringify({ jsonrpc: '2.0', id: 'x', method: 'initialize', params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' } } }));
  assert.equal(hello.status, 200); assert.equal(hello.body.id, 'x'); assert.equal(hello.body.result.protocolVersion, '2025-11-25'); assert.equal(hello.headers['mcp-session-id'], undefined);
  const list = await b.old('tools/list');
  assert.deepEqual(list.body.result.tools.map((t: any) => t.name), ['look', 'find', 'edit', 'check', 'simulate', 'now'], 'nothing to undo with: it only proposes'); assert.equal(list.body.result.tools[2].title, 'Propose a change');
  assert.equal((await b.old('ping', {}, { 'MCP-Protocol-Version': '1999-01-01' })).status, 400);
  const d = await b.modern('server/discover'); assert.equal(d.status, 200); assert.deepEqual(d.body.result.supportedVersions, [V]);
  assert.equal((await b.modern('tools/call', { name: 'look' })).body.result.isError, false);
  assert.equal((await b.modern('tools/call', { name: 'look' }, { 'Mcp-Name': `=?base64?${Buffer.from('look').toString('base64')}?=` })).status, 200);
  for (const more of [{ 'Mcp-Name': 'edit' }, { 'Mcp-Method': 'tools/list' }, { 'MCP-Protocol-Version': '2025-11-25' }]) { const r = await b.modern('tools/call', { name: 'look' }, more); assert.equal(r.status, 400); assert.equal(r.body.error.code, -32020); }
  assert.equal((await b.old('tools/list', {}, { 'MCP-Protocol-Version': V })).body.error.code, -32020, 'a new header on an old body');
  const no = await b.modern('no/such'); assert.equal(no.status, 404); assert.equal(no.body.error.code, -32601);
  const v = await http(b.port, b.head({ 'MCP-Protocol-Version': '2030-01-01', 'Mcp-Method': 'tools/list' }), JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { [`${META}protocolVersion`]: '2030-01-01' } } }));
  assert.equal(v.status, 400); assert.equal(v.body.error.code, -32022); assert.deepEqual(v.body.error.data.supported, [V]);
  b.claude.stop();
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
  b.claude.stop();
});
test('refused, replaced, or it does not fit any more: nothing is done, and Claude hears why', async () => {
  const b = bench(); await b.on();
  await b.rename('one'); b.refuse(); assert.match((await b.use('look')).text, /REFUSED/); assert.ok(!has(b.doc.h.now, 'one'));
  await b.rename('two');
  const r = await b.use('edit', { rev: await b.rev(), why: 'No water', edits: [{ do: 'removeNode', graph: 'root', id: 'switch' }] }); assert.equal(r.bad, false, r.text); assert.equal(b.desk.of(1)!.why, 'No water', 'one waits at a time');
  const mine = applyEdits(b.doc.h.now, [{ do: 'removeNode', graph: 'root', id: 'switch' }], libraryPins); assert.ok(mine.ok); b.doc.h = did(b.doc.h, mine.project);
  assert.ok('reason' in b.desk.look(b.doc.h.now, b.desk.of(1)!));
  b.accept(); assert.equal(b.doc.h.now, mine.project); assert.match(b.desk.note!, /does not fit/); assert.match((await b.use('look')).text, /REFUSED[\s\S]*does not fit the piece as it is now/);
  b.claude.stop();
});
test('the piece changes while Claude thinks: refused, and read again', async () => {
  const b = bench(); await b.on();
  const rev = await b.rev(), mine = applyEdits(b.doc.h.now, [{ do: 'setChannel', id: 'mine', channel: { name: 'mine', kind: 'number', of: 'table', start: 5, write: 'logic' } }], libraryPins); assert.ok(mine.ok); b.doc.h = did(b.doc.h, mine.project);
  const r = await b.use('edit', { rev, why: 'late', edits: [{ do: 'removeNode', graph: 'root', id: 'logic' }] }); assert.equal(r.bad, true); assert.match(r.text, /changed since you read it/); assert.equal(b.desk.of(1), null);
  // Exactly between the last reading and the proposal: the window sees it.
  const own = b.doc.h.now; assert.deepEqual((() => { let a: unknown; const d = createDesk({ doc: () => ({ session: 1, path: null, project: own, running: null! }), accept: () => true, takeText: () => {}, tell: m => { a = m; } }); d.hear({ id: 1, ask: 'project', session: null, have: null }); d.hear({ id: 2, ask: 'propose', session: 1, on: 7, name: 'p', why: '', edits: [], missing: [] }); return a; })(), { id: 2, answer: { ok: false, changed: true, reason: 'the piece was changed since' } });
  b.claude.stop();
});
test('the window: who was replaced is refused, and nothing is taken for another piece', () => {
  const told: unknown[] = [], own = autumn(), d = createDesk({ doc: () => ({ session: 1, path: null, project: own, running: null! }), accept: () => true, takeText: () => {}, tell: m => told.push('is' in m ? [m.name, m.is] : 'answer' in m ? m.answer : m) }), q = { ask: 'propose' as const, on: 1, why: 'x', edits: [], missing: [] };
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

test('another piece is opened: what waited is gone, and Claude is told; none open is said too', async () => {
  const b = bench(); await b.on();
  await b.rename('rain');
  b.doc = { session: 2, path: null, h: createHistory({ ...autumn(), name: 'Winter' }) };
  assert.equal(b.desk.of(2), null, 'the line is not shown over the other piece'); b.accept(); assert.ok(!has(b.doc.h.now, 'rain'));
  const l = await b.use('look'); assert.match(l.text, /"Winter"/); assert.match(l.text, /did not answer your proposal "Call it rain"/); assert.doesNotMatch((await b.use('look')).text, /NOTICE/);
  // Between the question which piece is open and the reading of it.
  let n = 0; b.w.before = () => { if (++n === 2) b.doc = { session: 9, path: null, h: createHistory(autumn()) }; }; const r = await b.use('look'); b.w.before = () => {}; assert.equal(r.bad, true); assert.match(r.text, /just opened another piece/);
  b.doc = null!; const none = await b.use('look'); assert.equal(none.bad, true); assert.match(none.text, /no piece is open/); assert.equal((await b.old('tools/list')).body.result.tools.length, 6);
  b.doc = { session: 3, path: null, h: createHistory(autumn()) }; assert.equal((await b.use('look')).bad, false);
  b.claude.stop();
});
test('a window that does not answer costs an answer, never the door', async () => {
  const b = bench({ patience: 80 }); await b.on(); await b.rename('rain'); b.w.deaf = true;
  const r = await b.use('look'); assert.equal(r.bad, true); assert.match(r.text, /does not answer/);
  b.w.deaf = false; assert.match((await b.use('look')).text, /has not decided yet/, 'and what waited still waits');
  b.claude.stop();
});
test('now reads the running visit, and changes nothing', async () => {
  const b = bench(); await b.on();
  const r = await b.use('now'); assert.equal(r.bad, false, r.text); assert.match(r.text, /## states/); assert.match(r.text, /## channels/);
  b.claude.stop();
});
test('a request that is given up stops', async () => {
  const b = bench(); await b.on(); const rev = await b.rev();
  b.w.late = 60;
  await new Promise<void>(res => { const q = request({ host: '127.0.0.1', port: b.port, method: 'POST', path: '/mcp', headers: b.head(), agent: false }); q.on('error', () => res()); q.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'edit', arguments: { rev, why: 'given up', edits: [{ do: 'removeNode', graph: 'root', id: 'logic' }] } } })); setTimeout(() => q.destroy(), 90); });
  await new Promise(r => setTimeout(r, 500)); b.w.late = 0; assert.equal(b.desk.of(1), null);
  assert.equal((await b.use('look')).bad, false);
  b.claude.stop();
});

test('files: only those of the folder of the piece, and no link out of it', async () => {
  const b = bench(), dir = join(tmp, 'piece'), out = join(tmp, 'outside'); await mkdir(join(dir, 'assets'), { recursive: true }); await mkdir(out);
  await writeFile(join(dir, 'assets/sea.mp4'), ''); await writeFile(join(out, 'secret.mp4'), ''); await symlink(out, join(dir, 'assets/link'), 'junction');
  await b.on(); assert.match((await b.use('look', { at: ['assets'] })).text, /none|no file|nothing/i, 'never saved: no folder');
  b.doc = { ...b.doc, path: dir };
  const t = (await b.use('look', { at: ['assets'] })).text; assert.match(t, /assets\/sea\.mp4/); assert.doesNotMatch(t, /secret/); assert.ok(!t.includes(tmp));
  const c = (await b.use('check')).text; assert.match(c, /dunes\.mp4/); assert.doesNotMatch(c, /sea\.mp4/);
  for (const [f, there] of [['assets/sea.mp4', true], ['assets\\sea.mp4', true], ['../outside/secret.mp4', false], ['assets/../../outside/secret.mp4', false], ['assets/link/secret.mp4', false], [join(out, 'secret.mp4'), false], ['assets', false], ['', false]] as const) assert.equal(await hasFile(dir, f), there, f);
  b.claude.stop();
});

test('the line for Claude Code: right, only for the clipboard, and new when another program has the port', async () => {
  const b = bench(); await b.on(); await b.claude.act('copy');
  const setup = join(tmp, 'claude-code.json'), text = await readFile(setup, 'utf8'), told = JSON.parse(text);
  assert.deepEqual(b.copied, [`${process.platform === 'win32' ? 'type' : 'cat'} "${setup}" | claude mcp add-json artlux-interactive -`]);
  assert.equal(told.url, `http://127.0.0.1:${b.port}/mcp`); assert.ok(told.headersHelper.includes(keyFile(b.port))); assert.match(text, /^[\x20-\x7e]*$/);
  assert.equal(JSON.parse(execSync(told.headersHelper, { encoding: 'utf8' })).Authorization, `Bearer ${b.key}`, 'and what it runs gives the key');
  assert.ok(!JSON.stringify([b.said, b.copied, told]).includes(b.key), 'neither the window, nor the line, nor the settings of Claude Code ever have the key');
  const { port } = b; b.claude.stop();
  const thief = createServer(); await new Promise<void>(r => thief.listen(port, '127.0.0.1', r));
  const c = bench({ file: b.file }), n = await c.on(); assert.equal(n.moved, true); assert.notEqual(c.port, port); await assert.rejects(readFile(keyFile(port)), 'the other program is told no key');
  await c.claude.act('copy'); assert.match(c.copied[0]!, /^claude mcp remove artlux-interactive\n(type|cat) /);
  c.claude.stop(); thief.close();
  await writeFile(b.file, '{"port":80}'); const d = bench({ file: b.file }); await d.on(); assert.match(d.key, /^[\w-]{43}$/); assert.ok(d.port > 1023); d.claude.stop();
});
test('connected is said while somebody asks now and then', async () => {
  const b = bench({ quiet: 60 }); await b.on(); assert.deepEqual(b.said.map(s => s.state), ['on']);
  await b.old('ping'); assert.equal(b.said.at(-1)!.state, 'connected'); await new Promise(r => setTimeout(r, 200)); assert.equal(b.said.at(-1)!.state, 'on');
  b.claude.stop(); assert.equal(b.said.at(-1)!.state, 'off');
});

test('what is marked in a proposal', () => {
  const was = autumn(), id = Object.keys(was.root.nodes)[0]!, n = was.root.nodes[id]!;
  const with1 = (x: object): Project => ({ ...was, root: { ...was.root, nodes: { ...was.root.nodes, [id]: { ...n, ...x } } } });
  assert.deepEqual(difference(was, structuredClone(was)), { marks: [], fresh: 0, changed: 0, gone: 0, wired: 0, cut: 0 });
  assert.deepEqual(difference(was, with1({ at: [999, 999] })).marks, [], 'only moved');
  assert.deepEqual(difference(was, with1({ name: 'Other' })), { marks: [{ node: id }], fresh: 0, changed: 1, gone: 0, wired: 0, cut: 0 });
  const [auto, a] = Object.entries(was.root.nodes).find(([, x]) => x.machine)!, m = a.machine!, arrow = m.arrows[0]!;
  const less: Project = { ...was, root: { ...was.root, nodes: { ...was.root.nodes, [auto]: { ...a, machine: { ...m, arrows: m.arrows.slice(1) } } } } };
  assert.deepEqual(difference(was, less), { marks: [{ node: auto }], fresh: 0, changed: 1, gone: 1, wired: 0, cut: 0 });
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
  let slow = 0, last = performance.now(); const beat = setInterval(() => { const n = performance.now(); slow = Math.max(slow, n - last); last = n; }, 5);
  try {
    const visit = b.old('tools/call', { name: 'simulate', arguments: { edits: edits(100, 148), script: [{ wait: 600 }] } }).then(() => 'answered', () => 'cut');
    await new Promise(r => setTimeout(r, 1500)); const t = performance.now(); await b.claude.act('off'); assert.equal(await visit, 'cut'); assert.ok(performance.now() - t < 500, 'off works at once');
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
  b.desk.clear(); await b.claude.act('off'); await b.on();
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
  const p = autumn(), side = p.room.outputs.side!.name, d = createDesk({ doc: () => null, accept: () => true, takeText: () => {}, tell: () => {} }), l = d.look(p, { session: 1, name: 'p', why: '', missing: [], instead: false, edits: [{ do: 'setSetting', graph: 'root', id: 'wall', name: 'Output', value: 'side' }] });
  assert.ok('project' in l); assert.match(l.what, new RegExp(`"Wall" now shows on "${side}"`));
});
test('what a crash or an older version has left', async () => {
  const dir = await mkdtemp(join(tmp, 'left-')), file = join(dir, 'claude.json'), left = join(dir, 'claude-key-50123.json'); await writeFile(left, '{}'); await writeFile(join(dir, 'claude-other.json'), '{}');
  const probe = createServer(); await new Promise<void>(r => probe.listen(0, '127.0.0.1', r)); const { port } = probe.address() as { port: number }; await new Promise(r => probe.close(r));
  await writeFile(file, JSON.stringify({ key: 'x'.repeat(43), port }));
  const c = createClaude({ file, worker: '', copy: () => {}, tell: () => {}, ask: () => {} }); doors.push(c);
  await assert.rejects(readFile(left)); await readFile(join(dir, 'claude-other.json'));
  const n = await c.act('on'); assert.equal(n.moved, true, 'the line with the key in it has to be replaced'); assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { port });
});
