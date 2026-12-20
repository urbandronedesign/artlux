# 12. Preferences & monitoring

## Preferences

Open from the title‑bar **Preferences** icon, **File ▸ Preferences…**, or **Ctrl/Cmd+,**.

Preferences has two columns. The **left column lists every topic**, grouped under Interface, Output,
Media, Control & tracking and System — a plugin's own settings sit with the core ones, in the group they
belong to. **Click a topic and the right column shows only its parameters.** Preferences reopens on the
topic you last looked at.

- **Search settings** (top of the left column) narrows the list to the topics that mention every word you
  type — a parameter's name or its note counts, not just the topic's title — and jumps to the first
  matching parameter, ringing it for a moment. Clear the field to see every topic again.
- **In a narrow window** (Preferences opened in a window of its own, made small) the topic list becomes a
  picker above the parameters.

![The Preferences panel](images/14-preferences.png)
*Preferences: DMX Output, Engine, and OSC / Tracking sections.*

**DMX Output** — the global output defaults:

- **Protocol** — Art‑Net or sACN.
- **Output enabled** — master on/off for network output.
- **Target IP** / **Port** — where packets go (Art‑Net default port 6454).
- **Broadcast / multicast**.
- **Discover devices** — scan the network for Art‑Net nodes.

**Engine** — the output loop:

- **Native output engine** *(Windows)* — on by default: ArtLux draws your output (LED pixels, light fixtures,
  projector outputs) in its own native engine. Turn it off to have ArtLux draw the output itself, as releases
  before the engine did — your way back if a show looks or behaves differently on this machine. The switch takes
  effect at the **next start**, never mid-show; the line beside it says what is running now. While it is on and
  the engine cannot run at all, ArtLux draws the output itself so the show keeps going, and the machine log says
  why. A projector you are calibrating is drawn by ArtLux's own window while the session is open.

