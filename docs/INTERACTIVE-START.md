# ArtLux Interactive: start here

ArtLux Interactive makes pieces that answer people: on a touch table, on walls and on floors. Visitors move pucks and
press buttons on a table, or touch a screen; films, 3D scenes and lights answer. It is an app of its own, beside ArtLux Show and the Calibrator.

It comes only as a test build so far. [How to install it](INSTALL.md).

## The first ten minutes

1. Start the app and press **Open the example**. It is a small piece that runs.
2. Open the tab **Table**. Press **Puck 1** to put a puck down, and press its buttons with the mouse. You need no real
   table for this. **New visit** starts everything again, as for the next visitor.
3. Open the tab **Outputs**. There you see what each screen and each strip of lights gets.
4. Press **Learn**. The lessons go step by step, and each one is a piece that already works.
5. Click any node and press **F1**. You see what it does, and a small patch that shows it. Change it as you like: your
   project stays as it is.
6. Double-click an empty place of the canvas and write what you look for, such as **snow**, **chart** or **score**. If no node does it,
   **How it is made** opens a patch that shows the way. The search field in **Learn** finds them too.

Now make your own: **New project**, or one of the pieces under **Begin with**.

## With a table, or without

**New project** asks one thing.

| Choose | The room has at the start |
| --- | --- |
| **With a table** | a table, and two screens: *Wall* and *SideScreen* |
| **Without a table** | two screens in full HD: *Screen 1* and *Screen 2* |

Without a table you are not shown one: the page **Outputs** stands beside the nodes, and there is no page **Table**.
An empty piece offers **A circle that moves**, which plays on *Screen 1*. To show it on the second screen too, add a
**Screen** node and wire the same picture to it.

You can change your mind. In **Outputs**, press **+ Table** to add one (a room has one at most), or choose **Remove** on
the table. It asks first when nodes use it, and says whose puck pages nobody would see any more. **Undo** brings it back.

## Two ways to work

| | For whom | Read |
| --- | --- | --- |
| **Say it in the chat** | You have an idea and do not know the nodes. Write it, or show a sketch. | [The chat](INTERACTIVE-CHAT.md) |
| **Connect nodes** | You want to decide everything yourself. | [All the nodes](INTERACTIVE-NODES.md), then [make your own](INTERACTIVE-YOUR-NODES.md) |

You can mix them. What the chat makes are ordinary nodes, and you can change each one by hand.

## The words

| Word | What it is |
| --- | --- |
| **Project** | One piece, in one folder. Films, pictures and fonts lie in it too, so you can carry the folder to another PC. |
| **Canvas** | The page with the nodes. |
| **Node** | One small tool: a film, a colour, a screen. A wire carries its result to the next one. |
| **Block** | Some nodes in one box, with inputs and outputs of its own. |
| **Puck** | A thing that lies on the table. Each of the two can have its own buttons and sliders around it. |
| **Channel** | A value with a name that every part of the piece can read. |
| **Output** | A place in the room: the table, a screen, a strip of lights. |
| **Show** | Several projects, one after the other. |

## Find a node

Double-click an empty place of the canvas, or press `Tab`. The nodes are sorted in thirteen categories, by what you want to do:

| Category | When you want to |
| --- | --- |
| **Patch** | make your own parts, and write on the canvas |
| **Logic** | decide what happens, and when |
| **Time** | make something move by itself |
| **Numbers** | calculate, write words, make many |
| **Input** | react to people and devices |
| **Tracking** | know who walks there, and whose hand is on the wall |
| **Interface** | give them something to press, turn and read |
| **Pictures** | show a film, an image, a colour or an effect |
| **Sound** | be heard, and hear |
| **2D** | draw flat shapes and words |
| **3D** | build a scene |
| **SDF** | make shapes that melt and lands without an edge |
| **Outputs** | send it to a table, a screen, a light or a program |

Under the chosen category stand its groups, such as *Shapes* and *Light* in **3D**. Click one to jump to it, or press
`Ctrl` with the arrow up or down (or the page keys). The arrows alone go from node to node, `→` into the list and `←` back.
The Library (key `B`) shows the same categories with their groups.

Or just write what you look for, in English or French: **smooth**, **film**, **3d box**. The search looks in all categories.
Pull a wire onto an empty place, and you see only what takes it. **Last used** and, for a wire, **Fits best** stand on top.
Every node: [all nodes](INTERACTIVE-NODES.md).

### Calculate: single nodes, or one line

For one step take a single node from **Numbers**, such as `+`, `*` or *Map (Range)*. You see each step on the canvas. For
several steps with one result there is *Formula*: one line of maths with `A`, `B`, `C` and `D`, the numbers that come in.

| You want | Formula | A, B, C -> Result |
| --- | --- | --- |
| the average of three numbers | `(A + B + C) / 3` | 2, 4, 6 -> 4 |
| a price: 12 for each adult, 5 for each child | `A * 12 + B * 5` | 2, 3 -> 39 |
| a tenth less above 50 | `if(A > 50, A * 0.9, A)` | 60 -> 54 |
| never below 0, never above 1 | `clamp(A, 0, 1)` | 1.7 -> 1 |
| 1 when A is between B and C, 0 otherwise | `A > B and A < C` | 5, 2, 8 -> 1 |

- **Signs:** `+ - * / % ^ ( )`, `< <= > >= = <>`, `and`, `or`, `not`. For times write `*`, never `x`. Write `0.5`, never `0,5`.
- **Words:** `min` `max` `clamp` `mix` `smooth` `if` `round` `floor` `ceil` `abs` `sqrt` `sin` `cos` `pi`. `sin` and `cos`
  count in turns: 0.25 is a quarter of a turn.
- A list on `A` gives a list.
- **A mistake** stands on the node, with a sentence that says what to write. Until then its Result is 0, and the piece plays on.

## From the desk to the room

