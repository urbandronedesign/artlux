# Virtual production — tracked cameras

A **tracked camera** is a real cinema camera whose position and aim reach ArtLux live, so the 3D scene can be seen
from where the camera stands. VP1 brings the tracking in: a VIVE Mars Rover (or any tracker that sends **FreeD** over
UDP) is added to the project, its pose is read by the native engine, and the camera and its field of view move in
the editor's 3D view as the real one moves. A screen can then be painted from that camera, and a surface can show the
**virtual world** as that camera sees it — together, the inner frustum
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
| Source | **FreeD tracker**, or **Fixed stage eye (no tracker)** — a camera placed only by its stage origin, used as the viewpoint of the outer frustum (below) | FreeD tracker |
| UDP port | the port the engine listens on for this camera (1–65535); not shown for a fixed camera | 40000, then the next free one |
| FreeD camera ID | only packets with this ID are used; −1 accepts any | −1 (any) |
| Axes | the tracker's axis convention (above) | VIVE Mars |
| Delay (ms) | the pose is read this far in the past, to line tracking up with a camera's video delay (0–500 ms) | 0 |
| Predict (ms) | the pose is extrapolated this far ahead, to hide render lag (0–200 ms) | 0 |
| Filter | **None**, or **One-euro** (smooths jitter when still, follows fast moves); **Min cutoff** (Hz) lowers jitter, **Beta** reduces lag on fast moves | None (1 Hz, 0.007) |
| Horizontal FOV ° | the lens's horizontal field of view — VP1 has no lens encoders, so the lens is fixed (1–170°) | 50° |
| Sensor width / height (mm) | the sensor's size; its aspect shapes the frustum drawn in the 3D view | 24.89 × 18.66 (Super 35) |
| Overscan % | the projection from this camera is drawn this much wider than the lens sees, on both sides, so a fast pan does not show the edge before the render catches up (0–100 %; 10–20 % is the usual range) | 0 % |
| Stage origin → scene | offset, rotation and scale from the tracker's origin to the venue's | none |
| Tracker → lens (nodal) | offset and rotation from the tracker puck to the lens's entrance pupil | none |

The cameras are saved with the project. A project with no tracked camera saves exactly as before, and an older
ArtLux opens a project that has them and ignores them.

## In the 3D view

Each tracked camera is drawn as a small body with its **frustum** — the four edges of what the lens sees, with a tick
on the top edge so a rolled camera reads as rolled. It follows the live pose in every context, not only Virtual
Production. A camera that is not receiving is drawn dimmed — at its stage origin if it has never received. The
selected camera is drawn in the accent colour.

## Project the world from the tracked camera

This is the **inner frustum** of in-camera VFX: a screen in the venue shows the picture exactly as the real camera
needs to see it, so that through the lens the screen reads as a window onto the world behind it.

1. Load the screen as a **venue model** in the 3D scene, and bind a **surface** to it — the surface plays the world
   (a render, a video, an effect).
2. Set the model's **UVs** to project from the tracked camera — the cameras are listed under **Tracked camera**,
   beside the solved projectors.
3. Move the camera. The picture on the screen moves *with the camera*: from the camera's position it always
   looks undistorted and correctly placed, while from anywhere else it looks stretched. That is correct — the screen
   is painted for one eye, the lens.

The camera's inspector says which models it is **projected onto**. The footprint controls — soft edge, back-face cull,
occlusion — work as they do for a projector. A camera that has not received a pose yet projects from its stage origin, looking
straight ahead.

**Two rates.** The real output, drawn by the native engine, follows the tracker every frame. The editor's own 3D
preview re-aims a few times a second, so it lags behind a fast move — judge the timing on the output, never on the
editor. Without the native engine there is no tracking, so the projection stays at the camera's stage origin.

A projection from a tracked camera is not carried by **Import from project**: tracked cameras belong to the stage,
not to the show, so pick the camera again in the receiving project.

## Show the virtual world from the tracked camera

The section above projects *whatever a surface shows* from the camera. Here the surface's picture **is the virtual
world** — a set, a landscape, a room that is not there — rendered from the tracked camera's position and lens. Project
that surface from the same camera onto the screen and you have the full inner frustum: through the lens, the screen
becomes a window into the world, with real parallax.

1. **Mark the world.** In the 3D scene, select each model that belongs to the virtual set and turn on
   **Virtual world (VP)**. The models stay in the 3D view, where you place and scale the world around the stage. The
   Virtual Production workspace lists them under **World**.
2. **Make a Virtual camera surface.** Select a surface, choose **Virtual cam** as its content, and pick the tracked
   camera. The camera's inspector then says which surfaces it is **shown on**.
