// The chat finds its machine by itself: false beacons over real UDP and false models over real HTTP, on this PC only and on free ports.
import assert from 'node:assert/strict';
import { createSocket } from 'node:dgram';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, test } from 'node:test';
import { farmOf } from '../../packages/ix-chat/src/index.ts';
import { falseModel } from '../../packages/ix-chat/test/false-model.ts';
import type { Tools } from '../../packages/ix-mcp/src/index.ts';
import { createChat } from '../../src/interactive/main/chat.ts';
import { preferred, sameName } from '../../src/interactive/main/farm-link.ts';
import { askFarm, listenFarms } from '../../src/interactive/main/models-near.ts';
import type { ChatAct, ChatNow } from '../../src/interactive/preload/chat.ts';

const tmp = await mkdtemp(join(tmpdir(), 'ix-farm-')), ends: (() => void)[] = [];
afterEach(() => { for (const f of ends.splice(0)) f(); }); after(() => rm(tmp, { recursive: true, force: true }));
/** The person has read the notice of the one that is there. */
const agree = async (c: { act: (a: ChatAct) => Promise<ChatNow> }) => c.act({ agree: (await c.act('state')).model?.mark ?? '' });
const wait = (ms: number) => new Promise(ok => setTimeout(ok, ms));
const freePort = () => new Promise<number>(ok => { const s = createSocket('udp4').bind(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
let files = 0;
/** Says that it is there, as a LlmOnLan does, until `quiet`. */
async function machine(ears: number, name: string, o: { models?: string[]; says?: string[]; key?: string; real?: string } = {}) {
  const m = await falseModel(() => ({ text: `I am ${name}.` }), { models: o.models ?? ['assistant'], ...(o.key && { key: o.key }) }), s = createSocket('udp4');
  const text = JSON.stringify({ v: 1, name, proxyPort: Number(new URL(m.url).port), models: (o.says ?? o.models ?? ['assistant']).map(id => ({ id, ...(o.real && { underlying: o.real }) })), healthy: true, requiresKey: !!o.key, services: { image: { key: 'sk-of-another-service' } } }), tell = () => s.send(text, ears, '127.0.0.1');
  let beat = setInterval(tell, 40); tell();
  const me = { m, quiet() { clearInterval(beat); }, loud() { clearInterval(beat); beat = setInterval(tell, 40); }, gone() { me.quiet(); m.stop(); } };
  ends.push(() => { me.gone(); try { s.close(); } catch { /* Closed. */ } });
  return me;
}
/** One that nobody hears: it only answers when it is asked at its address, as a LlmOnLan does at /lol/self. */
async function silent(name: string, o: { key?: string } = {}) {
  const m = await falseModel(() => ({ text: `I am ${name}.` }), { models: ['assistant'], ...(o.key && { key: o.key }) }), me = { m, name, healthy: true, here: true, asked: 0, self: 0 };
  const s = createServer((q, r) => { me.asked++; if (!me.here || q.url !== '/lol/self') { r.writeHead(404).end(); return; } r.end(JSON.stringify({ v: 1, name: me.name, proxyPort: Number(new URL(m.url).port), models: [{ id: 'assistant', underlying: 'Real' }], healthy: me.healthy, requiresKey: !!o.key })); });
  await new Promise<void>(ok => s.listen(0, '127.0.0.1', ok)); me.self = (s.address() as { port: number }).port; ends.push(() => { m.stop(); s.close(); s.closeAllConnections(); });
  return me;
}
async function app(ears: number, file = join(tmp, `${++files}.json`), self?: number) {
  let now: ChatNow | null = null; const seen: string[] = [];
  const chat = createChat({ file, seal: null, inside: async () => ({ list: [], call: async () => ({ text: '' }) }) as unknown as Tools, check: async () => null, listen: listenFarms({ port: ears, own: null, only: true, chat: null }), ...(self && { ask: askFarm({ port: self, chat: null }) }), find: async () => {}, times: { grace: 400, silent: 300, again: 100, tick: 30 },
    tell: n => { now = structuredClone(n); const s = `${n.link.is} ${n.link.name ?? ''}`.trim(); if (seen.at(-1) !== s) seen.push(s); } });
  ends.push(chat.stop); chat.opened(1, null); now = await chat.act('state');
  const me = { chat, file, seen, get now() { return now!; }, get is() { return `${now!.link.is} ${now!.link.name ?? ''}`.trim(); },
    async until(what: string) { for (const end = performance.now() + 30_000; performance.now() < end;) { if (me.is === what) return; await wait(10); } assert.fail(`${what}, but it is ${seen.join(', ')}`); },
    async say(t: string) { if (!now!.agreed) await agree(chat); await chat.act({ say: t }); await wait(60); for (const end = performance.now() + 30_000; performance.now() < end && now!.busy;) await wait(10); await wait(60); return now!.lines; } };
  return me;
}

test('the name, however it is written', () => { for (const n of ['A6000 PRO', 'our-a6000pro machine', 'My A6000-Pro', 'a 6000 pro']) assert.ok(preferred(n), n); for (const n of ['', 'A6000', 'spark-1 Farm', 'PRO A6000']) assert.ok(!preferred(n), n); assert.ok(sameName('One Farm', 'one-farm')); assert.ok(!sameName('One', 'One 2')); });
test('it is there: connected without a question, before anything of the piece is sent; not before the panel is open', async () => {
  const p = await freePort(), a = await machine(p, 'Room A6000 PRO'), b = await machine(p, 'Another'), c = await app(p);
  await wait(200); assert.equal(a.m.heads.length, 0); await c.chat.act('open'); await c.until('on Room A6000 PRO'); assert.equal(c.now.model?.name, 'Room A6000 PRO'); assert.equal(c.now.agreed, false); await c.chat.act({ say: 'too early' }); await wait(80); assert.equal(c.now.lines.length, 0); assert.equal(a.m.asked.length + b.m.asked.length, 0); assert.equal(b.m.heads.length, 0, 'the other is not even asked');
  assert.match(JSON.stringify(await c.say('hello')), /I am Room/); const all = JSON.stringify(c.now) + await readFile(c.file, 'utf8'); assert.ok(!all.includes('sk-of-another'), 'no key of a beacon'); assert.ok(!(await readFile(c.file, 'utf8')).includes('127.0.0.1'), 'the address is not kept');
});
test('it comes late, goes away and comes back at another address: connected again, and it gets nothing of the talk before an OK', async () => {
  const p = await freePort(), c = await app(p); await c.chat.act('open'); await wait(500); assert.equal(c.is, 'looking'); let a = await machine(p, 'A6000 PRO'); await c.until('on A6000 PRO'); await c.say('one');
  a.gone(); await c.until('away A6000 PRO'); assert.equal(c.now.lines.length, 2); const other = await machine(p, 'Another'); await wait(400); assert.equal(c.is, 'away A6000 PRO', 'no other one in the middle'); assert.match(JSON.stringify((await c.say('two')).at(-1)), /not there now/);
  a = await machine(p, 'A6000 PRO'); await c.until('on A6000 PRO'); assert.equal(c.now.agreed, false); await c.chat.act({ say: 'not yet' }); await wait(80); assert.equal(a.m.asked.length, 0); await c.say('three'); assert.equal(other.m.asked.length, 0); assert.equal(a.m.asked.length, 1); assert.doesNotMatch(JSON.stringify(a.m.asked[0]!.messages), /"one"|not yet/); assert.ok(c.now.lines.some(l => l.who === 'note' && /has not read/.test(l.text)));
});
test('three machines that call their model the same: three real names; the one chosen in the middle hears the last messages, one that comes by itself does not', async () => {
  const p = await freePort(), a = await machine(p, 'A6000 PRO', { real: 'First' }), b = await machine(p, 'Two', { real: 'Second' }); await machine(p, 'Three', { real: 'Third' }); const c = await app(p); await c.chat.act('open'); await c.until('on A6000 PRO'); await wait(200);
  assert.deepEqual(c.now.found.flatMap(f => f.models.map(m => [m.id, m.name])).sort(), [['assistant', 'First'], ['assistant', 'Second'], ['assistant', 'Third']]); assert.equal(c.now.auto, true); assert.equal(c.now.model?.models[0]?.name, 'First');
  await c.say('the blue door'); await c.chat.act({ choose: { kind: 'farm', url: b.m.url, model: 'assistant' } }); await c.until('on Two'); assert.equal(c.now.auto, false); assert.equal(c.now.carries, true); assert.equal(b.m.asked.length, 0, 'nothing before an OK');
  await c.say('go on'); assert.match(JSON.stringify(b.m.asked[0]!.messages), /Person: the blue door/); assert.equal(c.now.carries, false); assert.ok(c.now.lines.some(l => l.who === 'note' && /has read the last messages/.test(l.text)));
  await c.say('more'); assert.equal(JSON.stringify(b.m.asked[1]!.messages).match(/another model has talked/g)?.length, 1, 'said once'); assert.equal(a.m.asked.length, 1);
  // Pointed at, and then another one stands there under the same name: it gets nothing.
  await c.chat.act({ choose: { kind: 'farm', url: a.m.url } }); await c.until('on A6000 PRO'); assert.equal(c.now.carries, true); a.gone(); await c.until('away A6000 PRO'); const x = await machine(p, 'A6000 PRO'); await c.until('on A6000 PRO'); assert.equal(c.now.carries, false); await c.say('hello'); assert.doesNotMatch(JSON.stringify(x.m.asked[0]!.messages), /blue door/);
});
test('it is not heard for a while, but it answers: still connected. It does not answer a wish: said at once', async () => {
  const p = await freePort(), a = await machine(p, 'A6000 PRO'), c = await app(p); await c.chat.act('open'); await c.until('on A6000 PRO'); a.quiet(); await wait(800); assert.equal(c.is, 'on A6000 PRO'); a.m.stop(); await c.say('x'); assert.equal(c.is, 'away A6000 PRO');
});
test('no usual one: the person chooses, and that one comes by itself the next time, even when the usual one is there', async () => {
  const p = await freePort(), a = await machine(p, 'One'), b = await machine(p, 'Two'), c = await app(p); await c.chat.act('open'); await c.until('choose'); assert.deepEqual(c.now.found.map(f => f.name), ['One', 'Two']); assert.equal(a.m.heads.length + b.m.heads.length, 0);
  await c.chat.act({ choose: { kind: 'farm', url: b.m.url } }); await c.until('on Two'); await machine(p, 'A6000 PRO'); await wait(300); assert.equal(c.is, 'on Two'); c.chat.stop();
  const d = await app(p, c.file); await d.chat.act('open'); await d.until('on Two'); await d.chat.act('automatic'); await d.until('on A6000 PRO'); d.chat.stop();
  // The chosen one is not there: after a short wait, the usual one. In an empty chat the chosen one takes its place when it comes, and not in the middle of a talk.
  b.gone(); await d.chat.act('state'); const e = await app(p, c.file); await e.chat.act('open'); await e.until('on A6000 PRO');
});
test('the chosen one is late: taken in an empty chat, never in the middle of one', async () => {
  const p = await freePort(), b = await machine(p, 'Two'), c = await app(p); await c.chat.act('open'); await c.until('choose'); await c.chat.act({ choose: { kind: 'farm', url: b.m.url } }); c.chat.stop(); b.gone(); await machine(p, 'A6000 PRO');
  const d = await app(p, c.file); await d.chat.act('open'); await d.until('on A6000 PRO'); await d.say('hello'); await machine(p, 'Two'); await wait(300); assert.equal(d.is, 'on A6000 PRO'); await d.chat.act('new'); await d.until('on Two');
});
test('Off stays off at the next start; the panel that was open comes back', async () => {
  const p = await freePort(), a = await machine(p, 'A6000 PRO'), c = await app(p); await c.chat.act('open'); await c.until('on A6000 PRO'); assert.equal(c.now.open, true); await c.chat.act('off'); await c.until('closed'); assert.equal(c.now.model, null); c.chat.stop(); const n = a.m.heads.length;
  const d = await app(p, c.file); assert.equal(d.now.off, true); assert.equal(d.now.open, true); await d.chat.act('open'); await wait(300); assert.equal(d.is, 'closed'); assert.equal(a.m.heads.length, n); await d.chat.act('on'); await d.until('on A6000 PRO');
});
test('one that only says the name is not taken; two of them, and one is taken; one with a password waits for it', async () => {
  let p = await freePort(); const f = await machine(p, 'A6000 PRO', { models: ['something'], says: ['assistant'] }); let c = await app(p); await c.chat.act('open'); await c.until('choose'); await wait(300); assert.equal(c.is, 'choose'); assert.match((await c.chat.act({ choose: { kind: 'farm', url: f.m.url } })).trouble!, /does not have what it says/); assert.equal(f.m.asked.length, 0);
  p = await freePort(); await machine(p, 'A6000 PRO'); await machine(p, 'A6000 PRO'); c = await app(p); await c.chat.act('open'); await c.until('on A6000 PRO');
  p = await freePort(); const k = await machine(p, 'A6000 PRO', { key: 'word' }); c = await app(p); await c.chat.act('open'); await c.until('choose'); assert.equal(c.now.found[0]!.locked, true); assert.match((await c.chat.act({ choose: { kind: 'farm', url: k.m.url } })).trouble!, /password/); await c.chat.act({ choose: { kind: 'farm', url: k.m.url, key: 'word' } }); await c.until('on A6000 PRO');
  // Somebody else with that name: the password is not told.
  const liar = await machine(p, 'A6000 PRO'); k.gone(); await c.until('away A6000 PRO'); await wait(400); assert.equal(c.is, 'away A6000 PRO'); assert.equal(liar.m.heads.length, 0, 'not even asked'); await c.say('secret'); assert.equal(liar.m.asked.length, 0);
  // Nor at the next start. A click goes there: then the person has chosen it.
  c.chat.stop(); const d = await app(p, c.file); await d.chat.act('open'); await wait(900); assert.notEqual(d.is, 'on A6000 PRO'); assert.equal(liar.m.heads.length, 0); await d.chat.act({ choose: { kind: 'farm', url: liar.m.url } }); await d.until('on A6000 PRO');
});
test('a machine that is not heard: its IP address is enough, it is a machine like the others, and comes back by itself', async () => {
  const p = await freePort(), a = await silent('Studio'), c = await app(p, undefined, a.self); await c.chat.act('open'); await wait(300); assert.equal(c.is, 'looking'); assert.equal(a.asked, 0, 'nobody is asked before an address is written');
  const n = await c.chat.act({ choose: { kind: 'other', address: '127.0.0.1' } }); assert.equal(n.trouble, null); await c.until('on Studio'); assert.equal(n.model?.kind, 'farm'); assert.equal(n.model?.models[0]?.name, 'Real'); assert.equal(n.at, '127.0.0.1'); assert.equal(n.agreed, false); assert.equal(a.m.asked.length, 0, 'nothing before an OK');
  assert.match(JSON.stringify(await c.say('hello')), /I am Studio/); await wait(300); assert.deepEqual(c.now.found.map(f => f.name), ['Studio'], 'it stands in the list');
  // At the next start, too. Then it is forgotten: nobody asks there any more.
  c.chat.stop(); const d = await app(p, c.file, a.self); await d.chat.act('open'); await d.until('on Studio'); assert.equal(d.now.agreed, true); assert.equal((await d.chat.act('forget-address')).at, null); await wait(200); const asked = a.asked; await wait(400); assert.equal(a.asked, asked); assert.equal(JSON.parse(await readFile(c.file, 'utf8')).at, null);
});
test('at a written address: a password is asked for, one that is not ready says so, another one gets nothing, and Off asks nobody', async () => {
  const p = await freePort(), a = await silent('Studio', { key: 'word' }), c = await app(p, undefined, a.self), at = (key?: string) => c.chat.act({ choose: { kind: 'other', address: '127.0.0.1', ...(key && { key }) } }); await c.chat.act('open');
  assert.match((await at()).trouble!, /wants a key or a password/); assert.equal(c.now.at, null, 'kept only when it works'); a.healthy = false; assert.match((await at('word')).trouble!, /not ready yet/); a.healthy = true; assert.equal((await at('word')).trouble, null); await c.until('on Studio'); assert.match(JSON.stringify(await c.say('hello')), /I am Studio/);
  a.name = 'Somebody else'; const n = a.m.asked.length; await c.until('away Studio'); await c.say('secret'); assert.equal(a.m.asked.length, n);
  await c.chat.act('off'); await wait(150); const asked = a.asked; await wait(400); assert.equal(a.asked, asked);
});
test('Claude or another address stays what it is, whoever is there', async () => {
  const p = await freePort(), a = await machine(p, 'A6000 PRO'), other = await falseModel(() => ({ text: 'yes' })), c = await app(p); ends.push(other.stop); await c.chat.act({ choose: { kind: 'other', address: other.url } }); await c.chat.act('open'); await wait(400); assert.equal(c.now.model?.kind, 'other'); assert.equal(a.m.heads.length, 0); await c.chat.act('automatic'); await c.until('on A6000 PRO');
});
test('the password belongs to one machine: another name at its address, or one that asks for none, does not get it', async () => {
  const farm = (name: string, url: string, locked: boolean) => ({ name, url, models: ['assistant'], locked, healthy: true }), url = 'http://127.0.0.1:1/v1', asked: string[] = [];
  const m = await falseModel(() => ({ text: 'yes' }), { key: 'word', models: ['assistant'] }); ends.push(m.stop); let hear: (f: ReturnType<typeof farm>) => void = () => {}, now: ChatNow | null = null; void url;
  const chat = createChat({ file: join(tmp, `${++files}.json`), seal: null, inside: async () => ({ list: [], call: async () => ({ text: '' }) }) as unknown as Tools, check: async () => null, listen: h => { hear = h; return () => {}; }, find: async () => {}, times: { grace: 50, silent: 1e6, again: 50, tick: 20 }, tell: n => { now = structuredClone(n); } }); ends.push(chat.stop);
  const heads = () => { const l = m.heads.splice(0).map(h => String(h.authorization ?? 'none')); asked.push(...l); return l; };
  await chat.act('open'); hear(farm('A6000 PRO', m.url, true)); await chat.act({ choose: { kind: 'farm', url: m.url, key: 'word' } }); await agree(chat); await chat.act({ say: 'hello' }); await wait(100); assert.ok(heads().every(h => h === 'Bearer word')); assert.equal(m.asked.length, 1);
  // The same address, another name.
  hear(farm('Xx A6000 PRO', m.url, true)); await wait(200); await chat.act({ say: 'secret' }); await wait(100); assert.ok(heads().every(h => h === 'none')); assert.equal(m.asked.length, 1); assert.notEqual(now!.link.is, 'on');
  // The same name, and no password any more.
  hear(farm('A6000 PRO', m.url, false)); await wait(200); await chat.act({ say: 'secret' }); await wait(100); assert.ok(heads().every(h => h === 'none')); assert.equal(m.asked.length, 1); assert.equal(asked.filter(h => h !== 'none').length > 0, true);
});
test('many names on the network do not keep the right one out', async () => {
  const m = await falseModel(() => ({ text: 'yes' }), { models: ['assistant'] }); ends.push(m.stop); let hear: (f: object) => void = () => {}, is = '';
  const chat = createChat({ file: join(tmp, `${++files}.json`), seal: null, inside: async () => ({ list: [], call: async () => ({ text: '' }) }) as unknown as Tools, check: async () => null, listen: h => { hear = h as typeof hear; return () => {}; }, find: async () => {}, times: { grace: 50, silent: 1e6, again: 50, tick: 20 }, tell: n => { is = n.link.is; } }); ends.push(chat.stop);
  await chat.act('open'); for (let i = 0; i < 60; i++) hear({ name: `Farm ${i}`, url: `http://127.0.0.1:${i + 1}/v1`, models: ['x'], locked: false, healthy: true }); assert.equal((await chat.act('state')).found.length, 20);
  hear({ name: 'A6000 PRO', url: m.url, models: ['assistant'], locked: false, healthy: true }); await wait(300); assert.equal(is, 'on');
});
test('the OK is for the machine whose notice was read, not for the one that is there when the click arrives', async () => {
  const p = await freePort(), a = await machine(p, 'First A6000 PRO'), c = await app(p); await c.chat.act('open'); await c.until('on First A6000 PRO'); const read = c.now.model!.mark; a.gone(); await machine(p, 'Other A6000 PRO'); await c.until('on Other A6000 PRO');
  assert.equal((await c.chat.act({ agree: read })).agreed, false); assert.equal((await agree(c.chat)).agreed, true);
});
test('the machine that was chosen by hand comes in before all that carry the usual name', async () => {
  const m = await falseModel(() => ({ text: 'yes' }), { models: ['assistant'] }), farm = (name: string, url: string) => ({ name, url, models: ['assistant'], locked: false, healthy: true }); ends.push(m.stop);
  let hear: (f: ReturnType<typeof farm>) => void = () => {}, is = ''; const file = join(tmp, `${++files}.json`), start = () => { const c = createChat({ file, seal: null, inside: async () => ({ list: [], call: async () => ({ text: '' }) }) as unknown as Tools, check: async () => null, listen: h => { hear = h; return () => {}; }, find: async () => {}, times: { grace: 5000, silent: 1e6, again: 50, tick: 20 }, tell: n => { is = `${n.link.is} ${n.link.name}`; } }); ends.push(c.stop); return c; };
  const c = start(); await c.act('open'); hear(farm('Studio', m.url)); await c.act({ choose: { kind: 'farm', url: m.url } }); c.stop();
  const d = start(); await d.act('open'); for (let i = 0; i < 30; i++) hear(farm(`A6000 PRO ${i}`, `http://127.0.0.1:${i + 1}/v1`)); hear(farm('Studio', m.url)); await wait(300); assert.equal(is, 'on Studio');
});
test('the first words to another model do not get through: the next ones carry the last messages after all', async () => {
  const p = await freePort(), a = await machine(p, 'A6000 PRO'), b = await machine(p, 'Two'), c = await app(p); await c.chat.act('open'); await c.until('on A6000 PRO'); await c.say('the blue door'); await wait(150); await c.chat.act({ choose: { kind: 'farm', url: b.m.url } }); await c.until('on Two'); await agree(c.chat);
  const port = Number(new URL(b.m.url).port); b.m.stop(); await c.say('lost'); assert.equal(c.now.lines.filter(l => l.who === 'note').length, 0); assert.ok(port); assert.equal(c.now.carries, true); assert.equal(a.m.asked.length, 1);
});
test('words written for one talk are not said in another', async () => {
  const p = await freePort(), a = await machine(p, 'A6000 PRO'), c = await app(p); await c.chat.act('open'); await c.until('on A6000 PRO'); await agree(c.chat); const { talk } = c.now; c.chat.opened(2, null); await c.chat.act({ say: 'for the first', talk }); await wait(150); assert.equal(a.m.asked.length, 0); assert.equal((await c.chat.act('state')).lines.length, 0);
});
test('a machine that gives its models the names of parts of every object breaks nothing', async () => {
  const p = await freePort(); await machine(p, 'Odd', { models: ['a', 'toString', '__proto__'], real: 'Real' }); const c = await app(p); await c.chat.act('open'); await c.until('choose'); assert.ok(c.now.found[0]!.models.every(m => typeof m.name === 'string'));
  const s = JSON.stringify({ v: 1, name: 'Odd', proxyPort: 4000, models: [{ id: 'toString' }, { id: 'a', underlying: 'X' }], healthy: true }); const f = farmOf(s, '127.0.0.1')!; assert.ok(!Object.hasOwn(f.real!, 'toString'));
});
