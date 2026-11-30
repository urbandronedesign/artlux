# Two lines: stable and dev

ArtLux is developed on two lines at once. This page says what each one is, how to work on both from one
PC without them stepping on each other, and where each one's builds come from.

| | **Stable** | **Dev** |
|---|---|---|
| Branch | `main` | `feat/e0-engine` |
| What it is | The released app: browser render engine | The native Rust render engine (`engine/`), plus everything on `main` once merged in |
| Platforms | Windows, macOS, Linux | Windows runs the native engine. macOS and Linux build and run, but on the browser engine, the same as stable (decided 2026-11-26) |
| Installed as | **ArtLux** (+ ArtLux Calibrator) | **ArtLux Dev**, a separate app beside it |
| Builds come from | a `v*` tag → a GitHub release | every push to the branch → the rolling `dev-latest` pre-release |
| Version | `0.38.0`, `0.38.1`… | `<next minor>-dev.<build>`, e.g. `0.39.0-dev.412`, always above stable |
| Use it for | shows | trying the engine. Not for shows |

---

## Working on both from one PC — one folder per line

Each line gets its **own folder**, a git *worktree*. Both folders share one repository, so commits and
branches are the same everywhere, but each folder has its own checkout, `node_modules`, compiled addons
and `engine/target`:

```
C:\Users\Prêt\Desktop\artlux       main            (stable)
C:\Users\Prêt\Desktop\artlux-dev   feat/e0-engine  (dev)
```

**Why not switch branches in one folder.** The compiled parts are not in git, and switching branches does
not rebuild them. After a switch, `output-engine.node`, `hap.node` and `audio_engine.node` still belong to
the branch you left, silently: dev changes all three. The 3 GB `engine/target` also stayed behind on `main`
as an untracked folder. Two folders make that impossible.

### Setting up the dev folder (once)

```bash
git fetch origin
git worktree add ../artlux-dev feat/e0-engine     # from the main folder
cd ../artlux-dev
npm install
npm run build:native
npm run build:audio
npm run build:engine          # the native engine; NDI on when NDI_SDK_DIR is set
```

Also copy `.claude/settings.local.json` from the main folder into the new one. It is ignored by git, so a
worktree starts without it, and without its deny rules.

### What to rebuild, and where

Build a native piece **in the folder of the line you changed it on**. The other folder is never touched.

| You changed | Rebuild |
|---|---|
| `native/output-engine`, `native/hap`, `native/spout-receiver` | `npm run build:native` |
| `native/audio-engine` | `npm run build:audio` (close the app first: a running app locks the `.node`) |
| `engine/` (dev only) | `npm run build:engine` |
| `native/ndi` | `npm run build:ndi`, then commit `native/ndi/ndi.node` ([NDI.md](NDI.md)) |
| `package.json` dependencies | `npm install` |

After `git pull` in a folder, rebuild whatever the pull changed, using the same table.

### Running both at once

`npm run dev` works in both folders, but the two apps share a **profile folder** by default (prefs, logs,
the single-instance lock), so the second one would just hand focus to the first. Run dev with its own:

```bash
npm run dev:isolated      # dev folder: its own %APPDATA%\ArtLux Dev, the same one installed ArtLux Dev uses
```

Two things still clash with both apps open: the tablet remote (port 8788) and the metrics endpoint (9464;
set `ARTLUX_METRICS_PORT` in one). And both send to the same universes and displays. Run one show at a time.

---

## Installed builds

### Stable — from a tag on `main`

Unchanged: [DEVELOPMENT.md → Release process](DEVELOPMENT.md#release-process). A `v*` tag builds ArtLux
Show + ArtLux Calibrator on three OSes and publishes them. That release becomes `/releases/latest`, which
every installed ArtLux updates from.

### Dev — every push to `feat/e0-engine`

> **This machinery lives on the dev branch only:** the `--channel=dev` packaging, the dev path in
> `build.yml`, the installer names and the guard. GitHub runs the `build.yml` of the branch that was
> pushed, so `main` needs none of it, and the stable release pipeline stays untouched. It reaches `main`
> when the engine does.

Each push (docs and plans excepted) builds **ArtLux Dev** on Windows, macOS and Linux
(`.github/workflows/build.yml`). The `dev-release` job then replaces one pre-release, tag `dev-latest`:

- `.../releases/download/dev-latest/ArtLux-Dev-Setup-x64.exe`, `ArtLux-Dev-arm64.dmg`, `ArtLux-Dev-x86_64.AppImage`
- whatever platforms built are published. A starved macOS runner does not hold back Windows;
- a newer push cancels the build it supersedes;
- the version is stamped in CI only, never committed: next minor after the newest stable tag, `-dev.<run>`.

**What keeps it away from stable:**

- It is a **pre-release, never latest**: stable updaters, the README and INSTALL links, and the Launcher
  never see it.
- Retention only retires `v*` tags, so it never retires `dev-latest`.
- **ArtLux Dev is its own app** (`scripts/package-app.cjs --channel=dev`): appId `…artlux.dev`, install
  folder `Program Files\ArtLux Dev`, profile `%APPDATA%\ArtLux Dev`, updater cache `artlux-dev`, and update
  feed `dev.yml` on `dev-latest` (generic provider). It updates only from dev builds, and stable never
  updates into it.
- **Its installer manages only its own names** (`build/installer.nsh`): firewall rules "ArtLux Dev - …",
  the watchdog task "ArtLux Dev Watchdog", and `%APPDATA%\ArtLux Dev\preflight.json`. Uninstalling it
  leaves stable's rules and task alone.
- It never hands a project to the stable Calibrator (`suiteHandoff.ts`). The Launcher ignores it
  (`classify()`).

`npm run verify:invariants` guards all of this. The stable products' identity must equal
`package.json build`; dev must differ in every name; the release job must stay tag-only; `dev-latest` must
stay `--prerelease --latest=false`.

Package ArtLux Dev locally: `node scripts/package-app.cjs show --channel=dev [--dir]` → `release/dev/`.
See the merged config without building: add `--config-only`.

---

## Keeping dev up to date with main

Fixes land on `main` and are released from there; dev picks them up by **merging main into dev**, never the
reverse until the engine ships. Merge often: the longer it waits, the more the two sides overlap.

```bash
cd ../artlux-dev
git pull                        # dev is also pushed from other machines (the RTX PC)
git merge origin/main
npm run verify                  # then rebuild whatever the merge changed (table above)
git push origin feat/e0-engine  # this push builds a new dev-latest
```

Where the two sides touch the same code (check these by hand after a merge):

- **`plugins/ndi/*`**: main has one receiver per stream; dev lets the engine take over NDI.
- **`package.json`**: dev's version stays `x.y.0-dev.0`; CI stamps the real one.
- **`scripts/verify-invariants.cjs`, `CHANGELOG.md`, the fixture library**: mostly mechanical.

> **Claude sessions:** the deny rules in `.claude/settings.local.json` block every `git merge` and any
> push to `main`. Claude prepares the merge; the owner runs it (or allows it once).
