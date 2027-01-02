#!/usr/bin/env node
/*
 * Plugin single-identity verifier.
 *
 * The plugin architecture's #1 invariant (docs/PLUGINS.md → "the barrel rule"): a plugin's runtime
 * singletons must have exactly ONE module identity per window bundle. The bug it guards against: if
 * host code deep-imports a plugin module through the package alias (`@artlux/plugin-x/foo`) while the
 * plugin's own files import it relatively (`./foo`), Vite/Rollup treat the two specifiers as separate
 * modules and DUPLICATE the singleton — writers touch one copy, readers see the empty other. We hit
 * this for real with `trackingStore` (3D view had blobs, projector got none).
 *
 * After every plugin change we grepped the built bundles by hand to confirm each singleton appears
 * once. This script automates that: each marker below is a string literal unique to one plugin
 * singleton module. In the code-split renderer output it must live in exactly ONE chunk file (a marker
 * in 2+ chunks == a duplicated module); the main process bundles to a single file, so there we assert
 * the marker occurs exactly once (catches accidental double-bundling).
 *
 * Run AFTER `npm run build` (it inspects out/, it does not build). Wired as `npm run verify:plugins`.
 *
 * WHICH APP WAS BUILT (suite plan Phase 3, shared/appIdentity.ts): set ARTLUX_APP to the value the build
 * used (`ARTLUX_APP=show npm run build && ARTLUX_APP=show npm run verify:plugins`); default the combined
 * app. Checks for plugins an app does not carry are skipped, and ArtLux Show additionally must contain
 * NO calibration authoring and NO OpenCV — the whole point of that build.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const RENDERER_DIR = path.join(ROOT, 'out', 'renderer', 'assets');
const MAIN_BUNDLE = path.join(ROOT, 'out', 'main', 'index.js');

// Each check: a string literal unique to one plugin singleton module, and where it should live.
//   where: 'renderer' → must appear in exactly one renderer chunk file (code-split output).
//   where: 'main'     → single bundle; must occur exactly `occurrences` times (default 1).
//   chunk: 'name'     → (renderer) and that one chunk must be the `name-*.js` one — for code that is
//                       split out ON PURPOSE, where landing in the shared chunk is the failure.
const APP = process.env.ARTLUX_APP ?? 'suite';
// What each app carries — mirrors FIRST_PARTY in src/main/host/plugins.ts and src/renderer/host/plugins.ts.
const CARRIES = {
  suite: null, // everything
  show: { renderer: null, main: ['ndi', 'spout', 'syphon', 'hap', 'show-control', 'audio', 'shader', 'bake', 'virtual-production', 'assistant'] },
  calibrator: { renderer: ['calibration', 'hap', 'mp4', 'shader', 'assistant'], main: ['calibration', 'hap', 'shader', 'assistant'] },
}[APP];
if (CARRIES === undefined) { console.error(`ARTLUX_APP must be suite, show or calibrator — got "${APP}"`); process.exit(2); }
const carried = (plugin, where) => !CARRIES || !CARRIES[where] || CARRIES[where].includes(plugin);

// ArtLux Show must not contain these AT ALL — not in any renderer chunk, not in main.
const SHOW_ABSENT = [
  { where: 'renderer', marker: 'Start from it',        note: 'ManualWizard (calibration authoring)' },
  { where: 'renderer', marker: 'artlux_calib_drift_mm', note: 'autoRecal (unattended recalibration)' },
  { where: 'main',     marker: 'native OpenCV addon',  note: 'calibManager (the OpenCV addon loader)' },
];

const CHECKS = [
  // The calibration plugin's AUTHORING half is loaded on demand (suite plan Phase 1): a plain launch and
  // every projector window must not evaluate it. One static import of an authoring module from host or
  // playback code merges it back into the shared plugins chunk — the app still works, it just pays for
  // the wizards everywhere again, which is exactly what nothing else would notice.
  { plugin: 'calibration', where: 'renderer', chunk: 'authoring', marker: 'artlux_calib_drift_mm', note: 'autoRecal (unattended recalibration) stays in the on-demand authoring chunk' },
  { plugin: 'calibration', where: 'renderer', chunk: 'authoring', marker: 'Start from it',         note: 'ManualWizard stays in the on-demand authoring chunk' },
  // …and the PLAYBACK barrel's singletons (suite plan Phase 2) stay in the shared chunk every window
  // loads: the calibration-file store must be ONE module that the import panel writes and the projector
  // push reads — and it must not have drifted into the on-demand chunk, where a plain launch never
  // loads it and a calibrated rig plays undeformed.
  { plugin: 'calibration', where: 'renderer', chunk: 'plugins', marker: 'world map — needs the venue to replay', note: 'bakedStore (playback) is one module, in the shared chunk' },
  { plugin: 'lidar-tracking', where: 'renderer', marker: 'tracking] subscriber', note: 'trackingStore subscriber log' },
  // The shared code behind it (packages/tracking) holds no state, but a second copy would mean that somebody reached it by another path.
  { plugin: 'lidar-tracking', where: 'renderer', marker: 'nextPersonId', note: 'the person tracker of packages/tracking is one module' },
  // The zone occupancy store is a SINGLETON with latched state: the plugin's per-frame evaluate()
  // writes it and the FSM's trigger reads it. Duplicate the module and the writer fills one copy
  // while the show machine questions an empty other — zones would simply never fire, silently.
  { plugin: 'lidar-tracking', where: 'renderer', marker: 'zones] subscriber',    note: 'trigger-zone occupancy store' },
  { plugin: 'calibration',    where: 'renderer', marker: 'calib:camera-open',    note: 'calibNative camera channel', authoringOnly: true },
  { plugin: 'ndi',            where: 'renderer', marker: 'ndi:configure',        note: 'ndiReceiver plugin-IPC channel' },
  { plugin: 'ndi',            where: 'main',     marker: 'NDI_RUNTIME_DIR_V6',   note: 'ndiManager native runtime dir' },
  { plugin: 'calibration',    where: 'main',     marker: 'calib:detect-board',   note: 'calibManager IPC handle' },
  // The bake writer is the ONLY thing that may touch a disk during a render, and it holds the open file
  // descriptors in module state. Two copies and the renderer would write chunks into one instance while
  // the other held the descriptor -- a zero-byte MP4, with every write reporting success.
  { plugin: 'bake',           where: 'main',     marker: 'bake:pick-output',     note: 'bake writer IPC handle' },
  { plugin: 'bake',           where: 'renderer', marker: 'bake:chunk',           note: 'bake client plugin-IPC channel' },
  // vpStore holds the live poses the 3D overlay and the panels both read: two copies and one would stay empty.
  { plugin: 'virtual-production', where: 'renderer', marker: 'vp:configure', note: 'vpStore (VP document → engine, live poses)' },
  { plugin: 'virtual-production', where: 'main',     marker: 'vp:configure', note: 'the VP relay to the engine' },
  { plugin: 'spout',          where: 'renderer', marker: 'spout:configure',      note: 'spoutReceiver plugin-IPC channel' },
  { plugin: 'spout',          where: 'main',     marker: 'spout] native receiver loaded', note: 'spoutManager native-load log' },
  { plugin: 'syphon',         where: 'renderer', marker: 'syphon:configure',     note: 'syphonReceiver plugin-IPC channel' },
  { plugin: 'syphon',         where: 'main',     marker: 'syphon] native receiver loaded', note: 'syphonManager native-load log' },
  { plugin: 'hap',            where: 'renderer', marker: 'hap:decode',           note: 'hapDecode plugin-IPC channel' },
  { plugin: 'hap',            where: 'main',     marker: 'hap] native decoder loaded', note: 'hapManager native-load log' },
  // NOT the codec id 'mp4-webcodecs': the host's nativeLink.ts names that id too (E6j pre-roll), so in a build that puts
  // nativeLink in another chunk (the Calibrator, found by the 2026-12-04 stable rehearsal) the id read as a split module.
  // A string only mp4Codec.ts holds tells the module's own identity.
  { plugin: 'mp4',            where: 'renderer', marker: 'an MP4 with no decoded frame yet', note: 'mp4Codec module (renderer-only)' },
  { plugin: 'mediapipe',      where: 'renderer', marker: 'mediapipe] subscriber', note: 'poseStore subscriber log (renderer-only)' },
  { plugin: 'augmenta',       where: 'renderer', marker: 'augmenta] subscriber', note: 'augmentaStore subscriber log (renderer-only)' },
  { plugin: 'assistant',      where: 'main',     marker: 'Copy key`', note: 'the keeper of the door (main)' },
  { plugin: 'show-control',   where: 'renderer', marker: 'showctl:command',      note: 'command intake channel (plugin.renderer)' },
  { plugin: 'show-control',   where: 'main',     marker: '[show-control] tablet server at', note: 'server listen log (main)' },
  // The farm dispatcher holds the machine list, the consent state and every in-flight job in ONE Farm
  // instance. Two copies and the Preferences section would accept a machine the dispatcher never hears of.
  { plugin: 'ai-farm',        where: 'main',     marker: '[ai-farm] dispatcher armed', note: 'farm dispatcher activation (main, suite only)' },
];

// Contribution-coverage: distinctive strings proving a plugin still REGISTERS a given contribution into
// a host registry. Unlike CHECKS (which assert single module identity == 1), these assert PRESENCE
// (>= 1 across the renderer bundle) — they catch a plugin silently dropping a UI contribution (a
// settings section / panel that stops being registered but still builds). Use value strings (not object
// keys) that survive minification. Add one line per contribution worth guarding.
const CONTRIBUTIONS = [
  { plugin: 'lidar-tracking', marker: 'osc-monitor',    note: 'OSC Monitor — modal PanelContribution id (panelRegistry)' },
  { plugin: 'lidar-tracking', marker: 'OSC Monitor',    note: 'OSC Monitor — panel body shipped' },
  { plugin: 'lidar-tracking', marker: 'zone-editor',    note: 'Trigger Zones — dock PanelContribution id (panelRegistry)' },
  { plugin: 'lidar-tracking', marker: 'lidar.zone',     note: 'zone trigger — SmTriggerContribution source (smTriggerRegistry)' },
  { plugin: 'mp4',            marker: 'GPU MP4 decode',  note: 'Video — SettingsSection (settingsSectionRegistry)' },
  { plugin: 'mediapipe',      marker: 'pose-monitor',    note: 'Pose Monitor — modal PanelContribution id (panelRegistry)' },
  { plugin: 'mediapipe',      marker: 'pose-calibrate',  note: 'Pose Calibration (camera area + floor) — modal PanelContribution id (panelRegistry)' },
  { plugin: 'mediapipe',      marker: 'Pose Tracking (MediaPipe)', note: 'Pose Tracking — SettingsSection (settingsSectionRegistry)' },
  { plugin: 'augmenta',       marker: 'augmenta-monitor',   note: 'Augmenta Monitor — modal PanelContribution id (panelRegistry)' },
  { plugin: 'augmenta',       marker: 'Augmenta Tracking',  note: 'Augmenta Tracking — SettingsSection (settingsSectionRegistry)' },
  { plugin: 'show-control',   marker: 'Show Control',       note: 'Show Control — SettingsSection + operator panel (renderer)' },
  { plugin: 'bake',           marker: 'bake',               note: 'Bake — dock PanelContribution id (panelRegistry)' },
];

function fail(msg) { console.error(`\x1b[31m✗\x1b[0m ${msg}`); }
function ok(msg) { console.log(`\x1b[32m✓\x1b[0m ${msg}`); }

function loadRendererChunks() {
  if (!fs.existsSync(RENDERER_DIR)) return null;
  return fs.readdirSync(RENDERER_DIR)
    .filter((f) => f.endsWith('.js'))
    .map((f) => ({ file: `out/renderer/assets/${f}`, text: fs.readFileSync(path.join(RENDERER_DIR, f), 'utf8') }));
}

function occurrences(text, marker) {
  let n = 0, i = 0;
  for (;;) {
    const at = text.indexOf(marker, i);
    if (at === -1) return n;
    n++; i = at + marker.length;
  }
}

function main() {
  const chunks = loadRendererChunks();
  const mainText = fs.existsSync(MAIN_BUNDLE) ? fs.readFileSync(MAIN_BUNDLE, 'utf8') : null;
  if (!chunks || !mainText) {
    console.error('Build output missing (out/renderer/assets or out/main/index.js). Run `npm run build` first.');
    process.exit(2);
  }

  let failures = 0;
  console.log(`app: ${APP}`);
  if (APP === 'show') {
    // Authoring is DROPPED from a Show build, not merely skipped: no chunk, no marker anywhere.
    const au = chunks.filter((k) => /\/authoring-[^/]*\.js$/.test(k.file));
    if (au.length) { failures++; fail(`[show] an authoring chunk was built: ${au.map((k) => path.basename(k.file)).join(', ')} — something reaches the authoring half past the Show gate`); }
    else ok('[show] no authoring chunk');
    for (const a of SHOW_ABSENT) {
      const n = a.where === 'main' ? occurrences(mainText, a.marker) : chunks.filter((k) => k.text.includes(a.marker)).length;
      if (n) { failures++; fail(`[show] "${a.marker}" is in the ${a.where} bundle — ${a.note} must not ship in ArtLux Show`); }
      else ok(`[show] "${a.marker}" absent — ${a.note}`);
    }
  }
  for (const c of CHECKS) {
    if (!carried(c.plugin, c.where)) continue;
    // Show carries the calibration PLAYBACK half only: its authoring-chunk checks do not apply.
    if (APP === 'show' && (c.chunk === 'authoring' || c.authoringOnly)) continue;
    if (c.where === 'renderer') {
      const hits = chunks.filter((k) => k.text.includes(c.marker));
      if (hits.length === 1 && c.chunk && !path.basename(hits[0].file).startsWith(`${c.chunk}-`)) {
        failures++; fail(`[${c.plugin}] "${c.marker}" — in ${path.basename(hits[0].file)}, not the ${c.chunk}-*.js chunk — something imports it statically again — ${c.note}`);
      } else if (hits.length === 1) {
        ok(`[${c.plugin}] "${c.marker}" — 1 chunk (${path.basename(hits[0].file)}) — ${c.note}`);
      } else if (hits.length === 0) {
        failures++; fail(`[${c.plugin}] "${c.marker}" — NOT FOUND in any renderer chunk (stale build, or the marker string changed) — ${c.note}`);
      } else {
        failures++; fail(`[${c.plugin}] "${c.marker}" — DUPLICATED across ${hits.length} chunks: ${hits.map((h) => path.basename(h.file)).join(', ')} — module split (barrel rule) — ${c.note}`);
      }
    } else {
      const n = occurrences(mainText, c.marker);
      const want = c.occurrences ?? 1;
      if (n === want) ok(`[${c.plugin}] "${c.marker}" — ${n}× in main — ${c.note}`);
      else if (n === 0) { failures++; fail(`[${c.plugin}] "${c.marker}" — NOT FOUND in out/main/index.js (stale build, or the marker changed) — ${c.note}`); }
      else { failures++; fail(`[${c.plugin}] "${c.marker}" — ${n}× in main (want ${want}) — possible double-bundling — ${c.note}`); }
    }
  }

  // Contribution-coverage: each marker must appear at least once across the renderer chunks.
  for (const c of CONTRIBUTIONS) {
    if (!carried(c.plugin, 'renderer')) continue;
    const hits = chunks.filter((k) => k.text.includes(c.marker)).length;
    if (hits >= 1) ok(`[${c.plugin}] contribution "${c.marker}" — present (${hits} chunk${hits > 1 ? 's' : ''}) — ${c.note}`);
    else { failures++; fail(`[${c.plugin}] contribution "${c.marker}" — MISSING from the renderer bundle (contribution dropped, or the marker changed) — ${c.note}`); }
  }

  console.log('');
  if (failures) { console.error(`\x1b[31mplugin verification: ${failures} failure(s)\x1b[0m`); process.exit(1); }
  console.log(`\x1b[32mplugin verification OK (${CHECKS.length} identity + ${CONTRIBUTIONS.length} contribution markers)\x1b[0m`);
}

main();
