# Multi-machine sync — a master/slave video wall

> **Status:** ⬜ **DESIGNED, NOT STARTED (2026-08-11) — AUDITED + UPDATED 2026-12-05** against the native engine, the
> audio clock, LTC input and virtual production (see **§Audit 2026-12-05** just below; inline refs are current as of
> `feat/vp` fd9e038d). **Now depended on by** [vp-ux.md §12](vp-ux.md) (VP control PC + render PC, R0–R4). Recorded at the owner's request after a
> code-reading survey; **no code exists and none is asked for yet.** · **Adds:** a net-new
> **machine-to-machine show-sync** subsystem (one master beats the clock, N nodes each drive their share of
> a wall, frame-locked), NOT a limitation-lift · **Placement:** **a thin core seam** in
> `src/renderer/services/timeline.ts` **+ a cross-process plugin** `plugins/sync` · **Risk:** 🟠 Med-high —
> the seam is in the most invariant-dense file in the tree · **Breaking changes:** **none** — no
> `ProjectData` field, no `shared/protocol.ts` change, no migration.
>
> ⚠ **Phase 0 is a measurement gate that can close this plan.** If the venue LAN cannot hold ~2 ms of
> offset jitter, software frame-lock is not achievable and the answer is NVIDIA Quadro Sync hardware, not
> more code. Do not start P1 before P0 has a number. Same shape as
> [native-core.md](native-core.md)'s hardware gate.

## Audit 2026-12-05 — what changed since August, and what this plan now says

**The core idea survived: replicate the ANCHOR, not the time.** The engine work has since built half of it. Every
transport event in `timeline.ts` publishes a **`TransportAnchor`** (both clocks' origins, the regions, the `w0` wall
epoch; `markAnchor()` at timeline.ts:791, interface :784-788), and the Rust engine **re-derives both clocks from it
on its own** (engine/artlux-engine/src/transport.rs, header :1-17). It checks itself against the app's playhead and
logs `transport: differs`. That is this plan's `setClockAnchors`, already built for a consumer on the same machine.
**The network wire should carry that exact struct**, not a new `{showOrigin, playheadOrigin}` shape.

