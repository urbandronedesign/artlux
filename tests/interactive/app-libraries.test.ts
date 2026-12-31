// The process that reads the libraries, with a pretended port: folders that are slow, damaged, copied or away.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { LibraryBlock, LibraryView } from '@artlux/ix-contracts';
import { saveBlock } from '@artlux/ix-project';
import type { LibraryAsk, LibrarySay, Listed } from '../../src/interactive/main/library.worker.ts';

const tmp = fs.mkdtempSync(join(tmpdir(), 'ix-libraries-')); after(() => fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }));
let hear: (m: { data: LibraryAsk & { n: number } }) => void = () => {}, count = 0; const asked = new Map<number, (m: LibrarySay) => void>();
(process as unknown as Record<string, unknown>).parentPort = { on: (_: string, f: typeof hear) => { hear = f; }, postMessage: (m: LibrarySay) => { const c = structuredClone(m); asked.get(c.n)!(c); } };
await import('../../src/interactive/main/library.worker.ts');
const ask = async <T>(q: LibraryAsk): Promise<T> => { const m = await new Promise<LibrarySay>(r => { const n = ++count; asked.set(n, r); hear({ data: { n, ...structuredClone(q) } }); }); if ('wrong' in m) throw new Error(m.wrong); return m.is as T; };
type Did = { ok: boolean; why?: string; now: Listed };

const block = (version = 1, id = 'quiz', name = 'Quiz'): LibraryBlock => ({ card: { format: 1, id, name, version, sheet: {}, main: { as: 'block', id: 'm' } }, patches: { blocks: { m: { format: 1, id: 'm', name: `m${version}`, inputs: [], outputs: [], graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [400, 0] } }, wires: [] } } }, pucks: {} }, code: false });
const src = (dir: string) => ({ do: 'list' as const, sources: [{ kind: 'team' as const, dir, last: { id: 'was', name: 'Was' } }] });
const list = (dir: string) => ask<Listed | null>(src(dir));
const fresh = async (id: string): Promise<string> => { const dir = join(tmp, id); await ask({ do: 'make', dir, id, name: id }); await list(dir); return dir; };
const keep = async (library: string, version = 1, id?: string) => { const r = await ask<Did>({ do: 'keep', library, block: block(version, id), was: version === 1 ? null : version - 1 }); return r; };
const well = async (p: Promise<Did>): Promise<LibraryView> => { const r = await p; assert.ok(r.ok, r.why); return r.now.views[0]!; };
const seen = (v: LibraryView) => v.blocks.map(b => `${b.card.id} ${b.card.version}`);

