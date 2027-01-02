# Assistant: an AI program reads the open project

The assistant lets an AI chat program on the same PC ask ArtLux about the open project. It answers questions such as "why does nothing happen on
the right pad?", "which channels does Wash 1 use?" or "how do I make a soft edge?". **It changes nothing by itself.** It cannot play, save or switch on
anything. If you allow it, it can [propose changes](#let-it-propose-changes) to the projectors of a room, and you accept or refuse each one.

ArtLux brings no chat and no model. It opens an MCP server (Model Context Protocol, over HTTP) on this PC, and the chat program calls it. The
LlmOnLan client, Claude Code and any other program that speaks MCP over HTTP with a key can use it.

It is in the combined ArtLux app, in ArtLux Show and in ArtLux Calibrator. Show and the Calibrator share the address and the key, so a program is set up once
and talks to the one that is open. ArtLux Interactive has an assistant of its own, with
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
| **Let it propose changes…** | Off by default. See [Let it propose changes](#let-it-propose-changes). Not in ArtLux Show |
| **Port** | `41871` for an installed app, `41872` for ArtLux Dev |
| **New key** | Makes a new key. The old one stops working at once, in every program |

The switch, the port and the key are kept on this PC (`userData/assistant.json`), never in the project. Opening somebody else's project cannot
turn the assistant on.

> **The key is a password.** Any program on this PC that has it can read the open project. `Copy as JSON` has the key in it: do not commit that file.

## What it can ask

| Tool | What it answers |
|---|---|
| `look` | The project in short, or one part in full: surfaces, fixtures, groups, controllers, scenes, states, cues, timeline, audio, outputs, rig (real projectors placed in the 3D scene, and the light on each screen), zones, schedule, assets, models. Also one thing by its name |
| `check` | The faults it finds: channels used twice, missing files, zones, scenes or profiles, states with no way out, transitions that can never happen, projectors that are off or have no display. For placed projectors: a machine in the light of another, machines that touch, a part of a screen without light, uneven pixels, distortion |
| `find` | The manual, the controls of the app, the effects, and the libraries of lights and of video projectors |
| `design` | Which projectors light a flat screen or a whole room with four walls and a floor, and where each one goes. It calculates, and changes nothing in the project |
| `now` | Whether the show plays, in which state and scene, what can come next, and how smoothly it runs. Not in ArtLux Calibrator |
| `calibration` | Each real projector: calibrated or not, how exactly, on which display. When each was last checked for movement, and the result. Old blends, the sign-off, what this PC has for it, the faults, and the next thing to do. In ArtLux Calibrator, and in the combined app with its calibration workbench |
| `propose` | Puts changes to the 3D scene on a card for you to accept or refuse. Only when you allow it, and not in ArtLux Show |

**In ArtLux Calibrator** `look` and `check` leave out lights, scenes, states and sound, which that app does not show. Ask for example "which projector do I
calibrate next?" or "why is the overlap brighter?". The assistant starts no calibration: somebody must stand in the room for that.

**Has a projector moved?** The assistant tells the last check made with the camera, its day and its result in millimetres, and only if that check was made
on the calibration the projector has now. What happened after that check is not known to it. If there was no check, it says what the project lacks for one: a
saved camera, markers, or a scan by Auto-Align. It starts no check: you do that under [Recalibration](user-guide/19-artlux-calibrator.md#recalibration).
Checks made before this version are not counted, because the log did not say which calibration they were about.

`design` gives every machine of a room the same zoom and distance, and lets each look square at its surface. So the pixels have one size on the walls
and on the floor, and no picture is distorted. To get that plan as a project, see [the immersive room](../examples/immersive-room/README.md).

`check` reads the project and not the room. It does not know that a cable is out, that a projector has no power or that a controller does not
answer.

**Ask about one thing at a time, and check what matters.** The answers come from a language model. It can read a project wrongly, and it is
often just as sure when it does.

## Let it propose changes

*In ArtLux Calibrator, and in the combined app.*

Tick **Let it propose changes to the projectors, people and screens of the 3D scene** in **Preferences ▸ Assistant**. Then ask for it, for example
"fill the north wall with projectors", "hang Left one metre further back" or "build a room of 10 by 10 m with walls of 4 m".

1. A card appears in the app with what the assistant wants to do, the faults it would cause, and each screen before and after. The 3D view
   shows the proposed projectors in orange.
2. Press **Accept** or **Refuse**. Until then nothing has changed.
3. One **Undo** takes all of it back, even a whole room.

| It can propose | It never can |
|---|---|
| Placed projectors: add, move, turn, lens, zoom, shift, remove | Outputs and displays |
| People, and flat screens | Calibration, blends, the sign-off |
| How much the walls reflect, and the light in the room | Surfaces, files, saving |
| A screen filled with projectors, or a whole room | Anything in ArtLux Show |

A card is for the project as it was when the assistant read it. If you change the scene first, Accept applies nothing and says so.

Accepted projectors have a place, but no picture yet. Press **Fit the pictures** under the **Projectors** list to give them their outputs
([Place a real projector](user-guide/09-3d-scene.md#place-a-real-projector)).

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
| The five tools of the core | `src/renderer/assistant/showTools.ts`; what the Calibrator leaves out is there too |
| `calibration` | `plugins/calibration/src/assistantTool.ts` |
| A tool of a plugin | `ctx.assistantTools.register(…)`, see [SDK.md](SDK.md) |

The server runs in main and the tools run in the editor window, which has the project. A plugin that brings a trigger for the state machine
should fill in `explain` ([SDK.md](SDK.md)). Without it, `check` cannot see that the trigger names something that does not exist.

`npm run test:assistant` tests the tools and the switch without a window. Plan and trial: [plans/app-mcp.md](../plans/app-mcp.md).
