// Each file loads first and alone: a circle of imports breaks only for the one who enters it at the wrong place.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { promisify } from 'node:util';

const src = new URL('../src/', import.meta.url);
test('each file of ix-graph loads alone', async () => {
  const bad = (await Promise.all(readdirSync(src).filter(f => f.endsWith('.ts')).map(f => promisify(execFile)(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(new URL(f, src).href)})`]).then(() => '', e => `${f}: ${/^\w*Error.*$/m.exec(String(e.stderr))?.[0] ?? e}`)))).filter(Boolean);
  assert.deepEqual(bad, []);
});
