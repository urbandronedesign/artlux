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
| **When** | **asked for** by a rule (a tap, a puck, a zone) · end of the film · a condition becomes true, at once or after N seconds · N seconds in the block · a web scene says it has finished · the operator |
| **If** (optional) | a condition on the variables |
| **Where** | a block · back to the last live block other than *home*. It can **carry a row** of the content table: "*Film*, with puck 2". |
| **How** | cut · fade over N s · **wait for the end of the loop**, so the film does not jump (30 s at most; the first request is kept) |

- If two exits are ready at once, **the first in the list wins**. One exit at a time.
- A film block has a default exit, "end of the film → next block". A plain sequence needs no work.
- A film block chooses whether a visitor may leave it early. By default, **no**.
- **Every live block must have a way out that needs no hand**, except the one marked **home** (the attract loop). The idle exit of the whole story counts. The check refuses a story that can be stuck.
- After a tap, the default is to **fade at once** (owner, 2026-12-24).

- **Exits from everywhere** are written once for the whole story: nobody has touched the table for N seconds → *home*; the operator → any block.
- The idle timer restarts with each block and stops during film blocks: watching a film is not leaving.

The blocks and their exits **are** a state machine, the only one for the whole room. ArtLux Show has a separate one because its timelines cannot branch.
One puck or one object can have its own small machine, in the node *States*. The rules between them are in **[states.md](states.md)**.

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

**Known since 2026-12-24:** the core loads Show's timeline, state machine and cues through `surfaceMedia.ts`. So A1 begins by cutting this link, with ArtLux Show unchanged.

If the core cannot run outside Show's interface, the first job becomes separating the core, and the size of the whole plan changes. That is why it comes first.

## 9. Answers to the earlier questions

1. The film under a live block **loops** by default.
2. A tap **fades at once** by default (decided). Waiting for the end of the loop is a choice per exit.
3. A puck **can scrub a film**, through a small player. Not in the first version.
4. A live layer can be **over or under** the films, chosen per layer.

## 10. The node *Timeline*: a movement drawn in time, inside a patch

Asked for by the owner, 2026-12-24. **Tracks of films, images, live pictures, values, colours and events are built** (2026-12-25): the exact rules are in *As it is built*, below. The rest of this chapter is the plan, and where the two differ, the built rules are true. ***States* says where we are; *Timeline* says how it moves.**

```
 States ┄ Open: entered ┄▶ play ┌ Timeline "Opening", 4 s ┐
   ▲                            │ size    ◆──────╱◆───────◆│──▶ Copies on points: sizes
   │                            │ colour  ■▒▒▒▒▒▒▒▒▒▒▒▒▒▒■ │──▶ Room light: colour
   │                            │ events     ◆        ◆    │┄▶ Sound: play
   └┄┄┄┄┄┄┄┄┄┄ finished ┄┄┄┄┄┄┄┄└──────────────────────────┘
```

| | |
|---|---|
| **Data tracks** | **values** (a curve), **colours**, **events** (marks). Each track is one output. |
| **Content tracks** (owner, 2026-12-24) | **clips**, one after the other or with a crossfade: films, pictures, texts from the content table, sounds, 3D objects. Each track gives one output: a picture, a text, a thing or a sound. |
| | As many tracks as you want, all on the same ruler. |
| **What moves its head** | **Only time.** An event or a state starts it: once, in a loop, or there and back. **A puck never moves the head** (owner, 2026-12-24: *"the pucks will not drive timelines, they are triggering events and states"*). In the editor, the author moves it with the mouse. |
| **Inputs** | play, stop, back to the start; speed |
| **Outputs** | one per track; position 0–1; seconds; *finished* |
| **Settings** | belongs to the table or to each puck; runs always or during chosen blocks; asked to play again while it plays: start again *(default)* or ignore; at the end: hold *(default)* or return softly |

**Double-click opens it** in the drawer at the bottom: ruler, tracks, keys and curves, with the gestures of ArtLux Show. The closed node shows a small drawing of its tracks and its head.

### Which one to use

| You want | Use |
|---|---|
| One film, alone | the node ***Film*** |
| A film with its texts and lights, or several films, pictures or sounds in an order | ***Timeline*** with content tracks, inside the block |
| One simple movement, 0 to 1 | ***Animate*** |
| Several things that move together, or a curve drawn by hand | ***Timeline*** |
| An order that depends on the visitor | ***States***, which can start a *Timeline* in each state |

### Rules

