// Scores the finished pieces of the sessions with the judges, one after the other.
//   node score.ts <session> … [--work <folder>]
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openFolder } from '../../../../packages/ix-mcp/bin/folder.ts';
import { buildPages, openEye } from '../kit/eye.ts';
import type { Eye } from '../kit/eye.ts';
import { scoreOf } from '../kit/score.ts';
import { tasksOf } from '../tasks/sets.ts';
import { line, runOf } from './common.ts';
import type { Call, Info } from './common.ts';

const { work, words } = line();
let pages: string | undefined, eye: Eye | undefined;
for (const session of words) {
  const dir = runOf(work, session), info = JSON.parse(readFileSync(join(dir, 'task.json'), 'utf8')) as Info, task = (await tasksOf(info.set)).find(t => t.id === info.id)!;
  const s = await scoreOf(task, { project: await openFolder(join(dir, 'piece')).project() }, { eye: async () => (eye ??= await openEye(pages ??= await buildPages())) });
  writeFileSync(join(dir, 'score.json'), JSON.stringify(s, null, 1));
  let calls: Call[] = [];
  try { calls = readFileSync(join(dir, 'calls.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as Call).filter(c => c.tool !== '(tools)'); } catch { /* No call: nobody worked on it. */ }
  const sum = (f: (c: Call) => number) => calls.reduce((a, c) => a + f(c), 0);
  console.log(`${session} ${info.id} ${s.right ? 'RIGHT' : 'wrong'} ${Math.round(s.score * 100)}% calls=${calls.length} refused=${calls.filter(c => c.refused).length} read=${sum(c => c.out)} written=${sum(c => c.in ?? 0)} missing=${Object.entries(s.points).filter(([, p]) => !p.right).map(([k, p]) => `${k}(${p.seen.slice(0, 160)})`).join(' ; ')} problems=${s.problems.join(' | ').slice(0, 200)}`);
}
await eye?.close();
if (pages) rmSync(pages, { recursive: true, force: true });
