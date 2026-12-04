# Virtual production — tracked cameras

A **tracked camera** is a real cinema camera whose position and aim reach ArtLux live, so the 3D scene can be seen
from where the camera stands. VP1 brings the tracking in: a VIVE Mars Rover (or any tracker that sends **FreeD** over
UDP) is added to the project, its pose is read by the native engine, and the camera and its field of view move in
the editor's 3D view as the real one moves. Rendering the wall from that camera (the inner frustum) is a later step
([plans/virtual-production.md](../plans/virtual-production.md)).

**Tracking needs the native engine.** The engine opens the tracker's UDP port and reads every packet itself; the
editor only shows a copy. On macOS and Linux, and on a Windows machine where the engine is switched off in
**Preferences**, nothing listens: the cameras stay in the project, the Virtual Production context says why they are
not moving, and they start working on the next machine that runs the engine.

## Connect a VIVE Mars

1. **Find this computer's IP address** on the network the Mars is on (`ipconfig` in a command prompt — the IPv4
   address of that network adapter). The Mars and this PC must be on the same subnet.
2. **In the Mars web console**, set **FreeD output** for the Rover you are using, with the destination this
   computer's IP and a UDP port. Use **40000** for the first camera (ArtLux's default), 40001 for the second, and so
   on — one port per Rover. Leave the camera ID as the Mars sets it.
3. **Let UDP in through the firewall** for `artlux-engine.exe` on that port. If Windows asks when the engine first
   opens the port, allow it on the network you are on (Private); if it did not ask, or you said no, add an inbound rule for UDP on that port in
   **Windows Defender Firewall ▸ Advanced settings ▸ Inbound Rules**. A blocked port looks exactly like an unplugged
   tracker: nothing arrives.
4. **In ArtLux**, open the **Virtual Production** context from the rail and press **Add camera**. The new camera
   listens on the next free port starting at 40000; change **UDP port** if the Mars sends somewhere else.
5. **Check it is receiving.** In the camera list a camera is drawn with a status dot:

   | Dot | Meaning |
   |---|---|
   | green | poses are arriving (the rate in Hz is beside it) |
   | amber | the camera has received before, but nothing fresh for 0.5 s — the tracker stopped, the network dropped, or the engine is restarting |
   | grey | nothing has ever arrived on this port |

   The selected camera's panel shows the rate (a Mars sends at the video rate, typically 24–60 Hz), the **age** of
   the last pose in ms, the count of **bad packets** (wrong size or checksum — a non-zero count that keeps rising
   means something other than FreeD is sending to that port), and the live position and pan / tilt / roll.
6. **Check the axes.** Walk the camera forward, up and to the side, and pan it left: the camera in the 3D view must
   move the same way. **Axes** picks the convention the tracker speaks:

   | Axes | Use for |
   |---|---|
   | VIVE Mars (default) | a Mars Rover sending FreeD |
   | FreeD, Z up | a generic FreeD source that uses Z as the vertical axis |
   | Unreal (Z up, cm) | a source set up for Unreal Engine's convention |
   | Custom | anything else — the axis mapping is stored with the camera |

   If the camera moves the right way but in the wrong place, set **Stage origin → scene**: the offset (scene
   units), rotation (pan / tilt / roll in degrees) and scale that put the tracker's floor origin where it is in the
   venue model.

## The camera's settings

| Setting | What it does | Default |
|---|---|---|
| UDP port | the port the engine listens on for this camera (1–65535) | 40000, then the next free one |
| FreeD camera ID | only packets with this ID are used; −1 accepts any | −1 (any) |
| Axes | the tracker's axis convention (above) | VIVE Mars |
| Delay (ms) | the pose is read this far in the past, to line tracking up with a camera's video delay (0–500 ms) | 0 |
| Predict (ms) | the pose is extrapolated this far ahead, to hide render lag (0–200 ms) | 0 |
| Filter | **None**, or **One-euro** (smooths jitter when still, follows fast moves); **Min cutoff** (Hz) lowers jitter, **Beta** reduces lag on fast moves | None (1 Hz, 0.007) |
| Horizontal FOV ° | the lens's horizontal field of view — VP1 has no lens encoders, so the lens is fixed (1–170°) | 50° |
| Sensor width / height (mm) | the sensor's size; its aspect shapes the frustum drawn in the 3D view | 24.89 × 18.66 (Super 35) |
| Stage origin → scene | offset, rotation and scale from the tracker's origin to the venue's | none |
| Tracker → lens (nodal) | offset and rotation from the tracker puck to the lens's entrance pupil | none |

