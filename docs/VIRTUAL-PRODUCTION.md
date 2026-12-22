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

## Start a VP project

- **File ▸ New VP Project…** makes a new project folder with one tracked camera at the defaults (UDP port 40000,
  VIVE Mars axes) and opens it on the **Virtual Production** workbench. Then follow *Connect a VIVE Mars* below.
- **Preferences ▸ Appearance ▸ Start in Virtual Production** opens ArtLux on that workbench every time.
- The **Virtual Production** workspace (the workspace chip in the title bar, or **Context ▸ Workspace**) is the
  shipped VP arrangement: the 3D view beside the **Camera View** in split view, the **VP Health** tab open in the
  dock. It is offered once; delete it like any other workspace if you do not want it.

## Is it working? The VP chip and VP Health

**The VP chip** sits in the status bar in every workbench — Calibration and Preferences included — as soon as the
project has a tracked camera or a timecode input. It reads what is **arriving**, not what is configured:

| The chip says | Meaning |
|---|---|
| ✓ `VP: tracking 50 Hz · TC locked · 83 ms` | poses are arriving, timecode is locked, the delay in use was measured within the last day |
| ! amber, e.g. `no tracking · Camera 1`, `TC no signal`, `delay never measured`, `delay measured 3 d ago` | something needs a look before the shoot |
| ✕ red, `VP: tracking lost · Camera 1` | a camera that was receiving has had no fresh pose for half a second |
| – `VP: engine off` | the native engine is not running, so nothing is tracked |

When a camera's tracking is lost, a notice also pops up once, from any workbench; another, quieter one says when it
is back. Hover the chip for one line per camera. **Click it to open VP Health** (also **View ▸ VP Health**).

**VP Health** is a dock tab of the Virtual Production workbench. For each tracked camera it gives a verdict in
words — *Tracking steady: 50 Hz, jitter 0.04 mm / 0.003°*, or *noisy*, *uneven*, *late*, *LOST* — the delay in use
against the last measured one, and four lanes over the last 10 seconds:

| Lane | What it shows |
|---|---|
| Rate | packets per second |
| Jitter | the tracker's own noise: the position's σ over the last second, before any filter (a steady move is not noise) |
| Age | how old the newest packet is |
| TC | timecode: green locked, amber no signal, grey off |

## Set up a shot: the Stage

A **Stage** is one shooting setup, said once: *this camera looks at these screens, which show this world; outside the
lens, show this*. ArtLux makes and maintains everything that implies — the sections further down describe those
pieces one by one, and with a Stage you do not set any of them by hand.

**Make one** in the Virtual Production workspace: **New stage** at the top of the browser. It picks the first tracked
camera no other Stage uses, a handheld overscan, and a stage eye for the outside view. Then, in the Stage's
inspector:

1. **Screens** — tick the venue models that are the physical screens (load them in the 3D workspace first).
2. **World** — tick the models the camera sees through the screens, and choose the **Look** (Simple or Full, see
   *Show the virtual world* below).

That is the whole setup: three actions where the manual recipe took about fourteen across four workspaces. Move the
camera and the screens show the world from it.

**What the Stage makes and keeps in step:**

| The Stage's setting | What it sets |
|---|---|
| Camera | a **Virtual camera surface** showing the world from that camera (*Stage 1 — camera view*); each screen is bound to it and **projected from** the camera |
| Screens | on each screen: the surface, *projected from the tracked camera*, the **edge feather** and the **outside view** |
| World | the **Virtual world (VP)** switch on each world model |
| Inside the lens | the camera's **Overscan**, and the screens' **Edge feather**. **Handheld** = 20 %, 0.05; **Tripod** = 10 %, 0.03 |
| Outside the lens | **Stage eye**: a fixed camera (*Stage 1 eye*) and a second Virtual camera surface from it. **Surface**: any surface, laid on the screens through their own UVs. **Black**: nothing |

**Its status** is shown beside its name, in words: **● Ready** when the camera is receiving, there are screens and a
world, and everything the Stage set is still as it set it. Otherwise the first thing to fix: *No camera*, *Camera
gone*, *Tracking lost*, *No tracking*, *Modified*, *No screens*, *No world*.

**The pieces are ordinary, and labelled.** The surfaces and the stage eye a Stage made are normal surfaces and
cameras: they show in the surface list and the 3D view, and the stage eye is placed and aimed like any fixed camera
(**edit the stage eye** in the Stage's inspector). Where they are edited, a note says **Managed by Stage 1** — on the
surfaces, on each screen and world model, and on the stage eye.

**Modified outside the Stage.** If something the Stage set is changed elsewhere — by hand, or by a scene recall — the
Stage says **▲ Modified** and lists what differs. ArtLux never undoes your change by itself. **Re-apply** puts the
Stage's settings back; **Keep** makes the Stage take the change (a new feather becomes the Stage's feather; a screen
you re-purposed leaves the Stage).

**Recalling a scene stored before the Stage existed** takes its surfaces away, because a scene stores the surfaces.
The Stage puts back a surface or stage eye it made as soon as it is missing; the screens' settings then show as
*Modified* — **Re-apply**, then **Update** the scene so it holds the Stage's surfaces from then on.

**Untick a screen** and the Stage releases it: the projection it set is cleared (a setting you changed since is left
as you set it). **Switch Outside the lens away from Stage eye** and the stage eye and its surface are removed.

**Delete a Stage** with the bin beside its name. If it made anything, you are asked: **Remove them too** (its
surfaces and stage eye go, and its screens are released) or **Keep them** (they stay as ordinary surfaces and
settings you edit by hand).

**Stage edits are not undoable** with Ctrl+Z, like the tracked cameras' own settings. Delete always asks first.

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
| FreeD camera | **Any**, or the Rover id (**1**, **2**, **3**) — only packets with that id are used | Any |
| Axes | the tracker's axis convention (above) | VIVE Mars |
| Delay (ms) | the pose is read this far in the past, to line tracking up with a camera's video delay (0–500 ms) — **Measure delay** finds it for you (below) | 0 |
| Predict (ms) | the pose is extrapolated this far ahead, to hide render lag (0–200 ms) | 0 |
| Filter | **None**, or **One-euro** (smooths jitter when still, follows fast moves); **Min cutoff** (Hz) lowers jitter, **Beta** reduces lag on fast moves | None (1 Hz, 0.007) |
| Horizontal FOV ° | the lens's horizontal field of view — VP1 has no lens encoders, so the lens is fixed (1–170°) | 50° |
| Sensor width / height (mm) | the sensor's size. The Virtual camera's picture has the shape of the camera's **recording format** (its resolution — 1920 × 1080 is 16:9), cropped from the sensor's full width as the camera does: a 4:3 sensor shooting 1920 × 1080 gives a 16:9 picture, so a 1920 × 1080 NDI or SDI out of it is not stretched | 24.89 × 18.66 (Super 35) |
| Overscan % | the projection from this camera is drawn this much wider than the lens sees, on both sides, so a fast pan does not show the edge before the render catches up (0–100 %; 10–20 % is the usual range) | 0 % |
| Stage offset / rotation / scale | from the tracker's origin to the venue's (metres, degrees) | none |
| Tracker → lens offset / rotation | from the tracker puck to the lens's entrance pupil (metres, degrees) | none |

The settings are grouped **Live** (the readout, and a link to VP Health) · **Source** · **Lens** · **Placement** ·
**Timing** (delay, Measure delay, predict, filter). A **fixed stage eye** has **Place at the current camera position**
under Placement: pick a tracked camera and the eye is put exactly where that camera stands now (refused, with a
notice, while that camera is not receiving).

