---
name: projection-design
description: Design a projection setup before a job - choose projectors and lenses for a wall or an immersive room, place them, and prove that the light fills every surface evenly and without distortion. Use when asked to light a wall, a floor or a room of screens with projectors, to check a rig that is placed in ArtLux, or to make such a project.
---

# Projection design → a rig that can be hung

The numbers come from the planner (`packages/projection/src/plan.ts`) and the library, never from memory. A plausible plan that
was not calculated fails on site, in front of a crew.

## What a good plan is, in this order

1. **Full.** Every surface is lit to its edges and corners: 100 %, not 99.
2. **No distortion.** Every machine looks square at its surface. Height comes from **lens shift**, never from a tilt or from
   digital keystone, which throws pixels away.
3. **Even pixels.** One machine, one lens, one zoom, one distance for walls AND floor. Two good plans with 3.4 and 3.0 mm are
   worse than one with 3.4 everywhere.
4. **Nothing in the light**: no body in another's beam, 10 cm between machines, lens tips of the floor machines above the
   beams of the wall machines.
5. Then fewest machines, then light, then price.

## Ask, or state as an assumption

Free height **above** the walls (the machines hang there), what may be hung and its weight, daylight or other light in the
room, how near people come to a wall, doors, whether the machines are owned already. Go on with the defaults (300 lux from one
machine on white, pixels of 4 mm at most, lenses 25 cm above the wall) and say that they are yours.

## Do it

```bash
node scripts/plan-room.cjs --width 10 --depth 10 --height 4              # the report, nothing written
node scripts/plan-room.cjs --width 10 --depth 10 --height 4 --film assets/video/room.webm --out examples/x/x.artlux
```

- It tries the candidates and takes the first without faults. With faults it writes nothing: change the height, the light or the
  pixel, and do not edit its numbers by hand.
- `--model` and `--lens` keep it to machines that the person has. A machine that is not in the library: skill `projector-specs`.
- One wall: the assistant's tool `design` with `width`, `height`, `distance`, or `findSetups()`.
- **The film is the room unfolded at one scale** (the report prints each side's place). Never a 16:9 film stretched over sides of
  different shapes. `--shader FILE` puts a shader there instead (pattern: `examples/immersive-room/room.frag`), sharper than a
  film and quick to change. Let its picture run past the edges by one or two pixels: black there is a dark line in every corner. The rest of the
  spare is black: light there falls on the next side and makes a bright line.

## Prove it in the app

1. `npm run dev -- -- "--user-data-dir=<own folder>" "--project=<absolute path>"`, workbench **3D**. Squares and circles in the film must
   look like squares and circles on each side, and go over the corners without a step.
2. Ask the app itself over MCP (Preferences ▸ Assistant): `look {"what":"projectors"}`, then `check {}`. Full means: 100% on each
   screen, one pixel size, "no distortion", no fault. The assistant **only reads**; the project comes from the script.
3. `node scripts/test-projection-plan.cjs` after a change of the planner.

## Tell the person

The number of machines, the model and lens, the free height needed, lux, pixel size, how near to a wall a person can stand before a
shadow falls on it, how much of the lens shift is used (over 90 %: little is left for a mistake in hanging). Say what is not
known: the lumens are the maker's, people always shadow the floor, and nothing was measured on site.
