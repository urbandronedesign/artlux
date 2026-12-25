# Playing on the room: strips, lamps, screens, video mapping, sound

> **Status:** PROPOSAL, 2026-12-24. Nothing is built, and nothing here was tried on real lights or screens. Part of [ArtLux Interactive](../artlux-interactive.md) (§5.2, §5.5).
> **Drawing you can click:** [room.html](room.html) It works offline.
> The blocks are in [timeline.md](timeline.md), the nodes in [nodes.md](nodes.md), the venue file in [project-and-venue.md](project-and-venue.md). §10 lists what was read in the code.

> **Changed on 2026-12-24:** the choice of a screen is no longer made inside a block. A block has outputs, and the canvas routes them to the room outputs described here: [parts.md §2, *Routing*](parts.md). "The block's line" below now means this route. **The table is routed too** (owner): it is a screen like the others, and takes the 3D scene and the puck UIs.

## 1. In short

**The fear was right.** The core can play on almost everything. The plan and the drawing showed one wall and twelve lamps, and no way to aim at anything else.

**What was missing**

1. **A name to aim at.** No list of outputs that a track, a layer or a patch can choose.
2. **LED strips.** They appear in one line of [nodes.md](nodes.md), and nowhere on screen. The core lights a strip *only* from a picture. A list of colours has no path to it yet.
3. **Two screens with two contents.** The drawing has one track named *Film*, for one wall.
4. **What an output shows when nobody plays it.**
5. **Who wins**, when a patch runs all the time without a hand. The rule "the hand first" would let it hide every film.
6. **A view of the room at a desk**, a test for each output, a blackout.
7. **A start without Show**: one strip and one monitor.
8. **Video mapping**, asked by the owner on 2026-12-24: corners, curves, overlap, masks, and **one projector that lights several objects** (§6).

**The answer: one new idea, the *room output*.** A room output is a name, such as *Back wall* or *Strip left*. Everything that plays chooses a name. The venue says what is behind it.

- **No new node.** *Room light* gets settings. Later, *Scene out* gets one too.
- **Mapping is done here, as in Show.** Show stays the place for large light rigs; calibration with a camera stays in Calibrator.

## 2. Inventory

*Core* = what ArtLux Show does today. *Drawing* = [ui.html](ui.html), seen on 2026-12-24.

| Play on | Core today | Plan | Drawing | Missing |
|---|---|---|---|---|
| **Pixel strip, LED matrix** | Yes: Art-Net, sACN. Reads one picture. | half a line in *Room light* | nothing | a track, a target, a preview, a test, a path for a list of colours |
| **Lamp** (colour or white) | Yes, through its profile | *Room light* | one line, "12 answer" | groups by name. And a lamp never answers (§7). |
| **Moving head** | Yes: looks, takes, aim in degrees | nothing | nothing | *Room light* cannot aim it |
| **USB-DMX box** | Yes, tried on a real one. 512 channels. | nothing | nothing | choose it, see that it is plugged |
| **Second monitor, LED wall, several screens** | Yes: one track per screen | "another screen" | one wall | choose it without Show; a track per output |
| **Projector**: plain, mapped, blended | Yes, all three, **one object each** | yes | "Projector 1" | the mapping screen, several objects (§6) |
| **NDI out; Spout, Syphon out** | NDI yes, from an output with a window. Spout and Syphon: **receive only**. | nothing | nothing | waits |
| **Speakers** | A direction around the room, for headphones or a speaker set | "through the room's mixer" | one *Sound* line | No "this speaker only". See §10. |
| **OSC, Arduino** | Yes, sends messages | an event, by a rule | nothing | a live value: waits |

## 3. What can play where

**V1** = in version 1. **later** = the core can, or nearly, but it waits. **A6** = needs the work of step A6. **–** = makes no sense.

