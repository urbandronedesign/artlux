# Two projectors, one wall

A wall 10 m wide, one film, and two projectors that share it. Everything is in the 3D view: the machines at their real size,
the light they throw, and the film where it lands. Nothing has to be connected.

![The film across the wall, seen from the audience](images/audience.png)

| | |
|---|---|
| **Project** | [`two-projectors.artlux`](two-projectors.artlux), for ArtLux Calibrator; ArtLux Show opens it too, and only displays the projectors |
| **Projectors** | two Panasonic PT-RZ14K with the ET-D3LEW10 lens, hung upside down about 10.15 m from the wall, lens at about 4.2 m, 4 m apart |
| **Pictures** | about 6 × 3.75 m each, 2 m shared, 10 × 3.76 m together: the whole width of the wall. A narrow strip at its top and bottom stays dark |
| **Film** | a 20-second 1920×1080 loop; its top and bottom are left out, so that it keeps its proportions |

## Look at it

1. Open the project and go to the **3D** workbench.
2. In the view menu above the scene, under **Saved views**, choose **From the audience** or **The whole room**.
3. In the **Projectors** list, press the eye of **Right**. The left picture stays, and fades out where the two overlap. Press
   it again: together they are even.

## Change it

In ArtLux Calibrator, click a projector and change its card:

- **Distance** or the gizmo: move a machine back, and its picture grows until you correct the zoom.
- **Lens**: with another lens the same picture needs another distance, and the card says what that lens can do from here.
- **Fit the pictures**, under the list: after you moved a machine, it cuts the film and the soft edges again for where the
  pictures are now.
- **Shift up**: this rig uses 57.6 % of the 66 % the lens has. Hang the machines higher and you see where it ends.

Another film: select the **Film** surface and choose its file. Both halves follow.

## Put it on real projectors

The two outputs are off, so opening the example covers no display. In **Projection Outputs**, give **Left** and **Right**
their displays and switch them on. ArtLux Calibrator shows its test grid on an output that is on, until you ask for the show
in **Test & sign-off**. To calibrate from these positions, see
[Place a real projector](../../docs/user-guide/09-3d-scene.md#place-a-real-projector).

## Other sizes

`make-project.cjs` holds the wall, the two positions, the zoom and the shift at its top, and calculates the film and the soft edges
from them: `node make-project.cjs`.
