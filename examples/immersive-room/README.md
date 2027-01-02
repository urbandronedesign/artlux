# Immersive room: four walls and a floor

A room of 10 × 10 m with walls of 4 m. Fourteen real projectors fill all of it, from edge to edge. Nothing has to be connected.

![Inside the room: the light runs over the corners](images/inside.png)

| | |
|---|---|
| **Projects** | [`immersive-room.artlux`](immersive-room.artlux) plays a film; [`immersive-room-shader.artlux`](immersive-room-shader.artlux) is the same room with a shader. Both open in ArtLux Calibrator and ArtLux Show |
| **Projectors** | 14 Epson EB-PU2010B with the ELPLU04 lens: two for each wall, six for the floor |
| **Where** | hung over the middle of the room, lenses 4.25 m (walls) and 4.34 m (floor) above the floor. The bodies reach up to 4.8 m, so the ceiling must be higher than the walls: about 5 m |
| **Pictures** | 6.50 × 4.06 m each, all from 4.34 m, all with the same zoom |
| **On every surface** | 379 lux with a white picture, pixels of 3.4 mm, no distortion |
| **Film** | 10 seconds, the room unfolded: the floor on the left, the walls beside it |

## Why it is even

- **Every projector looks square at its surface.** The wall machines hang higher than the middle of the wall, and lens shift brings the
  picture down. A tilted machine would throw a trapezium, with larger pixels at one end.
- **All of them have one distance and one zoom**, so a pixel has the same size on the walls and on the floor.
- **The film has one scale.** The squares in it are 1 m on each side of the room. They, and the circles, show at once if something is
  stretched.

## Look at it

1. Open the project in **ArtLux Calibrator** and go to the **3D** workbench.
2. In the view menu above the scene, under **Saved views**, choose **A visitor** or **The whole room**.
3. Press the sun in the toolbar and point at a wall: it reads 379 lux. The person beside **+** on the **Projectors** list stands a
   visitor in the light, to see their shadow.
4. In the **Projectors** list, press the eye of **North 1**: half of the north wall goes dark, and you see what one machine does.

## Film or shader

Both projects draw the same picture on the same projectors, so the difference you see is the content alone.

| | Film | Shader |
|---|---|---|
| Size of the whole room | 2400 × 800 pixels | about 3330 × 1110 pixels (**Detail** 1440p) |
| One pixel of it on a surface | 12.6 mm | 9 mm |
| Lines and soft colours | compressed: soft lines, slight steps in the dark parts | exact |
| Changes live | no | yes: **Lines** and **Lights** in the **Content** card of the **Shader** surface |
| Plays | by itself | in ArtLux Calibrator by itself; in ArtLux Show, press play |
| Costs | disk and decoding | the graphics card, for each pixel |

The shader is also in [`room.frag`](room.frag). A projector pixel is 3.4 mm here, so neither content uses all that the machines can show. A film
for the real show should be larger.

## What the plan leaves open

- **Shadows.** Somebody 1.8 m tall throws no shadow on a wall from 1.8 m away or more. On the floor everybody has one.
- **Little shift is left.** The wall machines use 92 % of what the lens can. Hung 10 cm higher, they no longer reach the foot of the wall.
- **The light is calculated** from the maker's lumens. Daylight, age and the colour of the walls take from it.
- The machines over the middle hang close together, some only 15 cm apart. Check weight and access with whoever rigs them.

## Put it on real projectors

The fourteen outputs are off, so opening the example covers no display. Give each its display in **Projection Outputs** and switch it
on. To calibrate from these positions, see [Place a real projector](../../docs/user-guide/09-3d-scene.md#place-a-real-projector).

## Another room

From the folder of the ArtLux source:

```bash
node scripts/plan-room.cjs --width 12 --depth 10 --height 4
```

It prints the projectors that can do it, takes the first that can be built, and lists what every beam does. Add `--out room.artlux` to
write the project, and `--help` for the light, the pixel size, the height and a projector of your own choice. `make-film.py` draws the
film of this room; another room needs the layout that the report prints.