3. **Project it from the same camera.** Bind that surface to the screen model and set the screen's UVs to project from
   the same tracked camera (the section above).
4. **Move the camera.** Through the lens, the world stays put behind the screen: near objects slide across far ones as
   the camera dollies, exactly as if the screen were a hole in the wall. Seen from anywhere else the screen looks
   distorted — it is painted for the lens only.

**Choose the Look.** The Virtual camera surface's content settings have a **Look** choice:

- **Simple** (the default) — the world in its own colours and textures, unlit. Fast on any GPU. Use it to line up the
  world against the stage, for a world that is already baked (a video, a lit render, a scan with its light in it), or
  when the machine also has to drive many outputs.
- **Full** — the 3D view's renderer draws the world from the camera: the scene's light fixtures and their beams in the
  haze, the HDRI environment, Gaussian splats, reflections — lit as the 3D view's **Rendered** look, whatever the 3D
  view is showing at the time. It is much heavier: an RTX card is recommended. The world's lights and look are set
  where you set them for the 3D view (**Rendering**, the fixtures), and only the world models are drawn — the venue is
  not. It works the same in a headless or broadcast show, with the 3D view never opened. Until a world file, a scan or
  the HDRI has finished loading, the picture leaves it out (or keeps the studio room) and fills in when it lands.

**A world model is never in the room.** Projectors leave it out: a calibrated output never draws it, it never hides
the venue from a projector, and nothing is projected onto it. Only Virtual camera surfaces render it.

**It needs the native engine.** The engine renders the world from its own tracker every frame. On macOS and Linux, or
with the engine switched off, the surface shows a card — *Virtual world from <camera> — rendered by the native
engine* — never a silent black. A world model the engine cannot draw yet (a file still loading, a material it does
not support) is left out of the picture rather than blanking it; the surface's content settings list each one and
why.

**Import from project** keeps a model's **Virtual world** switch, but clears a Virtual camera surface's camera (cameras
belong to the stage): pick it again in the receiving project.

## Outside the camera's view: outer frustum, feather, overscan

Projecting from the tracked camera fills only the part of the screen the lens sees — everything else on the screen is
black. On a real LED stage that black is wrong twice: it is in the actors' eyes, and it is what lights them and shows
in reflections. The **outer frustum** fills it: the world seen from a fixed point on the stage, with the camera's own
view laid over it and cross-fading at the edge.

1. **Add a Fixed camera at the stage eye.** In the Virtual Production workspace, add a camera and set its **Source**
   to **Fixed stage eye**. Place and aim it with **Stage origin → scene** — usually the middle of the acting area at
   head height, looking at the screen — and give it a field of view wide enough to cover the whole screen. A fixed
   camera needs no tracker: its dot is always green and it shows *Fixed — no tracker*.
2. **Make a second Virtual camera surface** showing the world from the fixed camera — this is the outer picture.
3. **Set the screen's outside view.** Select the screen model (already projected from the tracked camera). Under
   **Outside view**, pick the outer surface, and set **Projected from** to the fixed camera. **Mesh UVs** instead
   lays any surface on the screen through the model's own UVs — a plain background, a lighting colour.
4. **Set the edge feather.** **Edge feather** (0–0.5) is how wide the cross-fade between the camera's view and the
   outside is, as a share of the camera's frame. A little feather hides the seam; too much fades the shot's edges.
5. **Set the overscan** on the tracked camera, usually **10–20 %**.

**What you see on a fast pan.** The tracked camera's picture always arrives a few frames after the camera moves. With
no overscan, a quick pan shows the edge of the inner picture — and the outer world behind it — inside the shot for
those frames. With overscan, the inner picture is wider than the lens, so the lag is spent inside the margin and the
edge stays out of the shot. The price is resolution: the same pixels cover a wider view. Through the lens, the inner
and outer worlds line up only where the stage eye and the camera see the same thing, which is why the seam belongs
outside the shot.

The camera's inspector lists a model projecting its outside view from it as *<model> (outside)*. **Import from
project** keeps the outside surface but clears a camera it was projected from — pick it again in the receiving
project; until then the surface shows through the mesh UVs.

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
- **Projected from a camera (VP3-1).** `SceneModel.uvProjFrom = 'vp:<cameraId>'` — the prefix is the type tag
  (`src/renderer/services/vpSource.ts`), so it never collides with a projector output's surfaceId; the calibration
  resolver and `projectImport` check it first (`verify:invariants`). `services/vpProjection.ts` turns it into a
  matrix: a `THREE.PerspectiveCamera` (vertical FOV from the horizontal one and the sensor aspect, near 0.05, far 250)
  at the pose, `projectionMatrix × matrixWorldInverse`. The editor (`Simulator3D`) and the projector windows
  (`App`) resolve it from `vpStore`'s last pose; `Simulator3D` subscribes to `vpStore` only while some model
  follows a camera. The engine paths (`engineView.engineProj`, shared by the editor's scene3d message and
  `venueLink`'s calibrated-output doc) send `proj.follow = <cameraId>` and a **pose-independent** view (the stage
  origin), so a moving camera never changes the scene3d JSON; the engine re-aims from its own tracker each frame
  using the lens in the `vp` message (`fovDeg`, `aspect`, `near`, `far`).
