# An MCP server for each ArtLux app, used with LlmOnLan

> **Status:** 2027-01-02, **phases 0b, 1, 2 and 3 are built, without `see`.** 0a and 4 to 6 each need the owner's yes.
> Read for it: this tree at `2f3c02fc`, and LlmOnLan's `main` on 2027-01-02 (client v0.2.38). Nothing was run.
> **Decided by the owner, 2027-01-02:** it becomes a plugin in Interactive too.
> **Challenged the same day** against how the apps really handle plugins (§3). Result: a plugin in each app, **on one small shared
> package**, and not one plugin folder inside all three. **The owner said yes to it, 2027-01-02.**
> Beside it: [the Interactive MCP](artlux-interactive/mcp.md), [what LlmOnLan must add for it](artlux-interactive/llmonlan.md),
> [one code, several apps](one-code-several-apps.md).

## 1. In short

**A plugin in each app, and one shared package under them.** The Launcher needs none.

| App | Its MCP server today | What it gets |
|---|---|---|
| **Interactive** | **works**, wired into the app, `127.0.0.1:41870` | its own code, arranged as a plugin; the shared door under it |
| **Show** and **Calibrator** | none | `plugins/assistant`, one plugin for both: they are one code base. The calibration plugin adds its tools |
| **Launcher** | none | nothing: a Tauri app that installs and starts the others, with no plugin host and nothing to design |

Two cheap steps come before any plugin: Interactive with the farm, which needs **no ArtLux code**, and a **trial on project files**,
which shows whether a model understands a Show project at all.

## 2. How it meets the farm

The GPU machine only runs the model. The tools are called by the **LlmOnLan client**, on the same PC as ArtLux. That is how
it already drives Twinmotion and the Unreal Editor.

```
 the person's PC                                        the GPU machine
 ┌──────────────────────────────────────────┐          ┌───────────────┐
 │ LlmOnLan client (Open WebUI) ────────────┼── LAN ──►│ farm: a model │
 │    │ MCP over HTTP, 127.0.0.1, with a key│          └───────────────┘
 │    ├─► Interactive  :41870  (exists)     │
 │    └─► Show or      :41871               │
 │        Calibrator                        │
 └──────────────────────────────────────────┘
```

- **Nothing is installed in the farm**, and no ArtLux port is open to the network.
- **The same PC is a condition.** A client on a laptop cannot reach a Show on the venue machine. Opening the door to the LAN
  is a different risk, and is not in this plan.
- Any other MCP client on the PC, such as Claude Code, works with the same address and key.

