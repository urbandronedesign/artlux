// The show in main (src/interactive/main/show.ts) with a stage that does nothing: the door for the assistant, and who can reach the page of the phones.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newShow } from '@artlux/ix-show';
import type { ShowFile } from '@artlux/ix-show';
import { createShow } from '../../src/interactive/main/show.ts';
import type { ShowOptions } from '../../src/interactive/main/show.ts';
import type { ShowSays } from '../../src/interactive/preload/stage.ts';

const tmp = mkdtempSync(join(tmpdir(), 'ix-app-show-')), page = join(tmp, 'page'), ends: (() => Promise<void>)[] = [];
after(async () => { for (const f of ends) await f(); rmSync(tmp, { recursive: true, force: true }); });
mkdirSync(page); writeFileSync(join(page, 'index.html'), '<!doctype html>');
let n = 0;
async function make({ on = false, port = 0, open = true, state = {} as object, count = 10_000, slow = 0 } = {}) {
  const dir = join(tmp, `Show ${++n}`), file = join(tmp, `state ${n}.json`), says: ShowSays[] = [], urls: string[] = [], did: string[] = [];
  for (const p of ['One', 'Two']) { mkdirSync(join(dir, 'projects', p), { recursive: true }); writeFileSync(join(dir, 'projects', p, 'project.json'), JSON.stringify({ format: 1, name: `${p} table` })); }
  writeFileSync(join(dir, 'show.json'), JSON.stringify({ ...newShow('Room'), rows: [{ id: 'a', project: 'projects/One', stays: { for: 'hand' } }, ...('plays' in state ? [{ id: 'b', project: 'projects/Two', stays: { for: 'hand' } }] : [])] })); writeFileSync(file, JSON.stringify({ dir, on, ...state }));
  const stage = { go: (w: { row: string }) => { did.push(`go ${w.row}`); return new Promise(() => {}); }, black: async () => true, dark: async () => {}, check: async () => ({ reason: null }), leave: () => { did.push('leave'); }, empty: async (_d: string, p: string) => { did.push(`empty ${p}`); }, end: async () => { did.push('end'); await wait(slow); }, begin: () => { did.push('begin'); }, prepare: async () => {} } as unknown as ShowOptions['stage'];
  const s = await createShow({ file, page, stage, tell: x => { says.push(x); }, choose: async () => null, picture: async () => null, copying: () => {}, room: () => false, ended: () => { did.push('ended'); }, browse: u => { urls.push(u); }, listen: { host: '127.0.0.1', port }, again: 100, count, log: () => {} });
  ends.push(() => s.stop()); if (open) await s.open(); return { s, did, dir, file, says, urls, saved: () => JSON.parse(readFileSync(join(dir, 'show.json'), 'utf8')) as ShowFile };
}

