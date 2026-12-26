# ArtLux Interactive on Windows, macOS and Linux

The owner, 2026-12-25: "we must be able to use this app in windows mac and linux and it must use git ci to compil", and then: "we have already a strategy in this regard for artlux show and artlux calibrator". So: **the same strategy as Show and Calibrator** ([BRANCHES.md](../../docs/BRANCHES.md), [build.yml](../../.github/workflows/build.yml)), and no second one.

**Since 2026-12-26 the release is its own** (tag `interactive-v…`, `interactive.yml`): [own-release.md](own-release.md). The table below is how it began.

## The strategy of the suite, applied here

| | Show and Calibrator today | Interactive |
|---|---|---|
| Build | `.github/workflows/build.yml`, one matrix: Windows, macOS, Ubuntu | the third app in the same jobs |
| Package | `scripts/package-app.cjs <app> --ci` | `package-app.cjs interactive --ci` |
| Development branch | packaged on all three as a check; nothing uploaded, nothing published | the same for `feat/interactive` |
| Test builds | an rc tag (`v*-rc.N`): installers for the three systems, published as a pre-release | the same (the owner, 2026-12-25: "it's rc builds") |
| Release | a final `v*` tag, on the owner's word | the same, once the owner wants Interactive in a release |
| Installers | exe, dmg (Apple Silicon), AppImage | the same |
| Signature | none on Windows, ad-hoc on macOS, checked by `verify:macsign` | the same; first start as in [INSTALL.md](../../docs/INSTALL.md) |
| Pictures on the screens | Windows: the native engine. macOS and Linux: Chromium, "the browser engine" (the owner, 2026-11-26) | the same |

The native engine stays Windows only. It is not ported.

## What is missing for that

Interactive has so far only the native engine for its screens, projectors and lamps. For macOS and Linux it needs its **browser output**: the same room, drawn by Chromium.

- It stands behind the same door as the native engine (`packages/ix-engine`): the app says the same things to it, so nothing above knows which one is running.
- Windows of screens are Electron windows; warp, blend, several objects and masks are drawn in WebGL, with the mathematics and shaders Show already has in `src/renderer/projector/`.
- 2D, 3D, shader and three.js pictures come from the studio page, which is Chromium already: no shared texture is needed.
- MP4 films play through Chromium. HAP films through the existing addon `native/hap`.
- Lamps go out through the existing addon `native/output-engine` (Art-Net, sACN), built on all three systems.
- Live pictures through the existing addons: NDI on macOS, Syphon on macOS. What a system does not have is said in plain words on the node and in *Outputs*. A piece opens everywhere and loses nothing.
- It can be tested on Windows, because Chromium is the same there, and compared with the native engine picture by picture.

## Rules
- Windows never waits for the others.
- Hosted runners prove that it builds, starts and draws the right picture, never that it is fast. A real Mac and a real Linux PC with screens have to be tried by hand before a system is called supported.
- Show's and Calibrator's builds stay exactly as they are.
