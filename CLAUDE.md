# CLAUDE.md

Entry point for Claude Code and human contributors: the rules most tasks need. Everything else is in the files named here.
**Read the page for your topic before you change code there**, rather than working it out from the code.

ArtLux is a GPU-accelerated LED pixel-mapping and projection-mapping desktop app: Electron, React 19, TypeScript, Vite, WebGPU,
react-three-fiber, Rust (napi-rs), and a native engine in Rust (wgpu, Windows only). Four apps live in this repo:
**Show** and **Calibrator** (one code base), **Interactive** (`src/interactive/`, `packages/ix-*`) and the **Launcher** (`launcher/`).

## Where to read

| You work on | Read first |
|---|---|
| Any topic: the full list of pages | [docs/INDEX.md](docs/INDEX.md) |
| How the system fits together, repo layout, native modules | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [the map](docs/CONTRIBUTOR-RULES.md#architecture-in-brief) |
| Setup, build, tests, release, traps of this environment | [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md), [docs/BRANCHES.md](docs/BRANCHES.md) |
| **The editor shell, docking, the 3D view, picking** | [the shell and 3D rules](docs/CONTRIBUTOR-RULES.md#shell-and-3d-rules), [docs/WORKSPACE.md](docs/WORKSPACE.md) |
| **A plugin, or the SDK** | [the plugin rules](docs/CONTRIBUTOR-RULES.md#plugin-architecture), [docs/PLUGINS.md](docs/PLUGINS.md), [docs/SDK.md](docs/SDK.md) |
| **UI** | [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) |
| **Documentation** | [the documentation rule](docs/CONTRIBUTOR-RULES.md#the-documentation-rule), [docs/DOC-STYLE.md](docs/DOC-STYLE.md) |
| Fixtures and lights | [docs/FIXTURE-LIBRARY.md](docs/FIXTURE-LIBRARY.md) |
| Something does not work | [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) |
| ArtLux Interactive | [its section below](#artlux-interactive) |
| What was done before | the newest session records in `plans/` |

## Commands

```bash
npm run dev             # Show, with hot reload of the renderer
npm run dev:calibrator  # the Calibrator, the same way; it shares Show's profile, so close Show first
npm run verify          # guards, doc guards, type check: run it before every commit
npm run build           # main + preload + renderer; needed after a new HTML entry, a dependency or a native change
npm run build:native    # Rust crates → native/*/*.node (gitignored)
npm run build:audio     # the JUCE sound engine; without it the audio UI shows and plays NOTHING, silently
npm run build:engine    # the native engine; never plain cargo, which leaves DLSS out
npm run package:dir     # an unpacked app, for a quick look; `npm run package` makes the installers
```

Show has no test suite. Run the `test:*` script for the part you changed, and try the change in the real app
(DEVELOPMENT.md, Testing).

## Rules

**Working**
- Renderer code reloads by itself. **Main and preload need a full restart** of the app.
- **Close the app before you build a native module**: a running app locks the file, and the old one stays in place.
- A missing native module switches its feature off with a `[module] unavailable` line, never a crash. When a native feature does
  nothing, check first that it was built and loaded.
- Close and reopen projector windows after a structural change; they do not reload cleanly.
- **A window that must appear cannot be checked in dev.** Show it on `ready-to-show`, `did-finish-load` and a timer, and check the
  packaged app without a CDP port.
- Work goes on `dev`; `main` is the stable line. Small, scoped commits. **Commit, push and tag only when asked.** A `vX.Y.Z` tag releases Show.
- **When you fix a bug that compiled, booted and threw nothing, add a check** to `scripts/verify-invariants.cjs`.

**Code**
- Match the code around you: dense, with comments that say **why**, not what.
- The renderer repaints each frame during playback: memoize child panels, or a native `<select>` loses its choice.
- **The frame loop is not in the UI.** Compositing, sampling, packing and sending live in `renderer/engine/frameEngine.ts`. Output
  depends on no mounted component. Never put a rAF in a component or send Art-Net from a subscriber.
- **App owns all state and every change of it.** Panels read `useEditor()` / `useEditorActions()`, not props.
- Switch contexts only with `goToContext()`.
- `services/fixtureKind.ts` alone decides whether a fixture is a light or pixels. Never ask `f.profileId ?`.
- All translation of asset paths is in main; the renderer sees absolute paths only. `shared/assetPaths.ts` is the one list of files
  that a project names.
- Import a plugin **only through its barrel** (`@artlux/plugin-x`, or `/main` and `/renderer`); inside a plugin, import relatively.
  Anything else duplicates its singletons.
- Saved project types stay in `shared/protocol.ts` and `renderer/types.ts`, never in a plugin.
- Buttons already answer to hover and press; add no `hover:bg-*` for that.

**Documentation**
- **A new feature ships its usage page in the same commits**, and a changed behaviour changes its page. Not for bug fixes.
- Never write by hand what the source knows: lists go into `<!-- generated:x -->` blocks, made by `npm run docs:gen`.
- A new page goes into `docs/manifest.json` and [docs/INDEX.md](docs/INDEX.md).
- **Before you commit a screenshot, check it for IP addresses and the PIN.** This repo is public, and nothing checks it for you.

## ArtLux Interactive

An app of its own for a touch table, pucks and the room around it, not a plugin of Show.

- **Start with** [status.md](plans/artlux-interactive/status.md) and the newest session record in `plans/`; how it is built:
  [build.md](plans/artlux-interactive/build.md).
- **Where:** `src/interactive/`, `packages/ix-*` (one package for each part, borders checked), `tests/interactive/`, and
  `docs/INTERACTIVE-*.md` for its users. Its version is `src/interactive/version.json`; only a tag `interactive-v…` publishes it.
- **Test:** `npm run ix`, alone (a speed test fails on a busy PC), or `npm run ix <package>`. Then `npm run verify` and
  `npm run verify:plugins`.
  **Never `node --test` without file paths:** it opens the app on the screen.
- **Run:** `npm run dev:interactive`, or `npm run build:interactive`.
- **After a change of nodes or skills:** `node packages/ix-code/scripts/node-table.ts`, `node packages/ix-mcp/bin/skills.ts`,
  `npm run docs:gen`. A new node comes with its help patch, pin sentences, skills and page in the same commit.
- **Neutral:** real subjects, places and people stay in the git-ignored `plans/artlux-interactive/scenarios/`.
- `show-lights.js` and `show-gdtf.js` are made from Show's code. Change Show's file, then make them again.
