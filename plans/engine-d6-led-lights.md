# D6 — the rest of the 3D view plan: LED fixtures (and screens) as lights (design, for the owner's review)

**Status:** design, 2026-11-29 — **decided by the owner the same day** (below); D6a built. Parent plan: [engine-optimisation-and-deferred-3d.md](engine-optimisation-and-deferred-3d.md)
§4.4–4.5. The D6 row there is *optional, as decided then*: LED bars as line lights, TAA if SMAA is judged insufficient,
GPU-driven draws if the CPU submits matter. It follows D5, which is done (`f8233f3`, plus the Glow and Projector beams
settings in `baa6ca4`). Branch `feat/e0-engine`. Windows only (the engine is).

## Where this starts

- **The rig lights the room; the pixels do not.** In Rendered the heads are real spotlights, shadowed by the atlas, in
  the froxel haze (D2–D5), and the projectors light the room with their picture (D5d). An LED fixture (pixel tape, a
  batten, a bar) is drawn as glowing discs and lights nothing: a wash of red tape over a stage leaves the floor black,
  and puts nothing in the haze.
- **The data is there every frame.** The 3D view already gets each LED fixture's pixel positions (`Scene.leds`) and
  the composed colours (`raw`, at the packer's offsets) to colour the discs.
- **The light machinery is there.** The spots are a storage buffer (`MAX_LIGHTS` 1024), culled into clusters
  (16 × 9 × 24, up to 128 a cluster, brightest first), and lit by one `one_spot` in the forward pass, the deferred pass,
  the glass and the haze. A spot whose cone is the whole sphere and which has no shadow slot is a point light.

## The three D6 items

| | **D6a — LED fixtures as lights** | TAA | GPU-driven draws |
|---|---|---|---|
| What | each LED fixture cut into short segments; each segment one light at its centre, with its pixels' average colour; in the clusters with the heads | temporal AA in place of SMAA | indirect draws, culling on the GPU |
| Gain | pixel tape lights the floor, the set and the haze in its own colours; chases and gradients move across the room | softer edges, steadier thin lines | fewer CPU submits |
| Evidence it is needed | the owner's D5 brief: "the room lit by the content" | none — SMAA has drawn no complaint, and the editor uses the same SMAA | none — D0 measured 1.1–1.4 ms of CPU a frame with 300 heads |
| Size | ~1 week | ~2 weeks | ~2–3 weeks |

**Recommendation: D6a only.** TAA and GPU-driven draws are each an answer to a problem nobody has reported or measured;
they stay listed, not built.

## D6a, the approach

- **Segments, not pixels.** Tens of thousands of point lights is not the design (§4.4). A fixture is cut into
  segments of about **0.5 m** (at most **8** a fixture); a segment is one light at the centre of its pixels, coloured by
  their average and as bright as their sum. A 1 m bar is two lights; a 5 m run of tape is eight; a single pixel is one.
- **A budget.** At most **256** LED lights a frame, the brightest kept (sorted, the way the heads are), after the heads
  — the heads keep their place in `MAX_LIGHTS` whatever the LEDs do. The lights a frame uses are logged once a second.
- **How bright.** A full-white metre of 60-pixel tape, one metre from a white wall, lights it about mid-grey; a
  **LED light** slider (beside Glow and Projector beams, 0–4, default 1) scales it. The same physics carries them into
  the haze, where a coloured bar glows in the air around it.
- **No shadows.** A segment has no shadow slot (the atlas is the heads'); a bar behind a truss still lights what is
  behind the truss. Soft, wide light from many small sources hides this better than a spot would.
- **Rendered only**, like the projector lights. Shaded is the editor's look and stays as it is.

## An option on top: LED SCREENS as lights (D6b)

The same trick works for a **screen** (a venue mesh or a flat screen showing a surface): its picture averaged over a
small grid of cells (e.g. 4 × 3, from a low mip of the picture the view already has), each cell one light at the cell's
centre in front of the screen, facing out. An LED wall then lights the stage in front of it with its content's colours.
~1 week. A screen is not a pixel bar — it is the bigger visual gain in many venues, and the bigger change in look.

## Questions for the owner

1. **Scope:** D6a only (recommended), D6a + D6b (screens too), or also TAA / GPU-driven draws.
2. **Granularity:** segments of ~0.5 m, at most 8 a fixture, 256 LED lights a frame (recommended) — or finer
   (every ~0.25 m, 16 a fixture, 512 a frame: smoother chases, about twice the lighting cost).
3. **The editor:** stays as it is (recommended — the engine window is where the show is judged, as for D5) — or its
   Rendered view gets LED lights too.
4. **Strength:** a **LED light** slider beside Glow and Projector beams (recommended), or fixed.

> ✅ **Decided by the owner 2026-11-29 — all four recommendations:** D6a only (TAA and GPU-driven draws stay listed, not
> built; screens as lights not now); segments of ~0.5 m, at most 8 a fixture, 256 a frame; the editor unchanged; a LED
> light slider.

> **D6a built (2026-11-29).** `beams::led_lights`: each pixel fixture's pixels cut evenly into ⌈length / 0.5 m⌉ segments
> (1–8), each one light — centre, axis, half length (to half a pitch past its end pixels, so neighbours meet), colour the
> pixels' linear sum × `LED_PIXEL` (0.026: a metre of white 60-pixel tape a metre from a white wall lights it about
> mid-grey) × `scene3D.ledLights`; range where it falls to 0.002 (0.5–15 m); sorted brightest first, at most 256 and never
> more than MAX_LIGHTS − the heads. Appended after the heads in the spot buffer (cone cos −2: omni; no shadow slot; no
> gobo), so the clusters, the deferred pass, the glass, the forward path and the haze all take them unchanged.
> **Points first, then lines.** As points the tape lit the floor as a row of pools and the haze as a row of bulbs; a
> 1 / (d² + r²) softening fixed the air but not the floor 15 cm under the tape. Now each segment is a LINE light
> (`line_light`): the 1 / r² of its elements integrated along it — (atan((h − s) / p) + atan((h + s) / p)) / (2h · p),
> 1 / d² far off, 1 / d beside it — and N·L towards its nearest point: an even strip. **The cluster build** treated every
> light as a cone; an omni light's "cone" dropped every cluster behind its nominal axis — now a sphere of range + half
> length. **test:engine-led-light** (new): two 2 m tapes (red, green) 0.15 m over the floor — the floor before each lit
> in its colour (153 71 34 · 87 144 46 against 45 42 6 far off), the haze above the red one red; LED light 0: 7 7 7.
> Fails on the D5 engine. Guarded. **Noted:** in a dark room with Rendered's minimum haze (0.35) the tapes' glow
> reaches the whole room — the heads' physics, scaled by the slider.
