# ForEach and Repeat: frames whose inside runs many times

> **2026-12-26. Built: ForEach and Repeat, steps 1 to 7.** The parts below are the plan. Where the app differs, this list is right:
>
> - The node says `use: 'block:<id>'`. What makes it a frame is the field `region` of its block. There is no `region:<id>`.
> - Limits measured on the card: **32** pictures and **64** *ThreeJS* things in all frames together, not 16 and 32. A *Renderer* in full HD takes about 55 MB, a *Shader* about 12.
> - The mark of an edge offers *carry* only in Repeat. In ForEach it changes between one item and the same for all. A carry that is there in ForEach works.
> - A list that is dropped on an input of a frame that takes one thing is cut up by itself.
> - *ImageFile*, *ModelFile* and *Layer* stay outside too, besides films.
> - Measured in the finished app, 1,000 runs, median of an image, on a PC that also did other work: 5 nodes 5.9 to 8.9 ms (as blocks 8.3 to 12.8), 15 nodes 16.5 to 22.5 ms (as blocks 27.7 to 38.3). So it is far slower than the trial in part 9, and 10,000 nodes x runs take about 10 ms, not 3 to 5.
> - Undo brings a node back, but not what each run remembered in it.
> - Not built: `Break`, `Keep`, a frame in the Library, a press inside a frame in the tool *simulate*. In the running app the tool *now* does not see the single runs and says so.

## 1. In one minute

- **A frame on the canvas.** Its nodes are seen inside it. It is a block that runs many times.
- **ForEach** runs once for each item of a list. Inside one has the item, its number (`Index`) and how many there are (`Count`). Each run has its own memory: 20 fish have 20 *Dampers*.
- **Repeat** runs a chosen number of rounds. Inside one has the number of the round, and what the round before gave.
- **Lists go in at the left edge and are cut up. Results go out at the right edge as a list.**
- **The names are those of vvvv:** ForEach, Repeat, Index, Count, Key.

```
              ┌ ForEach ─────────────────────────────── 12 of 20 ┐
 Places  ═══▶ ┤⋲ Place ──▶ Transform ──▶ Fish ──────────▶ Fish ⋺├ ═══▶ Renderer
 Speeds  ═══▶ ┤⋲ Speed ──▶ LFO ─▶ Damper ─▲                      │
 Paint   ───▶ ┤→ Paint                                            │
              └────────────────────────────────────────────────────┘
```

When is it worth it? A list on a pin already makes copies, and is far cheaper. ForEach is for what a list cannot do: **a memory for each one**, several nodes for each one, a button for each one.

| One wants | Take |
|---|---|
| 10,000 copies that differ in place, size, colour | a list on the pins |
| 200 fish, each with its own soft way | ForEach |
| 12 cards, each can be touched | ForEach |
| a sum, a chain, a branch that grows from the one before | Repeat |

## 2. The decisions

| Question | Decision | Why |
|---|---|---|
| What is a region in the document? | A **block of its own** (`project.blocks`) with a new field `region`. One node `region:<id>` places it. | All edits, undo, files, copying and the Library know blocks already. The inside has a path: `block:<id>`. |
| Not a frame in the same graph? | No. | The evaluator would have to cut the graph into parts by itself, and a wire over the edge would have no pin that says split or whole. |
| What crosses the edge? | Always a **pin**. Dropping a wire over the edge makes it. | One place says how a value goes in. |
| May two nodes show the same region? | No. A copy gets its own inside. | One sees the inside. A change here that also changes there would surprise. For that there are blocks. |
| Who runs it? | **ix-graph alone.** ix-logic sees one ordinary node. | 1,000 runs in the step of the logic cost 1,000 copies of the visit, and its limit is 1,000 runs for the whole project. |
| Lists of different length | The rule of today: **the longest counts, a shorter one begins again.** One empty list: no run. | One rule everywhere (`lists.ts`). |
| Too many | The first ones run. One warning. | It never freezes and never goes black. |

## 3. The document

