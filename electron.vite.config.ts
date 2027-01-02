import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// In-tree workspace packages are statically imported by the host and BUNDLED into each target. The main and
// preload builds leave external exactly what package.json lists under `dependencies` (electron-vite's default),
// so that list is what the package ships in node_modules: everything bundled belongs in `devDependencies`.
// The `@artlux/sdk`
// subpaths are aliased to source so there is no separate build step. Order matters: the more
// specific subpath aliases must precede the bare one.
const sdkAliases = [
  { find: '@artlux/sdk/main', replacement: resolve(__dirname, 'packages/sdk/src/main.ts') },
  { find: '@artlux/sdk/renderer', replacement: resolve(__dirname, 'packages/sdk/src/renderer.ts') },
  { find: '@artlux/sdk', replacement: resolve(__dirname, 'packages/sdk/src/index.ts') },
  // Pure tracking code that ArtLux Interactive uses too; Show's thin files in plugins/lidar-tracking hold its state.
  { find: '@artlux/tracking', replacement: resolve(__dirname, 'packages/tracking/src/index.ts') },
  // Projectors, lenses and light: pure, and the library of the makers' sheets. No state in it.
  { find: '@artlux/projection', replacement: resolve(__dirname, 'packages/projection/src/index.ts') },
  // First-party plugins are bundled in-process. Deep subpath imports (…/trackingStore) resolve under
  // the package's src/ so each window only bundles the modules it uses.
  { find: '@artlux/plugin-lidar-tracking', replacement: resolve(__dirname, 'plugins/lidar-tracking/src') },
  // NDI spans both processes → explicit main/renderer subpath entries (like @artlux/sdk).
  { find: '@artlux/plugin-ndi/main', replacement: resolve(__dirname, 'plugins/ndi/src/main.ts') },
  { find: '@artlux/plugin-ndi/renderer', replacement: resolve(__dirname, 'plugins/ndi/src/renderer.ts') },
  { find: '@artlux/plugin-ndi/ui', replacement: resolve(__dirname, 'plugins/ndi/src/ui.ts') }, // E5/W5 UI half
  { find: '@artlux/plugin-calibration/main', replacement: resolve(__dirname, 'plugins/calibration/src/main.ts') },
  { find: '@artlux/plugin-calibration/playback', replacement: resolve(__dirname, 'plugins/calibration/src/playback.ts') },
  { find: '@artlux/plugin-calibration/authoring', replacement: resolve(__dirname, 'plugins/calibration/src/authoring.ts') },
  { find: '@artlux/plugin-spout/main', replacement: resolve(__dirname, 'plugins/spout/src/main.ts') },
  { find: '@artlux/plugin-spout/renderer', replacement: resolve(__dirname, 'plugins/spout/src/renderer.ts') },
  { find: '@artlux/plugin-spout/ui', replacement: resolve(__dirname, 'plugins/spout/src/ui.ts') }, // E5/W5 UI half
  // Syphon is Spout's macOS sibling — same cross-process shape, so the same explicit subpaths.
  { find: '@artlux/plugin-syphon/main', replacement: resolve(__dirname, 'plugins/syphon/src/main.ts') },
  { find: '@artlux/plugin-syphon/renderer', replacement: resolve(__dirname, 'plugins/syphon/src/renderer.ts') },
  { find: '@artlux/plugin-syphon/ui', replacement: resolve(__dirname, 'plugins/syphon/src/ui.ts') }, // E5/W5 UI half
  { find: '@artlux/plugin-hap/main', replacement: resolve(__dirname, 'plugins/hap/src/main.ts') },
  { find: '@artlux/plugin-hap/renderer', replacement: resolve(__dirname, 'plugins/hap/src/renderer.ts') },
  { find: '@artlux/plugin-mp4', replacement: resolve(__dirname, 'plugins/mp4/src') }, // renderer-only, single barrel
  { find: '@artlux/plugin-mediapipe', replacement: resolve(__dirname, 'plugins/mediapipe/src') }, // renderer-only, single barrel
  { find: '@artlux/plugin-augmenta', replacement: resolve(__dirname, 'plugins/augmenta/src') }, // renderer-only, single barrel
  { find: '@artlux/plugin-text', replacement: resolve(__dirname, 'plugins/text/src') }, // renderer-only, single barrel
  // Shader spans both processes (the effect library is files, and only main has a filesystem).
  { find: '@artlux/plugin-shader/main', replacement: resolve(__dirname, 'plugins/shader/src/main.ts') },
  { find: '@artlux/plugin-shader/renderer', replacement: resolve(__dirname, 'plugins/shader/src/renderer.ts') },
  { find: '@artlux/plugin-shader/ui', replacement: resolve(__dirname, 'plugins/shader/src/ui.ts') }, // E5/W5 UI half
  { find: '@artlux/plugin-audio/ui', replacement: resolve(__dirname, 'plugins/audio/src/ui.ts') }, // E5/W5k UI half
  { find: '@artlux/plugin-show-control/ui', replacement: resolve(__dirname, 'plugins/show-control/src/ui.ts') }, // E5/W5k UI half
  // Bake spans both processes (the render + muxer in the renderer, the file writer in main).
  { find: '@artlux/plugin-bake/main', replacement: resolve(__dirname, 'plugins/bake/src/main.ts') },
  { find: '@artlux/plugin-bake/renderer', replacement: resolve(__dirname, 'plugins/bake/src/renderer.ts') },
  // AI farm (VP6-2) spans both processes (the dispatcher in main, a Preferences section in the renderer).
  { find: '@artlux/plugin-ai-farm/main', replacement: resolve(__dirname, 'plugins/ai-farm/src/main.ts') },
  { find: '@artlux/plugin-ai-farm/renderer', replacement: resolve(__dirname, 'plugins/ai-farm/src/renderer.ts') },
  { find: '@artlux/plugin-ai-farm/ui', replacement: resolve(__dirname, 'plugins/ai-farm/src/ui.ts') },
  // The assistant spans both processes (the door in main, the tools in the editor window). The door is shared with ArtLux Interactive.
  { find: '@artlux/assistant-door', replacement: resolve(__dirname, 'packages/assistant-door/src/index.ts') },
  { find: '@artlux/plugin-assistant/main', replacement: resolve(__dirname, 'plugins/assistant/src/main.ts') },
  { find: '@artlux/plugin-assistant/renderer', replacement: resolve(__dirname, 'plugins/assistant/src/renderer.ts') },
  { find: '@artlux/plugin-assistant/ui', replacement: resolve(__dirname, 'plugins/assistant/src/ui.ts') },
  // Show-control spans both processes (HTTP/SSE server in main + UI in renderer) → explicit subpaths.
  { find: '@artlux/plugin-show-control/main', replacement: resolve(__dirname, 'plugins/show-control/src/main.ts') },
  { find: '@artlux/plugin-show-control/renderer', replacement: resolve(__dirname, 'plugins/show-control/src/renderer.ts') },
  // Audio spans both processes (native JUCE engine in main + settings/driver in renderer) → explicit subpaths.
  { find: '@artlux/plugin-audio/main', replacement: resolve(__dirname, 'plugins/audio/src/main.ts') },
  { find: '@artlux/plugin-audio/renderer', replacement: resolve(__dirname, 'plugins/audio/src/renderer.ts') },
  // Virtual production spans both processes (the engine's VP door in main + the context and 3D overlay in renderer).
  { find: '@artlux/plugin-virtual-production/main', replacement: resolve(__dirname, 'plugins/virtual-production/src/main.ts') },
  { find: '@artlux/plugin-virtual-production/renderer', replacement: resolve(__dirname, 'plugins/virtual-production/src/renderer.ts') },
];