| # | What changed | What this plan now says |
|---|---|---|
| 1 | **The native engine owns the output** on Windows by default: Art-Net/sACN (engine `wire.rs` → native/output-engine `core.rs`) and per-output projector windows (outputs.rs, E6i). The app's projector windows stay underneath as the fallback. **The frame is still chosen by the main renderer**: each `tick` (src/renderer/engine/nativeLink.ts:631) carries `t`, `ph`, the anchor `tp`, and the HAP/MP4 frame or surface clocks (`hap`/`hapc`, `mp4`, `clk.mp4`). | **The follower seam stays the main renderer's `timeline.ts`.** The engine and the app's projector windows follow it unchanged. A node shows ENGINE windows, not the app's projector windows (browser path: unchanged MessagePort). |
| 2 | Re-anchor sites: **ten** `originMs =` writes, and separately ten `markAnchor()` calls, NOT one-to-one: markAnchor marks only the events the engine must be told (jumps, play/pause, region and document changes), while rule-driven re-anchors (paused hold, wraps) are re-derived by the engine (timeline.ts:116, :124 comment still says "seven", :1092). Origins live in the **`renderClock`** domain (engine/renderClock.ts, offline-steppable for bakes), not raw `performance.now()`. | A node rebuilds the master's `TransportAnchor` with `at`/`w0` shifted into its own domain by the measured offset. **The `markAnchor()` calls are the complete list of events a follower must be told**; everything else it re-derives from the same rules, as the engine does (no hand-counted "seven"). Followers stay on `renderClock`. |
| 3 | **Audio clock:** with `--engine-audio` (opt-in, engineHost.ts:75) the engine's clock runs at the sound card's measured rate (transport.rs :97-99, :125-160, :211-217). The renderer's playhead stays on the wall clock. | The network time base is the **master's wall clock** (+ an optional rate term). Audio stays out of scope for nodes; a node that plays engine audio must have its card-rate fit disabled or slaved to the network rate. |
| 4 | The single-instance lock (src/main/index.ts:80) is **per user-data dir** (appPaths.ts:10-17). The tests run two real instances on one PC with scratch profiles (scripts/lib/dev-profile.cjs, dev-isolated.cjs). | **Two real instances on one PC** (scratch profiles, loopback) is the dev harness. Stub peers are optional. Still never two nodes on the same universes or displays. |
| 5 | Main-side SDK grew (`engineAudio`, `nativeEngine.onProjectorsOwned`, `vp` — packages/sdk/src/main.ts:24-80). `ipc.send` still reaches only the active window (src/main/host/plugins.ts:48). **New: the Show Host** utility process (src/showhost/index.ts, src/main/showHost.ts) holds the authoritative document; every window is a replica. | **Document replication** to a node goes through the Show Host as one more client (new **P7**), never by hand in a renderer. Consider a main-side anchor service too: main already relays every engine tick. |
| 6 | Content clocks: timeline HAP/MP4 still frame-exact (timeline.ts:339, :509; hapCodec.ts:39). `<video>` deadband at timeline.ts:426-446. **Surface HAP/MP4 still free-running** (`clockOriginMs`, hapPlayer.ts:16-23, mp4Codec.ts:60-67). The engine path inherits that one main-renderer surface clock (`hapc` via `surfaceClockUs`, runtime.rs:1543-1565), so **main↔projector drift is gone on the engine path; between machines it is still unbounded.** | **P3 is still needed.** Anchor the surface codec clock to `showTime` once, in the main renderer, and the engine inherits it through `hapc`/`clk`. |
| 7 | **No external clock hook anywhere.** The Art-Net loop (native/output-engine/src/core.rs:130-185) sends **when a frame arrives** (its fps timeout only drives keep-alive), so wire timing follows the renderer's frame loop. Projector windows present FIFO on their own display (outputs.rs:801, windows.rs:295). No NVAPI swap group yet (designed in virtual-production.md §5.1). | Open question 2 is restated for core.rs. Cross-machine **projector** phase needs either the Sync card (hardware framelock, new **P9**) or a node-side frame trigger. |
| 8 | Show-control routes moved (plugins/show-control/src/server.ts:133-~240; `/pair` PIN→token :149-156); `relaunchBroadcast()` is scheduler.ts:33; `collectAssetsToFolder` is projectFolder.ts:705, its byte-exact dedup comment :328-337. plans/show-control-lan-sync-and-electron.md is tablet↔app, not machine↔machine. **No machine-to-machine sync exists anywhere.** | Refs updated below. P5 unchanged in substance. |
| 9 | Headless boots index.html `?headless=1`, broadcast `?broadcast=1` (src/main/index.ts:340-352). Broadcast opens the saved outputs and the engine takes them. App.tsx:4993 sends `setProjectors` to the engine with no headless check, so headless + engine may still open engine windows (**not verified at runtime**). | A node runs **`--broadcast`**. Verify what `--headless` does with the engine on, in the packaged app, and record it. |
| 10 | The undo gate moved: `SHOW_ENGINE` is in App.tsx:269 and :622-648. Undo stacks live in the Show Host, **capped at 100** (src/showhost/index.ts:52); broadcast/headless records nothing. plans/README.md:211-213 still says "uncapped" (stale). | A node (broadcast) records no undo **by construction**. On the master, automated GOs are bounded at 100. P4's undo bullet is satisfied by what exists. |
| 11 | docs/TIMELINE.md reset table: still 20 rows, now :442-463. **Row 17 is wrong:** it says mirrors compute no show clock, but the bridge carries `showTime` and mirrors interpolate it (timeline.ts:1223-1230, `setExternalShowTime` :2018-2023). :473 ("getShowTime always 0 in a mirror") is wrong too. | Fix row 17 and :473 **first** (a doc bug in its own right), then decide replication per row (open question 1). |
| 12 | **Superseded claims:** "no LTC / timecode input" (LTC is now decoded in the engine: tc.rs + ltc.rs over WASAPI, stamping FreeD samples; no transport chase yet); "no genlock" (still no code, but VP §5.1 designs NVAPI/Sync); "zero changes to projector/" and "windows follow over MessagePort" (now browser-path only). NDI frames still carry no timecode. | Struck through below where they appear. |
| 13 | **New options** that did not exist in August: (a) copy the engine's `TransportAnchor` as the wire format; (b) **LTC chase** as an optional shared clock: every node reads the same generator, no SNTP, survives master loss, and tc.rs's rate estimate already rides vari-speed (:137); (c) **NVIDIA Sync framelock** through NVAPI (the nvwarp path; GeForce = `ARTLUX_NVWARP_PRETEND`); (d) **VP render nodes** need live document edits, telemetry back, FreeD + LTC input at the node, and a Camera View over NDI (vp-ux §12). | New workstreams **P7** (document replication), **P8** (LTC chase clock), **P9** (hardware framelock); VP-specific needs are listed in P7. |

## Context — why this, and the decided route

A wall needing **more than four video outputs** exceeds what one machine can drive, and ArtLux has **no
concept of a second machine**. Grepped across `src/ shared/ plugins/ docs/ plans/`: there is no NTP, no
PTP, no LTC/MTC/SMPTE chase, no genlock, ~~no timecode input~~, no cluster, no leader/follower — and no plan
for any of it. *(2026-12-05: LTC timecode **input** now exists, decoded in the engine for VP (tc.rs, ltc.rs); there is
still no transport chase, no genlock code and no machine-to-machine sync. VP §5.1 designs the NVAPI/Sync path; see
§Audit.)* Two near-misses exist and neither is prior art:

- [webgl-strict-per-surface-sampling.md:137](webgl-strict-per-surface-sampling.md) defers Phase 2 "pending
  the multi-machine decision". **That means *more than one test machine* — heterogeneous target hardware,
  does the deployment always have WebGPU.** It is not about networked servers. Do not mistake it.
- [projector-blend-preview.md:56-71](projector-blend-preview.md) designs a **phase-locked effect clock**
  by broadcasting `effectEpoch = performance.timeOrigin` so every window derives identical effect time. It
  is explicitly scoped to "consistent across BrowserWindow contexts **on the same machine**", and it was
  **never implemented** (`grep effectEpoch` over `src/ shared/ plugins/` returns nothing — what shipped
  instead was `showTime`). The epoch trick in it is right and this plan generalizes it across machines.

The only genuinely networked features today are the **show-control** tablet server (many tablets, one
machine) and **NDI** (send a picture to another machine's *input* — no clock, no timestamp; `NdiFrame` is
`{width, height, data, srcWidth, srcHeight}` and carries no `timecode` field).

