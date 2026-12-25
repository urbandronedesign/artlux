# Building the state system: easy for the author, easy to test

> **Status:** PROPOSAL, 2026-12-24. Nothing is built. Part of [ArtLux Interactive](../artlux-interactive.md).
> **Older model:** the app follows [build.md §4](build.md). [states.md](states.md) says what the first state system did. This page says how an author uses it (part A) and how to build it (part B).
> A throwaway trial of the central step was written and run outside the repo. Its results are in §9.

## 1. In short
1. **Four ideas for an author:** the *story*, *variables*, *States*, and **asking**. A button asks a word; every machine that waits for this word may move.
2. **A condition is a sentence**, not a formula. **Rules stay**, but a button no longer needs one written apart.
3. **One small engine of our own** for the story and all the *States*: about 400 lines in the trial.
4. **One function does everything:** the project, the state and an event go in; the new state, the orders and the log come out.
5. First version: that function, its script of tests, the live view and the log. The rest waits (§10).

# Part A. The author

## 2. Ten common intentions
One step = one thing created or one choice made. The button and the drawing of the page are not counted. **Counted by us on paper, not with people.**

| The author says | Today | Steps | With §3 | Steps |
|---|---|---|---|---|
| 1. Tap to open, tap to close | variable, rule, condition on the card | 7 | button: *switches* `open`; card: *shown when open* | **3** |
| 2. Answer, then an explanation, then back | *States*, 3 rules, wires, variable, pages | about 29 | ready-made *Question* | **5** |
| 3. Only during *Question* | condition on the page | 2 | the same | **2** |
| 4. Both pucks close together | 4 nodes, 3 wires, a rule; *Distance* is not in version 1 | 12 | one sentence in a rule | **4** |
| 5. Nothing touched for 10 s: close | an arrow counts from the start of the state, even while a hand plays | not possible | arrow *after 10 s without a touch* | **3** |
| 6. The first time only | variable and two more lines | 8 | tick *once* | **4** |
| 7. Three things found, then allow | variable, two rules | 10 | list; condition on the exit | **6** |
| 8. One film after another | the film block already does it | 1 | the same | **1** |
| 9. Turned past an angle | rule *or* nodes; the angle depends on how the puck was put down | 5, and wrong | *turned since it was placed* | **4** |
| 10. Both agree | "every puck" cannot be said when ten pucks exist | not possible | sentence with *both pucks* | **4** |

For the seven that already work: **69 steps become 25** (rows 1, 2, 3, 4, 6, 7, 8).

**Where it was hard:**
- **Four doors for one tap:** a rule, an event to the scene, a wire, an arrow. No page said how a panel button reaches a *States* node.
- **Two ways to do the same:** a two-state node or an on/off variable; a rule on an angle or three nodes.
- **Two traps:** counting taps instead of things found (three taps on one object make 3), and an angle that starts anywhere.

## 3. What makes it easier
### 3.1 Asking: one word, everywhere
- **When tapped**, a button does one or more of: *ask* a word · *set, switch or add to* a variable · *send* an event to the scene · *play* a sound.
- **A word is heard by the story and by every running machine that concerns this puck.** Puck 1's tap never reaches puck 2's copies.
- An arrow says which word it waits for, chosen in the same list as the button's.
- *Unavailable* is worked out: nobody running can take this word now. *Selected* too: the state this word leads to is active.
- The button's action **is** a rule, stored once; the list of rules shows it too. Exits still decide: no button says "go to".

### 3.2 A condition is a sentence
```
 all of these ▾   [ both pucks ] [ agree ] [ is ] [ on ]
                  [ the table  ] [ steps ] [ has at least ] [ 3 ]        for [ 1 ] s
```

- **Who:** this puck · the other · any · every puck here · both · puck N · the table.
- **What:** a variable, the story, a *States*, and five ready facts: *is here*, *turned since placed*, *distance between the pucks*, *number of pucks*, *my film is playing*.
- **One level only:** *all* or *any*. Something more complex is two rules, or a *States*.
- A line that cannot be answered (a stopped machine, a missing puck) is **false**, with *is not* too.
- The margin near a limit is filled in by the app: 5° for an angle, 20 mm for a distance *(to try)*.

### 3.3 Three ready-made *States*
- **Steps:** 1 → 2 → 3, with the words *next* and *back*. You say how many.
- **Question:** Waiting → Asked → Explanation → Waiting. You give the answers and the seconds; its pages and buttons come with it.
- **Closes by itself:** Closed → Open → Closed. You give the seconds without a touch.

