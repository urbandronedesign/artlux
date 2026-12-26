# Interactive orbit: a model on the table, moved with the fingers

A small windmill stands on the table. People go around it with one finger, zoom with two and move it with
three. A tap on a part lights it up, says what it is, and turns the view to it. It is built only with nodes,
in one block that you can use again with your own model.

| | |
|---|---|
| **Project** | this folder: open it with **ArtLux Interactive** (**Open…**, then choose this folder) |
| **Needs** | ArtLux Interactive. A touch screen is best; with a mouse you have one finger |
| **Model** | `assets/mill.glb`, 16 KB, made by us, free to use |

## What to touch

| Fingers | What happens |
|---|---|
| One, pulled | You go around the mill. Left and right turn it, up and down change the height |
| Two, apart or together | Nearer or farther. Twice as far apart is twice as near |
| Three, pulled | The mill moves on the table. It cannot get lost |
| A tap on a part | The part lights up, its name and a sentence appear, and the view turns to it |
| A tap beside the mill | Nothing is selected any more |
| Two quick taps | Back to the first view |

Pucks and their buttons never move the view.

## Put in your own model

1. Click **Mill** and choose your own `.glb` file. It goes into `assets`.
2. **Size** is how large the longest side is. You can leave it at 1000: every model is made to fit.
3. The parts are the objects that have a **name** in Blender. Look into the block **Model Viewer**, at
   **ModelParts**: its output *Parts* lists all names.
4. Write a line for each part into **Words** of the block: `Roof: It keeps the rain out.`
5. No wheel to turn? Take **Wind** and **Seconds** away.

## The nodes

- **ModelFile** reads the model. **Wind** turns the wheel.
- **Model Viewer** is the block. Double-click it:
  - **ModelParts** finds out which part was tapped, and gives it light.
  - **TouchOrbit** makes a view out of the fingers: *Yaw*, *Pitch*, *Distance* and *Target*.
  - **OrbitCamera** and **Renderer** draw the picture.
- **Table** shows that picture on the whole table.

The block is also in the Library, on the shelf **Explore**.

## Files

`make-project.mts` writes the project again: `node examples/interactive-orbit/make-project.mts`.
