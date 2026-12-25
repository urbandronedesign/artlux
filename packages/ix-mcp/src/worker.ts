// One visit, in a thread of its own. It is ended from outside (apart.ts), whatever it is doing.
import { parentPort, workerData } from 'node:worker_threads';
import type { Project } from '@artlux/ix-contracts';
import { simulate } from './simulate.ts';
import type { Move } from './simulate.ts';
import { Refusal } from './text.ts';

const { p, script, maxMs } = workerData as { p: Project; script: Move[]; maxMs: number };
simulate(p, script, { maxMs, now: () => performance.now() }).then(text => parentPort!.postMessage({ text }), (e: unknown) => parentPort!.postMessage(e instanceof Refusal ? { refused: e.message } : { fault: e instanceof Error ? e.message : String(e) }));
