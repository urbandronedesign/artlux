#!/usr/bin/env node
// npm run build:feeds: what ArtLux Interactive needs to show Spout senders in its previews (native/spout-preview). NDI uses the addon of Show, native/ndi/ndi.node, which is in the repository.
const { spawnSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const dir = path.join(__dirname, '../native/spout-preview'), target = process.env.CARGO_TARGET_DIR ?? path.join(dir, 'target');
const r = spawnSync('cargo', ['build', '--release', '--locked', '--manifest-path', path.join(dir, 'Cargo.toml')], { stdio: 'inherit' });
if (r.status !== 0) process.exit(r.status ?? 1);
const from = ['artlux_spout_preview.dll', 'libartlux_spout_preview.so', 'libartlux_spout_preview.dylib'].map(n => path.join(target, 'release', n)).find(fs.existsSync), to = path.join(dir, 'spout-preview.node');
// A running app holds the old one; a file in use can be renamed, not written over.
if (fs.existsSync(to)) try { fs.rmSync(to); } catch { fs.renameSync(to, `${to}.old-${Date.now()}`); }
fs.copyFileSync(from, to);
console.log(`[feeds] ${path.relative(process.cwd(), to)}`);
