# ArtLux — NDI (network video)

NDI® lets ArtLux **receive** a network video stream as a Surface's content, and **send** each
projector output as its own NDI source for other software (Resolume, OBS, vMix, media servers,
recorders). It's the cross-platform, network counterpart to the local-GPU pair,
[Spout](SPOUT.md) on Windows and [Syphon](SYPHON.md) on macOS. Added in **v0.7.0**.

Shipped as the first-party plugin **`@artlux/plugin-ndi`** (see [PLUGINS.md](PLUGINS.md)):
cross-process, with a main-side native manager (`/main`) and a renderer receive/content source
(`/renderer`); its code lives under `plugins/ndi/src/` (the native addon stays in `native/ndi`).

NDI® is a registered trademark of Vizrt NDI AB.

---

## For users — installation & use

### 1. Install the NDI Runtime (one time)
**On macOS there is nothing to install**: ArtLux Show carries NDI's own library inside the app. It needs
**macOS 13 or later** — NDI's library is built for it; on macOS 12 ArtLux runs without NDI. The first
time NDI looks for sources, macOS asks whether ArtLux may **find devices on your local network** —
answer **Allow**, or the source list stays empty (see [Troubleshooting](#on-a-mac-the-list-is-empty-and-macos-never-asked)).

On Windows and Linux, the NDI runtime library is provided by Vizrt (free). The Windows installer installs
it for you; otherwise install either:

- **NDI Tools** — <https://ndi.video/tools/> (recommended: also gives **Studio Monitor** to view
  output and **Test Patterns** to generate a test source), or
- **NDI Runtime** only — the minimal runtime.

On Windows, `winget install NDI.NDITools` (or `NDI.NDIRuntime`) works too.

Without it, ArtLux shows an **“Install NDI Tools”** hint where NDI is used and disables NDI gracefully —
the rest of the app is unaffected.

### 2. Receive an NDI stream onto a Surface
1. Select a Surface → Inspector → **Content** → **NDI**.
2. Pick a source from the dropdown (refresh ↻ to re-scan), or leave **First source**.
3. The stream drives the surface (and any fixtures sampling it).

### 2b. Different NDI streams on different layers
Several NDI streams can play at once. On the timeline, right-click an empty part of a layer ▸ **NDI**,
select the clip and pick its stream in the content inspector; put a second NDI clip on another layer and
pick a different stream. Both play, stacked like any other layers — the top layer is in front. The same
works across surfaces: each surface can watch its own stream.

- Layers and surfaces that pick the **same** stream share one connection to it.
- Each different stream is its own network connection and its own decode, so every extra stream costs
  bandwidth and processor time. Prefer a few streams at the size you need over many full-HD ones.
- A stream that is not on the network yet is retried every 2 s, so boot order does not matter.

### 3. Send a projector output as NDI
1. Open **Outputs**, enable a surface on a display (so its projector window is live).
2. Open the row's **gear** → tick **Send as NDI**.
3. The warped output is published as **“ArtLux — <surface name>”** at up to 1920×1080, ~30 fps. Confirm in
   **NDI Studio Monitor** / your receiver. NDI streams you *receive* are also used at up to 1920×1080 —
   a larger stream (4K) is scaled down to full HD; a smaller one is used as it is.
4. On Windows (the native engine), a **windowed** output (no display, for a machine with one screen) sends
   **exactly 1920×1080** whatever size its window is: the window is only your monitor of the stream, and shows it scaled to fit. The
   picture fills the frame, so give the surface a 16:9 shape if the stream should not look stretched.

> An output **rendering from a calibrated projector** used to publish black here. It now carries the
> picture — but only once the output has a residual warp, because that is what puts the calibrated
> render through the stage NDI captures from. See
> [Finalising the mapping](user-guide/10-calibration.md#finalising-the-mapping--nudging-a-calibrated-output).

---

<!-- audience:contributor -->

## For developers — build & maintenance

The real NDI addon (`native/ndi/ndi.node`) is **committed as a prebuilt** (Windows x64), built once
against the gated NDI 6 SDK — so **CI and end users never need the SDK**. You only rebuild it when
`native/ndi/src/` changes.

### Toolchain to rebuild the addon (Windows)
1. **NDI 6 SDK** — <https://ndi.video/for-developers/ndi-sdk/> (free, short form). Installs to
   `C:\Program Files\NDI\NDI 6 SDK` and sets `NDI_SDK_DIR`. Provides the headers + import lib that
   `grafton-ndi` links.
2. **LLVM** (libclang, for `grafton-ndi`'s bindgen) — `winget install LLVM.LLVM`. Set
   `LIBCLANG_PATH` to `C:\Program Files\LLVM\bin` when building.
3. **NDI Runtime** (to run/test) — `winget install NDI.NDITools`.

### Rebuild + commit
```bash
# with NDI_SDK_DIR set (by the SDK installer) and LIBCLANG_PATH pointing at LLVM\bin
LIBCLANG_PATH="/c/Program Files/LLVM/bin" npm run build:ndi
git add native/ndi/ndi.node && git commit -m "build(ndi): refresh prebuilt addon"
```
`build:ndi` = `cargo build --release --features ndi` → `scripts/copy-ndi.cjs` copies the dll to the
committed `native/ndi/ndi.node`. (Default `npm run build:native` does **not** build the NDI crate, so
it never overwrites the prebuilt; the `ndi` cargo feature is off by default → stubs, so SDK-less
machines still compile the crate.)

### Live test (NDI Tools)
- Launch **Test Patterns** (an NDI source), then with the NDI runtime dir on PATH:
  ```bash
  PATH="/c/Program Files/NDI/NDI 6 Runtime/v6:$PATH" node -e "
    const ndi=require('./native/ndi/ndi.node');
    console.log(ndi.runtimeAvailable(), ndi.listSources());"
  ```
  Expect `true ["… (Test Pattern)"]`; `recvFrame()` returns an RGBA frame of at most 1920×1080. `sendCreate`+`sendFrame`
  publishes a source visible in **Studio Monitor**. (Validated against NDI 6 Tools.)

---

## Architecture

- **Native addon** `native/ndi/` (napi-rs, mirrors `spout-receiver`): `runtimeAvailable`,
  `cpuSupported`, `listSources`, `recvConnect/recvDisconnect/recvFrame`,
  `sendCreate/sendFrame/sendDestroy`, `setRecvCap`. Real impl via **grafton-ndi** behind the `ndi`
  cargo feature; stubs otherwise. `recvFrame` downscales to a runtime cap (≤1920×1080 default since
  2026-12-20 — it was ≤1280×720 outside Broadcast; main also sets it via `setRecvCap` at start, for an older addon).
- **Main** `plugins/ndi/src/ndiManager.ts` (`@artlux/plugin-ndi/main`): loads `ndi.node` (graceful if absent),
  one receiver **per stream** (keyed by the stream name; `recvOpen/recvClose/recvFrameOf`), one 60 Hz
  poll that drains every receiver without blocking, multi-instance send. Connects go through one
  long-lived `Finder` instead of a fresh 2 s discovery each time. An older `ndi.node` without the keyed
  exports falls back to the single receiver (last stream asked for wins) and logs it once. **`ensureNdiOnPath()`** prepends the NDI runtime dir
  (`NDI_RUNTIME_DIR_V6` + known fallbacks) so the linked `Processing.NDI.Lib.x64.dll` is found before
  `require`. IPC: `NDI_AVAILABLE/LIST/CONFIGURE/FRAME` (receive) + `NDI_SEND_CONFIGURE/NDI_SEND_FRAME`.
- **Receive (renderer)**: `plugins/ndi/src/ndiReceiver.ts` → `getNdiCanvas(name)`, one canvas per stream;
  `ndiContentSource` refcounts consumers (surfaces, timeline clips) per stream name, so two layers on
  different streams each get a receiver (`SourceType.NDI`, `SurfaceContent.ndiName`). NDI is therefore
  not in the timeline's live-source conflict badge (Spout/Syphon still are).
- **Send (renderer)**: per-output `ProjectorOutput.ndiSend`; the projector window's
  `ProjectorGL.captureRGBA()` reads back the warped result (≤1920×1080 in every mode; Y-flipped) → `sendNdiFrame` IPC →
  `ndiManager`. App reconciles senders (named `ArtLux — <surface>`); `before-quit` tears them down.

### Known weakness — a receive that gets no frames is silent
A connect now goes through one long-lived finder (a lookup, then at most a 300 ms wait; 1.5 s the very
first time), and a source that is not there yet is retried every 2 s. What is still not reported back to
the renderer is the difference between *not found yet* and *connected, but no frames* (VPN, firewall):
`recvFrameOf` just keeps returning nothing, and both show up as "No signal". Measured with a standalone
probe against a phone sender: 0 frames arrived with the VPN on. If this is ever hardened: report that
state to the source picker.

### Packaging
`win.extraResources` ships `native/ndi/ndi.node` (the committed Windows prebuilt) and the NDI Runtime
installer, which `build/installer.nsh` runs silently.

**macOS (from v0.35.1) is built in CI, never committed.** Until then NDI did not exist on a Mac: the only
`ndi.node` was the Windows one. The macOS job installs the **NDI SDK for Apple** (its `.pkg` from
`downloads.ndi.tv`, signature checked), builds with `--features ndi`, and
[`scripts/stage-ndi-macos.cjs`](../scripts/stage-ndi-macos.cjs) puts `ndi.node` and `libndi.dylib` in
`native/ndi/macos/` — the library path rewritten to `@rpath/libndi.dylib`, an `@loader_path` rpath
(`native/ndi/build.rs`), both re-signed — then **loads it and fails the job unless `runtimeAvailable()`
is true**. `mac.extraResources` ships both into `Contents/Resources`. `mac.extendInfo` declares
`NSLocalNetworkUsageDescription` and `NSBonjourServices: _ndi._tcp`: on macOS 15 and later, without them
Bonjour silently returns no sources. ArtLux Calibrator leaves NDI out on every platform
(`scripts/package-app.cjs`). `verify:invariants` guards each of these links.

To build it on a Mac by hand: install the NDI SDK for Apple, then
`cargo build --release --features ndi --manifest-path native/ndi/Cargo.toml && node scripts/stage-ndi-macos.cjs`.

<!-- audience:operator -->

## Troubleshooting

### The sources list is empty, or a source you can see elsewhere is missing

This is a **network** problem far more often than an ArtLux one, and the reason is how NDI finds things:
discovery is **mDNS**, which is a link-local protocol. ArtLux asks the NDI runtime for whatever it can
see and has no discovery settings of its own — so every fix below is made in the network or in NDI's own
tools, not in ArtLux.

- **The two machines are on different subnets or VLANs.** mDNS does not route, so neither machine will
  ever see the other, however good the link is. Put them on the same subnet, or run an **NDI Discovery
  Server** and point both machines at it in **NDI Access Manager** — the runtime honours that, and ArtLux
  inherits it with no configuration.
- **A managed switch is filtering multicast.** IGMP snooping without a querier, or a "block multicast"
  policy, silently drops mDNS while unicast traffic keeps working perfectly — so the network looks fine
  and only discovery is broken.
- **The firewall is blocking it on the profile in use.** Windows applies rules per network profile, so an
  interface that flips from *Private* to *Public* — which a re-plugged venue switch can cause — takes the
  allow rule with it. Check the rule against the profile the adapter is actually on.
- **Wi-Fi.** Discovery may work and video will not. A 1080p60 NDI stream is on the order of 100–150 Mbps
  and intolerant of jitter. Use wired gigabit for anything you intend to project.
- **The source announced itself late.** A scan waits one second. A device still booting can miss it —
  re-open the list before concluding it is absent.

Confirm the network half independently before suspecting ArtLux: if **NDI Studio Monitor** on the same
machine cannot see the source either, nothing in this app will change that.

### On a Mac, the list is empty and macOS never asked

macOS 15 and later only lets an app look for devices on the local network after you allow it. ArtLux asks
the first time NDI searches; if that was answered **Don't Allow**, every search comes back empty without
any error. Open **System Settings ▸ Privacy & Security ▸ Local Network**, turn **ArtLux Show** on, and quit
and reopen it. If ArtLux is not in that list at all, it has not searched yet: open an NDI source picker
once, and answer the question when it appears.

On an ArtLux older than **v0.35.1**, NDI does not exist on a Mac at all — update.

### The source is in the list, but the surface says "No signal"

Finding a source and receiving its video are two separate steps, and they can fail separately. Seeing
the name in the list only proves discovery worked.

- **A VPN is on.** This is the first thing to check. Discovery can still find the sender, so the source
  is listed, but the video connection goes out through the VPN adapter and never reaches the sender. The
  surface stays black and nothing tells you why. Turn the VPN off (or exclude the local network from it)
  and pick the source again. Seen on 2026-09-14 with a phone camera sender: listed, connected, and zero
  frames until the VPN went off.
- **Connecting missed the source.** Picking a source starts a fresh search for that name, and the search
  gives up after about two seconds. A sender on Wi-Fi, such as a phone, can answer too late. **ArtLux
  does not retry and does not show an error**, so the surface just stays on "No signal". Pick
  **First source**, then pick the named source again to make it retry.
- **The firewall allows discovery but not video.** Discovery and video use different ports, so allowing
  one does not allow the other. The checks under the previous heading apply here too.

If **NDI Studio Monitor** on the same machine shows the picture while ArtLux stays black with the VPN
off, then the problem is in ArtLux.

### Runtime and build

- **“NDI runtime not found” in the app** → install NDI Tools/Runtime; the addon links
  `Processing.NDI.Lib.x64.dll`, found via `NDI_RUNTIME_DIR_V6`.
- **`runtimeAvailable` false in a script** → the NDI DLL isn't on the process PATH; add
  `C:\Program Files\NDI\NDI 6 Runtime\v6` (the app does this automatically via `ensureNdiOnPath`).
- **Rebuild fails “NDI header not found”** → install the NDI 6 SDK (`NDI_SDK_DIR`).
- **Rebuild fails “Unable to find libclang”** → install LLVM + set `LIBCLANG_PATH`.
