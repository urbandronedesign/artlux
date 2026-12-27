# Ready blocks for a 3D scene with names, a finger and a puck

## Ready blocks

They are in the library of the app: `addBlock` with their name, or a drag from the Library. None of them knows what the scene is about: they take names and places. `Names` = all names, one on each line; `Places` = a `cons` of the transforms, in the same order. All that takes `Camera` needs the same camera as the `renderer-3d`.

| Block | What it does |
|---|---|
| "Things and actions" | puck: turn for a thing, tap what it does. Gives Thing, Action, Partners, From, To, Now |
| "Tap a thing" | the name of what a finger touches: Name stays, Held only while the finger is there. A shoal too: its points into Shoals, its name into Shoal Names |
| "Streams between names" | From and To become streams of light |
| "Light on the partners" | dark but for them, with rings and names. At of the puck into Keep Clear, or a name may lie under it |
| "Point at it" | ring, name and thread to one thing |
| "Words that make room" | names or sentences beside their things, never on a thing, the puck or each other |
| "Room for the puck" | the picture goes aside while the thing would be under the puck |
| "Who comes next" | another ring of names comes: the same one stays in front, or one it has to do with |
| "Day and night" | one hour moves sun, moon and sky |
| "Way through scales" | a camera from the large to the small |

**An action that is not possible now is never dead.** What the thing cannot do at all is left out of the ring. What it can do at another time (the last column of the table, such as night) has a small sign of a clock, `Other Time` changes it. A tap on it still shows the partners, `Only When` says when, and `Other Time Wanted` fires: wire it to what changes the time.

## Wires in a circle

- A finger chooses: "Held" of "Tap a thing" into "Choose" of "Things and actions".
- The ring gets other names, such as with the scales: Thing through a `framedelay` with `Kind` "List" into "Who comes next", its "Choose" into "Choose". The list goes into "In Ring" of both. Held goes into its "Tapped" and not into the ring.
- The camera goes aside: "Shift X" of "Room for the puck" through a `framedelay` into `Shift X` of the `camera`; `At` of a `world-to-screen` with this camera into its At. Without the `framedelay` the wire is refused.
- Labels by hand: `make-room`. `At`, `Radius`, `Text` and `Size` in, `At` out into `At` of a `text-2d` with the same `Text`, `Size` and `Break`. `Keep Clear` = the puck.
- Several wires into one `cons` count by the place of their source on the canvas: the highest one first, not in the order you sent them. Two lists that belong together, such as places and radii, need their sources in the same order. The inputs of a block are one source: they cannot stand before and after another node in one list.
- A very large thing: `Largest Ring` of "Point at it" keeps its ring small enough beside the puck; its `Radius` goes into Radius of "Room for the puck".
- A sentence for each thing and action: `recipes-words.md`.
