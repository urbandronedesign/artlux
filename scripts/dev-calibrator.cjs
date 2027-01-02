#!/usr/bin/env node
// `npm run dev:calibrator` — ArtLux Calibrator with hot reload.
//
// Show and the Calibrator are one code base; ARTLUX_APP picks which one a build is (shared/appIdentity.ts).
// A script and not `ARTLUX_APP=calibrator electron-vite dev` in package.json: npm runs scripts in cmd.exe on
// Windows, which does not know that form, and a variable set by hand in a terminal stays set there, so the
// next `npm run dev` would silently start the Calibrator again.
//
// It uses the same profile as Show (%APPDATA%\ArtLux), as the installed Calibrator does (src/main/appPaths.ts), so
// the two cannot be open at once. For a profile of its own: `npm run dev:calibrator -- --user-data-dir=<folder>`.

const { spawn } = require('node:child_process');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
// Through its package.json: electron-vite's `exports` hide bin/, so resolving the CLI file itself throws.
const cli = path.join(path.dirname(require.resolve('electron-vite/package.json', { paths: [ROOT] })), 'bin', 'electron-vite.js');

const env = { ...process.env, ARTLUX_APP: 'calibrator' };
delete env.ELECTRON_RUN_AS_NODE; // inherited, it makes Electron boot as plain Node (docs/DEVELOPMENT.md)
const child = spawn(process.execPath, [cli, 'dev', '--', ...process.argv.slice(2)], { cwd: ROOT, stdio: 'inherit', env });
child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
