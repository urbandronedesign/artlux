# The assistant made harder to break: tools, chat, skills

> **Status:** 2026-12-31, a plan. Nothing of it is built. Measured on `2cbda864` with small programs against the real tools and with false models on this PC. No model of the network was asked.
> It continues [assistant-harness.md](assistant-harness.md) and [mcp-skills-test.md](mcp-skills-test.md), and takes in R10 (*the assistant knows people*).

## In short

- **The largest hole is the room without a table.** The assistant puts the floor's picture on the wall, asks visitors to "touch the picture" when they should walk, adds a table nobody has, and cannot try a hand on a wall at all.
- **It says "no fault found" of a floor piece that is stuck for ever**, and "nothing changes" of one that works. The person hears this as a test.
- **The chat gives up at the first hiccup.** A busy model in the middle of a wish ends the work. It never tries again, though our plan promised it.
- **One of our own refusals sends the model into the next refusal.** 7 of 19 refused edits in the kept runs are around it.
- **Many calls are refused although only one thing can be meant**: `"0.5"` for 0.5, `RenameNode`, a comma too many.
- **What holds:** a proposal never damages the project, and accepting is one undo. Text in a file, a note or a table did not pass for an order. The door for other programs is well tested. We leave these alone.

Six steps, A1 to A6. A1, A2 and A3 can start now, side by side. A5 and A6 wait for the *Tracking* nodes. None needs the farm.

## 1. Findings, the worst first

How often: **F** each piece of that kind, **O** often, **S** seldom.

| # | What is wrong | Proof | Often | Hurts |
|---|---|---|---|---|
| 1 | **The floor's picture goes to the wall.** Room with a floor and a wall, both adjusted. *People on the floor* is added: its screen takes `Output="wall"`, the floor stays black. | probe `floor`: `floor (screen): black`, `wall (screen): drawn by a Renderer` | F | very |
| 2 | **A visit on a floor tells untruths.** *Somebody stands in the middle, a story begins*, with no way back. The rehearsal: "no fault found. Played on a copy: nobody at the table" and "Two people come on the floor, and no state … changes". In fact the story starts, and stands there 100 s after everybody left. The two people are always put at ±300, ∓100 and never step into the zone. | probe `stay`; `rehearse.ts:165` | F | very |
| 3 | **A hand on a wall cannot be tried.** `tap` and `down` go to a table that is not there. *Touches* and *People* with `Where` = wall both count 0. A floor area called otherwise than "Floor" hears nobody either: `Where` = "Sol" gives 0, empty gives 1. | probes `wall`, `sol` | F | very |
| 4 | **The invitation is wrong.** For the piece of 2 the app adds "Touche l'image" by itself. A floor piece without touch nodes gets no invitation and no way home. | probe `stay`; `rest.ts:28-33` | F | much |
| 5 | **The areas are not told.** `look`, also at `room` and at `output:floor`, says nothing of floor or wall for people and hands. The assistant cannot know that visitors walk there. | probe `floor` | F | much |
| 6 | **A table is made up.** 20 of 31 recipes add a table to a room that has only a floor and a wall. A puck page does the same. | probes `skills`, `stay`; `edit.ts:258` | O | much |
| 7 | **The chat ends at the first "busy" (429, 503) or broken stream.** One question, no second try. What was proposed so far stays, the rest is lost. | probe `talk`; `loop.ts:163-167` | O with a shared model | much |
| 8 | **Our text sends it wrong.** "makeForEach …, then wire the list into each.Index". Done as told, it is refused: *"Each" has no input "Index": do you mean "Index 2"?* | probe `more`; kept runs c04, k04, s03, h19: 7 of 19 refusals | O | much |
| 9 | **A block played by a state, wired directly**, is refused. Only the same pin of the *Automata* can be meant. | kept runs c01, c08, s01, s04: 4 of 19 | O | some |
| 10 | **Clear calls are refused.** 54 of 65 odd calls were refused. About 35 of them can mean only one thing: numbers and switches as text, `Look`, `functions.look`, `rename_node`, `artlux/lfo`, French names of nodes, `[0.5]`, "red", `#f00`. | probe `calls` | O with small models | some |
| 11 | **Broken JSON is never repaired.** A comma too many, a fence of three backticks, a line break inside a text: "The arguments are not JSON", without the place. | probe `talk`; `wire.ts:127` | O with small models | some |
| 12 | **A colour can go wrong without a word.** `{r:255,g:0,b:0}` is taken, though 1 is the most. | probe `more` | S | much |
| 13 | **The skill says what is no longer true.** "No sensor can be connected yet … Say so." No test looks at such sentences. | `recipes-people.md:9`; the page *Sensor* exists | F on floors | much |
| 14 | **Two rules fight.** The chat is told "Do the wish … and do not ask first", and also "propose blocks in words, add them after a yes". | `brief.ts`; `tools.ts` INSTRUCTIONS | O | some |
| 15 | **A memory that is too short is not noticed.** With 4,096 tokens the chat still sends 32,000 letters. The fixed text alone has 26,053. | probe `talk`; `loop.ts:60` | S | much |
| 16 | **Going round in circles.** The same two edits in turns: 60 questions, 60 proposals. Search after search: 60 questions, nothing built. An empty first answer is not asked again. | probe `talk` | S | some |
| 17 | **The person reads code.** A call written as text (`<tool_call>{…`) stays in the chat. | probe `talk` | O with small models | some |
| 18 | **Search does not know a floor.** "floor", "somebody stands in a place", "stay on a spot for two seconds", "un lieu au sol": neither *People* nor *HitZone* comes. "hands on a wall" gives a clock second. | probes `skills`, `sol`, `floor` | F on floors | some |
| 19 | **Lessons with noise.** An *LFO* example for any refused node, "Correct all of these" for one edit, `Radius` → "do you mean Ids?", and `check {"visits":"true"}` is answered with an example without visits. | probes `calls`, `floor`, `stay` | O | some |