**Set stage origin from tracker now** (a tracked camera's Placement) is the quick way to line the tracked space up with
the venue. Stand the camera on the stage's origin mark, facing the screens, hold it still, and press it. The camera's
spot becomes the scene's origin and its heading becomes straight ahead; its height, tilt and roll stay as the tracker
reports them. It is refused, with a notice, while the camera is not receiving. **Restore the previous origin** appears
underneath and puts the old values back, because camera settings are not undoable with Ctrl+Z.

The cameras are saved with the project. A project with no tracked camera saves exactly as before, and an older
ArtLux opens a project that has them and ignores them.

## In the 3D view

Each tracked camera is drawn as a small body with its **frustum** — the four edges of what the lens sees, with a tick
on the top edge so a rolled camera reads as rolled. It follows the live pose in every context, not only Virtual
Production. A camera that is not receiving is drawn dimmed — at its stage origin if it has never received. The
selected camera is drawn in the accent colour (so is its border on the screens, below — select a Stage to light its
camera).

**Where the picture lands on the screens.** On every screen projected from a camera, the 3D view draws the camera's
**frustum border**, computed from the same lens and pose as the projection itself:

- the **solid line** is what the lens frames — the shot;
- the **shaded band** outside it is the overscan margin, the part of the picture that exists only to hide lag on a pan;
- the **fainter line** at the band's outer edge is the edge of the projected picture;
- with an edge feather, the **faintest line** inside is where the picture starts to fade out.

It follows the camera as it moves. A screen the camera does not see has no border.

A **stage eye** (a fixed camera) is drawn as a sphere with a long, faint frustum: it is a viewpoint for the picture
outside the lens, not a camera.

The **latency ghost** is a dashed copy of the camera as it was one **delay** ago (Timing ▸ Delay). It is drawn while
**VP Health** is open, and only for a camera with a delay. The gap between the camera and its ghost is how far the
camera travels in that time on a pan — the distance the overscan band has to cover.

**Show in 3D**, at the bottom of the Virtual Production browser, switches each of these on or off: **Frustum border on
screens**, **Stage eyes**, **Latency ghost**. They are settings of this computer, not of the show.

**Place it by dragging.** While the Virtual Production workspace is open, the selected camera has a handle in the 3D
view. Choose it under Placement ▸ **3D handle**: **Move**, **Turn**, or **Off**.

- On a **stage eye** the handle moves and aims the eye itself.
- On a **tracked camera** it sits on the **stage origin** — where the tracker's zero lands in the scene, marked with
  three short axes. Moving it moves the whole tracked space. Turning is about the vertical only, because the tracker's
  own floor calibration sets tilt and roll.

The drag writes Stage offset / rotation as you go, so the picture on the screens follows the drag.

## Project the world from the tracked camera

*A Stage does this section, the next one and the outer frustum for you (see* Set up a shot: the Stage *above). They
describe the pieces it sets, for when you build or adjust one by hand.*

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

## Camera View — what the camera sees

The **Camera View** shows the picture of a Virtual camera surface: the world as the tracked camera sees it, as the
native engine draws it, with framing guides on top. Use it while you line up the world, measure delay, or check a
shot — it answers "what will be on the wall behind the actor, in frame?" without looking at the camera monitor.

**Open it** in the Virtual Production workspace: turn on the split view to put it beside the 3D view, or open its tab
in the dock. Pick the **tracked camera** in the view's header; when more than one Virtual camera surface shows that
camera, or the project has a **Camera feed** (the real camera's picture, below) or a **Key**, a second list picks which
picture — keys are listed as *Key: …* and feeds as *Feed: …*, after the Virtual camera surfaces.

**The guides** are toggled from the header, and each view remembers its own choice:

- **Frame** — the frame lines for the camera's recording format (the sensor resolution's aspect), fitted inside the
  real lens.
- **Safe** — the 90 % (action) and 80 % (title) safe areas inside the frame.
- **Overscan** — the **overscan band** shaded. The picture is rendered wider than the lens by the camera's
  **Overscan**, so the real lens sees only the middle of it; the shaded band around the dashed rectangle is the margin
  that absorbs tracking lag on a fast pan and **will not be in the shot**. No overscan, no band.
- **TC** — the timecode burned in at the bottom, while the timecode input is locked (see below).
- **Info** — the camera's name, its tracking status (*● 50 Hz* receiving, *▲ stale*, *○ no data*, *■ fixed*) and the
  delay and prediction in use.
- **Cross** — a centre cross.

**The picture is a preview**: downscaled, and refreshed at most 20 times a second. It costs the engine very little,
and only while a Camera View is open and on screen. It is not the image that goes to the screens — that one is drawn
at full size every frame.

**When it is empty**, the view says what is missing: no tracked camera yet, no Virtual camera surface showing the
chosen camera (make one: a surface whose content is **Virtual cam**, set to that camera), or the native engine is
off (on macOS and Linux, or switched off in Preferences, the view says *Camera View needs the native engine*). *Waiting
for the engine's picture* means the engine has not sent a frame yet — usually for a second after a project opens.

## The real camera's picture: a Camera feed

A **Camera feed** surface shows the cinema camera's own picture: 10-bit, 4:2:2, with the timecode the camera sends.
The native engine reads it, so a feed is only seen where the engine runs (Windows, not switched off in Preferences);
elsewhere the surface shows a card that says so. It is the picture **Measure delay** reads, the Camera View can show
it, and it is what the green-screen keyer will key.

**Make one:** add a surface and set its content to **Camera feed**. Then pick its **Input**:

- **A DeckLink card** (listed by name): the camera's SDI into a Blackmagic DeckLink. Install Blackmagic **Desktop
  Video** first; the card then appears in the list (the refresh button looks again). The feed follows the camera's
  format by itself — switch the camera from 50p to 25p and it follows — and reads the timecode the camera embeds in its
  SDI.
- **Recorded plate (file)**: a camera file played as if it were live, looping (**Play once** stops at its end). Use it
  to work on a shot without the camera — the footage recorded on set. A ProRes or DNxHR file needs **ffmpeg** on this
  machine (on the PATH, or named by the `ARTLUX_FFMPEG` environment variable); without it the surface says so. The
  timecode is the file's own.
- **Test pattern**: colour bars, a grey ramp and a moving box, with a timecode running from 10:00:00:00 — to check the
  chain with no camera at all.

**The status line** under the input says what the engine receives: the size, the rate, *10-bit 4:2:2*, the timecode,
and for a DeckLink whether the **reference** (genlock) is locked. When it cannot run it says why instead:

| Status | What to do |
|---|---|
| *No DeckLink driver (Blackmagic Desktop Video is not installed)* | install Desktop Video, then restart ArtLux |
| *DeckLink "…" not found* | the card the project names is not in this machine — pick another in **Input** |
| *No signal on …* | no SDI on that input: the cable, the camera's SDI output, or the wrong input |
| *reference NOT locked* | the DeckLink's reference input has no genlock — the picture works, but it is not in step with the studio clock |
| *This file needs ffmpeg* | install ffmpeg, or record the plate in another format |
| *Not running* | the surface is not in the show yet, or the engine is off |

A feed that cannot run is black: a missing card never stops the show from loading.

## Key a green screen

A **Key** surface shows the camera's picture with its green screen replaced by another surface — typically the
virtual world seen from the tracked camera. The native engine keys it at the camera's frame rate.

**The quick way: a green-screen Stage.** Make a Stage (*Set up a shot*, above) and set its **Kind** to **Green screen**.
Tick the models that **are** the green screen as its screens and the virtual world as its world. ArtLux then makes
the three surfaces a key needs — the world seen from the tracked camera, a **Camera feed** (pick the DeckLink input
on it), and a **Key** of the feed over the world, with the Stage's camera and screens already set for *Learn the
screen* and *Off the screen*. Nothing is projected onto a green screen. Set the key itself (strength, AI assist,
finishing) on the Key surface as below; the Stage never changes those. Switching the Kind back to **LED / projection**
removes the feed and the key (it asks first).

**Program out (SDI).** In the Stage's **Program out (SDI)** section, switch on **Play the key out on SDI** (on an LED /
projection Stage: the camera view) to send the picture to a monitor or a vision mixer through a Blackmagic DeckLink's
SDI output. Pick the **Card** (or leave the first one that can play out) and the **Format** — **Auto** follows the
camera's own format, which is what a genlocked studio wants. **Key & fill** (green-screen Stages, on a card with an
external keyer) sends the keyed foreground on one SDI and its matte on the next, for a mixer that keys over its own
picture; off, the finished composite goes out. The line under it says what the card is doing — frames sent, whether
it is locked to the studio reference — or why it cannot (no card, a format the card refuses, no keyer); the show goes
on without it, and the card is tried again every few seconds.

**By hand:** add a surface, set its content to **Key**, then pick:

