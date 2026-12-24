# The MCP server: designing a piece with Claude

> **Status:** PROPOSAL, 2026-12-24. The server is asked for by the owner; its details are ours. Nothing is built in the app.
> A throwaway command-line imitation of five of the tools was tried once, outside the repo, by a Claude model that had only a one-page description (§8).
> Part of [ArtLux Interactive](../artlux-interactive.md). Completes [tools-and-templates.md §8.1](tools-and-templates.md#81-an-mcp-server-to-design-quickly-with-claude).

## 1. In short

- **You say what you want; Claude makes it in the open app**, tries it with two simulated visitors, looks at the picture, corrects, and shows you.
- **Ten tools.** They use the same commands as the app's own buttons, so Claude makes nothing that you could not change by hand.
- **Each request is one change, with a name, and one click undoes it.**
- **Off by default, on this computer only, always off in public.** It never moves a real projector or lamp.
- **The piece never needs Claude to run.**

## 2. What you see

1. *Preferences ▸ Claude*: switch on *Let Claude work in this app*. *Copy the command*, and paste it once in Claude Code.
2. While Claude is connected, a mark stays visible at the top of the app. Click it to pause or to disconnect.
3. A change by Claude appears where it was made, marked *by Claude*, with its name: "Block *Question*, three answers". **Undo** takes back the whole change.
4. A simulated visit plays in the table preview, with *Claude is trying* written on it. Touch the preview, and you take over.

| Setting | Claude may |
|---|---|
| **Look only** | read, look, check |
| **Propose** *(proposed default)* | prepare a change; you see it and accept or refuse |
| **Change** | change the piece directly; you can undo |

## 3. The ten tools

| Tool | Gives or does | Changes the piece |
|---|---|---|
| `describe_piece` | the outline: blocks, exits, variables, *States*, timelines, panels, patches, with their ids; the number `rev`; the result of the check | no |
| `find` | nodes, templates or ready-made *States* that match some words, with inputs, outputs and an example | no |
| `read` | one or more whole items | no |
| `change` | several edits at once: all or nothing | **yes** |
| `undo` | takes back Claude's last change, only if nobody has changed anything since | **yes** |
| `play_visit` | plays a visit with one or two pucks, on a copy of the state | no |
| `look` | a picture of the table, or of another screen of the piece | no |
| `live_state` | what is true now: block, variables, pucks, machines, timelines | no |
| `why` | why a button or an exit does nothing, line by line; or the last events | no |
| `check` | problems before opening; with `speed`, the slowest nodes | no |

**What is not there, on purpose:** open to the public · the venue, its projectors and its lights · delete a file · publish or send · run a command. Trying a real lamp is done by you, in the app.

**A code node is not made with `change`.** It is a file in `nodes/`, which Claude Code already knows how to write. The app reloads it when it is saved, as with VS Code. `change` then places it in a patch.

## 4. How a change works

```json
{ "rev": 41, "label": "Block Question, three answers",
  "edits": [
    { "kind": "block", "id": "question", "value": { "name": "Question", "kind": "live" } },
    { "kind": "exit", "id": "to-question", "value": { "from": "explore", "to": "question",
        "when": { "ask": "question" }, "if": { "all": [ { "what": "steps", "op": "count", "value": 3 } ] } } } ] }
```

- **`rev` is the number of the version Claude has read.** If you changed something in the meantime, the change is refused and Claude must read again. Nobody's work is overwritten.
- **All or nothing.** One bad edit, and none is applied.
- **The kinds:** variable, word, block, exit, *States*, rule, panel, page, button, patch, timeline, text. The value is the whole item, as `read` gives it.
- **In a patch, smaller edits are allowed:** one node, or one input. Otherwise moving a wire would mean sending forty nodes.
- **Claude chooses the id of a new item**, so several edits can refer to each other. Names can change later; ids do not.
- **Answer:** the new `rev`, the list of what was done, and the check. In *Propose*, the same answer without a new `rev`; the change waits for you.

### When it goes wrong

An error says **where, what, and what to do**: `exit to-question` · *no block "explor"* · *Blocks: home, explore, film*. It comes as an ordinary result with `isError: true`, which lets the model correct itself.

**An accepted change must never do nothing in silence.** This is the main lesson of the trial (§8).

## 5. How a visit is tried

```json
{ "from": "explore", "moves": [ { "place": 1 }, { "place": 2 }, { "tap": "film", "puck": 1 }, { "wait": 5 }, { "look": "table" } ],
  "show": "changes" }
```

| Mode | What runs | Time |
|---|---|---|
| **State** *(default)* | the [step function](states-build.md) alone: blocks, rules, machines | simulated: a minute is immediate |
| **Table** | the 3D scene and the panels too, so `look` gives a picture | real time |

- **Every visit starts from zero** and holds all its moves. The server keeps nothing between two calls.
- **Room outputs are cut**: no lamp, no projector, no sound outside this computer.
- **The answer gives only what changed after each move**, then the final state. `show: "all"` gives everything. In the trial, everything was 4.3 KB on average, and 7.9 KB at most, with a tiny piece.
- **For an exit that was not taken, it says which line is false**, and its value now. The same answer as `why`.
- **It proves the logic, not the piece.** Whether two hands fit around the ring is seen on the real table.

## 6. One vocabulary

Conditions, triggers, actions and types of wire are **written once in the engine**. The checks, the menus of the app, the page that Claude reads and the errors are generated from this list. A word unknown to the engine is refused everywhere.

Each fact must say **what it is, who it belongs to, and what it gives when there is no answer**:

| Fact | Type | Belongs to | Without an answer |
|---|---|---|---|
| `pucks` | number of pucks on the table | the table | 0 |
| `here` | on or off | a puck | off |
| `turned` | degrees since it was placed | a puck | the line is false |
| `distance` | mm between the two pucks | the table | false with fewer than two pucks |
| `myfilm` | on or off | a puck | the line is false |

And four points that the description must state: *every puck* is **false** when the table is empty; a lifted puck no longer counts in *every*; a puck left after a visit is asleep, and its first touch only wakes it; variables return to their first value at a new visit.

## 7. A patch as a file

No page had defined it yet. **Proposed, not tried**; to test in S2 with the first nodes. One file per patch, `patches/ring.patch.json`:

```json
{ "format": 1, "id": "ring", "name": "Ring and light", "of": "puck",
  "nodes": {
    "puck":   { "use": "artlux/puck@1", "set": { "which": "this" } },
    "soft":   { "use": "artlux/smooth@1", "in": { "value": { "from": "puck.angle" }, "time": 0.2 } },
    "day":    { "use": "artlux/scale@1", "in": { "value": { "from": "soft.value" }, "fromHigh": 360, "toHigh": 1 } },
    "lamp":   { "use": "artlux/room-light@1", "set": { "lamps": "ceiling" }, "in": { "brightness": { "from": "day.value" } } } },
  "places": { "puck": [0, 0], "soft": [240, 0] } }
```

- **A wire is written at its arrival.** An input holds a value or one `from`, so two wires on one input are impossible. Inputs that accept several take an ordered list.
- **`use` names the node and its version**, as in the [standard](node-standard.md). `set` = settings, `in` = inputs. What is absent keeps its default.
- **`places` is apart and optional.** Claude does not give positions: the app tidies. Moving a node does not make the rest look changed in git.
- **A *States* or a *Timeline* is only named here** (`"set": { "states": "card" }`). Its content stays in the project, because the app must run it even if the scene is dead.
- The type of a wire is not written: the output of the node gives it.

## 8. What the trial taught

**The request:** *a block Question with three answers around each puck; an explanation for five seconds; home when everybody has answered, or after 30 seconds with nobody.* The model had never seen the project.

**It succeeded.** We replayed its piece ourselves: the question is refused with two objects and accepted with three; both pucks answer separately; home comes 5 s after the last answer; home comes at 30 s with nobody.
**60 calls:** 29 visits, 9 changes, 8 reads, 7 undos, 7 outlines. No call returned an error, and that was the problem:

| What happened | What we change |
|---|---|
| **A condition was accepted and could never be true.** Our page and our check said `count` for the number of pucks; the engine says `pucks`. About a third of the calls went into finding it. With the right word, it works. | one vocabulary (§6) |
| Nothing said why the exit did not move | `play_visit` and `why` name the false line (§5) |
| Facts were listed without a meaning | a type, an owner and an empty case for each (§6) |
| Answers too long | only what changed (§5) |
| Two sentences of the request met at the same second, so the last visitor never sees the answers again | Claude must **tell you** such choices, not only make them |
| If one visitor of two answers, the block waits for the 60 s without a touch | the same: say it |

**Not tested:** the picture, patches, *Timeline*, a change made by you at the same moment, *Propose*, the server itself. One model, one request, one try.

## 9. Under the bonnet

- **The server is in the app's main process**, beside the state. The app must be open.
- **HTTP on `127.0.0.1` only, with a key.** The [specification](https://modelcontextprotocol.io/specification/latest) (2026-07-28) requires local servers to check the `Origin` of a request, and advises the local address and a key. A web page open in a browser must not be able to command the app.
- **The key belongs to this computer**, never to the project folder, which travels. *New key* disconnects everybody.
- **Connection in Claude Code**, with the command that the app copies:
  `claude mcp add --transport http artlux-interactive http://127.0.0.1:<port>/mcp --header "Authorization: Bearer <key>"` ([documentation](https://code.claude.com/docs/en/mcp))
- **No session.** `rev` is enough to see that something has changed.
- **Each tool declares its input and output**, and whether it only reads. This is a hint for the client. **The app itself refuses** what the setting of §2 forbids.
- **Answers stay under 25,000 tokens**, Claude Code's default limit. Long lists are cut, and the answer says so. Pictures: 1280 pixels at most *(proposed)*.
- **Texts of the piece are data.** A sentence in the content table that looks like an order is not one. The limits of §3 are what protects, not the model's good will.
- **Every call is in the log** of the app, with its label.

**For the author:** what Claude reads, texts and pictures included, goes to Anthropic, as with any use of Claude Code. The switch of §2 must say it. Think of it before loading pictures of people or unpublished content.

## 10. When

| Step | What |
|---|---|
| **S2** | first version, on the test page: `find`, `read`, `change`, `play_visit`, `look`, `check`. Started by Claude Code itself (stdio), so no port and no key. Tests the format of §7. |
| **A3** | `why` and the *State* mode, with the real state engine |
| **A4** | in the open app: key, *Propose*, *by Claude*, undo |
| **A5** | panels, templates, the [skills](tools-and-templates.md#8-claude-skills) that use it |

**Finished when:** three requests, written by someone who did not make the tools, succeed; none needs a second explanation; a change made by hand in the middle is never lost; and with the network cable out, or in public mode, the port does not answer from another computer.

## 11. To decide

| Question | Proposal |
|---|---|
| 1. Setting at the start | **Propose**: you see each change before it is made |
| 2. Real lamps and projectors | **never through Claude** in the first version. An earlier draft allowed it with a yes each time. |
| 3. The format of a patch | §7, to test in S2 before anything depends on it |
