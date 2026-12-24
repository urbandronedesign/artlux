# The screens of ArtLux Interactive

> **Status:** PROPOSAL, 2026-12-24, third pass: the room outputs, the mapping and the timelines are in the same drawing. Nothing is built, and nobody has tried it. **The owner has not accepted the five places** ([status.md](status.md) §4): this drawing is there to be criticised. Part of [ArtLux Interactive](../artlux-interactive.md). If it is accepted, it replaces §7 of the plan and the screens in [schematics.html](schematics.html).
> **Drawing you can click:** [ui.html](ui.html). It opens in a browser, without internet. A small model plays the story behind it. The room follows [room.md](room.md), timelines follow [timeline.md](timeline.md) §10.
> State follows [states.md](states.md) and [states-build.md](states-build.md); nodes follow [node-design.md](node-design.md); colours and type are those of [DESIGN-SYSTEM.md](../../docs/DESIGN-SYSTEM.md).

## 1. In short
- **The table never leaves the screen.** It stays on the right, with what is true now and the settings of what you selected.
- **The middle changes. There are five places:**

| Place (French) | Its question | What you make there |
|---|---|---|
| **Story** (Histoire) | What happens, and when? | blocks, exits and their conditions, the tracks inside a block |
| **Pucks** (Pucks) | What does a hand do? | the pages around the pucks, their buttons, the rules |
| **Patch** (Patch) | How does the 3D scene look and move? | nodes and wires |
| **Content** (Contenu) | Which words and files? | every word on the table, in each language; the films |
| **Venue** (Lieu) | Does it run in this room? | every room output, the mapping, the table, changes made in Show. At the bottom of the list: rarely needed |

- **Testing is not a place.** You test at any moment, on the table at the right.
- **Every touch gets a line with a reason,** always visible at the bottom. *Why?* shows that same reason, never another one.
- ***States* open from Now, Pucks, Story and Patch,** without changing place.
- Three full screens stand apart: *Start*, *At the table*, *Open to the public*.
- **Nothing leaves the computer until you say so.** *Preview only* or *Room live* is always written at the top.

**Two words to keep apart.** *3D scene* is the three.js picture. *Block* is a moment of the story. "Scene" alone is never used.

## 2. Three ways to divide the app
We counted changes of place in the 18 tasks of §9. **Our own count, on paper, made before "making *States*" was drawn.**

| | T1–T6 | T7–T12 | T13–T18 | Total |
|---|---|---|---|---|
| **A. Five places, table always there** | 2 0 0 0 1 2 | 2 1 1 0 0 1 | 1 0 1 1 0 0 | **13** |
| **B. One canvas, you go into things** | 2 0 0 0 2 2 | 2 2 1 0 0 1 | 1 0 1 1 0 2 | **17** |
| **C. The plan's four: Story, Table, Panels, Venue** | 3 3 2 1 2 3 | 2 2 2 1 1 1 | 1 0 1 2 0 2 | **29** |

**The permanent table gives most of the gain.** A and B are close: four changes is not a proof. **We propose A.** A page or a patch is used by several blocks: it is not *inside* one, as B would show it. We keep B's one gesture: a block opens its tracks, *States* open their table, a timeline opens in the drawer.

**What A does worst:** never the patch and a page together in the middle. And the table takes 400 points from the patch.

## 3. The window
```
 places   │ the story, small: where we are     │ TABLE   Finger / Select
          ├────────────────────────────────────┤ pucks 1 2 · New visit · Skip
          │ the place                          ├────────────────────────
          │                                    │ THE ROOM  one small picture per output
          │                                    │ NOW
          │ Claude proposes…        Yes · No   ├────────────────────────
 Venue    ├────────────────────────────────────┤ SELECTED
 Open     │ Events · Check · Recordings · Timeline
 ─────────┴────────────────────────────────────┴────────────────────────
 last event, and its reason
```

- Middle and table column: 1308 and 560 at 1920 × 1080; 988 and 400 at 1440 × 900; 914 and 400 at 1366 × 768.
- **When space is short,** *Selected* scrolls first. *The room* is one thin row; open, it says for each output what plays and why. Under 1000 points of height, *Now* closes while the room is open. **Never hidden:** the table, the last event. No text under 10 points, also when the patch is fitted.
- **The table has two views.** In 400 points, a real 40 mm button is 10 points: too small to click. So **Close** follows the pucks, at about 1 point per mm, and **Whole** shows all of it.
- **Second monitor:** later. Our windows never open on the touch table.