They are ordinary *States* that you can change afterwards. **No ready-made on/off:** that is a variable. When you need a third state or a delay, *Make it a States* converts it.

### 3.4 The same machine as a table
| | State | Leaves when | If | Goes to | Page shown |
|---|---|---|---|---|---|
| ● | **Asked** | asked *answer* | | Explanation | Answers |
| | **Explanation** | after 8 s | | Waiting | Why |

Double-click opens boxes and arrows; a switch shows this table. **We build the table first:** it needs no drawing tool, it reads well with eight states, and it is easy to correct. *Page shown* writes the condition of the page. It is not a second place to store it.

**Also kept:** *once per visit* on a rule. **Refused:** formulas, "or" inside "and", counters as nodes, a button that forces a state.

## 4. "Why did nothing happen?"
- **Right-click a button → Why?** shows its last tap, or tries one without doing it: each machine that could hear it, and the line that said no.
- **Try an event by hand:** any word, a puck placed or lost, the end of the film, *20 s later*. It takes the same road as a real one.
- **Live values** beside each sentence: ✓ or ✗, and the value now.
- **Step back** *(later)*: the last 200 states are kept. The state comes back exactly. A film or a decoration in the scene does not.

| The log says | It means |
|---|---|
| *Tap "Question", puck 2. Asked "question". Story: no, `steps` has 2, needs 3.* | the condition of the exit |
| *Quiz: not running, it belongs to Question.* | wrong block |
| *Nobody waits for "answr".* | no arrow has this word. *Create one?* |
| *Too late: this page had just gone.* | the other puck changed the block |
| *Condition already true on arrival: waiting for it to change.* | §6, line 5 |
| *Loop stopped after 8 turns: Part, Hint, Part…* | two machines answer each other |

### Many machines at once
- **One line per machine, one column per puck**, as in [ui.md](ui.md): state, seconds, and **what comes next** ("closes in 4 s"). Stopped ones are grey, with their block.
- **Reasonable limit: four machines in one block**, story not counted, copies counted once. With two pucks that is nine running at most, and all fits on one screen. Above, the check warns; nothing forbids it. The trial ran up to 11.
- One machine for one question. If two always change together, they are one machine.

# Part B. The developer

## 5. The data
### In the project
```json
{ "format": 1,
  "words":     { "w1": { "name": "film" }, "w2": { "name": "open" } },
  "variables": { "f1": { "name": "steps", "type": "list", "start": [], "of": "table" },
                 "f3": { "name": "choice", "type": "choice", "values": { "v1": "A", "v2": "B" }, "start": null, "of": "puck" } },
  "story": { "first": "b1",
    "states": { "b1": { "name": "Home" }, "b2": { "name": "Explore" }, "b3": { "name": "Film", "kind": "film" } },
    "arrows": [ { "id": "x2", "from": "b2", "to": "b3", "when": { "ask": "w1" },
                  "if": { "all": [ { "what": "f1", "op": "count", "value": 3 } ] }, "how": { "fade": 1000 } } ] },
  "machines": { "m1": { "name": "Card", "of": "puck", "during": ["b2"], "back": "again", "first": "s1",
    "states": { "s1": { "name": "Closed" }, "s2": { "name": "Open" } },
    "arrows": [ { "id": "a1", "from": "s1", "to": "s2", "when": { "ask": "w2" } },
                { "id": "a3", "from": "s2", "to": "s1", "when": { "after": 10000, "quiet": true } } ] } },
  "rules": [ { "id": "r1", "of": "puck", "when": { "tap": "e5" }, "do": [ { "ask": "w1" } ] } ],
  "pages": [ { "id": "p1", "name": "My film", "during": { "all": [ { "what": "myfilm", "op": "is", "value": true } ] } } ] }
```
```ts
type When = { ask: Id } | { scene: string } | { placed: true } | { lifted: true } | { enters: [Id, Id] }
          | { cond: Cond; already?: true } | { after: Ms; quiet?: true } | { ended: true };   // rules add: tap, starts, ends, newVisit
type Cond = { all: Line[]; for?: Ms } | { any: Line[]; for?: Ms };
type Line = { who?: 'this'|'other'|'any'|'every'|'both'|number; what: Id; op: 'is'|'not'|'ge'|'le'|'has'|'count'; value: Value; margin?: number };
type Do   = { set: [Id, Value] } | { add: [Id, number] } | { toggle: Id } | { put: [Id, Value] } | { ask: Id } | { send: string };
type Step = (project: Project, state: Visit, event: { t: Ms }) => { state: Visit; orders: Order[]; log: Entry[] };
```

