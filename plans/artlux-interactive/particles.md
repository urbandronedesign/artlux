# Particles in 3D: `ParticleSystem`

Asked for on 27 December 2026. Small things that are born, drift and go: dust in light, snow, plankton, sparks, and a stream from one thing to another.

## One node

`ParticleSystem [3D]`, on the shelf *Points*, beside *Flock*. It gives **`Entity`** (soft dots or small pictures, for a Renderer) and **`Points`** (for *CopyToPoints*: then models are the particles, their nose along their way). Only what is wired is computed. No nodes for single forces: each is one or two pins here, and the rare ones stand under *More*.

| | Pins | More |
|---|---|---|
| Born | `From` (places, a Transform, the Points of a *Scatter*; nothing: the space), `Count`, `Life`, `Burst` (event), `Burst Count` | `X` `Y` `Z` `Size X` `Size Y` `Size Z` of the space, `Stay In Space`, `Life Spread`, `Seed` |
| Stream | `To`: then they go from `From` to `To` in an arc, and both ends may move | `Bow`, `Width` |
| Move | `Speed`, `Drift X` `Drift Y` `Drift Z`, `Turbulence` | `Spread`, `Gravity`, `Scale`, `Come To`, `Pull`, `Vanish There`, `Flee From`, `Push`, `Reach`, `Obstacles`, `Radius`, `Floor` |
| Look | `Size`, `Colour` (one or a list), `Opacity`, `Density` (0 to 1: a wire fades a stream in and out) | `Colours` (one each, or through life), `End Size`, `Size Spread`, `Fade`, `Softness`, `Blend`, `Picture`, `Columns`, `Rows`, `Frames`, `Turn` |

**`Count`, not a rate.** So many live at once, and Count ÷ Life are born each second. The author sees what it costs, and there is never a heap or a hole: each particle is born again when its life ends, all of them at other moments.

## How it is computed

- **On the card**, with transform feedback as `card.ts`: a program without a picture reads the state (place, age, speed, which life) and writes the next one. The processor sends some numbers and draws nothing by itself.
- **In fixed steps** of 1/60 s, at most four for an image; between two steps the picture goes on along the way. Chance comes from whole numbers (Seed, particle, life), so it is the same on each card.
- **It begins in the middle.** At its first image each particle has lived a part of its life, in 24 coarse steps. So a still picture is never empty, and a reload shows the same picture as the first time. Afterwards it is the same as long as the images come at the same moments and no finger pushes.
- **Not seen, not computed.** After a gap it goes on where it was. A burst that nobody saw is not made up for.
- **Turbulence is the curl of a noise.** Such a flow has no places where it gathers. Two things broke that, and the test found them: straight steps carry a particle out of each whirl, so each step is taken from its middle; and a noise that differs at two opposite walls gathers them there, so with *Stay In Space* it repeats at the walls.
- **A stream keeps its pair for a life.** Which *From* goes to which *To* is written into the particle when it is born. When the number of ends changes nobody jumps over; who loses its end drifts on and fades.
- **`Points`** are written by a second pass, straight into the buffer that *CopyToPoints* reads. So the movements of *MovePoints* work on them as they are. Not shared: the sums of *Wind* and *Swirl* turn a thing around its place, and a particle has none.

## How it is drawn

After the scene, after its water and its blur, before the glow; it reads the depth of the scene. That gives in one step: hidden behind things, soft where a dot meets a surface, soft close to the eye, out of focus with the lens. Fog and water take away as much of a dot as lies before it. A dot smaller than a pixel becomes fainter, not smaller, so it does not flicker.

## Limits, and they are said

- 100,000 at once. Soft dots are not sorted: with *Cover* and very different colours one may see that; with *Light* never.
- Behind glass dots are not seen, and they throw no shadow. Models on `Points` do both.
- On the table's own scene only `Points` work; the dots need a Renderer.
- On a clear background *Cover* leaves a right alpha. *Light* leaves as much alpha as it shines: laid over another picture in the normal way it is darker than drawn at once. Streams over another picture: *Cover*.
- A finger does not find single particles. Only the card knows where they are.
- 16 places each on Come To and Flee From, 16 obstacles. `From` takes the points of a *Scatter*, up to 16,384 of them.

