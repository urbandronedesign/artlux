# The MCP server: designing a piece with Claude

> **Status:** PROPOSAL, 2026-12-24. The server is asked for by the owner; its details are ours. **Built:** the tools in `packages/ix-mcp`, on a project folder; and the door in the running app, with *Propose* only (§2, §9). §10 says what is missing.
> A throwaway command-line imitation of five of the tools was tried once, outside the repo, by a Claude model that had only a one-page description (§8).
> Part of [ArtLux Interactive](../artlux-interactive.md). Completes [tools-and-templates.md §8.1](tools-and-templates.md#81-an-mcp-server-to-design-quickly-with-claude).

## 1. In short

- **You say what you want; Claude makes it in the open app**, tries it with two simulated visitors, corrects, and shows you.
- **Seven tools.** They use the same commands as the app's own buttons, so Claude makes nothing that you could not change by hand.
- **Each request is one change, with a name, and one click undoes it.**
- **Off by default, on this computer only, always off in public.** At the start, Claude only proposes. It never moves a real projector or lamp.
- **The piece never needs Claude to run.**

## 2. What you see in the app

1. **Switch it on:** the button *Claude* in the top bar, off at each start of the app. A line over the canvas offers *Copy the line*: paste it once in a terminal, in the folder where you use Claude Code. It has no key in it, and it stays right after a restart.
2. **While it is on,** the button says *Claude: on*, or *Claude: connected* when Claude Code has asked something in the last ten minutes. A click switches off at once.
3. **A proposal is one line over the canvas:** its name, how much is new, changed or gone, each wire that is new or cut, what becomes of the outputs, its new errors (a film that is not there is one), and *Show · Accept · Refuse*. *Show* draws the piece as it would be, only to look at, with the wires that go in red. A newer proposal takes the place of the one before; the buttons then sleep for a second, so a click never reaches what you have not read.
4. **You go on working meanwhile.** *Accept* makes the proposal on the piece as it is then. If it does not fit any more, nothing is done, and both of you read why.
5. **Accept is one step of Ctrl+Z.**

- **Claude never saves.** What you accept is unsaved like your own work.
- **It never changes where something is sent:** the address, protocol, universe and channel of a strip, or the fitting of a picture to the wall. It may make a new output, which sends to `127.0.0.1` or has no display. You set the address.
- **It tries visits on a copy.** The visit that runs in your preview goes on.

**Not built:** the settings *Look only* and *Change*, a reason for *Refuse*, the list of what was done by Claude.

## 3. The seven tools

| Tool | Gives or does | Changes the piece |
|---|---|---|
| `look` | without `at`: the piece in short, with names, ids and the version `rev`. With `at`: some places in full, such as `root/logic`, `block:<id>`, `channel:<id>`, `assets` | no |
| `find` | nodes, blocks, channels that match plain `words`, with exact pins, an edit that adds them, and for the best one its help patch as an example; without words, everything by shelf | no |
| `edit` | `rev`, `why`, `edits`: several edits at once, all or nothing | **yes** |
| `check` | every error and warning, with its place | no |
| `simulate` | plays a `script` of moves on a copy, from a fresh start; with `edits`, tries them without keeping them | no |
| `undo` | takes back Claude's last change, only if nobody has changed anything since | **yes** |
| `now` | what is true in the piece that runs, and what each arrow waits for. Only when the program around it runs a piece | no |

`edit` is offered when the program can apply or propose, `undo` only when it applies.

**Not built:** a picture of the table or of a screen; the slowest nodes.

**What is not there, on purpose:** open to the public · the venue, its projectors and its lights · delete a file of `assets/` · publish or send · run a command. Trying a real lamp is done by you, in the app.

**A code node is not made with `edit`.** It is a file in `nodes/`, which Claude Code already knows how to write. `edit` then places it.

## 4. How a change works

```json
{ "rev": "1lkzsj21mc4jeu", "why": "Evening starts later",
  "edits": [ { "do": "changeArrow", "machine": { "graph": "root", "node": "logic" }, "id": "a1",
      "change": { "if": { "all": [ { "channel": "hour", "op": "above", "value": 19 } ] } } } ] }
```

- **`rev` is the version Claude has read.** If you changed something in the meantime, the change is refused and Claude must read again. A node that was only moved on the canvas does not count. The program compares once more at the moment of writing.
- **All or nothing.** One bad edit, and none is applied.
- **The edits are those of the canvas**, in [the contract](scene-contract.md): nodes, wires, states, arrows, blocks, puck UIs, channels, outputs. Up to 200 in one call; a later one can use what an earlier one made.
- **Claude chooses the id of a new item.** Names can change later; ids do not. Places on the canvas are found by the program.
- **Answer:** one line that says what was done, the new `rev`, wires that went with it, and the problems that are new.
- **In *Propose*,** the same answer says *PROPOSED, not done*. The next `look` tells what you decided, and your reason for a refusal.
- **`undo` names the step it takes back.** If any other step is newer, it is refused.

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

Nodes, kinds of wire, conditions and edits are written once: in [the contract](scene-contract.md) and in the library. The canvas, the check, the simulation and the answers to Claude all read them there. A word that is not there is refused everywhere. This is what the trial (§8) asked for.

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

## 9. How Claude reaches the piece

### Now: a project folder

Claude Code starts a program itself (stdio). No port, no key. It needs Node on the PC:
`claude mcp add artlux-piece -- node <…>/packages/ix-mcp/bin/ix-mcp.ts <folder> [--new "Name"]`

- **It reads and writes only the project files of this folder**, and follows no link out of it. More than 2,000 blocks or puck UIs: it does not open the piece.
- **The app, an editor or a second Claude may have the same folder.** Whoever comes second with a change is refused and reads again.
- **A change that was cut off by a crash** is finished at the next reading, and said.

### The piece that is open in the app

```
Claude Code ──HTTP, 127.0.0.1 + key──► main process ──messages──► window
                                       door, key, setting,        the project, its undo,
                                       the tools of ix-mcp        your yes or no
```

**The door: HTTP on `127.0.0.1`, with a key.** Claude Code connects by itself, and nothing else is installed. A local pipe would open no port, but Claude Code cannot speak to one directly: it needs a small program between the two. Our packaged app cannot be that program (`runAsNode` is off in its build, for safety), and an author may not have Node.

| Danger | Answer |
|---|---|
| another computer | listens on `127.0.0.1` only, never on the network |
| a web page in a browser | refused if the request has an `Origin`, or another `Host` than ours |
| another program on this PC | a key of 32 random bytes, a new one at each *on*, deleted at *off*. It is only in a file in the profile of this Windows user: never in a project, in the line, or in the settings of Claude Code. A program that runs as you could read it, as it can read your files |
| too much at once | 2 MB for a request, 32 waiting, 10 s of computing for a simulation, 500 new nodes in one call, 20,000 nodes with every copy of every block counted |
| forgotten | off at each start of the app |
| forgotten in public | *Open to the public* must close the door *(when that exists)* |

- **Off means that nothing listens.** Only the port is remembered, on this PC, not in the project.
- **The port stays the same**, because Claude Code has it in its settings, so the line is pasted once. The key it reads itself from the file, at each connection (`headersHelper`). For that, Claude Code must trust the folder: it asks the first time. If another program has it, the app takes the next one and says that the command must be copied again.
- **The app is closed, or no piece is open:** Claude Code cannot connect, or the tools say so.

**The project stays in the window**, with its undo. The main process holds no second truth. It asks for three things:

| Question to the window | Answer |
|---|---|
| the project, "I have number 12" | *still 12*, or the new one with its number |
| propose this: edits, name, "made on 12" | shown; or *changed since*, and nothing is shown |
| the running visit and its values | only when `now` asks |

- **The compare and *Accept* are one move in the window**, so nothing of yours can come in between.
- **One proposal waits at a time**; a newer one replaces it, and Claude is told. *Accept* and *Refuse* carry the name of the proposal that was drawn. Claude hears the difference between *refused* and *not answered* (replaced, or switched off). *Accept* tries it again on the piece as it is at that moment. If it does not fit any more, nothing is done and both of you read why.
- **Another project is opened:** what waited is gone, not answered. Every message carries the number of the opened project.
- **Which films exist** is asked by the main process in the folder of the piece.
- **The tools work in the main process. A simulated visit does not:** it has a thread of its own, which is ended at the time limit, when the request is given up, and at *off*.

### In both

- **No session.** `rev` is enough to see that something has changed.
- **Each tool says whether it only reads.** That is a hint for the client. **The app itself refuses** what the setting forbids.
- **An answer has 14,000 characters at most.** A longer one says how to read on.
- **Texts of the piece are data.** They stand in quotes, and the answers say so. What protects is the setting and the limits of §3, not the model's good will.

**For the author:** what Claude reads, texts included, goes to Anthropic, as with any use of Claude Code. The panel of §2 must say it.

## 10. In which order

| Step | What | State |
|---|---|---|
| **1. The door** | HTTP, key, refusals | **built.** Claude Code 2.1.357 connects with the copied line, and again after a new key. No model has worked through it yet |
| **2. Look** | `look`, `find`, `check`, `simulate`, `now` on the open piece | **built.** While a visit of 600 s is tried, the main process stands still for 7 ms at most |
| **3. Propose** | the line with *Show, Accept, Refuse* | **built.** Without a reason for *Refuse* |
| **4. Change** | the setting, steps, `undo`, the list *by Claude* | not built. A change must wait while you drag or type (5 s at most), and only the newest step can be taken back |
| **Later** | A picture of the table, templates, the [skills](tools-and-templates.md#8-claude-skills) | |

**Where:** `src/interactive/main/door.ts` (HTTP), `main/claude.ts` (the tools on the open piece), `renderer/proposal.ts` and `claude.tsx`. Tests: `tests/interactive/app-claude.test.ts`, and `claude.cjs` in the real app.

**Finished when:** three requests, written by someone who did not make the tools, succeed without a second explanation; a change made by hand in the middle is never lost; and in public nothing answers.

## 11. Decided

All five taken, 2026-12-24.

| Question | Taken |
|---|---|
| 1. Setting at the start | **Propose** |
| 2. Real lamps and projectors | **never through Claude** in the first version |
| 3. The door | **HTTP on this PC with a key** |
| 4. Does it come back on after a restart of the app? | **no: off at each start**, one click to put it on, with a new key |
| 5. Undo of an older change by Claude, under your own later ones ([ui.md](ui.md) allows it) | **not in the first version**: Ctrl+Z goes back step by step |
