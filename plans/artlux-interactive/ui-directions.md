# One canvas: the proposed interface

> **Not accepted (owner, 2026-12-24):** *"i prefer the nodes, the visual approach is not good"*. Replaced by [ui-nodes.html](ui-nodes.html); see [parts.md §2](parts.md). Kept for what it teaches.

**Proposal, 2026-12-24. Nothing is built.** The drawing: [ui-directions.html](ui-directions.html) (one file, works offline). It replaces the three directions drawn earlier the same day. The rules behind it: [parts.md](parts.md), [channels.md](channels.md), [timeline.md](timeline.md).

## The canvas

Everything lies on one surface, as large pictures: films, blocks, puck UIs. Wheel to zoom, drag to move. **One switch, three moments on the same pictures:**

| Moment | You see | You do |
|---|---|---|
| **Blocks** | lines from the content to the blocks | drop a film on a block, use the block again with another film |
| **Logic** | arrows from a puck UI to a block, and from the end of a block to the next | draw an arrow, touch its mark to give a condition |
| **Room** | the screens, an object, a strip and the table, placed as in a room | drag an output of a block onto a screen |

- **The content is always outside.** In the block, the Timeline names it *film 1*, never the file.
- **Enter a block** by zooming in, or with a double-click. The picture stays large, and the nodes come at its left. The Timeline and the code of a node open the same way. Zoom out, or Esc, to come back.
- **Pucks give events.** Only time moves a Timeline. The dial changes a value of the 3D scene, through a channel.
- **Play on the canvas.** The current block is lit. A refused tap says why, on its arrow.

## Follow a value

Nothing is shown at rest. **Point**, and the way before and after lights up, with the value at each step, also inside the blocks.

- On a line: the value now and its last 5 seconds, or its picture, or its events.
- **T** opens the tree, from content to room. Branches open and close. △ marks a problem.
- **F** freezes the values. **P** keeps one curve on the canvas.
- **C** opens the channels. *time of day* is written by the dial, and read by two blocks and by one arrow. It has no line at rest; pointing draws them, dashed.

The values are really computed by the drawing, not written in it.

## States inside a block

The Quiz holds three states, and one of them holds three more. From outside: three dots and *finished*. **What is not active is reset**, so coming back starts from the first state.

## The room

- An output goes to the screen with the same name, once for all blocks. *puck 1* and *puck 2* of the Quiz have no such name: you draw two lines.
- **The table is a screen like the others**, with two lines: *3D scene*, and *puck UI*, always above. Pull a picture off a screen to take its line away.
- The 3D scene on a second screen is marked *not yet* (A6).
- A film dropped on the table is refused: it lives in the 3D scene.
- **The Switch** sits on a line, and sends one picture to the left or to the right screen. It follows the channel *screen*. Click a line of the node to try it. Its lines stay visible at rest; without them the node means nothing.

## Free, or in rows

One button changes the arrangement: **Free** (you place the pictures) or **In rows** (content, block and puck UI of one moment on one row).

**Recommended: start in rows, keep Free one click away.** In rows, the content lines are short and do not cross, and nobody has to tidy. Free is better for a small project, or to show a story as a map.

**With 15 blocks**, on 1440 × 900, a block is 189 px wide in Free and 162 px in rows (172 and 135 px on 1366 × 768). You recognise the pictures and read the names. You cannot read the puck UIs. **The arrows of the logic are hard to follow in both**, and in Free the content lines too: you must point at a block, or open the tree. Above about 15 blocks, groups will be needed *(not drawn)*.

## Counts, measured in the page

Limits at rest: 80 words, 15 controls. The screens at rest count the same at 1440 × 900 and 1366 × 768.

| Screen | Words | Controls |
|---|---|---|
| Blocks, and Logic | 27 | 13 |
| In rows | 31 | 13 |
| Room, with the Switch | 42 | 15 |
| Inside the block Stones | 15 | 4 |
| Its Timeline | 11 | 9 |
| Channels open | 58 | 17 |
| Tree open | 7 | 28, all pictures to click |

The whole job takes **42 actions**: block from a film 4, use it again 2, puck UI and channel 6, logic 6, play and find the refused tap 6, enter and change 6, follow a film and the dial 0 (only pointing), take a part and its new version 4, room 8.

## What a specialist loses

Exact numbers are hidden: you point, or enter, to see them. There is no list of all settings, and no table of all arrows.

## Not drawn, waits

- Changing a wire, adding a node, dropping a channel on a node. The patch has 5 nodes, all fixed.
- Text and sound as content. Making a new block without a film.
- The Switch with several pictures to one screen, its names, and *cut*. Two pictures on one screen: who wins.
- One picture across two screens, a part of a picture, *fill* or *fit*, another line for one block only, corners and masks.
- Changing the states of the Quiz. Entering Water or Aurora. Two pucks at once in Play.
- The tree shows the wall and the table of each block, not yet the lines of the room.
- What is missing in a project, as a list: today only the △. Languages, undo, opening to the public, real sharing.

## To decide or correct in parts.md

1. **A place cannot connect by name.** A block is named by what it shows, a place by its role. Filling a place is always a gesture.
2. **The button needs an answer from the logic** (*possible now*), to be dimmed. So the arrow is not one-way.
3. **A channel must say** if it belongs to the table or to each puck.
4. **An update can remove an input**, or meet a text the project has changed. Say what happens then.
5. **"No lines at rest" in Room** needs an exception for the Switch.
