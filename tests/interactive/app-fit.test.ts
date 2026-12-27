// *Make it fit* on the disk and in a proposal: what the window made is written beside the original, and a light one that is only proposed shows the original until then. No window, no dialog.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { Project } from '../../packages/ix-contracts/src/index.ts';
import { autumn } from '../../packages/ix-contracts/src/fixtures.ts';
import { usesOf } from '../../packages/ix-content/src/uses.ts';
import { png } from '../../packages/ix-files/test/heavy.ts';
import { playFrame, startPlay } from '../../packages/ix-play/src/index.ts';
import { createHistory, did, undo } from '../../packages/ix-project/src/index.ts';
import { createAssets } from '../../src/interactive/main/assets.ts';
import { createAssistant } from '../../src/interactive/main/assistant.ts';
import type { Inside } from '../../src/interactive/main/assistant.ts';
import { bringLight } from '../../src/interactive/main/content.ts';
import { createDesk } from '../../src/interactive/renderer/proposal.ts';
import type { LightOne } from '../../src/interactive/renderer/proposal.ts';

const tmp = await realpath(await mkdtemp(join(tmpdir(), 'ix-fit-'))), quiet = () => {}, stops: (() => void)[] = [];
after(async () => { for (const f of stops) f(); await rm(tmp, { recursive: true, force: true, maxRetries: 5 }); });
let n = 0;
async function place(files: Record<string, Buffer>) { const root = join(tmp, `t${++n}`); await mkdir(join(root, 'assets', 'birds'), { recursive: true }); for (const [f, b] of Object.entries(files)) await writeFile(join(root, ...f.split('/')), b); return root; }
const light = (root: string, to: string, bytes: Uint8Array, signal = new AbortController().signal) => bringLight({ root, to, bytes, signal, progress: quiet }), GULL = 'assets/birds/gull.png', SMALL = 'assets/birds/gull (512).png';

test('it is written beside the original, which stays as it was; never over another one, and nothing is left in between', async () => {
  const big = png(2048, 2048), root = await place({ [GULL]: big }), before = (await readdir(tmpdir())).filter(f => f.startsWith('artlux-fit-')).length;
  assert.deepEqual(await light(root, SMALL, png(512, 512)), { ok: true, files: [SMALL] }); assert.ok((await readFile(join(root, GULL))).equals(big));
  assert.deepEqual(await light(root, SMALL, png(512, 512)), { ok: true, files: [SMALL] }, 'the same one again is that one'); assert.deepEqual(await light(root, SMALL, png(512, 512, 7)), { ok: true, files: ['assets/birds/gull (512)-2.png'] }, 'another one stands beside it');
  assert.deepEqual((await readdir(join(root, 'assets', 'birds'))).sort(), ['gull (512)-2.png', 'gull (512).png', 'gull.png']); assert.equal((await readdir(tmpdir())).filter(f => f.startsWith('artlux-fit-')).length, before);
});
test('only a light one of a file that is there, and only in the assets', async () => {
  const root = await place({ [GULL]: png(8, 8) }); for (const to of [GULL, 'assets/birds/wren (512).png', 'assets/birds/gull (500).png', 'assets/../gull (512).png', '../assets/gull (512).png', 'assets/birds/gull (512).exe', 'C:/gull (512).png', '']) assert.equal((await light(root, to, png(4, 4))).ok, false, to);
  assert.equal((await light(root, SMALL, 'x' as never)).ok, false); const stop = new AbortController(); stop.abort(); assert.equal((await light(root, SMALL, png(4, 4), stop.signal)).ok, false); assert.deepEqual(await readdir(join(root, 'assets', 'birds')), ['gull.png']);
});
test('until it is made, and when it was thrown away, its name shows the original', async () => {
  const root = await place({ [GULL]: png(8, 8) }), a = createAssets(root, quiet); a.opened(1, root); stops.push(() => a.stop());
  assert.ok(Buffer.from(await a.read(1, SMALL)).equals(png(8, 8))); assert.ok(Buffer.from(await a.readOwn(1, SMALL)).equals(png(8, 8))); await light(root, SMALL, png(4, 4)); assert.ok(Buffer.from(await a.read(1, SMALL)).equals(png(4, 4)));
  await assert.rejects(a.read(1, 'assets/birds/wren (512).png'), /not in the folder/); await assert.rejects(a.read(1, 'assets/../gull (512).png'));
});

