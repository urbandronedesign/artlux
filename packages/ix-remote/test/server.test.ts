// The server over real connections on this PC (127.0.0.1, a port that the system chooses).
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ShowAsk } from '@artlux/ix-show';
import { createRemote, type Kept, type RemoteOptions } from '../src/index.ts';
import { FILE, falseShow } from './false-show.ts';

const page = mkdtempSync(join(tmpdir(), 'ix-remote-t-')); writeFileSync(join(page, 'index.html'), '<!doctype html>page'); writeFileSync(join(page, 'app.js'), '1'); writeFileSync(join(page, 'secret.txt'), 'no');
const ends: (() => Promise<void>)[] = []; after(async () => { for (const f of ends) await f(); rmSync(page, { recursive: true, force: true }); });
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
/** A PC with much to do is slow, not wrong. */
const until = async (f: () => unknown, what: string) => { for (const end = performance.now() + 30_000; performance.now() < end;) { if (f()) return; await wait(25); } throw new Error(`it never happens: ${what}`); };
type Got = { code: number; head: Record<string, string | string[] | undefined>; text: string; json: any };

async function make(more: Partial<RemoteOptions> = {}) {
  const show = falseShow(); let kept: Kept | undefined, changes = 0; const r = createRemote({ now: show.now, ask: show.ask, picture: show.picture, page, keep: k => { kept = k; }, listen: { host: '127.0.0.1', port: 0 }, changed: () => { changes++; }, adapters: () => [], ...more }); show.on(r.tell);
  const s = await r.start(); assert.ok(s.on, s.problem ?? ''); ends.push(r.stop); const host = `127.0.0.1:${s.port}`;
  const call = (method: string, path: string, body?: unknown, head: Record<string, string> = {}) => new Promise<Got>((ok, no) => { const q = request({ host: '127.0.0.1', port: s.port, path, method, agent: false, headers: { ...(method === 'POST' ? { Origin: `http://${host}`, 'Content-Type': 'application/json' } : {}), ...head } }, a => { let t = ''; a.setEncoding('utf8'); a.on('data', d => t += d); a.on('end', () => { let json = null; try { json = JSON.parse(t); } catch { /* not JSON */ } ok({ code: a.statusCode!, head: a.headers, text: t, json }); }); a.on('error', no); }); q.on('error', no); if (body !== undefined) q.write(typeof body === 'string' ? body : JSON.stringify(body)); q.end(); });
  const pair = async (pin = r.state().pin, name = 'iPhone') => { const a = await call('POST', '/pair', { pin, name }); return { ...a, cookie: String(a.head['set-cookie'] ?? '').split(';')[0]! }; };
  const ask = (cookie: string, a: ShowAsk | unknown, clock = Date.now(), run: string | undefined = 'x') => call('POST', '/ask', { ask: a, clock, run }, { Cookie: cookie });
  const listen = (cookie = '') => new Promise<{ all: { name: string; data: any }[]; closed: Promise<void>; end(): void }>((ok, no) => { const q = request({ host: '127.0.0.1', port: s.port, path: '/events', agent: false, headers: { Cookie: cookie } }, a => { const all: { name: string; data: any }[] = []; let t = ''; const closed = new Promise<void>(f => a.on('close', () => f())); a.on('error', () => {}); a.on('data', d => { t += d; for (let i; (i = t.indexOf('\n\n')) >= 0; t = t.slice(i + 2)) { const m = /^event: (\w+)\ndata: (.*)$/.exec(t.slice(0, i))!; all.push({ name: m[1]!, data: JSON.parse(m[2]!) }); } }); ok({ all, closed, end: () => q.destroy() }); }); q.on('error', no); q.end(); });
  return { r, show, call, pair, ask, listen, host, port: s.port, kept: () => kept, changes: () => changes };
}

