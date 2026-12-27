# The nodes

> **Status:** 2026-12-24. **What exists today is in [Built](#built-the-nodes-you-can-use-today).** Everything after it is a PROPOSAL: no student has tried it, and times and limits are estimates to test.
> **The node system itself** (canvas, wires, making your own) is in [tools-and-templates.md](tools-and-templates.md). **The rules every node follows** are in [node-standard.md](node-standard.md).
> **For** a student in an art, design or digital-creation school, not a programmer, with one day to two weeks; and for everyone after them.

> **Names, as in vvvv (owner, 2026-12-24):** *"can you name my nodes like in vvvv"*. The name written `like this` in the tables is the name on the canvas. The plain words before it are for this plan, and they stay as words to search: *smooth* finds `Damper`. Rules in [node-standard.md](node-standard.md), rule 4. The choice of each name is proposed.

## Built: the nodes you can use today

Tested, not yet tried by students. Each node works with nothing connected. Places are in mm from the top left corner of the table, angles in degrees, clockwise.

**Optional pins** (*in italics*) are seldom wired, so the node hides them until they are. The inspector always shows them.

| Node | What it does |
|---|---|
| **Table** | |
| `Puck` | Where a puck is, how it is turned, and when it is placed or lifted. |
| `Touches` | How many fingers, where, and when one taps. |
| `HitZone` | A zone of the table: is a finger or a puck in it, and when it comes and goes. |
| `Idle` | Fires once when nobody has used the table for some seconds. What lies still does not count. |
| **Puck UI** | |
| `Button` | Fires when it is tapped. *Lit, Show* |
| `Dial` | Turning it writes a channel. *Show* |
| `Label` | A text on the page. *Show* |
| `Picture` | An image on the page. *Show* |
| `PuckPage` | Shows the page around the puck. Without it, nobody sees the four above. |
| **Math** | |
| `Map (Range)` | Turns one range into another: a puck from 0 to 360 becomes a light from 0 to 1. Outside: stop, go on, loop, or back and forth. |
| `+` `-` `*` `/` | Two numbers. Divided by 0, the last good result stays. |
| `Lerp`, `Round`, `Distance` | Between two numbers; whole numbers or steps; how far two points are apart. |
| `FormatText` | A sentence with values in it. |
| `IOBox` | Shows a value of any kind, or holds one that you write. |
| **Animation** | |
| `LFO` | A slow wave from 0 to 1, for ever. *Phase* goes round evenly, for things that travel at a speed that changes. |
| `Damper` | Follows a value softly instead of jumping. |
| `Animator` | Goes from 0 to 1 when *Play* arrives. It can come back, or repeat. |
| `Transition` | Makes a sudden change soft: the old text, the new one, and how far between them. |
| `Timeline` | Plays one film or two, and says when it is finished. With *Loop* it begins again for ever. |
| `HourToValue` | The light of the day: 0 at midnight, 1 at noon. |
| **Logic and control** | |
| `Automata` | States and arrows: all the logic of a piece. See [states.md](states.md). |
| `Threshold` | Fires when a value goes above or below a limit. *Margin*, against flicker |
| `Switch` | Lets one of several inputs through, of any kind. |
| `Route` | Sends a picture to the left or to the right. Its name was *Switch* until 2026-12-26. |
| `=` `AND` `OR` `NOT` | Compare two things; put yes and no together. |
| `Changed` | Fires when a value is another one than before. |
| `S+H` | Keeps a value until the next *Sample*. |
| `MonoFlop` | On for some seconds after an event, then off. |
| `Counter` | Counts events. |
| `Channel` | Reads a channel, and may write a value into it. See [channels.md](channels.md#9-the-node-channel-as-built). |
| `FrameDelay` | The value of the image before. The way to make a loop. |
| **Chance** | |
| `Random`, `RandomItem` | A new number, or one item of a list, at each event. |
| `Randomizer` | A list in another order. |
| `Wanderer` | A value that wanders softly. |
| **Colour, films, pictures** | |
| `ValueToColour` | Picks a colour from a small palette, from a value 0 to 1. |
| `Fill` | One plain colour, as a picture for a screen. |
| `VideoFile`, `ImageFile` | A film, a picture of the project. They stand outside blocks. |
| **2D and 3D** | |
| `Transform (SRT)` [2D] | Sizes, turns and moves a thing on the table. *Scale X, Scale Y* |
| `Transform (SRT)` [3D] | The same in space. *Rotate X, Rotate Z, the three scales, Translate X, Translate Z* |
| `SceneFile` | A 3D scene of the project: a folder. It stands outside blocks. |
| `Layer` | Plays that scene on the table. Its other inputs are those of the scene. |
| **Room** | |
| `Table` | The touch table: a background, the 3D scene, the pages of the pucks. |
| `Screen` | A screen or a projector. |
| `LEDStrip` | A strip of lights: one colour, a list along it, or the colours of a film read along a line. |

- **To place a thing under a puck:** wire *At* and *Angle* of `Puck` into `Transform (SRT)` [2D], then into `Layer`. To add a second movement, wire one transform into the *Transform In* of the next: the first one carries the second.
- **Why `Transition` and not *Changed*:** in vvvv, *Changed* only tells that a value has changed. This node does the soft way from the old value to the new one. For a number that moves all the time, use `Damper`.
- **Smaller than the plan below:** these nodes take one value, not a list, except `LEDStrip` and the pages of `Table`. No sound and no text on a screen yet.

## 1. The result

| | Nodes | |
|---|---|---|
| **Version 1** | **28** | what we build first (§8), chosen from the core library |
| **Core library** | **73** | a reference. 17 for the first day, 51 for the first week, 5 advanced |
| **Library "Map and water"** | 4 | for pieces about a place |
| **Library "Populations"** | 4 | for many living or moving things, described in a table |
| **Shader Nodes** | 87, existing | inside the node *Shader*, by a double-click |

**How the list was made.** Two studies that did not see each other: eight invented student projects, very different from one another (§7), and one large piece planned in detail. A node stays if two projects use it, or if one is impossible without it and a student could hardly write it. A setting was preferred to a second node.

**What is not a node**, because the app has a better place for it: buttons, dials, menus and cards (**panels**); when, if, do, scores and counts (**rules** and **variables**); chapters, films on the other screen, time limits (**blocks**); music under the whole piece (**live layer**).

## 2. The core library

*Thing* is what can be drawn (the type `object`). *List* means many values at once. **Every node of *Values* and *States and events*, except *States* itself, accepts one value or a list; a list in gives a list out.** *Puck* set to "all of them" gives lists. **Level:** 1 first day, 2 first week, 3 advanced. **Projects:** the numbers of §7; T is a large two-puck table piece.
S, M, L is the work to make it well, help patch included.

### In: what comes in (9)

| Node | What it does | In | Out | Level | Projects | Made as | Size |
|---|---|---|---|---|---|---|---|
| **Puck** `Puck [Table]` | Tells where a puck is and how it is turned. Setting: this one, the other one, a number, or all of them. | none | point, angle, turns, speed, which side its visitor faces, "is here" switch, state (placed, active, lost, lifted, false), events placed and lifted | 1 | T, 1, 2, 3, 4, 5, 6, 7, 8 | code | S |
| **Fingers** `Touches [Table]` | Gives the fingers that touch the scene, not the panels. | none | list of points, how many, event tap, points held (with an offset, so the hand does not hide them), recent touches with their age | 1 | T, 1, 4, 6, 7 | code | S |
| **The table** `TableInfo [Table]` | Gives the size of the table, so a patch fits any table. | none | centre, width, height, corners | 2 | 1, 2, 6, 7 | code | S |
| **Channel** `Channel [Channels]` (was *Variable*) | Reads or changes a shared value, such as a year or a language, from anywhere. See [channels.md](channels.md). | path (setting), value to write | value or list, event "changed" | 2 | T, 1, 2, 4, 5, 7, 8 | code | S |
| **Story** `BlockInfo [Logic]` | Tells which block is playing and where the film is. | none | block name and kind, fade length, film name, the puck that asked for it, film time, film length, events "block entered" and "new visit", "during this block" 0-1 | 2 | T, 5, 8 | code | S |
| **Sound level** `SoundLevel [Audio]` | Tells how loud the piece's sound is now, whole or by bass, middle, treble. | smoothing | level, bass, middle, treble, event beat | 2 | 3, 6 | code | M |
| **Data table** `CSVReader [Content]` | Reads a spreadsheet file (CSV) from the project and gives its columns. | file (setting) | one list per column, how many rows | 2 | T, 2, 7 | code | M |
| **Folder of pictures** `ImageFolder [Content]` | Loads all the pictures of a folder, reduced to a safe size. | folder (setting), size | list of pictures, list of names, list of proportions | 2 | 7 | code | M |
| **Words** `SplitText [Text]` | Cuts a text into words, letters or lines. | text | list of texts, how many | 2 | 1 | code | S |

### Values (17)

| Node | What it does | In | Out | Level | Projects | Made as | Size |
|---|---|---|---|---|---|---|---|
| **Value** `IOBox` | Holds a number, colour, point, switch or text that you set by hand and can wire to several places. | none | value | 2 | 2, 6 | code | S |
| **Smooth** `Damper [Animation]` | Makes a value follow slowly instead of jumping. Setting: soft or springy. Angles take the short way round. | value or list, time | value or list | 1 | T, 1, 2, 4, 6, 7, 8 | code | S |
| **Scale** `Map (Range) [Math]` | Turns one range into another, for example 0-360 into 0-1. Settings: stop at the ends, loop, or bend with a curve. | value, from, to (low and high can be wired) | value or list | 1 | 1, 2, 3, 4, 8 | code | S |
| **Slow wave** `LFO [Animation]` | Goes up and down by itself for ever, like breathing. Settings: seconds to slow down and start again; go round instead (an angle). | seconds per wave, delay (one value or a list), run switch | value 0-1 | 1 | T, 3, 6 | code | S |
| **Wander** `Noise [Animation]` | Drifts in an irregular, natural way (noise). Can give each point its own drift. | speed, size, list of points (optional) | value, point or list | 2 | 1, 6 | code | S |
| **Math** `+ - * / [Math]` | Adds, subtracts, multiplies, divides, rounds, takes the smaller or the larger. One choice, or a short formula of your own. | a, b | result | 2 | T, 3, 5, 6 | code | S |
| **Mix** `Lerp [Math]` | Goes from A to B: numbers, colours, points, or whole lists, so one arrangement becomes another. | a, b, amount 0-1 | same kind as a | 2 | 1, 6, 7 | code | S |
| **Distance** `Distance [Math]` | Measures between two points. | point a, point b | distance in mm, angle, point in the middle | 2 | 3, 5, 6 | code | S |
| **Point** `Vector (Join) [Math]` | Makes a point from two or three numbers, or takes one apart. | x, y, z or a point | point, x, y, z | 2 | 2, 5, 6 | code | S |
| **Colour from value** `ValueToColour [Colour]` | Picks a colour in a palette from a number 0-1. The palette can loop. | value or list, palette | colour or list | 1 | 1, 2, 3, 5, 6 | code | S |
| **Switch** `Switch [Logic]` | Lets one of several inputs through, chosen by a number or a name. Also sits on the lines to the screens, where it can send one picture to one of several screens: [parts.md §2](parts.md). | which, inputs | the chosen one | 2 | T, 4, 7, 8 | code | S |
| **Both, either, not** `AND OR NOT [Logic]` | Combines on/off switches. | switch a, switch b | switch | 2 | 5, 8 | code | S |
| **Write a sentence** `FormatText [Text]` | Puts values inside a text: "{year}: {count} trees". | text with gaps, values or lists | text or list | 2 | 2, 7 | code | S |
| **Animate** `Animator [Animation]` | Plays a movement of a chosen length when something happens: go, go and come back, or repeat. | event play, switch on, seconds | value 0-1, event "finished" | 2 | T, 3, 4, 5, 7, 8 | code | S |
| **Timeline** `Timeline [Animation]` | Puts data and content in time on one ruler: curves, colours, marks, and clips of films, pictures, texts, sounds, objects. An event or a state starts it; a puck never moves it. See [timeline.md §10](timeline.md). | events play, stop, back to the start; speed | one per track, position 0-1, seconds, event "finished" | 2 | owner | code + editor | L |
| **Look up in a table** `TableLookup [Collections]` | Reads the value of a table at one key, such as a year, and blends between two rows. | table, key | one value per column, the rows that match | 2 | T | code | M |
| **Appear with a puck** `PuckFade [Table]` | Opens when a puck is placed, closes when it leaves, dims when it is lost, shrinks when another puck comes close, and vanishes at once if it was a false puck. | puck, all pucks, seconds | open 0-1, size, light 0-1, second movement 0-1, "still visible" switch | 2 | T, 2, 7 | code | L |

### States and events (7)

| Node | What it does | In | Out | Level | Projects | Made as | Size |
|---|---|---|---|---|---|---|---|
| **States** `Automata [Logic]` | A small machine: a few named states, one active, with arrows between them. One per puck, or one for the table. Its state is held by the app. See [states.md](states.md#7-the-node-states). | the events named on its arrows, conditions, restart | name of the state, 0-1 for each state (with a fade), seconds in it, events entered and left | 2 | owner | code + small editor | L |
| **Threshold** `Threshold [Logic]` | Tells when a value goes above or below a limit, without flickering at the limit. | value, limit, margin | switch "above", events "goes above" and "goes below" | 2 | 5, 6, 8 | code | S |
| **Notches** `Quantizer [Math]` | Cuts a turning or sliding value into steps. | value, how many | number of the step, event "changed" | 2 | 3, 7, 8 | code | S |
| **Held** `HoldTimer [Logic]` | Fires when a switch has stayed on for N seconds. | switch, seconds | event, progress 0-1 | 2 | 5, 6, 7 | code | S |
| **Metronome** `Metronome [Animation]` | Ticks regularly, at a speed in beats per minute. | speed, on/off | event tick, number of the tick, position in the beat | 2 | 3, 5 | code | S |
| **Zone** `HitZone [Table]` | Tells when a point enters or leaves a shape. Points and shapes may be lists, and may move. | points, shapes (circle, box), size | switch, events "enters" and "leaves" (carry the item number) | 2 | 1, 3, 5 | code | M |
| **Touch a thing** `TouchPicker [Table]` | Tells when a finger taps a thing, or stays on it for N seconds, and which one. | thing, or points with a radius; fingers and their radius; seconds | events "tapped" and "stayed" (carry name, number, point), progress 0-1, last one touched, switch "under a finger" | 2 | T, 4, 7, 8 | code | M |

### Lists: many at once (12)

| Node | What it does | In | Out | Level | Projects | Made as | Size |
|---|---|---|---|---|---|---|---|
| **Pattern of points** `PointPattern [Collections]` | Places points in a grid, a line, a circle or a spiral. By default, over the whole table. | how many, size, centre, turn | list of points, list 0-1 along the pattern | 1 | 1, 3, 7 | code | S |
| **Scatter** `PointScatter [Collections]` | Places points by chance but well spread, always the same for the same seed. By default, over the whole table. | how many, area, space between, seed (setting) | list of points, list of chance numbers | 2 | 1, 7 | code | S |
| **Chance** `Random [Collections]` | Gives a number by chance, or a list, and a new one at each event. | event, from, to, how many, seed (setting) | value or list | 2 | 3, 5 | code | S |
| **Points from a shape** `ShapeToPoints [Collections]` | Places points on a picture (its dark parts), a text or a 3D model. | picture, text or model, how many | list of points, list of colours | 3 | 6, 7 | code | M |
| **How near** `Proximity [Collections]` | Gives each point a number: 1 beside a puck or finger, 0 far away. | points, pucks or fingers (takes several wires), radius | list 0-1 | 1 | 1, 6, 7 | code | S |
| **Push or pull** `Attractor [Collections]` | Moves points away from the pucks and fingers, or towards them. | points, pucks or fingers, radius, force | list of points | 2 | 1, 6, 7 | code | S |
| **Nearest** `Nearest [Collections]` | Finds which point of a list is closest to a puck or finger. | points, one point, furthest distance | item number, distance, event "another one" | 2 | 2, 7 | code | S |
| **Pick** `GetItem [Collections]` | Takes one item of a list by its number, or puts a list in another order. | list, number or list of numbers | item or list; "chosen" 0-1 for each item of the list | 2 | 2, 7 | code | S |
| **Sort and keep** `SortFilter [Collections]` | Puts rows in order and says which ones to keep, such as "this year only". | column to sort, column to filter, from, to | new place of each row, kept 0-1, how many kept | 2 | 2, 7 | code | M |
| **Drag** `PointDragger [Table]` | Lets fingers move the points one by one. Kept after a restart. | points, fingers, grab size | list of points, which are held, event "dropped" | 2 | 1, 7 | code | M |
| **Things that come and go** `ItemPool [Collections]` | Manages items that are born, live and disappear, up to a limit. Kept after a restart. | event "born", its place if the event carries none, event "remove" (carries a number), life in seconds, limit | list of points, list of ages 0-1, list of numbers, event "died" | 3 | 5 | code | M |
| **One frame later** `FrameDelay [Logic]` | Gives the value of the previous frame. The only way to make a loop. Kept after a restart. | anything but an event | the same, one frame old | 3 | 5 | code | S |

### Things: what is seen (22)

| Node | What it does | In | Out | Level | Projects | Made as | Size |
|---|---|---|---|---|---|---|---|
| **Shape** `Shape [Scene]` | A simple form: disc, ring, square, ball, box, tube. | size, thickness, soft edge | thing | 1 | T, 2, 3, 5 | code | S |
| **Picture** `Image [Scene]` | Shows a picture from the project, in its right proportions. | file (setting) or picture, size | thing, picture | 1 | 2, 5 | code | S |
| **Film in the scene** `VideoPlayer [Scene]` | Plays an MP4 inside the scene. Can also be moved by hand, backwards and forwards. | file (setting), play switch, position | thing, picture, event "ended" | 2 | 4, 8 | code | M |
| **Text** `Text [Scene]` | Writes words in the scene, facing the visitor. Takes one text or a list. | text or list, or a name of the content table (read in the puck's language); point or list, distance from it, size, font, direction | thing | 1 | T, 1, 2, 4, 5, 7 | code | M |
| **Model** `Model [Scene]` | Loads a 3D object (GLB), sized in mm, with its own animation if it has one. | file (setting), size, position in the animation | thing, names of its parts | 1 | T, 4, 8 | code | M |
| **Copies on points** `Instancer [Scene]` | Draws a thing at each point, with its own size, angle, colour or picture. Not wired, it keeps the thing's own size. Setting: the axis they turn around. | thing or several named things, points or a list of copies, sizes in mm, angles, colours, pictures, material | thing | 1 | T, 2, 3, 5, 7 | code | L |
| **Particles** `ParticleSystem [Scene]` | A cloud of thousands of small dots that flow, computed by the graphics card. | where they start, pull points, wind, life, how many | thing | 2 | 3, 6 | code + shader | L |
| **Lines** `Lines [Scene]` | Draws lines between points: one after another, each to its closest, or from A to B. | points a, points b, thickness, colours, part drawn 0-1, moving pulses | thing | 2 | T, 2, 3, 5, 8 | code | M |
| **Place** `Transform [Scene]` | Puts one or several things together, then moves, turns and sizes them. | things, point, angle, size, visible switch | thing | 1 | 4, 8 | code | S |
| **Material** `Material [Scene]` | Changes what a thing is made of: matt, metal, glass, glowing, wire, or a picture. | thing, look, colour, picture or shader, or a ready material | thing | 2 | 4, 6, 8 | code | M |
| **Shader** `Shader [Graphics]` | A picture computed for each pixel. (Materials: later.) Double-click to enter ArtLux's Shader Nodes. | its own knobs, a picture (to add) | picture | 2 | 6 | existing editor + new host | L |
| **Parts of a model** `ModelParts [Scene]` | Finds parts of a model by name, to hide, colour or move them. | model, names, visible, colour | chosen parts, the rest | 2 | 4, 8 | code | M |
| **Pull apart** `Exploder [Scene]` | Moves the parts of a model away from its centre, together or one after another. | model, amount 0-1, direction | model | 2 | 4, 8 | code | M |
| **Cut** `Clipper [Scene]` | Cuts a thing with a moving plane and fills the cut with a colour. | thing, point, angle, colour | thing | 3 | 8 | code + shader | L |
| **Label on a thing** `Label [Scene]` | A text tied by a line to a point of a thing. Labels avoid covering each other. | thing or part, text, side | thing | 2 | 4, 8 | code | M |
| **Window around a puck** `PuckLens [Scene]` | Shows another scene inside a circle that follows the puck, like a lens. | inside, outside, point, radius, open 0-1, light 0-1. Settings: soft edge, rim, how far the surroundings sink | thing | 2 | T, 2, 7, 8 | group (*View*, *Draw to a picture*, *Shape* with a soft edge): open it to change what is inside | L |
| **Paint on a picture** `Painter [Graphics]` | Draws things onto a picture that keeps them and fades slowly: trails, ink, traces. Empty again after a restart. | things, fade time, drift, event "wipe" | picture | 2 | 1, 3, 6 | code + shader | M |
| **View** `Camera [Scene]` | Chooses how you look: flat from above in mm, from above with depth, or around an object. | kind, height, angle, look at | view | 2 | T, 4, 8 | code | M |
| **Scene light** `SceneLight [Scene]` | Lights the scene with a ready-made mood: studio, sun, soft, night. Shadows are a setting. | mood, direction, strength, colour | light | 2 | T, 4, 8 | code | M |
| **Finish** `PostFX [Graphics]` | Last touch on the whole picture: glow, grain, dark edges, colour. | amounts | look | 2 | 3, 6, 8 | code + shader | M |
| **Burst** `Burst [Scene]` | A puff, a ring or a spray that follows a 0-1 value, so it can also go backwards. | progress 0-1, point, radius, colour, seed (setting) | thing | 2 | T, 5 | code + shader | M |
| **Draw to a picture** `RenderTarget [Graphics]` | Draws a part of the scene into a picture, to keep it still, change it or show it elsewhere. | view, things, light, "keep still" switch | picture, with its depth | 3 | T | code | L |

### Out: what goes out (6)

| Node | What it does | In | Out | Level | Projects | Made as | Size |
|---|---|---|---|---|---|---|---|
| **Scene out** `SceneOut [Room]` | Shows the result on the table. With nothing else wired it adds a view and a light by itself, and centres a thing that nobody placed. | things, background, background light 0-1, view, light, finish | the picture | 1 | T, 1, 2, 3, 4, 5, 6, 7, 8 | code | M |
| **Room light** `RoomLight [Room]` | Lights a lamp, a group, **an LED strip** or a moving head of the venue: one colour, a list along it, or a spot that moves. Search words: strip, LED, lamp. See [room.md §4.4](room.md). | which output, how it fills (settings); brightness, colour or list, place and width of the spot, turn and tilt of a head | the room | 1 | 1, 2, 3, 4, 5, 6, 7, 8 | code | M |
| **Sound** `SoundPlayer [Audio]` | Plays a sound file of the project, once or in a loop. | file (setting), event play, switch on, volume, pitch, left-right | the room, event "ended" | 1 | 1, 3, 4, 5, 8 | code | M |
| **Note** `NotePlayer [Audio]` | Makes a musical note without a file. A setting keeps it inside a scale, so nothing sounds wrong. | event, height 0-1, scale, kind of sound, length | the room | 2 | 3, 6 | code | M |
| **Send an event** `EventSender [Logic]` | Tells the rules that something happened. A rule then changes a variable or asks for an exit. | event, name, number or text | the rules | 2 | T, 1, 4, 5, 7, 8 | code | S |
| **Send a value** `ValueSender [Channels]` | Publishes a live value under a name, for a panel or a scene on another screen. | value, name | the rest of the piece | 2 | 2, 3, 6 | code | M |

**Rule used to keep a node:** at least two projects use it, or one project is impossible without it and a student could hardly write it. 8 nodes are kept by the second half of the rule: *Look up in a table*, *Draw to a picture*, *Folder of pictures*, *Words*, *Things that come and go*, *One frame later*, *Shader*, *Cut*.

- *Folder of pictures*: two hundred photographs at full size would fill the graphics card. Reducing and packing them is not student work.
- *Words*: a poem needs every word as an item, with its width, or the verse cannot be set in a line.
- *Things that come and go*: birth, life and removal in a list is the hardest part of any small game.
- *One frame later*: the game needs a loop (the caught seed must leave the list that is being tested), and loops are refused without it.
- *Shader*: already decided in the plan; it is the door to a whole second set of nodes.
- *Look up in a table*: blending between two rows is easy to get wrong, and a whole piece can depend on it.
- *Draw to a picture*: keeping a heavy part still is what makes a rich scene possible in 4K.
- *Cut*: filling the cut face is hard, and only sure on closed models. **Needs a trial.** The fallback is a cut without filling.

**Shader nodes are not repeated here.** ArtLux has 87 of them ([SHADER-NODES.md](../../docs/SHADER-NODES.md)): patterns, noise, shapes, colour, last frame, sound. You reach them by a double-click on the node **Shader**. Its Float and Palette parameters become its inputs on the canvas. They work **for each pixel**; the nodes above work **once per frame**. So both sides have a Mix or a Switch, and the browser must show only the side you are in.

## 3. The first day

### The 17 nodes

Puck · Fingers · Smooth · Scale · Slow wave · Colour from value · Pattern of points · How near · Shape · Picture · Text · Model · Copies on points · Place · Scene out · Room light · Sound

Four help a person who starts from their own material: Picture, Text, Model, Place. The thirteen others make the patch below.

### The patch of the first hour: a field that feels your hands

A grid of small squares covers the table and breathes. Around a hand or a puck, the squares grow and warm up, and fall back softly behind it. Turning puck 1 changes the colour of the room. A sound rises when the puck is there.

```
 Pattern of points (grid 40 × 22) ══ points ════════════════════════════▶ Copies on points ━▶ Scene out
        ║             ╚═ 0–1 ▶ Slow wave (delay) ═▶ Scale 6–12 mm           ▲   ▲      ▲
        ║ points                                         ║ low              ║   ║      ┃
        ▼                                                ▼                  ║   ║      ┃
 Puck (all) ══▶ How near ══▶ Smooth (springy) ═╦═▶ Scale low–30 mm, ═ sizes ╝   ║      ┃
 Fingers ═════▶    250 mm         0.6 s        ║     stops at the ends          ║      ┃
                                               ╚═▶ Colour from value ═ colours ═╝      ┃
                                                                  Shape (square) ━━━━━━┛

 Puck (1) ── angle ───▶ Smooth ──▶ Scale 0–1 ──▶ Colour from value (looping palette) ──▶ Room light
          ── is here ─▶ on/off of Sound (loop)
          ── is here ─▶ Smooth ── volume ──▶ Sound
```

| Minutes | The student does | They see |
|---|---|---|
| 0–5 | opens the kit *Field*. It runs, with the mouse. | something beautiful before any work |
| 5–15 | opens an **empty** patch: Shape → Scene out, then Copies and Pattern | one square, then 880 |
| 15–30 | Puck, Fingers, How near, Scale → sizes | the field answers the hand |
| 30–40 | double-clicks the wire, adds Smooth, turns "springy" on | it becomes alive. **This is the lesson of the day.** |
| 40–50 | colours, slow wave | it breathes when nobody is there |
| 50–60 | puck 1 → Room light and Sound | the room answers |

**Then change one thing:** the square for a Picture of yours, a Text, or a Model. Grid for spiral. This is where thirty identical patches become thirty pieces.

**Why this patch:** one idea (distance becomes size) gives a rich result; it needs no picture, no 3D and no event; and it still looks good when half finished.

## 4. The two themed libraries

They are ordinary libraries, made with the same rules as one you would make. They also **prove the library system**: if they cannot be separate from the app, the system is wrong.

### Map and water

| Node | What it does | In | Out | Level | Size |
|---|---|---|---|---|---|
| **Places on a map** `GeoToPoints [Map]` | Puts places at their real position, from latitude and longitude. | names, latitudes, longitudes, corner, metres per mm | list of points | 2 | S |
| **Ground from heights** `Terrain [Map]` | A landscape in relief from a height file, with its textures. Can change into a second one. | heights, how many times higher, textures, change 0-1, night lights 0-1 | thing | 3 | L |
| **Water** `Water [Map]` | Puts a picture under water: waves, ripples, colour by depth, dancing light, foam. Three quality levels. | picture with its depth, eye depth, ripples, calm points, foam, lamps | picture | 3 | L |
| **Flat shadow** `FlatShadow [Scene]` | A sharp shadow on a flat surface, light enough for hundreds of copies. | things, light, level | thing | 3 | M |

### Populations

| Node | What it does | In | Out | Level | Size |
|---|---|---|---|---|---|
| **Population** `Population [Populations]` | Fills a surface with kinds that come and go with time, from a table. The same moment always gives the same picture. | tables, time, place, presence | list of copies, share covered, number of kinds | 2 | L |
| **Moving group** `Flock [Populations]`, built 2026-12-26 as `Flock [3D]` (draw.md) | An exact number of members that cross or stay: birds, boats, people. | table, how many, seed (setting) | list of copies, count | 2 | M |
| **Painted or bare** `PaintMask [Populations]` | Goes from textured to an unpainted model: known or supposed, built or planned. | texture, edge line, amount per copy | material | 2 | M |
| **Links between items** `ItemLinks [Populations]` | Threads with slow pulses between kinds: who supplies whom, who trades with whom. | copies, table of links, amount | thing | 2 | M |

Their ids start with `artlux.map/` and `artlux.population/`; the core's with `artlux.core/`.

**A new kind is a row in a table, not a node.** A teacher or a scientist can correct a table; nobody corrects a patch of fifty nodes.

## 5. Left out on purpose

| Left out | Why | How a student does it anyway |
|---|---|---|
| Buttons, dials, menus, quiz | they belong to the pucks | **panel**, starting from a template |
| Counter, score, memory, "already seen" | the state has one owner | a **variable** changed by a **rule**; the patch reads it |
| Sequence of scenes, films | the story has its place | **blocks** and exits. For the steps of one puck or one thing: *States* |
| ~~Play a film on the other screen~~ | **changed on 2026-12-24**: a block is a patch, so its film is a node | *Film* (to add, version 1), or a clip in a *Timeline* ([parts.md](parts.md)) |
| Delay an event | a second way to do the same | the "finished" event of *Animate* |
| Greater, smaller, equal | same job | *Threshold*, or *Switch* by name |
| Minimum, maximum, round, sine… | too many small boxes | the choice in *Math*; *Slow wave* |
| Loop, clamp, curve | same job | settings of *Scale* |
| Spring | same job | a setting of *Smooth* |
| Trail | same job | *Paint on a picture* with one disc |
| Follow the puck, turn with the puck | already simple | *Puck* → *Place*, given as a help patch |
| Towns on a map from latitude and longitude | one *Scale* each way is enough for a small, flat map | help patch; or the library *Map and water* |
| Charts | copies with a height are bars; *Lines* is a curve | help patches *Bars*, *Curve*, *Rings* |
| Landscape in relief, water | asked for by none of the eight; heavy | the library *Map and water* (§4) |
| Real physics (weights, collisions, cloth) | heavy, never twice the same, hard to repair | *Push or pull* with *springy* gives most of the effect; otherwise an **own node** with a library in `lib/` |
| Fluid simulation | costly at 4K | *Paint on a picture* with drift, or a **shader** with *Last frame* |
| Camera, body tracking, microphone | a scene has no access to the camera; one more thing to break in a class | a camera as a **live layer** on the other screen; no tracking |
| Internet data, artificial intelligence, live | the piece must run offline | download first, and use *Data table* or *Picture* |
| OSC, Arduino, sensors | outside the scene | **a rule** for an event; for a value, the app writes it in a variable and the patch reads it (*to add to the app*) |
| Hidden trick: "run this code" box in the middle of a patch | becomes a secret second program | *New node* → code. Same freedom, but with a name, inputs and a help patch |

## 6. What a student needs besides nodes

### To learn

- **A help patch per node (F1)**, that runs, with one idea, and that you may copy from. Without them the catalogue is a dictionary without sentences. They cost about as much as the simple nodes themselves, so count them in the work.
- **Recipes by intention**, not by node name: *follow the hand*, *breathe at rest*, *sort a heap*, *react to a tap*, *open a lens*, *send it to the lamps*.
- **Search by ordinary words**, in the student's language: "follow", "slow", "random", "zoom" must find a node. Shader Nodes already do this in English.
- **Three levels in the browser.** The first day shows 17 nodes; one click shows the others. Search always finds everything.
- **One printed page**: the 17 nodes, the four wires, "values flow, events happen once".

### Starter kits

Complete small pieces, with table, panel, two or three blocks, one film, one lamp and one sound. They all run at once.

| Kit | Starts projects like |
|---|---|
| *Field* | the poem, the living surface |
| *One object* | the explorer, the machine |
| *Collection* (rows and pictures) | the map, the archive |
| *Notes* | the instrument |
| *Two players* | the game |

### Sample content

Thirty pictures already reduced, three GLB models **with named parts**, ten short sounds and two loops, three MP4 films, two CSV files, three fonts with accents, six palettes. All free of rights, with their source written beside them, because student work gets published.

### Messages

Always three parts: **what, where, what to do**. In the student's language, never the raw text of the program first.

| Instead of | Say |
|---|---|
| `Cannot read properties of undefined` | "*Copies on points* has no points yet. Wire a list to **points**, for example a *Pattern*." |
| a black table | "Nothing reaches *Scene out*." or "The object is 3 m wide: it is around the camera. **Fit to the table**" |
| a wire refused in silence | "A value cannot go into an event. Put a *Threshold* between them?" |
| a grey model | "Material *Steel* has no picture: `steel.png` is missing." |
| nothing on a tap | the Events log: "tap received → event *part* → **no rule waits for it**. Create one?" |

### Limits that protect them

The table has about **8 ms per image** for the scene. The numbers below are **starting points to measure on the real machine**.

| Danger | Protection |
|---|---|
| 100 000 copies typed by mistake | a soft limit per node (first idea: 5,000 copies, 50,000 particles). Passing it is possible, with a click. |
| a photograph of 50 million pixels, times 200 | reduced on import; the original is not touched |
| a model of 2 million triangles | a warning on import, with its real cost, and a proposal to simplify it |
| four glows and two lenses one over the other | one *Finish* per scene, two windows at most; each node shows its time |
| film in the scene | two at a time at most *(to measure)* |
| a very slow shader or an endless loop | the scene is reloaded, the node named, then switched off |
| flashing light | *Room light* and *Finish* limit fast flashes by default. A risk for visitors with epilepsy, and students always try it. |
| loud sound | a volume ceiling set in the venue, that a patch cannot pass |
| lost work | a version every few minutes, and "go back to the last one that ran" |
| works at home, not on the table | the project carries everything; *Check* before copying; a "slow computer" quality level |

### Traps foreseen

1. **The mouse lies.** At a desk there is one pointer, no hand hiding the picture, no arm on the glass, no neighbour. Go on the real table **on the first day**, then every day.
2. **One table for a class.** The simulator must be good enough for most of the work, and *Record and replay* lets a student leave with a real visit in a file.
3. **Text read from one side only.** Someone always stands opposite. *Text* faces the visitor by default.
4. **"Why does my score not go up?"** Everybody will look for a counter node. Searching "count" or "score" must answer "this is a variable" and create it.
5. **Event or value?** The hardest idea of the system. Teach it with *Puck*: "is here" is a value, "placed" is an event.
6. **Millimetres, degrees, 0–1.** Show the unit on every input and every wire.
7. **Everything reacts, nothing is said.** The tool makes reactions easy. The teacher must ask what the visitor does, understands and remembers.
8. **No rest state.** Ask for "what happens when nobody is there" before anything else. Every kit has one.
9. **The room on the last day.** Lamps have other names there. *Room light* uses names such as "all" or "group 1", and the venue decides which lamps they are.
10. **Starting with their own node.** Making a node with Claude in the first hour gives something they cannot repair. Group first, duplicate and edit second, code third.

### A plausible rhythm

| Time | Result |
|---|---|
| One day | a kit, transformed: own pictures, own colours, one gesture |
| One week | own patch of 20 to 40 nodes, one panel, three blocks, one film |
| Two weeks | the same, plus one own node or shader, tested by people who do not know it |

## 7. The eight projects behind the list

1. **A poem moved by hands.** The words of a poem float in disorder. Fingers move them; a puck pulls its neighbours into a line. Turning the puck passes from disorder to the finished verse, which is then read on the other screen.
   *Nodes (22):* Puck · Fingers · The table · Variable · Words · Scatter · Pattern of points · Mix · Drag · Push or pull · How near · Smooth · Scale · Colour from value · Text · Wander · Zone · Paint on a picture · Sound · Room light · Send an event · Scene out.
2. **A map of numbers.** A map with one dot per town. A dial (a panel, linked to a variable) changes the year; the dots grow and move. The puck is a lens that shows a second set of numbers. The other screen follows the chosen town.
   *Nodes (23):* Puck · Appear with a puck · The table · Variable · Value · Data table · Sort and keep · Scale · Point · Smooth · Picture · Shape · Copies on points · Colour from value · Nearest · Pick · Write a sentence · Text · Lines · Window around a puck · Send a value · Room light · Scene out.
3. **An instrument for four hands.** Dots turn on a ring around each puck and play a note when they pass a line. Turning a puck changes the height of its notes; bringing the pucks together mixes the two sounds. The lamps beat with the music.
   *Nodes (24):* Puck · Distance · Math · Scale · Notches · Metronome · Chance · Pattern of points · Zone · Note · Sound · Sound level · Animate · Slow wave · Copies on points · Shape · Colour from value · Lines · Particles · Paint on a picture · Finish · Room light · Send a value · Scene out.
4. **An object explorer.** A 3D object stands in the middle and turns with the puck. A finger taps a part: it lights up, says its name and plays its sound; a rule starts its film on the other screen.
   *Nodes (22):* Puck · Fingers · Variable · Model · Parts of a model · Pull apart · Place · Material · View · Scene light · Touch a thing · Label on a thing · Switch · Animate · Smooth · Scale · Film in the scene · Text · Sound · Room light · Send an event · Scene out.
5. **A small game for two.** Seeds fall across the table and two players catch them with their pucks before they touch the ground. A line stretches between the pucks: together they can catch the big ones. The score is a variable; the time limit is an exit.
   *Nodes (26):* Puck · Burst · Variable · Story · Metronome · Chance · Things that come and go · One frame later · Zone · Distance · Point · Math · Threshold · Held · Both, either, not · Copies on points · Picture · Shape · Lines · Colour from value · Animate · Text · Sound · Room light · Send an event · Scene out.
6. **An abstract living surface.** No text, no goal: matter that flows, breathes with the sound and gathers between the two pucks. After a long stillness it slowly draws a hidden shape. The lamps take its colours.
   *Nodes (27):* Puck · Fingers · The table · Value · Distance · Threshold · Held · Math · Mix · Smooth · Slow wave · Wander · Point · Sound level · Points from a shape · Particles · Paint on a picture · Shader · Material · Colour from value · Push or pull · How near · Finish · Note · Room light · Send a value · Scene out.
7. **An archive of photographs.** Two hundred photographs lie in a heap. A puck sorts them: turned by steps, it goes from heap to years to colours. The nearest photograph grows and its caption opens; held long enough, it goes to the other screen.
   *Nodes (30):* Puck · Appear with a puck · Fingers · The table · Variable · Data table · Folder of pictures · Scatter · Pattern of points · Points from a shape · Sort and keep · Pick · Mix · Notches · Switch · Smooth · How near · Push or pull · Nearest · Copies on points · Drag · Touch a thing · Held · Animate · Window around a puck · Write a sentence · Text · Send an event · Room light · Scene out.
8. **A machine cut open.** A machine, closed. One puck moves the cut through it, the other pulls it apart. Labels show the parts, and a short film inside the scene shows the hidden movement.
   *Nodes (28):* Puck · Variable · Story · Model · Parts of a model · Pull apart · Cut · Window around a puck · Place · Material · View · Scene light · Label on a thing · Lines · Touch a thing · Film in the scene · Smooth · Scale · Animate · Threshold · Notches · Both, either, not · Switch · Finish · Sound · Room light · Send an event · Scene out.

Puck, Room light and Scene out are in all eight. The lists show *kinds* of nodes: a real patch uses some of them, such as Smooth, several times.

## 8. Order of building

**This list is a reference, not a list of work.** It was challenged on 2026-12-24: the eight projects were invented by us, so "two projects use it" is weak proof, and 30 of the 71 nodes studied serve only one or two of them.

### Version 1: 28 nodes (25 agreed by the owner, 2026-12-24, then *Threshold*, then *Timeline*, asked for by the owner, then *Film*, because [a block is a patch](parts.md))

| | Nodes |
|---|---|
| **In** (4) | Puck · Fingers · The table · Variable |
| **Values** (8) | Smooth · Scale · Math · Switch · Animate · **Timeline** · Slow wave · Colour from value |
| **States and events** (3) | **States** · Touch a thing · Threshold |
| **Lists** (2) | Pattern of points · How near |
| **Things** (6) | Shape · Text · Model · Copies on points · Lines · Window around a puck |
| **Out** (5) | Scene out · Room light · **Film** · Sound · Send an event |

- **How they were chosen:** the 20 used by four projects or more; *Pattern of points*, *How near* and *Slow wave* for the patch of the first hour; *Model*, because a piece starts from its own objects; *States*, asked for by the owner; *Threshold*, added afterwards, because nothing else in version 1 turns a value into an event for a sound or a rule.
- *Picture* and *Place*, in the first-day list, are the next two to add. Until then one copy of *Copies on points* does both: it moves, turns and carries a picture.
- *Window around a puck* needs *View* and *Draw to a picture* inside. In version 1 they stay hidden in it.
- **Any other node waits for a real piece that asks for it.** When its turn comes, first ask if it can be a setting: *Held* in *Threshold*, *Both, either, not* in *Math*, *Scatter* in *Pattern of points*.
- **A new visit clears what nodes keep:** *Drag*, *Paint on a picture* and *Things that come and go* start again.
- The themed libraries wait for the paper test, which may change what a window shows.

The first 10 to 15 come from the first real window (step S2), whatever this page says. The order below is a guess to correct after S3, when students have tried.

| | Nodes | Why |
|---|---|---|
| **First guess** | Puck, Fingers, Smooth, Scale, Pattern of points, How near, Colour from value, Shape, Copies on points, Scene out, Slow wave, Room light (a drawn lamp on the test page) | the patch of the first hour, almost complete |
| **Then** | Sound, Picture, Text, Model, Place | the first day is complete |
| **Then** | Variable, Send an event, Touch a thing, **States**, Animate, **Timeline**, Switch, Math, Lines, The table, Window around a puck | version 1 is complete, a whole piece becomes possible |
| **Then** | each other node with the first real piece that asks for it | no node without a use |

**To test early**, because they are large or uncertain: Copies on points, Window around a puck, Particles, Water, Cut (filling the cut face), and the delay of Note and Metronome.

## 9. Open

1. **Asleep inside a patch.** Proposed: it passes through every node, except *Switch*, which takes the next input that is awake.
2. **Music does not wait for a frame.** *Metronome* and *Note* must announce ticks a little early. Whether the page or the app makes the sound must be tried.
3. **Language of the names.** Proposed: English and French from the start, and search that understands ordinary words in both.