```ts
// Part (a block)
region?: { kind: 'each' | 'repeat'; size: [number, number] };
// Pin
edge?: 'split' | 'carry';     // absent on an input: whole. Absent on an output: a list of all runs.
```

- **Old projects are not touched**, not one byte. `FORMAT` stays 1.
- **Only a block file with `region` is written with `format: 2`.** An older app then says its present sentence: *"blocks/x.json: it was made by a newer version (format 2, this one reads up to 1). It is left as it is."* It does not open the project half. A silent hole in a piece would be worse.
- **Do not raise the common `FORMAT`.** The saved visit uses it too, and a running show could not go on after an update.
- Checks when a project is read: a region has exactly one node; `size` is finite and has limits; `carry` stands on an input **and** an output of the same name and kind; `split` only on inputs.
- **Reserved names** on the left edge: `Index`, `Count`, `Key`, `start`. A pin of that name is refused with a sentence.

### Edits and undo

| What the person does | Edits | Undo |
|---|---|---|
| Adds a ForEach (empty) | `addBlock` with `region` + `addNode` | 1 step |
| Puts a ForEach **around the chosen nodes** | `wrap()`: as *Make a block* does today, plus `region` | 1 |
| Drags a node over the edge | `moveAcross()`: node, its wires, new pins, old pins away | 1 |
| Clicks a mark on the edge (split, whole) | `setPins` | 1 |
| Drags the corner | `setRegion { size }` | 1 |
| Turns ForEach into Repeat | `setRegion { kind }` | 1 |
| Takes the frame away, keeps the nodes | `dissolve()` | 1 |
| Deletes the frame | `removeNode`; its block goes at the end of the batch | 1, all comes back |

A node that goes over the edge gets a new id and **starts again**: its memory belongs to another run. Films and other running things cannot be moved in at all (part 5).

## 4. The edge

| Mark | Name in the file | Input | Output |
|---|---|---|---|
| cut up | `split` | one item for each run | – |
| arrow | (absent) | the same for all runs | – |
| together | (absent) | – | the results of all runs as a list |
| circle | `carry` | outside: the first value. Inside: what the round before gave | outside: what the last round gave |

**What a new pin becomes.** A list is dropped on the edge: *split*. Anything else: *whole*. While one drags, the hint says "one for each run" or "the same for all". A click on the mark changes it. The kind of the pin does not change with it, so no wire breaks: a split pin outside takes a list of its kind or one value.

**The kind of an item** comes from the input it is dropped on. Is there none, it is a number, and the panel lets one choose, as *GetSlice* does.

### How many runs

1. ForEach: the longest list on the **split** inputs. One value is a list of one. Whole inputs never count.
2. Any split input has an empty list: 0 runs.
3. No split input is wired: 1 run, with the start values.
4. Repeat: only its input `Count`, rounded down, 0 or more. A split input gives item *k*, and begins again when it is shorter.

### An empty list

Lists that go out are empty. A *carry* gives its first value. The frame says **0 runs**, quietly: an empty list is no fault. The nodes inside are dim. With no run to look at, wires inside show nothing.

### What may go in and out

| Kind | In, split | In, whole | Out |
|---|---|---|---|
| number, text, switch, colour, point, transform | yes | yes | a list. A run without a value keeps its place, with 0, "" or off |
| picture (also of a film outside) | yes, a list of pictures | yes | a list of pictures |
| entity, layer, light, material, paint, effect | yes | yes | a list of them. Nothing leaves no hole. For one thing: *Group* after it |
| list | no list in a list. Of a flat list each run takes one item | yes | laid flat, one after the other, in the order of the runs |
| event | – | yes: **every** run hears it. For one run, put a condition inside | see below |
| file (`content`) | no | no | no |
| points of *Scatter* | no, see part 7 | yes | no: *CopyToPoints* takes one set |

**Events that go out.** `Tapped` fires **once per frame**, however many runs fired. Next to it stands the list `Tapped Index`: which runs it was. It is already right in the frame in which the event is heard, and it stays until the next firing. With one event for each run, 1,000 runs could fill the event limit in one frame, and nobody could tell which one spoke.

