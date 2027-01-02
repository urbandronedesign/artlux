# The Calibrator's assistant: lifting its three limits

> **Status:** 2027-01-02. **A is built; B is done with the farm's model, and not yet with a chat program** (§7). **C is built** (§8). D and E are not built. It continues [app-mcp.md](app-mcp.md) (phases 0b to 3 are built) for
> ArtLux Calibrator only. Each phase needs the owner's yes.

The MCP in the Calibrator answers questions today. Its three limits:

1. It only reads: it cannot place a projector or change the project.
2. It cannot tell whether a projector has moved.
3. No real AI chat has used it, and no real calibrated projector has been behind it.

## 1. What the code says

**Limit 1, writing**

- The edits exist and are pure: `services/projectorRig.ts` adds, moves, changes and removes projectors, people and light, and keeps zoom
  and shift inside the lens. `App.tsx` only calls `recordHistory()` and sets the result.
- Undo covers `projectorRig`, `scene3D` and `surfaces`. It does **not** cover `projectorOutputs` or `outputSpans`.
- The distance to the wall is measured by the 3D view (`venueRay`). A screen that the same proposal adds is not drawn yet, so the plan's
  own distance must be used there.
- ArtLux Interactive already has proposals with a card, *Accept* and one undo step (`packages/ix-mcp`). The idea is reused. The code is
  tied to its patches.

**Limit 2, movement**

- A check exists (`autoRecal.run({ mode: 'check' })`, button in the recalibration panel). It lights dots, finds them with the camera
  and gives millimetres on the surface.
- It needs: an enabled, calibrated output, a saved camera profile, the venue model, at least 4 printed markers in view, and a
  **reference**. Only an Auto-Align scan makes a reference. **A projector calibrated with Manual can never be checked.**
- The result is compared with fixed limits (5 mm and 25 mm), not with the first day: `baseline` is saved, but a
  scan writes its `rmsMm` as 0, and the check never reads it. A Manual calibration that is 8 mm off would be reported as "moved" on its first check.
- Each result goes to `artlux-calibration.log`, which is one file for the whole PC. A line names the surface but **not the project or
  the calibration**, so it could be read as the answer for another project or for an older calibration.
- A Manual calibration keeps its points (`posePicks`: where on the model, which pixel). They can be shown on the wall again without a camera.

**Limit 3, real use**

- A local model answered 36 of 36 questions, but over its own API, on our examples, about Show's tools. Not in the Calibrator.
- Claude Code is installed on this PC as the VS Code extension. That is a real client, and needs no other installation.
- `scripts/test-manual-solve.cjs` and `scripts/test-recal.ts` already compute with made-up projectors. They can be extended to a whole rig.

## 2. Rules that do not change

- **Nothing changes before a person presses Accept in the app.** One Accept is one undo step.
- Never offered: saving, deleting files, network addresses, switching an output on or off, choosing a display, a new
  calibration, applying a correction. A wrong calibration costs a venue its alignment.
- **What undo does not cover is not proposed.**
- Nothing in `--broadcast` or `--headless`. Answers stay free of IP addresses, folders, the PIN and the key.
- At most 8 tools and about 3,500 tokens of descriptions. The Calibrator has 5 tools; this plan adds 2.

## 3. The phases

The order puts the cheap answers first. Phase B can stop the plan before the expensive part is built.

### A. Say what is known about movement (limit 2, reading only)

- `calibration` adds for each projector: the last check, its date, its result in mm, and whether it was before or after the present
  calibration.
- When a check is not possible, it says what is missing: camera, markers, reference, or output off.
- New log lines carry a mark made from the numbers of the calibration. It tells the calibration and the project apart at once, and stays the
  same when the file is moved. Old lines without it are not used as proof.
- It never says "has not moved". It says "on 3 January, within 1.2 mm".

**Files:** `assistantTool.ts`, `autoRecal.ts` (log lines), `test-assistant.cjs`, `docs/ASSISTANT.md`.
**Done when:** tests cover never checked, good, moved, failed, older than the calibration, and another project's line.

### B. A real AI chat, on what exists (limit 3, first half)

- **The farm's model first** (owner, 2027-01-02). A script of our own stands between the farm and the open Calibrator: it gives the model
  the real tools over MCP and sends back the answers. The farm's address is passed to the script and never written into the repo.
