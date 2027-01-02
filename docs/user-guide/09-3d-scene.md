# 9. 3D scene

The **3D Scene** lays out fixtures in real‑world space and previews the show in 3D — handy for venue
design and client previews. It lives as a **split pane** beside the Stage (toggle it with the
split‑view button in the Stage's top‑right toolbar; drag the divider to resize).

![The 3D scene split pane and its outliner](images/12-3d-scene.png)
*The 3D Scene (center‑right) with its outliner: OBJECTS (a "Screen 1" plane, models), FIXTURES, and a LIGHTING section. The LEDs light up with live output colors, so the view matches what your rig is doing.*

---

## Navigate the camera

| Input | Action |
|-------|--------|
| Left‑drag | Orbit |
| Middle / right‑drag | Pan |
| Wheel | Zoom |
| Click empty space | Deselect |

In **Box select** (**Q**) the left button draws the selection box and drags the selection, so the camera
moves the Rhino way there: **right‑drag orbits**, **middle‑drag pans**, the wheel zooms.

### Top, Front, Right — the flat views

The **view picker** in the 3D header switches between **Perspective** and six flat (orthographic) views:
**Top**, **Front**, **Right**, **Back**, **Left** and **Bottom**. A flat view has no perspective — a plan
from Top, an elevation from Front — so a row of fixtures that should be straight *looks* straight, and two
things at the same height line up on screen.

- **Keys** (with the pointer over the 3D view): **1** Front, **3** Right, **7** Top — the numpad or the top
  row; hold **Ctrl** for the opposite side (**Ctrl+7** Bottom). **5** or **0** goes back to Perspective,
  exactly where you left it.
- **A flat view pans and zooms; it does not rotate.** Left‑drag does nothing there — that keeps Top a true
  plan. To look around, go back to Perspective.
- The view you switch to keeps what you were looking at in the middle, at the same size on screen.
- **The corner axis widget** (bottom-right of the view) switches too: click an axis end and the view looks
  along it — red X → Right, green Y → Top, blue Z → Front, the small grey ends → the opposite side.
- **The grid follows the view's plane**: in Front and Back it stands on the wall plane (X across, height
  up), in Right and Left on the side plane — a ruler for heights and depths, not just the floor. Its numbers
  are still whole metres along the world axis they measure.
- While you **look through a calibrated projector** the picker is greyed: the projector owns the camera.
  Choose **Editor camera** first.

### Four views at once

The **four-view button** in the 3D header (or **Ctrl+Alt+Q** over the 3D view) splits the view into
**Top**, **Perspective**, **Front** and **Right** — the layout Rhino opens with — and back to one view. The
choice is kept on this machine.

- **Perspective** (top right) is where you orbit; **Home** / **F** frame every pane.
- **Top, Front and Right** show the same scene flat: **wheel** to zoom about the pointer, **right‑ or
  middle‑drag** to pan, **click** to select. Each has a ruler on its own plane.
- **Move, rotate and scale in any pane.** The gizmo of what you selected is drawn in all four; grab it
  wherever it is easiest. Front is the natural place to set a height, Top to place something on the floor.
  Grabbing a handle never moves a view, and releasing over another object does not select it.
- **The pane you last clicked is the active one** — its title is outlined.
- **Double‑click a pane's title** to make it the only view (Top as a plan, for instance); the four‑view
  button brings the four back.
- While four views are up the view picker is greyed — the panes *are* the views. Looking through a
  calibrated projector always shows one view.

### Saved views

Save where you are looking from and come back to it in one click — "FOH", "truss from stage left", "plan".

- **Save:** in the view picker choose **Save current view…**, or press **Save current view…** in the **Views**
  section of the 3D workbench's parameter column, and give it a name. A flat view keeps its zoom; a
  perspective keeps the camera's place and what it looks at.
- **Go back:** pick it under **Saved views** in the view picker, or click its name in the **Views** section.
- **Rename / delete** from the **Views** section (the pencil and the bin).

Saved views are part of the **project** — they travel with the show file to the venue PC, and **Undo**
takes a save, rename or delete back. They belong to the room, not to a scene: recalling a scene never
changes them.

### Venue display — Shaded, Wireframe, X-ray

The cube button next to the view picker (or **Z** over the 3D view) steps through how the **venue** is
drawn:

- **Shaded** — as it is.
- **Wireframe** — the models and screens as their edges.
- **X-ray** — the models and screens see-through, so a LED bar behind a wall or a fixture behind a screen
  stays visible while you place it.

Only the venue changes: fixtures, LEDs and beams always draw as they are. It changes this view only — not
the project, not the projector outputs.

### Rendered — see what the light will look like

The **sparkles** button beside the cube (or **Shift+Z**) turns on **Rendered**, a lighting simulation in
the spirit of Blender's rendered view. Use it to judge a look, not to judge content:

- Every moving head throws a **solid beam** in its colour **all the way to the floor**, and lands as a
  **pool of light**; its spotlight casts **shadows** from models and fixtures.
- LEDs and lenses **glow**, corners and the floor under things darken, and a **dark stage floor** catches
  the light even when there is no venue model.
- The room is lit by **the rig alone** — even when **Light gain** is at 0 — beams show even when **Haze**
  is turned right down, and the aiming diagram (the outline circles and rays) is hidden.
- Beams come from **moving heads and other light fixtures**; LED strips and bars glow but throw no beam.

**Colours are tone‑mapped** in Rendered, so they are not the exact values going to the wall: switch back
(the same button or **Shift+Z** returns to the mode you were in) to judge a picture. Rendered works in
**one view** and on the **WebGPU** renderer; in four views, or on the WebGL fallback, it draws as Shaded.
In the editor's own 3D view the eight brightest heads cast real pools and shadows — on a bigger rig the
beams still draw, the dimmer ones without a pool (brightest first, for as long as they fit the drawing budget: a
rig of hundreds of narrow beams draws whole; a huge rig of wide washes filling the view drops its dimmest). The **engine's 3D window** (below) lights the room with
**every** lit head, and up to **64** of them cast shadows — the brightest of those whose light you can see.

### Frame what you are working on

- **Zoom extents** (the frame button next to the view picker, or **Home**) fits every model and fixture in
  the view.
- **Zoom to selection** (**F**, or the numpad **.**) fits only what is selected — the selected fixtures, or
  the selected model. With nothing selected it frames everything.

Both keep the direction you are looking from; only the distance (or the zoom, in a flat view) changes.

### The 3D view on its own screen

**With the native engine** (on by default on Windows; *Preferences ▸ Engine* says whether it runs, and turns it off from
the next start — macOS and Linux have no engine, so there the button is greyed out and the **Rendering** settings say
they change nothing on that machine, though they are still saved with the show), the **window** button in the 3D header
opens the 3D view in **a window of its own**, drawn by the engine rather than by the editor. It is an
ordinary window: drag it to any screen, resize it, maximise it — moving it costs the editor nothing.
**It comes back where you left it**: the next time it opens — later in the session, or after ArtLux is
restarted — it is on the same screen at the same size, maximised if it was. The place belongs to the
machine, not the project. If that screen is no longer connected, it opens at its default place instead.

- It opens looking from where the editor's 3D view looks. In it, **left‑drag** orbits, **right‑ or
  middle‑drag** pans and the **wheel** zooms; its camera is its own from then on.
- **Click a fixture there to select it** — in the editor, so its inspector and channel strip open there
  as if you had clicked it in the editor's own view. **Shift‑ or Ctrl‑click** adds a fixture to the
  selection or takes it out; a click on empty space clears it. A light is picked by its housing, an LED
  strip anywhere along its length. Selected fixtures show in the accent colour in both windows.
  **A venue model or screen is selected the same way** — click it, and the editor selects it (its card
  opens there); the engine window outlines it and shows its handles, so you can move, turn or scale it
  there too (Move, Rotate or Scale, as chosen in the editor; one Undo step). The editor's view of the model
  catches up when you let go. A fixture mounted on a screen still wins over the screen behind it, as in the
  editor.
- **Move, turn and scale the selection there.** The handles of the tool chosen in the editor appear in
  the engine window too: with **Move**, drag the red, green or blue arrow to slide the selection along X, Y
  or Z; with **Rotate**, drag a ring to turn it about that axis; with **Scale**, drag a handle to stretch a
  single fixture, or to spread a group apart or pull it together along that axis. It follows the editor's
  **World / Object** axes and its **snap**, the editor's own view follows the drag, and each drag is one
  step to **Undo** — exactly as if you had dragged the handle in the editor. (Clicking a fixture that is
  part of a selected group keeps the group, as in the editor; click empty space first to start over.)
- It shows the **venue models**, the **screens with their live pictures**, **every LED in its live
  colour**, the **light fixtures** (as housings) and the floor grid **with its numbers**, drawn as the
  editor draws them — the lines follow your zoom (centimetres up close, tens of metres across a venue),
  whole metres are numbered along both axes where you are looking, and a small gnomon marks the origin;
  the editor's own grid and number settings turn them on and off — and follows every change you make in the editor within a quarter of a second.