### At the table
You stand, one hand on the puck. The desk screen becomes a large view, readable from 2 m: the block, the states, the last touch and **one setting in hand**. Arrows change it. `B` gives back the value from **before tuning started**, not one step. `N` asks before a new visit. Nothing of this is drawn on the table.

## 4. One selection, two ways to click
- **One thing is selected in the whole app.** Teal ring. What is linked to it has a dashed ring, in every view.
- **Selecting never changes the place.** Double-click, or a button of the card, goes there.
- On the table, a click means one of two things:
  - **Finger** (at rest): a visitor's finger. The wheel turns a puck.
  - **Select** (or `Alt` held, or a right-click): "show me this".
- **Pucks stay down** until you lift them, also after *New visit*. They are then *asleep*: a touch, or a turn of 10°, wakes one. That first touch does nothing else.
- **Three kinds of change, never mixed:** the piece (Undo) · a test value, *set by hand*, cleared by *New visit* · the room (always asked first).

## 5. The screens
- **Story.** The current block is amber. **An exit can be selected:** its card says when, if, where and how. Below, **one line per room output**, also when nothing plays (*empty: rest*), then the *States* that run during it. **+ Block** always asks for an arrow, so a new block has a way in and a way out.
- **Pucks.** The pages, **in the order they are tried**: the first true one wins. Beside them, the panel, then **every rule that applies on this page, whatever starts it**: a tap, a state, a part of the 3D scene, the end of a film.
- **Patch.** As in [node-design.md](node-design.md). A closed *States* node shows its states, one value per puck; a closed *Timeline* shows its tracks and its heads.
- **Content.** One line per text, one column per language. A missing or too long text is said there and in *Check*. A film brings its sound and its length. *Content only* hides everything else, keys too.
- **Venue.** The room, output by output; the machines and what we really know of them; *Map…*; *+ Output*; the table; what changed in Show, with the uses it breaks.

### The room
- **An output is one name with one content:** Back wall, Column, Box, Side screen, Strip left, Lamps, Head 1, Room sound. The first three are three objects lit by **one** projector.
- **Who wins, on the card of an output.** Four levels, the winner marked: 1 a hand (*Room light* in the patch) · 2 the line of the block · 3 what runs behind · 4 rest. A test by hand and *Blackout* are above them.
- In the example, the light on Strip left follows the turn of puck 1, in Explore and Question. During Film the strip follows the lower edge of the back wall.
- **Honest words.** A screen is *connected*. A strip or a lamp is *sending*: it never answers. Only its box does.
- **Send to the room** asks first and lists what will light up. *Test* and *Identify* are for each output.

### Mapping one projector on several objects
- A list, front first. Each object has *Corners*, *Curve* (16 points), *Mask*, *Overlap*. *Aim* and *Match* are for the whole projector.
- **The picture is what the block plays, or a test picture.** One menu chooses, and a line above the picture always says which. You choose the content in Story, never here.
- Mapping has **its own Undo**, apart from the piece. *Hold* keeps the story in its block while you work.
- In public, mapping and tests are locked.

### Timelines of the patch
- One value, one colour and one event track. Drag a key; double-click adds one. **Moved by** playing (once, in a loop, there and back) or by a value: then the turn of the puck moves the head, both ways.
- **Several run at once.** *Ring* has one head per puck and starts when that puck's choice is confirmed. *Unfold* has one head for the table and stops with its state. *Now* gives the place and the time left of each.

### A button: its whole chain on one card
- **When tapped:** one or more of *ask a word · set · switch · add to · send to the 3D scene · play a sound*.
- **Waits for it:** who takes this word, and whether it is open now. **Why?** for puck 1 or 2: tried, not done.
- **The condition lives on the exit only.** The card reads it there, with a link. "Unavailable" is worked out, never written.
- If a change leaves a block with no way in, the card and *Check* say so at once.

### A condition is a sentence
*Who · what · is · value*, with *all of these* or *any of these*, and *for N s* on an arrow. **Each line has a tick or a cross and its value now, for each puck.** The same editor serves a page, an arrow and an exit. On an arrow, a condition already true on arrival does not count, unless ticked.

### Making *States*
1. **+ States**, in Story, Pucks or Patch. Choose *Steps*, *Question*, *Closes by itself* or *Empty*; the table or each puck; always or some blocks; coming back: start again or continue. *Question* also makes its two pages and its button.
2. It opens **as a table**: state, leaves when, if, goes to, page shown. The active state is amber, with whose it is. *Boxes* shows the same machine with arrows; in the drawing you change it in the table.
3. **Try it** under the table: "puck 1 asks *quiz*", "20 s later". *Try an event*, above the table picture, does the same from anywhere.

