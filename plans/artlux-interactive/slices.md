# Slices: one picture, cut into parts, each part bent on its own

**Asked by the owner:** when a picture goes to a projector, take parts of it and deform each part.

![The picture, its slices, and the projector](slices.svg)

## What one does

In the window of a screen, *Map*, a new tab **Cut** stands before *Shape*.

| Step | In the app |
|---|---|
| 1. Cut | The picture lies flat. Drag on it: a slice. Move it, pull its edges, or write X, Y, width and height in pixels. **Split** makes columns × rows at once. |
| 2. Place | Tab *Shape*: the light of the projector. The slice that is taken has its corners, or its curve. **Turn** and **Flip** for parts that hang on their side. |
| 3. Finish | *Mask* and *Overlap* work on each slice, as they do today on each object. |

A new slice lies on the projector where it lay in the picture, so nothing moves until one moves it.
Splitting a picture that is already bent keeps it where it is, too.

**One wire.** All slices of a picture read the same input of the node *Screen*. An object with a picture of its own can stand beside them.

**A picture wider than the projector.** *Picture size* says how many pixels the picture has before it is cut. At 3840 × 1080 each half is still sharp on a projector of 1920.

**Several projectors.** *Spread…* cuts one picture over the screens one chooses, with an overlap in per cent, and sets the soft edges. As *Spans* in ArtLux Show. The same picture is then wired to each of these screens.

## What is written

In an object of a screen (`Piece`), both may be absent:

| Field | Says |
|---|---|
| `input` | the input of *Screen* it reads; absent: the one with its own name |
| `part` | x, y, width, height of what it takes, 0 to 1 |

On the screen: `picture`, the size before the cut; absent: that of the screen.

- An old project has none of the three, and nothing changes for it.
- A slice that takes everything and is alone is written as a plain picture again, as today.
- A part lies inside the picture and has a width and a height of at least 1/1000. Anything else is refused.
- 16 objects and slices on one projector at most.

## How it is drawn

The picture is made **once**, however many slices read it. The native engine cuts it (`crop` of a piece, already there and tested); so does the output on macOS and Linux. Soft edge and mask count inside the part.

A **test picture** on one slice lies on that slice whole, and leaves the others as they are.

A calibration file cannot be used with slices, as with several objects today.

## Order of work

| Step | What | Done when |
|---|---|---|
| S1 | Contract, project checks, edits, room, engine message, preview | one picture, three slices: the same bytes from the native engine and the macOS/Linux output |
| S2 | The tab *Cut* | drag, move, pull, numbers, snap, undo; by mouse and by keys |
| S3 | *Split*, *Turn*, *Flip*, *Picture size* | a split changes no pixel, within the smoothing of the edges |
| S4 | *Spread…* over several projectors | two halves with overlap add up to full light |
| S5 | Help, usage page, assistant's door | the help patch opens and runs |
| S6 | Review by another agent, repairs | nothing open |

## The page Mapping (2026-12-25)

The editor stood in the window of a screen in *Outputs*, behind a sign without a word, and nobody found it. It is now a page of its own, *Mapping*, beside *Outputs*, and the small one is gone.

- Left: the screens and their slices. Middle: *From the picture* and *On the wall*, side by side from 660 px on (a window of about 1170 px); below that one of them, chosen by the tabs *Cut* and *Shape*. Right: the tools, and the same panel about the screen as in *Outputs*.
- The page belongs to `ix-canvas` (`mapping.tsx`), the editor to `ix-map` (its prop `page`); the app puts one into the other (`OutputsSide.map`).
- The table and the strips are not there. The Library and the dock of the table are hidden while *Mapping* is alone.
- While a proposal of the assistant is shown or tried, the page shows that project and is locked.

## Saved mappings (2026-12-25)

A mapping can be kept by name, used again, and taken to another project. A saved one is a part of the document, `mappings/<id>.json`: for each screen its name, size, corners, curve, slices, picture size and calibration file. Not the display, the lamps or the content.

- `room.mapped` says which one is in use, and which of its screens lies on which output. "Changed since" is compared, never stored.
- One list of what belongs to a project (`ix-files`) carries them: Save As, recovery and adding to a show. A damaged file is kept as it is and said; the project opens.
- An older version opens such a project, and does not see them. Its *Save As* leaves them behind.
- *Export* is one file `.ixmap`, with the calibration files inside. An imported one is checked as any strange file.
- For the room of a show (section 5 of [show-control.md](show-control.md)): `putMapping(saved, room, on?)` of `ix-project` puts one on any room, by name and kind; `pairScreens` says which screens have a partner. Both are pure.
- An assistant cannot change or use them.

## Slices of any shape (2026-12-25)

Asked by the owner: "add a way to draw a custom slice not just rectangles". Rectangle, Polygon, Free, Ellipse, and Cut line.

**No new field.** A slice of any shape is its `part`, the box around the shape, with `projMask { polys: [shape], keep: true }`, where the one shape touches all four sides of the box. A mask that does not touch them is a mask, as before. The engine, the browser output and older versions read it as it is.

- **The rule when points change:** what is inside stays where it is on the wall. The box follows the points, and its bend goes on beyond it: corners by their homography, a curve by its polynomial, both exact. Where that would lie behind the projector, the change is refused in words.
- **On the wall, corners:** three or four points lie exactly under the hand. With more, the four outer ones carry the shape, and its sides stay straight.
- **On the wall, a curve:** every point (at most 16; a round shape has 8) lies exactly under the hand, and the others stay, to 1/100000 of the light. The 16 points of the curve take the smoothest change that does this. The sides between the points may bow: 11 px of 1920 at most in the tests, for pulls of 60 to 100 px.
- **Between corners and curve** nothing moves. A shape with a curve keeps it: *Corners* then moves it as a sheet. *Reset* makes it straight.
- **A hole** is joined to the outline by a line there and back, so it is still one shape (counted even-odd).
- **Cut line:** each half reaches one pixel over the line, or a dark thread would show between two soft edges.
- **Limits:** 256 points and 32 shapes in the outputs. The editor stops at 200 points. A file with more is said by the check of the project.
- **Would need more in the format:** straight sides and more than four free points at the same time. That is a mesh with one cell for each side, in the engine and in the browser output.

**Not in this plan:** slices on LED strips (they already read a line of a picture).

## After the review: what no action may do

- **Dark stays dark.** `test/dark.test.ts` draws shapes, holes and masks by chance and compares the light before and after Split, Cut line, a shape over a mask, and Points.
- Split and Cut line take the outline and its holes apart (`loopsOf`), cut each loop (`cutLoops`) and join them again (`piecesOfLoops`). What hangs together only by the cut becomes slices of its own. A hole of an older file may go the same way round as its outline.
- A mask under a new shape becomes a hole of it; when that cannot be, the shape is refused in words.
- A pull that cannot be goes as far as it can (`reach`), and says why it stops.
- A saved mapping keeps the screens that the room does not have (`keepMapping`). They go only with *Remove*.
- Files among ours with another kind of name are said once, not read, and never touched. The `base` of a save holds only what the project took in (`takenIn`), so nothing else is ever removed. Nothing is written that could not be opened again (32 MB for each file).