- **FPS** — output frame rate (what goes on the wire).
- **Engine rate (fps)** — how often a new frame is *made*: composited, sampled for your fixtures and
  published. Default **60 with the native engine** (Windows), **30 without it**. A value you type replaces
  the default on this computer.

  **With the native engine, keep it at 60 or above.** A film's frame is only picked on an engine tick, so
  below the film's own rate frames are shown twice: at 30, a 25 fps or 24 fps film judders all the time, and
  a 60 fps film loses every other frame. Measured on a heavy 3D scene, 60 cost the editor nothing over 30.

  **Higher is not always smoother.** Lowering it measurably smoothed heavy video: on a 1080p60 HAP show
  looping every 14 seconds, running uncapped missed **19%** of frames — bunched into the moment after
  each loop — while a setting of 25 missed **0.27%** and every scene cut was clean. *Why* is not fully
  established: the engine simply does less work each second, which seems to leave video room to arrive
  in time. (Earlier versions of this page said each engine tick asks the video for its frame. For HAP
  video that is not the case — it is asked at the display's rate whatever this is set to.)

  **The rate snaps to your display.** A frame can only be made when the display refreshes, so you get
  the display's refresh divided by a whole number, not exactly the number you type. On a **60 Hz**
  display: 59 and above gives **60**, 30–58 gives **30**, 20–29 gives **20**, 15–19 gives **15**. So on a
  60 Hz display, **25 actually runs at 20** — choose 30 or 60 there. On a 120 Hz display you get 120,
  60, 40, 30, 24 and so on.

  It is **not** the Art‑Net rate: the wire keeps running at **FPS** above, re-sending the last frame, so
  a slower engine never starves a node — only new pixel data arrives less often. Lower it if heavy video
  stutters; raise it on a fast machine. It is a property of *this computer*, not of the show, so it does
  not travel with a project.
- **Keep‑alive** — keep streaming unchanged universes.
- **Synchronous output (ArtSync)** — synchronized universe release.
- **Gamma** — global output gamma (1.0–3.0).

**OSC / Tracking** — external control + LiDAR:

- **OSC receive** — enable the listener.
- **Listen port** / **Bind addr…** — where to listen (pick a NIC or *All interfaces*).
- **Control prefix** — the OSC address namespace (e.g. `/artlux`).
- **State trigger senders** — the devices allowed to move the state machine with their own OSC
  addresses. Each one has a name, an IP and an optional source port (blank means any port).
  **Seen recently** lists the `IP:port` traffic actually arriving from. Click one to add it. See
  [Trigger it from OSC](14-show-state-machine.md#trigger-it-from-osc).

See [OSC.md](../OSC.md) for the full address map.

**Audio** — the output device and the spatial rig (only when the native audio engine is built):

- **Output device** — a dropdown **grouped by driver type**. On Windows the same interface appears under
  *Windows Audio* (shared — routes through the Windows mixer, usually stereo) **and** *Windows Audio
  (Exclusive Mode)* — pick **Exclusive Mode** for a multichannel rig; it hands ArtLux the card's discrete
  outputs. **Sample rate** and **buffer size** pin the device; the *Open:* line reports what was **actually**
  opened (a stereo card asked for 8 channels reports 2 back). **Reconnect** re-opens the named device after
  a cable bump.
- **Spatial output** — *Binaural* (headphones, HRTF) or *Speaker layout* (a real array: quad, 5.1, 7.1,
  octagon, cube…).
- **Speaker check** *(speaker mode)* — **click** a speaker to hear a repeating blip from exactly that output, and
  set which device **channel** each speaker is wired to. This is how you commission a ring whose speakers
  aren't cabled 1:1 — see the walkthrough in [chapter 7 ▸ Commissioning a speaker rig](07-audio.md).
- **Meters** — a live per-channel level meter.

These settings are **per-machine** (they describe this computer's sound card), so they are stored in
Preferences, not in the project — opening a show never re-patches the venue's audio. See
[AUDIO.md ▸ Devices and speakers](../AUDIO.md) for the reference.

**GPU rendering** — what this machine's graphics hardware is doing, and what to give up when it can't
keep up. Like Audio, these are **per-machine** and never travel inside a project:

- **Active backend** — which pixel-mapping path is live. **WebGPU (compute)** is the real one. **WebGL
  (fallback)** is a reduced mode: it samples the whole composite rather than each surface's own pixels,
  so overlapping surfaces are approximated and effects are ignored. If you see it on a machine that is
  meant to run a show, the graphics driver is the thing to fix — see [chapter 17 ▸ Installing](17-installing.md).
- **Test WebGPU support** — probes the adapter and names it. Use it to tell "no WebGPU on this machine"
  apart from "WebGPU exists but something else went wrong".
- **Force WebGL fallback** — deliberately run the reduced path on a machine that has WebGPU, to see what
  an underpowered venue PC will show. Takes effect on the next reload (**Ctrl+R**); the Stage displays a
  banner the whole time it is active, so you cannot leave it on by accident.
- **3D render scale** — the resolution the 3D Scene viewport renders at, applied live. **This is the
  first thing to lower when the 3D view is slow**: cost scales with the square, so `0.5×` is a quarter
  of the pixels. It affects only the 3D preview — never the projector outputs, never what goes on the
  wire. See [chapter 9 ▸ Making this viewport cheap](09-3d-scene.md).
- **3D frame rate** — a ceiling on how often the 3D Scene viewport redraws, applied live. Try it when
  the render scale did not help: that means whole frames are expensive rather than pixels. **Capping the
  preview never slows the show** — mapping, LED sampling and Art-Net run in the frame engine at the
  engine FPS regardless — it only stops the preview taking GPU time from the output. Whether that buys
  anything depends on the machine; watch the **FPS** readout in the status bar and keep the setting only
  if it moves.
- **3D Scene on WebGPU** — **on by default.** Renders the 3D Scene viewport with WebGPU instead of the
  older WebGL path; measured here at **60 fps against 32**, with WebGL leaving the graphics processor
  saturated on a scene of two venue screens. Takes effect on the next reload (**Ctrl+R**). The viewport
  badges itself whenever it is *not* on WebGPU — turned off deliberately, or fallen back because this
  machine has no usable adapter. This is the *preview* only — unrelated to **Active backend** above,
  which is the pixel-mapping engine and has always been WebGPU.

---

## DMX Monitor

The **DMX Monitor** dock tab shows the **live, per‑fixture pixel output** — exactly what's going on the
wire.

![The DMX Monitor](images/07-dmx-monitor.png)
*The DMX Monitor: totals (Fixtures / Channels / Universes) and a live color strip per fixture. The **LIVE** badge is lit while output runs.*

Use it to confirm output is flowing, channel counts are what you expect, and color order is right
(the strip should show the colors you intend). In the demo: 2 fixtures, 1264 channels, 3 universes.

It can open in a window of its own (**Open in new window** in its header) — beside the rig, on another
screen. There it still shows exactly what the editor sends. So can **Performance** (the editor's numbers,
wherever it is drawn) and **Timing**.

---

## OSC Monitor

**View ▸ OSC Monitor…** (**Ctrl/Cmd+Shift+M**) opens a sniffer for the incoming OSC / LiDAR feed.

![The OSC Monitor](images/15-osc-monitor.png)
*The OSC Monitor: rate (msg/s), address count and active blob count, a per‑address table (Hz / Count / Last value), Pause / Clear / Raw log, and an address filter.*

If it reads *"OSC receive is off"*, enable it in **Preferences ▸ OSC / Tracking**. This is the first
place to look when tracking content or external control isn't responding.

---

## Health metrics (Prometheus & Grafana)

ArtLux can publish live health metrics — output FPS, packets/sec, active universes, CPU, memory — for a
dashboard, on this machine or another on the network. It's cheap on the show machine: ArtLux only
exposes a tiny text page at `http://127.0.0.1:9464/metrics`; **Prometheus** scrapes it and **Grafana**
draws the dashboard.

- **Disable / move it:** loopback‑only by default. `ARTLUX_METRICS=0` disables it;
  `ARTLUX_METRICS_HOST=0.0.0.0` lets another machine/Docker read it; `ARTLUX_METRICS_PORT` changes the
  port (default `9464`).
- **Dashboard:** open Grafana (default `http://localhost:3001`, `admin`/`admin`) and pick the **ArtLux**
  dashboard; `artlux_output_up` reads **LIVE** while output runs.

Full setup (Docker one‑liner, native path, ready‑made dashboard) is in [MONITORING.md](../MONITORING.md).

➡ Next: [Tracking (LiDAR · camera · Augmenta)](13-tracking.md)
