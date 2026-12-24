# rc.8, and the 3D view that went white or froze — session record (2026-12-22)

For the owner and for the next session. It follows
[2026-12-22-rc6-rc7-keyed-cutout-session-record.md](2026-12-22-rc6-rc7-keyed-cutout-session-record.md) (rc.6, rc.7, the
keyed cutout, the recipes for the RTX box). Branch: **feat/e0-engine** (worktree `E:\zaki\artlux-dev`).

## The release

**v0.39.0-rc.8** — [published pre-release](https://github.com/urbandronedesign/artlux/releases/tag/v0.39.0-rc.8),
Windows / macOS / Linux, Show + Calibrator. **Test rc.8, not rc.7.** Over rc.7:

| Commit | What |
|---|---|
| `7d4b578b`, `fd6f0c79`, `91809355` | The keyed cutout, KC1–KC5: a green-screen person standing in the 3D scene (see the earlier record). |
| `a522c0d1` | The key keeps black shoes and dark cloth whole. |
| `2728943c` | The detached 3D view no longer goes white or freezes (below). |
| `8ba94756` | Version + changelog; the tag is on this commit. |

- **CI:** the tag's Build (three systems, then the release) and Engine runs passed, 23 min from push to published.
- **Installed on the RTX box:** *ArtLux Show 0.39.0-rc.8* over rc.7. The installer's SHA-512 matched `latest.yml`; the
  engine and the DLSS DLLs are in place. *ArtLux Dev* is still 0.39.0-rc.5, the installed *Calibrator* 0.38.0-engine.2.

## The fault: the detached 3D view went white, or froze

**Seen by the owner** (08:20 and 08:32 local) and once on a reopen: the window was white on opening, or kept its last
picture for good after a maximise. The editor carried on — but its own 3D view rests while that window is open, so
there was no 3D view left. White and frozen were **one bug**.

**Cause.** Sizing a window's swapchain (`Surface::configure`) needs the whole graphics device idle for an instant. The
engine has other threads submitting work (films, a key, a Virtual camera); when one did so just then, wgpu answered
*"Failed to wait for GPU to come idle before reconfiguring the Surface"*. Nothing captured that error, and an uncaptured
wgpu error panics the thread — here, the one drawing the window. A busy scene makes the race likely; an empty one hides it.

**Fix.**
1. `windows.rs` `configure()` captures the error and returns it. The 3D view (`view3d.rs`) and both loops in
   `windows.rs` wait 4 ms and try again.
2. `outputs.rs` `revive_view()`: twice a second while the view is open, it looks whether the drawing thread is alive.
   Dead for **any** reason, the window is opened again where it was. A third death within a minute closes it and tells
   the editor, whose own 3D view takes over.

**Projector outputs were not affected**: `outputs.rs` has retried since 2026-11-26. (The owner was first told
they might be; that was wrong.)

**Guards.** `verify:invariants` — *the engine 3D window survives a swapchain that could not be sized, and a dead render
thread*; and `npm run test:engine-view-resize`.

### Measured, on the truck scene

6 openings, 300 resizes, 12 maximise / restore:

| | before the fix (test build) | fixed (test build) | rc.8 as installed |
|---|---|---|---|
| drawing thread crashed | 2 | 0 | 0 |
| the error came up and was retried | — | 50 | 128 (127 on the first retry) |
| the window afterwards | blank | draws | draws, the film moving |
| thread killed on purpose → reopened, draws | — | yes | **not run** |

The error is therefore **still there and expected** on a busy scene; what changed is that it no longer costs the window.
The kill test needs the app started with `ARTLUX_VIEW3D_CRASH_TEST`; the rc.8 run was in the owner's open session.

Also passed on the fixed build: 168 engine unit tests, `npm run verify`. `test:engine-view-place` failed its *closed* check
once while `verify` ran beside it (a 1.5 s deadline on a busy PC) and passed twice alone.

### In the machine log

- `3D view: swapchain WxH configured after N retries` — normal.
- `3D view: swapchain WxH not configured yet (N×) — retrying` — every 250 failures (about a second): worth a look.
- `3D view: its render thread died — opening it again (N)` — a real fault; its reason is on the lines above.

## Recipes

- **The stress test** (starts and closes its own instance, on a copy of the project; use a HEAVY one or there is no race):
  `MSYS_NO_PATHCONV=1 node scripts/test-engine-view-resize.cjs --packaged <exe> --project <heavy.artlux> [--only resize|crash]`
- **Testing in a session that is already open**, without a CDP port and without taking the mouse: Windows UI Automation
  finds the editor's buttons by name. The 3D view's button is a toggle — `TogglePattern`, not `InvokePattern`. Resize
  with `SetWindowPos`; capture the engine window with `PrintWindow` flag 2, which works without bringing it to the front.
  Two captures 1.5 s apart must differ (a film plays): a frozen window gives the same picture twice.

## The Engine CI's random crash — found

**What it was.** The Engine workflow's `cargo test` died now and then with an access violation (`0xc0000005`, exit 139):
17 of the last 100 runs, 2026-12-05 to 12-22, `91809355` and `2728943c` (the 3D view fix) among them. rc.8's own tag passed. (This
page first said the commits after `91809355` had passed; `2728943c` had not.)

