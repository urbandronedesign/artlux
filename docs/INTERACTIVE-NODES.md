# ArtLux Interactive: all nodes

This page has every node of **ArtLux Interactive**: what it does, what goes in, and what comes out. ArtLux Interactive is
the app for touch tables, pucks and the screens around them. It is not the node editor for shaders of ArtLux Show; that
one has [its own page](SHADER-NODES.md).

**In the app, click a node and press F1.** A small patch opens. It runs, and you can change everything in it. Your own
project stays as it is. The button **Read** shows the text of this page beside the patch.

You want a 3D scene that lives, with streams, people who walk, day and night? See
[the tools for it, one by one](INTERACTIVE-LIVING-SCENES.md), and a village that uses them all.

No node does what you want? Make one: [Make your own node](INTERACTIVE-YOUR-NODES.md).

## How to read this page

- The nodes are sorted in **categories**, as in the node browser. Double-click an empty place of the canvas to open it.
- An **input** is on the left side of a node. A wire brings its value. Without a wire you write the value yourself.
- A **setting** has no plug: no wire can go there. You choose it in *Details*.
- An **output** is on the right side. One output can go to many inputs.
- **Starts at** is the value of a new node.
- **(More)** means: you do not see it on the node at first. It is in *Details*, under *More*. On the node it appears when
  you pull a wire that fits.
- A word in brackets, as in *Transform (SRT) [3D]*, is there when two nodes have the same name.
- **Also found by** are other words that you can write in the search of the node browser.

## What goes into what

Each input and each output has a kind. The kind says what travels on the wire.

<!-- generated:interactive-kinds — DO NOT EDIT BY HAND. Regenerate with: npm run docs:gen -->

| Kind | What it is |
| --- | --- |
| number | A number, as 0.5 |
| switch | On or off |
| text | Words |
| choice | One word of a short list |
| colour | Red, green and blue |
| point | A place: X and Y together |
| list | Many values, one after the other |
| content | The name of a file of the project: a film, an image, a 3D scene |
| picture | What a screen can show: a film, an image, a drawing |
| transform | Where a thing is, how it is turned, and how large it is |
| event | A moment: something happens now. Some also say where or what |
| entity | A thing or a light in a 3D scene |
| points | Places on a surface, each with its direction |
| material | What the surface of a 3D thing looks like |
| camera | From where one looks at a 3D scene |
| effects | What is done to the finished 3D picture |
| layer | A shape or words on a 2D sheet |
| paint | How a 2D shape is filled, or its line drawn |
| land | A land without an edge, with its rain, snow and trees |
| sdf | Shapes made of formulas, which melt, cut and bend |

**A wire goes from an output to an input of the same kind.** These wires go too:

| From | To | What happens |
| --- | --- | --- |
| number | switch | 0.4 becomes off; 0.7 becomes on |
| number | colour | 0.4 becomes #666666; 0.7 becomes #b3b3b3 |
| switch | number | off becomes 0; on becomes 1 |
| every kind but event | list | it becomes a list with one value in it |

Where the table of an input names a second kind, that kind goes there too. All other wires are refused. Often one node between the two helps, and the app says which one:

| From | To | The way |
| --- | --- | --- |
| colour | material | A ColourMaterial between them makes a material of it |
| colour | paint | A Fill between them paints with a colour |
| list | number, switch, text, colour, point, transform | It takes one value: GetSlice picks one of a list |
| list | entity, layer | A Group between them makes one thing of them |
| content | picture | A film needs a Timeline between them: it plays it |
| picture | entity | A Quad between them puts a picture into a 3D scene |
| picture | layer | DrawPicture between them puts a picture on a 2D sheet |
| entity, layer | picture | A Renderer between them makes a picture of it |
| entity | points | A Scatter between them lays points on the thing |
| entity | sdf | Take a shape of the shelf SDF instead: a mesh has no distance in it |
| points | entity | CopyToPoints between them puts a thing on each point |
| sdf | entity | An SDFThing between them puts the shape into a 3D scene |

A list may make 10,000 copies at most. What comes after is not drawn, and the node says so.

<!-- /generated:interactive-kinds -->

## How a wire looks

| The line | What is on it |
|---|---|
| thin | a value: a number, a colour, a text |
| **thin dashes** | **an event**: nothing travels all the time, only a moment now and then |
| thick | a picture |
| double | a list |
| dots | a material, a paint, or points on a surface |
| long dashes | a camera or effects |
| red, short dashes | the output where it begins is not there any more |

Point at a wire to see its value now. When an event happens, its wire lights up for a moment.

## What a list does

A **list** is many values on one wire. It makes many things without many nodes.

- **A node that draws makes copies.** Seven numbers on *Translate X* of a Transform, and the Box after it stands there
  seven times.
- **A node that computes gives a list back.** Seven numbers into *Sine*, seven numbers out.
- **Lists of different length:** the longest one says how many there are. A shorter one begins again from its first
  value. So 2 colours on 7 boxes go: first, second, first, second…
- **Where the table says only "number"**, the input takes one value. *GetSlice* picks one of a list.
- *LinearSpread*, *RandomSpread*, *GridSpread* and *CircularSpread* make lists. *Cons* makes one list of several wires.

## Let a block sleep: Awake

A scene that nobody sees still works: its fish swim, its lists are made. That costs time in every image. Put the scene in
a block, and give the block an input with the name **Awake**, of the kind *switch*, with the value *on*. While something
switches it off, **nothing in the block is worked out**.

- Its outputs stay what they were, and time stands still inside. Switched on again, it goes on from there.
- Its pictures stay prepared, so it comes back at once.
- **It does nothing inside a *ForEach* or *Repeat*.** Put the whole frame into the block that sleeps: then all its copies
  stop.
- An event that arrives is still heard.
- Sound and films are only told nothing new: stop them yourself, before you switch the block off.
- Switch it on a moment **before** one sees it, and off when it has gone completely. The number that fades it in is right
  for that: a *Threshold* with the limit 0.001 gives the switch.

## Run nodes many times: ForEach and Repeat

A list on a pin makes copies that all do the same. When each copy must **remember something of its own**, such as a
Damper, a Counter or a Touchable, put the nodes in a frame. The frame runs its inside many times.

- **ForEach** runs once for each item of a list. Twenty goals make twenty fish, and each one swims by itself.
- **Repeat** runs a number of rounds, one after the other in the same image. Each round can go on with what the round
  before gave: a sum, a chain, a branch.

**Make one:** choose the nodes and press `Ctrl+Shift+G`. Or look for *ForEach* or *Repeat* in the node browser; the words
*for loop* and *spread* find them too. The frame stands open on the canvas. Drag nodes in and out of it, and pull its
corner to make it larger. **Take the frame away** in the inspector puts the nodes back.

**The edges.** Wires pass through the left and the right edge. The small mark beside a pin says how. Click it to change it.

| Mark | What it means |
|---|---|
| cut line | The list is cut up: each run gets **one item** |
| one line | **The same for all** runs. A whole list can go in like this too |
| ring (Repeat) | It goes **from round to round**. The first round gets what comes in from outside, and what the last one gives goes out |

- What goes out of the frame is a **list**, one item for each run.
- An **event** goes out once, however many runs gave it. The list beside it, such as *Tapped Index*, says which runs.
- Inside you also have *Index* (the number of the run, **from 0**), *Count* (how many runs), and *Start* (this run begins).
- The longest list says how many runs there are. A shorter one begins again. An empty list gives no run at all.

**Look at one run.** The head of the frame says *1 of 20*. The arrows show the next run, and you can type a number. This
only changes what you look at, never what is on the screens.

**When the order changes:** wire a name or a number for each item into *Key*. Each run then stays with its item and keeps
its memory.

**How many:** 1,000 runs in one frame, and 2,000 in all frames together. Of nodes that make a picture of their own
(Renderer, Shader, an effect) 32 run in all frames together: let the runs give things, and put one Renderer outside.
Image files, films, sound, buttons, Automata and outputs stay outside of a frame. The canvas says so when you try.

A project with a frame in it does not open in an older ArtLux Interactive. It says why.

## Things on a surface

Trees on a hill, lamps on a model, needles on a ball: two nodes of the shelf 3D do it. Who knows Houdini knows them.

1. Wire the hill into *Entities* of **Scatter**. It can be a shape, a *Text*, a *ModelFile* or a *Group*. Scatter lays
   points on it.
2. Wire *Points* of Scatter into *Points* of **CopyToPoints**, and the tree into its *Entities*. A tree stands on each
   point.
3. Wire CopyToPoints into *Scene* of the Renderer. **Wire the hill there too**, or you see the trees and no hill.

- **They stand off the surface.** On a hill trees grow up: switch *Upright* on. *Slope* of Scatter keeps them away from
  the steep sides.
- **Not into each other:** *Distance* of Scatter. When no more fit, there are fewer than *Count*. *Found* says how many.
- **Only in some places:** wire a picture into *Density*. Points come where it is bright.
- **All different:** *Random Size* and *Random Turn* of CopyToPoints. Wire several things to *Entities*, and each point
  gets one of them.
- **The same again tomorrow.** The same *Seed* gives the same points. When *Count* grows, new ones come and the old ones
  stay. When the hill moves or a model dances, the points go with it.
- **Let them move:** put **MovePoints** between Scatter and CopyToPoints, and wire a *Stopwatch* to its *Time*. *Wind*
  leans grass from its foot, *Wave* goes through all of them, *Noise* makes a swarm, *Swirl* turns each around its place.
  Without a wire on *Time* they stand still. Two after each other add up, four at most.
- **Fingers and pucks push them away:** choose *Lean Away* in *Move* for grass, it leans from its foot. Choose *Push
  Away* for a swarm, each copy goes to the side. Wire the places into *Places*. *Reach* is how far one pushes, *Return*
  is how long they take to come back. *Strength* below 0 pulls them to the finger. These two need no *Time*.
  - **On the table** all is in mm. Wire *Points* of *Touches* into *Places*. A puck gets a MovePoints of its own: wire
    its *At* into *Places* and its *Here* into *Strength*. Without *Here* a lifted puck goes on pushing at its last place.
    *Angle* of the puck into *Reach* makes the ring grow when one turns it.
  - **In the picture of a Renderer** put a **TouchPlaces** after the ground: wire only the ground into its *Entities*,
    its *Entity* into *Scene*, and its *Places* into MovePoints. It finds the place on the ground that one sees under
    the finger, for every camera, and looks through the grass.
  - 16 places for each MovePoints, 32 for all that stand after each other. The node says so when there are more.
- **Very many:** a Scatter gives up to 100,000 points. From 1,000 copies on the graphics card places them, and that costs
  the PC almost nothing. Lists stay at 10,000. The node says so when the processor has to place more than that.
- **Copies you can see through** are drawn from back to front as they were laid. When they move far, one can look wrong in
  front of another.
- **Touch one of them:** put a *Touchable* after CopyToPoints. *Which* is the number of the point.
- **Without Scatter:** *GridSpread*, *CircularSpread* or a list of Transforms also go into *Points*.
- **Without CopyToPoints:** *Points* also go into *Transform* of a Box or any other 3D thing. Then its middle is on the
  point, and it does not stand on its foot.

A model gives its points when it is loaded. Until then there are none, and *Found* is 0. A model that is not made well
can have walls inside: points lie there too, and you do not see them.

## Dust, snow and streams

**ParticleSystem** makes many small things that are born, drift and go: dust in the light, snow, sparks, plankton. Wire
its *Entity* to the *Scene* of a Renderer, and you see soft dots.

- **How many:** *Count* live at once, and each one for *Life* seconds. Its space is a box: *X*, *Y*, *Z* are its middle,
  *Size X*, *Size Y* and *Size Z* its size (under *More*).
- **How they move:** *Drift* carries all of them, *Turbulence* lets them dance. *Obstacles* are balls that they go around,
  and *Floor* is where they come to rest.
- **From one thing to another:** wire the place of one thing to *From*, that of the other to *To*. The stream stays on both
  while they move. *Density* from 0 to 1 lets it come and go.
- **A finger or a puck:** wire its place to *Flee From* and they make way, or to *Come To* and they come.
- **A sudden splash:** an event on *Burst*.
- **Your own models:** wire *Points* to a **CopyToPoints** instead of *Entity*, and switch *On Foot* off there.

Dots are not lit by lamps, throw no shadow, and are not seen behind glass. Models can do all three. When the picture has a
clear background and lies over another one, take *Blend* Cover: Light would look darker there.

## A ring or a word on a thing that moves

**WorldToScreen** tells where a place of a 3D scene is in the picture. Wire the same *Camera* as at the Renderer, and what
you want to follow to *Points*: a *Transform*, or the *Points* of a Flock, a Scatter or a ParticleSystem. *At* goes into a
Ring or a Text of a Renderer (2D) that lies over the picture.

- *Seen* is off when the place is outside the picture or behind the camera. It does not know whether something stands in
  front of it.
- *Scale* makes the ring smaller when the thing is far away.
- *Ratio* is the width of the picture divided by its height. 16:9 is the start value.

## Clear things and the blur

With *Blur* in **Effects**, what is far from the focus is soft. A clear thing, such as a glassy animal, is then as soft as
what lies behind it. Switch on *Blur Clear* (under *More*), and it counts as a thing of its own. What you see through it is
then as sharp as the thing itself. Leave it off when a large clear thing stands before all others.

A thing with a **GlassMaterial** does not need it: glass always counts as a thing of its own.

## An eye above the picture

A camera that looks down at a thing bends it: upright lines lean, and a flat front is no longer flat. *Shift X* and
*Shift Y* of the **Camera** (under *More*) move the picture without turning the camera, as the shift lens of a
photographer does. Search for *lens shift* and you find it, with a patch that shows it.

- **The unit is the picture itself.** *Shift X* 0.5 shows what is half a width farther right, *Shift Y* 0.5 what is half
  a height higher. Below 0 is left and down. 0 changes nothing, and 2 is the most.
- **A high eye that looks straight ahead:** give *Y* and *Target Y* the same number. The scene is now too low in the
  picture. Bring it back with *Shift Y* = minus the height of the eye, divided by the height of the picture at that place.
  The height of the picture is 2 × distance × tan(*Angle* ÷ 2): with *Angle* 45 it is 0.83 × the distance.
- **A window into the depth:** let *X* and *Target X* go slowly from left to right, and let *Shift X* go the other way.
  What stands at the target stays still, and all that is behind it moves. *Shift X* is minus *X*, divided by the width of
  the picture there. The width is the height × 16 ÷ 9 on a screen of 16:9.
- **Fingers know it.** *Touchable* and *TouchPlaces* find what one sees, shifted or not.
- **An OrbitCamera has no shift.** When you turn a 3D picture with the mouse, you look with a camera of your own, without
  the shift. It begins at the same middle.

<!-- generated:interactive-nodes — DO NOT EDIT BY HAND. Regenerate with: npm run docs:gen -->

