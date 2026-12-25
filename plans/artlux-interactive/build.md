# The build plan

> **Status:** 2026-12-24. The owner asked for a professional plan, agents in parallel, one agent for reviews and one for tests, and to start coding when the plan is ready.
> **This page has the last word** on how the app is built, on the formats, and on what the logic does exactly (§4). For what the author sees, [parts.md](parts.md) has the last word. Where [states.md](states.md) and [states-build.md](states-build.md) speak of *rules*, *variables* and a separate *story*, they are the older model.
> **How it was made:** an architect read the real code, a tester read the tests, a reviewer ran our throwaway prototype and proved its faults. Then the plan was challenged by a fresh reviewer (§10).

## 1. In one minute

- The app is made of **small packages with fixed borders**. Most of them are **pure**: no window, no clock, no disk. They are tested in seconds, without a table.
- The formats are written **first**, in `packages/ix-contracts`. Then several agents code at the same time, each in its own folder.
- **The room is played by ArtLux's native engine, driven directly.** The frame loop of ArtLux Show is not touched. This removes the largest risk of the first plan.
- Nothing is accepted before the **review agent** and the **test agent** have both said yes.

## 2. The packages

| Package | What it does | Pure | May use |
|---|---|---|---|
| `ix-contracts` | the types and formats all others share, and one small test project | yes | nothing |
| `ix-logic` | *Automata*, channels, visits: **one step function** | yes | contracts |
| `ix-graph` | computes the nodes of a graph for one frame; the first nodes | yes | contracts |
| `ix-project` | reads, saves, upgrades, checks and **edits** a project; undo | yes | contracts |
| `ix-table` | touch points in, pucks and fingers out | yes | contracts |
| `ix-room` | sends pictures and values to the outputs; writes what the engine reads | yes | contracts |
| `ix-play` | joins them: one visit that runs, without any window | yes | logic, graph, table, room |
| `ix-help` | the help patches that open with F1, one for each node, and the first 8 lessons: only documents and their small files | yes | contracts (its tests: project, play, graph) |
| `ix-engine` | runs ArtLux's native engine and gives it what the room must show | the translation | contracts, room |
| `ix-mcp` | the tools of Claude, on the same edits as the canvas | handlers | project, logic, graph, play, help, files, content (`uses` only) |
| `ix-canvas` | node canvas, *Automata* drawing, inspector, channels, room | no | project, graph, help |
| `ix-scene` | hosts the three.js scene of the table | no | graph |
| `src/interactive/` | the app: windows, files, engine process, touch | no | all |

`npm run ix` checks the types, these borders, and all tests; `npm run ix logic` only that package. A package that imports another one it may not, or a pure one that reads the clock, **fails**.

```
 contracts ─┬─ logic ──┐
            ├─ graph ──┼─ play ─┬─ mcp
            ├─ table ──┤        ├─ the app ── packaging
            ├─ room ───┘        │
            └─ project ─ canvas ┘
                graph ── scene ─┘
```

## 3. Three kinds of data, never mixed

| | What | Undo | Saved |
|---|---|---|---|
| **Document** | what the author makes: graphs, states, channels, room | **yes** | in the project |
| **Visit** | what runs now: active states, values of channels, runs of blocks | never | for recovery after a crash |
| **View** | zoom, what is selected, what is open | never | on this PC |

In the prototype the first two were mixed: an *Undo* during a film froze the piece.

**On disk,** one folder: `project.json` (name and the first graph), `channels.json`, `room.json`, `blocks/<id>.json`, `pucks/<id>.json`, `assets/`. One file per part, so two people rarely touch the same file. Every file has a `format` number. An older one is upgraded; a newer one is refused and left as it is.

## 4. The logic, exactly

**Where it is.** Only in *Automata* nodes. A state can **play a block**, hold **its own states**, and **write channels on entering**. An arrow leaves on **one** of: a word, a time, *block finished*, *states finished*, or a value.

**One step.** `step(project, visit, input)` gives a new visit, the orders for the others, and a log. The same input always gives the same result.