- **Plate** — the camera's picture: a **Camera feed** surface (listed first).
- **Over** — what replaces the screen: a **Virtual camera** surface (listed first), any other surface, black, or
  **Transparent** — nothing: the keyed person alone, transparent around them, to stand in the 3D scene on a screen set
  to **Cut out** (see *A keyed person in the 3D scene* below). Transparent has no finishing (light wrap and shadow need
  a world behind).

The key needs no colour picking. It finds the screen colour itself, then compares every pixel with the screen colour
**around it** — so a screen that is badly lit (dark corners, a falloff away from the lights, the actor's shadow) keys
as cleanly as a well lit one. The edge of the actor is separated from the screen behind it, so hair and skin edges do
not keep a green or yellow line, and green spill on the actor is removed.

**Set it up by looking at the views** (the **View** buttons; pick the Key in the **Camera View** to see it large):

| View | What it shows | What to look for |
|---|---|---|
| **Composite** | the keyed camera over the background | the result |
| **Matte** | white = kept, black = keyed out | the screen must be pure black (no grey fog), the actor pure white (no holes); the edge a thin grey ramp |
| **Plate** | the camera picture as it arrives | |
| **Screen** | the screen colour the keyer compares each pixel with | dark or patchy areas are where the screen is under-lit — more light there helps the key |
| **Foreground** | the kept actor alone, over black | green left on the actor |

**The controls:**

- **Strength** (50 % by default) — how hard it keys. Raise it until the Matte shows no grey in the screen; lower it if
  holes appear in dark clothes or thin hair disappears.
- **Shrink** — moves the matte's edge in (positive) or out (negative), in pixels: a dark rim around the actor →
  shrink 1–2 px.
- **Soften** — blurs the matte's edge, in pixels.
- **Spill** — how much green is removed from the actor (100 % by default).
  Black shoes, leather and dark cloth that mirror the screen stay whole. A very shiny, light object (chrome, glass) still
  shows the screen in it: use **AI assist**, or turn it away from the green.
- **Local screen colour** (on) — off compares every pixel with one colour for the whole frame, the classic key. Use it
  only to compare: on a badly lit screen the corners turn to fog.

### Learn the screen

On a badly lit screen, the best key comes from **measuring the empty screen first**. The key then knows the real screen
colour behind every pixel — in the dark corners, in a shadow band, and behind the actor — instead of guessing it from
the screen around them. That matters most for what you can see through: hair, smoke, motion blur, a veil.

You need the camera **tracked** (it is the camera of a Stage, or any tracked camera) and the green screen in the **3D
scene** as a model — a plane, or the cyc's mesh — placed where the real screen is.

1. In the Key's settings, under **The green screen**, pick the **Camera** the plate comes from and tick the models that
   **are the green screen**.
2. Clear the set (no one in front of the screen), press **Learn the screen**, and walk the camera slowly over the whole
   screen for about half a minute, at the heights and angles you will shoot from.
3. Watch the line under the buttons: it counts the frames learned and how much of the screen **in view** is learned.
   Aim for 100 % from where you will shoot.
4. Press **Stop learning**. What was learned is saved in the project (`assets/vp-screens/`), so it is there next time.

While you shoot, the key compares each pixel with the learned screen where it has one, and with its estimate
elsewhere. The screen's measured noise sets how hard each part is keyed, and if the light changes a little after
learning (a dimmer, the iris), the key follows it. **Screen** view shows what it compares with.

With **AI assist** on, a learned screen also gives cleaner hair: it tells the AI where the plain screen is right next
to the talent, so fine dark hair keeps no thin line of green around it. Without one the line is fainter than before,
but on a talent with dark hair against a bright screen, learn the screen first.

**Learn again** (press **Forget**, then **Learn the screen**) when you move a light, the screen, or the screen's model in
the 3D scene. A project that was never saved keeps what it learned for this run only.

### The green screen's model

*Learn the screen* and *Off the screen* need a model of the **green surfaces only** — not the room. A normal key needs
none.

- **A flat screen**, or a wall and floor that meet at a hard corner: one plane each (**Add Screen**), at the real size.
- **A curved cyc**: a simple mesh. A `.blend` file keeps its own origin; a GLB is re-centred when it is loaded, so place
  it by hand.
- **Real scale, in metres**, placed where the real screen is, in the same space as the camera tracking. This matters more
  than detail: a few centimetres off, and the outline and the learned colours slide when the camera moves.
- **Separate objects** for wall, curve and floor: each stores its learned colours on its own, in more detail.
- **UVs inside 0–1, not overlapping.** Two areas that share UVs mix their colours; outside 0–1 nothing is learned.
- **Include the floor only if it is green.** A scan (splat) cannot be the green screen.

### Off the screen: the garbage matte

Around the green screen the camera sees the studio — a wall, the ceiling, a lamp, the floor beyond the cyc. A colour key
keeps all of it, because none of it is green. With the camera and the screen models picked (as for Learn — nothing has
to be learned), the key knows where the screen is in every frame, and the mask follows the camera as it moves. Choose
what happens **Off the screen**:

- **Keyed** — as before: the whole frame is keyed (the default).
- **Plate** — never keyed: the camera's picture as shot, for a shot that only replaces what is on the screen.
- **World** — the virtual world instead (set extension): the studio disappears. With **AI assist** on, a person who
  steps past the screen's edge — an arm, the top of a head — is kept; without it, everything there is the world.

**Example: a sky instead of the studio's ceiling.** Load an HDRI sky as the 3D scene's environment, with its backdrop on.
Set the **Virtual cam** surface's **Look** to **Full** (Simple does not draw the sky) and pick it as the Key's **Over**. Choose
**World** here and turn on **AI assist**. Tilt up: the sky continues above the green. The ceiling needs no model — whatever
is not on the green screen's model is the world. A hand or a head just past the edge is kept by the AI; do not stage an
actor entirely against the ceiling, where there is no green to key.

**Screen edge** grows (+) or shrinks (−) the screen's outline, to absorb small tracking and lens errors: in **Matte**
view, raise it until no grey line remains along the screen's border. **Edge softness** blurs that border. The outline
is only as exact as the camera's lens setting and the screen model's position — check both if it slides when you pan.

### Finishing: light wrap and shadow

Two settings make the actor sit *in* the world rather than on top of it. Both are off until you raise them; judge them in
the composite (**Comp** view).

- **Light wrap** — the world's light around the actor spills onto the actor's edge, as real light would: in front of a
  bright sky the outline picks up the sky's colour. Start around 30 %; **Wrap reach** is how far in from the edge it goes.
- **Shadow** — the actor's shadow on the green floor is kept, over the world, as deep as it is on the floor (100 %) or
  lighter. It needs a **learned screen** (*Learn the screen* above): only the empty screen, measured, says what is a
  shadow and what is just a darker part of the screen. Where nothing was learned, no shadow is drawn. Things standing on
  the screen that are not green — a stand, a cable — are never taken for a shadow.

### AI assist

Some things a colour key cannot decide: a **green or teal costume** (the key sees screen), a **dark jacket in deep
shadow**, **a stand or a light** standing on the screen. Turn on **AI assist** in the Key's settings: an AI finds the
person in the picture, and

- where it is **sure of a person**, the matte has no holes — and a green costume keeps its own green;
- where it is **sure there is no one**, the matte is cleared — a stand, a cable, a light on the screen disappears;
- **along the person's outline**, the AI's edge is first snapped to the picture's own edges; it draws the outline only
  where the colour cannot — the edge of a green costume — and where the colour sees a soft edge (hair, a half-screen
  pixel), the colour key decides as before.

The **AI** view shows what it finds (white = a person). The line under the switch says how it is doing.

**Where it runs.** Normally **in the native engine**, on every camera frame, on the graphics card (DirectX 12 — any
recent card): the line reads *AI on, in the engine (DirectML) · … ms a picture · … ms behind the camera* — about one
frame behind. Where the engine cannot run it (its AI files are missing, or the engine is off), the **app** runs a
smaller AI instead, a few frames behind the camera: the line says *in the app (fallback: …)* and why. Either way the AI
only overrides well inside the person and well away from them, by a margin as wide as its delay, and a result older
than 0.4 s is not used at all — the key goes on without it. For what is off the screen (the ceiling, the floor beyond the cyc), see
*Off the screen* above.

### A keyed person in the 3D scene

A key can stand **in** the scene — behind a truck, in front of a screen — instead of over the whole picture:

1. Add a surface for the green-screen video (a clip, or a **Camera feed**).
2. Add a **Key** surface: **Plate** that surface, **Over** → **Transparent**. Set the key as above (look at **Matte**).
3. In the **3D** view, add a **Screen**, show the Key on it, and switch on **Cut out**.

The screen then shows only the person; the scene is seen around them, and what is in front of the screen hides them.

A cut-out screen is a **talent card**: it stands on its **feet** at the model's position. Under **Cut out**:

- **Height** — how tall the card is, in metres. Crop the picture to the person first, then set their real height.
- **Crop left / right / top / bottom** — cut the picture down to the person: the bottom to their feet, so they stand
  on the floor; the sides so the card is no wider than they are.
- **Face the camera** (on) — the card turns, upright, toward whoever looks at it: the 3D view, the engine's window and
  each Virtual camera its own. Off, it keeps the model's rotation.
- **Stand here…** — then click the floor in the 3D view (the scan, or a model): the person's feet go there.

In the **Rendered** look with the ray-traced lighting on (*Rendering ▸ Shadows*, *Reflections*), the person **casts
their own shadow** — the shape of the person, not of the card — darkens the floor at their feet, and **shows in
reflections** (a glossy floor, a window). Their picture lights nothing: a person is not a light.

It is still flat, like a cardboard figure: two cameras far apart both see it face on, and its shadow is one flat shape.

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

## Timecode (LTC)

ArtLux can read **LTC** — the timecode a sync generator, a sound recorder or the Mars's own timecode loop sends as an
audio signal — so every tracking sample carries the same clock as the camera's and the sound's media.

1. **Wire the LTC into a sound-card input** of this computer: the generator's LTC output (or the cable that feeds the
   Mars's timecode jack, split or looped through) into a line input of an audio interface. Any channel will do.
2. **In the Virtual Production context**, under **LTC timecode**, pick that **Input** and the **Channel** the cable is
   on. Refresh the list if the interface was plugged in after the context opened.
3. **Read the display.** It shows the timecode as *HH:MM:SS:FF* with its rate, and **✓ locked** once the engine
   reads consecutive frames. Drop-frame timecode (29.97) shows **DF** and a `;` before the frames.

The input and channel are saved with the project. The engine opens the input without taking it from anyone: a sound
desk recording the same input keeps working.

**What "locked" means:** the engine is decoding frame after frame, each one exactly one later than the last. It
turns to **! no signal** about three frames after the timecode stops — the cable is out, the generator is stopped, or
the level is too low (LTC wants a line level; a microphone input with no gain reads nothing). While it is locked,
every pose that arrives from a tracker is stamped with the timecode at the moment it arrived; the camera's live
numbers show it.

The timecode is read but nothing follows it yet: the show timeline does not chase it.

## Shoot mode

**Shoot mode** is the Virtual Production workspace while the camera rolls. Press **Shoot mode** at the top of the
VP browser. The browser becomes a small panel of take-time controls, the inspector says that setup is locked, and the
3D handle goes away. Nothing that changes the setup (cameras, Stages, placement, delay) can be reached. The Camera
View and VP Health stay where they are.

**Leave** with **Esc** or the **Leave** button. Leaving never changes what is on the screens: a frozen camera or a
hidden inner stays that way until you switch it back. The VP status chip says **FROZEN** or **INNER HIDDEN** while it
does, from every workspace.

The panel drives one Stage: the first, or the one you pick at its top when there are several.

- **World** — one big button per **world preset** of the Stage; the one on is marked ●. A click switches the world as
  a cut. Make the presets beforehand, outside Shoot mode: in the Stage's **World** section tick the models of one
  world and press **Save as world preset**; tick the next world's models and save again. Clicking a preset there
  switches to it too. The models of the presets that are not on stay marked as the virtual world but are **hidden**,
  so a parked world never shows up in the physical venue. With the native engine the switch reaches the screens
  within two frames: the engine keeps every preset's models loaded.
- **Exposure** — **Inside the lens** (the camera's picture on the screens) and **Outside the lens** (the world from the
  stage eye), in stops, −4 to +4. **Reset exposure** puts both back to 0. Exposure is part of the Stage and is saved
  with the show. Outside the lens is available only when the Stage's outside view is a stage eye. The native engine
  applies it, in linear light.
- **Freeze** — holds the picture at the camera's pose of that moment, for a locked-off shot: the camera can move,
  the screens do not follow. Press **Frozen** to follow the camera again. Refused, with a notice, while the camera is
  not receiving tracking.
- **Hide inner** — the screens show only the outside view, for lighting reference shots. Not offered when the Stage
  has no outside view (the screens would go black), nor for a green-screen Stage.
- **Key** — on a **green-screen** Stage: what the key shows (**Composite**, **Matte** to judge it, **Plate** as shot),
  **AI assist** on / off, and **Off the screen** (Keyed / Plate / World). They change the Stage's Key surface and are
  saved with the show, like the same settings in its editor.

- **Record take** — records the tracking of every tracked camera, with timecode, for post (below). Red while it
  runs, with the take's name and length. On a green-screen Stage the take also notes the key's settings at the start
  (what the composite was), in the take file's header and in the project.

Freeze and Hide inner are **not saved**: reopening a project never comes back frozen or hidden, or in Shoot mode.

**The DP's tablet.** The same controls (not Shoot mode itself, and nothing from the setup) are on the show-control
tablet remote, in its **Virtual production** tab — see [SHOW-CONTROL.md](SHOW-CONTROL.md). A press there acts at
once, on both screens, and reaches the wall as fast as a press in the panel. The operator's **Lock** on the Show
Control panel freezes the tablet. Every control is also an **OSC address** — see [OSC.md](OSC.md) (External control
addresses ▸ Virtual production). A world switch has no dissolve yet, only a cut.

## Record a take

A **take** is the camera's tracking for one shot, kept for post: a match-move, a VFX hand-off, a check of what the
camera really did. Press **Record take** in the Shoot panel, in the **Takes** tab (beside VP Health), on the tablet, or
send `/artlux/vp/record 1` over OSC; press it again to stop. While it records, the VP status chip says **● REC** and the
take's name, from every workspace.

- **What is in it:** every sample the tracker sent, for every tracked camera, at the moment it arrived — not the
  smoothed or delayed pose the wall was drawn from, the measured one. Each sample has the camera's position and
  rotation in the scene, the tracker's raw values (as FreeD sent them) and, when a **timecode** input is set up, the LTC
  frame it arrived in. Without timecode the take still records; the Takes tab says "no timecode".
- **Where it goes:** into the project's `assets/takes/` folder, so it travels with the project — three files per take:
  `<name>.vptake.jsonl` (the take itself), `<name>.csv` (one row per sample, for a match-move or 3D package) and
  `<name>.opentrackio.jsonl` (the same samples in the open **OpenTrackIO** standard). A project that was never saved
  records into this computer's own takes folder instead, and the Takes tab says so.
- **The CSV** says its units on its first lines: metres, **Y up**, the camera looking down −Z; pan / tilt / roll in
  degrees with the same signs as the camera's settings; the raw tracker values in their own columns.
- **The OpenTrackIO file** is for a tool that reads SMPTE's OpenTrackIO (version 1.0.1): one sample per line, every
  camera in one file, told apart by its source number (1, 2, … in the order the cameras first appear). It uses the
  standard's own axes, not ArtLux's — metres, **Z up**, the camera looking along +Y — and its rotation signs: **a
  positive pan turns the camera LEFT**, the opposite of the pan in the camera's settings and the CSV, while tilt (+ =
  up) and roll (+ = clockwise from behind) keep their signs. Each sample carries the timecode with its frame rate (and
  which half of the frame, when the tracker runs at twice the timecode rate), the arrival time, the take's name as the
  slate, the raw zoom / focus encoders and the focal length the wall was drawn with. Lines are JSON documents; the
  standard defines the sample, not a file, so a tool that wants one sample per file can split the lines.