| Source | Strip | Lamp | Moving head | Screen or projector | Sound |
|---|---|---|---|---|---|
| **Film** | **V1**, follows a screen | later: average colour | – | **V1**, one per screen or object | **V1**, its own sound |
| **Picture, text, loop, effect, shader** | **V1**, as a film | – | – | **V1** | – |
| **Sound** (file, music) | later: its level | the same | – | – | **V1** |
| **Light look** (a saved state) | **V1**, one colour | **V1** | **V1**, aim included | – | – |
| **Light take** (recorded in Show) | – | **V1** | **V1** | – | – |
| **Camera, NDI in** | later | – | – | **V1** as a live layer, one at a time | later |
| **The table's 3D scene** | **V1** as colours, A6 as a picture | **V1** as values | **V1** as values | A6 | **V1**, [contract §7](scene-contract.md) |
| **One value of a patch** | **V1** | **V1** | **V1** | later: opacity | **V1**: volume |
| **A list of colours** | **V1** | **V1**, one each | – | – | – |
| **A picture of a patch** | A6 | – | – | A6 | – |
| ***Timeline* node** | **V1** | **V1** | **V1** | – | **V1**: marks |

A **live layer** plays like the content it carries, across several blocks. A **second 3D scene** follows the row of the first, and waits for A6 on a screen.

### The cases to solve

