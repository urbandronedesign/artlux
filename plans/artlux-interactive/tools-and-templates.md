# The node system, templates and skills: how a piece gets made

> **Status:** PROPOSAL, 2026-12-24. Nothing is built. Part of [ArtLux Interactive](../artlux-interactive.md).
> **Decided** (owner, 2026-12-24): **our own node system**, no other software in the chain, and **authors can build their own nodes**.
> vvvv gamma and cables.gl, which the owner knows, are models for the gestures. The app does not use them.
> **Drawings:** [The toolbox](schematics.html#tools), [A patch](schematics.html#patch), [Your own node](schematics.html#node).

## 1. In short

- **One canvas for everything that flows**: hands, values, lights, sound and the 3D scene.
- **Blocks for what happens.** The [story](timeline.md) stays outside the nodes.
- **A node is one small file.** The nodes that come with the app are written the same way as yours, so you can open them, copy them and change them.
- **Three ways to make a node:** group existing nodes, write JavaScript or three.js, or draw it with Shader Nodes. A Claude skill can write one for you.
- **A few good nodes, not hundreds.** When one is missing you make it, so the app does not need to contain everything.
- **Every template is a normal project**, to open, take apart and keep.

## 2. Nodes or blocks?

A story drawn as nodes looks simple with five boxes and unreadable with fifty. You lose the order, the lengths, and the answer to "where are we?".
A movement written as rules is just as bad: "smooth this, scale it, add a slow breath" is one line of nodes and a page of rules.

| | Tool | Example |
|---|---|---|
| **What flows**, every frame | **nodes** | puck angle → smooth → scale → time of day |
| **A movement drawn in time** | the node ***Timeline*** ([timeline.md §10](timeline.md)) | the ring opens, the lamp warms up, a sound at the end |
| **What it looks like** | **nodes** | points → copies → scene |
| **Steps in an order**, for one puck or one thing | the node ***States*** (boxes and arrows) | Closed → Explore → Question → Done |
| **What happens**, once | **rules** (when, if, do) | tap *Film*, if 3 steps done → ask for the exit |
| **Where we are** | **blocks** | Home → Explore → Film → Home |
| **What the hand touches** | **panels** | dial, buttons, card |

## 3. The canvas

```
 VALUES     puck 1 angle ──▶ Smooth 0.2 s ──▶ Scale to 0–24 ──┬──▶ light: brightness
                                                              │
 SCENE      Pattern of points ══▶ Copies on points ◀──────────┘ sizes
                                    ║
            Material (shader) ══════╝══▶ Scene out ──▶ the table

 EVENTS     puck 1, puck 2 ──▶ Distance ──▶ Threshold 150 mm ┄┄▶ Send an event "together" ──▶ rules
```

**How nodes, wires and states look:** [node-design.md](node-design.md), with a [sheet at real size](node-design.html). It proposes to write a value where it leaves the node, and to show its trace only when you point at the wire.

### 3.1 What travels in a wire

| Wire | Carries | Drawn |
|---|---|---|
| **Value** | number, point, colour, switch, text | solid |
| **Event** | something that happens once, never lost | dashed |
| **List** | many values at once, like a Spread: the points of a grid, the rows of a table | double |
| **Thing** | an object, a picture, a material, a light or a view. Each has its own name and only fits where it makes sense. | thick |

List and thing inputs accept several wires, in a visible order. The others accept one. A switch enters a number as 0 or 1. Otherwise two kinds never connect by accident. When a conversion makes sense, the canvas offers the node that does it.

### 3.2 The nodes

The full list is in **[nodes.md](nodes.md)**: a reference of 73, of which **28 are planned for version 1**, and two small themed libraries of 4 nodes each.

| Family | Examples |
|---|---|
| **In** | puck · fingers · variable · story · sound level · data table |
| **Values** | smooth · scale · slow wave · math · switch · animate |
| **States and events** | states · threshold · notches · held · zone · touch a thing |
| **Lists** | pattern of points · how near · push or pull · sort and keep |
| **Things** | model · copies on points · text · lines · shader · window around a puck |
| **Out** | scene · room light · sound · send an event · send a value |

### 3.3 Five rules that keep it readable

1. **The wire shows its value**, live, as a number and a small trace. You look; you do not guess.
2. **Values and events never mix.** Only the family *States and events* turns one into the other.
3. *(changed: a patch may now change a [channel](channels.md), unless it is locked)* **A patch never changes a variable and never takes an exit.** It can send an event, and a rule decides. So the state keeps [one owner](states.md), and the Events log stays complete. **One exception:** a [*States* node](states.md#7-the-node-states) changes its own state, which nobody else may write.
4. **A patch may only remember little things**: a smoothed value, the phase of a wave. If losing it in a crash would be noticed by the visitor, it must be a variable, or a node that declares it **kept**, such as words moved by hand.
5. **An output can be asleep.** Puck lifted, output asleep: the [next in line](../artlux-interactive.md) takes the parameter (film curve, fade, saved value). *Hold* and *return over N seconds* are settings of the output. *Is here* and the state of a puck are never asleep. In the room, a patch **without a hand** plays *behind* the block, or it would hide every film ([room.md §4.3](room.md)).

**An event can carry data** (a name, a number, a place). To use it as a value, go through a rule and a variable, or take the output *last one touched*.

A loop in the wires is refused, except through a node called **one frame later**.

### 3.4 Lists, and for each puck

**Lists follow four rules:** one value beside a list serves every item · a shorter list repeats, and the wire says so · an empty list draws nothing and is not an error · nothing is ever really reordered, so row 12 stays row 12 everywhere.

A patch belongs either to **the table** (it runs once) or to **each puck** (it runs once per puck on the table). The second is a ForEach you do not have to write:
*this puck* and *the other pucks* are ordinary inputs, and each copy keeps its own smoothing and its own 3D objects, from *placed* until it has finished closing.
Inside a table patch, *for each puck* is a group: outside it, its results are lists, one item per puck. Two copies are prepared before `ready`, so the first puck causes no jerk.

### 3.5 Dials that follow

**Now a full system: [channels.md](channels.md).**

A dial must turn by itself when a film or the other puck moves its value. A patch only goes one way, so it cannot do that. The answer is to meet at the **variable**, like a public channel in vvvv:

- the dial reads and changes the variable, in both directions;
- the patch reads the variable, and shapes what comes out of it.

A scene cannot [propose](scene-contract.md) a new value for a parameter that a patch controls. The check says so, instead of letting the two fight.

### 3.6 Gestures

| Gesture | Does | In ArtLux Shader Nodes today |
|---|---|---|
| double-click the canvas | node browser, type to search | the same |
| drop a wire on empty canvas | nodes that fit | the same |
| box, then `Ctrl+G` | group into a node | the same |
| double-click a node | **open it**, whatever it is made of | subpatches only |
| double-click a wire | insert a node in it | to add |
| double right-click a wire | put a value box on it | to add |
| F1 on a node | its help patch | to add |
| edit while it runs | nothing restarts | the same |

Wires go from left to right, as in the shader editor. New gestures go into both.

## 4. Your own nodes

### 4.1 Four ways, one result

| | You | Good for |
|---|---|---|
| **Group** | select nodes, `Ctrl+G`, name it | reuse; no code |
| **Code** | write one JavaScript file | anything: a behaviour, a three.js object, a calculation |
| **Shader** | Shader Nodes, or GLSL | materials, patterns, images |
| **Skill** | describe it to Claude | a first version, that you then open and change |

All four give a node with inputs, outputs, a help patch and a place in the browser. They all look the same; one line in the foot of the node says who made it ([node-design.md](node-design.md)).

### 4.2 A code node

The shortest one, a file `nodes/pulse.js`:

```js
export const node = {
  in: { speed: 1 }, out: { size: 0 },
  remembers: { what: 'where the wave is', settles: false },
  create(ctx) { ctx.state.t = 0; },
  update(i, o, ctx) { o.size = 0.5 + 0.5 * Math.sin(ctx.state.t += i.speed * ctx.dt); } };
```

The app completes the rest: its name, its id, the kind of each input. A complete example, and the rules, are in **[node-standard.md](node-standard.md)**. In short:

- **It works as soon as it is placed**, or says what it is waiting for.
- **Same inputs, same result.** Time and chance come from the app.
- **The app cleans up** what the node created, if it was made with `ctx.own()`.
- **In your own project, almost nothing stops you.** The strict rules start when you share a node in a library.

While you work:

- **Saving replaces the node in the running patch.** Its wires stay. A wire to an input that no longer exists turns red and waits; it is never deleted silently.
- **Edit inside the app or in VS Code**: it is the same file.
- **Open any node of the app, choose *Duplicate and edit***, and you have your own version.
- **It can use other code**, placed in `lib/`. Nothing is installed or downloaded when the piece runs.

### 4.3 A shader node

ArtLux already has a node editor for shaders. Here it becomes **the inside of a node**: double-click *Shader*, and you are in Shader Nodes. Its knobs are the node's inputs.
It stays a separate canvas inside, because its wires mean something else: they are computed **for each pixel** by the graphics card, not once per frame.

**Two things to add to Shader Nodes** (checked in the code): a **picture as input**, which it refuses today, and slope and light for 3D materials. Until then, effects such as water are code nodes with GLSL.

One technical choice follows. three.js has two renderers, and the new one (WebGPU) [does not accept GLSL materials](https://threejs.org/manual/en/webgpurenderer.html).
We use the **WebGL renderer**, so ArtLux's shaders work as they are.

### 4.4 When a node of yours fails

| Problem | What happens |
|---|---|
| An error | the node turns red with its message; its outputs keep their last value; **the rest goes on** |
| It is slow | each node shows its time; *Check* lists the slowest |
| It never ends (an endless loop) | the scene freezes, is reloaded, and the node is named in the log. The third time, it is switched off. The panels keep working ([contract §10](scene-contract.md)). |
| It asks for a file or the Internet | refused, like any scene |

### 4.5 Where nodes live

| Place | Who sees it |
|---|---|
| **The app** | everybody; read only, but can be duplicated |
| **Your library** | all your projects, on your PC |
| **The project** (`nodes/` for yours, `libraries/` for copies) | this piece, on any PC |

Using a node from a library **copies the whole library into the project**, with its licences. The piece always carries everything it needs, and a change in the library changes no finished piece. *Update from library* is offered, never automatic.
This is how ArtLux's effects and subpatches already work.

## 5. How it fits with the rest

- **A patch is a scene.** The canvas writes a scene folder that respects [the contract](scene-contract.md): the parameters and events you put on its edge become its `scene.json`. The nodes it uses are copied into the scene's folder, so the scene stays complete and closed. The app sees no difference.
- **So a scene can still be written entirely in code.** It then appears on the canvas as one large node.
- **Where it runs:** in the scene's page, once per frame, apart from the panels. The table sees the result in the same frame, lights and sound just after. If the page restarts, the room keeps its last values.
- **On a film block**, the time in the film is an input like another.
- **A simple link**, made by an artist in a panel, is a patch with two nodes. Opening it shows them.

### What can be reused

Read in the code, not tried. The shader editor (`plugins/shader`) already has search, suggestions when a wire is dropped, live update, subpatches, a library, help patches and automatic tidy.
Its canvas library, React Flow, is MIT.

- **To reuse:** the gestures, the layout, the suggestions, the subpatches. The panel is tied to Show's surfaces, so it must first be separated from them.
- **New:** what runs the nodes, the node files, the wires for lists and 3D objects, and the node list.

### What it costs

The canvas and the running of values are a reasonable job. **The 3D nodes are the large part**, and could grow for ever. Three limits keep it possible:

1. **Large nodes**, such as *Copies on points*, not one node per three.js function.
2. **A missing node is written, not awaited.** §4 comes before a long node list.
3. **Each new node of the app comes from a real piece.**

## 6. Tools around it

| Tool | What it does | Exists? |
|---|---|---|
| **[Test page](scene-contract.md)** | runs a scene with simulated pucks and the difficult moments | to make; starts from the POC's simulator |
| **Live reload** | the scene restarts **with the same values and pucks**. The contract already requires it, for crashes. | nearly free |
| **Panel editor** | [puck-ui.md](puck-ui.md) | to make |
| **Shader Nodes** | materials and effects | **yes** |
| **Record and replay** | a visit becomes a file: tune a patch without playing the visitor a hundred times | to make |
| **Check** | one command: names that no longer match, missing files, slow nodes, the contract's checklist | to make; used by the app, by you and by the skills |

## 7. Templates

A template is **copied**, never linked: changing yours breaks nobody's, and a new version of the template changes nothing in your piece.

| Kind | First ones |
|---|---|
| **Whole piece** | *The story table* · *The table commands the wall* · *The object explorer* · *Empty, but it runs* |
| **Starter kit** | *Field* · *One object* · *Collection* · *Notes* · *Two players* ([nodes.md §6](nodes.md)): small complete pieces to transform |
| **Scene starter** | *Map from above* · *One object* · *Field* (many small things that react) · *Flat 2D* |
| **Panel** | *Menu* · *Dial* · *Quiz* · *Story card* |
| **Node** | *A value* · *A 3D object* · *A list* · *An event*: four short files to copy |
| **Patch** | *Turn to time* · *Two pucks attract* · *Breathe when nobody is there* · *Follow the music* · *Notches* |
| **Table** | *Speechi 75"* (after it is measured) · *Any screen, with the mouse* |

- Each opens **already working**, with placeholder pictures and neutral texts. Changing something that runs is easier than filling something empty.
- The patch templates also teach, like help patches: one idea each, with notes on the canvas.
- They are kept working by *Check*, run on each of them at every release.

## 8. Claude skills

A skill is a folder of instructions that Claude Code follows. They live **inside the project template**, so every new piece has them.

| Skill | You say | It leaves |
|---|---|---|
| **make-node** | "a swarm that avoids the pucks" | one node, its help patch, tested alone |
| **make-patch** | "when the pucks get close, the room darkens" | a patch you open on the canvas |
| **new-scene** | "a landscape seen from above, with three objects to find" | a patch that runs, with the nodes it needed |
| **make-panel** | "a menu with three choices and a card" | a panel you open in the editor |
| **check-scene** | "is it finished?" | the contract's checklist, with proof for each line |
| **make-faster** | "it is slow with two pucks" | measurements before and after |
| **translate** | "add the German column" | one column in the content table, marked "to proofread" |

Four rules for all of them:

1. **Same files as yours.** It uses existing nodes first and writes a new one only if needed.
2. **It tests before it says "done"**: runs the test page, simulates two pucks, reloads in the middle, looks at the picture.
3. **It does not decide the story.** It proposes blocks and texts; you accept them.
4. **The piece never needs Claude to run**, and neither does the author.

**What this asks of the app:** the project must be readable text, with one file per node, per patch, per panel and for the story, and a published description of each. *Check* must run without opening the app.
This is decided at the start or never, and it also gives a clean history in git.

### 8.1 An MCP server, to design quickly with Claude

**Detailed design: [mcp.md](mcp.md).** Asked for by the owner, 2026-12-24. Details proposed. An **MCP server** lets Claude act in the open app, while you watch. The skills say *how to do it well*; the server gives *the hands and the eyes*.

It can **know the piece**, **change it** (several edits at once, one undo), **try it** with two simulated pucks, and **see the result**: a picture, the state, and why something did not happen. Ten tools, listed in [mcp.md §3](mcp.md#3-the-ten-tools).

An example: *"Make a block Question with three answers around each puck, then try it with two visitors."* It reads the piece, makes the change, plays the visit, looks at the picture, corrects, and shows you.

- **One door for all changes.** The app's own buttons and the server use the same list of commands. So both have the same undo, the same checks, and Claude cannot make something you could not edit by hand.
- **About ten tools, not a hundred.** A new node or a new template needs no new tool: `find` reads the catalogue.
- **You stay in control.** Each change is shown and named "by Claude". One click undoes it. It starts in *propose only* (proposed).
- **It is closed by default.** It listens on this computer only, asks for a key, and is **always off in public mode**. It reads and writes in the project folder only, and does not touch the venue, projectors or lights.
- **The piece never needs it** to run.

**First version, before the app:** at S2, on the test page, with the patch as a text file: `read`, `find`, `change`, `play_visit`, `look`, `check`. It helps us build the first nodes, and shows whether the file formats are clear enough.

## 9. Who needs to know what

| You are | You use | You do not need |
|---|---|---|
| **Author of texts** | the content table | anything else |
| **Artist, no code** | templates, panels, blocks, simple links | nodes, code |
| **Nodal artist** | + the canvas, groups, Shader Nodes | JavaScript |
| **Creative coder** | + own nodes in code | the inside of the app |

Each level can open what the next one made, and change its settings without understanding all of it.

## 10. A first piece, start to finish

1. *New piece* → **The story table**. It runs, with grey shapes, on your screen with the mouse.
2. Fill in the content table: two rows, texts, films.
3. Open the scene: it is a patch. Replace the ground, the objects, the light.
4. A dial is too nervous: double-click its wire, add *Smooth*.
5. You need a behaviour that does not exist: *New node*, or ask **make-node**. Save, and it is alive in the patch.
6. Change the *Menu* panel: colours, two buttons.
7. Record yourself playing for one minute. Tune with the recording.
8. *Check*. Then the real table.

## 11. When

| Step | Node system |
|---|---|
| **S1** | no nodes yet: one real window in three.js, in small modules; the test page; live reload |
| **S2** | the node format, what runs it, **10 to 15 nodes** taken from S1, one node of your own. **No canvas yet**: the patch is a text file. The [MCP server](#81-an-mcp-server-to-design-quickly-with-claude), first version. |
| **S3** | **the canvas**, with groups, code nodes and the shader node; then 2 or 3 students for a day |
| **A3** | simple links; record and replay |
| **A4** | the scene and its canvas enter the app; the MCP server works in the open app |
| **A5** | the panel editor; panel, node and patch templates; the other skills |
| **A7** | whole-piece templates, checked at release |

**Why the format before the canvas:** a canvas can be redrawn, but a node format cannot be changed once people have written nodes. S2 tests it with a real scene.

## 12. Risks

| Risk | Answer |
|---|---|
| **It becomes a second vvvv and never ends** | the three limits of §5; no pictures or 3D nodes that no piece has asked for |
| The node format is wrong | S2, before anything depends on it. A version number in each node, and the app keeps running old versions. |
| Nodes written by authors make the piece fragile | §4.4, and *Check* with one hour of simulated visitors |
| Two ways to do the same thing (rule or patch) | a patch cannot change a variable. *States* is for steps in an order, a rule for one fact ([when to use which](states.md#when-to-use-which)) |
| A patch becomes a tangle | groups, tidy; the check warns above fifty nodes |

## 13. To decide

1. **How much may a patch remember by itself?** Today a tap that changes a picture goes event → rule → variable → patch. That is clean but slow to make. **Mostly answered** (owner, 2026-12-24): the node [*States*](states.md) does it in one step, and the app still holds the state. A plain on/off stays a variable, which a button can switch without a rule. To judge in S3 whether that is enough.
2. **Under which licence are our own nodes and templates copied?** ArtLux's licence forbids commercial use, and a student who duplicates a node would inherit that. *(proposed: MIT for these files only; see [node-standard.md §6](node-standard.md))*

**Answered** (owner, 2026-12-24): students build pieces with it too; nodes and libraries follow best practice. Hence the [catalogue](nodes.md) with levels, and the [standard](node-standard.md) with lighter rules for one's own nodes.

## 14. Sources

In ArtLux: [SHADERS.md](../../docs/SHADERS.md), `plugins/shader`. Models for the gestures: vvvv gamma's [node browser](https://thegraybook.vvvv.org/reference/hde/the_nodebrowser.html),
[shortcuts](https://thegraybook.vvvv.org/reference/hde/keyboard-shortcuts.html) and [public channels](https://vvvv.org/blog/2025/introducing-public-channels). Renderer: three.js [WebGPURenderer](https://threejs.org/manual/en/webgpurenderer.html).
