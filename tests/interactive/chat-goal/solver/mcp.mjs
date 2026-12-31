// The one command of a solver. prepare.ts copies it into the work folder, so that a solver is never told where the repo is.
//   node mcp.mjs <session> tools     the instructions and the tools of the server
//   node mcp.mjs <session> <tool>    one call, its arguments as JSON on stdin (none: {})
//   node mcp.mjs <session> stop      ends the server of this session
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [session, name] = process.argv.slice(2), own = name === 'tools' || name === 'stop';
if (!session || !name) { console.log('Say: node mcp.mjs <session> tools | stop | <tool>'); process.exit(2); }
let text = '';
if (!own && !process.stdin.isTTY) for await (const d of process.stdin) text += d;
let args = {};
try { if (text.trim()) args = JSON.parse(text); } catch (e) { console.log(`Your JSON cannot be read: ${e.message}`); process.exit(1); }
const pipe = process.platform === 'win32' ? `\\\\.\\pipe\\ix-solver-${session}` : join(tmpdir(), `ix-solver-${session}.sock`);
const c = connect(pipe, () => c.write(`${JSON.stringify(own ? { op: name } : { name, args })}\n`));
c.pipe(process.stdout);
c.on('error', e => console.log(`No server for "${session}": ${e.message}`));
