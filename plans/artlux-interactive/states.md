# The state system: one story, a few facts, and small machines

> **Status:** PLAN, 2026-12-24, agreed by the owner after a challenge of the first version. Nothing is built. Details marked *(proposed)* and §10 are not decided.
> **Drawing:** [schematics.html](schematics.html#states). Part of [ArtLux Interactive](../artlux-interactive.md).
> **Older model.** What the logic does exactly is now in [build.md §4](build.md); the author's view is in [parts.md](parts.md). This page keeps the reasons. [puck-ui.md](puck-ui.md) explains panels, [timeline.md](timeline.md) explains blocks, [nodes.md](nodes.md) lists the nodes. **[states-build.md](states-build.md)** says how an author uses it with few steps, and how to build and test it.

## 1. In short

1. **Store very little, work out the rest.** A page, a lit button or a picture on the table is computed from what is stored. So it cannot be late or wrong.
2. **The story is a state machine**, one for the room. Its states are the blocks and its arrows are the exits.
3. **Many small machines run at the same time**, in *States* nodes: one for each puck, and others that belong to the scene we are in (owner, 2026-12-24).
4. Both are drawn the same way, with **boxes and arrows**. You learn it once.
5. Nobody moves a machine from outside. **You ask a word, and each machine that waits for it decides.**

## 2. What is stored

| | Examples | Who changes it | Forgotten |
|---|---|---|---|
| **The story** | the current block, and the puck that asked for it | its own exits | never empty: it starts at *home* |
| **Table facts** | a shared value, steps done, who is next | rules, dials | at each **new visit** |
| **Puck facts** | language, choice, the page the visitor opened | rules, dials | as its panel says: at lift, N seconds later, or at a new visit |
| **States of a node** | Closed, Explore, Question, Done | **only that node** | like a table fact or a puck fact, as you choose |
| **Totals** | answers of the day | counted once, when a block ends | at the hour set in the venue |

The app holds them all, not the pages that draw them. So a table page that crashes gets them back.

**Two things are only remembered by the scene:** small movements (a smoothed value, the phase of a wave), which may be lost, and what a node declares **kept** (words moved by hand).

## 3. What is computed

| | From |
|---|---|
| **The page shown around a puck** | a short list of conditions; the first true line wins (§4) |
| **A button**: normal, selected, waiting, unavailable, hidden | the facts and the exits of the block |
| **The scene** | the facts, the pucks, the block |

If you find yourself writing "when X starts, show Y" and "when X ends, hide Y", write **"Y is shown during X"** instead.

## 4. Which page a puck shows

| Order | Line | Example |
|---|---|---|
| 1 | **The story first** | during *Question* → the answers |
| 2 | **What concerns this puck** | the film playing is mine → *My film* |
| 3 | **Its own machines**: the one of this scene first, then the one it always has | *States* is in *Explore* → that page |
| 4 | **Otherwise** | the page the visitor opened, or the first one |

A puck put down in the middle of *Question* shows the answers at once. With the older wording, "when *Question* starts, go to the answers", it stayed on its card.

## 5. The three ways something changes

| | Example | Becomes |
|---|---|---|
| **A hand** | a tap, a puck placed or lifted | an event, once |
| **A condition becomes true** | "puck 2 is here **and** `time` ≥ 6" | an event, once, whoever caused it |
| **Time** | the film ends; 60 s without a touch | an event, once |

A condition can watch a value that moves all the time, such as an angle. The value itself still does not run rules: only the moment when the condition becomes true does. Near a limit it needs a small margin, so it does not flicker.

**Handling one event:**

1. Events wait in a line and are handled **one at a time**.
2. Every rule that matches runs, **from top to bottom**. All of them read the facts as they were before the event.
3. Their changes are applied in the same order. Two *set* on one fact: the lower one wins, and the check warns. Two *add* both count.
4. **The story and each running machine choose one arrow at most**, all from the same picture: what the rules have just changed is visible, the moves of the others are not. So one tap can add a step *and* ask for the exit that needs it.
5. All of them move together, the story last. These moves, and conditions that became true, are the events of the next turn. After 8 turns the chain is cut and reported.
6. Everything is drawn again. The log says what happened, **or why nothing did**.

**A condition already true on arrival does not count:** it must become false, then true again. Otherwise *Explore* would leave at once after each film. A tick on the arrow, *also if already true*, changes this.
The exact order, with every special case, is in [states-build.md §6](states-build.md).

## 6. The story

**Hands ask, exits decide.** There is one way to leave a block:

| Who | How |
|---|---|
| **A hand** (tap, puck, zone) | it **asks a word**: "ask *film*, with my row". The exit that waits for this word decides. |
| **Time and conditions** | written on the exit: end of the film; 5 s after the first answer; 30 s in the block |

A tap is therefore never written on the exit itself, only the word it waits for. An exit may also wait for "puck placed". **Its condition is written on the exit only**; the button reads it and dims by itself. An exit still has *if*, *where* and *how* ([timeline.md §3.3](timeline.md)).

**Exits from everywhere.** A few lines hold for the whole story and are written once: nobody has touched the table for N seconds → *home*; the operator → any block. A block can refuse them. *Back* means the last live block other than *home*.

**The idle timer:** it restarts when a block begins, and it is stopped during film blocks. Watching a film is not leaving.

**Arriving at home starts a new visit:** table and puck facts return to their first values, *States* nodes to their first state, and the scene receives **new visit**, so traces and moved things are cleared.

## 7. The node *States*

```
 Closed ──puck placed──▶ Explore ──tap──▶ Question ──answer──▶ Done
    ▲                                                            │
    └──────────────────────── after 10 s ────────────────────────┘
```

Double-click it to open its boxes and arrows.

| | |
|---|---|
| **An arrow is taken by** | a word that is asked, an event wired to the node, a condition that becomes true, or a time in the state |
| **Inputs** | one per event named on the arrows; *restart* |
| **Outputs** | name of the state; for each state, a value 0–1 with a fade; seconds in the state; events *entered* and *left* |
| **Settings** | first state; belongs to **the table** or to **each puck**; runs **always** or **during** chosen blocks; fade time |
| **Inside "for each puck"** | each puck has its own copy, made when it is placed |

- **The machine is stored in the project, not in the patch.** The node shows it and wires it. So it runs even if the 3D scene has crashed, and a panel can use it without any patch.
- **Its state is a fact held by the app**, with the name of the node. Panels and rules can read it, the log shows each move, and it survives a crash.
- **Only the node changes it.** This is the one exception to "a patch never changes a variable", and it is safe because that fact has a single writer.
- **Buttons work in both directions:** a tap asks a word, and the button is lit from its state.
- **An event no arrow is waiting for does nothing.** The log says so.

### Several machines at the same time

"Scene" here means the current **block** (owner). On screen the app says *block*, and *3D scene* for the three.js picture, which keeps running.

| Machine | How many | Runs | Example |
|---|---|---|---|
| **The story** | one | always | Home, Explore, Film, Question |
| **Of a puck** | one copy per puck on the table | while its puck is there, in every block | Closed, Open, Choosing |
| **Of a scene, for the table** | as many as needed | only during its blocks | an object: Whole, Opened, Lit |
| **Of a scene, for each puck** | one copy per puck | only during its blocks | in *Question*: Thinking, Answered |

- **They do not stop each other.** Each has its own active state, its own timers and its own line in the live view.
- **Who hears an event:** the story, the machines of the table, and the copies of **that** puck. Puck 1's tap never reaches puck 2's copies. An event without a puck reaches everybody.
- **Each one takes an arrow or not**, all from the same picture (§5), so their order changes nothing.
- **They can read each other** ("when puck 2 is in *Open*"), never move each other. An *entered* event of one can be the event of another, on the next turn.
- **Entering the block starts its machines** at their first state. **Leaving it stops them**: no timer, no arrow. Their outputs hold their last value until the end of the fade, then sleep, so nothing jumps.
- **Coming back always starts them again** (owner, 2026-12-24: *"yes it reset when it's not active"*). The same block twice, such as a second film, counts as coming back. What must survive goes in a [channel](channels.md). The earlier setting *continue* is dropped.
- **A machine that runs in two blocks** goes on when the story passes from one to the other.
- A puck placed in the middle of a block gets its copy of the block's machine at once.
- The puck's own machine is not restarted by a change of block.

### With the story

| | The story | A *States* node |
|---|---|---|
| Decides | films, room, common moments | one puck, or one thing of the scene |
| How many | one | as many as needed |
| Reads the other | yes | yes: "during *Question*" can be a condition on an arrow |
| Moves the other | no: it only announces its blocks and a new visit | no: it asks for an exit, through *Send an event* and a rule |

### When to use which

| You want | Use |
|---|---|
| The film, the lights or everybody changes | a **block** |
| Steps in an order, for one puck or one object | a ***States*** node |
| One fact, on its own: on or off, a language, a choice, a count | a **variable** |
| Something shown *during* something else | nothing stored: a **condition** |

### Limits

- **One active state per node.** Two things at once: two nodes. **A state can hold its own states** (owner, 2026-12-24): see [parts.md](parts.md). An earlier draft refused it.
- **Four machines in one block** is a reasonable limit, copies counted once: nine running with two pucks. Above, the check warns.
- The check warns above about 8 states, about a state with no way out, and about one nothing leads to.
- **One machine per item of a list** (two hundred photographs) is not in the first version.
- The app decides, so the picture may answer a frame or two after the tap. **To measure in A3.** The pressed look of a button is drawn at once in any case.

## 8. Difficult moments

| Moment | Answer |
|---|---|
| Two people tap at the same time | the first wins. The second is checked against the new block, and may be refused. |
| A tap during a fade | the new block counts from the start of the fade; the old one is only a picture |
| A puck arrives in the middle of a block | its page is computed: nothing was missed |
| A puck is lost for a moment | nothing changes; its panel dims |
| A puck is lifted during its film | the film goes on; its facts wait until the film ends, then its delay starts |
| A visitor taps an answer ten times | one answer per puck, the last one; counted when the block ends |
| A puck stays on the table after a visit | it is **asleep**: "not here" for every condition. A touch, or a clear turn (about 10°, to try), wakes it. That first touch only wakes. |
| Three fingers looked like a puck (a **false** puck) | forgotten at once, without *lifted*. The story does not go back; the idle timer does it. |
| A puck is lifted, then comes back in time | its machines had paused; they go on |
| A tap on a page that has just gone | refused, and the log says "too late" |
| The app starts with a puck already down | the same |
| The table page crashes | it receives all the facts and draws again; pucks found again do not count as placed |

## 9. What was checked

A small throwaway model of one story, with random visitors, 300 sessions for each version. It covers our reading of the earlier rules, not a real app.

| Problem | Earlier rules: sessions affected | With this page |
|---|---|---|
| A step missed, because the other puck changed the shared value | 299 | 0 |
| Sent home less than a minute after a film | 284 | 0 |
| Wrong page during a film | 207 | 0 |
| No answers around a puck placed late | 178 | 0 |
| More answers counted than people | 72 | 0 |

A second, much larger trial covers the whole system, with several machines at once: 44 cases and 1.3 million random events, no failure in its last version ([results](states-build.md#9-the-tests-and-what-the-trial-gave)). **Not covered by either:** real pucks, windows and delays, a crash of a page, fades, and whether an artist understands it.

## 10. Open

1. **A visitor who wants to stay in a block while the other asks to leave.** One story means the first request wins for both. *(proposed: accept for films; for a shared moment such as a vote, a block can ask for all pucks on the table to agree, or wait N seconds)*
2. **Can a rule force the state of a node**, for the operator or a test? *(proposed: only from the live state view, never from a rule)*