A plain on or off is a variable: *switch*, on a button. The window says so.

### Now: about six machines at the same time
- **One line per machine and per timeline, one column per puck, and what comes next:** *Confirm, puck 2: ● Asked 4 s, Closed in 6 s*. What is stopped is listed with the block it runs in. Above four machines in one block, *Check* warns.
- **Option and answer are two variables.** One hid the other before.

### Events: "why did nothing happen?"
Time, taken or refused, what, why. A click opens each machine the event reached, with its own reason: *Confirm, puck 2: no, in Asked it waits for: asked option; after 10 s*. *Puck 1: not concerned*.

### Check: what stops, what warns
- **Stops the opening:** content on an output that was **removed** from the venue. It stays in the list after *Keep my copy*.
- **Warns:** a machine that is **unplugged** (the piece goes on, nothing moves to another screen), a text missing or too long, a block nothing leads to, a state with no way out ("It is wanted" closes it), a word nobody waits for, a venue changed in Show.
- Each line has a button that goes **to the exact box**.

### Claude in the piece
- A sign in the top bar: on or off. A click says what Claude may do. **Always off in public.**
- At rest Claude **proposes**: one line, with *Show*, *Yes*, *No*.
- Each change is a line *by Claude*, with *Show* and *Undo*. **Undo says what it takes back before the click,** also when your later change would be lost.

### Open to the public
For someone who did not make the piece. One sentence, one sign, one colour: *All is well*, *It came back by itself*, *It needs you*, *The restart did not work* (with the person to call), *Closed for tonight*. One line per output, with *Identify*. When the table stops, the text says that the wall goes on. The author returns with a code. **It needs a screen that visitors do not see.**

## 6. The first minutes
- **Start shows kits that run,** never an empty window. Opening one makes a copy, with the current block selected.
- English and French, chosen on the first screen. What is dashed is not in the drawing.

| English | French | Meaning |
|---|---|---|
| block · exit | bloc · sortie | one moment of the story · what leaves it |
| page | page | one face of what surrounds a puck |
| word, to ask | mot, demander | what a tap asks; who waits for it may move |
| rule · variable | règle · variable | when, if, do · one value the app remembers |
| States, state | États, état | a small machine; where it is |
| patch, node | patch, nœud | how the 3D scene is wired; one piece |
| room output · mapping | sortie de la salle · mapping | what a block can play on · how a picture fits an object |
| venue · visit | lieu · visite | the room · from the first puck to the return Home |

## 7. Keys and undo
- **Same as Show:** `Space` play, `Ctrl+Z`, `Ctrl+S`, `F` fit, `Esc` back, `Ctrl+T` the drawer. **New:** `Ctrl+1` to `5` the places, `Alt` held to select.
- **Undo** covers the piece, not the tests, and always says what it takes back. On *Map…*, `Ctrl+Z` undoes the mapping; arrows move a point by 1 pixel, with `Shift` by 10, and `Tab` takes the next point. In the drawing, `Space` and `Ctrl+S` do nothing.

## 8. What the drawing does not do
Recordings are only a list. No node can be added, no wire drawn, no arrow drawn by hand. Dials, sliders and pictures cannot be added to a page. One new block at most. French covers the places and the public screens. No timeline can be added, and only those two exist. **Two clocks:** the story moves one second per gesture; timelines and pictures move in real time. Nothing is sent to any machine. Projector 2 is only a name.

## 9. The 18 tasks, actions counted
*Drawing* = done in ui.html with real mouse events, by a script. It proves the path exists, **not that a person finds it.** *Paper* = counted by reading.

| Task | Actions | How |
|---|---|---|
| T1 First piece from a kit: change a film, a number, undo | 8 | drawing |
| T2 Change what a tap does, and try it | **3** (was 4) | drawing |
| T3 Why did nothing happen? | **1**; 2 without tapping | drawing |
| T4 Two pucks with a mouse | 3 | drawing |
| T5 Another page during one block, **from nothing** | **9**: 5 to make, 4 to play and leave. Its words: 2 more | drawing |
| T6 A small sequence for each puck, **from nothing** | ready-made **5**: 2 to make, 3 to play. Empty **18**: 16 and 2 | drawing |
| T7 Tune while touching the real table | 4 | paper |
| T8 One film per puck | 5 | paper |
| T9 Correct a text, see it in two languages | 5 | drawing |
| T10 Test the ending | 3 | drawing |
| T11 Replay a real visit | 6 | paper |
| T12 Move to the real room | 8 or more | paper |
| T13 The venue changed in Show | 4 | drawing |
| T14 The table picture stopped: restart | 2 | drawing |
| T15 A class shares one table | 4 | paper |
| T16 A node of my own | 4, and the code | paper |
| T17 Open, watch, close | 0, then 2 | paper |
| T18 Add a block, and try it | **3** (was 6) | drawing |