- **Everything points to an id; names are only shown.** The exception is the names of the three.js scene, which come from its `scene.json`.
- **A *States* lives in the project, not in the patch.** The app must run it even if the scene is dead, and a panel may use it without any patch. The node on the canvas shows and wires it.
- `from: "*"` is an exit from everywhere; a state can list the ones it `refuses`. **`format`** goes up when the meaning changes. The app upgrades older files and refuses newer ones, saying so.
- **Limits:** 2 pucks, 8 turns per event, texts of 200 letters, lists of 200 items.

### During a visit
```json
{ "now": 81250, "visit": 12, "touched": 80100,
  "story": { "at": "b2", "since": 64000, "n": 31, "by": null, "row": null, "back": "b2", "ended": false, "waiting": null },
  "facts": { "f1": ["part-3"] }, "machines": { "m3": { "at": "o2", "since": 70000, "stopped": null } },
  "pucks": { "2": { "is": "here", "turned": 14, "touched": 80100, "gone": null, "facts": { "f3": "v1" },
                    "machines": { "m1": { "at": "s2", "since": 80100, "stopped": null } } } },
  "watch": { "a:m1@2:a9": { "v": true, "at": 80100, "done": true } }, "once": {}, "day": {} }
```

About 900 bytes with two pucks in the trial. So the app sends **all of it** after each change, not differences: one kind of bug less.
`watch` remembers whether each condition was already true. Without it, a restart would fire them all again.
A **puck** is *here*, *lost*, *away* (lifted, still remembered) or **asleep** (left on the table after a visit). `story.n` counts the blocks played: a late "film ended" from an older film is ignored.

## 6. One step, in exact order
**First, time.** The function goes to each moment that was due before the event (a delay, a puck to forget), in order, at its exact millisecond. So the frame rate changes nothing.
**Then the event, in turns:**
1. Rules that hear it run, from top to bottom. All read the same picture, as it was before.
2. Their changes are applied, from top to bottom.
3. If the block changed in the turn before: its machines stop, a new visit is cleared, the machines of the new block start.
4. The story and each running machine choose **one arrow at most**, all from the same picture: what the rules have just changed is visible, the moves of others are not.
5. All move together, the story last. The moves, and conditions that became true, are the events of the next turn.
6. No more events: finished. After **8 turns** the chain is cut and reported.

**What states.md leaves open, and our answer:**

| # | Question | Answer |
|---|---|---|
| 1 | Two rules write one variable: does "+1" twice give 1 or 2? | Changes apply in order: a *set* is replaced by a lower *set*; two *add* both count |
| 2 | Does an exit see what the same tap has just changed? | **Yes.** A rule's *if* reads before; an arrow's *if* reads after. So limits belong on the arrow. |
| 3 | Two arrows ready at the same time; a delay and a tap at the same millisecond | own arrows before those from everywhere, then the first in the list, whatever its kind. The delay before the tap. |
| 4 | A delay has passed but its *if* is false | the arrow stays ready until the state is left. The same for the end of a film. **A word is never kept.** |
| 5 | A condition is **already true** on arrival | it does not count: it must become false, then true. Otherwise *Explore* would leave again at once after each film. *Also if already true* changes this for one arrow. |
| 6 | *If* on an arrow that waits for a condition | none: put everything in one sentence. ArtLux Show lost arrivals this way ([STATE-MACHINE.md](../../docs/STATE-MACHINE.md)). |
| 7 | Who hears an event | the story, the machines of the table, the copies of **that** puck. An event without a puck: everybody. |
| 8 | A tap on a page that has just gone | refused and written: *too late* |
| 9 | "Wait for the end of the loop" | the first ask is kept, others are refused, the operator passes. 30 s at most, then it leaves. |
| 10 | *Back to the previous one* | the last **live** block other than *home*, even after two films |
| 11 | A puck left on the table after a visit | **asleep**: *not here* for every condition. Its page is drawn. A touch on its panel or a turn of 10° makes it *placed* again. That first touch only wakes. |
| 12 | A lifted puck, still remembered | its machines stop and so do their clocks. Back in time: they go on. Too late: a new copy. |
| 13 | A **false** puck | forgotten at once, without *lifted*. The story does not go back: the idle timer does it. |
| 14 | A lifted puck that has voted | remembered until the block ends, so its answer is counted once |
| 15 | "When *Finale* ends" and a new visit | those rules still read the old visit. Then it is cleared. Totals are counted before. |
| 16 | What counts as a touch for the idle timer | placed, lifted, moved or turned, tapped, a finger on the scene. Not a value changed by the scene or a film. |
| 17 | The author deletes the state we are in | first state, no event. Everything that still has a meaning is kept. |

