# A patch that a person can read

The person who opens the piece did not make it. They must see in one look what it is made of, and find the place to change something. A page of 200 small nodes works, and nobody dares to touch it. It needs the app (MCP) or a script: a pasted scene has no patches.

## Plan before the first node

Write two short lists, then build. Tell the person the first one.

1. **The parts:** 5 to 12 things, each named as a visitor would name it ("Night sky", "The boat"), never by its technique ("Maths 2", "Renderer block").
2. **What goes from one to the next:** at most about 6 values for each part. More? Two things were cut in the wrong place, or the values belong together: one cable.

| Rule | How much |
|---|---|
| The first page | 12 to 15 nodes and patches, read from left to right: who is there, what happens, what one sees, where it goes |
| In a patch | about 25 nodes; more: a patch in it |
| Deep | three levels at most |

- **Cut by things or places.** Two parts may give values to each other: a part is only a tidy canvas. Only a real loop between nodes is refused (a `framedelay` ends it, also inside a part). A part with a switch Awake, that a state plays, or with logic, a puck UI or a Feedback of its own, is one thing: no way there and back into it.
- **Cut where few wires cross.** The small maths of a thing goes into the part of that thing, also its `damper`, `map-range` and `transform-3d`.
- **What stays on the first page:** the logic (Automata), pucks, films and pictures one chooses, channels, `renderer-3d`, `table`, `screen`, lamps and sounds.
- **One thing many times is one patch.** Only place, size or colour differ: a list on a pin. Each copy has a memory of its own: `makeForEach`. The same thing at another place: the same block again, never a copy of its nodes.
- **Names on the pins too:** "How dark", "Where the boat is", never "Input 3".

## An example

*A harbour at night: a boat swings, lamps go on when a puck lies there.*

**Before.** 41 nodes on the first page, 63 wires. Six `multiply`, four `sine`, three `damper` without a name between the sky and the boat. The clock has 11 wires. To make the boat slower one tries each `multiply`.

**The plan.**

| Part | Gets | Gives |
|---|---|---|
| Night sky | Time | Entity |
| The boat | Time, How rough | Entity |
| Lamps on the quay | Somebody is here | Entity |
| The eye | How close | Camera |

**After.** 9 nodes on the first page: a clock, a puck, the four parts, `renderer-3d`, `screen`, and a channel "How rough" that the boat, the sound and the wall read. Nine wires. The boat is one double-click away.

```json
[{ "do": "makeParts", "parts": [
  { "name": "Night sky", "nodes": ["stars", "stars_turn", "moon"] },
  { "name": "The boat", "nodes": ["hull", "sail", "swing", "swing_soft", "boat_at"] },
  { "name": "Lamps on the quay", "nodes": ["lamp", "lamp_row", "lamp_glow"] }] }]
```

Nothing changes in the picture: each wire, the order of the layers and the memory of each copy stay. A part that is one from the beginning is better still: `addPart`, then its nodes with `"graph": "block:boat"`.

## Cables

Ten numbers that always go together (the ten of a camera, the colours of a mood) are ten wires for the app, and one for the person. Give their pins the same `"group"`: they are one line on the node, and one thick line between two nodes. A wire from group to group joins all pins of the same name:

```json
[{ "do": "connect", "from": "view.Camera", "to": "boat.Camera" }]
```

Read what the answer calls LEFT OVER: these pins have no wire. `makeBlock` and `makeParts` make the groups by themselves.

## A channel, or a wire?

- **Two parts beside each other:** a wire. One sees where it goes.
- **More than about four parts need the same value** (the hour, the language, how rough it is): a channel with a clear name. Each input follows it, and no wire crosses the page. Few of them: 5 to 10 in a piece.
- What a node writes into a channel is read **one picture later**. So never a place that must lie exactly under a finger or on another thing: that takes a wire. What the logic writes is there at once.

## A piece that is already full

1. `look` first: its parts, and only the number of small nodes. Then `look` at one part at a time.
2. HARD TO READ in an answer names the parts that the app would make. Take them with `makeParts`, or say your own with better names.
3. The page of somebody else: propose the parts first, do not turn their work around while you do something small.
4. Afterwards `check`: no new error, and nothing under DEAD WIRES.

## A wire to a pin that is not there

Never guess the name of a pin. `find` with the name of the node gives them all. A `threshold` has `Above`, and no "Below": the opposite is a `not` behind it. An answer that says NOT WIRED or DEAD WIRES names the nearest pin that is right: repair it before you go on.

**In a script:** never write project.json by hand. Open the folder with `openFolder` of `packages/ix-mcp/bin/folder.ts` and use its `apply`: it refuses a dead wire. End with `node packages/ix-mcp/bin/ix-mcp.ts <folder> --check`.
