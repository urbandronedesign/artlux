# ArtLux Interactive: a land without an edge

Mountains, hills, islands, dunes or a canyon, as far as one sees, with sun, sky and haze. There is no file to load and no
model to build: the land is computed on the graphics card while you look at it. It can grow, get snow, or sink into the sea
while somebody turns a puck.

The nodes stand in the category **SDF**, in the group **World**. To see them all at work, press **F1** and look for
*Living landscape*.

| I want to … | → take … |
| --- | --- |
| see a land at once | [Land and World](#the-first-land) |
| have more or fewer valleys | [Erode](#rain-snow-and-woods) |
| have snow, woods, seasons | [Biomes](#rain-snow-and-woods) |
| have a lake, a coast, islands | [Sea](#water) |
| put houses, trees or animals on it | [WorldPoint](#things-that-stand-on-the-land) |
| fly over it | [WorldPoint and OrbitCamera](#a-flight) |
| let a visitor change it | [a puck](#a-puck-that-turns-the-seasons) |
| have the chat build it | [ask for it](#ask-the-chat) |
| know why it looks wrong | [when it does not look right](#when-it-does-not-look-right) |

## The first land

```text
Land: Land
World: World
Sun: DirectionalLight
Sky: SkyboxLight
Renderer: Renderer [3D]

Land.Land → World.Land
World.Entity, Sun.Entity, Sky.Entity → Renderer.Scene
```

**You should see** mountains with snow, a valley and a blue sky. Set *Kind* of the Land to *Islands*, or write another number
in *Seed*: each number is another land, and always the same one, on every PC.

World brings its own sky, so it also works without the two lights. With a **DirectionalLight** the sky follows that sun: put it
low (a small *Y*) and the evening comes, put it under 0 and it is night. A **SkyboxLight** with a picture of its own comes
before the sky of the World. A **Fog** comes before its *Haze*.

The place 0, 0, 0 is on the ground, in a place with a view. Among islands it is at the height of the water.

## What can change all the time

| at once, in every image | needs a moment |
| --- | --- |
| *Size*, *Height*, *Strength*, *Snow Line*, *Trees*, *Green*, *Layers*, the colours, the *Level* of a Sea, *Haze*, the sun | *Kind*, *Seed*, *Valleys* |

The right column is another land, so it is counted anew: the far land is there first, the near ground gets finer after it.
Do not wire a wave to these three.

## Rain, snow and woods

**Erode** and **Biomes** stand between Land and World, in any order. Both are left out as long as you do not need them.

- *Strength* of **Erode** says how deep the rain has cut. 0: smooth forms, on which it never rained. 1: as in nature.
- **Biomes** changes what covers the land. **0.5 is always as this land has it by itself**, so you turn only what you want.
  Snow lies above *Snow Line*: 0 is snow everywhere, 1 is none. *Plants* dyes grass and trees, for example orange in autumn.

## A puck that turns the seasons

```text
Puck: Puck   Which 1
Season: Map Range   In Min 0, In Max 360, Out Min 0.7, Out Max 0.1

Puck.Angle → Season.Input;  Season.Output → Biomes.Snow Line
Land.Land → Biomes.Land;  Biomes.Land → World.Land
```

**You should see** the snow come down into the valley as the puck turns. Put a **Damper** behind the Map Range when it should
follow softly.

## Water

Wire a **Sea** into the same Renderer. It fills the land up to its *Level*, with a beach where the coast is flat. The start
values of a Sea are made for an aquarium, and too large here: take *Wave Height* 4, *Scale* 120, *Clear* 40. Leave *Cut* at 0:
then the water goes to the horizon. With another *Cut* it is cut open there, as in an aquarium.

## Things that stand on the land

**WorldPoint** tells how high the ground is at *X* and *Z*. Give it lists, and it gives a place for each: wire *Transform* to the
Transform of a Box or a ModelFile, or to the *Points* of CopyToPoints. When *Height* changes, the things go with the ground.
*Lean* 1 lays them on the slope, as stones. *Above* lifts them, for birds.

**What people often do wrong:** they wire the Land to the World through a Biomes or an Erode, but the WorldPoint to the first
Land. After an Erode the ground is another one. Wire WorldPoint behind it.

**Touchable** and **TouchPlaces** work with a World: they tell where a finger meets the ground.

## A flight

```text
Fly: Stopwatch   Speed -90
Ground: WorldPoint   Above 380
Soft: Damper   Time 1.5
Camera: OrbitCamera   Pitch 0.03, Distance 700

Fly.Time → Ground.Z;  Land.Land → Ground.Land
Ground.Height → Soft.Input;  Soft.Output → Camera.Target Y
Fly.Time → Camera.Target Z;  Camera.Camera → Renderer.Camera
```

*Fly* counts how far you are, *Ground* says how high the camera has to be there, and the *Damper* takes the bumps out.

## Ask the chat

The [chat](INTERACTIVE-CHAT.md), and any program that is connected to the app, can build a land for you:

- *"A slow flight over islands on the screen Wall."*
- *"Mountains on the table. When puck 1 turns, winter comes."*
- *"Put ten small houses into the valley, and let the evening come."*

It is told when things float over the ground, when the waves are too high for a land, or when a land would be counted anew all
the time. If you do not like the land itself, say *"another one"*: that is another *Seed*.

## When it does not look right

| What you see | What to do |
| --- | --- |
| Things float, or stand in the ground | Wire **WorldPoint** behind the **Erode**, to the same land that the World shows |
| Waves as high as houses | *Wave Height* 4, *Scale* 120 and *Clear* 40 on the **Sea** |
| No water at all | Lift the *Level* of the Sea a little, or take the *Kind* Islands |
| The near ground never gets sharp | Something changes *Kind*, *Seed* or *Valleys* all the time. Change *Height*, *Snow Line* or *Strength* instead |
| The light does not follow the sun | A **SkyboxLight** with a picture of its own comes before the sky of the World. Take the picture out |
| Far mountains are lost | Less *Haze*. And look for a **Fog**: it comes before the *Haze* |
| Black, or very slow | The card has too little memory. Set *Quality* to *Fast*, or show the land in one Renderer only |

## What it cannot do

- **There are no caves and no bridges.** A land has one height at each place.
- **A Scatter does not work on a World**, because it has no end. Take RandomSpread for *X* and *Z*, and WorldPoint.
- **A World does not move, turn or stand on the table.** A Group leaves it where it is. For the table, wire a Renderer to its
  *Background*.
- **One World and one Sea in a scene.** Several Renderers can show the same World, each from its own camera.
- **Trees are painted on the ground.** From far away they are woods. For somebody who walks through them, put real ones there.
- **Boats swim on the waves only close to a Sea that is cut open.** With *Cut* 0 the water of a land is drawn flat with moving light.
- **It needs a real graphics card.** With *Quality* on *Best* it takes about 330 MB of its memory for each Renderer, with *Fast* a quarter.
- **Far away from 0 it gets less exact.** Up to 100,000 units nothing trembles. After that, let the flight begin again.
