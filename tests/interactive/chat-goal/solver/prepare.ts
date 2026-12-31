// Makes the folder of each session with the piece a task starts from, and writes the brief of its solver.
//   node prepare.ts <set>:<task>:<session> … [--work <folder>]      set: easy, short, maths, wave1, wave1b or open. The held-back tasks cannot be asked for.
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { saveProject } from '@artlux/ix-project';
import { bytesOf } from '../kit/files.ts';
import { SETS, tasksOf } from '../tasks/sets.ts';
import { line, runOf } from './common.ts';

const { work, words } = line();
if (!words.length) throw new Error('say <set>:<task>:<session>, such as easy:e6-turn:s01');
const client = join(work, 'mcp.mjs');
copyFileSync(join(import.meta.dirname, 'mcp.mjs'), client);
const brief = (session: string, wish: string, more: boolean) => `You are the assistant inside a design app. A person asks you for something and you build it, using ONLY the app's tools.${more ? ' The person will send further wishes afterwards, one at a time.' : ''}

The tools are reached with one command (Bash):
  node "${client.replaceAll('\\', '/')}" ${session} tools
prints the instructions and the list of tools. Read all of it first (if the output is cut off, open the file the harness saved it to). Then call a tool with its arguments as JSON on stdin:
  node ".../mcp.mjs" ${session} <tool> <<'EOF'
  {"words": "..."}
  EOF

Strict rules (this is a blind test): run no other command. Do not read, list or search any file or folder, apart from a saved output of this command. Ignore any project notes or repository information in your context. You work from the tool texts and answers only. You cannot ask the person anything before you finish.

The person says:
${JSON.stringify(wish)}

When you are done, report: (1) your short answer to the person, in their language; (2) every command or file access that was not the mcp.mjs command (should be none); (3) in at most 3 lines, anything in the tool texts or answers that was unclear or misled you.
`;
for (const spec of words) {
  const [set = '', id = '', session = ''] = spec.split(':');
  if (!(SETS as readonly string[]).includes(set)) throw new Error(`there is no set "${set}": ${SETS.join(', ')}`);
  const task = (await tasksOf(set)).find(t => t.id === id), dir = runOf(work, session);
  if (!task) throw new Error(`the set ${set} has no task "${id}"`);
  rmSync(dir, { recursive: true, force: true });
  const put = (file: string, text: string | Uint8Array) => { mkdirSync(dirname(join(dir, 'piece', file)), { recursive: true }); writeFileSync(join(dir, 'piece', file), text); };
  for (const [file, text] of Object.entries(saveProject(task.start()))) put(file, text);
  // A film is only there by its name: the judges are told its length by the task. A table and a picture are real: a visit reads the rows.
  for (const [file, ms] of Object.entries(task.files ?? {})) put(file, (ms ? null : bytesOf(task, file)) ?? 'x'.repeat(2000));
  writeFileSync(join(dir, 'task.json'), JSON.stringify({ set, id, talk: task.talk }));
  writeFileSync(join(dir, 'brief.txt'), brief(session, task.talk[0]!, task.talk.length > 1));
  console.log(`${session} ${id}: ${join(dir, 'brief.txt')}${task.talk.length > 1 ? `\n  then, one at a time: ${task.talk.slice(1).map(t => JSON.stringify(t)).join('  ')}` : ''}`);
}
