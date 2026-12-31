// Keeps one ix-mcp server alive for the piece of one session, takes its calls over a pipe of this PC, and logs each one.
//   node server.ts <session> [--work <folder>]        ends with "mcp.mjs <session> stop", or by itself after 90 minutes
import { spawn } from 'node:child_process';
import { appendFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { line, pipeOf, REPO, runOf } from './common.ts';
import type { Call } from './common.ts';

const { work, words } = line(), session = words[0] ?? '', dir = runOf(work, session), log = (c: Call) => appendFileSync(join(dir, 'calls.jsonl'), `${JSON.stringify(c)}\n`);
const server = spawn(process.execPath, [join(REPO, 'packages/ix-mcp/bin/ix-mcp.ts'), join(dir, 'piece')], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...process.env, NODE_NO_WARNINGS: '1' } });
server.on('exit', c => process.exit(c ?? 1));
let buffer = '', id = 0;
const waiting = new Map<number, (m: Answer) => void>();
interface Answer { id: number; error?: { message: string }; result?: { instructions?: string; isError?: boolean; content?: { type: string; text?: string }[]; tools?: { name: string; description: string; inputSchema: unknown }[] } }
server.stdout.setEncoding('utf8').on('data', (d: string) => {
  buffer += d;
  for (let i = buffer.indexOf('\n'); i >= 0; i = buffer.indexOf('\n')) { const m = JSON.parse(buffer.slice(0, i)) as Answer; buffer = buffer.slice(i + 1); waiting.get(m.id)?.(m); waiting.delete(m.id); }
});
const ask = (method: string, params: object) => new Promise<Answer>(ok => { const n = ++id; waiting.set(n, ok); server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: n, method, params })}\n`); });
const hello = await ask('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'solver', version: '1' } });

const pipe = pipeOf(session);
if (process.platform !== 'win32') rmSync(pipe, { force: true });
createServer(c => {
  let text = '';
  c.setEncoding('utf8').on('data', async (d: string) => {
    text += d;
    if (!text.endsWith('\n')) return;
    const q = JSON.parse(text) as { op?: string; name?: string; args?: unknown };
    if (q.op === 'stop') { c.end('stopped\n'); server.kill(); process.exit(0); }
    if (q.op === 'tools') {
      const list = (await ask('tools/list', {})).result!.tools!, all = `${hello.result!.instructions}\n\n===== TOOLS =====\n${list.map(t => `\n## ${t.name}\n${t.description}\ninput: ${JSON.stringify(t.inputSchema)}`).join('\n')}`;
      log({ tool: '(tools)', out: all.length }); c.end(all); return;
    }
    const at = Date.now(), r = await ask('tools/call', { name: q.name, arguments: q.args }), said = r.error?.message ?? r.result!.content!.filter(x => x.type === 'text').map(x => x.text).join('\n'), refused = !!(r.error || r.result?.isError);
    log({ tool: q.name!, args: q.args, refused, in: JSON.stringify(q.args ?? {}).length, out: said.length, ms: Date.now() - at, text: said });
    c.end(`${refused ? '[REFUSED] ' : ''}${said}\n`);
  });
}).listen(pipe, () => console.log(`ready ${session}`));
setTimeout(() => { server.kill(); process.exit(0); }, 90 * 60_000);