The cameras are saved with the project. A project with no tracked camera saves exactly as before, and an older
ArtLux opens a project that has them and ignores them.

## In the 3D view

Each tracked camera is drawn as a small body with its **frustum** — the four edges of what the lens sees, with a tick
on the top edge so a rolled camera reads as rolled. It follows the live pose in every context, not only Virtual
Production. A camera that is not receiving is drawn dimmed — at its stage origin if it has never received. The
selected camera is drawn in the accent colour.

## Testing without a Mars

`scripts/vp-freed-send.cjs` sends FreeD from the command line: a synthetic camera walking a 2 m circle at 1.6 m
height, turning to face the origin, with every field moving — or a replay of a real Mars recording.

```bash
node scripts/vp-freed-send.cjs                               # synthetic, 50 Hz, to 127.0.0.1:40000
node scripts/vp-freed-send.cjs --to 127.0.0.1:40001 --fps 25 # another port, another rate
node scripts/vp-freed-send.cjs --replay take.freed.jsonl --loop
```

Add a camera on the same port and it turns green. Recordings come from `scripts/vp-freed-logger.cjs`, run on the
machine the Mars sends to (with ArtLux closed, since only one program can listen on a port).

## When it does not move

| Symptom | Cause |
|---|---|
| The context says tracking needs the native engine | the engine is off on this machine (macOS / Linux, or **Preferences** switched it off) — the reason is printed |
| Grey dot, nothing ever arrives | the Mars sends to another IP or port, the firewall blocks UDP in, or another program holds the port |
| Bad packets keep rising | something that is not FreeD sends to this port |
| Green dot, camera moves the wrong way | wrong **Axes**, or the stage rotation is off |
| Green dot, camera in the wrong place or wrong size | **Stage origin → scene** offset or scale |

<!-- audience:contributor -->
## How it is built

- **Persisted types** are core: `TrackedCamera`, `LensProfile` and `VpProjectData` in `shared/protocol.ts`,
  stored as the optional `ProjectData.vp` (a doc slice `vp` in `src/renderer/state/docStore.ts`, written by
  `App.buildProjectData` only when it holds a camera or a lens). `fovDeg` + `sensor` are the VP1 fixed-lens fallback.
- **`plugins/virtual-production`** is cross-process (`/main` + `/renderer` barrels, `sideEffects: false`). The main
  half is a relay: `plugin:vp:configure` → `engineHost.noteVp` → the engine's `{"type":"vp","cameras":[…]}`
  (kept and re-sent on every engine `hello`, like `scene3d`); the engine's `vpPose` line → `engineHost.onVpPose`
  (held to ≤30 Hz) → `plugin:vp:pose`; `plugin:vp:status` answers from `engineHost.vpStatus()`. The host lends
  these through `MainPluginContext.vp` (packages/sdk/src/main.ts) and the document through
  `RendererHostServices.vp`.
- **The engine owns FreeD** (`engine/…/trackin.rs`): it binds the ports, decodes, applies axes / delay / filter /
  prediction, and reports poses in the scene's units, Y-up, forward −Z. `verify:invariants` fails on a FreeD decode
  anywhere under `src/`, `plugins/` or `shared/` — the pose must never cross IPC on the show path.
- The renderer keeps the live poses in `vpStore` (render-free). The 3D overlay (`VpCameraViz`, a scene-viz
  contribution) writes its transform in `useFrame`; panels re-render at most 4 Hz.

## See also

- [plans/virtual-production.md](../plans/virtual-production.md) — the whole VP plan
- [plans/vp-kickoff-a6000.md](../plans/vp-kickoff-a6000.md) — the first hardware day
- [OSC.md](OSC.md) — the other tracking input, which runs in the app rather than the engine
