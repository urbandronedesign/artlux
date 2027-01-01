# ArtLux Interactive: a new app for touch tables, pucks and live content

> **Status:** PLAN, 2026-12-24, on `dev`. **It is a new app** (owner, 2026-12-24; this replaces the first idea of a plugin inside ArtLux Show). Coding started the same day: [build.md](artlux-interactive/build.md).
> **Drawings:** [artlux-interactive/schematics.html](artlux-interactive/schematics.html) (open it in a browser; it works offline).
> **Where we are, and what is open: [status.md](artlux-interactive/status.md).**
> **Newest: a piece is made of three independent parts, blocks, puck UI and logic ([parts.md](artlux-interactive/parts.md)).** It wins over the older pages. Values are shared by [channels](artlux-interactive/channels.md).
> **Details:** the timeline in [timeline.md](artlux-interactive/timeline.md), the UI around the pucks in [puck-ui.md](artlux-interactive/puck-ui.md),
> what a scene receives and sends in [scene-contract.md](artlux-interactive/scene-contract.md), the files in [project-and-venue.md](artlux-interactive/project-and-venue.md),
> and how a piece gets made (nodes, templates, skills) in [tools-and-templates.md](artlux-interactive/tools-and-templates.md), Claude's tools in [mcp.md](artlux-interactive/mcp.md),
> with [the list of nodes](artlux-interactive/nodes.md) and [the standard they follow](artlux-interactive/node-standard.md).
> **Neutral on purpose** (owner, 2026-12-24): the app is made for any subject. The scenarios of particular pieces stay on the author's PC, in `artlux-interactive/scenarios/`, which git ignores.
> **Starting point:** the proof of concept [b2renger/Puck-table-POC](https://github.com/b2renger/Puck-table-POC) (MIT), read at `5d02ae7`.

## 1. The ask

A visitor stands at a touchscreen table. They can:

1. **touch** the screen and trigger events in the show;
2. **put a puck down**: a control appears around it, and turning, sliding or tapping it acts on something;
3. use both to drive a **web scene, 2D or 3D**, on the table or on another screen.

## 2. The proposal in short

- **ArtLux Interactive is the third app of the suite**, beside Show and Calibrator, with its own installer, icon, project and interface.
- **It has its own timeline**, made of blocks. *Film blocks* have a length. *Live blocks* last until the visitor acts. *Live layers* run across blocks,
  so a web scene is never restarted.
- **The blocks are the story**, and the story is one state machine for the whole room: an *exit* leads to another block. Hands ask for an exit; time and conditions take it.
  A puck, or one thing of the scene, can have its own small machine: the node *States*. Everything about state is in **[states.md](artlux-interactive/states.md)**.
- **It is built on ArtLux's core**: the native engine, the video decoders, the outputs, the sound, the design system. It does not redo them.
- **It plays the whole piece alone**: table, projectors, lights and sound. Video can be mapped and warped here as in Show, which stays the place for large light rigs. Calibration with a camera is done in ArtLux Calibrator,
  and Interactive **uses that venue** (§5.2).
- **The table shows a live three.js scene.** Pucks, buttons and sliders act on it (§4.6). Films play on another screen.
- The table reports **10 touch points**, so the design is **two pucks and four fingers** at a time (§4.2).

## 3. What we have today

| | State | Source |
|---|---|---|
| Puck detection, 10 footprints, position and angle | Works in simulation. I ran its tests: all pass. | POC `js/detector.js` |
| Pucks on a real table | **They work**, on the Speechi infrared table (10 touch points). The POC's README is out of date on this. | Owner, 2026-12-24 |
| 10 control styles (menu, dial, lens, timer…) | Written; good models for ours | POC `js/apps/` |
| Several apps from one source tree | **Exists**: Show and Calibrator | `scripts/package-app.cjs`, `shared/appIdentity.ts` |
| A picture, light and sound engine that runs as its own process | **Exists**, driven by messages | `engine/`, `src/main/engineHost.ts` |
| A frame loop usable outside Show's interface | **Harder than it looks.** It does not load Show's `App`, but through other files it loads about 90 of Show's, among them the **timeline, the state machine and the cues** (read in the code, 2026-12-24). To prove in step A1. | `src/renderer/engine/frameEngine.ts` |
| Reading part of another project | **Exists** (Import from Project) | [PROJECT-IMPORT.md](../docs/PROJECT-IMPORT.md) |
| Touch input | **None.** No window handles touch, and the engine's output windows ignore it. | `engine/…/outputs.rs`, `windows.rs` |
| Web page as content | **None** | `src/renderer/types.ts` `SourceType` |
| Film and live content with different clocks | **None.** One playhead times everything. | [timeline.md §2](artlux-interactive/timeline.md) |

The picture, light and sound side is there. What is new: the story of blocks, the live clocks, the table, the pucks, the links, and web content.

## 4. How it works

```
 fingers, pucks          TABLE WINDOW (a web page on the touch display)
      │                  touches ─▶ puck detector ─▶ panels drawn around each puck
      ▼                                 │
  touchscreen ──────────────────────────┤ events and values
                                        ▼
                         THE STORY (the app's core, no screen of its own)
                         ├─ variables and rules        what the visitor has done
                         ├─ blocks and exits           where we are in the story
                         └─ links                      a hand on a parameter
                                        │
                                        ▼
                         ARTLUX CORE  native engine · video · sound · lights ─▶ projectors, LEDs, speakers
```

### 4.1 Events or values: two paths

This distinction organises everything else.

- **An event happens once.** "Puck 3 was put down", "Start was tapped". It runs rules: change a variable, take an exit, play a sound, send OSC.
- **A value keeps changing.** "The puck is at 140°". It moves a parameter through a link, and never goes through the rules. Only the moment when a condition on it *becomes true* ("past 90°") is an event.

| Event | Use |
|---|---|
| Button tapped | Buttons around a puck |
| Puck placed / lifted | Open a chapter; return to idle |
| Puck turned past an angle | A dial with notches: one choice per notch |
| Puck (or finger) enters / leaves a zone | Put the puck *on* a place of the scene |
| Two pucks brought together / separated | Combine two things |
| Nobody has touched the table for N seconds | Back to the attract loop |

Two rules to keep:

- **A tap is never lost.** Zones may wait a moment before they believe a puck is there; a tap must not.
- **An event counts only if it happens after the block was entered.** Otherwise a puck left on the table fires again
  in every new block. ArtLux's LiDAR zones already solve this with a counter; we copy it.

### 4.2 Pucks

- Three feet make a triangle, and each puck has a different one. That gives identity, position and angle, with no electronics.
- Port `detector.js` as it is (with its MIT notice) and keep its tests as an ArtLux test script.
- Keep its **simulator** too: the whole project must be authorable with a mouse, away from the table.
- **Touch budget: 10 points on this table**, 3 per puck and 1 per finger.

  | On the table | Points used | Left for fingers |
  |---|---|---|
  | 1 puck | 3 | 7 |
  | **2 pucks (the design limit)** | 6 | **4** |
  | 3 pucks | 9 | 1, not usable |

- **Two at a time, but still ten different pucks.** The visitor can choose among ten objects beside the table; the show knows which
  one was put down. A third puck shows a "remove one first" message, if the table still reports enough points to recognise it.
- **Forearms and sleeves use points too**, so nothing important may need more than two fingers while two pucks are down.
- **The limit is the table's, not the app's.** A table that reports more points allows more pucks, with no change to the app.
- **Turn on only the pucks the show uses.** Fewer triangles to compare means fewer false pucks.
- **Space:** a control is about 20 cm across. Pucks closer than that overlap each other's controls.
- **False pucks:** in simulation, 3 to 5 resting fingers read as a puck in 5.4 % of placements at the default 2 mm tolerance, 2.0 % at 1.5 mm.
  So a puck placement must never trigger something that cannot be undone.

### 4.3 Controls

**The UI around a puck (several buttons, pages, state) has its own design: [puck-ui.md](artlux-interactive/puck-ui.md).** The controls below are its
ready-made elements and templates.

**Each puck holds its own UI around it** (owner, 2026-12-24). It follows the puck, and nothing is fixed on the table.

A small ready-made set, drawn from the POC, that the artist configures without code:

| Control | Input | From the POC |
|---|---|---|
| **Button** | tap | new |
| **Slider**, curved around the puck | slide one finger | new |
| **Menu** | tap an option; turn the puck to face the card | Story |
| **Dial** | turn; continuous or with notches | Day, Timer |
| **Slider ring** | turn + slide a finger | Colour |
| **Explorer** | move the puck = X/Y, turn = zoom | Lens |
| **Object** | a 3D object turns with the puck | Object |
| **Custom** | a web page from the project folder | the rest |

Known gap in the POC to fix here: a control near the table's edge runs off the screen.

### 4.4 Links: from a value to a parameter

A link reads: **puck 1 · angle · one full turn → "time" of the scene · 0–24 · smooth 0.2 s**.

Four things can want the same parameter. The first one present wins:

1. **the hand**, while the puck is on the table;
2. the **curve** of the film block;
3. the **fade** between two blocks;
4. the **saved value**.

When the puck is lifted, the link either **holds** the value or **returns** over N seconds. It never writes to the project.

**Links work both ways.** If a film moves the lights while a dial controls them, the dial on the table turns with them. So when a hand arrives,
it continues from the value it sees and nothing jumps.

**When a link is not enough**, it opens as a small node *patch*: smooth, combine two pucks, add a slow wave
([tools-and-templates.md](artlux-interactive/tools-and-templates.md)). The same canvas builds the 3D scene, and authors can write their own nodes. Blocks and rules keep the story.

### 4.5 Films and live content in one story

Its own design: [timeline.md](artlux-interactive/timeline.md). In short:

| | Length | Clock | For |
|---|---|---|---|
| **Film block** | known | its own playhead, can be scrubbed | films, light and sound cut to the frame |
| **Live block** | until an exit is taken | none, only "now" | the visitor plays |
| **Live layer** | runs across several blocks | its own, never restarted | web scene, shader, camera, music |

### 4.6 The three.js scene: the heart of the table

**The table always shows one live three.js scene** (owner, 2026-12-24). Pucks, buttons and sliders all act on it. ArtLux plays no film on the table:
if one is needed, it is a video inside the scene, in the scene's own code.

**The app knows nothing about the subject.** The scene can be a map, a city, a body, a machine or something abstract. The app only knows the names the
scene declares.

```
  PUCKS     placed, moved, turned, lifted ──┐
  BUTTONS   tapped ─────────────────────────┤──▶  THREE.JS SCENE  ──▶ events: "object tapped", "done"
  SLIDERS   value ──────────────────────────┤     (full table)    ──▶ values: what a slider should now show
  FINGERS   touches outside the panels ─────┤
  STORY     block, time in the film ────────┘
```

| The scene receives | Example of what it does |
|---|---|
| **A puck**: number, position, angle, down or up | something opens around it and follows it; turning it turns an object, or makes time pass |
| **A button** | show or hide a part, change the subject |
| **A slider or a dial** | hour of the day, light, zoom |
| **Fingers**, directly | drag, light up, or tap a 3D object |
| **The story**: current block, time in the film | the scene dims, or follows the film on the other screen |

| The scene sends | Example |
|---|---|
| **An event** | the visitor tapped an object → a rule → its film on the other screen |
| **A value** | something moves by itself → its slider moves too |

- **Panels are drawn over the scene, in the same window.** The scene gets pucks and values there directly, without a trip through the rest of the app.
- **Two ways to connect.** *By name, without code:* the scene lists its parameters and events, and the artist links a slider to "zoom". *In code:* the
  scene reads the raw pucks and does what it likes with them.
- **It keeps running** when the story changes block. It is told about the change, never reloaded.
- It is **a folder in the project**, `assets/web/<name>/`, with its libraries, so it works offline.
- It runs isolated: no access to files or to the app beyond this contract, no network unless allowed.

```
scene.json     name "My scene"
               parameters:  time 0–24 · zoom 0–1 · choice (A, B, C) · option (on, off)
               receives:    block, film time
               sends:       objectTapped(name) · done · ready
               pucks:       yes, position and angle
```

**The full contract** between the app and a scene (messages, units, false pucks, speed, failures, how to work without the app) is in [scene-contract.md](artlux-interactive/scene-contract.md).

**One rule:** what the *story* depends on must be a variable, not something hidden in the scene. The scene is free with everything else.

**Films inside the scene** use what a web page can play (MP4 in practice, not HAP). Their sound comes from the page. The scene keeps them in step if
needed, using the film time it receives.

**On a projector**, a scene is driven by the same parameters and events but gets no direct touches.

## 5. The new app

### 5.1 How to build it

| | A. Show with another menu | **B. A new app on ArtLux's core** (recommended) | C. From zero |
|---|---|---|---|
| What | As the Calibrator is made: same interface code, other workspaces | Own interface, own timeline, own project; same engine, decoders, outputs, sound and design | Own repository, own everything |
| For | Fastest start | The new timeline is not held back by the old one, and fixes to the engine reach both | Total freedom |
| Against | Keeps Show's one-playhead timeline and its state machine: the very thing that does not fit | Work to separate the core from Show's interface | Rebuilds years of video, output and sync work |

**B, in the same repository**, with the same version number and release as the rest of the suite.

| Taken from ArtLux | New in Interactive | Left out |
|---|---|---|
| native engine and output windows | block timeline and live clocks | state machine, scenes and cues |
| video, sound, Art-Net / sACN | table window, pucks, simulator | LED patch of large rigs, calibration with a camera |
| **video mapping and warp**: corners, curves, overlap, masks | | |
| film tracks, for film blocks | variables, rules, exits, links | LiDAR, virtual production, tablet remote |
| design system, crash recovery, logs | panel editor, web scenes | |

### 5.2 Who plays the walls and the lights?

**Decided: Interactive plays everything** (owner, 2026-12-24).

| | **Interactive plays everything** | Interactive does the table, Show does the rest |
|---|---|---|
| How | Opens a venue made in Show and plays the whole piece | Both apps run and talk over the network |
| For | One story, one clock, one app to start | A show already made in Show gains a table |
| Against | Must read Show's venue exactly as Show does | Live content reaches the walls late or not at all, and two timelines must agree: the problem we are leaving |

**The venue** is the part of a Show project that describes the place: surfaces, projectors, calibration, lights and their addresses. Interactive
reads it. **It can also map and warp the video itself, as Show does** (owner, 2026-12-24): see [project-and-venue.md §3](artlux-interactive/project-and-venue.md). It works on its own copy and never changes the Show project.

As with Show and Calibrator, **one app at a time drives the projectors and lights**. Both share the same lock, so two apps cannot fight over a screen.

Talking to a running Show (OSC in and out) stays possible later. It is not the base.

### 5.3 The project

A folder, like Show's, with its own file type (working name `.artluxi`):

- the story: blocks, layers, exits, variables, rules;
- the panels and their content tables;
- `assets/`: films, sounds, web scenes;
- **a copy of the venue**, with a link to the Show project it came from. The copy means the piece opens on any PC; "the venue has changed: update?" keeps it current.

Which setting goes where, and what is checked before opening: [project-and-venue.md](artlux-interactive/project-and-venue.md).

Films already cut in Show can be **copied into a film block**. The two projects are then independent.

### 5.4 Where the table page runs

**A window of the app**, opened on the touch display. It is a web page, so the POC's detector and controls move in almost unchanged, above the three.js scene.
The two others were a browser beside the app (two things to start) and drawing inside the native engine (everything rewritten in Rust; needed only for touch on a warped projection).

Behind the panels there is always the three.js scene, in the same window: smooth, with real touches.

### 5.5 A web scene on projectors and LEDs

1. **First:** the app draws it and hands the picture to the engine. This path exists, but copies every frame and is capped at **about 30 fps**.
2. **Then:** share the picture on the GPU without a copy. Electron offers it (marked experimental) and the engine already
   imports shared textures from Spout. **Needs a trial.**

## 6. Three pieces it should be able to make

These are the test of the design: if one is awkward to author, the design is wrong.

1. **The table commands the wall.** Table: a map. Wall: a 3D city. Puck 1 turns the camera, puck 2 sets the hour, and the room's
   lights follow the hour. *Exercises: links, a web scene on a projector, lights.*
2. **The story table.** Each puck is a subject: put it down, its card opens, the three.js scene reacts, its film plays on another screen, back to
   rest after 60 s. *Exercises: the scene, pucks, panels, blocks, exits, idle.*
3. **The object explorer.** One screen, no projector. A 3D object turns with the puck, fingers tap its parts, and each part plays a
   sound. *Exercises: a web scene on the table, real touches, sound.*

**Number 2 is the best first show:** it needs every step up to A5, and touches everything except web scenes in the room.

**All three fit in two pucks**, each with its buttons and sliders around it, at one touch point per finger.

## 7. The interface

Five places *(proposed)*, instead of Show's nine. The screens are explained in **[ui.md](artlux-interactive/ui.md)**, with a [mockup you can use](artlux-interactive/ui.html).

| | What you do there |
|---|---|
| **Story** | the blocks and their exits; open a block for its films, lights, sound and *States* |
| **Pucks** | the UI around the pucks: pages, buttons, rules |
| **Patch** | the nodes: how the 3D scene looks and moves |
| **Content** | texts and files, in every language |
| **Venue** | the table, the screens, strips and lamps, video mapping |

**The table is always visible** beside them, live or simulated with the mouse.

Always visible: **where we are in the story**, the variables, and the **Events** log ("12:04:31 puck 1 placed → block Explore"), which is how you debug on site.

**Play mode** hides all of it and starts with the PC, for the exhibition.

## 8. Steps

**Order changed on 2026-12-24** (owner), after a review of the whole plan: too much was designed and nothing tried. Now each part starts from something tested. The long lists
([73 nodes, of which 28 for version 1](artlux-interactive/nodes.md), [full standard](artlux-interactive/node-standard.md)) are a reference, not a list of work.

### First: three tests that can change everything

| Step | What you get | Go on if | Otherwise | Size |
|---|---|---|---|---|
| **P0 Paper test** | The piece on real-size paper, on a table, with real pucks and 5 visitors. No code. | visitors understand the main idea without help | change the idea: it costs a sheet of paper | S |
| **A0 Table limits** | A short check of the 10-point limit with the POC | §9: two pucks survive four fingers and a forearm | another table, or one puck | S |
| **A1 Trial: the core and two clocks** | **a.** Can the core run without Show? Today it pulls in Show's timeline, state machine and cues (§10). **b.** A rough test: film, live moment, film, with one shader through all three; beside it a three.js scene full screen on the table's display. | a story plays outside Show; no black, no restart; the film stays exact; the table stays smooth | choose again how to build the app (§5.1) before anything else | **L** |
| | **c.** For the room: colours and a sharp pixel reach a strip; one 4K projector lights three objects; the mapping handles are visible on the wall ([room.md §8](artlux-interactive/room.md), R1, R2, R7, R8). | the three work | several objects or live strips move later | |

### Then: the scene and the nodes grow together

| Step | What you get | Proof before the next step | Size |
|---|---|---|---|
| **S1 One real window** | One puck, one window, in plain three.js, written as small modules, on the real table. With the first [test page](artlux-interactive/scene-contract.md). | 5 visitors again; its speed beside a 4K film | M |
| **S2 The first nodes** | Those modules become **10 to 15 nodes**, wired in a text file. The 8 first rules of the [standard](artlux-interactive/node-standard.md). | the same window, made of nodes, with the same picture and speed | M |
| **S3 The canvas** | The node editor, your own nodes, then **2 or 3 students** for a day | a student makes something they did not plan with us. Only then does the list grow. | L |

### And: the app

It starts after A1. With few hands, S1 comes before A2.

| Step | What you get | Proof before the next step | Size |
|---|---|---|---|
| **A2 The app** | It installs, opens a venue from Show or a simple room, and plays a story of blocks on every [room output](artlux-interactive/room.md). Video mapping, with several objects for one projector. Keys replace the visitor. | A story plays on projectors and lights for an hour; the same venue looks the same as in Show | L |
| **A3 The table** | Touches, pucks, simulator, the [state system](artlux-interactive/states.md) (tested by a script first), Events log, one plain button on each puck | A tap and a puck each take an exit; nothing fires twice with a puck left down | M |
| **A4 The three.js scene** | Scene folder, [contract](artlux-interactive/scene-contract.md) (the test page exists since S1), nodes from S3, pucks and fingers into the scene, a few buttons and sliders around each puck, linked to it | Piece 3; the table stays at display rate while the engine plays | M |
| **A5 Panels** | Templates first, then the editor, the content table and links | **The story table**: scene made in three.js, everything around it without code | L |
| **A6 Web scenes in the room** | On projectors and LEDs, first at 30 fps, then shared on the GPU | Piece 1; 60 fps after the GPU trial | L |
| **A7 Exhibition** | Play mode, recovery after a crash, idle return, Launcher card, first release | 24 h run; kill the table page and it returns by itself | M |

P0, A0 and A1 do not depend on each other. Each step ships its usage docs and an example, per the documentation rule.

**Later, not planned:** several tables, a table on a second PC, touch on a mapped projection, macOS, a live link with a running Show.

## 9. Step A0: a short check on the Speechi table

The pucks already work on it (owner, 2026-12-24). What is left to learn is how it behaves **at its limit of 10 points**:

1. Two pucks down, then add fingers one by one up to 4, then a 5th. What happens to the 11th point: ignored, or does it push out a puck's foot?
2. Two pucks down, then a forearm or a sleeve on the glass. How many points does it use, and do the pucks survive?
3. A puck left alone for 10 minutes: does it stay?
4. Which pucks of the ten are the most reliable at every angle.
5. Hands resting without a puck: how many false pucks in 5 minutes.
6. Note the model, the exact size in mm (75 inch or more), and the "reports N max" number in the POC's status line.
7. Windows: edge swipes off, and touch assigned to the right screen when several are connected.

The answer to 1 and 2 sets one rule in A3: how long a puck that loses its feet is kept before it counts as lifted.

## 10. Risks

| Risk | Answer |
|---|---|
| **The core is harder to separate from Show than it looks** | **It is: the core loads Show's timeline through `surfaceMedia.ts`.** A1 begins with this cut, before any interface is built. If it costs too much, compare again with a small player that talks to the native engine directly. |
| **Interactive and Show draw the same venue differently** | Same engine and same reading code in both; compare the two pictures automatically in A2 |
| **One projector, several objects** is new for the core: today one projector shows one picture | Tried in A1, because it changes the venue file; built in A2 ([room.md §6](artlux-interactive/room.md)) |
| **A third app to maintain** | Same repository, version and release; the shared core is fixed once |
| **The 10 points run out** (a forearm, a third puck, two visitors) and a puck drops | Keep a lost puck for a short time before "lifted" fires; show when the table is full; measure in A0. A table with more points removes the limit, with no change to the design. |
| **A heavy scene** (water, large shadows, many objects) on a full 4K table while films play | Each scene brings quality levels and the app shows its frame time; the budget is measured in A1 |
| A web scene slows the show | It is a separate process, but the GPU is shared. First measured in A1, then in A4 with a real piece playing. |
| Tapping the table takes keyboard focus from the main window | Try a window that never takes focus, in A3 |
| Windows gestures steal touches | Venue settings plus a check in the preflight; the POC already counts stolen touches |
| Windows sends touches to the wrong display | Setup screen: "touch the cross" confirms the display |
| Collect Assets copies whole folders only for 3D scans | Extend the same mechanism to web scenes, in A4 |
| **A frozen scene freezes the panels too** | Run the scene apart from them in the same window; proven or dropped in A4 ([contract §10](artlux-interactive/scene-contract.md)) |

## 11. Decisions (owner, 2026-12-24)

| Question | Decision |
|---|---|
| Has the POC run on a real table? | **Yes, the pucks work**, on a Speechi infrared table |
| Pucks | **2 at most**: the table reports only 10 points. The app itself has no fixed number. |
| Displays | **Table and wall, table first** (A4 before A6) |
| What the table shows | **One live three.js scene.** Pucks, buttons and sliders act on it. |
| Where visitors stand | **A setting of the venue**: one side, several, or all around. The UI of a puck faces the nearest of those sides. |
| Puck and film want the same parameter | **The puck wins** while it is on the table |
| Where it lives | **A new app, ArtLux Interactive** (first answer, "inside Show", replaced the same day) |
| Timeline | **A new one.** The way ArtLux handles content does not fit. |
| Walls and lights | **Interactive plays everything** (§5.2) |
| Table size | **75 inch or more**; exact size to measure |
| Where the controls are | **Around each puck**, never fixed on the table |
| Films | ArtLux plays them **on another screen** (monitor, LED wall or projection). On the table, only inside the three.js code. |
| Changing block after a tap | **Fade at once** by default; can be changed per exit |
| First piece | **The story table** (§6, number 2), with two pucks. Its scenario is a separate, local file. |
| Scope | **Neutral**: no subject in the app, in its plan or in its examples. Scenarios stay out of git. |
| Nodes | **Our own node system**, no other software in the chain, and authors can **build their own nodes** ([tools-and-templates.md](artlux-interactive/tools-and-templates.md)) |
| Branch | `dev`, like the other apps (until 2027-01-01: `feat/interactive`, now frozen) |
| UI around the pucks | Built by **artists, without code**; memory after lifting **set per panel**; a puck **always opens the same panel** ([puck-ui.md §13](artlux-interactive/puck-ui.md)) |

**Still open:**

1. The table's exact model and size.
2. The result of P0, the paper test. Then the go for A0 (the table check) and A1 (the trial, the first code).
3. How much a patch may remember by itself ([tools-and-templates.md §13](artlux-interactive/tools-and-templates.md)).