### Repeat: the round before

A *carry* is one name on both edges. Outside left: the first value. Inside left: what the round before gave. Inside right: what this round gives. Outside right: what the last round gave. ForEach gets it too: it is the same code, and vvvv has it in both.

A *carry* lives in **one frame**. What must last from frame to frame is a *FrameDelay* or *Damper* inside.

**It cannot freeze.** The number of rounds is fixed before the first one, with a hard limit. There is no "until". Later perhaps `Break` (Repeat) and `Keep` (ForEach, to leave items out), as in vvvv; not in these steps.

## 5. What stands inside

| Inside | First version | Why |
|---|---|---|
| all that computes: numbers, lists, texts, *LFO*, *Damper*, *FrameDelay* | yes | |
| shapes, layers, materials, words | yes | part 9: what draws counts more |
| touchable shapes (*Down*, *Which*, *Tapped*) | yes, step 5 | a button for each item |
| blocks without an Automata | yes, step 4 | they run in the frame, not in the logic |
| frames in frames | yes, step 4 | all runs count together |
| *ThreeJS* that gives a thing | yes, **64** at most in all frames | own code for each run; one slow one is 64 slow ones |
| *Renderer*, *Shader*, filters, *ThreeJS* that gives a picture | yes, **32** at most in all frames | each has its own picture: 12 MB (Shader) to 55 MB (Renderer) in 1080p, measured |
| film and picture files, Timeline with films | **no** | a film is loaded outside and goes in as a picture |
| *PictureFolder* | yes, since 2026-12-31 | each run takes another picture by its Index; the folder comes in by an input `Folder` |
| puck interfaces, buttons and dials of the interface | **no** | they have one place on the table |
| Automata, blocks with an Automata | **no** | states belong to the visit |
| outputs (Screen, Table, sound) | **no** | many would fight for one |

"No" is an error on the node in one sentence that says what to do, for example: *"A film cannot stand in ForEach. Put it outside and wire its picture in."* The canvas also refuses the drop, with the same sentence.
Measured on the card, 2026-12-26: 64 of each at once in 1080p kept 60 images a second. Memory is the limit: 64 Renderers took 3.5 GB. A smaller card must hold it too, so 32.

## 6. Runs, memory, saving

- **Who is who.** Without `Key`, a run is its number. Item 5 goes away: the last run ends, and the runs 5, 6, 7… get the values of their neighbours. That is right for a row of like things.
- **With `Key`** (a list of names or numbers) a run belongs to its key. The order changes: each keeps its memory. An item goes away: only its memory goes, at once. It comes back: it starts afresh.
- **Two items with the same key:** the second one runs under "key, 2nd". One warning.
- **`start`** on the left edge fires in the first frame of each run, also when an item comes later. Times inside (*since*) count from there.
- **The block around it starts again:** all runs start again. The memory hangs on the number of the outer run.
- **A changed node** in the editor keeps the memory of the others, as today.

How it is kept:

- A run of a region has a number from 2^40 on, never used twice in a visit. So everything that says "run + node" today (pictures, touches, live values) works on. **To repair:** `chance()` mixes the run with 32 bits; it must use all of the number.
- `FrameState.regions` is new and optional. An old saved visit opens without it.
- The memory of a run is a **row**, one place for each node, and not a name for each node. That is where the speed comes from (part 9), and it makes the saved visit smaller.
- A row carries a mark of the inside it was made for. After an edit, places are moved by node id.
- Only what nodes remember is saved, not the values of all wires. The visit is saved every 2 seconds on stage, so its size counts.

### Events and touch

- An event inside, from node to node, stays inside. A small pure follower in ix-graph hands it on for the next frame, as late as in a block today.
- A picture knows the run and node it came from. A touch comes back with both, so *Down* and *Tapped* reach the right fish.
- `ix-play` takes such a touch before the step of the logic does, which would say "that run has ended".
- A finger that holds an item whose run ends: it lets go. No other item gets it.

