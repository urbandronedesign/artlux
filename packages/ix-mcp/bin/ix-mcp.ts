#!/usr/bin/env node
// Claude Code starts this for one project folder:  claude mcp add artlux-piece -- node <…>/packages/ix-mcp/bin/ix-mcp.ts <folder> [--new "Name"]
// The app, an editor or a second one of these may have the same folder: whoever comes second with a change is refused, and reads again.
import { basename, resolve } from 'node:path';
import { apart, createTools, MAX_MESSAGE, serve } from '../src/index.ts';
import { newPiece, openFolder } from './folder.ts';

const args = process.argv.slice(2), n = args.indexOf('--new'), name = n < 0 ? undefined : args[n + 1], folder = args.find((a, i) => !a.startsWith('--') && (n < 0 || i !== n + 1)), stop = (text: string): never => { process.stderr.write(`${text}\n`); process.exit(1); };
if (!folder) stop('Say which project folder: node ix-mcp.ts <folder> [--new "Name of a new piece"]');
let host;
try {
  const at = resolve(folder!);
  if (n >= 0) await newPiece(at, name ?? basename(at));
  host = openFolder(at);
  await host.project();
} catch (e) { stop(`"${folder}": ${(e as Error).message}`); }

let hear: (text: string) => void = () => {};
const server = serve(createTools(host!, { simulate: apart(new URL('../src/worker.ts', import.meta.url)) }), { send: text => { process.stdout.write(`${text}\n`); }, onMessage: f => { hear = f; } });
// Pieces, joined only at a line end: a message of 2 MB comes in many.
let parts: string[] = [], size = 0;
process.stdin.setEncoding('utf8').on('data', (chunk: string) => {
  const lines = chunk.split('\n');
  for (const [i, l] of lines.entries()) {
    // Too long: what is over is not kept, and the answer says so.
    if (size <= MAX_MESSAGE) parts.push(l);
    size += l.length;
    if (i < lines.length - 1) { const text = parts.join(''); parts = []; size = 0; if (text.trim()) hear(text); }
  }
// What was asked before the end is still answered, if it takes no longer than about one second: a script may write its requests and close. What takes longer is cancelled.
}).on('end', () => { process.exitCode = 0; setTimeout(() => server.stop(), 1000).unref(); });
process.stdout.on('error', () => process.exit(0));
