# Where we are

> **2026-12-31: [the LiDAR room](../2026-12-31-interactive-lidar-room-session-record.md)**: read this record first, then the [check list for the day with the sensor](sensor-day.md).
>
> **2026-12-31: the nodes of a floor and a wall.** The library *Tracking* has five nodes to take first: **People**, **Hands**, **Person**, **TriggerZone** and **TrackingPicture** ([INTERACTIVE-SENSORS.md](../../docs/INTERACTIVE-SENSORS.md#ready-to-use)). The blocks *Steps on the Floor* and *Somebody at the Door* have left the Library; a project that uses them keeps them. The lesson *A floor that answers* uses the new nodes. Not released, and not tried with the real sensor.

> **2026-12-31: [nodes, speed, review](../2026-12-31-interactive-nodes-speed-review-session-record.md)**: read this record first. Node times at a wire, twelve categories, *Formula*, tables from CSV, folders of pictures, *Drag*, *QRCode*, four new games, faster drawing, the whole code read, and the tools for assistants tried with Haiku and Sonnet. Three blocks that are out had a fault with touch (*Quiz*, *Attract*, *Story*). Pushed, not released. The owner decided: the assistant asks first before it takes a ready block; phones of visitors yes, hands and bodies by camera not now.
>
> **2026-12-29: a plan for the assistant's harness** ([assistant-harness.md](assistant-harness.md)): any model by a test and not by code, fewer steps, better pieces. Built so far: the search and the app's words in the chat in French, three faults of the farm test, and **H1, the test set**: easy wishes 48 of 48 right on Qwen 4 and on Mistral, harder talks 22 of 32 on Qwen 4 (§9b). The rest waits for a yes.
>
> **2026-12-28, night: a plan for SDF** ([sdf.md](sdf.md)): shapes, assets and worlds computed on the graphics card. Started: step 1, the proof in our scene. Beside it an agent studies readable patches (subpatches).
>
> **2026-12-28, night: sound.** Sounds without a file are built: wind, water, under water, a wind turbine, an engine, noise, a tone, and *SoundPlace* ([sound-effects.md](sound-effects.md)). They are newer than 0.40.0-rc.3, so the installed app does not know them, and **nobody has judged them by ear yet**. The plan for better sounds, a wire that carries sound and a library around it is written and **postponed by the owner**: [sound-library.md](sound-library.md).

> **2026-12-28: [devices, DMX lights, maintenance](../2026-12-28-interactive-devices-lights-session-record.md)**: read this record first. It also has the review of the whole code and the two senders (NDI, Spout). Kept for the week of 2027-01-04: [one code, several apps](../one-code-several-apps.md). NDI output of a screen is built; a plan for the rest: [objects on the table known by their look, NDI and Spout out](objects-and-live-video.md).

> **Before that: [the record of 2026-12-27](../2026-12-27-interactive-first-own-release-session-record.md)**: what is in 0.40.0-rc.1 and rc.2, what is not proven, how to make a release.

> **2026-12-27: 0.40.0-rc.1**, the first release of its own ([own-release.md](own-release.md)), with NVIDIA DLSS in the Windows package. New since the last one: particles, actors, things in relation, water; the chat rehearses a piece with several visitors ([mcp.md](mcp.md), 8c); scenes arrive in small steps; a slow card gets a smaller 3D picture by itself (*Resolution*). **The chat, judged blind three times:** good pieces are rare with the old and the new tools (first judging: 1 of 18 each; second: 0 of 9 old, 1 of 9 new), but fewer are not usable (second judging: 4 of 9 old, 1 of 9 new; nine pieces, one round). A third judging of what is new in 0.40.0-rc.2 (a beginning and an end for each piece): 3 of 18 good against 1 of 18, 4 not usable against 3, so no proven gain; a wish needs fewer questions (29 instead of 40). Whole experiences from the chat are not reached. **Open:** the automatic resolution on a real small card; a real table, pucks, projector and lamps.

> **2026-12-25, night.** Read first: [the record of the evening](../2026-12-25-interactive-evening-session-record.md). New, reviewed and repaired: the context *Mapping* with slices of any shape and saved mappings; the **show control** with its page for phones and for the browser of the PC; the **chat**, which finds the language model by itself; a **schedule from a list**; *Dial* turned by the puck; buttons inside a block on the table; 40 big tasks that measure the chat.
> **Later that night** (sections 7 and 8 of the record): the chat bar with the list of all models, files by path, and sketches that the model looks at ([chat-composer.md](chat-composer.md), C1 to C3). Next there: voice, decided by the owner about 2027-01-01.
> **The chat builds well step by step, not yet a whole experience in one go** (hidden tasks, first answer: 2 of 8 right).
> **2026-12-26:** the first release (v0.39.0-rc.10) and a release of its own from 0.40.0-rc.1 on: section 9 of the record, [own-release.md](own-release.md).
> **Waits for the owner:** the drawings of the interface for beginners and for advanced users ([ui-two-ways.md](ui-two-ways.md)); a try on a real phone, projector and table; start with the PC; the first `rc` tag.

> **2026-12-25, afternoon.** Now in the app, reviewed and repaired:
> - **Blocks:** a Library of 12 ready blocks (key B), blocks inside blocks, *Try* a block alone ([building-blocks.md](building-blocks.md)).
> - **Pictures:** 3D, 2D and shader nodes with their renderers ([draw.md](draw.md)); your own three.js code ([code-node.md](code-node.md)).
> - **Content and time:** the Content library; the Timeline with tracks and live feeds.
> - **Any assistant** through MCP ([mcp.md](mcp.md)); skills for students' LLMs in `packages/ix-code/skill`.
> - **Three systems:** `build.yml` builds Interactive beside Show and Calibrator; the Launcher has its card; new icon ([platforms.md](platforms.md)). Installers come with `v*-rc.N` tags only; a tag needs the owner's yes.
>
> **Not proven:** macOS and Linux; a real install; a real table, puck, display, projector, lamp or NDI sender; a Team folder with two PCs.
> **Next:** the picture on screens for macOS and Linux ([browser-output.md](browser-output.md), designed and tried, not built); then the next version for the owner's PC; the 8-hour run when the owner asks.

> **2026-12-25, 03:20.** The page to read first when the work starts again, for the owner and for Claude. Update it at the end of each session.
> **Coding has started** (owner, 2026-12-24: agents in parallel, one for reviews, one for tests). How it is built, and what the logic does exactly: **[build.md](build.md)**. The code is in `packages/ix-*`, checked by `npm run ix`. **The app opens in its own window since 2026-12-24** (§1b). The first plan is [ArtLux Interactive](../artlux-interactive.md).

## 1. In one minute

- A **new app**, third of the suite, for a touch table, two pucks and the room around it. It plays everything itself, with a venue made in Show.
- **Blocks** say what happens. **Variables, rules and *States*** remember. **Nodes** make things move. **Panels** surround the pucks.
- The table shows one live three.js scene. Films play on another screen.
- The app is made for **any subject**. Real subjects stay in `scenarios/`, which git ignores: **they exist only on this PC.**

## 1b. The app today

As of 2026-12-28, 0.40.0-rc.3.

| Part | State |
|---|---|
| Logic, nodes, project format, recognition of pucks, lamps, player | accepted after review |
| Node canvas, *Outputs* windows, Details | accepted after two reviews and their repairs |
| App window: open, save, recovery | works. After work was lost on 12-24 the page hears Ctrl+S itself, a *Save* button says "Saved" or "Not saved", and *File > Bring back what was not saved* exists. The keys are tested by simulation only; why that one save never ran is not known |
| *Puck UI* designer, widgets, two pucks with their own UI | repaired after a second review. *Table.Puck UI* and *LEDStrip.Colour* keep several wires |
| 3D scene on the table | works in the app |
| **Table as an output** | own window or full screen, choice of display, clean picture, takes touches, 60 images/s in a trial. Repaired after a review. *Blackout* leaves it on, as in room.md. It replaces the old *Table window* |
| Node browser, *Note*, F1 help, *Learn* | the shelves are in `ix-contracts/src/shelves.ts`. `packages/ix-help` has a help patch for every node (a test stops a node without one), more patches for things people look for that are no node (snow, a chart, a score), and the lessons. The node browser and *Learn* find them by plain words. `tests/interactive/help-walk.cjs` does every lesson step. *Read* in the help shows a node in words; the same text is in [all nodes](../../docs/INTERACTIVE-NODES.md), and [make your own node](../../docs/INTERACTIVE-YOUR-NODES.md) teaches blocks, code and shaders. The sentence of each pin is in `ix-contracts/src/says.ts`; a test fails when one is missing |
| Living 3D scenes, frames, sound, touch | particles, actors, relations, water, day and night, several scenes in one project ([usage](../../docs/INTERACTIVE-LIVING-SCENES.md)); *ForEach* and *Repeat*; sound, camera and microphone; touch with many fingers ([start page](../../docs/INTERACTIVE-START.md)). Sound and camera tried only with made-up devices |
| Heavy pieces | *Make it fit…* in *Content*; automatic *Resolution* on the 3D *Renderer* (measured only on an RTX 5090; not on a small card) |
| *About* | *Help ▸ About ArtLux Interactive* (on a Mac in the app menu): version, authors, licence. The Mac item was not tried |
| Films, pictures, scenes | a list of the files of the piece, and *From this computer...* copies one in |
| An assistant designs in the app (MCP) | accepted; now for any assistant: address and key stay ([mcp.md](mcp.md)). LlmOnLan's side is written down, not made ([llmonlan.md](llmonlan.md)) |
| The chat | built 2026-12-25 and grown since: button *Chat*, `packages/ix-chat`, `main/chat.ts`, [usage page](../../docs/INTERACTIVE-CHAT.md). List of all models, files by path, sketches, a rehearsal with several visitors, a beginning and an end for new pieces. **Weak:** judged blind, 3 of 18 pieces good as they came (1 of 18 without the last change, too few to call it better): [record of 12-27](../2026-12-27-interactive-first-own-release-session-record.md) |
| **Show control** | S1 to S5 built 2026-12-25: tab *Show*, node *Show*, change without a restart, page for phones, *Open on this computer*; [usage page](../../docs/INTERACTIVE-SHOW.md). `tests/interactive/show.cjs`: 200 changes in the hidden app, something killed in the middle of a change, and the page of the phones at four sizes. Not proven: a real phone, Wi-Fi, the question of Windows, a real room. After a crash it goes on by itself after a countdown, and a project whose page stops again and again is skipped (first part of S7). Open: the room of the show (S6), start with the computer (rest of S7) |
| Mapping of a screen (warp, blend, calibration files) | app side done, 0 px beside Show's maths. A calibration file lies in the project (`assets/calibration`); an older project takes its file in when it is saved. `tests/interactive/carry.cjs` carries a whole project to another place. Several objects and masks: done, never on a real projector |
| *Transform* on screens | done |
| Engine program | the repaired build of 12-25 (SHA BAD53147 then): several objects and masks; in the cases compared, Show's pictures and light bytes are identical |
| Installer and releases | a tag, a version and a release of its own ([own-release.md](own-release.md)); 0.40.0-rc.1 published and installed on the owner's PC, then rc.2 tagged. Test builds only. macOS and Linux: built and tested by CI, never tried by hand |

**To check at the real table:** does a touch take the keyboard from the app; a puck lying still after a crash of the page; true mm; two pucks and four fingers; full screen above the taskbar.

**Never proven:** a real display, projector, lamp or touch table; two monitors; a scaled monitor. *Send to the room* stays off until the owner is there.

**One native engine at a time** on this PC: three together reset the graphics driver on 12-24.

Build and open: `npm run build:interactive`, or `npm run dev:interactive` while coding. Tests of the window: `npm run test:interactive`.

## 2. The pages

| Page | About | State |
|---|---|---|
| [plan](../artlux-interactive.md) | the whole, the steps, the risks, the decisions | up to date |
| **[build.md](build.md)** | **how the app is built: packages, formats, exact rules of the logic, team, waves** | in use, updated with the code |
| [timeline.md](timeline.md) | blocks, exits, the node *Timeline* (§10) | up to date |
| **[parts.md](parts.md)** | **blocks, puck UI and logic, made apart and shared. The newest page: it wins over the others.** | method decided by the owner, details proposed |
| **[channels.md](channels.md)** | shared values, as vvvv's public channels; they replace the variables | asked for by the owner, details proposed |
| [states.md](states.md) | the older model (one story, rules, variables). [build.md §4](build.md) now has the last word on state | replaced |
| [states-build.md](states-build.md) | how to build it, its tests | trial passed; 5 proposals open in §11 |
| [puck-ui.md](puck-ui.md) | panels around the pucks | up to date |
| **[scene-host.md](scene-host.md)** | **the 3D scene of the table: how a block adds its things to the common background** | written 2026-12-24, being tried |
| [scene-contract.md](scene-contract.md) | the older idea, a scene as a web page. Its order of touches and its puck states still hold | partly replaced |
| [project-and-venue.md](project-and-venue.md) | files and folders | up to date |
| [venue-mode.md](venue-mode.md) | the locked app on the PC of a venue: starts, watches and repairs itself; one file for a piece | plan of 2026-12-26, the schedule is the only truth; open points in §11 |
| [detail.md](detail.md) | copies drawn in one call (first), then automatic detail of models: lighter versions made by the app, chosen by their size on the screen | plan of 2026-12-26, yes of the owner; after the lag repairs and "Make it fit" |
| [sound-effects.md](sound-effects.md) | the sounds that are computed: how they are made, sources, what was measured | built 2026-12-28 |
| [sound-library.md](sound-library.md) | better sounds, a wire for sound, about 25 more nodes, speakers around a table, in nine steps | plan of 2026-12-28, **postponed**: nothing without a new yes; four decisions in §14; §15: Pure Data (libpd) with our JUCE engine, a small trial works, not in the app and not heard yet |
| [tools-and-templates.md](tools-and-templates.md) | node system, templates, skills | up to date |
| [nodes.md](nodes.md) · [node-standard.md](node-standard.md) | the list (28 in version 1) and the rules for nodes | up to date |
| [node-design.md](node-design.md) · [sheet](node-design.html) | how nodes look | proposed; *Timeline* not drawn |
| [mcp.md](mcp.md), [llmonlan.md](llmonlan.md) | an assistant designs in the app; what to change in LlmOnLan | to read by the owner |
| [ui.md](ui.md) · [mockup](ui.html) | the app's screens | complete, but its five places are not accepted (§4) |
| [room.md](room.md) · [drawing](room.html) | strips, screens, sound, video mapping | written, waiting for the owner |
| [schematics.html](schematics.html) | the drawings | up to date |

## 3. Decided by the owner

- A new app, not a plugin of Show. Its own timeline. Its own node system, with no other software in the chain; authors and students can make nodes.
- Two pucks at most. Each one carries its own controls around it.
- **Several state machines run at once:** one per puck, others that depend on the current block. **Several timelines too.**
- A tap around puck 1 never reaches the machines of puck 2. A condition already true on arrival does not count, unless ticked. Above four machines in a block: a warning only.
- An MCP server. A node *Timeline*.
- **Video mapping and warp are in Interactive too, as in Show** (it no longer sends you back to Show for that). **One projector can light several objects**, each with its own content and warp.
- The order: paper test, table limits, core and two clocks; then the three node steps; then the app (plan, §8).
- Everything stays local. Nothing is committed or pushed without a yes.

## 4. Not finished

**2026-12-28.** The quotes below are from 12-24 and stay as the direction. Since then the app was built around one node canvas. The drawings of an interface for beginners and for advanced users ([ui-two-ways.md](ui-two-ways.md)) still wait for the owner.

> **New direction (owner, 2026-12-24):** *"we will have to rethink all the ui ux of the app, it should follow the way we design, and we should add a collaborative system or a way to share blocks in a project"*.
> Then, asked how they design: *"first we design the blocks then we design the ui of each puck then we design the logic everything is independant and can be done on multiple projects"*.
> And, after seeing the complete mockup: *"we need a more visual approach, the ui is very complex"*. Measured: 400 to 520 words and 53 to 83 controls on each of its screens. **Limit for the new ones: 80 words and 15 controls at rest**; pictures first, details one step deeper *(the figures are ours)*.
> Then: *"a block is a patch, i can enter it and change the code visually"*, and *"inside each block i can have a node timeline to sequence data or content"*, and *"the pucks will not drive timelines they are trigering events and states"* ([parts.md §2](parts.md)). `ui.html` still offers *follows a value*: wrong since then.
> So the five places of `ui.md` are **not accepted**, and a piece is made of three independent parts: **[parts.md](parts.md)**. Next: two or three interfaces drawn from it, to compare. The mockup being finished is something to criticise; its working pieces can be reused. The other pages still describe the older division (parts.md §6).

| | What is left |
|---|---|
| **1. New interface** | **Latest: nodes.** *"i prefer the nodes, the visual approach is not good"*, *"a block is a node"*. Drawn in [ui-nodes.html](ui-nodes.html), left to right (top to bottom was tried and refused), with split view, inspector and the pages *Logic*, *Channels* and *Room*. All logic is in *Automata* nodes, drawn on the canvas. A second version, not in the repository, runs the first piece's 3D map as a block. Both are to be judged by the owner; the canvas of pictures ([ui-directions.md](ui-directions.md)) is not accepted, and the question *free or in rows* falls. Before that: **The owner chose the direction:** *"i love working on a single canvas and be able to author my blocks then author my logic the path to the content is always outside the blocks"* ([parts.md §2](parts.md)). Then: *"i need a way to visually inspect the tree and hoover to see the flow in rt of the values"* (same section). An agent now draws this canvas (`ui-directions.html` and `.md`), with two ways to arrange it. Then: check, open for the owner, and **ask with a modal**. Workshops alone, and a fixed storyboard, are dropped. |
| **2. Old mockup** | `ui.html` is **complete** and was opened for the owner: room, mapping, several timelines, making of *States*. It keeps the five places that are not accepted. Its working pieces are to be reused. |
| **3. Older pages** | Bring them in line with [parts.md §6](parts.md), after the choice of an interface. Several objects on one projector: to prove in A1. |
| **4. MCP** | Built and in use ([mcp.md](mcp.md)); the chat uses the same tools. |
| **5. Paper test** | The kit is ready to print (`scenarios/paper-test/`). **The test with five visitors is for the owner to run.** |
| **6. Sound library** | Postponed by the owner on 2026-12-28. To begin: [sound-library.md](sound-library.md), §15 (Pure Data and JUCE), §14, then step 1. Useful before that: recordings of real sounds, and how many speakers the room has. |

## 5. Questions for the owner

1. **Parts:** answered by the owner ([parts.md §8](parts.md)). To come: judge the node canvas, [ui-nodes.html](ui-nodes.html).
2. **Node look:** a value is always written, its trace only when you point at it. No icons made by authors.
3. **MCP:** *Propose* as the setting at the start; never real lamps through Claude in the first version.
4. **State engine:** our own small one, rather than the library XState.
5. **Licence** of our nodes and templates: MIT, so that students can reuse them.
6. The **exact size** of the table, to measure.
7. **Room:** the thirteen proposals of [room.md §11](room.md). The main ones: black at rest; *Blackout* leaves the table on; a missing screen warns but does not stop the opening.

Without an answer we follow the proposals. None of them is confirmed.

## 6. What was really tried

| Trial | Result | What it does not prove |
|---|---|---|
| **State engine** (throwaway) | 44 of 44 cases, 1.3 million random events without a failure (390,000 replayed separately) | real pucks, windows, delays; that an artist understands it |
| **Nested states** (same engine) | 10 of 10 cases, 800,000 random events without a failure | how they are drawn and understood |
| **Parts** (same engine) | a piece cut in three parts, with a second puck UI: 30,000 events, no difference | real blocks and panels |
| **MCP** (command-line imitation) | one request made correctly in 60 calls; one silent fault found and explained | the picture, patches, the server |
| **One code node** | 1,000 frames in an imitation of the host | the real host |
| **The real logic** (`ix-logic`) | the same as a second, separate program on 200,000 random projects | an author who understands it |
| **A whole visit, for real** (player, nodes, engine) | strips: every byte right at 60 packets per second; films: no black image in 2,400 | a display, a projector, lamps |
| **The canvas** | 54 steps by hand of a robot, 300 nodes at 60 images per second | a student |

The rest is on paper. **Nothing has been tried on the table, and no student has tried anything.**

## 7. For Claude

- **Folder** `E:\zaki\artlux-interactive`, on a short branch from `dev`. `feat/interactive` was joined into `dev` on 2027-01-01 and is frozen.
- **Git-ignored**, on this PC only: `scenarios/` = the real subjects, `_drawings/` (scripts of the schematics), `paper-test/`, and `_trials/` (state engine, MCP imitation, interface notes and review, capture scripts), copied there from the temporary folder. Copy `scenarios/` out before ever removing this worktree.
- **Schematics:** in `scenarios/_drawings`, `python gen.py ../../schematics.html neutral`. Messages "LEFT surface" and "unused" are harmless.
- **State trial:** in `scenarios/_trials/state-core`, `node cases.mjs`, `node fuzz.mjs`.
- **MCP trial:** in `scenarios/_trials/mcp-trial`, `node tool.mjs describe_piece`. It still has the wrong word `count` instead of `pucks`, kept as it was.
- **Check the pages:** `NODE_PATH="E:/zaki/artlux-dev/node_modules" node scripts/verify-docs.cjs`
- **Mockup:** never edit `ui.html` by hand. Sources, build and tests: `scenarios/_trials/ui-progress.md`.
- **Rules:** commit and push only on the owner's yes. No real subject in committed pages. Words: *block* = a moment of the story, *3D scene* = the three.js picture. Say what is tried and what is not.
