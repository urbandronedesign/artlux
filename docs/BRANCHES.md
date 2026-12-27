# Two lines: stable and dev

ArtLux is developed on two lines at once. This page says what each one is, how to work on both from one
PC without them stepping on each other, and where each one's builds come from.

| | **Stable** | **Dev** |
|---|---|---|
| Branch | `main` | `dev` |
| What it is | The released app: browser render engine | The native Rust render engine (`engine/`), plus everything on `main` once merged in |
| Platforms | Windows, macOS, Linux | Windows runs the native engine. macOS and Linux build and run, but on the browser engine, the same as stable (decided 2026-11-26) |
| Installed as | **ArtLux** (+ ArtLux Calibrator) | **ArtLux Dev**, a separate app beside it |
| Builds come from | a `v*` tag → a public GitHub release | **built locally, never published** (it carries DLSS — see below). CI only checks that it still builds on all three OSes |
| Updates | in-app, from `/releases/latest` | none: rebuild from the branch |
| Use it for | shows | trying the engine. Not for shows |

**Feature branches off dev.** A large piece of dev-line work can live on its own branch cut from `dev`, and that
branch merges back into `dev`, never straight into `main`.

| Feature branch | For | Folder |
|---|---|---|
| `feat/interactive` | **ArtLux Interactive**, a new app ([plan](../plans/artlux-interactive.md)). Cut from `dev` on 2026-12-24. Only this app's work goes there; everything else stays on `dev`. | `artlux-interactive`, beside `artlux-dev` |

---

## One dev branch, `dev` (since 2026-12-24)

**The strategy.** The dev line is a single branch named **`dev`**, and all dev work happens there, from every
PC. `feat/e0-engine` and `feat/vp` are **frozen**: they stay on GitHub, untouched, as history. Never commit to
them again. Release candidates (`v0.39.0-rc.N`) are cut from `dev` and tested from there. `main` stays the
stable line.

**Why.** On 2026-12-24 the two branches held **identical files**, but git still showed them 6 ahead / 3 behind:
three `fix(dev)` commits had been made on each branch separately, and two CI/test commits existed only in
`feat/vp`'s history. Two branches carrying one line of work is exactly how that happens. `dev` starts from a
merge of both.

**Moving a PC that still has the old branches.** Commit or stash first. In the folder that had
`feat/e0-engine`, switch in place, so `node_modules`, the compiled addons and `engine/target` carry over, then
rebuild what changed (table below):

```bash
git fetch origin
git switch dev
```

A separate folder that held `feat/vp` is no longer needed: `git worktree remove ../artlux-vp` removes that
folder and its build files; the branch stays on GitHub. If `feat/vp` is in the **main** folder, that one cannot
be removed: switch it to `main` and rebuild its native pieces.

---

## Working on both from one PC — one folder per line

Each line gets its **own folder**, a git *worktree*. Both folders share one repository, so commits and
branches are the same everywhere, but each folder has its own checkout, `node_modules`, compiled addons
and `engine/target`:

```
C:\Users\Prêt\Desktop\artlux       main            (stable)
C:\Users\Prêt\Desktop\artlux-dev   dev  (dev)
```

**Why not switch branches in one folder.** The compiled parts are not in git, and switching branches does
not rebuild them. After a switch, `output-engine.node`, `hap.node` and `audio_engine.node` still belong to
the branch you left, silently: dev changes all three. The 3 GB `engine/target` also stayed behind on `main`
as an untracked folder. Two folders make that impossible.

### Setting up the dev folder (once)

