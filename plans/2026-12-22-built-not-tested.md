# Built but never tried for real — the list (2026-12-22)

For the owner and the next session (a new Claude Code / model may pick this up: read this page, then the session
record [2026-12-22-rc6-rc7-keyed-cutout-session-record.md](2026-12-22-rc6-rc7-keyed-cutout-session-record.md) and the
memory index). Every feature below is **built and passes its automated tests**, but has **never been tried on the
hardware, or in the situation, it is for**. Found by reading the plans, session records and docs, each checked against
the code and git on 2026-12-22 (feat/e0-engine `70b93dfe`; every branch named in the plans is merged except the
abandoned `ARTLux-ZED`).

## Not built (so not on the list) — "distributed rendering"

**Multi-machine sync** ([multi-machine-sync.md](multi-machine-sync.md): one master PC beats the clock, N render PCs each
drive their share of a wall, frame-locked) and the VP **control PC + render PC** it carries ([vp-ux.md](vp-ux.md) §12,
R0–R4) are **design only — no code on any branch.** The first step is a measurement, P0 = R0: the clock-offset jitter
on the stage LAN (and A6000 ↔ another PC). If it cannot hold ~2 ms, software frame-lock is out and the answer is an
NVIDIA Sync card. Run that before any code.

Also not built: DLSS 5 (R5), the engine's rendered videos of the 3D view, keyed cutout KC6 (cards on projectors / LED)
and KC7 (a card following a tracked person), a blended edge pass for cards, multi-machine anything.

## 1. Needs hardware the owner has

| Feature | Built | Never tried | Needs | Where to start |
|---|---|---|---|---|
| **AI farm** — ComfyUI machines behind ComfyQ, dispatched from the show, results + provenance into `assets/` (the closest thing to distributed rendering that exists) | `plugins/ai-farm` | real GPUs: `test:ai-farm` uses mock machines. Not built: the Generate dialog (jobs go over IPC `aifarm:submit`), ComfyQ lane booking, the farm's lines in the machine log | the ComfyQ machines | [docs/AI-FARM.md](../docs/AI-FARM.md) |
| **VIVE Mars tracking** (FreeD, lens, delay, smoothing, inner frustum) | all of VP through shoot mode and takes | only synthetic / recorded FreeD — the A6000 runbook (planned 12-07) has no record of being walked | Mars + Rover, A6000 | [vp-kickoff-a6000.md](vp-kickoff-a6000.md) §3–§5 |
| **DeckLink SDI input** — the camera's picture + timecode in the engine (K1) | engine `sdi.rs`, plates, pattern | "not tested on a card yet" | DeckLink, Pocket 4K → HDMI-to-SDI | runbook §5.1 step 0 |
| **SDI program out** — key / key & fill / camera view to a monitor or mixer (K7-3) | built | "has never driven a card" | DeckLink SDI out + reference | runbook B13 |
| **The keyer on the owner's footage** — learn the screen, AI assist, finishing, the green-screen Stage | built, measured on Mixkit stock clips | the owner's screen, light and camera | the studio | runbook B6b, C1, C3 |
| **Set extension** — Key ▸ Off the screen ▸ World: a sky above the green screen (VP-K K5) | built, automated test with simulated tracking | clicked through in the app, seen with a sky and a person, a real camera | tracked camera, the owner's screen mesh | [vp-set-extension.md](vp-set-extension.md) |
| **Projection mapping on the RTX rig** — any surface on any mesh, planes as venue geometry, Program on a calibrated mesh, occlusion | built | each ⚠ unverified on hardware | projectors | [projection-mapping-verification.md](projection-mapping-verification.md) |
| **Multi-projector blend, 3+ projectors**; unattended re-alignment (`autoApply`, ships OFF) | built, N-ary | beyond synthetic | 3 projectors | [multi-projector-blend.md](multi-projector-blend.md), [docs/AUTO-ALIGN.md](../docs/AUTO-ALIGN.md) |

## 2. Needs a person, a place or a device

| Feature | Never tried |
|---|---|
| **The 3D window reopening after a crash, in the installed rc.8** | passed in a test build only; the resize half passed in rc.8 itself — [record](2026-12-22-rc8-session-record.md) |
| **Camera trigger zones** (on main, unreleased) | a real visitor's hand on a real pad moving the show; the 3D view with the LiDAR overlay + a floor calibration, not looked at since `e32b342` — [record](2026-11-09-camera-trigger-zones-session-record.md) |
| **Show-control tablet** | a locked phone coming back (the visibility fix); Safari — [show-control-lan-sync-and-electron.md](show-control-lan-sync-and-electron.md) |
| **NDI + Syphon on macOS** (v0.35.1) | a 10-minute leak watch, a server resize, several servers, projector output (§9B 4, 6, 7, 8) — [record](2026-11-03-mac-ndi-syphon-session-record.md) |
| **Keyed cutout** (2026-12-22) | the person's shadow and reflection in a real scene with the ray-traced lighting on (proven only by `test:engine-card-shadow` / `-reflect`); a projector / LED output of a card |
| **Launcher** | removing an old per-user install, end to end — [docs/LAUNCHER.md](../docs/LAUNCHER.md) |
| **Offline bake** | HAP's frame-exact path (nothing can write a HAP file to test it) — [offline-bake.md](offline-bake.md) |
| **Engine decoupling** | a live camera's pixels through the new path; the owner's rig soak and media soak checkpoints C1 / C2 ("awaiting the user") — [engine-decoupling.md](engine-decoupling.md) |
| **Watchdog** | relaunch after a renderer crash, a stall, output down, a white screen — [2026-10-24-session-record.md](2026-10-24-session-record.md) |
| **Fixture library** | the Movo Beam Z100 / Beam 100 and the tube profile, written from manuals, marked unverified — [docs/FIXTURE-LIBRARY.md](../docs/FIXTURE-LIBRARY.md) |

## 3. Waiting for the owner's judgement (it runs; the look is the owner's call)

- Engine **Q quality**: the light "flux" look — [engine-q-quality.md](engine-q-quality.md).
- Engine **D4**: beam / haze parity between the editor and the engine — for the owner to schedule.

## Suggested test sessions, by what each needs

1. **A6000 day** (Mars + DeckLink + Pocket 4K): walk [vp-kickoff-a6000.md](vp-kickoff-a6000.md) — tracking, SDI in,
   SDI out (B13), green-screen plates (K0), the keyer on them; measure LAN jitter there too (multi-machine P0 / R0).
2. **ComfyQ farm**: one real job end to end from ArtLux; note what the missing Generate dialog would need.
3. **Projector day** (RTX rig): projection-mapping-verification §3–§5, occlusion, 3-projector blend.
4. **Visitor day** (the installation): camera trigger zones with real people; tablet on a locked phone.
5. **Mac**: the four NDI/Syphon checks.
