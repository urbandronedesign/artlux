# Big patches that a person can read

Status: a study and a proof on a copy of one large project. Nothing in the app is built from this plan yet, except cables, which another round builds now.

## What the owner wants

One canvas. First the blocks, then the logic between them. Content and outputs stand outside the blocks. A block is a patch that can be opened and changed. Left to right. About 12 to 15 parts on the first page, about 25 nodes inside a part, at most 3 levels. Few words, no new colour. A person who never saw the project can say what it does.

## What was measured

The first page of the project: 247 nodes, 580 wires.

| What | Count |
|---|---|
| Small maths (Map, Multiply, Lerp, Add, Choose …) | 127 |
| Blocks / memory nodes / picture layers / channel nodes | 29 / 22 / 18 / 17 |
| Wires between two maths nodes | 108 |
| Wires between two different kinds of node | 379 |
| Most wires out of one node / into one node | 30 / 40 |
| The same chain made three times, once for each puck | 17 sets |

Why it cannot be read: half the page is small maths with no name a visitor would know, and the few big blocks have 20 to 40 pins each.

The biggest block has 893 nodes: 697 small maths, 93 picture layers, 46 model files. Its names repeat by kind of animal. A cut would be one patch for each kind, and inside it a ForEach over the single animals. This was not tried.

## What works today

| Need | Today |
|---|---|
| Make a patch of chosen nodes | `Ctrl+G` (`ix-canvas/src/canvas.tsx:305`, `ix-project/src/clip.ts:269`) |
| A frame that runs many times | `Ctrl+Shift+G` |
| Open a patch, go back | double-click its title, `Esc` (`canvas.tsx:315`) |
| The tree of parts | the Tree page (`ix-canvas/src/tree.tsx`) |
| Live values | on the rows of a node (`node.tsx:118-124`); a wire under the pointer is marked (`pane.tsx:499`) |
| Values without wires | channels |
| Far away view | node bodies are hidden (`camera.ts:36`) |

Missing: Tidy, one cable for several values, an Automata that closes, readable pin names, "What makes this?".

## What the proof showed

A script of our own made patches with the app's own `extractBlock`, then renamed pins and placed nodes.

| | Before | After |
|---|---|---|
| Nodes on the first page (without notes) | 247 | 15 |
| Wires on the first page | 580 | 47 |
| Cables on the first page, one for each pair of parts | – | 19 |

Not reached, and why:

- **Fewer than 40 wires**: 47. With cables closed it is 19.
- **About 8 inputs and 8 outputs for each part**: on the first page yes with cables closed. Inside the biggest part, one input side still has 16 lines.
- **At most about 20 pins with every cable open**: no. A search over many ways to cut found about 100 wires between parts however they are grouped. This needs other blocks (lists or records on one pin), not another cut.
- With every cable open the parts still have up to 99 pins.

### Channels

A channel written by a node is read **one picture later** (`ix-graph/src/graphs.ts:68`). So a computed value cannot move to a channel without changing what the piece does. Channels written by an Automata are already used and read inside the parts. No new channel was added.

### Cables

Pins of a patch get a group name (`Pin.group`). A closed group is one pin with a count; its wires are drawn as one thicker line. Nothing changes in how the piece runs. Names: by neighbour, or by subject where a value goes to many places. A group of one neighbour must be proposed by the app; a group by subject needs a person or an assistant.

## Cut by places (second and third cut of the biggest part)

The biggest part was cut again into six parts, left to right: pucks, camera route, close view, light, topics, picture and sound, plus one delay. The on/off switches went into the picture part, the only one that uses them. No wire changed.

Lines seen on each part, with cables closed:

| Part | Inputs (pins → lines) | Outputs (pins → lines) |
|---|---|---|
| Pucks | 0 | 27 → 8 |
| Camera route | 8 → 2 | 60 → 7 |
| Close view | 33 → 7 | 33 → 5 |
| Light | 8 → 5 | 2 → 2 |
| Topics | 24 → 7 | 22 → 4 |
| Picture and sound | 93 → 16 | 6 → 6 |

Outputs that go to several places were named by subject by hand. The canvas proposal names the rest.

That page still has 186 wires, drawn as about 77 lines. It is a row of parts now, but not yet a page one understands at a look.

### Why not one patch for each place of the visit (solved by step 8)

A patch was computed as **one node**, so two patches could not feed each other. In this piece the places do: the first place takes the travel time from the camera route, and the camera route takes "how far we have gone" from that place.

**Now** (step 8, built): a simple patch only tidies the canvas. The rule, in one function (`ix-contracts/src/patches.ts`, used by the runtime and by the check):

- A patch stays **one thing** when it is a frame (ForEach, Repeat), has a switch input `Awake`, has logic, a puck UI or a Feedback **of its own**, is played by a state, or stands inside a frame.
- Every other patch counts as if its nodes stood on the page. Only a real loop between nodes is refused. A FrameDelay inside a patch breaks a loop.
- Patches that do not feed each other are computed exactly as before. Only patches in a ring of patches are computed pin by pin.

The two delay nodes on the first page may now move into their patch (not done).

### Cut by places, built and compared