- **The virtual world (VP3-2).** `SceneModel.vpWorld` marks a model; `SurfaceContent.type = 'VP_CAMERA'` +
  `vpCameraId` is the surface (the plugin's `vpCameraSource.tsx`: a placeholder card as the browser drawable,
  `nativeSource` → `none`, `unsupported` with no camera). `venueLink.ts` builds every model through one
  `modelEntry()`: `calibDoc` walks `venueModels()` (drops `vpWorld`), and `vpWorldDoc()` walks `worldModels()` with
  the **identity** view — `mv` = world, `nm` of world, world-space light `dir`, identity `proj`, no transparent sort
  `z` — leaving out (not refusing on) a model it cannot describe. `nativeLink.withVpWorld` puts it on each VP_CAMERA
  surface of the engine document as `content.world`; `setVpWorld` (from `App`) keeps the world models by identity,
  so only a world change (or a GLB landing, `venueGen`) re-sends the document, never the tracker. The projector
  window is sent `withoutVpWorld(scene)`, `rendersVenue` ignores world models, and the engine's scene3d models carry
  `vpWorld: true` so its 3D view keeps them out of projector depth. `verify:invariants` holds all of it.
- **Full look (VP3-4).** `SurfaceContent.look: 'simple' | 'full'` (absent = simple). For `full`, `withVpWorld` adds
  `content.world3d` beside `world` (kept, the engine's fallback): the **scene3d message itself**, narrowed to the
  `vpWorld` models, always the Rendered look, no editor overlays (selection, gizmo, handles, lines, grid, quad). It is
  built **from the document**, never from the 3D canvas — output never depends on a mounted component, and headless
  never mounts one: `venueLink.vpWorld3d` places each world model as its component does (`load` + `recenterClone` +
  `applyModelTransform`; a plane's 16/9 × 1 quad; a scan's cache from `prepareSplat`) and writes it through the SAME
  `engineView` entry writers (`glbEntry` / `planeEntry` / `splatEntry`) and `sceneMessage` that the 3D window's
  `buildScene` uses, with `sceneBeams` (the scene's half of EngineBeams, also Simulator3D's) and `engineEnvMap`. A
  file, a scan cache or an HDRI atlas landing bumps `venueGen`. nativeLink's `vpWorld3dFor` keys it on the world
  models, the scene's look (`vpLook`, kept by identity in `setVpWorld`), fixtures, profiles, `venueGen` and the vp slice
  — never the tracker. `verify:invariants` holds the single serializer and the no-component rule;
  `npm run test:vp-world-e2e:full` proves it headless (the engine logs the full look).

- **Outer frustum, feather, overscan (VP3-3).** `TrackedCamera.source = { kind: 'fixed' }` (the `vp` message sends
  `fixed: true`, no port) and `TrackedCamera.overscan` (a fraction; the `vp` message carries it, and
  `vpProjection.vpViewProj` multiplies both tangents by `1 + overscan` so the editor agrees with the engine).
  `SceneModel.uvProjUnder = { surfaceId, from? }` is the outer source; `resolveVpProjectedScene` derives its
  `view`/`eye` when `from` is a `vp:` camera. Both engine paths send it as `under: { surface, proj? }` next to
  `surface`/`proj` (`engineView.engineUnder`, used by `engineContent` and `venueLink.planeSrc`; `under.proj` has
  `follow`, `soft 0`, no cull, no occlusion), and `modelBindings()` lists its surface so every pump streams it. The
  blend is `mix(under, inner, w)` with `w` the inner projection's own edge ramp × facing × occlusion, written once in
  `projectedMapping.ts` (GLSL `BODY_FRAG` and the node twin): with no under source it is the old `inner × w` exactly.

## See also

- [plans/virtual-production.md](../plans/virtual-production.md) — the whole VP plan
- [plans/vp-kickoff-a6000.md](../plans/vp-kickoff-a6000.md) — the first hardware day
- [OSC.md](OSC.md) — the other tracking input, which runs in the app rather than the engine