**The categories:** [Patch](#patch) · [Logic](#logic) · [Time](#time) · [Numbers](#numbers) · [Input](#input) · [Tracking](#tracking) · [Interface](#interface) · [Pictures](#pictures) · [Sound](#sound) · [2D](#2d) · [3D](#3d) · [SDF](#sdf) · [Outputs](#outputs)

## Patch

Your own parts, and words on the canvas.

- **Blocks:** New block
- **Puck UIs:** New puck UI
- **Channels:** New channel, Channel
- **On the canvas:** Note, IOBox

### New block

An empty block. Double-click it, and put nodes in its patch.

**Try this (F1):** Double-click Slow to enter the block. Click ValueToColour and choose another Colour 1: both strips change.

| More help patches | Try this |
| --- | --- |
| **Without code: a patch is a node too** | Double-click Gold to enter it. Click the Star there and set Inside to 0.9: both change. |
| **Many wires as one: a cable** | Point at the thick wire: you see its names and values. Then click Place on the left node: it opens. |

### New puck UI

What is drawn around a puck.

**Try this (F1):** Press Start beside the puck. The strip gets warm and cold again. Then double-click PuckUI to enter it.

### New channel

A value with a name, that anything can read. It opens in the list of channels.

**Try this (F1):** Pull the knob around the puck. Both strips follow, and no wire goes from the puck to them.

### Channel

A channel on the canvas. It gives its value, and it can also write a computed value into it: then everything that follows the channel hears of it, the Automata too.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Value** | number | nothing | What is written into the channel. Without a wire here, the node only reads. |
| **Write** (More) | event |  | Writes the value now. With a wire here it is only written at that moment. Without: whenever it changes. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Channel** | text | empty | Which channel. New ones are made on the page Channels. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | number | What the channel holds. |
| **Changed** | event | Fires when the channel gets another value, whoever wrote it. |

**Try this (F1):** Both strips follow the channel. Remove the wire on Value: the channel keeps its last value, and both strips stay.

Also found by: write channel, set channel, store value, shared value, send, receive, publicchannel, global, variable, memory, remember, s and r, setvariable.

### Note

Words on the canvas, for you and for whoever reads the patch. The visitor never sees them. An empty line begins a new paragraph.

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Text** | text | empty |  | The words on the canvas. |
| **Width** | number | 260 | 120 to 900 | How wide the note is. |

**Try this (F1):** Double-click this text and write something. The light goes on as before.

Also found by: comment, text, words, explain, write, documentation.

### IOBox

A value on the canvas. Write it or pull it, and it goes on by its wire. With a wire on Input it shows what arrives: so you see what a node gives.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | number | 0 | What to look at. Nothing wired: the value that you write counts. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Kind** | choice | Number | Number, Text, Switch, Colour, Point, List | What kind of value it is. |
| **Value** | number | 0 |  | The number. Pull it with the mouse, or write it. |
| **Min** | number | 0 |  | The lowest number that the hand can choose. Min and Max the same: no limit. |
| **Max** | number | 0 |  | The highest number that the hand can choose. A wire may bring more. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | number | The same value. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Pull the number in Speed to the right: the light gets faster. Read the number in Look: it is the light of now.

Also found by: value, number box, slider, print, console, debug, watch, inspect, show value, text box, constant, parameter, input box, log.

## Logic

What happens, and when.

- **States:** Automata
- **Decide:** Switch, Route, Threshold, =, AND, OR, NOT, Changed
- **Keep and count:** S+H, Counter, MonoFlop, FrameDelay
- **Several projects:** Show

### Automata

All the logic: states and arrows. One state is active.

**Try this (F1):** Tap the table with one finger. The strip gets warm. After 3 seconds it is cold again.

| More help patches | Try this |
| --- | --- |
| **Score: five taps, and it is won** | Tap the table with one finger, five times. It counts, and then it is warm for 4 seconds. |
| **A story by chance: sun or moon** | Tap the table with one finger, a few times. It gets the colour of the sun or of the moon, and nobody knows which one comes. |

### Switch

Chooses one of several inputs and gives it on: which film, which picture, which colour, which camera. Which says the number of it, and 0 is the first. Kind says what they are.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Which** | number | 0 | The number of the input: 0 is the first. After the last one it begins again. |
| **Input 1** | picture | nothing | It is given on when Which is 0. |
| **Input 2** | picture | nothing | It is given on when Which is 1. |
| **Input 3** | picture | nothing | It is given on when Which is 2. |
| **Input 4** | picture | nothing | It is given on when Which is 3. |
| **Input 5** (More) | picture | nothing | It is given on when Which is 4. |
| **Input 6** (More) | picture | nothing | It is given on when Which is 5. |
| **Input 7** (More) | picture | nothing | It is given on when Which is 6. |
| **Input 8** (More) | picture | nothing | It is given on when Which is 7. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Kind** | choice | Picture | Picture, Film, Number, Text, Switch, Colour, Point, List, Transform, Layer, Entity, Camera | What it chooses from. Film is the file, for a Timeline. Camera: from where a Renderer looks. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | picture | What arrives on the chosen input. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Every 4 seconds another film comes, never the same twice in a row. Remove the wire on Which: now it is always the first one.

Also found by: select, choose, multiplexer, one of several, pick picture, alternative, choice, input selector, change camera, other view.

### Route

Sends one picture to one of two places. The other one gets nothing. To choose one of several inputs, take Switch.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **In** | picture | nothing |  | The picture to send on. |
| **Which** | number | 0 | 0 to 1 | Below 0.5 it goes to Left, from 0.5 on to Right. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Left** | picture | The picture, or nothing. |
| **Right** | picture | The picture, or nothing. |

**Try this (F1):** The picture changes its screen every two seconds. Remove the wire on Which, and write 1 there: it stays on Right.

Also found by: router, switch, send to one of two, which screen, choose a screen, screen, left or right, demultiplexer.

### Threshold [Logic]

Tells when a value goes above a limit. A value that trembles near the limit does not flicker. Nothing fires at the start.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Value** | number | 0 |  | The number to watch. |
| **Limit** | number | 0.5 |  | Above this number, Above is on. |
| **Margin** (More) | number | 0 | 0 or more | How far below Limit the value must fall before Above goes off. It stops flicker. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Above** | switch | On while the value is above the limit. |
| **Goes Above** | event | Fires when the value rises above the limit. |
| **Goes Below** | event | Fires when the value falls back. |

**Try this (F1):** Look at both strips. Then set Limit to 0.8: the strip Above is on for a shorter time.

| More help patches | Try this |
| --- | --- |
| **People: three at once** | Put three people into the middle of the floor: the lamps light up. Then set Limit to 1.5. |

Also found by: limit, greater, above, below, compare, crossing, >, \<, greater than, less than, larger, smaller, higher than, compare number.

### =

Are two values the same? It compares two numbers or two texts. For "not the same", put a NOT behind it. For greater or less, take Threshold.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **A** | number or text, or a list | 0 |  | The first value. |
| **B** | number or text, or a list | 0 |  | The second value. In a text, large and small letters count. |
| **Margin** (More) | number | 0 | 0 or more | How far apart two numbers may be and still count as the same. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Kind** | choice | Number | Number, Text | What you write into A and B. A wire may bring both. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Result** | switch, or a list | On while they are the same. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Turn the puck to the right, by a quarter of a turn. There the strip gets warm.

Also found by: =, equals, equal, same, is, ==, same as, identical, isequal, compare text.

### AND

On when everything that arrives is on. Wire as many as you like into Input: both pucks are there, and it is evening.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | switch, or a list; several wires | off | Several wires, or a list. A number counts as on from 0.5. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | switch | On when all are on. With nothing wired it is off. |

**Try this (F1):** Tap the table with one finger, three times. The strip gets warm, because the puck is there too.

Also found by: both, all of them, every, together, gate, &&, logic, boolean, zone, zones, all zones, any zone, zone logic, combination.

### OR

On when at least one thing that arrives is on. Wire as many as you like into Input.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | switch, or a list; several wires | off | Several wires, or a list. A number counts as on from 0.5. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | switch | On when one or more are on. With nothing wired it is off. |

**Try this (F1):** Compare the three strips. Then set Speed of Slow wave to 1: Any is dark for a shorter time.

Also found by: any, one of them, at least one, either, \|\|, logic, boolean, zone, zones, all zones, any zone, zone logic, combination.

### NOT

Turns on into off, and off into on.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | switch, or a list | off | On or off. A number counts as on from 0.5. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | switch, or a list | The opposite. |

**Try this (F1):** Watch the two strips: always one of them is on. Then set Limit to 0.8: Day gets shorter, Night gets longer.

Also found by: invert switch, opposite, other way round, negate switch, flip, !, logic, boolean, unless.

### Changed

Fires when a value is another one than before: another text, another colour, another item of a menu. The first value is no change.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Input** | list, number, text, switch, colour or point | nothing |  | The value to watch, of any kind. A whole list counts as one value. |
| **Margin** (More) | number | 0 | 0 or more | How much a number must change before it counts. It looks back to the last time that it fired. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Changed** | event | Fires when the value has changed. |

**Try this (F1):** Each time the strip Steps changes, the strip Flash gets warm for a moment. Set Step to 0.5: it flashes less often.

Also found by: change, detect change, onchange, difference, when it changes, new value, togedge, edge.

### S+H

Keeps the value of one moment. When Sample fires, it takes what arrives on Input, and holds it until the next time.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | number | 0 | The value to keep. |
| **Sample** | event |  | Takes the value of now. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Kind** | choice | Number | Number, Text, Switch, Colour, Point, List | What kind of value it is. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | number | The value that was kept. Before the first event it is the value of the beginning. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Tap the table with one finger. The strip Kept takes the light that Moving has now, and holds it.

Also found by: sample and hold, sample, hold, keep, keep value, freeze, remember value, store, latch.

### Counter

Counts events: each tap adds one. With Max 1 and Mode Wrap it goes on and off in turn. It forgets when its block ends. A score that must stay belongs in a channel.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Up** | event |  |  | Counts one step up. |
| **Down** | event |  |  | Counts one step down. |
| **Reset** | event |  |  | Goes back to Min. |
| **Min** | number | 0 |  | The lowest number, and the one where it begins. |
| **Max** | number | 10 |  | The highest number. |
| **Step** (More) | number | 1 | 0 or more | How much is added each time. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Mode** | choice | Clamp | Clamp, Wrap, Mirror, Endless | After Max: Clamp stays there, Wrap begins again at Min, Mirror goes back, Endless goes on. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | number | The number now. |
| **At Max** | switch | On while the number is the highest one. |
| **Changed** | event | Fires when the number has changed. |

**Try this (F1):** Tap the table with one finger, a few times. Each tap makes the strip warmer. Then set Mode to Wrap and go on.

Also found by: count, count up, count down, plus one, score, points, number of, how often, next, togglelogic, flipflop, trigger, incrementor, clicks, count clicks.

### MonoFlop

On for some seconds after an event, then off again. Its Ended is also the event that comes later: a delay.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Start** | event |  |  | Switches it on. |
| **Seconds** | number | 1 s | 0 s or more | How long it stays on. |
| **Reset** (More) | event |  |  | Switches it off at once. Ended does not fire then. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Again** (More) | choice | Begin again | Begin again, Ignore | What a Start does while it is on. Begin again: the whole time from now. Ignore: nothing. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **On** | switch | On until the time is over. |
| **Time Left** | number, in seconds | How long it still stays on. |
| **Ended** | event | Fires when the time is over. |

**Try this (F1):** Tap the table with one finger. The strip is on for 2 seconds. Then set Seconds to 0.5.

| More help patches | Try this |
| --- | --- |
| **Nobody for so long: the light goes out** | Take everybody off the floor. The light stays for a while, then goes out. Set Seconds to 6. |

Also found by: delay, wait, pulse, hold for a time, on for a time, timer, later, after seconds, triggerdelay, flash, off after, countdown.

### FrameDelay

Gives the value of the image before. A wire that goes back in a circle needs this node.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | number | 0 | The value to keep for one image. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Kind** (More) | choice | Number | Number, Text, Switch, Colour, Point, List | What kind of value it is. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | number | The value from the image before. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** The number grows and grows. Change B of the + to 0.02: it grows faster.

Also found by: loop, feedback, previous, frame before, last value.

### Show

For a project that is one of several in a show: it goes to another project, and tells what plays now. While you edit, it only says what it would do.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Next** | event |  | Asks the show for the next project. |
| **Back** | event |  | Asks the show for the project before. |
| **Go To** | text | empty | The name of a project of the show. Large and small letters are the same. |
| **Go** | event |  | Asks the show for the project that is written in Go To. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Name** | text | The name of this project in the list of the show. Empty while no show plays. |
| **Row** | number | Its place in the list, from 1. 0 while no show plays. |
| **Time Left** | number, in seconds | The seconds until the next project. 0 when it has no fixed time. |
| **Playing** | switch | On while the show plays. Off while it is paused, or while you edit. |
| **Started** | event | Fires when this project has come and its pictures are there. |

**Try this (F1):** Tap the table with one finger. The node Show says what it would do: the next project would come.

Also found by: playlist, sequence, project, next, back, change, other project, show control, programme.

## Time

What moves by itself.

### Timeline

Plays films, images and live pictures, one after the other or over each other. Films play with their sound. Double-click the node to open it. Its tracks can also give numbers, colours and events. At the end, the last picture stays.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Start** | event |  |  | Begins from the start. Without a wire it begins with its block. |
| **Film 1** | content | nothing |  | The first film, from a VideoFile. |
| **Film 2** | content | nothing |  | The second film. It comes after the first. |
| **Ends After** (More) | number | 0 s | 0 s or more | Its length, from a wire. 0: the setting Length counts. |
| **Volume** (More) | number | 1 | 0 to 1 | How loud its films are: 0 is silent, 1 is as loud as the files. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Length** | number | 10 s | 0.001 s or more | How long it is, when Ends After is 0. |
| **Loop** | switch | off |  | On: it begins again at the end. |
| **Sound** | switch | on |  | On: one hears its films. Off: they are silent. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **Picture** | picture |  | The picture now, for a screen, a strip or a shader. |
| **Position** | number, in seconds |  | How far it has played. |
| **Finished** | event |  | Fires at the end. With Loop it never fires. |
| **Level** (More) | number | 0 to 1 | How loud its films are at this moment, 0 to 1. Wire it to a light or to the size of a thing. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Double-click the Timeline: its tracks open below. Pull the image along its track: it comes at another time.

| More help patches | Try this |
| --- | --- |
| **Slideshow: pictures one after the other** | Watch three pictures come and go. Then double-click the Timeline, and pull the arrow along its track. |

Also found by: sequence, film, duration, loop, repeat, tracks, clips, keyframes, edit, sound, soundtrack, audio, volume, mute, music, pause, restart, video player, play films, sequencer, cue.

### Animator

Goes once from 0 to 1 when Play arrives. Use it to move or to fade something. It can also come back, or repeat. Easing makes it soft, or lets it bounce.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Play** | event |  |  | Begins again from 0. Without a wire it begins with its block. |
| **Delay** (More) | number | 0 s | 0 s or more | How long it waits at 0 after Play. Another Play begins the wait again. |
| **Reset** (More) | event |  |  | Puts it back to 0, where it waits for the next Play. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Seconds** | number | 1 s | 0.01 s or more | How long the whole way takes. |
| **Mode** | choice | Go | Go, Go and come back, Repeat | Go stays at 1. Go and come back ends at 0. Repeat never ends. |
| **Easing** | choice | Straight | Straight, Soft, Soft start, Soft end, Overshoot, Bounce | How it moves. Soft starts and stops gently. Overshoot goes a little too far, Bounce falls and jumps. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **Value** | number | 0 to 1 | Goes from 0 to 1. With Overshoot it goes a little above 1 on the way. |
| **Finished** | event |  | Fires at the end. With Repeat it never fires. |

**Try this (F1):** Tap the table with one finger. The strip gets warm and cold again. Tap in the middle of it: it begins again.

Also found by: animate, movement, ramp, fade in, repeat, ease, easing, delay, tween, restart, bounce in, stagger.

### Glide

Goes to a number in a given time, with a soft start and a soft end. Change Target while it is on its way: it turns round softly from where it is, without a jump. For a number that changes all the time, take Damper.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Target** | number | 0 |  | Where to go. When it changes, the way begins. |
| **Seconds** | number | 2 s | 0 s or more | How long the whole way takes. When it turns round in the middle, the shorter way takes less time. |
| **Seconds Back** (More) | number | 0 s | 0 s or more | How long the way to a lower number takes. 0: the same as Seconds. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | number | The number now. |
| **Moving** | switch | On while it is on its way. |
| **Arrived** | event | Fires when it is there. |

**Try this (F1):** Watch the square: it starts and stops softly. Then set Seconds to 4: it turns round on its way, and never jumps.

Also found by: ease, easing, soft move, go to, move to, tween, camera move, slow in slow out, smooth step, anim, there and back, travel to, transition number, fly to.

### Actor

Goes to a place and comes back, and looks alive: it turns first, starts and stops softly, and never slides sideways. A list makes many, each with its own rhythm.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **From** | transform, or a list | nothing |  | Home: where it stands, how it is turned and how large it is. |
| **To** | transform, or a list | nothing |  | Where to go. It may move. Another place: it goes on to that one from where it is. |
| **Go** | switch, or a list | off |  | On: it goes to To and stays there. Off: it comes back, also from the middle of its way. |
| **Start** | event |  |  | Goes there, waits for Stay, and comes back by itself. |
| **Speed** | number, or a list | 400 | 0.001 or more | Units in one second. 2 creeps, 2000 darts. |
| **Stop Short** | number, or a list | 0 | 0 or more | How far before To it stops, so that it stands beside a thing and not in it. |
| **Rhythm** | number | 0.3 | 0 to 1 | How different each one is: when it starts, how fast it goes, how it sways. 0: all in step, and quite still. |
| **Stay** (More) | number | 2 s | 0 s or more | After Start: how long it waits there. |
| **Speed Back** (More) | number, or a list | 0 | 0 or more | The speed on the way home. 0: the same as Speed. |
| **Soft** (More) | number | 0.6 s | 0 s or more | How long it takes to start, and to stop. |
| **Turn Time** (More) | number | 0.8 s | 0 s or more | How long it takes to turn right round. A small turn is quicker. |
| **Arc** (More) | number, or a list | 0 |  | How high the way rises in the middle, for a jump or a flight. |
| **Ground** (More) | transform | nothing |  | A plane it walks on. It may be tilted. Nothing wired: the straight way, at the height of From and To. |
| **Heights** (More) | list | nothing |  | Hills on the Ground: a list, row by row, as many rows as columns, over a square of 1 that Ground makes larger. |
| **Seed** (More) | number | 1 |  | Another number gives everyone another rhythm. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Looks** | choice | Front | Front, Back, Left, Right | Which side of the thing is its face. Most models look to the front. |
| **Upright** | switch | on |  | On: it only turns on the spot. Off: it also points up and down with its way, as a bird does. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **Transform** | transform, or a list |  | Where it is now and how it is turned. For Transform of a thing. |
| **Way** | number, or a list | 0 to 1 | How far it is: 0 at home, 1 there. |
| **At Home** | switch, or a list |  | On while it is at home. |
| **On The Way** | switch, or a list |  | On while it turns or goes, there or back. |
| **There** | switch, or a list |  | On while it stands at To. The moment for what it does there. |
| **Arrived** | event |  | Fires when one is there. |
| **Back** | event |  | Fires when one is home again. |

**Try this (F1):** Watch the duck: it turns, goes, stands, and comes home. Then set Speed of the Actor to 60: it creeps, and turns back in the middle.

Also found by: go to, walk, walk to, visit, move to place, travel, come back, return home, there and back, character, animal, robot, person, creep, crawl, dart, fly to, swim to, hop, jump, agent, npc, act, story, errand, deliver, turn and go, patrol.

### Keys

A curve through numbers that you write: at each of the Places it gives one of the Values, and between them it goes softly. One Glide on many Keys moves a whole camera, there and back.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Position** | number, or a list | 0 | Where on the curve. Wire a Glide, a puck or a Stopwatch here. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Places** | text | 0, 0.5, 1 |  | Where the values stand, from small to large, with a comma between them. |
| **Values** | text | 0, 1, 0 |  | One value for each place, with a comma between them. |
| **Between** | choice | Soft | Soft, Straight, Steps | Soft goes round the corners. Straight makes lines. Steps holds each value until the next place. |
| **Zoom** (More) | switch | off |  | On: it grows by the same factor in the same time, as a zoom does. Only for values above 0, such as the distance of a camera. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | number, or a list | The value of the curve at this place. |

**Try this (F1):** Watch the ball: it bends down, jumps and lands. Then click Height and change 400 to 200: a lower jump.

Also found by: keyframes, key frames, curve, value curve, function, table, breakpoints, stops, multi range, interpolate, spline, camera path, envelope, lookup, choreography.

### LFO

A soft wave between 0 and 1, for all that swings or breathes. Its second output, Phase, is for what turns or travels. When the speed changes, nothing jumps.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Speed** | number | 1 per second | 0 per second or more | How many waves in one second. 0 stands still. |
| **Shift** (More) | number, or a list | 0 turns |  | Begins later in the wave: 0.5 is half a wave. A list gives a wave for each copy. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Shape** (More) | choice | Sine | Sine, Triangle, Square, Sawtooth | The form of Wave. Sine is soft, Triangle even, Square jumps between 0 and 1, Sawtooth goes up and falls back. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Wave** | number, or a list | Goes softly up and down between 0 and 1. |
| **Phase** | number, or a list | Goes evenly from 0 to 1, then begins again. For things that turn. |
| **New Wave** (More) | event | Fires each time a new wave begins. With Speed 1 that is once each second. |

**Try this (F1):** Compare the two strips. Then change Speed: 1 is once each second, 0.1 is once in ten seconds.

Also found by: sine, wave, metronome, every second, slow movement, phase, speed, travel, go round, slow wave, oscillator, sinewave, sawtooth, breathe, pulse, blink, swing, wave generator, square wave, metro, timer every, tick.

### Damper

Makes a sudden change soft: the output follows the input slowly. For a number, a place, a colour or an angle, or a list of them. With Bounce it swings like a spring.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Input** | number, or a list | 0 |  | What it follows. With a list, each copy goes its own way. |
| **Time** | number | 0.5 s | 0 s or more | How long it takes to get nearly there. 0 follows at once. |
| **Bounce** (More) | number | 0 | 0 to 1 | 0 stops softly. Above 0 it goes too far and swings back, like a spring. 1 swings for long. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Kind** | choice | Number | Number, Point, Colour, Angle | What it follows. Angle goes the short way: from 350 to 10 degrees over 0. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | number, or a list | The same, soft. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Compare the two strips. Then set Time to 3: the strip Soft is slower.

| More help patches | Try this |
| --- | --- |
| **Spring: too far, and back** | Watch the ball swing each time it arrives. Then set Bounce to 0: it only stops softly. |

Also found by: smooth, slow down, filter, spring, swing, overshoot, bounce, bouncy, elastic, smooth colour, smooth position, smooth angle, ease, smooth value, soft, inertia, lag, lowpass, slow.

### Wanderer

A value that goes about softly by chance and never repeats: a light that breathes, a firefly. It never leaves Width. For many, set Count.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Speed** | number | 0.3 per second | 0 per second or more | How fast it moves. 0 holds it. |
| **Centre** | number | 0 |  | The middle of where it goes. |
| **Width** | number | 100 |  | How far it goes in all, from the lowest place to the highest. |
| **Count** (More) | number | 1 | 0 or more | How many. Above 1 they come as a list, and each goes its own way. |
| **Reset** (More) | event |  |  | Another way from now on. |
| **Seed** (More) | number | 0 |  | With Fixed on: another number gives another way. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Fixed** | switch | off | Off: another way at each start. On: always the same one, from Seed. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | number, or a list | The value now, or a list when Count is above 1. |
| **Points** | list | The same for places: X and Y each go their own way. Wire it to At of a shape. |

**Try this (F1):** Watch the dots go about. Then set Speed to 2: they get nervous. Set Count to 60: now there are many.

Also found by: wander, random walk, randomwalk, noise, simplexnoise, perlin, drift, float, fireflies, flicker, candle, breathe, soft chance, moves about.

### Transition

Makes the change from one text, colour or value to another soft. It gives the old one, the new one, and how far the change is. For a number that moves all the time, use Damper. For two pictures, use Blend or Dissolve.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | text | empty | The value that changes suddenly. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Kind** | choice | Text | Text, Number, Switch, Colour, Point | What kind of value it is. |
| **Seconds** | number | 1 s | 0 s or more | How long a change takes. 0 changes at once. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **From** | text |  | The old value. |
| **To** | text |  | The new value. |
| **Amount** | number | 0 to 1 | Goes from 0 to 1 during the change. Use it to fade from the old to the new. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Watch the three strips when the colour changes. Then set Seconds to 0.5.

Also found by: soft change, changed, crossfade, old and new, text change, interpolate, tween, crossfade text.

### Stopwatch

Counts the seconds since its block began. It moves everything that has a Time: Noise, Water, a Shader, a model.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Speed** | number | 1 | 1 is real time, 2 is twice as fast, 0 holds it. The time never jumps. |
| **Reset** (More) | event |  | Begins again at 0. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Time** | number, in seconds | The seconds, for the input Time of a shader or a model. |

**Try this (F1):** Watch the seconds. Then set Speed to 5: the water runs, but it does not jump.

Also found by: time, seconds, clock, timer, elapsed, count up, runs, pause, restart, reset, count time.

### LocalTime

The clock of this PC. Its numbers go on softly, so the hands of a clock can follow them. While you try a project without a clock, it is Monday, 12:00.

| Output | Gives | Meaning |
| --- | --- | --- |
| **Hours** | number, in hours | 0 to 24, and also what is between: 14.5 is half past two. |
| **Minutes** | number | 0 to 60, and also what is between. |
| **Seconds** | number | 0 to 60, and also what is between. |
| **Day** | number | The day of the week: 1 is Monday, 7 is Sunday. |
| **Time** | text | The time as words, like 14:05. |
| **Date** | text | The date as words, like 2026-12-31. |
| **Year** (More) | number | As 2026. |
| **Month** (More) | number | 1 is January, 12 is December. |
| **Day Of Month** (More) | number | 1 to 31. |

**Try this (F1):** Look at the time in the middle. The ring shows the seconds, and is full once in a minute.

Also found by: clock, hour, now, today, date, watch, day, day of week, weekday, time of day, wall clock, calendar, month, today's date, birthday.

### HourToValue

Changes the hour of the day into daylight, with a soft curve. Wire the Hours of a LocalTime to it.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Hour** | number, or a list | 12 h | 0 to 24 h | The hour of the day: 0 and 24 are midnight, 12 is noon. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **Value** | number, or a list | 0 to 1 | How light it is: 0 at midnight, 1 at noon. |

**Try this (F1):** A whole day goes by in ten seconds. Remove the wire on Hour, and write an hour yourself: 12 is noon.

Also found by: day, light, sun.

## Numbers

Calculate, write, make many.

- **Calculate:** Map (Range), Lerp, Round, Random, \*, +, -, /, Modulo, Power, Absolute, Sine, Cosine, Formula
- **Words:** FormatNumber, FormatText, Separate
- **Make a list:** LinearSpread, RandomSpread, GridSpread, CircularSpread, Cons
- **Use a list:** Randomizer, GetSlice, Sum, Sort, RandomItem, Relations, LookUp, Nearest
- **Many times:** ForEach, Repeat
- **Data:** TableFile

### Map (Range)

Changes one range of numbers into another. A puck that turns from 0 to 360 becomes a light from 0 to 1.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | number, or a list | 0 | The number that comes in. |
| **In Min** | number, or a list | 0 | The lowest number that comes in. |
| **In Max** | number, or a list | 1 | The highest number that comes in. |
| **Out Min** | number, or a list | 0 | What the lowest number becomes. |
| **Out Max** | number, or a list | 1 | What the highest number becomes. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Mode** | choice | Clamp | Float, Clamp, Wrap, Mirror | What happens outside: Clamp stops, Float goes on, Wrap begins again, Mirror goes back. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | number, or a list | The number in the new range. |

**Try this (F1):** Turn the puck, and read the two numbers of the Map. Then set In Max to 90: a quarter of a turn is enough.

Also found by: map range, range, remap, scale, convert, maprange, mapclamp, clamp, normalize, limit, map, percent, min, max.

### Lerp

Mixes two values: at Amount 0 you get A, at 1 you get B, and between them a mix. For numbers, colours and places.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **A** | number, or a list | 0 | The value at Amount 0. |
| **B** | number, or a list | 1 | The value at Amount 1. |
| **Amount** | number, or a list | 0.5 | How much of B is in it, from 0 to 1. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Kind** | choice | Number | Number, Colour, Point | What is mixed. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Result** | number, or a list | The mix. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Watch the strip Mix go from A to B and back. Then click Lerp and choose another colour for B.

Also found by: mix, blend, interpolate, between, in between, crossfade values, fade, dim, linear interpolation, mix colours, colour mix.

### Round [Math]

Goes to the nearest step. With Step 1 it makes whole numbers, with Step 30 a puck that turns snaps to 12 places.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Input** | number, or a list | 0 |  | The number to round. |
| **Step** | number, or a list | 1 | 0 or more | How far it is from one step to the next. 0 changes nothing. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Mode** | choice | Nearest | Nearest, Down, Up | To which step it goes. Down makes -1 of -0.5. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | number, or a list | The rounded number. |

**Try this (F1):** Compare the two hands of the clock. Then set Step to 90: the short hand has only four places.

Also found by: snap, floor, ceil, ceiling, quantize, whole number, integer, nearest number, steps, grid, notches, int.

### Random

A new number by chance each time Roll fires. Between two rolls it stays. Each time the piece starts, the numbers are others.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Roll** | event |  |  | Takes a new number. Until the first time there is one already. |
| **From** | number | 0 |  | The lowest number that can come. |
| **To** | number | 1 |  | The highest number that can come. |
| **Count** (More) | number | 1 | 0 or more | How many numbers. Above 1 they come as a list. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Whole** | switch | off | On: only whole numbers, and From and To can both come. 1 to 6 is a dice. |
| **Allow Duplicates** (More) | switch | on | Off: with Whole, the same number never comes twice in a row. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | number, or a list | The number, or a list when Count is above 1. |
| **Rolled** | event | Fires when there is a new number. |

**Try this (F1):** Tap the table with one finger, again and again. Each tap gives another colour, and nobody knows which one.

Also found by: chance, dice, roll, roll dice, surprise, lottery, any number, unpredictable, randomnumber, triggerrandomnumber.

### \*

A times B.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **A** | number, or a list | 1 | The first number. |
| **B** | number, or a list | 1 | The second number. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Result** | number, or a list | The answer. |

**Try this (F1):** Look at the strip Result: it blinks fast, and only when Slow is bright. Set Speed of SlowWave to 0.5.

Also found by: multiply, scale, times, product, x, negate, amount.

### +

A plus B.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **A** | number, or a list | 0 | The first number. |
| **B** | number, or a list | 0 | The second number. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Result** | number, or a list | The answer. |

**Try this (F1):** Compare the two strips: After never goes out. Then set B to 0.6.

Also found by: add, plus, sum, offset.

### -

A minus B.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **A** | number, or a list | 0 | The first number. |
| **B** | number, or a list | 0 | The number that is taken away. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Result** | number, or a list | The answer. |

**Try this (F1):** Compare the two strips: when one is bright, the other one is dark. Then set A to 0.5.

Also found by: subtract, minus, difference, negate, minus one.

### /

A divided by B. When B is 0, the last good answer stays, and the node says so.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **A** | number, or a list | 1 | The number that is divided. |
| **B** | number, or a list | 1 | The number to divide by. 0 has no answer. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Result** | number, or a list | The answer. |

**Try this (F1):** Turn the puck, and read the result: half a turn is 0.5. Then set B to 90: all colours in a quarter of a turn.

Also found by: divide, ratio.

### Modulo

What is left of A after whole steps of B. It counts up to B, then begins again at 0.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **A** | number, or a list | 0 | The number that counts. |
| **B** | number, or a list | 1 | Where the counting begins again. 0 gives 0. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Result** | number, or a list | From 0 up to B, and again. |

**Try this (F1):** Watch the ring: every third dot is large. Then set B of Modulo to 6: now it is every sixth one.

| More help patches | Try this |
| --- | --- |
| **People: a colour for each one** | Click on the floor to add people: each new one has another colour. Then set B of Modulo to 2. |

Also found by: mod, rest, remainder, wrap, repeat, %, fract, frac, fractional, every second, loop round.

### Power

A to the power of B. With numbers from 0 to 1 it makes a straight movement into a curve.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **A** | number, or a list | 1 | The number. |
| **B** | number, or a list | 2 | 2 is A times A, 0.5 is the square root, 1 changes nothing. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Result** | number, or a list | The answer. |

**Try this (F1):** Watch the bars bend up and down. Then remove the wire on B, and write 1 there: a straight stair.

Also found by: pow, exponent, square, root, curve, gamma, sqrt, square root, ^.

### Absolute

The number without its minus sign: -3 becomes 3.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | number, or a list | 0 | Any number. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | number, or a list | The same number, never below 0. |

**Try this (F1):** Watch the ball jump. Then remove the wire on Input of High, and wire the Sine there: it falls through the ground.

Also found by: abs, positive, without sign, distance.

### Sine

A wave from -1 to 1. Use Cosine for X and Sine for Y, and a thing goes round a circle.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | number, or a list | 0 turns | Where in the wave: 1 is one whole wave. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | number, or a list | From -1 to 1. It is 0 at the start. |

**Try this (F1):** Watch the wave run through the row. Then set B of High to 100: the wave is flat.

Also found by: sin, wave, circle, curve, swing.

### Cosine

The same wave as Sine, a quarter of a turn earlier. The two together make a circle.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | number, or a list | 0 turns | Where in the wave: 1 is one whole wave. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | number, or a list | From -1 to 1. It is 1 at the start. |

**Try this (F1):** Watch the pendulum. It begins at its end, not in the middle. Then set B of Far to 80.

Also found by: cos, wave, circle, curve, swing.

### Formula

One line of maths with A, B, C and D, such as if(A > B, A \* 2, floor(C)). For one step take the single node, such as \*; for a range Map (Range).

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **A** | number, or a list | 0 | The number that is called A in the formula. A list gives a list. |
| **B** | number, or a list | 0 | The number that is called B. |
| **C** (More) | number, or a list | 0 | The number that is called C. |
| **D** (More) | number, or a list | 0 | The number that is called D. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Formula** | text | A + B | Signs: + - \* / % ^ ( ) \< > =, and, or, not. Also if, min, max, clamp, mix, round, floor, abs, sqrt, sin, cos, pi. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Result** | number, or a list | What the formula gives. 0 while it is wrong. |

**Try this (F1):** Watch the dot grow. Then click Formula and write A + B: nothing moves now, for C is gone.

Also found by: expression, calculate, calculation, equation, maths, several steps, calculator, min, max, clamp, if, condition, condition in numbers, expr, vexpr, math expression, mathexpression, price, average, mean.

### FormatNumber

Writes a number as a text. A list gives a text for each number.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Value** | number, or a list | 0 |  | The number to write. |
| **Decimals** | number, or a list | 0 | 0 to 10 | How many digits stand after the point. |
| **Digits** | number, or a list | 1 | 1 to 20 | How many digits stand before the point, at least: with 3, a 7 is written 007. |
| **Before** | text, or a list | empty |  | Words before the number. |
| **After** | text, or a list | empty |  | Words after the number. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Text** | text, or a list | The number as words, for a Label or a Text. |

**Try this (F1):** Watch the number go up. Then set Decimals to 1, and write another word in After.

Also found by: text, number to text, digits, decimals, score, counter, string, write, tostring, number text, points shown.

### FormatText

Puts words and numbers into one text, such as "3 of 7 found". Write {A} and {B} in Text where the values shall stand.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Text** | text, or a list | {A} {B} | The sentence. {A} becomes what arrives on A, and so on. |
| **A** | text or number, or a list | empty | What stands in the place of {A}. A number is written with 3 digits after the point at most. |
| **B** | text or number, or a list | empty | What stands in the place of {B}. A number is written with 3 digits after the point at most. |
| **C** (More) | text or number, or a list | empty | What stands in the place of {C}. A number is written with 3 digits after the point at most. |
| **D** (More) | text or number, or a list | empty | What stands in the place of {D}. A number is written with 3 digits after the point at most. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Result** | text, or a list | The finished text. |

**Try this (F1):** Tap the table with one finger. The number in the sentence goes up. Then click FormatText and write other words.

Also found by: concat, join text, text join, string, stringbuilder, template, sentence, put together, words and numbers, replace, compose text, stringconcat.

### Separate

Cuts a text into a list: one item for each line, or at each comma.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Text** | text, or a list | empty | What to cut. A list stays a list, and each of its texts is cut too. |
| **Separator** | text | empty | Where to cut, such as a comma. Empty: at the end of each line. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Parts** | list | The pieces, without the spaces around them. |
| **Count** | number | How many they are. |

**Try this (F1):** Two texts take turns, one of four names and one of three. Click Separate and remove the comma in Separator: all is one word again.

Also found by: split text, split string, tokenize, lines, words, comma, explode, parts of a text, text to list, list of words, separator.

### LinearSpread

A list of numbers with the same distance between them. Use it to put copies in a row.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Centre** | number | 0 |  | The number in the middle of the list. |
| **Width** | number | 1000 |  | What they share. Each one stands in the middle of its part: 10 on a width of 1000 go from -450 to 450. |
| **Phase** | number | 0 turns |  | Pushes all numbers along. 1 brings them back to where they were. |
| **Count** | number | 10 | 0 or more | How many numbers the list has. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Ends** (More) | choice | Between | Between, On the edge | Between: half a gap stays free at both ends. On the edge: the first and the last one stand at the ends. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Values** | list | The list. On a node that draws it makes that many copies. |

**Try this (F1):** Watch the row travel. Then set Count to 40: one number makes 40 dots.

Also found by: many, copies, row, line, repeat, count, instancing, clone, spread, stairs, series, range, centre.

### RandomSpread

A list of numbers by chance, to throw copies about. For places take two of them, one for X and one for Y, with two different numbers in Seed.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Centre** | number | 0 |  | The number in the middle of the list. |
| **Width** | number | 1000 |  | From the lowest place to the highest one. |
| **Seed** | number | 0 |  | Another number gives other places. The same number always gives the same. |
| **Count** | number | 10 | 0 or more | How many numbers the list has. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Values** | list | The list. On a node that draws it makes that many copies. |

**Try this (F1):** Watch the stars twinkle. Then click Across and set Seed to 7: it is another sky.

| More help patches | Try this |
| --- | --- |
| **Snow: many dots that fall** | Watch the snow fall. Then click Across and set Count to 400: it snows harder. |

Also found by: many, copies, chance, noise, count, instancing, clone, random list, randomspread2d, random points, seed.

### GridSpread

A list of places in rows and columns, around 0, 0.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Columns** | number | 5 | 0 or more | How many stand beside each other. |
| **Rows** | number | 5 | 0 or more | How many stand below each other. |
| **Width** | number | 1000 |  | What the columns share. Half a gap stays free on the left and on the right. |
| **Height** | number | 800 |  | What the rows share. Half a gap stays free above and below. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Ends** (More) | choice | Between | Between, On the edge | On the edge: the outer columns and rows stand at the ends of Width and Height, with no free half gap. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Points** | list | All places, for the input At of a shape. |
| **X** | list | The places from left to right, for a Transform. |
| **Y** | list | The places from top to bottom, for a Transform. |

**Try this (F1):** Watch the grid open and close. Then set Columns to 12.

Also found by: many, copies, rows, columns, matrix, points, instancing, clone, table of, centre.

### CircularSpread

A list of places on a circle, clockwise from the top.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Count** | number | 12 | 0 or more | How many places there are. |
| **Radius** | number | 300 |  | From the middle to each place. |
| **Phase** | number | 0 turns |  | Turns the whole circle. 1 is once round. |
| **Part** | number | 1 | 0 to 1 | How much of the circle is used. 1 is all of it. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Points** | list | All places, for the input At of a shape. |
| **X** | list | The places from left to right, for a Transform. |
| **Y** | list | The places from top to bottom, for a Transform. |
| **Angle** | list | Where each one is on the circle. Wire it to Rotation, and all look outwards. |

**Try this (F1):** Watch the ring turn. Then set Count to 24, or Part to 0.5: only half a circle.

Also found by: many, copies, ring, round, around, points, polar, circlespread, clock face, instancing, clone, spiral.

### Cons

Makes one list of all that arrives. What stands highest on the canvas comes first.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | list, number, colour, point, text, switch or transform; several wires | nothing | Several wires, one after the other. Lists are taken apart. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **List** | list | Everything in one list. |
| **Count** | number | How many there are. |

**Try this (F1):** Watch the three bars: each has its own wave. Then set Speed of Fast to 2.

Also found by: join, collect, merge, together, array, list, make list, append, add to list.

### Randomizer

Puts a list in another order by chance. The same things, mixed like cards. The order changes only when Shuffle fires, or when the list gets longer or shorter.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **List** | list | nothing | The list to mix. |
| **Shuffle** | event |  | Mixes it again. |
| **Seed** (More) | number | 0 | With Fixed on: another number gives another order. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Fixed** | switch | off | Off: another order at each start. On: always the same one, from Seed. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **List** | list | The mixed list. |
| **Index** | list | Where each one was before. With GetSlice it puts a second list in the same order. |

**Try this (F1):** Tap the table with one finger. The letters change their places, like cards that are mixed.

Also found by: randomize, shuffle, scramble, mix list, random order, mixed, cards, memory game, array shuffle.

### GetSlice

Takes one thing from a list.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **List** | list | nothing | The list to take from. |
| **Index** | number, or a list | 0 | Which one: 0 is the first. After the last one it begins again. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Kind** | choice | Number | Number, Text, Switch, Colour, Point, Transform | What is in the list. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | number, or a list | The one that was taken. |
| **Count** | number | How many are in the list. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Watch the large dot jump from place to place. Then remove the wire on Index, and write 3 there.

Also found by: pick, index, one, item, array, getspread, element, nth, take one.

### Sum

Adds up all numbers of a list, or of several wires. Under More: the average, the smallest, the largest, and where they stand. For two to four single numbers also Formula: (A + B + C) / 3.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | list, number or switch; several wires | nothing | The numbers. A switch that is on counts as 1. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Sum** | number | All of them added up. Of an empty list it is 0. |
| **Count** | number | How many there were. |
| **Average** (More) | number | Sum divided by Count. Of an empty list it is 0. |
| **Smallest** (More) | number | The smallest number. Of an empty list it is 0. |
| **Largest** (More) | number | The largest number. Of an empty list it is 0. |
| **Smallest At** (More) | number | Where the smallest one stands in the list: 0 is the first. -1: the list is empty. |
| **Largest At** (More) | number | Where the largest one stands: 0 is the first. Of two alike the first one counts. -1: the list is empty. |

**Try this (F1):** Watch the bar on the right: it is as high as the three others together. Then set Count of Later to 2.

| More help patches | Try this |
| --- | --- |
| **Winner: a number and its name** | Watch the bars. The name of the highest one stands on top. Then set Speed to 0.5: the winner changes more often. |

Also found by: add, total, together, all, array, average, mean, highest, lowest, largest, smallest, minmax, add up, add all, sum of list, how many are on.

### Sort

Puts a list in order: numbers by size, words from A to Z. With By it sorts names by their points.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **List** | list | nothing | The things to sort. |
| **By** | list | nothing | One number or word for each thing, such as its points. Empty: it sorts by the things themselves. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Order** | choice | Smallest first | Smallest first, Largest first, Turn round | Turn round: the last one comes first, whatever it is. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **List** | list | The same things in order. |
| **Index** | list | Where each one was before. With GetSlice it puts a second list in the same order. |
| **Count** | number | How many there are. |

**Try this (F1):** Watch the names change their places: who has most points stands on top. Then choose Smallest first in Order.

Also found by: order, sorted, ranking, rank, best list, top ten, scoreboard, alphabetical, a to z, ascending, descending, reverse, reverse list, backwards, sort by.

### RandomItem

Takes one thing out of a list by chance, another one each time Roll fires. Wire Index to a Switch to choose a film. It forgets what has been when its block ends.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **List** | list | nothing | The things to choose from. |
| **Roll** | event |  | Takes another one. Until the first time there is one already. |
| **Reset** (More) | event |  | Forgets which ones have been. The one of now stays, and counts as the first. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Kind** | choice | Number | Number, Text, Switch, Colour, Point | What is in the list. |
| **Order** | choice | Never twice in a row | Never twice in a row, Each once, Free | Each once: all of them come before one comes again. Free: anything, also the same again. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | number | The thing that was taken. |
| **Index** | number | Its number in the list: 0 is the first. -1: the list is empty. |
| **Left** (More) | number | With Each once: how many have not come yet. |
| **All Seen** | event | With Each once: fires when the last one of a round has come. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Tap the table with one finger. Each tap draws another word, and all five come before one comes again.

Also found by: random item, pick random, raffle, draw one, chance, dice, choose by chance, random question, one of many, not twice, shuffle bag.

### Relations

A table of who does what to whom, and the answer for one of them: the partners, the way it goes, and what is possible now. For a food web, a machine or a story. Draw a thread for each partner.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Table** | text, or a list | # who \| action / as the other one calls it \| whom \| class \| when, Farmer \| sells to / buys from \| Miller \| sure \| day, Miller \| sells to / buys from \| Baker, Baker \| sells to / buys from \| Farmer | One line each: who \| action \| whom \| class \| when. The last two may be missing. sells to / buys from: a name for each side. |
| **Who** | text | empty | The name of the one you ask about. Empty: nobody, and the lists are empty. |
| **Action** | text, or a list | empty | Only this action. Empty: all of them. |
| **When** (More) | text, or a list | empty | What is true now, such as night, or a list. Empty: every line counts, whatever its when says. An empty list: nothing is true. |
| **There** (More) | text, or a list | empty | The names that are in the picture now, as a list. Empty: all. An empty list: none. |
| **Only** (More) | text, or a list | empty | Things gives only these names, in this order, such as for a ring of a few. Empty: all, as the table has them. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Not Now** | choice | Left out | Left out, Keep the place | A partner that is not possible now. Keep the place: it stays with 0 in Now, so the streams to the others do not jump. |
| **Side** (More) | choice | Both | Both, Who does it, Done to Who | Which side of the lines counts. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Partners** | list | The names of the partners, in the order of the table. |
| **Way** | list | For each partner: 1 when Who does it, -1 when it is done to Who. |
| **From** | list | For each partner: the name of the one who does it. For a stream. |
| **To** | list | For each partner: the name of the one it is done to. |
| **Does** (More) | list | For each partner: the action, as Who calls it. |
| **Class** (More) | list | For each partner: the class of the line, such as proven. |
| **Now** (More) | list | For each partner: 1 when it is possible now, 0 when not. The 0 comes only with Keep the place. |
| **Only When** (More) | list | For each partner: when it is possible, as the table says it. Empty: always. |
| **Count** | number | How many partners are possible now. |
| **Actions** | list | What is possible for Who now. Wire it to Possible of a ButtonRing. Nothing possible: an empty list. |
| **Later** (More) | list | What Who can do too, but at another time than When. Wire it to Later of a ButtonRing. |
| **Things** | list | All names that are there, each once, in the order of the table. |

**Try this (F1):** Tap the table with one finger. Another person of the village comes, and below stand all who have something to do with them.

Also found by: relation, who does what, table, partners, network, links, who eats whom, food web, ecosystem, depends on, belongs to, between, knowledge, database, lookup, matrix.

### LookUp

From a name to what belongs to it: its place, its text, its colour. Keys has the names, Values has one thing for each. With the Partners of Relations, a stream finds where they are.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Keys** | text, or a list | empty | The names, as a list, or one on each line. Large and small letters are the same. If a name comes twice, the first one counts. |
| **Values** | list, number, colour, point, text, switch, transform or points; several wires | nothing | One thing for each name, in the same order. Several wires are taken, top to bottom. Points of a Flock are one thing. |
| **Look For** | text, or a list | empty | The name you want, or a list of names, such as Partners. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Kind** | choice | Transform | Transform, Point, Number, Text, Colour, Switch | What is in Values. Transform is a place in 3D; Points of a Flock are one, too. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | transform or points, or a list | What belongs to it, one for each name in Look For. Not found: 0, an empty text, or a Transform of size 0. |
| **Index** | number, or a list | Its place in Keys: 0 is the first. -1: not found. |
| **Found** | number, or a list | 1: found, 0: not. Each name keeps its place. With nothing in Values it only asks whether a name is there. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** The ring stays with the Baker, who goes round. Click LookUp and write Miller in Look For: it goes there. Then write two names, one on each line.

Also found by: look up, lookup, index of, indexof, find item, find in list, dictionary, map, hash, key value, by name, name to place, search list, contains.

### Nearest

On which thing the puck stands: the nearest of several places, and its name. The name goes into LookUp or Relations.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **At** | point, or a list | 0, 0 |  | Whose neighbour is wanted: At of a Puck, or Points of Touches. With a list there is one answer for each. |
| **Places** | point, or a list | 0, 0 |  | The middle of each thing, as a list, in the same measure as At: a Renderer2D needs Units on Picture at the puck. |
| **Names** | text, or a list | empty |  | The names of the things in the same order, as a list, or one on each line. |
| **Reach** | number | 100 | 0 or more | Farther away nothing is near. 0: the nearest one always counts. |
| **Enabled** | switch | on |  | Off: nothing is near. Wire Here of the Puck, for its place stays when it is lifted. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Name** | text, or a list | The name of the nearest thing. Empty: none is near. |
| **Index** | number, or a list | Its number: 0 is the first. -1: none. |
| **Place** | point, or a list | Where the nearest thing is. None: the place of At. |
| **Distance** | number, or a list | How far away it is. |
| **Found** | number, or a list | 1: something is near, 0: nothing. |

**Try this (F1):** The small dot goes about. When it comes near a person, their name stands in the middle. Click Nearest and set Reach to 0.

| More help patches | Try this |
| --- | --- |
| **People: the nearest one** | Watch the ring: it goes to the person who is nearest to the middle. Click Nearest and set Reach to 200. |

Also found by: closest, near, which one, puck on a thing, stands on, station, spot, hotspot, zone, places on the table, map, snap to.

### ForEach

Runs what is inside once for each item of a list. Each run has its own memory: 20 fish have 20 Dampers. For copies that differ only in place, size or colour, a list on a pin is far cheaper. With several nodes chosen it goes around them.

**Try this (F1):** Watch: each fish swims to its goal, and each has its own speed. Click Goals and set Width to 600: they stay closer.

| More help patches | Try this |
| --- | --- |
| **Touch each: five boxes, five lights** | Tap one of the boxes: only this one gets a light around it. Tap it again: the light goes out. |
| **ForEach: an arrow that shows the way** | Watch the arrows turn softly with each walker. Click Soft inside the frame and set Time to 1. |

### Repeat

Runs what is inside a number of rounds, one after the other in the same image. With a carry, each round goes on with what the round before gave: a sum, a chain, a branch. With several nodes chosen it goes around them.

**Try this (F1):** Watch the tail curl. Then click Tail and set Count to 20: it gets longer.

### TableFile

A table of the project, saved as CSV by Excel or another program. Each column is an output: a list of all rows, or the values of one row.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Row** (More) | number | 0 | With One row: which one of the rows that are left. 0 is the first. After the last it begins again. |
| **Is** | text | empty | Only rows where the column of Only Where has this text. Empty: all rows. |
| **Other File** (More) | content | nothing | In place of File, from outside. For a block whose table is chosen where the block is used. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **File** | content | nothing |  | The table: a CSV file of the project. In Excel: File, Save As, CSV UTF-8. |
| **Columns** | text | empty |  | One column on each line, as the first row of the sheet calls it. For a number write Year: number. Also: switch, colour. |
| **May Be Missing** (More) | text | empty |  | Columns that a table need not have, one on each line. Then they are empty, and no error comes. |
| **Give** | choice | All rows | All rows, One row | All rows: each output is a list. One row: each output is one value, and Row says which. |
| **Only Where** | text | empty |  | The column in which Is is looked for. |
| **Sort By** | text | empty |  | The column that orders the rows. With - before it the largest comes first: -Year. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Count** | number | How many rows are left. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Eight planets come, each with its size. Then click Planets and write Diameter in Sort By: now they grow.

Also found by: table, csv, spreadsheet, excel, sheet, data, database, read file, filereader, rows, columns, quiz questions, translations, names and texts, open data, statistics.

## Input

What people and devices do.

- **On the table:** Puck, TableObject
- **Touch:** Touches, TouchGesture, TouchOrbit, HitZone, Drag
- **Devices:** KeyIn, WebSocketReceiver, OSCReceiver
- **Anyone:** Idle

### Puck

Where a puck is and how it is turned. "While it lies there": wire Here. Placed and Lifted are the moments; Placed misses a puck there at the start, and neither fires in a puck UI (use "start" of In). A third puck is Waiting.

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Which** | choice | This one | This one, 1, 2, 3 | This one is the puck of the puck UI it stands in; anywhere else it is puck 1. A project knows up to three; two play at once. |
| **Units** | choice | Millimetres | Millimetres, Picture | Picture: from the middle, 1000 high, for a Renderer. Millimetres: from the top left, for the 3D Scene of the Table. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **Here** | switch |  | On while the puck is on the table. |
| **At** | point, in mm |  | Its middle, as Units says. It stays when the puck is gone. |
| **Angle** | number, in degrees | 0 to 360° | How it is turned, clockwise. 0 points to the top of the table. |
| **Turns** | number, in turns |  | How far it was turned since it was put down. 0.5 is half a turn, below 0 is to the left. |
| **Placed** | event |  | Fires when the puck is put down. |
| **Lifted** | event |  | Fires when the puck is taken away. |
| **Waiting** (More) | switch |  | On while this puck lies there as the third one. It plays as soon as another one is lifted. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Turn the puck: the colour goes with it. Lift it and put it down again: the strip Placed flashes.

| More help patches | Try this |
| --- | --- |
| **A picture makes room for a puck** | Move the puck: the lines make room for it. Turn the puck: they turn too. Lift it: they come back. |

Also found by: object, place, angle, turn, follow, marker, fiducial, tangible, two pucks.

### TableObject

Tells where a thing stands on the table that is no puck, such as a stone, a cup or a model. Placed does not fire for one that is there at the start. Until the real table knows objects, the simulated table gives them.

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Object** | text | empty |  | Which one. It is one of the objects of the room, on the page Table. |
| **Units** | choice | Millimetres | Millimetres, Picture | Picture: from the middle, 1000 high, for a Renderer. Millimetres: from the top left, for the 3D Scene of the Table. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **Here** | switch |  | On while it stands on the table. |
| **At** | point, in mm |  | Its middle, as Units says. It stays when the object is gone. |
| **Angle** | number, in degrees | 0 to 360° | How it is turned, clockwise. 0: its front points to the top of the table. |
| **Placed** | event |  | Fires when it is put down. |
| **Lifted** | event |  | Fires when it is taken away. |
| **Turns** (More) | number, in turns |  | How far it was turned since it was put down. 0.5 is half a turn, below 0 is to the left. |
| **Moving** (More) | switch |  | On while somebody moves or turns it. |
| **Near** (More) | switch |  | On while a finger is on the table close to it. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Turn the wheel over the stone: the colour goes with it. Double-click the stone: the strip Here gets cold.

Also found by: object, thing, model, stone, cup, figure, toy, recognise, recognize, detect, track, marker, fiducial, camera, tangible, place, angle, physical.

### Touches

All fingers on the table or on a touch screen, also those on a button. A tap is a touch shorter than half a second that moves less than 10 mm. To see where hands are, take Hands.

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Where** | text | Table |  | Which glass it listens to: Table, All, or one screen of the room, by its id. |
| **Units** | choice | Millimetres | Millimetres, Picture | Picture: from the middle, 1000 high, for a Renderer. Millimetres: from the top left, for the 3D Scene of the Table. |
| **Hold Seconds** | number | 0.6 s | 0.5 s or more | How long a finger rests until Held fires. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Count** | number | How many fingers are there. |
| **At** | point, in mm | The finger that is there for the longest time. It stays when the finger is gone. |
| **Points** | point, or a list, in mm | The places of all fingers. On a screen always in units from the middle, on the table as Units says. |
| **Tapped** | event | Fires after a short touch, and carries its place. |
| **Down** (More) | event | Fires when a finger comes down, and carries its place. Two fingers at once: twice. |
| **Up** (More) | event | Fires when a finger lifts, and carries its place. |
| **Double Tapped** (More) | event | Fires at the second of two quick taps on one spot. |
| **Held** (More) | event | Fires once when a finger has rested for Hold Seconds, and carries its place. It gives no tap then. |
| **Swiped** (More) | event | Fires when a finger lifts after a quick pull, and carries the direction: Left, Right, Up or Down. |
| **Direction** (More) | text | The direction of the last swipe. |
| **Id** (More) | number, or a list | A number for each finger, in the order of Points. It stays while the finger is down. Last come those that have just left. |
| **State** (More) | text, or a list | What each finger does: Down, Moving, Still, Up or Cancelled. Cancelled: it was the foot of a puck, or the glass lost it. |
| **Start** (More) | point, or a list | Where each finger came down. |
| **Move** (More) | point, or a list | How far each finger has gone since the last image. |
| **Speed** (More) | number, or a list | How fast each finger is, in mm or units per second. |
| **Duration** (More) | number, or a list, in seconds | How long each finger is down. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Put a finger on the table and pull it: the kite follows. Tap shortly: it shines.

Also found by: finger, tap, hand, how many, touch, multitouch, multi touch, touch screen, tuio, pointer, mouse, cursor, double tap, long press, hold, swipe, flick, touch id.

### TouchGesture

Moves, turns and scales something with the fingers. How many do what is a setting.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Reset** | event |  |  | Goes back to the start. |
| **Zoom Min** | number | 0.25 | 0.01 or more | The smallest size. |
| **Zoom Max** | number | 4 | 0.01 or more | The largest size. |
| **Enabled** (More) | switch | on |  | Off: fingers do nothing here. What was reached stays. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Where** | text | Table |  | Which glass it listens to: Table, All, or one screen of the room, by its id. |
| **Drag With** | choice | 1 | Off, 1, 2, 3, 4, 5 | How many fingers pull Drag. |
| **Zoom With** | choice | 2 | Off, 1, 2, 3, 4, 5 | How many fingers zoom. |
| **Rotate With** | choice | 2 | Off, 1, 2, 3, 4, 5 | How many fingers turn it. |
| **Pan With** | choice | 3 | Off, 1, 2, 3, 4, 5 | How many fingers move it. |
| **Units** | choice | Picture | Picture, Millimetres | Picture: from the middle, 1000 high, for a Renderer. Millimetres: from the top left, for the 3D Scene of the Table. |
| **Reach** | number | 500 mm | 50 mm or more | Fingers farther apart than this do not belong together, such as those of two people on opposite sides. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Transform** | transform | All of it together, for the Transform of something flat. |
| **Drag** | point | How far one finger has pulled. It adds up over several pulls. |
| **Pan** | point | How far it was moved with several fingers. |
| **Zoom** | number | How large: 2 is twice as large. Twice as far apart is twice as large. |
| **Rotate** | number, in degrees | How far it is turned, clockwise. |
| **Transform 3D** (More) | transform | The same for a thing in a 3D Renderer that stands facing you. |
| **Active** (More) | switch | On while fingers move it. |
| **Fingers** (More) | number | How many fingers the gesture has begun with. 0: there is none. |

**Try this (F1):** Pull the picture on the table with one finger. Then put down two fingers and pull them apart: it grows.

Also found by: gesture, pinch, zoom, rotate, pan, drag, two fingers, multitouch, touch, swipe, move picture, scale, pull, spread.

### TouchOrbit

Lets the fingers look around a model: one goes around it, two zoom, three move it. Wire its outputs to the pins of an OrbitCamera that have the same names.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Reset** | event |  |  | Goes softly back to the first view. |
| **Yaw** | number | 0 turns |  | The first view: from which side. |
| **Pitch** | number | 0.06 turns | -0.25 to 0.25 turns | The first view: from how high. |
| **Distance** | number | 1200 | 1 or more | The first view: how far away. |
| **Target X** (More) | number | 0 |  | The first view: what one looks at. |
| **Target Y** (More) | number | 0 |  | The same, Y. |
| **Target Z** (More) | number | 0 |  | The same, Z. |
| **Focus** (More) | event |  |  | Goes softly to the place in Focus X, Y and Z, and looks at it from outside. |
| **Focus X** (More) | number | 0 |  | The place to go to, such as a part of a model. |
| **Focus Y** (More) | number | 0 |  | The same, Y. |
| **Focus Z** (More) | number | 0 |  | The same, Z. |
| **Focus Size** (More) | number | 0 | 0 or more | How large the thing there is: it then fills about half of the picture. 0: as far away as now. |
| **Min Distance** | number | 300 | 1 or more | Nearer than this nobody gets. |
| **Max Distance** | number | 4000 | 1 or more | Farther away than this nobody gets. |
| **Min Pitch** (More) | number | 0.01 turns | -0.25 to 0.25 turns | Lower than this nobody gets: 0 is level with the target. |
| **Max Pitch** (More) | number | 0.24 turns | -0.25 to 0.25 turns | Higher than this nobody gets: 0.25 is straight from above. |
| **Pan Limit** (More) | number | 500 | 0 or more | How far the target can be moved away from the first one. |
| **Speed** | number | 1 | 0 or more | How far it turns: with 1, a pull over the whole height is half a turn. |
| **Smooth** (More) | number | 0.12 s | 0 s or more | How long it runs on after the fingers. |
| **Angle** (More) | number | 45° | 1 to 160° | The Angle of the OrbitCamera. Only when you have changed it there. |
| **Enabled** (More) | switch | on |  | Off: fingers do nothing here. What was reached stays. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Where** | text | Table |  | Which glass it listens to: Table, All, or one screen of the room, by its id. |
| **Orbit With** | choice | 1 | Off, 1, 2, 3, 4, 5 | How many fingers go around it. |
| **Zoom With** | choice | 2 | Off, 1, 2, 3, 4, 5 | How many fingers zoom. |
| **Pan With** | choice | 3 | Off, 1, 2, 3, 4, 5 | How many fingers move it. |
| **Reach** | number | 500 mm | 50 mm or more | Fingers farther apart than this do not belong together, such as those of two people on opposite sides. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Yaw** | number, in turns | For Yaw of the OrbitCamera. |
| **Pitch** | number, in turns | For Pitch of the OrbitCamera. |
| **Distance** | number | For Distance of the OrbitCamera. |
| **Target X** | number | For Target X of the OrbitCamera. |
| **Target Y** | number | For Target Y of the OrbitCamera. |
| **Target Z** | number | For Target Z of the OrbitCamera. |
| **Active** (More) | switch | On while fingers move it. |

**Try this (F1):** Pull with one finger: you go around the mill. Two fingers zoom, and three fingers move it.

Also found by: orbit, camera, orbit controls, turntable, look around, touch, pinch, zoom, pan, viewer, gesture, multitouch, inspect model.

### HitZone

Is something inside a place? A puck, a finger, a person. Many places: a list on Zone At, and Zone says which. Zone At, Width and Margin count as Points does: from People, units of the picture (1000 high), not mm.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Points** | point, or a list | 0, 0 mm |  | Who is looked for: At of a Puck, or Points of Touches. |
| **Here** | switch, or a list | on |  | Off: it does not count. Wire Here of the Puck, or a puck that was taken away still counts. |
| **Zone At** | point, or a list | 0, 0 mm |  | The middle of the zone, in the same Units as Points. A list makes many zones. |
| **Width** | number, or a list | 200 mm | 0 mm or more | How wide the zone is. For a circle, all across. |
| **Margin** (More) | number | 10 mm | 0 mm or more | How far out it must go before it counts as gone. It stops flicker at the edge. |
| **Ids** (More) | number, or a list; several wires | nothing |  | Who each point is, such as Id of Touches. Margin and waiting then follow the number. Without a wire: the place in the list. |
| **In After** (More) | number | 0 s | 0 to 60 s | How long a point must be inside before it counts. 0: at once. |
| **Out After** (More) | number | 0 s | 0 to 60 s | How long a point still counts after it left the zone, or left the list. 0: not at all. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Shape** | choice | Circle | Circle, Rectangle | The form of the zone. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Inside** | switch, or a list | On while something is in the zone. A list with many zones. |
| **Zone** | number | The number of the first zone with something in it: 0 is the first. -1: none. |
| **Count** | number, or a list | How many are in the zone. A list with many zones. |
| **Goes In** | event | Fires when something comes into an empty zone. |
| **Goes Out** | event | Fires when a zone gets empty. |
| **Time** (More) | number, or a list, in seconds | How long the zone has had somebody in it without a break. 0 when it is empty. A list with many zones. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Put one finger on the kite and hold it: after a moment the kite shines. Go away with the finger: it is dark again, a moment later.

| More help patches | Try this |
| --- | --- |
| **A hand on a wall lights a zone** | Click on the floor of the page Controls: here it stands for your wall, and each click is a hand. Then set Zone At of the HitZone somewhere else. |

Also found by: zone, area, inside, region, is it there, on the map, place, sensor area, enter, leave, proximity, trigger zone, drop, people, dwell, how long, debounce, flicker.

### Drag

Things that fingers take, move and put down, several people at once. It says where each thing is: wire Points to At of a drawing. Units on Picture at the Touches makes both fit.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Start** | point, or a list; several wires | 1 values |  | Where the things lie at first: one place for each thing. |
| **Points** | point, or a list; several wires | nothing |  | The fingers: Points of Touches. Or At of a Puck. |
| **Id** | number, or a list | 0 |  | Which finger is which: Id of Touches. Without it, two fingers may change their things. |
| **Radius** | number, or a list | 40 | 0 or more | How near to its middle a finger takes a thing, in the measure of Points. A list gives each thing its own. |
| **Places** | point, or a list; several wires | nothing |  | Where a thing clicks in when it is dropped near by. Without places it stays where it is dropped. |
| **Reset** | event |  |  | All things go back to Start, also those that a finger holds. |
| **Reach** (More) | number | 40 | 0 or more | How near to a place a thing must be dropped. |
| **Here** (More) | switch, or a list | on |  | Off: this point does not count. Wire Here of a Puck. |
| **Enabled** (More) | switch, or a list | on |  | Off: nobody can take it. A list says it for each thing. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **One Each** (More) | switch | on | On: a place takes only one thing, and the next one goes to the nearest free place. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Points** | point, or a list | Where each thing is now, in the order of Start. |
| **Held** | switch, or a list | On for each thing that a finger holds. |
| **Place** | number, or a list | In which place each thing lies: 0 is the first. -1: in none. |
| **Taken** | event | Fires when a finger takes a thing, and carries its number. |
| **Dropped** | event | Fires when a thing is put down, and carries its number. |
| **Which** | number | The thing that was taken or dropped last: 0 is the first. -1: none yet. |

**Try this (F1):** Pull a disc with one finger into a ring: it clicks in. With two fingers you move two discs at once.

Also found by: drag and drop, move things, take, pick up, put down, drop, snap, magnet, slot, puzzle, sort things by hand, jigsaw, card, sticker, pull things, movable, draggable, draggable objects, drag drop, put in order by hand, matching game, move cards, tangram, throw.

### KeyIn

Hears a key, a button or stick of a gamepad, a note or knob of MIDI, or the codes of a barcode reader.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Enabled** (More) | switch | on | Off: it hears nothing, and nothing is down. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Source** | choice | Keyboard | Keyboard, Reader, Gamepad, MIDI | Keyboard, Reader, Gamepad or MIDI. Many button boxes and barcode readers are a keyboard to the PC: Reader takes their codes. |
| **Key** | text | empty |  | Press it to choose it, or write its name, such as KeyA, Button 1 or Note 60. A single character means itself. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Down** | switch | On while it is held. |
| **Pressed** | event | Fires when it goes down. Once, however long it is held. |
| **Released** | event | Fires when it comes up. |
| **Value** | number | 0 to 1: a key, a trigger, a knob, how hard a note was struck. A stick goes from -1 to 1. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Switch on Try keys, above, and press Space: the strip flashes. Then click KeyIn, then Choose, and press another key.

Also found by: key, keyboard, button, press, box, big button, arcade, barcode, scanner, reader, code, card, gamepad, joystick, stick, trigger, midi, note, knob, fader, pad, input, device, barcode reader, barcode scanner, button box, buzzer, arcade button, keypress, key pressed, rfid card, game controller, xbox, playstation, thumbstick, midi controller, midi keyboard, launchpad.

### WebSocketReceiver

Hears one value from a small board or a program, such as {"distance": 12.3}. The device connects to this PC, or this PC to it: that is in the room.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Enabled** (More) | switch | on | Off: it hears nothing, and keeps its last value. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Device** | text | empty |  | Who sends. It is one of the devices of the room, on the page Outputs. |
| **Name** | text | value |  | The name in the message: distance for {"distance": 12.3}. A message without a name is called value. |
| **Kind** | choice | Number | Number, Switch, Text, List, Event | What comes. Event: only that it came, such as a button that is pressed. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | number | The last value that came. It stays until the next one. |
| **Received** | event | Fires for each message, also when the value is the same. |
| **Connected** | switch | On while the device is there. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** The strip follows the sensor. Then click WebSocketReceiver and write another Name, such as light: it hears nothing now, and the strip stands still.

Also found by: websocket, web socket, ws, wifi, receive, message, sensor, arduino, esp32, esp8266, microcontroller, distance, button, potentiometer, input, external, device, iot.

### OSCReceiver

Hears one OSC address from a device or another program, such as /sensor/distance. The device and its port are in the room, and several nodes share one.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Enabled** (More) | switch | on | Off: it hears nothing, and keeps its last value. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Device** | text | empty |  | Who sends. It is one of the devices of the room, on the page Outputs. |
| **Address** | text | /value |  | The OSC address it listens to, such as /sensor/distance. |
| **Kind** | choice | Number | Number, Text, List | What comes. Number takes the first one of several; List takes them all. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | number | The last value that came. It stays until the next one. |
| **Received** | event | Fires for each message, also when the value is the same. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** The strip follows the fader. Then click the sender and change its Address to /fader/2: the receiver still listens to /fader/1, so the strip stands still.

Also found by: osc, open sound control, udp, wifi, receive, message, sensor, arduino, esp32, esp8266, touchdesigner, max msp, puredata, qlab, ableton, console, phone, touchosc, remote, input, external, device.

### Idle

Tells when nobody has used the table for some time, to go back to the start. What only lies still does not count; during a film, hold the time with Busy. People are not heard: wire People.Count, through a Threshold, to Somebody.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Busy** | switch | off | While it is on, the time does not begin, such as during a film. Afterwards all of it counts. It wakes nobody. |
| **Somebody** (More) | switch | off | While it is on, the piece is used. For people on a floor or hands on a wall: People.Count, through a Threshold. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Seconds** | number | 60 s | 0.1 s or more | How long nobody must touch the table or move a puck. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Active** | switch | On while somebody uses the table. |
| **Since** | number, in seconds | The time since somebody used it. |
| **Goes Idle** | event | Fires once, when nobody has used it for that long. |
| **Goes Active** | event | Fires when somebody comes back. |

**Try this (F1):** Do not touch the table for 3 seconds: the strip gets cold. Then touch it.

Also found by: nobody, not touched, waiting, attract, asleep, inactive, screensaver, nobody there.

## Tracking

Who walks there, and whose hand is on the wall.

- **Who is there:** People, Hands, Person
- **What they do:** TriggerZone
- **To see:** TrackingPicture

### People

Where people are on a floor, or hands on a wall: from a sensor, or simulated on the page Controls, People. First come, first in each list. Places are units of the picture (0, 0 is the middle, 1000 high, y down) unless Units says Millimetres.

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Where** | text | empty |  | Which floor or wall: the name of an area of the room. A wall for hands gives one for each hand. Empty: the first floor. |
| **Units** (More) | choice | Picture | Picture, Millimetres | Picture: from the middle, 1000 high, for a Renderer. Millimetres: on the floor or wall, from its middle. |
| **Most** (More) | number | 30 | 1 to 100 | More people than this are left out. Those who came first stay. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Count** | number | How many people, or hands, are there. |
| **Points** | point, or a list, in mm | Where each one is, as Units says. |
| **Ids** | number, or a list | A number for each one, for Key of a ForEach. It stays with them, and no other one gets it in this visit. |
| **Entered** | event | Fires when somebody comes, and carries the place. Not for those who are there at the start. |
| **Left** | event | Fires when somebody goes, and carries the last place. |
| **Speed** (More) | number, or a list, in m/s | How fast each one walks, in metres a second. |
| **Direction** (More) | number, or a list, in degrees | Where each one walks to: 0 is up, 90 is to the right. Who stands still keeps the last one. |
| **Duration** (More) | number, or a list, in seconds | How long each one has been there. |
| **Size** (More) | number, or a list | How wide each one is, in the unit of Points. 0: the sensor does not tell. |
| **Transforms** (More) | transform, or a list | The place of each one, turned the way they walk. For Transform of a shape, a model or a Group. |
| **Running** (More) | switch | On while something tells where people are. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Click on the floor: somebody stands there, and gets a circle. Pull them: they walk.

| More help patches | Try this |
| --- | --- |
| **People: an arrow that walks along** | Watch each arrow: its tip goes where the walker goes. Then click Polygon and set Smooth to 1. |

Also found by: hand, wall, touch wall, person, visitor, walk, crowd, audience, body, position, lidar, tracking, sensor, presence, detect, motion, how many, blob, interactive floor, floor projection, person tracking, people tracking, floor sensor, laser scanner, footsteps, footprints, somebody comes, who is there, head count.

### Hands

Tells where hands are on a wall that a sensor watches. Each dot is one hand. To press things, take Touches.

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Where** | text | empty |  | Which wall: the name of an area of the room. Empty: the first wall for hands. |
| **Units** (More) | choice | Picture | Picture, Millimetres | Picture: from the middle, 1000 high, for a Renderer. Millimetres: on the wall, from its middle. |
| **Most** (More) | number | 10 | 1 to 100 | More hands than this are left out. Those who came first stay. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Count** | number | How many hands are on the wall. 0: none. |
| **Points** | point, or a list, in mm | Where each hand is, as Units says. Empty when there is none. |
| **Ids** | number, or a list | A number for each hand, for Key of a ForEach. It stays with the hand, and no other one gets it in this visit. |
| **Comes** | event | Fires when a hand comes, and carries the place. Not for those that are there at the start. |
| **Goes** | event | Fires when a hand goes, and carries its last place. |
| **Duration** (More) | number, or a list, in seconds | How long each hand has been there. |
| **Running** (More) | switch | On while something tells about the wall. Off: nobody knows where hands are. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Press on the picture of the wall and pull: a light follows your hand. Then click Circle and set Radius to 150.

Also found by: hand, wall, touch wall, lidar, position, where are hands, palm, reach.

### Person

One person who keeps their place while others come and go, or the nearest one. Choose: by Place (0, 1, 2), by Number (as Ids of People), or whoever is nearest to At. For all of them: People.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Place** | number, or a list | 0 | 0 or more | 0 is the first place. Who comes takes the lowest free one and keeps it. A list, such as 0 and 1, gives several. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Where** | text | empty |  | Which floor or wall: the name of an area of the room. On a wall it is one hand. Empty: the first floor. |
| **Choose** | choice | Place | Place, Number, Nearest | Place: kept from coming to going, from 0. Number: as Ids of People. Nearest: whoever is closest to At. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Here** | switch, or a list | On while this person is there. When off, the other outputs keep their last value. |
| **At** | point, or a list | Where they are, in the picture: from the middle, 1000 high. It stays when they have gone. |
| **Transform** | transform, or a list | Their place, turned the way they walk. For Transform of a shape, a model or a Group. |
| **Comes** | event | Fires when they come, and carries the place. Not for who is there at the start. |
| **Goes** | event | Fires when they go, and carries the last place. |
| **Direction** (More) | number, or a list, in degrees | Where they walk to: 0 is up, 90 is to the right. 0 on a wall. Who stands still keeps the last one. |
| **Speed** (More) | number, or a list, in m/s | How fast they walk, in metres a second. |
| **Duration** (More) | number, or a list, in seconds | How long they have been there. |
| **Number** (More) | number, or a list | Their number in this visit, as in Ids of People. 0: nobody has been there yet. |
| **Distance** (More) | number, or a list | With Nearest: how far they are from At, in the units of the picture. Else 0. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Add two people on the floor. Take the first one away: the other light does not jump to their place.

| More help patches | Try this |
| --- | --- |
| **Person: a lamp follows the nearest** | Watch the lamp go to whoever is nearest to the middle. Then set Reach to 200. |

Also found by: one person, player, player 1, slot, index, follow, nearest person, closest visitor, spotlight, somebody, visitor.

### TriggerZone

A place on the floor or wall: is somebody there, how many, how long? Needs no wire. At, Width and Height are units of the picture (1000 high), not mm. "Nobody for 10 s": Empty For 10, output Long Empty. Many places: HitZone.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **At** | point, or a list | 0, 0 |  | The middle of the zone. 0, 0 is the middle of the picture, 1000 high. |
| **Width** | number | 400 | 0 or more | How wide the zone is. For a circle, all across. |
| **Height** | number | 400 | 0 or more | How high the zone is. |
| **Stay For** | number | 5 s | 0 to 3600 s | After so long with somebody inside, Stays is on. 0: at once. |
| **Empty For** | number | 5 s | 0 to 3600 s | After so long with nobody inside, Long Empty is on. 0: at once. |
| **People Needed** (More) | number | 1 | 1 to 100 | So many must be inside, or it counts as empty. |
| **In After** (More) | number | 0.2 s | 0 to 60 s | How long they must be inside before it counts. 0: at once. |
| **Out After** (More) | number | 0.5 s | 0 to 60 s | A gap shorter than this does not end it. 0: it ends at once. |
| **Enabled** (More) | switch | on |  | Off: nobody is asked, and all switches are off, also Empty. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Where** | text | empty |  | Which floor or wall: the name of an area of the room. On a wall it counts hands. Empty: the first floor. |
| **Shape** | choice | Rectangle | Rectangle, Circle | The form of the zone. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **Inside** | switch |  | On while enough are in the zone. |
| **Count** | number | 0 or more | How many are in the zone now, without waiting. |
| **Comes** | event |  | Fires when Inside goes on. Not for who is there at the start. |
| **Goes** | event |  | Fires when Inside goes off. |
| **Stays** | switch |  | On when somebody has been inside for Stay For. |
| **Long Empty** | switch |  | On when nobody has been inside for Empty For. |
| **Empty** (More) | switch |  | On while Inside is off. |
| **Time** (More) | number, in seconds | 0 s or more | How long it has been occupied. 0 when empty. |
| **Empty Time** (More) | number, in seconds | 0 s or more | How long it has been empty. 0 when occupied. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Click in the middle of the floor: somebody stands there, and the plate lights up. Then set Width to 900.

| More help patches | Try this |
| --- | --- |
| **All zones, any zone** | Put somebody left of the middle: the small dot comes. Put one in each of the three places: the big one comes. |
| **Nobody for a while: back to the start** | Click in the middle of the floor: it gets warm. Take everybody away: soon it is cold again. Then set Empty For to 8. |

Also found by: zone, zones, trigger, area, occupied, empty, dwell, enter, exit, leave, door, stand here, how long, how many, at least, presence, step on, stay, stays, spot, place on the floor, place floor, somebody at the door, same place, standing still, nobody for a while.

### TrackingPicture

A finished picture of everybody a sensor sees. Each has a dot in a colour of their own, a tail, and an arrow for the way they walk.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Behind** | picture | nothing |  | A picture or a film behind the dots. It fills the height, in the middle. Nothing wired: one sees through. |
| **Radius** | number | 40 | 0 or more | How large a dot is, from its middle to its edge: its size. The picture is 1000 high. |
| **Seconds** | number | 1.2 s | 0 to 60 s | How long the tail is, as the time it shows. 0: no tail. |
| **Colour** | colour, or a list | white |  | The colour of all of them, when Colours is One for all. |
| **Opacity** (More) | number | 1 | 0 to 1 | 1 covers, 0 is not seen. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Where** | text | empty |  | The name of a floor or wall of the room. Empty: the first floor. A wall for hands: a dot for each hand, no arrows. |
| **Colours** | choice | One for each | One for each, One for all | One for each: everybody has a colour of their own, which stays with them. One for all: the input Colour. |
| **Numbers** | switch | off |  | On: the number of each one stands above their dot. |
| **Arrow** | switch | on |  | On: a white arrow in each dot shows the way, only while somebody walks. |
| **Size** | choice | As the screen | As the screen, Own | As the screen: as large as the screen it goes to. Own: Width and Height count. |
| **Width** | number | 1920 px | 16 to 4096 px | How wide the picture is. |
| **Height** | number | 1080 px | 16 to 4096 px | How high the picture is. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | Everybody, their tails and what is Behind. |

**Try this (F1):** Click on the floor to add people, and pull one of them. Then switch Numbers on, and set Seconds to 3.

Also found by: blobs, dots, markers, trail, comet, tail, tracking, view, show, people, visualise, debug, ids, floor, wall, hands, footsteps, walk, steps on the floor, interactive floor.

## Interface

What they press, turn and read.

- **Press:** Button, RadialMenu, ButtonRing, Toggle, Carousel
- **Set a value:** Dial, ArcSlider, StepRing, TimeRing, XYPad
- **Show:** Label, Card, Picture, ArcLabel, Gauge, Countdown, Badges
- **Page:** PuckPage, Group

### Button

A button in a puck UI, or in a block: then it lies on the table while the block plays. A tap fires Pressed. To keep it bright after the tap, wire Lit.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Lit** (More) | switch | off | On: it is bright, to show that it is chosen. |
| **Text** (More) | text | empty | The words on it. No wire: the name of the node. An empty text from a wire hides the button. |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Place** | point | 0, 0 mm |  | Its middle, from the middle of the puck; in a block from the top left corner of the table. 0, 0 finds a free place. |
| **Size** | number | 22 mm | 8 to 300 mm | How high it is. |
| **Shape** | choice | Pill | Pill, Round, Square | The form of the button. |
| **Colour** | colour | white |  | The colour of the button. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Pressed** | event | Fires when a finger is lifted from it. |

**Try this (F1):** Press Go. The gauge fills. Press again before it is full: it begins again.

Also found by: tap, touch, click, bang, press, trigger.

### RadialMenu

A menu around the puck, cut into slices. A tap on a slice chooses it.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |
| **Words** (More) | text, or a list; several wires | empty | Other words for the items, one on each line, for a second language. The outputs keep the names in Items. Empty: the items. |
| **Chosen Colour** (More) | colour | nothing | The surface of the chosen one. Nothing: Colour. |
| **Button Colour** (More) | colour | nothing | The surface of the others. Nothing: the one of the Style. Letters and icons turn black or white on it. |
| **Choose** (More) | text or number | empty | The logic chooses an item, or its number. 0 or empty: none. It counts when it changes, so a finger may choose after it. |
| **Let Go** (More) | event |  | Chooses none. |
| **Possible** (More) | text, or a list | empty | The items that are possible now, by name. The others are faint and cannot be tapped. Empty: all. An empty list: none. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Items** | text | Start, Films, Quiz |  | What one can choose, one on each line, 2 to 8. Each gets an event output with its name. |
| **Channel** | text | empty |  | The chosen item is written here, and the item that stands here is lit. |
| **Size** | number | 0 mm | 0 to 600 mm | How wide the ring is. 0 is the usual width. |
| **Distance** (More) | number | 0 mm | 0 to 300 mm | From the middle of the puck to its near edge. 0 is the first free ring. |
| **Span** | number | 360° | 60 to 360° | How much of the circle it takes. 360 is the whole circle. |
| **Tap** | choice | Press | Press, Choose, Choose or let go | Press: an event. Choose: the tapped one stays chosen, also without a channel. Or let go: tapped again, none is chosen. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Start** | event | Fires when this item is tapped. |
| **Films** | event | Fires when this item is tapped. |
| **Quiz** | event | Fires when this item is tapped. |
| **Chosen** (More) | text | The item that is chosen. Empty: none. |
| **Chosen Number** (More) | number | Its place in the list, 1 for the first. 0: none is chosen. |
| **Changed** (More) | event | Fires when another one is chosen, or none, whoever did it. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Tap a slice. It stays lit, and the text above the ring says which one it is.

Also found by: choose, choice, menu, items, topics, radial, circular, pie, slices, ring, segments, choices.

### ButtonRing

Round buttons on a ring around the puck, each with an icon and a word. A tap chooses one.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |
| **Words** (More) | text, or a list; several wires | empty | Other words for the items, one on each line, for a second language. The outputs keep the names in Items. Empty: the items. |
| **Chosen Colour** (More) | colour | nothing | The surface of the chosen one. Nothing: Colour. |
| **Button Colour** (More) | colour | nothing | The surface of the others. Nothing: the one of the Style. Letters and icons turn black or white on it. |
| **Choose** (More) | text or number | empty | The logic chooses an item, or its number. 0 or empty: none. It counts when it changes, so a finger may choose after it. |
| **Let Go** (More) | event |  | Chooses none. |
| **Possible** (More) | text, or a list | empty | The items that are possible now, by name. The others are faint and cannot be tapped. Empty: all. An empty list: none. |
| **Later** (More) | text, or a list | empty | Those possible at another time, as Later of Relations. They get a small sign and can be tapped. |
| **Later Sign** (More) | text | Clock | The small sign of those in Later: Clock or another sign of Icon 1, a file, or an SVG path. |
| **Things** (More) | text, or a list | empty | The names of the buttons, as a list from a wire, 8 at most, instead of Items. Near the reader they stand from left to right. |
| **Icons** (More) | text, or a list | empty | For Things, one on each line: name = Play, or a file, or an SVG path. The signs are those of Icon 1. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Items** | text | Start, Films, Quiz |  | What one can choose, one on each line, 2 to 8. Each gets an event output with its name. |
| **Channel** | text | empty |  | The chosen item is written here, and the item that stands here is lit. |
| **Size** | number | 0 mm | 0 to 600 mm | How wide the ring is. 0 is the usual width. |
| **Distance** (More) | number | 0 mm | 0 to 300 mm | From the middle of the puck to its near edge. 0 is the first free ring. |
| **Tap** | choice | Press | Press, Choose, Choose or let go | Press: an event. Choose: the tapped one stays chosen, also without a channel. Or let go: tapped again, none is chosen. |
| **Button Size** (More) | number | 0 mm | 0 to 80 mm | How wide one button is. 0 is the usual size, about 29. |
| **Angle** (More) | number | 0° | -360 to 360° | Where the first button stands, or the middle of a part of the ring. 0 is away from the reader, 90 is to the right. |
| **Span** (More) | number | 360° | 30 to 360° | How much of the circle the buttons take. 360 is the whole circle. |
| **Turn With Puck** (More) | switch | off |  | On: the buttons go round with the puck, and their words stay upright. At the edge of the table they stand still. |
| **Words At** (More) | choice | Under | Under, Inside, Nowhere | Where the word stands on a button with an icon. Nowhere: only the icon. |
| **Rim** (More) | number | 0 mm | 0 to 6 mm | How thick the line around each button is, in the Colour. 0: as the Style has it. |
| **Not Possible** (More) | choice | Faint | Faint, Left out | Faint: it is seen and dead. Left out: only buttons that lead somewhere are there. |
| **Icon 1** | choice | None | None, Play, Pause, Film, Picture, Music, Question, Info, Map, Clock, Star, Heart, Home, Back, Next, Check, Close, Book, Globe, Light, Speech, Person | The sign on this button. None: its name. |
| **Icon File 1** (More) | content | nothing |  | An SVG drawing of the project in place of the sign. It gets the colour of the button; only its shape counts. |
| **Icon Path 1** (More) | text | empty |  | The text of an SVG path in place of the sign. Closed shapes are filled, open lines are drawn. |
| **Icon 2** | choice | None | None, Play, Pause, Film, Picture, Music, Question, Info, Map, Clock, Star, Heart, Home, Back, Next, Check, Close, Book, Globe, Light, Speech, Person | The sign on this button. None: its name. |
| **Icon File 2** (More) | content | nothing |  | An SVG drawing of the project in place of the sign. It gets the colour of the button; only its shape counts. |
| **Icon Path 2** (More) | text | empty |  | The text of an SVG path in place of the sign. Closed shapes are filled, open lines are drawn. |
| **Icon 3** | choice | None | None, Play, Pause, Film, Picture, Music, Question, Info, Map, Clock, Star, Heart, Home, Back, Next, Check, Close, Book, Globe, Light, Speech, Person | The sign on this button. None: its name. |
| **Icon File 3** (More) | content | nothing |  | An SVG drawing of the project in place of the sign. It gets the colour of the button; only its shape counts. |
| **Icon Path 3** (More) | text | empty |  | The text of an SVG path in place of the sign. Closed shapes are filled, open lines are drawn. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Start** | event | Fires when this item is tapped. |
| **Films** | event | Fires when this item is tapped. |
| **Quiz** | event | Fires when this item is tapped. |
| **Chosen** (More) | text | The item that is chosen. Empty: none. |
| **Chosen Number** (More) | number | Its place in the list, 1 for the first. 0: none is chosen. |
| **Changed** (More) | event | Fires when another one is chosen, or none, whoever did it. |
| **Tapped** (More) | event | With Things: fires when a button is tapped, before Chosen changes. The buttons of Items have an output each. |
| **Later Chosen** (More) | event | Fires when one of Later is chosen: the piece can say when, or change the time. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Tap Wind: it stays lit, and the text says it. Tap it again: none is chosen. Then tap Français: the words change.

Also found by: choose, choice, menu, items, topics, radial, circular, round buttons, icons, ring, svg, radio, select, tabs.

### Toggle

A switch with its name beside it. A tap turns its channel on or off.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
| **Text** (More) | text | empty | The words on it. Empty: the name of the node. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Channel** | text | empty |  | The channel that it writes and shows. |
| **Place** | point | 0, 0 mm |  | Its middle, from the middle of the puck. X goes right, Y down. 0, 0 finds a free place. |
| **Size** | number | 20 mm | 18 to 80 mm | How high it is. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **On** | switch | On while the channel is on. |

**Try this (F1):** Tap the switch: the lamp gets bright, slowly. Tap again: it goes out.

Also found by: switch, on off, yes no, checkbox, tick.

### Carousel

Cards around the puck. Turning the puck brings the next card to the front and chooses it. A tap on the front card fires its event.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |
| **Words** (More) | text, or a list; several wires | empty | Other words for the items, one on each line, for a second language. The outputs keep the names in Items. Empty: the items. |
| **Things** (More) | text, or a list | empty | What one can choose, as a list from a wire, 60 at most. It takes the place of Items. An empty list: nothing. |
| **Pictures** (More) | text, or a list | empty | The files for Things, one on each line. With "name = file" each finds its thing wherever that stands. |
| **Turn Sign** (More) | switch | off | On: an arc with two arrows beside the puck says that one can turn it. Turn it off after the first turn. |
| **Chosen Colour** (More) | colour | nothing | The surface of the card in front. The others then stand back a little. Nothing: all are alike. |
| **Button Colour** (More) | colour | nothing | The surface of the others, and without Chosen Colour of all. Nothing: the one of the Style. |
| **Choose** (More) | text or number | empty | The logic brings a card to the front, by its name or its number. It counts when it changes. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Items** | text | Start, Films, Quiz |  | What one can choose, one on each line, 2 to 8. Each gets an event output with its name. |
| **Channel** | text | empty |  | The chosen item is written here, and the item that stands here is lit. |
| **Size** | number | 0 mm | 0 to 600 mm | How wide the ring is. 0 is the usual width. |
| **Distance** (More) | number | 0 mm | 0 to 300 mm | From the middle of the puck to its near edge. 0 is the first free ring. |
| **Look** (More) | choice | Cards | Cards, Round | Cards: a picture with its name, or a name. Round: only the picture; its name where there is none. |
| **Card Size** (More) | number | 0 mm | 0 to 200 mm | How wide the front card is. 0 is the usual size: about 60. The others are smaller. |
| **Angle** (More) | number | 0° | -360 to 360° | Where the front card stands. 0 is away from the reader, 90 is to the right, 180 is near the reader. |
| **Span** (More) | number | 0° | 0 to 360° | How much of the circle the cards take: more of it shows more of them. 0 is one on each side. |
| **Rim** (More) | number | 0 mm | 0 to 6 mm | How thick the line around the front one is. Only for Round. 0: the usual one, 1.8. |
| **Picture 1** (More) | content | nothing |  | The image on this card. Nothing: only its name. |
| **Picture 2** (More) | content | nothing |  | The image on this card. Nothing: only its name. |
| **Picture 3** (More) | content | nothing |  | The image on this card. Nothing: only its name. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **Start** | event |  | Fires when this item is tapped. |
| **Films** | event |  | Fires when this item is tapped. |
| **Quiz** | event |  | Fires when this item is tapped. |
| **Chosen** (More) | text |  | The item that is chosen. Empty: none. |
| **Between** (More) | number | -1 to 1 | How far the puck is turned to the next card: 0 is on a card, 1 and -1 are the next ones. |
| **Chosen Number** (More) | number |  | Its place in the list, 1 for the first. 0: there is none. |
| **Changed** (More) | event |  | Fires when another card is in front, whoever did it. |
| **Tapped** (More) | event |  | With Things: fires when the front card is tapped. The cards of Items have an output each. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Turn the puck. The next card comes to the front, and the text below says its name.

Also found by: choose, choice, menu, items, topics, turn, cards, gallery, browse, slides, pictures, wheel.

### Dial

A ring or a line around a puck that changes a number. A finger moves along it; or set Turned By to The puck, and turning the puck changes it too. Choose the channel that keeps this number.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
| **Text** (More) | text | empty | The words beside the number. No wire: the name of the node. An empty text from a wire: no words. |
| **Show Text** (More) | switch | on | Off: only the number, without words. |
| **Lowest** (More) | number | 0 | The number that one reads at the beginning. Lowest and Highest both 0: the value of the channel. |
| **Highest** (More) | number | 0 | The number that one reads at the end. The channel keeps its own value. |
| **Unit** (More) | text | empty | What stands behind the number, such as % or m. Empty: that of the channel, if the number is its value. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Channel** | text | empty |  | The channel that the dial changes. |
| **Look** | choice | Ring | Ring, Slider | Ring stands around the puck. Slider is a line with a Place of its own. |
| **Turned By** | choice | A finger | A finger, The puck | The puck: turning it changes the value too, one whole turn from Min to Max. A finger: only a finger on the dial does. |
| **Place** | point | 0, 0 mm |  | Its middle, from the middle of the puck. X goes right, Y down. 0, 0 finds a free place. |
| **Size** | number | 0 mm | 0 to 600 mm | How wide the ring is, or how long the slider is. 0 is the usual size. |
| **Min** | number | 0 |  | The lowest value. Min and Max both 0: the limits of the channel. |
| **Max** | number | 0 |  | The highest value. Min and Max both 0: the limits of the channel. |
| **Decimals** (More) | choice | Automatic | Automatic, 0, 1, 2, 3 | How many digits stand after the point. Automatic: more of them when the way is short. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | number | The value in the channel. |

**Try this (F1):** Pull the knob around the puck with one finger. The gauge shows the same value.

Also found by: turn, slider, hour, knob, fader.

### ArcSlider

A slider on a part of a ring around the puck, for one finger. It changes the number in its channel.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
| **Text** (More) | text | empty | The words on it. Empty: the name of the node. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Channel** | text | empty |  | The channel that it writes and shows. |
| **Size** | number | 0 mm | 0 to 600 mm | How wide the ring is. 0 is the usual width. |
| **Min** | number | 0 |  | The lowest value. Min and Max both 0: the limits of the channel. |
| **Max** | number | 0 |  | The highest value. Min and Max both 0: the limits of the channel. |
| **Middle** | number | 90° | -360 to 360° | Where its middle stands: 0 is away from the reader, 90 is to the right. |
| **Span** | number | 120° | 60 to 300° | How long it is, as a part of the circle. 360 would be all of it. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | number | The value in the channel. |

**Try this (F1):** Pull the knob with one finger. The lamp goes from blue to orange.

Also found by: turn, slider, arc, radial, circular, volume.

### StepRing

A ring with notches, one for each value. Turn the puck, or tap a notch. It changes the number in its channel.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
| **Text** (More) | text | empty | The words on it. Empty: the name of the node. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Channel** | text | empty |  | The channel that it writes and shows. |
| **Size** | number | 0 mm | 0 to 600 mm | How wide the ring is. 0 is the usual width. |
| **Min** | number | 0 |  | The lowest value. Min and Max both 0: the limits of the channel. |
| **Max** | number | 0 |  | The highest value. Min and Max both 0: the limits of the channel. |
| **Steps** | number | 5 | 2 to 12 | How many notches it has. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **Value** | number |  | The value in the channel. |
| **Between** (More) | number | -1 to 1 | How far the puck is turned to the next notch: 0 is on a notch, 1 and -1 are the next ones. |

**Try this (F1):** Turn the puck. It goes from notch to notch, and each one lights one more dot.

Also found by: turn, notches, steps, radial, circular, level, detent.

### TimeRing

A time line around the puck. Turning the puck goes along it, and it holds at each mark. A tap on Play lets it run by itself. It changes the number in its channel.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
| **Text** (More) | text | empty | The words on it. Empty: the name of the node. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |
| **Marks** | text, or a list; several wires | empty | One on each line: its number and its words, like "12 One year". The puck holds there. A list of numbers is good too. |
| **Reads** (More) | text | empty | What one reads instead of the number, like a year. Empty: the number of the channel. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Channel** | text | empty |  | The channel that it writes and shows. |
| **Size** | number | 0 mm | 0 to 600 mm | How wide the ring is. 0 is the usual width. |
| **Min** | number | 0 |  | The lowest value. Min and Max both 0: the limits of the channel. |
| **Max** | number | 0 |  | The highest value. Min and Max both 0: the limits of the channel. |
| **Turns** | number | 1 | 0.25 to 10 | How many whole turns of the puck go from the lowest value to the highest one. |
| **Magnet** (More) | number | 12° | 0 to 45° | How far before a mark the puck is caught, in degrees of turning. 0: nowhere. |
| **Plays** | choice | By a tap | By a tap, When it is put down, Never | When it runs by itself, slowly to the end. Turning the puck stops it at once. |
| **Seconds** | number | 20 s | 1 to 600 s | How long it takes from the lowest value to the highest one when it runs by itself. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **Value** | number |  | The value in the channel. |
| **Mark** | text |  | The words of the last mark that it has come to. Empty: none yet, or a mark without words. |
| **Mark Number** (More) | number |  | The place of that mark, 1 for the first. 0: none yet. |
| **Reached** (More) | event |  | Fires at each mark that it comes to, forwards and back. It carries the words of the mark. |
| **Playing** (More) | switch |  | On while it runs by itself. |
| **Between** (More) | number | -1 to 1 | How far the puck is turned on past an end: 0 is not at all. |

**Try this (F1):** Turn the puck. It holds at each mark, and the text says which one. Then tap the sign Play and let go.

Also found by: turn, timeline, time line, years, months, history, scrub, grow, marks, play, radial.

### XYPad

A field for one finger that changes two values at once: X and Y.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
| **Text** (More) | text | empty | The words on it. Empty: the name of the node. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Channel** | text | empty |  | The channel that it writes: a point, X and Y together. |
| **Place** | point | 0, 0 mm |  | Its middle, from the middle of the puck. X goes right, Y down. 0, 0 finds a free place. |
| **Size** | number | 60 mm | 40 to 200 mm | How wide and how high it is. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **X** | number | From 0 at the left to 1 at the right. |
| **Y** | number | From 0 at the bottom to 1 at the top. |

**Try this (F1):** Pull the knob to the right, then up. One gauge follows each way.

Also found by: pad, two values, joystick, position, drag.

### Label

Words in a puck UI. They show the text that arrives, or else the name of the node.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Text** | text | empty | The words. Empty: the name of the node. |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Place** | point | 0, 0 mm |  | Its middle, from the middle of the puck. X goes right, Y down. 0, 0 finds a free place. |
| **Size** | number | 10 mm | 2 to 100 mm | How high the letters are. |
| **Colour** | colour | white |  | The colour of the letters. |
| **Plate** | switch | off |  | On: a dark surface behind the words, so that one can read them on a bright picture. |

**Try this (F1):** Tap Next. The words above the puck change.

Also found by: text, title, words, write.

### Card

A card to read: a title, a text and perhaps an image. It grows with its text.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Title** (More) | text | empty | The words at the top. Empty: the name of the node. |
| **Text** | text | empty | What one reads below the title. |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **File** (More) | content | nothing |  | An image at the left. Nothing: only the text. |
| **Place** | point | 0, 0 mm |  | Its middle, from the middle of the puck. X goes right, Y down. 0, 0 finds a free place. |
| **Size** | number | 104 mm | 50 to 300 mm | How wide the text is. |
| **Align** | choice | Left | Left, Centre | Where each line begins. |
| **Title Letters** (More) | number | 0 mm | 0 to 40 mm | How high the capitals of the title are. 0 is the usual size, about 7. |
| **Text Letters** (More) | number | 0 mm | 0 to 40 mm | How high the capitals of the text are. 0 is the usual size, about 5. |
| **Look** (More) | choice | As the page | As the page, Light, Dark | Light: dark letters on paper. Dark: white letters on black. Both also when the page looks otherwise. |
| **Side** (More) | choice | Automatic | Automatic, Right, Left, Above, Below | Where it stands, seen by the reader. Without room there it goes to another side. A Place of its own counts more. |
| **Distance** (More) | number | 0 mm | 0 to 300 mm | How far from the middle of the puck it begins. 0 is as near as it can. |

**Try this (F1):** Tap the switch: the card speaks another language. Tap it again: it is as before.

Also found by: text, story, picture, title, information, read.

### Picture

An image of the project in a puck UI. It is never cut.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **File** | content | nothing |  | The image. It must be in the project. |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Place** | point | 0, 0 mm |  | Its middle, from the middle of the puck. X goes right, Y down. 0, 0 finds a free place. |
| **Size** | number | 50 mm | 5 to 600 mm | Its longer side. |

**Try this (F1):** Turn the puck a little to the right. The moon appears. Turn it back: it goes.

Also found by: image, photo, logo, icon, jpg, png.

### ArcLabel

Words that run along a ring around the puck. They show the text that arrives, or else the name of the node.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Text** | text | empty | The words. Empty: the name of the node. |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Size** | number | 10 mm | 5 to 40 mm | How high the letters are. |
| **Distance** (More) | number | 0 mm | 0 to 300 mm | From the middle of the puck to its near edge. 0 is the first free ring. |
| **Side** | choice | Top | Top, Bottom | Above or below the puck. |

**Try this (F1):** Watch: every two seconds there is another word. Then click Says and set Side to Bottom.

Also found by: text, title, round text, curved, along the ring, circular.

### Gauge

Shows a value as an arc and a number.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Value** | number | 0 | The number to show. |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Text** (More) | text | empty | The words on it. Empty: the name of the node. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Look** | choice | Ring | Ring, Round | Ring stands around the puck. Round has a Place of its own. |
| **Place** | point | 0, 0 mm |  | Its middle, from the middle of the puck. X goes right, Y down. 0, 0 finds a free place. |
| **Size** | number | 0 mm | 0 to 600 mm | How wide the ring is, or how large the round one is. 0 is the usual size. |
| **Min** | number | 0 |  | The number where the arc is empty. |
| **Max** | number | 1 |  | The number where the arc is full. |

**Try this (F1):** Watch both gauges move with the same wave. Then click Ring and set Look to Round.

Also found by: meter, level, progress, show a value, arc, radial, circular.

### Countdown

A ring that empties, to show how much time is left. It does not count: an Animator does that.

It stands only inside a puck UI.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Done** | number | 0 | 0 to 1 | 0 is a full ring, 1 is an empty one. Wire the Value of an Animator here. |
| **Show** (More) | switch | on |  | Off: it is not there, and nobody can touch it. |
| **Text** (More) | text | empty |  | The words on it. Empty: the name of the node. |
| **Colour** (More) | colour | nothing |  | Its own colour. Nothing: the colour of the PuckPage. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Look** | choice | Ring | Ring, Round | Ring stands around the puck. Round has a Place of its own. |
| **Place** | point | 0, 0 mm |  | Its middle, from the middle of the puck. X goes right, Y down. 0, 0 finds a free place. |
| **Size** | number | 0 mm | 0 to 600 mm | How wide the ring is, or how large the round one is. 0 is the usual size. |
| **Seconds** | number | 30 s | 0 s or more | The whole time, for the number in it. 0 shows no number. |

**Try this (F1):** Press Start. The ring gets empty in ten seconds. Press again to begin again.

Also found by: timer, time left, clock, ring, radial, circular.

### Badges

Shows how many of a few things are done, like 3 of 4.

It stands only inside a puck UI.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Done** | number | 0 | 0 or more | How many are done. |
| **Show** (More) | switch | on |  | Off: it is not there, and nobody can touch it. |
| **Text** (More) | text | empty |  | The words on it. Empty: the name of the node. |
| **Colour** (More) | colour | nothing |  | Its own colour. Nothing: the colour of the PuckPage. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Of** | number | 4 | 1 to 8 | How many there are. |
| **Place** | point | 0, 0 mm |  | Its middle, from the middle of the puck. X goes right, Y down. 0, 0 finds a free place. |
| **Size** | number | 14 mm | 8 to 60 mm | How large each one is. |

**Try this (F1):** Press Found one, four times. Each press fills one more dot.

Also found by: progress, done, collected, points, steps, score.

### PuckPage

Shows one page of the puck UI: all widgets that have its name in On Page. A number at the end may be missing: for "Film 2" it also finds the page "Film".

It stands only inside a puck UI.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Page** | text | empty |  | The name of the page to show. Empty: nothing is shown. |
| **Glass** (More) | number | 0 mm | 0 to 400 mm | A half dark disc under the whole page, so far from the middle. It grows when a ring needs more room. 0: none. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Faces** | choice | Nearest side | Nearest side, Nearest side, not north, South, West, North, East, As placed, Turns with the puck | Where the reader stands. South: the lower edge. Nearest side: as the puck comes down. With the puck: without a Dial. |
| **Colour** | colour | white |  | The colour of everything on the page that has no colour of its own. |
| **Style** | choice | Line | Line, Solid, Glass, Soft | How everything on the page is drawn. |
| **Otherwise** (More) | text | empty |  | The page for a name that is not there. Empty: nothing is shown. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Puck UI** | picture | The page, for the Table. |

**Try this (F1):** Press More. The other page comes. Press Back to return.

Also found by: page, menu, upright, south, facing, side, pages.

### Group [Interface]

Arranges buttons, words and other widgets of a puck UI, in a ring, an arc, a row or a stack. It holds each widget that names it in its setting In, in their order on the patch from top to bottom.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: all of them are gone. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Layout** | choice | Ring | Ring, Arc, Row, Stack, Free | Ring: around the puck. Arc: on a part of it. Row, Stack: in a line. Free: each at its own Place. |
| **Place** | point | 0, 0 mm |  | Its middle, from the middle of the puck. X goes right, Y down. 0, 0 finds a free place. |
| **Distance** | number | 0 mm | 0 to 400 mm | From the puck to them. 0 is as near as they can. |
| **Angle** | number | 0° | -360 to 360° | Where a ring begins, or the middle of an arc. 0 is in front. |
| **Span** | number | 120° | 0 to 360° | How much of the circle an Arc takes. |
| **Gap** | number | 5 mm | 0 to 100 mm | The space between them. |

**Try this (F1):** Tap the switch: all three go. Tap it again: they come back. Then click Letters and press Stack.

Also found by: layout, ring, arc, row, stack, column, container, box, arrange.

## Pictures

Films, images, colours, effects.

- **Files:** VideoFile, FilmInfo, ImageFile, PictureFolder
- **Live:** VideoIn, NDIReceiver, SpoutReceiver
- **Make:** Noise, Cells, Gradient, Checkerboard, Stripes, Plasma, Water, Halo, Tunnel
- **Colour:** Fill, ValueToColour, FromHSL, ColourAdjust, Levels, MapColour, Invert, Threshold, Posterize, Key
- **Shape:** Transform, Crop, Tiles, Mirror, Kaleidoscope, Twirl, Ripple, Bulge, Lens, PolarCoordinates, Displace
- **Blur:** Blur, DirectionalBlur, RadialBlur, Glow
- **Edges:** Edge, Sharpen, Emboss, Dilate, DropShadow
- **Look:** Pixelate, Hexagonize, LEDPanel, Halftone, Dither, ASCII, CRT, Grain, Vignette, Glitch, ShiftRGB, OilPaint
- **Mix:** Blend, Mask, Dissolve, Wipe
- **In time:** Feedback, FrameDifference, ReactionDiffusion
- **Your own:** Shader

### VideoFile

A film of the project. Wire it to a Timeline: that plays it.

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **File** | content | nothing | The film. It must be in the project. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Film** | content | The film, for a Timeline. |

**Try this (F1):** Tap the table with one finger: now one hears the film, a bell at each second. Tap again: it is silent.

Also found by: film, movie, content, videoplayer, player, play film, mp4, file.

### FilmInfo

How long a film is. Wire it to Ends After of a Timeline, and the Timeline ends with the film.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Film** | content | nothing | The film from a VideoFile. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Length** | number, in seconds | How long it is. 0 while that is not known. |

**Try this (F1):** Look at Length: this film has 8 seconds. Then take away the wire to Ends After: now the film is cut after 3 seconds.

Also found by: film, length, duration, seconds, how long, video info, film length.

### ImageFile

An image of the project. Wire it to a screen, a strip, a Timeline or a shader.

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **File** | content | nothing | The image. It must be in the project. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The image, for a screen, a strip or a shader. |

**Try this (F1):** Click ImageFile. Choose arrow.png in the list of File. The other picture breathes in the same way.

Also found by: picture, photo, still, jpg, png, filetexture, show image, texture, image, file.

### PictureFolder

One picture out of a folder, by its number or its name.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Index** | number | 0 | Which picture. 0 is the first, in the order of the names. After the last it begins again. |
| **By Name** | text | empty | The name of a file, with or without its ending. While something stands here, Index does nothing. |
| **Other Folder** (More) | content | nothing | In place of Folder, from outside. For a block whose pictures are chosen where the block is used. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Folder** | content | nothing | A folder inside "assets", with pictures. Those in a folder below it do not count. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The picture. |
| **Name** (More) | text | The name of its file, without the ending. |
| **Count** | number | How many pictures lie in the folder. |

**Try this (F1):** Five pictures come, one after the other. Then click Day and write 4 evening in By Name: now it stays evening.

Also found by: folder, images, photos, gallery, slideshow, slide show, album, picture list, image sequence, next picture, directory, foldertexture, switch pictures.

### VideoIn

The picture of a camera on this PC. Nothing is recorded or sent. The camera is open only while this node runs, and several nodes share one.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Enabled** (More) | switch | on | Off: no picture, and the camera is closed. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Camera** | text | empty |  | The name of the camera. Empty: the first one of this PC. |
| **Width** | number | 1280 px | 16 to 4096 px | How wide the picture is, in pixels. The camera is asked for this size. |
| **Height** | number | 720 px | 16 to 4096 px | How high the picture is, in pixels. |
| **Mirror** | switch | on |  | Turns left and right round, as in a mirror. People expect it when they see themselves. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The picture now. It has the size of Width and Height; what is too much at the sides is cut. |
| **Size** | point, in pixels | What the camera really gives: X is its width, Y its height. |
| **Running** | switch | On while pictures arrive. |

**Try this (F1):** Tap the table with one finger: the camera opens. Tap again: it is closed, and its light goes off.

Also found by: webcam, camera, camera picture, videoin, capture, usb camera, live, mirror, selfie, video input, directshow, webcamtexture, feed, photo booth, see myself.

### NDIReceiver

A live picture from another machine or program, over the network (NDI).

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Source** | text | empty | The name of the sender. Empty: no picture. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The live picture. It is empty while nobody sends. |
| **Running** | switch | On while pictures of this sender arrive. Off until the first one has come, and a few seconds after the last one. |

**Try this (F1):** Click NDIReceiver. Choose a sender in Source. When the lamps are lit, the wall shows its picture.

Also found by: live, feed, camera, network, stream, input.

### SpoutReceiver

A live picture from another program on this PC (Spout), without delay.

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Source** | text | empty | The name of the sender. Empty: no picture. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The live picture. It is empty while nobody sends. |
| **Running** | switch | On while pictures of this sender arrive. Off until the first one has come, and a few seconds after the last one. |

**Try this (F1):** Click SpoutReceiver. Choose a sender in Source. Its picture covers the film, and the lamps take its colours.

Also found by: live, feed, share, program, vvvv, touchdesigner, input.

### Noise

Soft clouds in two colours. A Stopwatch on Time moves them.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Time** | number | 0 s |  | The time that moves it. Wire a Stopwatch here. Without a wire it stands still. |
| **Scale** | number | 4 | 0 or more | How many clouds there are from top to bottom. |
| **Detail** | number | 5 | 1 to 8 | How many fine parts the clouds have. |
| **Colour A** | colour | black |  | The colour between the clouds. |
| **Colour B** | colour | white |  | The colour of the clouds. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Size** | choice | As the screen | As the screen, Own | As the screen: as large as the screen it goes to. Own: Width and Height count. |
| **Width** | number | 1920 px | 16 to 4096 px | How many pixels it is wide, when Size is Own. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels it is high, when Size is Own. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the clouds. Then set Scale to 12: they are smaller.

Also found by: clouds, perlin, simplex, fractal, smoke, source, fog of noise.

### Cells

A pattern of cells that touch, like dried ground or bubbles. A Stopwatch on Time moves them.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Time** | number | 0 s |  | The time that moves it. Wire a Stopwatch here. Without a wire it stands still. |
| **Scale** | number | 8 | 0 or more | How many cells there are from top to bottom. |
| **Edge** | number | 0.1 | 0 to 1 | How thick the lines between the cells are. 0 is none. |
| **Colour A** | colour | black |  | The colour of the lines. |
| **Colour B** | colour | white |  | The colour of the cells. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Size** | choice | As the screen | As the screen, Own | As the screen: as large as the screen it goes to. Own: Width and Height count. |
| **Width** | number | 1920 px | 16 to 4096 px | How many pixels it is wide, when Size is Own. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels it is high, when Size is Own. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the cells push each other. Then set Edge to 0.5: the lines are thick.

Also found by: voronoi, bubbles, worley, stones, source.

### Gradient

A picture that goes softly from one colour to another.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **From** | colour | black |  | The first colour. |
| **To** | colour | white |  | The second colour. |
| **Kind** | choice | Linear | Linear, Radial, Around | Linear goes across, Radial goes from the middle outwards, Around goes like a clock. |
| **Angle** | number | 0° |  | Where it goes: 0 is to the right, 90 is down. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Size** | choice | As the screen | As the screen, Own | As the screen: as large as the screen it goes to. Own: Width and Height count. |
| **Width** | number | 1920 px | 16 to 4096 px | How many pixels it is wide, when Size is Own. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels it is high, when Size is Own. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the image go into nothing. Then set Kind to Radial: its middle is gone.

Also found by: ramp, fade, background, source.

### Checkerboard

Squares in two colours, for tests and patterns.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Count** | number | 8 | 1 or more | How many squares there are from top to bottom. |
| **Colour A** | colour | black |  | The colour of one half of the squares. |
| **Colour B** | colour | white |  | The colour of the others. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Size** | choice | As the screen | As the screen, Own | As the screen: as large as the screen it goes to. Own: Width and Height count. |
| **Width** | number | 1920 px | 16 to 4096 px | How many pixels it is wide, when Size is Own. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels it is high, when Size is Own. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the squares on the ball. Then set Count to 24.

Also found by: pattern, grid, squares, test, source.

### Stripes

Stripes in two colours, sharp or soft. An LFO on Phase lets them run.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Count** | number | 10 | 0 or more | How many stripes there are in the height of the picture. |
| **Phase** | number | 0 turns |  | Pushes the stripes along. 1 is one stripe further. Wire the Phase of an LFO here. |
| **Angle** | number | 0° |  | Where they go: 0 is to the right, 90 is down. |
| **Soft** | number | 0 | 0 to 1 | How soft their edges are. 0 is sharp. |
| **Colour A** | colour | black |  | The colour between the stripes. |
| **Colour B** | colour | white |  | The colour of the stripes. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Size** | choice | As the screen | As the screen, Own | As the screen: as large as the screen it goes to. Own: Width and Height count. |
| **Width** | number | 1920 px | 16 to 4096 px | How many pixels it is wide, when Size is Own. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels it is high, when Size is Own. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the lines run. Then set Soft to 1: they become waves.

Also found by: lines, bars, pattern, wave, source.

### Plasma

Three colours that flow into each other. A Stopwatch on Time moves them.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Time** | number | 0 s |  | The time that moves it. Wire a Stopwatch here. Without a wire it stands still. |
| **Scale** | number | 3 | 0 or more | How fine the pattern is. More is smaller. |
| **Colour A** | colour | #1a33e6 |  | The first colour. |
| **Colour B** | colour | #e61a80 |  | The second colour. |
| **Colour C** | colour | #ffcc4d |  | The third colour. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Size** | choice | As the screen | As the screen, Own | As the screen: as large as the screen it goes to. Own: Width and Height count. |
| **Width** | number | 1920 px | 16 to 4096 px | How many pixels it is wide, when Size is Own. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels it is high, when Size is Own. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the lamps take the colours of the picture. Then set Scale to 8.

Also found by: waves, liquid, colours, psychedelic, source.

### Water

Light on moving water. A Stopwatch on Time moves it.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Time** | number | 0 s |  | The time that moves it. Wire a Stopwatch here. Without a wire it stands still. |
| **Scale** | number | 4 | 0 or more | How fine the waves are. More is smaller. |
| **Bright** | number | 1 | 0 or more | How bright the light on the water is. |
| **Colour** | colour | #005980 |  | The colour of the water. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Size** | choice | As the screen | As the screen, Own | As the screen: as large as the screen it goes to. Own: Width and Height count. |
| **Width** | number | 1920 px | 16 to 4096 px | How many pixels it is wide, when Size is Own. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels it is high, when Size is Own. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the light move. Then set Scale to 10: its net gets finer.

Also found by: sea, caustics, ripple, waves, source.

### Halo

A ring of light, with nothing behind it. With a Radius of 0 it is one soft lamp.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **At** | point | 0, 0 |  | Where its middle is. 0, 0 is the middle of the picture; 1000 units are its height, Y goes down. |
| **Radius** | number | 250 | 0 or more | From its middle to the ring. |
| **Thickness** | number | 20 | 0 or more | How thick the ring is. |
| **Soft** | number | 150 | 0 or more | How far the light goes. 0 is a hard edge. |
| **Colour** | colour | #ffcc73 |  | The colour of the light. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Size** | choice | As the screen | As the screen, Own | As the screen: as large as the screen it goes to. Own: Width and Height count. |
| **Width** | number | 1920 px | 16 to 4096 px | How many pixels it is wide, when Size is Own. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels it is high, when Size is Own. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the ring breathe. Then set Thickness to 0 and Soft to 400: only light is left.

Also found by: ring, glow, light, lamp, aura, circle, source.

### Tunnel

One flies through a tunnel of squares, or of a picture. A Stopwatch on Time starts the flight.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Time** | number | 0 s |  | The time that moves it. Wire a Stopwatch here. Without a wire it stands still. |
| **Shape** | choice | Round | Round, Square | The form of the tunnel. |
| **Count** | number | 12 | 2 to 200 | How many squares there are around it. Always an even number. |
| **Twist** | number | 0 | -2 to 2 | How much the tunnel turns like a screw. 0 is straight. |
| **Colour A** | colour | #05081a |  | The colour of one half of the squares, and of what is far away. |
| **Colour B** | colour | #4dbfff |  | The colour of the others. |
| **Picture** (More) | picture | nothing |  | A picture for the walls. It takes the place of the squares. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Size** | choice | As the screen | As the screen, Own | As the screen: as large as the screen it goes to. Own: Width and Height count. |
| **Width** | number | 1920 px | 16 to 4096 px | How many pixels it is wide, when Size is Own. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels it is high, when Size is Own. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the walls come. Then set Shape to Square: it is a corridor.

Also found by: tunnels, fly, corridor, hole, depth, demo, source.

### Fill [Colour]

A picture of one plain colour, for a screen.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Colour** | colour | black | The colour of the whole picture. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The picture, for a screen. |

**Try this (F1):** Watch the wall change its colour. Then click ValueToColour and choose another Colour 1.

Also found by: plain colour, background, black, paint, solid.

### ValueToColour

Changes a number into a colour of a small palette. Between two colours it mixes them.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Value** | number, or a list | 0 | 0 gives the first colour, 1 the last one. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Colours** | number | 2 | 2 to 5 | How many of the colours below are used. |
| **Colour 1** | colour | black |  | The colour at 0. |
| **Colour 2** | colour | white |  | The second colour. |
| **Colour 3** | colour | white |  | The third colour, when Colours is 3 or more. |
| **Colour 4** | colour | white |  | The fourth colour, when Colours is 4 or more. |
| **Colour 5** | colour | white |  | The fifth colour, when Colours is 5. |
| **Loop** | switch | off |  | On: after the last colour comes the first one again. For values that go round. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Colour** | colour, or a list | The mixed colour. |

**Try this (F1):** Compare the two strips. Then set Colours to 3, and choose a Colour 3.

Also found by: palette, gradient, rainbow, light, colorramp, color ramp, number to colour.

### FromHSL

Makes a colour from three numbers. Good for a colour that a puck or a wave changes.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Hue** | number, or a list | 0 turns |  | Which colour: 0 is red, 0.33 green, 0.67 blue, and 1 is red again. |
| **Saturation** | number, or a list | 1 | 0 to 1 | How strong the colour is: 0 is grey. |
| **Lightness** | number, or a list | 0.5 | 0 to 1 | 0 is black, 0.5 the full colour, 1 white. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Colour** | colour, or a list | The colour. |

**Try this (F1):** Watch the ring get dark and pale. Then set Saturation to 0: only greys are left.

| More help patches | Try this |
| --- | --- |
| **Colour picker: a colour with one finger** | Pull the knob around the puck. The lamps and the wall go through all colours. |

Also found by: hue, saturation, lightness, hsv, rainbow, make, join, color picker, colour wheel, colour from numbers, colour.

### ColourAdjust

Changes how bright, how hard and how colourful a picture is.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Brightness** | number | 0 | -1 to 1 | Adds light. 0 changes nothing, below 0 is darker. |
| **Contrast** | number | 1 | 0 to 3 | 1 changes nothing, 0 is grey, more is harder. |
| **Saturation** | number | 1 | 0 to 3 | 1 changes nothing, 0 is black and white, more is colourful. |
| **Hue** | number | 0 turns |  | Turns all colours round. 0 and 1 change nothing. |
| **Temperature** (More) | number | 0 | -1 to 1 | Above 0 is warmer, like evening light. Below 0 is colder. |
| **Vibrance** (More) | number | 0 | -1 to 1 | Adds colour where there is little. What is colourful already stays nearly as it is. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the colours go round. Then set Saturation to 0: the film is black and white.

Also found by: brightness, contrast, saturation, hue, grade, temperature, warm, cold, vibrance, hsl, color, filter.

### Levels

Says which brightness becomes black and which becomes white. So a pale picture gets strong.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Black** | number | 0 | 0 to 1 | What is as dark as this becomes black. |
| **White** | number | 1 | 0 to 1 | What is as bright as this becomes white. |
| **Middle** | number | 1 | 0.1 to 5 | 1 changes nothing. More makes the grey parts brighter, less makes them darker. |
| **Darkest** (More) | number | 0 | 0 to 1 | How bright black is at the end. |
| **Brightest** (More) | number | 1 | 0 to 1 | How bright white is at the end. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch After get stronger. Then set Black to 0.5: the dark half is gone.

Also found by: black, white, gamma, contrast, exposure, grade, curves, filter.

### MapColour

Gives a picture two new colours: one for its dark parts, one for its bright parts.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Dark** | colour | black |  | What dark parts become. |
| **Bright** | colour | white |  | What bright parts become. |
| **Amount** | number | 1 | 0 to 1 | How much is changed. 0 changes nothing. |
| **Palette** (More) | picture | nothing |  | A picture with the new colours in a row: left for dark parts, right for bright ones. It takes the place of Dark and Bright. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the image change. Then click MapColour and choose another colour for Bright.

| More help patches | Try this |
| --- | --- |
| **Where people were most: a warm map** | Leave somebody on the floor, standing. Their place gets warmer and warmer. Then set Opacity to 0.2. |

Also found by: duotone, tint, palette, gradient, map, lut, colorize, grayscale, filter.

### Invert

Turns a picture into its negative: dark becomes bright, and each colour its opposite.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Amount** | number | 1 | 0 to 1 | 1 is the negative, 0 changes nothing. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the picture turn into its negative. Then remove the wire on Amount, and write 1 there.

Also found by: negative, opposite, reverse, filter.

### Threshold [Shader]

Makes a picture black and white, without grey.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Level** | number | 0.5 | 0 to 1 | How bright a part must be to become white. All else becomes black. |
| **Soft** | number | 0.02 | 0 to 1 | How soft the border between them is. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the islands grow and sink. Then set Soft to 0.3: the edge is soft.

Also found by: black, white, cut, filter.

### Posterize

Leaves only a few steps of each colour, as on a printed poster.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Steps** | number | 4 | 2 to 32 | How many steps are left from dark to bright. |
| **Kind** | choice | Each colour | Each colour, Brightness | Each colour makes steps of red, green and blue. Brightness keeps the hue. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the soft colours become flat ones. Then set Kind to Brightness.

Also found by: steps, quantize, reduce, poster, cartoon, flat, colours, filter.

### Key

Removes one colour from a picture, like a green wall behind a person. One sees through there. Dark and bright green both go.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Colour** | colour | #00ff00 |  | The colour that goes away. |
| **Range** | number | 0.3 | 0 to 1 | How much a colour may differ from it and still go away. |
| **Soft** | number | 0.1 | 0 to 1 | How soft the border of the cut is. |
| **By** (More) | choice | Colour | Colour, Bright, Dark | Colour takes away one colour, Bright all bright parts, Dark all dark parts. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Look at Before: the star is on green. Then set Range to 0: the green is back.

Also found by: green, screen, chroma, luma, keying, transparent, cut, filter.

### Transform [Video]

Moves, turns and sizes a picture on its screen. Wire a Transform (SRT) to it. Beside a smaller picture the screen is black.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Picture** | picture | nothing | The picture to move. |
| **Transform** | transform | nothing | Where it goes, from a Transform (SRT). Nothing wired: it fills the screen. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The moved picture, for a screen. |

**Try this (F1):** Compare the two screens. Then set Rotation of Transform (SRT) to 90: the picture lies on its side.

Also found by: move, rotate, scale, turn, size, position, place, smaller, screen, srt, zoom picture, scale picture.

### Crop

Shows a part of a picture larger, turned, or many times.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **X** | number | 0 |  | Which place of the picture is in the middle, from left to right. 0 is its own middle. |
| **Y** | number | 0 |  | Which place of the picture is in the middle, from top to bottom. 0 is its own middle. |
| **Zoom** | number | 1 | 0.001 or more | 2 is twice as large, 0.5 half as large. |
| **Turn** | number | 0° |  | Turns the picture. |
| **Outside** | choice | Empty | Empty, Repeat, Mirror | What is seen beside the picture: nothing, the picture again, or its mirror. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the arrow become many. Then set Outside to Mirror: every second one is turned round.

Also found by: zoom, tile, repeat, move, cut, filter.

### Tiles

Shows the picture many times, in columns and rows, also like bricks.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Columns** | number | 3 | 1 to 100 | How many stand beside each other. |
| **Rows** | number | 3 | 1 to 100 | How many stand over each other. |
| **Shift** | number | 0 | 0 to 1 | Pushes every second row to the side. 0.5 is like bricks. |
| **Mirror** | switch | off |  | On: every second one is mirrored, so that they fit together. |
| **Gap** | number | 0 | 0 to 500 | How much space is between them. One sees through there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the rows slide. Then switch Mirror on: the tiles fit together.

Also found by: repeat, grid, many, copies, bricks, wallpaper, filter.

### Mirror [Shader]

Shows one half of a picture again on the other side, as in a mirror.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Picture** | picture | nothing | The picture that is changed. |
| **Angle** | number | 0° | Where the mirrored half is: 0 is to the right, 90 is down. |
| **At** | point | 0, 0 | Where its middle is. 0, 0 is the middle of the picture; 1000 units are its height, Y goes down. |
| **Both Ways** | switch | off | On: the other direction is mirrored too, so that one quarter fills all. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the mirror turn. Then switch Both Ways on: one quarter is there four times.

Also found by: reflect, symmetry, flip, half, filter.

### Kaleidoscope

Mirrors a slice of the picture around the middle, again and again.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Slices** | number | 6 | 1 to 64 | How many slices are mirrored around the middle. |
| **Turn** | number | 0 turns |  | Turns the slices. 1 is once round. |
| **Zoom** | number | 1 | 0.01 or more | 2 is twice as large, 0.5 half as large. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the pattern turn. Then set Slices to 16.

Also found by: mirror, symmetry, filter.

### Twirl

Turns the middle of a picture more than its border, like water that runs off.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Turn** | number | 0.25 turns |  | How far the middle is turned. 1 is once round, below 0 is the other way. |
| **Radius** | number | 500 | 1 or more | How far from the middle it goes. |
| **At** | point | 0, 0 |  | Where its middle is. 0, 0 is the middle of the picture; 1000 units are its height, Y goes down. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the squares wind up. Then set Radius to 900: the whole picture turns.

Also found by: swirl, vortex, spiral, whirl, distort, filter.

### Ripple

Bends a picture in rings, as when a drop falls into water. An LFO on Phase lets them run.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Phase** | number | 0 turns |  | Lets the rings run outwards. 1 is one ring further. Wire the Phase of an LFO here. |
| **Height** | number | 15 | 0 to 200 | How much the picture is bent. 0 changes nothing. |
| **Length** | number | 120 | 5 or more | From one ring to the next. |
| **At** | point | 0, 0 |  | Where its middle is. 0, 0 is the middle of the picture; 1000 units are its height, Y goes down. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the rings run. Then set Height to 60: the waves are high.

Also found by: waves, rings, water, drop, distort, filter.

### Bulge

Makes one place of a picture larger, as under a magnifying glass. Below 0 it is pulled together.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Amount** | number | 0.5 | -1 to 1 | Above 0 it is larger, below 0 smaller. 0 changes nothing. |
| **Radius** | number | 400 | 1 or more | How far from the middle it goes. |
| **At** | point | 0, 0 |  | Where its middle is. 0, 0 is the middle of the picture; 1000 units are its height, Y goes down. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the glass make the squares larger. Then set Amount to -1.

Also found by: magnify, pinch, lens, zoom, ball, distort, filter.

### Lens

Bends a picture like a lens. Below 0 it straightens the bent lines of a wide camera.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Amount** | number | 0.4 | -1 to 1 | Above 0 it is bent outwards like a ball, below 0 inwards. 0 changes nothing. |
| **Fill** | switch | on |  | On: the picture fills the whole area. Off: all of it is seen, and its bent border too. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the lines bend out and in. Then switch Fill off: you see the border of the picture.

Also found by: undistort, barrel, pincushion, fisheye, wide, angle, straighten, camera, filter.

### PolarCoordinates

Bends a picture into a disc, or unrolls a disc into a strip.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Kind** | choice | Bend | Bend, Unroll | Bend makes a disc: the lower edge becomes its middle. Unroll does the opposite. |
| **Turn** | number | 0 turns |  | Turns the disc. 1 is once round. |
| **Radius** | number | 500 | 1 or more | How large the disc is, from its middle to its edge. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the picture as a round thing. Then set Kind to Unroll.

Also found by: polar, cartesian, circle, ring, planet, round, unroll, filter.

### Displace [Shader]

Bends a picture with another one: where Map is bright, the pixels are pushed.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Picture** | picture | nothing | The picture that is changed. |
| **Map** | picture | nothing | Where this picture is bright, the pixels are pushed. Black leaves them. |
| **X** | number | 100 | How far they are pushed to the right. 1000 units are the height of the picture. |
| **Y** | number | 100 | How far they are pushed down. 1000 units are the height of the picture. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the arrow under water. Then set X to 400: it is pushed much more.

Also found by: distort, bend, warp, heat, filter.

### Blur

Makes a picture soft, as if it was out of focus.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Strength** | number | 0.2 | 0 to 1 | How soft it is. 0 changes nothing. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Compare the two pictures. Then remove the wire on Strength, and write 1 there.

Also found by: soft, gaussian, filter.

### DirectionalBlur

Makes a picture soft in one direction, as if it moved fast.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Length** | number | 100 | 0 to 1000 | How far it is smeared. 1000 units are the height of the picture, 0 changes nothing. |
| **Angle** | number | 0° |  | Where it goes: 0 is to the right, 90 is down. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the word race and stop. Then set Angle to 90: it falls.

Also found by: motion, speed, movement, linear, soft, streak, filter.

### RadialBlur

Makes a picture soft away from a place, or around it.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Strength** | number | 0.2 | 0 to 1 | How soft it is. The middle stays sharp. 0 changes nothing. |
| **Kind** | choice | Zoom | Zoom, Turn | Zoom goes away from the middle, Turn goes around it. |
| **At** | point | 0, 0 |  | Where its middle is. 0, 0 is the middle of the picture; 1000 units are its height, Y goes down. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the picture rush at you. Then set Kind to Turn: it spins.

Also found by: zoom, spin, rays, speed, soft, filter.

### Glow

Lets the bright parts of a picture shine.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Strength** | number | 0.3 | 0 to 1 | How far the light shines. |
| **From** | number | 0.6 | 0 to 1 | How bright a part must be to shine. |
| **Amount** | number | 1 | 0 to 1 | How much light is added. 0 changes nothing. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the light around the star. Then set From to 1: hardly anything is bright enough.

Also found by: bloom, light, filter, shine.

### Edge

Draws the edges in a picture as lines.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Width** | number | 2 | 0 or more | How thick the lines are. |
| **Amount** | number | 1 | 0 to 1 | 1 shows only the lines, 0 only the picture. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the film become lines. Then set Width to 8: the lines are thick.

Also found by: outline, contour, filter.

### Sharpen

Makes the fine parts of a soft picture clearer.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Strength** | number | 2 | 0 to 5 | How much clearer it gets. 0 changes nothing. |
| **Radius** | number | 6 | 0.5 to 20 | How large the parts are that get clearer. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Compare the two pictures. Then set Radius to 15: large shapes get stronger too.

Also found by: unsharp, mask, crisp, clear, detail, filter.

### Emboss

Shows a picture as if it was pressed into grey paper, with light from one side.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Strength** | number | 2 | 0 to 5 | How deep it is pressed. |
| **Width** | number | 5 | 0.5 to 50 | How wide the edges are. |
| **Angle** | number | 45° |  | Where the light goes: 0 is to the right, 45 to the right and down. |
| **Amount** | number | 1 | 0 to 1 | 1 shows only the relief, 0 only the picture. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the light go around the number. Then set Width to 20: it stands out more.

Also found by: relief, bump, stone, coin, filter.

### Dilate

Lets the bright parts of a picture grow. With a Size below 0 they shrink.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Size** | number | 12 | -50 to 50 | How far bright parts grow. Below 0 dark parts grow. 0 changes nothing. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the word get fat and thin. Then remove the wire on Size, and write -5 there.

Also found by: erode, grow, shrink, thick, thin, morphology, outline, filter.

### DropShadow

Lays a soft shadow behind a picture that has transparent parts, like words or a cut-out person.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Shadow At** | point | 15, 15 |  | Where the shadow falls: X to the right, Y down. |
| **Blur** | number | 15 | 0 to 200 | How soft the shadow is. 0 is sharp. |
| **Opacity** | number | 0.6 | 0 to 1 | How strong the shadow is. 0 is none. |
| **Colour** | colour | black |  | The colour of the shadow. A bright one is a light behind the picture. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the word rise and sink. Then set Opacity to 1: its shadow is black.

Also found by: shade, depth, behind, cutout, filter.

### Pixelate

Makes a picture of large pixels.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Count** | number | 40 | 1 or more | How many large pixels there are from top to bottom. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Guess the number before it gets clear. Then remove the wire on Count, and write 12 there.

Also found by: mosaic, blocks, filter.

### Hexagonize

Makes a picture of large hexagons, like a honeycomb.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Count** | number | 30 | 1 to 400 | How many hexagons there are from top to bottom. |
| **Gap** | number | 0 | 0 to 1 | How wide the space between them is. 0 is none. |
| **Colour** | colour | black |  | The colour of the space between them. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the film run through the cells. Then set Gap to 0.3: lines appear between them.

Also found by: hexagon, honeycomb, mosaic, cells, filter.

### LEDPanel

Shows a picture as a wall of round lamps, seen from near.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Count** | number | 48 | 1 to 400 | How many lamps there are from top to bottom. |
| **Size** | number | 0.8 | 0 to 1 | How large a lamp is. At 1 they touch. |
| **Shape** | choice | Round | Round, Square | Round lamps or square ones. |
| **Colour** | colour | #080808 |  | The colour of the wall between the lamps. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the number on the lamps. Then set Shape to Square.

Also found by: led, wall, dots, matrix, pixels, screen, display, filter.

### Halftone

Prints a picture with dots, as in a newspaper: dark parts have large dots.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Count** | number | 80 | 2 to 600 | How many dots there are in the height of the picture. |
| **Kind** | choice | Colours | Colours, Two colours | Colours prints with four inks. Two colours takes Dark and Bright. |
| **Angle** | number | 45° |  | How the rows of dots are turned. |
| **Dark** | colour | black |  | The colour of the dots, when Kind is Two colours. |
| **Bright** | colour | white |  | The colour of the paper, when Kind is Two colours. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the dots turn. Then choose Two colours as its Kind: it is a newspaper.

Also found by: print, newspaper, dots, comic, raster, cmyk, screen, filter.

### Dither

Mixes a few colours in a fine pattern of squares, as old computers did.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Count** | number | 216 | 4 to 2160 | How many squares there are from top to bottom. |
| **Steps** | number | 2 | 2 to 16 | How many steps there are from dark to bright. 2 is only on and off. |
| **Kind** | choice | Colours | Colours, Two colours | Colours keeps the colours. Two colours takes Dark and Bright. |
| **Dark** | colour | black |  | What dark parts become, when Kind is Two colours. |
| **Bright** | colour | white |  | What bright parts become, when Kind is Two colours. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the film in two colours. Then set Kind to Colours.

Also found by: bayer, retro, old, computer, 8bit, pixel, pattern, filter.

### ASCII

Writes a picture with letters and signs, as on an old terminal.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Count** | number | 45 | 4 to 200 | How many lines of letters there are. |
| **Colours** | switch | on |  | On: each letter has the colour of the picture. Off: all have the colour of Ink. |
| **Ink** | colour | #33ff66 |  | The colour of the letters, when Colours is off. |
| **Behind** | colour | black |  | The colour behind the letters. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the letters change. Then switch Colours off: all of them have the colour Ink.

Also found by: text, letters, characters, terminal, matrix, code, filter.

### CRT

Shows a picture as on an old television: lines, small colour dots and bent glass.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Lines** | number | 200 | 10 to 1080 | How many lines the television has. |
| **Strength** | number | 0.6 | 0 to 1 | How dark it is between the lines. 0 is no lines. |
| **Dots** | number | 0.35 | 0 to 1 | How much one sees the red, green and blue dots. |
| **Bend** | number | 0.2 | 0 to 1 | How round the glass is. 0 is flat. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the glass bend. Then set Lines to 60: they are thick.

Also found by: scanline, scanlines, tv, television, monitor, tube, old, retro, vhs, filter.

### Grain

Lays fine grain over a picture, as on film. A Stopwatch on Time lets it dance.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Time** | number | 0 s |  | The time that moves it. Wire a Stopwatch here. Without a wire it stands still. |
| **Amount** | number | 0.6 | 0 to 1 | How strong the grain is. 0 changes nothing. |
| **Size** | number | 4 | 0.5 to 50 | How large a grain is. |
| **Coloured** | number | 0 | 0 to 1 | 0 is grey grain, 1 is grain in all colours. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Look at the sky: it is alive. Then set Size to 12: the grain is large.

Also found by: film, noise, dust, analog, filter.

### Vignette

Makes the corners of a picture darker, so one looks to the middle.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Amount** | number | 0.8 | 0 to 1 | How strong it is. 0 changes nothing. |
| **From** | number | 0.4 | 0 to 1 | Where it begins: 0 is the middle, 1 is the corner. |
| **Colour** | colour | black |  | The colour of the corners. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the corners get dark. Then set From to 0: only the middle stays bright.

Also found by: dark, corners, edge, frame, lens, lomo, filter.

### Glitch

Breaks a picture like a bad signal. A Stopwatch on Time makes new faults all the time.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Time** | number | 0 s |  | The time that moves it. Wire a Stopwatch here. Without a wire it stands still. |
| **Strength** | number | 0.5 | 0 to 1 | How much is broken. 0 changes nothing. |
| **Count** | number | 24 | 2 to 200 | How many strips the picture can break into. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the film break. Then remove the wire on Strength, and write 1 there.

Also found by: broken, error, signal, disturb, datamosh, digital, filter.

### ShiftRGB

Pulls the red and the blue of a picture apart, like a broken screen.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Amount** | number | 0.01 | 0 to 1 | How far red and blue go apart. 0 changes nothing. |
| **Angle** | number | 0° |  | Where they go: 0 is to the right, 90 is down. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch red and blue go apart. Then set Angle to 90: they go up and down.

Also found by: chromatic, aberration, glitch, filter.

### OilPaint

Makes flat strokes of colour, as in an oil painting. Borders stay sharp. A very smooth picture hardly changes: put a Grain before it.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Size** | number | 24 | 0 to 30 | How large the strokes are. 0 changes nothing. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the strokes get large. Then remove the wire on Size, and write 30 there.

Also found by: kuwahara, painting, brush, watercolour, paint, art, filter.

### Blend

Lays a second picture over the first one.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Picture 2** | picture | nothing |  | The second picture. |
| **Fader** | number | 0.5 | 0 to 1 | How much of Picture 2 is seen. 0 is none. |
| **Mode** | choice | Normal | Normal, Add, Multiply, Screen, Overlay, Difference, Lighten, Darken | How the two are mixed. Normal covers, Add makes brighter, Multiply makes darker. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the arrow come and go. Then set Mode to Difference: it is quite another picture.

Also found by: mix, add, multiply, screen, layer, mixer.

### Mask [Shader]

Shows a picture only where another one is bright.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Picture** | picture | nothing | The picture that is changed. |
| **Mask** | picture | nothing | Where it is bright, Picture is seen. Where it is black, one sees through. |
| **Invert** | switch | off | On: Picture is seen where Mask is black. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the hole go over the image. Then switch Invert on: the hole hides what it showed.

Also found by: alpha, matte, cut, mixer.

### Dissolve

Changes from one picture to another in spots. An Animator on Fader does it once.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Picture 2** | picture | nothing |  | The second picture. |
| **Fader** | number | 0.5 | 0 to 1 | 0 shows Picture, 1 shows Picture 2. |
| **Scale** | number | 6 | 0 or more | How many spots there are from top to bottom. |
| **Soft** | number | 0.1 | 0 to 1 | How soft the borders of the spots are. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch day become evening. Then set Scale to 30: the spots are small.

Also found by: transition, noise, crossfade, wipe, mixer.

### Wipe

Changes from one picture to another along a line, a circle, blinds or a clock. An Animator on Fader does it once.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Picture 2** | picture | nothing |  | The second picture. |
| **Fader** | number | 0.5 | 0 to 1 | 0 shows Picture, 1 shows Picture 2. |
| **Kind** | choice | Line | Line, Circle, Blinds, Clock | The form of the change. |
| **Angle** | number | 0° |  | Where it goes: 0 is to the right, 90 is down. For Clock: where it begins. |
| **Soft** | number | 0.02 | 0 to 1 | How soft the border between them is. |
| **Count** | number | 8 | 1 to 200 | How many blinds there are, when Kind is Blinds. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch one film push the other away. Then set Kind to Clock.

Also found by: transition, slide, circle, iris, blinds, clock, change, mixer.

### Feedback

Keeps a trail of the images before, and can let it grow or turn.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Stay** | number | 0.95 | 0 to 1 | How much of the image before stays. 0 is no trail, 1 stays for ever. |
| **Zoom** | number | 1.01 | 0.5 to 2 | How much the trail grows in each image. 1 stays as large, below 1 shrinks. |
| **Turn** | number | 0° |  | How much the trail turns in each image. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the tail of the dot. Then set Stay to 0.99: the tail is very long.

Also found by: trail, echo, delay, loop, filter.

### FrameDifference

Shows only what moves in a film or before a camera.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **From** | number | 0.1 | 0 to 1 | How much a place must change to be seen. |
| **Memory** | number | 0.3 s | 0 to 60 s | How long it remembers the picture before. A long one also finds who stands still for a while. |
| **Show** | choice | White | White, Picture | White on black, good for a Mask, or the parts of the picture that move. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** The large dot stands, and is not seen. Then set Memory to 2: the way of the other one stays longer.

Also found by: motion, movement, detect, camera, background, subtraction, change, filter.

### ReactionDiffusion

A pattern that grows by itself, like coral or the skin of a fish. With a Picture it grows only where that is bright.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Kind** | choice | Coral | Coral, Worms, Spots, Maze | Which pattern grows. |
| **Scale** | number | 24 | 4 to 60 | How fine the pattern is. A change begins it again. |
| **Speed** | number | 1 | 0 to 4 | How fast it grows. 0 stops it. |
| **Colour A** | colour | black |  | The colour of the ground. |
| **Colour B** | colour | white |  | The colour of what grows. |
| **Picture** | picture | nothing |  | It grows only where this picture is bright. Nothing wired: everywhere. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Size** | choice | As the screen | As the screen, Own | As the screen: as large as the screen it goes to. Own: Width and Height count. |
| **Width** | number | 1920 px | 16 to 4096 px | How many pixels it is wide, when Size is Own. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels it is high, when Size is Own. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch it grow for some seconds. Then set Kind to Spots: it begins again.

Also found by: turing, coral, growth, organic, gray, scott, pattern, source.

### Shader

Your own picture, written in GLSL. Its uniforms become inputs, also pictures. Double-click the node to open its code or its nodes.

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Size** | choice | As the screen | As the screen, Own | As the screen: as large as the screen it goes to. Own: Width and Height count. |
| **Width** | number | 1920 px | 16 to 4096 px | How many pixels it is wide, when Size is Own. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels it is high, when Size is Own. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or a shader. |
| **Width** (More) | number | Its width in the units of a drawing. It is larger than 1000 on a wide screen. |
| **Height** (More) | number | Its height in the units of a drawing: always 1000. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Double-click the Shader to see its code. Change 6.0 to 12.0: there are more rings.

| More help patches | Try this |
| --- | --- |
| **People in a Shader** | Watch rings spread around each walker. Then click Shader and change Rings to 12. |
| **Nearest person in a Shader** | Watch a ring around each walker, with a dot ahead of them. Then click Shader and change Radius to 200. |

Also found by: glsl, code, texturefx, custom, fragment, pixel, shadertoy.

## Sound

What one hears, and what the piece hears.

- **Play and hear:** AudioPlayer, AudioIn
- **Made sounds:** WindSound, WaterSound, UnderwaterSound, TurbineSound, EngineSound, NoiseSound, ToneSound
- **Place:** SoundPlace
- **Your own:** PdSound

### AudioPlayer

Plays a sound file of the project through the speakers. A Button can start it; with nothing wired to Play it begins with its block, and it ends softly with it.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Play** | event |  |  | Starts the sound. Nothing wired: it begins with its block. |
| **Stop** | event |  |  | Ends it, softly. Finished does not fire then. |
| **Volume** | number | 1 | 0 to 1 | How loud it is: 0 is silent, 1 is as loud as the file. |
| **Speed** (More) | number | 1 | 0.25 to 4 | Faster is also higher, slower is also deeper. 1 is as recorded. |
| **Pan** (More) | number | 0 | -1 to 1 | Left or right: -1 is left, 0 the middle, 1 right. |
| **Start** (More) | number | 0 s | 0 s or more | Begins so far inside the file. A loop comes back to this place. |
| **Fade In** (More) | number | 0 s | 0 to 60 s | How long it takes to become as loud as Volume. |
| **Fade Out** (More) | number | 0.2 s | 0 to 60 s | How long it takes to fall silent after Stop, and at the end of its block. |
| **Enabled** (More) | switch | on |  | Off: it fades out, and Play does nothing. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **File** | content | nothing |  | A sound of the project: wav, mp3, ogg, m4a or flac. |
| **Loop** | switch | off |  | Begins again at its end, without a gap. |
| **Again** | choice | From the beginning | From the beginning, Over it | What Play does while it plays already: From the beginning, or Over it, so that one hears both. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Playing** | switch | On while one hears it. |
| **Position** | number, in seconds | Where it is in the file. |
| **Duration** | number, in seconds | How long the file is. |
| **Finished** | event | Fires when it has played to its end. With Loop it never fires. |
| **Level** | number | How loud it is at this moment, 0 to 1. Wire it to a light or to the size of a thing. |

**Try this (F1):** Tap the table with one finger. A bell sounds, and the strip shines as loud as the bell is. Then set Speed to 0.5.

Also found by: sound, audio, music, sample, sampler, play sound, noise, wav, mp3, ogg, m4a, flac, playback, filestream, audiofile, wavetable, voice, speech, effect, ambience, loudness, volume, level, meter, play music, jingle, soundtrack, playsound, audio file.

### AudioIn

Listens to a microphone, and says how loud it is. It plays nothing, and nothing is recorded or sent. The microphone is open only while this node runs.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Gain** | number | 1 | 0 to 20 | Makes a quiet microphone stronger. |
| **Smooth** | number | 0.15 s | 0 to 5 s | How slowly the numbers fall. They always rise quickly. |
| **Enabled** (More) | switch | on |  | Off: the microphone is closed. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Microphone** | text | empty | The name of the microphone. Empty: the first one of this PC. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Level** | number | How loud it is, 0 to 1. |
| **Bass** | number | How loud the deep tones are: a drum, a bass. |
| **Middle** | number | How loud the middle tones are: a voice. |
| **Treble** | number | How loud the high tones are: a hiss, a cymbal. |
| **Running** | switch | On while the microphone is heard. |

**Try this (F1):** Tap the table with one finger: the microphone listens. Clap your hands, then hum. Tap again: it is closed.

Also found by: microphone, mic, listen, hear, voice, clap, sound input, line in, audio input, level, loudness, volume, meter, fft, fft4bands, spectrum, bands, bass, treble, beat, beat detector, audio analyzer, audioanalyzer, reactive, audioin, audio analysis, sound reactive, vu meter.

### WindSound

Wind that is computed, without a recording: it never repeats. Gust says how strong it is at this moment, so that grass, sails or waves move with what one hears.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Strength** | number | 0.5 | 0 to 1 | From no wind at 0 to a storm at 1. |
| **Gusts** | number | 0.5 | 0 to 1 | How much it comes and goes. 0: it blows evenly. |
| **Howl** | number | 0.2 | 0 to 1 | How much it whistles, as around ropes, masts and corners. |
| **Volume** | number | 1 | 0 to 1 | How loud it is: 0 is silent. |
| **Pan** (More) | number | 0 | -1 to 1 | Left or right: -1 is left, 0 the middle, 1 right. |
| **Fade In** (More) | number | 1 s | 0 to 60 s | How long it takes to become as loud as Volume. |
| **Fade Out** (More) | number | 1 s | 0 to 60 s | How long it takes to fall silent, when it is switched off and at the end of its block. |
| **Enabled** (More) | switch | on |  | Off: it fades out, and on again it fades in. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Seed** (More) | number | 1 | Another number: another run of chance. Give two equal nodes two numbers, or they sound as one. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Gust** | number | How strong the wind is now, 0 to 1, with its gusts. Wire it to what the wind moves. |
| **Playing** | switch | On while one hears it. |

**Try this (F1):** Tap the table with one finger: you hear the wind. Tap again: it fades out. Then set Strength to 1.

Also found by: wind, storm, breeze, gust, howl, weather, air, sound effect, sfx, procedural sound, ambience, nature, synth, noise, sound of wind, wind noise, storm sound.

### WaterSound

Water that is computed: the sea around, small waves that slap at a hull, and the rush along a boat that moves. It never repeats.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Sea** | number | 0.35 | 0 to 1 | How high the waves are: 0 is a pond, 1 a storm. High waves are deeper. |
| **Lapping** | number | 0.5 | 0 to 1 | How much the water slaps and bubbles at a hull or a quay. |
| **Rush** | number | 0 | 0 to 1 | The water along a boat that moves: 0 it lies still, 1 it goes fast. |
| **Volume** | number | 1 | 0 to 1 | How loud it is: 0 is silent. |
| **Pan** (More) | number | 0 | -1 to 1 | Left or right: -1 is left, 0 the middle, 1 right. |
| **Fade In** (More) | number | 1 s | 0 to 60 s | How long it takes to become as loud as Volume. |
| **Fade Out** (More) | number | 1 s | 0 to 60 s | How long it takes to fall silent, when it is switched off and at the end of its block. |
| **Enabled** (More) | switch | on |  | Off: it fades out, and on again it fades in. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Seed** (More) | number | 1 | Another number: another run of chance. Give two equal nodes two numbers, or they sound as one. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Rise** | number | The slow swell, -1 to 1. Wire it to the height or the tilt of a boat: it slaps when the boat moves. |
| **Playing** | switch | On while one hears it. |

**Try this (F1):** Tap the table with one finger: you hear the sea, and how it slaps at the boat. Then set Rush to 1: the boat goes fast.

Also found by: water, sea, ocean, waves, surf, lapping, splash, bubbles, boat, hull, bow wave, wake, harbour, lake, river, stream, sound effect, sfx, procedural sound, nature, sound of water, sea sound, wave sound, ocean sound.

### UnderwaterSound

What one hears under the sea: the dull water, the crackle of small animals, a fish that grunts, bubbles. A sea bed full of life is louder than an empty one.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Water** | number | 0.5 | 0 to 1 | How loud the water itself is. 0: only the animals and the bubbles. |
| **Depth** | number | 0.5 | 0 to 1 | How deep one is. 0 is just under the waves, 1 is far below: darker and calmer. |
| **Crackle** | number | 0.4 | 0 to 1 | How much the small animals of the sea bed snap and crackle, such as shrimps. |
| **Fish** | number | 0.2 | 0 to 1 | How often a fish knocks or grunts. |
| **Bubbles** | number | 0.2 | 0 to 1 | How often bubbles rise. |
| **Volume** | number | 1 | 0 to 1 | How loud it is: 0 is silent. |
| **Pan** (More) | number | 0 | -1 to 1 | Left or right: -1 is left, 0 the middle, 1 right. |
| **Fade In** (More) | number | 1 s | 0 to 60 s | How long it takes to become as loud as Volume. |
| **Fade Out** (More) | number | 1 s | 0 to 60 s | How long it takes to fall silent, when it is switched off and at the end of its block. |
| **Enabled** (More) | switch | on |  | Off: it fades out, and on again it fades in. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Seed** (More) | number | 1 | Another number: another run of chance. Give two equal nodes two numbers, or they sound as one. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Playing** | switch | On while one hears it. |

**Try this (F1):** Tap the table with one finger: you hear the sea from below, and it begins to crackle. Tap again: it goes. Then set Depth to 1.

Also found by: underwater, under water, diving, submarine, deep sea, reef, sea bed, aquarium, fish, shrimp, crackle, snap, bubbles, rumble, soundscape, ocean, sound effect, sfx, procedural sound, nature, underwater noise, sound of a reef, diving sound, sea bed sound, fish sound.

### TurbineSound

A wind turbine: each of its three blades swishes on its way down, and the generator hums. Angle turns the rotor of the picture, so that one sees the blade that one hears.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Speed** | number | 10 per minute | -40 to 40 per minute | How many turns the rotor makes in a minute. A large one makes 5 to 12. 0: it stands, and is silent. |
| **Rotor** (More) | number | 0° |  | The angle of a rotor that turns already. With a wire here Speed does not count. |
| **Swish** | number | 0.5 | 0 to 1 | How much each blade stands out. 0: an even rush, as from very far. |
| **Hum** | number | 0.3 | 0 to 1 | How loud the machine is. Its tone rises with Speed. |
| **Distance** | number | 200 | 0 to 20000 | How far away it is, in metres. Farther is quieter and duller. |
| **Volume** | number | 1 | 0 to 1 | How loud it is: 0 is silent. |
| **Pan** (More) | number | 0 | -1 to 1 | Left or right: -1 is left, 0 the middle, 1 right. |
| **Fade In** (More) | number | 1 s | 0 to 60 s | How long it takes to become as loud as Volume. |
| **Fade Out** (More) | number | 1 s | 0 to 60 s | How long it takes to fall silent, when it is switched off and at the end of its block. |
| **Enabled** (More) | switch | on |  | Off: it fades out, and on again it fades in. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Seed** (More) | number | 1 | Another number: another run of chance. Give two equal nodes two numbers, or they sound as one. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Angle** | number, in degrees | Where the rotor is now, 0 to 360. Wire it to Rotate Z of the rotor: 0 is one blade straight up. |
| **Playing** | switch | On while one hears it. |

**Try this (F1):** Tap the table with one finger: each blade swishes on its way down. Then set Distance to 1500, and Speed to 15.

Also found by: wind turbine, turbine, windmill, rotor, blades, swish, whoosh, propeller, hum, machine, generator, offshore, wind farm, sound effect, sfx, procedural sound, sound of a turbine, wind turbine noise.

### EngineSound

A small diesel engine, as in a fishing boat. Each cylinder is heard, and none is quite like the others.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Speed** | number | 900 per minute | 0 to 6000 per minute | Turns in a minute. 700 is idle, 2500 is fast. Below 150 it is silent, so a slow rise from 0 starts it. |
| **Load** | number | 0.4 | 0 to 1 | How hard it works. More is louder and rougher. |
| **Volume** | number | 1 | 0 to 1 | How loud it is: 0 is silent. |
| **Pan** (More) | number | 0 | -1 to 1 | Left or right: -1 is left, 0 the middle, 1 right. |
| **Fade In** (More) | number | 1 s | 0 to 60 s | How long it takes to become as loud as Volume. |
| **Fade Out** (More) | number | 1 s | 0 to 60 s | How long it takes to fall silent, when it is switched off and at the end of its block. |
| **Enabled** (More) | switch | on |  | Off: it fades out, and on again it fades in. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Cylinders** | number | 3 | 1 to 12 | How many cylinders it has. One or two chug, six run smoothly. |
| **Seed** (More) | number | 1 |  | Another number: another run of chance. Give two equal nodes two numbers, or they sound as one. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Playing** | switch | On while one hears it. |

**Try this (F1):** Tap the table with one finger: the engine starts, and the lamps get warm. Tap again: it runs down. Then set Cylinders to 1.

Also found by: engine, motor, diesel, boat, fishing boat, tractor, truck, car, generator, machine, rpm, idle, chug, sound effect, sfx, procedural sound, engine noise, motor sound, boat engine, outboard.

### NoiseSound

Plain noise between two tones, to build with: a hiss, a waterfall, steam, a far road. With a wire on Play it is one puff.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Play** | event |  |  | Sounds once, for Length. Nothing wired: it sounds all the time. |
| **Attack** (More) | number | 0.01 s | 0.002 to 60 s | How long it takes to rise. |
| **Length** | number | 0.5 s | 0.01 to 60 s | How long one Play sounds until it is silent. |
| **Low** | number | 200 Hz | 10 to 20000 Hz | What is deeper than this is taken away. |
| **High** | number | 4000 Hz | 20 to 20000 Hz | What is higher than this is taken away. |
| **Dark** (More) | number | 0 | 0 to 1 | More of the deep tones: 0 hisses, 1 rumbles. |
| **Flutter** (More) | number | 0 | 0 to 1 | How restless it is. |
| **Volume** | number | 1 | 0 to 1 | How loud it is: 0 is silent. |
| **Pan** (More) | number | 0 | -1 to 1 | Left or right: -1 is left, 0 the middle, 1 right. |
| **Fade Out** (More) | number | 1 s | 0 to 60 s | How long it takes to fall silent, when it is switched off and at the end of its block. |
| **Enabled** (More) | switch | on |  | Off: it fades out, and on again it fades in. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Seed** (More) | number | 1 | Another number: another run of chance. Give two equal nodes two numbers, or they sound as one. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Playing** | switch | On while one hears it. |

**Try this (F1):** Tap the table with one finger: it hisses once. Then set Low to 40 and High to 300: now it is a dull thud.

Also found by: noise, white noise, pink noise, brown noise, hiss, steam, wash, whoosh, filter, equalizer, lowpass, highpass, bandpass, sound effect, sfx, procedural sound, synth, oscillator noise, sound filter, rain sound.

### ToneSound

One tone, to build with: a beep at a touch, a hum, a signal. Pitch may move while it sounds.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Play** | event |  |  | Sounds once, for Length. Nothing wired: it sounds all the time. |
| **Attack** (More) | number | 0.01 s | 0.002 to 60 s | How long it takes to rise. |
| **Length** | number | 0.4 s | 0.01 to 60 s | How long one Play sounds until it is silent. |
| **Pitch** | number | 440 Hz | 10 to 16000 Hz | How high it is. Twice as much is one octave higher. |
| **Volume** | number | 1 | 0 to 1 | How loud it is: 0 is silent. |
| **Pan** (More) | number | 0 | -1 to 1 | Left or right: -1 is left, 0 the middle, 1 right. |
| **Fade Out** (More) | number | 1 s | 0 to 60 s | How long it takes to fall silent, when it is switched off and at the end of its block. |
| **Enabled** (More) | switch | on |  | Off: it fades out, and on again it fades in. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Shape** | choice | Sine | Sine, Triangle, Saw, Square | Sine is soft, Triangle clear, Saw and Square are sharp. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Playing** | switch | On while one hears it. |

**Try this (F1):** Tap the table with one finger, five times: the tone goes up, and then it begins again. Then set Shape to Square.

Also found by: tone, beep, note, oscillator, sine, square, saw, triangle, pitch, hum, signal, chime, blip, synth, synthesizer, sound effect, sfx.

### SoundPlace

Makes a sound come from a place: it gives the Volume and the Pan for any sound, from where the thing stands and where one looks from.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Place** | transform or point | nothing |  | Where the sound comes from: the Transform of the thing, or a point. |
| **Camera** | camera | nothing |  | Where one hears it from: the Camera of the Renderer. |
| **Listener** (More) | transform or point | nothing |  | The ears at a place instead of a camera, such as a puck. They look to the back. |
| **Near** | number | 500 | 0.001 or more | Up to this distance it is at full volume, in the units of the scene. |
| **Far** | number | 10000 | 0.001 or more | From this distance on it is silent. |
| **Metre** (More) | number | 100 | 0.001 or more | How many units are a metre. Only for Distance. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Volume** | number | Wire it to Volume of the sound. Not for a TurbineSound that has Distance: it would count twice. |
| **Pan** | number | Wire it to Pan of the sound. |
| **Distance** | number | How far away it is, in metres. For Distance of a TurbineSound. |

**Try this (F1):** Tap the table with one finger, near the puck and far from it. Tap on its left and on its right. Use two loudspeakers.

Also found by: spatial sound, distance, listener, ears, pan, stereo, attenuation, far, near, left right, audio source, surround, 3d sound, panner, sound position.

### PdSound

A wind, water or a wind turbine, ready to use, or a sound that you patch yourself in Pure Data. Each [r name] in the patch is a pin here, so a puck, a state or the picture can play it.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Strength** | number | 0.6 | 0 to 1 | From no wind at 0 to a storm at 1. |
| **Gust** | number | 0.5 | 0 to 1 | How much it comes and goes. |
| **Leaves** | number | 0.5 | 0 to 1 | How many leaves and how much grass it moves. |
| **Ropes** | number | 0.15 | 0 to 1 | How loud ropes and stays sing. |
| **Ear** | number | 0.2 | 0 to 1 | The rush of air at the ear itself. |
| **Rope** | number | 8 | 2 to 30 | How thick the ropes are, in mm. Thin ones sing higher. |
| **Volume** | number | 1 | 0 to 1 | How loud it is: 0 is silent. |
| **Pan** (More) | number | 0 | -1 to 1 | Left or right: -1 is left, 0 the middle, 1 right. |
| **Around** (More) | number | nothing |  | Where it comes from, in degrees, for headphones: 0 is in front, 90 right, 180 behind. With a value here Pan does not count. |
| **Fade In** (More) | number | 1 s | 0 to 60 s | How long it takes to become as loud as Volume. |
| **Fade Out** (More) | number | 1 s | 0 to 60 s | How long it takes to fall silent, when it is switched off and at the end of its block. |
| **Enabled** (More) | switch | on |  | Off: it fades out, and on again it begins anew. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Patch** | text | Wind | Wind, Water or Turbine: ready sounds, each with its own pins. Or the text of a .pd file of your own. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Playing** | switch | On while it plays. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Tap the table with one finger: the wind begins. Turn the puck to the right: it becomes a storm. Tap again: it fades away.

| More help patches | Try this |
| --- | --- |
| **PdSound: water at a boat** | Tap the table with one finger: you hear the sea, and it slaps at the boat. Then click Water and set Rush to 1: the boat goes. |
| **PdSound: the blade that one hears** | Tap the table with one finger: each blade swishes on its way down. Then click Turbine and set Distance to 2000: it is far away. |
| **PdSound: your own patch, a bell** | Tap the table with one finger: the bell rings. Turn the puck, and tap again: it is higher. |

Also found by: pure data, puredata, pd, libpd, patch, sound patch, synthesis, synthesizer, synth, dsp, procedural sound, generative sound, own sound, custom sound, sound design, max, sound effect, sfx, spatial sound, real wind, real water, real turbine, realistic sound, sound code, my sound, patch a sound.

## 2D

Shapes and words on a flat sheet.

- **Renderer:** Renderer
- **Shapes:** Rectangle, Circle, Arc, Line, Polygon, Star, Points, Path, SVGFile, Text, DrawPicture, QRCode
- **Group:** Group, Mask, Touchable
- **Paint:** Fill, Stroke, GradientPaint, Soft
- **Place:** Transform (SRT), Point (Join), Point (Split), Distance, Heading, PushAway, MakeRoom, SamplePath

### Renderer [2D]

Makes a picture of 2D drawings. The node shows it, and a double-click opens it larger. Wire its outputs Width and Height back to your drawings, and they also fit an upright screen.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Layers** | layer, or a list; several wires | nothing | The drawings. The one whose node stands highest on the canvas is behind. |
| **Background** | colour | black | The colour behind them, when Transparent is off. |
| **Transparent** | switch | on | On: where nothing is drawn, one sees through. |
| **Clear** (More) | switch | on | Off: what was drawn before stays, so things leave a trail. |
| **Enabled** (More) | switch | on | Off: the picture is empty. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Size** | choice | As the screen | As the screen, Own | As the screen: as large as the screen it goes to. Own: Width and Height count. |
| **Width** | number | 1920 px | 16 to 4096 px | How many pixels it is wide, when Size is Own. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels it is high, when Size is Own. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or a shader. |
| **Width** (More) | number | Its width in the units of a drawing. It is larger than 1000 on a wide screen. |
| **Height** (More) | number | Its height in the units of a drawing: always 1000. |

**Try this (F1):** The dot goes behind the card. Remove its wire, and wire it again: now it is in front.

Also found by: render, canvas, window, preview, draw, sheet, view.

### Rectangle

A rectangle, with sharp or round corners.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |
| **At** | point, or a list | 0, 0 |  | Where its middle stands. 0, 0 is the middle of the sheet; 1000 units are its height. |
| **Width** | number, or a list | 300 | 0 or more | How wide it is. |
| **Height** | number, or a list | 200 | 0 or more | How high it is. |
| **Round** | number, or a list | 0 | 0 or more | How round its corners are. 0 is sharp. |
| **Paint** | paint, or a list; several wires | nothing |  | How it is filled or outlined. Several wires lie over each other. Nothing wired: white. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The drawing, for the Layers of a Renderer or a Group. |

**Try this (F1):** Watch the bar grow. Then set Round to 60: its ends are round.

| More help patches | Try this |
| --- | --- |
| **Chart: bars out of a list** | Watch the bars rise. Then click Data and write other numbers in List, with a comma between them. |

Also found by: square, box, shape.

### Circle

A circle.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |
| **At** | point, or a list | 0, 0 |  | Where its middle stands. 0, 0 is the middle of the sheet; 1000 units are its height. |
| **Radius** | number, or a list | 100 | 0 or more | From its middle to its edge. |
| **Paint** | paint, or a list; several wires | nothing |  | How it is filled or outlined. Several wires lie over each other. Nothing wired: white. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The drawing, for the Layers of a Renderer or a Group. |

**Try this (F1):** Watch the dot grow. Then remove the wire on Radius, and write 480 there.

| More help patches | Try this |
| --- | --- |
| **People: a tail of light** | Watch the tails behind the walkers. Then click Feedback and set Stay to 0.99: they stay much longer. |

Also found by: ellipse, dot, disc, shape.

### Arc

A part of a ring, or a slice of a pie, clockwise from the top.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |
| **At** | point, or a list | 0, 0 |  | Where its middle stands. 0, 0 is the middle of the sheet; 1000 units are its height. |
| **Radius** | number, or a list | 200 | 0 or more | From its middle to its outer edge. |
| **Inside** | number, or a list | 150 | 0 or more | From its middle to its inner edge. 0 is a slice of a pie. |
| **From** | number, or a list | 0 turns |  | Where it begins: 0 is the top, 0.25 the right side. |
| **To** | number, or a list | 0.75 turns |  | Where it ends. From 0 to 1 is a whole ring. |
| **Paint** | paint, or a list; several wires | nothing |  | How it is filled or outlined. Several wires lie over each other. Nothing wired: white. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The drawing, for the Layers of a Renderer or a Group. |

**Try this (F1):** Watch the ring fill. Then set Inside to 0: it is a slice of a pie.

Also found by: pie, segment, ring, donut, part, gauge.

### Line

A straight line between two points. A Stroke on Paint says how thick it is.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |
| **From** | point, or a list | -150, 0 | The place where it begins. |
| **To** | point, or a list | 150, 0 | The place where it ends. |
| **Paint** | paint, or a list; several wires | nothing | How it is filled or outlined. Several wires lie over each other. Nothing wired: white. |
| **Enabled** (More) | switch | on | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The drawing, for the Layers of a Renderer or a Group. |

**Try this (F1):** Watch the lines turn into each other. Then set Count of Outside to 200.

Also found by: stroke, connect.

### Polygon

A shape through a list of points, with corners or as a curve.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |
| **Points** | list | 3 points |  | Its corners, a list of points. |
| **Closed** | switch | on |  | On: the last corner goes back to the first one. |
| **Smooth** | number | 0 | 0 to 1 | 0 has corners, 1 is a soft curve. |
| **Paint** | paint, or a list; several wires | nothing |  | How it is filled or outlined. Several wires lie over each other. Nothing wired: white. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The drawing, for the Layers of a Renderer or a Group. |

**Try this (F1):** Watch the corners get round. Then set Count to 3: a triangle, and a soft one.

Also found by: points, path, shape, curve, polyline.

### Star

A star, or a regular shape: Inside 1 and 3 spikes is a triangle.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |
| **At** | point, or a list | 0, 0 |  | Where its middle stands. 0, 0 is the middle of the sheet; 1000 units are its height. |
| **Radius** | number, or a list | 150 | 0 or more | From its middle to its points. |
| **Inside** | number, or a list | 0.5 | 0 to 1 | How deep it goes in between the points. 1 is a regular shape without spikes. |
| **Spikes** | number | 5 | 3 to 200 | How many points it has. |
| **Paint** | paint, or a list; several wires | nothing |  | How it is filled or outlined. Several wires lie over each other. Nothing wired: white. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The drawing, for the Layers of a Renderer or a Group. |

**Try this (F1):** Watch the spikes grow. Then set Spikes to 40: it is like a sun.

Also found by: polygon, triangle, hexagon, spikes, shape.

### Points

A dot at each point of a list. Lists on Size and on the paint give each dot its own.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |
| **Points** | list | 3 points |  | Where the dots are, a list of points. |
| **Size** | number, or a list | 20 | 0 or more | How large a dot is. A list gives each dot its own size. |
| **Shape** (More) | choice | Round | Round, Square | Round dots or square ones. |
| **Paint** | paint, or a list; several wires | nothing |  | How it is filled or outlined. Several wires lie over each other. Nothing wired: white. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The drawing, for the Layers of a Renderer or a Group. |

**Try this (F1):** Watch the wave run through the dots. Then set Shape to Square.

Also found by: dots, particles, plot, pointcloud, many dots.

### Path [2D]

A shape from a drawing program, as an SVG path. With Part it draws itself.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |
| **SVG Path** | text | M-100 0 C-50 -100 50 100 100 0 |  | The shape, in the letters and numbers of an SVG path. |
| **Part** | number | 1 | 0 to 1 | How much of its line is drawn, from its start. 1 is all of it. |
| **Paint** | paint, or a list; several wires | nothing |  | How it is filled or outlined. Several wires lie over each other. Nothing wired: white. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The drawing, for the Layers of a Renderer or a Group. |

**Try this (F1):** Watch the line grow. Then set Speed of the LFO to 0.1: it is drawn slowly.

Also found by: svg, curve, shape, draw, logo, bezier.

### SVGFile

A drawing from a drawing program, an SVG file. It is sharp at every size and keeps its colours. Part Name shows one part of it, and with Part it draws itself.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |
| **Part Name** | text | empty |  | Only this part of the drawing, at its place, by its name in the drawing program. Empty: all of it. |
| **Size** | number, or a list | 400 | 0 or more | How high the whole drawing is; its width follows. 0 leaves it as it was made. |
| **Part** | number | 1 | 0 to 1 | How much of all its lines is drawn, one after the other. 1 is all of it. |
| **Colour** | colour, or a list | nothing |  | One colour for everything in it. Nothing set: its own colours. A list gives each copy its own. |
| **Opacity** | number, or a list | 1 | 0 to 1 | 1 is solid, 0 cannot be seen. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **File** | content | nothing | The drawing, an SVG file. It must be in the project. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The drawing, for the Layers of a Renderer or a Group. |
| **Names** | text, or a list | The names of its parts, a list. |
| **Width** | number | How wide the whole drawing is, before Transform. |
| **Height** | number | How high the whole drawing is, before Transform. |

**Try this (F1):** Watch the tree draw itself. Then write "Apples" in Part Name: only the apples are left.

Also found by: svg, vector, drawing, illustration, icon, logo, artwork, graphic, symbol, illustrator, inkscape, figma, affinity, import, load, parts, svgloader, load svg, vector graphic, vectorimage, clipart, pictogram, drawing file, coloured paths, line drawing, layers of a drawing.

### Text [2D]

Words on the sheet, in one line or several. 0, 0 is its middle, its height 1000. Part: letter by letter, as a typewriter.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |
| **At** | point, or a list | 0, 0 |  | The middle of the lines. 0, 0 is the middle of the sheet; 1000 units are its height. |
| **Text** | text, or a list | Text |  | The words. A list gives a text for each copy. |
| **Size** | number, or a list | 80 | 0 or more | How high a capital letter is. |
| **Break** (More) | number, or a list | 0 | 0 or more | How wide a line may be before a new one begins. 0 never breaks. |
| **Part** (More) | number, or a list | 1 | 0 to 1 | How many of its letters are seen, from the first. 1 is all. An Animator here writes it letter by letter. |
| **Align** | choice | Middle | Middle, Left, Right | Which side of the words stands at its place. |
| **Paint** | paint, or a list; several wires | nothing |  | How it is filled or outlined. Several wires lie over each other. Nothing wired: white. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Font** | text | empty | A font file of the project, or the name of a font on this PC, which works only there. Empty: the usual one. |
| **Bold** | switch | off | On: thick letters. |
| **Italic** | switch | off | On: leaning letters. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The drawing, for the Layers of a Renderer or a Group. |

**Try this (F1):** Click Text and write something else. Then set Break to 700: it goes on in a new line.

| More help patches | Try this |
| --- | --- |
| **Typewriter: a text writes itself** | Watch the words come, letter by letter. Then click LFO and set Speed to 0.3: it writes quicker. |

Also found by: words, letters, title, font, type, write, text size, font size, big words, typewriter, letter by letter, writes itself, reveal text.

### DrawPicture

A picture on the sheet: an image, a film, a shader or another Renderer.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |
| **Picture** | picture | nothing |  | The image, the film or the shader to draw. |
| **At** | point, or a list | 0, 0 |  | Where its middle stands. 0, 0 is the middle of the sheet; 1000 units are its height. |
| **Height** | number, or a list | 400 | 0 or more | How high it is. Its width follows the picture. |
| **Opacity** | number, or a list | 1 | 0 to 1 | 1 is solid, 0 cannot be seen. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The drawing, for the Layers of a Renderer or a Group. |

**Try this (F1):** Watch the film on its sheet. Then set Height to 1000: the film covers all, and the title stays.

Also found by: image, film, photo, texture, sprite.

### QRCode

A code that a phone reads with its camera, and then opens a page. Write in words beside it what will open.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |
| **At** | point, or a list | 0, 0 |  | Where its middle stands. 0, 0 is the middle of the sheet; 1000 units are its height. |
| **Text** | text, or a list | https://example.org |  | What the phone gets: an address with https:// in front, or any words. Shorter is easier to read. |
| **Size** | number, or a list | 200 | 0 or more | How wide it is, with the free border around it. |
| **Ground** | switch | on |  | On: a white field behind the code, with the border that a phone needs. Leave it on when you can. |
| **Paint** | paint, or a list; several wires | nothing |  | The colour of the code. Nothing wired: black. Take a dark one. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The drawing, for the Layers of a Renderer or a Group. |
| **Fits** (More) | switch | Off when the text is too long for a code. Then nothing is drawn. |

**Try this (F1):** Read the code with the camera of your phone. Every five seconds it is another one.

Also found by: qr, barcode, code, phone, link, url, address, website, scan, camera, smartphone, ticket, download.

### Group [2D]

Puts drawings over each other, so that one Transform moves them all.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |
| **Layers** | layer, or a list; several wires | nothing |  | The drawings that belong together. The one whose node stands highest on the canvas is behind. |
| **Opacity** | number | 1 | 0 to 1 | 1 is solid, 0 cannot be seen. |
| **Mix** (More) | choice | Over | Over, Add, Multiply, Screen, Difference | How it is laid over what is behind it. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The drawing, for the Layers of a Renderer or a Group. |

**Try this (F1):** Watch the sign swing: card and word go together. Then set Opacity of the Group to 0.5: both get pale.

Also found by: layers, together, order.

### Mask [2D]

Shows drawings only inside of another shape.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Layers** | layer, or a list; several wires | nothing | The drawings that are cut. |
| **Mask** | layer | nothing | The shape that cuts them. |
| **Invert** | switch | off | On: they are seen only outside of the shape. |
| **Enabled** (More) | switch | on | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The drawing, for the Layers of a Renderer or a Group. |

**Try this (F1):** Watch the sea in the word. Then switch Invert on: the word is a hole in the sea.

Also found by: clip, cut, hole, stencil.

### Touchable [2D]

Makes drawings that a finger can touch.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Layers** | layer, or a list; several wires | nothing | What a finger can touch. Of cards only the plates, not the words. |
| **Enabled** (More) | switch | on | Off: a finger does nothing. The drawings are still seen. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The same drawings, for the Layers of a Renderer. |
| **Down** | switch | On as long as a finger is on it. |
| **Which** | number | Which one was touched last: 0 is the first. The words on three cards count too, as 3 to 5. |
| **Tapped** | event | Fires when one is tapped. |
| **At** (More) | point | Where the finger is, also beside the drawing: in units, from the middle. It stays there when the finger is lifted. |

**Try this (F1):** Tap the card in the large picture beside the nodes. It gets warm, and cold again.

Also found by: tap, press, pick, mouse, finger, click, interaction, hittest, hit, test, raycast, multitouch, touch, hover, drag, button.

### Fill [2D]

Fills a shape with one colour.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Colour** | colour, or a list | white |  | The colour inside the shape. |
| **Opacity** | number, or a list | 1 | 0 to 1 | 1 is solid, 0 cannot be seen. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Paint** | paint | The paint, for the input Paint of a shape. |

**Try this (F1):** Watch the colour change. Then set Opacity to 0.4: the circle shines through.

Also found by: colour, paint, inside, opacity, transparent.

### Stroke

Draws the outline of a shape. Wire a Fill too, and both are drawn.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Colour** | colour, or a list | white |  | The colour of the line. |
| **Width** | number, or a list | 6 | 0 or more | How thick the line is. |
| **Opacity** | number, or a list | 1 | 0 to 1 | 1 is solid, 0 cannot be seen. |
| **Dash** (More) | number | 0 | 0 or more | How long each piece of the line is. 0 is one whole line. |
| **Dash Phase** (More) | number | 0 turns |  | Pushes the pieces along the line. 1 is one piece and one gap. |
| **Ends** (More) | choice | Round | Round, Flat | Round ends or flat ones. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Paint** | paint | The paint, for the input Paint of a shape. |

**Try this (F1):** Watch the dashes run. Then set Dash to 0: it is one whole line.

Also found by: line, outline, border, contour, dash.

### GradientPaint

Fills a shape with two colours that go softly into each other.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **From** | colour, or a list | white |  | The first colour. |
| **To** | colour, or a list | black |  | The second colour. |
| **Kind** | choice | Linear | Linear, Radial, Around | Linear goes across, Radial goes from the middle outwards, Around goes like a clock. |
| **Angle** | number | 0° |  | Where it goes: 0 is to the right, 90 is down. |
| **Opacity** | number, or a list | 1 | 0 to 1 | 1 is solid, 0 cannot be seen. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Paint** | paint | The paint, for the input Paint of a shape. |

**Try this (F1):** Watch the colours turn. Then set Kind to Radial: from the middle to the edge.

Also found by: linear, radial, colour, fade.

### Soft

Makes a paint soft, lets it glow, or gives it a shadow.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Paint** | paint | nothing |  | The paint that is made soft. |
| **Blur** | number | 0 | 0 or more | How soft its edge is. 0 is sharp. |
| **Glow** | number | 0 | 0 or more | How far it shines. 0 is none. |
| **Shadow** | number | 0 | 0 or more | How soft its shadow is. 0 is none. |
| **Shadow At** (More) | point | 10, 10 |  | Where the shadow falls: X to the right, Y down. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Paint** | paint | The paint, for the input Paint of a shape. |

**Try this (F1):** Watch the light around the word. Then set Blur to 10: the line itself gets soft.

Also found by: blur, glow, shadow, neon.

### Transform (SRT) [2D]

Says where a thing is, how large it is and how it is turned. Wire it to the Transform of the thing. On the table it counts in mm; in a picture, 0, 0 is the middle and 1000 units are the height.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Transform In** | transform, or a list | nothing | Another Transform that carries this one: when that moves, this moves with it. |
| **At** | point, or a list | 0, 0 mm | A place that is added, as the At of a puck. The thing goes with it. |
| **Rotation** | number, or a list | 0° | How far it is turned, clockwise. 90 is a quarter of a turn. |
| **Scale X** (More) | number, or a list | 1 | How wide it is: 1 stays as it is, 2 is twice as wide. |
| **Scale Y** (More) | number, or a list | 1 | How high it is: 1 stays as it is, 2 is twice as high. |
| **Translate X** | number, or a list | 0 mm | Moves it to the right. Below 0 it goes to the left. |
| **Translate Y** | number, or a list | 0 mm | Moves it down. Below 0 it goes up. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Transform** | transform, or a list | The place, for the input Transform of a thing or of a picture. |

**Try this (F1):** Move the puck and turn it. The kite goes with it. Then set Translate Y to 250: it flies on the other side.

Also found by: transform, srt, move, rotate, scale, place, size, position, turn, table, transformsrt, translate.

### Point (Join)

Makes a point from X and Y. Two lists give a list of points.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **X** | number, or a list | 0 | From left to right. |
| **Y** | number, or a list | 0 | From top to bottom. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Point** | point, or a list | Both together, for the input At of a shape. |

**Try this (F1):** Watch the dot: one wave moves it sideways, the other one up and down. Then set Speed of Down to 0.2.

Also found by: vector, xy, pack, place, position, make, vector2, vec2, join xy.

### Point (Split)

The X and the Y of a point, or of each point of a list.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Point** | point, or a list | 0, 0 | A place, as the At of a puck. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **X** | number, or a list | Its place from left to right. |
| **Y** | number, or a list | Its place from top to bottom. |

**Try this (F1):** Watch the balls and their shadows. The shadows take X from the balls, but not Y.

Also found by: vector, xy, unpack, place, position, vector2, vec2, split xy.

### Distance

How far apart two places are, and in which direction the second one lies. The closer the two pucks, the brighter the light.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **From** | point, or a list | 0, 0 | The first place. |
| **To** | point, or a list | 0, 0 | The second place. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Distance** | number, or a list | How far it is, in the same measure as the places: mm on the table. |
| **Angle** | number, or a list, in degrees | Where To lies, seen from From. 0 is up, 90 is to the right. |

**Try this (F1):** Watch the dot: near the middle it is large. Then click Distance and move From: now it is large at another place.

Also found by: how far, length between, angle, angle between, direction, near, close, proximity, towards, vector length.

### Heading

Turns each thing so that it looks where it goes. Points go in, and Transform is ready for a shape or a picture.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Points** | point, or a list | 0, 0 |  | The places that move, such as Points of a Wanderer or of PushAway. One that rests keeps looking as it did. |
| **Smooth** (More) | number | 0.15 s | 0 to 10 s | How softly it turns. 0 turns at once. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Looks** | choice | Right | Right, Down, Left, Up | Which way the drawing itself looks. |
| **Upright** | switch | on |  | On: it never lies on its back. On its way back it is mirrored. Only when it looks to the right or to the left. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Transform** | transform, or a list | Place and turn together, for Transform of a shape. Wire nothing to its At. |
| **Angle** | number, or a list, in degrees | Where each goes: 0 is to the right, 90 is down. |

**Try this (F1):** Watch the paper planes: each one looks where it flies. Then set Smooth to 1: they turn slowly.

Also found by: look where you go, look ahead, look where it goes, direction of travel, face forward, direction, orientation, orient, velocity, steer, turn towards, align, swim, fly, follow the way, lookat 2d, look at, rotate to direction, turn to movement, bearing, nose first, autorotate, auto rotate.

### PushAway

Points make room for a puck or a finger, and come back behind it. Each point stays the same one in the list. For copies in 3D, take MovePoints.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Points** | point, or a list | 0, 0 |  | The points that make room, such as Points of a Wanderer or of a GridSpread. |
| **Places** | point, or a list; several wires | nothing |  | What they keep away from: At of a Puck, Points of Touches. In the same Units as Points. |
| **Radius** | number, or a list | 120 | 0 or more | How far around a place it stays free, when Strength is 1. A list gives each place its own. |
| **Strength** | number, or a list; several wires | 1 | -1 to 1 | 0 does nothing, below 0 they attract. Wire Here of the Puck, through a Damper for a soft start. One for each place. |
| **Soft** (More) | number | 0.5 | 0 to 1 | How far outside the Radius the others make room too. 0: only those inside it, 1: up to three times as far. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **Points** | point, or a list |  | The same points in the same order, moved. |
| **Angle** | number, or a list, in degrees |  | Where each was pushed to: 0 is to the right, 90 is down. For Rotation. Not pushed: 0. |
| **Near** | number, or a list | 0 to 1 | How near each is to a place: 1 is on it, 0 is too far away to feel it. |

**Try this (F1):** Watch the dots make room for the large one. Then set Strength to -1: now they come to it.

| More help patches | Try this |
| --- | --- |
| **Things step aside for people** | Watch the dots make room for each walker. Then click PushAway and set Radius to 350. |

Also found by: push, push away, repel, repulsion, avoid, attract, attractor, magnet, force, force field, make room, keep out, obstacle, step aside, swerve, away from finger, displace points, separate, separation, clearance, scare, scatter from finger, flee, shy, bubble around.

### MakeRoom

Finds a free place for words beside their thing: not on another thing, not on other words, not over the edge. They stay where they are until something comes in the way.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **At** | point, or a list | 0, 0 |  | Where its middle stands. 0, 0 is the middle of the sheet; 1000 units are its height. |
| **Radius** | number, or a list | 50 | 0 or more | How large the thing is, or the ring round it. |
| **Text** | text, or a list | empty |  | The words. Wire the same to a Text2D. Empty: nothing to place. |
| **Size** | number, or a list | 30 | 0 or more | How large the letters are, as Size of the Text2D. |
| **Break** (More) | number | 0 | 0 or more | How wide a line may get, as Break of the Text2D. 0: one line. |
| **Keep Clear** | point, or a list | 0, 0 |  | What else the words must not cover, such as At of a Puck. |
| **Clear Radius** | number, or a list | 0 | 0 or more | How large each of these is. 0: it does not count. |
| **Angle** (More) | number | 0° |  | How far the words are turned, for a reader at another side of the table. |
| **Ratio** (More) | number | 1.778 | 0 or more | Width of the picture through its height. |
| **Time** (More) | number | 0.4 s | 0 s or more | How long they take to another place. 0: at once. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **At** | point, or a list | The middle of the words. Wire it to At of the Text2D. |
| **Free** (More) | switch, or a list | Off when there is no free place near it. Then it has the best one there is. |
| **Width** (More) | number, or a list | About how wide the words are. |
| **Height** (More) | number, or a list | About how high they are. |

**Try this (F1):** Watch the names while the large disc moves about: each name goes to a free side. Click MakeRoom and set Radius to 120.

Also found by: label, labels, label placement, names beside, callout, caption, avoid overlap, words overlap, overlapping text, keep apart, annotation, legend, free place.

### SamplePath

Gives a place on a line and the direction of the line there, for things that travel. The line is an SVG path, as for Path.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **SVG Path** | text | M-100 0 C-50 -100 50 100 100 0 | The line, in the letters and numbers of an SVG path. The same text in a Path draws it. |
| **Part** | number, or a list | 0 | Where on the line: 0 is its start, 1 its end. The speed is even. A list gives many places. |
| **Loop** (More) | switch | on | On: above 1 it begins again. Off: it stays at the end. |
| **Closed** (More) | switch | off | On: from the end it goes straight back to the start. |
| **Transform** (More) | transform | nothing | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Points** | point, or a list | The place on the line. For At of a shape. |
| **Angle** | number, or a list, in degrees | The direction of the line there. In Rotation, a drawing that looks to the right then looks where it goes. |
| **Length** | number | How long the whole line is, in units. |

**Try this (F1):** Watch the arrow go along the line, and look where it goes. Then set Speed of the LFO to 0.05: it goes slowly.

Also found by: point on path, along a path, along a line, follow path, follow line, motion path, path animation, walk, travel, rail, track, spline, curve, bezier, svg, places on a line, sampler, figure eight, figure of eight, lemniscate, pathfollower, pathfollow, getpoint, get point at, point on spline, path point, point path, position on line, along line, arrow on a line, run along, circuit, route on a map.

## 3D

Things, light and cameras, and the picture of them.

- **Renderer:** Renderer
- **Shapes:** Box, Sphere, Plane, Cylinder, Torus, Capsule, Quad, Text, Path, Curve, ModelFile, AxisAndGrid
- **Group:** Group, Touchable, ModelParts
- **Points:** Scatter, CopyToPoints, MovePoints, Flock, ParticleSystem, TouchPlaces
- **Material:** ColourMaterial, PBRMaterial, GlassMaterial, ShaderMaterial
- **Light:** DirectionalLight, PointLight, SpotLight, AmbientLight, SkyboxLight, Fog
- **Water:** Sea, FoamRing, Wake, FoamPatch
- **Camera:** Camera, OrbitCamera, WorldToScreen
- **Effects:** Effects
- **Place:** Transform (SRT), Decompose
- **Your own:** ThreeJS, SceneFile, Layer

### Renderer [3D]

Makes a picture of a 3D scene. The node shows it, and a double-click opens it larger. Without a lamp it brings its own light.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Scene** | entity, or a list; several wires | nothing |  | Everything one sees, with its lights. Several wires stand together. |
| **Camera** | camera | nothing |  | From where one looks. Nothing wired: the mouse moves the view on the node. |
| **Effects** | effects | nothing |  | What is done to the finished picture, from the node Effects. |
| **Background** | colour | black |  | The colour behind everything. |
| **Opacity** (More) | number | 1 | 0 to 1 | How solid the background is. At 0 one sees through it. |
| **Enabled** (More) | switch | on |  | Off: the picture is empty. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Size** | choice | As the screen | As the screen, Own | As the screen: as large as the screen it goes to. Own: Width and Height count. |
| **Width** | number | 1920 px | 16 to 4096 px | How many pixels it is wide, when Size is Own. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels it is high, when Size is Own. |
| **Edges** (More) | choice | Automatic | Automatic, Fast, Best | How smooth the edges are. Best costs a lot in 4K. Fast is for a small computer. Automatic: best in Full HD, fast in 4K. |
| **Resolution** (More) | choice | Automatic | Automatic, Full | Automatic: on a slow graphics card the scene is drawn smaller and enlarged. Full: never. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or a shader. |
| **Width** (More) | number | Its width in the units of a drawing. It is larger than 1000 on a wide screen. |
| **Height** (More) | number | Its height in the units of a drawing: always 1000. |

**Try this (F1):** Double-click the picture on the Renderer: a window opens. Pull it with the mouse, and turn the wheel.

Also found by: render, scene, window, preview, texture, view, camera, rootscene, scenewindow.

### Box [3D]

A box, in a 3D scene.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **Size X** | number, or a list | 200 | 0 or more | How wide it is. |
| **Size Y** | number, or a list | 200 | 0 or more | How high it is. |
| **Size Z** | number, or a list | 200 | 0 or more | How deep it is. |
| **Round** (More) | number, or a list | 0 | 0 or more | How round its edges are. 0 is sharp. |
| **Material** | material | nothing |  | What its surface looks like. Nothing wired: plain grey. |
| **Shadow** (More) | switch | on |  | On: it throws a shadow. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the box get longer. Then click the Box and set Round to 50: its edges are soft.

Also found by: cube, shape, mesh.

### Sphere [3D]

A ball, in a 3D scene.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **Radius** | number, or a list | 100 | 0 or more | From its middle to its surface. |
| **Detail** (More) | number | 48 | 3 to 128 | How many parts the round surface has. More is smoother, and slower. |
| **Material** | material | nothing |  | What its surface looks like. Nothing wired: plain grey. |
| **Shadow** (More) | switch | on |  | On: it throws a shadow. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the ball grow. Then click the Sphere and set Detail to 4: now you see its corners.

Also found by: ball, globe, shape, mesh.

### Plane [3D]

A flat rectangle: a ground or a wall.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **Width** | number, or a list | 400 | 0 or more | How wide it is. |
| **Height** | number, or a list | 400 | 0 or more | How deep it is as a ground, how high it is as a wall. |
| **Facing** | choice | Up | Up, Front | Up is a ground. Front is a wall. |
| **Detail** (More) | number | 1 | 1 to 512 | How many parts each side has. Only a material that moves the surface needs more than 1. |
| **Material** | material | nothing |  | What its surface looks like. Nothing wired: plain grey. |
| **Shadow** (More) | switch | on |  | On: it throws a shadow. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the shadow on the Plane. Then set Facing of the Plane to Front: it stands up like a wall.

Also found by: quad, ground, floor, wall, card, shape, mesh.

### Cylinder [3D]

A cylinder or a cone.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **Radius** | number, or a list | 100 | 0 or more | How wide it is at the bottom, from the middle. |
| **Top** | number, or a list | 100 | 0 or more | How wide it is at the top, from the middle. 0 is a cone. |
| **Height** | number, or a list | 200 | 0 or more | How high it is. |
| **Detail** (More) | number | 48 | 3 to 128 | How many parts the round surface has. More is smoother, and slower. |
| **Material** | material | nothing |  | What its surface looks like. Nothing wired: plain grey. |
| **Shadow** (More) | switch | on |  | On: it throws a shadow. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch it: at Top 0 it is a cone. Then click the Cylinder and set Detail to 4: a pyramid.

Also found by: cone, tube, pipe, shape, mesh.

### Torus [3D]

A ring with a round tube, like a tyre.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **Radius** | number, or a list | 100 | 0 or more | From its middle to the middle of the tube. |
| **Thickness** | number, or a list | 50 | 0 or more | How thick the tube is. |
| **Part** (More) | number, or a list | 1 | 0 to 1 | How much of the ring is there. 1 is all of it. |
| **Detail** (More) | number | 64 | 3 to 256 | How many parts the round surface has. More is smoother, and slower. |
| **Material** | material | nothing |  | What its surface looks like. Nothing wired: plain grey. |
| **Shadow** (More) | switch | on |  | On: it throws a shadow. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the ring close and open. Then set Thickness to 200.

Also found by: ring, donut, shape, mesh.

### Capsule [3D]

A cylinder with round ends.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **Radius** | number, or a list | 60 | 0 or more | How thick it is, from the middle. |
| **Length** | number, or a list | 160 | 0 or more | How long it is between its round ends. |
| **Material** | material | nothing |  | What its surface looks like. Nothing wired: plain grey. |
| **Shadow** (More) | switch | on |  | On: it throws a shadow. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the ball become a pill. Then set Radius to 150.

Also found by: pill, shape, mesh.

### Quad

A film or an image that stands in the 3D scene.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **Picture** | picture | nothing |  | The film or image on it. Nothing wired: nobody sees it but you. |
| **Size** | number, or a list | 400 | 0 or more | How high it is. Its width follows the picture. |
| **Facing** | choice | Front | Front, Up, Camera | Front stands, Up lies on the ground, Camera always turns to who looks. |
| **Opacity** | number, or a list | 1 | 0 to 1 | 1 is solid, 0 cannot be seen. |
| **Lit** (More) | switch | off |  | On: the lamps of the scene light it. Off: it has its true colours. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the film from the left and from the right. Then set Facing to Camera: it always looks at you.

Also found by: picture, image, film, card, billboard, texture.

### Text [3D]

Words in the 3D scene, flat or thick.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **Text** | text, or a list | Text |  | The words. A list gives a text for each copy. |
| **Size** | number, or a list | 100 | 0 or more | How high a capital letter is. |
| **Depth** | number, or a list | 0 | 0 or more | How thick the letters are. 0 is flat. |
| **Align** (More) | choice | Middle | Middle, Left, Right | Which side of the words stands at its place. |
| **Material** | material | nothing |  | What its surface looks like. Nothing wired: plain grey. |
| **Shadow** (More) | switch | on |  | On: it throws a shadow. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Click Text and write your own name. Then set Depth to 0: the letters are flat like paper.

Also found by: words, letters, title, font, type, text size, font size.

### Path [3D]

A shape from an SVG path, in a 3D scene: flat, or thick like a plate.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **SVG Path** | text, or a list | M0 -100 C40 -40 70 -5 70 35 A70 70 0 0 1 -70 35 C-70 -5 -40 -40 0 -100 Z M30 35 A30 30 0 1 0 -30 35 A30 30 0 1 0 30 35 Z |  | The letters and numbers of a path, as a drawing program writes them. A list gives a path for each copy. |
| **Size** | number, or a list | 0 | 0 or more | How long its longest side is, around its middle. 0 leaves it as it was drawn, where it was drawn. |
| **Depth** | number, or a list | 30 | 0 or more | How thick it is. 0 is flat. |
| **Material** | material | nothing |  | What its surface looks like. Nothing wired: plain grey. |
| **Shadow** (More) | switch | on |  | On: it throws a shadow. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the drop turn: it has a hole. Then set Depth to 150: the plate becomes a block.

Also found by: svg, outline, extrude, shape, logo, icon, mesh, plate, extrude svg, extrusion, 3d logo, 3d icon, thick shape, cookie, cut out, silhouette.

### Curve

A smooth line through places, as a tube. Until lists arrive, you see a wave, and nobody else does.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **X** | number, or a list | 0 |  | A list: the places from left to right. |
| **Y** | number, or a list | 0 |  | A list: the heights. |
| **Z** | number, or a list | 0 |  | A list: the places from back to front. |
| **Thickness** | number | 6 | 0 or more | How thick the line is. |
| **Closed** | switch | off |  | On: its end goes back to its start. |
| **Part** | number | 1 | 0 to 1 | How much of it is drawn, from its start. 0 is nothing, 1 is all of it. |
| **Material** | material | nothing |  | What its surface looks like. Nothing wired: plain grey. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the line swing. Then set Thickness to 60, or set Count of Places to 12.

Also found by: line, path, tube, spline, wire, bezier.

### ModelFile

A 3D model of the project, a glb file. When the model has a movement, Time plays it.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **Size** | number, or a list | 0 | 0 or more | How long its longest side is, in units. 0: as it was made, and 1 m in the file is 1000 units, as high as the picture. |
| **Time** | number | 0 s | 0 s or more | Where its movement is. Wire a Stopwatch here. |
| **Material** (More) | material | nothing |  | Another surface for the whole model. Nothing wired: its own. |
| **Shadow** (More) | switch | on |  | On: it throws a shadow. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **File** | content | nothing | The model, a glb file. It must be in the project. |
| **Animation** | text | empty | The name of its movement. Empty: the first one. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the wheel of the mill. Then click ModelFile and set Size to 300.

Also found by: gltf, glb, object, mesh, import, load, blender.

### AxisAndGrid

Lines that show where things are: X red, Y green, Z blue. A square is 100 units.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **Size** | number | 1000 | 0 or more | How wide the grid is. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Count the squares: the box goes three to the left and three to the right. Each square is 100.

Also found by: helper, measure, guide.

### Group [3D]

Puts things together, so that one Transform moves them all.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **Entities** | entity, or a list; several wires | nothing | The things that belong together. Several wires are taken. |
| **Enabled** (More) | switch | on | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the three things turn together. Then click Spin and set Rotate X to 60: all of them lean.

Also found by: children, parent, scene, together.

### Touchable [3D]

Makes things of a 3D scene that a finger can touch, on the table or on a touch screen.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Entities** | entity, or a list; several wires | nothing | The things that a finger can touch. |
| **Enabled** (More) | switch | on | Off: a finger does nothing. The things are still seen. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The same things, for the Scene of a Renderer. |
| **Down** | switch | On as long as a finger is on it. |
| **Which** | number | Which one was touched last: 0 is the first. The words on three cards count too, as 3 to 5. |
| **Tapped** | event | Fires when one is tapped. |
| **At** (More) | point | Where the finger is: on the table in mm, as Touches says it; in a picture in units, from its middle. |

**Try this (F1):** Tap the box on the table: it gets warm, and cold again.

Also found by: tap, press, pick, mouse, finger, click, interaction, hittest, hit, test, raycast, multitouch, touch, hover, drag, button.

### ModelParts

The parts of a model by their names: a finger selects one with a tap, or a wire says which. It lights up, and you learn its name and where it is.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Entities** | entity, or a list; several wires | nothing |  | The model: a ModelFile. Its parts are the objects with a name in the file, as Blender shows them. |
| **Select** | text | empty |  | The name of a part. A new name selects it, as a finger does; empty selects nothing. The last word counts. |
| **Clear** | event |  |  | Selects nothing any more. |
| **Words** | text | empty |  | What to say about the parts, a line for each: its name, a colon, and the words. Roof: It turns to the wind. |
| **Colour** | colour | #ff991a |  | The light of the selected part. |
| **Glow** | number | 0.35 | 0 or more | How much the selected part shines. |
| **Others** | number | 1 | 0 to 1 | How bright all the other parts are while one is selected. 1 changes nothing. |
| **Material** (More) | material | nothing |  | Another surface for the selected part, instead of the light. |
| **Enabled** (More) | switch | on |  | Off: a finger selects nothing. What is selected stays. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The same model, for the Scene of a Renderer. |
| **Part** | text | The name of the selected part. Empty: none. |
| **Text** | text | What Words says about the selected part. |
| **Selected** | event | Fires when another part is selected, and X, Y, Z and Size are its own by then. |
| **Cleared** | event | Fires when nothing is selected any more, also after a tap beside the model. |
| **X** | number | The middle of the selected part in the scene. |
| **Y** | number | The same, Y. |
| **Z** | number | The same, Z. |
| **Size** | number | How large the selected part is, all around. |
| **Which** (More) | number | Which copy of the model it is, from 0. -1: all of them, because a wire has chosen. |
| **Parts** (More) | text, or a list | The names of all parts. |
| **Answer** (More) | list | Only for the program: what the picture has said last. |

**Try this (F1):** Tap the wheel, the roof or the door in the large picture. It gets light, and its words come.

Also found by: part, piece, select, pick, tap, touch, highlight, name, mesh, object, glb, model, explode, submodel, component.

### Scatter

Lays points on the surface of a shape or a model, evenly or where a picture is bright. CopyToPoints puts a thing on each.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Entities** | entity, or a list; several wires | nothing |  | The shape, model or Group that gets the points. To see it too, wire it to the Renderer as well. |
| **Count** | number | 100 | 0 to 100000 | How many points there are, up to 100,000. More are added at the end; the others stay where they are. |
| **Seed** | number | 0 |  | Another number gives other places. The same number always gives the same ones. |
| **Distance** | number | 0 | 0 or more | How far the points keep from each other, at least. 0: they lie as they fall. If no more fit, there are fewer. |
| **Slope** | number | 180° | 0 to 180° | Only where the surface is not steeper than this. 180 is everywhere, 90 the upper half, 20 only what is nearly flat. |
| **Density** (More) | picture | nothing |  | A picture on the surface, as a material lays it there. Bright parts get points, black ones none. |
| **Size** (More) | number, or a list | 1 | 0 or more | How large each point is: what stands on it gets this size. A list gives each point its own. |
| **Colour** (More) | colour, or a list | white |  | Colours what CopyToPoints puts there. A list gives each point its own. |
| **Index** (More) | number | 0 |  | The number of the point that X, Y and Z tell of. 0 is the first. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Points** | points | The points, for CopyToPoints, or for Transform of any 3D thing. |
| **Found** | number | How many points there really are. 0 while a model is still loading. |
| **X** (More) | number | Where the point Index is, from left to right. |
| **Y** (More) | number | How high the point Index is. |
| **Z** (More) | number | Where the point Index is, from back to front. |

**Try this (F1):** Watch the lamps on the mill: they turn with its wheel. Then click Scatter and set Count to 1000.

Also found by: points, surface, distribute, faces, sample, random, spread, mesh, from, volume, pointcloud, attribute, houdini, geometry.

### CopyToPoints

Puts a copy of a thing on each point, standing on the surface: trees on a hill, stones on a ball.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Moves all copies together. A list repeats all of them. |
| **Entities** | entity, or a list; several wires | nothing |  | What is copied: a shape, a model or a Group. With several wires each point gets one of them. |
| **Points** | points, transform or point, or a list | nothing |  | Where the copies stand: points of a Scatter, a list of Transforms, or Points of GridSpread. Nothing wired: one copy. |
| **Size** | number, or a list | 1 | 0 or more | How large each copy is. 2 is double. A list gives each point its own. |
| **Random Size** | number | 0 | 0 to 1 | How different their sizes are. 0: all the same. 0.5: from half to one and a half. |
| **Turn** | number, or a list | 0° |  | Turns each copy around the direction it stands in. |
| **Random Turn** | number | 0 | 0 to 1 | How differently they are turned. 0: not at all, 1: in all directions. |
| **Offset** (More) | number, or a list | 0 |  | Moves each copy away from the surface. Below 0 it sinks in. |
| **Upright** | switch | off |  | On: they stand up like trees on a hill. Off: they stand off the surface like the needles of a hedgehog. |
| **On Foot** (More) | switch | on |  | On: a single shape stands on the surface. Off: its middle is there. A model or a Group always stands as it was made. |
| **Choose** (More) | choice | By chance | By chance, In turn | Which of several things a point gets: by chance, or one after the other. |
| **Seed** (More) | number | 0 |  | Another number gives other sizes, turns and choices. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the spikes grow. Then click CopyToPoints and switch Upright on: all of them point up.

Also found by: instance, on, points, instancer, instancing, gpu, graphics, card, many, copies, copy, stamp, clone, duplicate, attach, trees, grass, houdini.

### MovePoints

Moves points: wind, a wave, a swarm, or away from a finger. It goes between Scatter and CopyToPoints.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Points** | points, transform or point, or a list | nothing |  | The points that move: of a Scatter, a list of Transforms, or Points of GridSpread. |
| **Move** | choice | Wind | Wind, Wave, Noise, Swirl, Lean Away, Push Away | Wind and Lean Away lean each copy from its foot. The others move it: Push Away moves it away from Places. |
| **Amount** | number | 20 |  | How strong it is. For Wind and Lean Away in degrees, for the others how far they go. |
| **Speed** | number | 1 |  | How quick it is. At 1 a wave passes in four seconds. A change makes no jump. |
| **Scale** | number | 400 | 1 or more | How large the waves are. Small: neighbours move differently. Large: they move together. |
| **Direction** (More) | number | 0° |  | Where the wind or the wave goes. 0 is to the right, 90 to the back. Noise does not use it. |
| **Time** | number | 0 s |  | The seconds of the movement. Wire a Stopwatch here. Lean Away and Push Away do not need it. |
| **Places** (More) | transform, point or points, or a list; several wires | nothing |  | For Lean Away and Push Away: Places of TouchPlaces, or on the table Points of Touches and At of a Puck. |
| **Reach** (More) | number | 200 | 1 or more | How far around a place the copies are pushed. |
| **Strength** (More) | number, or a list | 1 |  | How strong the places are. Below 0 they attract. A list gives each place its own. |
| **Return** (More) | number | 1 s | 0 to 60 s | How long the copies need to come back when the finger has left. |
| **Enabled** (More) | switch | on |  | Off: the points are where they were laid. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Points** | points | The moved points, for CopyToPoints or for another MovePoints. |

**Try this (F1):** Watch the wind go over the grass. Then click MovePoints and set Amount to 70: a storm.

Also found by: wind, sway, wave, noise, swirl, swarm, drift, flutter, breeze, grass, meadow, gpu, instancing, animate, motion, jitter, turbulence, points, push, away, repel, attract, magnet, force, part, finger, puck, field.

### Flock

A group that swims or flies together, like fish or birds. It goes round things, comes to a place and flees from another. CopyToPoints puts your model on each.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Count** | number | 100 | 0 to 3000 | How many there are. A change lets some appear or go, slowly. |
| **Length** | number | 60 | 0.1 or more | How long one of them is, from nose to tail. Give your model the same Size. |
| **Speed** | number | 200 | 0 or more | How far they swim in a second. Below one Length a second they nearly stand still. |
| **Body** | choice | Fish | Fish, Eel, Stiff | How a body moves: a fish beats its tail, an eel is all wave. Stiff: it does not bend. |
| **X** (More) | number | 0 |  | The middle of their space, from left to right. |
| **Y** (More) | number | 0 |  | The middle of their space, up and down. |
| **Z** (More) | number | 0 |  | The middle of their space, from back to front. |
| **Size X** | number | 1200 | 0 or more | How wide their space is. They turn back softly before its sides, and never leave it. |
| **Size Y** | number | 500 | 0 or more | How high their space is. Its top may be the surface of the water. |
| **Size Z** | number | 600 | 0 or more | How deep their space is, from back to front. |
| **Together** | number | 0.5 | 0 to 1 | How much they like to be near each other. 0: each one alone. 1: one tight group. |
| **Apart** | number | 0.5 | 0 to 1 | How much room each one wants around it. |
| **Same Way** | number | 0.5 | 0 to 1 | How much they swim in the same direction. 1: like one body. |
| **Size Spread** (More) | number | 0.2 | 0 to 0.9 | How different their sizes are. 0: all the same. |
| **Shade Spread** (More) | number | 0.15 | 0 to 1 | How different their brightness is. 0: all the same. |
| **Come To** | transform, point or points, or a list; several wires | nothing |  | Where they gather: Places, a Transform, or a point on the table. |
| **Come** | number | 1 | 0 to 1 | How strongly they are called. 0: not at all. |
| **Flee From** | transform, point or points, or a list; several wires | nothing |  | What frightens them: Places of TouchPlaces, a point on the table, or the Points of a hunter. |
| **Reach** (More) | number | 250 | 1 or more | From how far away they see what frightens them. |
| **Obstacles** (More) | transform, point or points, or a list; several wires | nothing |  | What they swim around. A Transform is a ball. A flat point is a pole, at every height. |
| **Radius** (More) | number, or a list | 100 | 0 or more | How thick the obstacles are. A list gives each its own. |
| **Others** (More) | points, or a list; several wires | nothing |  | The Points of another Flock. This one makes room for them; the other one does not. |
| **Seed** (More) | number | 0 |  | Another number gives another group. The same number always gives the same one. |
| **Reset** (More) | event |  |  | Starts again from the beginning. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Points** | points | Where they are, for Points of CopyToPoints. The nose of your model must look to the right. |
| **Scared** | number | How many of them are fleeing now, from 0 to 1. |
| **Arrived** | number | How many of them are at the place that calls them, from 0 to 1. |
| **Restarts** (More) | number | How often Reset came. |

**Try this (F1):** Watch the shoal follow the yellow ball. Then click Flock and set Come to 0: they swim as they like.

Also found by: boids, fish, shoal, school, swarm, birds, swim, fly, flight, insects, group, animals, steering, separation, alignment, cohesion, avoid, flee, attract, follow, agents, crowd.

### ParticleSystem

Many small things that are born, drift and go: dust, snow, plankton, bubbles, sparks, or a stream from one thing to another. Entity gives soft dots or small pictures. Points gives the places for CopyToPoints, so that models drift.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **From** | transform, point or points, or a list; several wires | nothing |  | Where they are born: places, or Points. Nothing wired: everywhere in their space. Wired and empty: nowhere. |
| **To** | transform, point or points, or a list; several wires | nothing |  | Where they go: then they are a stream from From to here. Both ends may move. An end that is missing: no stream. |
| **Count** | number | 500 | 0 to 100000 | How many there are at a time. A change lets some appear or go, slowly. |
| **Life** | number | 8 s | 0.05 to 3600 s | How long one of them lives. |
| **Burst** | event |  |  | So many more are born at once, for a splash or sparks. |
| **Burst Count** | number | 50 | 0 to 20000 | How many are born with each Burst. |
| **Speed** | number | 10 | 0 or more | How fast they leave the place where they are born, in units a second. |
| **Drift X** | number | 0 |  | A current that carries all of them to the right, in units a second. Below 0: to the left. |
| **Drift Y** | number | 0 |  | A current that lifts all of them, in units a second. Below 0 they sink, as snow does. |
| **Drift Z** | number | 0 |  | A current that carries all of them to the front, in units a second. Below 0: to the back. |
| **Turbulence** | number | 20 | 0 or more | How strongly they whirl, in units a second. They never gather in heaps by it. |
| **Size** | number | 6 | 0 or more | How large one dot is. Models have their own size: see Size of CopyToPoints. |
| **Colour** | colour, or a list | white |  | The colour of the dots. No lamp changes it. A list: see Colours. |
| **Opacity** | number | 0.7 | 0 to 1 | How much one hides what is behind it. |
| **Density** | number | 1 | 0 to 1 | Lets them fade away, one after the other. 0: none is seen. Good for a link that comes and goes. |
| **X** (More) | number | 0 |  | The middle of their space, from left to right. |
| **Y** (More) | number | 0 |  | The middle of their space, up and down. |
| **Z** (More) | number | 0 |  | The middle of their space, from back to front. |
| **Size X** (More) | number | 1000 | 0 or more | How wide their space is. |
| **Size Y** (More) | number | 600 | 0 or more | How high their space is. |
| **Size Z** (More) | number | 600 | 0 or more | How deep their space is, from back to front. |
| **Stay In Space** (More) | switch | on |  | On: who leaves the space on one side comes back on the other one. With From or To it does nothing. |
| **Life Spread** (More) | number | 0.3 | 0 to 0.9 | How different their lives are. 0: all as long as Life. |
| **Seed** (More) | number | 0 |  | Another number gives other ones. The same number always gives the same ones. |
| **Width** (More) | number | 10 | 0 or more | How far around its place one is born. For a stream: how wide it is in the middle. |
| **Bow** (More) | number | 0.2 | -4 to 4 | How high a stream goes up on its way, as a share of its length. 0: straight. Below 0 it hangs down. |
| **Spread** (More) | number | 180° | 0 to 180° | In how wide a cone they leave their place. 0: straight out of the surface, 180: to all sides. |
| **Gravity** (More) | number | 0 |  | How they fall, faster and faster. Below 0 they rise, as smoke does. |
| **Scale** (More) | number | 300 | 1 or more | How large the whirls of Turbulence are. |
| **Come To** (More) | transform, point or points, or a list; several wires | nothing |  | What draws them: Places, a Transform, or a point on the table. At most 16. |
| **Pull** (More) | number | 100 | 0 or more | How fast they come to these places, in units a second. |
| **Vanish There** (More) | switch | off |  | On: who arrives at Come To is gone, as if it was eaten. |
| **Flee From** (More) | transform, point or points, or a list; several wires | nothing |  | What pushes them away, such as Places of TouchPlaces, or At of a Puck. At most 16. |
| **Push** (More) | number | 200 | 0 or more | How fast they flee, in units a second. |
| **Reach** (More) | number | 250 | 1 or more | From how far away they are drawn or pushed. |
| **Obstacles** (More) | transform, point or points, or a list; several wires | nothing |  | What they go around. A Transform is a ball, a flat point is a pole at every height. At most 16. |
| **Radius** (More) | number, or a list | 100 | 0 or more | How thick the obstacles are. A list gives each its own. |
| **Floor** (More) | number | -100000 |  | No lower than this. They lie there until their life is over. |
| **Colours** (More) | choice | One each | One each, Through life | With a list on Colour. One each: by chance. Through life: from the first to the last while it lives. |
| **End Size** (More) | number | 1 | 0 to 100 | How large one is at the end of its life. 1: as at the beginning, 0: it shrinks away. |
| **Size Spread** (More) | number | 0.4 | 0 to 0.9 | How different their sizes are. 0: all the same. |
| **Fade** (More) | number | 0.2 | 0 to 0.5 | Which part of its life one needs to appear, and to go. |
| **Softness** (More) | number | 0.7 | 0 to 1 | 0: a disc with a clear edge. 1: soft from its middle on. |
| **Blend** (More) | choice | Cover | Cover, Light | Cover hides what is behind, as snow does. Light makes it brighter, as sparks do. |
| **Picture** (More) | picture | nothing |  | A small picture in the place of each dot. |
| **Columns** (More) | number | 1 | 1 to 64 | How many small pictures stand side by side in Picture. |
| **Rows** (More) | number | 1 | 1 to 64 | How many rows of small pictures Picture has. |
| **Frames** (More) | choice | One each | One each, Through life | One each: a small picture by chance. Through life: from the first to the last, as a film. |
| **Turn** (More) | number | 0° |  | How fast each picture turns, about, in degrees a second. |
| **Enabled** (More) | switch | on |  | Off: there are none, and nothing is computed. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The dots, for the Scene of a Renderer. Do not wire it when only your models are to be seen. |
| **Points** | points | Where they are, for Points of CopyToPoints. The nose of your model must look to the right. |
| **Bursts** (More) | number | How often Burst came. |

**Try this (F1):** Watch the stream follow the ball. Then click ParticleSystem and pull Density to 0: the link fades away.

| More help patches | Try this |
| --- | --- |
| **Dust: small things in light, and snow** | Watch the ball go through the dust. Then click ParticleSystem: set Drift Y to -90, Size to 12 and Blend to Cover. Now it snows. |

Also found by: particles, emitter, dust, snow, rain, fire, smoke, sparks, bubbles, plankton, spores, pollen, confetti, stream, flow, turbulence, curl, gpu, ambient, burst, explosion, fountain, vapour.

### TouchPlaces

Tells where on a thing of a 3D scene the fingers are, also behind grass. MovePoints pushes the copies away from there.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Entities** | entity, or a list; several wires | nothing |  | The thing that is touched, such as a hill. What stands on it does not belong here. |
| **Fingers** (More) | switch | on |  | Off: only the Points below count. |
| **Points** (More) | point, or a list; several wires | nothing |  | More places on the glass, such as At of a Puck. They hit what one sees under them. |
| **Units** (More) | choice | Millimetres | Millimetres, Picture | What Points are: millimetres on the table, or units of a picture from its middle. |
| **Enabled** (More) | switch | on |  | Off: there are no places. The thing is still seen. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The same thing, for the Scene of a Renderer. |
| **Places** | transform, or a list | Each place on the thing, standing on its surface. For MovePoints, or for the Transform of a shape. |
| **Count** | number | How many places there are. |
| **X** (More) | number | Where the first place is, from left to right. It stays when the finger is gone. |
| **Y** (More) | number | How high the first place is. |
| **Z** (More) | number | Where the first place is, from back to front. |

**Try this (F1):** Pull slowly over the grass in the large picture beside the nodes. It parts under your finger, and stands up again behind it.

Also found by: finger, puck, surface, hit, raycast, pick, project, ground, touch, mouse, world.

### ColourMaterial

One plain colour. Light and shadow do not change it.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Colour** | colour, or a list | white |  | The colour of the surface. No lamp changes it. |
| **Opacity** | number, or a list | 1 | 0 to 1 | 1 is solid, 0 cannot be seen. |
| **Wireframe** (More) | switch | off |  | On: only the lines between its corners. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Material** | material | The surface, for the input Material of a shape. |

**Try this (F1):** Compare the ring and the ball. The ring has one plain colour, the ball has light and shadow.

Also found by: flat, unlit, plain.

### PBRMaterial

A surface as in the real world: metal, plastic, stone. It can glow and carry pictures.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Colour** | colour, or a list | #cccccc |  | The colour of the surface. |
| **Metalness** | number, or a list | 0 | 0 to 1 | 0 is plastic, wood or stone. 1 is metal. |
| **Roughness** | number, or a list | 0.5 | 0 to 1 | 0 is a mirror, 1 is chalk. |
| **Opacity** | number, or a list | 1 | 0 to 1 | 1 is solid, 0 cannot be seen. |
| **Glow** | colour, or a list | black |  | Light of its own, also in the dark. Black is none. |
| **Glow Amount** (More) | number, or a list | 1 | 0 or more | How strong this light is. 0 is none. |
| **Picture** | picture | nothing |  | A film or an image on the surface. |
| **Normal Map** (More) | picture | nothing |  | A picture that makes small bumps. |
| **Roughness Map** (More) | picture | nothing |  | A picture that says where it is rough: bright is rough. |
| **Metalness Map** (More) | picture | nothing |  | A picture that says where it is metal: bright is metal. Set Metalness to 1 with it. |
| **Shade Map** (More) | picture | nothing |  | A picture of the shade in cracks and corners: dark gets less light from around. |
| **Relief** (More) | number | 1 | 0 to 10 | How high the bumps of the Normal Map are. 0 is flat. |
| **Repeat** (More) | number | 1 | 0.01 or more | How often the pictures are repeated on it. |
| **Both Sides** (More) | switch | off |  | On: one sees it from behind too. |
| **Wireframe** (More) | switch | off |  | On: only the lines between its corners. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Material** | material | The surface, for the input Material of a shape. |

**Try this (F1):** Watch the balls change from plastic to metal. Then click PBRMaterial and choose another Colour.

Also found by: metal, rough, shiny, plastic, glow, texture, surface, normal.

### GlassMaterial

Glass or water: one sees through it, bent.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Colour** | colour, or a list | white |  | The colour of the glass. White is clear. |
| **Roughness** | number, or a list | 0 | 0 to 1 | 0 is clear, 1 is frosted. |
| **Bend** | number | 1.5 | 1 to 2.33 | How much it bends the light: 1 is air, 1.33 water, 1.5 glass, 2.33 diamond. |
| **Thickness** | number | 50 | 0 or more | How thick the glass is. Thick glass bends and colours more. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Material** | material | The surface, for the input Material of a shape. |

**Try this (F1):** Watch the letters through the glass. Then set Roughness to 0.4: the glass is like ice.

Also found by: transparent, water, crystal, refraction.

### ShaderMaterial

Your own surface, written in GLSL. Its uniforms become inputs. Double-click the node to open the code.

| Output | Gives | Meaning |
| --- | --- | --- |
| **Material** | material | The surface, for the input Material of a shape. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Double-click the ShaderMaterial to see its code. Then remove the wire on Height, and write 200 there.

| More help patches | Try this |
| --- | --- |
| **Landscape: fly over mountains** | Watch the mountains go by. Then click Land and set Height to 600: they are steep. |

Also found by: glsl, code, displacement, surface, custom.

### DirectionalLight

Light from far away, like the sun. It goes from its place towards the target.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **X** | number, or a list | 200 |  | Where it stands from left to right. |
| **Y** | number, or a list | 600 |  | How high it stands. |
| **Z** | number, or a list | 400 |  | Where it stands from back to front. |
| **Target X** (More) | number, or a list | 0 |  | The place it points to, from left to right. |
| **Target Y** (More) | number, or a list | 0 |  | The place it points to: its height. |
| **Target Z** (More) | number, or a list | 0 |  | The place it points to, from back to front. |
| **Shadow** | switch | on |  | On: it throws a shadow. |
| **Shadow Detail** (More) | choice | Normal | Normal, Fine | Fine draws the shadow with four times as many points, for a large scene. It costs a little more. |
| **Shadow Softness** (More) | number | 0.3 | 0 to 1 | How soft the edge of the shadow is. 0 is sharp. |
| **Shadow Area** (More) | number | 0 | 0 or more | How far around the target there are shadows. Small is sharper. 0: chosen for you. |
| **Colour** | colour, or a list | white |  | The colour of the light. |
| **Intensity** | number, or a list | 1 | 0 or more | How bright the light is. 0 is dark. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the shadow go round the tower. Then set Y to 200: the sun is low, and the shadow is long.

Also found by: sun, shadow.

### PointLight

Light from one place in all directions, like a bulb.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **X** | number, or a list | 200 |  | Where it stands from left to right. |
| **Y** | number, or a list | 600 |  | How high it stands. |
| **Z** | number, or a list | 400 |  | Where it stands from back to front. |
| **Radius** | number, or a list | 1500 | 0 or more | How far the light reaches. |
| **Shadow** (More) | switch | off |  | On: it throws a shadow. |
| **Colour** | colour, or a list | white |  | The colour of the light. |
| **Intensity** | number, or a list | 1 | 0 or more | How bright the light is. 0 is dark. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the lamp go through the columns. Then set Radius of the PointLight to 400: its light ends sooner.

Also found by: lamp, bulb.

### SpotLight

A cone of light from its place towards the target. It can throw a picture, like a slide.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **X** | number, or a list | 200 |  | Where it stands from left to right. |
| **Y** | number, or a list | 600 |  | How high it stands. |
| **Z** | number, or a list | 400 |  | Where it stands from back to front. |
| **Target X** (More) | number, or a list | 0 |  | The place it points to, from left to right. |
| **Target Y** (More) | number, or a list | 0 |  | The place it points to: its height. |
| **Target Z** (More) | number, or a list | 0 |  | The place it points to, from back to front. |
| **Angle** | number, or a list | 40° | 1 to 160° | How wide the cone is. |
| **Softness** | number, or a list | 0.3 | 0 to 1 | How soft the edge of the light is. 0 is sharp. |
| **Radius** (More) | number, or a list | 3000 | 0 or more | How far the light reaches. |
| **Shadow** | switch | on |  | On: it throws a shadow. |
| **Picture** (More) | picture | nothing |  | A picture that it throws, like a slide. Nothing wired: plain light. |
| **Colour** | colour, or a list | white |  | The colour of the light. |
| **Intensity** | number, or a list | 1 | 0 or more | How bright the light is. 0 is dark. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the light run over the wall. Then set Angle to 15, and Softness to 0: a small hard spot.

Also found by: lamp, cone, stage.

### AmbientLight

The same light everywhere, without shadows.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Sky** | colour | white |  | The colour of the light from above. |
| **Ground** | colour | #666680 |  | The colour of the light from below. |
| **Intensity** | number | 0.6 | 0 or more | How bright the light is. 0 is dark. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Look at the dark side of the box. When the wave is at 0, it is quite black.

Also found by: fill, everywhere.

### SkyboxLight

Light and reflections from a panorama, all around the scene. A sky as an hdr file brings its own sun, with shadows.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | A panorama picture, all around. It comes before File. Without both: a soft studio. |
| **Intensity** | number | 1 | 0 or more | How bright the light is. 0 is dark. |
| **Turn** | number | 0° |  | Turns the panorama around the scene. |
| **Background** | switch | off |  | On: one sees the panorama behind the scene. |
| **Blur** | number | 0 | 0 to 1 | How soft the panorama is behind the scene. 0 is sharp. |
| **Sun** (More) | switch | on |  | On: the sun in the File shines and throws shadows, when the scene has no DirectionalLight. |
| **Mix** | number | 0 | 0 to 2 | 0 is File, 1 is File 2, 2 is File 3. Between them one sky goes over into the next, with its light. |
| **Turn 2** (More) | number | 0° |  | Turns the sky of File 2. |
| **Turn 3** (More) | number | 0° |  | Turns the sky of File 3. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **File** (More) | content | nothing | A sky, a hdr file. Its light is as strong as outside. It must be in the project. |
| **File 2** (More) | content | nothing | A second sky, for another weather or hour. Mix goes over to it. |
| **File 3** (More) | content | nothing | A third sky. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the hills run over the ball. Then switch Background off: the light stays, the hills are gone.

Also found by: hdri, hdr, environment, reflection, panorama, background, sun, sky, photo, real, blend, mix, crossfade, weather, day, evening, mood.

### Fog

Things far away fade into one colour.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Colour** | colour | black |  | The colour of the fog. Best is the colour of the background. |
| **Near** | number | 800 | 0 or more | Nearer than this there is no fog. |
| **Far** | number | 3000 | 0 or more | Farther than this one sees only fog. |
| **From Sky** (More) | switch | off |  | On: the fog has the colour that the sky of a SkyboxLight has at the horizon. It needs a hdr file there. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the gates come out of the fog. Then set Far to 5000: you see farther.

Also found by: haze, mist, depth.

### Sea

Water in a 3D scene, cut open like an aquarium: the surface from above, the line at the glass, and the inside. A Stopwatch on Time moves it.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Look** | choice | Real | Real, Drawn | Real looks like a photo, taken half under water. Drawn looks like a picture book, with clear lines. |
| **Level** | number | 0 |  | How high the calm water stands, along Y. |
| **Wave Height** | number | 30 | 0 to 1000 | From the lowest to the highest place of the waves. A twentieth of Scale is a normal sea, a tenth a rough one, 0 is flat. |
| **Scale** | number | 300 | 10 to 10000 | The length of the longest wave, in units of the scene. It also says how large all small things of the water are. |
| **Time** | number | 0 s |  | The seconds of the water. Wire a Stopwatch here, else it stands still. |
| **Speed** (More) | number | 1 | 0 to 10 | How quick the waves are. A change while it runs makes a jump: change the Speed of the Stopwatch then. |
| **Direction** (More) | number | 0° |  | Where the waves go. 0 is to the right, 90 to who looks. |
| **Ripples** (More) | number | 0.5 | 0 to 1 | How rough the water is between the waves. 0 is no wind. Only for Real. |
| **Colour** | colour | #366966 |  | The colour of the water near the surface. |
| **Deep** | colour | #0d2b33 |  | The colour of the water far down. |
| **Sky** (More) | colour | #ccebf7 |  | The sky that the water shows when there is no SkyboxLight with a picture. |
| **Clear** | number | 500 | 10 to 100000 | How far one sees in the water. After so many units most of a thing is gone. |
| **Richness** | number | 1 | 0 to 1 | 1 is the full colour. 0 is pale and quiet, with the same waves, so two pictures can lie over each other. |
| **Cut** | number | 0 |  | Where the water is cut open, along Z. All that stands nearer to the camera stays dry. |
| **Left** (More) | number | -100000 |  | Where the water ends on the left, for land. The waves get flat there. |
| **Right** (More) | number | 100000 |  | Where the water ends on the right. |
| **Line Width** | number | 8 | 0 to 200 | How thick the line is where the water touches the glass. 0 takes it away. |
| **Bend** | number | 1 | 0 to 4 | How much the water bends what is close under the line. |
| **Rays** | number | 0.5 | 0 to 1 | How much one sees the rays of the sun in the water. |
| **Light Net** | number | 0.5 | 0 to 1 | How bright the net of light is that the waves throw on the ground. |
| **Foam** (More) | number | 0.5 | 0 to 1 | White on high waves, and around what stands in the water. |
| **Specks** (More) | number | 0.5 | 0 to 1 | Small things that drift in the water. |
| **Drops** (More) | number | 0 | 0 to 1 | Drops on the glass above the line. Only for Real. |
| **Dark** (More) | number | 0 | 0 to 1 | How quickly it gets dark on the way down. For a dive, let it grow with the depth. |
| **Places** | transform or point, or a list; several wires | nothing |  | Where things float: a Transform for each. Its Y counts from the water, 0 is on it. |
| **Lean** (More) | number | 0.6 | 0 to 1 | How much they lean with the wave. 0: they stay upright. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The water, for the Scene of a Renderer. A scene has one. Fog colours it too. |
| **Afloat** | transform, or a list | Each of the Places, lifted by its wave. Wire it to the Transform of a boat. |

**Try this (F1):** Watch the box ride on the waves. Then click Sea and choose Drawn at Look.

Also found by: water, ocean, lake, harbour, harbor, river, pool, aquarium, underwater, under, waterline, surface, wave, waves, float, boat, ship, fish, caustics, rays, split, cut, section.

### FoamRing

White water around what stands in a Sea: a pile, a rock, a pier. Give it the same places as the thing.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Where, and how large. A list makes one ring for each place. Only X and Z count: the foam lies on the water by itself. |
| **Radius** | number, or a list | 50 | 0 or more | How wide the thing is at the water, from its middle. |
| **Width** | number, or a list | 30 | 0 or more | How wide the foam around it is. It gets broader and narrower with the waves. |
| **Streak** | number, or a list | 150 | 0 or more | How long the foam drifts away behind it, the way the waves go (Direction of the Sea). 0 is a ring only. |
| **Amount** | number, or a list | 0.8 | 0 to 1 | How much foam. A little is lace with holes, 1 is nearly closed. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | For the Scene of the same Renderer as the Sea, or for a Group. |

**Try this (F1):** Watch the waves run along the piles. Then set Streak to 0: only the ring is left.

Also found by: foam, froth, white, water, splash, surf, around, pile, pillar, post, rock, island, wind, turbine, pier, contact, collar.

### Wake

The white track of a boat on a Sea. Wire the Afloat of the Sea here, as for the boat.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Where the boat is. Its red side (X) is the bow, and the foam lies behind it. |
| **Length** | number, or a list | 600 | 0 or more | How far one sees the track behind the boat. A quick boat has a long one. |
| **Width** | number, or a list | 80 | 0 or more | How wide the boat is at the water. |
| **Spread** (More) | number, or a list | 0.3 | 0 to 1 | How far the two arms open. |
| **Amount** | number, or a list | 0.8 | 0 to 1 | How much foam. Wire the speed of the boat here, so that 0 is a boat that lies still. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | For the Scene of the same Renderer as the Sea, or for a Group. |

**Try this (F1):** Watch the boat go by with its white track. Then set Length to 1200: it looks quicker.

Also found by: foam, boat, ship, ferry, trail, track, white, water, behind, bow, stern, speed, kelvin.

### FoamPatch

Foam that floats on a Sea as a patch with a torn edge.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform or points, or a list | nothing |  | Where it floats, and how it is turned. A list makes many. Only X and Z count: it lies on the water by itself. |
| **Size X** | number, or a list | 300 | 0 or more | How long the patch is. |
| **Size Z** | number, or a list | 200 | 0 or more | How wide the patch is. |
| **Amount** | number, or a list | 0.6 | 0 to 1 | How much foam. A little is lace with holes, 1 is nearly closed. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | For the Scene of the same Renderer as the Sea, or for a Group. |

**Try this (F1):** Watch the foam come and go. Then set Size X of the FoamPatch to 900: long bands, as after a storm.

Also found by: foam, froth, scum, white, water, float, drift, surf, patch, slick.

### Camera

From where one looks at the scene, and to which place.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **X** | number | 0 |  | Where the camera is from left to right. |
| **Y** | number | 300 |  | How high the camera is. |
| **Z** | number | 1200 |  | Where the camera is from back to front. |
| **Target X** | number | 0 |  | The place it points to, from left to right. |
| **Target Y** | number | 0 |  | The place it points to: its height. |
| **Target Z** | number | 0 |  | The place it points to, from back to front. |
| **Angle** | number | 45° | 1 to 160° | How wide it sees. Small is like a telescope. |
| **Flat** | switch | off |  | On: far things are as large as near ones. |
| **Roll** (More) | number | 0° |  | Leans the camera to its side. |
| **Shift X** (More) | number | 0 | -2 to 2 | Shows what is farther right, without turning the camera. 0.5 is half the width of the picture. |
| **Shift Y** (More) | number | 0 | -2 to 2 | Shows what is higher, without turning the camera. 0.5 is half the height. Upright lines stay upright. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Camera** | camera | The view, for the input Camera of a Renderer. |

**Try this (F1):** Watch the camera pass by. Then set Angle to 90: you see much more, and the near things get large.

| More help patches | Try this |
| --- | --- |
| **Window: the eye moves, the frame stays** | Watch the frame: it stays still, and the ring behind it moves. Then click Way and set Out Max to 0: the frame moves too. |

Also found by: look, view, perspective, orthographic, lookat, look at, lens shift, tilt shift, off axis, off-axis, frustum, view offset, head tracked, window view, anamorphic.

### OrbitCamera

A camera that goes around a target. An LFO on Yaw turns it slowly.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Yaw** | number | 0 turns |  | Goes around the target. 1 is once round. Wire the Phase of an LFO here. |
| **Pitch** | number | 0.05 turns | -0.25 to 0.25 turns | Goes up or down: 0.25 looks from above, -0.25 from below. |
| **Distance** | number | 1200 | 1 or more | How far away it is. |
| **Target X** (More) | number | 0 |  | The place it points to, from left to right. |
| **Target Y** (More) | number | 0 |  | The place it points to: its height. |
| **Target Z** (More) | number | 0 |  | The place it points to, from back to front. |
| **Angle** | number | 45° | 1 to 160° | How wide it sees. Small is like a telescope. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Camera** | camera | The view, for the input Camera of a Renderer. |

**Try this (F1):** Watch the word turn: it is the camera that goes. Then set Pitch to 0.2: you look from above.

Also found by: turn, around, view, rotate, orbitcontrols, lookat, look at.

### WorldToScreen

Tells where a place of a 3D scene is in the picture, so that a ring, a line or a word of a Renderer (2D) stands on an animal. Wire the Camera of the Renderer, and the same Points.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Points** | transform, point or points, or a list; several wires | nothing |  | The places: transforms, or Points of a Flock, a Scatter or a ParticleSystem that is in the picture. |
| **Camera** | camera | nothing |  | The same Camera that the Renderer has. Nothing wired: the view of a Renderer without a Camera. |
| **Ratio** | number | 1.778 | 0.01 to 100 | How wide the picture is for its height: Width divided by Height of the Renderer. |
| **Transform** (More) | transform | nothing |  | Where the Group around these things stands, if they lie in one. |
| **Count** (More) | number | 16 | 0 to 64 | How many points of a Flock, a Scatter or a ParticleSystem are followed. Transforms: always all. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **At** | point, or a list | Where they are in the picture, in units from its middle. For At of a Circle, or of any 2D shape. |
| **Seen** | switch, or a list | On: inside the picture, also behind something. Off for a name that LookUp did not find. |
| **Scale** | number, or a list | How large one unit of the scene is there. Multiply it by a size, and a ring fits around its fish. |
| **Distance** (More) | number, or a list | How far from the camera they are. |

**Try this (F1):** Watch the word stay on the ball while the camera goes around. Then click Place and set Translate Y to 250.

Also found by: project, projection, unproject, label, pointer, ring, marker, follow, tag, annotation, callout, track, hud, overlay, in, picture, 3d, to, 2d.

### Effects

Changes the finished picture of a Renderer: light as on a film, bright things glow, far things are blurred, corners are darker.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Exposure** | number | 1 | 0 or more | How bright everything is. 1 changes nothing. |
| **Bloom** | number | 0 | 0 to 1 | How strongly bright things glow. 0 is none. |
| **Bloom From** | number | 0.8 | 0 or more | How bright a thing must be to glow. |
| **Focus** | number | 0 away | 0 away or more | How far away things are sharp. 0: at the target of the camera. |
| **Blur** | number | 0 | 0 to 1 | How blurred all other things are. 0 is none. |
| **Vignette** | number | 0 | 0 to 1 | How dark the corners are. 0 is none. |
| **Grain** | number | 0 | 0 to 1 | Fine noise, like in an old film. 0 is none. |
| **Contrast** | number | 1 | 0 to 2 | 1 changes nothing, 0 is grey, 2 is hard. |
| **Saturation** | number | 1 | 0 to 2 | 1 changes nothing, 0 is black and white, 2 is colourful. |
| **Tone** (More) | choice | Neutral | Neutral, Film | Film takes strong light in as a camera does: it becomes white slowly. Best with a sky from a hdr file. |
| **Warmth** (More) | number | 0 | -1 to 1 | 1 is warm like the evening, -1 is cold. 0 changes nothing. |
| **Shade** (More) | number | 0 | 0 to 1 | How dark it gets where things come close to each other. 0 is none. |
| **Shade Size** (More) | number | 60 | 1 or more | How far this shade reaches. |
| **Blur Clear** (More) | switch | off |  | On: a thing with Opacity below 1 is sharp at the focus. Off: it is as blurred as what lies behind it. Not for glass. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Effects** | effects | For the input Effects of a Renderer. |

**Try this (F1):** Watch the ring begin to glow. Then set Vignette to 1: the corners are dark.

Also found by: postfx, bloom, glow, vignette, depth, of, field, tone, grain, look, film, photo, real, occlusion, white, balance.

### Transform (SRT) [3D]

Says where a thing stands in 3D, how large it is and how it is turned. Wire it to the Transform of the thing. In a picture 1000 units are its height; on the table they are mm.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Transform In** | transform, or a list | nothing | Another Transform that carries this one: when that moves, this moves with it. |
| **At** | point, or a list | 0, 0 mm | A place on the table that is added, as the At of a puck. The thing goes with it. |
| **Rotate X** (More) | number, or a list | 0° | Leans it forwards or backwards. |
| **Rotate Y** | number, or a list | 0° | Turns it on the spot, clockwise seen from above, as a puck turns. |
| **Rotate Z** (More) | number, or a list | 0° | Leans it to the left or to the right. |
| **Scale X** (More) | number, or a list | 1 | How wide it is: 1 stays as it is, 2 is twice as wide. |
| **Scale Y** (More) | number, or a list | 1 | How high it is: 1 stays as it is, 2 is twice as high. |
| **Scale Z** (More) | number, or a list | 1 | How deep it is: 1 stays as it is, 2 is twice as deep. |
| **Translate X** (More) | number, or a list | 0 mm | Moves it to the right. Below 0 it goes to the left. |
| **Translate Y** | number, or a list | 0 mm | Lifts it. Below 0 it goes down. |
| **Translate Z** (More) | number, or a list | 0 mm | Moves it towards the reader. Below 0 it goes away. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Transform** | transform, or a list | The place, for the input Transform of a thing or of a picture. |

**Try this (F1):** The kite turns and leans to its side. Then set Scale Y to 3: it gets higher.

Also found by: transform, srt, move, rotate, scale, place, size, position, turn, tilt, transformsrt, translate.

### Decompose

The numbers inside a Transform: where it is, how it is turned and how large. For one place, or for each one of a list.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **X** | number, or a list |  | How far to the right. |
| **Y** | number, or a list |  | How high. |
| **Z** | number, or a list |  | How far towards the reader. |
| **Point** | point, or a list |  | The place on the ground, seen from above: X and Z. For Points of a flat node. |
| **Rotate X** | number, or a list, in degrees |  | How it leans, forwards or backwards. |
| **Rotate Y** | number, or a list, in degrees |  | How it is turned on the spot. |
| **Rotate Z** | number, or a list, in degrees |  | How it leans, to the left or to the right. |
| **Scale X** | number, or a list |  | How wide it is: 1 is as it was made. |
| **Scale Y** | number, or a list |  | How high it is. |
| **Scale Z** | number, or a list |  | How deep it is. |
| **Found** | number, or a list | 0 to 1 | 1: there is a place. 0: nothing is wired, or LookUp did not find the name. |

**Try this (F1):** Watch the ball rise to the right. The disc goes with it, but stays below. Then click Place and set Translate Z to 300.

Also found by: split, transform split, split transform, unpack, x y z, xyz, get position, position of, translation, height of, matrix, vector3, coordinates.

### ThreeJS

Your own three.js code, with your own inputs and outputs. Double-click the node to open the code. It makes a picture, or a thing for the table.

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Space** | choice | 3D | 3D, 2D, Table | 3D and 2D make a picture. Table makes a thing that stands on the table. |
| **Width** | number | 1920 px | 16 to 4096 px | How many pixels the picture is wide. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels the picture is high. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | What your code draws, for a screen, a strip or a shader. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Double-click ThreeJS to see its code. Change 0.8 to 1.6: the box goes higher.

| More help patches | Try this |
| --- | --- |
| **A drawing: four kinds of inputs** | Click Flower and set Shape to Line. Then switch Glow off, and choose another shape. |
| **A touch: your node tells the others** | Tap a stone on the table. A ring runs away from it, and both strips answer. |
| **A film on a shape: a picture comes in** | Watch the cards turn. Then click the VideoFile and choose embers.mp4 in the list of File. |
| **Many things: a list moves them all** | Watch the waves run outwards. Then click Shifts and set Width to -4: more waves, and closer. |
| **People in your own code** | Watch a cone for each walker, its tip where they go. Double-click the node to read its code. |

Also found by: three.js, code, javascript, script, custom, canvas, shader, draw, 2d, generative, webgl.

### SceneFile

A 3D scene that somebody wrote in code: a folder of the project. Wire it to a Layer.

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **File** | content | nothing | The folder of the scene, in the project. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Scene** | content | The scene, for a Layer. |

**Try this (F1):** Watch the kite grow and shrink. Then set Speed of the LFO to 1.

Also found by: three.js, model, content, folder.

### Layer

Shows a 3D scene, written in code, on the table, as long as its block plays. Its other inputs and its events come from the scene.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Scene** | content | nothing | The scene from a SceneFile. |
| **Transform** | transform | nothing | Moves, turns and sizes the whole scene. Nothing wired: as it was made. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **3D Scene** | picture | The scene, for the Table. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Tap the kite. It shines for a moment.

Also found by: three.js, model, scene, thing.

## SDF

Shapes that melt, lands without an edge.

- **Shapes:** Sphere, Box, Cylinder, Capsule, Cone, Torus, Plane, Shape
- **Put Together:** Melt, Cut, Intersect
- **Bend Space:** Transform, Repeat, Ring, Mirror, Twist, Bend, Stretch
- **Skin:** Round, Shell, Displace, Ripples
- **Show:** SDFThing, Slice
- **World:** Land, Erode, Biomes, World, WorldPoint

### Sphere [SDF]

A ball that can melt into others. An SDFThing shows it.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. A list makes copies. |
| **Radius** | number, or a list | 100 | 0 or more | From its middle to its edge. |
| **Colour** | colour, or a list | white |  | Dyes it. White leaves it the colour of the Material. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the small ball come out of the large one. Then set Radius of Small to 120.

Also found by: ball, metaball, blob, drop, sdf, implicit.

### Box [SDF]

A box that can melt, cut and be bent. An SDFThing shows it.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. A list makes copies. |
| **Size X** | number, or a list | 200 | 0 or more | How wide it is. |
| **Size Y** | number, or a list | 200 | 0 or more | How high it is. |
| **Size Z** | number, or a list | 200 | 0 or more | How deep it is. |
| **Round** (More) | number, or a list | 0 | 0 or more | How round its edges are. It stays as large as it is. |
| **Colour** | colour, or a list | white |  | Dyes it. White leaves it the colour of the Material. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the edges get round. Then set Size Y to 60: it is a stone for a path.

Also found by: cube, rounded box, sdf, implicit.

### Cylinder [SDF]

A column or a disc that can melt, cut and be bent.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. A list makes copies. |
| **Radius** | number, or a list | 100 | 0 or more | From its middle to its edge. |
| **Height** | number, or a list | 200 | 0 or more | How high it is. |
| **Round** (More) | number, or a list | 0 | 0 or more | How round its edges are. It stays as large as it is. |
| **Colour** | colour, or a list | white |  | Dyes it. White leaves it the colour of the Material. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the hole get wide. Then set Height of Drill to 100: it does not go through any more.

Also found by: tube, disc, column, sdf, implicit.

### Capsule [SDF]

A stick with round ends: arms, branches, bones.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. A list makes copies. |
| **Radius** | number, or a list | 60 | 0 or more | How thick it is, from its middle to its edge. |
| **Length** | number, or a list | 160 | 0 or more | Only the straight part in the middle. 0 is a ball. |
| **Colour** | colour, or a list | white |  | Dyes it. White leaves it the colour of the Material. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the arm wave. Then set Softness of Melt to 0: the arm only touches the body.

Also found by: pill, limb, branch, bone, sdf, implicit.

### Cone

A cone, or one without a tip.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. A list makes copies. |
| **Radius** | number, or a list | 100 | 0 or more | How wide it is below. |
| **Top** | number, or a list | 0 | 0 or more | How wide it is above. 0 is a tip. |
| **Height** | number, or a list | 200 | 0 or more | How high it is. |
| **Colour** | colour, or a list | white |  | Dyes it. White leaves it the colour of the Material. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the tip get wide. Then set Radius to 0: it stands on its tip.

Also found by: spike, tip, frustum, sdf, implicit.

### Torus [SDF]

A ring with a round tube, that can melt into others.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. A list makes copies. |
| **Radius** | number, or a list | 100 | 0 or more | From its middle to the middle of the tube. |
| **Thickness** | number, or a list | 50 | 0 or more | How thick the tube is. |
| **Colour** | colour, or a list | white |  | Dyes it. White leaves it the colour of the Material. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the ring go down through the ball. Then set Thickness to 90.

Also found by: ring, donut, sdf, implicit.

### Plane [SDF]

All that lies below a level, without an end: a ground into which things melt, or a knife for a Cut.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing | Moves, turns and sizes it. A list makes copies. |
| **Colour** | colour, or a list | white | Dyes it. White leaves it the colour of the Material. |
| **Enabled** (More) | switch | on | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the ball come out of the ground. Then set Softness of Melt to 150.

Also found by: ground, floor, half space, cut plane, sdf, implicit.

### Shape

The rarer shapes: egg, prism, crystal, link of a chain, frame, lens, arc, spring, sponge and more.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. A list makes copies. |
| **Kind** | choice | Ellipsoid | Ellipsoid, Prism, Pyramid, Octahedron, Tetrahedron, Link, Frame, Lens, Scoop, Arc, Spring, Moebius, Gyroid | Which shape it is. Gyroid is a ball of thin waves, like a sponge. |
| **Size** | number, or a list | 100 | 0 or more | From its middle to its edge. |
| **Height** | number, or a list | 300 | 0 or more | How high it is. |
| **Thickness** | number, or a list | 20 | 0 or more | Of a Link, Frame, Arc, Spring, Moebius and Gyroid: how thick it is. |
| **Count** | number, or a list | 6 | 1 to 64 | The sides of a Prism, the turns of a Spring, the waves of a Gyroid. |
| **Part** | number, or a list | 0.3 | 0 to 1 | How much of the ring there is of an Arc, and how much of the ball of a Scoop. |
| **Colour** | colour, or a list | white |  | Dyes it. White leaves it the colour of the Material. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Click Shape and go through the list of Kind, one after the other.

Also found by: ellipsoid, egg, stone, prism, hexagon, pyramid, octahedron, crystal, tetrahedron, link, chain, frame, wire box, lens, leaf, scoop, bowl, arc, horseshoe, helix, coil, moebius, gyroid, sponge, sdf, implicit.

### Melt

Lets shapes run into each other, with their colours. Each copy of a list melts too.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **SDFs** | sdf, or a list; several wires | nothing |  | The shapes that melt. A list on one of them is many shapes. |
| **Softness** | number | 60 | 0 or more | How far they reach out for each other. 0: they only touch, with a hard edge. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the two become one body. Then set Softness by hand: pull the wire off first.

Also found by: smooth union, blend, metaballs, lava lamp, slime, jelly, merge, join, fuse, smin, blobs, combine, add, sdf, smooth min, blend shapes, melting, merge shapes.

### Cut

Takes shapes away from another: holes, bites, a cut through the middle. The wall of the hole has the colour of the cutter.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **SDF** | sdf | nothing |  | What is cut. |
| **Cutters** | sdf, or a list; several wires | nothing |  | What takes away. Each copy of a list cuts. |
| **Softness** | number | 8 | 0 or more | How round the edge of the hole is. 0: sharp. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the ball bite into the box. Then set Softness of Cut to 60: the edge is round.

Also found by: subtract, difference, boolean, carve, cave, tunnel, window, arch, hole, drill, minus, bite, sdf, csg.

### Intersect

Leaves only what is in all of the shapes at once.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **SDFs** | sdf, or a list; several wires | nothing |  | The shapes. What one of them does not have is gone. |
| **Softness** | number | 8 | 0 or more | How round the new edges are. 0: sharp. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the box become a die, and then a ball. Set Softness to 40.

Also found by: intersection, boolean, common, overlap, and, clip, sdf.

### Transform [SDF]

Moves, turns or sizes a shape, or all that melted. A list makes copies.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **SDF** | sdf | nothing | The shape that is changed. |
| **Transform** | transform, or a list | nothing | Moves, turns and sizes it. A list makes copies. |
| **Enabled** (More) | switch | on | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch both turn as one. Then set Scale X, Y and Z of Spin to 1.5.

Also found by: move, place, copy, turn all, group, sdf.

### Repeat

Repeats a shape in rows. A thousand copies cost as much as one.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **SDF** | sdf | nothing |  | The shape that is changed. |
| **Step X** | number | 250 | 0 or more | From one copy to the next, to the side. 0: no row in this direction. |
| **Step Y** | number | 250 | 0 or more | From one copy to the next, upwards. |
| **Step Z** | number | 250 | 0 or more | From one copy to the next, in the depth. |
| **Count X** | number | 3 | 0 or more | How many stand side by side. 0: without an end. |
| **Count Y** | number | 1 | 0 or more | How many stand over each other. 0: without an end. |
| **Count Z** | number | 1 | 0 or more | How many stand behind each other. 0: without an end. |
| **Mirrored** (More) | switch | on |  | On: every second one is mirrored, which is right for any shape. Off: only for what is the same on both sides. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the balls grow into each other. Then set Count X to 0: the row goes on for ever.

Also found by: array, grid, rows, tile, instances, infinite, domain repetition, modulo, sdf.

### Ring

Repeats a shape in a circle: petals, spokes, a ring of stones. Many copies cost as much as one.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **SDF** | sdf | nothing |  | The shape that is changed. |
| **Count** | number | 8 | 1 to 1000 | How many stand in the circle. |
| **Radius** | number | 200 | 0 or more | How far from the middle they stand. |
| **Mirrored** (More) | switch | on |  | On: each is the same on both sides, which is right for any shape. Off: only for what is so by itself. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the flower open. Then set Count to 5, or to 40.

Also found by: circle, radial array, polar, flower, petals, kaleidoscope, rotate copies, sdf.

### Mirror [SDF]

What stands on one side is seen on both. Good for faces, animals and flowers.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **SDF** | sdf | nothing | The shape that is changed. |
| **X** | switch | on | On: the right side is also seen on the left. |
| **Y** | switch | off | On: the upper side is also seen below. |
| **Z** | switch | off | On: the front is also seen behind. |
| **Enabled** (More) | switch | on | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch both ears move, though there is only one. Then switch Y on as well.

Also found by: symmetry, reflect, flip, both sides, face, animal, sdf.

### Twist

Turns a shape more and more the higher it goes, like a wrung towel.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **SDF** | sdf | nothing | The shape that is changed. |
| **Turn** | number | 45° | How many degrees for each 100 units of height. Much of it is slow to draw. |
| **Enabled** (More) | switch | on | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the column turn into a screw. Then set Size X of the Box to 40.

Also found by: twirl, screw, spiral, wring, rotate along, sdf.

### Bend

Bends a shape that lies from left to right, like a banana.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **SDF** | sdf | nothing | The shape that is changed. |
| **Turn** | number | 30° | How many degrees for each 100 units of its length. Below 0 it bends the other way. |
| **Enabled** (More) | switch | on | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the bar bend up and down. Then set Size X of the Box to 300.

Also found by: curve, arch, bow, banana, sdf.

### Stretch

Draws the middle of a shape out, and its ends stay as they are: a ring becomes a link.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **SDF** | sdf | nothing |  | The shape that is changed. |
| **X** | number | 0 | 0 or more | So much longer from left to right. |
| **Y** | number | 100 | 0 or more | So much higher. |
| **Z** | number | 0 | 0 or more | So much deeper. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the ring become a link of a chain. Then set X to 200.

Also found by: elongate, extend, long, pull, sdf.

### Round [SDF]

Makes a shape thicker all around, and its edges round.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **SDF** | sdf | nothing | The shape that is changed. |
| **Radius** | number | 10 | How much is added all around. Below 0 it gets thinner. |
| **Enabled** (More) | switch | on | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the frame get thick and round. Then pull the wire off Radius, and set Radius to -5.

Also found by: offset, inflate, thicker, fat, soft edges, erode, grow, sdf.

### Shell

Makes a shape hollow. One sees it when a Cut opens it.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **SDF** | sdf | nothing |  | The shape that is changed. |
| **Thickness** | number | 10 | 0 or more | How thick the wall is. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the wall get thick. Then set Radius of Drill to 40.

Also found by: hollow, onion, wall, skin, empty, egg shell, sdf.

### Displace [SDF]

Makes the skin rough, with noise: stone, bark, coral.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **SDF** | sdf | nothing |  | The shape that is changed. |
| **Depth** | number | 12 | 0 or more | How deep the bumps go. 0 is smooth. |
| **Size** | number | 80 | 1 or more | How wide a bump is. Small and deep at once is slow to draw. |
| **Layers** | number | 2 | 1 to 4 | More layers add finer bumps. |
| **Seed** (More) | number | 1 |  | Another whole number gives other bumps. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the ball become a rock. Then set Layers to 4, and Seed to another number.

Also found by: noise, rough, rock, stone, coral, reef, bark, asteroid, planet, moon, bumps, surface, displacement, organic, sdf.

### Ripples

Lays even waves on the skin: knobs, rings or stripes. Wire a Stopwatch to Phase and they run.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **SDF** | sdf | nothing |  | The shape that is changed. |
| **Kind** | choice | Knobs | Knobs, Rings, Stripes | Knobs all over, rings around the middle, or stripes over each other. |
| **Height** | number | 6 | 0 or more | How high the waves are. 0 is smooth. |
| **Length** | number | 60 | 1 or more | From one wave to the next. Short and high at once is slow to draw. |
| **Phase** | number | 0 turns |  | Moves the waves along. 1 is one whole wave. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **SDF** | sdf | The shape, for a Melt, a Cut, a Twist… and at the end an SDFThing. |

**Try this (F1):** Watch the rings run outwards. Then set Kind to Knobs, and Length to 40.

Also found by: waves, knobs, rings, stripes, grooves, bumps, pattern, sdf.

### SDFThing

Puts SDF shapes into a normal 3D scene, with its light, shadow, fog and Sea. At most 256 shapes in one.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **SDFs** | sdf, or a list; several wires | nothing |  | The shapes. To let them melt, a Melt goes between. |
| **Transform** | transform or points, or a list | nothing |  | Moves, turns and sizes all of it. A list or points make copies. |
| **Material** | material | nothing |  | A PBRMaterial: its colour, Roughness, Metalness and Glow. Pictures and glass are left out. |
| **Shade** (More) | number | 0.7 | 0 to 1 | How dark corners and dents are. 0: not at all. |
| **Shade Size** (More) | number | 40 | 0 or more | How far around a corner it gets dark. |
| **Reach** (More) | number | 2000 | 1 or more | How far a shape without an end goes, from the middle: a Plane, or a Repeat with Count 0. |
| **Shadow** (More) | switch | on |  | On: it throws a shadow. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the waves run over the steel. Then set Roughness of the Material to 0.6.

Also found by: sdf thing, raymarch, raymarching, ray marcher, render sdf, sdf to scene, sdf entity, implicit surface, blob, metaballs, liquid, melt, sdf, raymarcher, signed distance field, distance field, melting shapes, implicit.

### Slice

Cuts through SDF shapes and shows the distance as lines, as heights on a map. So one sees what an SDF is.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **SDFs** | sdf, or a list; several wires | nothing |  | The shapes that are cut. |
| **Facing** | choice | Front | Front, Side, Up | From where one looks at the cut. |
| **At** | number | 0 |  | Moves the cut towards who looks, or away below 0. |
| **Size** | number | 800 | 1 or more | How much is seen: so many units are the height of the picture. |
| **Lines** | number | 25 | 0 or more | From one line to the next, in units. 0: no lines. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Width** | number | 1080 px | 16 to 4096 px | How many pixels it is wide. |
| **Height** | number | 1080 px | 16 to 4096 px | How many pixels it is high. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The cut. Warm is inside, cold is outside, and the white line is the skin. |

**Try this (F1):** Watch the lines run together where the two melt. Then set At to 80: the cut moves forward.

Also found by: cross section, distance field, contour, isolines, debug, field lines, sdf viewer.

### Land

A land without an edge: mountains, hills, islands, dunes or a canyon, with valleys that the rain has cut. A World shows it.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Kind** | choice | Mountains | Mountains, Hills, Islands, Dunes, Canyon | What land it is. |
| **Seed** | number | 1 |  | Another whole number gives another land. The same number always gives the same one, on every PC. |
| **Size** | number | 4000 | 100 to 100000 | How far it is from one mountain to the next. All of the land grows with it. |
| **Height** | number | 1 | 0 to 3 | How high it is. 1 is as high as such a land is in nature, 0 is flat. It can change all the time. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Land** | land | The land as it is now, for a World, a WorldPoint, or another node that changes it. |

**Try this (F1):** Watch the mountains grow. Then click Land and set Kind to Canyon, or write another number in Seed.

Also found by: terrain, landscape, mountain, mountains, hills, island, islands, dunes, desert, canyon, ground, heightfield, procedural, sdf, nature, noise terrain, world machine, gaea.

### Erode

Lets the rain work more or less on a land: gullies that run together into valleys, and sharp ridges between them.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Land** | land | nothing |  | The land, from a Land or from a node that changes one. Nothing wired: mountains. |
| **Strength** | number | 1.5 | 0 to 2 | How deep the rain has cut. 0: it never rained. 1: as in nature. It can change all the time. |
| **Valleys** (More) | number | 0.22 | 0.05 to 0.5 | How wide the widest valleys are, as a part of Size. A change counts the land anew. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Land** | land | The land as it is now, for a World, a WorldPoint, or another node that changes it. |

**Try this (F1):** Watch the valleys cut into the hills. Then click Erode and set Valleys to 0.4: they are wider.

Also found by: erosion, rivers, gullies, valleys, weather, terrain, ravines, hydraulic, hydraulic erosion.

### Biomes

What covers a land: snow, woods, grass and rock. In the middle, at 0.5, all is as this land has it by itself. All of it can change all the time, as seasons do.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Land** | land | nothing |  | The land, from a Land or from a node that changes one. Nothing wired: mountains. |
| **Snow Line** | number | 0.5 | 0 to 1 | Snow lies above it. 0: snow everywhere. 1: no snow. |
| **Trees** | number | 0.5 | 0 to 1 | How many trees there are, and how high up they grow. 0: none. Dunes and canyons only have bushes. |
| **Green** | number | 0.5 | 0 to 1 | How much of the ground is green. 0: only stone and earth. |
| **Layers** (More) | number | 0.5 | 0 to 1 | How clearly one sees layers in the stone. |
| **Rock** (More) | colour | white |  | Dyes the stone. White leaves it as it is. |
| **Plants** (More) | colour | white |  | Dyes grass and trees: orange for autumn. White leaves them as they are. |
| **Sand** (More) | colour | white |  | Dyes the sand. White leaves it as it is. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Land** | land | The land as it is now, for a World, a WorldPoint, or another node that changes it. |

**Try this (F1):** Watch the snow come down. Then click Biomes and set Trees to 0.9: the woods climb up.

Also found by: snow line, vegetation, grass, seasons, winter, summer, autumn, terrain texture, ground cover, rock, season.

### World

Shows a land in a 3D scene, as far as one sees. It brings its own sky and haze, as long as the scene has none. A Sea in the same scene fills it with water.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Land** | land | nothing |  | The land, from a Land or from a node that changes one. Nothing wired: mountains. |
| **Haze** | number | 0.5 | 0 to 1 | How soon far mountains fade into the sky. 0: clear air. A Fog in the scene comes before it. |
| **Sky** (More) | switch | on |  | On: a sky that follows the DirectionalLight. A picture in a SkyboxLight comes before it. |
| **Shadow** (More) | switch | on |  | On: it throws a shadow on what stands on it. |
| **Quality** (More) | choice | Best | Best, Fast | Best needs about 330 MB of the graphics card for each Renderer. Fast needs a quarter, and is less fine close by. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The land, for the Scene of a Renderer, a Touchable or TouchPlaces. |

**Try this (F1):** Watch the shadows go over the dunes. Then click World and set Haze to 0.9: the far land fades.

| More help patches | Try this |
| --- | --- |
| **Living landscape: a flight over islands** | Watch the flight. Then click Land and set Kind to Mountains, or click Fly and set Speed to -300. |

Also found by: terrain, landscape, nature, outdoor, environment, flight, fly, fly over, planet, horizon, mountains, open world, terrain renderer, sky, sdf, mountain, vista, no man's sky.

### WorldPoint

Tells how high a land is at a place, so that a house, an animal or a camera stands on it. Lists give many places.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Land** | land | nothing |  | The land, from a Land or from a node that changes one. Nothing wired: mountains. |
| **X** | number, or a list | 0 |  | The place, from left to right. |
| **Z** | number, or a list | 0 |  | The place, from back to front. |
| **Above** | number, or a list | 0 |  | So far over the ground: for a bird, or for the eyes of a camera. |
| **Lean** (More) | number | 0 | 0 to 1 | 0: it stands upright, as a tree. 1: it leans as the ground does, as a stone. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Transform** | transform, or a list | The place on the ground, for the Transform of a thing or the Points of CopyToPoints. |
| **Height** | number, or a list | How high that place is, with Above. For the Y of a Camera. |

**Try this (F1):** Watch the land rise: the houses go with it. Then click WorldPoint and set Lean to 1.

Also found by: terrain height, height, ground, stand on, place, on the ground, sample, follow terrain, walk, camera height, get height, raycast, height at, snap to ground, stick to ground.

## Outputs

Where it is seen.

- **Room:** Table, Screen, LEDStrip, DMXLight, Preview
- **Other programs:** NDISender, SpoutSender
- **Devices:** WebSocketSender, OSCSender

### Table

The touch table. Wire here what one sees on it: a picture, things in 3D, and the pucks with their menus.

It stands on the first page of the project, not inside a block.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Background** | picture | nothing | The picture under everything. Nothing wired: black. |
| **3D Scene** | picture or entity, or a list; several wires | nothing | The things that stand on the table. They share one light. |
| **Puck UI** | picture, or a list; several wires | nothing | What is drawn around the pucks, from each puck UI. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Output** | text | empty | Which table this is, in Outputs. |

**Try this (F1):** Look at the table: the page of the puck stands above the kite. Move the puck onto the kite.

Also found by: output, touch, touch table.

### Screen

A screen or a projector. The picture on its input is shown there.

It stands on the first page of the project, not inside a block.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Picture** | picture | nothing | What it shows. Nothing wired: black. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Output** | text | empty | Which screen this is, in Outputs. |

**Try this (F1):** Two walls show the same film at the same moment. Remove one wire: that wall is black.

| More help patches | Try this |
| --- | --- |
| **Slices: one picture in three parts** | Shape: pull a corner of the chosen slice. Cut: pull an edge of it. Or press Polygon, and click around something. |

Also found by: output, projector, wall, beamer, monitor, display.

### LEDStrip

A strip of lights. One colour fills it, or each light takes its colour from a picture.

It stands on the first page of the project, not inside a block.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Colour** | colour, or a list; several wires | black | One colour for all lights, or a list that is stretched along the strip. |
| **Picture** | picture | nothing | The lights read their colours from this picture. Nothing wired: only Colour. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Output** | text | empty |  | Which strip this is, in Outputs. |
| **From** | point | 0, 0.5 |  | Where in the picture the first light reads: 0, 0 is the top left corner. |
| **To** | point | 1, 0.5 |  | Where in the picture the last light reads: 1, 1 is the bottom right corner. |
| **Width** | number | 0.1 | 0 to 1 | How much of the picture one light reads. Large is calm, small is lively. |

**Try this (F1):** Compare the two strips. Then click the strip Film and pull the two round handles: its lights read another place.

| More help patches | Try this |
| --- | --- |
| **A strip lights where somebody stands** | Walk along the floor: the light follows you along the strip. Then set Width of the Rectangle to 600. |

Also found by: output, light, light strip, dmx, led, film, sample, ambilight, artnet, art-net, sacn, lamps, leds, neopixel.

### DMXLight

A real light, from a plain lamp to a moving head. Choose it in Outputs, from a library of lamps: its inputs are what that lamp can do. A list gives each of several equal lights its own value.

It stands on the first page of the project, not inside a block.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Dimmer** | number, or a list | 0 | 0 to 1 | The brightness, 0 to 1. Left alone it is full, as soon as Colour is used. Both alone: dark. |
| **Colour** | colour, or a list | white |  | The colour, made with what the lamp has. Left alone it is white, as soon as Dimmer is used. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Output** | text | empty | Which light this is, in Outputs. |

**Try this (F1):** No lamp is needed: the windows show the light. Change Count of the LinearSpread, then the Tilt of the head.

Also found by: output, dmx, light, lamp, fixture, moving head, par, spot, wash, beam, dimmer, gobo, pan, tilt, movinghead, lyre, scanner, projector lamp, stage light, spotlight, enttec, usb dmx, artnet, sacn, rgbw, strobe, fog machine, hazer, gdtf, fixture library, fixture profile, my lamps.

### Preview

Shows a picture on the canvas before it goes to a screen. The picture goes on unchanged.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Picture** | picture | nothing | The picture to look at. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The same picture, for the next node. |

**Try this (F1):** Remove the wire to the Wall. The screen is black, and the Preview still shows the film.

Also found by: window, viewer, monitor, see, texture, look, texture window, see picture.

### NDISender

Sends its picture over the network (NDI), to other programs and other PCs. No window is needed.

It stands on the first page of the project, not inside a block.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Picture** | picture | nothing | What is sent. Nothing wired: black. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Output** | text | empty | Which sender this is, in Outputs. Its name is what the other programs find. |

**Try this (F1):** Compare Wall and Stream. Then set Speed of the LFO to 1: the film in Stream changes its size faster.

Also found by: output, ndi, network, stream, send, share, obs, resolume, another pc.

### SpoutSender

Gives its picture to other programs on this PC (Spout, only on Windows). No window is needed.

It stands on the first page of the project, not inside a block.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Picture** | picture | nothing | What is sent. Nothing wired: black. |

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Output** | text | empty | Which sender this is, in Outputs. Its name is what the other programs find. |

**Try this (F1):** Watch Feed change its colour. Then click ValueToColour and choose another Colour 1.

Also found by: output, spout, send, share, program, vvvv, touchdesigner, resolume, same pc.

### WebSocketSender

Sends a value to a small board or a program, such as {"led": true}. It goes out only while the room is on, as with the lamps.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Value** | number, text, switch, point or colour, or a list | 0 | What is sent: a number, a text, a switch, a point, a colour or a list. A list goes as one message. |
| **Send** (More) | event |  | Sends the value now. Nothing wired: it is sent each time it changes. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Device** | text | empty |  | Who gets it. It is one of the devices of the room, on the page Outputs. |
| **Name** | text | value |  | The name in the message: led gives {"led": true}. Empty: only the value is sent. |
| **Most Per Second** (More) | number | 30 | 1 to 60 | Never more messages than this. The last value always arrives. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Connected** | switch | On while the device is there. |

**Try this (F1):** Each time the wave goes above 0.5, the sender says {"led": true}. Then set Limit to 0.8: the lamp is on for a shorter time.

Also found by: websocket, web socket, ws, wifi, send, message, arduino, esp32, esp8266, microcontroller, led, motor, servo, relay, output, external, device, iot.

### OSCSender

Sends a value to a device or another program by OSC. It goes out only while the room is on, as with the lamps. Where it goes is in the room.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Value** | number, text, switch, point or colour, or a list | 0 | What is sent: a number, a text, a switch, a point, a colour or a list. A list goes as one message. |
| **Send** (More) | event |  | Sends the value now. Nothing wired: it is sent each time it changes. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Device** | text | empty |  | Who gets it. It is one of the devices of the room, on the page Outputs. |
| **Address** | text | /value |  | The OSC address it is sent to, such as /cue/1/start. |
| **Most Per Second** (More) | number | 30 | 1 to 60 | Never more messages than this. The last value always arrives. |

**Try this (F1):** Tap the table with one finger. Each tap sends the next number to /cue/start, and the strip flashes when it arrives.

Also found by: osc, open sound control, udp, wifi, send, message, arduino, esp32, esp8266, touchdesigner, max msp, puredata, qlab, ableton, resolume, light desk, console, cue, output, external, device.

<!-- /generated:interactive-nodes -->
