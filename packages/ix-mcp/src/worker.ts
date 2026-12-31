// One visit, or a whole rehearsal, in a thread of its own. It is ended from outside (apart.ts), whatever it is doing.
import { parentPort, workerData } from 'node:worker_threads';
import type { Project, Folders, Tables } from '@artlux/ix-contracts';
import { rehearse } from './rehearse.ts';
import { simulate } from './simulate.ts';
import type { Move } from './simulate.ts';
import { Refusal } from './text.ts';

const d = workerData as { p: Project; maxMs: number; tables?: Tables; folders?: Folders } & ({ script: Move[] } | { wish: string }), now = () => performance.now(), t = { ...(d.tables && { tables: d.tables }), ...(d.folders && { folders: d.folders }) };
('wish' in d ? rehearse(d.p, { wish: d.wish, maxMs: d.maxMs, now, ...t }) : simulate(d.p, d.script, { maxMs: d.maxMs, now, ...t })).then(is => parentPort!.postMessage({ is }), (e: unknown) => parentPort!.postMessage(e instanceof Refusal ? { refused: e.message } : { fault: e instanceof Error ? e.message : String(e) }));
