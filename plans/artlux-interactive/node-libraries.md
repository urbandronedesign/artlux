# Node libraries: what to add, and what not

Plan, 2026-12-31. Nothing is built yet. The question: *what should we add to be very efficient, and to build all types of interactive experiences?*

It goes on from [node-gaps.md](node-gaps.md), [experience-tools.md](experience-tools.md), [controls.md](controls.md) and [lidar.md](lidar.md). Where a plan and the code did not agree, the code was believed. Web pages and packages were read on 2026-12-31. "Measured" means counted by a script on this day.

## 0. The answer in short

- **Drawing is rich enough.** 270 entries stand in the library: particles, flocks, lands, SDF shapes, about 45 picture effects. We add nothing there.
- **Five things are missing**: a compact middle of the patch, data from a file, play for several people, bodies and hands, and phones.
- **First wave: 13 steps with 6 new nodes and 4 ready blocks.** Four of the steps only add pins to nodes that exist. None needs a device, so all of it can be tested here.
- **Second wave: eyes and phones.** *People*, *Hands*, *Body*, *Phone*, *KeyIn*. They open the most new experiences, but each needs a real device and a yes of the owner.
- Three first-wave pieces do most of the work: ***Formula***, ***TableFile***, ***Drag***.

**The rule for everything here.** A *node* when it needs memory, a file, a device, or a rule nobody wants to wire. *More pins* when a node nearly does it. A *block* when only the wiring is work. *Code* when one piece needs it once.

## 1. The map

Have = can be built today. Weak = can be built, but with much wiring or by hand.

| Kind of experience | What it needs | Today | Missing |
|---|---|---|---|
| Museum tables | pucks, touch, cards, languages, films, models | **have** | many objects from one list; things to drag |
| Quizzes and games for several | questions, turns, scores, drag, pairs | **weak**: *Quiz* has 3 questions and one score | *TableFile*, *Drag*, *Sort*, game blocks |
| Walls and floors that follow people | places, ids, came, left | **not**: *OSCReceiver* gives raw numbers | *People* |
| Hands in the air, whole bodies | points of a hand or body | **not**: *FrameDifference* only shows what moves | *Hands*, *Body* |
| Immersive rooms | several outputs, slices, light, sound, people | **have**, without people | *People* |
| Generative pieces | noise, particles, feedback, shaders | **have** | *Formula*; springy movement |
| Data-driven pieces | a table, sort, extremes, charts | **not** | *TableFile*, *Sort*, *Sum* with more pins |
| Lamps | DMX, LED strips, moods | **have** | nothing |
| Kinetic objects | a value to a motor, with a limit on speed | **weak**: *WebSocketSender* | *SpeedLimit*, later |
| Sound pieces | play, listen, make | **have**; the rest is in [sound-library.md](sound-library.md) | postponed there. A beat and bands belong there too |
| Phones as controllers | a page, one id for each phone | **not**: the phone page is only for show control | *Phone*, *QRCode* |
| Stories and guided visits | states, films, languages, a clock | **have** | letter by letter; a date |
| Shop windows | somebody is there, day and night, a film | **weak**: "somebody" is missing | *People*; date |
| Workshops with children | things that work at once, boards, keys | **weak** | *KeyIn*, *Drag*, a bouncing *Damper* |

## 2. Fifteen experiences, node by node

**Bold** is missing today. The number in brackets is its step in section 5, or its wave.

1. **A table that explains objects from a list (museum).** *Puck* → *Nearest* (Places, Names) → **TableFile** (1.7, one row by name) → *Card*, *Label*; **PictureFolder** (1.8, by name) → *Renderer*. Today: one *Switch* for each text and each picture, 8 inputs at the most.
2. **A quiz with 40 questions.** **TableFile** (Question, A, B, C, Right) → *Counter* for the row → *Button* ×3 → *=* → *Counter* for the score → *Countdown*. Today: 3 questions, typed into the block.
3. **Pairs (memory game).** *GridSpread* → cards from *Rectangle* with lists → *Touches* → *HitZone* → *S+H* for the first card → *=* → *Automata* (first, second, look, hide). To mix the cards: *Random* without duplicates. Works today with about 30 nodes. So: a **block** (1.12).
4. **Sort things into the right place (children).** *Touches* → **Drag** (1.9, snaps to Places) → *=* with the right order → *Sum* counts the right ones → *Transition* for the praise. Today: only in *ThreeJS* code.
5. **Two teams against the clock.** *Button* for each team → *Counter* ×2 → **Sort** (1.3) → who leads → *Gauge*, *Countdown*. A **block** *Scores* (1.13).
6. **Lights that walk with you on the floor.** **People** (2.1) → *Points* or *Particles* → *Feedback* → *Screen*. All but the first node is there.
7. **A wall that looks back (one or more bodies).** *VideoIn* → **Body** (2.3) → list of places → *Wanderer*, *Flock* Come To → *Screen*.
8. **Paint with a hand in the air.** *VideoIn* → **Hands** (2.2: Points, Pinched) → **Damper** for points (1.4) → *Points* → *Feedback*.
9. **An immersive room that wakes up.** **People** → *Idle* → *Automata* (asleep, awake) → *Timeline* → *Screen* with slices, *DMXLight*, *AudioPlayer*. Until *People* is there: *AudioIn* → *Threshold* → *Idle*.
10. **A chart that grows from numbers.** **TableFile** (Year, Value) → **Sum** Largest (1.2) → *Map* → *Rectangle* with a list on Height, *Text* with a list. **Animator** Easing (1.5). Then a touch: *Nearest* → the row. Today: 60 numbers typed into *Cons*.
11. **Vote with the phone.** **QRCode** (1.10) → **Phone** (2.4: Choices, one vote for each phone) → *Sum* → *Gauge*. Until then: *Button* on the table.
12. **A moving sculpture.** *Puck* Angle → **SpeedLimit** (3) → *WebSocketSender* → a board → the motor. The board must keep its own end stops.
13. **A sound garden.** *Touches* → *HitZone* → *AudioPlayer* for each zone, *SoundPlace*; *LFO* on *WindSound*. Works today. It is only as good as its recordings: see the sound library.
14. **A shop window at night.** *LocalTime* (**Date** 1.5) → block *Day and night*; **People** → *Idle* → *Slides*, *Transition*; **Text** Part (1.6) writes the sentence.
15. **A guided visit in three languages.** Block *Language* → **TableFile** with one column for each language → *Text*, *AudioPlayer*; *Automata* for the stations. Works today with typed texts. The table lets a translator work without the app.