- **Write the files again:** the button on a take's row titled *Write the CSV and OpenTrackIO files again* makes its CSV and OpenTrackIO files again from the take
  file — for a take recorded before this version, or a file deleted by hand. The take file itself is never changed.
- **On a green-screen Stage, the plate and the matte too:** the camera's picture as the key saw it
  (`<name>.plate.mp4`) and the key's matte as grey — white = kept, black = the world — (`<name>.matte.mp4`), plus
  `<name>.frames.jsonl`, one line per frame: its number in the two videos, its time since the take started, the
  camera's own timecode and the LTC. They are **references** for post — H.264, 8-bit — what the live key was, frame by
  frame, and a matte to start from; the camera's own recording stays the master. About 360 MB a minute at 1080p. The
  Takes tab shows "+ plate & matte (N frames)"; a frame the recorder could not keep up with is dropped (never the show
  slowed) and counted there. Turn it off with **Record plate + matte with takes** in the Stage's *The key* section.
- **Names:** `<Stage> T1`, `T2`, … — a file is never overwritten.
- **The Takes tab** lists the project's takes, newest first: when, how long, timecode in → out, samples, cameras, and
  the file. The folder button shows the files; the bin removes a take from the list and **leaves its files on disk**.
  A take whose file is not where the project says is marked "file not found".