// WHICH APP THIS BUILD IS (shared/appIdentity.ts): `ARTLUX_APP=show|calibrator npm run build`, default
// the combined app. Written into every bundle as a literal so a condition on it folds and the other
// app's code is dropped, not merely skipped. An unknown value fails the build rather than shipping a
// third kind of app nobody designed.
const ARTLUX_APP = process.env.ARTLUX_APP ?? 'suite';
if (!['suite', 'show', 'calibrator'].includes(ARTLUX_APP)) {
  throw new Error(`ARTLUX_APP must be suite, show or calibrator — got "${ARTLUX_APP}"`);
}
// WHICH LINE (shared/appIdentity.ts ARTLUX_CHANNEL): `ARTLUX_CHANNEL=dev` from package-app.cjs
// --channel=dev. Same rule: an unknown value fails the build.
const ARTLUX_CHANNEL = process.env.ARTLUX_CHANNEL ?? 'stable';
if (!['stable', 'dev'].includes(ARTLUX_CHANNEL)) {
  throw new Error(`ARTLUX_CHANNEL must be stable or dev — got "${ARTLUX_CHANNEL}"`);
}
// DOES THIS PACKAGE CARRY NVIDIA DLSS (shared/credits.ts LICENSE_DLSS): `ARTLUX_DLSS=1` from package-app.cjs when it
// adds the DLSS runtime (ArtLux Dev, an rc build) — the splash + About credit it exactly then, as its licence asks.
const ARTLUX_DLSS = process.env.ARTLUX_DLSS === '1';
const define = { __ARTLUX_APP__: JSON.stringify(ARTLUX_APP), __ARTLUX_CHANNEL__: JSON.stringify(ARTLUX_CHANNEL), __ARTLUX_DLSS__: JSON.stringify(ARTLUX_DLSS) };

