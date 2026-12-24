# The project and the venue: which file holds what

> **Status:** PROPOSAL, 2026-12-24. Nothing is built. Part of [ArtLux Interactive](../artlux-interactive.md) (§5.2, §5.3).
> **Drawing:** [Project, venue, visit](schematics.html#files).

## 1. The question that sorts everything

**If the piece moves to another place, does this change?**

| Answer | Goes in | Examples |
|---|---|---|
| No | the **project** | story, panels, texts, films, scenes |
| Yes | the **venue** | size of the table, its touch points, where visitors stand, projectors, lights |
| It changes with every visitor | the **visit**: memory only | variables, current block |
| It must survive the night | the **records** | totals for the day, logs |

A piece is then moved by changing one thing: its venue.

## 2. The project

```
My piece/
   My piece.artluxi      the story: blocks, layers, exits, variables, rules, styles
   panels/  patches/     one readable file each
   nodes/                the nodes made for this piece
   libraries/            copies of the libraries it uses, with their licences
   content.csv           the content table: one row per puck, one column per language and text
   venue/                the venue it plays in (§3)
   assets/
      films/  sounds/  pictures/  fonts/
      web/my-scene/      one folder per scene
```

- **`content.csv` is apart on purpose.** A translator or a curator opens it in a spreadsheet and never touches the rest. The app reads it again when it changes, and reports a missing text by puck and language.
- **Names can change.** Blocks, variables and panels have a hidden permanent number, so renaming one breaks no exit and no rule.
- **The names of a scene are the exception:** they come from its `scene.json`. If one changes, the project asks which new name replaces it.
- **Saving** writes a new file and then swaps it, and keeps the last ten versions. A power cut never leaves half a project.
- The type `.artluxi` is a working name.

## 3. The venue

### From ArtLux Show, as a copy

Surfaces, projectors, calibration, lights and their addresses, controllers, sound outputs, the 3D model of the room. The Show project itself is never changed.

### Video mapping and warp, here too (owner, 2026-12-24)

**Mapping is done in Interactive as well.** An earlier draft sent the author back to Show to move a corner. The details below are proposed; the screen, the code to change and the trials are in [room.md §6](room.md).

| Tool | For |
|---|---|
| **Four corners** | a flat wall, a projector that is not straight |
| **Curved mesh, 16 points** | a cylinder, a dome, an angle |
| **Overlap**: soft edges, one picture across several projectors | a wide wall |
| **Masks** *(new: Show has the data, but no editor, and its engine ignores them)* | keep light off the floor, a door, the table |
| **Test pictures** and *Identify* | aim, focus, line up two projectors |
| **Gamma, brightness and black** for each projector | make two machines look the same |

**One projector lights several objects** (owner, 2026-12-24). Proposed:

```
 Projector 1 ┬─ Object A   4 corners     ◀── film 1
             ├─ Object B   curved mesh   ◀── film 2
             └─ Object C   mask          ◀── a colour, from a patch
```

- Each object has **its own name, content, warp and mask**. The rest of the projector's picture stays black.
- **Each object is a room output**, so a block, a layer or a patch aims at *Object B*, not at the projector.
- Objects have an order, for the places where they overlap. **Soft edges are on the object**: the code fades the edges of the picture. Gamma, colour and black stay on the projector.
- **Checked in the code: Show cannot do it today.** One output carries one surface, and two outputs on one display hide each other. The engine must learn to draw a list; the trial is in A1.
- **An older Show** would show this projector black. The file gives it a surface whose name says why. A projector with one object is written as today.

- **Same data and same calculation as Show**, so a mapping looks the same in both apps, and *Continue in Show* opens it.
- **Calibration with a camera stays in Calibrator** *(proposed)*; the installed Show cannot do it either. Interactive plays its result. Correcting a calibration **file** by hand is new work: today the file replaces the corners and the mesh.
- **It also works without Show:** choose a projector, add an object, drag its corners.
- **The table is not warped.** Touch and picture must stay on the same millimetre.

### Added by Interactive

| Setting | Why |
|---|---|
| **Which screen is the table** | confirmed by *touch the cross*, because Windows can send touches to another screen |
| **Its size in millimetres** | everything on the table is measured in millimetres |
| **How many touch points it reports** | decides how many pucks: 10 points give two pucks and four fingers |
| **The pucks**: number, distances between their feet, a name, a photo | they are objects that belong to the place; two printings are never quite the same |
| **How strict the recognition is, and how long a lost puck waits** | depends on the table; set by the check of step A0 |
| **The sides where visitors stand** | the UI of a puck faces the nearest one |
| **The [room outputs](room.md)**: a name for each screen, object, strip, lamp group and sound | everything that plays aims at a name; the venue says which machine is behind it |
| **Opening hours** | when it starts, stops, and clears the totals of the day |

### When the venue changes in Show

The project holds a copy, so it opens on any PC. When the original has moved on, the app says **what** changed, not only that something did:

> The venue has changed in Show since 12 March: *projector 2 recalibrated · 3 lights added · surface "Back wall" removed.* Update?

- The settings added by Interactive are kept.
- **A mapping corrected here is marked.** If the same projector has also changed in Show, the app asks for that one: *keep mine* or *take the one from Show*. Never in silence.
- If something the piece uses has gone, it says where: *"Back wall" is used by 4 films.* Nothing is replaced in silence.
- **Without a venue**, a project still opens: a standard table on the main screen, no lights. That is how a piece is written at a desk. From there, a screen or a strip can be added without Show ([the simple room](room.md)).

## 4. The visit

- It lives **in memory only**, and disappears when the table goes idle.
- It is also written to a small file every few seconds. If the app restarts in the middle of a visit, the values can come back. *(proposed: only if the restart took less than 30 s; otherwise the next visitor starts fresh)*

## 5. The records

| | Content | Kept |
|---|---|---|
| **Totals** | the variables marked **kept** | until the hour set in the venue |
| **Daily summary** | number of visits, average length, blocks seen, films finished, answers | 1 year *(proposed)* |
| **Machine log** | as in ArtLux today | as today |
| **Recorded visits** | touches and values, to replay a problem | only when someone presses *Record* |

**No personal data.** The table has no camera and no name. A summary says how many, never who.

## 6. Before opening the doors

One list, run when the project opens and when *Play mode* starts.

| Stops the opening | Only warns |
|---|---|
| the table's screen is missing, or an output marked *needed* | another screen or strip is missing |
| | a text is missing in one language |
| a film or a scene is missing | the venue has changed in Show |
| a block has no way out | more films than can be kept ready |
| a scene asks for an unknown contract version | a variable nobody uses |
| a puck used by the piece is not in the venue | two pucks whose triangles look alike |
| another ArtLux app holds the projectors | Windows edge gestures are still on |

In an unattended room, nobody reads a message. So in *Play mode* a blocking problem shows **the stand-in picture** to the public, and the reason to the operator.

## 7. Two people on the same piece

- The artist who makes panels and the developer who writes the scene **never edit the same file**: one works in `.artluxi`, the other in `assets/web/`.
- A curator works in `content.csv`.
- The project is a folder of plain files, so any shared folder or git can hold it.

## 8. Open

1. The three figures marked *proposed*: 30 s to recover a visit, 1 year of summaries, ten versions kept.
2. Must several tables share totals? Not planned; the records file would be the place to do it.