**Two changes in LlmOnLan** (github.com/b2renger/LlmOnLan: its own rules and its owner's yes apply):

1. One Open WebUI entry for each address: `type: "mcp"`, `auth_type: "bearer"`, a switch, a port, a key, *Test connection*.
   [llmonlan.md](artlux-interactive/llmonlan.md) has the code for Interactive. It was written against a commit of 25 December, so
   its line numbers must be read again. **Make it a small table of two addresses, not two copies.**
2. One row for each app in its *Apps on this computer* (`shell/src/main/appsDoor.ts`, `APPS`), so that the chat can suggest
   ArtLux. That door starts only stdio servers itself, so the rows use its `tool` field, as Blender and Unreal do.

A sentence in its `privacy.md` is also needed: names, settings and pictures of the open project go to the farm's model.

**Show and the Calibrator share one address and one key.** They use the same `userData` folder and the same single-instance lock,
so only one of them can run. One switch in LlmOnLan is enough, and the server says which app answers. **ArtLux Dev needs another
port** (41872): it has a profile of its own and can run beside the stable Show.

## 3. The plugin

### How the apps handle plugins today

| | Show and Calibrator | Interactive |
|---|---|---|
| The code | **one code base**, two builds: `__ARTLUX_APP__` chooses at build time | an app of its own, with its own build |
| Who is carried | **three lists by hand**: main, renderer, and the UI halves (`host/pluginUi.ts`) | no plugins and no host |
| The contract | `@artlux/sdk`: `activate(ctx)` with IPC, registries, host services | nothing of the SDK is used |
| Main and window | a general bridge, `plugin:<channel>` | a typed message for each purpose, no general bridge |
| Native parts (NDI, Spout, HAP) | inside the plugin, in the main process | **the same addons, its own wrapper**, in separate processes |
| Shared logic | `packages/tracking` | the same package |
| Type settings | not strict | strict; **the SDK's main entry fails them** (tried) |
| The check of the built app | `verify:plugins` | not covered by it |

**So no plugin runs in two of these code bases today.** What they share is addons and packages.

### What was wrong in the first version of this plan

1. *"Interactive may import a plugin: `ix-remote` and `ix-show` do."* **Misleading.** They take two files without any link to the app (the QR code
   and the repeating date), through guarded doors. [One code, several apps](one-code-several-apps.md) moves both into a package
   (C1), so that an app never reaches into another one. A running plugin in both would go the opposite way.
2. *"The protocol knows nothing of pieces."* **Not quite.** It imports `toolName` and `mimeOf` from files that know nodes and the simulation. Both
   are a few lines, and must move with it.
3. *"`createAssistant` is cut in two along that line."* **There is no clean line.** The chat's calls pass through the same caller and the same proposals as
   those from outside; who is connected depends on which proposals wait; switching off ends the questions of one side only.
4. *"Both `FIRST_PARTY` lists."* There are three.
5. *Interactive first.* That rebuilds the one part that works, before we know if the other apps need it.

### The shape now

```
packages/assistant-door     protocol + HTTP door. No app, no SDK, no Electron, no state of its own
   ▲                 ▲
plugins/assistant    Interactive's assistant plugin
Show, Calibrator     the code it has today, behind start / stop / status
```

- **The shared part is 178 lines today** (`protocol.ts` 66, `door.ts` 112), plus the two small functions. It is the part where a second copy
  would be dangerous: key, `Origin` and `Host` checks, limits. It is a function that an app calls, so each app holds its own state.
  It must pass the strict settings, and runs under plain `node --test`.
- **Port, key file and setup for Claude Code stay in each app** for now. They are small, and tied to what each app stores. Share them
  only if Show's turn out the same.

### In Interactive

- It becomes a plugin in this sense: `start`, `stop` and `status`, in one list that `main/index.ts` runs, and the app works without it.
- **Not the SDK of Show.** Its context offers windows, surfaces, cues and the native engine of Show; Interactive has none of these.
- **The chat in the app keeps working with the plugin off**, as it does today with the door closed.
- Port 41870, the key and its file do not change, or every connected program must be set up again.

### In Show and the Calibrator

- **Main half:** the door. **Renderer half:** runs the tools, because the document is there. **UI half** (`/ui`): the switch and the card, as the
  rule for panels and settings asks.
- **Tools are contributions.** A new registry in the SDK, `assistantTools`, lets each plugin bring its own. So the calibration
  plugin owns the Calibrator's tools, and the assistant plugin knows nothing of calibration.
- **The switch, port and key live in `userData`, never in the project** (as `ai-farm.json` does). A project from somebody else must not be able
  to open a door on this PC.
- **The name.** Preferences has an *AI Farm* already: `plugins/ai-farm`, which sends ComfyUI jobs. This one is called *Assistant*, and both pages
  say what the other is.

### What a plugin of Show cannot do today

| Missing | Evidence | What to add |
|---|---|---|
| Edit the whole document | the SDK gives `surfaces`, `scene3D`, `show`, `audio`, but no fixtures, scenes or cue banks as edits | a host service, `host.document`: `read()` and `apply(edits, base)` |
| Many edits as **one** undo step | each handler in `App.tsx` calls `recordHistory()` for itself and works on the state of the last render; *delete surface* also opens a dialog | the rules inside the handlers (auto-patch, locked addresses, derived sizes) become pure functions, used by the handlers **and** by `apply` |

**The second row is the real work and the main risk of this plan.** The short cut would be the live channel's `action` message,
which runs any editor action by name. It must not be used: ten edits would be ten undo steps, with no check before and nothing
for the person to accept.

## 4. The tools

Few, because every message carries the whole list. **Limit: 8 tools and 3,500 tokens for each app**, which is what
Interactive's first eight needed.

**Show**

| Tool | Does | Phase |
|---|---|---|
| `look` | the project in short, or some parts in full | 2 |
| `find` | an effect, fixture profile, asset, setting or page of the help | 2 |
| `check` | faults: overlapping addresses, missing files, surfaces with no content, outputs with no display | 2 |
| `now` | what plays, the current state, frame rate, output health | 2 |
| `see` | a small picture of the stage | 2, if its trial works |
| `propose` | a set of edits, as one card | 5 |
| `run` | recall a scene, fire a cue, play, stop | 6 |

**Calibrator:** `look` (projectors, displays, what is calibrated, error of each), `check` (the machine check, old blends, drift), `find` (the
help), `see` (the camera). It explains and finds faults. **It does not start a calibration:** someone must stand in the room,
and a wrong solve costs a venue its alignment.

## 5. Rules of safety

1. **Off by default.** The person turns it on in Preferences and copies the key.
2. **Edits are proposals.** They are checked on a copy, then shown in plain words. *Accept* makes one undo step. If the project has
   changed since, the proposal is refused and the model reads again.
3. **In Show and the Calibrator, the door does not open with `--broadcast` or `--headless`.** That covers unattended shows and the
   Calibrator's own night jobs, which run in broadcast too.
4. **`run` has a switch of its own**, off at each start, because it acts on real lamps and projectors at once.
5. **Never offered:** saving, deleting files, choosing network addresses, switching outputs, updates, quitting.
6. **Never told:** the tablet PIN, keys, IP addresses, full paths. Files go by name.
7. **What undo does not cover is not proposed.** Controllers, projector outputs and the schedule are outside undo, so the first
   version reads them only.

## 6. Phases

| | What | Done when |
|---|---|---|
| **0a** | **Interactive with the farm.** LlmOnLan gets the entry, the key and the row (§2). No ArtLux code | from an Open WebUI chat, the farm's model reads an open piece and its proposal is accepted in the app |
| **0b** | **The trial.** A script of our own, not shipped: `look`, `find` and `check` on a saved `.artlux` file, no app running | the farm's model answers 10 prepared questions on 3 real projects. **If 7 of 10 are not right after one round of repairs, stop here** |
| **1** | **`packages/assistant-door`**, out of Interactive | `npm run ix` passes; a program connected before the change still works with its old key |
| **2** | **Show, reading only.** `plugins/assistant`, the registry, the tools of 0b on the open project, `now`; a trial of `see` | the same 10 questions; the tools stay within the limit; the frame rate does not move while it reads |
| **3** | **Calibrator, reading only.** The tools live in the calibration plugin | it finds three faults that we put into a rig on purpose |
| **4** | **Interactive's assistant as a plugin** | the app starts and the chat works with it left out of the list |
| **5** | **Show, proposals.** `host.document`, the pure rules, the card. Surfaces, effects, fixtures and groups first; then scenes and cues; the timeline last | each rule gives the same result by hand and by proposal; one Ctrl+Z takes back a whole proposal |
| **6** | **`run` in Show**, if still wanted | the switch is off after each restart; nothing runs in broadcast |

0a and 0b can go side by side. 4 depends only on 1, so it can come earlier; it changes nothing for a user, which is why it is not first.
**After 3 is the place to judge** if proposals in Show are worth their cost.

**Each phase brings** its usage page (`docs/ASSISTANT.md`, in `docs/manifest.json` and `docs/INDEX.md`), and a guard in
`verify:invariants` for rules 3 and 6. The plugin is added to the **three** lists of Show
(`src/main/host/plugins.ts`, `src/renderer/host/plugins.ts`, `pluginUi.ts`), to `CARRIES` in `verify-plugins.cjs`, to the aliases in
`tsconfig.json`, and the package to `ix-check.cjs`. The lists already differ on purpose (`ai-farm` is in Show's renderer list and not
in its main list), so nothing warns when one is forgotten: a guard for this plugin comes with phase 2.

### Result of 0b (2027-01-02)

The farm's model, asked over its chat API with `look`, `find` and `check` on saved files, one question at a time:

| Project | Right |
|---|---|
| `examples/interactive-show`, with a zone that does not exist | 10 of 10 |
| `examples/lighting/02-a-recorded-busk`, with two lights on the same channels | 10 of 10 |
| `examples/state-machine/03-interactive-installation`, with a state that has no way out | 10 of 10 |
| A generated one: 180 strips, 30 states, the same kinds of fault | 6 of 6 |

Each answer was compared with the file by a pattern and then read. Seven of the 36 questions were in French. No round of repairs was needed.

**What it does not show:** these are our examples and a generated file, **not real projects**, and the questions come from who wrote the tools.
It was not asked through the LlmOnLan client, and nobody asked it to change anything.

**What it taught for phase 2:** `check` and plain sentences ("these are all the ways") do most of the work, not the model. A long list that is cut
must say so; counting over a cut list was right only because the names had a pattern, so `look` needs counts.

### Result of phases 1 and 2

- **The shared package** is `packages/assistant-door`. Interactive uses it, with its old port, key file and settings.
- **Show has `look`, `check`, `find`, `now`.** They live in `src/renderer/assistant/`, in the core, because they read the core's project. The
  plugin only holds the switch, the key and the door. The registry is `ctx.assistantTools`, in the SDK.
- **A trigger says itself what it misses:** `SmTriggerContribution.explain`. Without it the core could not know that a zone is gone.
- **Preferences say who is connected**, and say why there is no switch in a broadcast. Tried in the real app.
- **Speed**, in the real app, on a PC that is slow for 3D: with one question a second the frame rate does not move (21 to 23 fps either way). Asked
  without a pause, 52 calls in 6 s, it went from 21 to 19 fps.
- **`see` was not tried.** It needs its own yes: a picture of the stage leaves the PC, where today only names and settings do.

**The same questions again, now through the real app and its door:** 36 of 36 right (the three projects with their faults, 30 questions; the
generated one, 6). Most answers took 5 to 15 s, the slowest 44 s. Each was read, not only matched by a pattern. This was the farm's model asked directly,
still **not through the LlmOnLan client**, and still not on a real project.

### Added 2027-01-02: projectors, still read only

Tried on [the immersive room](../examples/immersive-room/README.md), 14 placed projectors, over HTTP in the real app: each answer in 0.6 to 2.4 s.

- `look` has a part `rig`, `check` finds faults of a rig, `find` knows the projector library, and **`design`** plans a screen or a room. All
  of it asks `packages/projection/src/plan.ts`, as the script `scripts/plan-room.cjs` does.
- **Where it stops:** `design` says where 14 machines go, and the person cannot have them placed by the assistant. The project came from
  the script. Placing them from a chat is phase 5 (`propose`), which needs the owner's yes.
- Not tried with a language model on the other side: the calls were made by a script.

### Result of phase 3

- The Calibrator has `look`, `check`, `find`, `design` from the core, and `calibration` from its own plugin. One address and one key with Show.
- **The same file reads differently there.** The core leaves out lights, scenes and states: the plugins that know their triggers are not in the
  Calibrator, so a healthy show would have been full of faults.
- **The bar is met:** a large error, an old blend and a display that is gone, put into one rig, are all found (`npm run test:assistant`).
- Left out: `see` (the camera), and drift, which only a check with the camera measures. The answer says so.

> **Next for the Calibrator:** [calibrator-assistant-limits.md](calibrator-assistant-limits.md), for proposals, moved projectors and
> real trials. Its phases A and C (proposals) are built, and B is passed with the farm's model.

## 7. Not known yet

- **How well the farm's model works on a Show project.** With Interactive, good pieces came only after long work on the tools
  and texts. Questions are easier than edits. Phase 0b measures it.
- **Whether `see` is possible** while the native engine draws the picture. To be tried first in phase 2.
- **How large phase 5 is.** `App.tsx` calls `recordHistory()` in about 30 places. Only the handlers behind the proposed edits must
  be taken apart, but nobody has counted those.
- **The size of a big project.** `look` must give a summary first, and details only when asked.

## 8. Questions for the owner

1. **Where does one chat with Show?** Proposed: in the LlmOnLan client only. Interactive also has a chat inside the app
   (`packages/ix-chat`); one in Show would need no LlmOnLan client on the PC, but it is a second project.
2. **May phase 0a be proposed to LlmOnLan?** It is another repository, with its own approval for privacy texts.
3. **Is `run` wanted at all?** Proposed: decide after phase 5. The tablet remote already covers live control.
4. ~~A plugin in each app on a shared package (§3), instead of one plugin in all?~~ **Yes (owner, 2027-01-02).** The person sees the same thing either way.
   The other way would bring Show's SDK into Interactive, against the direction of *one code, several apps*.