test('only its own page, and with the walls up', async () => {
  const { call } = await make(), a = await call('GET', '/'); assert.equal(a.code, 200); assert.match(a.text, /page/); assert.match(String(a.head['content-security-policy']), /default-src 'none'.*frame-ancestors 'none'/); assert.equal(a.head['access-control-allow-origin'], undefined); assert.equal(a.head['x-content-type-options'], 'nosniff');
  assert.equal((await call('GET', '/app.js')).code, 200); for (const p of ['/secret.txt', '/../package.json', '/%2e%2e/package.json', '/..%5cpackage.json', '/C:/Windows/win.ini', '/show.json', '//x']) assert.equal((await call('GET', p)).code, 404, p);
  for (const m of ['OPTIONS', 'PUT', 'DELETE', 'HEAD']) assert.equal((await call(m, '/')).code, 405, m);
});
test('a foreign name (DNS rebinding) and a foreign page get nothing', async () => {
  const { call, host, port, r, pair, show } = await make(), c = (await pair()).cookie, body = { ask: { do: 'start' }, clock: Date.now() };
  for (const h of ['evil.example', `evil.example:${port}`, `127.0.0.1.evil.example:${port}`, `127.0.0.1:${port + 1}`, '127.0.0.1']) assert.equal((await call('GET', '/', undefined, { Host: h })).code, 421, h);
  for (const o of ['http://evil.example', 'null', `https://${host}`, `http://${host}.evil.example`, `http://127.0.0.1:${port + 1}`]) assert.equal((await call('POST', '/ask', body, { Cookie: c, Origin: o })).code, 403, o);
  const none = await new Promise<string>(ok => { const s = connect(port, '127.0.0.1', () => s.write(`POST /pair HTTP/1.1\r\nHost: ${host}\r\nContent-Type: application/json\r\nContent-Length: 2\r\n\r\n{}`)); let t = ''; s.on('data', d => t += d); s.on('close', () => ok(t)); }); assert.match(none, /^HTTP\/1.1 403/);
  // What a form of another page can send without being asked first.
  assert.equal((await call('POST', '/ask', body, { Cookie: c, 'Content-Type': 'text/plain' })).code, 415);
  assert.equal(show.asked.length, 0); assert.equal(r.state().devices.length, 1);
});
test('pairing: wrong PIN, too many tries, new PIN; the cookie is out of the reach of scripts', async () => {
  const { r, call, pair, ask, listen, kept } = await make({ kept: { pin: '1234', devices: [] } }); assert.equal((await ask('', { do: 'next' })).code, 401); assert.deepEqual((await listen()).all.map(e => e.name), ['out']); assert.equal((await call('GET', '/picture/sea')).code, 401);
  const all = await Promise.all(Array.from({ length: 30 }, (_, i) => pair(String(5000 + i)))); assert.equal(all.filter(a => a.json.why === 'wrong').length, 5); assert.equal(all.filter(a => a.json.why === 'wait').length, 25); assert.equal((await pair('1234')).json.why, 'wait');
  r.newPin(); assert.notEqual(r.state().pin, '1234'); const a = await pair(); assert.deepEqual(a.json, { ok: true }); assert.match(String(a.head['set-cookie']), /HttpOnly; SameSite=Strict/); assert.ok(!a.text.includes(a.cookie.split('=')[1]!)); assert.equal(kept()!.devices.length, 1);
  assert.equal((await call('GET', '/picture/sea', undefined, { Cookie: a.cookie })).head['content-type'], 'image/png'); assert.equal((await ask(`${a.cookie}x`, { do: 'next' })).code, 401);
});
test('a press is done once and said to all; a late one, a locked one and too many are not', async () => {
  const { r, show, pair, ask, listen } = await make(), a = (await pair()).cookie, b = (await pair()).cookie, one = await listen(a), two = await listen(b); await until(() => one.all[0] && two.all[0], 'the state'); assert.equal(one.all[0]!.data.now.plays, false); assert.equal(two.all[0]!.data.you, 'iPhone 2');
  const sentAt = Date.now(); assert.deepEqual((await ask(a, { do: 'start', row: 'sea' })).json, { ok: true }); for (const s of [one, two]) { const last = () => s.all.filter(e => e.name === 'state').at(-1)!.data; await until(() => last().now.plays && last().now.row === 'sea' && !last().now.changes, 'it plays'); const l = last(); assert.ok(l.clock >= sentAt - 1000 && l.clock <= Date.now() + 50, `${l.clock - sentAt}`); }
  const n = show.asked.length; assert.equal((await ask(a, { do: 'next' }, Date.now() - 9000)).code, 409); assert.equal((await ask(a, { do: 'next' }, Date.now() + 9e6)).code, 409); assert.equal((await ask(a, { do: 'next' }, NaN)).code, 409); assert.equal(show.asked.length, n);
  r.lock(true); await until(() => two.all.at(-1)!.data.locked, 'it is locked'); assert.equal((await ask(a, { do: 'next' })).code, 423); assert.equal(show.asked.length, n); r.lock(false);
  const many = await Promise.all(Array.from({ length: 40 }, () => ask(a, { do: 'pause', on: true }))); assert.ok(many.some(x => x.code === 429)); assert.ok(many.filter(x => x.code === 200).length >= 15); one.end(); two.end();
});
test('two edits from the same state: the second one is told that it lost; Next in between spoils nothing', async () => {
  const { show, pair, ask, listen } = await make(), a = (await pair()).cookie, b = (await pair()).cookie, s = await listen(a); await ask(a, { do: 'start', row: 'sea' }); await wait(80); const { run } = s.all[0]!.data; s.end();
  const { rev, file } = show.now(), mine = { ...file, rows: [...file.rows].reverse() }, theirs = { ...file, hours: [] }; await ask(b, { do: 'next' }); await wait(60); assert.ok(show.now().rev > rev);
  assert.equal((await ask(a, { do: 'edit', rev, file: mine }, Date.now(), run)).code, 200); const r = await ask(b, { do: 'edit', rev, file: theirs }, Date.now(), run); assert.ok(r.json.lost, r.text); assert.equal(show.now().file.hours.length, 3); assert.equal(show.now().file.rows[0]!.id, 'forest');
});
test('an edit from before the app started again is lost, also when its number fits', async () => {
  const one = await make(), a = (await one.pair()).cookie, s = await one.listen(a); await until(() => s.all[0], 'the state'); const old = s.all[0]!.data; s.end(); await one.r.stop();
  const show = falseShow(), again = await make({ now: show.now, ask: show.ask }), b = (await again.pair()).cookie, t = await again.listen(b); await until(() => t.all[0], 'the state'); assert.equal(t.all[0]!.data.now.rev, old.now.rev); assert.notEqual(t.all[0]!.data.run, old.run); const edit = { do: 'edit', rev: old.now.rev, file: { ...old.now.file, hours: [] } };
  assert.ok((await again.ask(b, edit, Date.now(), old.run)).json.lost); const none = await again.call('POST', '/ask', { ask: edit, clock: Date.now() }, { Cookie: b }); assert.equal(none.code, 409); assert.match(none.json.reason, /Reload it/, 'an edit that does not say its run'); assert.equal(show.now().file.hours.length, 3); assert.equal((await again.ask(b, edit, Date.now(), t.all[0]!.data.run)).code, 200); assert.equal(show.now().file.hours.length, 0); t.end();
});
test('the same after another show was opened in the same run', async () => {
  let show = falseShow(); const { r, pair, ask, listen } = await make({ now: () => show.now(), ask: x => show.ask(x) }), c = (await pair()).cookie, s = await listen(c); show.ask({ do: 'start', row: 'sea' }); r.tell(); await until(() => s.all.at(-1)?.data.now?.rev > 1, 'it plays'); const old = s.all.at(-1)!.data; show = falseShow(); r.tell(); await until(() => s.all.at(-1)!.data.now?.rev === 1, 'the other show'); const is = s.all.at(-1)!.data; assert.equal(is.now.rev, 1); assert.notEqual(is.run, old.run);
  show.ask({ do: 'start', row: 'sea' }); await until(() => show.now().rev >= old.now.rev, 'the same number'); assert.ok((await ask(c, { do: 'edit', rev: old.now.rev, file: { ...old.now.file, hours: [] } }, Date.now(), old.run)).json.lost); assert.equal(show.now().file.hours.length, 3); s.end();
});
test('what the clock does next is said in the words of the PC', async () => {
  const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, of = async (hours: any[], closed?: any[]) => { const show = falseShow({ ...structuredClone(FILE), hours, ...(closed && { closed }) }), { pair, listen } = await make({ now: show.now }), s = await listen((await pair()).cookie); await until(() => s.all[0], 'the state'); s.end(); return s.all[0]!.data.comes; };
  const far = await of([{ id: 'x', time: '09:00', do: { start: 'sea' }, repeat: 'once', date: day(30) }]); assert.equal(far.when, `${day(30)} 09:00`); assert.deepEqual(far.do, { start: 'sea' });
  const shut = await of([{ id: 'x', time: '09:00', do: { start: 'sea' }, repeat: 'once', date: day(30) }], [{ first: day(1), last: day(2) }]); assert.equal(shut.closed, true); assert.equal(shut.when, 'tomorrow 00:00');
  // The last day of the later hour is today: from 0:00 on the older one holds again, not at its own time.
  const over = await of([{ id: 'a', time: '00:00', do: { start: 'sea' }, first: day(-3) }, { id: 'b', time: '00:00', do: { start: 'forest' }, last: day(0), first: day(-3) }].reverse()); assert.equal(over.when, 'tomorrow 00:00'); assert.deepEqual(over.do, { start: 'sea' }); assert.equal(await of([]), null);
});
test('the server says which page it has, and what ends the row that plays', async () => {
  const other = mkdtempSync(join(tmpdir(), 'ix-remote-t-')); writeFileSync(join(other, 'index.html'), '<link rel="icon" href="/icon-180.png"><script type="module" crossorigin src="/assets/index-A1.js"></script><link rel="stylesheet" crossorigin href="/assets/index-B2.css">'); try {
    // Without hours: at 09:00 one of them starts `sea` again, and from 08:40 on that is its end.
    const show = falseShow({ ...structuredClone(FILE), hours: [] }), { r, pair, listen } = await make({ page: other, now: show.now, ask: show.ask }); show.on(r.tell); const s = await listen((await pair()).cookie); await until(() => s.all[0], 'the state'); assert.equal(s.all[0]!.data.page, '/assets/index-A1.js /assets/index-B2.css'); assert.equal(s.all[0]!.data.end, null); show.ask({ do: 'start', row: 'sea' }); await until(() => s.all.at(-1)!.data.end, 'its end'); const { end, now } = s.all.at(-1)!.data; assert.ok(end.at <= now.ends); s.end();
  } finally { rmSync(other, { recursive: true, force: true }); }
});
test('a large show: one hour is changed, and the others come as their id alone', async () => {
  const file = structuredClone(FILE); file.rows = Array.from({ length: 40 }, (_, i) => ({ id: `r${i}`, project: `projects/Project number ${i}`, stays: { for: 'minutes', n: 5 } })); file.hours = Array.from({ length: 150 }, (_, i) => ({ id: `h${i}`, time: `${String(Math.floor(i / 7)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`, repeat: 'daily', do: { start: 'r0', turns: file.rows.slice(0, 13).map(r => ({ row: r.id, stays: { for: 'minutes', n: 3 } })) } }));
  const show = falseShow(file), { pair, ask, listen } = await make({ now: show.now, ask: show.ask }), c = (await pair()).cookie, s = await listen(c); await until(() => s.all[0], 'the state'); const { run, now } = s.all[0]!.data; s.end();
  const slim = { do: 'edit', rev: now.rev, file: { rows: [...now.file.rows].reverse().map(({ id, project, stays }: any) => ({ id, project, stays })), hours: now.file.hours.map((h: any, i: number) => i ? { id: h.id } : { ...h, time: '23:59' }) } }; assert.ok(JSON.stringify(slim).length < 20_000); const a = await ask(c, slim, Date.now(), run); assert.equal(a.code, 200, a.text);
  const is = show.now().file; assert.equal(is.rows[0]!.id, 'r39'); assert.equal(is.hours[0]!.time, '23:59'); assert.deepEqual(is.hours.slice(1), show.now().file.hours.slice(1)); assert.deepEqual(is.hours[149], file.hours[149]);
});
test('a phone that is sent away: its line ends at once, and it needs the PIN again', async () => {
  const { r, pair, ask, listen, kept } = await make(), a = (await pair()).cookie, b = (await pair()).cookie, s = await listen(a), o = await listen(b); await wait(30); assert.deepEqual(r.state().devices.map(d => d.here), [true, true]); const pin = r.state().pin;
  r.kick(r.state().devices[0]!.id); await s.closed; assert.equal(s.all.at(-1)!.name, 'out'); assert.equal((await pair(pin)).json.why, 'wrong', 'it knows the old PIN'); assert.equal((await ask(a, { do: 'start' })).code, 401); assert.equal((await listen(a)).all[0]?.name ?? 'out', 'out'); assert.equal((await ask(b, { do: 'start' })).code, 200); assert.equal(kept()!.devices.length, 1); r.kick(); await o.closed; assert.equal(r.state().devices.length, 0);
});
test('huge, broken and slow requests; the others go on', async () => {
  const { r, port, host, pair, call, ask } = await make(), c = (await pair()).cookie;
  assert.equal((await call('POST', '/pair', 'x'.repeat(5000))).code, 413); assert.equal((await call('POST', '/ask', '{"a":', { Cookie: c })).code, 400); for (const x of ['null', '5', '[]', '{}']) assert.ok([400, 409].includes((await call('POST', '/ask', x, { Cookie: c })).code)); assert.equal((await call('GET', '/', undefined, { X: 'y'.repeat(9000) }).catch(() => ({ code: 431 }))).code, 431);
  const raw = (text: string) => new Promise<number>(ok => { const t = Date.now(), s = connect(port, '127.0.0.1', () => s.write(text)); s.on('error', () => {}); s.resume(); s.on('close', () => ok(Date.now() - t)); });
  // Without a length: it is counted while it comes.
  assert.ok(await raw(`POST /pair HTTP/1.1\r\nHost: ${host}\r\nOrigin: http://${host}\r\nContent-Type: application/json\r\nTransfer-Encoding: chunked\r\n\r\n2000\r\n${'x'.repeat(8192)}\r\n`) < 3000);
  const slow = [raw('GET / HTTP/1.1\r\nHos'), raw(`POST /pair HTTP/1.1\r\nHost: ${host}\r\nOrigin: http://${host}\r\nContent-Type: application/json\r\nContent-Length: 50\r\n\r\n{`), raw('')]; assert.equal((await ask(c, { do: 'start' })).code, 200); for (const t of await Promise.all(slow)) assert.ok(t < 13_000, `${t} ms`);
  // More lines than one address may have: the rest is refused, and the place is free again afterwards.
  const held = await Promise.all(Array.from({ length: 80 }, () => new Promise<{ s: ReturnType<typeof connect>; open: () => boolean }>(ok => { let o = true; const s = connect(port, '127.0.0.1'); s.on('error', () => {}); s.on('close', () => { o = false; }); s.on('connect', () => ok({ s, open: () => o })); }))); await until(() => held.filter(h => h.open()).length <= 60, 'the rest is refused'); const n = held.filter(h => h.open()).length; assert.ok(n > 40 && n <= 60, String(n)); for (const h of held) h.s.destroy(); await wait(150); assert.equal((await call('GET', '/')).code, 200); assert.ok(r.state().on);
});
test('20 phones at once hear the same within a second; one phone has four lines at most', async () => {
  const { r, pair, ask, listen, show } = await make(), c: string[] = []; for (let i = 0; i < 20; i++) c.push((await pair()).cookie); const l = await Promise.all(c.map(x => listen(x))); await wait(60); assert.equal(r.state().devices.filter(d => d.here).length, 20);
  await ask(c[7]!, { do: 'start', row: 'autumn' }); await wait(300); for (const s of l) assert.equal(s.all.at(-1)!.data.now.row, 'autumn'); await Promise.all(c.map(x => ask(x, { do: 'pause', on: true }))); await wait(100); assert.ok(show.now().paused); for (const s of l) { assert.ok(s.all.at(-1)!.data.now.paused); s.end(); }
  const same = []; for (let i = 0; i < 6; i++) same.push(await listen(c[0])); await same[0]!.closed; await same[1]!.closed; r.tell(); await wait(80); assert.ok(same[5]!.all.length >= 2); for (const s of same) s.end(); await wait(80); assert.equal(r.state().devices.filter(d => d.here).length, 0);
});
test('a change that nobody told is said with the next beat', async () => {
  const { r, show, pair, listen } = await make(); show.on(() => {}); const s = await listen((await pair()).cookie); show.ask({ do: 'start', row: 'sea' }); await wait(5400); const last = s.all.filter(e => e.name === 'state').at(-1)!; assert.ok(last.data.now.plays); assert.equal(s.all.at(-1)!.name, 'beat'); s.end(); void r;
});
test('start, stop, start; the addresses; a port that is taken; an app without the page', async () => {
  const adapters = () => [{ name: 'Wi-Fi', address: '192.168.0.10', netmask: '255.255.255.0', virtual: false }], { r, port, pair, ask, listen } = await make({ adapters, kept: { pin: '0412', devices: [] } }), c = (await pair()).cookie, s = await listen(c); assert.equal(r.state().addresses[0]!.url, `http://192.168.0.10:${port}/`); assert.match(r.state().addresses[0]!.qr, /^<svg/); assert.equal(r.state().problem, null);
  const o = createRemote({ now: () => null, ask: () => ({ ok: true }), picture: () => null, page, keep: () => {} }), taken = await o.start({ host: '127.0.0.1', port }); assert.equal(taken.on, false); assert.match(taken.problem!, /Another program/); assert.doesNotMatch(taken.problem!, /Choose/); assert.deepEqual(taken.addresses, []); assert.match((await createRemote({ now: () => null, ask: () => ({ ok: true }), picture: () => null, page: join(page, 'none'), keep: () => {} }).start({ host: '127.0.0.1', port: 0 })).problem!, /missing/);
  await r.stop(); await s.closed; assert.equal(r.state().on, false); await assert.rejects(ask(c, { do: 'start' })); await Promise.all([r.start(), r.stop(), r.start()]); assert.equal(r.state().port, port); assert.equal((await ask(c, { do: 'start' })).code, 200);
});
test('no show is open, and an app that throws', async () => {
  const { pair, ask, listen, call } = await make({ now: () => null }), c = (await pair()).cookie; assert.equal((await listen(c)).all.length >= 0, true); assert.match((await ask(c, { do: 'start' })).json.reason, /No show/); assert.equal((await call('GET', '/picture/sea', undefined, { Cookie: c })).code, 404);
  const err = console.error; console.error = () => {}; try { const x = await make({ ask: () => { throw new Error('x'); }, picture: () => { throw new Error('x'); } }), d = (await x.pair()).cookie; assert.equal((await x.ask(d, { do: 'start' })).code, 500); assert.equal((await x.call('GET', '/picture/sea', undefined, { Cookie: d })).code, 404); assert.equal((await x.call('GET', '/')).code, 200); } finally { console.error = err; }
});