| Case | How | Step |
|---|---|---|
| **Turning a puck runs a light along a strip** | *Puck* angle → *Scale* 0–1 → *Room light*, set to *a spot*, input **place** | S3 on a drawn strip, A4 on the real one |
| **A chase that follows the finger** | *Fingers* x → *Smooth* → *Scale* → **place**. *Smooth* makes it run behind. | the same |
| **The colour around a puck continues on the wall** | *Pattern of points* (a line of 120 along the table's edge) → *How near* → *Colour from value* → *Room light*, set to *a list*. The strip goes on where the table ends. On a projection: A6. | the same |
| **A strip plays part of a film** | A track, no node: *Strip left* **follows** *Back wall*, *lower edge* | A2 |
| **Two contents on two screens, or on two objects of one projector** | Two tracks, two names | A2 |

## 4. How the author does it

### 4.1 Room outputs

The list is in *Venue*. The table is first in it, because it is a screen of the room and is [routed like the others](parts.md). It takes the 3D scene and the puck UIs, not a film directly.

| Kind | Examples | What it takes |
|---|---|---|
| **Screen**: a monitor, or **one object** lit by a projector | *Side screen*, *Back wall*, *Box* | film, picture, text, effect, shader, camera |
| **Strip** | *Strip left*, 120 pixels | the same, or colours |
| **Lamps** | *Lamps*, 6 in the group | a look, a take, one colour, one colour each |
| **Head** | *Head 1* | a look, a take, colour and aim |
| **Sound** | *Room sound* | sounds, music |

- **The piece knows the name, the venue knows the machine.** In another room, *Strip left* may have 300 pixels at another address. The piece does not change.
- **Rest** is what an output shows when nobody plays it: *black* by default, or a colour, a look, a picture. **Never the last picture left by accident.** To keep the last one is a choice.

**The context is called *Outputs*** *(owner, 2026-12-24: "we need the output screens windowed and a output context")*. It is a page of the rail and can be docked in the canvas, like *Channels*. Each screen is **closed**, **a window** (at the start: one monitor is enough to test) or **full screen on a monitor**.

- A window can be moved and resized. It keeps the proportions of its screen: the picture is never stretched.
- Closing it from its title bar closes that output; it does not open again by itself.
- The places belong to this PC, never to the project. A calibration file does belong to it: `assets/calibration`.
- The engine of Show can already do this. `ix-engine` asks for it (`displays: { wall: { x, y, width, height, window: true } }`) and says when a window was moved or closed (event `place`). Tested with a false engine, **not yet with a real window**.

**Windows, not cards** *(owner, 2026-12-24: "i want the outputs windowed not cards and i want the preview")*. On the page *Outputs*, each output is a window with a slim title bar and its **live picture**, nothing else.

- Move, resize, bring to front; *Arrange* puts them side by side.
- *Table* shows its 3D scene and the puck UIs, and one works in it with pucks and fingers. It is the simulated table: there is one, not two.
- A screen shows its real layers and fades. A strip shows its real colours.
- *Pop out* opens the real output window on the desktop, *Full screen* chooses a monitor. The live picture stays on the page.
- Settings are in the inspector.

### 4.2 Where the content is chosen

**In the block.** Inside a block there is one line per room output.

In a **film block** it is a track on the ruler. In a **live block** it is one content that loops or waits. A **live layer** is the same line, running across several blocks.

- **An empty line means rest**, or the live layer that crosses the block. The line says which, in words.
- **A strip has one more choice, *follows*:** the lower edge, the upper edge, the left, the right, or the whole picture of a screen. Then the light around a film needs no work.
- **Lamps play looks and takes.** Interactive makes simple looks: colour and brightness per group. Movements of heads are recorded in Show and copied.

### 4.3 Who wins on one output

The [order already decided](../artlux-interactive.md) stays: **hand, film curve, fade, saved value**. On an output it reads:

| | | Example on *Strip left* |
|---|---|---|
| 1 | **A hand** | the patch *Puck light*, while puck 1 is there |
| 2 | **The block's line** | *follows Back wall*; its fade when the block changes |
| 3 | **What runs behind** | a live layer, or a patch with no hand, such as a slow breath |
| 4 | **Rest** | black |

**The hole we close:** a patch without a puck is never asleep, so it would win for ever over the films. So *Room light* has a setting, **Comes: over the block / behind it**. The app sets it: *over* when a *Puck* or *Fingers* is wired to it, *behind* otherwise. You see it in the foot of the node, and you can change it.

- **A strip can share.** *Over* has two forms: **replaces**, or **adds its light** (for each pixel, the brighter wins). A puck's spot can then run over a film.
- **Two hands on the same strip or lamp:** the brighter wins, for each pixel. **On a head's aim, the last hand wins**: half-way between two aims is wrong. ArtLux Show already works like this.
- **The hand arrives and leaves softly**, 0.3 s *(proposed)*.

**Fades between blocks** use the length of the exit, for all outputs together. Colours mix for each pixel.

### 4.4 The nodes: none to add

***Room light* is enough**, with a wider meaning: **a lamp, a strip or a head**. Its inputs follow the output you choose.

| Setting | Then the inputs are |
|---|---|
| **Fill: one colour** | colour, brightness |
| **Fill: a list along it** | list of colours, brightness. A short list is spread, not repeated. |
| **Fill: a spot** | place 0–1, width, colour, brightness. *Goes round* for a closed ring. |
| **Fill: a picture** (A6) | the picture |
| *output is a head* | colour, brightness, **turn and tilt in degrees**, inside the limits set in the venue |

- **No node *Strip*, no node *Screen out*.** The first would be *Room light* with one more name. For the second, in A6, the output of *Scene out* is routed on the canvas, to the table or to a screen of the room.
- **A dial linked to a lamp needs no patch.** It targets the output's brightness or colour, as any link.
- **The room adds no node.** (*Film* was added afterwards, when [a block became a patch](parts.md).)

### 4.4b A strip reads a film

Asked by the owner, 2026-12-24: *"we should be able to sample a media to send to led strips"*. Being coded.

- **One wire.** *LEDStrip* gets an input **Picture**: a film, an image, a plain colour, or what an *Automata* or a *Timeline* gives. The same film may be on a screen at the same time: it is opened once, and both show the same moment.
- **Where on the picture:** a line, from the first light to the last. On the strip's card in *Outputs* the running picture is shown with this line on it: drag its ends, or choose *left edge, right edge, top, bottom, middle*. *Reverse* exchanges the ends. **Width** averages over a band: broad = calm, thin = lively.
- **Colour lies under the picture.** While a film is there it covers the colour; when it fades out, the colour comes back. So a state without a film needs nothing.
- The settings are *From*, *To* and *Width* of the node: they belong to the piece, and move while it runs.
- **Read on the graphics card by the engine**, as in ArtLux Show. No colour comes back to the nodes. A gamma is applied to pictures, not to colours chosen by hand: lights are brighter in the dark tones than a screen.
- **Later:** a panel of lights (a matrix), several strips on one drawing, the average colour of a film as a *value* for a lamp or the 3D scene (needs the way back from the engine), the table's 3D scene on a strip.

### 4.5 The node *Timeline* on lamps and strips

[It](timeline.md) gives almost everything. A colour track feeds a lamp or a whole strip. A value track feeds **place**, so a light runs along the strip with the curve you drew. On a head, two value tracks feed turn and tilt, so the beam travels a path you drew.

| A strip or a head also wants | Answer |
|---|---|
| Different colours along it, that move | *Colour from value* on a list, moved by a value track. **Nothing to add.** |
| **The same curve, a little later for each pixel or lamp** | **Missing.** One setting on *Timeline*: *each one later by … s*, which gives a list. ArtLux Show has this for groups of lamps. It waits: *Slow wave* already accepts a list of delays. |
| Value tracks in degrees, for a head | **To add:** a track has its own range and unit, not only 0–1 |

If the 3D scene crashes, lamps moved by a *Timeline* node **hold** until the scene is back. A light that must never stop belongs in the block's tracks.

## 5. Without Show: the simple room

**Can a student plug in one strip and one monitor alone? Yes, and they should.** In *Venue*, *Simple room*:

| | Steps |
|---|---|
| **A screen** | choose a free monitor · full screen, *fit* or *fill* · name. A projector: then its objects (§6). The table's screen is not offered. |
| **A strip** | the box (found on the network, or its address) or the USB-DMX box · number of pixels · name. The first free address is filled in. Then **the colour test**. |
| **Lamps** | one colour lamp, 3 or 4 channels, with its address |

- **The colour test replaces the colour order.** The strip lights up: *What colour do you see?* Two answers, and the app knows the order.
- **The strip starts at 40 % brightness** *(proposed)*: a small power supply cannot feed a long white strip.
- **USB:** a DMX box carries 170 pixels at most, and the strip needs a DMX decoder. A strip on a USB cable alone is not covered.

| Simple room | Elsewhere |
|---|---|
| monitors, and projectors mapped by hand (§6) | Calibrator: calibration with a camera |
| a straight strip, a plain colour lamp | Show: a matrix, a bent strip, a strip placed on a picture, moving heads |

- **It is written in Show's own format**, so *Continue in Show* opens it. Nothing is lost.
- **A project has one venue**: a simple room, or a room from Show, never a mix, because addresses would collide. To change, the app asks for each name: *"Strip left" is which one here?*

## 6. Video mapping and warp

**Same data and same calculation as in Show**, so the picture lands on the same place in both apps.

### 6.1 What we can take from Show

| Part | Reuse | Code |
|---|---|---|
| Data: corners, 16 points, soft edges, gamma, colour, black, mask | as it is | `ProjectorOutput` in [protocol.ts](../../shared/protocol.ts) |
| Calculation of corners, mesh, overlap | as it is: no link to an interface | [homography.ts](../../src/renderer/projector/homography.ts), [warp.ts](../../src/renderer/projector/warp.ts), [outputSpan.ts](../../src/renderer/services/outputSpan.ts) |
| Drawing on the projector | extended (§6.2) | [projector.rs](../../engine/artlux-engine/src/projector.rs) |
| Test pictures: grid, overlap ladder, focus, greys, bars, white, black | the drawings only | [AlignAids.tsx](../../src/renderer/projector/AlignAids.tsx) |
| Panel and handles | **no, tied to Show.** Made again. | [OutputsPanel.tsx](../../src/renderer/components/OutputsPanel.tsx), [ProjectorApp.tsx](../../src/renderer/projector/ProjectorApp.tsx) |

**Four things Show does not give today:**

1. **Masks have no editor**, and only the NVIDIA hardware path applies them. The engine ignores them. Both are to build.
2. **A correction by hand does nothing on a calibration file.** It works only when the projector draws the 3D model live, which costs much more. To build: one more pass in the engine.
3. **No undo** for corners and points. Show leaves them out on purpose.
4. **Handles, test pictures and names are drawn by the app's window, under the engine's window.** We believe nobody sees them when the engine draws. Interactive draws them in the engine.

### 6.2 One projector, several objects *(decided by the owner)*

Each object is a **room output**: its own name, content, corners or mesh, mask, soft edges, and a place in the order. The rest of the projector stays black.

**Can Show do it today? No**, except in one heavy way.

| Way | Result |
|---|---|
| Two outputs on one display | the panel accepts it, but both are full screen and opaque: **one hides the other** |
| Slices | a slice cuts the *picture*; each slice still needs its own output, so its own display |
| A calibrated projector with a 3D model of the objects | **yes**, each object takes its own content. Needs the model and the camera; no corners for each object. |

**What must change**

| Where | Work | Size *(estimate)* |
|---|---|---|
| **Engine**: [projector.rs](../../engine/artlux-engine/src/projector.rs), [outputs.rs](../../engine/artlux-engine/src/outputs.rs), [runtime.rs](../../engine/artlux-engine/src/runtime.rs) | A window reads one picture and draws one shape, after clearing to black. It must read a list and draw the shapes in order, in one pass, and draw again when any of them changes. The window, its screen and its rhythm stay as they are. | **M** |
| **Browser path**: `ProjectorApp`, `ProjectorGL`, [App.tsx](../../src/renderer/App.tsx) | One window, one stream and one warp for each *surface*, everywhere. | **M to L. Not in version 1**: if the engine stops, the last picture stays until it is back. |
| **NVIDIA hardware warp** | One warp for a whole display. | none: refused with several objects |

**The data.** One new list inside the projector, from back to front:

```
projector  = name, display, gamma, colour, black      ← the machine
  objects  = [ surface, on, corners | mesh, soft edges, mask ]
```

**Soft edges belong to the object, not to the projector:** the code fades the edges of the *picture*, not of the projector. Gamma, colour and black belong to the machine.

**What Show does with it**

| Projector | Show from the same version of the core | An older Show |
|---|---|---|
| one object | nothing new: written as today | opens it; a mask is kept, but not drawn |
| several objects | draws them; the row says *3 objects, made in Interactive* | cannot draw them, and cannot warn. So the file gives this projector an **empty surface with the name "Projector 1: 3 objects, needs a newer ArtLux Show"**. The projector stays black, the reason can be read, and the list is still there after Show saves. |

**One object lit by two projectors.** The object stays **one** room output with one content. Its picture is cut in two pieces that share a band, as *Spans* in Show. Each projector has its piece, with its own corners and soft edge. The app fills in the two edges. Good for flat or gently curved objects. For a volume seen from two sides, calibrate.

### 6.3 The mapping screen

In *Venue*, choose a projector, then *Map*. At the left, its **objects**, front first: add, remove, change the order, hide, choose the content to test. Then the tabs, in the order of the work:

| Tab | For | What you do |
|---|---|---|
| **Aim** | projector | move the real machine: zoom, focus, straight. The test picture is **not** bent, or it would hide the error. |
| **Corners** | object | four points |
| **Curve** | object | 16 points. It starts from the corners, so nothing jumps. |
| **Mask** | object | black shapes, point by point. They stay on the picture when the warp changes. |
| **Overlap** | object | a second projector, how much they share; *ladder* on both |
| **Match** | projector | gamma, brightness, colour, black |

- **The author looks at the wall, not at the app.** So the wall shows the work: the point you hold is a large cross with its number, and the object you hold has an outline.
- **Keyboard first.** Tab: next point. Arrows: 1 pixel, with Shift 10. Page Up and Down: next object. A wireless keyboard is enough near the wall. A page on a phone waits.
- **The wall moves while you drag.** In Show, it receives the point only when you let go.
- **Undo** is its own list, apart from the undo of the piece. **Reset** has three levels: this point, this object, *as it was when I opened*.

| When | Mapping |
|---|---|
| **The piece plays** | allowed, on the real picture or a test picture. *Hold this block* stops the story from leaving. |
| **Preview only** | you can work, and it is saved, but the wall does not change. The screen says so. |
| **Open to the public** | **locked.** The operator has *Identify* only. |

### 6.4 When the venue changes in Show

For each projector and object, the project keeps Show's version **and** yours. Changed on one side only: that side wins. Changed on both: the app asks, *keep mine* or *take Show's*. Recalibrated: it asks too, and proposes the new one, because your correction was made for the old one.

*Continue in Show* writes a **new** Show project with your mapping. The original is never changed.

**Limits.** Calibration with a camera stays in Calibrator (the installed Show cannot do it either). The table is not warped: its window is not an output, and nothing in the code says otherwise.

## 7. The live room

- **At a desk, nothing goes out.** *Preview only* is on when a project opens. **Send to the room** is a switch, and asks first. It is refused if another ArtLux app holds the outputs.
- **The room view** shows every output at once: screens as small pictures, strips as their real colours in a row, lamps as swatches, a head as a swatch and an arrow. Flat and not to scale; no 3D in version 1.
- **Under each one:** what it plays, **why** (who wins), and its state.

**Three honest states.** "12 lamps answer" is not possible: DMX, Art-Net and sACN go one way.

| | Screen | Network box | USB box | Lamp, strip |
|---|---|---|---|---|
| We can know | connected | **answered** when asked (Art-Net only, not every box) | plugged | **nothing** |
| We say | connected | sending, answered 12 s ago | plugged, sending | sending; use *Test* |

| Tool | What it does |
|---|---|
| **Identify** | a screen shows its name; a strip runs one white pixel from the first to the last; lamps light one after the other |
| **Test** | black, white, red, green, blue, grid. Refused while open to the public. |
| **Blackout** | screens, strips and lamps go dark; heads stay in place. The table and the story go on. |
| **Two brightness sliders** | lights, screens |
| **Freeze** | waits. *Blackout* and *Preview only* cover the first needs. |

**A device is missing:** the screen's content goes to no other screen; its line says *missing* and what it would play; the piece goes on. When it returns, it takes its place again. [Before opening](project-and-venue.md): a missing output **warns**; only the table stops the opening. An output can be marked *needed*.

**The operator** sees one line per output, with these words, and *Identify*. Nothing else.

**Reused from Show:** the picture tiles of *Output Preview*, the colours calculated for the monitor, identify and test patterns, the search for network boxes, the USB list, the speaker test. **New:** the room view, the strip test, blackout, *Preview only*, the winner's name.

## 8. How a value reaches a light

```
 finger ▶ 3D scene page ▶ app's core: who wins ▶ engine ▶ network, 44 times a second ▶ box ▶ LEDs
                │ value, list of colours             ▲
                └ picture (A6) ──────────────────────┘
```

- **A list of colours becomes a tiny picture**, one line of pixels, and the strip reads it. The core already carries pictures drawn by the app, such as texts, this way. So the engine should not have to change.
- **The delay** adds up from the table, the page, the core, the engine and the network. We believe 50 to 100 ms. **Goal: under 100 ms** from finger to light. Not measured.

| Risk | Trial | When |
|---|---|---|
| **R1. Values and lists reach the wire in time** from a page in another window | the page sends one colour and one list of 120; a small listener on the same PC reads the Art-Net. No lamp needed. | **A1**, added |
| **R2. One lit pixel stays one pixel.** The core reads the picture between two points, so a spot may spill on its neighbours, more above 512 pixels. | the same listener, 120 then 600 pixels | **A1**, added |
| **R3. Two films on two screens, and a fade**: four films play for a moment | A1's fade with two screens, in 4K | **A2** |
| **R4. The picture of a web page reaches the engine without a copy.** Electron offers it as *experimental*. Our engine imports such pictures from Spout, but nobody has joined the two. | a small throwaway program: one page, one output, 4K, one hour | **after A1, before A4** *(moved earlier)* |
| **R5. The 3D scene, films and outputs share one graphics card** | A1's measure, with two screens | A1, A4 |
| **R7. Handles and test pictures over the engine's picture** | look in Show with the engine on; then draw one cross in the engine | **A1** |
| **R8. Several objects on one projector**: it changes the venue file, so it must be proved before the app | three films, three warps, one 4K output, in the engine; compare one object with today's picture, pixel by pixel | **A1** |
| **R6. Two apps send to one box** | the shared lock; test it with Show open | A2 |

**Why R4 moves earlier:** the *work* stays in A6, but the answer says if the plan can promise a 3D scene on a wall. If it fails: 30 images per second, or a second page full screen on a plain monitor, without films, mapping or blending.

## 9. What each step brings

| Step | Room |
|---|---|
| **A1** | R1, R2, R7, R8 |
| **S3** | *Room light* on a **drawn** strip and lamp, with the spot and the list |
| **A2, first part** | room outputs, a line per output in a block, *follows*, rest, who wins, **simple room**, room view, identify, test, blackout; **mapping: several objects, aim, corners, curve, match, undo** |
| **A2, second part** | **mapping: overlap, masks, correction of a calibration file**; the update from Show |
| **A4** | *Room light* on the real room; links from dials |
| **A6** | 3D scenes and pictures of a patch in the room |
| **A7** | the operator's lines, a missing output, *needed* |
| **When a piece asks** | a phone page for mapping, average colour of a film on lamps, NDI out, a live value to OSC, *each one later*, *move while dark*, freeze, one sound on one speaker |

## 10. Checked, and only believed

**Read in the code** (not run):

| Fact | Where |
|---|---|
| A strip reads exactly one picture | [types.ts](../../src/renderer/types.ts) `surfaceId`; [sample.rs](../../engine/artlux-engine/src/sample.rs) |
| Each screen shows one surface, and a surface can show one track: so two screens can play two films | [types.ts](../../src/renderer/types.ts) `LAYER`; [protocol.ts](../../shared/protocol.ts) `ProjectorOutput` |
| Pictures drawn by the app are copied to the engine; about 30 a second for those that do not say when they change | [nativeLink.ts](../../src/renderer/engine/nativeLink.ts) `shipRaster`, `FALLBACK_MIN_MS` |
| Lights go out 44 times a second by default | [outputManager.ts](../../src/main/transport/outputManager.ts) `configure` |
| Strips are read with a soft filter, two points per pixel, 1024 at most | [layout.rs](../../engine/artlux-engine/src/layout.rs) `MAX_CELL`; [sample.rs](../../engine/artlux-engine/src/sample.rs) |
| **The brightness slider dims strips, not lamps with a profile.** A blackout must be built. The core has one only when the app closes. | [frameEngine.ts](../../src/renderer/engine/frameEngine.ts) `packLight`; [lightpack.rs](../../engine/artlux-engine/src/lightpack.rs); `blackout` in [outputManager.ts](../../src/main/transport/outputManager.ts) |
| **Identify, handles and test pictures are drawn by the app's window. The engine's window is on top**, and nothing tells the engine about them. Probably hidden. **To check in Show too.** | [App.tsx](../../src/renderer/App.tsx) `identify`, `edit`; [outputs.rs](../../engine/artlux-engine/src/outputs.rs) |
| The mask is read only by the NVIDIA path | [nvwarpApply.ts](../../src/renderer/projector/nvwarpApply.ts) `maskWeight`; [nativeLink.ts](../../src/renderer/engine/nativeLink.ts) `projectorEntry` |
| A calibration file replaces the warp, it does not add to it | [ProjectorGL.ts](../../src/renderer/projector/ProjectorGL.ts) `drawBaked`; `draw_baked` in [projector.rs](../../engine/artlux-engine/src/projector.rs) |
| One output = one surface = one window, full screen and opaque; a missing display opens nowhere else | [outputs.rs](../../engine/artlux-engine/src/outputs.rs) `Spec`, `present`; [projector.ts](../../src/main/projector.ts) `windows`; [windows.rs](../../engine/artlux-engine/src/windows.rs) `match_display` |
| The panel offers a display that is already used; only *Spans* avoids it | [OutputsPanel.tsx](../../src/renderer/components/OutputsPanel.tsx); [App.tsx](../../src/renderer/App.tsx) "Never hand one display to two outputs" |
| Show keeps unknown fields **inside** an output when it saves, and drops unknown lists **beside** it. It does not check a version. | [App.tsx](../../src/renderer/App.tsx) `applyProjectData` and the save |
| The installed Show cannot calibrate | [appIdentity.ts](../../shared/appIdentity.ts) `HAS_CALIBRATION_AUTHORING` |
| A sound without a direction plays on every channel of the sound card; a direction needs a speaker set | [core.h](../../native/audio-engine/src/core.h) |

**Only believed:** the delay; that a tiny picture is sharp enough (R2); R3, R4, R7, R8 and the sizes of work in §6.2; that the core can be separated from Show (A1); that a student understands *over* and *behind*; the 40 % and 0.3 s.

## 11. To decide

| Question | Proposal |
|---|---|
| One list of *room outputs*, for tracks, layers, links and nodes? | **Yes.** It is the base of the rest. |
| No new node, *Room light* for lamps, strips and heads? | **Yes.** The search must answer *Room light* to the word "strip". |
| A patch without a hand goes **behind** the block? | **Yes**, set by the app, visible, can be changed |
| What an output shows at rest | **Black**, unless the author chooses |
| The simple room, in A2? | **Yes.** It is also how we test at a desk. |
| Blackout: is the table included? | **No** |
| The trial R4 before A4? | **Yes**, small and thrown away |
| Several objects: drawn by the engine only, not by the browser path? | **Yes** in version 1 |
| Masks and several objects: in the shared core, so Show draws them too? | **Yes**; Show can edit them later |
| Mapping while the public is there? | **Locked** |
| A missing screen: stop the opening? | **No, warn**, unless marked *needed* |
| Moving heads in version 1? | Looks and takes from Show, and *Room light* for the aim. No editor of movements in Interactive. |
| *Each one later* on *Timeline* | **Wait** for a piece that asks |