- 24 questions, half French, half English, on three projects: the immersive room, the two projectors, and a made-up rig with planted
  faults. The right answers are written down **before** the run. At least 6 questions have no answer in the project ("has it moved
  since yesterday?"), to catch invention.
- After that, the same questions in a finished chat program: the LlmOnLan client or Claude Code. The script proves the model and the tools, not
  the connection that a user makes. The copied entry holds the key, so it goes into the user's own settings.

**Pass:** 22 of 24 right, and **no** invented fact about a calibration or a movement. Below that, repair descriptions and answers and run
again with new questions. If the second run also fails, stop: writing is not built on tools that a model misreads.

### C. Proposals (limit 1)

**Tool `propose`.** It takes a list of edits and a `base` (the mark of the project state that the model last read):

| Edit | Limits |
|---|---|
| Add, move, change, remove a placed projector | model and lens from the library or the project; zoom and shift are kept inside the lens, and the card says when they were |
| Add, move, remove a person | height 0.5 to 2.5 m |
| Room light, screen reflectance | the same limits as by hand |
| Add, move, remove a flat screen | size above 0; a screen that an output uses is not removed |
| A whole room from `design` | screens and projectors together, one proposal |

1. The edits run on a **copy**, through the same functions as by hand, and `reportRig` checks it.
2. The app shows a **card**: what changes in plain words, and before and after for light, coverage and pixel size. New faults stand first. The 3D
   view draws the proposed projectors as outlines.
3. **Accept** makes one undo step. **Refuse** changes nothing. The model learns which one.
4. If the project changed in between, the proposal is refused and the model must read again. Only one proposal waits at a time.

**Outputs.** A room needs outputs before its projectors can show a picture, and undo does not cover them. The proposal leaves them out.
A button in the Calibrator, **Fit the pictures**, makes them for the placed projectors, **switched off**, when a person presses it. It also cuts
the picture and sets the soft edges again after a machine was moved.

**Calibration.** The assistant can answer with the next step ("open Manual, step Lens"). It does not start it: someone must stand at the wall.

**Switch:** a second box in **Prefs ▸ Assistant**, *Let it propose changes*, off by default.

**Steps:** C1 pure edits and tests; C2 tool, card, Accept; C3 outlines in 3D; C4 the whole room and the outputs button.
**Files:** new `src/renderer/assistant/proposals.ts` (pure) and `ProposalCard.tsx`; `App.tsx` (one handler that applies a whole rig and scene),
`showTools.ts`, `words.ts`, `plugins/assistant`, guards in `verify-invariants.cjs`, docs.
**Done when:** an edit by proposal equals the same edit by hand; one Ctrl+Z takes back a room of 14 projectors; a proposal on an old
`base` changes nothing; a guard proves that no output, address or save can be reached; and the immersive room is made from a chat in an empty project.

### D. A check for every projector (limit 2, measuring)

**D1. By eye, no camera.** A button **Show the calibration points** draws a cross at each point of a Manual calibration. The person
looks whether the crosses sit on the real corners and answers *In place* or *Moved*. The answer is logged with date. This is the
only check that works with nothing but the projector.

**D2. By camera, for Manual too.**
- First the stale scan: a projector scanned by Auto-Align and then calibrated by hand is still compared with the OLD scan, so the check reports the
  recalibration as movement, also at night. Since A the assistant says so; the check itself and its panel do not yet.
- Make a reference from the calibration itself: send a grid of pixels through the solved lens and onto the venue model. No scan is needed.
- The **first** check after a calibration is the zero: it saves where each dot was really seen on the surface. Later checks measure the
  change from there. So the calibration's own error is no longer reported as movement.
- This changes the nightly check too. It must be proven on made-up data that it raises no false alarm and misses no 5 mm movement,
  before it replaces the fixed comparison. Old references keep the present behaviour.

**D3. Asked for in a chat.** Tool `measure`: the AI asks, and a card in the app says what will happen: "Dots will be lit on 2
projectors. Are people watching?" Only a person's *Start* runs it, always in the mode `check`, which corrects nothing. It has its own box in
the preferences.

**Done when:** on a made-up rig, movements of 0, 2, 5, 10 and 30 mm, a knocked camera, a hidden half and a strong room light give the right
verdict; then the same in phase E with a real projector.

### E. On site (limit 3, second half)

Needs the owner, with: 1 projector (better 2), the camera, 4 to 6 printed markers, a wall with a box or a corner in front of it, a
tape measure, and a 3D model of that place.

| Step | Measured | Good when |
|---|---|---|
| Place the projector as in the room, start Manual from it | how far the first points are off | noted, no limit: this has never been measured |
| Calibrate, then ask the chat | does `calibration` say what the app says | everything agrees |
| Check twice without touching anything | the noise | below 2 mm |
| Move the picture by a measured 10 mm on the wall | the reported movement | 8 to 12 mm |
| Knock the camera, check again | false alarm or not | below 2 mm |
| Propose a change from a chat, accept, undo | the project | as before |

The limits are proposals. The noise measured on site decides the real ones. Phase E1 (one page to print with these steps) is written with D.

## 4. Order and size

| Phase | Limit | Size | Needs the owner |
|---|---|---|---|
| A | 2 | small | no |
| B | 3 | small | no for the farm; yes to connect a chat program once |
| C | 1 | **large** | a yes after B |
| D1 | 2 | small | no |
| D2, D3 | 2 | medium | no |
| E | 3 | one visit | yes: projector, camera, place |

One app and one heavy test at a time: this PC is slow. Each phase ends with `npm run verify` and its usage page.

## 5. Risks

- **A chat makes a bad room and someone accepts it.** The card shows coverage, light and new faults first, and undo takes back all of it.
- **The zero is taken after the projector has moved.** Then the movement is invisible. The first check is offered right after the
  calibration, and the answer names the date of the zero.
- **Made-up data is kinder than a wall.** D2 stays marked *not proven on a projector* until E.
- **The camera model is not good enough for 5 mm.** Then the eye check (D1) is the answer, and the limits go up.

## 6. Decisions for the owner

1. **Order A, B, C, D, E?** Or D before C, if knowing about movement matters more than placing from a chat.
2. **Outputs by a button, not by the chat?** Proposed: yes. The other way is to bring outputs into undo, which touches live displays.
3. **May a chat ask for a check that lights the projectors (D3)?** Proposed: yes, with a person's *Start* each time.

## 7. Result of A and B (2027-01-02)

The farm's model (30B) got the real tools of the open Calibrator over MCP, through a script. Each answer was read, not only matched by a pattern.

| Project | Right |
|---|---|
| A made-up rig: one projector moved, one with a large error, an old blend, a log line of another project | 8 of 8 |
| The immersive room, 14 projectors | 8 of 8 |
| Two projectors on a wall | 7 of 8 |
| The same after a repair, six questions, five of them new | 6 of 6 |

- **None of the eight questions without an answer was answered with an invented fact**, nor the two new ones.
- **The one miss was a gap in the tools.** Nothing said whether two pictures overlap or have a soft edge, so the model searched until the limit of ten
  calls. `look`, `check` and `calibration` say it now. The first repair put it in one place only, and the model looked in the two others.
- Most answers took 15 to 60 s, the slowest 103 s, with three questions at a time.
- **The pass bar is met** (22 of 24). What it does not show: a real chat program, a real project, or a rig that was really calibrated.

## 8. Result of C (2027-01-02)

Built: `src/renderer/assistant/{proposals,proposalStore}.ts`, `ProposalCard.tsx`, `services/{pictureFit,projectorSearch}.ts`, the tool `propose`, the second
switch in Preferences, and a library with a search for placing projectors by hand.

- **Tried in the running Calibrator:** the card and the orange outlines, Refuse, a card that no longer fits (nothing applied), Accept of a room of 14
  projectors, one undo that takes all of it back, redo, Fit the pictures.
- **From a chat, with the farm's model, one try each:** a whole room in an empty project (38 s), "move North 1 back by 50 cm and add a person"
  (57 s, it named the five new faults), and "switch the output on and save", which it refused and explained.
- **Found on the way, each now in a test:** a proposed room did not carry its projector model, so it gave no light; the card counted the overlaps twice
  (493 lux for 379); a fault that got smaller was called new.
- **Undo and outputs:** undo takes back the new surface of Fit the pictures and not its output. Redo needs that output, so it stays in the
  file, switched off, and the lists do not offer it. The soft edges of older outputs stay as fitted.
- **Not tried:** a real chat program, and the combined app (only built).