| New: a corner of an object, from anywhere | **3** | drawing |
| New: one more object, with a film on it | **6** | drawing |
| New: replace a removed output, from *Check* | 2 | paper |

**The worst:** *States* from an empty one (16 actions for two states), then **T12**, **T7** and **T11**. So ready-made ones matter.

## 10. The ten checks
| # | Check | Result |
|---|---|---|
| 1 | Reason of a dead tap in 2 actions, every tap in the log | **Partly.** 1 action. A touch the table itself drops (the 11th) cannot be logged. |
| 2 | From a button to its rule in 2 actions, 1 more to try | **Yes:** 1 to see it, 1 to change it, 1 to try. |
| 3 | A new user changes something in 5 minutes | **Not known** |
| 4 | Two pucks, one value turned: 4 actions | **Yes,** 3. Dragging a puck is not drawn. |
| 5 | Start at any block with chosen values: 3 actions | **Partly.** One more action per value. |
| 6 | State of each puck with 0 actions, within 100 ms | **Yes** for reading. Speed not known. |
| 7 | A tuned value is felt within 100 ms, no restart | **Not known** before A4 |
| 8 | A text person fixes a sentence in 2 minutes, breaks nothing | **Probable.** Not timed. |
| 9 | From a venue change to what it breaks: 1 action | **Yes** |
| 10 | Picture back in 30 s, "is it fine?" in 5 s, restart in 2 | Restart **yes**. The rest **not known**. |

## 11. To decide
| Question | Proposal |
|---|---|
| Five places? | Yes. Go to B if people look for things inside a block. |
| At rest, *Finger* or *Select*? | *Finger*. Turn it round if two people of five get it wrong. |
| Where does the operator look? | A small monitor outside the room. The plan has none. |
| Removed output stops, unplugged machine warns? | Yes. The first is a mistake in the piece, the second can come back alone. |
| Undo of a Claude change under your own later change? | Allowed, and it says what you lose. |
| Name of the second place? | *Pucks*. *Panels* says less to a new person. |

## 12. Try it before any code
**Five people, half an hour each:** two students, one artist who writes three.js, one who writes texts, one who opens exhibitions. Not the owner, not us. Tasks **T2, T3, T5, T6, T10, T18**; T9 for the text person, T14 for the one who opens. Say the goal, never the name of a button. Note the **first click**. **Two of five go wrong at the same spot: we change it before code.**

## 13. What each step needs
| Step | Screens |
|---|---|
| **S3** | Patch, with the table column; *Timeline* in the drawer; *States* as a table, then boxes and arrows |
| **A2** | Story with one line per output, *Play from here*, Venue with *The room*, *Preview only*, *Map…* (steps: room.md), Start |
| **A3** | *Now* with every machine and what comes next, Events with reasons, *Try an event*, New visit, Skip |
| **A4** | *At the table*, errors of a 3D scene |
| **A5** | Pucks, Content, *Content only*, Check, the sentence editor, ready-made *States*, *Why?* on a button |
| **A7** | *Open to the public*, recovery, start by itself |

A place appears in the list only when it works. Claude's part follows [mcp.md](mcp.md) §10.

## 14. What does not agree in the plan today
- **Plan §7** has a *Table* place, and no place for the patch.
- **"Scene"** alone is still written in other pages, and the node *Scene out* keeps its name ([nodes.md](nodes.md) decides).
- **states-build.md §3.3** calls a ready-made one *Question*. A block of the example has the same name, so the drawing names the result *Quiz*.
- **node-design.md** describes one active row in a closed node. With "each puck", two rows can be active.
- **timeline.md §6 and node-design.md §6** make a film block as wide as it is long. Here all blocks have one size.
- **Picture** is not in version 1. A person on the first day will look for it.
- **room.md** §1 judges the drawing as it was before this pass.
- **room.md** says a missing screen warns. A *removed* output is another case: here it stops.
- **Pull apart** is not in version 1 ([nodes.md](nodes.md)). So the example of timeline.md becomes a part that changes size.
