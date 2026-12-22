#!/usr/bin/env node
// `npm run dev:isolated` — the dev line's `npm run dev`, as ArtLux Dev (docs/BRANCHES.md).
//
// A plain `npm run dev` uses the same profile folder as the installed stable ArtLux (%APPDATA%\ArtLux):
// the same prefs, logs and — the one that bites — the same single-instance lock, so starting it while
// the stable app (or `npm run dev` in the main folder) is open just hands focus to that one. This runs
// the dev app on ArtLux Dev's own profile, the folder an installed ArtLux Dev uses, and builds it as the
// dev channel (ARTLUX_CHANNEL=dev: "ArtLux Dev" in titles, its own watchdog task name).
//
// Extra arguments pass through to the app: `npm run dev:isolated -- --broadcast`.
//
// Spawned through node + electron-vite's own CLI file, not `npx` in a shell: the folder name has a space
// ("ArtLux Dev"), and a shell would split it.

const { spawn } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');

// Electron's appData, per OS — where it puts every app's userData folder.
const appData = process.platform === 'win32' ? (process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'))
  : process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support')
  : (process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'));
const userData = path.join(appData, 'ArtLux Dev');

// Through its package.json: electron-vite's `exports` hide bin/, so resolving the CLI file itself throws.
const cli = path.join(path.dirname(require.resolve('electron-vite/package.json', { paths: [path.join(__dirname, '..')] })), 'bin', 'electron-vite.js');
const args = [cli, 'dev', '--', `--user-data-dir=${userData}`, ...process.argv.slice(2)];
console.log(`[dev:isolated] ArtLux Dev profile: ${userData}`);

const env = { ...process.env, ARTLUX_CHANNEL: 'dev' };
delete env.ELECTRON_RUN_AS_NODE; // inherited, it makes Electron boot as plain Node (docs/DEVELOPMENT.md)
const child = spawn(process.execPath, args, { cwd: path.join(__dirname, '..'), stdio: 'inherit', env });
child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