### Several machines, start and stop
| Moment | Answer |
|---|---|
| A block starts | its machines start in their first state. This counts as *entered*. |
| From one block to another, **both** in the machine's list | it goes on, not restarted |
| **The same block again** (a second film) | starts again |
| ~~Continue~~ | dropped by the owner's decision: what is not active is reset. The trial code still knows it. |
| One tap moves a machine **and** ends its block | the machine moves, others hear it, then it stops |
| During a fade | stopped from the start of the fade; hears nothing |

**One change proposed.** Outputs *asleep* from the start of the fade would hand their values to the next in line, and the picture would jump. Better: **the outputs hold their last value until the end of the fade, then sleep.**

## 7. Where it runs
```
 table page ── events, in order ──▶ APP: the step ── everything, numbered ──▶ table page ──▶ scene page
     ▲ film player: "film n ended" ────┘    └── orders: block, sound, OSC ──▶ core
```

| | Holds | If it restarts |
|---|---|---|
| **App** (Electron's main process) | the state and the queue | *home*, first values; the totals of the day are read from disk |
| **Table page** | finger pressed, puck detector | receives everything, then says which pucks it sees. No *placed* for those already known. |
| **Scene page** | its drawing, small movements | receives everything through the table page |

- **Why the main process:** it survives the windows. The function has no screen, so it can move if A1 says otherwise.
- **The table page decides *lost* and *lifted*.** While it is dead, nobody is lifted.
- **From tap to picture:** the pressed look at once. Then to the app, the step, back, and the next image: **one or two images expected (17 to 33 ms at 60 Hz). An estimate, to measure in A3.** The step itself took 0.02 ms, and 0.07 ms for the slowest 1 % (our PC, two pucks).

### One engine for the story and *States*: yes
Both are states, arrows, words, sentences and delays. Two engines would give two answers to the questions of §6. The story adds four things: it carries a row, knows its film, can wait for the loop, and clears the visit.

### Our own, or XState?
[XState](https://stately.ai/docs) is the best-known library of this kind. Version 5.33.5, licence MIT, no dependency. "No other software in the chain" was about authoring tools, so it would be allowed.

| | Our own (trial) | XState |
|---|---|---|
| Size, compressed · pure step | 6 KB · yes | 12 KB, three functions only · [yes](https://stately.ai/docs/pure-transitions) |
| Delays | exact, part of the step | in pure mode it returns "send this in 1000 ms" and we keep the timer (tried) |
| Conditions that *become* true, margin, *for 1 s* | yes | *always* reads the present value (tried); the rest is for us to write |
| Rules, variables, pucks, start and stop | yes | for us to write around it |
| **Why it refused** | the exact line | yes or no |

**Decision proposed: our own.** XState is known, documented and used by many; ours is not. But it would replace the easy third, and our questions in §6 would live around it. **The price:** we maintain it, with its tests. We had written: "if one day we want machines inside machines, look at XState again". That day came (owner, 2026-12-24). **We looked at our own first: nested states took about 25 lines and pass their tests** ([parts.md](parts.md)). In the data, a machine has `"inside": ["machine", "state"]`. So the proposal stays.

## 8. Checks before opening
- **Stops the opening:** a live block, not *home*, with no exit that needs no hand · something that points to a deleted thing · a sentence that can never be answered, such as a puck's variable without saying which puck.
- **Warns:** a state nothing leads to, or with no way out · a word nobody asks, or nobody hears · two rules that *set* the same variable on the same event · a page that depends on a moving value, which may flicker · more than 8 states, or 4 machines in one block.
- Endless loops are found while it runs, not here. **None of these checks was written in the trial.**

## 9. The tests, and what the trial gave
| Group | Given / when / **then** |
|---|---|
| **Hands** | 1. *Home* / puck placed / **Explore, once** · 2. two taps on *film* together / **the first wins, the second is refused with a reason** · 3. a tap after its page has gone / **too late** · 4. *steps* has 1 / ask *question* / **refused, and the line is named; the button is dimmed** · 5. the same object three times / **one step** |
| **Conditions** | 6. puck 2 here, *time* passes 6 thanks to puck 1, then trembles / **once** · 7. already true on arrival / **waits, unless ticked** · 8. close together, apart, together again / **the second starts again** · 9. *both agree* with one puck / **no** · 10. turned past 90° four times / *once* / **one time** |
| **Order** | 11. two *set*, two *add* / **the lower; both** · 12. a tap adds a step and asks / **the exit sees the step** · 13. one jump of 70 s or 4,375 small ones / **same state** · 14. delay and tap together / **delay first** |
| **Pucks** | 15. lost, then back / **nothing restarts** · 16. lifted during its film / **remembered until 10 s after the film** · 17. back in time / **goes on, time away not counted** · 18. false puck / **no trace** · 19. left down after a visit, or before the start / **silent until a touch or 10°** · 20. a third puck / **refused** |
| **Visit** | 21. ten taps on answers / **one answer, counted at the end** · 22. 60 s idle, during and after a film / **only after** · 23. end of an old film / **ignored** · 24. new visit / **all cleared but the totals** |
| **Several machines** | 25. a scene's machine / **starts and stops with its block; the puck's own goes on** · 26. *continue* / **same state, same remaining time** · 27. same block twice / **starts again** · 28. a tap heard by two machines that read each other, file order reversed / **same result** · 29. *entered* of one moves another / **next turn** · 30. two that answer for ever / **cut, still alive** · 31. puck lifted, returned, and lifted again in *Question* / **own copy goes on, then is gone** |
| **Repair** | 32. saved and read back with several machines running / **no event, same future** · 33. everything renamed / **same result** · 34. present state deleted while running / **first state** |

The trial has **44 cases** (these and a few variants). **All pass.** Then random visits, 1.3 million events:

| | Demo project | Random projects (anything wired to anything) |
|---|---|---|
| Sessions × events | 1,000 × 400 | 3,000 × 300 |
| Always true: one state per machine, the right machines running, values within limits, nothing left behind | 0 failures | 0 failures |
| Replayed · saved in the middle · time cut in slices | 0 differences | 0 differences |
| Longest chain that ended by itself | 2 turns after the first | 5 |
| Endless loops, cut | none | in 439 projects of 3,000: the cut is needed |
| File order of the machines reversed (2,000 other sessions, machines reading each other) | | 0 differences |

**What went wrong on the way:**
- **Opening a changed project lost the memory of stopped machines.** Found by the random visits, not by our cases. Corrected.
- **Our first test of the order proved nothing:** a mistake made on purpose passed. We wrote a denser one, which sees it.
- **We made 8 mistakes on purpose.** All were caught, some only by a case, one only by the random visits. Both are needed.

**Not covered:** real pucks, real windows and messages, real delays, a crash of a page, fades and outputs, sound, a hand that holds a value while the scene changes it, the checks of §8, and above all **whether an artist understands it**.

## 10. What A3 needs, and what waits
- **A3:** the step, all of §6, its script of tests; the project written as a text file; the log, the live view, *try an event*.
- **A5:** the editor of rules and sentences; ready-made *States*; *Why?* on a button; the checks of §8; totals of the day.
- **Later:** step back; *agree* or *wait* before leaving a block; a machine for each item of a list.
- The **table view** of *States* comes with the canvas (S3); boxes and arrows just after.

## 11. To decide
| Question | Proposal |
|---|---|
| 1. A word heard by the story and all machines, or sent to one? | **Decided** (owner, 2026-12-24): heard by all, but only the copies of its own puck. The log names each one. |
| 2. Coming back to a block | **Decided** (owner, 2026-12-24): always starts again. |
| 3. Outputs of a stopped machine | **hold until the end of the fade**, then sleep |
| 4. A condition already true on arrival | **Decided** (owner, 2026-12-24): does not count, with a tick to change it. To watch with the first students: it is the hardest point. |
| 5. A plain on/off | **a variable**, never a two-state *States* |
| 6. Our own engine or XState | **our own**, with its tests |
| 7. Main process of the app | **yes**, to confirm with the delay measured in A3 |
| 8. How many machines | **Decided** (owner, 2026-12-24): a warning above four in one block, never forbidden |