**Cause.** Windows' **software renderer** (WARP, `d3d10warp.dll`) crashes on its own worker thread, reading memory that is
gone, when several devices work at once in one process. The hosted runner has no graphics card, so every GPU test there
opens a WARP device, four at a time. Reproduced on the RTX box with WARP forced, four keyer tests per run:

| | crashed |
|---|---|
| four tests at once | 32 of 200 |
| the same, devices never freed | 6 of 50 |
| the same, one device at a time | **0 of 50** |
| each of the four alone | 0 of 160 |
| four at once on the RTX card | 0 of 30 |

The D3D12 debug layer with GPU-based validation reports **no error** in 8 keyer tests (a deliberate bad call is reported,
so it was listening). **Shows are not concerned**: the engine refuses the software renderer and opens one device.

**Fix.** `engine.yml` runs the tests with `--test-threads=1` (about 15 s more), held by `verify:invariants`. The fault in
WARP itself is Microsoft's and was not narrowed further. Without a graphics card, run `cargo test` the same way.

**Both branches are green** (2026-12-22):

| Branch | Commit | Engine run |
|---|---|---|
| feat/e0-engine | `8407304e` one test at a time | passed: 168 tests, 25 s |
| feat/vp | `31e7271b` the same fix | no crash, but red: 154 passed, 1 failed (the take recorder's pace) |
| feat/vp | `7820a58d` the recorder's test, from `7f349287` | passed: 155 tests, 17 s |

**The recorder's test** pushed a frame every 15 ms and wanted all 30 on disk. The recorder drops a frame rather than
wait, by design, and the runner's software renderer + H.264 encoder are slower than that: 12 of 30 recorded. On a
software adapter the test now waits for a free slot before each frame. Only the test changed; that none is dropped at
15 ms is still checked on a real card, and only there.

The other 14 red runs of those 100 were ordinary test failures, not this: `scenegpu … one_parse_for_every_consumer` (to
12-04) and the take recorder's pace on a slow runner (fixed in `7f349287`).

**To reproduce**: `Gpu::open` with `force_software`, `--test-threads=4`, filters `keyer::tests::a_glossy keyer::tests::light_wrap
keyer::tests::shrink keyer::tests::the_ai`, 30+ runs. A vectored exception handler printing module + offset named the DLL.

## Cleared from the PC

`E:\zaki\rc2-test` was emptied of finished tests (owner's OK, 29.3 GB): old profiles, app copies, raw results, installers.
The `dev-fix2` and `dev-hapfix` builds the [rc.2 record](2026-12-17-rc2-test-record.md) names are gone; its conclusions stand.
Kept: `vp-truck` (the demo projects), `fullbody-profile`, `media` (the truck film in HAP Q, 21 GB) and `loop-media`.

## Open

- The keyer on the owner's own camera, and the set extension in the running app: see
  [2026-12-22-built-not-tested.md](2026-12-22-built-not-tested.md).
- `truck-fullbody.artlux` (`E:\zaki\rc2-test\vp-truck\`, not in git) is the current demo: a full-length man in front of the
  truck. The licence of its clip (Mixkit 24356) was not confirmed on its page: testing only.
