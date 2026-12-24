# The block timeline: films and live content in one story

> **Status:** PROPOSAL, 2026-12-24, part of [ArtLux Interactive](../artlux-interactive.md). Nothing is built.
> It replaces the earlier idea of adding clocks and pauses to ArtLux's own timeline.
> **Drawings:** [schematics.html](schematics.html#blocks), "The story is made of blocks" and the three after it.

## 1. The problem

| | Film, sound, light take | Live content (web scene, shader, camera) |
|---|---|---|
| Length | known: 20 s | unknown: until the visitor has finished |
| Time | any moment can be asked for again | only *now* exists |
| Scrub back | shows the same picture | cannot go back |
| Start | from a file, can be prepared | must load, then run |

A timeline is made for the left column. The visitor lives in the right one.

## 2. Why ArtLux's timeline does not fit

Read in the code (`services/timeline.ts` and the native engine), not tested on screen.

- **One playhead times everything.** Each picture is computed from one number: the time.
- So when it stops, a shader on a track stops too, exactly when the visitor arrives.
- It can hold only at its very end, and only one timeline runs at a time.
- A live source is opened when its clip starts and closed when it ends. A web scene would load in view, then forget everything.

This is right for a show, where everything is known in advance. So **Show keeps it unchanged**, and Interactive gets another model.

## 3. The model

**Where are we?** ArtLux answers with one number. Interactive answers with three things: *which block, how far into it, and what the visitor has done* (the variables).

### 3.1 Two kinds of block

| | **Film block** | **Live block** |
|---|---|---|
| Length | known | none |
| Inside | tracks: films, texts (one per language), lights, sound, curves | a base (loop, picture or nothing), a light look, panels |
| Ruler | its own, from 0 | none; it shows how long it has been waiting |
| Scrub | yes, to the frame | no |
| Ends | at its end, or earlier by an exit | only by an exit |

A film block is what ArtLux already does well, so it **reuses ArtLux's tracks and frame-exact playback**.

### 3.2 Layers that run across blocks

A **live layer** starts at one block and ends at another. It has **its own clock** and is never restarted in between.

- Web scene, shader, camera, NDI, Spout; also **music**, so the sound is not cut when the story moves.
- It goes under or over the films. A web scene with a transparent background can draw on top of a film.
- A block can change it ("in *Film*, the table dims") without restarting it.

**A small player** is a film on its own clock inside a live layer. A puck can hold one, and turning the puck can scrub it. Each one costs one more film being decoded, so their number is limited.

### 3.3 Exits

A block is left through an **exit**. An exit says when, where to, and how.

| | Choices |
|---|---|
| **When** | end of the film · a tap, puck or zone · a variable · a web scene says it has finished · N seconds without touch · the operator |
| **If** (optional) | a condition on the variables |
| **Where** | a block · back to the previous one. It can **carry a row** of the content table: "*Film*, with puck 2". |
| **How** | cut · fade over N s · **wait for the end of the loop**, so the film does not jump |

- If two exits are ready at once, **the first in the list wins**. One exit at a time.
- A film block has a default exit, "end of the film → next block". A plain sequence needs no work.
- A film block chooses whether a visitor may leave it early. By default, **no**.
- **Every live block must have a time limit**, except the one marked **home** (the attract loop). The check refuses a story that can be stuck.
- After a tap, the default is to **fade at once** (owner, 2026-12-24).

The blocks and their exits **are** the story, so Interactive has no separate state machine. ArtLux Show needs one because its timelines cannot branch.

### 3.4 Ready before it is seen

| Stage | What happens |
|---|---|
| **Off** | nothing loaded |
| **Preparing** | loads out of sight |
| **Ready** | first picture drawn, waiting |
| **On screen** | running, takes touches and values |
| **Parked** | off screen but remembers; costs memory, almost no GPU |

- The app knows every block that can come next, because it can read the exits. It **prepares the first picture of each one** by itself.
- With many choices (ten places on a map) it prepares as many as fit, and says which ones will not be ready.
- Each live layer has a **stand-in**, an image or a film shown if it is late or crashes. **Never black.**
- Cameras open only when needed. Their stand-in covers the first moments.

### 3.5 Who controls a value

Hand, then the film block's curve, then the fade between blocks, then the saved value. The dials on the table show the current value, whoever sets it.

## 4. Example: the story table

```
 BLOCKS     Home ──puck──▶ Explore ──Film──▶ Film {A | B} ──end──▶ back to Explore
            live, loop      live     │        35 s or 40 s
              ▲              │       └─Question, 3 steps─▶ Question ──answer──▶ Finale ──end──▶ Home
              └─ 60 s, idle ─┘                             live                 film, 40 s

 LAYERS     Scene      ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓   never restarted
            Music      ═══════════════════════════════════════════════════
```

- The **scene** is the table's three.js scene. It runs under every block.
- *Explore* lasts as long as the visitor wants.
- *Film* is a normal film with lights cut to the frame.
- The scene keeps running while the film plays on another screen. It is told which block is on, and can react.
- Two films, or twenty, need only **one film block**: the exit carries the row of the puck, and the block takes its film, lights and texts from it (`{film}`), as panels do.
- Going from one film straight to the next is then **the same block twice**, so a fade needs two copies of it for a moment.

## 5. Two clocks

This is the hard part, and the reason for the trial A1.

| Clock | Behaviour | Drives |
|---|---|---|
| **Block clock** | starts at 0 with each film block; can pause and scrub | films, curves, light takes, sound of the film |
| **Live clock** | starts with the app and never stops or jumps | live layers, music, time limits, fades between blocks |

- Both are measured from **one real clock**, so they cannot drift apart.
- ArtLux's engine already runs two clocks, one for the scene and one for the whole show. But the second one is a timeline too, with a length and a loop.
- During a fade between two film blocks, **both films play**, so two block clocks exist for a moment. ArtLux never does this today.
- Live content reaches the screen slightly later than a film, by an amount still to measure. Fine for overlays; wrong for drawing on the exact edges of a moving film.

## 6. Editing and testing

- **Story view:** blocks from left to right with exits as arrows, and layers underneath as bars. A film block is as wide as it is long; a live block is hatched.
- **Double-click a film block** to open its tracks, like the ArtLux timeline.
- **Play from here:** choose a block and the variables you want ("2 steps done"), and test the ending without playing everything.
- **Skip:** leave a live block by hand in rehearsal.
- **Record a visit:** touches and variables become a file that can be replayed without a table. It also serves as the automatic test.
- **Checks before opening:** a block with no way out, a block nothing leads to, a missing film, too many films to prepare.

## 7. What it does not do

- **No timecode for the whole piece**, since its length depends on the visitor. Each film block has its own.
- **No rendering of the whole piece to a video.** A film block alone can be rendered; a recorded visit might be later.
- **No two film blocks for two pucks at once.** There is one story for the room. A puck gets its own panel, variables and small player.

## 8. The trial, A1

A rough program, thrown away afterwards, with **no pucks**: a shader plays the live part and a key plays the visitor.
A simple three.js scene runs on a second display, as the table will. The films play on the other one.

**Film A (10 s) → live, until a key → Film B (10 s)**, with a shader running over all three, lights following the films, on one projector.

| It must show | How we know |
|---|---|
| The shader never stops, jumps or restarts | it draws its own clock on the picture |
| The films stay exact | a frame number in the film, compared with the block clock |
| No black at the changes | 100 changes, every frame checked |
| A fade with two films keeps 60 fps | frame times measured, in Full HD and 4K |
| The core runs outside Show's interface | the trial does not load Show's `App` |
| Three.js and the engine share the graphics card well | frame times of both, with a 4K film on the projector and a real 3D scene on the other display |

If the last point fails, the first job becomes separating the core, and the size of the whole plan changes. That is why it comes first.

## 9. Answers to the earlier questions

1. The film under a live block **loops** by default.
2. A tap **fades at once** by default (decided). Waiting for the end of the loop is a choice per exit.
3. A puck **can scrub a film**, through a small player. Not in the first version.
4. A live layer can be **over or under** the films, chosen per layer.
