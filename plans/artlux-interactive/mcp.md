# The MCP server: designing a piece with an assistant

> **Status:** 2026-12-25. **Built:** the tools in `packages/ix-mcp`, on a project folder; and the door in the running app, with *Propose* only (§2, §9). §10 says what is missing.
> **For any assistant that speaks MCP**: a local model in Open WebUI or LlmOnLan, Claude Code, others. How LlmOnLan is to be changed: [llmonlan.md](llmonlan.md).
> Part of [ArtLux Interactive](../artlux-interactive.md). Completes [tools-and-templates.md §8.1](tools-and-templates.md#81-an-mcp-server-to-design-quickly-with-claude). *Assistant* means the model and its program, whichever it is.

## 1. In short

- **You say what you want; the assistant proposes it in the open app.** It can try it first with two simulated visitors.
- **Few tools,** eleven at most, and three for a show. They use the same commands as the app's own buttons, so the assistant makes nothing that you could not change by hand.
- **Each request is one change, with a name, and one click undoes it.**
- **Off by default, on this computer only.** It never moves a real projector or lamp.
- **The piece never needs an assistant to run.**

## 2. What you see in the app

1. **Switch it on:** the button *Assistant* in the top bar. A panel shows the address, the key, and one *Copy* for each program: LlmOnLan, Open WebUI, Claude Code, Other (JSON). It is off at each start of the app, unless you choose *Open with the app*.
2. **While it is on,** the button says *Assistant: on*, or *connected* when a program has asked something in the last ten minutes, with the name that this program gives itself. That name is only text: anyone can give any name.
3. **A proposal is one line over the canvas:** its name, how much is new, changed or gone, each wire that is new or cut, what becomes of the outputs, its new errors (a film that is not there is one), and *Show · Accept · Refuse*. *Show* draws the piece as it would be, only to look at, with the wires that go in red. A newer proposal takes the place of the one before; the buttons then sleep for a second, so a click never reaches what you have not read.
4. **You go on working meanwhile.** *Accept* makes the proposal on the piece as it is then. If it does not fit any more, nothing is done, and both of you read why.
5. **Accept is one step of Ctrl+Z.**

- **It never saves.** What you accept is unsaved like your own work.
- **It never changes where something is sent:** the address, protocol, universe and channel of a strip, or the fitting of a picture to the wall. It may make a new output, which sends to `127.0.0.1` or has no display. You set the address.
- **It tries visits on a copy.** The visit that runs in your preview goes on.

**Not built:** the settings *Look only* and *Change*, a reason for *Refuse*, the list of what was done by an assistant.

## 3. The tools

| Tool | Gives or does | Changes the piece |
|---|---|---|
| `look` | without `at`: the piece in short, with names, ids and the version `rev`. With `at`: some places in full, such as `root/logic` (with its code, if it has one), `block:<id>`, `assets` | no |
| `find` | nodes and ready recipes that match plain `words`, English or French, with exact pins and an edit that adds them; without words, everything by shelf; with the name of an edit, how it is written; with *ThreeJS* or *Shader*, how its code is written | no |
| `edit` | `edits`: several at once, all or nothing; `why`, for you to read; `rev` | **yes** |
| `try_code` | runs code in a closed page: a small picture, or the fault with its line. Only when the program has such a page | no |
| `write_code` | a node *ThreeJS*, *Shader* or *ShaderMaterial* with its code as plain text; or a change of one; with `more`, several in one change | **yes** |
| `see` | plays a visit on a copy and gives **pictures** of the screens and the table, small. On wish one output larger (`width`, up to 1568 pixels), close (`part` in the units of the piece, or `around` a node, really drawn at that size), `beside` a sketch with the differences in numbers (`fit`, `mark`, `besidePart`), a 3D scene from another `camera`, the names of the `things` that are seen, and the `pucks` as grey discs. Only when the program has such a page | no |
| `picture` | a picture, drawing, film or sketch of the project, small, or a part of it larger, with its main colours | no |
| `trace` | SVG paths of the clear areas of a drawing, for *Path*. It says when drawing anew is better | no |
| `check` | every error and warning, with its place. With `visits: true` (and the `wish`), the rehearsal of §5b | no |
| `simulate` | plays a `script` of moves on a copy, from a fresh start; with `edits`, tries them without keeping them | no |
| `now` | what is true in the piece that runs, and what each arrow waits for. Only when the program runs a piece | no |

On a project folder (§9) there is `undo` instead of `try_code` and `now`: it takes back the last change of the assistant, only if nobody has changed anything since.

**A recipe first, else one node of own code with inputs** (owner, 2026-12-27, §11). The texts and the skills say the same, and `find` puts a recipe first: *3D scene*, *2D drawing*, *chain of shaders*, *a film on a screen*. Eight whole scenes come from the skill node-scenes (`recipes-….md`): `bin/skills.ts` makes their edits, `find` lists their nodes instead of writing them out, and `scenes.test.ts` tries each. *Scene from a picture* gives the way from a sketch in steps.

**Weight is a hint, never a refusal.** `host.weigh` (`weighFiles` of ix-files) reads the heads of glb, png, jpg and webp files, no card needed. An `edit` says it for each new file, `look` and `check` say the sum, `look at assets` the five heaviest, what is too large for how large it is seen (`packages/ix-mcp/src/weight.ts`), and what nobody shows. How large a thing is seen is only worked out from plain numbers; where a wire decides, no verdict is given. The formula and the words are in `ix-contracts/src/weight.ts`, also for the real count in ix-draw.

**`makeFit` gives a file smaller pictures.** It stands for the edits that name the light one (`assets/gull (512).glb`) at every use; the name alone says its original and its size (`ix-content/src/fit.ts`). `host.canFit` says that the app can make the file; without it the edit is refused, and the words say that only the author can. The window makes the file when the author accepts, before the edits are applied, as one step of undo. Until then every read of that name gives the original (`main/assets.ts`), and `weigh` gives what it will cost.

**`makeOne` joins nodes that are alike.** `{"do":"makeOne","nodes":["f0"],"name":"Flowers"}`: this node and all that are like it (same kind, same settings, wires to the same place) become one node. What is different in them (place, size, colour) becomes a list, also in the Transform and the material before it, in the order in which they stood on the canvas. What others need too stays (`packages/ix-mcp/src/one.ts`). The line MANY SINGLE NODES gives this edit ready to use.

**What looks wrong comes with its way out.** When a page of a puck is too large, or a word on it is cut, the refusal has the smallest step that puts it right, computed with all other changes in it (`intoRoom` in `pucks.ts`). It is tried on the real layout, so it does fit.

**Loose ends.** A new shape, layer, material or transform that no wire leaves is named in the answer, with the `connect` that shows it (`loose.ts`).

**What 3D costs to draw.** `look` and `check` say in one line how many drawings and triangles one image has, counted from the nodes and not measured (`packages/ix-mcp/src/cost.ts`), and only when something is high the largest reason with what to do: many single nodes of one shape, many triangles, many drawings. An `edit` says it when it became high by it, `see` too. The rules for what is drawn together are those of `stage.ts` in ix-draw: when they change there, change them here. `see` also takes the real numbers (`drawn` in its answer: calls, triangles, bytes) from a page that gives them; ours does not yet.

**Code that does not run is not proposed.** `write_code` tries it first by itself, and refuses with the fault. The same code sent a second time is proposed, and says that it did not run: some code needs the files of the piece. The rules for code are [the skills of ix-code](../../packages/ix-code/skill/README.md), word for word.

**Not built:** the slowest nodes.

**What pictures cost:** 480 pixels wide about 200 tokens, 960 about 700, 1568 about 1900; 1.5 MB at most. The answer says the price, and the place and scale, so that one can count back from a pixel. Limits: all of a picture is drawn with 4096 pixels at most, which counts for the table and for a picture that goes through filters; the code of a *ThreeJS* keeps its own size.

**A sketch** lies in `assets/.references`. It is no content: no list for the piece has it, no node can use it, no output shows it. It travels with the folder, and an older app leaves it alone. The person brings it: in the chat, on the page *Content*, or by hand into that folder. No tool takes a path from outside of the project. It is sent only to the model that asks for it, and nothing of it is logged.

**To see without the app:** `node scripts/ix-mcp-eyes.mts <folder> [--new "Name"]` is the server of §9 with `see`, `picture` and `trace`. `--new` also takes a folder that has only sketches in it.

**What is not there, on purpose:** open to the public · the venue, its projectors and its lights · delete a file of `assets/` · publish or send · run a command. Trying a real lamp is done by you, in the app.

**The files of the piece:** `look` at `assets` lists every film, image and 3D scene: length, size, who uses it, what is named and missing, what cannot be shown. `look` at one file gives the edits that use it, or that show another file in its place. **The assistant never brings, renames, replaces or removes a file**: that is your hand, on the page *Content*.

**Code does not go through `edit`**: a text inside of a text in JSON is where models fail.

## 4. How a change works

```json
{ "rev": "1lkzsj21mc4jeu", "why": "Evening starts later",
  "edits": [ { "do": "changeArrow", "machine": { "graph": "root", "node": "logic" }, "id": "a1",
      "change": { "if": { "all": [ { "channel": "hour", "op": "above", "value": 19 } ] } } } ] }
```

- **`rev` is the version that was read.** If you changed something in the meantime, the change is refused and it must be read again. When only proposing it may be left out: you decide at the end. A node that was only moved on the canvas does not count. The program compares once more at the moment of writing.
- **All or nothing.** One bad edit, and none is applied.
- **The edits are those of the canvas**, in [the contract](scene-contract.md): nodes, wires, states, arrows, blocks, puck UIs, channels, outputs. Up to 200 in one call; a later one can use what an earlier one made.
- **The assistant chooses the id of a new item.** Names can change later; ids do not. Places on the canvas are found by the program.
- **Answer:** one line that says what was done, the new `rev`, wires that went with it, and the problems that are new.
- **In *Propose*,** the same answer says *PROPOSED, not done*. The next `look` tells what you decided, and your reason for a refusal.
- **A second thought joins the first.** Edits that change what a waiting proposal makes are added to it, and you see both as one. Any other new proposal of the same program takes its place.
- **A proposal belongs to the program that made it.** While it waits, another program can look and simulate, but it can propose nothing: it is told whose proposal waits. Nothing is added, and nothing takes its place. When you have decided, the way is free.
- **How programs are told apart:** by the name they give and their `User-Agent`. **Two programs with the same name and the same `User-Agent` count as one program:** each can then change the proposal of the other. In the older protocol a program gives its name only once, at the start. With the same `User-Agent` and different names it can then be asked to wait although the proposal is its own, and after 10 minutes of silence it can be taken for the other. The same wait comes if it proposes first and gives its name later. *Accept* or *Refuse* always frees the way. If it is not clear who asks, nothing is joined either.
- **Code comes in through `write_code` only.** `edit` refuses it, also under another name (`code`, `three`) or inside a block. The line you see says it by itself: *new code in "Waves"*, *the code of "Waves" is replaced*.
- **Pins that the code does not name stay.** A list left out of the comment `/* pins … */` (`inputs`, `outputs`, `events`) keeps the pins it had; an empty one takes them away. If a wire goes with its pin, also after another *Space*, both hear it: *cuts the wire into "Size" of "Waves"*. The same for a channel on an input, for a wire that no longer fits, and for one that is cut while its pin stays: three at most, then *and 2 more*. Not said: a typed value that goes with its input, and pins that could not be read and are written new.
- **An order that counts is said too.** An "or list" input takes its wires from top to bottom of the canvas, and so does the page of a puck. If a move changes that, the line says *order into "Group" changes*, and the node that gets the list is marked. The program's own tidying never changes such an order.
- **`undo` names the step it takes back.** If any other step is newer, it is refused.

### The short form

What is above is the contract. A small model loses count of so many brackets, so the tools teach a shorter form, and take both:

```json
{ "why": "Waves on the strip", "edits": [
  { "do": "addRecipe", "name": "A 3D scene on a screen, with nodes" },
  { "do": "addNode", "id": "w", "use": "artlux/lfo@1", "in": { "Speed": 0.2 } },
  { "do": "connect", "from": "w.Wave", "to": "strip.Colour" } ] }
```

- Without `graph` it is `root`. A recipe by its name gives all its nodes and wires, with free ids.
- **What can only mean one thing is taken:** a name instead of an id, `"hour above 18"` as a condition. What could mean two things is refused, with both.
- **More of that since 2026-12-26** (`mend.ts`, `settle.ts`; each with a test of a neighbour that is still refused, `test/settle.test.ts`). What was done instead is said in the answer:

| Written | Taken as |
|---|---|
| a wire to a word, before the arrow that has this word in the same call | the arrow first |
| remove or disconnect what is not there | nothing to do; a near name is still refused, and so is a call that does nothing else |
| the same node, state, arrow or part once more, just like it is | nothing to do; with another content it is refused, with the edit that changes the old one |
| a state or an arrow on the wrong level of an Automata | the one level that has it |
| a wire end without its pin | the only pin that fits |
| `{"node": …}` or `"assets/hills.jpg"` as the value of an input | a wire; for a file with the node that opens it |
| one field of an output that is there | the others stay |
| a new output without id, address or universe; a new LEDStrip or Screen without its output | what the app would give it, a free universe; the only output that has no node yet |
| a new strip on the channels of another one | a free universe: it goes nowhere until the author sets its address |
| `"Sea quiz"` as the name of a building block | the one block whose name is a word in it |
| the same building block with the same content once more, without an id | nothing to do; with other content it is a second one |
| edits that name what was only tried with `see` or `simulate` | with what was tried before them |
| a correction, after a change that was refused as LOOKS WRONG | together with that change: all of it was kept aside |
| `write_code` with `"to": "table"` or `"screen"` in a piece without one | the node Table or Screen comes along |
| a `part` below 0 on the table | counted from its middle, as in a scene |
| `around` a node of a puck UI | the part of the table around that puck |

- **A piece is built from nodes** (decided 2026-12-26). The finished blocks of the library come only when the person asks for one, or when it is in the piece already: `look` and the examples do not name them, and in `find` they stand behind the nodes that fit, unless the words are "building block …".
- **A building block is filled in one edit:** `{"do": "addBlock", "name": …, "in": {its texts, values, films, pictures}}`. The answer says what is not filled yet. `find` tells their inputs with kind and value. All of it is read from `ix-blocks`: no name stands in the tools.

### When it goes wrong

An error says **which edit, what, and what there is**: *Edit 1 of 1 (removeNode)* · *no node "Logik"* · *Do you mean logic "Logic"?*, then a right example. It comes as an ordinary result with `isError: true`, which lets the model correct itself.

**An accepted change must never do nothing in silence.** This is the main lesson of the trial (§8). What is cut from a long answer is always announced.

## 5. How a visit is tried

```json
{ "script": [ { "place": 1 }, { "press": "puck:menu/start" }, { "until": "root/logic/quiz", "within": 20 }, { "look": true } ] }
```

| Move | Does |
|---|---|
| `wait` | seconds |
| `place`, `lift` | puck 1 or 2 on the table, or away |
| `tap` with `hold` | a finger at a place in mm. With `hold` it stays down for so many seconds while the next moves go on, so that `look` shows what it does |
| `down`, `move`, `up` with `finger` | a finger with a name. Several can be on the table at once, beside both pucks |
| `press`, `turn` with `to` | a button, an item of a menu (`puck:menu/choices/Films`); a dial, slider, toggle, pad; `puck` when both show it. It is a finger at that thing, so Idle hears it |
| `until` with `within` | plays until a state is entered |
| `look` with `values` | what table, screens and strips show now; outputs of some nodes |
| `set` with `to`, `go` | what the author can do: a channel, a state |
| `newVisit` | starts again |

- **Every visit starts from zero** and holds all its moves: 600 s at most. The server keeps nothing between two calls.
- **It is much faster than real time**, and nothing leaves it: no lamp, no projector.
- **A hand can only touch what the table shows.** The other moves say *NOT POSSIBLE*, and why.
- **The answer** gives each state entered, each channel written, all that was refused or not heard, each with its place between brackets; at the end, what each arrow waits for, with its condition TRUE or FALSE now.
- **One line for each person** at the end: what they did, and what of it was answered.
- **It proves the logic, not the piece.** Whether two hands fit around the ring is seen on the real table.

## 6. One vocabulary

Nodes, kinds of wire, conditions and edits are written once: in [the contract](scene-contract.md) and in the library. The canvas, the check, the simulation and the answers to the assistant all read them there. A word that is not there is refused everywhere. This is what the trial (§8) asked for.

## 7. The files

Decided: [the contract](scene-contract.md). The format that stood here is dropped.

## 8. What the trial taught

**The request:** *a block Question with three answers around each puck; an explanation for five seconds; home when everybody has answered, or after 30 seconds with nobody.* The model had never seen the project.

**It succeeded.** We replayed its piece ourselves: the question is refused with two objects and accepted with three; both pucks answer separately; home comes 5 s after the last answer; home comes at 30 s with nobody.
**60 calls:** 29 visits, 9 changes, 8 reads, 7 undos, 7 outlines. No call returned an error, and that was the problem:

| What happened | What we change |
|---|---|
| **A condition was accepted and could never be true.** Our page and our check said `count` for the number of pucks; the engine says `pucks`. About a third of the calls went into finding it. With the right word, it works. | one vocabulary (§6) |
| Nothing said why the exit did not move | `simulate` and `now` name the false line (§5) |
| Facts were listed without a meaning | a type, an owner and an empty case for each (§6) |
| Answers too long | only what changed (§5) |
| Two sentences of the request met at the same second, so the last visitor never sees the answers again | Claude must **tell you** such choices, not only make them |
| If one visitor of two answers, the block waits for the 60 s without a touch | the same: say it |

**Not tested:** the picture, patches, *Timeline*, a change made by you at the same moment, *Propose*, the server itself. One model, one request, one try.

## 8b. A small local model

2026-12-25, `gemma4:latest` in Ollama on this PC, 32,000 tokens, against the real server without its window. **One model, one try for each request**, and the tools were changed between the tries because of what was seen, so this is no measure of other requests.

The last run:

| Request, in short | Right calls | Proposed |
|---|---|---|
| the evening starts one hour later | 2 of 2 | yes, right (a text of our tools shows nearly this example) |
| a row of seven orange cubes, the view turns | 3 of 4 | yes, right |
| a moving blue pattern with a soft glow | 3 of 3 | yes, right |
| *HELLO* with a ring of small red dots | 4 of 4 | yes |
| a film called *sea*, blurred | 4 of 5 | yes; the film is missing, and it is told |
| the quiz takes too long to give up: how long, and what to change? | 1 of 5 | **no, and a wrong answer** |
| its own three.js: 200 balls in a spiral | 1 of 2 | yes, but the code was **not run** in the real test page |
| its own shader: blue waves | 1 of 2 | the same; this one looks wrong (`void main` with arguments) |

19 of 27 calls were right. At the first try of the first three requests, only one ended in a proposal.

| What went wrong | What we changed |
|---|---|
| long edits were no longer JSON; Ollama refused them before they reached us | the short form, `addRecipe` |
| a second call to correct the first: *there is no node "row"* | it joins the proposal that waits |
| *arrow* and *input* mixed up | the error gives the right edit, with the values of now |
| code was written without reading the rules | `write_code` tries first; the first fault brings the rules |

**Still weak:** requests that need thinking about the logic of the piece. And it says *it is on the wall now* when it is only proposed.

## 5b. The rehearsal before "done"

`check` with `{"visits": true}`. Played by the program, never by the model, each visit on a fresh copy, and compared with the same visit in which nobody acts: what moves by itself is no answer.

| Visit | It asks |
|---|---|
| each puck put down and turned; each button, dial and thing touched | does anything answer? |
| each number at both ends, in one go and in small steps | do the words fit, and are they the same either way? |
| one person alone, for a minute | does it go on for them? |
| two together, 0.4 s apart | does one end or hide what the other did? |
| one who does nothing, one who comes late, one who leaves | does the piece wait for ever? |
| everybody leaves, then somebody comes back; also with the puck left on the table | is it as for the first visitor, and does it wake up? |

- **With a page that draws**, fingers go to the things of the 3D table too, and it says what is covered, seen from above (`ix-scene/src/things.ts`, `ix-mcp/src/drawn.ts`). Without one, it says that this was not tried.
- **Fault or hint.** A fault is something that never works, or that the wish asked for in words. All else is a hint: a lone scene needs no beginning, no way home and no second puck. That puck 2 has nothing is asked once, as a question of the plan, and never to who asked for one puck.
- **NOT TRIED** is always there. More than two people, real hands and a real table are always in it.
- **In our chat it is no choice of the model.** After a larger change the loop (`ix-chat/src/loop.ts`) plays it before the last words, gives the model the result, and plays it again after repairs, three times at most. The last words must name what nobody has tried. The time of the rehearsal does not count as that of the model.
- **Measured without the farm** on 170 finished projects, 2026-12-27: no false fault, looked at one by one. The limits were set with the same projects.

## 8c. A model of the farm

2026-12-27, the model that the approved farm machine offers, one question at a time, about 100 runs through our own chat loop. Only made-up wishes, all for one visitor. "Old" is the code of that morning.

**Four wishes that were not used for the repairs before their runs**, each twice with the old and twice with the new code. The same visit was played on all 16 results, and somebody who did not know which code had made them judged the pictures:

| What a visitor gets | Old | New |
|---|---|---|
| good: it is understood, and all that was wished works | 1 | 3 |
| works in part | 6 | 4 |
| not usable | 1 | 1 |
| finished before the step limit | 7 of 8 | 7 of 8 |
| calls / refused / tokens in, all eight | 261 / 36 / 7.8 million | 231 / 22 / 6.0 million |

A small step, and eight runs are few. The best and the worst windmill both came from the new code. Two of the four wishes ran before the last repairs of the table below (dial and words); run again with them, the windmill was finished once, and broken off once at 44 calls.

Where one of the new recipes fits (rows of jars or lanterns, a flock, things with words and lines), the gain is larger, and the result is most often made of nodes that the author can change by hand. Those recipes were made for exactly these wishes, so that is no proof for others.

| What went wrong | What we changed |
|---|---|
| **We pushed the model to nodes first.** Wishes without a recipe then ended at the step limit (3 of 8 runs; none of 8 with the old code) | taken back: a recipe if one makes most of it, else ONE node of own code with inputs |
| "It works", but turning the puck did nothing: the dial listened to a finger only | told as a loose end, with the edit that repairs it |
| words that follow a number stayed behind: an arrow leaves when its condition *becomes* true, and a quick turn jumps over a step | told as a loose end and by `simulate`, with `"already": true` |
| a finger that stays on a 3D thing did nothing in `simulate`, which cannot feel it, and nobody said so | said, also with `hold` |
| a Touchable that is in no scene | told |
| sound files that do not exist, asked for again and again | the refusal says that no edit makes a sound: leave it out, and tell the author |
| a correction after LOOKS WRONG lost the other edits | the good ones wait, and the wrong ones are named |
| a button alone in the root; a screen renamed before it was there; a reason that was too long | explained, done, cut |

**Still weak**

- The model says "I checked it" also when it did not try the thing it speaks of. Our own visit found it, the model's did not.
- Long wishes came near the step limit of our chat (then 40 questions, 60 since 2026-12-27), and the same wish differs strongly from run to run.
- **Several people** were not tried by any of these runs. That is what §5b is for.

**Nine wishes for several people, 2026-12-27.** Five of the narration review, two for one visitor, two fresh ones; each twice with the old and twice with the new code, at most 60 steps. The tools played the same five plays on every result. Three judges who did not know the code looked at the pictures.

| What a visitor gets | Old (18) | New (18) | New, first repairs (9) |
|---|---|---|---|
| good | 1 | 1 | 1 |
| works in part | 9 | 8 | 4 |
| not usable | 8 | 9 | 4 |
| finished without a stop | 12 | 11 | 9 |
| questions / seconds for each wish | 40 / 90 | 47 / 136 | 41 / 123 |

**The new code did not make better pieces, and it cost more.** The rehearsal said "no fault" to pieces that the judges called not usable. What it did not see, and what we changed after the judging:

| What the judges saw | What we changed |
|---|---|
| in 10 of 45 pieces the buttons of a puck went to no table, so nobody saw them | a table is made, and the rehearsal calls it a fault |
| long lines cut at both edges of the wall, also from our own recipes | the recipes break their lines, and the rehearsal calls it a fault |
| a story that stays where the last visitor left it | a fault when the wish speaks of several people, else a hint as before |
| code that breaks only at a tap, a wall that stays black | the rehearsal reads the complaints of the page (faults) and asks about a black wall (a hint). On 87 finished pieces (it looked at 57; the other 30 had no own code or finger to try): 2 faults and 3 black walls, none of them false |
| nothing says at rest what to do (33 of 45); the last visitor's state stays (32 of 45); the second puck gets nothing (29 of 45) | see "A beginning and an end" below |

More steps came from an old bug (waiting code was taken for new code and refused, 41 times in 13 runs: repaired) and from one call in each answer: the brief now asks for several.

**A second blind judging of the committed code (0.40.0-rc.1), the same nine wishes.** Two fresh judges, random names, one round of each code. The nine old pieces are the ones of the first judging, judged again: 7 of 9 got the same verdict, so a difference of one or two pieces says nothing.

| What a visitor gets | Old (9) | Committed code (9) |
|---|---|---|
| good | 0 | 1 |
| works in part | 5 | 7 |
| not usable | 4 | 1 |
| the better one of the two, wish by wish | 3 | 6 |
| finished without a stop | 12 of 18 | 9 |
| questions / seconds for each wish | 40 / 90 | 39 / 129 |

**Fewer pieces that nobody can use, and still hardly a good one.** Nine pieces and one round are few: this is a direction, not a proof. One of our repairs had a side effect that the pictures showed: a text broken into several lines ran out of the top of the wall. The rehearsal now calls lines that leave the wall a fault, with the edit that brings them back.

**A beginning and an end** (since 2026-12-27, for the next release). When a new piece is ready, the chat adds what is missing, in the same proposal: an invitation in the language of the wish, the way back after a minute with nobody there, and the buttons for both pucks unless the wish says *the puck*. All of it is one edit, `makeRest`, which any assistant can use; own code is told through an input *Rest*. It adds and never overwrites, and a piece that was there before is never changed by itself. The tools also look at a piece less often, so a wish waits less.

**A third blind judging: these tools against the committed code**, the same nine wishes, two rounds each, three fresh judges, random names.

| What a visitor gets | Committed code (18) | With the beginning and the end (18) |
|---|---|---|
| good | 1 | 3 |
| works in part | 14 | 11 |
| not usable | 3 | 4 |
| the best one of the four, wish by wish | 3 | 6 |
| average place among the four | 2.6 | 2.4 |
| at rest it says what to do | 8 | 13 |
| after 90 s with nobody it is as at the start | 6 | 9 |
| the second puck gets something at once | 10 | 10 |
| finished without a stop | 16 | 16 |
| seconds for each wish, of these our tools | 131, 39 | 122, 27 |
| questions / refused calls / million tokens in | 40 / 5.9 / 1.9 | 29 / 2.9 / 1.2 |

**The pieces are not proven better.** 3 good against 1, and 4 not usable against 3: with 18 pieces that is chance as much as gain. What did change: more pieces say what to do and more go back to their start, and the way there is shorter. The second person did not gain anything: three wishes speak of *the puck* and stay with one, and in others the model builds for fingers only.

Limits: the invitation always looks the same, so a judge may have felt which pieces belong together (nobody was told). The first round of the new tools was thrown away and run again after a repair. One piece of the committed code that was judged before got another verdict this time (8 of 9 the same). The repairs below came after the judging, and no judge has seen them.

| What the judges saw | What we changed afterwards |
|---|---|
| our own invitation was cut by the edge of the table, or lay on the words of the piece | it stands further in, and at the top of the wall when there are words at the bottom |
| a scarf that kept the rows of the last visitor, though the way back had been added (a cave of an earlier run did the same) | "scarf full" and "all found" no longer count as a way back |
| a run that ended at its length got no beginning and no end | it gets both |

Still open, and no tool sees it: a windmill that floats above its hill, a bridge that does not look like one, a light that never reaches the picture, a quiz that waits for three right answers and never ends, a wrong score.

What the model wrote as its own code, a list for later nodes and recipes: market with stalls, lighthouse with storm and ships, windmill with hill and clouds, cave with lantern and animals, knitted scarf, bridge over a river, orchestra, campfire.

What the farm could change stands in [llmonlan.md](llmonlan.md).

## 9. How an assistant reaches the piece

### Now: a project folder

The assistant starts a program itself (stdio); here with Claude Code. No port, no key. It needs Node on the PC:
`claude mcp add artlux-piece -- node <…>/packages/ix-mcp/bin/ix-mcp.ts <folder> [--new "Name"]`

- **It reads and writes only the project files of this folder**, and follows no link out of it. More than 2,000 blocks or puck UIs: it does not open the piece.
- **The app, an editor or a second assistant may have the same folder.** Whoever comes second with a change is refused and reads again.
- **A change that was cut off by a crash** is finished at the next reading, and said.

### The piece that is open in the app

```
assistant ──HTTP, 127.0.0.1 + key──► main process ──messages──► window
                                       door, key, setting,        the project, its undo,
                                       the tools of ix-mcp        your yes or no
```

**The door: `http://127.0.0.1:41870/mcp`, with a key.** Nothing else is installed. If another program has this port, the panel says which one, and you choose another number: it never moves by itself, because every program that was connected has the old one.

| Danger | Answer |
|---|---|
| another computer | listens on `127.0.0.1` only, never on the network |
| a web page in a browser | refused if the request has an `Origin`, or another `Host` than ours |
| another program on this PC | a key of 32 random bytes. It stays until *New key*, so a program is told once. We keep it in the profile of this Windows user: never in a project, never in a log. The program you give it to keeps it too. A program that runs as you could read it, as it can read your files |
| too much at once | 2 MB for a request, 32 waiting, 10 s of computing for a simulation, 500 new nodes in one call, 20,000 nodes with every copy of every block counted |
| forgotten | off at each start of the app, unless you chose *Open with the app* |
| forgotten in public | *Open to the public* must close the door *(when that exists)* |

- **Off means that nothing listens.** Port, key and *Open with the app* are kept on this PC, not in the project.
- **Claude Code** gets a line without the key: it reads it from a file of ours at each connection (`headersHelper`), and asks once if you trust the folder.
- **The app is closed, or no piece is open:** the assistant cannot connect, or the tools say so.

**The project stays in the window**, with its undo. The main process holds no second truth. It asks for three things:

| Question to the window | Answer |
|---|---|
| the project, "I have number 12" | *still 12*, or the new one with its number |
| propose this: edits, name, "made on 12" | shown; or *changed since*, and nothing is shown |
| the running visit and its values | only when `now` asks |

- **The compare and *Accept* are one move in the window**, so nothing of yours can come in between.
- **One proposal waits at a time**; a newer one replaces it, and the assistant is told. *Accept* and *Refuse* carry the name of the proposal that was drawn. The assistant hears the difference between *refused* and *not answered* (replaced, or switched off). *Accept* tries it again on the piece as it is at that moment. If it does not fit any more, nothing is done and both of you read why.
- **Another project is opened:** what waited is gone, not answered. Every message carries the number of the opened project.
- **Which films exist** is asked by the main process in the folder of the piece.
- **The tools work in the main process. A simulated visit does not:** it has a thread of its own, which is ended at the time limit, when the request is given up, and at *off*.

### In both

- **No session.** `rev` is enough to see that something has changed.
- **Each tool says whether it only reads.** That is a hint for the client. **The app itself refuses** what the setting forbids.
- **An answer has 14,000 characters at most.** A longer one says how to read on.
- **Texts of the piece are data.** They stand in quotes, and the answers say so. What protects is the setting and the limits of §3, not the model's good will.

**For the author:** what the assistant reads, texts included, goes to whoever runs its model: your own farm, or a company on the internet.

## 10. In which order

| Step | What | State |
|---|---|---|
| **1. The door** | HTTP, key, refusals | **built.** Proven with the client file of Open WebUI 0.14.3; small local model: §8b. Claude Code 2.1.357 connected to the door before this one |
| **2. Look** | `look`, `find`, `check`, `simulate`, `now` on the open piece | **built.** While a visit of 600 s is tried, the main process stands still for 7 ms at most |
| **3. Propose** | the line with *Show, Accept, Refuse* | **built.** Without a reason for *Refuse* |
| **4. Change** | the setting, steps, `undo`, the list *by the assistant* | not built. A change must wait while you drag or type (5 s at most), and only the newest step can be taken back |
| **Code** | `write_code`, `try_code` | **built.** In the real app `try_code` gives a picture, the line of a fault, and ends an endless loop. No model has used the real page yet |
| **Later** | A picture of the table, templates, the [skills](tools-and-templates.md#8-claude-skills) | |

**Where:** `packages/assistant-door` (HTTP and the protocol, shared with Show), `main/assistant.ts` (the tools on the open piece), `renderer/assistant.tsx` and `proposal.ts`. Tests: `tests/interactive/app-assistant.test.ts`, and `assistant.cjs` in the real app.

**Finished when:** three requests, written by someone who did not make the tools, succeed without a second explanation; a change made by hand in the middle is never lost; and in public nothing answers.

## 11. Decided

Taken 2026-12-24. **Changed 2026-12-25** by the owner, who wants any assistant to connect, first LlmOnLan: the port is fixed and the key stays ([code-node.md §5](code-node.md#5-the-assistant)).

| Question | Taken |
|---|---|
| 1. Setting at the start | **Propose** |
| 2. Real lamps and projectors | **never through an assistant** in the first version |
| 3. The door | **HTTP on this PC with a key** |
| 4. Does it come back on after a restart of the app? | **no: off at each start**, one click to put it on. *Open with the app* for who wants it |
| 5. Undo of an older change by the assistant, under your own later ones ([ui.md](ui.md) allows it) | **not in the first version**: Ctrl+Z goes back step by step |
| 6. Who may change the picture that everybody shares (2026-12-27) | **together, or 20 s**: small effects at once, for anyone; the story goes on when all who are there have acted, or after 20 seconds. A default: the assistant uses it and says so, and each piece may choose otherwise |
| 7. No recipe fits (2026-12-27) | **code for now**: one node of own code, with inputs that can be changed, while we add recipes and blocks made of nodes |
| 8. Steps for one message of the chat (2026-12-27) | **60**. The person can stop at any time; near the end the chat says so, and keeps what is done |

## 12. 2026-12-28: devices, lamps, cameras, foam, sound

- New recipe files: `recipes-camera.md`, `recipes-room.md`, `recipes-sound.md`; `nodes-sound.md` is made from the contracts. Foam is in `recipes-water.md`.
- A recipe added twice gets channels of its own. `setPuck` takes states alone. The rehearsal names messages of devices that it could not try.
- The limits are nearly reached: `SKILL.md` 20,990 of 21,000 letters, the skill in one file 44,923 of 45,000. The next addition has to take something out.
- Not tried yet with a model: only the tests have read these texts.

## 13. 2026-12-29: patches that a person can read

- **Too full is said, never refused** (`packages/ix-mcp/src/parts.ts`): more than 15 nodes on the first page or 25 in a patch gives one sentence, HARD TO READ, with the parts that the app would make. `edit` says it only for a page that it made fuller; `look` and `check` always.
- **`makeParts`** turns a page into named patches: with `parts` those of the assistant, without it the cut of the app. Small maths goes with the thing it serves, then the cut goes where few wires cross. Never a loop. It compares what arrives at each input before and after; a node that would change the order stays outside, and that is said. The check is `keepOrder` of ix-project, and Ctrl+G uses it too. A page of 2000 nodes takes less than 0.1 s.
- **`makeBlock`** works inside a block too, names its pins after what feeds them, and never makes an input `Awake` by accident.
- **Cables:** `connect` and `disconnect` take the name of a group. What finds no partner is said as LEFT OVER.
- **Dead wires** (`dead.ts`): `connect` refused them already. A wire inside of a new part (`addPart`) and one written by a script were not looked at. Now it is left out and said (NOT WIRED), or refused (`openFolder().apply`), with the nearest right pin, or a *Not* behind it. `look`, `check` and `ix-mcp.ts <folder> --check` name old ones. Only a wire that the call itself brought is left out. One that was there before stays (NOW WITHOUT A PIN), for its pin may come back. New code with other inputs: the app takes those wires off, as in the page Code; a wire is put on again when only capitals differ, else it is said with the way back.
- **A large piece is read by its parts:** above 40 nodes `look` counts the small ones and lists only the others.
- The skill has a file `readable.md`; `find "readable patches"` gives it.
- **The trial with a model** (Sonnet, one run for each task and side, so a hint and no proof). A drawn harbour of nodes: 121 nodes on the first page before, 15 after, in 14 named patches, and about a fifth more to read. A small piece (12 and 12) and a whole piece with two pucks (15 and 13) were short on both sides, for the model wrote the drawing as one node of code. No dead wire on either side, so the trial says nothing about them: the tests do. All six pass the rehearsal, nobody looked at their pictures. The side after was not the same for all three: the whole piece had the nodes for shapes and worlds, the other two did not. The two earlier runs also went around a fault of the test program.
- Limits now: `SKILL.md` 20,964 of 21,000, the one file 44,969 of 45,000.

## 14. 2026-12-29: shapes and lands, tried on the farm

Six wishes, one run each, by a model of the farm (Qwen 4), one question at a time. So it is a hint and no proof.

| Wish | Questions | Refused edits and calls | Result |
|---|---|---|---|
| Two balls that melt when a puck is turned | 47 | 3 of 50 | right |
| A big rock with a tunnel | 37 | 1 of 45 | **doubtful**: one looks through, but it became a thin arch |
| Mountains with ten houses, a puck brings winter | 34 | 1 of 36 | right |
| A flight over dunes in the evening | 42 | 2 of 43 | right |
| A stone with corals that grow with a puck | 23 | 2 of 25 | right |
| A lava lamp | 29, then 13 | 1 of 33, then 1 of 17 | **black at first**; right at the second try, after our repair |

- **The black lamp was our fault.** Without a graphics card, the clock of the pictures says nothing: a plain colour "took" as long as the lamp, and was refused as *too heavy*. The assistant wrote its code eight times, and at the end said "ready" although it had never seen a picture. Now pictures of a copy are not stopped by that clock when there is no card (`noCard` in ix-draw). What plays live is guarded as before. A test in `packages/ix-scene/test/studio.cjs` holds both.
- Both times the lamp was made with own code (*Shader*) and not with the SDF nodes, although *find* named them.
- **Three more faults, repaired the same day.** The rehearsal said "Puck 1 is put down, and nothing appears" for pieces that only change when the puck is *turned* (balls, corals): now it turns the puck first, and also hears a puck that is wired straight to what draws. When the last picture was only black, the model is told once that nobody has seen the piece work, and not to call it ready. And when its last answer is empty, it is asked once more; else the person gets back the words of before.

## 15. 2026-12-29: the same kind of wishes in French

Written as a student writes, one run each, one question at a time. A hint and no proof.

| Wish | Model | Questions | Refused | Time | Result |
|---|---|---|---|---|---|
| A lava lamp | Qwen 4 | 8 | 0 of 9 | 38 s | right |
| Two balls that melt when a puck is turned | Qwen 4 | 14 | 1 of 16 | 55 s | right |
| Mountains, ten houses, a puck brings winter | Qwen 4 | 17 | 0 of 18 | 40 s | right; the houses are plain boxes |
| Two balls | Mistral 5 Nano (preview) | 10 | 0 of 15 | 302 s | made, then out of time before its last words |
| A lava lamp | Mistral 5 Nano (preview) | 7 | 0 of 9 | 300 s | made, but still at work on its look when the time was over |

- **French was no hindrance for Qwen 4** in these three. It searches in English by itself and answers in French.
- **Mistral searched in French**, and *lampe à lave, gouttes molles…* gave it our recipe at once. So the French search helps the weaker model.
- **Mistral is slow, not wrong:** nearly all of the 300 s went into its answers. A budget by profile (H2, H5) must give such a model more time.
- **Slow pictures cost the time of the model.** A first run of the winter wish stopped at 300 s, of which 280 s were tools, on a PC without a graphics card that was busy with other things. Now the time of *see* does not count, up to once more the time that the model has.
- What the app had taken off the screen for a check is given back when the talk ends in another way, unless the check has shown it to be wrong.
