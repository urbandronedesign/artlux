#!/usr/bin/env node
/*
 * Stage build/onnxruntime/ — ONNX Runtime with the DirectML execution provider, and the AI assist's model, for the
 * native engine's in-engine segmentation (VP-K K4-2, plans/vp-keyer.md; owner's decision 2026-12-05: "ONNX Runtime and
 * DirectML").
 *
 *   • onnxruntime.dll — Microsoft.ML.OnnxRuntime.DirectML (NuGet, MIT), the build WITH the DirectML EP;
 *   • DirectML.dll    — Microsoft.AI.DirectML (NuGet, "Microsoft DirectML" licence: distributable INSIDE an application
 *                       — §1(a); not on its own — §3(e)); its licence text is staged beside it and ships with it;
 *   • models/modnet.onnx — MODNet (Apache-2.0, github.com/ZHKKKe/MODNet), the ONNX export published as Xenova/modnet.
 *
 * The engine LOADS onnxruntime.dll at run time (`ort` load-dynamic): nothing is downloaded at build time by cargo, and an
 * engine without these files keys without the in-engine AI (the app's MediaPipe segmenter is the fallback).
 *
 * The ORT version is PINNED to the one the `ort` crate in engine/artlux-engine/Cargo.toml targets (2.0.0-rc.12 →
 * ONNX Runtime 1.24): bumping one means bumping the other. Every file is SHA-256-checked; a hash left empty is printed
 * on the first download so it can be pinned (trust on first use, then pinned in this file).
 *
 * Run:  npm run fetch:onnxruntime     (idempotent). Windows only.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const DST = path.join(ROOT, 'build', 'onnxruntime');
const ORT_VERSION = '1.24.4';
const DML_VERSION = '1.15.4';
const PACKAGES = [
  { id: 'Microsoft.ML.OnnxRuntime.DirectML', version: ORT_VERSION, sha256: '57e9f11b73437bef7a309496135d4c1f96b1a8e9ddba60013fa27bfc1d788681', take: [['runtimes/win-x64/native/onnxruntime.dll', 'onnxruntime.dll'], ['LICENSE', 'ONNXRUNTIME-LICENSE.txt']] },
  { id: 'Microsoft.AI.DirectML', version: DML_VERSION, sha256: '4e7cb7ddce8cf837a7a75dc029209b520ca0101470fcdf275c1f49736a3615b9', take: [['bin/x64-win/DirectML.dll', 'DirectML.dll'], ['LICENSE.txt', 'DIRECTML-LICENSE.txt']] },
];
const MODEL = { url: 'https://huggingface.co/Xenova/modnet/resolve/main/onnx/model.onnx', file: 'models/modnet.onnx', sha256: '07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9', minBytes: 20 * 1024 * 1024 };
// Both DLLs are Authenticode-signed by Microsoft (checked 2026-12-05: Valid — Microsoft Corporation / Microsoft Windows
// Publisher) before these hashes were pinned.
const FILES_SHA256 = { 'onnxruntime.dll': 'e7eedec6a6f26dc39dc948276a75ef6d2bee3fff944d874ceed0bbd3b97bff40', 'DirectML.dll': '9c9e6d822561c6c41b90e6994b3e8857cf1d66dbfb1e0c4c799c7c89b4e92da1' };

const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const pinnedOk = (f, h) => fs.existsSync(f) && (!h || sha256(f) === h);
const ready = () => Object.entries(FILES_SHA256).every(([f, h]) => pinnedOk(path.join(DST, f), h)) && pinnedOk(path.join(DST, MODEL.file), MODEL.sha256);

module.exports = { DST, ORT_VERSION, DML_VERSION, ready, FILES_SHA256 };

if (require.main === module) {
  const { download, fail } = require('./lib/download.cjs');
  (async () => {
    if (process.platform !== 'win32') { console.log('[onnxruntime] Windows only (the engine is) — skipped'); return; }
    if (ready()) { console.log(`[onnxruntime] build/onnxruntime: ONNX Runtime ${ORT_VERSION} + DirectML ${DML_VERSION} + MODNet already present — skipped`); return; }
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-ort-'));
    const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
    const check = (what, file, want) => {
      const got = sha256(file);
      if (!want) { console.log(`[onnxruntime] ${what}: SHA-256 ${got} (not pinned yet — pin it in scripts/fetch-onnxruntime.cjs)`); return; }
      if (got !== want) throw new Error(`${what}: SHA-256 ${got}, pinned ${want} — not the file this build was tested with`);
    };
    try {
      fs.mkdirSync(path.join(DST, 'models'), { recursive: true });
      for (const p of PACKAGES) {
        const pkg = path.join(work, `${p.id}.${p.version}.nupkg`);
        console.log(`[onnxruntime] downloading ${p.id} ${p.version} (NuGet) …`);
        await download(`https://www.nuget.org/api/v2/package/${p.id}/${p.version}`, pkg, { label: 'onnxruntime', minBytes: 1024 * 1024, timeoutMs: 600_000 });
        check(`${p.id} ${p.version}`, pkg, p.sha256);
        const r = spawnSync(tar, ['-xf', pkg, '-C', work, ...p.take.map((t) => t[0])], { stdio: 'inherit' });
        if (r.status !== 0) throw new Error(`extracting ${p.take.map((t) => t[0]).join(', ')} from ${p.id} failed (exit ${r.status})`);
        for (const [from, to] of p.take) fs.copyFileSync(path.join(work, from), path.join(DST, to));
      }
      for (const [f, h] of Object.entries(FILES_SHA256)) check(f, path.join(DST, f), h);
      console.log('[onnxruntime] downloading MODNet (Xenova/modnet, Apache-2.0) …');
      await download(MODEL.url, path.join(DST, MODEL.file), { label: 'onnxruntime', minBytes: MODEL.minBytes, timeoutMs: 600_000 });
      check('modnet.onnx', path.join(DST, MODEL.file), MODEL.sha256);
      fs.writeFileSync(path.join(DST, 'models', 'MODNET-LICENSE.txt'), 'MODNet — Apache License 2.0 — https://github.com/ZHKKKe/MODNet (ONNX export: https://huggingface.co/Xenova/modnet)\n');
      console.log(`[onnxruntime] build/onnxruntime ready: ONNX Runtime ${ORT_VERSION} (DirectML ${DML_VERSION}) + MODNet`);
    } catch (e) {
      fail('onnxruntime', e);
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  })();
}
