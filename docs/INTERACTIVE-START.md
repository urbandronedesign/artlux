# ArtLux Interactive: start here

ArtLux Interactive makes pieces for a touch table. Visitors move pucks and press buttons; films, 3D scenes and lights
answer. It is an app of its own, beside ArtLux Show and the Calibrator.

It comes only as a test build so far. [How to install it](INSTALL.md).

## The first ten minutes

1. Start the app and press **Open the example**. It is a small piece that runs.
2. Look at the tab **Table** on the right. Press **Puck 1** to put a puck down, and press its buttons with the mouse. You
   need no real table for this.
3. Open the tab **Outputs**. There you see what each screen and each strip of lights gets.
4. Press **Learn**, at the bottom left. The lessons go step by step, and each one is a piece that already works.
5. Click any node and press **F1**. You see what it does, and a small patch that shows it. Change it as you like: your
   project stays as it is.
6. Double-click an empty place of the canvas and write what you look for, such as **snow**, **chart** or **score**. If no node does it,
   **How it is made** opens a patch that shows the way. The search field in **Learn** finds them too.

Now make your own: **New project**, or one of the pieces under **Begin with**.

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

## From the desk to the room

1. Save the project first. A new project has no folder before that, and files are copied into its folder.
2. Set each screen and strip in **Outputs**.
3. If a projector lights several things, or stands at an angle, open **Mapping**: [slices](INTERACTIVE-SLICES.md).
   If a screen is a touch screen, its fingers are there by themselves: [touch](#touch-with-many-fingers).
4. Switch on **Send to the room**. The screens go full screen on their displays, and the strips light up. Before that,
   nothing goes to the lamps.
5. **Blackout** makes the screens and the lamps black at once. The table stays on.

For several projects in one day: [a show](INTERACTIVE-SHOW.md), and [a schedule from a list](INTERACTIVE-SCHEDULE.md).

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

**The sound of a film** comes with the film, from the same place as all other sounds: once, on however many screens or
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

## Touch with many fingers

Fingers work on the table and on every screen of the room: many at once, and on several screens at once. This part
says which glass you need, which node does what, and what happens when pucks and fingers are there together.

**See it run first.** Click a node *Touches*, *TouchGesture*, *TouchOrbit*, *ModelParts* or *Touchable* and press F1.
The example [Interactive orbit](../examples/interactive-orbit/README.md) is a whole piece: a model on the table to turn,
to zoom and to select parts of.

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
| to know when something you drew is tapped or held | **Touchable**, for 2D or for 3D. It is the *hit test*: *Which* says the number of the copy |
| to pull a drawing | **Touchable**: wire *At* to the *At* of the shape |
| all fingers, with number, state, place, speed | **Touches** |
| a double tap, a long press, a swipe | **Touches**: *Double Tapped*, *Held*, *Swiped* |
| to pull, zoom and turn a picture | **TouchGesture**: wire *Transform* |
| to walk around a 3D model | **TouchOrbit** with an **OrbitCamera** |
| to select a part of a 3D model | **ModelParts** |

*Touches*, *TouchGesture* and *TouchOrbit* have a setting **Where**: the table, one screen, or all. *Touchable* and
*ModelParts* need none: they work wherever their picture is shown.

**To touch a flat picture on the table,** wire the *Picture* of a *Renderer* to **Background** of the *Table*. It lies
under everything: pucks, their buttons and the 3D Scene come first.

**Units.** On the table *Touches* and *Puck* say millimetres, from the top left corner. That fits the *3D Scene* of the
*Table*. Set **Units** to **Picture**, and they say the units of a *Renderer*: from the middle, and the picture is 1000
high. So a drawing lies under the puck when you wire *At* of the *Puck* to *At* of the shape. The *Renderer* goes to
**Background** of the *Table*, with its *Size* on *As the screen*. On a screen, *Touches* always says the units of a
picture.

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
have an input *Text*, except menus: their words are written in *Items*. With no text there, they show the name of the node.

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

### A model with parts

1. In Blender, give each object that one can select a **name**. Save as `.glb`.
2. Wire *ModelFile* to *ModelParts*, and *ModelParts* to the *Renderer*.
3. Click the *ModelFile* or the *ModelParts*: under **Parts of the model** stand the names. A click copies one. At
   *ModelParts*, **Write a line for each** puts them all into *Words*, ready for your text.

A tap lights the part, and gives its name, its words, its place and its size. Wire those to *Focus* of *TouchOrbit*, and
the view turns to it. A part that is hidden behind another is not selected. *Select* does the same without a finger. Put
*ModelParts* before *CopyToPoints*: the copies that this makes are not lit.

### A drawing from a drawing program

1. In Inkscape, Illustrator, Figma or Affinity, give each part that you want alone a **name**, and turn texts into paths.
   Save as `.svg`.
2. Pull the file onto the patch: it becomes an *SVGFile*. Wire it to *Layers* of a *Renderer* of the shelf 2D.
3. Click the *SVGFile*: under **Parts of the drawing** stand the names. A click shows only that part. **Part** draws it
   from nothing to all of it, **Colour** gives it one colour.

It stays sharp at every size. What it cannot draw it says by name: filters, texts and pictures inside the drawing are
left out. For one shape as a thick plate in 3D, copy its SVG path into *Path* of the shelf 3D.

### Edges in 4K

*Edges* on a 3D *Renderer* says how smooth the edges are. **Automatic** gives the best up to about 2500 × 1800 pixels. Above
that a quick step smooths the finished picture. If thin lines flicker in 4K, choose **Best**: it needs about 460 MB more
of the graphics card for each size of picture. **Fast** is for a small computer.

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
| The camera is black, or its node has a red mark | The node says why: refused by the system, used by another program, or not on this PC. It tries again by itself. |
| The chat does not connect, or gives an error | [The chat ▸ If it does not work](INTERACTIVE-CHAT.md#if-it-does-not-work) |
| The show stopped, or does not go on | [A show ▸ When the app or the PC stops by accident](INTERACTIVE-SHOW.md#when-the-app-or-the-pc-stops-by-accident) |

## What is not tested yet

Nobody has used it yet with a real touch table, real pucks, a projector or lamps, or on a Mac or a Linux PC. Sound,
camera and microphone were tried only with made-up devices, and nobody has listened to a film with real speakers. Try it in
your room well before the day you need it.
