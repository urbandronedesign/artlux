// What may be published as ArtLux Interactive (scripts/interactive-release.cjs), with invented files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '../..'), script = join(root, 'scripts/interactive-release.cjs');
const { isNewest, newer, choose, texts } = createRequire(import.meta.url)(script) as { isNewest(t: string, all: string[]): boolean; newer(a: string, b: string): boolean; choose(f: string[], v: string): { publish: { name: string }[]; errors: string[]; warnings: string[] }; texts(v: string, mac: boolean): { notes: string; latest: string } };
const { version } = JSON.parse(readFileSync(join(root, 'src/interactive/version.json'), 'utf8')) as { version: string };
const WINDOWS = (v: string) => [`ArtLux-Interactive-${v}-x64.exe`, 'interactive.yml', 'tested-Windows'], LINUX = (v: string) => [`ArtLux-Interactive-${v}-x86_64.AppImage`, 'tested-Linux'], MAC = (v: string) => [`ArtLux-Interactive-${v}-arm64.dmg`, 'tested-macOS'];

test('a version is counted, not spelled, and a finished one is above its test builds', () => {
  assert.ok(newer('0.40.0-rc.10', '0.40.0-rc.9')); assert.ok(newer('0.40.0', '0.40.0-rc.10')); assert.ok(newer('0.41.0-rc.1', '0.40.0')); assert.ok(!newer('0.40.0', '0.40.0'));
  const all = ['refs/tags/interactive-v0.40.0-rc.9', 'refs/tags/interactive-v0.40.0-rc.10', 'refs/tags/interactive-latest', 'v9.0.0', ''];
  assert.ok(isNewest('interactive-v0.40.0-rc.10', all)); assert.ok(!isNewest('interactive-v0.40.0-rc.9', all));
});
test('Windows and Linux must be there and tested; a Mac may come later', () => {
  const v = '0.40.0-rc.1', names = (f: string[]) => choose(f, v).publish.map(s => s.name);
  assert.deepEqual(names([...WINDOWS(v), ...LINUX(v), ...MAC(v)]), ['Windows', 'Linux', 'macOS']);
  const none = choose([...WINDOWS(v), ...LINUX(v)], v); assert.deepEqual([none.errors.length, none.warnings.length, none.publish.length], [0, 1, 2]);
  assert.equal(choose([...LINUX(v), ...MAC(v)], v).errors.length, 1);
  assert.match(choose([...WINDOWS(v).slice(0, 2), ...LINUX(v)], v).errors[0]!, /Windows .* its tests/);
  assert.match(choose([...WINDOWS(v).filter(f => f !== 'interactive.yml'), ...LINUX(v)], v).errors[0]!, /interactive\.yml/);
  // Built, but its tests failed: it stays out, and the others go.
  assert.deepEqual(names([...WINDOWS(v), ...LINUX(v), MAC(v)[0]!]), ['Windows', 'Linux']);
  // The files of another version are not these.
  assert.equal(choose([...WINDOWS('0.39.0'), ...LINUX(v)], v).errors.length, 1);
});
test('the text says what it is, and when the Mac is missing', () => {
  assert.match(texts('0.40.0-rc.1', true).notes, /test build/); assert.doesNotMatch(texts('0.40.0', true).notes, /test build|Test builds|Mac version/); assert.match(texts('0.40.0', false).notes, /Mac version of this build comes later/);
});
test('as the workflow calls it', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'ix-release-')), run = (...a: string[]) => spawnSync(process.execPath, [script, ...a], { encoding: 'utf8', windowsHide: true }), out = join(tmp, 'publish');
  try {
    assert.equal(run('tag', `interactive-v${version}`).status, 0); assert.equal(run('tag', 'interactive-v0.0.1').status, 1); assert.equal(run('tag', `v${version}`).status, 1); assert.equal(run('what').status, 1);
    const give = (job: string, files: string[]) => { mkdirSync(join(tmp, 'in', job), { recursive: true }); for (const f of files) writeFileSync(join(tmp, 'in', job, f), f); };
    give('w', WINDOWS(version)); assert.equal(run('files', join(tmp, 'in'), out).status, 1); assert.ok(!existsSync(out));
    give('l', LINUX(version)); const r = run('files', join(tmp, 'in'), out); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /::warning::macOS/);
    assert.deepEqual(readdirSync(join(out, 'versioned')).sort(), [...WINDOWS(version).slice(0, 2), LINUX(version)[0]!].sort()); assert.deepEqual(readdirSync(join(out, 'fixed')).sort(), ['ArtLux-Interactive-Setup-x64.exe', 'ArtLux-Interactive-x86_64.AppImage']);
    assert.equal(readFileSync(join(out, 'fixed/ArtLux-Interactive-Setup-x64.exe'), 'utf8'), `ArtLux-Interactive-${version}-x64.exe`); assert.ok(readFileSync(join(out, 'notes.md'), 'utf8').includes(version));
    writeFileSync(join(tmp, 'tags'), `refs/tags/interactive-v${version}\nrefs/tags/interactive-v99.0.0\n`); assert.equal(run('newest', `interactive-v${version}`, join(tmp, 'tags')).status, 1); assert.equal(run('newest', 'interactive-v99.0.0', join(tmp, 'tags')).status, 0);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
test('the package has the version of Interactive, and not that of Show', () => {
  const r = spawnSync(process.execPath, [join(root, 'scripts/package-app.cjs'), 'interactive', '--config-only'], { encoding: 'utf8', windowsHide: true });
  assert.equal((JSON.parse(r.stdout) as { extraMetadata: { version: string } }).extraMetadata.version, version);
  assert.ok(!readFileSync(join(root, 'scripts/package-interactive.cjs'), 'utf8').includes("{ version } = require('../package.json')"));
});
