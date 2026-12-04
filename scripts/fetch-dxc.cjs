#!/usr/bin/env node
/*
 * Stage build/dxc/ — the DirectX Shader Compiler the native render engine ships (resources/engine/dxcompiler.dll +
 * dxil.dll), FROM MICROSOFT'S OFFICIAL REDISTRIBUTABLE RELEASE, pinned and hash-checked.
 *
 * Why (2026-12-04, before the engine's first stable release): scripts/build-engine.cjs used to copy the two DLLs out
 * of the build machine's Windows SDK (`bin/<version>/x64`). That is the same compiler version, but it is not the
 * package Microsoft publishes FOR redistribution, and what ended up in an installer depended on which SDK the machine
 * (or CI runner) happened to have. The release zip ("DirectX Shader Compiler Redistributable Package") is: its
 * LICENSE-MS.txt grants distribution of dxil.dll inside an application; dxcompiler.dll is LLVM (NCSA) + MIT. The
 * three licence texts are staged beside the DLLs and ship in resources/engine/ with them.
 *
 * Pinned to v1.8.2502 — the version the engine was built and tested with (the SDK's copy was 1.8.2502.11; the release
 * is 1.8.2502.8). Bumping it means: new URL + zip hash + both DLL hashes here, and the engine's ray-traced tests rerun.
 * scripts/package-app.cjs refuses a STABLE package whose engine DLLs do not match DLL_SHA256.
 *
 * Run:  npm run fetch:dxc     (idempotent — skips when build/dxc already holds the pinned DLLs). Windows only.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const VERSION = 'v1.8.2502';
const URL = `https://github.com/microsoft/DirectXShaderCompiler/releases/download/${VERSION}/dxc_2025_02_20.zip`;
const ZIP_SHA256 = '70b1913a1bfce4a3e1a5311d16246f4ecdf3a3e613abec8aa529e57668426f85';
const DLL_SHA256 = {
  'dxcompiler.dll': 'f79943b02f73b621421b58a569fd6ee120d0023fb6bfa23844ecad6b00d6a295',
  'dxil.dll': '62736e99aa534a942873f92b881a71b2cb6ad62b8d7481ea7a8ad8e9888a8056',
};
const LICENCES = ['LICENSE-MS.txt', 'LICENSE-LLVM.txt', 'LICENSE-MIT.txt'];
const DST = path.join(ROOT, 'build', 'dxc');

const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
/** True when `dir` holds both DLLs exactly as pinned. */
const isPinned = (dir) => Object.entries(DLL_SHA256).every(([f, h]) => fs.existsSync(path.join(dir, f)) && sha256(path.join(dir, f)) === h);

module.exports = { DLL_SHA256, DST, isPinned, VERSION };

if (require.main === module) {
  const { download, fail } = require('./lib/download.cjs');
  (async () => {
    if (process.platform !== 'win32') { console.log('[dxc] Windows only (the engine ships on Windows) — skipped'); return; }
    if (isPinned(DST) && LICENCES.every((f) => fs.existsSync(path.join(DST, f)))) { console.log(`[dxc] build/dxc: DXC ${VERSION} already present — skipped`); return; }
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-dxc-'));
    try {
      const zip = path.join(work, 'dxc.zip');
      console.log(`[dxc] downloading DXC ${VERSION} (Microsoft's redistributable release) …`);
      await download(URL, zip, { label: 'dxc', minBytes: 10 * 1024 * 1024, timeoutMs: 180_000 });
      const got = sha256(zip);
      if (got !== ZIP_SHA256) throw new Error(`the zip's SHA-256 is ${got}, pinned ${ZIP_SHA256} — not the release this build was tested with`);
      // Windows' own tar (bsdtar) reads zip; Git Bash's GNU tar on PATH does not — name it explicitly.
      const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
      const r = spawnSync(tar, ['-xf', zip, '-C', work, 'bin/x64/dxcompiler.dll', 'bin/x64/dxil.dll', ...LICENCES], { stdio: 'inherit' });
      if (r.status !== 0) throw new Error(`extracting with ${tar} failed (exit ${r.status})`);
      if (!isPinned(path.join(work, 'bin', 'x64'))) throw new Error('the extracted DLLs do not match their pinned SHA-256');
      fs.mkdirSync(DST, { recursive: true });
      for (const f of Object.keys(DLL_SHA256)) fs.copyFileSync(path.join(work, 'bin', 'x64', f), path.join(DST, f));
      for (const f of LICENCES) fs.copyFileSync(path.join(work, f), path.join(DST, f));
      console.log(`[dxc] DXC ${VERSION} → build/dxc/ (dxcompiler.dll, dxil.dll + ${LICENCES.length} licence texts), hashes checked`);
    } finally {
      try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* best effort */ }
    }
  })().catch((e) => fail('[dxc] fetch failed:', e));
}