## 7. Points on a shape or a model

*Scatter* and *CopyToPoints* were built while this was written ([draw.md](draw.md), "Points on a surface"). **Points are a kind of their own, `points`: a name that only the page can follow.** The graph knows how many were asked for, but no places.

| Wanted | Possible? |
|---|---|
| cut `points` up at the edge | **No.** The wire is refused with one sentence: *"Only the picture knows these places. Run over the number of points, and give the things to CopyToPoints."* |
| **another thing on each point, each with its own memory** | **Yes.** ForEach runs over the *numbers* of the points and gives a list of things. *CopyToPoints* with *Choose: In turn* puts thing *k* on point *k*. |
| another size, turn or colour for each point, with a memory | Yes, the same way: ForEach gives lists of numbers. |
| take `points` in as *whole*, for a node inside | Yes. All runs get all points. |
| compute with the place inside (distance to a hand, size by height) | **No.** *Scatter* gives back the place of **one** point, one frame late, not of all. |
| places the graph makes itself (*GridSpread*, *CircularSpread*, a list of points) | Yes, *split*, like any list. |

```
Scatter ── Points ────────────────────────────────────▶ CopyToPoints ─▶ Renderer
LinearSpread, as many ═══▶ ForEach (own LFO, colour) ═══▶ Entities, In turn
```

**The key.** There the number of a point is **for life**: more *Count* adds at the end, and no other point changes when one goes. So the number of the run is already the right key, and `Key` stays empty. Two limits: another seed or another shape gives other points under the same numbers, and then `start` does not fire; and *Found* can be smaller than *Count*, so some runs work for a point that does not show.

**A trap.** A run that gives no thing leaves no hole in the list, and then all later things move by one point. A thing that shall not show gets size 0. Step 6 puts this in the help patch and tests it.

**Cost.** Each different thing is its own group in *CopyToPoints*, and it goes through all points for each of them (read in the code, not measured). For hundreds of runs on thousands of points, give lists of sizes, turns and colours to **one** thing.

**No way back from the page for all points.** It would be a frame late, two screens could differ, and a saved visit would not play the same again.

## 8. On the canvas

The drawing of all this is not in the repo; it is a picture for the owner. Its parts:

- **Frame:** a head with the name, on the right the run one looks at (`‹ 12 of 20 ›`), and a mark if something is wrong. Left and right edge with the pins. The nodes inside are the real ones and can be worked on in place. Colour only for what is chosen and for faults.
- **Size:** it grows with its nodes. Dragging the corner sets the least size. The neighbours step aside, as they do today.
- **Into the frame:** drag nodes over the edge, or drop a new one inside. The edge lights up. What cannot go in says why. Held with Alt, a node moves over the edge without going in.
- **Wires that cross the edge while a node moves** go on: what came from outside becomes a pin, what is now all inside loses its pin.
- **Choosing** works in one frame at a time. A click on the head chooses the frame. Double-click opens the inside alone, as with a block.
- **Which run one looks at:** the first one, until one steps on or types a number. With `Key` the view follows the item. It is of the editor only: not in the project, not in undo, nothing on stage. A click on a fish in the preview chooses its run.
- **The viewer of a wire** inside shows that run and says so: "run 12 of 20". On the outer side of the edge it shows the list. In Repeat one can step through the rounds.
- **Folded:** the frame can be made small like a node, when one is done with it.

**Finding it.** Shelf *Lists*. Search words: for each, foreach, for loop, loop, repeat, iterate, map, spread, each, many, region. With nodes chosen, *ForEach* in the search goes around them. Keys: **Ctrl+Shift+G** puts ForEach around the chosen nodes. (Ctrl+G stays *Make a block*. Today it does not look at Shift; that is to be repaired first.)

**Copying.** Copy, duplicate, paste, also to another project: the inside comes along and is a new one. **Make a block:** Ctrl+G around a frame, as with any node. **Library:** *Keep* on a frame puts a block around it by itself, so the shelf holds blocks only.

