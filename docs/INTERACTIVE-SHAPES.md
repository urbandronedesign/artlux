# ArtLux Interactive: shapes that melt

Two drops that run into each other, a hole that opens in a stone, a column that is wrung like a towel. A normal 3D model
cannot do this, because it is a skin made of triangles. These shapes are a **formula**: for each place in space it says how
far away the nearest surface is. This is called an **SDF**. So shapes can melt, cut and bend at any time, and they stay smooth.

The nodes stand on the shelf **SDF**. Each has a help patch that moves: click the node and press **F1**.

| I want to … | → take … |
| --- | --- |
| see a shape at once | [Sphere and SDFThing](#the-first-shape) |
| let shapes run into each other | [Melt](#melt) |
| make a hole, or take a bite out | [Cut, Intersect](#cut) |
| have many of them | [a list, Repeat, Ring](#many-of-them) |
| bend, twist or mirror | [Mirror, Twist, Bend, Stretch](#bend-it) |
| have it thicker, hollow or rough | [Round, Shell, Displace, Ripples](#the-skin) |
| give it a colour, or make it metal | [Colour and Material](#colour-and-material) |
| see what an SDF is | [Slice](#look-inside) |
| have mountains and islands | [a land without an edge](INTERACTIVE-WORLDS.md) |

## The first shape

```text
Ball: Sphere [SDF]
Thing: SDFThing
Sun: DirectionalLight
Sky: SkyboxLight
Renderer: Renderer [3D]

Ball.SDF → Thing.SDFs
Thing.Entity, Sun.Entity, Sky.Entity → Renderer.Scene
```

**You should see** a white ball. The very first shape of a project takes about five seconds to come. After that, whatever you
change is there in the next image.

**SDFThing** puts shapes into a normal 3D scene. There they stand beside boxes and models, half in a *Sea*, in the fog, and
they throw shadows and get them.

**What people often do wrong:** Box, Sphere and some others are there twice. The one marked **[SDF]** can melt. The other one
is a mesh, and goes straight into the Scene. A wire from one kind to the other does not hold.

## Melt

```text
Big: Sphere [SDF]     Radius 120
Small: Sphere [SDF]   Radius 60
Place: Transform [3D]
Wave: LFO
Way: Map Range        Out Min 0, Out Max 260

Wave.Wave → Way.Input;  Way.Output → Place.Translate Y
Place.Transform → Small.Transform
Big.SDF, Small.SDF → Melt.SDFs;  Melt.SDF → Thing.SDFs
```

**You should see** a small drop that comes out of the large one and goes back. *Softness* says how far they reach out for
each other: 0 is a hard edge, 60 is thick paint, 150 is honey.

Two shapes that are wired straight into the SDFThing do **not** melt. The Melt has to stand between them.

## Cut

**Cut** takes shapes away from another one: the first goes to *SDF*, those that take away go to *Cutters*. *Softness* makes the
edge of the hole round. The wall of the hole has the colour of the cutter, so a white stone can be red inside.

**Intersect** leaves only what is in all shapes at once. A box and a ball give a die.

A **Plane [SDF]** is everything below a level. As a cutter it cuts a thing in half. In a Melt it is a ground out of which
things grow.

## Many of them

- **A list makes copies,** as everywhere in ArtLux. Wire 30 places to the *Transform* of one Sphere, and you have 30 balls. One
  Melt behind it melts them all.
- **Repeat** and **Ring** show one shape many times, in rows or in a circle. A thousand of them cost about as much as one. With
  *Count* 0 a row has no end. *Reach* of the SDFThing says how far one sees it.

A flower: a Capsule as petal, a Transform [SDF] that leans it to the outside (*Rotate Z* above 0), then a Ring. A Melt joins it
with the heart and the stem.

## Bend it

**Transform [SDF]** moves, turns and sizes everything that comes in, also after a Melt. **Mirror** needs only one ear for two.
**Twist** and **Bend** count in degrees for each 100 units. **Stretch** makes a shape longer and leaves its ends as they are.

The order counts: a Twist before a Ring twists each petal, a Twist behind it twists the whole flower.

## The skin

**Round** makes a shape thicker all around. **Shell** makes it hollow, which one sees when a Cut opens it. **Displace** makes
stone, bark or coral out of a smooth shape. **Ripples** lays waves on it: wire a Stopwatch to *Phase*, and they run.

## Colour and Material

Each shape has a *Colour* of its own, and in a Melt the colours run into each other. A **PBRMaterial** goes to the SDFThing:
*Roughness*, *Metalness* and *Glow* work as on other things. Its colour and the colours of the shapes are multiplied. So leave
the Material white when the shapes have colours.

## A puck that lets it melt

```text
Puck: Puck            Which 1
Soft: Map Range       In Min 0, In Max 360, Out Min 0, Out Max 150

Puck.Angle → Soft.Input;  Soft.Output → Melt.Softness
```

**You should see** hard balls run into one body as the puck turns.

## Look inside

**Slice** cuts through a shape and shows the distance as a picture, with lines as heights on a map. Warm is inside, cold is
outside, and the white line is the skin. Look at it once with a Melt, and you see why the two find each other. It is a picture,
so it goes on a Screen. (It has nothing to do with the [slices](INTERACTIVE-SLICES.md) of a projector.)

## What it cannot do

- **At most 256 shapes in one SDFThing.** A Repeat or a Ring counts its shape only once.
- **No pictures and no glass on it.** Only colour, roughness, metalness and glow.
- **One size for all three directions.** For an egg take *Shape*, and for something long take *Stretch*.
- **Thin things are not its strength.** Hair, grass and ropes stay models or particles. A wall that is thinner than a pixel gets
  soft edges.
- **Some things are slow to draw:** a strong Twist, bumps that are small and deep at once, a long row seen from the side, and
  many lamps with *Shadow*. Two small things cost less than one that fills the picture.
- **Touchable feels the box around it,** and not yet the shape itself.
- **Scatter does not work on it.** Wire places to *Transform* instead.
- **It needs a real graphics card.** For a simple ball that never melts, the Sphere of the 3D shelf is much faster.
