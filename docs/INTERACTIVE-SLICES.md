# ArtLux Interactive: slices, one picture in parts

A projector often lights more than one thing: three boards, a wall with a corner, the steps of a stair. You do not need
a picture for each. Take one picture, cut it into **slices**, and put each slice where it belongs.

**See it run first.** Click a node *Screen* and press F1, then choose **Slices**. There one film is cut into three: one
is round, one is slanted, one is bent.

## Two slices in one minute

1. Open **Mapping**.
2. Choose your screen in the list. The film plays there, twice: **From the picture** and **On the wall**.
3. Press **Split…**, then **Split into 2**.
4. Pull the corners of the first slice, in the picture *On the wall*.
5. Click the other slice, and pull its corners.

That is all. Both follow your hand on the projector too, when the screen is open there.

## The page Mapping

| Where | What |
| --- | --- |
| **The list** | All screens, and the slices of the one you chose. Double-click a slice to give it a name. The eye hides it. |
| **From the picture** | The picture, flat. Here you choose which part each slice takes. |
| **On the wall** | The light of the projector. Here you choose where each part goes, and how it is bent. |
| **The tools** | The tools and the numbers of the chosen slice, and the screen: its window, its size. |

Choose a slice in one place, and it is chosen in the others.

The tabs above are **Aim** (test pictures), **Slices**, **Mask**, **Overlap** and **Match**. In a small window there is
place for one of the two pictures: then **Cut** shows the picture, and **Shape** shows the wall.

You also come here from a screen in *Outputs*: press **Slices** in its title, double-click its picture, or press **Slices
and mapping** in the inspector. On the canvas, double-click the node *Screen*. **Escape** goes back to *Outputs*, which
shows the result.

## Cut the picture

1. Press **Draw a slice**, or begin at once.
2. Drag on the picture. That is your first slice, and only this part is lit now.
3. Drag beside it for the next one.
4. Pull a slice to move it. Pull an edge or a corner to make it larger or smaller.

- The edges catch each other, so no line stays open between two slices. Hold **Alt** when you do not want that: the
  hand is also ten times finer then.
- **X**, **Y**, **W** and **H** are the numbers of the slice, in pixels of the picture.
- The arrow keys move the slice by one pixel, with Shift by ten.
- **Duplicate** makes a second slice with the same part, for two things that show the same.

## A slice of any shape

A window with an arch, a round table top, a rock: draw around it, and only what is inside is lit.

Choose how you draw, then draw on the picture *From the picture*:

| Tool | How |
| --- | --- |
| **Rectangle** | Drag over it. |
| **Polygon** | Click the corners, one after the other. Click the first one again to close, or press **Enter**. **Backspace** takes the last one back. |
| **Free** | Hold the button and drag around it. It becomes a few clean points. |
| **Ellipse** | Drag over it. With **Shift** it is a circle. |
| **Cut line** | Drag a line across a slice: now there are two, one on each side. A **U** cut through both arms makes three. |

**Escape** stops. After one shape your hand is free again.

**Change it later.** Choose the slice, and its points show.

- Pull a point to move it. The arrow keys move the chosen one by one pixel, with Shift by ten.
- Pull the small dot in the middle of a side: that is a new point.
- **Delete** takes the chosen point away.
- **Points** gives points to a rectangle too.

On the wall, the rest of the picture stays where it is while you do this. A point stops where its sides would cross, and
the app says why.

**A mask stays.** What a mask made dark stays dark when you draw a shape over it: it becomes a hole. When the mask only
partly lies in the new shape, the app asks you to take the mask away first.

**Make a hole in it.** Open **Mask**, and click around what stays dark. On a rectangle, first choose **Cut**: what is inside
your points stays dark. **Keep** does the opposite: only what is inside is lit. **Reset** in *Mask* takes the mask away.

## Split it at once

For equal parts, press **Split…**. Write how many **Columns** and **Rows** you want, and press **Split into …**.
It splits the slice that is taken, or the whole picture. The picture on the wall does not change until you move a slice.

**Overlap** lets each slice take a little of its neighbour too.

## Place each slice

Take a slice, and look at it *On the wall*.

- **Corners:** pull its four corners onto the corners of the real thing.
- **Curve:** sixteen points, for a surface that is round.
- **A slice of any shape** has its own points here. Up to four points: pull each one onto its corner. With more, **Corners**
  has four points that move all of it, and its sides stay straight. **Curve** lets you pull every point, and the others
  stay. Then the sides between them may bow a little: add a point where that shows.
- A point can lie outside the light. When there is no room to show it, a broken ring waits at the edge: pull it back in.
- **Turn** turns the picture in it by a quarter. The two **Flip** buttons mirror it.
  The outline of a slice of any shape turns along with the picture.
