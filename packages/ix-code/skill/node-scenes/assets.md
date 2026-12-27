# Light files

Models and pictures from outside: how large they may be, how to order them, many copies, and what to do when it is too heavy.

## Light files

On the graphics card a picture is never packed: width x height x 4 x 1.33 bytes. **A small jpg says nothing about it**: 0.3 MB on the disk can be 45 MB there. In the memory the pictures weigh the most. What each image costs is drawings and triangles: *Many copies*.

| It is seen this large | Enough | One picture weighs | A model with 5 of them |
|---|---|---|---|
| up to 170 px | 256 | 0.3 MB | 1.7 MB |
| up to 340 px | 512 | 1.4 MB | 7 MB |
| up to 680 px | 1024 | 5.6 MB | 28 MB |
| up to 1360 px | 2048 | 22 MB | 112 MB |
| all of a 4K table | 4096 | 89 MB | 447 MB |

All pictures of a piece together: **below 300 MB**; a large scene below 600 MB.

**How large is a model?** `model-file` without `Size` is as large as it was made: **1 m in the file is 1000 units**, and that is the whole height of the picture. So a boat of 8 m is a giant. Give `Size`, its longest side in units, to each model that is not made for this scene; several models that must fit each other: `Size` = metres x one number for all.

1. **Not larger than it is seen**, in the nearest view that the camera ever takes.
2. **Families share.** One sheet for all birds; near and far version use the same picture; copies come from one model (`copy-to-points`, `flock`, a list on a transform), never one file for each copy.
3. **Few pictures for each model.** Roughness, metal and shade lie in one picture. No normal map on a small thing. Transparency only where one sees through: leaves, not a stone.
4. **A light version for far away**, the full one only near: *Many copies*.
5. **What no node shows goes out of the project.**
6. **Nothing new in the middle of a move.** What comes later is wired from the beginning, with `Enabled` off, or `Opacity` 0 when it fades in: the app makes it ready for the card beforehand, while nothing else is to do. No tricks are needed. Only your own code is not made ready: it loads all in `make`. Do not switch lamps or shadows on and off: `Intensity` goes to 0.
7. **2D pictures that change are sent again whole**: rings, cards, words. Keep what moves small, and apart from what stands still.

## Many copies

**One shape many times is one node, never many nodes.** One node with a list, or `copy-to-points`, is one drawing for each piece of the model, also for thousands.

- **Places, turns, sizes:** lists on one `transform-3d`. **A colour for each:** a list on `Colour` of the one material. On a surface: `scatter` and `copy-to-points`. What swims or flies: `flock` and `copy-to-points`.
- **A thing of several parts,** such as a flower with stem and head: first a `group-3d` of the parts, then one `copy-to-points` of the group. Parts that are scattered one by one never meet.
- **Several nodes** are drawn together by themselves only with the same shape **and** the same material node. These stay apart: a material of its own for each, a list of colours, `Opacity` below 1, a `shader-material`, bones, a flock. A `model-file` with a material wired in stays apart too.
- Bones: all copies of one node move in step.

**Nothing is worked out while nobody sees it.** A number that changes in each image makes all places behind it anew. Put a `choose` (*Switch*, Kind "Number") before them: `Input 1` a fixed number, `Input 2` the moving one, `Which` from `Above` of a `threshold` that knows whether the camera is near. `Enabled` off alone does not stop the numbers.

**A light and a full model.** Two `model-file` at the same place. The number that moves the camera goes into a `threshold`, with some `Margin` against flicker: `Above` to `Enabled` of the full one, and through a `not` to `Enabled` of the light one. Both are closed shapes, without holes, with the same outline and colours. Rule: a thing 200 px large needs about 2,000 triangles, not 50,000. More triangles than pixels are never seen.

## Ask for a model

Say the sizes in the request, to a person, a library or an AI that makes models. Change the numbers:

> A gull with open wings, as one .glb. It is seen 200 pixels large. At most 2,000 triangles. One material with one colour picture of 512 x 512, roughness as a number, no normal map, no transparency. y is up, it looks along +X, the middle of the body at 0. The parts have names. No Draco, no KTX2.

For a family: "all six birds use the same picture of 1024 x 1024". For a hero that fills the table: up to 50,000 triangles, colour and normal of 2048. Look at the file when it comes: `look` with `"at": ["assets/gull.glb"]` says triangles, weight, and what is enough.

## Bake in Blender

Many materials become one sheet. Save the .blend under a new name first. Select all parts, then run this in *Scripting* (tried with Blender 5.2):

```py
import bpy
SIZE, OUT = 512, bpy.path.abspath("//gull.glb")   # the picture size, the file
things = [o for o in bpy.context.selected_objects if o.type == 'MESH']
bpy.context.view_layer.objects.active = things[0]
bpy.context.scene.render.engine = 'CYCLES'; bpy.context.scene.cycles.samples = 4
for o in things: o.data.uv_layers.active = o.data.uv_layers.new(name="Sheet")
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(island_margin=0.02); bpy.ops.object.mode_set(mode='OBJECT')
sheet = bpy.data.images.new("Colour", SIZE, SIZE)
for m in {s.material for o in things for s in o.material_slots}:
    n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = sheet; m.node_tree.nodes.active = n
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}, margin=4); sheet.pack()
one = bpy.data.materials.new("Sheet"); one.use_nodes = True
t = one.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.6
i = t.nodes.new('ShaderNodeTexImage'); i.image = sheet
t.links.new(i.outputs['Color'], b.inputs['Base Color'])
for o in things:
    o.data.materials.clear(); o.data.materials.append(one)
    for name in [u.name for u in o.data.uv_layers if u.name != "Sheet"]: o.data.uv_layers.remove(o.data.uv_layers[name])
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_format='GLB')
```

Each part needs a material. Metal bakes black: set *Metallic* to 0 before. Only smaller pictures, all else as it is: *Image > Resize* in the image editor for each one, then export glb. Too many triangles: the modifier *Decimate*. No compression in the export.

## Too heavy

1. **Measure.** `look` with `"at": ["assets"]` gives the sum, the five heaviest, what is too large, nodes that go nowhere, and files that no node uses. `check` says the sum. No tools? Ask the person for the width and height of each picture, and use the table above.
2. **Tidy up:** take away nodes that go nowhere. That makes the project clear, not faster: they are never on the card. Ask before you take away what one sees.
3. **One node for all copies**, when several nodes show the same thing: *Many copies*. `look` and `check` count the drawings, and say which nodes to join (`makeOne`).
4. **The heaviest file:** tell the author its name and the size that is enough: "gull.glb: pictures of 512 instead of 2048, 7 MB instead of 112 MB". In the app, propose `{"do":"makeFit","file":"assets/gull.glb","size":512}`: smaller pictures, and the original stays. Elsewhere only the author can do it, so never say it is done. Files are taken out on the page *Content*.
5. **A scene that is not seen:** put it in a block with an input named *Awake* (switch, on). Off: nothing in it is worked out, its outputs stay, its pictures stay prepared. Wire it from the number that fades the scene in, through a `threshold` (Limit 0.001).
6. **Still too slow, and the sum is small?** Then it is no matter of files: drawings, triangles, shadows (each lamp with `Shadow` draws all of it once more), second renderers, blur (see "What it costs").

**Your last message holds all of this, and is no announcement of it:** the sum before and now; each file that the author must save again, with its size ("gull.glb: pictures of 512") and the sum after that; files that no node uses.