- **The app keeps only when it started, or where it stopped.** The rest is calculated from the table's clock. So after a crash of the 3D scene it is at the right place, and a slow picture never makes it late.
- **A mark is an event, fired once**, in order, even if several fall between two pictures. After a restart, marks already passed do not fire again. When the author moves the head in the editor, no mark fires.
- **It never changes a variable and never moves the story.** A mark goes to a *States*, a *Sound*, or *Send an event*.
- **A clip names an input of the block, not a file.** The files are [outside the block](parts.md) (owner, 2026-12-24).
- **Films and sounds are allowed in its tracks** (owner, 2026-12-24: *"inside each block I can have a node timeline to sequence data or content"*). An earlier draft refused them. The rules proposed for them:
  - **The engine plays the film and the sound**; the timeline says which one, from when, and where. So they stay exact, and go on if the 3D scene stops.
  - Films and sounds are in time, as in ArtLux Show. When the author moves the head in the editor, a film shows still pictures and sounds are silent.
  - **The next clip is prepared** before its turn. Several timelines with films can play together, but the computer has a limit: *Check* counts the films at the busiest moment. *(limit to measure in A1)*
  - **A content track goes to an output of the block**, which the canvas [routes to a screen](parts.md). **An output of the room takes one content track.** To use two, crossfade them in one timeline.
- When its machine or its block stops, its outputs hold until the end of the fade, then sleep, like those of [*States*](states.md).

### As it is built (2026-12-25)

One node, *Timeline*. **Without tracks** it plays *Film 1*, then *Film 2*, as before. **With tracks** (the setting *Tracks*, written by the editor) its inputs are the contents of its clips, and each value, colour or event track is an output with the name of the track.

| | |
|---|---|
| **Pictures** | A clip shows one input: a film, an image, or any other picture, also a live one. The track on top of the list is in front. Clips of one track touch, they never overlap: a crossfade is two tracks and a *Fade in*. |
| **What comes out** | One *Picture*: a **stack**, lowest first, each layer with its opacity. In a gap, what lies below is seen. When nothing plays at all, there is no picture. |
| **A film** | begins at *Begins at*. Shorter than its clip, it keeps its last picture. With *Again* it begins again, always at *Begins at*; the editor writes how long the film is, and without that length it plays once. |
| **Ready before its turn** | 2 s before (3 s for NDI), the next film, the next live picture and the next image or scene of each track are in the stack already, unseen; a film on its first picture. Also over the end of a loop. |
| **Live** | *NDIReceiver* and *SpoutReceiver* give the name of a sender, never its picture. While nobody sends, the clip is empty, and what lies below is seen. |
| **Values, colours** | The curves of ArtLux Show, the same numbers (a test compares them). Before the first key its value, after the last key its value. Some curves go a little beyond the last value, on purpose. |
| **Events** | Each mark fires once, in order, at its own moment, and in each round of a loop. A mark at 0 fires at each Start. |
| **The end** | The last picture stays, `playing` is off, *Finished* fires once. What lies after *Length* is not played, and the check says so. |
| **The hand on the head** | It sets the head, playing or standing still. **No mark and no *Finished* fires on the way.** If it then plays to the end, *Finished* fires as always. A new Start plays from the beginning. At the same moment the last word counts. A head put at the end has ended: to play again, it is put at 0. |
| **After a restart** | The head is where it was, and marks already passed do not fire again. |
| **Hidden, locked** | A hidden track is not seen, but its films go on, so it comes back at the right place. *Locked* is only for the hand of the author. |
| **Another name** | An input or a track gets another name: its wires follow, in the same step to undo. A track or an input that goes away takes its wires with it. |
| **Sound** | Films play with their sound while the setting *Sound* is on; *Volume* for all, *Volume* and *Sound* for a clip. How: [node-gaps.md](node-gaps.md), "the sound of films". |

**Not built:** texts, sound files and 3D objects as clips, speed, there and back, hand-drawn curves, a Timeline that belongs to a puck, clips that name content of the content table directly.

### Several timelines at the same time (owner, 2026-12-24)

As with [*States*](states.md), **many timelines play together**, each with its own head, its own length and its own speed.

| Playing now | Example |
|---|---|
| the tracks of the film block | the film, its texts, the lamps of the room |
| one *Timeline* per puck | the ring of puck 1 opens while the one of puck 2 closes |
| the ones of the current block | an object that unfolds |
| the ones that always run | a slow breath on a strip, in a loop |

- **They do not wait for each other** and do not share a head. To start two together, send them the same event.
- **They cannot drift:** all are calculated from the same table clock.
- **Two timelines never fight in silence.** An input takes one wire. To combine two, put *Switch* or *Math* between them. For a lamp or a strip of the room, the usual order decides: a hand, the block's line, what runs behind, its rest ([room.md §4.3](room.md)); the live view names the one that wins.
- **The live view shows them all**, beside the *States*: name, owner, position, time left.
- Playing a curve is cheap. The number has no fixed limit; the cost is in what they move. *(to measure in S3)*

### What we can reuse

Read in the code, not tried. The calculation of curves in ArtLux Show ([automation.ts](../../src/renderer/services/automation.ts)) imports nothing but types, so it can serve as it is, with its 30 named curves, *hold*, *linear* and hand-drawn ones.
The curve editor ([CurveEditor.tsx](../../src/renderer/components/timeline/CurveEditor.tsx)) uses a few services of Show, which must first be separated.

### When

- **S3, first version:** value, colour and event tracks, then content tracks. A value track has its own range and unit (0–1, mm, degrees), so it can aim a head.
- **Not planned:** a head that follows a puck, a value or another film. Things that must stay together are in the same timeline.
