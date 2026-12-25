// Node wants the ending of a file in every import; Show's files leave it out, because a bundler reads them. Imported first by the tests here.
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

registerHooks({ resolve(to, from, next) {
  if (/^\.{1,2}\//.test(to) && from.parentURL && !/\.[cm]?[jt]sx?$/.test(to)) { const u = new URL(`${to}.ts`, from.parentURL).href; if (existsSync(fileURLToPath(u))) return next(u, from); }
  return next(to, from);
} });
