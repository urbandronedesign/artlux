// A visit is tried beside the program, never in it: one image of a heavy piece can take many seconds, and nothing inside that image can be asked to stop.
import { Worker } from 'node:worker_threads';
import type { Simulate } from './simulate.ts';
import { Refusal } from './text.ts';

/** `file`: worker.ts, or what the build made of it. */
export const apart = (file: string | URL): Simulate => (p, script, { signal, maxMs }) => new Promise((done, fail) => {
  if (signal?.aborted) return fail(new Refusal('Cancelled. Nothing was done.'));
  // It ends by itself at `maxMs`, between two images, and tells what happened until then. This is for when it does not.
  const w = new Worker(file, { workerData: { p, script, maxMs }, resourceLimits: { maxOldGenerationSizeMb: 1024 } }), late = setTimeout(() => end(() => fail(new Refusal(`This visit is too heavy: it took more than ${Math.ceil(maxMs / 1000)} s to compute, and was ended without a result. Try fewer copies of blocks, or less time.`))), maxMs + 1500);
  let over = false;
  const end = (say: () => void) => { if (over) return; over = true; clearTimeout(late); signal?.removeEventListener('abort', cancel); void w.terminate(); say(); };
  const cancel = () => end(() => fail(new Refusal('Cancelled. Nothing was done.')));
  signal?.addEventListener('abort', cancel);
  w.on('message', (m: { text: string } | { refused: string } | { fault: string }) => end(() => { if ('text' in m) done(m.text); else fail('refused' in m ? new Refusal(m.refused) : new Error(m.fault)); }));
  // Out of memory comes here: it is the memory of the thread, not of the program.
  w.on('error', e => end(() => fail((e as { code?: string }).code === 'ERR_WORKER_OUT_OF_MEMORY' ? new Refusal('This visit is too heavy: it needs too much memory. Try fewer copies of blocks.') : e)));
  w.on('exit', () => end(() => fail(new Error('the simulation ended without an answer'))));
});