### Decided route (settled with the owner, 2026-08-11)

| Decision | Choice | Why not the alternative |
|---|---|---|
| Sync class | **Frame-locked, software** over Ethernet | Genlock needs matched pro cards, sync boards and coax. Software gets ±1 frame, which is invisible on a wall, *if* P0's number holds. |
| Topology | **Local media on every node**; clock + cues cross the wire (~10 KB/s) | Streaming pixels means 4× UHD regions ≈ 4 Gbit/s, 10 GbE minimum, plus latency and generation loss. |
| A node outputs | **Projector/display outputs** + **Art-Net/sACN LED** | Audio and USB-DMX are explicitly excluded — see §Explicitly out of scope. |
| Master loss | **Keep free-running**, re-lock silently | An election puts split-brain on a flaky switch; a hold visibly stops the show. |
| Project distribution | **Master pushes**, hash-diffed | A shared NAS makes the show depend on a file server; manual copy has no version guard. |
| Master role | **A setting** — `master`, `master+output`, `slave` | A heavy master can jitter its own beacon; whether that matters is a P0 measurement, not a build-time assumption. |

### Finding 1 — ArtLux already implements master/slave transport, between windows

This is the single most important thing to know before designing anything here.

- **Producer:** App.tsx:4335-4358 (was :3507-3517 in August) subscribes to the timeline engine, gates at
  **15 ms** (deliberately finer than the 30 Hz producer period — the rule is written up at
  [docs/DEVELOPMENT.md:305](../docs/DEVELOPMENT.md)) and posts `{t:'transport', playing, playhead, showTime}`
  to every projector port.
- **Consumer:** ProjectorApp.tsx:541-546 (was :359-364) →
  `engine.setPlaying` / `engine.seek(playhead)` / `engine.setExternalShowTime(showTime)`.
- **Discipline:** timeline.ts:1864-1876 (was :1430-1437) — hard **snap** if
  `|err| > 0.5 s`, otherwise **slew** `SLEW = 0.1` (10 % of residual per update,
  timeline.ts:169).

