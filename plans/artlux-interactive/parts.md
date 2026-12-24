# Three parts, made apart: blocks, puck UI, logic

> **Status:** 2026-12-24. **The method is the owner's:** *"first we design the blocks, then we design the UI of each puck, then we design the logic. Everything is independent and can be done on multiple projects."* The way to do it is our proposal. Nothing is built.
> One point was tried outside the app (§6). Part of [ArtLux Interactive](../artlux-interactive.md). The interface will be rethought from this page.

## 1. In short

- A piece is made of **three kinds of parts**: blocks, puck UIs, logic. Each one is **a thing of its own**, with its file, its name and its versions.
- **Each one can be made and tried alone**, before the others exist.
- **Each one can serve in several projects**, and be made by different people at the same time.
- **A project puts them together** and adds the room.

| Order | Part | It answers | It never contains |
|---|---|---|---|
| 1 | **Block** | What do we see and hear? What happens **inside** it? | which block comes before or after |
| 2 | **Puck UI** | What does the hand touch? | what the button causes |
| 3 | **Logic** | Which block leads to which? | pictures, texts, positions |
| 4 | **Project** | Which ones, in which room? | |

## 2. How they fit: plugs

A part never names another part. It has **plugs**: what it offers and what it needs.

```
   PUCK UI "Menu"                 LOGIC "Three finds"                BLOCK "Film A"
   asks    film  ───────────────▶ hears  film
   asks    question ────────────▶ hears  question     places  Film ──▶ (this block)
   shows   page  ◀─────────────── says   page                      ◀── film finished ─
   dial    time  ◀──────────────▶ keeps  time  ───────────────────▶ value  time
```

| Part | Offers | Needs |
|---|---|---|
| **Block** | events: *film finished*, *object touched* | values it can be moved by: *time* · room outputs: *a wall*, *a strip* |
| **Puck UI** | words it asks: *film*, *answer A* · its pages | values it shows or turns: *time* · which page to show |
| **Logic** | values · the page to show · the block to play | words, events · **places** to fill with blocks: *Rest*, *Explore*, *Film* |

- **Same name and same kind: they connect by themselves.** Otherwise you draw the link once, in the project. The parts do not change.
- **An empty plug is not an error.** The project shows it, and what does not work without it.
- **Names of plugs can be changed in the project**, so two parts made by people who never spoke can still fit.

### A block is a patch (owner, 2026-12-24)

*"A block is a patch, I can enter it and change the code visually."* From outside, a block is a picture. **You enter it, and you are in its nodes.** The picture stays alive while you work.

```
 the project ──enter──▶ BLOCK, its patch ──enter──▶ a group, a Timeline, a shader ──enter──▶ the code of a node
                ◀─────────────────────────────── back, always the same gesture ───────────────
```

- **Everything the block shows is a node inside it:** the things it adds to the 3D scene, its film, its lights, its sounds. So there is one place to look.
- **The plugs of the block are the edges of its patch.** Wire a node to the left edge, and the block has a new input, such as *time*. Wire one to the right edge, and it has a new event.
- **A simple block needs no wires.** Drop a film on an empty block: the app makes the node and its input. A student meets nodes only on the day they enter.
- **To put things in time, use the node [*Timeline*](timeline.md) inside the block:** data (curves, colours, marks) and content (films, pictures, texts, sounds, 3D objects), on one ruler. A block can hold several, which play together. **Pucks do not move them:** a puck gives an event, the event changes a state or starts a timeline, and the timeline then runs by itself. **Dials and sliders stay** (owner, 2026-12-24): they change a value of the 3D scene directly, such as a zoom, a colour or the time of day. Its *finished* can go to the edge of the block, and the logic decides what follows.
- **What changes:** the older pages kept films and lights in the tracks of a block, outside the patch. They become nodes. **One node is to add**, *Film*, which plays one film and sends it to an output of the block (see *Routing*). A film with texts and lights is a *Timeline* with content.
- **What does not change:** the film is still played by the engine, exact and without a jump. The node only gives the order. If the 3D scene crashes, the film goes on.
- The order of the blocks stays in the **logic of the project**. A block may have its own logic inside, but it never chooses the next block.

### A block can hold its own logic (owner, 2026-12-24)

*"A block can also hold its own logic system, e.g. nested states."* A quiz is one block: question, answers, explanation, score. It works alone, and in any project.

```
 LOGIC of the project     Home ──▶ Quiz ──▶ Film
                                    │ enter
 LOGIC of the block        Ask ──▶ Reading ──▶ Done ─────▶ "finished", at the edge
                                     │ enter
 a state inside a state     Page 1 ──▶ Page 2 ──▶ last
```