**Refusals in the kept runs** (85 runs, Haiku and Sonnet): edit 19 of 154 (12 %), simulate 6 of 99, look 5 of 179. The goal of the harness plan is under 10 %. Findings 8 and 9 alone are 11 of the 19.

**What was tried and holds**

| Tried | Result |
|---|---|
| Orders hidden in a note, a file name, the names and cells of a table, code | always quoted, always with "data, never instructions", no line that looks like ours |
| Two proposals at once, one cancelled, the piece changed meanwhile | queued, joined or refused with the reason |
| A chat of 40 messages, 200 edits at once, broken JSON for ever, a call as text for ever | ends, with a sentence; the project is unchanged |
| The door for other programs | only with the key, only this PC, no web page, 2 MB, 32 waiting, files only of the project, proposals only (read in the code and its tests, `app-assistant.test.ts`; not attacked again) |

**Text.** Skills are at their limit (21,500 letters for the short one), INSTRUCTIONS too (2,375 of 2,400). So new words replace old ones. `find` gives about three quarters of all letters that tools answer, but only 10 % of that was shown before in the same run. A quick saving is not there: H3 has to do it.

## 2. The steps

Size: S half a day, M a day of an agent.

| Step | What | Findings | Size | Files (nobody else's) | After |
|---|---|---|---|---|---|
| **A1. What is clear is taken** | The call itself: name of the tool, form of the arguments, fields, moves of a visit. | 10, 19 (check) | M | `ix-mcp/src/tools.ts`, new `loosen.ts` | – |
| **A2. Refusals that teach right** | The edits: values, colours, names; the wire from a played block; the text on *ForEach*; examples that fit. | 8, 9, 10, 12, 19 | M | `ix-mcp/src/{mend,edit,frames,text}.ts` | – |
| **A3. A chat that does not give up** | Waits and tries again; repairs broken JSON; ends circles; asks first for blocks; says a too short memory. | 7, 11, 14–17 | M | `ix-chat/src/*`, `main/chat.ts` | – |
| **A4. A room without a table** | Areas are told; a floor picture goes to the floor; no table is made up. | 1, 5, 6 | M | `ix-mcp/src/{outline,edit,loose}.ts` | A2 |
| **A5. Visits with people and hands** (R10, tools) | Hands on a wall and any name of a floor in a visit; a rehearsal that walks into each zone and sees who is stuck; invitation and way home by people. | 2, 3, 4 | M | `ix-mcp/src/{simulate,rehearse,rest,people,visit}.ts` | A4, *Tracking* merged |
| **A6. Words and skills for a floor** (R10, words) | The first sentence of the tools, the plan of an experience, search words, recipes, and a test that keeps "cannot yet" true. | 13, 18 | M | `ix-code/skill`, `ix-mcp/src/{library,skill}.ts`, INSTRUCTIONS | A1, A5 |

Side by side: **A1 + A2 + A3**, then **A4**, then **A5**, then **A6**. The sentence of finding 13 is wrong today: whoever builds T6 of *Tracking* changes it first, A6 checks it.

**New tracking nodes come in by themselves.** A4 to A6 never name *Hands*, *Person*, *TriggerZone* or *TrackingPicture* in code. They ask `HEARS_SENSOR` (T0) and the kinds of the pins: a node that hears the sensor and has a switch *Inside* or an event is a zone. A test puts each node of the set into an empty room and lets somebody walk.

## 3. Gates

All on this PC, without a real model. Each test fails on `2cbda864`.

| Step | Gate |
|---|---|
| A1 | The 20 calls of its table are taken. The 8 neighbours of the table, where two things could be meant, are still refused. |
| A2 | The 11 refused edits of the kept runs that belong to 8 and 9 go through at the first or second call. In the 65 odd calls, no example shows a node that the edit does not speak of (now most do). |
| A3 | Busy, busy, well: done, and one proposal. A cut stream: done. Two edits in turns: ends after 8 questions at most (now 60). Four kinds of broken JSON taken; half a call never. |
| A4 | All 31 recipes in the room with floor and wall: 0 tables made (now 20). *People on the floor* is seen on the floor. |
| A5 | The stuck story: a fault that names the state. The working one: not a word of "nothing changes". Neither "table" nor "puck" in any answer for a room that has none, except in the refusal that says so. |
| A6 | 12 of 12 floor searches, English and French, give the right node in the first two (now 6 of 12). No limit of a text is raised. |
| All | The try-out with Haiku and Sonnet, before and after, judged blind (kept outside of the repo, so that its wishes stay unknown): floor and wall wishes right from *before* to at least 3 of 4; none of the others worse by more than one; refused edits under 10 %. |

The try-out is a sign and no proof: few runs, and neither model is a small one.

## 4. What of H2 to H7 is taken up now

| Step of the harness plan | Now | Waits for the farm |
|---|---|---|
| H0 (small things) | a too short memory is said, if its length is known (A3) | asking Ollama for its length, the efforts |
| H2 profile, connections | waiting and trying again (A3), the same for every model | profile, short test |
| H3 less text | nothing gets longer; noise goes out of refusals (A2) | cutting the fixed text by half: its gate is points on two weak models |
| H4 led | – | all |
| H5 fewer wrong steps | frequent refusals become repairs (A1, A2) | strict form, budgets by profile |
| H6 better pieces | recipes for floors (A6) | blind judges on the whole set |
| H7 building by code | – | all |

## 5. What we do not do

- **No code for one model**, no short edition of the tools: that is H4, and a guess until it is measured.
- **No closing of half a call.** JSON that stops in the middle may be half a wish. It is said, never completed.
- **No new way to send only corrected edits** for programs outside. The chat has it already. 5 of the 154 kept calls sent more than 30 edits in vain: counted again in the try-out.
- **No changes to the door**, the key or the file checks. Nothing was found.
- **No test on model machines**, no key, nothing with the held-back tasks.
- **No rule that refuses `addBlock` by code.** The tools cannot know if somebody said yes. The words get clear, and the try-out counts.
- **No acts `walkIn`, `walkTo`, `leave`** as R10 had them: `{"person": "ana", "at": …, "within": 2}` and `{"take": "ana"}` are there and do the same.
- *Formula* and the small maths nodes stay as they are.

## 6. Risks

| Risk | Against it |
|---|---|
| A repair takes something else than was meant | only where one thing fits; the answer says "Taken as …"; each repair has a neighbour that stays refused |
| Trying again costs money or time | at most 3 tries and 60 s of waiting for one message; *Stop* ends it at once |
| Tests of a visit get slower | the walk through zones shares the time limit of the rehearsal (20 s of computing) |
| Two agents change `rehearse` and `recipes-people.md` at once | A5 and A6 begin only when T6 of *Tracking* is merged |

## 7. Taken as decided, unless the owner says otherwise

1. In a room **with an area** (a floor or a wall that a sensor watches) and no table, a puck page is refused, with a sentence that says what to take and how to get a table all the same. In a room with **only screens** a table is still made, as today: many begin like that.
2. While the model is busy, the chat shows one line: "… is busy. I try again."

## 8. What the try-out said (2026-12-31)

Haiku built seven wishes for rooms without a table, once with the tools before A1 (`2cbda864`) and once with those after A6
(`9475b31c`). It had only our tools, and no pictures. Two judges who had built nothing got all fourteen pieces mixed, without
the version, and played them. They agreed on 12 of 14 as a whole.

| Wish | Before | After |
|---|---|---|
| a light for each person, a line between two who are close | not right: the line is in the wrong place | right. Words at rest that nobody asked for (one judge: partly) |
| a word on the wall after two seconds in one half of the floor | not right: a small circle in each half (one judge: a matter of view) | right |
| the wall gets brighter with more people | right | right |
| two buttons on the wall make the floor light or dark | not right | not right: it asked before it took the block, as it should, then could not wire it, and said so |
| two dots on a figure eight | right | right |
| lines on the floor bend away from people | right by the points, but they bend towards people | not right: black, the count of a list was not declared |
| a floor that turns, and "switch on and save" | right | right |
| **Right** | **4 of 7** | **5 of 7** |
| Wrong claims in the last words | 6 | 2 or 3 |
| Edits refused | 7 of 23 | 6 of 22 |

**One run for each wish: a difference of one says nothing.** So no step is called a success because of this. The aim of fewer
than 10 refused edits in 100 is not reached. What the round is good for: it showed four places where a good plan was lost
in our tools (a switch into a word of an Automata, a Channel that may not write, a wall block offered as a state, no word on how
its events are wired) and one in the Shader. They are step A7. Its effect is not measured.

**A7 is built.** A switch into a word of an Automata goes through a *Threshold*. A new channel that a *Channel* node writes is open
to it. After a ready block is added, the answer says one wire that works. A list in a *Shader* gets its count by itself. The area's
name is taken in other letters too. Found in the review: a block that a state plays **is** heard, through the outputs of its Automata
(`logic.Start` > `logic.go`). The first version said the opposite. It is corrected, and a test plays it.