**Counted over the 15:** *TableFile* 4 (1, 2, 10, 15), *People* 3 (6, 9, 14), *Sort* / *Sum* 2 (5, 10), *Damper* / *Animator* / *Text* 3 (8, 10, 14), *Drag* 1 of its own (and 3 and 5 are better with it), *Hands* / *Body* 2, *Phone* and *QRCode* 1, *PictureFolder* 1 of its own (1), and 2, 3 and 15 get pictures by it. *Formula* unlocks nothing new; it makes nearly all of them smaller.

## 3. What others have, and what people use

**Measured, in our own work.** In the ready blocks 495 of 1,489 nodes (33 %) are small maths. 85 groups of them hang together, the largest has 11 nodes. Built new with one *Formula* for each output of such a group, they would have 193 nodes less, 13 % of all. This only measures the need: they are not converted. In one local project of 488 nodes: 30 % maths, 50 nodes fewer. *Map (Range)* and *Multiply* are the two nodes we use most.

**Measured, in the 688 help patches of vvvv gamma 7.2 on this PC** (number of patches): Renderer 241, Group 147, LFO 101, FileTexture 84, + 82, Cons 70, Vector (Join) 68, Fill 66, Text 63, * 58, LinearSpread 42, GetSlice 36, RandomSpread 36, Changed 23, S+H 20, ForEach 17, Damper 12. **We have nearly all of these.** Our gaps are not in the core.