test('the assistant reads all projects of the folder, and an edit goes to the file with a step for Undo', async () => {
  const { s, says, saved } = await make(), r = (await s.inside.read())!;
  assert.deepEqual(r.projects, [{ project: 'projects/One', name: 'One table' }, { project: 'projects/Two', name: 'Two table' }]);
  const was = r.file, file: ShowFile = { ...was, rows: [...was.rows, { id: 'b', project: 'projects/Two', stays: { for: 'minutes', n: 5 } }], hours: [{ id: 'h', time: '09:00', repeat: 'daily', do: { start: 'a' } }] };
  assert.deepEqual(await s.inside.ask({ do: 'edit', rev: r.now.rev, file }), { ok: true }); assert.equal(saved().rows.length, 2); const t = says.at(-1)!.theirs!; assert.equal(t.length, 1); assert.deepEqual(t[0]!.was, was); assert.deepEqual(t[0]!.is, says.at(-1)!.now!.file);
  // As the tab does it.
  assert.deepEqual(await s.act({ do: 'ask', ask: { do: 'edit', rev: says.at(-1)!.now!.rev, file: t[0]!.was } }), { ok: true }); assert.deepEqual(saved().rows, was.rows);
});
test('it can do nothing else: no start, no project from elsewhere, nothing broken, nothing old', async () => {
  const { s, saved } = await make(), { now, file } = (await s.inside.read())!;
  for (const d of [{ do: 'start' }, { do: 'stop' }, { do: 'next' }, { do: 'dark', on: true }]) assert.equal((await s.inside.ask(d as never)).ok, false, d.do);
  const row = (project: string) => ({ ...file, rows: [...file.rows, { id: 'x', project, stays: { for: 'hand' as const } }] });
  for (const f of [row('projects/None'), row('../Elsewhere'), { ...file, rows: 'no' } as never]) assert.equal((await s.inside.ask({ do: 'edit', rev: now.rev, file: f })).ok, false);
  assert.equal((await s.inside.ask({ do: 'edit', rev: now.rev, file: { ...file, fade: 2 } })).ok, true); assert.equal((await s.inside.ask({ do: 'edit', rev: now.rev, file: { ...file, fade: 4 } })).ok, false, 'made from an old one'); assert.equal(saved().fade, 2); assert.equal(s.plays, false);
});
test('the browser of this PC: the network stays off, and the PIN is that of the phones', async () => {
  const { s, says, urls, file } = await make(), side = () => says.at(-1)!.remote, on = () => JSON.parse(readFileSync(file, 'utf8')).on as boolean;
  assert.deepEqual(await s.act({ do: 'remote', what: { do: 'here', on: true } }), { ok: true }); assert.equal(side().on, false); assert.match(side().here!, /^http:\/\/127\.0\.0\.1:\d+\/$/); assert.deepEqual(urls, [`${side().here}#pin=${side().pin}`]); assert.equal((await fetch(side().here!)).status, 200);
  // Then for the phones too, and the page here can be opened as well.
  await s.act({ do: 'remote', what: { do: 'on', on: true } }); assert.equal(side().on, true); assert.equal(side().here, undefined); await s.act({ do: 'remote', what: { do: 'here', on: true } }); assert.equal(urls.length, 2); assert.equal(side().on, true); await s.act({ do: 'remote', what: { do: 'here', on: false } }); assert.equal(side().on, true, 'that button is not for the phones');
  await s.act({ do: 'remote', what: { do: 'on', on: false } }); assert.equal(side().on, false); assert.equal(side().here, undefined); await assert.rejects(fetch(urls[0]!)); assert.notEqual(on(), true);
});
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (f: () => boolean) => { for (const end = performance.now() + 30_000; performance.now() < end && !f();) await wait(25); assert.ok(f()); };
/** A port, and somebody who sits on it. */
const taken = async () => { const s = createServer(); await new Promise<void>(k => s.listen(0, '127.0.0.1', k)); return { port: (s.address() as AddressInfo).port, free: () => new Promise(k => s.close(k)) }; };
const answers = (port: number) => fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false);
test('the port is taken when the app starts: it is tried again until it works, and not after it was switched off', async () => {
  const t = await taken(), { s, says } = await make({ on: true, port: t.port }), side = () => says.at(-1)!.remote;
  assert.equal(side().on, false); assert.equal(side().tries, true); assert.match(side().trouble!, /port/);
  await wait(200); const told = says.length; await wait(200); assert.equal(says.length, told, 'quiet meanwhile');
  await t.free(); await until(() => side().on); assert.equal(side().tries, undefined); assert.equal(side().trouble, undefined); assert.equal(await answers(t.port), true);
  await s.act({ do: 'remote', what: { do: 'on', on: false } });
  const u = await taken(), b = await make({ on: true, port: u.port }); assert.equal(b.says.at(-1)!.remote.tries, true); await b.s.act({ do: 'remote', what: { do: 'on', on: false } }); assert.equal(b.says.at(-1)!.remote.tries, undefined); await u.free(); await wait(300); assert.equal(await answers(u.port), false);
  const v = await taken(), c = await make({ on: true, port: v.port }); await c.s.stop(); await v.free(); await wait(300); assert.equal(await answers(v.port), false, 'the app has ended');
});
test('the app ends while the show of last time is still being opened: nothing listens after it', async () => {
  const t = await taken(); await t.free();
  const { s } = await make({ on: true, port: t.port, open: false }), o = s.open(); await s.stop(); await o; await wait(200); assert.equal(await answers(t.port), false);
});
/** As a crash leaves it: the file says that it plays. */
const crashed = (more: object = {}) => make({ open: false, state: { plays: true, mark: { row: 'b', dark: false, at: Date.now() - 1000 }, ...more }, count: 300 });
const kept = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as { plays: boolean; again: number[]; mark: unknown };
test('after a crash the show goes on where it was, after a countdown', async () => {
  const { s, says, file, did } = await crashed(), opened = Date.now(); await s.open(); const at = says.at(-1)!.comes!.at; assert.ok(at >= opened + 295 && at <= Date.now() + 300, `${at - opened}`); assert.equal(s.plays, false); assert.deepEqual(did, []);
  await wait(100); s.seen(); assert.ok(says.at(-1)!.comes!.at > at, 'it counts from when one can see it'); s.seen(); assert.equal(kept(file).plays, true, 'and a crash in the countdown counts too'); await until(() => s.plays); assert.equal(says.at(-1)!.comes, undefined); assert.deepEqual(did, ['begin', 'go b']); assert.equal(says.at(-1)!.now!.row, 'b'); await until(() => kept(file).again.length === 1);
});
test('somebody stops the countdown, or the show, or closes the app: it stays stopped; when the PC goes down it does not', async () => {
  const a = await crashed(); await a.s.open(); await a.s.act({ do: 'comes', on: false }); assert.equal(a.says.at(-1)!.comes, undefined); await wait(400); assert.equal(a.s.plays, false); assert.equal(kept(a.file).plays, false);
  const b = await crashed(); await b.s.open(); await b.s.act({ do: 'comes', on: true }); assert.equal(b.s.plays, true, 'at once'); await b.s.act({ do: 'ask', ask: { do: 'stop' } }); await until(() => !kept(b.file).plays); await b.s.act({ do: 'ask', ask: { do: 'start' } }); await until(() => kept(b.file).plays);
  await b.s.stop(false); assert.equal(kept(b.file).plays, true, 'Windows has restarted'); const c = await crashed(); await c.s.open(); await c.s.act({ do: 'comes', on: true }); await c.s.stop(); assert.equal(kept(c.file).plays, false, 'closed by hand');
  const d = await crashed({ plays: false }); await d.s.open(); assert.equal(d.says.at(-1)!.comes, undefined);
});
test('it stopped three times in ten minutes: dark, with a plain message, until somebody decides', async () => {
  const t = Date.now(), { s, says, did, file } = await crashed({ again: [t - 500_000, t - 300_000, t - 60_000] }); await s.open(); assert.match(says.at(-1)!.gave!, /3 times in 10 minutes.*dark/); assert.equal(says.at(-1)!.comes, undefined); await wait(400); assert.deepEqual(did, ['empty projects/Two']); assert.equal(s.plays, false); assert.equal(kept(file).plays, true);
  assert.equal((await s.act({ do: 'close' })).ok, false); await s.act({ do: 'ask', ask: { do: 'start' } }); assert.equal(says.at(-1)!.gave, undefined); assert.deepEqual(did, ['empty projects/Two', 'begin', 'go b']);
  const b = await crashed({ again: [t - 5000, t - 4000, t - 3000] }); await b.s.open(); await b.s.act({ do: 'ask', ask: { do: 'stop' } }); assert.equal(b.says.at(-1)!.gave, undefined); assert.deepEqual(b.did, ['empty projects/Two', 'end', 'ended']); await until(() => !kept(b.file).plays);
  // Long ago is no reason.
  const c = await crashed({ again: [t - 900_000, t - 800_000, t - 700_000] }); await c.s.open(); assert.ok(c.says.at(-1)!.comes);
});
test('a project whose pages die: the show hears it, and another choice ends a change that is not seen yet', async () => {
  const { s, says, did } = await crashed(); await s.open(); await s.act({ do: 'comes', on: true }); s.broken('b', 'It died.'); assert.equal(says.at(-1)!.now!.bad.b, 'It died.'); await s.act({ do: 'ask', ask: { do: 'go', row: 'a' } }); assert.ok(did.includes('leave'));
});
test('Stop and Start at once: the start waits until the room is given back; a later Stop counts more', async () => {
  const { s, did } = await make({ state: { plays: false }, slow: 200 }), ask = (a: 'start' | 'stop') => s.act({ do: 'ask', ask: { do: a } });
  await ask('start'); await ask('stop'); await ask('start'); assert.deepEqual(did, ['begin', 'go a', 'end', 'ended', 'begin', 'go a']); assert.equal(s.plays, true);
  await ask('stop'); const late = ask('start'); await ask('stop'); await late; assert.equal(s.plays, false); assert.equal(did.filter(x => x === 'begin').length, 2);
  // Also when the start only reads the names.
  await wait(250); await Promise.all([ask('start'), ask('stop')]); await wait(100); assert.equal(s.plays, false); assert.equal(did.filter(x => x === 'begin').length, 2); await ask('start'); assert.equal(s.plays, true);
});
test('after a crash the folder of the show is not there yet: it says so, and goes on when it comes; or somebody does not want to wait', async () => {
  const a = await crashed(), away = `${a.dir} away`; renameSync(a.dir, away); await a.s.open(); assert.match(a.says.at(-1)!.waits!, /cannot go on yet/); assert.equal(a.says.at(-1)!.comes, undefined); await wait(350); assert.equal(a.says.length, 1, 'quiet meanwhile'); assert.equal(kept(a.file).plays, true, 'and one more crash is no end');
  renameSync(away, a.dir); await until(() => a.says.at(-1)!.comes !== undefined); assert.equal(a.says.at(-1)!.waits, undefined); await until(() => a.s.plays); assert.deepEqual(a.did, ['begin', 'go b']);
  const b = await crashed(), gone = `${b.dir} away`; renameSync(b.dir, gone); await b.s.open(); await b.s.act({ do: 'comes', on: false }); assert.equal(b.says.at(-1)!.waits, undefined); await until(() => !kept(b.file).plays); renameSync(gone, b.dir); await wait(400); assert.equal(b.says.at(-1)!.now, null); assert.deepEqual(b.did, []);
});