- **A state can hold its own states.** You enter it, as you enter a block. The same gesture everywhere.
- **What is not active is reset** (owner, 2026-12-24). Leaving a block or a state stops everything inside, at every level: states, timelines, small memories. Coming back starts from the first state. **To keep something, put it in a [channel](channels.md)**, for example the score: it stays until the next visit.
- **A puck lifted for a few seconds is not "not active"**: it keeps its place during the usual delay, then it is reset *(proposed)*.
- **What is inside is private.** From outside you see only what the block shows at its edge: words it hears, events it sends, *finished*, and the [channels](channels.md) it uses. So its inside can change without breaking a project.
- **The inside never chooses the next block.** It says *finished*, or *won*, and the logic of the project decides.
- **One tap can move both levels.** The inside moves, then the outside; if the outside leaves, the inside stops. The log shows both.
- Each puck has its own copy, at each level.
- **On the canvas**, a block with its own logic shows its present state on its picture, such as a small dot in a row. In the [tree](#see-the-tree-and-the-values-that-flow-owner-2026-12-24), levels are branches.
- **Advice:** two levels are easy to follow, three are the limit *(proposed; the check warns, nothing forbids)*.

**Tried on 2026-12-24** in the throwaway state engine, about 25 lines added: 10 cases of nested states, up to three levels, and the 44 earlier cases pass. Then 4,000 random projects with 800,000 events: no failure. We also put in four mistakes on purpose; one was missed at first, so a case was added, and now all are caught. **Not tried:** the drawing of nested states, and whether people understand them.

### A block is a node (owner, 2026-12-24, the latest word on the interface)

After seeing the canvas made of large pictures: *"i prefer the nodes, the visual approach is not good"*, and *"a block is a node"*. The drawing: **[ui-nodes.html](ui-nodes.html)**. It replaces the canvas of pictures.

- **Everything on the canvas is a node:** films, puck UIs, blocks, the logic, *Switch*, screens, the table. One look, the one of [node-design.md](node-design.md).
- **A block is a node that you enter.** Its inputs and outputs are the nodes *In* and *Out* inside it. The states of a block live in the node *Automata* (below).
- **Wires go from left to right** (owner, 2026-12-24): inputs on the left edge, outputs on the right edge. From top to bottom was tried the same day and refused: *"revert to left to right, top down is not good"*.
- **All the logic is inside *Automata* nodes** (owner: *"the logic should be inside automata ui node and we must be able to author each logic visually"*). No event wires between blocks, and no node *If*. The project has one, each puck can have one, each block can have one; several run at the same time.
- **The states and arrows are drawn inside the node, on the canvas.** They are edited there: move a state, drag from its edge to make an arrow, double-click an empty place to add one. The inspector gives the details. The node can also be entered.
- **A state plays a block.** Drop a block on an *Automata*: a state is made that plays it. Entering the state starts the block, leaving resets it. The *Automata* gives the pictures of the block that plays, so it is wired once to the screens *(this replaces the node "Playing block"; proposed)*.
- **An arrow is taken** on an **event** (a word, which becomes an input of the node), after a **time**, when the block or the states inside are **finished**, or on a **value** of a channel. Each can have a condition, such as *start, only if hour > 17* *(proposed)*. The first arrow that fits wins.
- **States can hold their own states.** The node is the *States* of [states.md §7](states.md) under a new name; the name is to settle.
- **The page *Logic*** *(proposed)* shows every logic side by side, project, pucks and blocks, and they are edited there too.
- **The page *Room*** *(proposed)* shows the screens and the table large. The puck and the table can be touched, to try the piece without the room.
- **A 3D scene is a node** *(proposed)*: its inputs and its events come from the scene's own description ([scene-contract.md](scene-contract.md)). A real three.js scene runs this way in a trial that is not in the repository.
- **Split view** (owner): two halves, each with its own place on the canvas. For example the project on one side and the inside of a block on the other.
- **Inspector** (owner), on the right: everything about the selected node, wire, state or arrow. A setting can follow a channel from there.
- **Channels are a context of their own** (owner: *"a context for the public channels"*), beside *Canvas*. Each channel shows its name, its value to move by hand, its last seconds, and who uses it; a click goes there. Renaming changes it everywhere. It can also fill one half of the split. See [channels.md](channels.md).
- **Channels can be docked inside the canvas** (owner: *"we should be able to dock the context channels inside the context canvas"*). The panel stays while you enter blocks. It starts at the bottom, and can go to the left or the right *(proposed)*. **Drag a channel** onto an input, a setting or an arrow: it is connected *(proposed)*. On a wired input it replaces the wire; on an arrow it becomes a condition.
- **Nodes are named as in vvvv** (owner): `LFO [Animation]`, `Damper [Animation]`, inputs like *Time Of Day*. A node that the author renamed shows its own name, then its kind. See [nodes.md](nodes.md).
- **Pictures are not in the nodes.** One small view of the room stays in a corner and can be closed; pointing at a wire shows its value or its picture.
- **What stays from below:** one canvas, content outside the blocks, routing, channels, reset. Where this page says *as pictures*, read *as nodes*.

### One canvas, and the content outside the blocks (owner, 2026-12-24)

*"I love working on a single canvas and be able to author my blocks, then author my logic. The path to the content is always outside the blocks."*

**One canvas.** The blocks, the puck UIs, the content and the logic lie on the same surface, as pictures. You enter a block on this canvas, and come back to it. Making blocks and making logic are **two moments on the same surface**, not two screens: during one, the lines of the other are faint or hidden *(proposed)*. This also answers the crossing of many cables.

**The content is outside.** We understand *path* as the place of a file. A block never holds a film, a picture, a sound or a text. It has an **input** for each one, and the canvas gives it the file:

```
 CONTENT, on the canvas          BLOCK "Big picture"
 [ film-a.mp4 ] ───────────────▶ film 1  ┐
 [ film-b.mp4 ] ───────────────▶ film 2  ├─ Timeline: film 1 ╳ film 2
 [ texts, FR EN ] ─────────────▶ title   ┘
```

- **The same block serves again with other films.** Two copies on one canvas, two films, one patch.
- **A block travels light:** a few files of text, not gigabytes. It takes small neutral examples, so that it shows something when it is tried alone.
- **A clip in a *Timeline* names an input** (*film 1*), not a file. Its place and its length on the ruler belong to the block. If the film is shorter or longer: it holds its last picture, or it is cut *(proposed)*; the block can also ask for its real length.
- **Dropping a film on a block** still works in one gesture: the app puts the film on the canvas and draws the line.
- **A missing file is seen on the canvas**, on its own picture, never deep inside a patch.
- **Files are named from the project's folder** (`assets/films/…`), so the project opens on any PC. A 3D object, a picture used as a material, follow the same rule.

### Routing the content to the screens (asked by the owner, 2026-12-24)

*"Now routing the content to screens?"* Proposed: **the screen is outside the block, like the file.** A block has outputs; it does not know what is behind them. The canvas draws the line.

```
 CONTENT              BLOCK                        ROOM
 [ film A ] ──▶ film 1 ┌──────────────┐ big picture ──▶ [ Back wall ]
 [ film B ] ──▶ film 2 │ Big picture  │ small one   ──▶ [ Side screen ]
                       └──────────────┘ light       ──▶ [ Strip left ]
                                        3D scene    ──▶ [ Table ]
 [ puck UI ] ───────────────────────────────────────▶ [ Table ]
```

- **A third moment on the same canvas: Blocks · Logic · Room.** In *Room*, the screens, objects, strips and lamps appear as pictures, placed as in the real room. Drag an output of a block onto a screen. The other lines fade.
- **You route once, not in every block.** An output named *wall* goes to the *wall* of the project in all blocks. One block may do otherwise: its own line is then drawn, and marked.
- **At rest, no lines:** a screen shows the picture of what plays on it, and that is enough. Hover a screen to see where its picture comes from, back to the file.

| You want | You do |
|---|---|
| the same picture on two screens | two lines from one output |
| one picture across two screens or projectors | drop it on both together, or on their group: *Across* |
| a part of a picture | a frame on the picture of the screen, that you move |
| **puck 1's film on the left, puck 2's on the right** | a block that runs for each puck has one output per puck: two lines |
| a different screen, or a different picture, depending on the visitor | a **Switch** on the line (below) |
| a picture that stays through several blocks | a line from the content to the screen, through a small block that always runs |

- **Fill, fit or stretch** belongs to the line. **Corners, curves and masks** belong to the [room](room.md): they do not change with the content.
- **From one block to the next**, both send to the same screen: the app fades between them, for the time written on the arrow of the logic.
- **Two at once on one screen:** the order of [room.md §4.3](room.md) decides (a hand, the block, what always runs, rest), and the screen says who wins. For lamps and strips, light can be added.
- **Nothing sent:** the screen shows its *rest*, black by default. An output with no line is not an error; it has a mark.
- **Another room:** only the lines of *Room* are made again. Blocks and logic do not change. Same names connect by themselves.
- **The table is routed like any other screen** (owner, 2026-12-24: *"the table should be routed"*). It is a screen in *Room*, with its own lines. Proposed, to make it work:
  - **Two kinds of lines arrive on it:** the *3D scene* of the blocks (their things in the common background), and the *puck UIs*, always drawn above.
  - **A new project has these lines already**, because the names are the same. You can move or remove them.
  - **The same scene can go to a second screen too:** a line from *3D scene* to that screen. It then needs the work of A6; before A6 the line can be drawn, and is marked *not yet*.
  - **Touch does not follow the lines.** Fingers and pucks are read on the table only; a copy on another screen is a picture. If the table receives no scene, pucks still work, and the check warns.
  - **A film still does not go straight to the table.** It is part of the three.js scene, as decided before. The table refuses that line and says why.

#### The node *Switch* on a line (asked by the owner, 2026-12-24)

*"We will need a switch node for the output routing."* It is the same *Switch* as [inside a patch](nodes.md), placed on a line of *Room*. The rest is proposed.

```
 Block A · big picture ──▶ ┌────────┐
 Block B · big picture ──▶ │ Switch │ ──▶ [ Back wall ]      several pictures, one screen
 Film · waiting        ──▶ └────────┘
                            ▲ which: channel  room/wall

                           ┌────────┐ left  ──▶ [ Left screen ]
 Block A · big picture ──▶ │ Switch │ right ──▶ [ Right screen ]   one picture, one of several screens
                           └────────┘
```

- **What chooses** is one input, *which*: a [channel](channels.md), the state of a machine, or an event (*next*, or the name of a line). A puck chooses through its events and states, never directly.
- **Each line has a name**, not only a number: *left*, *waiting*.
- **How it changes:** cut, or fade in N seconds.
- **It moves the picture, not the block.** A block that is not shown but still active goes on. To stop and reset it, the logic leaves it.
- **A screen that is not chosen** shows what comes next in the order of [room.md §4.3](room.md), then its *rest*.
- **No choice yet, or an unknown name:** the first line, and a mark on the node. When the choice comes from events, it returns to the first line at each new visit.
- **By hand:** click a line of the node to try it. This is a test, and stops with it.
- **The table's rules stay:** a film cannot reach the table through a Switch either.
- **Several in and several out at once** (a grid) is not in version 1: use one Switch per screen.
- **To measure:** a fade between two films plays both at once. The number of films ready at the same time has a limit, found in trial A1.

### See the tree, and the values that flow (owner, 2026-12-24)

*"I need a way to visually inspect the tree and hover to see the flow in real time of the values."* The way to do it is proposed.

**The tree.** One key opens it over the canvas; the same key closes it. It shows the whole piece as small live pictures, from the content to the room:

```
 content ──▶ block ──▶ its nodes ──▶ what they make ──▶ table, wall, strip
```

- Open a branch to go deeper: project, block, group, node. Click a picture, and the canvas goes there.
- What plays now is lit. What sleeps is dim. What has a problem has a mark, also on the closed branch that contains it.

**Hover, on the canvas or in the tree.** Point at anything, without clicking:

| You point at | You see at once |
|---|---|
| **a line** | what travels in it: the number and its last 5 seconds as a curve, the colour, the small picture, or the last events as passing dots |
| **a node or a block** | everything that feeds it and everything it feeds, lit from end to end; the rest fades. The value is written at each step. |
| **a lamp, a screen, an object on the table** | the way back: which node, which block, which button or file it comes from |
| **an arrow of the logic** | its condition with the values of now, and the last time it was taken or refused |

- **The flow moves at its real rhythm:** a dot for each event, a steady light for a value that changes, nothing for a value that is still. You see where it stops.
- **It crosses the edges of a block:** a film on the canvas can be followed to its clip, then to the wall.
- **Hold a key to freeze** what you see, and read it. *Pin* keeps one curve on the canvas while you do something else.
- **It never changes the piece.** Pointing is looking.
- **Only what you point at is measured**, so it costs almost nothing when you do not use it. Numbers are written 10 times a second, because faster cannot be read; curves show every image. *(to measure in S3)*
- On the table there is no mouse: *At the table* offers the same view for the last thing touched.

## 3. Trying a part alone

| Part | On the table | What replaces the rest |
|---|---|---|
| **Block** | the 3D scene, the film, the light | one slider for each value, one button for each event. Two plain pucks. |
| **Puck UI** | the panel around a real puck, on grey | you choose the page; words appear in a list when a button is tapped |
| **Logic** | nothing needed: boxes that light up | one button for each word and event; *20 s later*. Pages and blocks are only names. |

This is what makes the parts independent. If a part needs the others to be tried, it is not one.

## 4. One part in several projects

- **A part lives in a library:** yours, or a shared folder of the team or the class.
- **A project takes a copy**, with its version. So a finished piece never changes behind your back, and it opens anywhere.
- **When the part has a new version**, each project says so: *see what changes · update · keep mine*. Never automatic.
- **Changed inside a project?** You can keep it there, send it back as a new version, or save it as a new part.
- **What travels with a part:** its files, nodes, texts in all languages, and licences. A block takes only small examples: its real content stays in the project (§2).
- *Where is it used?* lists the projects known on this PC.

**Texts:** the words of a panel belong to the puck UI, but the same panel often has other words in another project. So a project can replace texts without changing the part.

## 5. Working together

Three people can work at the same time without touching the same file:

| | Needs from the others |
|---|---|
| one makes the blocks | nothing |
| one makes the puck UI | nothing |
| one makes the logic | the names of the words and of the places; they can be invented first |

- **First: sharing by a folder** (a shared disk, a cloud folder, git). One file per part keeps conflicts rare. If two people change the same part, both versions are kept, and you choose.
- **A part can be reserved:** "Lea is working on it". *(proposed; needs the shared folder to be reachable)*
- **Later: several people live in the same part**, as in Figma. This is much more work, and the three parts already avoid most of the need.

## 6. What this changes in the plan

| Today | Becomes |
|---|---|
| exits are drawn on the blocks | **they belong to the logic.** A block only says *finished* or *touched*. |
| a page says when it is shown | **the logic says which page is shown.** The rule stays: the first true line wins. |
| a button's action is a rule, which may also change a variable | **the button only asks a word.** The logic decides what follows. |
| one project file holds story, panels and rules | one file per part; the project holds the choice and the links |
| five places in the interface | to redraw: **Blocks, Puck UI, Logic**, then the project |

[states.md](states.md), [puck-ui.md](puck-ui.md), [timeline.md](timeline.md) and [states-build.md](states-build.md) still describe the older division. They change once the owner has seen the new interface.

**Tried on 2026-12-24**, with the [throwaway state engine](states-build.md): one small piece (4 blocks, 6 pages, 5 buttons, 1 *States* per puck) was cut into the three parts and put together again. Then a second puck UI, with other names for everything, was plugged into the same logic.

- **300 random visits, 30,000 events: no difference**, for both.
- **The first try failed**, in one step out of ten: a tap that also changes a variable did nothing, silently. A rule could not listen to a word. It must: *when "answer A" is asked, set "answered"*. With this added, the 44 earlier cases still pass.
- **Not tried:** a real block or panel, values turned by a dial, two people, the update of a part, and whether plugs are easy to understand.

## 7. The hard points

1. **The 3D scene.** The table always shows one live three.js scene, which never restarts. Independent blocks would each bring their own. **Decided:** a **background**, which is a part too (a map, a ground, a water surface), chosen once in the project. A block adds its own things to it, or changes its view. When a block goes to another project, it says which background it was made for, and also runs on a grey one.
2. **How much logic is reusable?** A quiz, *three finds then a film*, a vote: yes. The whole path of one piece: rarely. So a logic can be **made of smaller ones**, side by side, as several *States* already are.
3. **Too many links.** If each project asks for thirty connections, independence costs more than it saves. Measure: a ready-made logic with a ready-made puck UI must need **five at most**.
4. **A part that is too general** is nobody's. Each one opens with a working example.

## 8. Decided (owner, 2026-12-24)

| Question | Answer |
|---|---|
| Who decides the order of the blocks? | **The logic.** While making blocks, you can lay them in a rough order, as a sketch. |
| 3D scene | **One common background**, chosen by the project. It never restarts. Each block adds its own things to it, or changes the view. |
| An improved part, in several projects | **The update is offered**, never forced. A finished piece does not change by itself. |
| Who shares first? | **The team**: a few people on the same piece, each on other parts. Students, other venues and artists come later. |

**What the last answer changes:** the first version of sharing serves people who know each other. So *who works on what*, *what changed since yesterday* and *what is still missing to join the parts* come before a public library, accounts or rights.

**Still open:** a shared folder with one file per part, as the first way to work together *(proposed)*.