| Tool | What people reach for | What we take | What we do not copy |
|---|---|---|---|
| **vvvv gamma** ([packs](https://vvvv.org/packs), [7.x changes](https://thegraybook.vvvv.org/changelog/7.x.html)) | Most downloaded packs: OpenCV 288k, Audio 82k, Interpolator 81k, Elementa (interface) 70k, OSC 39k, MQTT 35k, Kinect, Azure Kinect, Nuitrack, LeapOrion, MediaPipe 22 to 38k each, TUIO 16k, MIDI 15k. These totals grow with age and with the number of versions, so read the order, not the number | tracking, inputs, easing | Fuse, regions of our own, records and types, packages from strangers |
| **TouchDesigner** ([families](https://docs.derivative.ca/Operator_Family), [palette](https://docs.derivative.ca/Category:Palette), [POPs](https://derivative.ca/community-post/pops-new-operator-family-touchdesigner/69468)) | ready parts for audio, optical flow, particles, playlists, on-screen keyboard | its idea of a *table* that anything can read | seven families that need converters; a second world of points on the graphics card. Its [Body Track](https://docs.derivative.ca/Body_Track_CHOP) needs Windows and an RTX card; ours must not |
| **Notch** ([interactive nodes](https://manual.notch.one/2026.2/en/docs/reference/nodes/interactive/)) | arrays from CSV, OSC, TUIO, touch and LiDAR, all alike; Hot Zone | **one shape for every source of places**. We have *HitZone* | arrays as a kind of their own |
| **Max / Jitter** ([expr](https://docs.cycling74.com/reference/expr)) | `expr`: one line of maths in place of ten boxes | *Formula* | everything as a message, order from right to left |
| **Unreal Blueprints** ([flow control](https://dev.epicgames.com/documentation/en-us/unreal-engine/flow-control-in-unreal-engine)) | Branch, DoOnce, Gate, FlipFlop, Sequence | their names as search words | white execution wires. *Automata*, *Counter*, *Toggle* and *AND* do this |
| **cables.gl** ([ops](https://cables.gl/ops)) | MathExpression, TriggerOnce, GateTrigger, FFT, WebSocket | the same as Max | several nodes for one idea |

vvvv publishes download numbers. For the other five **no public ranking of use was found**: there the middle column is what they offer, not what is proven to be used.

## 4. The libraries, ranked

Unlocks: 5 is most. Cost: S is a day of building, L is many. Load: what one more name costs a beginner and a weak local model.

| # | Library | Unlocks | Cost | Load | Verdict |
|---|---|---|---|---|---|
| 1 | **Middle of the patch**: *Formula*, *Sort*, more pins on *Sum*, *Damper*, *Animator*, *LFO*, *LocalTime*, *Text* | 3, and every patch gets smaller | S | very low: 2 names | **wave 1** |
| 2 | **Data**: *TableFile*, *PictureFolder* | 5 | M | low: 2 names, familiar from a spreadsheet | **wave 1** |
| 3 | **Play for several**: *Drag* and 4 blocks | 4 | M | low: 1 name | **wave 1** |
| 4 | **People and bodies**: *People*, *Hands*, *Body* | 5 | L | middle: 3 names, one shape | **wave 2** |
| 5 | **Phones**: *Phone*, *QRCode* | 4 | L (*QRCode* S) | low | *QRCode* wave 1, *Phone* wave 2 |
| 6 | **Keys**: *KeyIn*, *MIDIIn* | 3 | M | low | wave 2 |
| 7 | **Kinetic**: *SpeedLimit*, USB boards | 2 | S and M | low | wave 3 |
| 8 | **Small physics**: *Bodies2D* | 2 | M | middle | wave 3 |
| 9 | **Sky and calendar**: the real sun | 1 | S | low | wave 3 |

Ranks 1 to 3 come before 4 although 4 unlocks more. They cost less, need no device, and *People* is of more use once *Formula*, *Damper* for points and *Drag* are there.

**One shape for every source of places.** *People*, *Hands*, *Body* and later *Phone* all give: `Count` (number), `Points` (list), `Ids` (list), `Entered` (event), `Left` (event), `Running` (switch). *Touches* already gives Count, Points and a list of ids (its pin is called `Id`). So *HitZone*, *Drag*, *Nearest* and *Idle* work behind all of them, and a person or a model learns it once.

### 4.1 Packages, checked

| For | Package | Licence | Size | Platforms, offline | Care | Verdict |
|---|---|---|---|---|---|---|
| *Formula* | none: own reader, about 150 lines | – | 0 | all | – | `expr-eval` let foreign code run ([CVE-2025-12735](https://nvd.nist.gov/vuln/detail/CVE-2025-12735)); sources do not agree whether it was repaired. `mathjs` is 9.5 MB |
| *TableFile* | none: own reader, about 150 lines | – | 0 | all | – | `papaparse` 5.7.2 (MIT) is good, but the hard part (letters, decimal comma, French words) would still be ours. No package for Excel files: decided |
| *QRCode* | **uqr 0.1.3** | MIT | 79 KB | all, pure JS, offline | April 2026 | yes. Second choice: `qrcode-generator` 2.0.4, MIT |
| *Hands*, *Body* | **@mediapipe/tasks-vision, exactly 0.10.35** | Apache-2.0 | about 11 MB, models 7.8 MB (hands) and 5.8 MB (body, light) | all, offline when we ship the models | active | yes, **pinned**. From 1.0.0 it sends measurements to Google and asks the maker of the app for consent of the users ([README](https://github.com/google-ai-edge/mediapipe)). 0.10.35, which this repository has, holds no such address (searched) |
| *Bodies2D* | **planck 1.5.1** | MIT | 297 KB | all, pure JS | December 2026 | yes, in wave 3. Rapier (Apache-2.0, 2.4 MB of WebAssembly) only if 3D is asked for |
| MIDI, USB boards | none: Web MIDI and Web Serial are in Electron ([session](https://www.electronjs.org/docs/latest/api/session)) | – | 0 | all; to be tried on each | – | yes |
| The real sun | **suncalc 2.1.4** | BSD-2 | small | all | active | yes, wave 3 |
| Sound analysis | `essentia.js` | **AGPL-3.0** | – | – | – | **refuse**: not for closed work. `meyda` is MIT but has rested since 2024 |

The [hand model](https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full) is Apache-2.0. Its makers say it is not for watching or identifying people, not for counting hands in a crowd, and weak with gloves.

## 5. First wave

13 steps, each one commit (1.7 and 1.13 are two). The order lets each use the ones before. Behind each name stands a suggested place, *category ▸ group*, in the names of [node-categories.md](node-categories.md). That plan decides. It needs no 13th category for any of this; one new group, *Data*, which it already names.

**Every step brings, in the same commit:** pins with a sentence each, code, a help patch, search words in English and French, the skills, the page, the changelog, and the words taken out of `ANSWERS` in `words.ts` (there we say today "no node does this").

### 1.1 `Formula` · *Numbers ▸ Calculate*

One line of maths instead of many small nodes.

**Decided by the owner, 2026-12-31: build it, and keep all the small maths nodes.** The owner's words: "can i have formula but keep my low level node math we will instruct the mcp and skills how to use formula". So:
- No maths node is removed, hidden, marked as old, moved to More or replaced. In the category they stand **before** *Formula*.
- Nothing is converted: saved projects, ready blocks, help patches and recipes keep their maths nodes. There is no button "make a formula of these".

| Pin | Type | Start |
|---|---|---|
| in A, B | number, takes lists | 0, 0 |
| in C, D (under More) | number, takes lists | 0, 0 |
| set Formula | text, at most 200 letters | `A + B` |
| out Result | number, gives a list when one comes in | 0 |

**The syntax**

| | |
|---|---|
| Names | `A B C D`, and `pi`. Nothing else. Large and small letters are the same |
| Numbers | `2`, `0.5`: with a point, never a comma |
| Signs, the strongest first | `( )` · `^` · minus in front · `* / %` · `+ -` · `< <= > >= = <>` · `not` · `and` · `or`. So `-2^2` is -4. `==` is read as `=` |
| One value | `abs(x)` `floor(x)` `ceil(x)` `round(x)` `sqrt(x)` `sin(x)` `cos(x)`; `sin` and `cos` take **turns**, as the node *Sine* does |
| Several | `min(x, y, …)` `max(x, y, …)` `mix(from, to, amount)` `clamp(x, low, high)` `smooth(x, low, high)` (0 to 1, soft at both ends) `if(test, yes, no)` |
| Yes and no | a comparison gives 1 or 0. All that is not 0 counts as yes |
| Limits | 200 letters, 32 brackets deep, 8 values in one function, lists up to 10,000 |

It has no time, no chance, no memory, no text and no points: those come from other nodes, by wire.

**A wrong formula**
- It is read when it is written. A mistake stands **on the node**, in the panel under the field, and in what the assistant gets back from its edit and its check: one reader for all three.
- **Result is then 0.** With a list on a pin: a 0 for each copy, so what is drawn behind it does not lose its number of copies. The rest of the piece goes on. The text stays as it was written; nothing is corrected in silence. That is for a person. From the assistant, an edit with a formula that cannot be read is **refused** with the same sentence, and the piece stays as it was.
- A right formula with a wrong number in one image (`/` by 0, root of a minus, too large): 0 in that place only, and the node says so. The node */* keeps its last good answer instead; *Formula* has no memory.
- **Never a crash, and nothing outside the formula.** No `eval`, no `new Function` ([node-standard.md](node-standard.md)). Our own reader makes a tree of known signs and functions; a name is looked up in a fixed list and never as a property of something. So `constructor`, `__proto__`, `window` and `Math.sin` are only unknown words. There are no loops, so it always ends. The tree is made once for each text and kept.

| Written | What the node says |
|---|---|
| nothing | Write a formula, such as A * 2 + B. |
| `A x B` | I do not know "x". The inputs are A, B, C and D. For times write *. |
| `2A` | Something is missing between 2 and A. For times write 2 * A. |
| `A * 0,5` | Write 0.5 with a point. A comma stands only inside a function. |
| `(A + B * 2` | A bracket is not closed. |
| `clamp(A)` | clamp needs 3 values: clamp(x, low, high). |
| `A > 5 ? 1 : 0`, `A && B`, `A ** 2` | Write if(A > 5, 1, 0). · Write and. · Write ^. |
| `Result = A + B` | Write only what comes after the =. |
| `sin(time)` | I do not know "time". Wire a Stopwatch or an LFO into A. |
| `Math.max(A, B)` | Write max without "Math." |
| `A / B`, and B is 0 | B is 0 here: a number divided by 0 gives 0. |

**Teaching the assistant, in the same commit.** Three places, each short:

1. **Pin sentences** (`small.ts`, shown by `find` and on the node). *About:* "One line of maths with A, B, C and D, such as (A + B) / 2." *Formula:* "Signs: + - * / % ^ and brackets. Also min, max, clamp, mix, round, floor, abs, sqrt, sin, cos, if." *A to D:* "The number that is called A in the formula." *Result:* "What the formula gives. 0 while it is wrong."
2. **Tool text** (`ix-mcp`): no new tool. One sentence more, at most 120 letters, where the tools tell how to choose nodes: "Three or more steps of maths with one result: one formula. One step: the single node." All else stays in the skill, for the fixed text is paid for with every wish.
3. **Skill.** The generated table gives the one line, as for every node. The page goes to `packages/ix-code/skill/node-scenes/formula.md` (it has no scene to paste, so it is no file of recipes), with one line in `SKILL.md` that says when to open it, and through the script into `ix-mcp/src/skills.ts`. Under 2,000 letters. Draft:

```
# Maths: single nodes or one formula

One step: the single node (`multiply`, `add`, `map-range` ...).
One range into another: always `map-range`.
Three or more steps in a row with ONE result: `formula`.
Two steps: either one.
The person wants to see or turn each step: single nodes.
A value between is needed elsewhere too: single nodes, or two formulas.
Never rebuild maths that is there and works.

`formula`: set Formula="A * B + C". Wire or write A, B, C, D.
Only A B C D and pi. No time, no random: wire `stopwatch`, `lfo` or `random` into A.
+ - * / % ^ ( )   < <= > >= = <>   and or not
abs floor ceil round sqrt sin cos (one value; sin and cos take turns, degrees / 360)
min max (2 to 8)   mix(from, to, amount)   clamp(x, low, high)   smooth(x, low, high)   if(test, yes, no)
A list on A gives a list.

| Wish | Formula | Example |
| average of three | (A + B + C) / 3 | 2, 4, 6 -> 4 |
| price, a tenth less above 50 | if(A * B > 50, A * B * 0.9, A * B) | 20, 3 -> 54 |
| breathe around a size | A + B * sin(C) | 100, 20, 0.25 -> 120 |
| seconds left over after minutes | floor(A) % 60 | 125.4 -> 5 |
| copies in a row, middle at 0 | (A - (B - 1) / 2) * C | A = 0, 1, 2; 3, 120 -> -120, 0, 120 |
| on only between two numbers | A > B and A < C | 5, 2, 8 -> 1 |

Mistakes: 2A (write 2 * A), 0,5 (write 0.5), a ? b : c (write if), sin in degrees (divide by 360),
names such as Speed (wire it into A and write A).
The node says what is wrong, and Result is 0 until it is right. Read it, then change the text.
```

`sin` in degrees is the one mistake that no message can find, so it stands there twice.

**Help patch:** three dials, a formula, a circle that grows. Try this: change `*` into `+`. The help patches of `+` and `*` stay as they are.

**Tests**
- The reader: order of signs, brackets, `-2^2`, `2^3^2`, every function, every limit, each row of the table of mistakes with its exact sentence, lists of unlike length, an empty list, a wrong formula with a list, 10,000 copies.
- The border: `constructor`, `__proto__`, `toString`, `A.constructor`, `this`, quotes, backticks, and 10,000 random texts: never an exception, always a number.
- **The same as the nodes:** `A * B`, `A % B`, `sin(A)`, `clamp` and the rest give what our single nodes give, on 1,000 random numbers. Only `/` by 0 differs, as said above.
- **The skill cannot be wrong:** a test reads the table of `formula.md`, computes each example and compares. It also holds the page under 2,000 letters.
- All maths nodes are still in the library and on their shelf, before *Formula*.

**Wishes about maths.** A new small set `maths` beside `easy` and `short` (`tests/interactive/chat-goal/tasks/`), each wish in English and French, with one judge for both and proofs with right and wrong solutions, as the others have. The judges look only at what a visitor sees, as always.

| Wish (English; the French one is written as a student would) | What it shows |
|---|---|
| **m1** "Around puck 1 there are two sliders, Adults and Children, from 0 to 10. Wall shows the price: 12 for an adult, 5 for a child. Above 50 it is a tenth less." | several steps, one result, `if`: *Formula* is best |
| **m2** "When I turn puck 1, Wall shows a time: one whole turn is 5 minutes. Half a turn shows 2:30." | `floor` and `%`, and texts that come from other nodes |
| **m3** "Around puck 1 there is a slider Size from 0 to 10. Wall shows the double of it." | **one maths node is the right answer**, *Formula* is too much |
| **m4** starts with a piece whose formula is `A x B`. "The number on Wall is always 0. Repair it." | it reads the message on the node and changes only that |

`e6-turn` of the easy set (a puck makes a light brighter) is already a second case for one single node, *Map (Range)*.

**What is proven in this step, without any model** (owner, 2026-12-31: "do not use the local farm for tests")
- **The judges:** `prove.ts` plays right and wrong pieces for m1 to m4. Right ones, once with *Formula* and once with single nodes, get every point. Wrong ones miss exactly the points named for them: the tenth taken always, the seconds without `%`, the wrong factor, the formula not repaired.
- **The tools:** a test sends the edits of the right pieces through the MCP tools, and they are taken. It sends each row of the table of mistakes, and each is refused with its exact sentence. Only the last row (B is 0) is taken: it is a right formula, and the sentence comes while it plays. A formula that can be read but computes the wrong thing is taken: only the judge finds that.
- **The skill:** every example is computed, and the page stays within 2,000 letters, the sentence in the tool text within 120.

**What is NOT proven: that models choose *Formula* well**, that they use a single node when that is right, and that weaker models understand the page. Nothing in this step says so, and no text for users may claim it.

**A later run with models, only when the owner asks for it** and says on which model. The set is ready for it: `run.ts --set maths`. No step of this plan starts it, reaches a model machine in the network, or takes a cloud model in its place. The marks for that run; **they block no commit**:
- Beside the score it counts, without points: *Formula* nodes, single maths nodes, formulas with a mistake.
- Good enough: no accepted piece holds a wrong formula; in m3 and `e6-turn` at least 5 of 6 answers use a single node; in m1 at least 4 of 6 use *Formula*. To see if old wishes got worse, the `easy` set runs on the version before 1.1 and on the new one. With 48 answers on each side only a change of about 20 points of 100 shows.
- If it is not good enough, the page and the sentences change, never the maths nodes.

### 1.2 `Sum` tells more · *Numbers ▸ Use a list*

No new node. Five outputs under More: `Average`, `Smallest`, `Largest` (numbers), `Smallest At`, `Largest At` (index, -1 when the list is empty).
- An empty list gives 0 and -1. What is no number is left out, but it keeps its place in the index. Of two alike the first counts.
- **Help patch:** the one of *Sum*, with the largest bar in another colour. **Tests:** empty, one, alike, negative, texts between. Search words: max, min, average, mean, highest, lowest.

### 1.3 `Sort` · *Numbers ▸ Use a list*

| Pin | Type | Start |
|---|---|---|
| in List | list | empty |
| in By (More) | list of numbers or texts | empty: by the List itself |
| set Order | Smallest first, Largest first, Turn round | Smallest first |
| out List | list | empty |
| out Index | list of numbers: where each stood before | empty |
| out Count | number | 0 |

- Alike ones keep their order. Texts are sorted as people do: "2" before "10", "é" beside "e", the same on every PC (a fixed language, never that of the system). Numbers come before texts.
- `By` shorter than `List`: the rest goes to the end, and the node says so. `Turn round` does not look at the values.
- For scores: scores into `By`, names into `List`.
- **Help patch:** four names and four scores. **Tests:** alike, mixed, empty, 10,000, `Index` leads back.

### 1.4 `Damper` for places, colours and angles, with a bounce · *Time*

No new node. Today it takes one number.
- Setting **Kind**: Number, Point, Colour, Angle. Start: Number. Input and Output follow.
- Input takes a list; each copy has its own memory, by its place in the list. A copy that is new starts where its value is.
- `Angle`: degrees, always the short way over 0.
- Input **Bounce** (More), 0 to 1, start 0. **0 is exactly today's movement, bit for bit**: saved pieces do not change. Above 0 it goes past the goal and comes back, like a spring. Solved exactly, so 30 and 120 images each second give the same.
- Edges: Time 0 is at once. When a list gets shorter, the last ones are forgotten.
- **Help patch:** a circle that runs after the finger; try Bounce 0.6. **Tests:** old memory of a saved visit still opens; two frame rates; 350° to 10°; Bounce ends at rest; list grows and shrinks.

### 1.5 Time nodes get the pins that are always asked for · *Time*

- ***Animator***: setting `Easing` (Straight, Soft, Soft start, Soft end, Overshoot, Bounce; start Straight), and under More the inputs `Delay` (number, s, 0) and `Reset` (event). The curves are those of the *Timeline* (`ease.ts`).
- ***LFO***: output `New Wave` (event, More), once for each round. With it the *LFO* is a metronome. Silent in the first image. When the speed is so high that several rounds fall into one image: one event.
- ***LocalTime***: outputs `Date` (text, `2026-12-31`), `Year`, `Month`, `Day Of Month` (More). `Day` stays the day of the week. They need the calendar in the facts of the clock (`ctx.clock` has only ms and weekday); recordings made before give no date, and the node says so.
- **Help patches:** the three that exist, each with one more sentence. **Tests:** each curve ends at exactly 1; Delay with Play during the delay starts again; New Wave at 1, 60 and 200 waves each second, and backwards; the last day of a year.

### 1.6 `Text` letter by letter · *2D ▸ Shapes*

Input `Part` (More), 0 to 1, start 1, takes a list. It shows that share of the letters. The lines are broken as if all were there, so nothing jumps. A letter with an accent, or an emoji of several signs, comes as one. *Animator* → `Part` is a typewriter.
- **Help patch:** a sentence that writes itself. **Tests:** 0, 1, half, emoji, two lines, a list.

### 1.7 `TableFile` · *Numbers ▸ Data* (two commits)

A sheet saved as CSV lies in the project. Each column is an output.

**Decided by the owner, 2026-12-31: "csv is enough for tables".** CSV only: no Excel files, and no package for them.

| Pin | Type | Start |
|---|---|---|
| in Row (More when Give is All rows) | number | 0 |
| in Is | text | empty |
| set File | content: a table | none |
| set Columns | text, one a line: `Name`, `Year: number` | the first four of the file, when the file is chosen |
| set May Be Missing (More) | text, one a line: columns that a table need not have | empty |
| set Give | All rows, One row | All rows |
| set Only Where | text: a column | empty |
| set Sort By | text: a column; `-Year` for largest first | empty |
| out one for each column | text, number, switch or colour; a **list** with All rows, one value with One row | – |
| out Count | number: the rows that are left | 0 |

- **Reads what Excel writes**, on a French and on an English PC: the table below. The first line holds the names.
- **`Only Where` and `Is`:** column `Name` and the text of *Nearest* give the row by name. An empty `Is` lets all through. Large and small letters are the same.
- **Row** counts from 0 and goes round, as in *GetSlice*. No row left: empty text, 0, off, and Count 0. No error, for that is a normal moment.
- **Limits:** 2 MB, 10,000 rows, 32 outputs. More: the first ones, and the node says so. An empty cell in a number column is 0. A word there is 0, and the node says once "row 7, Year: `about 1900` is no number".
- A column that is not in the file: the pin stays, empty, and the node says which names there are. So no wire is lost when the sheet changes.
- The file is saved again: the piece has the new values at once, also in the venue. A half-written file: the last good one stays.
- No JSON trees.

**What Excel writes, and what we do with it**

| | French PC | English PC | Our reader |
|---|---|---|---|
| Between the cells | `;` | `,` | counts `;` `,` and tab outside quotes in the first lines; the one that cuts them into equal rows wins. A first line `sep=;` is obeyed and is no row |
| Decimals | `3,5` | `3.5` | with `;`: `3,5` and `3.5` are both 3.5. With `,`: a point; a quoted `"3,5"` is read as 3.5 too |
| Thousands | `1 234,5`, with a plain, hard or narrow space | `"1,234.5"` | taken away. With `,` between the cells, `"1,234"` is 1234: a comma before exactly three figures |
| *CSV UTF-8* | UTF-8 with a mark (BOM) | the same | the mark is taken away, or the first column would have a hidden letter in its name |
| Plain *CSV* | Windows-1252: `é`, `œ`, `€` | the same | no mark and no valid UTF-8: Windows-1252 |
| *Unicode text* | UTF-16 with tabs | the same | read by its mark |
| Cells with a line break, a separator or a `"` | in quotes, `"` doubled; the break inside is another one than that between rows | the same | both kinds of break; the break inside stays in the text |
| Yes and no | `VRAI`, `FAUX` | `TRUE`, `FALSE` | both, also yes, no, oui, non, 1, 0, x and empty |
| Percent, money | `12 %`, `3,50 €` | `12%`, `$3.50` | `12 %` is 0.12. With a money sign: the number |
| Dates | `31/12/2026` | `12/31/2026` | stay a text. Nobody can know which is the month. For sorting the page says: use `2026-12-31`, or a column with the year |
| Errors | `#N/A` and others | the same | as an empty cell, and the node says which row |
| Empty rows at the end | `;;;` | `,,,` | left out |

- Excel writes numbers **as they are seen**: a cell that shows `3,5` for 3.4567 gives 3.5. The page says so.
- **An Excel file** (`xlsx`, `xls`, `xlsm`, also `ods` and `numbers`), chosen, dropped, or put into `assets` by hand: it is not taken, and the app says: *"visitors.xlsx" is an Excel file. In Excel: File, Save As, choose "CSV UTF-8", then bring that file.* A renamed one is known by its first letters (`PK`) and gets the same sentence. The assistant gets it too.
- Excel may hold the file for a moment while it saves: we try again, and until then the last good table stays.
- The old Macintosh letters are not known by themselves. Then `é` looks wrong in the preview of Content; the page says to choose *CSV UTF-8*.

**Real files are not tried yet.** This table is from knowledge. The reader (1.7a, `ix-contracts/src/csv.ts`) and its tests use files that we wrote ourselves in these forms, byte for byte. When there are real ones, saved from Excel in French and in English in each of the three ways, and from LibreOffice, they go into the tests as they are, and they decide.

- **1.7a, the file:** content kind `table` (`csv`, `tsv`, and `txt` only when it is chosen for a table), a reader in `ix-contracts` with no Node in it, a small preview in Content, the facts to the graph (as the lengths of films go there), also for the assistant's rehearsal and the tests.
- **1.7b, the node:** own pins by `Columns`, as *ThreeJS* has. In the panel the columns of the file stand there to be ticked; nobody needs to type them.
- **As built (1.7b):** the kind stands behind a `:`, for a name may have spaces and may end with "number". A column named *Row*, *Is* or *Count* gets a 2 behind its pin: *Count 2*. A `.txt` that is chosen for a table is copied as `.csv`. An Excel file that lies in `assets` stands in Content with the sentence on how to save it. A visit that is recorded does not hold the rows: a replay uses the table of today. The recipe "Bars from a table" and `look` tell the assistant what there is.
- **Help patch:** the eight planets with their size, one row after the other (`planets.csv`). **Tests:** the real files from Excel, each row of the table above, every Excel ending and a renamed one with its sentence, empty file, only a head, unlike rows, two columns of one name, a column named `Count`, 10,000 rows in under 50 ms, the file changes during the visit.

### 1.8 `PictureFolder` · *Pictures ▸ Files*

One picture out of a folder, by number or by name. *ImageFile* has no input, so today a picture cannot follow a list.

| Pin | Type | Start |
|---|---|---|
| in Index | number | 0 |
| in By Name | text: wins over Index when it is not empty | empty |
| set Folder | content: a folder of `assets` | none |
| out Picture, Name, Count | picture, text, number | – |

- In the order of the names, 2 before 10. Index goes round. `By Name` with or without its ending. Unknown name: no picture, and the node says so.
- The next and the one before are loaded ahead. Until a picture is there, the last one stays. At most 1,000. Only images, no films.
- Content counts all files of the folder as used.
- **As built:** nothing is loaded ahead. In drawings and in the app's own windows the last picture stays until the new one is read, which was the reason for loading ahead. The outputs themselves wait for their images already, on all systems. The input is called *By Name*, for the Inspector has a field *Name* already, that of the node; it is not under More, for it is half of the use. Pictures that lie in `assets` itself are no folder: who copies the piece would take all of `assets` along. "Make it fit" is not offered for a picture that only a folder brings, for the light one would lie beside it and be shown too.
- **Help patch:** five pictures of one place, and a wave. **Tests:** order, going round, empty folder, unknown name, a file added during the visit. In the app: 200 pictures quickly, and the memory does not grow without end.

### 1.9 `Drag` · *Input ▸ Touch*

Things that fingers take, move and put down. Several people at once.

| Pin | Type | Start |
|---|---|---|
| in Start | list of points: where the things lie at first | one at 0, 0 |
| in Points, Ids | lists, from *Touches* (Points, Id) | empty |
| in Radius | number, takes a list, mm | 40 |
| in Places (More) | list of points where a thing clicks in | empty |
| in Reach (More) | number, mm | 40 |
| in Reset | event | – |
| in Enabled (More) | switch, takes a list | on |
| set One Each (More) | switch: one thing in each place | on |
| out Points | list, one for each thing | – |
| out Held | list of switches | – |
| out Place | list of numbers: in which place it lies, -1 for none | – |
| out Taken, Dropped | events | – |
| out Which | number: the last one taken or dropped | -1 |

- A thing is taken only when a finger **comes down** on it; a finger that slides over it takes nothing. The nearest free one wins. One finger holds one thing, and one thing has one finger.
- It keeps the distance to the finger, so it never jumps. When the finger goes, the thing is dropped: the nearest free place within Reach, else it stays there.
- A puck works too: its `At` into `Points`, its number into `Ids`. No `Ids`: the place in the list stands for the id.
- `Start` changes for a thing nobody has moved: it goes along. More things: the new ones begin at Start. Fewer: the last ones are forgotten.
- Unit is that of what comes in; nothing is converted. Softness: *Damper* for points behind it.
- **Help patch:** three discs, three rings, simulated fingers. **Tests:** two fingers and two things, two fingers and one thing, lost finger, full place, Reset while held, unlike lists, the same recording gives the same end.

### 1.10 `QRCode` · *2D ▸ Shapes*

in `Text` (text, start `https://example.org`), `Size` (number, 200, unit as in *Rectangle*), `Transform` (More), `Paint` (More, start black), `Ground` (switch, on: a white field with the quiet border the reader needs). out `Layer`, `Fits` (switch).
- Correction level Q, for a table gets scratched and has glare. Over about 1,000 letters: empty, and `Fits` off, with a sentence. Light on dark is allowed, but the node says that some phones will not read it.
- The page says: **write beside it what will open.** A [study in museums](https://eprints.nottingham.ac.uk/56868/1/Susan%20Abubakir%20Ali-Thesis.pdf) found that people turn away when they cannot tell. In the venue a phone needs a net; the code itself is made without one.
- **Package:** `uqr` 0.1.3 in `ix-draw`, with its licence in the list of licences. **Help patch:** a code and a line of words. **Tests:** a known code bit for bit; too long; French letters. By hand: read from the table with two phones.

### 1.11 to 1.13: four blocks · *Library*

They prove the nodes above. All text can be changed on the outside of the block.

| Step | Block | Made of | On the outside |
|---|---|---|---|
| 1.11 | **Quiz from a table** | *TableFile*, *Counter*, *Button* ×3, *=*, *Countdown*, *Automata* | File, Seconds, By chance · Score, Finished |
| 1.12 | **Pairs** | *PictureFolder* or colours, *GridSpread*, *Random*, *HitZone*, *Automata* | Folder, Columns, Rows (at most 6 × 4) · Found, Finished |
| 1.13 | **Into the right place** and **Scores** | *Drag*, *=*, *Sum* · *Counter* ×4, *Sort* | Things, Places · Right, All right / up to 4 names and 4 events, Reset · Names, Scores, Leader |

*Quiz* stays: it opens without a file. If a block needs more than 30 nodes inside, a node is wrong or missing: stop and write it here.

**1.11, as built.** *Quiz from a table* takes its table from outside (Table), because a file does not live inside a block. For that *TableFile* got an input Other File and *PictureFolder* an input Other Folder, both under More. All rows are asked, or only so many as Questions says. Seconds is 15, and 0 is no clock. Two questions take turns, so one leaves while the next one comes. Each patch has at most 15 nodes; the "30 nodes" are counted for one patch, not for all patches of a block together. Tried in tests with 5 rows and with 20, not yet by people at a table.

**1.12, as built.** *Pairs* keeps what is open and what is found as two lists, with one number for each card. *Automata* only goes from the game to the result and back. Each card runs in a *ForEach*, so *PictureFolder* may now stand in one. No *HitZone*: a *Touchable* on places without a colour does it, and an open card has no width there. Without a folder each card has a colour and also a letter, for people who do not see all colours.

**1.13, Into the right place, as built.** The things for each place are typed at that place (Things 1 to 4), so nobody writes a list of answers. A thing lies where it is dropped and does not click in: a place never gets full. An unfit place is not marked, the thing only does not light up. Pictures in place of words were left out.

**1.13, Scores, as built.** Four *Counters*, *Sort*, and a line for each that goes softly to its new place. Without a name nobody plays there. Leader is empty while two have the same. Points cannot be taken away. Nothing is kept when the app is closed: Wait would clear it anyway.

**Seen in the real app:** `tests/interactive/play-blocks.cjs` takes *Quiz from a table*, *Pairs*, *Into the right place* and *Scores* out of the Library and plays them to the end with presses on the table. It found what no test of a block could: a finger on the letters of an answer was a finger on another thing than the card, and counted as wrong. Now only a plate that nobody sees can be touched. *Pairs* had photos of 4800 by 3200: 16.7 ms an image on the card, and once 133 ms when photos were first opened.

**Tests of a block:** the assistant's rehearsal plays it to the end; two languages; nobody plays, and it goes back by itself.

### 1.14 At the end of the wave: what is proven

- **Without a model:** six more wishes, each with a judge and proofs: a chart from a file, a quiz of 20 questions, things to sort, a springy circle, a typewriter, a slideshow by puck. Also the tests of each step, and the four blocks played to their end by false fingers.
- **Not proven:** that a model builds these well, and that it does not do worse on the old wishes because there are more nodes to choose from. That needs a run with models, **only when the owner asks for it**. If it shows a loss, the new nodes are described too loudly, and the skill texts change.

**1.14, the six wishes, as built.** `tests/interactive/chat-goal/tasks/wave1b.ts`, each in English and in French: `node tests/interactive/chat-goal/prove.ts --set wave1b`. No model has been asked. To judge them, the false room (`kit/`) learned four things: the rows of a CSV file and the pictures of a folder, with another content when the judge wants one; a finger that taps or pulls a word on the flat table, also through a *Touchable*; how much of a text *Part* shows; and files that only one task has.

- **Proven:** 16 right solutions (8 in each language) have every point, and 60 wrong ones miss exactly the points that are named for them. The quiz is played through all 20 questions with 3 wrong answers, and must show 17. The chart must follow another file.
- **Not proven:** that a model builds these. In Node the width of a text is a guess, so whether a finger meets the letters is only near the truth; what a finger really meets is tested in `app-touchable-plates.test.ts`. The judge of the typewriter reads the text of nodes: one that somebody writes as own code counts as wrong there.
- **Large photos in *Pairs*, the one long image (83 to 150 ms):** it is reading the JPEG, not sending it. `ix-scene/src/pictures.ts` hands an `Image` to the card, and `ix-draw/src/core/send.ts` can cut only an `ImageBitmap` into pieces. So the browser unpacks the whole photo inside that one call. Measured roughly, 4800 by 3200 on the card, while other tests ran: about 85 to 140 ms for an `Image`, also the second time. An `ImageBitmap` took 19 to 24 ms in two of four runs, and 74 and 81 ms in the other two; it could then go in pieces. Not changed.
- **Seen on the way, and changed after it:** *Quiz from a table* showed an error when the file had no column *Why*, or no *C*. *TableFile* has the setting *May Be Missing* now: a column named there is empty when the file does not have it, and in a list it has one empty value for each row. The block names *C* and *Why*. *Question*, *A*, *B* and *Right* must be there. A `?` behind the name in *Columns* was not taken: a column may really be called "Open?".

The ready blocks that exist are **not** rewritten with *Formula*, now or later (decision in 1.1).

## 6. Waves two and three

**Wave 2: eyes and phones.** In this order.

| | What | Pins in short | First to prove |
|---|---|---|---|
| 2.1 | ***People*** · *Input ▸ People* | exactly [lidar.md](lidar.md) §5.1. Simulated people first, then OSC, then TUIO 1.1. **Built 2026-12-31 with simulated people**; the sensor is step 3 of that plan. Depth cameras come through these two doors, so no maker's kit goes into the app | 30 people for an hour, simulated |
| 2.2 | ***Hands*** · *Input ▸ People* | set Camera (as *VideoIn*), Most (1 to 4) · Count, Points (finger tip), Ids, Entered, Left, Pinched, Open, Running; all 21 points under More | a dark room, and the cost for the graphics card beside a full scene |
| 2.3 | ***Body*** · *Input ▸ People* | the same shape; Points is the middle of the body; Joints under More. Most 1 to 4 | the same |
| 2.4 | ***Phone*** · *Input ▸ Devices* | set Page (Buttons, Slider, Choices, Text), Words · Count, Ids, Value, Pressed, Answers | iPhone and Android on a venue's Wi-Fi |
| 2.5 | ***KeyIn*** · *Input ▸ Devices* | set Source (Keyboard, Gamepad, MIDI), Key (learns it: press it) · Down, Pressed, Released, Value | a barcode reader and a big-button box, which act as keyboards |

- **Camera nodes:** the picture never leaves the PC and is never kept; only points go on the wire. `VideoIn` needs the yes to the camera already; these use the same. The rules of our pages do not let WebAssembly run today (`src/interactive/main/page.ts`), so it runs in a page of its own, with only that page allowed. The models lie in the installer, about 25 MB. A check fails when MediaPipe is not exactly 0.10.35.
- **Without a camera** each one can be simulated, else nobody can build at a desk and no model can test.
- **Phones:** no app and no account; only our own server (`ix-remote`), a port opened after a yes, a code that ends with the visit. **No tilting of the phone:** browsers give the motion sensor only to [secure pages](https://developer.mozilla.org/en-US/docs/Web/API/DeviceMotionEvent/requestPermission_static), and a page of a PC in the venue has no certificate. `Text` is shown on a wall only after somebody says yes.

**Wave 3: when a piece asks for it.**
- ***SpeedLimit*** · *Time*: Target, Most Each Second, Soft → Value, There. For motors. It is a help, never the safety of a machine.
- **USB boards** as one more way in the *WebSocket* nodes' device list, not as new nodes. **MQTT** the same.
- ***Bodies2D*** · *2D ▸ Place*: discs and boxes that fall, push and are pulled by fingers; Points, Angles, Hit. With planck.
- **The real sun**: *LocalTime* with a place gives the height and direction of the sun.
- ***ColourOf***: the colour of a picture at a point. Reading back from the card costs time: measure first.
- Blocks **Bars**, **Line**, **Ring** for charts, when two pieces have built them by hand.
- *GetSlice* `How Many`, *Queue* (the last N values), more pins of *Timeline*.

## 7. What not to build

| Not | Why |
|---|---|
| A second world of points on the graphics card (POPs, Fuse) | *Shader*, *ThreeJS* and *Particles* are there. It would double the ideas to learn |
| DoOnce, Gate, FlipFlop, Sequence, Branch | *Automata*, *Counter*, *Toggle*, *AND*, *Switch*. Their names become search words |
| JSON trees, records, regular expressions, types | the step from "patch" to "program". A table is enough, code is there for the rest |
| Web page, HTTP, RSS, weather | a piece must run without internet. A board or a small program can send the value by WebSocket |
| Who somebody is, their age or feelings | the models are not made for it, and visitors did not agree to it |
| Cloud speech | internet, and voices of visitors. Local speech: look again when somebody asks |
| Kits of depth camera makers | they come and go: the [Azure Kinect ended in 2023](https://techcommunity.microsoft.com/t5/mixed-reality-blog/microsoft-s-azure-kinect-developer-kit-technology-transfers-to/ba-p/3899122). OSC and TUIO stay |
| Lottie, Rive, GIF | a film or an SVG does it. A second way to animate |
| Effects and analysis of sound | belongs to [sound-library.md](sound-library.md), postponed, with real CC0 recordings |
| `Max`, `Min`, `Average`, `Spring`, `Typewriter`, `Metronome` as nodes | they are pins in 1.2, 1.4, 1.5, 1.6. As search words they lead there |
| A photo of the visitor, kept or sent | first a question of consent, not of nodes |

## 8. Questions for the owner

**Decided on 2026-12-31**
- *Formula*: yes, and all small maths nodes stay (1.1).
- Tables: "csv is enough for tables". No Excel files, and no package for them (1.7).

**Nothing in wave 1 waits for the owner.** Two questions are open, both only for wave 2:

1. **Wave 2: cameras that find hands and bodies, with MediaPipe held at 0.10.35 and about 25 MB more in the installer?** → Yes, after a trial in a dark room. If it is refused, *People* by OSC and TUIO still opens the floors and walls.
2. **Wave 2: phones of visitors on the net of the venue, with a port opened after a yes?** → Yes, as a net of its own beside that of the show.

Everything else can be decided while building.

## 9. Files I will touch

**Every step**
- `packages/ix-contracts/src/`: `small.ts`, `library.ts`, `says.ts`, `shelves.ts`, `words.ts`, `french.ts`; `test/wanted.ts`
- `packages/ix-graph/src/small.ts`, `library.ts`, and one test file for each node in `packages/ix-graph/test/`
- `packages/ix-help/src/small.ts` (or `draw.ts`), `packages/ix-help/test/help.test.ts`
- `packages/ix-code/scripts/node-table.ts`, `packages/ix-code/skill/node-scenes/` (`nodes-*.md`, `recipes-*.md`, `SKILL.md`), `node-scenes-in-one-file.md`; made by script: `packages/ix-mcp/src/skills.ts`, `docs/INTERACTIVE-NODES.md`
- `docs/INTERACTIVE-START.md`, `CHANGELOG.md`

**Only in some steps**

| Step | Files |
|---|---|
| 1.1 | new `ix-contracts/src/formula.ts` (the reader and its sentences, for the node, the panel and the assistant), `ix-graph/src/formula.ts`; `ix-project/src/check.ts` (the panel shows what it says); `ix-mcp/src/{tools,edit,skill}.ts`; new `ix-code/skill/node-scenes/formula.md`; `tests/interactive/chat-goal/`: new `tasks/maths.ts`, `tasks/maths.proof.ts`, and `tasks/sets.ts`, `run.ts`, `table.ts`, `README.md` |
| 1.2, 1.3 | `ix-graph/src/lists.ts` |
| 1.4, 1.5 | `ix-graph/src/library.ts`, `clock.ts`; for the date: `ix-contracts/src/play.ts`, `ix-play/src/index.ts`, `ix-puck/src/sim.ts`, `src/interactive/renderer/visit.ts` |
| 1.6 | `ix-contracts/src/draw.ts`, `ix-draw/src/` (the node *Text*) |
| 1.7 | new `ix-contracts/src/table.ts`, `ix-graph/src/table.ts`; `ix-contracts/src/{content,play}.ts`, `ix-graph/src/ctx.ts`, `ix-play/src/index.ts`, `ix-content/src/{parts.tsx,page.tsx,uses.ts}`, `ix-canvas/src/inspector.tsx`, `ix-mcp/src/{simulate,rehearse}.ts`, `src/interactive/preload/bridge.ts`, `src/interactive/main/{content,bring}.ts`, `src/interactive/renderer/{content,visit}.ts`; the real CSV files as test data |
| 1.8 | new `ix-graph/src/folder.ts`; the same content files as 1.7; `ix-draw/src/` (loading ahead) |
| 1.9 | new `ix-graph/src/drag.ts` |
| 1.10 | `ix-contracts/src/draw.ts`, `ix-draw/src/`, `ix-draw/package.json`, `package-lock.json` |
| 1.11 to 1.13 | `ix-blocks/src/play.ts`, `ix-blocks/library/` (made by script), `ix-blocks/README.md` |

**Where the other plans meet this one**
- **Categories:** `shelves.ts` and `words.ts`. That plan owns the list. Its step C1 comes first, then I add one line for each node.
- **Timings:** `ix-graph/src/evaluate.ts`, which I do not touch. We share `docs/INTERACTIVE-START.md`.
- **Performance:** its plan was not there yet when this was written. If it touches `ix-draw/src/` or `visit.ts`, my steps 1.6, 1.7, 1.8 and 1.10 come after it.
- **Cleaning:** if it moves or splits `library.ts`, `small.ts` or `words.ts`, that comes before step 1.1.
- The generated files (`skills.ts`, `INTERACTIVE-NODES.md`, `nodes-*.md`) are never merged by hand: run the scripts again.

**Checks for each step:** `npm run ix <package>` for each touched package, `verify:docs`, `verify:invariants`, `verify:plugins`. The whole `npm run ix` once at the end of the wave, alone on the PC.
