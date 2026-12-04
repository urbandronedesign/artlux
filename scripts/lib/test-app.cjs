// How a test launches ArtLux from the `--packaged <exe>` it was given — ONE rule for every test-*.cjs.
//
// A packaged ArtLux.exe carries its app inside (resources/app.asar) and is launched as is. The repo's own
// node_modules/electron/dist/electron.exe carries NO app: launched with only the test's flags it opens Electron's
// default welcome window, the test waits for a CDP endpoint that never comes ("no CDP endpoint"), and the welcome
// window stays on the owner's screen (2026-12-04 — 44 tests did this; only test-engine-splats knew the rule). Given
// electron.exe, the repo root is passed first: Electron loads the app from it (package.json "main" → out/main), and
// the engine is the repo's build (engine/target/release — engineHost's dev path), so a fresh `build-engine` is tested.
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

/** True when `exe` is a bare Electron binary (the repo's), not a packaged ArtLux. */
const isElectron = (exe) => /(^|[\\/])electron(\.exe)?$/i.test(exe);

/** The arguments that go BEFORE a test's own flags: the app to load when `exe` is a bare Electron, else none. */
const appArgs = (exe) => (isElectron(exe) ? [ROOT] : []);

/** The native engine `exe` runs: a packaged app's own, or the repo's build under a bare Electron. */
const enginePath = (exe) => isElectron(exe)
  ? path.join(ROOT, 'engine', 'target', 'release', process.platform === 'win32' ? 'artlux-engine.exe' : 'artlux-engine')
  : path.join(path.dirname(exe), 'resources', 'engine', process.platform === 'win32' ? 'artlux-engine.exe' : 'artlux-engine');

module.exports = { isElectron, appArgs, enginePath, ROOT };
