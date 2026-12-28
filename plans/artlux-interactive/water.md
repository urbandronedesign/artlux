# Water that is cut open: references

Read on 2026-12-26 for a shader that shows, in one picture, the surface from above, the thin line between water and air, and the inside of the water. "Read" means the page was opened; the others were only found.

## The line between water and air

| Source | What we take | Licence of code |
|---|---|---|
| [Unreal forum: split view](https://forums.unrealengine.com/t/under-water-above-water-split-view-is-this-possible/88081) (read, page 1) | Take the place of each pixel on the near plane, subtract water level and wave height: the sign says air or water. So the line follows the real wave. | none stated: idea only |
| [Crest, underwater](https://crest.readthedocs.io/en/4.16/user/underwater.html) (read) | Underwater is one full-screen pass after the see-through things; a subtle line (meniscus) at the lens; the underside of the surface must be drawn too; portals and volumes for cut water. No formulas. | none stated: idea only |
| [Absorption-based stylized water](https://godotshaders.com/shader/absorption-based-stylized-water/) (read) | Band at an edge: `clamp(depth / -thickness + 1, 0, 1)`; faults of depth-based bending with MSAA | CC0 |
| [Over-under photography](https://dan.org/alert-diver/article/ten-tips-for-stunning-splits/), [big domes](https://www.divephotoguide.com/underwater-photography-special-features/article/big-dome-split-shots-over-unders) (found) | How the real thing looks; a thinner line looks better | pictures are not ours: look only |

## Inside the water

| Source | What we take | Licence of code |
|---|---|---|
| [WaterThreeJS](https://gitee.com/theyn/WaterThreeJS) (README read) | three.js, WebGL2. Order: things below water with depth, then scene, then one pass for absorption and light rays. `T = exp(-(absorb / clarity) * thickness)`, absorb = (0.45, 0.09, 0.04); 28 steps for the rays, weighted with g = 0.72; F0 = 0.02 | MIT |
| [Looking through water](https://catlikecoding.com/unity/tutorials/flow/looking-through-water/) (read) | Depth difference gives fog; the bend is scaled by the depth difference, and samples that land on something in front are thrown away; place samples on whole pixels, else seams | none stated: idea only |
| [GPU Gems, chapter 2](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-2-rendering-water-caustics) (read) | Light net from the slope of the wave and one line-plane cut; weaker far away against flicker; 1.33; 20 to 23 % of the light goes for each metre | all rights reserved: idea only |
| [webgl-water](https://www.github.com/evanw/webgl-water/blob/master/water.js), [how it works](https://medium.com/@evanwallace/rendering-realtime-caustics-in-webgl-2a99a29a0b2c) (found) | Light net from how much rays come together | MIT |

## The surface

| Source | What we take | Licence of code |
|---|---|---|
| [GPU Gems, chapter 1](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models) (read in part) | Pointed waves: steepness `Q / (w * A * number of waves)`, the sum of `Q * w * A` never above 1, else loops; a wave shorter than 2 edges of the net must fade out | all rights reserved: idea only |
| [Stylized water](https://ameye.dev/notes/stylized-water-shader) (read) | Four waves: `k = 2π / length`, `a = steepness / k`, `f = k * (dot(d, xz) - speed * t)`; foam where things stand in the water; no bending of things that stand out of it | none stated: idea only |
| [Snell's window](https://godotshaders.com/shader/snells-window/) (read), [the optics](https://en.wikipedia.org/wiki/Snell%27s_window) (read) | From below: a window of about 97°, outside it a mirror. `step(sqrt(1 - c * c) * 1.333, 1)`, better with a soft edge | CC0 |
| [Single Layer Water](https://dev.epicgames.com/documentation/unreal-engine/single-layer-water-shading-model-in-unreal-engine), [The Technical Art of Sea of Thieves](https://history.siggraph.org/wp-content/uploads/2022/09/2018-Talks-Ang_The-Technical-Art-of-Sea-of-Thieves.pdf) (found) | How large games do it | |

Not opened: Martin Renou's text on caustics (the page refused). No source explains how the body of the line itself is drawn: that part is our own work.

Rule: code is taken only from MIT or CC0 sources, with their notice. From all others we take the idea and write our own.

## What we built (2026-12-26)

Node `Sea` (`packages/ix-draw/src/three-d/sea.ts`, `sea-real.ts`), all own code.

**A step over the finished picture, with depth, and not a material on a body of water.** Each thing gets the colour of the water by its real distance, whatever its material. No see-through layers lie over each other. The picture can be bent at the line. The price: a thing that writes no depth (soft see-through) vanishes where nothing solid is behind it.

- One wave for all: 12 bent waves, the same sums on the processor (boats) and on the card (surface, line, light).
- No repeat from above: small ripples come from one square laid in shuffled six-sided pieces, and wide soft differences of wind and cloud lie over it. A piece of the sea fits again elsewhere by at most 0.10 (limit of the test 0.2).
- Size of a pixel counted from distance and angle. Measured with `dFdx` it gave feathered crests.

**Cost** on an RTX 5090 at 3840x2160, 19:00:13 to 19:00:20, hidden, small test scene, milliseconds of the card for the whole picture:

| Picture | with sea | without |
|---|---|---|
| Front | 1.7 | 0.5 |
| Front and two lenses of 1024 | 2.3 | 0.9 |
| Straight down, 2,500 high | 3.1 | not measured |
| Straight down, 18,000 high | 2.8 | not measured |

From the front the water is about 1.2 ms, inside the wish of 2. Straight down it is probably above it: before the finer net and the longer mirror it was 2.05 and 1.79 in all.

**Not tested:** evening sky, touch on `TouchPlaces` with the sea, a moving `Cut`, memory, a run of days, macOS and Linux, a smaller graphics card.

## Finer waves and laid foam (2026-12-28)

- **Small waves:** a full spectrum on a square of 512 x 512 (about 90,000 waves), added up by a Fourier transform on the card, crests pressed
  together. From [nalu.js](https://github.com/kylemcdonald/nalu.js) (MIT): the transform, how short waves lose their direction, and the sum over
  the small sides of the water in a pixel. nalu.js itself is not taken: it owns the whole picture, wants the camera at least 30 cm above the water, and is flat from
  straight above.
- **Laid foam** (`foam.ts`): FoamRing, Wake, FoamPatch. Each copy is a flat piece on the calm water, drawn into one sheet of half the size that says
  how much foam and how pale. The surface reads it there and tears it into lace. So it works from straight above, where the depth along the look says
  nothing about an upright pile (the old ring needed that), and all copies are one draw.
- The crests use the same lace: the round white spots are gone.
- **Not taken:** foam that finds by itself what stands in the water. It would draw the scene a second time, cut at the water.
- **Cost** of 100 rings at 3840x2160 on an RTX 5090, milliseconds of the card for the whole picture: from the side 3.05 without, 3.11 with; from above 3.16 and 3.21. Not measured on a smaller card, not tried on macOS or Linux.