test('a damaged block: its older versions can be read, and one of them takes its place as a new version', async () => {
  const dir = await fresh('cut'); for (const v of [1, 2, 3]) await well(keep('cut', v));
  fs.writeFileSync(join(dir, 'quiz/old/1/block.json'), 'x'); fs.writeFileSync(join(dir, 'quiz/old/2/look.png'), 'moves'); fs.mkdirSync(join(dir, 'quiz/old/2/examples/a'), { recursive: true }); fs.writeFileSync(join(dir, 'quiz/old/2/examples/a/x.txt'), 'x');
  for (const [f, text] of [['patches/m.json', '{'], ['block.json', '{']] as const) {
    fs.writeFileSync(join(dir, 'quiz', f), text); const v = (await list(dir))!.views[0]!; assert.deepEqual(v.blocks, []); assert.deepEqual(v.broken.map(b => [b.folder, b.back]), [['quiz', { block: 'quiz', name: 'Quiz', versions: [2] }]]);
    const old = await ask<{ ok: boolean; block: LibraryBlock }>({ do: 'old', library: 'cut', block: 'quiz', version: 2 }); assert.ok(old.ok); assert.equal(old.block.patches.blocks.m!.name, 'm2'); assert.equal(await list(dir), null, 'no news');
  }
  assert.match((await keep('cut')).why!, /is damaged/, 'never over it');
  assert.equal((await ask<Did>({ do: 'back', library: 'cut', block: 'quiz', version: 1 })).ok, false);
  const v = await well(ask({ do: 'back', library: 'cut', block: 'quiz', version: 2 })); assert.deepEqual([seen(v), v.broken, v.blocks[0]!.patches.blocks.m!.name], [['quiz 4'], [], 'm2']); assert.ok(v.blocks[0]!.look); assert.equal(fs.readFileSync(join(dir, 'quiz/look.png'), 'utf8'), 'moves');
  assert.equal(fs.readFileSync(join(dir, 'quiz/examples/a/x.txt'), 'utf8'), 'x'); assert.deepEqual(fs.readdirSync(join(dir, 'quiz/old')).sort(), ['1', '2', '3']); assert.match((await ask<Did>({ do: 'back', library: 'cut', block: 'quiz', version: 2 })).why!, /not damaged/); await well(keep('cut', 5));
});
test('a damaged one with a whole copy beside it offers nothing, and one without older versions is only named', async () => {
  const dir = await fresh('beside'); await well(keep('beside')); await well(keep('beside', 2)); await well(keep('beside', 1, 'lone')); fs.cpSync(join(dir, 'quiz'), join(dir, 'a copy'), { recursive: true });
  for (const f of ['quiz', 'lone']) fs.writeFileSync(join(dir, f, 'block.json'), '{'); const v = (await list(dir))!.views[0]!; assert.deepEqual([seen(v), v.broken.map(b => [b.folder, b.back])], [['quiz 2'], [['quiz', undefined], ['lone', undefined]].sort()]);
});
test('a copy of a folder made by hand never wins over the block', async () => {
  const dir = await fresh('copy'); await well(keep('copy')); fs.cpSync(join(dir, 'quiz'), join(dir, 'a quiz backup'), { recursive: true }); await list(dir);
  const v = await well(keep('copy', 2)); assert.deepEqual([seen(v), v.broken.map(b => b.folder)], [['quiz 2'], ['a quiz backup']]); assert.match(fs.readFileSync(join(dir, 'a quiz backup/block.json'), 'utf8'), /"version": 1/);
});
test('Notepad put a mark before the first letter: Keep goes on', async () => { const dir = await fresh('bom'); await well(keep('bom')); const f = join(dir, 'quiz/block.json'); fs.writeFileSync(f, `\uFEFF${fs.readFileSync(f, 'utf8')}`); assert.deepEqual(seen(await well(keep('bom', 2))), ['quiz 2']); });
test('away: told once, with the last blocks and the id; and there again', async () => {
  const dir = await fresh('off'); await well(keep('off')); await list(dir); const lib = join(dir, 'library.json'), was = fs.readFileSync(lib);
  for (const [go, back, why] of [[() => fs.writeFileSync(lib, '{"for'), () => fs.writeFileSync(lib, was), /not a library/], [() => fs.renameSync(dir, `${dir}-x`), () => fs.renameSync(`${dir}-x`, dir), /not there/]] as const) {
    go(); const v = (await list(dir))!.views[0]!; assert.match(v.away!, why); assert.deepEqual([v.id, v.name, v.canWrite, seen(v)], ['off', 'off', false, ['quiz 1']]); for (let i = 0; i < 3; i++) assert.equal(await list(dir), null, 'nothing new');
    assert.equal((await keep('off', 2)).ok, false); back(); assert.equal((await list(dir))!.views[0]!.away, undefined); assert.equal(await list(dir), null);
  }
  const card = join(dir, 'quiz/block.json'); fs.utimesSync(card, new Date(), new Date(Date.now() + 5000)); assert.equal(await list(dir), null, 'saved again, and the same');
  const other = join(tmp, 'never'); assert.deepEqual((await list(other))!.views.map(v => [v.id, v.name, v.blocks]), [['was', 'Was', []]]); assert.equal((await ask<{ id: string | null }>({ do: 'try', dir: other })).id, null);
});
test('a full library refuses, and says it', async () => {
  const dir = await fresh('full'), f = saveBlock(block()); for (let i = 0; i < 500; i++) { fs.mkdirSync(join(dir, `n${i}/patches`), { recursive: true }); fs.writeFileSync(join(dir, `n${i}/patches/m.json`), f['patches/m.json']!); fs.writeFileSync(join(dir, `n${i}/block.json`), f['block.json']!.replace('"id": "quiz"', `"id": "n${i}"`)); }
  let v = (await list(dir))?.views[0]; for (const end = performance.now() + 30_000; performance.now() < end && (!v || v.reading);) v = (await list(dir))?.views[0] ?? v; assert.equal(v!.blocks.length, 500);
  for (const id of ['a', 'zz']) { const r = await keep('full', 1, id); assert.ok(!r.ok); assert.match(r.why!, /500 blocks at most/); } assert.ok((await keep('full', 2, 'n3')).ok, 'one that is in it can still change');
});
test('100 blocks on a disk that takes 15 ms for each call: they come, and what is kept meanwhile is there', async () => {
  const dir = await fresh('slowteam'); const f = saveBlock(block()); for (let i = 0; i < 100; i++) { fs.mkdirSync(join(dir, `n${i}/patches`), { recursive: true }); fs.writeFileSync(join(dir, `n${i}/patches/m.json`), f['patches/m.json']!); fs.writeFileSync(join(dir, `n${i}/block.json`), f['block.json']!.replace('"id": "quiz"', `"id": "n${i}"`)); }
  // The block that is changed has a folder with another name, which is read last.
  fs.renameSync(join(dir, 'n7'), join(dir, 'zz'));
  const p = fs.promises as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>, real = Object.fromEntries(['lstat', 'stat', 'readdir', 'readFile', 'open'].map(k => [k, p[k]!])); for (const k of Object.keys(real)) p[k] = async (...a) => { if (String(a[0]).includes('slowteam')) await new Promise(r => setTimeout(r, 15)); return real[k]!(...a); }; syncBuiltinESMExports();
  try {
    const t = performance.now(), first = (await list(dir))!.views[0]!; assert.ok(performance.now() - t < 10_000); /* That it did not wait for all of them says `reading`. */ assert.equal(first.away, undefined); assert.ok(first.reading);
    let last = first, news = 0; const more = async () => { const l = await list(dir); if (!l) return; news++; const n = l.views[0]!; assert.equal(n.away, undefined); assert.ok(n.blocks.length >= last.blocks.length); last = n; };
    await more(); await more(); assert.ok(news === 2 && last.reading);
    const v = await well(keep('slowteam', 1, 'new')); assert.ok(seen(v).includes('new 1')); assert.equal(v.away, undefined); last = v;
    for (let i = 0; last.reading && i < 60; i++) await more(); assert.equal(last.blocks.length, 101); assert.deepEqual(last.broken, []);
    for (let i = 0; i < 6; i++) { const l = await list(dir); if (l) assert.deepEqual(l.views[0]!.blocks.length, 101); }
  } finally { Object.assign(p, real); syncBuiltinESMExports(); }
});
test('a Keep into a slow library waits for the folder of its block, whatever its name', async () => {
  const dir = join(tmp, 'slowkeep'), f = saveBlock(block()); await ask({ do: 'make', dir, id: 'slowkeep', name: 'S' }); for (let i = 0; i < 60; i++) { fs.mkdirSync(join(dir, `n${i}/patches`), { recursive: true }); fs.writeFileSync(join(dir, `n${i}/patches/m.json`), f['patches/m.json']!); fs.writeFileSync(join(dir, `n${i}/block.json`), f['block.json']!.replace('"id": "quiz"', `"id": "n${i}"`)); } fs.renameSync(join(dir, 'n7'), join(dir, 'zz'));
  const p = fs.promises as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>, real = Object.fromEntries(['lstat', 'readdir', 'readFile'].map(k => [k, p[k]!])); for (const k of Object.keys(real)) p[k] = async (...a) => { if (String(a[0]).includes('slowkeep')) await new Promise(r => setTimeout(r, 10)); return real[k]!(...a); }; syncBuiltinESMExports();
  try { assert.ok((await list(dir))!.views[0]!.reading); await well(keep('slowkeep', 2, 'n7')); assert.ok(!fs.existsSync(join(dir, 'n7'))); assert.match(fs.readFileSync(join(dir, 'zz/block.json'), 'utf8'), /"version": 2/); const no = await keep('slowkeep', 1, 'n7'); assert.ok(!no.ok); }
  finally { Object.assign(p, real); syncBuiltinESMExports(); }
});
/** The disk of one folder says nothing any more, until `back`. */
function dead(part: string) {
  const p = fs.promises as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>, real = Object.fromEntries(['lstat', 'stat', 'readdir', 'readFile', 'open', 'rename', 'mkdir', 'rm', 'unlink', 'utimes'].map(k => [k, p[k]!])), held: (() => void)[] = [], me = { calls: 0, back() { Object.assign(p, real); syncBuiltinESMExports(); held.forEach(f => f()); } };
  for (const k of Object.keys(real)) p[k] = async (...a) => { if (String(a[0]).includes(part)) { me.calls++; await new Promise<void>(r => held.push(r)); } return real[k]!(...a); }; syncBuiltinESMExports(); return me;
}
test('a folder that is dead holds up no other library, whatever is asked of it', async () => {
  const mine = await fresh('alive'), team = await fresh('deadteam'), both = { do: 'list' as const, sources: [{ kind: 'mine' as const, dir: mine }, { kind: 'team' as const, dir: team, last: { id: 'deadteam', name: 'T' } }] }; await ask(both);
  for (const v of [1, 2]) await ask<Did>({ do: 'keep', library: 'deadteam', block: block(v), was: v === 1 ? null : 1 }); await ask(both);
  const disk = dead('deadteam'), soon = async <T>(p: Promise<T>) => { const t = performance.now(), r = await p; assert.ok(performance.now() - t < 3000, `${performance.now() - t} ms`); return r; };
  try {
    const old = ask<Did>({ do: 'old', library: 'deadteam', block: 'quiz', version: 1 }), late = ask<Did>({ do: 'keep', library: 'deadteam', block: block(3), was: 2 });
    for (const v of [1, 2, 3]) assert.ok((await soon(keep('alive', v))).ok); await soon(ask(both));
    assert.match((await old).why!, /does not answer/); const n = disk.calls;
    for (let i = 0; i < 5; i++) assert.match((await soon(ask<Did>({ do: 'old', library: 'deadteam', block: 'quiz', version: 1 }))).why!, /does not answer/); assert.equal(disk.calls, n, 'they do not pile up');
    const v = (await soon(ask<Listed>(both))).views[1]!; assert.match(v.away!, /does not answer/); assert.deepEqual(seen(v), ['quiz 2']);
    disk.back(); const r = await late; assert.ok(!r.ok || r.now.views[1]!.blocks[0]!.card.version === 3, JSON.stringify(r.why));
  } finally { disk.back(); }
  let l: Listed | null = null; for (let i = 0; i < 20; i++) { l = await ask<Listed | null>(both) ?? l; await new Promise(r => setTimeout(r, 20)); } if (l) assert.equal(l.views[1]!.away, undefined); assert.ok((await ask<{ ok: boolean }>({ do: 'old', library: 'deadteam', block: 'quiz', version: 1 })).ok);
});
