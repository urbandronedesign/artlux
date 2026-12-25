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

**Not in this plan:** slices that are not rectangles (a mask does it), and slices on LED strips (they already read a line of a picture).