**Faults are said once.** One line for each node and frame, with the first run: *"Damper: Time is not a number. In 37 of 1,000 runs, first in 12."* A click goes to run 12. The text without its numbers is the key, so a changing number does not fill the log.

### The assistant (MCP and chat)

- `makeForEach` and `makeRepeat`: `{ nodes, split: [...], carry: [...] }`, and the marks through `setPins`.
- `look` shows the inside indented under its frame. `find` has the search words above.
- `now` and the try-out name a run: `root/forEach[12]/damper`. Without a number: the first, plus the least, the greatest and how many.
- The brief says when **not** to take it: for simple copies a list on a pin.

## 9. Measured: what a run costs

Node 26, a fast desktop PC (16 cores), graph alone, nothing drawn. One frame is 16.6 ms, and the graph should take a small part of it. Each case ran 5 times 5 seconds, and only while the other work on the PC took less than 40 % of it. Middle value of the 5 runs, in ms; in brackets the lowest and the highest. "Slow" is what 1 of 20 frames goes over.

**Today's evaluator**, each run a block:

| Runs | 5 nodes | slow | 15 nodes | slow |
|---|---|---|---|---|
| 100 | 1.0 (0.8–1.1) | 4.4 | 2.9 (2.4–4.1) | 7.2 |
| 300 | 3.5 (2.6–5.2) | 7.9 | 12.4 (9.5–14.7) | 18.9 |
| 1,000 | **14.2** (12.6–24.8) | 21.4 | **36.5** (33.4–75.4) | 101 |
| 3,000 | 50 (39–85) | 119 | 143 (124–162) | 317 |

**A trial of the plan below**, same nodes, same values:

| Runs | 5 nodes | slow | 15 nodes | slow |
|---|---|---|---|---|
| 100 | 0.11 (0.11–0.12) | 0.2 | 0.48 (0.46–0.53) | 0.8 |
| 300 | 0.35 (0.34–0.39) | 0.6 | 1.4 (1.4–2.2) | 5.7 |
| 1,000 | **1.3** (1.2–2.4) | 6.9 | **7.0** (5.9–9.9) | 16.7 |
| 3,000 | 5.6 (4.4–6.0) | 10.0 | 31 (25–40) | 83 |

**Is the trial right?** For 20 runs over 600 frames its results were equal to today's (after the first frame, whose start it does not copy). It lacks: channels, collecting of faults, live values for all runs, events. The real one will be somewhat slower.

**Why it is faster.** The order of the nodes is already worked out once today, so that is not where the time goes. It goes into names: for each node of each run a text key, several dictionaries built anew in each frame, new objects for the inputs, and comparing old with new. In the trial each run is a row, wires are places in it, and one context serves all.

**What stays:** checking each result (about a quarter of the trial) and tidying up memory, which makes the slow frames. Keeping the input objects from frame to frame was tried too and gained nothing.

**Drawing.** 1,000 runs with a circle each: the list for the page takes about 1.1 ms (0.8–2.0) more. Drawing itself was not measured here.

**The saved visit** with 1,000 runs of 15 nodes, as today: 1.26 MB, 4 to 9 ms to write, every 2 seconds on stage. What the nodes remember is a quarter of it, so only that is saved.

### The limits that follow

| Limit | Number | What happens |
|---|---|---|
| runs of one frame | **1,000** | the first 1,000 run, one warning |
| runs of all frames together, also inside each other | **2,000** | who comes later gets fewer, one warning on that frame |
| nodes × runs, all together | **10,000** | all runs, one warning: "This is heavy" |

10,000 is 1,000 runs of 10 nodes, or 300 runs of 33. The trial takes about 3 to 5 ms for that (between the cases measured). **A PC in a venue may be half as fast.** With today's evaluator the same time is used up by 100 to 300 runs, so step 2 is not a refinement: without it there is no ForEach of 1,000.

## 10. Build steps

