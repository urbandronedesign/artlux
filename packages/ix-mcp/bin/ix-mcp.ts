#!/usr/bin/env node
// Claude Code starts this for one project folder:  claude mcp add artlux-piece -- node <…>/packages/ix-mcp/bin/ix-mcp.ts <folder> [--new "Name"]
// With --check it only says what is wrong in the folder, dead wires first, and ends with 1 if there is an error: for a script that has written the files itself.
// The app, an editor or a second one of these may have the same folder: whoever comes second with a change is refused, and reads again.
import { basename, resolve } from 'node:path';
import { apart, createTools, rehearseApart } from '../src/index.ts';
import { newPiece, openFolder } from './folder.ts';
import { overStdio } from './stdio.ts';

const args = process.argv.slice(2), n = args.indexOf('--new'), name = n < 0 ? undefined : args[n + 1], folder = args.find((a, i) => !a.startsWith('--') && (n < 0 || i !== n + 1)), stop = (text: string): never => { process.stderr.write(`${text}\n`); process.exit(1); };
if (!folder) stop('Say which project folder: node ix-mcp.ts <folder> [--new "Name of a new piece"]');
let host;
try {
  const at = resolve(folder!);
  if (n >= 0) await newPiece(at, name ?? basename(at));
  host = openFolder(at);
  await host.project();
} catch (e) { stop(`"${folder}": ${(e as Error).message}`); }

const tools = createTools(host!, { simulate: apart(new URL('../src/worker.ts', import.meta.url)), rehearse: rehearseApart(new URL('../src/worker.ts', import.meta.url)) });
if (args.includes('--check')) { const { text } = await tools.call('check'); process.stdout.write(`${text}\n`); process.exit(/^(DEAD WIRES|error at)|^[1-9]\d* errors?,/m.test(text) ? 1 : 0); } else overStdio(tools);