1. Save the project first. A new project has no folder before that, and files are copied into its folder.
2. Set each screen and strip in **Outputs**.
3. If a projector lights several things, or stands at an angle, open **Mapping**: [slices](INTERACTIVE-SLICES.md).
   For DMX lamps and moving heads: [lights](INTERACTIVE-LIGHTS.md).
   If a screen is a touch screen, its fingers are there by themselves: [touch](#touch-with-many-fingers).
4. Switch on **Send to the room**. The screens go full screen on their displays, and the strips light up. Before that,
   nothing goes to the lamps.
5. **Blackout** makes the screens and the lamps black at once. The table stays on.

For a sensor, a board with Wi-Fi or another program: [devices](INTERACTIVE-DEVICES.md).
For several projects in one day: [a show](INTERACTIVE-SHOW.md), and [a schedule from a list](INTERACTIVE-SCHEDULE.md).

## Several scenes in one project

A house, a room in it, a drawer in the room: one project can go from scene to scene, and the puck stays on the table.
Each scene is **one block**, and one **Automata** says which one plays. Only that one is computed and drawn.

**Build it.** Make the first scene as always. Then tell the [chat](INTERACTIVE-CHAT.md): *Make a scene of all this, called
House*. Build the next one, and say it again. By hand: choose its nodes, press Ctrl+G, and let a state play the block. The table, the screens and the pages of the pucks stay on the first page.

**Go from one to the next.** In the Automata, draw an arrow from scene to scene. *Fade* on the arrow makes the change soft:
0.6 s for a tap, 1.5 s for a walk into the next place. For the way back when nobody is there, wire **Idle** to a word of the
Automata, and draw an arrow from each scene to the first one. *Idle* does not hear [people on the floor](#people-on-the-floor) by
itself: wire *Count* of *People* to a *Threshold*, and its *Above* to **Somebody** of *Idle*. A film that is longer than this time must not be cut off: let the
state that plays it set a channel to on, wire that channel to **Busy** of *Idle*, and let the next state set it to off.

**The same puck, another meaning.** Choose the page of a puck, and look at **While** in its details. With *always*, the puck
has this page in every scene that has no page of its own for it. With *House plays* (the name of your scene), the page
comes and goes with that scene.

**A page, or one button, only in a state.** The same list has every state of every Automata by its name, such as *Scenes: Quiz*.
Choose one: the page is there while that state is active. *or…* adds another state, ✕ takes one away. A page with a state goes
before a page with a scene, and that one before *always*. One button, dial or menu has its own **While**, without a channel and
without a wire:

- *shown*: it is there only then.
- *works*: it is always there. In the other states it is pale, and a finger does nothing.

Any other switch can do the same: open the list beside its value and choose *while* with a state.

The link stays when you rename the state, copy the page, or put the scene into a new block. If you delete the state or the
scene, the page does not come up any more, and the list of problems says so. Choose another state, or *always*.

**Another project as a scene.** Put its folder beside the folder of this project. Then say in the chat: *Bring in the project
Garden as a scene*. Before you accept, you read what comes:

- Its patches, pages, channels and files come along. The table, the screens and the pucks stay as they are here.
- A name that is taken here gets a new one, such as *Card 2*, and all that uses it follows.
- A file that is here already is not copied. Another file with the same name is never written over.
- The other project itself is only read. One **Undo** takes the scene out again; copied files stay in *Content*.
- *NOT WIRED* means that it had an output which this project does not have, such as a third screen.

**A large scene that comes late.** What does not play is not loaded. Put the large models of all scenes into one *Renderer*
on the first page, each with *Enabled* off, and lay its picture over the table with a *DrawPicture* that has *Enabled* off too.
Then they are loaded from the beginning. All scenes together must fit into the memory of the graphics card.

**Or a show?** Take [several projects and a show](INTERACTIVE-SHOW.md) when the scenes have nothing in common, when other people
make them, or when the hour decides. Take one project when a puck goes on through the scenes, or when the change must be soft.

## Make a heavy file light

A picture that is much larger than it is seen makes the piece slow. The size of the file does not say it: a small JPG can
take 90 MB on the graphics card.

1. Open **Content** and choose a picture or a 3D model (.glb).
2. If its pictures are larger than needed, there is a button **Make it fit…**. No button: it is fine, or nothing uses it.
3. The app suggests a size and says what it saves, for example **50 MB → 12 MB**. Choose another size if you like, and
   press **Make it fit**.

The app writes a light file beside the original: *gull.glb* gets *gull (512).glb*. Everything that used the original
takes the light one.

- **To go back:** choose the light file and press **Use the original**. **Ctrl+Z** works too. **Another size…** makes a
  new light file from the original, so nothing gets worse from step to step.
- **Keep the original** and its name. If you delete or rename it, the way back is gone.
- **Transparency stays.** Only pictures get smaller: the shape of a model keeps all its triangles.
- **Code of your own** that names the file keeps the original. The app tells you which node that is.
- **Not possible yet:** skies (.hdr), models as .gltf, and models whose pictures are packed as KTX2.
  For a sky the app says so; for the others there is no button.

## Sound, camera and microphone

- **A sound**: drop a wav, mp3, ogg, m4a or flac file on the canvas, or bring it in with **Content**. It is copied into
  your project. The node **AudioPlayer** plays it: wire a touch or a button to **Play**, or leave it empty, and it begins
  with its block. **Level** says how loud it is now, for a light or a shape.
- **Where one hears it**: from the PC on which the app runs. In **Outputs**, press **Sound** to choose the output, the
  volume, and **Mute**; **Test** plays a chime. This choice stays on this PC and does not travel with the project.
  If the chosen output is gone, the sound goes to the usual one, and the button says so.
- **A camera**: the node **VideoIn** gives its picture, for a screen, a shader, a 3D thing or the lamps. **A microphone**:
  the node **AudioIn** says how loud it is, and how much bass, middle and treble there is. Nobody hears it.
- Both are chosen by name. On another PC that name may be missing: the node says so, and you choose another one.
- **Nothing is recorded, and nothing is sent anywhere.** The app opens a camera or a microphone only while a node of your
  project uses it, and closes it after that. The light of the camera then goes off.

### Sounds without a file

These nodes make their sound themselves. There is no recording, so it never repeats, and you can change it while it plays.

| Node | What one hears | What it gives to the picture |
| --- | --- | --- |
| **WindSound** | A breeze or a storm. *Howl* is the whistling around ropes and masts. | *Gust*: how strong the wind is now. For grass, trees, sails. |
| **WaterSound** | The *Sea* all around, *Lapping* at a hull or a quay, *Rush* along a boat that goes. | *Rise*: the slow swell. For the height of a boat. |
| **UnderwaterSound** | Under the sea: dull *Water*, darker with *Depth*. *Crackle* is small animals such as shrimps, *Fish* knocks and grunts, *Bubbles* rise. | |
| **TurbineSound** | A wind turbine. Each blade swishes on its way down, and the machine hums. | *Angle*: for *Rotate Z* of the rotor. One hears the blade that one sees. |
| **EngineSound** | A small diesel engine, as in a fishing boat. | |
| **NoiseSound** | Steam, a waterfall, a thud. *Low* and *High* say which tones are left. | |
| **ToneSound** | A beep, a hum, a signal. | |

- **Begin like this:** put a *WindSound* on the canvas. It plays by itself, as long as its block runs. Press F1 on it for a
  small example, in which the sound waits for your tap.
- **Once, or all the time?** *NoiseSound* and *ToneSound* sound all the time. With a wire on **Play** they sound once for
  each touch, for *Length*.
- **An engine starts** when its *Speed* rises softly from 0. Put a *Damper* before it. Below 150 it is silent.
- **A rotor that turns already?** Wire its angle into **Rotor** of the *TurbineSound*. Then *Speed* does not count.
- **From a place:** *SoundPlace* takes the *Transform* of a thing and the *Camera*, and gives **Volume** and **Pan** for any
  sound, also for an *AudioPlayer*. *Near* and *Far* say from where it gets quieter, and where it ends. A *TurbineSound* has its own
  *Distance*, which also makes it duller: give it *Distance* and *Pan* from there, and not *Volume*.
- **A reef that grows:** wire how much has grown into *Crackle* and *Fish* of the *UnderwaterSound*. A sea bed full of life is louder
  than an empty one. For a sound at one place, set *Water* to 0 and give it a *SoundPlace*.
- **Two equal nodes** need two different numbers in **Seed**, or they sound as one.
- **When the block ends**, each fades out, in the time of *Fade Out*. A pause, **Mute**, **Blackout** and the volume in **Outputs ▸ Sound** hold for
  them as for all other sounds. At most 32 sound at once, and they cannot stand in a *ForEach*.
- **They are quiet on purpose.** Choose one for the front, and set *Volume* of the others to 0.2 to 0.5.

The assistant knows a whole scene with all of them: ask for *a boat in front of wind turbines*.

### Wind, water and a turbine that sound more real

*PdSound* is one node with three ready sounds. They were made by comparing them with recordings from outdoors, so they come closer to
the real thing than *WindSound*, *WaterSound* and *TurbineSound* above. Click the node and choose under **Sound**. Its pins change with the choice.

**The installers do not have *PdSound* yet:** in an installed app, the node says that it cannot be heard.

| Sound | Pin | What it does |
| --- | --- | --- |
| **Wind** | *Strength* | From no wind to a storm. |
| | *Gust* | How much it comes and goes. |
| | *Leaves* | Trees and grass. At sea: 0 to 0.2. |
| | *Ropes*, *Rope* | How loud ropes and stays sing, and how thick they are, in mm. Thin ones sing higher. |
| | *Ear* | The rush of air at your own ear. |
| **Water** | *Sea*, *Distance* | How high the waves are, and how far away they break. |
| | *Lapping*, *Hull* | How much it slaps at the boat, and how hollow the boat answers. |
| | *Rush* | How fast the boat goes. 0: it lies still. |
| | *Rise* | The height of the water in your picture, from -1 to 1. Then the slaps follow the waves one sees. |
| | *Wave* | An event: one wave now. |
| **Turbine** | *Speed* | Turns in a minute. A large one makes 5 to 12. |
| | *Angle* | The angle of the rotor in your picture. Then one hears the blade one sees, and *Speed* does not count. |
| | *Swish*, *Hum*, *Tower* | The blades, the machine, and the soft thump when a blade passes the tower. |
| | *Distance* | In metres. Farther is quieter and duller. |

All of them also have *Volume*, *Pan*, *Around*, *Fade In*, *Fade Out* and *Enabled*.

- **Learn it by trying:** press F1 on the node. Behind the wind there are three more examples: water at a boat, a turbine, and a bell of your own.
- **From a place in a 3D scene:** a *SoundPlace* gives *Volume* and *Pan*. For the turbine take its *Distance* and *Pan*, and not its *Volume*.
- **Two of the same** never sound as one: each start is a little different.
- **Only on Windows for now.** On another system the node says that it cannot be heard.

### A sound of your own, from Pure Data

*PdSound* also plays a patch that you make in [Pure Data](https://puredata.info).

1. In your patch, give each input a name with `[r strength]`, and end with `[dac~]`.
2. Put a comment beside it: `pin strength 0.5 0 1 How strong it is`. That is the value at the beginning, the smallest, the largest, and
   the help. For a bang: `event slap One wave against the hull`. For an angle, any number of turns: `angle rotor Of the rotor`. The patch
   gets 0 to 360, or -1 while nothing is wired.
3. Click the node, then **Take a .pd file**. Each input is a pin now. After a change in Pure Data, take the file again.

- The patch stands in the project itself, so nothing gets lost when you copy the project.
- **Only plain Pure Data:** no extra libraries, no patches in other files, and nothing that opens files or the network. The node says
  which object it does not like.
- **Around** says where the sound comes from in headphones: 90 is right, 180 behind you.
- A patch that hangs is started again, and the other sounds play on.

### The sound of a film

It comes with the film, from the same place as all other sounds: once, on however many screens or
slices the film is.

- The **Timeline** has a switch **Sound** and an input **Volume** (More), and **Level** says how loud its films are now.
  A clip on a track has its own **Sound** and **Volume**. What fades, fades with its sound: a clip, a crossfade, the
  Fade of an arrow. A film with sound that lies in front covers the sound of those behind it.
- **A project from before stays silent.** Its Timelines have **Sound** off until you switch it on. A new Timeline has it on.
- **Content** says how the sound of each film is made, and lets you listen to it.
- **Which films:** mp4, m4v and mov with AAC, with Opus, or with uncompressed sound (PCM), also when the picture is HAP.
  Not Apple Lossless, Dolby or MP3 inside a film: the node and **Content** say so. Save such a film again with AAC.
- **Live pictures** (NDI, Spout) have no sound here.
- **Too early or too late?** **Outputs ▸ Sound ▸ Delay**. A projector shows its picture a little late: set Delay above 0, and
  all sounds come later. Below 0 only films come earlier. Try it in your room, with a film of somebody who claps.
- **Blackout** makes all sound silent too, in a short fade. The sounds go on unheard, so nothing begins anew. **Mute** is
  another switch, and stays as it is.

| System | What it needs |
| --- | --- |
| Windows | **Settings ▸ Privacy & security ▸ Camera** (and **Microphone**): on, also for desktop apps. |
| macOS | It asks once, when a node uses the camera or the microphone for the first time. If you said no: **System Settings ▸ Privacy & Security**, then start the app again. |
| Linux | Your user may open the camera (often: be in the group `video`), and PipeWire or PulseAudio runs. |

## Live pictures from and to other programs

**In.** *NDIReceiver* shows a picture that comes over the network, *SpoutReceiver* one from another program on the same
Windows PC, and *VideoIn* a camera or a capture card. Click the node: the list shows what is there now. **Write a name…** is
for a sender that is off today.

Each of them has an output **Running**: on while pictures arrive. Wire it, for example to *Switch*, and the piece shows
something else when the camera or the other program is gone. It is off until the first picture has come, and goes off a few
seconds after the last one.

**Out.** Another program, such as OBS, vvvv, TouchDesigner or ArtLux Show, can use a picture of your piece. **NDI** carries
it over the network, also to another PC. **Spout** gives it to a program on the same Windows PC. There are two ways out: a
**sender**, and the tick **Send as NDI** on a screen.

### A picture for another program

1. Press **+ Sender** in **Outputs**. Choose NDI or Spout. Its name and its size stand in the details.
2. Wire a picture into its node, *NDISender* or *SpoutSender*. What can go into a *Screen* can go there.
3. Switch on **Send to the room**. The question names what goes to the network.
4. In the other program, look for the name *ArtLux Interactive - Stream*, where *Stream* is the name of your sender.

- **It needs no window.** What you send can be another picture than the one on the wall.
- **Nothing goes out while Send to the room is off**, and that switch is off again each time you open a project.
- **Everybody in the same network can see an NDI picture.** Spout stays on this PC.
- Each picture goes through the memory of the PC, so a large one costs time. A sender is at most 4096 pixels wide and high.
  On one PC with a fast graphics card we counted at 1920 × 1080 about 30 pictures a second by NDI and 55 by Spout, and at
  3840 × 2160 about 22 by either.
- **Spout** is only on Windows. **NDI** is on Windows, where it needs the free *NDI Tools*, and on macOS. On Linux there is neither.
- A picture that lies on the table can go into a sender too. **The pages around the pucks are not in it**, and neither are the
  things in its *3D Scene*.
- A new name of the sender is also a new name outside: the others must choose it again.
- The assistant can wire a picture into a sender that is there. Only you add, change or remove one.

| | A sender | **Send as NDI** on a screen |
| --- | --- | --- |
| What goes out | the picture that you wire into its node | what the window of the screen shows, with its slices and corners |
| Needs an open window | no | yes |
| Ways | NDI and Spout | NDI |
| Where | Windows, and NDI also on macOS | Windows |

### What a projector shows: Send as NDI (Windows)

1. Choose the screen in **Outputs**, and tick **Send as NDI**.
2. Open its window, or put it full screen on a display. NDI sends what is in it, with its slices and corners.
3. Switch on **Send to the room**. The question names every screen that goes to the network.
4. On the other side, look for the name that stands below the tick, such as *ArtLux Interactive - Wall*.

- **Everybody in the same network can see it.** So it goes out only while **Send to the room** is on, and that switch is off
  again each time you open a project.
- It is as large as the screen, at most 1920 x 1080, with up to 30 pictures a second and without sound. Use a cable, not Wi-Fi.
- **Blackout** sends black. The others keep the sender in their list.
- A new name of the screen is also a new name in the network: the others must choose it again.
- The assistant never switches it on or off. A screen that you copy into another project does not send there.
- On macOS and Linux the tick is not there yet. A table has no such tick: use a sender for its picture.

## Touch with many fingers

Fingers work on the table and on every screen of the room: many at once, and on several screens at once. This part
says which glass you need, which node does what, and what happens when pucks and fingers are there together.

**See it run first.** Click a node *Touches*, *TouchGesture*, *TouchOrbit*, *ModelParts* or *Touchable* and press F1.
The example [Interactive orbit](../examples/interactive-orbit/README.md) is a whole piece: a model on the table to turn,
to zoom and to select parts of.

For a room with a floor and a wall and no table, open [Pond](../examples/interactive-floor/README.md): water, koi
and three stones to stand on, to try with simulated people.
[Trails](../examples/interactive-trails/README.md), for the same room, leaves a trail of coloured light behind each one.

### Which touch screen works

- **Any touch screen that the computer knows as one.** Nothing is set up in ArtLux: when a finger works on the desktop
  there, it works in the piece. A pen counts as a finger. A mouse in an output window is one finger.
- **A projector has no touch by itself.** It needs a touch frame or a touch foil on its wall, which the computer knows
  as a touch screen.
- **Windows must know which screen the glass belongs to.** With several touch screens, open *Tablet PC Settings* in
  Windows and press **Setup…** once. Otherwise the fingers arrive on another screen.
- **How many fingers** the glass can see is its own limit, often 10. In the simulated table, one line says it:
  *This glass sees 10 points. Two pucks use 6. 4 are left for fingers.*
- **macOS and Linux** take fingers in the same way, but almost no touch screen works on a Mac. Neither was tried yet.

The fingers find their way back through [Mapping](INTERACTIVE-SLICES.md). A picture that is cut, turned, bent or spread
over several screens is touched where one sees it. Where slices lie over each other, the upper one gets the finger. Beside
the picture nobody does.

### Which node

| You want | Take |
| --- | --- |
| to know when something you drew is tapped or held | **Touchable**, for 2D or for 3D. It is the *hit test*: *Which* says the number of the copy. With words on cards, put only the plates into it |
| to pull a drawing | **Touchable**: wire *At* to the *At* of the shape |
| to pull many things and drop them into places, as in a puzzle | **Drag**: *Start* is where they lie, *Places* is where they click in. Wire its *Points* to the *At* of the shape |
| all fingers, with number, state, place, speed | **Touches** |
| a double tap, a long press, a swipe | **Touches**: *Double Tapped*, *Held*, *Swiped* |
| to pull, zoom and turn a picture | **TouchGesture**: wire *Transform* |
| to walk around a 3D model | **TouchOrbit** with an **OrbitCamera** |
| to select a part of a 3D model | **ModelParts** |

**Is somebody inside a place?** Take **HitZone**: wire *Points* of *Touches* to its *Points*, and set *Zone At* and
*Width*. *Inside* is on while somebody is there, and *Time* says for how long. A finger or a person that flickers at the
edge makes events again and again. Under **More**, **In After** lets one count only after that many seconds, and **Out
After** goes on counting it that long after it left or vanished. Wire the numbers to **Ids** (*Id* of *Touches*), and
this follows each one, also when another one in the list goes away.

*Touches*, *TouchGesture* and *TouchOrbit* have a setting **Where**: the table, one screen, or all. *Touchable* and
*ModelParts* need none: they work wherever their picture is shown.

**To touch a flat picture on the table,** wire the *Picture* of a *Renderer* to **Background** of the *Table*. It lies
under everything: pucks, their buttons and the 3D Scene come first.

**Units.** On the table *Touches* and *Puck* say millimetres, from the top left corner. That fits the *3D Scene* of the
*Table*. Set **Units** to **Picture**, and they say the units of a *Renderer*: from the middle, and the picture is 1000
high. So a drawing lies under the puck when you wire *At* of the *Puck* to *At* of the shape. The *Renderer* goes to
**Background** of the *Table*, with its *Size* on *As the screen*. On a screen, *Touches* always says the units of a
picture.

### People on the floor

A projector shines on the floor, and light follows whoever walks there. The node **People** says how many people are there
and where each one is.

You can build and try the whole piece with simulated people. A real sensor is heard too: a tracking program on this PC
that sends by OSC to port 10000. On Windows, when another program on this PC holds that port, such as ArtLux Show, it
is left to that program: the sensor is not heard here, and *People* says why.

To choose another port or a network card, and to lay the floor into the picture, open **Outputs** and press **Sensor**:
[Set the sensor up](INTERACTIVE-SENSORS.md#set-the-sensor-up).

1. Add a **People**. It is in *Tracking*. Click it and press F1: its help draws a circle for each person.
2. Wire *Points* to *At* of a *Circle*, the *Circle* to a *Renderer*, and the *Renderer* to a *Screen*.
3. Open the page **Controls** and press **People**. Click on the floor: somebody stands there. Pull them: they walk. Pull
   them over the edge, or click with the right button: they are gone.
4. **Walk about** lets up to 30 people come and go by themselves.

| You want | Take |
| --- | --- |
| a drawing for each person | *Points*, to *At*. Nobody there: no drawing |
| something as long as somebody is there | *Count* |
| something at the moment when somebody comes or goes | *Entered*, *Left* |
| to know how long somebody stays | *Duration*, in seconds. *Speed* and *Direction* are there too |
| to know whether somebody stands in one place | *Points*, to a *HitZone* |
| a copy with a memory for each person | *Ids*, to *Key* of a *ForEach* |
| the way back when the floor is empty | *Count*, to a *Threshold*, and its *Above* to **Somebody** of *Idle* |

All lists have the same order: who came first is first. When somebody leaves, the others move up. The numbers in *Ids*
begin at 1 in each visit, stay with the person, and nobody else gets them.

**Leave "Like a real sensor" on.** A sensor sees dots, not people. Places tremble a little, and sometimes somebody is lost
for a second and comes back with another number. A piece that looks right with it will also look right in the room. So
never build a story on one person: ask *Count*, or whether a place is taken.

**Which of the two is heard.** As long as somebody stands on the floor of the page *Controls*, or *Walk about* or
*Sensor off* is set, the people are simulated. Take them away, and the sensor is heard. The page says it in one sentence.
The piece listens only while it plays and has a *People*.

**Where**, in the Details of *People*, names an area of the room: the floor, or a wall. Empty: the first floor. So two
*People* can watch two places. On a [wall one can touch](INTERACTIVE-SENSORS.md#a-wall-one-can-touch) it gives the hands.

**Sensor off** shows what happens when the sensor is silent: after a second nobody is there any more. No picture may hang
on people who have left long ago.

The floor of the simulation is 6.4 by 3.6 m and fills the picture of one screen. *Width* and *Height* on the page change it.
For two projectors beside each other, 12.8 by 3.6 m fills a picture of 3840 x 1080. **No table and no puck is needed**:
a project with only screens is enough, and there *Controls* opens with *People*. *Controls* offers only what the room
has: *Pucks* with a table, *Touch* with a table or with a screen that a *Touches*, *TouchGesture* or *TouchOrbit*
listens to (its **Where**), or that a wall for hands lies on. Without a table you press there on a picture of each such screen, with the mouse. **Units**
can be *Millimetres* from its middle instead. *Most* says how many people count at once, 30 at first and 100 at most.
*Entered* does not fire for people who are there when the piece begins.

More for a floor, with zones, two projectors and what a sensor cannot do: [people on a floor](INTERACTIVE-SENSORS.md).

### Things on the table that are no pucks

A stone, a cup, a model of a house: the node **TableObject** says when such a thing is put down, where it stands and how
it is turned.

> **A real table does not see these objects yet.** Today only the simulated table gives them. You can already build and
> try the whole piece. Until then a real thing on a touch table may count as some fingers, or as nothing.

1. Add a **TableObject**. In its details, choose **Object ▸ + new object…**
2. Give the object a name and its size in mm, seen from above.
3. In the tab **Table**, press the name of the object to put it down. Drag it. The wheel turns it. A double-click takes it away.

| You want | Take |
| --- | --- |
| a story that begins when it is put down | *Placed*, to a word of the *Automata*. *Lifted* when it is taken away |
| something as long as it stands there | *Here* |
| a picture under it | *At* and *Angle*. **Units** as with *Puck* |
| something when a hand comes near | *Near*: a finger up to 60 mm from its edge |

All objects of a project are in **Outputs**, below the settings of the table. An object that a node uses cannot be removed.
Objects are not pucks: they do not count in *two pucks at once*, and they have no buttons around them.

*Placed* does not fire for an object that stands there when the piece starts. *Here* is on at once.

### Places that move

| You want | Take |
| --- | --- |
| dots or pictures make room for a puck or a finger | **PushAway**: wire *At* of the *Puck* to *Places*, and *Here* to *Strength* |
| something travels along a line | **SamplePath**, with the same text as the *Path* that draws the line. *Part* says where |
| something looks where it goes | **Heading**: wire the moving *Points* in, and its *Transform* to the shape |

For *PushAway*, *Puck* and *Touches* need *Units* on *Picture* too. All three nodes say an angle in the same way: 0 is to
the right, 90 is down. So a drawing that looks to the right looks along its way. *Heading* can also take drawings that
look another way.

**Words in two languages.** A *Card* has an input *Title* beside *Text*. The other things around a puck that show a name
have an input *Text*. With no text there, they show the name of the node. A menu has *Words*: one line for each item. Its
events and *Chosen* keep the names in *Items*, so no wire is lost when the language changes.

### Topics around a puck

**ButtonRing** puts round buttons around the puck, each with an icon and a word. To let people choose a topic, set *Tap*
to *Choose or let go*: a tap chooses one, the same tap again lets it go. No *Channel* is needed.

| You want | Set or wire |
| --- | --- |
| an icon | *Icon 1* is a sign from the list. *Icon File 1* is an SVG drawing of the project. *Icon Path 1* is an SVG path as text |
| the word under the icon, in it, or none | *Words At* |
| larger buttons, or a wider ring | *Button Size* and *Distance*, in mm |
| only a part of the circle | *Span* says how much, *Angle* says where |
| buttons that go round with the puck | *Turn With Puck*. The words stay upright. Near an edge of the table the buttons stand still |
| to know what is chosen | *Chosen* is the name, *Chosen Number* its place. Both are empty or 0 when none is chosen. *Changed* is an event |
| to choose from the logic | *Choose* takes a name or a number. *Let Go* chooses none |
| your own colours | *Chosen Colour* and *Button Colour*. Icons and words get light or dark by themselves |
| a stronger line around the buttons | *Rim*, in mm. A round **Carousel** has it too, for the front card |
| all of it readable over a film or a 3D scene | *Glass* of the **PuckPage**: a half dark disc under the page, so many mm from the middle |

An icon gets one colour, that of the words on its button. So a drawing with one clear shape is best.

**Only some are possible.** Wire a list of names into *Possible*: the other buttons get faint, and a finger on them does
nothing. An empty text means that all are possible, an empty list means none. A **RadialMenu** has it too.
On a **ButtonRing** you can do better, so that no button is dead:

- *Not Possible* on *Left out*: only the buttons that lead somewhere are there, and the ring closes up.
- *Later* is a second list: what is possible at another time. These buttons get a small sign, *Later Sign*, and can be
  tapped. *Later Chosen* is the event: say then when it is possible, or change the time.

**The buttons come from a list.** *Things* takes a list, or one name on each line, instead of *Items*: up to 8 on a
**ButtonRing**, up to 60 cards on a **Carousel**. *Icons* and *Pictures* have one line for each: `name = sign` or
`name = assets/file.png`. When the list changes, the chosen one stays if it is still there.

### Things, and what they do with the others

The block **Things and actions** (page *Building blocks*, shelf *Controls*) is a whole ring: turn the puck to choose a
thing, tap what it does, and the piece gets the names of its partners. Everything comes from one table:

```
who    | action / as the other one calls it | whom   | class  | when
Farmer | sells to / buys from               | Miller | proven | day
Miller | sells to / buys from               | Baker
Smith  |
```

- **Class** and **when** may be missing. A name with nothing behind it is a thing without relations. `#` begins a remark.
- The table may have more names than the ring. *In Ring* is the list of those that stand in it, in your order.
- An arc with two arrows beside the puck says that one can turn it. It goes at the first turn or tap.
- *Glass* puts a half dark disc under the whole ring, and *Disc Colour* is the surface of the thing in front.
- Rows from a spreadsheet can be pasted. A line that cannot be read is named with its number.
- **Actions** gives each action a sign, **Pictures** gives each thing a picture.
- **When** says what is true now, such as `night`. What the thing in front cannot do at all is not there. What it can do at
  another time has a small clock (*Other Time* is the sign). A tap on it shows the partners too, *Only When* says when,
  and *Other Time Wanted* is an event: wire it to what changes the time.
- **Partners**, **From** and **To** are the answer: names, in the order of the table.
- When nobody has touched it for some *Seconds*, the action ends.
- Choose the *Puck* of the block in its details, such as *puck 1*. With *every puck*, *Thing* and
  *Action* have one entry for each puck on the table, and the partners of all pucks stand in one long list.

With your own nodes, use **Relations**. To show all things and also ask for one of them, take two with the same table:
one gives *Things*, the other is asked with *Who*. **LookUp** makes a place, a text or a colour out of a name: *Keys* has
the names, *Values* one thing for each.

### A 3D scene that tells something

Nine blocks and a few nodes for a scene of your own. The blocks know nothing of its subject.

- **Point at it** (shelf *Explore*): a ring round one thing, its name, and a thread from the puck. *Names* and *Places* are
  two lists in the same order, *Thing* is the name to show, and *Camera* is the one of the Renderer. Its *Layer* goes in
  front of the picture of the scene, in a flat Renderer. *Dark* makes all else dark.
- **Streams between names** (shelf *Explore*): streams of light from one thing to another. *From*, *To*, *Now* and *Class* come
  from **Relations** or **Things and actions**. A line with the class `maybe` is drawn as loose dots; *Loose* takes another
  word. *Entity* goes into *Scene*, or into *Light* of the next block.
- **Light on the partners** (shelf *Explore*): all gets darker but for the thing and its partners, and each partner has a ring
  and its name. What you wire into *Light* shines over the dark. The names look for a free place. Wire *At* of the
  **Puck** into *Keep Clear* and set *Clear Radius*: then no name lies under the puck either.
- **Tap a thing** (shelf *Explore*): the name of the thing that a finger touches, also while things and camera move. *Name*
  stays when the finger has gone, *Held* does not. Wire *Held* into *Choose* of **Things and actions**: then a second tap
  on the same thing counts too. A group can be touched as well: its points go into *Shoals* and its name into *Shoal Names*.
- **Words that make room** (shelf *Explore*): a name or a sentence beside its thing, or one for each of several. They look
  for a free place: not on another thing, on the puck, on each other or over the edge. They stay there until something
  comes in the way. *At* is the place in the picture, from a **WorldToScreen**. An empty *Text* lets the words go away softly.
- **Room for the puck** (shelf *Explore*): the picture goes a little to the side while the thing one looks at would be under
  the puck. *At* and *Radius* come from **Point at it**, and its *Largest Ring* keeps the ring of a very large thing small
  enough. Wire *Shift X* through a **FrameDelay** into *Shift X* of the **Camera**.
- **Who comes next** (shelf *Explore*): other names come into the ring of a puck, such as in the next scale. The same thing
  stays in front if it is there too. If not, one that it has to do with takes its place. *Thing* comes through a
  **FrameDelay** with *Kind* List, and *Choose* goes into *Choose* of **Things and actions**.
- **Day and night** (shelf *Mood*): one *Hour* moves the sun and the moon. *Lights* goes into *Scene* and *Sky* into
  *Background*. *Night* is for lamps and windows, *When* is for *When* of **Things and actions**. For a soft way, wire a
  **Glide** into *Hour*. 25 is 1 at night, so the evening can go on over midnight.
- **Way through scales** (shelf *Explore*): a camera that goes from the large to the small. *Places* are what is in the
  middle at each stop, *Widths* how much one sees there, such as 5000, 800, 60, 4. *Stop* says where to go.
- **Actor** (page *Time*) goes from *From* to *To* while *Go* is on, and comes home when it is off. It turns first, starts and
  stops softly, and never slides sideways. *Speed* 2 creeps, 2000 darts. *Looks* says which side of the model is its front;
  for a crab, which walks sideways, take *Left* or *Right*.
  *There* is on while it stands at its goal: wire it to what it does there. With another place in *To*, it goes on to that one.
  A list in *From* makes many, and *Rhythm* gives each its own pace. They do not step aside for each other: give each its
  own place in *To*. On a *Ground* with *Heights* it goes up and down the hills.
- **Switch** with the *Kind* Camera cuts from one camera to another.
- **MakeRoom** (page *2D*) is the node inside *Words that make room*, for labels that you draw yourself.
- **Decompose** (page *3D*) gives the numbers inside a Transform: X, Y, Z, turns and sizes.

**Always the same side.** *Faces* of the **PuckPage** says where the reader stands. *South* is the lower edge of the table.
*Nearest side* turns the page to the edge that is nearest when the puck is put down. *Nearest side, not north* leaves out the
upper edge: take it when nobody can stand there.

**Lifted for a moment.** A puck that comes back within 2 seconds, also somewhere else on the table, goes on as it was: its page,
what was chosen, its states and its own channels. After about 2.5 seconds it begins anew for the next person. There is
nothing to set for that. The node *Puck* says at once that the puck is gone, so *Here* and *Lifted* do not wait.

**A card beside the puck.** *Side* of the **Card** says where it stands. Without room there, at an edge or beside the other
puck, it goes to another side. *Title Letters* and *Text Letters* are the height of a capital letter in mm. *Look* makes it
light or dark.

Each of these tools step by step, with a whole example: [a living 3D scene](INTERACTIVE-LIVING-SCENES.md).

Two more things that need no file: [shapes that melt](INTERACTIVE-SHAPES.md) into each other, and
[a land without an edge](INTERACTIVE-WORLDS.md), with mountains, islands and snow.

### What counts as what

| | |
| --- | --- |
| **Tap** | shorter than 0.5 s, and moved less than 10 mm |
| **Double tap** | a second tap within 0.3 s, less than 20 mm away. The first one is told as a tap |
| **Held** | rests for *Hold Seconds* (0.6 at the start). It gives no tap then |
| **Swipe** | at least 40 mm, at least 250 mm in a second, over in 0.8 s |

One touch is never two of these. On a screen, 1 mm counts as 2.5 units, so a finger feels the same on a small and a large
picture. Two fingers that do something in the same moment give two events, each with its own place.

### Two fingers, three fingers

*TouchGesture* and *TouchOrbit* begin with one finger to pull or to go around, two to zoom, three to move. Each number
is a setting, and *Off* takes one away. A gesture waits about 0.08 s for more fingers, so that two that land one after
the other are two. When one finger leaves, the gesture goes on as it was: nothing jumps. Fingers farther apart than
**Reach** (500 mm) do not belong together, and only one gesture moves a thing at a time.

**Without a touch screen**, use the mouse in the tab **Table**. With a picture under the pucks it opens as the whole
table, because what a puck does often happens far from it; **Follow** goes near the puck. If the piece has *TouchGesture* or *TouchOrbit*:

- **The wheel** is two fingers at the pointer: forward they spread, back they pinch.
- **The middle button** held is three fingers that move together.
- **Ctrl + wheel** makes the table itself larger on your screen, and **Space + drag** moves it.
- **Shift + click** leaves one finger on the table. Click it to take it away.

Over a puck the wheel turns the puck. A mouse in an output window stays one finger.

### Three fingers, or a puck?

A puck stands on three feet, and to the glass they look like three fingers. The app decides in this order:

1. A puck that lies on the table keeps its feet.
2. Three new points are a puck only when they came down together, have the shape of a puck of **this** project that is
   not on the table yet, and keep that shape.
3. All others are fingers. They are told with the place and the time where they came down, at most a quarter of a second
   late. One or two fingers never wait.
4. A finger that has begun something keeps it, also when a puck comes down beside it.

It is rarely wrong, and then it corrects itself: a hand that opens is a hand again, and the wrong puck is taken back. To
make it rarer still, print the pucks that are least like a hand, and keep only the pucks in the project that you use.

**When the points run out.** A glass with 10 points and two pucks has 4 left. The app keeps those of the pucks free, so
a fifth finger is not heard.

### A third puck to choose from

Two pucks play at once. A piece can know a third one, and people choose which two they put down.

1. Give a puck UI to **puck 3**: select it on the patch and choose *puck 3* at **Puck**. From then on the piece knows
   three pucks, and the page **Table** shows a button **Puck 3**.
2. Under **Table** choose the number that is printed on each puck. For a new piece, 3, 8 and 10 are the best three: they
   are easy to tell apart, and a hand is seldom taken for one of them. Beside 1 and 2, the best third one is 10.
3. Try it: put down **Puck 1** and **Puck 2**, then **Puck 3**.

The third puck waits. It has no interface and gives no event, and the other two go on as they were. As soon as one of
them is lifted, the third plays. To show a small sign, add a node *Puck*, set **Which** to 3, and wire **Waiting** (under
*More*) to *Show* of a picture or a text.

While a third puck waits, a glass with 10 points has only 1 left for a finger. So let the sign say *Lift one puck*, and
do not ask for a tap there.

### A time line around a puck

**TimeRing** goes from a beginning to an end when one turns the puck: years, months, the stages of a building.

1. Open the puck UI, and take **TimeRing** from the palette. It gets a channel of its own, from 0 to 10.
2. Click the channel under **Channels** and set its limits, for example 0 to 60 months.
3. Write the **Marks**, one on each line: a number, then a word or two, like `12 One year`. The puck is held there.
4. Use the channel, or the output **Value**, for what grows.

One turn of the puck is the whole way; **Turns** makes it longer. A tap on the sign lets it run by itself, in as many
**Seconds** as you say, and **Plays** can start it when the puck is put down. Whoever turns the puck takes over at once.
When something else writes its channel, an *Automata* or a *Channel* with **Write**, that counts, and it stops there.
A tap on a mark goes there. To show a year instead of the number, wire a text to **Reads**.

### A model with parts

1. In Blender, give each object that one can select a **name**. Save as `.glb`. Without **Size** on the
   *ModelFile*, 1 m in Blender is 1000 units, as high as the whole picture: a boat of 8 m is a giant. Give it a *Size*.
2. Wire *ModelFile* to *ModelParts*, and *ModelParts* to the *Renderer*.
3. Click the *ModelFile* or the *ModelParts*: under **Parts of the model** stand the names. A click copies one. At
   *ModelParts*, **Write a line for each** puts them all into *Words*, ready for your text.

A tap lights the part, and gives its name, its words, its place and its size. Wire those to *Focus* of *TouchOrbit*, and
the view turns to it. A part that is hidden behind another is not selected. *Select* does the same without a finger. Put
*ModelParts* before *CopyToPoints*: the copies that this makes are not lit.

### A drawing from a drawing program

1. In Inkscape, Illustrator, Figma or Affinity, give each part that you want alone a **name**, and turn texts into paths.
   Save as `.svg`.
2. Pull the file onto the patch: it becomes an *SVGFile*. Wire it to *Layers* of a *Renderer* of the category 2D.
3. Click the *SVGFile*: under **Parts of the drawing** stand the names. A click shows only that part. **Part** draws it
   from nothing to all of it, **Colour** gives it one colour.

It stays sharp at every size. What it cannot draw it says by name: filters, texts and pictures inside the drawing are
left out. For one shape as a thick plate in 3D, copy its SVG path into *Path* of the category 3D.

### A code for the phone

*QRCode* draws a code. A visitor points the camera of a phone at it, and a page opens. Write the address in *Text*, with
`https://` in front.

- **Write beside it what will open:** "The map for your phone". People turn away when they cannot tell.
- Leave *Ground* on, and take a dark colour. A phone needs dark squares on a white field with a free border.
- A short address makes large squares, and these are easier to read. *Fits* is off when a text is too long.
- The phone needs a net to open the page. The table needs none to draw the code.
- Try it in the venue, with two phones, in the light of the venue and from where the visitors stand.

### Words and numbers from a table

Write the names, texts and numbers in Excel or another program for tables, and let *TableFile* read them. Whoever writes the
texts needs no ArtLux: they change the file, save it, and the piece shows the new words at once.

1. The first row of the sheet holds the names of the columns. Each row below is one thing: a town, a bird, a question.
2. Save it as CSV. In Excel: **File**, **Save As**, **CSV UTF-8**. In LibreOffice: **Save As**, **Text CSV**. In Numbers:
   **Export To**, **CSV**.
3. Pull the file onto the patch. It becomes a *TableFile* with the first four columns. The others stand in the Inspector under
   **Columns of the table**: a click makes an output of one, or takes it away.
4. Choose in *Give*: **All rows**, and each output is a list. **One row**, and each output is one value.

In *Columns* one line is one column. A text is only its name: `Town`. For the others the kind stands behind it: `Year: number`,
`Open: switch`, `Paint: colour`.

| You want | Set |
|---|---|
| The text of the thing under a puck | *Give* **One row**, *Only Where* `Town`, and the name into *Is* |
| One after the other | *Give* **One row**, and a number into *Row*. 0 is the first; after the last it begins again |
| Only the towns of one country | *Only Where* `Country`, and `France` in *Is*. *Count* says how many |
| A column that not every table has | Its name also in *May Be Missing*, under *More*. Then it is empty. Without that the node says that it is not there |
| The largest first | *Sort By* `-People`. Without the `-` the smallest is first |
| A list in order that comes from somewhere else, such as points of players | the node **Sort**. The points on *By*: it puts the names in the order of their points |

- **A number comes as the cell shows it.** A cell that shows 3.5 for 3.4567 gives 3.5.
- **A date stays a text**, for nobody can know if 03/04 is in March or in April. To sort by dates write `2026-12-31`.
- An empty cell is an empty text, 0, off or black. A word in a column of numbers is 0, and the node says in which row it stands.
- A table has at most 2 MB, 10,000 rows and 32 outputs.
- If you save a table that cannot be read, the visitors keep the last good one, and the node says what is wrong.
- An Excel file (`.xlsx`) cannot be read. The app says how to save it.

### Pictures out of a folder

*PictureFolder* gives one picture out of a folder of the project. An *ImageFile* always shows the same one.

1. On the page **Content** make a folder, and put the pictures into it: `.jpg`, `.png` or `.webp`.
2. Pull *PictureFolder* onto the patch and choose the folder in *Folder*.
3. Send a number into *Index*: 0 is the first picture. After the last it begins again, so a *Counter* can count on for ever.

- **The order is that of the names**, and 2 comes before 10. Write a number in front of each name.
- **By name:** a text in *By Name* wins over *Index*. Name the pictures as the things in your table, and wire the column of a
  *TableFile* to *By Name*: then each text has its picture.
- A name that is not there gives no picture, and the node says which one is missing.
- **Many pictures at the same time:** put *PictureFolder* and *DrawPicture* into a *ForEach*, and wire the *Index* of the
  run to the *Index* of the folder. Then each run has its own picture.
- New pictures in the folder are there at once, also while the piece plays.
- A folder has at most 1,000 pictures. Pictures in a folder below it do not count.
- Save them about as large as they are shown. A photo straight from a camera takes long to open.

### A scene that looks like a photo

1. Pull a sky onto the patch: a panorama as a `.hdr` file, 4096 × 2048 or larger. It becomes a *SkyboxLight*. Switch
   **Background** on. The sun of the file shines by itself, with shadows, as long as there is no *DirectionalLight*. A
   sky with clouds, or of the evening, has no sun of its own: add a *DirectionalLight* from the side where it is bright.
2. Turn the sky with **Turn** until the light comes from the side. Light from the front makes everything flat.
3. Wire *Effects* to the *Renderer*: **Tone** at *Film*, **Shade** at 0.7, **Shade Size** as large as the gap under a
   shelf, a little **Bloom**. Then set **Exposure** by eye: with a `.hdr` 1 to 2 is usual.
4. For a far view add *Fog* and switch **From Sky** on: far things take the colour of the horizon.
5. Models carry their own surfaces: colour, roughness, metal and small bumps from the `.glb`. For a *Box* or a *Plane*
   wire the pictures to *PBRMaterial*.

To change the light while it plays, give the *SkyboxLight* up to three skies: **File**, **File 2** and **File 3**. **Mix** goes
from the first (0) over the second (1) to the third (2), so a slider or a puck can turn morning into evening. Each has its own
**Turn**. Let **Exposure** and the colours follow the same number, for example with *Keys*.

A 4096 sky takes about 300 MB of the graphics card. **Shadow Detail** at *Fine* on the *DirectionalLight* is for a large scene.

### A sea that is cut open

The node *Sea* is water that one sees from above, from below and at the line between. **Look** at *Real* is like a photo,
*Drawn* like a picture book.

1. Wire its **Entity** to the **Scene** of the *Renderer*, and the seconds of a *Stopwatch* to **Time**.
2. First set the size. **Scale** is the length of the longest wave, in the units of your scene. If a unit is 10 cm, 180 is
   a wave of 18 m, and a **Wave Height** of 10 is one metre. If a person or a boat looks like a toy, the waves are too large.
3. **Cut** is where the glass stands, along Z. Things nearer to the camera stay dry. **Left** and **Right** are where the
   water ends, for land.
4. For a boat, wire a *Transform* to **Places** and the output **Afloat** to the **Transform** of the boat.
5. For a dive move the *Camera* down, its target with it, and let **Dark** grow with the depth.
6. Give the scene a *SkyboxLight* with a sky: the water mirrors it.

See-through things, such as a pane of glass or a fin with soft edges, vanish in the water where nothing solid stands
behind them. Use a picture with hard edges there. A scene has one sea.

### Edges in 4K

*Edges* on a 3D *Renderer* says how smooth the edges are. **Automatic** gives the best up to about 2500 × 1800 pixels. Above
that a quick step smooths the finished picture. If thin lines flicker in 4K, choose **Best**: it needs about 460 MB more
of the graphics card for each size of picture. **Fast** is for a small computer.

### If the graphics card is too slow

*Resolution* on a 3D *Renderer* is **Automatic**: when the card cannot make 60 images a second, the 3D scene is drawn
smaller, at 85, 70 or 50 % of each side, and enlarged again with sharp edges. Words, buttons and 2D stay at full size, and a
finger touches the same things. When there is room again for some seconds, the picture grows back. On a card that is
fast enough nothing changes.

- **What one sees:** at 85 and 70 % hardly anything. At 50 % thin lines and small words *inside* the 3D scene get rough: put
  words that people must read over the scene, not in it.
- **Is it happening?** Open the picture larger with a double-click and choose **Speed** (F2): it says for example *drawn at 70 %*.
- **It says *full size: own code draws points*:** a point, a line or a pixel counted by your own code or by a *Wireframe*
  would change its size. So that picture is never drawn smaller.
- **Full** never draws smaller. Choose it for a scene with small words in it, and make the scene lighter instead.

Pictures that you save, and those that the chat looks at, are always drawn at full size. If the computer itself is the slow part
and not its graphics card, a smaller picture would not help, and the size stays. Some computers do not say how long the graphics card works;
there the app judges by the images that come late, and takes more time before it tries a larger picture again.

### How long does each node take?

**Point at any wire.** Every node shows its time above its right corner, and the times go when the pointer leaves the wire. On a
touch screen, tap a wire: the times stay while it is selected. Nothing is measured the rest of the time, so it costs nothing.

- **`0.3 ms`** is what the node takes in one image, a mean over the last second. An image has about 16 ms in all. The first
  number comes after half a second.
- **`< 0.1 ms`** is too little to measure. **`rests`**: nothing changed for it, so it was not worked out.
- **`!`** marks a node that takes more than 2 ms: that is where to look first.
- A **block** shows the time of all its nodes. An *Automata* shows that of the blocks it plays. In a *ForEach* or a *Repeat*,
  `×200` says that it is the sum of 200 runs.
- **`· logic`**: a screen, a film, a sound or a device does most of its work elsewhere, and that part is not in the number.
- When the values are hidden because the picture is small, only the nodes from 0.1 ms show their time.
- **`GPU 2.1 ms`** is what the graphics card takes for one drawing of the node: a *Renderer*, a filter, a shader, particles.
  It is never added to the other number. **`GPU still`**: its picture was not drawn again. The first time comes after a moment.
  A card that cannot say shows **`GPU not measured`**.
- A node that draws both for the screens and on the table shows the two times of the card added up.
- **`script 1.2 ms · GPU in scene`**: a *ThreeJS* that stands in the 3D scene of the table. The number is its code. The whole scene
  is drawn at once, so what the card takes cannot be told for each node.

### Views that are not seen yet

While the first view stands, the app makes the others ready on the graphics card, a little in each image, so that a
change of view does not stutter. Give a large project some 15 seconds before the first visitor. On Windows, and on Linux
with an AMD card, this takes about a quarter of the memory of the card; on a Mac, and where the card does not say it, an
eighth of the memory of the computer; and never more than 2 GB. When that is full, everything still plays; only the first look at a new view may come less smoothly.

If a visitor is faster and the next view is not ready, the one before stays on the table until it is, at most 20 seconds.
This works when both go into the same picture, the first goes off as the next goes on, and the next is not much
smaller than the first.

### If a finger does nothing

| What you see | Look here |
| --- | --- |
| No finger arrives on a screen | Is the output open as a window? Does a finger work there on the desktop? |
| The fingers arrive on another screen | *Tablet PC Settings* in Windows, **Setup…** |
| *Touches* hears nothing | Its **Where**: it begins with the table |
| A shape does not hear the finger | Is something else that is *Touchable* over it? Is the output faded out, or its picture less than half visible? |
| Only one finger works | It may be a mouse, or a glass that sees one point |
| A film on top takes no finger | That is so on purpose: films and images let the finger through to what lies under them |

## If something goes wrong

| What you see | What to do |
| --- | --- |
| **The app did not close normally** | Press **Recover it**. What was not saved is kept. |
| You pressed **Do not recover it** by mistake | Open the project, then **File ▸ Bring back what was not saved**. |
| Something changed that you did not want | **Ctrl+Z**. A change of the chat is one step too. |
| The lamps stay dark | Is **Send to the room** on, and **Blackout** off? |
| You hear nothing | **Outputs ▸ Sound**: is it muted, and does **Test** sound? Is **Blackout** off? Is the node on, and its **Volume** above 0? For a film: is **Sound** of its Timeline on, and does **Content** say that the film has a sound? |
| Nobody finds the NDI picture | Is its window open, and **Send to the room** on? The line below **Send as NDI** says what is missing. Both PCs must be in the same network, and the firewall must let the app through. |
| Another program does not find a sender | Is **Send to the room** on? Look for a name that begins with *ArtLux Interactive*. NDI on Windows needs the free *NDI Tools*, and both PCs must be in the same network. Spout works only on the same Windows PC. |
| The camera is black, or its node has a red mark | The node says why: refused by the system, used by another program, or not on this PC. It tries again by itself. |
| The chat does not connect, or gives an error | [The chat ▸ If it does not work](INTERACTIVE-CHAT.md#if-it-does-not-work) |
| A board or another program is not heard | [Devices ▸ If it does not work](INTERACTIVE-DEVICES.md#if-it-does-not-work) |
| The show stopped, or does not go on | [A show ▸ When the app or the PC stops by accident](INTERACTIVE-SHOW.md#when-the-app-or-the-pc-stops-by-accident) |

## Which version do you have?

Choose **Help ▸ About ArtLux Interactive**. On a Mac it is in the menu **ArtLux Interactive**. It shows the version, who
made the app, and the licence. A version with `-rc.` in its number also says *test build*. Press **Close** or Escape to go
back. When you report a problem, write the version with it.

## What is not tested yet

Nobody has used it yet with a real touch table, real pucks, a projector or lamps, or on a Mac or a Linux PC. Sound,
camera and microphone were tried only with made-up devices, NDI was tried once and not with a heavy scene, *NDISender* was tried only without the real NDI, and nobody has listened to a film, or to the sounds without a file, with real speakers. People on the floor were tried only with simulated people and with a made-up tracking program, not with a real sensor. The tables were tried only with files that we wrote ourselves in the ways Excel is known to write them, not with real ones.
Try it in your room well before the day you need it.