- If the engine stops while a take records, the chip says **TAKE LOST** with its name; everything recorded until then
  is in the file.

## Measure the tracking delay

The tracker's pose and the camera's picture reach ArtLux at different times — the video is usually later, by a few
frames. Until **Delay** matches that difference, the virtual world swims against the real one on every pan. Instead of
nudging the slider by eye, let ArtLux measure it from the camera's own picture.

**What it measures.** While you pan, ArtLux compares *how fast the tracker says the camera is turning* with *how fast
the camera's picture is sliding*. Both peak at the same moments — a whip pan — and the time between the two peaks is
the delay. It does not care which way you pan or how far; only *when* each pan starts and stops.

1. Bring the camera's feed into ArtLux as a surface — a **Camera**, **NDI** or **Spout** source — and point the camera
   at something with detail (the set, the LED wall showing content, a chart). A blank wall gives the picture nothing to
   slide.
2. In **Virtual Production**, select the camera. Under **Timing ▸ Camera feed**, pick that surface (live inputs are
   listed first).
3. Press **Measure delay** and, for the 8 seconds it counts down, **pan the camera sharply left and right four or five
   times, with short pauses in between**. Quick starts and stops matter more than distance; a slow, even sweep tells
   it little. Tilts work too.
4. Read the result and press **Apply** to set **Delay** to it. Nothing changes until you do. Apply also records when the delay was measured — the VP chip turns amber when that is more than a day old, or never happened.

**Reading the confidence.** **✓ good** — apply it. **! fair** — measure again; two results within a couple of
milliseconds of each other are worth applying. **✕ poor** — do not apply: the pans were too gentle, the picture had
no detail, or the surface picked is not this camera. If it says *pan the camera more*, the tracker or the picture
barely moved. A measured delay **below zero** means the picture arrives *before* the tracking — almost always the
wrong feed.

Measure again whenever the video path changes (a new capture card, a scaler, a different NDI route): the delay
belongs to the path, not the camera. Measuring needs the native engine, and the feed surface must be one the engine
draws.

**The fallback is the slider.** Put a grid on the LED wall, pan sharply, and drag **Delay** until the grid in the
camera's picture stops sliding against the virtual world at the start and end of each pan. Too little delay and the
virtual world moves first; too much and it trails.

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
| Timecode says **no signal** | wrong input or channel, the generator is stopped, or the level is too low for a line input |
| The input list is empty | the engine is not running, or Windows sees no recording device (Sound settings ▸ Input) |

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
  matrix: a `THREE.PerspectiveCamera` (vertical FOV from the horizontal one and the picture aspect — the recording format's, `shared/protocol` `vpPictureAspect`, the one rule the engine's lens and the 3D frustum read too — near 0.05, far 250)
  at the pose, `projectionMatrix × matrixWorldInverse`. The editor (`Simulator3D`) and the projector windows
  (`App`) resolve it from `vpStore`'s last pose; `Simulator3D` subscribes to `vpStore` only while some model
  follows a camera. The engine paths (`engineView.engineProj`, shared by the editor's scene3d message and
  `venueLink`'s calibrated-output doc) send `proj.follow = <cameraId>` and a **pose-independent** view (the stage
  origin), so a moving camera never changes the scene3d JSON; the engine re-aims from its own tracker each frame
  using the lens in the `vp` message (`fovDeg`, `aspect`, `near`, `far`).
- **Stages (UX3, [plans/vp-ux.md](../plans/vp-ux.md) §3).** `VpProjectData.stages: VpStage[]` (core type) is intent
  only — the engine never reads one. `plugins/virtual-production/src/vpStage.ts` is a **pure compiler**
  (`compileStage` / `editStage` / `deleteStage` / `adoptStage` / `ensureStages`) that returns a plan: the new `vp`
  record, whole surfaces to upsert, surface ids to remove, and per-model field patches (a key set to `undefined`
  clears it). `vpStore.applyPlan` is the ONLY place a plan reaches the host — through the SDK's
  `SurfacesService.upsert/remove` (added for this, optional), `scene3D.patch` and `vp.set`; `verify:invariants`
  holds both (no other caller, no value import in the compiler). Its rules, proven by `npm run test:vp-stage` on plain
  documents: idempotent; touches only what it names; a **create** (a managed piece missing) is applied by the plugin's
  own debounced pass, a **change** (something present that disagrees) only by an edit or Re-apply. A Stage with an
  empty `managed` has never been applied and gets a full first compile on load — so a project file can carry a Stage
  alone (`test:vp-world-e2e:stage`, headless). Managed ids are readable — `<stage>-inner`, `-outer`, `-eye` — unless
  taken. Core's `components/VpStageBadge.tsx` repeats the ownership rule for the "Managed by" note, since core does not
  import a plugin. No `recordHistory`: `vp` is not an undoable slice, and an undo step holding half a Stage would leave
  the two disagreeing. UI end to end: `npm run test:vp-stage-e2e` (three actions → the Camera View shows the world,
  ● Ready, the saved primitives, Delete ▸ Remove them too).
