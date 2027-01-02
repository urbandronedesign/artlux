# Assistant: an AI program reads the open project

The assistant lets an AI chat program on the same PC ask ArtLux about the open project. It answers questions such as "why does nothing happen on
the right pad?", "which channels does Wash 1 use?" or "how do I make a soft edge?". **It only reads.** It cannot change, play, save or switch
on anything.

ArtLux brings no chat and no model. It opens an MCP server (Model Context Protocol, over HTTP) on this PC, and the chat program calls it. The
LlmOnLan client, Claude Code and any other program that speaks MCP over HTTP with a key can use it.

It is in the combined ArtLux app and in ArtLux Show. ArtLux Calibrator does not have it. ArtLux Interactive has an assistant of its own, with
its own port and key ([INTERACTIVE-CHAT.md](INTERACTIVE-CHAT.md)). The [AI farm](AI-FARM.md) is something else: it makes pictures and
films on other machines.

## Turning it on

1. Open **Preferences ▸ Assistant** and tick **Let an assistant on this PC read the project**. It is off until somebody does this.
2. Press **Copy address** and **Copy key**, and paste both into the chat program: the address as an MCP server of the type *HTTP* (*streamable
   HTTP*), the key as its *Bearer* token. **Copy as JSON** gives both at once, in the form that Claude Code and others read from `.mcp.json`.
3. Ask something. The line under the switch changes to **Connected**, with the name of the program if it gives one.

| Setting | What it does |
|---|---|
| **Turn it on when the app starts** | Off by default. Without it, the assistant is off again after each start |
| **Port** | `41871` for an installed app, `41872` for ArtLux Dev |
| **New key** | Makes a new key. The old one stops working at once, in every program |

The switch, the port and the key are kept on this PC (`userData/assistant.json`), never in the project. Opening somebody else's project cannot
turn the assistant on.

> **The key is a password.** Any program on this PC that has it can read the open project. `Copy as JSON` has the key in it: do not commit that file.

## What it can ask

| Tool | What it answers |
|---|---|
| `look` | The project in short, or one part in full: surfaces, fixtures, groups, controllers, scenes, states, cues, timeline, audio, outputs, zones, schedule, assets, models. Also one thing by its name |
| `check` | The faults it finds: channels used twice, missing files, zones, scenes or profiles, states with no way out, transitions that can never happen, projectors that are off or have no display |
| `find` | The manual, the controls of the app, the effects, and the library of lights |
| `now` | Whether the show plays, in which state and scene, what can come next, and how smoothly it runs |

`check` reads the project and not the room. It does not know that a cable is out, that a projector has no power or that a controller does not
answer.

**Ask about one thing at a time, and check what matters.** The answers come from a language model. It can read a project wrongly, and it is
often just as sure when it does.

## What leaves this PC

The server listens on `127.0.0.1` only, so another PC cannot reach it. What the tools answer goes to the chat program, and from there **to the
machine where its model runs**. With LlmOnLan that is the GPU machine on the network; with a cloud service it is that service.

| Goes out | Never goes out |
|---|---|
| Names of surfaces, lights, scenes, states, cues and zones; their settings; universes and channels; file names; texts in the project | IP addresses, folders, the tablet PIN, keys |

An address or a folder that somebody typed into a name is taken out of the answer as well.

## During a show

**A show started with `--broadcast` or `--headless` never has the assistant**, even if *Turn it on when the app starts* is ticked. Preferences
then says so in place of the switch. In the editor it can stay on while a show plays.

## When it does not work

| What you see | Why, and what to do |
|---|---|
| *Port … is used by another program* | Another program, or a second ArtLux, has the port. Close it, or type another port and copy the address again |
| The chat program says `401` or *unauthorized* | The key is missing or old. Copy it again |
| The chat program cannot connect | The switch is off, ArtLux is closed, or the program runs on another PC or in a container, where `127.0.0.1` is not this PC |
| *The window of the app does not answer* | The editor is busy or a dialog is open. Close the dialog and ask again |
| The answer says a list is cut | The project is large. Ask for one thing by its name |

<!-- audience:contributor -->

## For developers

| Part | Where |
|---|---|
| The server: protocol, key, `Origin` and `Host` checks, limits. Shared with Interactive | `packages/assistant-door` |
| The switch, the port, the key, and the filter every answer goes through | `plugins/assistant` (`keeper.ts`, `scrub.ts`) |
| The four tools | `src/renderer/assistant/showTools.ts` |
| A tool of a plugin | `ctx.assistantTools.register(…)`, see [SDK.md](SDK.md) |

The server runs in main and the tools run in the editor window, which has the project. A plugin that brings a trigger for the state machine
should fill in `explain` ([SDK.md](SDK.md)). Without it, `check` cannot see that the trigger names something that does not exist.

`npm run test:assistant` tests the tools and the switch without a window. Plan and trial: [plans/app-mcp.md](../plans/app-mcp.md).