## Done when

- 100,000 soft dots under 1 ms on the owner's card, 5,000 models without a single matrix from the processor. **Measured**, see below.
- Real tests on the software renderer read the card's numbers: born where they should, no clumps, never inside a body or below the floor, drawn to a place and pushed from one, a stream that ends at a moving end, the same after a reload, no heap after a gap. Each has a planted fault that turns it red.
- Node table, help patch, words, skills with two recipes, usage page, contact sheet.

## Measured

27 December 2026, RTX 5090, a window that nobody sees, two runs of 13 and 15 s, `IX_ANGLE=default node packages/ix-draw/test/particles-speed.cjs`. The card's time for the whole picture, with a box and its shadow, in milliseconds: the middle, and in brackets the slowest of 95 in 100. The camera moves.

| | 1920 x 1080 | 3840 x 2160 |
|---|---|---|
| nothing | 0.08 (0.09) | 0.17 (0.18) |
| 100,000 dots | 0.76 (1.42) | 0.62 (0.85) |
| 100,000 large dots | 0.74 (1.15) | 0.93 (1.16) |
| 100,000 in a stream | 0.60 (0.92) | 0.93 (1.48) |
| 16 callers, 16 to flee from, 16 obstacles | 0.69 (0.88) | 1.16 (1.58) |
| 4,000 dots | 0.56 (1.97) | 0.94 (1.23) |
| 5,000 models | 1.19 (1.86) | 1.27 (1.49) |
| 100,000 models | 1.85 (2.27) | 1.92 (2.80) |

The page needs 0.4 to 0.9 ms. Read these numbers with care: 4,000 dots took about as long as 100,000, probably because the card slows its clock when it has little to do. In the other run, with a camera that stands still, 100,000 dots took 0.43 (0.75), and at 4K 1.07 (1.18). So the goal is met in the middle of most runs, not in each image. **Not measured:** other cards, macOS, Linux.

## A place of the scene in the picture: `WorldToScreen`

`WorldToScreen [3D, Camera]` tells where a point of a 3D scene is in the picture, so that a ring or a word of a *Renderer (2D)* stands on an animal.

- **In:** `Points`, `Transform` (an outer one), `Camera` (the same wire as the Renderer has), `Ratio`, `Count` (how many of a Flock, a Scatter or a ParticleSystem, at most 64). **Out:** `At`, `Seen`, `Scale`, `Distance`.
- **The graph counts it,** with the camera of the same image. So a ring on a transform has no delay.
- **What only the page knows** comes back an image or two later, with its speed and its moment, and is carried on to now, at most 0.1 s. A ring then stands 0.04 units beside its particle; without that it was 1.6.
- **It looks only when somebody looks:** the page tells the places as long as their source is in a picture that is drawn.
- `Seen` says that it is before the eye and inside the picture. It does not say whether something stands before it.

## Clear things and the blur

A clear material leaves no depth, so *Blur* of *Effects* took a glassy animal for the wall behind it. `Blur Clear` draws the clear things once more, only their depth and only for the blur (`three-d/clear.ts`). It is off at the start: a large clear thing before all others would set the blur of the whole picture. What one sees through a sharp glassy animal is sharp too; to do that right the scene would have to be drawn in layers. Glass always leaves its own depth.

In a real scene at 3840 x 2160 (nine glassy animals with bones, 164 glassy copies on the `Points` of six ParticleSystems, 900 dots, fog, film look) the card needed 3.5 to 3.7 ms for a whole image: about 1.9 of it for the copies, whose triangles count more than their pixels (the same scene at half the width took as long). `Blur` made it 4.9 ms, `Blur Clear` 5.1. Between two equal runs lay 0.2 ms.