- **Shoot mode (UX6, [plans/vp-ux.md](../plans/vp-ux.md) §5.3).** A mode INSIDE the VP context (`vpStore.isShoot`:
  the browser renders `VpShoot.tsx`, the inspector a lock, the placement handle hidden). One action layer
  (`vpShootActions.ts`) behind both the panel and OSC (`vpOsc.ts`, routed by the host's
  `oscController.addControlRoute`; `verify:docs` reads `plugins/*/src/*Osc.ts` against docs/OSC.md). **World switch and
  exposure are Stage edits**: `VpStage.worlds` presets — every preset model keeps `vpWorld`, the parked ones
  `visible: false` (the compiler owns `visible` only when presets exist); `inner/outer.exposure` (stops) →
  `content.vpExposure` on the managed VP_CAMERA surfaces → the engine's grade pass (`vpgrade.rs`: decode, × 2^stops,
  encode; regraded from the kept raw picture when only the exposure moves). **Freeze and Hide inner are live state**
  (never saved): a frozen camera is sent to the engine as a FIXED camera at the held pose (`engineMessage(vp, frozen)`
  — no engine change); Hide inner is `vpProjection.vpHideInner` (the under promoted to the screen's only source),
  applied at the three consumers of the resolved scene — Simulator3D, `nativeLink.setVenue` and the projector window's
  scene — on its own `subscribeLive` signal so App never re-renders on a pose. **Speed of a world switch:** the
  document path alone is ~2 frames; the first build re-created the engine's world renderer and re-parsed the files
  (6 frames). Now the Simple-look world document carries the parked models `hidden: true` (calib3d `Model.hidden`:
  loaded, never drawn; `venueLink.worldModelsAll`), and `VpWorld::rebase` keeps the renderer when only the world
  changed. `npm run test:vp-shoot-e2e` measures it on the wire (OSC datagram → first Art-Net frame with the new world).
  The Full look's presenter is not measured. **The tablet** (`vpTablet.ts`) is a section on show-control's
  tablet-section seam (`tabletExt.ts`, imported through its renderer barrel as calibration imports `commandExt`),
  calling the same `vpShootActions`; its view states tracking in words, never the rate, so tablets repaint only on
  a change. `test:vp-shoot-e2e` pairs a tablet in the scratch profile and times `POST /command` → Art-Net.
- **Camera feed (VP-K K1, [plans/vp-keyer.md](../plans/vp-keyer.md)).** Content type `VP_SDI` (`content.sdi`), read by the
  engine like VP_CAMERA (the CONTENT says it; the native answer is `none`). `plate.rs` runs one input thread per surface
  — `sdi.rs` (DeckLink), a `.v210plate` / an ffmpeg pipe (`-c:v v210`), or the test pattern — each replacing the LATEST
  frame (v210 bytes + its timecode); the render thread decodes a new one on the GPU (`v210.rs`: BT.709 limited range,
  the odd pixels' chroma rebuilt EDGE-AWARE from the luma — a plain average puts a mixed rim on every hard edge, which a
  keyer cannot remove). `sdi.rs` declares the DeckLink COM interfaces itself (SDK 12.0 IDL, no SDK at build time); the
  method order is the binary interface and `verify:invariants` pins it. Status lines (`plate::status_json`) ride on
  the tracker's 30 Hz `vpPose` report as `plates`; `plateDevices` lists the cards (+ whether ffmpeg runs). Proven by
  `cargo test` (v210 pack/decode, GPU = CPU reference within one level, edge-aware vs plain on a green-screen edge, the
  pattern, the timecode base) and `npm run test:engine-vp-feed` (on the wire: the eight bars exact, a plate's every
  frame + its timecode, a missing DeckLink black with its reason, and — where ffmpeg is installed — a ProRes 422 HQ
  file). **Not tested on a card yet:** the first run is the A6000's.
- **Key (VP-K K2).** Content type `VP_KEY` (`content.key`: `plate` + `background` surface ids, view, strength, local,
  screen, shrink, soften, spill), read by the engine from the CONTENT; drawn after every other picture (before the
  slices) from the plate's and the background's VISIBLE textures (`Runtime::visible_texture`), re-keyed only when one
  of their generations or the settings change. `keyer.rs`, all GPU: auto screen colour (two atomic reductions — the
  mean of the pixels within half the frame's maximum green dominance), screen confidence by green dominance RELATIVE to
  brightness (lighting-independent; eroded 3×3), a push–pull mip fill of the local screen colour, the IBK matte with the
  LINEAR difference g − ½(r + b) (g − max(r, b) left a yellow-green line on skin edges: not linear in the mix), the
  strength as black + white clip, the edge UNMIXED with the raw α against the local colour then premultiplied by the
  clipped α (unmixing with the clipped α left the same line), despill to luminance-matched grey, separable min / max /
  box morph on a premultiplied key, premultiplied-over composite. Proven by `cargo test` (`keyer::tests`: a synthetic
  screen 2.5 stops darker in its corners with a known matte — one colour fogs 66 % of the screen, local 0 %, mean |α
  error| 0.0006; unmix + despill; shrink / soften), `test:engine-vp-feed` §E (on the wire: the square kept, the dark
  corner keyed, the one-colour key's fog there, the matte view), `test:vp-camera-view` (the key in the app), and two
  manual harnesses — `keyer::tests::key_a_real_clip` (PNGs of a real clip, as shot and darkened) and `time_at_1080p`
  (0.89 ms on the RTX 5090). `verify:invariants` pins the linear difference and the raw-α unmix.
- **Learn the screen (VP-K K3).** `learn.rs`: per learn frame, a DISTANCE map of the screen meshes from the camera
  (R16Float; the view-space position interpolated and its length taken per pixel — interpolating the distance itself
  read a 4 m wall ~9 % long and refused nearly every texel), then a GATHER — each mesh drawn in its own UV layout into its
  layer of an Rgba16Float atlas (512², ping-ponged); each texel projects through the camera and, if in frame, visible and
  green, updates a Welford mean / M2 (count capped at 255: an exponential window). Shooting: the meshes drawn from the
  camera sampling the atlas → screen colour + coverage (n / 8) and variance, the plate's size. The keyer
  (`key_learned`) blends it with the estimate by coverage, a STAT3 reduction matches drift (live / learned per channel,
  0.5–2), and the black clip becomes 3 σ of the learned colour difference. Runtime: `LearnSpec` from `content.key`
  (camera, screens — `venueLink.screensDoc`, a plane written with an empty source —, learn, clear, learnFile, uid),
  meshes from `calib3d::Renderer::mesh_buffers`, the camera through `view_and_proj_plate` (the lens WITHOUT overscan);
  saved (`.vpscreen`: a 256-byte JSON header + raw half floats) when learning stops, read once when it opens; status in
  the vpPose report as `learn`. Proven by `cargo test` (`learn::tests`: a synthetic cyc, wall + floor, lit with a hot
  spot, a falloff and a shadow band — 100 % covered, 0.85 % from the truth from a new pose, a 50 % veil read at |α −
  0.5| 0.042 where the estimate reads 0.395, a 30 % light drop absorbed), `npm run test:engine-vp-learn` (a FreeD
  camera, a Virtual camera standing in for the camera picture: frames, coverage, the Screen view's light, save, Forget,
  read back after a restart) and `npm run test:vp-learn-e2e` (in the app: the screens and the file built by the app,
  saved beside the project). `verify:invariants` pins the per-pixel distance, the plate lens and no `clear_texture`.
- **SDI program out (VP-K K7-3).** `VpStage.programOut` → `vpStage.sdiOuts` → the VP message's `sdiOuts` (main forwards
  it whole) → engine `sdiout.rs configure`. Per output: a thread opens the card (`sdi.rs play`: `IDeckLinkOutput`
  EnableVideoOutput in the mode's FourCC, two BGRA frames used in turn, `IDeckLinkKeyer` Enable(external) for key &
  fill, `DisplayVideoFrameSync`) and sets `ready`; only then does the render thread (`runtime.rs`, after the keys) PACK
  each new picture — scaled to the mode, in BGRA byte order, opaque, or the key's premultiplied matte texture with its α
  for key & fill — and start a read-back into a ring of 3, never waited for (a full ring drops and counts). `auto` =
  `mode_for(plate w, h, fps)`, the nearest progressive mode. Status (`sdiOuts` in vpPose): opening / ok (frames,
  dropped, reference lock) / error + why; a failed card is retried every 5 s. The interfaces are hand-declared from the
  SDK 12.0 IDL like K1's input (`verify:invariants` pins their IIDs and method order). Proven WITHOUT a card: `cargo
  test sdiout` (the mode table's FourCCs; the pack pass read back — scaling, BGRA order, opaque vs α), `test:engine-vp-
  feed` §G (no driver: the status says why, the key goes on), `test:vp-stage` §10, `test-vp-shoot-e2e` §9 (the
  inspector's status line). On a card: runbook B13.
- **Plate + matte with a take (VP-K K7-2).** `vprec.rs`: armed by `vptake.rs start` when the message carries
  `record.surface` (the host sends the green-screen Stage's key unless `VpStage.recordMedia === false`; main's
  `engineHost.vpTake` passes it through), finished by `stop` (the summary is the answer's `plate`, mapped by
  plugin.main to `VpTake.media` with relative paths). On the render thread, `runtime.rs keyed` calls `vprec::frame` per
  NEW plate frame of that key: one PACK pass (plate → RGBA8 opaque, the keyer's `matte()` α → grey) and two read-backs
  into a ring of 4 slots — never a wait; no free slot = a dropped frame, counted. A worker thread polls the device for
  the maps, strips the 256-byte row padding and feeds two `encode::Mp4Writer`s (24 Mb/s, the plate's rate from
  `plate::fps_of`, else 30) and writes the index line (`n` = its frame in the MP4s, `t`, the plate's `tc`, the `ltc`).
  Proven by `cargo test vprec` (30 frames keyed, recorded, decoded back by `mf::Mp4In`: plate colours and matte black /
  white exact, timecodes 10:00:00:00 → 10:00:01:04, none dropped) and `test-vp-shoot-e2e` §9 (a take of the made key on
  a pattern feed: two MP4s + the index under assets/takes/, every frame numbered with its timecode).
- **Green-screen Stage (VP-K K7-1).** `VpStage.kind: 'greenscreen'` (absent = wall). `vpStage.ts compileStage`: the
  inner Virtual camera surface as before; no outer / eye; the screens are NEVER given projection fields (only a stray
  `vpWorld` is reported); `ensureGreen` makes `managed.feedSurface` (VP_SDI, `{ input: 'decklink' }`) and
  `managed.keySurface` (VP_KEY `{ plate: feed, background: inner, camera, screenIds, uid }`) and owns ONLY those four
  key fields (`KEY_OWNED`) — strength, AI, finishing are the operator's and never drift. `editStage` on a kind switch
  releases the projected screens and removes the eye (to green), or removes feed + key (to a wall); `deleteStage` /
  `managedCount` / `managedBy` include feed + key; `adoptStage` keeps a green Stage's screens and takes the Key's
  re-pointed camera / screens. Shoot mode (`vpShootActions.ts setKeyView / setKeyAssist / setOffScreen / keyState`)
  writes the Stage's managed key through `vpStore.patchKey` → `applyPlan` (the one door a plugin writes surfaces by,
  and only a managed key); the panel, the tablet's **Key** group and OSC `/artlux/vp/key/{view,ai,offscreen}` call them.
  `recordTake` puts the key's settings (no meshes / paths) into the take header's `meta.key` and `VpTake.key`. Proven by
  `test:vp-stage` §9 (17 checks: projection released, eye removed, feed + key made and idempotent, the operator's key
  settings never drift, a re-pointed plate reported then re-applied, screens reach the key, a missing key recreated,
  back to a wall, delete, Keep, bystanders untouched).
- **Garbage matte (VP-K K5).** The Key's Learn camera + screens give a FOOTPRINT every frame: `runtime.rs
  learned_screen` renders `learn.rs Learner::render` from the plate's pose whenever the meshes and the pose exist —
  learned or not (frames 0 → no learned screen, still the footprint: the variance target's α, 1 where a screen mesh
  covers the pixel) — and hands it to the keyer as `Keyer::footprint`. `Settings.garbage` (`content.key.garbage`:
  absent = Off, `keep`, `world`), `garbageGrow` px (default 8; the MORPH pass's max / min, H + V) and `garbageSoft` px
  (default 4, its box blur) shape it in `gm[0/1]`; the MATTE ends with `a2 = mix(oa, a2, g)` and the plate colour off the
  screen — `oa` 1 for keep, for world 0 or, with the AI assist on, smoothstep(0.3, 0.7) of the person value (the
  refitted q when refining, else the raw mask). Proven by `cargo test` (`keyer::tests::the_garbage_matte…`: wall, lamp,
  an arm past the screen's edge, in all modes) and `test:engine-vp-learn` §4 (a tracked camera panned past the screen's
  edge: off / keep keep it, world removes it, with and without anything learned). `verify:invariants` pins off by default,
  the footprint without learning and the person-only keep.
- **Finishing (VP-K K6).** `Settings.wrap` / `wrap_radius` / `shadow` (`content.key.wrap`, `wrapRadius`, `shadow`;
  all absent = off). SHADOW: the MATTE stores in the screen texture's α the luma ratio of the plate to the screen it
  compared with, gated by the screen's chromaticity (smoothstep(0.06, 0.03) of the rg-chroma distance), snapped to 1
  above 0.95, × the LEARNED coverage (the local estimate absorbs a broad shadow — measured: a 45 % shadow read as none),
  and 1 off the garbage footprint; OUT multiplies the world by mix(1, ratio, shadow × (1 − smoothstep(0, 0.1, α))). LIGHT
  WRAP: OUT averages the world over two rings of 8 taps (`wrap_r`, ½ `wrap_r`) weighted by each tap's transparency, and
  adds wrap × that mean × (transparent share) × α to the premultiplied foreground. Cost at 1080p within the timing's
  noise (0.71 vs 0.90 ms, RTX 5090). Proven by `cargo test` (`keyer::tests::light_wrap_and_shadow…`: a 45 % floor shadow
  carried as 0.48, none on the plain screen, none from a grey stand, none without a learned screen; the actor's edge
  reddened by a red world, his middle not). `verify:invariants` pins off by default and the learned-only shadow.
- **AI assist (VP-K K4).** The keyer's MATTE takes an optional person mask (R8, any size): judged over a 3 × 3
  neighbourhood of `amargin` mask texels (6 — its lag), the minimum's smoothstep(0.80, 0.95) is the CORE (`max(a,
  core)`, and a core pixel the key read as screen keeps its plate colour — a green costume is not spill), the maximum's
  smoothstep(0.20, 0.05) is OUTSIDE (× (1 − outside)); the colour key keeps the band between. K4-2 (owner's decision,
  2026-12-05): the mask is made IN THE ENGINE — `assist.rs`, ONNX Runtime 1.24.4 with the DirectML EP, LOADED AT RUN TIME
  (`ort` rc.12, load-dynamic, API 24; `onnxruntime.dll` + `DirectML.dll` + `models/modnet.onnx` beside the engine, staged by
  `npm run fetch:onnxruntime` — Microsoft's NuGet packages, pinned by SHA-256, Authenticode-checked — copied by
  build-engine.cjs, shipped by the package), MODNet (Apache-2.0) at 768 × 448: the render thread shrinks each new plate
  frame on the GPU and starts its read-back, the worker thread waits for the map, runs the net on the newest frame
  (busy → dropped) and publishes the newest mask; margin 4.5 texels (~11 px of 1920). Measured on the RTX 5090: 8.1 ms
  median a frame, the picture behind the mask in use 33 ms old at a 30 Hz tick (one tick). K4-3 — THE REFINED EDGE
  (`Settings.refine_bits`, default 1|2|4|8): a guided filter (He et al.; guide = plate luma, p = the mask, radius
  `GF_TEXELS` 2.25 mask texels, ε 3e-3; three compute passes before the matte) refits the mask to the picture, q = ā·I +
  b̄; bit 1 fills smoothstep(0.35, 0.65, q) like the core; bit 4 drops that fill where the pixel's chromaticity is
  screen0's (smoothstep(0.015, 0.045)); bit 8 holds it, where mn < ~0.4 (the outline), to a pixel clearly off that hue
  (smoothstep(0.08, 0.16)); bit 2 clears q < 0.1 where mn < 0.5. Measured by `assist::tests::mask_quality` (manual:
  truth = the keyer on the clean clip, the plate rebuilt hard — green shirt, a stand, 2.5 stops falloff; columns
  |Δα|, fog, holes, shirt, stand, edge band, and over time the moving edge's boil and the still pixels that toggle). Without the files the status says why and the
  app's segmenter below is the FALLBACK (it stands down for every Key the engine covers). The app's mask source adds
  no binary: `vpAssist.ts` runs MediaPipe's landscape selfie segmenter (Apache-2.0, 256 × 144, staged by
  `fetch-mediapipe-assets`) through @mediapipe/tasks-vision on the GPU delegate, on the engine's preview of the plate
  (the Camera View's door), and sends `vp:keyMask` → main → engine `keyMask` (base64 bytes); the runtime keeps the
  latest per Key and ignores one older than 0.4 s; status `assist` in vpPose. Measured on a real green-screen clip
  (Mixkit, 720p, RTX 5090): 12.5 ms a picture, 15 masks a second, the mask = the person. Its LAG is the path's
  (preview ≤ 20 Hz + inference + two IPC hops — not measured end to end; ~60–110 ms by its parts); an in-engine
  runtime would cut it (plans/vp-keyer.md, owner decision). Proven by `cargo test` (`keyer::tests::the_ai_mask…`: a green
  shirt 100 % holes → 0 % inside the lag band, a light stand removed, no fog, the shirt stays green),
  `test:engine-vp-feed` §F (a mask over the wire keeps a green costume; stale masks are refused) and
  `test:vp-assist-e2e` (a real person, in the app: the ENGINE's masks, one tick behind, the app's segmenter stood down),
  `assist::tests::modnet_on_a_clip` (manual: MODNet on DirectML, its time, its mask). `verify:invariants` pins sure-only,
  the 0.4 s refusal, the lazy load, the run-time-loaded pinned ONNX Runtime and the render thread never waiting for it.
- **Takes (UX6).** Recorded in the ENGINE, at the packet: `trackin.rs record_take` runs in the FreeD reader right after
  ingest and the LTC stamp, formats one line per sample (raw packet, `place()` of the unfiltered tracker pose, the
  sample's tc) and hands it to `vptake.rs`'s writer thread (a BufWriter; a slow disk never stalls a socket). Main picks
  the file (`<project>/assets/takes/`, never overwriting) through the SDK's `vp.take` door (engineHost `vpTake`, answered
  in order by `vpTake` lines), and at stop writes the CSV with `vpTakeFile.takeCsv` and the OpenTrackIO file with
  `vpOpenTrackIO.takeOpenTrackIO` (both pure; `npm run test:vp-take`; `vp:takeExport` remakes both). OpenTrackIO's frame
  is C·R·Cᵀ with C = (x, −z, y), and pan / tilt / roll are read back in its intrinsic Z-X-Y order — `test:vp-take`
  proves the signs on the camera's forward / up vectors, and with `OTIO_SCHEMA=<official schema.json>` validates every
  sample against the published schema (ajv 2020). The
  finished take is a `VpProjectData.takes` entry, its paths relative to the project folder. Proven by `npm run test:ltc`
  (the engine with a real LTC signal: every 50 Hz packet, every sample stamped, the timecode advancing at 25 fps across
  the take) and `test:vp-shoot-e2e` (in the app: OSC start, tablet stop, the files, no gap, the CSV's pan = the sent
  pan, the OpenTrackIO pan = −the sent pan, Write again).
- **3D overlays (UX4, [plans/vp-ux.md](../plans/vp-ux.md) §6)** — all in the scene-viz `VpCameraViz.tsx`, editor-side
  (the engine's own 3D window draws none of them). The **frustum border** is not rasterised: in clip space `ndc.x = k`
  is `x − k·w = 0`, a plane in world space, so `vpOverlay.ts` (pure) clips each screen triangle against the frustum at
  three levels — picture `k = 1`, frame `1/(1+overscan)`, feather `1 − soft` — on the overscanned matrix
  `vpProjection.vpViewProj` (the projection's own), and emits the side-tagged edges as segments plus the band (picture
  minus frame, four convex pieces) as triangles. Points are lifted 0.4 % toward the camera's eye — the same ray, so the
  same ndc, but in front of the screen for the depth test. `npm run test:vp-overlay` holds every point to its `|ndc|`
  and checks lengths, area, tessellation, misses and the near plane; `npm run test:vp-overlay-e2e` checks in the real
  3D view that the edge line sits on the projected red picture's edge (median 0.5 px), follows a 4° pan, and the rest
  below. Buffers are fixed-capacity and rewritten in place with a draw range (a geometry swap per pose freezes the
  WebGPU view) — `verify:invariants` holds that and the shared matrix. The band is 6 % opaque because blending is in
  linear light (14 % read as a solid pink frame and hid the edge line). The **ghost** reads `vpStore.poseAgo` (a 2 s
  ring of reported poses) at `delayMs` before the newest; it shows while the Health panel is **mounted**
  (`healthMounted`), and the **handle** while the VP browser is (`workspaceMounted`) — mount counts, because a plugin
  cannot ask the host which context is active. **Set stage origin from tracker now** is `vpPlace.stageFromPose`: it
  inverts the engine's `world = stage ∘ tracker ∘ nodal` (trackin.rs `place`) for the lens in the tracker's frame, then
  takes a yaw-only stage putting it at x = z = 0 at the same height, heading −Z (unit-tested in `test:vp-overlay`; the
  e2e test checks the picture returns to its pre-pan pixel). Overlay switches are `localStorage['artlux.vp.overlays']`.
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

- **LTC timecode (VP4 §5.3).** `VpProjectData.ltc = { device, channel }` (core, optional). The renderer sends
  `ltcMessage()` on `plugin:vp:ltc` → `engineHost.noteLtc` → the engine's `{"type":"ltc","device","channel"}` (kept
  and re-sent on every `hello`); `plugin:vp:ltcDevices` → `engineHost.ltcDevices()` → `{"type":"ltcDevices"}`, answered
  by the engine with `[{name, channels}]`. The engine (`ltc.rs`) captures the input with WASAPI shared mode (the
  `windows` crate it already links — JUCE's C API in `audio.rs` is output-only) on its own thread, feeds `tc.rs`, and
  places each word at the QPC instant its first bit was captured. `tc_at(instant)` extrapolates from the newest word;
  `trackin.rs` stamps every FreeD sample with it at arrival, and `vpPose` carries a top-level `tc` plus each camera's
  newest stamp. `ARTLUX_LTC_FILE=<wav>` replaces the device with a looped real-time WAV; `npm run test:ltc` encodes
  its own LTC and checks lock, rate and the per-camera stamp.

- **Measured delay (VP4 §5.4).** `engine/…/autodelay.rs`: the request `{"type":"vpMeasureDelay","camera","surface",
  "seconds"}` (or `"cancel":true`) starts a `Session` on the render thread, which polls `Tracker::raw_since` (raw
  orientations, before filter / delay / predict, on the tracker's clock `now_s`) and reads the feed surface back at
  160×90 through `bakescale::Scaler` only when its generation moved (a NEW frame). `tick_with` draws the sources while a
  session runs even when the engine owns nothing. When the window closes, a thread of its own turns frames into image
  speed (phase correlation: mean removed, Hann window, 256×128 radix-2 FFT, parabolic sub-pixel peak) and quaternions
  into angular speed, resamples both to 1 kHz, z-scores them and cross-correlates over ±300 ms with a parabolic peak;
  confidence = peak × (1 − next-best lag outside the main lobe / peak). One `{"type":"vpDelay","camera","surface",
  "ok","delayMs","confidence","peakCorr","why","frames","samples"}` answers. Main: `engineHost.measureVpDelay` (waiters
  by camera, timeout seconds + 15 s) / `cancelVpDelay`, lent as `MainPluginContext.vp.measureDelay/cancelDelay`, relayed
  as `plugin:vp:measureDelay` / `vp:cancelDelay`; the UI is the plugin's `vpDelay.tsx`, which never applies on its own.
  `npm run test:autodelay` proves it end to end without a camera through the test hook `ARTLUX_VP_TEST_FEED=1` (+
  `ARTLUX_VP_TEST_FEED_DELAY_MS`): the measured surface shows a noise texture following the tracker's own yaw / pitch
  that many ms late. Never set it in the app.

- **Outer frustum, feather, overscan (VP3-3).** `TrackedCamera.source = { kind: 'fixed' }` (the `vp` message sends
  `fixed: true`, no port) and `TrackedCamera.overscan` (a fraction; the `vp` message carries it, and
  `vpProjection.vpViewProj` multiplies both tangents by `1 + overscan` so the editor agrees with the engine).
  `SceneModel.uvProjUnder = { surfaceId, from? }` is the outer source; `resolveVpProjectedScene` derives its
  `view`/`eye` when `from` is a `vp:` camera. Both engine paths send it as `under: { surface, proj? }` next to
  `surface`/`proj` (`engineView.engineUnder`, used by `engineContent` and `venueLink.planeSrc`; `under.proj` has
  `follow`, `soft 0`, no cull, no occlusion), and `modelBindings()` lists its surface so every pump streams it. The
  blend is `mix(under, inner, w)` with `w` the inner projection's own edge ramp × facing × occlusion, written once in
  `projectedMapping.ts` (GLSL `BODY_FRAG` and the node twin): with no under source it is the old `inner × w` exactly.
- **Camera View (VP-UX §5.1, UX2).** `VpCameraView.tsx` registers the dock tab `vp.cameraView` and the viewport
  `vp.viewport.camera` (a context's `companion`). The picture comes through the engine's film-preview door, not a new
  transport: `vp:watchPictures` (plugin main) → `ctx.vp.watchPictures` → `enginePreview.watch` → the engine's
  `{"type":"previewWatch","pid","max":960,"surfaces":[…]}` (preview.rs). A watched surface is a ring of kind
  `surface` (path = surface id, idx = its picture's generation), shrunk at most every 50 ms, sent whoever owns the
  wire (it replaces nothing the app draws), and it keeps the engine drawing its sources while watched (runtime.rs
  `tick_with`). The renderer receives it with `createEnginePreviews('surface')`. Each view asks only while mounted
  AND laid out (a hidden tab asks for nothing); its loop is the Program Preview's — ≤ 20 Hz, canvases only, no React
  state per frame (`verify:invariants`). `npm run test:vp-camera-view` checks the picture's centre pixel and the rate.

## See also

- [plans/virtual-production.md](../plans/virtual-production.md) — the whole VP plan
- [plans/vp-kickoff-a6000.md](../plans/vp-kickoff-a6000.md) — the first hardware day
- [OSC.md](OSC.md) — the other tracking input, which runs in the app rather than the engine
