// The program itself, as Claude Code starts it, on a folder of its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { autumn } from '@artlux/ix-contracts/fixtures';
import type { Edit } from '@artlux/ix-contracts';
import { openProject, saveProject } from '@artlux/ix-project';
import { openFolder } from '../bin/folder.ts';
import { rebuild } from './rebuild.ts';
import type { Desk } from './help.ts';

const BIN = fileURLToPath(new URL('../bin/ix-mcp.ts', import.meta.url));
const temp = (t: { after(f: () => void): void }) => { const d = mkdtempSync(join(tmpdir(), 'ix-mcp-')); t.after(() => rmSync(d, { recursive: true, force: true, maxRetries: 5 })); return d; };
const write = (dir: string, files = saveProject(autumn())) => { for (const [f, x] of Object.entries(files)) { mkdirSync(join(dir, f, '..'), { recursive: true }); writeFileSync(join(dir, f), x); } };
const files = (dir: string, at = ''): Record<string, string> => Object.assign({}, ...readdirSync(join(dir, at), { withFileTypes: true }).map(e => (e.isDirectory() ? files(dir, `${at}${e.name}/`) : { [at + e.name]: readFileSync(join(dir, at, e.name), 'utf8') }))) as Record<string, string>;

/** Longer than any answer takes on a busy PC. Without an end, one wait keeps `npm run ix` open for hours. */
const PATIENCE = 60_000;
function start(t: { after(f: () => void): void }, ...args: string[]) { return drive(t, [BIN, ...args]); }
function drive(t: { after(f: () => void): void }, command: string[], patience = PATIENCE) {
  const c = spawn(process.execPath, command, { stdio: 'pipe' }), wait = new Map<number, (m: any) => void>(); let out = '', err = '', n = 0;
  t.after(() => { c.kill(); });
  /** `what` comes, or the test fails with the reason. A program that is gone never answers: it may not even have started, when a file it needs is broken. */
  const within = <T>(what: string, p: Promise<T>, ends = false) => new Promise<T>((done, fail) => {
    const told = () => (err.trim() ? `. It said:\n${err.trim().slice(0, 2000)}` : '. It said nothing.'), late = setTimeout(() => { c.kill(); fail(new Error(`${what}: nothing after ${patience / 1000} s${told()}`)); }, patience);
    p.then(v => { clearTimeout(late); done(v); }, e => { clearTimeout(late); fail(e); });
    // Not needed when it is the end itself that is waited for.
    if (!ends) void closed.then(x => { clearTimeout(late); fail(new Error(`${what}: the program ended first, with code ${x.code}${told()}`)); });
  });
  c.stdout.setEncoding('utf8').on('data', (d: string) => { out += d; for (let i; (i = out.indexOf('\n')) >= 0; out = out.slice(i + 1)) { const m = JSON.parse(out.slice(0, i)); wait.get(m.id)?.(m); } });
  c.stderr.on('data', d => { err += d; });
  const closed = new Promise<{ code: number | null; err: string }>((r, no) => { c.on('close', code => r({ code, err })); c.on('error', no); }), over = () => within('the end of the program', closed, true);
  // Written to a program that is gone: `closed` says it better.
  c.stdin.on('error', () => {});
  const ask = (method: string, params: object = {}) => within(`the answer to ${method} ${(params as { name?: string }).name ?? ''}`.trim(), new Promise<any>(r => { wait.set(++n, r); c.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: n, method, params })}\n`); }));
  return { ask, over, end: () => { c.stdin.end(); return over(); }, call: async (name: string, a: object = {}) => (await ask('tools/call', { name, arguments: a })).result as { content: [{ text: string }]; isError: boolean } };
}

test('from an empty folder to the whole test project, through the pipe', async t => {
  const dir = join(temp(t), 'piece'), s = start(t, dir, '--new', 'Autumn table');
  await s.ask('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  const ok = async (name: string, a: object = {}) => { const r = await s.call(name, a); assert.equal(r.isError, false, r.content[0].text); return r.content[0].text; }, rev = async () => /, rev (\w+)\./.exec(await ok('look'))![1];
  await rebuild({ ok, edit: async (edits: unknown[], why = 'x') => ok('edit', { rev: await rev(), why, edits }) } as unknown as Desk);
  const now = openProject(files(dir)); assert.ok(now.ok); assert.deepEqual(now.problems, []);
  assert.deepEqual(readdirSync(dir).sort(), ['assets', 'blocks', 'channels.json', 'project.json', 'pucks', 'room.json'], 'no temporary file is left');
  assert.match(await ok('check'), /3 errors.*\n.*dunes\.mp4" is missing/, 'the films are not in the folder'); assert.match(await ok('simulate', { script: [{ place: 1 }, { press: 'puck:menu/start' }] }), /enter Logic: Day/);
  // What somebody else saves is seen at once, and an old version is refused.
  const old = await rev(), p = JSON.parse(readFileSync(join(dir, 'project.json'), 'utf8')); p.name = 'Été'; writeFileSync(join(dir, 'project.json'), JSON.stringify(p));
  assert.match((await s.call('edit', { rev: old, why: 'x', edits: [{ do: 'removeNode', graph: 'root', id: 'sea' }] })).content[0].text, /changed since you read it/); assert.match(await ok('look'), /Piece "Été"/);
  const e = await s.end(); assert.equal(e.code, 0); assert.equal(e.err, '');
});

test('a program that is gone, or says nothing, fails the test and does not hold it open', async t => {
  await assert.rejects(drive(t, ['-e', 'throw new Error("a file is broken")']).ask('initialize'), /the answer to initialize: the program ended first, with code 1\. It said:[^]*a file is broken/);
  const mute = drive(t, ['-e', 'setInterval(() => {}, 1000)'], 500); await assert.rejects(mute.call('look'), /the answer to tools\/call look: nothing after 0\.5 s\. It said nothing/);
  await assert.rejects(drive(t, ['-e', 'setInterval(() => {}, 1000)'], 500).end(), /the end of the program: nothing after 0\.5 s/);
});
test('it says why it does not start, and writes nothing', async t => {
  const dir = temp(t); write(dir); const before = files(dir);
  for (const [args, re] of [[[], /Say which project folder/], [[join(dir, 'nowhere')], /not there/], [[dir, '--new', 'X'], /empty or not there/], [[join(dir, 'blocks')], /project\.json: this file is missing/]] as const) { const e = await start(t, ...args).over(); assert.equal(e.code, 1); assert.match(e.err, re); }
  assert.deepEqual(files(dir), before);
});

test('only the files that change are written; undo puts back the very bytes', async t => {
  const dir = temp(t); write(dir); writeFileSync(join(dir, 'channels.json'), JSON.stringify(JSON.parse(readFileSync(join(dir, 'channels.json'), 'utf8')))); writeFileSync(join(dir, 'notes.txt'), 'mine');
  const h = openFolder(dir), before = files(dir), times = Object.fromEntries(Object.keys(before).map(f => [f, statSync(join(dir, f), { bigint: true }).mtimeNs]));
  const ids: string[] = [], undo = async () => h.undo!(ids.pop()!); const apply = async (...e: Edit[]) => { const r = await h.apply!(e, 'x', await h.project()); if (r.ok) ids.push(r.id); return r.ok; };
  assert.ok(await apply({ do: 'renamePart', as: 'block', id: 'quiz', name: 'Questions' }));
  for (const f of Object.keys(before)) assert.equal(statSync(join(dir, f), { bigint: true }).mtimeNs === times[f], f !== 'blocks/quiz.json', f);
  assert.deepEqual(await undo(), { ok: true }); assert.deepEqual(files(dir), before);
  // A part that goes takes its file with it, or it would be back at the next start.
  assert.ok(await apply({ do: 'addPart', as: 'block', part: { ...autumn().blocks.water!, id: 'extra' } })); assert.ok(existsSync(join(dir, 'blocks/extra.json')));
  assert.ok(await apply({ do: 'removePart', as: 'block', id: 'extra' })); assert.deepEqual(files(dir), before);
  // The same name with another capital is one file for Windows.
  await apply({ do: 'addPart', as: 'block', part: { ...autumn().blocks.water!, id: 'Extra' } }); assert.ok(await apply({ do: 'removePart', as: 'block', id: 'Extra' }, { do: 'addPart', as: 'block', part: { ...autumn().blocks.water!, id: 'extra' } }));
  assert.ok('extra' in (await h.project()).blocks); assert.ok(readdirSync(join(dir, 'blocks')).includes('extra.json'));
  assert.deepEqual(await undo(), { ok: true }); assert.ok('Extra' in (await h.project()).blocks);
  writeFileSync(join(dir, 'blocks/Extra.json'), readFileSync(join(dir, 'blocks/Extra.json'), 'utf8').replace('"Water"', '"Mine"')); const no = await undo(); assert.ok(!no.ok && no.changed); assert.match(files(dir)['blocks/Extra.json']!, /Mine/);
});

test('a write that fails in the middle puts everything back', async t => {
  const dir = temp(t); write(dir); const h = openFolder(dir), before = files(dir);
  // Something stands where the new file should go, and cannot be replaced by a file.
  mkdirSync(join(dir, 'blocks/zed.json')); 
  await assert.rejects(async () => h.project(), /zed\.json is a link, or not a file/); rmSync(join(dir, 'blocks/zed.json'), { recursive: true });
  mkdirSync(join(dir, 'blocks/zed.JSON'));
  const r = await h.apply!([{ do: 'setChannel', id: 'hour', channel: { ...autumn().channels.hour!, start: 3 } }, { do: 'addPart', as: 'block', part: { ...autumn().blocks.water!, id: 'zed' } }], 'x', await h.project());
  if (process.platform === 'win32') { assert.ok(!r.ok); assert.ok(!r.reason.includes(dir)); }
  rmSync(join(dir, 'blocks/zed.JSON'), { recursive: true, force: true }); if (process.platform === 'win32') assert.deepEqual(files(dir), before);
});

test('nothing outside the folder is read or written', async t => {
  const out = temp(t), dir = temp(t); write(dir); write(out); mkdirSync(join(out, 'assets')); writeFileSync(join(out, 'assets/secret.mp4'), '');
  const link = (from: string, to: string) => { rmSync(join(dir, from), { recursive: true, force: true }); symlinkSync(join(out, to), join(dir, from), 'junction'); };
  link('assets', 'assets'); await assert.rejects(async () => openFolder(dir).assets!(), /leads outside the project folder/); assert.equal(await openFolder(dir).has!('assets/secret.mp4'), false); rmSync(join(dir, 'assets'));
  mkdirSync(join(dir, 'assets')); link('assets/more', 'assets'); assert.deepEqual(await openFolder(dir).assets!(), { files: [], more: false }); assert.equal(await openFolder(dir).has!('assets/more/secret.mp4'), false); assert.equal(await openFolder(dir).has!('assets/../../x'), false);
  mkdirSync(join(out, 'mappings'), { recursive: true }); link('mappings', 'mappings'); await assert.rejects(async () => openFolder(dir).project(), /leads outside/); rmSync(join(dir, 'mappings'));
  const before = files(out), h = openFolder(dir), p = await h.project(); link('blocks', 'blocks'); await assert.rejects(async () => h.project(), /leads outside/); const r = await h.apply!([{ do: 'renamePart', as: 'block', id: 'quiz', name: 'X' }], 'x', p); assert.ok(!r.ok); assert.deepEqual(files(out), before);
});