- **Fill** puts it over the whole light. **Reset** puts it back to where it was in the picture.

What is higher in the list lies in front. The eye switches a slice off without removing it.

## A picture that is larger than the projector

A slice that is a small part of the picture is made large on the wall, and can look soft. So give the picture more
pixels before it is cut. In **Slices**, press the button that shows a size, as *1920 × 1080*, and write the **Width** and
the **Height**. **As the screen** goes back. The most is 8192.

This helps only when the film or the drawing really has so many pixels.

## One picture over several projectors

1. Make a *Screen* for each projector, and choose one of them in **Mapping**.
2. In **Slices**, press **Spread…**.
3. Choose the projectors, and put them in order, from left to right.
4. Write the **Overlap** in per cent: how far two of them light the same place. 10 to 20 is a good start.
5. Press **Spread over …**.
6. **Wire the same picture to each of these *Screen* nodes.** The app does not do that for you.

The edges that meet are now soft, so that together they are as bright as the rest. Hang the projectors so that their
light really overlaps, and move the corners until the two pictures are one.

*Spread…* replaces how these screens were mapped before. Wires to objects you named yourself go. Undo brings everything back.

## Save the mapping, and take it along

The mapping is saved with the project. When the piece goes to a second place, keep one mapping for each place.

1. In **Mapping**, below the list of screens, press **Save mapping…**, write a name, such as *Museum*, and press **Save**.
2. Go to the other place, move the corners there, and save again as *Studio*.
3. To go back, click the name below the list, choose *Museum*, and press **Use…**. It says what will change. Press **Use**.

A saved mapping keeps, for **all** screens: size, corners, curve, slices with their masks, soft edges and colour, and the
calibration file. It does not keep the display a screen stands on, nor what is shown.

- Below the list you see which one is in use, and **changed since** when you have moved something. Then press **Save the
  changes**, or **Go back to it…**. A saved screen that this room does not have stays in the mapping, and the app names it.
- **Use…** finds the screens by their names. When a name is not there, choose the screen for it, or leave it out.
- A wire to a slice that the other mapping does not have goes away. It says which one before you press **Use**.
- One **Undo** brings everything back.
- **Export…** writes one file, *.ixmap*, with the calibration file inside. **Import…** reads it in another project, or on
  another PC. Then press **Use…**. If an older project does not have its calibration file in its folder yet, the app says
  that it does not go along: save the project, then export again.
- The saved mappings lie in the folder `mappings` of the project. They go along when you copy the project or save it under
  another name.

## Good to know

- **One wire.** All slices of a picture come from one input of the *Screen*. The picture is made only once.
- **16 at most** on one projector, slices and other objects together.
- **A second picture on the same screen:** press **Picture** below the list. It has a wire of its own.
- **Not with a calibration file.** A screen uses the file, or slices, not both.
- **A calibration file goes with the project.** *Calibration file…* in **Slices** copies it into `assets/calibration`.
  Which monitor a screen is on stays on this PC: choose it again on another one.
- **A shape has 200 points at most**, and its sides must not cross. The app says so while you draw.
- A round shape has eight points on the wall. They bend it as a whole, not each tiny part of its edge.
- A strip of lights has no slices. It reads the picture along a line: see *LEDStrip* in
  [all the nodes](INTERACTIVE-NODES.md).

| You see | Do this |
| --- | --- |
| One of the projectors stays black after *Spread…* | Wire the picture to its *Screen* node too. |
| The slice looks soft | Give the picture more pixels, see above. |
| *Its sides must not cross* | Put the point somewhere else. Nothing changed yet. |
| *It has a mask that cuts* | Open **Mask**, press **Reset**, then draw the **Cut line** again. |
| *A mask is in the way* | The new shape would light a part of what the mask made dark. Draw around all of the dark place, or press **Reset** in **Mask**. |
| *No further: the picture would fold* | The point is as far as it can go. Move another point first. |
| *… has a name that cannot be used* | A copy, such as *Museum - Copy.json*, lies in the project. It is not used, and it stays as it is. Move it out of the project when you do not need it. |
| *Split* says *16 at most* | Take fewer columns or rows, or remove slices. |
| *Slices need it removed* | Press **Remove** beside the name of the calibration file, then cut. |
| *The calibration file … is not in the folder of the project* | Put it back into `assets/calibration`, or choose it again in **Mapping**. |
| An older project has lost its calibration on another PC | Open it on the PC where the file was chosen, press **Save**, and copy the folder again. |
| *Cannot be read* beside a saved mapping | Its file is damaged. The project works without it. Import it again, or remove it. |
| *… is too large to be a mapping* | The file has more than 32 MB, so it is something else. It stays as it is. If you remove it and save, that cannot be undone. |
| Where two projectors meet it is too bright | Make the overlap of the light as wide as the one you wrote. |
