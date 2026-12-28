// The page and the process that reads HAP films, with a false process that one film ends.
import './hook.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HapAsk, HapSay } from '../src/hap.ts';
const { hapTurns, ENDS_READER } = await import('../src/page/hap-turns.ts');

/** Three players, and a process that answers one thing after the other. `bad`: the image of film `bad` that ends it. */
const room = (bad = -1) => {
  const ears = new Map<string, (m: HapSay) => void>(); let queue: HapAsk[] = [], open = new Set<string>(), ends = 0, most = 0, step = 0;
  const line = hapTurns({ send: m => { queue.push(m as HapAsk); }, hear: (k, f) => { ears.set(k, f); return () => { ears.delete(k); }; } });
  const heard: Record<string, HapSay[]> = { good: [], bad: [], other: [] }, next: Record<string, number> = {};
  for (const film of Object.keys(heard)) {
    // As a player: one image after the other.
    line.hear(film, (m: HapSay) => { heard[film]!.push(m); if ('why' in m) return; next[film] = 'i' in m ? m.i + 1 : 0; line.send({ film, i: next[film]! }); });
    line.send({ open: `${film}.mov`, film, plain: false });
  }
  const end = () => { ends++; queue = []; open = new Set(); line.lost(); };
  const run = (steps: number) => { for (let k = 0; k < steps && queue.length; k++, step++) {
    most = queue.length; const a = queue.shift()!;
    if ('close' in a) continue;
    if ('i' in a && a.film === 'bad' && a.i === bad) { end(); continue; }
    if ('open' in a) { open.add(a.film); ears.get(a.film)?.({ film: a.film, w: 4, h: 4, count: 100, fps: 25 }); } else { assert.ok(open.has(a.film), 'opened again before it is asked'); ears.get(a.film)?.({ film: a.film, i: a.i, format: 'dxt1', data: new Uint8Array(8) }); }
  } };
  const fine = (film: string) => { assert.ok(!heard[film]!.some(m => 'why' in m), `${film} is not blamed`); assert.equal(heard[film]!.filter(m => 'w' in m).length, 1, 'its player is not started over'); };
  return { run, end, fine, heard, next, ends: () => ends, waiting: () => most };
};

test('a film that ends the reader is found and left; the others go on', () => {
  const r = room(5); r.run(400);
  assert.ok(r.ends() <= 3, `${r.ends()} ends`);
  assert.deepEqual(r.heard.bad!.at(-1), { film: 'bad', why: ENDS_READER });
  for (const f of ['good', 'other']) { assert.ok(r.next[f]! > 50, `${f} goes on`); r.fine(f); }
});
test('a reader that is ended from outside, again and again: no film is blamed, and soon all is asked at once again', () => {
  const r = room();
  for (let i = 0; i < 6; i++) { r.run(20); r.end(); }
  r.run(100); assert.equal(r.waiting(), 1, 'one at a time'); r.run(600); assert.equal(r.waiting(), 3, 'all at once');
  for (const f of ['good', 'bad', 'other']) r.fine(f);
});
