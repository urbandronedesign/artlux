// The change of projects in main (src/interactive/main/stage.ts) without a window: what the pages would say is said by hand.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { saveProject } from '@artlux/ix-project';
import { createStage } from '../../src/interactive/main/stage.ts';
import type { StageNow } from '../../src/interactive/preload/stage.ts';

const dir = mkdtempSync(join(tmpdir(), 'ix-app-stage-')); after(() => { rmSync(dir, { recursive: true, force: true }); });
const wait = (ms: number) => new Promise(r => setTimeout(r, ms)), row = (name: string) => ({ row: name.toLowerCase(), project: `projects/${name}` });
function save(name: string, title = name) { for (const [f, text] of Object.entries(saveProject({ format: 1, name: title, channels: {}, blocks: {}, pucks: {}, room: { format: 1, outputs: {} }, root: { nodes: {}, wires: [] } }))) { const p = join(dir, 'projects', name, f); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); } }
for (const n of ['A', 'B', 'C']) save(n);
function make() {
  let shut = false;
  const did: string[] = [], broken: string[] = []; let now: StageNow | null = null;
  const s = createStage({ outputs: { swap: (_n, path) => { did.push(`swap ${path?.at(-1) ?? 'nothing'}`); }, fade: async (to, ms) => { did.push(`fade ${to}`); await wait(ms); }, waits: () => [], dark: on => { if (on !== shut) { shut = on; did.push(on ? 'dark' : 'light'); } } }, table: () => null, assets: { ahead: () => {}, opened: () => {} }, clean: async () => {}, air: () => {}, known: () => null, tell: x => { now = x; }, said: () => {}, broken: r => { broken.push(r); } });
  const run = (r: string) => now?.runs.find(x => x.row === r), ready = (r: string) => { s.said(run(r)!.n, { is: 'waits', waits: [], table: true }); };
  const until = async (f: () => unknown) => { for (const end = performance.now() + 30_000; performance.now() < end && !f();) await wait(10); assert.ok(f()); };
  const plays = async (name: string) => { const p = s.go(row(name), 0), h = setInterval(() => { if (run(row(name).row)) ready(row(name).row); }, 20); try { return await p; } finally { clearInterval(h); } };
  s.begin(dir, false); return { s, did, broken, run, ready, until, plays };
}

