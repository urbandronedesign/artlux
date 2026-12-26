# 2026-12-26: blocks, nodes, touch and film sound in ArtLux Interactive

What went in with this commit, what is proven, and what is not. Branch `feat/interactive`.

## In
| Part | Where to read |
|---|---|
| Library blocks (9 more, and their repairs) | `packages/ix-blocks/README.md` |
| The assistant builds from nodes and settles small mistakes itself | `packages/ix-mcp` |
| 31 texture effects; stronger start values for Sharpen, Grain, Dilate, OilPaint | `docs/INTERACTIVE-NODES.md` |
| 20 small nodes; the old *Switch* is now *Route*, the new *Switch* is as in vvvv | `plans/artlux-interactive/node-gaps.md` |
| *Scatter*, *CopyToPoints*, *MovePoints* on the graphics card; fingers and pucks push the copies (*TouchPlaces*) | `plans/artlux-interactive/draw.md` |
| *AudioPlayer*, *AudioIn*, *VideoIn*; nodes may write channels | `plans/artlux-interactive/channels.md` |
| Touch from every output: *Touches*, *TouchGesture*, *TouchOrbit*, *ModelParts*, *Touchable*; the rule for three fingers or a puck | `plans/artlux-interactive/controls.md`, `scene-contract.md` §6 |
| Sound of films (Sound, Volume, Level on *Timeline*); Blackout also silences | `plans/artlux-interactive/timeline.md` |
| Help: 28 patches repaired, 7 how-to patches, search in Learn | `packages/ix-help/README.md` |
| Example `examples/interactive-orbit` | its README |
| Plans only: ForEach and Repeat (`regions.md`), LiDAR (`lidar.md`) | |

## Not proven
- No real touch glass: all fingers were made up. The way through the native engine has unit tests only.
- No real speakers, camera or microphone. Sound against picture in a hidden window: middle at most 32 ms, single beeps up to 45 ms. The engine and HAP pictures were not measured.
- OilPaint shows little on smooth pictures.
- The local language model was not measured with the version that builds from nodes.

## Not in, still being built
*ForEach* and *Repeat*; four points of the code node (colours, fingers, noise, helpers); the tracking code shared with ArtLux Show.
Before that last one is released, `packages/tracking/test/numbers.ts --old <take>` must run on the PC that holds the venue's recordings.