- **It looks like the editor's view.** In Shaded the venue is lit the way the editor lights it (the same fill, brighter
  with **Environment** on), on the editor's background, and every moving head is the same body — base, yoke and head,
  sized from its fixture profile — turning with its pan and tilt, its head glowing in the colour it is putting out.
- **Every lit head throws its beam**, the way the editor draws it: the haze cone in the head's live colour
  (the same **Haze** setting; the **Rendered** look when the editor's 3D view is in Rendered — solid shafts to
  a dark stage floor, **every lit head** lighting the floor and the venue — up to 64 of them casting shadows,
  chosen by how bright they are among those whose light lands in view (the eight brightest sharpest; past 64, a
  head lights through what is in their way). When many heads move at once, the eight brightest shadows follow
  their heads exactly and the others catch up within a fraction of a second — surfaces taking the light the way the
  editor's do: a polished floor or a metal truss catches a bright highlight where it mirrors a head, a matte
  wall spreads it evenly, and a venue model's own shine and glow (as its file sets them) come through; even
  where no head points, shiny paint and glass softly reflect the same faint room as the editor's; a venue
  model's single-sided faces disappear from behind and its cut-out parts (leaves, mesh, lettering — "alpha
  clip" in the file) leave holes in it and in its shadow — and, on a card that traces rays, in the bounced light,
  the reflections, photo mode and the beams in the haze too — and its glass (see-through "alpha blend" materials) shows
  what is behind it, lit by the heads and casting no shadow, as in the editor — corners
  and contacts darkened (and only those — a far floor or a small fixture seen across the room stays clean), a glow
  on what is bright that spreads as far as the editor's (a hazy rig full of bright
  beams veils the whole picture there too),
  and the same tone curve as the editor, so colours there are for looking, not for judging content), and the **cone outline** where the beam meets the floor. The heads selected in the editor
  get the whole outline — the beam's axis and its edges — so you can aim on the editor's channel strip and
  watch the beam swing on the other screen. A head that is dark, or whose shutter is closed, throws nothing.
  Haze cones are drawn brightest first for as long as they fit a drawing budget, the same one the editor uses:
  a big rig of narrow beams is drawn whole, and only a huge rig of wide washes filling the view loses its
  dimmest cones (their outline and the light on the floor stay).
- **The projection preview comes with it.** Content on a venue model shows the way the editor shows it:
  a **screen named inside a Blender model** shows the picture you bound to it, a whole model shows its
  surface through its **Mesh UVs** or **projected** (from view or from a calibrated projector, with the
  same edge fade, back-face option and shadowing), and every **projector frustum** is drawn — the
  calibrated ones and the projectors placed in the model file.
