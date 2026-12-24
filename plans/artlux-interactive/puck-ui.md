# The UI around a puck: freedom for the author, one place for the state

> **Status:** PLAN, 2026-12-24, with the owner's choices of the same day (§13); part of [ArtLux Interactive](../artlux-interactive.md). Nothing is built.
> **Drawings:** [schematics.html](schematics.html#panel), from "Anatomy of a panel" on.

> **State:** [states.md](states.md) has the last word on what is stored, what is computed, and in which order. This page keeps to panels.

## 1. The idea in six lines

1. The UI around a puck is a **panel**. A panel is made of **pages**, and a page holds any number of **elements**: buttons, dials, text, pictures, or your own web code.
2. **Elements remember nothing.** What must be remembered lives in named **variables**: `page`, `district`, `language`…
3. A tap runs a **rule**: *when* this happens, *if* this is true, *do* these things.
4. The screen is always **redrawn from the variables**. A button is lit *because* `choice = A`, not because someone lit it.
5. The story (the [blocks](timeline.md)) stays the boss. Panels **ask** for an exit; they never move the story themselves.
6. **The page is worked out, not ordered:** a short list of conditions, the story first. Steps in an order live in a [*States* node](states.md#7-the-node-states), one per puck.

You are free in how a panel looks and what it does. The state is strict: one place, always visible, always explainable.

## 2. Why not something simpler

| | Freedom | State | Verdict |
|---|---|---|---|
| **Each panel is its own code** (as in the POC) | Total | Hidden inside each script. The app cannot show it, save it or explain it. | Kept only as an escape hatch (§7) |
| **Every page is a block of the story** | Low | One place, but it explodes: 10 pucks with 3 pages each, two on the table, is **405 combinations** | No |
| **A small page machine per puck, shared variables, and the story above** | High | One place, in layers | **Proposed** |

## 3. The four layers of state

Each fact has **one owner and one lifetime**. Most bugs in touch interfaces come from the same fact being kept twice.

| Layer | Examples | Owner | Lives until |
|---|---|---|---|
| **Touch** | finger pressed, dial moving | the table window | the finger lifts |
| **Puck** | current page, language, choice | the app, one set **per puck** | set **per panel**: at lift · N seconds after lift · a new visit |
| **Table** | shared values, steps done, score | the app, **shared** by all pucks | a new visit |
| **Story** | current block, time in the film | the block timeline | an exit is taken |

Three rules between layers:

- **The story is only asked, never forced.** A puck asks for an exit; the current block decides.
- **Everyone may read.** A button can depend on any layer: "visible if the story is in *Explore* and `steps` is 3 or more".
- **Nothing here is written to the project.** The project holds the starting values, and a visitor cannot change them. Changing block does not reset
  variables either, unless a rule says so.

## 4. Variables

| Type | Example | Typical element |
|---|---|---|
| On / off | `sound` | toggle |
| Choice | `choice` = A · B · C | a group of buttons, one lit |
| Number, with limits | `zoom` 0–1 | dial, slider |
| List of things done | `steps` | badges, "3 of 4 done" |

Each is declared once, with a name, a starting value, and a layer (puck or table). Puck variables are
forgotten when their panel says so; each table variable has its own reset moment: the table reset, or **kept** (a total for the day), until the operator or a set hour clears it. A new panel starts with "keep 10 seconds". Then the same variable can:

- light, hide or disable elements,
- be a condition in a rule,
- drive a parameter through a **link**: the three.js scene under the panels first of all, or a light, a sound,
- **move the story**: "when Question is tapped and `steps` is 3 or more, go to *Question*".

## 5. Rules: when, if, do

**Most buttons need no separate rule:** the button itself says what a tap does: *ask* a word, *set, switch or add to* a variable, *send* an event to the 3D scene, *play* a sound ([states-build.md §3](states-build.md)).

One vocabulary for everything: buttons, pucks, zones and timers.

| When | If (optional) | Do (one or several, in order) |
|---|---|---|
| tapped, held | a variable = / > / < | go to page · back |
| puck placed, lifted | the story is in block… | set · toggle · add to a variable |
| dial passes a notch | the other puck is on the table | ask the story for an exit |
| puck enters a zone | | send an event to the three.js scene |
| **a condition becomes true** | | play a sound · OSC · **put what the event carries into a variable** ("part 7 was tapped" → `part` = 7) |
| N seconds without touch | | reset the puck · reset the table |
| a block starts, a block ends (or *my film* does) | | |
| the three.js scene sends an event | | |

**How one event is handled**, always in this order:

1. The event enters a queue. Events are handled **one at a time**, in order, from both pucks.
2. Every rule that matches runs, from top to bottom, and reads the state **as it was before** the event.
3. Their changes are applied, then the story and the *States* take their arrows from the new state ([exact order](states.md#5-the-three-ways-something-changes)).
4. The panels are redrawn from the new state; requests go to the story.
5. The Events log records what happened, or **why nothing did**.

A change caused by a rule may trigger other rules, but only a limited number of times: a loop is stopped and reported, never left to freeze the table.

### The story can say no

A block has a list of exits, and a film block usually lets nobody leave early. So a button that asks for something has honest looks:

| Look | Meaning |
|---|---|
| Normal | will work now |
| Pressed | your finger is on it (drawn at once, by the table itself) |
| Selected | its variable has this value |
| Waiting | asked; the story leaves at the end of the loop |
| Unavailable | this block has no such exit now: dimmed or hidden, you choose |

The app works out *Unavailable* by itself from the exits. Nobody has to author it.

## 6. Layout and look

- **Rings and slots.** Elements sit at an angle and a distance from the puck, in real millimetres. Free placement is possible too.
- **A clear band around the puck**, about 2 cm. Fingers holding the puck touch the glass there and would press buttons by accident.
- **Orientation**, per panel: stays as placed · turns with the puck · faces the nearest side where visitors stand (the default).
- **Near an edge**, the panel slides or folds to the free side. **Near the other puck**, it uses a compact form.
- **Everything is attached to a puck.** Controls follow it and close with it; none is fixed on the table (owner, 2026-12-24).
- **A value shared by both pucks** appears on both, and both controls move together.
- **A style per project** (type, colours, button shapes, pictures), which a panel can override.
- **Buttons at least 18 mm wide.** A starting value, to check on the infrared table during A0.

**Dials turn by difference, not by position.** Turning adds to or removes from the variable. So nothing jumps when a puck is put down at a
random angle, when a page gives the dial another role, or when both pucks control the same value.

**Dials and sliders follow as well as lead.** They always draw the current value, whoever changed it: this puck, the other one, the three.js scene, or a film's light curve.
The visitor sees the ring move, and turning continues from there.

## 7. Three levels of freedom

| Level | For | You do | State handling |
|---|---|---|---|
| **1. Template** | a first result fast | choose "Menu", "Dial", "Quiz", "Story card", then fill in the texts | done for you |
| **2. Panel editor** | almost everything | place elements, make pages, write rules, no code | variables and rules |
| **3. Web element** | what does not exist yet | write HTML or three.js in the project folder | **same variables**, through the same small contract as web scenes |

A web element can be one element on a page or the whole panel. It reads the variables and sends events. It may keep its own animation, but
**anything the story depends on must be a variable**. That is the one restriction, and it is what keeps the Events log and the recovery working.

### One panel for ten pucks

A panel can be fed by a **content table**: one row per puck.

| Puck | Title | Film | Button 1 | Button 2 |
|---|---|---|---|---|
| 1 | Subject 1 | film-a.mp4 | Option A | Option B |
| 2 | Subject 2 | film-b.mp4 | Option C | *(empty: hidden)* |

Design the panel once and write `{title}` where the title goes. Two pucks, or ten, then need one panel and one row each, and someone who never opens the editor
can correct a text. Each puck still has its own page and variables.

Texts have **one column per language**, and `{title}` picks the right one. A film with a voice can have one too.

### One puck, always the same panel

A puck opens the same panel wherever the story is (owner, 2026-12-24). The panel can still **react** to the story, with the tools it already has:

- an element can be visible only in some blocks;
- a page can be shown *during* a block: *page Question is shown during Question*. It works even for a puck placed late;
- buttons the current block cannot take dim by themselves.

So there is one place to look to know what a puck does: its panel.

## 8. Life of a puck

| State | What the visitor sees | What happens |
|---|---|---|
| **Away** | nothing | its variables wait, or are reset, as its panel says |
| **Placed** | the panel opens | "placed" fires once |
| **Active** | the panel follows the puck | taps and turns |
| **Lost** | the panel dims but stays | the feet vanished; a short wait before deciding. No event fires. |
| **Lifted** | the panel closes | "lifted" fires once, after the wait |

**Lost** matters on a 10-point table: a forearm can steal a puck's feet for a moment, and the story must not restart because of it.

## 9. When something goes wrong

- **The table page crashes:** it reopens and redraws itself from the variables, on the same page. This works only because elements remember nothing.
- **The app restarts:** starting values, first block.
- **Nobody touches the table for N seconds:** table reset. The story returns to its first block through its own exits.
- **A deleted block, a missing file:** the button shows as unavailable and a check lists it before opening.

## 10. What the author sees

- **Panel editor:** pages as thumbnails with arrows between them, the page being edited in the middle, element settings on the right.
- **Live state:** every variable with its current value, which you can change by hand to test ("what if `steps` is 3?").
- **Events log:** *tap "Film" on puck 2 · rule 1 · asked for block Film, with puck 2 · accepted*.
- **Replay:** record a real visitor's session and play it back later without the table.
- **Checks:** a page with no way out, a button that does nothing, a variable nobody reads, more than two fingers needed.

## 11. Worked example: a small story table

To show how rules work. Two pucks, each a subject.

Table variables: `time`, `steps`. Puck variables: `language`, `option`, `choice`. The page is worked out. One panel, two rows of content.

| The visitor | Rule | Variables after | The story and the scene |
|---|---|---|---|
| puts puck 1 down | placed → ask for block *Explore* | page *Explore* is shown | *Home* → *Explore*; something opens around the puck |
| turns it a little | link: angle → `time` | `time` changes | the scene follows; so does the dial of puck 2, because `time` is shared |
| taps **Option A** | `option` = on; add 1 to `steps` | the button is lit, step 1 | the scene changes |
| rests a forearm on the glass | none | puck **lost**, then back | the panel dims, then returns; no event |
| taps an object of the scene | event `objectTapped` → add 2 to `steps` | step 2 | a sound |
| taps **Film** | ask for block Film, with this row | page *My film* is shown, because the film is mine | *Film A* starts on the other screen |
| the film ends | end of the film → add 3 to `steps` | step 3: **Question** appears | back to *Explore* |
| taps **Question** | ask for block *Question* | page *Question* is shown on every puck | the answers appear around each puck |

## 12. Where it comes in the steps

- **A3** builds the state core first: variables, the event queue, the log, and puck life. Panels are plain buttons.
- **A4** brings the three.js scene, and links buttons and sliders around each puck to it. Web elements share the same contract.
- **A5** adds pages, rules and templates, then the panel editor, the content table and links. The editor is not optional: artists build the panels, so the
  story table counts as proven only when everything around the scene is made without code.
- The state core has no screen and no GPU, so a script can test it completely, like the POC's detector.

## 13. Decisions (owner, 2026-12-24)

| Question | Decision |
|---|---|
| Who builds the panels | **Artists, without code.** Templates and the panel editor come before web elements. |
| What a lifted puck remembers | **Set per panel**: reset at once · keep N seconds · keep until the table is idle |
| Can the story swap a puck's panel | **No.** A puck always opens the same panel. |
| First piece | **A story table** with two pucks |
| Which way the UI faces | the nearest of the sides where visitors stand, set in the venue. Chosen when the puck lands; it does not flip while sliding. |