// MINIFIED, BUT WITH THE NAMES LEFT ALONE. Crash logs (ErrorBoundary, faultReporter, the machine log) carry the stack
// and React's component stack, and no source map is shipped or kept, so mangled names could not be read back.
// Do NOT trade this for mangling + `keepNames`: keepNames injects a `__name` helper, and code that builds a worker
// from `fn.toString()` (three's DRACOLoader, mediabunny) then throws "__name is not defined" inside the worker.
// Off under `npm run dev`, so that main-process stacks there keep their lines.
const minify = process.env.NODE_ENV_ELECTRON_VITE === 'development' ? false : ('esbuild' as const);
const esbuild = { minifyIdentifiers: false, minifySyntax: true, minifyWhitespace: true };

export default defineConfig({
  main: {
    define,
    esbuild,
    build: {
      outDir: 'out/main',
      minify,
      // `showHost` is the Show Host utilityProcess (E5/W3): forked by main/showHost.ts from
      // out/main/showHost.js, so it has to be its own entry in the MAIN build (Node target).
      rollupOptions: { input: { index: resolve(__dirname, 'src/main/index.ts'), showHost: resolve(__dirname, 'src/showhost/index.ts') } },
    },
    resolve: {
      alias: [...sdkAliases],
    },
  },
  preload: {
    define,
    esbuild,
    build: {
      outDir: 'out/preload',
      minify,
      rollupOptions: { input: { index: resolve(__dirname, 'src/preload/index.ts') } },
    },
    resolve: {
      alias: [...sdkAliases],
    },
  },
  renderer: {
    define,
    esbuild,
    root: 'src/renderer',
    build: {
      outDir: 'out/renderer',
      minify,
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          projector: resolve(__dirname, 'src/renderer/projector.html'),
          docs: resolve(__dirname, 'src/renderer/docs.html'),
          splash: resolve(__dirname, 'src/renderer/splash.html'),
          // A detachable panel in its own window (E5/W5, renderer/panel.tsx) — a client that produces nothing.
          panel: resolve(__dirname, 'src/renderer/panel.html'),
        },
      },
    },
    plugins: [react()],
    resolve: {
      alias: [
        { find: '@', replacement: resolve(__dirname, 'src/renderer') },
        ...sdkAliases,
      ],
    },
    server: { port: 3000 },
  },
});