```bash
git fetch origin
git worktree add ../artlux-dev dev     # from the main folder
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

### Dev — built locally, checked by CI, never published

**Why nothing is published.** Dev builds ship NVIDIA's DLSS runtime (`nvngx_dlss*.dll`, from the NGX SDK).
NVIDIA's RTX SDKs licence allows that inside an application, but public distribution comes with
obligations: NVIDIA marks on the splash screen and the About box (with NVIDIA's written approval first),
licence terms at least as protective as NVIDIA's, and no licence that would make the SDK freely
redistributable. Until NVIDIA has agreed (owner, 2026-11-30), **dev builds stay on our own machines**.
The repo is public, so that also rules out a GitHub pre-release *and* CI run artifacts: any signed-in
GitHub user can download those.

**Building ArtLux Dev** (in the dev folder, after the rebuild steps above):

```bash
node scripts/package-app.cjs show --channel=dev          # installer → release/dev/
node scripts/package-app.cjs show --channel=dev --dir    # unpacked only, quicker
```

Packaging **builds the native engine first** (`scripts/build-engine.cjs`, incremental — seconds when nothing
changed), so the package never carries an engine older than its app. Run it in the shell you build the engine in:
the engine's NDI and DLSS follow `NDI_SDK_DIR` / `NGX_SDK_DIR` there, and packaging warns when either is missing
(it would rebuild the engine without them). `--no-engine` skips the build when you know the engine is current.

**What CI does with the dev line** (`.github/workflows/build.yml`): every push to `dev` (docs
and plans excepted) packages ArtLux Dev on Windows, macOS and Linux **as a build check**. Nothing is
uploaded or published. On Windows it builds the engine **with DLSS and NDI**, as a local ArtLux Dev has them, and
a newer push cancels the check it supersedes. A tag build is never cancelled.

**An rc does not wait for a Mac.** GitHub fails a job that finds no free machine for 15 minutes. The rc is then
published with Windows and Linux. `gh run rerun <id> --failed` builds the Mac later and adds its files to the same
release. A final tag still needs all three.

**ArtLux Interactive** has a workflow of its own (`.github/workflows/interactive.yml`; by hand:
`node scripts/package-app.cjs interactive`), a version of its own (`src/interactive/version.json`) and releases of its
own. A `v*` tag has nothing of it.

| | What CI does with Interactive |
|---|---|
| Push to `feat/interactive` or `dev` | Packages it on Windows, macOS and Linux **as a check** and starts the packaged app hidden. The tests (`npm run ix`) run beside it. Nothing is uploaded |
| A tag `interactive-v<version>` | The same, then its release and the links that never change (`interactive-latest`) |

To release it:

1. Set the number in `src/interactive/version.json` and commit. `0.41.0-rc.1` is a test build, `0.41.0` a finished version.
2. `git tag -a interactive-v0.41.0-rc.1 -m "…"`, and push only that tag. Any other number stops the build at once.
3. No Mac was free? `gh run rerun <id> --failed` adds it later.

- **Windows and Linux must be complete and tested**, or nothing is published (`scripts/interactive-release.cjs`).
- **Always a pre-release on GitHub, a finished version too.** Every installed Show asks GitHub for the latest release;
  a normal release of Interactive would end their updates. The Launcher tells the two apart by the version.
- The number never goes back: the Launcher offers only a higher one. It began at 0.40.0, above the 0.39.0-rc.10 that
  came with Show.
- **DLSS in an rc for Windows only** (owner, 2026-12-27), by the rules of Show below: the pinned files, NVIDIA's licence
  beside them, and its credit on the start page and in *Help ▸ About*. `package-interactive.cjs` checks it, and refuses
  DLSS for a finished version. It works only in the engine's 3D window, which Interactive does not open today (three.js
  draws the table), so it changes no picture yet.
- It takes no updates by itself. `interactive.yml` in the release is for the Launcher only.
- The native engine is in the Windows package alone.
- To try the workflow without a tag, push to `feat/interactive`, or `gh workflow run interactive.yml --ref feat/interactive`.

**DLSS and NDI in the published builds** (owner, 2026-12-21). CI now builds the Windows engine with:

- **NDI, on every Windows build.** CI installs the NDI 6 SDK from NDI's own server and refuses an installer that is
  not signed by Vizrt. Before this, every published engine refused NDI shows and left them to the app.
- **DLSS, on an rc tag only** (`v*-rc.N` or `interactive-v*-rc.N`, which sets `ARTLUX_RELEASE_DLSS`). The files come from NVIDIA's public
  DLSS SDK release (`npm run fetch:dlss`), pinned and hash-checked. They are the same bytes a local ArtLux Dev ships.
  An rc package must carry NVIDIA's licence beside the DLLs (`resources/engine/NVIDIA-DLSS-LICENSE.txt`), and its
  splash and About box credit NVIDIA DLSS, as that licence asks. `package-app.cjs` checks all three.
- **No DLSS in a final release** (`vX.Y.Z`). `package-app.cjs` refuses `ARTLUX_RELEASE_DLSS` for a version that is
  not an rc, and refuses a final package whose engine links NGX. The Calibrator never has it: it carries no engine.

What the licence asks of these builds is written out at the top of `scripts/fetch-dlss.cjs`. NVIDIA must be told
before a **commercial** release; ArtLux's own licence forbids commercial use, so none is made.

Locally, `npm run fetch:dlss` stages the same SDK in `build/ngx-sdk`, and `build-engine.cjs` uses it when
`NGX_SDK_DIR` is not set. `ARTLUX_RELEASE_DLSS=1 node scripts/package-app.cjs show --dir` builds an rc package the
way CI does.

**ArtLux Dev is its own app** (`scripts/package-app.cjs --channel=dev`), so it installs **beside** the
stable ArtLux instead of over it:

- appId `…artlux.dev`, install folder `Program Files\ArtLux Dev`, profile `%APPDATA%\ArtLux Dev`
  (its own prefs and single-instance lock), updater cache `artlux-dev`;
- no update feed (`publish: null`). Help ▸ Check for updates says it is built locally;
- its installer manages only its own names (`build/installer.nsh`): firewall rules "ArtLux Dev - …",
  the watchdog task "ArtLux Dev Watchdog", and `%APPDATA%\ArtLux Dev\preflight.json`. Uninstalling it
  leaves stable's rules and task alone;
- it never hands a project to the stable Calibrator (`suiteHandoff.ts`), and the Launcher ignores it
  (`classify()`).

> **This machinery lives on the dev branch only:** the `--channel=dev` packaging, the dev path in
> `build.yml`, the installer names and the guard. GitHub runs the `build.yml` of the branch that was
> pushed, so `main` needs none of it, and the stable release pipeline stays untouched. It reaches `main`
> when the engine does. Only the Launcher's `classify()` is on `main`, because the Launcher is released
> from there.

On the dev branch, `npm run verify:invariants` guards all of this. Stable's identity must equal
`package.json build`; dev must differ in every name and publish nothing; the release job must stay
tag-only; a dev-line run must not upload or publish; DLSS reaches a published build only on a Windows rc tag, pinned,
with its licence and its credit.

---

## Before the engine reaches main — stable without DLSS, and the stable rehearsal

Decided 2026-12-04 for the first stable release that carries the native engine:

- **A stable product never carries DLSS.** Stable's config (`package.json` `build`) names no `nvngx_*.dll`; only
  `scripts/package-app.cjs --channel=dev` adds them. A stable package builds its engine without the `dlss`
  feature, and package-app **refuses** a stable package whose engine folder holds an `nvngx` DLL or whose engine
  links NGX. ArtLux Dev keeps DLSS. The 3D view of a stable build uses SMAA; outputs are unaffected.
- **ArtLux Calibrator ships no engine** and never starts one.
- **Preferences ▸ Engine ▸ Native output engine** turns the engine off on a machine (next start): a venue's way
  back to the app's own output.

**The stable rehearsal.** Actions ▸ Build ▸ *Run workflow* on `dev` with **rehearse_stable** ticked
(or `gh workflow run build.yml --ref dev -f rehearse_stable=true`) packages ArtLux Show and ArtLux
Calibrator **exactly as a `v*` tag would**, on all three OSes, from the dev tree — and uploads and publishes
nothing. It is how a release cut after the merge is proven to build before anything is merged.

**The wire against the release.** `node scripts/test-release-wire.cjs --old "C:\Program Files\ArtLux\ArtLux.exe"
--packaged <new exe>` plays one still show headless through the installed release, through the new build with
`--no-native-engine` (the path macOS, Linux and a Windows fallback run) and through the engine, and compares every
Art-Net universe byte for byte. 2026-12-04, v0.38.0 against `feat/e0-engine`: six universes (strips, a serpentine
matrix, RGBW, GRB, a mid-universe start, a spill) identical on both paths.

## Keeping dev up to date with main

Fixes land on `main` and are released from there; dev picks them up by **merging main into dev**, never the
reverse until the engine ships. Merge often: the longer it waits, the more the two sides overlap.

```bash
cd ../artlux-dev
git pull                        # dev is also pushed from other machines (the RTX PC)
git merge origin/main
npm run verify                  # then rebuild whatever the merge changed (table above)
git push origin dev  # this push runs the three-OS build check
```

Where the two sides touch the same code (check these by hand after a merge):

- **`plugins/ndi/*`**: main has one receiver per stream; dev lets the engine take over NDI.
- **`package.json`**: keep dev's own version (`…-engine.N`); main's release bumps conflict here.
- **`scripts/verify-invariants.cjs`, `CHANGELOG.md`, the fixture library**: mostly mechanical.

> **Claude sessions:** the deny rules in `.claude/settings.local.json` block every `git merge` and any
> push to `main`. Claude prepares the merge; the owner runs it (or allows it once).