A network slave is that same consumer over a different wire. **But it must not be built as `external`/
mirror mode.** A mirror window self-renders only `{IMAGE, EFFECT, TRACKING, SHADER}`
([ProjectorApp.tsx:33](src/renderer/projector/ProjectorApp.tsx#L33)) and has
`{CAMERA, SPOUT, DMX_IN, NDI, VIDEO, LAYER, PROGRAM}` streamed to it as transferred `ImageBitmap`s
([App.tsx:3572](src/renderer/App.tsx#L3572)), because decoding the same media in every window exhausts the
GPU's concurrent hardware-decode sessions. **A network node has no such stream — it is a full app that
decodes its own media.** So:

> **A slave node is a normal `--broadcast` instance whose *main renderer's clock anchors* are set from the
> network. Its own projector windows keep following it over the existing MessagePort, unchanged.**

Consequence: **zero changes to `src/renderer/projector/`** (2026-12-05: true, and now only the BROWSER path: with the engine on, a node's outputs are ENGINE windows driven by the same main-renderer clock through `tick`/`TransportAnchor`; audit #1). The in-tree precedent for this partial-mirror
shape is `hapLocal` ([timeline.ts:101](src/renderer/services/timeline.ts#L101)) — a window that is *told*
the transport but still decodes for itself.

### Finding 2 — replicate the *anchor*, not the time

Both clocks are **derived, never accumulated**: `t = (now - originMs) / 1000`
([timeline.ts:107-111](src/renderer/services/timeline.ts#L107),
[:134-135](src/renderer/services/timeline.ts#L134)). `originMs` moves only at the documented re-anchor sites (2026-12-05: **ten** `originMs` writes. Separately, **ten `markAnchor()` calls** mark the events the engine must be TOLD: jumps, play/pause, region and document changes. The rule-driven re-anchors (paused hold, wraps) are not marked, because the engine re-derives them from the same rules; audit #2) ([timeline.ts:119](src/renderer/services/timeline.ts#L119)) — `mainSeek`, the underrun
branch, the loop wrap, the end-stop park, the paused hold, `setPlaying(true)`, the mirror snap/slew — and
not once per frame.

So the master does not need to stream time at 30 Hz and have followers chase it. **It publishes its
origins**, which are near-static. (2026-12-05: it already does, as `TransportAnchor`, to the engine. The network carries the same struct; audit #2, #13a.) A follower that knows the clock offset between the two machines computes
the identical `showTime` locally, per frame, with no interpolation and no residual error.

Network jitter stops mattering: a late beacon carries the same anchor as an early one. That is what makes
"frame-locked in software" a realistic claim rather than an aspiration, and it is strictly better than the
existing 15 ms sample-and-slew bridge — which is tuned for a zero-latency intra-process channel and
assumes the message is instantaneous ([timeline.ts:1538](src/renderer/services/timeline.ts#L1538)).

## Requirements this must satisfy

1. **N nodes present the same frame index, ±1 frame**, on ordinary gigabit Ethernet, no sync hardware.
2. Each node **decodes its own media** from a **local** copy of the project; only clock + cues cross the wire.
3. Each node drives **its own** projector outputs and **its own** Art-Net/sACN controllers — and **no two
   nodes drive the same universe**.
4. **Master loss is not a show-stopper**: nodes free-run and re-lock silently, with no visible seek.
5. A node is **self-healing** — it inherits the existing watchdog's relaunch-into-`--broadcast` recovery.
6. The master can **push the project + assets** to every node and **prove** they match (hash, app version).
7. **No project-file change.** The same `.artlux` opens on every node and on a single machine unchanged.
8. It **degrades gracefully**: sync off, or a node alone on the network, behaves exactly as today.

## Architecture at a glance

```
                       broadcast HELLO 1 Hz  (discovery, 255.255.255.255)
        ┌───────────────────────────────────────────────────────────────┐
        │                                                               │
   ┌────┴─────────────────┐   unicast BEACON 10 Hz   ┌──────────────────▼──┐
   │  MASTER              │ ───────────────────────► │  NODE  (--broadcast)│
   │  role: master+output │   {showOrigin, playhead  │                     │
   │                      │    Origin, playing, rate,│  main/  plugins/sync│
   │  timeline.ts owns    │    recallSeq, docHash}   │    dgram, offset     │
   │  the anchors         │                          │      │ clock model   │
   │                      │ ◄─── PING/PONG 1 Hz ───► │      ▼ (4 Hz, ipc)   │
   │                      │      (SNTP 4-stamp)      │  renderer/           │
   └──────────────────────┘                          │    setClockAnchors() │
                                                     │      │               │
   HTTP 8788 (show-control)                          │      ▼               │
   POST /node/asset  ──── project distribution ────► │  timeline.ts (core)  │
                                                     │      │               │
                                                     │      ▼ MessagePort   │
                                                     │  projector windows   │
                                                     │  (UNCHANGED)         │
                                                     └──────────────────────┘
```

Three transports, each chosen for a reason:

| Path | Transport | Why |
|---|---|---|
| Discovery | **UDP broadcast**, 1 Hz | Mirrors what [transport/discovery.ts](src/main/transport/discovery.ts) already does for ArtPoll, and sidesteps **IGMP snooping** — the reason multicast bites on cheap venue switches. |
| Clock + cues | **UDP unicast**, 10 Hz per node | Node counts are small (<16). Unicast is cheap and avoids multicast entirely. Loss-tolerant: the beacon is idempotent state, not a delta. |
| Project distribution | **HTTP** on the existing show-control server | Reliable, resumable, already authenticated, already running on every machine. |

### The wire format

```
HELLO  { nodeId, name, role, appVersion, projectHash, showKey, httpPort }
BEACON { seq, masterId, showKey,
         showOriginUnixMs, playheadOriginUnixMs,     // the ANCHORS, not the time
         playing, rate, poolKey,
         activeSceneId, recallSeq, recallAtShowTime, fadeSec,
         stateId, docHash, appVersion, txUnixMs }
PING   { t1 }              PONG { t1, t2, t3 }       // t4 stamped on receipt
```

`showKey` is a plain group discriminator (not crypto) so two rigs on one LAN cannot cross-drive each other.

### The clock maths

```
offset = ((t2 - t1) + (t3 - t4)) / 2
delay  = (t4 - t1) - (t3 - t2)
```

Keep an **8-sample window and take the offset from the lowest-`delay` sample** — the standard min-delay
filter, and the thing that makes this robust to switch queueing. **Slew the offset *estimate*, never the
clock**, so a wobbling estimate can never produce a visible jump.

Then, on every beacon:

```
localShowOriginMs = (beacon.showOriginUnixMs - offsetMs) - performance.timeOrigin
```

…written straight into `showOriginMs`. The clock derives from there and is correct with no residual.

**The time base must be monotonic.** Use `performance.timeOrigin + performance.now()` in *both* main and
renderer (Node exposes the same semantics via `perf_hooks`). It is Unix-epoch-referenced but derived from
the OS monotonic clock, so it is comparable across processes on one machine and immune to a wall-clock
step.

> ⚠ **`Date.now()` is forbidden on this path.** An NTP correction mid-show would step the wall clock and
> jump the picture on one machine and not the others. This gets an invariant check (§Verification).

### The core seam

A thin, explicit API on `src/renderer/services/timeline.ts` — the plugin never touches module state:

```ts
setClockRole(r: 'standalone' | 'master' | 'follower'): void
setClockAnchors(a: { showOriginUnixMs; playheadOriginUnixMs; playing; poolKey } | null): void
getClockAnchors(): { showOriginUnixMs: number; playheadOriginUnixMs: number }   // master publishes these
getClockError(): { showErrMs: number; lockedSince: number | null }              // the UI readout
```

`'follower'` skips `fsm.tick()`. **It joins the existing `!external` gate at
[timeline.ts:1020](src/renderer/services/timeline.ts#L1020) so there is ONE predicate, not two** — a second
parallel gate is how the two eventually disagree. Everything else keeps running (decoding, warming,
`sampleAutomation`, the program build), which is exactly why `external` is too coarse to reuse: it disables
all of that.

`playing` still travels through `dispatchTransportIntent`
([timeline.ts:1577](src/renderer/services/timeline.ts#L1577)) so **`App` remains the sole writer** — the
existing invariant, respected rather than worked around.

Renderer-side the plugin reaches this through a narrow `RendererHostServices.clock` service, so
`plugins/sync` imports no core module.

### What follows the clock for free, and what does not

| Content | Time source today | Under sync |
|---|---|---|
| HAP / MP4 **timeline clips** | `clipTime = t - clip.start + clip.inPoint`, frame-exact ([timeline.ts:347](src/renderer/services/timeline.ts#L347); [hapCodec.ts:30](plugins/hap/src/hapCodec.ts#L30), [mp4Decoder.ts:461](plugins/mp4/src/mp4Decoder.ts#L461)) | ✅ locked |
| EFFECT / SHADER surfaces | already ride `showTime` ([surfaceMedia.ts:213](src/renderer/services/surfaceMedia.ts#L213)) | ✅ locked |
| Automation, cues, FSM crossings | ride the playhead | ✅ locked |
| `<video>` **timeline clips** | free-run + a **250 ms** drift deadband ([timeline.ts:289-302](src/renderer/services/timeline.ts#L289)) | ⚠️ ±250 ms |
| **Surface** video / HAP / MP4 (not on a timeline) | **free-running per-window clock — no time coordinate at all** ([contentSource.ts:60](src/renderer/services/contentSource.ts#L60), [hapPlayer.ts:13-27](plugins/hap/src/hapPlayer.ts#L13), [mp4Codec.ts:17-20](plugins/mp4/src/mp4Codec.ts#L17)) | ❌ **drifts, unbounded** |

**The last row is half the feature, not a footnote.** A wall showing a video as *surface content* — an
extremely normal way to use ArtLux — has nothing to correct. Two nodes would drift apart forever. This is
why P3 sits early rather than at the end.

The `<video>` deadband **cannot simply be tightened**: an unconditional per-frame `currentTime` assignment
starves the element and produced black output, which is the entire reason the 250 ms exists and why the
paused threshold differs ([timeline.ts:302-314](src/renderer/services/timeline.ts#L302)). The honest answer
is to steer HAP/MP4 (frame-exact) and **tell the operator** a plain `<video>` layer is not frame-lockable.

### Roles, ownership, placement

Config rides `AppSettings.plugins['sync']`, read via `host.settings.get()` — the show-control pattern:

```
{ enabled, role: 'off' | 'master' | 'master+output' | 'slave',
  showKey, syncPort, nodeName,
  ownedOutputSurfaceIds: string[],   // [] = auto-match by displayLabel
  ownedControllerIds: string[] }     // [] = all
```

**No project-file change and no `shared/protocol.ts` change.** Node identity is *the machine, not the
show* — the same doctrine that removed `settings` from `ProjectData` in P6
([docs/ARCHITECTURE.md:257](../docs/ARCHITECTURE.md)).

**Ownership matters or nodes collide.** `ProjectorOutput` and `Controller` both live in `ProjectData`, so an
identical project on every node makes **every node open every output and blast every Art-Net node** —
doubled traffic and two machines fighting over per-port-address sequence numbers
([artnet.ts:16-17](src/main/transport/artnet.ts#L16)). Hence the two ownership lists, plus a **collision
detector** on the master's node panel keyed `${protocol}|${ip}|${universe}` — the same shape as the shipped
`autopatch-collision-detection` work. (Which default is safe is an open question, §10.)

Projector outputs partly self-select already: an output whose `displayId` does not resolve opens no window
(and, note, **logs nothing about it** — [docs/DEVELOPMENT.md:313](../docs/DEVELOPMENT.md)). But
`displayLabel` collides constantly in the real world ("Generic PnP Monitor" × 4), so an explicit allowlist
is required and auto-match is only the default.

**Placement: a thin core seam + `plugins/sync`** (cross-process, explicit `/main` + `/renderer` barrels like
`ndi` and `show-control`). Per the doctrine, persisted types stay core and only behavior moves — and here
*nothing* is persisted in the project at all.

Inherited constraints, because the **main-side SDK has no contribution seam**: `MainPluginContext` is
`{ipc, window()}` and nothing else ([packages/sdk/src/main.ts:24](packages/sdk/src/main.ts#L24)).
Show-control does not work around this, it **bypasses** it — it imports `node:http` and `electron` directly
and reaches into `../../../src/main/runProfile` with a relative path. `plugins/sync` does the same for
`node:dgram`, and inherits the same limits:

- `ctx.ipc.send` reaches **only the single active window** ([src/main/host/plugins.ts:24](src/main/host/plugins.ts#L24)).
- Main has **no read access to the show model or transport** — every authoritative value round-trips
  through the renderer half.
- Therefore the **renderer** owns config and pushes it down, exactly as show-control does.

## Design / approach — workstreams

### P0 — Network measurement gate  ⚠ *this can close the plan*

`scripts/sync-probe.cjs` — standalone Node, no app, run on two machines: the SNTP exchange at 1 Hz for
5 minutes, reporting offset / delay / jitter distributions and the min-delay filter's stability.

**Kill criteria:**
- **p95 offset jitter > 2 ms** → software frame-lock is not achievable on this network. The answer is
  Quadro Sync II, which is hardware, and this plan stops.
- **A loaded master (rendering 4 outputs) does not answer PONG promptly** → "dedicated master, no outputs"
  becomes the *recommendation* rather than one of three role options.

Do not skip this and do not start P1 without a number. Every performance figure this project has ever
argued from a dev laptop has had to be re-measured — [native-core.md](native-core.md)'s whole Phase 0
exists because its motivating numbers came from an Iris Xe over Parsec.

### P1 — The clock

- The four core functions above in `timeline.ts`; role joins the `fsm.tick` gate.
- A narrow `host.clock` service in `packages/sdk/src/renderer.ts`.
- `plugins/sync` skeleton: main half opens the `dgram` socket, runs discovery + beacon + SNTP, computes the
  filtered offset, and pushes a **clock model** — not per-frame timestamps — to the renderer at ~4 Hz over
  `ctx.ipc`. The renderer half applies anchors locally, per frame. **No per-frame IPC anywhere.**
- **No content or UI changes yet.** Ship a numeric error readout and nothing else.

**Dev harness:** `scripts/sync-master-sim.cjs` / `sync-follower-sim.cjs`, in the
[scripts/lidar-emitter.cjs](../scripts/lidar-emitter.cjs) tradition — a stub peer so one real app can lock
against a fake counterpart on the dev machine. (2026-12-05: **optional now.** The single-instance lock (src/main/index.ts:80) is per user-data dir, so two real instances run on one PC with scratch profiles: the harness the VP tests already use; audit #4.) It was needed because the **single-instance lock**
was thought to block two real instances on one machine, and that lock
exists for exactly the reason this feature must respect: "a watchdog respawn must never run two copies
fighting over the same Art-Net universes and displays."

### P2 — Roles, ownership, status

- A `SettingsSection` (role, `showKey`, port, node name) — the show-control panel is the template.
- A **node list** on the master: discovered nodes, app-version and project-hash match, measured offset,
  lock state, last seen.
- A **StatusBar chip**: `SYNC ▪ LOCKED 0.4ms` / `FREE-RUN 4s` / `NO MASTER` / `VERSION MISMATCH`.
- Output/controller ownership + the collision detector.
- **Free-run**: on beacon loss the follower keeps integrating its own clock and turns the chip amber. On
  the master's return it re-locks by **slewing the offset**, never by a hard re-anchor — a re-anchor is a
  visible jump.
- **Split-brain refusal**: a follower seeing two distinct `masterId`s on its `showKey` refuses to lock and
  says which two. Cheap, and it kills the classic failure of the design the owner chose *not* to build an
  election for.

### P3 — Content that has no clock

The other half of *"the videos must run in sync"*.

- Give surface-level **HAP and MP4** an externally-anchorable origin so their clocks derive from `showTime`
  instead of a private `clockOriginMs` (hapPlayer.ts:16-23, mp4Codec.ts:60-67;
  2026-12-05: the engine inherits this one clock via `hapc`/`clk`, so anchoring it once fixes both paths; audit #6). **This also fixes the same drift that exists
  today between a main window and its own projector windows** — see §10, it may be worth landing alone.
- Plain `<video>` surfaces ([contentSource.ts:60](src/renderer/services/contentSource.ts#L60)) get a
  bounded correction on the timeline-clip pattern, keeping the starvation guard and documenting the
  residual honestly rather than claiming a lock it does not have.
- A **preflight**: *"this project has N free-running surfaces; they will drift between nodes"* — with the
  remedy being "put it on a timeline lane, or use HAP/MP4".

### P4 — Show replication

- **The FSM ticks on the master only.** It is already `!external`-gated and fires at most one transition
  per frame; a node that also ticked would double-advance the show.
- **Scene recall as a scheduled event**: the beacon carries `{recallSeq, recallAtShowTime, fadeSec}`,
  repeated until its time passes. Idempotent by `seq`, loss-tolerant, **no TCP in the show path and no
  round-trip in the critical path** — followers execute when their locked clock crosses the time. This is
  the Watchout/Pixera model and it is why the beacon is state rather than events.
- Transport intents (play/pause/stop/seek/loop) replicate the same way.
- **A network-driven recall must not push undo.** (2026-12-05: satisfied by what exists. A `--broadcast` node records no undo at all, and the master's stacks are capped at 100 in the Show Host; the gate is App.tsx:269/:622-648; audit #10.) Originally: reuse the existing `SHOW_ENGINE` gate in
  `hooks/useHistory.ts` — an unattended six-hour show otherwise leaks an uncapped deep JSON copy of the
  project per automated GO, which is already a known open item in [README.md](README.md).

### P5 — Project distribution

- A `/node/*` route group on the show-control server
  (plugins/show-control/src/server.ts:133-~240; `/pair` :149-156), bearer-authed
  through the **existing PIN pairing** — the master pairs with each node exactly as a tablet does. Gated by
  a separate per-node *"accept updates from master"* toggle, distinct from the existing `locked` flag.
- `GET /node/manifest` → `{projectHash, assets:[{rel, size, sha256}]}`; `POST /node/asset` (streamed write);
  `POST /node/project`; `POST /node/reload` → the existing `relaunchBroadcast()` path.
- Reuse `collectAssetsToFolder` (projectFolder.ts:705) to make the
  master's project self-contained first, and **keep its byte-exact dedup identity** — the comment at
  projectFolder.ts:328-337 records that the old basename+size heuristic
  silently remapped one WAV onto another and reported success: "a silent, self-certifying wrong-asset-on-
  stage. Never weaken this back to a heuristic."
- Master-side **"Update nodes"** with per-node progress and a hash verify.

### P6 — Docs, guards, venue verification

`docs/SYNC.md` (hybrid, with `audience:` markers) + a user-guide chapter + `docs/manifest.json` + the
CLAUDE.md index row. **The documentation gate applies at this point** — usage docs ship in the same commits.

### P7 — Document replication (live edits), for VP render nodes  *(added 2026-12-05)*
Cues and the clock are enough for a fixed show wall. A **VP render node** (vp-ux §12) also needs the operator's live
edits: a screen moved, the world switched, overscan changed. They must reach the wall at edit rate, with the control
PC authoring and the render PC drawing.
- The document's authority is the **Show Host** (src/showhost/index.ts). Every window is already a replica of it, so
  a node's Show Host becomes **one more replica over the network**. The same patch stream travels, carrying the
  master's revision, and the node's renderer and engine follow their local Show Host exactly as they do now. **Never
  hand-patch a node's renderer.**
- Machine-local state never replicates: `AppSettings`, display bindings, the ownership lists. Open question 5 still
  stands.
- **Telemetry back** to the control PC: the main-side `vp` service's poses (`onPose`), health, engine stats and check
  results, one small UDP or HTTP stream per node, ≤ 4 Hz. Plus the **Camera View over NDI**, which the engine already
  sends from its windows.
- **Inputs live on the node:** FreeD and LTC go straight to the render PC (VP Rule 1). The control PC only displays
  the copies.
- Gate: an edit on the control PC reaches the node's output in < 100 ms. Pulling the control PC's cable keeps the node
  rendering its last document from the live tracker (§Requirements 4).

### P8 — LTC chase as an optional shared clock  *(added 2026-12-05)*
Every node and the master read the **same LTC** from one generator (the studio's, or a cheap LTC box). That is a
clock with no SNTP, no master to lose and no network in the path: the broadcast/film way. The engine already decodes
LTC (tc.rs: rate estimate, vari-speed tolerant, :137; ltc.rs: WASAPI capture, `tc_at(instant)`).
- **Chase mode:** the anchors are **derived from timecode** (`playhead = tc − startTC`), with lock, unlock and
  free-run rules, plus a deadband/slew so a timecode glitch never seeks. It is the same "derive, never accumulate"
  discipline as §Finding 2.
- It is optional per node and composes with the network beacon: LTC gives time, the beacon still carries cues and
  documents.
- Also the single-machine **"chase timecode"** mode that virtual-production.md §5.3 wants. One implementation serves
  both.
- Gate: two nodes chasing one generator stay within ±1 frame for an hour, with no network clock at all.

### P9 — Hardware framelock (the answer P0 may force)  *(added 2026-12-05)*
If P0's jitter fails, or for LED walls split over machines, use **NVIDIA Quadro Sync II / RTX PRO Sync** (pro cards
only), driven through **NVAPI**, already a dependency for hardware warp (src/main/nvwarpManager.ts). It joins the
engine's output windows to a swap group/barrier locked to house sync (virtual-production.md §5.1).
- GeForce has no framelock. The UI says "free-run" there, and tests set `ARTLUX_NVWARP_PRETEND`.
- Software lock (P1) still provides the **show time**. Framelock adds the **scanout** phase. They are complementary,
  not alternatives.
- Gate: two nodes' halves of one wall show the same frame at the same scanout line (photo of the seam, as the
  sweeping-bar test).

## ⚠️ Breaking changes (warn loudly)

**None.** This is the unusual case:

- **No `ProjectData` field**, so no `normalize*()` default and no forward/backward incompatibility. The same
  `.artlux` opens on a node, on the master, and on a standalone machine.
- **No `shared/protocol.ts` change** — config rides `AppSettings.plugins['sync']`, which is prefs, not the show.
- **No IPC contract change** — the plugin uses the generic `plugin:<ch>` bridge.
- **No SDK break** — `host.clock` is additive.

The one behavioural change to an existing surface is **P3**, which alters when a surface-level HAP/MP4 clock
re-anchors. That is a fix in its own right (it removes main-window↔projector drift) but it *is* a change to
shipped behaviour and must be verified on a single machine before the network is involved.

## Risk evaluation — 🟠 **Med-high**

- **`timeline.ts` is the most invariant-dense file in the tree.** The seven re-anchor sites, the two-clock
  identity, the `held` derivation that is deliberately *never latched*, the cold-start arm. Adding a third
  clock role touches the same reasoning. **The show-clock reset table
  ([docs/TIMELINE.md:363-386](../docs/TIMELINE.md)) — 20 rows, every transport event × both clocks — is
  the contract**, and this plan does not yet say per row whether the event replicates or is re-derived
  locally. That is the real design risk and it is §10, not an assumption.
- **The failure mode is silent and remote.** A node that locks to the wrong anchor shows a wrong-but-plausible
  picture. It needs a numeric readout from day one, not a boolean "synced" light — the house rule against a
  UI claiming something the engine is not doing.
- **`<video>` and free-running surfaces will not fully lock**, and the plan must say so in the operator docs
  rather than let the wall reveal it.
- **Mitigated by:** P0 as a real gate; P1 shipping *only* a readout; nothing persisted; and the fact that
  `role: 'off'` is byte-identical to today.

## Migration & back-compat

Nothing to migrate. `role: 'off'` (the default, and the value for any machine that never opens the settings
section) makes every code path identical to the current build. A project authored with sync in mind opens
normally on a single machine — the ownership lists live in prefs, so a lone machine simply owns everything.

## Verification (repo patterns — no unit runner)

- **P0:** `scripts/sync-probe.cjs` on two machines. A distribution, not an average.
- **P1:** the stub peers, then p50/p95/max `showErrMs` off the readout over an hour.
- **Invariant checks** to add to `scripts/verify-invariants.cjs` — each encodes a specific way this breaks:
  1. The sync path never calls `Date.now()` — a wall-clock step would jump the show.
  2. A follower never assigns `playhead`/`showTime` directly; it only sets anchors.
  3. Network transport goes through `dispatchTransportIntent` — `App` stays the sole writer of `playing`.
  4. `fsm.tick()` has exactly one role predicate, not a second parallel gate.
  5. A network-driven recall does not push undo.
- **Venue verification** — this needs two machines and cannot be faked:
  - A full-screen **sweeping-bar sync test pattern**. Misalignment shows at the seam *between machines* and
    is visible to the eye; a high-frame-rate phone capture of the seam is the acceptance artefact.
  - Then a real show: `electron . --broadcast --built-renderer --project=<abs path>` per node. **`--broadcast`,
    not `--headless`** — headless opens no projector windows, by design
    ([README.md](README.md) → scope boundary).
  - Art-Net captured with a `dgram` listener **per node** to prove neither is doubling universes. Two traps
    already recorded in [docs/DEVELOPMENT.md:250-256](../docs/DEVELOPMENT.md): the Art-Net ID is
    `'Art-Net\0'` (a trailing *space* matches nothing), and the listener must not bind 6454 — the app's own
    Art-Net input socket owns it.
  - Pull the master's cable: confirm free-run, then a **silent** re-lock with no visible seek.

## Effort & phasing — **L**

P0 is hours (and may end it). P1–P2 are the substance. P3 is small but touches three plugins. P4 is small
if P1 is right. P5 is self-contained. P6 is the documentation gate. **P0 → P1 → P3 → P2 → P4 → P5 → P6** is
the suggested order: P3 before P2 because a locked clock driving unlocked content is a demo that lies.

**2026-12-05 — the order with the VP control/render split in it** (vp-ux.md §12 R0–R4 map onto this plan):
- **Before anything: fix docs/TIMELINE.md row 17 and :473** (audit #11), so the contract this plan reads is true.
- **P0 = R0.** Measure on the stage LAN and on the A6000 + a second PC.
- **P1** is smaller now: the anchor already exists (`TransportAnchor`). Build the network beacon and the offset model,
  then apply the anchor through the existing seam.
- **P3** (surface clocks). Then **P7 = R1/R2** (document replication + telemetry: what a VP render node needs first),
  then **P2** (roles, ownership, status), then **P4/P5**.
- **P8** (LTC chase) can be built any time after P1, and also serves VP single-machine chase.
- **P9** (framelock) when a Sync card is in hand (VP4, R4).
- **P6** (docs) ships in the same commits as each phase (the documentation rule).

The dev harness is **two real instances on one PC** (audit #4), not stubs.

## Open questions / decisions

1. **Which rows of the show-clock reset table replicate, and which are re-derived locally?** All 20 need a
   decision (docs/TIMELINE.md:442-463; **fix row 17 and :473 first**, audit #11). The suspicious ones are row 4 (a recall preserves `showTime`), rows 7/8 (which loop wrap moves
   which clock) and row 17 (mirrors compute no show clock at all — and a node is not a mirror).
2. **Does the Art-Net send need cross-machine phase alignment?** (2026-12-05: the engine's sender, native/output-engine/src/core.rs:130-185,
   sends **when a frame arrives**; its fps timeout only drives keep-alive. So the wire follows the renderer's frame
   loop; audit #7.) There is still no external clock hook and no PLL. At 30 Hz a half-frame offset is 16 ms — probably invisible on
   LEDs, possibly not on a fast chase spanning machines. **Measure it; do not add the hook on speculation.**
3. **`ownedControllerIds` default: permissive-with-a-warning, or restrictive-and-silent?** Permissive risks
   two nodes on one universe; restrictive risks a node that silently outputs nothing. Neither is obviously
   right and the house rule ("the UI must not claim something the engine is not doing") cuts both ways.
4. **Should P3 land on its own, regardless of whether sync is ever built?** Anchoring surface HAP/MP4 clocks
   to `showTime` fixes real single-machine drift between a main window and its projector windows, and it is
   the unbuilt half of [projector-blend-preview.md](projector-blend-preview.md)'s phase-lock idea. It may be
   worth doing even if P0 closes this plan.
5. **`AppSettings` does not travel with the project** — so display bindings, output device config and GPU
   settings are per-node and must be commissioned per machine. Should the master be able to push a *prefs
   subset* too, or is that a footgun?
6. **Does a node need its own `showKey` UI at all**, or should pairing over HTTP (P5) also hand it the key?
7. *(2026-12-05)* **Which clock wins when a node has both LTC (P8) and the network beacon (P1)?** The
   recommendation is LTC for time when locked, beacon for cues and documents, and beacon time only as the fallback,
   with the switch shown on the status chip.
8. *(2026-12-05)* **Where does DMX/lighting output live in a VP split:** on the control PC (with the operator) or on
   the render PC (next to the picture, one clock)? It decides P2's ownership defaults for VP stages.
9. *(2026-12-05)* **Headless with the engine on:** does `--headless` open engine output windows (App.tsx:4993 has no
   headless check)? Verify on the packaged app; a node uses `--broadcast` regardless (audit #9).