ForEach is steps 1 to 6. Repeat is step 7. After each step the tree is whole, and nothing half-done can be reached from the canvas before step 3.

| # | What | Files | Size | Tests |
|---|---|---|---|---|
| 1 | **Document.** `region`, `edge`, checks, format 2 for the file, `setRegion`, `wrap`, `moveAcross`, `dissolve`, own copy on paste, one node per region | ix-contracts `document edits nodes`; ix-project `blocks apply clip check core shape pins files block-files depth loops` | L | old projects byte for byte the same; an older reader gives the sentence; every edit and its undo; wrap then dissolve gives the same graph; paste to another project; broken files refused |
| 2 | **Evaluator.** Plan of the inside worked out once, rows for the runs, count, key, empty, limit, `start`, faults once, saving | ix-graph `evaluate graphs draw size` + new `regions.ts`; `lists` (`chance`) | L | the same patch as blocks and as region gives the same values, 600 frames; key keeps memory when the order changes; shorter and longer again; save and restore in the middle goes on the same; 1,000 broken runs give 1 line; **time in a test with a wide margin** |
| 3 | **Canvas.** Frame with live nodes, edge, marks, size, drag in and out, chosen run, viewers, search, keys | ix-canvas `pane geometry model node viewers search placing values tree inspector clipboard canvas.css` + new `region.tsx` | **L+** | hidden window: wrap, drag in, drag out, resize, undo; pictures looked at; dragging stays smooth with 3 frames and 60 nodes |
| 4 | **Blocks inside, frames in frames** and the common limit | ix-graph; ix-project `depth loops` | M | 3 deep; ring refused; the common limit holds with 50 x 50 |
| 5 | **Events and touch.** Follower, event out with its Index list, touch to the right run | ix-graph `draw` + `regions`; ix-play `index touch`; ix-scene `read stage link` | M | 12 buttons: each finger reaches its own; two in one frame give one event and two numbers; a run that ends lets go; order changes under a finger |
| 6 | **Things that draw,** limits measured on the card. Assistant, docs, help patches, lesson | ix-draw (pictures per run); ix-mcp `edit outline find text settle simulate brief`; ix-chat `brief check`; ix-help; docs | M | 200 fish in the real page; 16 pictures; leave and come back: nothing left in memory; docs guard; blind test of the assistant with 3 wishes |
| 7 | **Repeat** with *carry*: evaluator, circle on the edge, stepping through rounds, help patch | ix-graph `regions`; ix-project; ix-canvas `region`; ix-mcp; ix-help; docs | M | a sum, a chain of transforms; 0 rounds gives the first value; not a number, -1, 1e9 as `Count`; carry in ForEach |

**Docs, in the same commits:** *What a list does* and a new part *Frames* in `docs/INTERACTIVE-NODES.md` (the pins of the frames are generated), `INTERACTIVE-YOUR-NODES.md`, one line in `INTERACTIVE-CHAT.md`. Help patches: *ForEach: 20 fish*, *ForEach: a button for each*, *Repeat: a sum*. Lesson: *From one fish to twenty*.

## 11. Risks

| Risk | How bad | What to do |
|---|---|---|
| **The canvas.** One pane draws one graph today. Now it must draw several, with wires, drops and choosing in each | high: the largest part, and all the present canvas can break | step 3 begins with a change that only prepares it and shows nothing new; the present walks must pass before the frame comes |
| Two ways to compute the same nodes (block and region) drift apart | high | one function computes one node, both call it; the test "the same as blocks" runs over **all** nodes of the library |
| A frame with 1,000 runs next to a heavy scene | medium | a common limit, one warning, and the time of each frame in the numbers of the app |
| Memory given to the wrong run after an edit | medium | mark of the inside in the row; test with edits in the middle |
| Many places know the word `block:` (about 40 files) | medium | one helper answers "is this a region"; a test walks through all of them with a region |
| 1,000 touchable shapes: finding the one under the finger | not measured | step 5 |
| Other hands change lists, drawing nodes and the canvas now | medium | begin a step only on a tree that is green |
