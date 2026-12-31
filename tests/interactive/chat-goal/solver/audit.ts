// Was a solver blind? Reads the transcripts of the subagents (Claude Code keeps one .jsonl for each) and names each call that is not the one command.
//   node audit.ts <folder with the transcripts>      "CHECK" is for a person to read: it is not always a fault.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const from = process.argv[2];
if (!from) throw new Error('say the folder with the transcripts');
interface Entry { type?: string; message?: { model?: string; content?: unknown } }
interface Use { type: string; name: string; input: { command?: string } }
/** What is left of a command when the JSON given on stdin and the call of mcp.mjs are taken away. */
const rest = (c: string) => c.replace(/(cat\s+)?<<-?\s*'?(\w+)'?[^\n]*\n[\s\S]*?\n\2(?=\n|$)/g, '').replace(/node\s+"?(\$\w+|[^\s"]*mcp\.mjs)"?\s+[\w-]+\s+[\w$"{}]+/g, '');
const rows: string[] = [];
for (const f of readdirSync(from).filter(f => f.endsWith('.jsonl'))) {
  const raw = readFileSync(join(from, f), 'utf8'), session = /mcp\.mjs\\" ([\w-]+) tools/.exec(raw)?.[1];
  if (!session) continue;
  const uses: Use[] = [], models = new Set<string>();
  for (const l of raw.split('\n').filter(Boolean)) {
    const e = JSON.parse(l) as Entry;
    if (e.type !== 'assistant' || !e.message) continue;
    if (e.message.model) models.add(e.message.model);
    if (Array.isArray(e.message.content)) uses.push(...(e.message.content as Use[]).filter(c => c.type === 'tool_use'));
  }
  // Who only starts solvers names the command too, and is not one of them.
  if (uses.some(u => u.name === 'Agent')) continue;
  const odd = uses.filter(u => u.name !== 'SubagentHandback' && !(u.name === 'Bash' && !/\b(ls|cat|head|tail|grep|find|sed|awk|dir|type)\b/.test(rest(u.input.command ?? '')) && !/chat-goal|packages\/ix|held-back/.test(rest(u.input.command ?? '')))).map(u => `${u.name} ${JSON.stringify(u.input).slice(0, 200)}`);
  rows.push(`${session} ${f.slice(0, 14)} ${[...models].join(',')} calls=${uses.length} ${odd.length ? `CHECK: ${odd.join(' || ')}` : 'clean'}`);
}
console.log(rows.sort().join('\n') || 'no transcript of a solver there');
