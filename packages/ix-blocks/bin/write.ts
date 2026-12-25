// Writes `library/` from the sources: `node packages/ix-blocks/bin/write.ts`. The examples and the looks beside the patches are files of their own and stay.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { libraryFiles } from './files.ts';

const to = fileURLToPath(new URL('../library/', import.meta.url)), files = libraryFiles();
// Git on Windows may have made other line ends of them.
let wrote = 0, gone = 0;
for (const [path, text] of Object.entries(files)) {
  const p = join(to, path);
  if (existsSync(p) && readFileSync(p, 'utf8').replaceAll('\r\n', '\n') === text) continue;
  mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); wrote++;
}
// What no source writes any more.
for (const f of readdirSync(to, { recursive: true }).map(f => String(f).replaceAll('\\', '/'))) if (/^[^/]+\/(block|patches\/[^/]+)\.json$/.test(f) && !Object.hasOwn(files, f)) { rmSync(join(to, f)); gone++; }
console.log(`${Object.keys(files).length} files: ${wrote} written, ${gone} taken away`);
