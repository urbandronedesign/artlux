#!/usr/bin/env node
/*
 * Stage build/ngx-sdk/ — NVIDIA's DLSS for the native render engine, FROM NVIDIA'S PUBLIC DLSS SDK RELEASE
 * (github.com/NVIDIA/DLSS, tag v310.9.16), pinned and hash-checked. A folder shaped like an NGX SDK root, so
 * scripts/build-engine.cjs takes it as NGX_SDK_DIR:
 *   lib/Windows_x86_64/nvsdk_ngx_d.lib        the NGX static library the engine links (engine/artlux-engine/build.rs)
 *   lib/Windows_x86_64/rel/nvngx_dlss.dll     DLSS Super Resolution / DLAA      } shipped beside the engine
 *   lib/Windows_x86_64/rel/nvngx_dlssd.dll    DLSS Ray Reconstruction           }
 *   license.txt                               the NVIDIA RTX SDKs licence — shipped with the DLLs (its §2c)
 *
 * Why (owner 2026-12-21): the rc builds carry DLSS. Until then only a local ArtLux Dev had it, built from a Streamline
 * checkout on the owner's machine; CI had no NGX SDK, so every published build was SMAA-only. These are the same
 * bytes the local builds ship (checked 2026-12-21: both DLLs and the .lib byte-identical to Streamline 2.14.16's,
 * both DLLs Authenticode-signed by NVIDIA Corporation, FileVersion 310.9.16.0).
 *
 * The licence's conditions for an ArtLux build (owner's decision 2026-12-21, docs/BRANCHES.md "DLSS in rc builds"):
 * redistribution inside an application is granted (§1c); the licence text ships with it; the build credits NVIDIA DLSS
 * (shared/credits.ts LICENSE_DLSS, splash + About); NVIDIA must be notified before a COMMERCIAL release (supplement §4)
 * — ArtLux's own licence forbids commercial use, so none is made. Final (non-rc) releases still ship without it.
 *
 * Bumping the SDK: new tag + all four hashes here, and the engine's DLSS tests rerun on an RTX machine.
 *
 * Run:  npm run fetch:dlss     (idempotent — skips when build/ngx-sdk already holds the pinned files). Windows only.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const VERSION = 'v310.9.16';
const BASE = `https://raw.githubusercontent.com/NVIDIA/DLSS/${VERSION}`;
const DST = path.join(ROOT, 'build', 'ngx-sdk');
// [source path in the SDK repo, path under build/ngx-sdk, SHA-256, minimum bytes]
const FILES = [
  ['lib/Windows_x86_64/x64/nvsdk_ngx_d.lib', 'lib/Windows_x86_64/nvsdk_ngx_d.lib', 'bc43df9ec032004fde681d3e3afd01cde239e03a0125b822e88674c84287f99c', 1 << 20],
  ['lib/Windows_x86_64/rel/nvngx_dlss.dll', 'lib/Windows_x86_64/rel/nvngx_dlss.dll', 'd00b5b0ab29c3ca101b70c3a5ecb3a01b7ef33766a3383a28a18623083e6123e', 10 << 20],
  ['lib/Windows_x86_64/rel/nvngx_dlssd.dll', 'lib/Windows_x86_64/rel/nvngx_dlssd.dll', 'b49435ae346f227feafe7bbe937d88277ea0ee7323975ec06488f377fdb46cee', 10 << 20],
  ['LICENSE.txt', 'license.txt', 'd4216e39ebef5f9b50a6712ebb37beeb5379862a67733a9999c651f21592aaf0', 10_000],
];

const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
/** True when `dir` holds every file exactly as pinned. */
const isPinned = (dir) => FILES.every(([, to, h]) => fs.existsSync(path.join(dir, to)) && sha256(path.join(dir, to)) === h);

module.exports = { DST, FILES, isPinned, VERSION };

if (require.main === module) {
  const { download, fail } = require('./lib/download.cjs');
  (async () => {
    if (process.platform !== 'win32') { console.log('[dlss] Windows only (the engine ships on Windows) — skipped'); return; }
    if (isPinned(DST)) { console.log(`[dlss] build/ngx-sdk: DLSS SDK ${VERSION} already present — skipped`); return; }
    for (const [from, to, h, minBytes] of FILES) {
      const dst = path.join(DST, to);
      if (fs.existsSync(dst) && sha256(dst) === h) continue;
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      const tmp = `${dst}.part`;
      console.log(`[dlss] downloading ${from} (NVIDIA DLSS SDK ${VERSION}) …`);
      await download(`${BASE}/${from}`, tmp, { label: 'dlss', minBytes, timeoutMs: 300_000 });
      const got = sha256(tmp);
      if (got !== h) { fs.rmSync(tmp, { force: true }); throw new Error(`${from}: SHA-256 ${got}, pinned ${h} — not the release this build was tested with`); }
      fs.renameSync(tmp, dst);
    }
    console.log(`[dlss] DLSS SDK ${VERSION} → build/ngx-sdk/ (nvsdk_ngx_d.lib, nvngx_dlss.dll, nvngx_dlssd.dll, license.txt), hashes checked`);
  })().catch((e) => fail('[dlss] fetch failed:', e));
}