- **Haze you can see the light in.** In the Rendered look the engine window fills the room with the scene's **Haze**:
  each head's beam is the light scattered in it — cut off where a truss or a model stands in its way, carrying its gobo's
  pattern through the air, fading as it spreads. (The editor's own view keeps its cones.)
- **Projectors light the room.** In the Rendered look a projector does more than paint its picture on the surface it
  projects onto: everything else in its frame catches the picture too — the floor in front of the screen, a set piece,
  a performer standing in the beam — and whatever stands in the way casts a shadow behind it. In haze you see the beam
  itself, in the picture's colours. Up to four projectors light the room this way. The brightness follows the picture:
  something halfway between the projector and its screen catches it about four times as bright. **Projector beams**
  (in the scene's lighting settings, beside Haze) sets how strongly the beams show in the air — 1 is the same as the
  heads' beams, lower is subtler, 0 hides them — without changing what the projectors light.
- **LED fixtures light the room.** In the Rendered look the engine window lets every pixel fixture — tape, battens,
  bars — light what is around it in its own colours: the floor under a run of tape, the set beside a batten, the haze
  round them. A chase runs across the floor as it runs along the tape. **LED light** (beside Haze) sets how much: 1 is
  the standard brightness, 0 turns it off (the LEDs themselves still glow). The light does not cast shadows.
- **Every head casts shadows.** In the Rendered look the engine window traces a ray from every lit surface — and through
  the haze — to every head, so a truss, a set piece or another fixture shadows each beam, however big the rig (on a
  graphics card that can trace rays — every RTX). The shadows are soft-edged, as a real lens makes them, and corners
  and contacts darken naturally (ambient occlusion from the real geometry, not a halo). A head never shadows its own
  beam — however deep its body — but its base does, as on the real fixture: a head **standing** upright and tilted
  straight down points into its own base and lights nothing beneath it. A head on a truss hangs yoke-down.
- **Beams the size and brightness of the fixture.** In the engine window a head's pool is as wide as its lens says —
  half as bright at the beam angle, fading out at the field angle — and the beam leaves the whole lens, not a point. A
  narrow head is as much brighter as a real one is: the same light squeezed into a tighter cone, so a beam fixture
  punches through the haze and a wash spreads softly.
- **Glow.** In the engine window a light's glow is the haze it lights — round each lens, along each LED bar — so it is
  as strong as the haze is. **Glow** (beside Haze) adds the glare a camera sees on very bright things: 1 is the standard
  look (only what is past white), 0 turns it off, higher spreads it further and to less bright things. The editor's
  viewport uses the same setting for its own bloom.
- **Upscaling (sharpness against speed).** On an NVIDIA RTX graphics card the engine window draws with DLSS.
  **Upscaling** (beside Glow) chooses how:
  - **Auto** — the default. Full size up to a 1440p window; above it (a 4K window) Quality, where full size would cost
    twice the time. Leave it here unless the window is slow or you need the last bit of sharpness.
  - **DLAA** — always full size: the sharpest, and the slowest on a 4K window.
  - **Quality**, **Balanced**, **Performance**, **Ultra performance** — the scene drawn smaller and rebuilt to the full
    window by DLSS: each step faster and a little softer. Reach for them when a 4K window with a big rig in haze is
    not smooth.
  - **Off** — plain edge smoothing, and none of the traced light below. It is **not** the fast choice: without DLSS the
    beams in the haze need more samples, so a big rig in haze is slower on Off than on Auto. Without DLSS (another
    graphics card) the window always works this way.

  **A build without DLSS** (the regular ArtLux release, for now) shows **SMAA (no DLSS in this build)** in place of
  the list: the window always works as Off. The project keeps its Upscaling choice for a machine that has DLSS.

  As a guide, with a hundred wide heads in haze on a 4K window: Auto takes about half the time of DLAA, Balanced and
  Performance less again, and Off the longest of all.
- **A venue model's textures shape the light.** Besides its colour, shine, metal and glow, a model's file can carry a
  *normal map* (fine relief — brick joints, panel seams, a woven fabric — that catches the light without extra
  geometry) and an *ambient occlusion map* (darkness baked into its creases and corners). The engine window uses both:
  the relief catches and loses the heads' light as the surface turns, and the baked darkness dims the soft room light
  in the creases while a head's own light falls there as it would anyway. A glow set brighter than 1 in the file
  (Blender's emission strength) and textures the file scales, moves or rotates come through as well. A map the file
  puts on a **second UV map** (some baked ambient occlusion does) is left out, so a model exported with one UV map
  shows everything.
- **On a card that traces rays, the light is traced.** With any Upscaling choice but Off, the engine window follows
  the light further than the editor's view does:
  - **The grain is cleaned.** Soft shadow edges and the darkening where things meet come out smooth (DLSS Ray
    Reconstruction does it).
  - **Light bounces.** Light that lands on a surface is thrown on to what faces it: a pool on a pale floor lights the
    wall beside it, in the floor's colour — a red floor throws red. Pale surfaces bounce the most; Rendered's own dark
    stage floor bounces almost nothing.
  - **Screens light the room.** A screen showing a picture throws that picture's light on to what faces it: an LED wall
    that is red on the left and green on the right lights the floor in front of it red on the left and green on the
    right, brighter the closer it is. A mesh wearing content lights the room too; projected content throws its
    picture's average colour. An unlit model with no content (a baked venue) throws nothing.
  - **Glossy surfaces reflect the room.** A shiny surface — a polished floor, metal truss, a glossy set piece — shows
    what is in front of it: the screens' pictures, lit objects, the heads' bodies. A venue model is reflected with its
    own textures — a patterned wall shows its pattern in a polished floor, with its relief and its glow — and the light
    it bounces and the photo below see them too. The shinier the material, the
    sharper the reflection; a satin finish blurs it, and a matte one (roughness from about 0.75 up) keeps only the soft
    room reflection it always had. Rendered's own stage floor is matte, so the reflections show on a venue's own glossy
    materials. The beams in the haze show in the reflections too — a mirror floor shows each beam rising from its
    pool — and an object seen in a reflection through haze is dimmed by the haze in front of it. A big rig over a
    glossy venue spends noticeably more time on this; **Beams in reflections** (Rendering ▸ Lighting) turns it off.
- **Real glass bends what is behind it.** A model whose glass was exported as *real* glass — glTF's "transmission"
  material, which Blender writes for a Principled BSDF with Transmission — is clear in the engine window, and on a
  card that traces rays it bends what is behind it the way glass does: a glass ball shows the room behind it upside down,
  a thin sheet (a window pane) lets it straight through. Rough glass is frosted. Where the file gives the glass a
  thickness and a tint (its "volume"), the colour deepens with the distance the light travels inside — an amber
  figure is pale at its thin edges and deep where it is thick — and what is seen through it can be off screen.
  The editor's Rendered view shows real glass too, in its own simpler way (it bends only what is on screen behind
  the glass). Glass made the other way — "alpha blend", a see-through surface that does not bend — is drawn as
  before. Real glass lets the light of the heads and of an HDRI's sun through, coloured and dimmed by the glass — an
  amber figure throws an amber shadow, a clear pane barely any — and the beams in the haze pass through it the same
  way (the light is not focused into bright spots, as real glass would). *Refine when still* bends light through it
  too, and a mirror or a polished floor shows it clear. On a card without ray tracing the Rendered look still shows
  what is behind the glass, tinted and frosted, but only what is on screen and less bent (a glass ball shifts the view
  behind it rather than turning it over), and the glass casts no shadow. In the **Shaded** look real glass is simply
  see-through. Real glass costs time only where it is on screen: a 4K window full of glass panes and balls over a big
  rig in haze spends about 1.5 ms more a frame where rays are traced (a fifth of a millisecond without them) and still
  shows 60 frames a second, so there is no switch for it. If
  glass looks solid or grey and does not bend, the file's glass is not "transmission" — in Blender, raise the
  Principled BSDF's *Transmission* (not *Alpha*) and export again.
- **Refine when still — a photo of the scene.** On the same cards, switch on **Refine when still** (under Upscaling).
  Once the camera and the show have not moved for a moment, the engine window keeps tracing the light — more bounces,
  truer soft light and reflections — and the picture settles over a few seconds; the line under the switch counts the
  progress and says **Refined** when it is done. Anything that moves — the camera, a cue, a light — returns the
  real-time look at once, and refining starts again when it stops. The beams in the haze stay as they are. It is off by
  default because the picture visibly changes when refining starts.
- **Save still.** **Save still…** (under the switch) saves what the engine window shows as a PNG, at the window's size,
  wherever you choose. For the cleanest picture, wait for **Refined**, and clear the selection first — a selected
  object's handles are saved with it.
- **Rendering settings — tune the engine window's look.** The **Rendering** section of the 3D inspector (beside
  Lighting) holds everything the engine window's Rendered look is tuned by. They are saved with the show, so the look
  is the same on the design machine and the venue machine. A value you have changed shows **↺** to put it back, and
  **Reset all to defaults** puts them all back.
  - **Environment** — the light round the stage. By default it is a built-in studio room, kept faint so the rig's
    own light reads. **Choose HDRI…** lights the scene with a photographed panorama instead — an `.hdr` or `.exr` file,
    the kind free HDRI libraries such as Poly Haven offer: its sky, windows and lamps light the venue and show in every
    glossy surface, in the editor's Rendered view and the engine window alike. *Intensity* sets how bright its light is
    (1 = as photographed — a sunny sky is far brighter than a studio); *Rotation* turns it about the vertical, to bring
    its sun or brightest window round to where you want the light to come from. **↺** goes back to the studio room.
    The panorama is part of the project: collect the project and the file travels with it. The first time a panorama
    is used, the engine window takes a moment to prepare it (it keeps the studio room meanwhile); after that it is
    instant. A 4K panorama is used at 2K — its light is blurred anyway.
    **Its sun casts shadows.** In the engine window, on a graphics card that traces rays (NVIDIA RTX and the like),
    the panorama's brightest patches — a sky's sun, a studio's softboxes — are lit as real lights: the venue casts
    their shadows, sharp under a clear sun and soft under a big softbox, and they turn with *Rotation*. Glass catches
    the sun too, and is shaded where something solid stands between it and the sun; glass itself lets the sun through
    and casts no shadow. Nothing else
    changes: the rest of the panorama still lights the room, and the total light is the same. A panorama with no patch
    much brighter than the rest (an overcast sky) has nothing to lift and lights as before. Elsewhere — the editor's
    Rendered view, a card without ray tracing — the whole panorama lights the scene evenly, with no sun shadow. Under a
    **Grounded** backdrop the photographed ground already shows the sunlight, so the venue only darkens it with its
    shadows.
    **It costs little.** A panorama, its sun's shadows and either backdrop add only a small part to the engine window's
    frame — far less than the beams in the haze, or the beams in reflections. When the window is slow, they are not
    the thing to turn off: see *Upscaling* above and **Beams in reflections** under Lighting.
    **Backdrop** chooses whether you also *see* the panorama. **Off** (the default) keeps the dark stage — the panorama
    only lights. **Sky** shows it behind everything, at infinity, and keeps the stage floor. **Grounded** works like the
    HDRI backdrop of a game engine: the panorama is wrapped on a large dome whose bottom is flattened into the ground,
    so the venue stands on the photograph's own floor. That ground replaces the stage floor and behaves like one — a
    head's pool of light shows on it and the venue's shadows fall on it. *Camera height* is how high above its ground
    the panorama was shot (about 1.5–2 m for most libraries): change it until the ground sits flat under the venue
    instead of sliding or stretching as you orbit. *Size* is the dome's radius in metres — larger makes the ground reach
    further before it turns into the walls. *Centre X* and *Centre Z* move the point the panorama is projected from
    (with *Camera height* it is the projection centre a game engine's HDRI backdrop has): put it under the venue, so the
    least-stretched part of the photo's ground is where the venue stands. **Move centre in 3D** puts a handle on that
    point in the 3D view — drag it sideways to move the centre, up and down to change the camera height, and watch the
    ground settle in both the editor's view and the engine window; the ring round its foot is the lighting distance.
    *Lighting distance* is how far from the centre, as a share of *Size*, the ground catches the rig's light and
    shadows; beyond it the ground is the bare photograph. *Blur* softens the backdrop (0 = sharp) without changing the
    light.
  - **Haze** — *Scattering* (how bright a beam is in the haze), *Absorption* (how fast light fades through it: more
    dims far beams and far walls), *Range* (how far from the camera the haze is drawn), *Beam smoothing* (calmer beams
    while things move, at the cost of a slight trail), *Beam samples* (cleaner beams, slower; 0 chooses for you).
  - **Bloom & exposure** — *Exposure* (the whole picture's brightness), *Bloom strength*, *Bloom radius* and *Bloom
    threshold* (how bright something must be before it glows). **Glow** under Lighting still scales the bloom on top.
  - **Lighting** — *Room fill* (the built-in studio room's light; an HDRI has its own *Intensity*), *Contact shadow reach*, *Reflections
    up to roughness*, and a switch for each kind of light: shadows, soft shadow edges, contact shadows, light bounces,
    screens lighting the room, reflections, the beams seen in reflections, projectors lighting the room.
  - **Scans** — for a Gaussian-splat scan of the venue: *Splat budget* (millions; how many splats the 3D view draws at
    once, all scans together — up close a scan shows every splat it has, far away fewer, larger ones, and the budget
    is where that stops: lower it if a big scan makes the view slow, raise it if far parts look soft) and *Splat memory*
    (MB; how much graphics memory a big scan may hold at once — the rest is read from disk as you look around: lower
    it on a card with little memory; too little and parts stay soft while you move). Changing either reloads the scans
    in the engine window for a moment.
  - **Photo mode** — how far **Refine when still** goes: *Samples*, *Bounces*, and how long the view must be still
    before it starts.
- **Gobos, as the heads are set.** In the engine window a moving head's light passes through the gobo its wheel has
  selected — the fixture's own gobo image from the library — turning with the gobo's rotation channel, cut by its iris,
  softened by its frost, multiplied by its prism; the pool on the floor or the wall shows the pattern. (The editor's own
  view keeps plain pools.)
- **Four views follow the editor.** Switch the editor's 3D view to [four views](#four-views-at-once) (its header
  button or **Ctrl+Alt+Q**) and the engine window shows the same four — Top, Perspective, Front and Right, each
  titled in its corner — Shaded, as the editor's are. Top, Front and Right open framed on the venue; Perspective is
  the window's own camera. Switch back and the window is one view again, as it was. The mouse works pane by pane, as in
  the editor: drag in Perspective to orbit; in Top, Front or Right drag with the right or middle button to pan and roll
  the wheel to zoom about the pointer; a click selects through the pane you clicked (and lights its title); the move
  handles work in any pane. **Ctrl+Alt+Q** in the engine window switches the editor — and so the window — between one
  view and four.
- **While it is open, the editor's own 3D view rests.** It says *The 3D view is in its own window* and stops
  drawing, so the editor stays light — drawing the same scene twice cost far more than the engine window
  itself. Everything you do in the editor still reaches the engine window. **Draw here too** brings the
  editor's view back alongside it — for content the engine does not draw yet, or to place calibration
  points in the editor's view — until the engine window closes; **Close the window** closes it.
- **Resize or maximise it at any time**, while the show plays too. If its drawing ever stops, the window opens again by
  itself, where it was; if that happens three times within a minute, it closes and the editor's own 3D view takes over.
- Close it with its own close button or the same header button.

Content the engine
does not draw yet (a video in a format no ArtLux decoder plays, a tracking surface with its calibration overlay…) stays dark there — those stay in the editor's 3D
view for now.

**Without the native engine**, the 3D view stays in the editor window: put the **editor window** on the
screen where you want the 3D view, open the **3D** workbench so the view fills it, and send the panels you
need on the other screen there with **Open in new window** — the outliner's sections, the fixture panels,
the Media Library and the timeline can all go.

---

## Read the scale

The floor grid is a ruler. Its **density follows the zoom, smoothly** — zoom out and the fine lines
fade away while the ten-times-coarser ones take over; zoom in and finer lines fade in between them, so
there is never a jump from one scale to the next. Lines a metre apart when you are looking at the whole
venue, ten centimetres apart when you are down on a single fixture. It
**follows what you are looking at**, so there is always a floor under the thing you are working on even
when that is a long way from the centre of the world. Whatever it re-scales to, its lines land on round
coordinates, and **Grid numbers** prints the **whole metres** — `1`, `2`, `3`, no unit, because the floor
is always read in metres — **on the floor**, along the X and Z lines they measure. A line between two
whole metres carries no number, and the figures thin out the same way the lines do: zoomed out, the
`1`, `2`, `3` fade and the `10`, `20`, `30` stay. They keep the same size on screen at any zoom. They lie in the floor's perspective like the lines do, turn round when you walk the camera
to the other side so they always read the right way, and are **hidden by anything standing in front of
them** — a screen or a model covers the figures behind it, just as it covers the grid.

The three coloured arms standing on the floor — red **X**, green **Y**, blue **Z** — mark the **world
origin**, the point `(0, 0, 0)` that every position you type into an inspector is measured from. They
keep the **same size on screen** at any zoom, so the origin is always easy to find; for real sizes, read
the grid lines and their numbers.

The grid is what to reach for when an imported model looks wrong. A `.glb` arrives at whatever unit the
program that exported it was using, and a model built in millimetres comes in a thousand times too
small — or a thousand times too big — with nothing to say so. Drop it in, look at it against the floor,
and if it does not match, select it and use **Fit** in the Model panel to give it a real size in metres.

Both are at the top of **3D Scene ▸ Views**: **Grid** hides the floor and the origin arms together, and
**Grid numbers** hides just the figures — useful when you want the floor for reference but a clean
frame for a client screenshot. Neither is part of a scene's look, so firing a cue will not put them
back on screen.

---

## Transform a fixture in 3D

Select a fixture, then **W** move / **E** rotate / **R** scale / **Q** box‑select (or the gizmo buttons
in the viewport header), and drag the gizmo. The tool keys answer **only while the pointer is over the
3D viewport**, so they never take a key away from the timeline drawer below it, and they are rebindable
like every other shortcut — see [Keyboard reference](15-keyboard-reference.md).

The gizmo moves the **whole selection**, not just the fixture you clicked last: it sits on the
selection's centre, translate adds the same offset to every fixture, rotate swings them around that
centre *and* turns each one, and scale spreads them apart (a single fixture has nothing to spread from,
so scale resizes its own LED run instead).

### Snap and nudge — placing something exactly

The **magnet** (or **S**) makes a drag land on whole steps; the step next to it is the one it uses, and
it follows whichever tool is armed (millimetres to move, degrees to rotate, a factor to scale). Hold
**Ctrl** during a drag to invert it for that drag only — so snapping can be left on and still get out of
the way.

The same step drives the **arrow keys**, which is usually the faster way to be exact:

| Key | Move tool | Rotate tool |
|---|---|---|
| ← → | one step left / right | yaw the selection |
| ↑ ↓ | one step away / towards you | tip the selection |
| PageUp / PageDown | one step up / down | — |
| **Shift** | ×10 | ×10 |
| **Alt** | ÷10 | ÷10 |

Left and right follow **your view** — whichever world axis currently points leftish on screen — so they
keep meaning the same thing after you orbit, while still moving along an exact axis. With the magnet off
the arrows fall back to a fine 10 mm / 1°. One press is one undo step.

While you drag, the header shows what the gesture amounts to: the offset and total distance, the angle
turned, or the scale factor — so a placement can be checked *before* you let go.

### Drag onto a corner, an edge or a fixture end — object snaps

**Press on something that is already selected and drag it** — a fixture, a model or a screen, in any
tool and in any of the four views. The point you pressed is the point that lands:

- **Grab it where you want it to meet the target.** Press near one of its own ends, corners or its
  centre and it takes that exact point — so a LED bar taken **by its end** and dropped on the end of
  another bar chains onto it with **one pixel pitch across the joint**.
- **Drop it on a snap.** While you drag, a small marker sits on the point it will land on and names it:
  **End** (a corner of a model or screen), **Mid** (the middle of an edge), **Edge**, **Face** (anywhere
  on a surface), **Centre**, **Fixture end**, **Fixture centre**.
- **Nothing to snap to?** It slides on the floor‑level plane (in a flat view, on that view's plane) and
  lands on the grid step when the magnet is on.

The **crosshair** button beside the magnet (or **O**) turns object snaps on and off; the small arrow next
to it chooses which ones are on — End, Mid, Centre and Fixture to start with. Hold **Alt** to ignore them
for one drag, **Ctrl** to invert the grid, **Esc** to put it back. One drag is one undo step, and the
header shows the offset as you go, as it does for the gizmo.

**Place on a surface.** Turn on **Face** in the menu and drop a fixture or a screen on a wall, the floor
or any part of a model: it lands where you point **and turns to lie flat against it, facing out** — a LED
bar's LEDs face out of the wall, a screen lies flush with its picture outward. It turns by the smallest
amount that does that, so a bar keeps its run direction as near as the surface allows. **Turn to face the
surface** at the bottom of the same menu switches the turning off when you only want the position.
Venue models are only moved, never turned.

The gizmo stays as it was for moves along one axis, turning and scaling.

### Measure

The **ruler** button (or **M**) turns on the measure tool. Click a point, then another: a line joins them
with the **distance**, its **X / Y / Z** parts (Y is height) and the **angle from level**. Each click lands
on the same snaps as a drag — a corner, the middle of an edge, a fixture end or centre — and on any surface
under the cursor; with nothing there, on the floor. Before the second click the line follows the cursor, so
you can read a distance without committing it. A third click starts again, **Esc** clears, and **M** or the
button leaves the tool. Measuring never selects or moves anything, and dragging still orbits.

### Scale — each axis on its own

The scale gizmo's three handles are **independent**, and they always work in the fixture's own frame:

| Axis | What it stretches |
|---|---|
| **X** | along the LED line — the matrix's columns |
| **Y** | across the matrix's rows |
| **Z** | through the housing (depth) |

So a 16×16 panel can be made **wider than it is tall**, and an arc can be flattened, without touching
the LED count or the patch. On a plain **line** strip only X moves the pixels — there is nothing along
Y or Z to move — but Y and Z still thicken or thin the drawn housing. Typing exact numbers works too:
**Scale (×)** in the Inspector's 3D Layout card (or Position card, for a light).

Scaling **several** fixtures at once spreads them apart instead, per axis — pull a row apart along the
truss without also lifting it off.

### World or Object axes

The **globe / cube** button (or **X**) switches what the handles line up with:

- **World** — the room's X / Y / Z. What you want for hanging things level.
- **Object** — the selected fixture's own axes. A bar angled across a truss can then be slid along
  **its own length**, or turned about its own axis, instead of along a room axis you have to correct
  for afterwards.

With several fixtures selected the handles take the orientation of the **last one you clicked**. Only
the axes change: the gizmo still pivots on the **middle of the selection** in both modes, so switching
can never move where a rotation turns about or where a spread spreads from. The setting is remembered
per machine and never travels inside a project.

### While you drag

The fixtures **follow the handle as you drag**, and the project is written once when you **release** —
one move, one undo step. Two limits are deliberate, so the drag stays smooth on a big rig:

- On a very large selection the LEDs stop following and only the fixture **bodies** move with the
  handle. The pixels land in place on release.
- Beams and simulated fixture lighting do not follow a drag; they re‑aim when you let go.

If the drag feels heavy on this machine, turn off **Preferences ▸ GPU rendering ▸ Live gizmo preview**:
the rig then jumps to its new pose on release, exactly as it used to.

For exact values, use the Inspector's **3D Layout** card:

- **Position (m)** — X / Y / Z in metres.
- **Rotation** — pitch / yaw / roll (degrees).
- **Scale (×)** — per axis, in the fixture's own frame (see above).
- **Layout** — `line` (spacing), `matrix` (cols / rows / serpentine), or `arc` (radius / angle). This is
  the *physical* arrangement of the LEDs in space, independent of the 2D stage placement.

---

## Arrange a selection — building a rig, not moving one fixture

Select **two or more** fixtures and the Inspector grows an **Arrange** card. Nobody places twelve heads
on a truss by typing twelve coordinates; this is the set of gestures that replaces that.

- **Move by (m)** — shift the whole selection by an exact offset, keeping its shape. *Reverse* applies
  the same offset the other way, so an experiment is one click to undo by hand. This is the one thing a
  drag cannot do however finely it snaps: *250 mm that way, from wherever this is now*.
- **Turn about the centre** — swing the selection around its own middle by an exact angle. **Y** is the
  usual one (round, about the vertical); **X** / **Z** tip it. Each fixture turns *with* the group, so a
  row keeps its relative aim.
- **Align** — put every fixture on the same X, Y or Z.
- **Distribute evenly** — even out the spacing along one axis, leaving the two end fixtures put.
- **Lay on a line** / **Lay on an arc** — respace the selection at a spacing, or onto a curve of a given
  radius and sweep. *Arc + aim out* also turns each fixture to face along its own radius.
- **Fan the aim** — spread yaw, pitch or roll linearly across the selection: select a row, fan tilt, and
  the beams open into a wedge.

Everything except *Distribute* and *Align* works in **selection order** — the order you clicked them —
so a spread runs the way you built it. Each action is one undo step.

## Duplicate a screen

A venue is built out of repeated geometry — a row of panels, two matching side screens, the same
flown surface three times. Select a screen in the scene or the outliner and press **Ctrl+C**, then
**Ctrl+V**; **Ctrl+D** does both in one press. **Del** (or **Suppr**) removes the selected screen.

The copy is the same object, moved: it keeps its size, its rotation, what paints it (the timeline
layer or the surface), and its projection mapping. It lands a metre along X so you can see it is a
second object, and you place it from there. On a twenty-metre venue mesh a metre barely shows — that
is expected, the copy is selected and ready to be moved.

**The projection mapping comes across on purpose.** Projected UVs re-project live, so a duplicate at
its own position gets its own correct mapping from the same projector rather than staying glued to
where the original stood — two panels lit by one projector is the ordinary case in a mapped venue.

> Fixtures and surfaces copy the same way — see
> [Fixtures ▸ Copy and paste](03-fixtures.md#copy-and-paste).

## The outliner (top‑right of the pane)

Lists everything in the scene under **OBJECTS** and **FIXTURES**:

- **Add** screen **planes** (the **+** in OBJECTS) to show surface/timeline content on a flat panel in
  3D — useful as a backdrop or projection screen.
- **Load a venue model** (`.glb` / `.gltf`) via the Media library or the outliner, then position/scale
  it.
- Toggle each item's **visibility** (the eye), select it to edit, or remove it.
- The scene layout is saved with the project — **Save** (**Ctrl/Cmd+S**).

---

## Show content on an object

Select a plane or a mesh and pick a **Content** source in the Model card:

- a **Surface** — the object then shows whatever that surface is playing (a video, an image, a
  camera, NDI, Spout, an effect, a timeline layer, the whole timeline). This is the one to use for
  projection mapping. **Any** surface works, not only the one routed to this projector: the usual rig
  is one content surface covering the venue with two or three calibrated projectors all painting it
  from their own viewpoints. Binding to the projector's own surface is the cheapest option, because
  that window is already being sent that picture.
- a **Timeline layer** — a single track of the NLE, or **★ Timeline (Program)** (the **TL** shortcut
  button) for the whole composite, z-ordered across every contributing layer.

All of these reach a **calibrated projector output**, not just the editor's 3D view — and screens
authored as planes are venue geometry like any imported mesh. For a show that is one video on
geometry, binding the **layer** (or a surface playing it) is sharper than the Program, which composites
into its own frame and resizes once on the way through.

Planes display the frame directly; meshes get it textured through UV coordinates, and a **UVs**
selector chooses which:

- **Mesh UVs** — the UV map authored in the GLB file, read the standard glTF way: a mesh unwrapped
  upright in Blender shows its content upright. Two things can still go wrong and both are the
  file's doing, not yours: if it has no UV map (common for CAD exports) there is nothing to spread
  the picture across and the whole mesh shows a single flat color, and if the unwrap itself is
  upside down so is the content. Projecting sidesteps both, because the mapping then comes from a
  matrix rather than from the file.

  > **Projects made before October 2026:** ArtLux used to read a standard glTF unwrap upside down. A
  > mesh bound with **Mesh UVs** whose content was turned over to look right will now be upside down
  > — turn the content back (or the unwrap in Blender).

  > **Projected content, before 24 November 2026:** from October until then, both **projected** modes
  > painted the picture **upside down** on the mesh in the 3D view, and shadowed the wrong places when
  > something stood between the projector and the venue. Both are fixed — the top of the picture lands at
  > the top of the projector's frame, as it always did in a baked calibration file. If you turned
  > content over to make a projected mesh look right in the 3D view, turn it back.
- **Projected from view** — projects the mesh from a **frozen** 3D viewpoint: orbit the camera until
  the mesh is framed the way the content should land, then press **From view**. From that viewpoint
  the content reads as a fullscreen image. The viewpoint does not follow the camera afterwards; press
  **From view** again to re-capture.
- **Projected from a projector** — the live option, and the one that matches how disguise, VIOSO and
  Modulo Pi work. Pick one of your **calibrated projectors** and the content is thrown onto the
  geometry from exactly where that projector really is. It **follows** the projector: re-solve the
  calibration or move the mesh and the mapping updates itself, with nothing to re-bake. Only
  projectors with a solved pose are listed.

Both projected modes handle geometry the authored path cannot: faces behind the projector are left
dark rather than smeared with a mirrored copy, and a mesh with no UV map at all works normally.

Four extra controls appear while projecting:

- **Edge** — fades the content out at the edge of the projector's frustum (0 = a hard boundary). With
  two projectors covering one object this is what makes them cross-fade instead of meeting at a
  visible cookie edge.
- **Cull back faces** — drops faces turned away from the projector, so content does not wrap around
  and appear mirrored on the far side. It answers only *is this face turned away?*, never *is
  something else in the way?* — on a closed, convex object it is exact and costs nothing.
- **Occlude** — the general case, and **on by default**. A real projector cannot light what it cannot
  see, so a nearer surface shadows a farther one exactly as the light itself would: content stops at
  the silhouette of whatever is in front, instead of carrying on through onto the wall behind. This
  is what a concave venue needs — a pillar in front of a wall, a mesh with a recess, a screen hung in
  front of the set. Everything visible in the 3D scene casts a shadow, including screens and meshes
  with no content of their own, so hiding a mesh with the eye toggle also removes it from the
  shadows. Turn it off to light the whole frustum through, which is how projection behaved before
  this control existed.
- **Bias** — the margin, **in metres**, that the occlusion test allows before it calls a surface
  hidden. Only two things go wrong and each has one direction: too small and a surface **shadows
  itself** — stripes or speckle across flat geometry, worst where the projector rakes across it at a
  shallow angle; too large and content **creeps a little past a silhouette** onto what is behind it.
  The default 0.02 m suits venue-scale geometry. If you see stripes, raise it a couple of centimetres
  at a time and stop at the first value that is clean.

Switching back to **Mesh UVs** keeps the captured viewpoint, so comparing the two is a two-click A/B —
nothing in the GLB file is modified by any of this.

---

## Bring in a scanned venue (Gaussian splats)

A **Gaussian splat** scan is the real room — trained from photos, a phone video or a laser-and-camera scanner —
and it looks like the room from any angle: the walls, the rigging, the seats as they are. Load one to design
against the venue itself rather than a model of it.

- **Load it with the + in OBJECTS**, like a model. ArtLux reads XGRIDS scans (pick the `meta.lcc`, or the
  `.lcc2`), SuperSplat and PlayCanvas files (`.ply` — plain or compressed —, `.sog`, the `meta.json` of an
  unzipped SOG, or the `lod-meta.json` of a *Streamed SOG* folder), `.spz`, `.splat`, a `.glb` / `.gltf` that
  carries splats (plain or SPZ-compressed), a Spark `.rad`, and a 3D Tiles splat tileset (its `tileset.json` — the
  kind Cesium serves). A `.rad` or a tileset that already holds coarser versions of the scan is read at its full
  detail; ArtLux then makes its own coarser versions, as for any scan.
- **The first load reads the whole scan once** — about a second per million splats — and a notice says how
  many it holds. Opening the project again is immediate. (After some ArtLux updates a scan is read once more, the
  first time it opens: the update changed how ArtLux keeps it ready.)
- **Where you see it:** **both 3D views draw the scan itself** — the editor's and the one in its own window — in
  **both looks** (Shaded and Rendered) and in **all four views** (Top, Front and Right show it flat, as they show
  the venue). The two put it at exactly the same place, so you can line it up in either.
  - **The editor's view draws up to a million splats** of a scan: a bigger scan is shown evenly coarser there (the
    whole venue, less fine detail), never with parts missing. Its colours change with the angle you look from, as
    in the capture. A scan whose Look is *Lit by the rig* is lit by your rig in the editor's **Rendered** look
    too — the pools of your heads on its floor and walls, with **House**, **Exposure**, **Shine** and **Room fill** as
    in the other window; in **Shaded** it is shown as captured. The 3D view in its own window draws it in full detail and goes further: the light that
    bounces off it, its own shadows, and the scan in reflections.
  - **When the 3D view is not on WebGPU** (Preferences ▸ **3D Scene on WebGPU** turned off, or a machine without it),
    the editor shows the scan as a **cloud of coloured points** instead — enough to select it and put it in place.
- **It lands as the scan was made:** at the world origin, in its own metres, upright the way SuperSplat shows
  it. Move, turn and scale it with the gizmo, as any model. A venue model and screens can sit inside it: what
  is in front hides what is behind, both ways.
- **Put it in place from its card.** Select the scan; its card in the inspector has four tools, each one undo step:
  - **Pick floor (3 points)**: click three points on the scan's floor in the 3D view, spread well apart — a cross
    marks each — and the floor through them is turned level at height 0 (as in SuperSplat). A floor that comes out
    upside down: **Flip**. A floor that was almost square to one of the scan's own axes is snapped exactly onto it.
    While you pick, the gizmo hides and a click beside the scan does nothing — **Cancel** stops.
  - **Level to floor** finds the flat part the scan stands on by itself and turns it level, at height 0. If the scan
    has no clear floor, it says so — pick the floor's three points instead.
  - **Crop to a box** hides what is outside a box: the stray specks far away, the sky, the car park. **Fit** puts
    the box round the bulk of the scan. While the scan is selected the box shows with a **handle on each face**: drag
    one — in either 3D view — and that face follows, the scan cut live as you drag; let go and it is one undo step.
    You can also type the corners. What is cropped is not drawn at all, so it costs nothing.
  - **Scale by two points**: click two points on the scan whose real distance you know — the two ends of the stage,
    a door's width — then type that distance and **Apply**.
  - **Align to venue** fits the scan onto a venue model you already placed: click a point on the scan, then the
    same point on the model, three times — corners are best, spread wide, not in a line — and **Apply**. It moves,
    turns and scales the scan to match, and says how close the points now land. Click more pairs before Apply to
    average out a loose click; **Cancel** stops.

  **Live in both views.** Moving, turning or scaling the scan with its handles, or dragging a crop face, shows in
  both 3D views as you drag — not only when you let go.

  **Pick in either view.** Clicks for these tools land on the scan in the editor's 3D view **or** in the 3D view in
  its own window — there, on the real splats. The crosses marking your picks, and the crop box while the scan is
  selected, show in both views; the scan's handles hide in both while a tool waits for a click. Keep the card itself
  in the editor window, not in a panel moved to its own window.
- **A scan brings its own ground:** while one is in the scene, the Rendered look's dark stage floor is left out, in
  both 3D views — it would bury the scan's own floor.
- **It looks as it did in the tool that made it.** The scan's colours mix the way its trainer mixed them, so its
  contrast and colour match SuperSplat or the capture app. Its **shine moves as you move**: a car's paint, a
  glossy floor or a window catches the light it caught in the capture when you look from where the camera was,
  and goes duller from elsewhere. A scan saved without this (a `.splat`, or one exported at "SH 0") keeps one
  colour from every side.
- **Detail goes where you look.** The 3D view draws each part of a scan only as finely as it shows on screen: up
  close, every splat of the capture; across the venue, fewer, larger ones that cover the same area. Behind the
  camera and outside a crop box it stays coarse. So a big venue scan costs about what a small one does, and as
  you move, far parts sharpen as you get near. A big scan also **opens at once**: the whole venue appears coarse
  straight away and sharpens over a second or two while ArtLux reads the rest from disk; moving fast into a part
  not seen yet shows it soft for a moment in the same way.
- **It is solid to everything else in the 3D view**, in either look. LED tapes, lines and glass behind a scanned
  wall are hidden by it, haze stops at it, and the upscaler keeps it steady while the camera moves. The room's own shading is kept as
  scanned: the 3D view adds no extra darkening in its corners.
- **A big scan in the four views costs more** than in one view: each of the four panes draws it. A scan of
  several million splats can make the four views noticeably slower than one view; switch to one view for a fluid
  orbit.
- **Your rig lights it.** In the Rendered look, the heads, screens and projectors light a scan as they light a
  venue model: a wash makes a pool on the scanned floor, a head picks out a scanned wall, and a model or a
  fixture in a head's way casts its shadow onto the scan. The scan's card has a **Light** section:
  - **Look** — *Lit by the rig* (the default) or *As captured*: the scan exactly as photographed, the rig not
    touching it.
  - **House** — how much of the light the scan was captured in it keeps: **100 %** looks as captured, with your
    rig's light on top; **0 %** is a blackout, where only your rig lights it. The 3D view's **Room fill** (Rendering ▸
    Lighting) still lights a blacked-out scan a little, as it lights the venue models; set it to 0 for a true
    blackout.
  - **Exposure** — how strongly your rig lights the scan's surfaces: raise it if lit parts look too dark, lower it
    if they glare.
  - **Shine** — how glossy the scan's surfaces are to your rig: low for walls and carpet, higher for a polished
    floor or paint that should catch the heads and reflect the room's models and screens. (A polished scan reflects
    itself only faintly: what its reflections see of it is the simpler version described below.)

  ArtLux guesses each surface's own colour from the capture, as if it was shot in even light. Shadows the capture
  already had stay in it, and a surface that was in deep shadow when scanned lights up darker than it should.
  Shaded and the four views show the scan as captured.
- **A scan casts shadows** too: a scanned table shadows the scanned floor under it, a scanned pillar shadows a
  venue model behind it, and in haze a scanned truss cuts the beams that cross it. Only the solid parts of a scan
  cast; stray specks a capture leaves floating in the air cast as well — crop them away (Crop to a box) if they
  throw odd shadows. Very close to a scanned surface (a few centimetres) its own small shadows are left out. On a
  card that traces rays (NVIDIA RTX and the like) the shadows are traced; on any other card they come from the
  lights' shadow maps, like a venue model's — the same shadows, with the maps' coarser edges.
- **A scan shows in reflections, and its light bounces.** On a card that traces rays, a mirror or a glossy venue
  floor reflects a scan, a glass pane shows it behind, light bounces off it onto the models around it, and
  *Refine when still* includes it. What those rays see is a simpler version of the scan: the solid parts only,
  each splat as one small flat-coloured piece. Sharp in a mirror it looks blocky up close; in a satin floor or a
  bounce of light it is all you need. A scan in the *Captured* look shows its captured colours there; a relit
  one is lit by your rig there too.
- **Projector calibration does not use a scan** — calibrate on a venue model as before.
- **The project carries it.** Collect Assets copies the scan with the show — the whole folder for an XGRIDS
  scan, an unzipped SOG, a 3D Tiles tileset or a `.rad` saved as several files, which are many files. The prepared copy ArtLux draws from is made on each machine
  and is not part of the project: the venue PC makes its own the first time it opens the show.
- **Open a scan from a web address.** A venue scanned once can be put on a web server and opened from any machine,
  without copying it around:
  1. Select the scan and press **Save for streaming…** on its card. It saves the scan as one `.alsplat` file, ready
     to be drawn.
  2. Put that file on a web server — any server that answers *byte ranges*, which almost all do (a plain file host,
     an S3 bucket, your own NAS).
  3. On any machine, press the **link** button in OBJECTS (*Add a scan from a URL*) and paste its address.

  Nothing is downloaded up front: the whole venue appears coarse within a moment and sharpens where you look, as a
  big scan from disk does, and the 3D view keeps its frame rate while the rest arrives. What has been seen is kept
  on that machine, so the scan opens again **without the network**, as far as it was seen. Keep in mind:
  - The scan's **shadows** and its showing **in reflections** need the whole scan: they appear once it has all
    arrived, which happens by itself in the background.
  - The editor's own 3D view fetches its million splats of the scan when the project opens.
  - **Collect Assets** leaves a scan opened from a URL where it is — the project names its address, and every machine
    fetches it from there.

  **A PlayCanvas Streamed SOG** on a web server opens from the same **link** button — paste the address of its `lod-meta.json`. It
  arrives in two steps: its coarsest level first (the venue shows in a moment, soft), then its finest, which
  replaces it when it has downloaded — a toast is not shown for that; the scan simply sharpens. Unlike a scan saved
  with *Save for streaming*, a Streamed SOG's finest level is downloaded whole before it shows.
  What it fetched is kept on the machine too, so it also opens offline.

  **A Spark `.rad`** and **a 3D Tiles tileset of splats** (paste the address of its `tileset.json`) open the same way,
  in two steps: a coarse version of the whole venue first — for a `.rad` its first few megabytes, for a tileset the
  top tile of each branch — then the full detail, which replaces it once it has all downloaded. A tileset placed on
  the globe (the usual case for one made in Cesium) arrives at the scene's origin, standing up, as it was captured:
  you place it in the venue like any scan. Its tiles must sit in the tileset's folder or below it on the server.
  Not read yet: tilesets made of *subtree* files (implicit tiling), and tiles that are not splats.
- **On macOS and Linux** the 3D view in its own window does not exist; the editor's 3D view draws the scan there
  (up to a million splats, lit by your rig in the Rendered look as described above).
- **What a scan costs** — measured on an RTX 5090 at 4K (*Upscaling* Auto), a 30-million-splat room filling the
  view:

  | | Time per frame |
  |---|---|
  | The room *Lit by the rig*, Splat budget 4 M (the default) | 12.9 ms |
  | The same, *As captured* | 9.4 ms |
  | Splat budget 1 M / 2 M / 8 M | 8.5 / 10.3 / 17.1 ms |
  | Its shadows, and its showing in reflections | about 0.3 ms each |

  Almost all of it is drawing the splats, so the **Splat budget** is the setting that matters: at the default a
  scan leaves room for a rig at 60 frames a second; at 8 M a big scan alone no longer fits. A scan *As captured*
  is cheaper than one lit by the rig. A small scan (a stage, a truck) costs well under these figures, and the
  budget only caps what a big one may take.

---

## Import a Blender file

Load a **`.blend`** directly with the **+** in OBJECTS (or the Media library), the same way as a
`.glb`. ArtLux asks the Blender installed on this machine to convert it — in the background, in a
couple of seconds — and loads the result.

- **It lands where Blender has it.** The model keeps Blender's own origin and sits at the world origin,
  so ArtLux coordinates are Blender's: a screen 2 m up in Blender is 2 m up here, and a projector
  placed in Blender stands exactly there. (A `.glb` is centred on itself instead, as before.)
- **Save in Blender, and ArtLux follows.** While the project is open, every `.blend` in the scene is
  watched. Press **Ctrl+S** in Blender and within a few seconds ArtLux re-imports it — a notice says
  *Updated from Blender* — keeping every screen's content and every placement. Adding geometry does
  not move anything already there.
- **The project carries both files**: the `.blend` you edit and the converted model it plays. A
  machine that only plays the show — the venue PC — **does not need Blender**; it uses the converted
  model. Blender is needed only to import or to update.
- **Which Blender:** the newest one installed in the standard place. To use another, set its path in
  **Preferences ▸ Blender**, which also shows the one in use. If none is found, or Blender cannot read
  the file, ArtLux says so and shows Blender's own message.

Everything below — named screens and projectors — works the same whether you load the `.blend` or a
`.glb` you exported yourself.

---

## Screens named in Blender

A venue usually holds several screens, and each one should play something different. Rather than
cutting the venue into one file per screen, name the screens in Blender and ArtLux finds them.

**In Blender:**

1. Give each screen object a name that **starts with `screen`** — `screen_main`, `screen_left`,
   `SCREEN-02`, `Screen.001`. Upper or lower case does not matter. It is the **object** name that
   counts (the one in the Outliner), not the mesh data's name.
2. Unwrap its **UVs** the way the picture should lie on it: the whole 0–1 square across the face, with
   the top of the image at the top of the screen. A 16:9 screen with a full 0–1 unwrap shows a 16:9
   picture without stretching.
3. Save, and load the `.blend` in ArtLux (above). Keep working in metres — ArtLux reads one unit as one
   metre. To hand over a `.glb` instead, export with Blender's **File, Export, glTF 2.0** menu, format
   **glTF Binary (.glb)**, with **+Y Up** on (the default).

A group works too: name an empty `screen_wall` and every mesh under it is one screen.

**In ArtLux:** load the `.blend` (or `.glb`) as a venue model. Each screen appears **indented under the model** in
the outliner, and the Model card gains a **Screens** list with a content picker per screen — the same
choices as the model's own: **★ Timeline (Program)**, any **Surface**, or one **Timeline layer**.
Clicking a screen in the 3D view or in the outliner points at its picker.

- A screen set to **— as the model —** shows whatever the whole model shows. So you can paint the
  room with one surface and still give the main screen its own layer.
- The picture is mapped through **your UVs** — the projected modes above apply to the rest of the
  model, not to a named screen.
- Screens **move with the model**. Blender is where they are placed; to move one, move it in Blender
  and export again.
- **Exporting again keeps every binding**, because bindings are matched by name. Rename a screen in
  Blender and its old name stays in the list in **amber**, still bound, until you clear it with its
  bin icon — so a rename never silently loses your content.
- Everything here reaches a **calibrated projector** exactly as the model's own content does.

Blender changes a few characters on export: spaces become `_`, and `.` `:` `/` `[` `]` are dropped,
so `Screen.001` is listed as **Screen001**. That is the name ArtLux matches on.

Try it with the ready-made room in `examples/blender-screens/`: one 16:9 screen named `screen_main` on
a wall, plus a floor, so you can bind the room and the screen separately.

---

## Place a real projector

*In ArtLux Calibrator. ArtLux Show draws the projectors and does not change them.*

In the **3D** workbench, press **+** on the **Projectors** list. The **library** opens: search it by maker, model or lens, hide
the weak ones with **At least lm**, choose the lens, and press a projector. It appears in front of the scene with the light it
throws, in violet. Violet is a plan; the green frustums are calibrated projectors.

Its card, on the right:

- **Model** and **Lens**: picked from the makers' own spec sheets. The magnifier beside Model searches the library for another one. Everything below stops where that lens stops.
- **Distance**: from the front of the machine to the screen. ArtLux measures it on the venue each time the projector moves
  and the centre of its picture lands on something; where it lands on nothing, type it.
- **Picture width**: type the width you want and the zoom follows. The range beside it is what the lens can do from there.
- **Shift up** and **Shift right**: in percent of the whole picture, right as the projector looks. Some makers call half a
  picture 100 %; for those, type half of what the machine shows.
- **Mount**: *Hung upside down* turns the body over. The picture stays upright, as it does when the projector is set to
  ceiling.
- **Output**: the output this machine plays. An output belongs to one projector.

Move and turn it with the gizmo or the numbers. The position is the front of the machine, at the lens. The body has the
maker's size, and its lens sits where the maker's drawing puts it when the sheet says so; otherwise in the middle.

**A projector that is not in the library.** Press **New model** in the library, or **+** beside Model, and type its sheet: resolution, body size, where the lens
sits, and for each lens the throw ratio and the shift. Choose first how the sheet counts shift (100 % = a whole picture, or
half). If the sheet prints *distance = ratio × width + offset*, type the offset too: it is the difference between a good
start and a few percent of error at short throw. It is saved in the project, and on this machine under **My projectors** for
the next one. The pencil edits a model; editing a maker's entry makes a copy.

**Calibrate from it.** Set zoom and shift as they are on the real machine, and switch its digital keystone off. Then
**Calibrate**, **Manual**, and in the Lens step **Start from it**. Your points start where this projector predicts. Nothing
counts as calibrated until they have solved.

**See its picture on the wall.** Give the projector an **Output**, and the 3D view lays that output's live picture on
whatever the light meets: a wall, a screen, a model. It shows what the output plays, with its soft edge, so two projectors
that share a wall add up as they will in the room. Beside each other they are as bright as their lux: the brightest one's
white is white, a weaker or more distant one is darker. Hide a projector with its eye to see the other one alone.
Once an output is calibrated it draws the venue itself, and this picture goes away. The
[two projectors example](../../examples/two-projectors/README.md) is a ready wall with a film on it.

**Fit the pictures.** One picture over several projectors: place them in front of a flat screen, then press **Fit the
pictures** under the list. ArtLux works out where each picture lands, gives each projector its part of the picture, and sets a
soft edge as wide as the overlap. A projector without an output gets a new one, switched off, so no display is covered. Press
it again after you moved a machine. A projector that looks at a slant, or past every flat screen, is left alone and named.
Outputs are not part of undo: to go back, move the projector back and press it again.

**Fit the pictures on a building or an object.** A flat picture is right at one depth only: on a building, a line breaks between
a column and the wall behind it. Load the model, with a UV map that fits your picture ([show content on an
object](#show-content-on-an-object)), and place the projectors. Under the list, choose the model in **Pictures on**, choose the
surface to show in **Picture**, and press **Fit the pictures**:

- Each projector shows its own view of the picture, so that the picture lands on the edges of the model.
- Where pictures overlap, the light is shared out on the model itself, and a part that one projector cannot reach gets all of its
  light from the other. Projectors that stand on the same picture to make it brighter still add up.
- The light falls on this model only, not on the ground or the houses around it.

If you move a projector afterwards, the picture breaks as it would on site, and the list names the projector. Press the button
again to fit it. To go back to a flat picture, choose **Flat screens** and press the button, or undo.

This is for the simulation only. A real output keeps its flat picture until it is calibrated; then it draws the model by
itself. At most 15 projectors can be fitted on models.

**See the shadows.** Whatever stands in the light throws a shadow: the venue, the other projectors, and people. Press the
person beside **+** on the **Projectors** list to stand someone in the room, 1.8 m tall unless you type another height, and move
them with the gizmo. Their shadow shows where a visitor hides the picture.

**See the pictures as at night.** The 3D view has a working light of its own, so that you can see the venue. It makes projected
pictures look pale. Press the moon in the 3D view's toolbar to switch it off: only the projectors light the venue then, and the
outlines of their beams are hidden. Select a projector to see its outline again. Press the moon again to go back. The button is there
once a projector stands in the scene. It changes only the editor's 3D view, and nothing in the project.

**Read the light in lux.** Press the sun in the 3D view's toolbar. Every surface takes the colour of its light, all projectors
together, each showing a full white picture; the scale is in the corner. Point at a surface to read:

- **lux**: the light that falls there. One projector's lumens spread over its picture.
- **cd/m²**: how bright the surface looks, from the lux and **Surfaces reflect %** (under the Projectors list). About 80 for
  matt white paint, 50 for light grey.
- **contrast**: white against black, once you give **Light in the room lux**. It is what washes a picture out.
- for each projector, its own lux, the size of one pixel there, and whether the picture is sharp.

The lumens are the maker's: a new machine on its brightest setting. Age, a quieter mode and a wide lens all take some away, so
expect less on site.

**Set the focus.** A projector is sharp at one distance, by default its screen. Type another in **Focus**, for example the middle
of a deep set; the card says from where to where the picture stays sharp to the pixel, and the 3D view blurs it elsewhere. This
needs the lens's F-number, which not every maker prints; without it the card says so and the picture is drawn sharp everywhere.
You can add it with the pencil, along with the size of the chip.

**What is not there yet:** light that bounces from one surface to another, a real lens's darker and softer corners, and the
room's own light in the picture (it counts in the contrast only). The limits of shift are checked one direction at a time; many
lenses reach less when shifted both ways at once.

---

## Projectors named in Blender

You usually know where the projectors will hang before you reach the venue. Put that in the Blender
file and calibration starts from there instead of from nothing.

**In Blender:** add a **camera** where the projector hangs, aimed where it throws, and give the camera
object a name that **starts with `projector`** — `projector_main`, `PROJECTOR-02`. Set its lens to
the projector's throw: with the sensor fitted **horizontally**, *focal length ÷ sensor width* is the
throw ratio (a throw ratio of 1.0 is a 36 mm lens on a 36 mm sensor). Load the `.blend` and the
camera comes with it. (Exporting a `.glb` yourself? It must include **cameras** — Blender's
*Include ▸ Cameras* option.)

**In ArtLux:** each projector shows in the 3D view as a cyan frustum that reaches the venue, moving with
the model — the green frustums are the *calibrated* projectors, which only move when you calibrate.
When you calibrate an output with the **Manual** flow, the Lens step offers it under **Projector
placed in the venue file**; **Start from it** takes its throw ratio and its position. The projection
then shows the venue's wireframe from where Blender put the projector before you place a single
point, and each point you click starts where that projector predicts — you drag it the last few
centimetres onto the real feature. See
[the Manual flow](../CALIBRATION.md#the-manual-flow-no-board-no-camera) for the steps.

The Blender position is only a **starting point**. The output is not calibrated, and does not render
the venue from it, until your points have solved. Lens shift is not carried by glTF, so a projector
with shift starts without it — enter it in the Lens step, or let the points find it.

**Moving a projector in Blender does not move its calibration.** Save, and within a few seconds the
cyan frustum turns or moves to match (the venue is reloaded, see
[Import a Blender file](#import-a-blender-file)); the output keeps playing its old calibration until you
calibrate again. To re‑aim an output that is already calibrated: **Calibrate ▸ Manual**, **Start from
it** on the moved projector, then **Clear points** — the old points describe the old aim, and while
they are there they keep solving it. Place new points, **Apply & finish**, then **Solve blend** again
if the output is part of a rig, and re‑export the calibration file if you use one.

The example room in `examples/blender-screens/` has one, `projector_main`, 6 m back and aimed at the
screen with a throw ratio of 1.0.

---

## Look through a calibrated projector

Once a projector output has been calibrated (see [Projector calibration](10-calibration.md)), a
**view selector** (camera icon) appears in the 3D toolbar. Pick a projector and the viewport renders
from *its* viewpoint, using the lens and position the calibration recovered — letterboxed to the
pane, never stretched, so what you see is honestly what that projector covers. It is the fastest way
to check framing and to see the content on the mesh as the projector will show it, with no projector
switched on.

While a projector view is active the camera is driven by the calibration, so orbiting is off (and
that projector's own frustum is hidden — you are inside it). Choose **Editor camera** to go back.
The selection is saved with the project, and it is *not* captured into scenes: recalling a scene
never moves your viewpoint.

---

## Lighting & preview options

The **LIGHTING** section controls the preview render: **Light gain**, **Haze**, **Beam cones**,
**Ambient (env)**, plus **Tracking
zones (LiDAR)** and **Merge people** for visualizing live tracking in 3D.

The viewport applies **no tone mapping**: colours are shown as they were authored, with no filmic
roll-off on the highlights. That is deliberate — you are judging whether the preview matches the
wall, and a tone curve would misreport it. (There was an **Exposure** control here; it never had any
effect, because there was no tone curve for it to drive, and it has been removed rather than left
looking like it worked.)

### Making this viewport cheap

The 3D view is a preview, and a few of its options cost far more than the rest. If the viewport feels
heavy — or you simply want the frame budget spent on the show instead — these are the ones to reach
for, in order of how much they give back:

- **3D render scale** — **reach for this first on a weak GPU.** It lives in **Preferences ▸ GPU
  rendering**, not in this panel, because it describes what *this computer* can afford rather than what
  the scene shows: it is stored per-machine and never travels inside a project. It sets the resolution
  the viewport renders at, and the cost scales with the **square** — `0.5×` is a quarter of the pixels
  and roughly halves everything the viewport spends per frame. It applies live, so drag it while
  watching the scene and stop where it still looks right. On a high-DPI screen `1.0×` already looks
  sharp; go above it only on a workstation with headroom to spare.
- **3D frame rate** — the other half of the same idea, also in **Preferences ▸ GPU rendering**, and the
  one to reach for **when the render scale did not help**. Render scale cuts the cost of each *pixel*;
  this caps how many *frames* the viewport draws at all, so it cuts everything — every draw, every
  content upload — in proportion. Set it to `30 fps`, or `15` on a weak machine; orbiting and dragging
  stay usable well below 30, and the scene keeps animating at every setting.
  **It never slows the show down.** Mapping, LED sampling and Art-Net run in the frame engine, which
  keeps its own rate whatever this is set to; all that changes is how much of the GPU the preview is
  allowed to take from the output. How much that is worth depends on how expensive your viewport
  actually is — on a small pane already running on WebGPU it measured as no change at all, while on the
  WebGL path the same viewport was costing the editor about half its frame rate. Treat it as the second
  thing to try, after the render scale, and judge it by the **FPS** readout in the status bar.
- **3D Scene on WebGPU** — **on by default**, in **Preferences ▸ GPU rendering**. It renders this
  viewport with WebGPU instead of the older WebGL path, and the difference is not a tuning margin: on
  the laptop this was measured on, a scene holding nothing but two venue screens ran at **32 fps with
  the graphics processor completely saturated** on WebGL, against **60 fps** on WebGPU — and adding the
  ground grid and 24 more surfaces did not move it off 60. Turn it off only to compare; the viewport
  shows a warning badge whenever it is *not* on WebGPU, either because you turned it off or because this
  machine has no usable WebGPU adapter and it fell back on its own. Changes only the 3D preview — the
  pixel-mapping engine has always used WebGPU and is unaffected either way.
- **Light gain → 0** — this does more than dim the preview. Simulated fixture lights are **removed
  from the scene** at zero gain rather than merely turned down, which takes real per-pixel lighting
  work out of every surface in the venue. If your look comes from content on geometry rather than
  from simulated fixtures, this is close to free performance.

What remains at that point is close to a self-lit scene: LEDs, beams and any mesh carrying content
are drawn unlit already, and only the venue's own materials still need the ambient fill. Turning
**Ambient (env)** off as well dims those further, but is not worth much on its own — and taking the
base light away entirely would leave fixture bodies and the grid unreadable.

See [SCENES.md](../SCENES.md) for the full 3D model.

➡ Next: [Calibration](10-calibration.md)
