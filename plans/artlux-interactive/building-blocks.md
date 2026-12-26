# Building blocks: students assemble, then open, then make

> **Status:** 2026-12-25, the owner said to start coding, with the choices of §9. Owner: *"a canvas where the students have access to blocks that help them build the final experience; inside these blocks we have our patches made of nodes, patches and subpatches like in vvvv"*.
> The drawings: **[building-blocks.html](building-blocks.html)** (double-click a block to enter it).
> Part of [ArtLux Interactive](../artlux-interactive.md). Completes [parts.md](parts.md), which stays true: a block is a node, wires go left to right, content stays outside, the order is in the *Logic*.

## 1. The idea

**One canvas, three depths, one gesture.** Double-click goes in, the path at the top goes back.

| Depth | What one sees | Who works there |
|---|---|---|
| **Experience** | building blocks, films, the *Logic*, the screens | everyone, from the first minute |
| **Block** | its patch: nodes, and patches | who wants to change how it works |
| **Patch in a patch** | nodes, as deep as needed | who builds their own |

- **The Experience is the first page of the canvas we have.** It is not a new place. New is the **Library** beside it, with blocks that work at once.
- **A block, a patch, a subpatch are the same thing**: nodes with a *Patch In* and a *Patch Out*. It is called a **block** when it stands in the Experience, and a **patch** inside another one. So there is one thing to learn, one file format, and any patch can become a block.
- **No "student mode".** Depth is the level: the Library shows building blocks in the Experience, and nodes inside a block. The search finds both everywhere.

### What a student does

1. Drags *Attract*, *Film* and *Quiz* from the Library onto the *Logic*. Each becomes a state.
2. Drags their film onto the block *Film*.
3. Draws the arrows: *Start*, *finished*, *finished*.
4. Presses play. **It runs: about five minutes, without having seen a node** *(to be measured)*.
5. Changes the texts and colours in *Details*.
6. One day opens *Quiz*, sees how it is made, and changes it. The copy is theirs.

## 2. Compared with vvvv

| vvvv | Here |
|---|---|
| patch, and patch in a patch | the same, 20 deep at most; advice: three |
| *IOBox* and pads make the pins | *Patch In*, *Patch Out*: drag a wire to the edge, and the pin exists |
| a node used twice is one definition | the same: change one, both change, and the canvas says *used 2 times*. **Make it its own** separates it |
| select nodes, *Group* | select nodes, `Ctrl+G`: **Make a patch** |
| packages (NuGet) | a **Library**: folders on this PC or of the team |
| help patches | *Try*: every block plays by itself with small examples |
| nothing says in which order things happen | the *Logic*, with a state for each block |

## 3. The first blocks

Neutral: no subject inside. Each has an example text and picture, so that nothing starts empty.

| Shelf | Blocks | Waits for |
|---|---|---|
| **Welcome** | **Attract** moving picture and a call to begin · **Title** large words that come and go | |
| **Tell** | **Film** with fades and titles · **Slides** pictures with words · **Story** pages one turns | a film · pictures |
| **Explore** | **Object** a 3D thing one turns and touches · **Before and after** two pictures and a slider · **Through time** a value over the years | a model · pictures |
| **Play** | **Quiz** question, answers, explanation, score · **Find them all** things to touch, counted | |
| **Mood** | **Living pattern** shaders · **Light mood** strips that breathe or follow the picture | |
| **Controls** | **Menu** · **Dial** · **Language**, around a puck | |

**Small patches**, for the inside: *Soft follow*, *Wait then go*, *Ring of things*, *Text that fades*, *Look around* (camera). They are what subpatches are for, and they teach by being opened.

- Start with **six**: *Attract, Film, Slides, Object, Quiz, Menu*. They are enough for a whole piece. ~~The others follow when students have used these.~~
- **Built since 2026-12-26, before the trial with students (B5):** the other nine, *Title, Story, Before and after, Through time, Find them all, Living pattern, Light mood, Dial, Language*, and the small patch *Words in a language*. What they cannot do yet, because a node or a setting is missing:

  | Block | Missing |
  |---|---|
  | Before and after, Through time, Find them all | *Touchable [2D]* follows the finger (*At*, since 2026-12-26), but only pictures inside the app send one. The table does not show a flat picture, and a screen sends no touch back: on the real outputs nobody can touch these yet. The puck works. |
  | Light mood | Nothing dims or mixes a colour that comes on a wire. So the colour is a *Hue*, not the *Colour* of the other blocks. Nothing makes colours of a picture. So *follow the picture* is a wire to the *LEDStrip*, not a part of the block. |
- **A block is made only of our nodes.** What cannot be built that way shows a node that is missing. No secret code.
- **At most five inputs on the node.** The rest stands in *Details*, under *More*.

## 4. What a block must say about itself

A block of today has pins with a name and a kind. A building block needs more:

| | For |
|---|---|
| for each input: **first value, limits, choices, one sentence** | *Details* shows a slider, a choice or a colour, not an empty field |
| for each input: **main** or **more** | few pins on the node |
| **about**, words to search, shelf | the Library |
| **needs**: a film, a puck, a table, a light | the student sees it before |
| **example** values and small files | *Try*, and no empty start |
| a moving picture of three seconds | the Library. Never on the node: the owner prefers nodes |
| **where it comes from**: library, version | *An update exists*, *Put it back* |

**They fit because they use the same names.** Every block that fills a screen gives `Wall`; the table gets `3D Scene`; the lamps `Light`; every block that ends fires `finished`; the pucks say `Start`, `Next`, `Back`, `Answer 1` to `Answer 4`. The *Logic* gives the outputs of the block that plays, so it is wired to the screens **once**, by itself, when the first block arrives. A block with other names still works; it is wired by hand.

