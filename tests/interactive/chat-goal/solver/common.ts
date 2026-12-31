// What the parts of the solver harness share. Nothing here goes to a network: a pipe of this PC, files, and the tools of the repo.
import { mkdirSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, isAbsolute, resolve } from 'node:path';

export const REPO = resolve(import.meta.dirname, '../../../..');
export const SESSION = /^[a-z0-9-]{1,40}$/i;
export const pipeOf = (session: string): string => (process.platform === 'win32' ? `\\\\.\\pipe\\ix-solver-${session}` : join(tmpdir(), `ix-solver-${session}.sock`));
/** `--work <folder>`, or a folder of its own among the temporary ones, and the other words of the line. Never inside the repo: pieces and logs stay out of git, and a solver sees no source beside them. */
export function line(argv: string[] = process.argv.slice(2)): { work: string; words: string[] } {
  const i = argv.indexOf('--work'), words = argv.filter((_, k) => i < 0 || (k !== i && k !== i + 1)), at = resolve(i < 0 ? join(tmpdir(), 'ix-solver') : argv[i + 1] ?? '');
  mkdirSync(at, { recursive: true });
  const work = realpathSync(at), from = relative(realpathSync(REPO), work);
  if (!from || (!from.startsWith('..') && !isAbsolute(from))) throw new Error('--work must lie outside the repo');
  return { work, words };
}
export const runOf = (work: string, session: string): string => { if (!SESSION.test(session)) throw new Error(`"${session}" is no name for a session: letters, digits and -`); return join(work, 'runs', session); };
/** One line of calls.jsonl. */
export interface Call { tool: string; args?: unknown; refused?: boolean; in?: number; out: number; ms?: number; text?: string }
/** `set`, `id`: the task. */
export interface Info { set: string; id: string; talk: string[] }
