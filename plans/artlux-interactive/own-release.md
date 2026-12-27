# A release of its own for ArtLux Interactive

**State, 2026-12-27: all seven steps are done.** Launcher 0.1.7 and `interactive-v0.40.0-rc.1` are published. How to make the next one: [record of 2026-12-27](../2026-12-27-interactive-first-own-release-session-record.md).

Different from the plan below: the Launcher takes a release only when `interactive.yml` is among its files. "The higher number wins" alone would fail as soon as Show has a higher rc without Interactive. And a Mac file is published only when the tests on the Mac passed.

## Why

One tag `v0.39.0-rc.N` builds three apps, and the release waits for the slowest part.

| Release | Total | Waited for |
|---|---|---|
| rc.7 | 21 min | Windows |
| rc.8 | 22 min | Windows (a Mac was free after 10 min) |
| rc.9 | 35 min | a Mac: 27 min in the queue, 7 min of work |

And every new Interactive offers a new test build of Show, in which nothing has changed.

## What changes

| | Today | Then |
|---|---|---|
| Tag | `v0.39.0-rc.10`, for all three | `interactive-v0.40.0-rc.1`, for Interactive alone |
| Workflow | a job in `build.yml` | `.github/workflows/interactive.yml` |
| Version | that of Show, in `package.json` | its own, in `src/interactive/version.json` |
| Release | with Show and the Calibrator | its own, with `interactive.yml` |
| Launcher | looks into the newest `v…` release | looks for `interactive-v…` |

**The name of the tag is safe.** `build.yml` starts at `v*` and the Launcher takes only `v` and a digit for Show: neither matches `interactive-v…`. The Launcher's own releases begin with `launcher-v`.

**The number must be above 0.39.0-rc.10.** The Launcher offers only what is newer. With 0.1.0 nobody who has tonight's build would ever get an update. Proposed: 0.40.0-rc.1, and from there Interactive counts for itself.

**It is always published as a pre-release, also a finished version.** GitHub's "latest release" is what every installed Show asks for its update. So the Launcher must tell a finished Interactive from a test build by its version (`-rc.`), and not by GitHub's mark.

## Steps

| Step | What | Done when |
|---|---|---|
| 1 | Its own version: `package-interactive.cjs` takes it for the app, the installers and `interactive.yml` | the packaged app and its three file names say the same number; Show's do not change |
| 2 | `interactive.yml`: packages on three systems, the tests beside them in a job of their own | a push to the branch builds and tests, and publishes nothing |
| 3 | Publishing at the tag: needs Windows, Linux and the tests. A Mac may come later, as in an rc of today | the check is tried with invented files: without a Mac it goes out, without Windows it does not |
| 4 | Take Interactive out of `build.yml`, and change the rules in `verify-invariants.cjs` with it | a `v*` tag has nothing of Interactive; each rule still catches the mistake it is for |
| 5 | Launcher 0.1.7: looks for `interactive-v…`, and also into the older `v…` releases; the higher number wins | tests with lists of releases: only old, only new, both, drafts, a finished one beside an rc |
| 6 | INSTALL.md, LAUNCHER.md, BRANCHES.md, and a link that never changes (`interactive-latest`, as the Launcher has) | `verify:docs` |
| 7 | **With a yes of the owner:** publish Launcher 0.1.7 first, then `interactive-v0.40.0-rc.1` | on this PC the Launcher goes from rc.10 to 0.40.0-rc.1 |

The Launcher comes first: 0.1.6 does not know the new tag, and would say for ever that rc.10 is the newest.

## How long it takes then

- **Forecast: 10 to 16 minutes**, instead of 21 to 35. Interactive's whole job took 11 and 16 minutes on Windows on 2026-12-25, tests included.
- With the tests beside it, a few minutes less. The tests alone took over 6 minutes on Linux.
- **Later:** a tag can only use the compiled parts that were kept on `main`, so each release compiles from the beginning. A small job on `main` that keeps them would help Show too. It touches `main`, so it needs a yes of its own.

## What can go wrong

| Risk | Against it |
|---|---|
| Interactive becomes GitHub's "latest", and Show looks for its update there | always a pre-release, `make_latest: false`, and a rule that checks both |
| Show's installer is taken for Interactive, or the other way round | the file names stay `ArtLux-Interactive-*`; the Launcher checks the name before it installs |
| DLSS in a finished version, or without its licence | since 2026-12-27 (owner) an rc for Windows carries it, as Show does; `package-interactive.cjs` checks the files, the licence and the credit, and refuses it for a finished version |
| Shared code (engine, addons) is changed for Interactive and never tried in Show | the next `v…` tag builds it; the check of `dev` does too, after a merge |

## The owner decides

1. **The first number:** 0.40.0-rc.1 (proposed), or another one above 0.39.
2. **Start:** steps 1 to 6 change nothing in public. Step 7 does.