test('Next to a project that is slow: the old one is seen until the new one is ready, also longer than 10 s', async () => {
  const { s, did, run, ready, until, plays } = make(); await plays('A'); did.length = 0;
  const p = s.go(row('B'), 0); await until(() => run('b')); s.said(run('b')!.n, { is: 'waits', waits: ['the table'], table: false }); await wait(11_000); assert.deepEqual(did, [], 'nothing is black yet'); const h = setInterval(() => ready('b'), 20); assert.equal((await p as { done: boolean }).done, true); clearInterval(h); assert.deepEqual(did, ['fade 0', 'swap B', 'fade 1']);
});
test('somebody chooses another one meanwhile: that ends it, and nobody has seen anything', async () => {
  const { s, did, run, until, plays } = make(); await plays('A'); did.length = 0;
  const p = s.go(row('B'), 0); await until(() => run('b')); s.leave(); assert.deepEqual(await p, { done: false, reason: '', left: true }); assert.deepEqual(did, []); assert.equal((await plays('C') as { done: boolean }).done, true); assert.equal(run('b'), undefined);
});
test('its page dies three times: broken; and good again only when it has been saved', async () => {
  const { s, broken, plays } = make(); await plays('A'); s.died(0); s.died(0); assert.deepEqual(broken, []); s.died(0); assert.deepEqual(broken, ['a']); assert.deepEqual(await s.check('projects/A'), { reason: null }); save('A', 'Anew'); assert.deepEqual(await s.check('projects/A'), { reason: null, saved: true });
});
test('the one that gets ready dies: before its turn it goes, and in a change that says why', async () => {
  const { s, broken, run, until, plays } = make(); await plays('A'); await s.prepare(row('B')); for (let i = 0; i < 3; i++) s.died(1); assert.deepEqual(broken, ['b']); assert.equal(run('b'), undefined); assert.ok(run('a'));
  const p = s.go(row('C'), 0); await until(() => run('c')); s.said(run('c')!.n, { is: 'rests' }); const r = await p as { done: boolean; broken?: true }; assert.equal(r.done, false); assert.equal(r.broken, true); assert.deepEqual(broken, ['b'], 'said once'); assert.ok(run('a'));
});
test('the window dies, with two projects in it: the one that got ready goes, and then it is known whose fault it was', async () => {
  const { s, broken, run, plays } = make(); await plays('A'); await s.prepare(row('B')); s.lost(); assert.equal(run('b'), undefined); await s.prepare(row('B')); assert.equal(run('b'), undefined, 'not at once'); s.lost(); s.lost(); assert.deepEqual(broken, []); s.lost(); assert.deepEqual(broken, ['a']);
});
test('the windows of a project with nothing in them, and then it plays after all', async () => {
  const { s, did, run, plays } = make(); await s.end(0); did.length = 0; await s.empty(dir, 'projects/A'); assert.deepEqual(did, ['fade 0', 'swap A']); assert.equal(run('a'), undefined); assert.equal(s.plays, true); assert.equal((await plays('B') as { done: boolean }).done, true); await s.end(0); assert.equal(s.plays, false);
});
test('Blackout is taken back while it still fades: the light comes from where it is, and nothing gets dark later', async () => {
  const { s, did, plays } = make(); await plays('A'); await wait(5); did.length = 0; const on = s.dark(true, 0.2); await wait(50); await s.dark(false, 0.05); await on; await wait(100); assert.deepEqual(did, ['fade 0', 'fade 1']);
  did.length = 0; await s.dark(true, 0.01); await s.dark(false, 0.01); assert.deepEqual(did, ['fade 0', 'dark', 'fade 1', 'fade 0', 'light', 'fade 1']);
});
test('Blackout, Next, and light again before the next one is ready: the old one is seen again', async () => {
  const { s, did, run, until, plays } = make(); await plays('A'); await wait(5); did.length = 0; const on = s.dark(true, 0.1), p = s.go(row('B'), 0); await on; await until(() => run('b')); assert.deepEqual(did, ['fade 0', 'dark']); await s.dark(false, 0.01); assert.deepEqual(did, ['fade 0', 'dark', 'fade 0', 'light', 'fade 1']); s.leave(); assert.equal((await p as { left?: true }).left, true);
});

test('stopped while the first project still fades in over what the author had open: the table is not left black', async () => {
  let dark = 0, asked: number[] = [], now: StageNow | null = null;
  // As table.ts: the black stays until another fade takes it away, also over a page that is loaded later.
  const table = { ahead: () => true, clear: () => {}, swap: () => {}, empty: () => {}, stands: false, fade: async (to: 0 | 1, ms: number) => { asked.push(to); dark = 1 - to; await wait(ms); } };
  const s = createStage({ outputs: { swap: () => {}, fade: async (_to, ms) => { await wait(ms); }, waits: () => [], dark: () => {} }, table: () => table, assets: { ahead: () => {}, opened: () => {} }, clean: async () => {}, air: () => {}, known: () => null, tell: x => { now = x; }, said: () => {}, broken: () => {} });
  // `true`: the author has a room open, and it is seen until the first project is there.
  for (const change of ['project', 'black'] as const) {
    s.begin(dir, true); asked = [];
    const p = change === 'project' ? s.go(row('A'), 0.2) : s.black(0.2);
    for (const end = performance.now() + 30_000; performance.now() < end && !asked.includes(0);) { const x = (now as StageNow | null)?.runs.find(r => r.row === 'a'); if (x) s.said(x.n, { is: 'waits', waits: [], table: true }); await wait(10); }
    assert.equal(dark, 1, 'it fades to black');
    await s.end(0); await p;
    assert.equal(dark, 0, change);
  }
});