1. **Time first.** Every timer due before the input, or at the same moment, is played before it, at its exact millisecond. **All timers due at one millisecond are ready together**, in one round.
2. **Then rounds.** The events of a round go along the wires. Each one becomes a word for a machine, an order for an ordinary node, or an output of the part.
3. **All machines choose from the same picture**, one arrow each: the first in their list that is ready and whose condition is true.
4. **All move together,** inner machines before outer ones. So **one tap can move two levels**. The inner ones move, and their writes count, then they are cleared because their state was left.
5. Moves make new events (entered, finished, a value that changed): the next round. After **64 rounds**, or 10,000 events, the chain is cut and logged. Blocks and states can stand inside each other on 20 levels at most (an error of the check), so only a true ring is ever cut. What such a ring had not played yet is lost, and logged.
6. **In one round the same event reaches the same input once,** by however many wires it comes. Two events born in different places are two, even at the same millisecond.
7. **A word is heard by the state that is active when it arrives.** Two events from nodes or hands at the same moment are two inputs, so two steps: the second word meets the state that the first one led to. If the first one left an outer state, the states inside it are gone and never hear the second; it is logged *unheard*.

**The order between equals** never comes from the file. Depth first (runs and states are counted together, deepest first), then the number of the run *as a number*, then the node, then the states, compared character by character. At the same moment the inputs go: writes, pucks, then events by run, node, pin.

**Events and wires**
- **Only the step follows event wires**, also through *In* and *Out*, and between two ordinary nodes (`Timeline.Finished > Counter.Up`). An order names the last node and its input. Crossing the edge of a part costs one round. An ordinary node receives its order in the next frame.
- An event that leaves a run comes out of the *Automata* that plays it, otherwise out of its node in the parent. An event into a block goes to every run of that node; with none, it is logged *unheard*. A word reaches every active level of the *Automata*.
- **Reserved names:** `start` as an output of *In* (it fires when its run starts), `finished` and `State` as outputs of an *Automata*. As a word on an *Automata*, `start` is a word like any other. An *Automata* fires `finished` once, when its **own** first level reaches an *end*. The `finished` of the block it plays never leaves it: it is only the reason *block finished*.

**Runs**
- A block that some state plays runs only while that state is active, and gives its outputs **only through the *Automata***. A wire from the block node itself is then an error of the check.
- A block that no state plays runs as long as the graph it stands in, and gives its outputs on its node.
- A part that contains itself is an error, and is not started.
- A run started and stopped in the same round gives no order. Its events are *late*.

| Question | Answer |
|---|---|
| Two *Automata* play the same block node | each has **its own run**, with its own film and states |
| What a block does after it is left | nothing: its run has ended. An event from it is ignored and logged *late* |
| *Finished* arrives while the condition is false | **remembered** until the state is left. The same for a time. **A word is never remembered.** |
| A state plays a block **and** has states inside | two separate arrows: *block finished*, *states finished* |
| A parent state and an inner one both play a block | the **deepest** is shown; the check warns |
| A condition that is already true on arrival | does not count; it must become true. We look **at the end of the round of arrival, after all writes of all machines**. *Also if already true*: we start from false, once per entry |
| An arrow back to the same state | leaves and enters again: everything restarts |
| Several writes in one input | nodes first (run, node, their own order), then hands as they came. The last one wins |
| Two states write one channel in one round | first those that were left again in the same round, then those that stay, from outside to inside: **the inner one wins**. Between equals, the order above; the last one wins |
| A channel locked for the logic | a node or a visitor's hand is refused, and it is logged. The author may still try a value from the canvas |
| A value outside the limits | brought back to the limit, and logged |
| *Above* or *below* on something that is not a number | false |
| A new visit | the order *newVisit* comes first, at the moment of the input, even if old timers were still waiting. Channels go back to their first value, except those kept; all runs stop; everything starts again. A puck on the table stays, with a new run. **Run numbers go on, they never start again** |
| A puck placed | its puck UI starts. Lifted: its run stops, its own channels are cleared. Placed twice, or lifted when it is not here: nothing |
| Two pucks with the same UI | two runs that never hear each other; their events both reach the project |
| One puck UI for puck 1 and one for every puck | puck 1 has the one made for it, puck 2 the other. Two for the same puck, or two for every puck: an error of the check, and the first by id is shown. One for puck 1, one for puck 2 and one for every puck: a warning, the third is never seen |
| Which puck is *this* | the puck of the nearest run above. Outside a puck: a state writes the channel of **every puck here**; a node without a number is refused; a condition looks at the pucks that are here, and is **false when there is none** (also *not* and *every*) |
| *Go to this state now* | a normal entry. For a machine that is not active: refused |
| Editing while it runs | what still has a meaning goes on; a state that is gone → the first state, logged, and a *finished* it had given no longer counts; if the block of the active state changed, the old run stops and the new one starts; a new arrow starts like after an arrival, its time counts from the edit; every value condition is looked at again, without leaving |
| Too many timers after a long sleep | cut after 1,000, or after a chain that was cut, and logged; the others are played by the next steps, at their own time |
| Blocks that multiply without end | at most 1,000 runs at once; the next ones are refused and logged |
| A project *Automata* that reaches an *end* | stays there |

