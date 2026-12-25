# ArtLux Interactive: slices, one picture in parts

A projector often lights more than one thing: three boards, a wall with a corner, the steps of a stair. You do not need
a picture for each. Take one picture, cut it into **slices**, and put each slice where it belongs.

**See it run first.** Click a node *Screen* and press F1, then choose **Slices**. There one film is cut into three: one
is flat, one is slanted, one is bent.

## Where it is

Open the window of a screen in the page *Outputs* and press **Map**. The tabs are at the bottom:

| Tab | What you do there |
| --- | --- |
| **Cut** | You see the picture, flat. You choose which parts of it you want. |
| **Shape** | You see the light of the projector. You choose where each part goes. |
| **Mask**, **Overlap** | You hide a part of a slice, or make its edge soft. |

Cut first, then shape. The list on the left has all slices. Click one to take it, and double-click to give it a name.

## Cut the picture

1. Open the tab **Cut**.
2. Drag on the picture. That is your first slice, and only this part is lit now.
3. Drag beside it for the next one.
4. Pull a slice to move it. Pull an edge or a corner to make it larger or smaller.

- The edges catch each other, so no line stays open between two slices. Hold **Alt** when you do not want that: the
  hand is also ten times finer then.
- **X**, **Y**, **W** and **H** are the numbers of the slice, in pixels of the picture.
- The arrow keys move the slice by one pixel, with Shift by ten.
- **Duplicate** makes a second slice with the same part, for two things that show the same.

## Split it at once

For equal parts, press **Split…**. Write how many **Columns** and **Rows** you want, and press **Split into …**.
It splits the slice that is taken, or the whole picture. The picture on the wall does not change until you move a slice.

**Overlap** lets each slice take a little of its neighbour too.

## Place each slice

Open the tab **Shape**, and take a slice.

- **Corners:** pull its four corners onto the corners of the real thing.
- **Curve:** sixteen points, for a surface that is round.
- **Turn** turns the picture in it by a quarter. The two **Flip** buttons mirror it.
- **Fill** puts it over the whole light. **Reset** puts it back to where it was in the picture.

What is higher in the list lies in front. The eye switches a slice off without removing it.

## A picture that is larger than the projector

A slice that is a small part of the picture is made large on the wall, and can look soft. So give the picture more
pixels before it is cut. In **Cut**, press the button that shows a size, as *1920 × 1080*, and write the **Width** and
the **Height**. **As the screen** goes back. The most is 8192.

This helps only when the film or the drawing really has so many pixels.

## One picture over several projectors

1. Make a *Screen* for each projector, and open **Map** on one of them.
2. In **Cut**, press **Spread…**.
3. Choose the projectors, and put them in order, from left to right.
4. Write the **Overlap** in per cent: how far two of them light the same place. 10 to 20 is a good start.
5. Press **Spread over …**.
6. **Wire the same picture to each of these *Screen* nodes.** The app does not do that for you.

The edges that meet are now soft, so that together they are as bright as the rest. Hang the projectors so that their
light really overlaps, and move the corners in **Shape** until the two pictures are one.

*Spread…* replaces how these screens were mapped before. Wires to objects you named yourself go. Undo brings everything back.

## Good to know

- **One wire.** All slices of a picture come from one input of the *Screen*. The picture is made only once.
- **16 at most** on one projector, slices and other objects together.
- **Not with a calibration file.** A screen uses the file, or slices, not both.
- **A calibration file goes with the project.** *Calibration file…* in **Shape** copies it into `assets/calibration`.
  Which monitor a screen is on stays on this PC: choose it again on another one.
- A slice is always a rectangle of the picture. For another form, use **Mask**.
- A strip of lights has no slices. It reads the picture along a line: see *LEDStrip* in
  [all the nodes](INTERACTIVE-NODES.md).

| You see | Do this |
| --- | --- |
| One of the projectors stays black after *Spread…* | Wire the picture to its *Screen* node too. |
| The slice looks soft | Give the picture more pixels, see above. |
| *Split* says *16 at most* | Take fewer columns or rows, or remove slices. |
| *Not with a calibration file* | Remove the file in **Shape**, then cut. |
| *The calibration file … is not in the folder of the project* | Put it back into `assets/calibration`, or choose it again in **Shape**. |
| An older project has lost its calibration on another PC | Open it on the PC where the file was chosen, press **Save**, and copy the folder again. |
| Where two projectors meet it is too bright | Make the overlap of the light as wide as the one you wrote. |
