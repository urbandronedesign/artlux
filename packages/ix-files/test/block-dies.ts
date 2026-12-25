// Run by library.test.ts: writes a block and dies, as in a power cut, before its rename number `after`. `none`: it lives, and says how many there were.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const [dir, folder, files, was, after] = process.argv.slice(2) as [string, string, string, string, string], real = fs.promises.rename;
let n = 0;
fs.promises.rename = async (a, b) => { if (String(n++) === after) process.kill(process.pid, 'SIGKILL'); await real(a, b); };
syncBuiltinESMExports();
const r = await (await import('../src/index.ts')).writeBlock(dir, folder, { files: JSON.parse(files), look: { name: 'look.png', data: new TextEncoder().encode(`look ${was}`) }, examples: { 'a/x.txt': new TextEncoder().encode('x') } }, was === 'null' ? null : Number(was));
console.log(JSON.stringify({ r, n }));