A second copy of the piece (`project-3d-places`) has the biggest part cut by places: pucks, journey, boat, species, light, under water, reef and fish, 3D scene, table picture, map. Every node gives the same values as in the cut by function, in every picture of four scripted runs.

| The page of the biggest part | By function | By place |
|---|---|---|
| Parts (and nodes) on it | 7 | 11 |
| Wires | 186 | 199 |
| Lines, with cables closed | 64 | 88 |
| Pairs of parts that are joined | 13 | 33 |
| Most lines on one side of a part | 16 | 14 |
| First page: nodes, wires | 15, 47 | 15, 47 |
| Depth | 3 | 3 |

**By place is harder to read.** The names are the ones a visitor would use, but lines go forward and back between nearly all parts, and the parts cannot stand left to right in one order. By function reads better; by place helps only to find a thing. A part by place reads well only if the shared values (pucks, camera route, light) come by a few cables, and here they do not.

### X and Y as points

14 pairs of X and Y cross between parts. Point Join and Point Split would save 14 wires of about 200 and add 28 nodes. Not done: cables already draw them as one line.

## Faults found in "Make a patch"

These must be repaired before the app can split anything by itself.

1. New pins are named after the input they go to (`A`, `A 2`, `Input`). Name them after the node the value comes from.
2. An outside wire into a pin called `Awake` makes a patch input `Awake`: **the whole patch then sleeps**.
3. The order of several wires into one input can change. The order of layers changes with it.
4. A broken wire is dropped without a word.
5. A patch counts as one node in the loop check, so a `FrameDelay` inside it no longer breaks a loop. Delays must stay on the page where the loop is.

## How Tidy works

1. Columns from left to right: a node stands right of what feeds it. A wire that is read one picture later does not count.
2. Inside a column, nodes are ordered to cross few wires.
3. What feeds one input with several wires keeps its top to bottom order, because that order is meaning.
4. Nodes a person placed by hand stay, unless the person asks to tidy all.
5. State boxes of an Automata are spaced by their width. Where a state is drawn changes nothing.
6. One undo step. Tidy changes places only, never wires or values.

Tidy alone is not enough: 580 tidy wires are still a carpet. First split, then tidy.

## How "Split into patches" chooses

1. It proposes; the person accepts, renames or moves. Never silent.
2. Cut where few wires cross. A node that serves one part goes into that part. Small maths goes to the side where the result is used.
3. Never: a loop between patches, an `Awake` pin, an output or a puck menu inside a patch, a changed wire order.
4. A patch name comes from a frame or note around the nodes, else from its most used block. The person corrects it.
5. It does not make ForEach by itself: that changes memory and order.

## By hand, today

Drag a box around nodes. `Ctrl+G`. Type the name in the panel on the right. Double-click the title to look inside, `Esc` to go back. Put a note above each row: a title and one sentence.

## When an assistant builds

The instructions of the assistant tools are full (2297 of 2300 characters, `ix-mcp/test/tools.test.ts:31`). So the rule goes into the **check**, not into the instructions: "This page has more than 40 wires" or "This patch has more than 25 nodes", with the words "make patches". The assistant already reads the answer of the check. A new edit "make a patch of these nodes" uses the same repaired function as `Ctrl+G`. One short line in a skill, only after something else is taken out.

## The proposal of 26 December, checked

| Idea | Verdict |
|---|---|
| Tidy | Yes, but after splitting |
| Named groups by meaning | Not alone: parts by theme can have 40 pins. Cut by wires, name by meaning |
| About 25 nodes on a page | Good as a warning. Pins and wires matter more |
| Repeated nodes become one ForEach block | By hand only, with a proof that values stay |
| Long wires become named labels | Only as drawing. Channels would add delay |
| "What makes this?" | Keep. It does not depend on the rest |

## Beside vvvv

vvvv also has patches in patches, names on patches and pins, and can carry several values in one link. From memory and our plans; not checked against vvvv itself.

## What is measured

Nodes and wires on each page, pins of each patch open and closed, depth, and: the same inputs give the same values in every picture, for every node.

## Steps

| Step | What | Test |
|---|---|---|
| 1 | Cables (built) | same values; a closed and an open group show the same wires |
| 2 | Repair "Make a patch" | each fault above has a test; same values before and after |
| 3 | An Automata can be closed to one node | arrows and pins survive; same values |
| 4 | Tidy | only places change; undo gives the old file; wire order kept |
| 5 | Check warnings and the assistant edit | answers stay inside their size limits |
| 6 | Split into patches, as a proposal | no loop, no `Awake`; same values on the test projects |
| 7 | "What makes this?" | a click in the picture lights the right nodes |
| 8 | Order nodes through patch walls, so places can be patches (built) | same values; no new delay |

## Risks

- A split that changes a value by one picture is not seen by eye. Every split needs the value comparison.
- Cables hide wires: an open state must always be one click away.
- Automatic names can be wrong and then mislead. Keep them easy to change.

## Questions for the owner

1. First page: Automata closed (small) or open, as the normal view?
2. May a value arrive one picture late where nobody can see it? It would allow more channels and fewer wires.
3. Which cut does the piece keep: by function, or by place? (Step 8 is built; see the two numbers above.)
4. Two switches in the original project never turn off (a wire starts at an output that is not there). Repair it in the original too?