async function bench(root: string, make: (one: LightOne, signal: AbortSignal) => Promise<{ ok: true; file: string } | { ok: false; reason: string }>) {
  const p = autumn(), node = (y: number) => ({ use: 'artlux/image-file@1', at: [0, y] as [number, number], set: { File: GULL } }); let h = createHistory({ ...p, root: { ...p.root, nodes: { ...p.root.nodes, gull1: node(2000), gull2: node(2300) } } } as Project);
  const play = startPlay(h.now, 0).play, sent: string[] = [], is: unknown[] = [], made: LightOne[] = [];
  const door = createAssistant({ file: join(tmp, `door${++n}.json`), worker: new URL('../../packages/ix-mcp/src/worker.ts', import.meta.url), copy: quiet, tell: quiet, ask: q => setTimeout(() => desk.hear(structuredClone(q)), 0) }); stops.push(() => door.stop());
  const desk = createDesk({ doc: () => ({ session: 1, path: root, project: h.now, running: { play, out: playFrame(play, { t: play.t, hands: [], touch: [] }).out } }), takeText: quiet, accept: (_s, from, x) => { if (h.now !== from) return false; h = did(h, x); return true; }, tell: m => door.heard(structuredClone(m)), fit: async (_s, one, o) => { made.push(one); return make(one, o.signal); } }, 0);
  const who: Inside = { id: 'chat', name: 'Chat', talk: 'talk1', gate: async () => null, sent: name => sent.push(name), is: (_n, d) => is.push(d), show: quiet };
  const call = async (name: string, args: object) => JSON.stringify(await (await door.inside(who)).call(name, args)), files = () => usesOf(h.now).map(u => u.file).filter(f => f.includes('gull'));
  return { desk, call, sent, is, made, files, get past() { return h.past.length; }, back() { h = undo(h); }, propose: (size = 512) => call('edit', { why: 'Lighter', edits: [{ do: 'makeFit', file: GULL, size }] }) };
}
test('an assistant proposes it; Accept makes the file first, and then all uses in one step of undo', async () => {
  const root = await place({ [GULL]: png(2048, 2048) }), b = await bench(root, async one => { const r = await light(root, one.to, png(512, 512)); return r.ok ? { ok: true, file: r.files[0]! } : r; });
  const said = await b.propose(); assert.equal(b.sent.length, 1, said); assert.match(said, /1\.4 MB/, 'what it will weigh'); const w = b.desk.of(1)!; assert.deepEqual([w.fits, w.missing.filter(f => f.includes('gull')), w.given], [[SMALL], [], []]); assert.deepEqual(await readdir(join(root, 'assets', 'birds')), ['gull.png'], 'nothing before the click'); assert.equal(b.past, 0);
  await b.desk.accept(b.sent[0]!); assert.deepEqual(b.made, [{ from: GULL, to: SMALL, size: 512, role: 'colour' }]); assert.deepEqual(b.is, ['accepted']); assert.deepEqual(b.files(), [SMALL, SMALL]); assert.equal(b.past, 1); b.back(); assert.deepEqual(b.files(), [GULL, GULL]);
  // It is there now: nothing has to be made for the next one.
  await b.propose(); assert.equal(b.desk.of(1)!.fits, undefined); await b.desk.accept(b.sent[1]!); assert.equal(b.made.length, 1); assert.deepEqual(b.files(), [SMALL, SMALL]);
});
test('a name that is taken meanwhile; one that fails or is stopped changes nothing, and still waits', async () => {
  const root = await place({ [GULL]: png(2048, 2048) }); { const b = await bench(root, async () => ({ ok: true, file: 'assets/birds/gull (512)-2.png' })); await b.propose(); await b.desk.accept(b.sent[0]!); assert.deepEqual(b.files(), ['assets/birds/gull (512)-2.png', 'assets/birds/gull (512)-2.png']); }
  { const b = await bench(root, async () => ({ ok: false, reason: 'The picture cannot be read.' })); await b.propose(); await b.desk.accept(b.sent[0]!); assert.equal(b.desk.trouble(b.sent[0]!), 'The picture cannot be read.'); assert.deepEqual([b.past, b.files()[0], b.is.length], [0, GULL, 0]); assert.ok(b.desk.of(1)); }
  { const b = await bench(root, (_o, s) => new Promise(r => s.addEventListener('abort', () => r({ ok: false, reason: '' })))); await b.propose(); const over = b.desk.accept(b.sent[0]!); setTimeout(() => b.desk.stopCopy(), 30); await over; assert.match(b.desk.trouble(b.sent[0]!)!, /stopped/); assert.equal(b.past, 0); }
});