**The order of nodes, wires and states in a file never changes a result.** Only the order of the arrows of a machine does, and the canvas shows it. A test shuffles the files to prove it.

## 5. The nodes, exactly

**One frame** (`ix-play`): compute the graph up to `t`; put what it gives, the hands and the table together, sorted by time; one step for each; then one step *time* at `t`. The step writes every line of the log; `ix-play` passes on a line that repeats in every frame only once, until it stops for a second; for values, at most one line per channel per second, and always the last one. The orders go to the next frame. An input older than the visit counts as now. A hand's write counts at its own moment. The writes of the nodes come together at `t`, without those on a channel that a hand wrote in this frame: **the hand wins**. After a *new visit* in a frame, what the nodes of the old visit still gave in that frame is thrown away and logged.

- A node is computed when all it needs is computed. Values are pulled once per frame.
- **Frame rate.** With inputs that do not move and the same timed orders, cutting the time differently gives the same values (to a millionth) and the same events **at the same time** (to a thousandth of a millisecond). With moving inputs, 30 and 144 images per second differ by less than 1 % of the range: a node takes its input as a straight line between two frames. (An input that jumps is not covered: the jump falls on another moment.) An *LFO* whose speed changes does not jump. *FrameDelay* is the exception: it is one frame.
- **A loop of values** is an error on the canvas. Only value wires count. A block counts as one node, and so does an *Automata* with all it plays: a wire into a block it plays counts as a wire into the *Automata*. Two *Automata* that share a block stay two nodes. *FrameDelay* breaks a loop on purpose. While the error exists, the nodes of the loop keep their last good value.
- **A node that throws, or gives something that is not a number** (or an infinite one), keeps its last good value, or its default if it never had one, and the problem is shown on it. The others go on. It gives no event and no write in that frame; an event it should have heard is reported. A node can never change what it receives.
- **A *Timeline* with no wire on *Start* starts with its run** (or when it is added). With a wire, it waits. Putting or removing that wire while it plays changes nothing until the next run. *(Found by a trial: a film that never started, while the check said all is well.)*
- **Changing a setting while it plays** starts the node again, except for nodes that say they can follow: a *Timeline* whose *Length* changes goes on.
- **What a node remembers** belongs to the run and dies with it, not with the node: deleted and brought back by *Undo* while its run goes on, it continues. Chance comes from the visit, the run, the node and how many numbers it has drawn, so a visit can be replayed.
- **An *Automata* node gives** the outputs of the deepest block it plays (nothing for a pin that block does not have), `State` = the name of its first-level state, and `finished`.
- **A *Timeline* with tracks** gives a `stack` (layers, lowest first, each with its opacity) and one output for each value, colour and event track. All its rules: [timeline.md §10](timeline.md), *As it is built*. What is kept in the state is still only when it started, where the hand put its head, and up to when its marks were told. Its settings are one text, `Tracks`; only `readTracks` and `writeTracks` of `ix-contracts` know its form, and only `tracks.ts` of `ix-project` changes it, for the editor and for Claude alike (`setTracks`).
- **The head.** A hand of the kind `head` puts a *Timeline* at a time, playing or not. It is an order like a press: the frame after the hand sees it. It never fires a mark or *Finished* on its way.
- **A live picture** is `{ kind: 'live' }` with the name of its sender, or nothing without a name. It has no time, so it passes through fades and mixes like an image.
- **A pin may take a second kind** (`also`): the inputs of a *Timeline* with tracks take a file and a picture. The check and the wire ask the same function.
- **A fade.** The logic changes at once; only what one sees passes slowly. For the time on the arrow, the *Automata* mixes what it gave in the last frame before the change with what it gives now: pictures become a mix, numbers, colours and points go in a straight line (also in lists of the same length), everything else changes at once. In what fades out, a film that was playing plays on, and a 3D layer keeps its last inputs while its time runs. The old block has ended: it hears nothing, writes nothing, and its events are not awaited. A change during a fade starts from what is shown at that moment. For states inside states, the latest change **that shows another run** counts: a state inside that moves while the same block goes on starts no fade and ends none. At most 8 sources fade out together, the least visible one goes first: each film stays open. *(Accepted: a number that is moving when it fades out may start its fade one image earlier or later, depending on the frame rate.)* *New visit* and *go to this state* cut. **From nothing to something** fades in from black, and the other way round: pictures and colours always; a number only where all its wires go to lamps, elsewhere it changes at once, because nothing means the default of the next input there, not 0. A film that is also played outside the fading block has one time everywhere: the live one. **Accepted:** when the block that fades out is itself inside a fade, the outer *Automata* sees only the finished mix; the picture in between then depends a little on the number of images per second (0.30 at 30, 0.42 at 144, measured). With more than 8 sources (a visitor who taps very fast), the oldest leaves over 100 ms.
- **A puck node** without a puck number gives a **list**, one item for each puck here, in their order. With a number, it gives the value, or nothing.
- **Conversions on a wire:** number → grey colour (0 to 1), switch → 0 or 1, number → switch (0.5 and above), one thing → a list of one, a list → an input that says it takes several (`LEDStrip`). Any other difference is an error of the check.
- **Several wires on one input.** An input that says it takes several (*Puck UI* of the *Table*, *Colour* of the *LEDStrip*) keeps all its wires; on any other value input a new wire replaces the old one. Its value is one list of all that arrives, lists laid flat, what is nothing left out. **The order is that of the canvas:** the nodes the wires come from, top to bottom, then left to right, then by id; two outputs of one node in the order of its pins. So moving a node can change the order of the lights, as it does for the things in a *Group*. One wire arrives as it is, not as a list.
- **A picture is a description** ("this film at 4.2 s, mixed with that one"), never pixels. The room and the preview both read it.
- **The room.** Its nodes stand in the project's graph only. A mix becomes layers, bottom first: the weight of a layer is the product of the amounts that lead to it, and its opacity is its weight divided by the sum of the weights up to it. Nothing counts as black. **One layer for each source:** if a film stands twice in a mix, its weights are added. Each layer covers the whole screen, on black where its picture does not reach. An amount that is not a number counts as 0, with a warning. Two nodes on one output: an error, and the first by id wins. A list of colours is stretched along a strip, with soft passages between them. Colours and amounts outside 0 to 1 are brought back. More than 256 layers, or more than 32 mixes inside each other: the first ones are shown, with an error. Two strips on the same channels of the same device, a channel outside 1 to 512, or a universe that does not exist (Art-Net 0 to 32767, sACN 1 to 63999): an error of the check. A film keeps the same player through every mix, so a fade never restarts it.
- **The lamps and the engine.** An output that is removed or moved goes black for a second, then nothing more is sent to it. When the app stops, the lamps go dark if asked, otherwise they stay as they are. A stopped or silent engine is started again; the lamps are right within a few seconds. A file that cannot be shown is named, and the rest of the room goes on.
- **Pucks:** three points count as a puck after they keep their shape for 120 ms (a hand seldom does), and places are smoothed: still at rest, 25 ms late when slow, 2 ms when quick. A tap beside a puck takes 60 ms. The shapes are the ten printed pucks of the proof of concept (MIT, its licence is in `ix-table`: it must go into the app's notices).
- **After a restore** the table needs 200 ms to find again what lies on it: a finger that appears or goes in that time counts for nothing, so a tap begun in the first 100 ms is lost.
- **Proposed, not built: the value of an event.** The value already travels with the event; the logic cannot read it yet. First an optional value on the arrow (`when: { word: 'Tapped', is: 'harbour' }`: one event, one arrow for each place); later a third form of `sets`, `{ channel, event: true }`, which writes the value into a channel.
- **The page around a puck** is drawn by its run: every puck UI in the project's graph whose puck is here, with a wire to *Puck UI* of the *Table* or without. Without one, also not through another node, the check warns.
- **Buttons and dials** are played by the app, not by the graph. They show while the *PuckPage* of their puck UI shows their page; **with no name in *On Page* they are on every page**. `touchable` in `ix-play` says which ones, for the app and for Claude alike: a button is an event, a held dial writes its channel in **every** frame while the hand is on it.

**Exported names**, so tests can be written before the code: `step`, `startVisit` · `evaluateFrame`, `startFrame()`, `registry` · `applyEdits`, `checkProject`, `openProject(files)`, `saveProject(project)` (files = path → text) · `startTable`, `stepTable`, `checkShapes` · `evaluateRoom`.

**Removing** a node takes its wires, a state its arrows. Refused, with the list of uses: a part, channel or output that is used, a block that a state plays, the first state, *In*, *Out*.

## 6. The team

| Role | Model | Does | Never |
|---|---|---|---|
| **Orchestrator** | Opus | owns the contracts, `package.json` and shared files; cuts the work; merges; decides when two agents disagree | accepts work without the two next ones |
| **Code agents** | Opus for logic, graph, canvas, engine; Sonnet for table, project, room | one package each, with its tests | writes outside its folder, changes a contract: they **ask** |
| **Review agent** | Opus, fresh for each round | reads the code against §4, §5 and §7, and **runs a scenario to prove each fault** | repairs the code itself |
| **Test agent** | Sonnet | writes tests from the plan **without reading the code first**, breaks the code on purpose to see the tests bite, runs everything | weakens a test, touches the owner's ArtLux or profile |

**How a package goes through:** brief → code and tests → `npm run ix` → review and test at the same time → repairs → both again → accepted. A fault found twice becomes a rule in `scripts/ix-check.cjs`.

**When a contract is wrong,** the code agent says so and goes on with the rest. Only the orchestrator changes it, once, for everybody.

## 7. What the reviewer refuses

1. Something of the visit stored in the document.
2. Logic outside the step: a timer, a clock, chance, the page.
3. An event delivered in the middle of another one (it must wait for the next round).
4. A result that depends on the order in a file.
5. A result that depends on the frame rate.
6. An event from an ended run that still does something.
7. Something left behind after a state is left.
8. Something lost without a line in the log.
9. A channel written outside the queue, or by only looking at it.
10. A page or a scene that cannot be reloaded at any moment. A finger that goes down without an *up* or a *cancel*.

## 8. The waves

Each wave ends with something that runs. **S** = one agent, one sitting · **M** = with one round of repairs · **L** = several rounds.

| Wave | At the same time | Finished when |
|---|---|---|
| **0. Contracts** | orchestrator alone | the test project loads; the plan has been challenged |
| **1. The heart** | logic **L** · graph **M** · project **M** · table **M** · room **M** | each passes its tests, the review and the tests of the test agent |
| **2. A piece without a window** | `ix-play` **M** · tests of the whole **M** | the test project plays 1,000 random visits; the same visit twice gives the same result; saved and restored in the middle, it goes on the same |
| **3. The room, for real** | engine process **M** · Art-Net on this PC **S** · film to live to film **M** | bytes are right on the wire; 100 changes without a black image; 60 images per second in 4K |
| **4. What one sees** | canvas **L** · 3D scene host **L** · puck UI **M** · MCP **M** | each step of the node canvas mockup works on a real project, with real mouse and touch events |
| **5. The app** | windows, files, recovery, own profile **L** | installs beside Show; closes and comes back in the same state |
| **6. On the table** | with the owner | the Speechi table, two pucks, four fingers |
| **7. Release** | packaging, launcher, usage pages | 24 hours without a fault |

**Separate, in the engine (Rust),** smallest first:
1. say when a film is ready (today the old picture is kept 3 s, which hides it);
2. leave out one file that cannot open, and go on (today every screen stops until the engine is started again);
3. a place and size for each layer (today a picture is stretched over the whole screen);
4. say when a lamp's address does not answer;
5. keep the last image on the display while the engine starts again;
6. several objects for one projector.

It touches what Show uses, so it goes through Show's own picture tests. Not before wave 3.

**Usage pages** are written in the same step as what they describe, from wave 4 on.

**Where we are** (2026-12-24, evening): waves 0 and 1 are accepted, each package by its own reviewer and its own tester. Wave 2 is accepted too: the test project plays, saves, comes back after a crash, and is edited while it plays. Wave 3: the engine package is accepted, films and strips, without a window on a real display. Wave 4: the canvas works and is in repair after its review; the MCP server has started. The app window has started early, at the owner's question. Nothing has met the real table, a projector or a student yet.

## 9. Risks

| Risk | What settles it | When |
|---|---|---|
| The new logic model has never run as one format | wave 2 plays the whole test project | wave 2 |
| Playing the room without Show's frame loop | **settled for films and strips** (2026-12-24, no window opened): bytes exact on the wire, no black image in 2,400 around cuts, lamps back 0.7 s after the engine is killed. Still to see: a real display at 60 images per second | wave 3 |
| A 3D scene or a page on a screen of the room | try: hidden window → Spout → engine; measure delay and cost in 4K. If good, a shared texture in the engine, for transparency | wave 4 |
| The table's 3D scene and the films share one graphics card | the heavy test scene beside wave 3 | wave 4 |
| How a block adds its things to the common 3D background | the scene host owns the picture; a block gives a layer. Written: [scene-host.md](scene-host.md), its §10 is being tried. | wave 4 |
| No browser picture if the engine stops | the engine is restarted and shows its last image; a message in the app | wave 3 |
| The recognition of pucks was written fresh, not taken from the proof of concept | **Compared on 2026-12-24 with the ten printed pucks: ours missed six of them** (mirrored triangles) and read the front wrong. The format now holds the places of the feet, not three lengths; the POC's detector and its ten pucks are the reference of the tests. Still: record the real table's points once, and play the same recording through both | now, then wave 6 |
| Windows only | accepted: the engine and the table are on Windows | — |
| Agents work well but apart | the contracts, `ix-play` early, and one test project for all | wave 2 |

## 10. Challenged

A fresh reviewer walked ten concrete visits through the formats by hand and with small programs. **Verdict: the separation of the three kinds of data and the rounds hold; the seams between the packages did not.** 13 corrections, all taken into §4, §5 and the contracts before the code was written. The ones that would have cost most:

| Found | Now |
|---|---|
| both the logic and the graph could follow an event wire: delivered twice, or never | only the step does |
| the end of a film inside the quiz would have ended the quiz | `finished` of a played block never leaves its *Automata* |
| a film that ends between two frames got another time at 30 than at 144 images per second, and another arrow could win | events carry their exact time |
| *the same result however the time is cut* was impossible | a rule that can be measured |
| a restored film would restart, or never finish | one `Snapshot` holds visit, nodes and waiting orders |
| run numbers restarted at a new visit: a late tap could act on the new one | they never go back |
| nothing said which puck has which UI | `puck` on the node |

**Known and left for later:** from a finger that lifts to the first changed picture there are 2 images; a second pass at the same moment would bring it to the same image (to decide on the real table). A state of the project does not know which puck made it start, so it writes the channel of every puck here (to look at with the first piece for two players). renaming a state breaks the buttons that name it as their page (wave 4, with the canvas). *Timeline* has two films and no tracks yet (wave 2).

## 11. What only people can prove

The table's limit of 10 points and real pucks (waves 6 and A0 of the [plan](../artlux-interactive.md)), visitors who understand (paper test), an author who understands *Automata* and the canvas (wave 4, two or three students), real lamps, projectors and sound (waves 3 and 6).
