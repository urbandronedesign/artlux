# Where we are

> **2026-12-24.** The page to read first when the work starts again, for the owner and for Claude. Update it at the end of each session.
> The app is **planned, not built**. No app code exists. The plan is [ArtLux Interactive](../artlux-interactive.md).

## 1. In one minute

- A **new app**, third of the suite, for a touch table, two pucks and the room around it. It plays everything itself, with a venue made in Show.
- **Blocks** say what happens. **Variables, rules and *States*** remember. **Nodes** make things move. **Panels** surround the pucks.
- The table shows one live three.js scene. Films play on another screen.
- The app is made for **any subject**. Real subjects stay in `scenarios/`, which git ignores: **they exist only on this PC.**

## 2. The pages

| Page | About | State |
|---|---|---|
| [plan](../artlux-interactive.md) | the whole, the steps, the risks, the decisions | up to date |
| [timeline.md](timeline.md) | blocks, exits, the node *Timeline* (§10) | up to date |
| **[parts.md](parts.md)** | **blocks, puck UI and logic, made apart and shared. The newest page: it wins over the others.** | method decided by the owner, details proposed |
| **[channels.md](channels.md)** | shared values, as vvvv's public channels; they replace the variables | asked for by the owner, details proposed |
| [states.md](states.md) | what the state system does. **It has the last word on state.** | agreed by the owner |
| [states-build.md](states-build.md) | how to build it, its tests | trial passed; 5 proposals open in §11 |
| [puck-ui.md](puck-ui.md) | panels around the pucks | up to date |
| [scene-contract.md](scene-contract.md) | between the app and a three.js scene | up to date |
| [project-and-venue.md](project-and-venue.md) | files and folders | up to date |
| [tools-and-templates.md](tools-and-templates.md) | node system, templates, skills | up to date |
| [nodes.md](nodes.md) · [node-standard.md](node-standard.md) | the list (28 in version 1) and the rules for nodes | up to date |
| [node-design.md](node-design.md) · [sheet](node-design.html) | how nodes look | proposed; *Timeline* not drawn |
| [mcp.md](mcp.md) | Claude designs in the app | written today, to read by the owner |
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
| **4. MCP** | The design is written. The patch file format in its §7 has not been tried. |
| **5. Paper test** | The kit is ready to print (`scenarios/paper-test/`). **The test with five visitors is for the owner to run.** |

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

Everything else is on paper. **Nothing has been tried on the table, and no student has tried anything.**

## 7. For Claude

- **Folder** `E:\zaki\artlux-interactive`, branch `feat/interactive`. All pages except the first ones are **not committed**: `git status`.
- **Git-ignored**, on this PC only: `scenarios/` = the real subjects, `_drawings/` (scripts of the schematics), `paper-test/`, and `_trials/` (state engine, MCP imitation, interface notes and review, capture scripts), copied there from the temporary folder. Copy `scenarios/` out before ever removing this worktree.
- **Schematics:** in `scenarios/_drawings`, `python gen.py ../../schematics.html neutral`. Messages "LEFT surface" and "unused" are harmless.
- **State trial:** in `scenarios/_trials/state-core`, `node cases.mjs`, `node fuzz.mjs`.
- **MCP trial:** in `scenarios/_trials/mcp-trial`, `node tool.mjs describe_piece`. It still has the wrong word `count` instead of `pucks`, kept as it was.
- **Check the pages:** `NODE_PATH="E:/zaki/artlux-dev/node_modules" node scripts/verify-docs.cjs`
- **Mockup:** never edit `ui.html` by hand. Sources, build and tests: `scenarios/_trials/ui-progress.md`.
- **Agents:** three directions `adbe04b0e1965513a` (running). Old mockup `a40b38b48bb551c2c` and room `a6127aedbda454a3d` (finished).
- **Rules:** plan and mockups only, no app code. No real subject in committed pages. Words: *block* = a moment of the story, *3D scene* = the three.js picture. Say what is tried and what is not.
