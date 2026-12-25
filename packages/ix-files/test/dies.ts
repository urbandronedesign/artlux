// Run by files.test.ts: writes a folder and dies, as in a power cut, before its rename number `after`.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const [dir, next, base, after] = process.argv.slice(2) as [string, string, string, string], real = fs.promises.rename;
let n = 0;
fs.promises.rename = async (a, b) => { if (n++ === Number(after)) process.kill(process.pid, 'SIGKILL'); await real(a, b); };
syncBuiltinESMExports();
await (await import('../src/index.ts')).writeFolder(dir, JSON.parse(next), JSON.parse(base), false);
