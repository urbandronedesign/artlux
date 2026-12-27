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
| `find` | nodes and ready recipes that match plain `words`, with exact pins and an edit that adds them; without words, everything by shelf; with the name of an edit, how it is written; with *ThreeJS* or *Shader*, how its code is written | no |
| `edit` | `edits`: several at once, all or nothing; `why`, for you to read; `rev` | **yes** |
| `try_code` | runs code in a closed page: a small picture, or the fault with its line. Only when the program has such a page | no |
| `write_code` | a node *ThreeJS*, *Shader* or *ShaderMaterial* with its code as plain text; or a change of one; with `more`, several in one change | **yes** |
| `see` | plays a visit on a copy and gives **pictures** of the screens and the table, small. On wish one output larger (`width`, up to 1568 pixels), close (`part` in the units of the piece, or `around` a node, really drawn at that size), `beside` a sketch with the differences in numbers (`fit`, `mark`, `besidePart`), a 3D scene from another `camera`, the names of the `things` that are seen, and the `pucks` as grey discs. Only when the program has such a page | no |
| `picture` | a picture, drawing, film or sketch of the project, small, or a part of it larger, with its main colours | no |
| `trace` | SVG paths of the clear areas of a drawing, for *Path*. It says when drawing anew is better | no |
| `check` | every error and warning, with its place | no |
| `simulate` | plays a `script` of moves on a copy, from a fresh start; with `edits`, tries them without keeping them | no |
| `now` | what is true in the piece that runs, and what each arrow waits for. Only when the program runs a piece | no |

On a project folder (§9) there is `undo` instead of `try_code` and `now`: it takes back the last change of the assistant, only if nobody has changed anything since.

**Nodes first.** 3D, 2D and shaders are made of nodes ([draw.md](draw.md)); code is only for what no node can do. The texts say so, and `find` puts a recipe first: *3D scene*, *2D drawing*, *chain of shaders*, *a film on a screen*. Eight whole scenes come from the skill node-scenes (`recipes-….md`): `bin/skills.ts` makes their edits, `find` lists their nodes instead of writing them out, and `scenes.test.ts` tries each. *Scene from a picture* gives the way from a sketch in steps.

**Weight is a hint, never a refusal.** `host.weigh` (`weighFiles` of ix-files) reads the heads of glb, png, jpg and webp files, no card needed. An `edit` says it for each new file, `look` and `check` say the sum, `look at assets` the five heaviest, what is too large for how large it is seen (`packages/ix-mcp/src/weight.ts`), and what nobody shows. How large a thing is seen is only worked out from plain numbers; where a wire decides, no verdict is given. The formula and the words are in `ix-contracts/src/weight.ts`, also for the real count in ix-draw.

**`makeFit` gives a file smaller pictures.** It stands for the edits that name the light one (`assets/gull (512).glb`) at every use; the name alone says its original and its size (`ix-content/src/fit.ts`). `host.canFit` says that the app can make the file; without it the edit is refused, and the words say that only the author can. The window makes the file when the author accepts, before the edits are applied, as one step of undo. Until then every read of that name gives the original (`main/assets.ts`), and `weigh` gives what it will cost.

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
| `press`, `turn` with `to` | a button, an item of a menu (`puck:menu/choices/Films`); a dial, slider, toggle, pad; `puck` when both show it |
| `until` with `within` | plays until a state is entered |
| `look` with `values` | what table, screens and strips show now; outputs of some nodes |
| `set` with `to`, `go` | what the author can do: a channel, a state |
| `newVisit` | starts again |

- **Every visit starts from zero** and holds all its moves: 600 s at most. The server keeps nothing between two calls.
- **It is much faster than real time**, and nothing leaves it: no lamp, no projector.
- **A hand can only touch what the table shows.** The other moves say *NOT POSSIBLE*, and why.
- **The answer** gives each state entered, each channel written, all that was refused or not heard, each with its place between brackets; at the end, what each arrow waits for, with its condition TRUE or FALSE now.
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

**Where:** `src/interactive/main/door.ts` (HTTP), `main/assistant.ts` (the tools on the open piece), `renderer/assistant.tsx` and `proposal.ts`. Tests: `tests/interactive/app-assistant.test.ts`, and `assistant.cjs` in the real app.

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
