# ArtLux Interactive: shapes that melt

Two drops that run into each other, a hole that opens in a stone, a column that is wrung like a towel. A normal 3D model
cannot do this, because it is a skin made of triangles. These shapes are a **formula**: for each place in space it says how
far away the nearest surface is. This is called an **SDF**. So shapes can melt, cut and bend at any time, and they stay smooth.

The nodes stand in the category **SDF**. Each has a help patch that moves: click the node and press **F1**.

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
| make a stone, a coral, something that grows | [a stone with corals](#a-stone-with-corals-step-by-step) |
| have the chat build it | [ask for it](#ask-the-chat) |
| know why it looks wrong | [when it does not look right](#when-it-does-not-look-right) |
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

The simple ones are **Sphere**, **Box**, **Capsule**, **Cylinder**, **Cone** and **Torus** (a ring like a tyre). Rarer ones, such as a
crystal or a spring, share the node **Shape**: choose one in *Kind*.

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

## A stone with corals, step by step

This one uses nearly all of the above. Each step shows something, so you can stop anywhere.

1. **The stone.** One **Sphere [SDF]**, with a **Transform [3D]** that holds three places. Behind it a **Melt**, *Softness* 120:
   one lump. Behind that a **Displace**, *Depth* 22 and *Size* 110: now it is rough.
2. **One stick.** A **Capsule [SDF]**, *Radius* 13 and *Length* 130, lifted by *Translate Y* 85, so that it stands on its foot.
3. **It leans.** A **Transform [SDF]** behind it, with *Rotate Z* 28.
4. **Six of them.** A **Ring**, *Count* 6 and *Radius* 16. With a straight stick in the middle and a **Melt**, *Softness* 26, it
   is a coral.
5. **Five corals.** Another **Transform [SDF]** with five places on the stone. Give *Scale X*, *Scale Y* and *Scale Z* the same
   list: an SDF has one size for all directions.
6. **Together.** A last **Melt** joins stone and corals, *Softness* 30, and goes to the **SDFThing**.

**You should see** pink corals that come out of a grey stone, with soft feet.

**Let it grow.** Put a **Multiply** before the three *Scale* inputs: *A* has the five sizes, *B* is how far it has grown, from 0.25
to 1. Wire the *Angle* of a puck there, through a **Map Range**, and a visitor lets the reef grow.

Other sticks make a cactus, a mushroom or a small tree. The whole patch is ready: ask the chat for *a stone with corals that grow*.

## Ask the chat

The [chat](INTERACTIVE-CHAT.md), and any program that is connected to the app, knows these nodes. Say what you want to see, not
which nodes you need:

- *"A lava lamp on the screen Wall, in orange and pink."*
- *"A white house carved out of one stone, with round doors. Cut it open when somebody turns puck 1."*
- *"Corals that grow on a stone while the puck turns."*

It looks at its picture before it proposes, and it is told when shapes do not melt, when there are too many of them, or when a
material does not fit. Then help it with what you see: *"softer"*, *"thinner arms"*, *"rougher"*.

## When it does not look right

| What you see | What to do |
| --- | --- |
| Nothing | Is there an **SDFThing** between the shape and the *Scene*? Is *Radius* or *Size* above 0? The first image takes about five seconds |
| Shapes go through each other with a hard edge | Put a **Melt** between them and the SDFThing. Or its *Softness* is small beside your shapes |
| All colours are too dark | Two colours are multiplied. Make the *Colour* of the **PBRMaterial** white |
| A size changes less than you want, or in all directions | Give *Scale X*, *Scale Y* and *Scale Z* the same number. For longer in one direction take **Stretch** |
| Some shapes are missing | There are more than 256. Take **Repeat** or **Ring**, or a second SDFThing |
| A picture or glass does not show on it | It takes only colour, roughness, metalness and glow. For a rough skin take **Displace** |
| A Plane or an endless row ends too soon | More *Reach* on the SDFThing |
| The image gets slow | Less *Turn* on a **Twist**, larger bumps, fewer lamps with *Shadow*, or the thing smaller in the picture |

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
- **It needs a real graphics card.** For a simple ball that never melts, the Sphere of the category 3D is much faster.