## 5. The Library

One panel at the left of the canvas, opened and closed with `B`.

- **Three sources:** *ArtLux* (comes with the app), *Mine* (this PC), *Team* (a folder everyone reaches). A teacher prepares a *Team* folder for a class.
- **Drag** onto the *Logic*: a state that plays it. Onto the canvas: a block. Onto a wire: between.
- **Try** plays the block in the small view, with its example. Nothing changes in the project.
- **The project takes a copy.** It opens on any PC, and a finished piece never changes behind one's back.
- **An update is offered, never forced:** *see what changes · update · keep mine*. A block one has changed says *changed*, and can be put back.
- **Keep in the Library:** choose *Mine* or *Team*. The app says what is missing: a sentence, an example, an input without a name. Films of the project never go with it, only small examples.
- A block that brings its own code (*ThreeJS*, *Shader*) says so before it is taken from someone else.

## 6. What still lacks

One line at the bottom of the Experience, only when something lacks: **2 things to do · Film needs a film · Quiz: nothing leads to it**. A click goes there. This replaces a manual.

## 7. How it is built

**On disk**, in a library:

```
library/quiz/
  block.json      id, version, about, shelf, needs, made by, licence
  patches/        quiz.json, question.json, card.json    (the format of today)
  look.webp       three seconds
  examples/       a small picture, a text
```

| Piece | Where | What |
|---|---|---|
| Pins that say more | `ix-contracts` `Pin` | `value, min, max, unit, choices, about, more`. All optional: the projects of today stay valid |
| Origin and sheet of a block | `ix-contracts` `Part` | `about, tags, shelf, needs, from { library, id, version }` |
| `Patch In`, `Patch Out`, make a patch, make it its own | `ix-project`, `ix-canvas` | *make a block of these* exists; the second is new |
| Take, compare, update, put back, keep | `ix-project` (pure) | taking copies the block **and every patch in it**, with new ids where needed: what `bring` in `clip.ts` does for a paste |
| Libraries on disk | main process | reads folders and shows what is broken; never runs code to read one |
| Library panel, *Try*, what lacks | `ix-canvas`, app window | *Try* uses the preview of the renderers ([draw.md](draw.md)) |
| The blocks | new package `ix-blocks` | made in the app, saved as files. A test plays each one alone, twice, and with its inputs at both ends |
| Assistants | [mcp.md](mcp.md), the skills | `find` knows the Library: an assistant takes a block before it builds one |

### Steps

| | Result | Done when |
|---|---|---|
| **B1** | pins that say more, sheet, origin; *Make it its own* | all projects of today open unchanged; undo restores everything |
| **B2** | libraries on disk; take, compare, update, put back, keep | 1,000 random blocks go out and come back equal; a damaged library is said and stops nothing |
| **B3** | Library panel, drop on *Logic*, *Try*, what lacks | the five-minute path of §1 passes in a hidden walk, with mouse and touch |
| **B3b** | the cost of a block in *Details* | a block with a pretend cost shows it; measuring costs less than 0.1 ms an image |
| **B4** | the first six blocks and the small patches | each runs alone, together, and is reset when not active |
| **B5** | **one or two real students try it, without help** | where they stop is written down, and changed before more is made |
| **B6** | the other blocks (built, 2026-12-26), help patches, *Team* folder, skill for blocks | |

It waits for the renderers and *Preview* of [draw.md](draw.md), now in work: *Try* and most blocks need them. B1 and B2 do not.

## 8. Instances, copies and speed

A block is a **definition**; each use of it is an **instance** with its own state (time, active step, score).

| | Made by | Changing one |
|---|---|---|
| **Linked** | `Ctrl+D`, or placing a block of *This project* again | changes all; the canvas says *used 2 times* |
| **Separate** | taking it from the Library again, *Make it its own* | changes only that one |

This is a choice about **editing, not speed**: both compute the same nodes. Identical shaders and shapes are shared on the graphics card either way.

- **A block that is not active costs nothing.** A block that no *Automata* plays runs all the time.
- **Many identical things are a list on a pin**, not many blocks: up to 10,000 copies in one instanced mesh.
- **What costs:** each renderer that is seen (a whole picture), each film that plays.
- **Details shows what a block costs** (owner, 2026-12-25): milliseconds of the processor and of the graphics card, with everything inside it, averaged over a second, and only while it is looked at. Not active: *asleep, costs nothing*. Where the card cannot measure, it says so and gives no number.
- **To check:** is one film that plays in two blocks decoded once or twice?

## 8b. The hard points

1. **Too few or too many inputs.** Too few, and every wish means opening the block; too many, and nobody understands it. Rule: main inputs are what a visitor would notice.
2. **"Used 2 times" surprises.** Changing one *Quiz* changes the other. From the Library a new copy each time is safer; `Ctrl+D` in the project keeps them linked, as in vvvv, and says so *(proposed)*.
3. **Updates over changes.** We do not mix two versions of a patch. One keeps mine, or takes the new one, and the old stays in *Mine*.
4. **The *Logic* is the one new idea of the first minute.** If students stop there in B5, the first blocks dropped are joined by an arrow *finished* on their own.
5. **Blocks all look alike**, so pieces will too. Colours and type come from one place, a **Style** of the project that every block reads *(proposed: a few channels, `style/…`)*.

## 9. Chosen (owner, 2026-12-25: "start coding the blocks", after seeing these)

| Question | Choice |
|---|---|
| Name of the first page | **Experience** |
| A block taken twice from the Library | two separate copies |
| The first six blocks | *Attract, Film, Slides, Object, Quiz, Menu* |
| Arrow *finished* drawn by itself between dropped blocks | no, first see students in B5 |
