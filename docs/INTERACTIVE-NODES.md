# ArtLux Interactive: all nodes

This page has every node of **ArtLux Interactive**: what it does, what goes in, and what comes out. ArtLux Interactive is
the app for touch tables, pucks and the screens around them. It is not the node editor for shaders of ArtLux Show; that
one has [its own page](SHADER-NODES.md).

**In the app, click a node and press F1.** A small patch opens. It runs, and you can change everything in it. Your own
project stays as it is. The button **Read** shows the text of this page beside the patch.

No node does what you want? Make one: [Make your own node](INTERACTIVE-YOUR-NODES.md).

## How to read this page

- The **shelves** are those of the node browser. Double-click an empty place of the canvas to open it.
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
| material | What the surface of a 3D thing looks like |
| camera | From where one looks at a 3D scene |
| effects | What is done to the finished 3D picture |
| layer | A shape or words on a 2D sheet |
| paint | How a 2D shape is filled, or its line drawn |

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
| list | number, switch, text, colour, point | It takes one value: GetSlice picks one of a list |
| list | entity, layer | A Group between them makes one thing of them |
| content | picture | A film needs a Timeline between them: it plays it |
| picture | entity | A Quad between them puts a picture into a 3D scene |
| picture | layer | DrawPicture between them puts a picture on a 2D sheet |
| entity, layer | picture | A Renderer between them makes a picture of it |

A list may make 10,000 copies at most. What comes after is not drawn, and the node says so.

<!-- /generated:interactive-kinds -->

## How a wire looks

| The line | What is on it |
|---|---|
| thin | a value: a number, a colour, a text |
| **thin dashes** | **an event**: nothing travels all the time, only a moment now and then |
| thick | a picture |
| double | a list |
| dots | a material or a paint |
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

<!-- generated:interactive-nodes — DO NOT EDIT BY HAND. Regenerate with: npm run docs:gen -->

**The shelves:** [Blocks](#blocks) · [Logic](#logic) · [Time](#time) · [Values](#values) · [Pictures](#pictures) · [3D](#3d) · [2D](#2d) · [Shaders](#shaders) · [Lists](#lists) · [Controls](#controls) · [Interface](#interface) · [Outputs](#outputs) · [Channels](#channels) · [Help](#help)

## Blocks

What stands in the Experience, each with a patch inside.

### New block

An empty block. Double-click it, and put nodes in its patch.

**Try this (F1):** Double-click Slow to enter the block. Click ValueToColour and choose another Colour 1: both strips change.

| More help patches | Try this |
| --- | --- |
| **Without code: a patch is a node too** | Double-click Gold to enter it. Click the Star there and set Inside to 0.9: both change. |

## Logic

What happens, and when.

- **undefined:** Automata, Threshold, Switch, FrameDelay
- **Several projects:** Show

### Automata

All the logic: states and arrows. One state is active.

**Try this (F1):** Tap the table with one finger. The strip gets warm. After 3 seconds it is cold again.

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

Also found by: limit, greater, above, below, compare, crossing.

### Switch

Sends a picture to one of two places. The other one gets nothing.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **In** | picture | nothing |  | The picture to send on. |
| **Which** | number | 0 | 0 to 1 | Below 0.5 it goes to Left, from 0.5 on to Right. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Left** | picture | The picture, or nothing. |
| **Right** | picture | The picture, or nothing. |

**Try this (F1):** The picture changes its screen every two seconds. Remove the wire on Which, and write 1 there: it stays on Right.

Also found by: route, choose, screen.

### FrameDelay

Gives the number of the image before. A wire that goes back in a circle needs this node.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | number | 0 | The number to keep for one image. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | number | The number from the image before. |

**Try this (F1):** The number grows and grows. Change B of the + to 0.02: it grows faster.

Also found by: loop, feedback, previous.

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

Plays films, images and live pictures, one after the other or over each other. Double-click the node to open it. Its tracks can also give numbers, colours and events. At the end, the last picture stays.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Start** | event |  |  | Begins from the start. Without a wire it begins with its block. |
| **Film 1** | content | nothing |  | The first film, from a VideoFile. |
| **Film 2** | content | nothing |  | The second film. It comes after the first. |
| **Ends After** (More) | number | 0 s | 0 s or more | Its length, from a wire. 0: the setting Length counts. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Length** | number | 10 s | 0.001 s or more | How long it is, when Ends After is 0. |
| **Loop** | switch | off |  | On: it begins again at the end. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The picture now, for a screen, a strip or a shader. |
| **Position** | number, in seconds | How far it has played. |
| **Finished** | event | Fires at the end. With Loop it never fires. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Double-click the Timeline: its tracks open below. Pull the image along its track: it comes at another time.

Also found by: sequence, film, duration, loop, repeat, tracks, clips, keyframes, edit.

### Animator

Goes once from 0 to 1 when Play arrives. Use it to move or to fade something. It can also come back, or repeat.

| Input | Takes | Meaning |
| --- | --- | --- |
| **Play** | event | Begins again from 0. Without a wire it begins with its block. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Seconds** | number | 1 s | 0.01 s or more | How long the whole way takes. |
| **Mode** | choice | Go | Go, Go and come back, Repeat | Go stays at 1. Go and come back ends at 0. Repeat never ends. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **Value** | number | 0 to 1 | Goes from 0 to 1. |
| **Finished** | event |  | Fires at the end. With Repeat it never fires. |

**Try this (F1):** Tap the table with one finger. The strip gets warm and cold again. Tap in the middle of it: it begins again.

Also found by: animate, movement, ramp, fade in, repeat.

### LFO

A soft wave between 0 and 1, for all that swings or breathes. Its second output, Phase, is for what turns or travels. When the speed changes, nothing jumps.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Speed** | number | 1 per second | 0 per second or more | How many waves in one second. 0 stands still. |
| **Shift** (More) | number, or a list | 0 turns |  | Begins later in the wave: 0.5 is half a wave. A list gives a wave for each copy. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Wave** | number, or a list | Goes softly up and down between 0 and 1. |
| **Phase** | number, or a list | Goes evenly from 0 to 1, then begins again. For things that turn. |

**Try this (F1):** Compare the two strips. Then change Speed: 1 is once each second, 0.1 is once in ten seconds.

Also found by: sine, wave, slow movement, phase, speed, travel, go round.

### Damper

Makes a sudden change soft: the output follows the input slowly. For a number that moves all the time.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Input** | number | 0 |  | The number to follow. |
| **Time** | number | 0.5 s | 0 s or more | How long it takes to get nearly there. 0 follows at once. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Output** | number | The soft number. |

**Try this (F1):** Compare the two strips. Then set Time to 3: the strip Soft is slower.

Also found by: smooth, slow down, filter.

### Transition

Makes the change from one text, picture or value to another soft. It gives the old one, the new one, and how far the change is. For a number that moves all the time, use Damper.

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

Also found by: soft change, changed, crossfade, old and new, text change.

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

Also found by: time, seconds, clock, timer, elapsed, count up, runs.

### LocalTime

The clock of this PC. Its numbers go on softly, so the hands of a clock can follow them. While you try a project without a clock, it is Monday, 12:00.

| Output | Gives | Meaning |
| --- | --- | --- |
| **Hours** | number, in hours | 0 to 24, and also what is between: 14.5 is half past two. |
| **Minutes** | number | 0 to 60, and also what is between. |
| **Seconds** | number | 0 to 60, and also what is between. |
| **Day** | number | 1 is Monday, 7 is Sunday. |
| **Time** | text | The time as words, like 14:05. |

**Try this (F1):** Look at the time in the middle. The ring shows the seconds, and is full once in a minute.

Also found by: clock, hour, now, today, date, watch, day.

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

## Values

Numbers into other numbers.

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

Also found by: map range, range, remap, scale, convert.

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

Also found by: multiply, scale.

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

Also found by: add, plus, sum.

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

Also found by: subtract, minus, difference.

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

Also found by: mod, rest, remainder, wrap, repeat, %.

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

Also found by: pow, exponent, square, root, curve, gamma.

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

Also found by: text, number to text, digits, decimals, score, counter, string, write.

## Pictures

Films, images and colours.

### VideoFile

A film of the project. Wire it to a Timeline: that plays it.

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **File** | content | nothing | The film. It must be in the project. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Film** | content | The film, for a Timeline. |

**Try this (F1):** Click VideoFile. Choose embers.mp4 in the list of File. The wall shows the other film.

Also found by: film, movie, content.

### FilmInfo

How long a film is. Wire it to Ends After of a Timeline, and the Timeline ends with the film.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Film** | content | nothing | The film from a VideoFile. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Length** | number, in seconds | How long it is. 0 while that is not known. |

**Try this (F1):** Look at Length: this film has 8 seconds. Then take away the wire to Ends After: now the film is cut after 3 seconds.

Also found by: film, length, duration, seconds, how long, video info.

### ImageFile

An image of the project. Wire it to a screen, a strip, a Timeline or a shader.

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **File** | content | nothing | The image. It must be in the project. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The image, for a screen, a strip or a shader. |

**Try this (F1):** Click ImageFile. Choose arrow.png in the list of File. The other picture breathes in the same way.

Also found by: picture, photo, still, jpg, png.

### NDIReceiver

A live picture from another machine or program, over the network (NDI).

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Source** | text | empty | The name of the sender. Empty: no picture. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The live picture. It is empty while nobody sends. |

**Try this (F1):** Click NDIReceiver. Write the name of a sender in Source. When the lamps are lit, the wall shows its picture.

Also found by: live, feed, camera, network, stream, input.

### SpoutReceiver

A live picture from another program on this PC (Spout), without delay.

| Setting | Kind | Starts at | Meaning |
| --- | --- | --- | --- |
| **Source** | text | empty | The name of the sender. Empty: no picture. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The live picture. It is empty while nobody sends. |

**Try this (F1):** Click SpoutReceiver. Write the name of a sender in Source. Its picture covers the film, and the lamps take its colours.

Also found by: live, feed, share, program, vvvv, touchdesigner, input.

### Transform

Moves, turns and sizes a picture on its screen. Wire a Transform (SRT) to it. Beside a smaller picture the screen is black.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Picture** | picture | nothing | The picture to move. |
| **Transform** | transform | nothing | Where it goes, from a Transform (SRT). Nothing wired: it fills the screen. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The moved picture, for a screen. |

**Try this (F1):** Compare the two screens. Then set Rotation of Transform (SRT) to 90: the picture lies on its side.

Also found by: move, rotate, scale, turn, size, position, place, smaller, screen, srt.

### Fill [Colour]

A picture of one plain colour, for a screen.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Colour** | colour | black | The colour of the whole picture. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The picture, for a screen. |

**Try this (F1):** Watch the wall change its colour. Then click ValueToColour and choose another Colour 1.

Also found by: plain colour, background, black, paint.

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

Also found by: palette, gradient, rainbow, light.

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

Also found by: hue, saturation, lightness, hsv, rainbow, make, join.

## 3D

Things, light and cameras, and the picture of them.

- **Renderer:** Renderer
- **Shapes:** Box, Sphere, Plane, Cylinder, Torus, Capsule, Quad, Text, Curve, ModelFile, AxisAndGrid
- **Group:** Group, Touchable
- **Material:** ColourMaterial, PBRMaterial, GlassMaterial, ShaderMaterial
- **Light:** DirectionalLight, PointLight, SpotLight, AmbientLight, SkyboxLight, Fog
- **Camera:** Camera, OrbitCamera
- **Effects:** Effects
- **Place:** Transform (SRT)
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

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or a shader. |
| **Width** (More) | number | Its width in the units of a drawing. It is larger than 1000 on a wide screen. |
| **Height** (More) | number | Its height in the units of a drawing: always 1000. |

**Try this (F1):** Double-click the picture on the Renderer: a window opens. Pull it with the mouse, and turn the wheel.

Also found by: render, scene, window, preview, texture, view, camera, rootscene.

### Box

A box, in a 3D scene.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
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

### Sphere

A ball, in a 3D scene.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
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

### Plane

A flat rectangle: a ground or a wall.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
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

### Cylinder

A cylinder or a cone.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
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

### Torus

A ring with a round tube, like a tyre.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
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

### Capsule

A cylinder with round ends.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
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
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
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
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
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

Also found by: words, letters, title, font, type.

### Curve

A smooth line through places, as a tube. Until lists arrive, you see a wave, and nobody else does.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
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

Also found by: line, path, tube, spline, wire.

### ModelFile

A 3D model of the project, a glb file. When the model has a movement, Time plays it.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **Size** | number, or a list | 0 | 0 or more | How large its longest side is. 0 leaves it as it was made. |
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
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
| **Size** | number | 1000 | 0 or more | How wide the grid is. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Count the squares: the box goes three to the left and three to the right. Each square is 100.

Also found by: helper, measure, floor, guide.

### Group [3D]

Puts things together, so that one Transform moves them all.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing | Moves, turns and sizes it. Nothing wired: it stands in the middle. A list makes copies. |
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
| **Which** | number | Which one was touched last, when there are many: 0 is the first. |
| **Tapped** | event | Fires when one is tapped. |

**Try this (F1):** Tap the box on the table: it gets warm, and cold again.

Also found by: tap, press, pick, mouse, finger, click, interaction.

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

Light and reflections from a panorama picture, all around the scene.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | A panorama picture, all around. Nothing wired: a soft studio. |
| **Intensity** | number | 1 | 0 or more | How bright the light is. 0 is dark. |
| **Turn** | number | 0° |  | Turns the panorama around the scene. |
| **Background** | switch | off |  | On: one sees the panorama behind the scene. |
| **Blur** | number | 0 | 0 to 1 | How soft the panorama is behind the scene. 0 is sharp. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the hills run over the ball. Then switch Background off: the light stays, the hills are gone.

Also found by: hdri, environment, reflection, panorama, background.

### Fog

Things far away fade into one colour.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Colour** | colour | black |  | The colour of the fog. Best is the colour of the background. |
| **Near** | number | 800 | 0 or more | Nearer than this there is no fog. |
| **Far** | number | 3000 | 0 or more | Farther than this one sees only fog. |
| **Enabled** (More) | switch | on |  | Off: it is not there. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Entity** | entity | The thing, for the Scene of a Renderer or for a Group. |

**Try this (F1):** Watch the gates come out of the fog. Then set Far to 5000: you see farther.

Also found by: haze, mist, depth.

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

| Output | Gives | Meaning |
| --- | --- | --- |
| **Camera** | camera | The view, for the input Camera of a Renderer. |

**Try this (F1):** Watch the camera pass by. Then set Angle to 90: you see much more, and the near things get large.

Also found by: look, view, perspective, orthographic.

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

Also found by: turn, around, view, rotate.

### Effects

Changes the finished picture of a Renderer: bright things glow, far things are blurred, corners are darker.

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

| Output | Gives | Meaning |
| --- | --- | --- |
| **Effects** | effects | For the input Effects of a Renderer. |

**Try this (F1):** Watch the ring begin to glow. Then set Vignette to 1: the corners are dark.

Also found by: postfx, bloom, glow, vignette, depth, of, field, tone, grain, look.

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

Also found by: transform, srt, move, rotate, scale, place, size, position, turn, tilt.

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

## 2D

Shapes and words on a flat sheet.

- **Renderer:** Renderer
- **Shapes:** Rectangle, Circle, Arc, Line, Polygon, Star, Points, Path, Text, DrawPicture
- **Group:** Group, Mask, Touchable
- **Paint:** Fill, Stroke, GradientPaint, Soft
- **Place:** Transform (SRT), Point (Join), Point (Split)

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

Also found by: dots, particles, plot.

### Path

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

Also found by: svg, curve, shape, draw, logo.

### Text [2D]

Words on the sheet, in one line or in several.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Transform** | transform, or a list | nothing |  | Moves, turns and sizes it. Nothing wired: it stays where it is. A list makes copies. |
| **At** | point, or a list | 0, 0 |  | The middle of the lines. 0, 0 is the middle of the sheet; 1000 units are its height. |
| **Text** | text, or a list | Text |  | The words. A list gives a text for each copy. |
| **Size** | number, or a list | 80 | 0 or more | How high a capital letter is. |
| **Break** (More) | number, or a list | 0 | 0 or more | How wide a line may be before a new one begins. 0 never breaks. |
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

Also found by: words, letters, title, font, type, write.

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
| **Layers** | layer, or a list; several wires | nothing | The drawings that a finger can touch. |
| **Enabled** (More) | switch | on | Off: a finger does nothing. The drawings are still seen. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Layer** | layer | The same drawings, for the Layers of a Renderer. |
| **Down** | switch | On as long as a finger is on it. |
| **Which** | number | Which one was touched last, when there are many: 0 is the first. |
| **Tapped** | event | Fires when one is tapped. |

**Try this (F1):** Tap the card in the large picture beside the nodes. It gets warm, and cold again.

Also found by: tap, press, pick, mouse, finger, click, interaction.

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

Also found by: colour, paint, inside.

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

Also found by: transform, srt, move, rotate, scale, place, size, position, turn, table.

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

Also found by: vector, xy, pack, place, position, make.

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

Also found by: vector, xy, unpack, place, position.

## Shaders

Pictures computed for each pixel.

- **Yours:** Shader
- **Sources:** Noise, Cells, Gradient, Checkerboard, Stripes, Plasma, Water
- **Filters:** Blur, Glow, ColourAdjust, MapColour, Threshold, Edge, Pixelate, Kaleidoscope, Displace, ShiftRGB, Key, Crop, Feedback
- **Mixers:** Blend, Dissolve, Mask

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

Also found by: glsl, code, texturefx, custom, fragment, pixel, shadertoy.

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

Also found by: clouds, perlin, simplex, fractal, smoke, source.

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

Also found by: bloom, light, filter.

### ColourAdjust

Changes how bright, how hard and how colourful a picture is.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Brightness** | number | 0 | -1 to 1 | Adds light. 0 changes nothing, below 0 is darker. |
| **Contrast** | number | 1 | 0 to 3 | 1 changes nothing, 0 is grey, more is harder. |
| **Saturation** | number | 1 | 0 to 3 | 1 changes nothing, 0 is black and white, more is colourful. |
| **Hue** | number | 0 turns |  | Turns all colours round. 0 and 1 change nothing. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the colours go round. Then set Saturation to 0: the film is black and white.

Also found by: brightness, contrast, saturation, hue, levels, grade, filter.

### MapColour

Gives a picture two new colours: one for its dark parts, one for its bright parts.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Dark** | colour | black |  | What dark parts become. |
| **Bright** | colour | white |  | What bright parts become. |
| **Amount** | number | 1 | 0 to 1 | How much is changed. 0 changes nothing. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Watch the image change. Then click MapColour and choose another colour for Bright.

Also found by: duotone, tint, palette, grayscale, filter.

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

### Displace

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

### Key

Removes one colour from a picture, like a green wall behind a person. One sees through there. Dark and bright green both go.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Picture** | picture | nothing |  | The picture that is changed. |
| **Colour** | colour | #00ff00 |  | The colour that goes away. |
| **Range** | number | 0.3 | 0 to 1 | How much a colour may differ from it and still go away. |
| **Soft** | number | 0.1 | 0 to 1 | How soft the border of the cut is. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The finished picture, for a screen, a strip or the next shader. |

**Try this (F1):** Look at Before: the star is on green. Then set Range to 0: the green is back.

Also found by: green, screen, chroma, transparent, cut, filter.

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

## Lists

Many at once: a list on a pin makes copies.

### LinearSpread

A list of numbers with the same distance between them. Use it to put copies in a row.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Centre** | number | 0 |  | The number in the middle of the list. |
| **Width** | number | 1000 |  | From the lowest place to the highest one. |
| **Phase** | number | 0 turns |  | Pushes all numbers along. 1 brings them back to where they were. |
| **Count** | number | 10 | 0 or more | How many numbers the list has. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Values** | list | The list. On a node that draws it makes that many copies. |

**Try this (F1):** Watch the row travel. Then set Count to 40: one number makes 40 dots.

Also found by: many, copies, row, line, repeat, count.

### RandomSpread

A list of numbers by chance. Use it to throw copies about.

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

Also found by: many, copies, chance, scatter, noise, count.

### GridSpread

A list of places in rows and columns, around 0, 0.

| Input | Takes | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Columns** | number | 5 | 0 or more | How many stand beside each other. |
| **Rows** | number | 5 | 0 or more | How many stand below each other. |
| **Width** | number | 1000 |  | From the first column to the last one. |
| **Height** | number | 800 |  | From the first row to the last one. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Points** | list | All places, for the input At of a shape. |
| **X** | list | The places from left to right, for a Transform. |
| **Y** | list | The places from top to bottom, for a Transform. |

**Try this (F1):** Watch the grid open and close. Then set Columns to 12.

Also found by: many, copies, rows, columns, matrix, points.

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

Also found by: many, copies, ring, round, around, points.

### Cons

Makes one list of all that arrives, in the order of the wires.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Input** | list, number, colour, point, text, switch or transform; several wires | nothing | Several wires, one after the other. Lists are taken apart. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **List** | list | Everything in one list. |
| **Count** | number | How many there are. |

**Try this (F1):** Watch the three bars: each has its own wave. Then set Speed of Fast to 2.

Also found by: join, collect, merge, together, array.

### GetSlice

Takes one thing from a list.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **List** | list | nothing | The list to take from. |
| **Index** | number, or a list | 0 | Which one: 0 is the first. After the last one it begins again. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Kind** | choice | Number | Number, Text, Switch, Colour, Point | What is in the list. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | number, or a list | The one that was taken. |
| **Count** | number | How many are in the list. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Watch the large dot jump from place to place. Then remove the wire on Index, and write 3 there.

Also found by: pick, index, one, item, array.

## Controls

How people act on the piece.

- **Pucks:** New puck UI, Puck
- **Touch:** Touches
- **Anyone:** Idle

### New puck UI

What is drawn around a puck.

**Try this (F1):** Press Start beside the puck. The strip gets warm and cold again. Then double-click PuckUI to enter it.

### Puck

Tells where a puck is and how it is turned. Placed does not fire for a puck that is there at the start. In a puck UI, Placed and Lifted never fire: use "start" of the node In there.

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Which** | choice | This one | This one, 1, 2 | This one is the puck of the puck UI it stands in; anywhere else it is puck 1. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **Here** | switch |  | On while the puck is on the table. |
| **At** | point, in mm |  | Its middle, from the top left corner of the table. It stays when the puck is gone. |
| **Angle** | number, in degrees | 0 to 360° | How it is turned, clockwise. 0 points to the top of the table. |
| **Turns** | number, in turns |  | How far it was turned since it was put down. 0.5 is half a turn, below 0 is to the left. |
| **Placed** | event |  | Fires when the puck is put down. |
| **Lifted** | event |  | Fires when the puck is taken away. |

**Try this (F1):** Turn the puck: the colour goes with it. Lift it and put it down again: the strip Placed flashes.

Also found by: object, place, angle, turn, follow.

### Touches

All fingers on the table, also those on a button. A tap is a touch shorter than half a second that moves less than 10 mm.

| Output | Gives | Meaning |
| --- | --- | --- |
| **Count** | number | How many fingers are on the table. |
| **At** | point, in mm | The finger that is there for the longest time. It stays when the finger is gone. |
| **Points** | point, or a list, in mm | The places of all fingers, as a list. |
| **Tapped** | event | Fires after a short touch, and carries its place. |

**Try this (F1):** Put a finger on the table and pull it: the kite follows. Tap shortly: it shines.

Also found by: finger, tap, hand, how many.

### Idle

Tells when nobody has used the table for some time. Use it to go back to the start. A finger or a puck that lies still does not count as use.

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

Also found by: nobody, not touched, waiting, attract, asleep, inactive, screensaver.

## Interface

What they press, turn and read.

- **Press:** Button, RadialMenu, ButtonRing, Toggle, Carousel
- **Set a value:** Dial, ArcSlider, StepRing, XYPad
- **Show:** Label, Card, Picture, ArcLabel, Gauge, Countdown, Badges
- **Page:** PuckPage, Group

### Button

A button in a puck UI, or in a block: then it lies on the table while the block plays. A tap fires Pressed. To keep it bright after the tap, wire Lit.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Lit** (More) | switch | off | On: it is bright, to show that it is chosen. |
| **Text** (More) | text | empty | The words on it. No wire: the name of the node. An empty text from a wire hides the button. |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |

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

Also found by: tap, touch.

### RadialMenu

A menu around the puck, cut into slices. A tap on a slice chooses it.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Items** | text | Start, Films, Quiz |  | What one can choose, one on each line, 2 to 8. Each gets an event output with its name. |
| **Channel** | text | empty |  | The chosen item is written here, and the item that stands here is lit. |
| **Size** | number | 0 mm | 0 to 600 mm | How wide the ring is. 0 is the usual width. |
| **Distance** (More) | number | 0 mm | 0 to 300 mm | From the middle of the puck to its near edge. 0 is the first free ring. |
| **Span** | number | 360° | 60 to 360° | How much of the circle it takes. 360 is the whole circle. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Start** | event | Fires when this item is tapped. |
| **Films** | event | Fires when this item is tapped. |
| **Quiz** | event | Fires when this item is tapped. |
| **Chosen** (More) | text | The item that stands in the channel. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Tap a slice. It stays lit, and the text above the ring says which one it is.

Also found by: choose, choice, menu, items, radial, circular, pie, slices, ring, segments.

### ButtonRing

Round buttons on a ring around the puck, each with a sign or its name. A tap chooses one.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Items** | text | Start, Films, Quiz |  | What one can choose, one on each line, 2 to 8. Each gets an event output with its name. |
| **Channel** | text | empty |  | The chosen item is written here, and the item that stands here is lit. |
| **Size** | number | 0 mm | 0 to 600 mm | How wide the ring is. 0 is the usual width. |
| **Distance** (More) | number | 0 mm | 0 to 300 mm | From the middle of the puck to its near edge. 0 is the first free ring. |
| **Icon 1** | choice | None | None, Play, Pause, Film, Picture, Music, Question, Info, Map, Clock, Star, Heart, Home, Back, Next, Check, Close, Book, Globe, Light, Speech, Person | The sign on this button. None: its name. |
| **Icon 2** | choice | None | None, Play, Pause, Film, Picture, Music, Question, Info, Map, Clock, Star, Heart, Home, Back, Next, Check, Close, Book, Globe, Light, Speech, Person | The sign on this button. None: its name. |
| **Icon 3** | choice | None | None, Play, Pause, Film, Picture, Music, Question, Info, Map, Clock, Star, Heart, Home, Back, Next, Check, Close, Book, Globe, Light, Speech, Person | The sign on this button. None: its name. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Start** | event | Fires when this item is tapped. |
| **Films** | event | Fires when this item is tapped. |
| **Quiz** | event | Fires when this item is tapped. |
| **Chosen** (More) | text | The item that stands in the channel. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Tap Day, then Night. The text changes, because the Automata changes its state.

Also found by: choose, choice, menu, items, radial, circular, round buttons, icons, ring.

### Toggle

A switch with its name beside it. A tap turns its channel on or off.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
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

Also found by: switch, on off, yes no.

### Carousel

Cards around the puck. Turning the puck brings the next card to the front and chooses it. A tap on the front card fires its event.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **Items** | text | Start, Films, Quiz |  | What one can choose, one on each line, 2 to 8. Each gets an event output with its name. |
| **Channel** | text | empty |  | The chosen item is written here, and the item that stands here is lit. |
| **Size** | number | 0 mm | 0 to 600 mm | How wide the ring is. 0 is the usual width. |
| **Distance** (More) | number | 0 mm | 0 to 300 mm | From the middle of the puck to its near edge. 0 is the first free ring. |
| **Picture 1** (More) | content | nothing |  | The image on this card. Nothing: only its name. |
| **Picture 2** (More) | content | nothing |  | The image on this card. Nothing: only its name. |
| **Picture 3** (More) | content | nothing |  | The image on this card. Nothing: only its name. |

| Output | Gives | Limits | Meaning |
| --- | --- | --- | --- |
| **Start** | event |  | Fires when this item is tapped. |
| **Films** | event |  | Fires when this item is tapped. |
| **Quiz** | event |  | Fires when this item is tapped. |
| **Chosen** (More) | text |  | The item that stands in the channel. |
| **Between** (More) | number | -1 to 1 | How far the puck is turned to the next card: 0 is on a card, 1 and -1 are the next ones. |

Its inputs and outputs change with its settings or its code. Above are those of a new one.

**Try this (F1):** Turn the puck. The next card comes to the front, and the text below says its name.

Also found by: choose, choice, menu, items, turn, cards, gallery, browse, slides, pictures, wheel.

### Dial

A ring or a line around a puck that changes a number. A finger moves along it; or set Turned By to The puck, and turning the puck changes it too. Choose the channel that keeps this number.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |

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

| Output | Gives | Meaning |
| --- | --- | --- |
| **Value** | number | The value in the channel. |

**Try this (F1):** Pull the knob around the puck with one finger. The gauge shows the same value.

Also found by: turn, slider, hour.

### ArcSlider

A slider on a part of a ring around the puck, for one finger. It changes the number in its channel.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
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

### XYPad

A field for one finger that changes two values at once: X and Y.

It stands only inside a puck UI.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Enabled** (More) | switch | on | Off: it is pale, and nobody can touch it. |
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
| **Text** | text | empty | What one reads below the title. The title is the name of the node. |
| **Show** (More) | switch | on | Off: it is not there, and nobody can touch it. |
| **Colour** (More) | colour | nothing | Its own colour. Nothing: the colour of the PuckPage. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **On Page** | text | empty |  | The page it stands on. Empty: it is on every page. |
| **File** (More) | content | nothing |  | An image at the left. Nothing: only the text. |
| **Place** | point | 0, 0 mm |  | Its middle, from the middle of the puck. X goes right, Y down. 0, 0 finds a free place. |
| **Size** | number | 104 mm | 50 to 300 mm | How wide the text is. |
| **Align** | choice | Left | Left, Centre | Where each line begins. |

**Try this (F1):** Tap the switch: the card goes. Tap it again: the card is back.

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

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Page** | text | empty | The name of the page to show. Empty: nothing is shown. |

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Faces** | choice | Nearest side | Nearest side, As placed, Turns with the puck | To the nearest side of the table, as the puck was put down, or with the puck (not with a Dial that the puck turns). |
| **Colour** | colour | white |  | The colour of everything on the page that has no colour of its own. |
| **Style** | choice | Line | Line, Solid, Glass, Soft | How everything on the page is drawn. |
| **Otherwise** (More) | text | empty |  | The page for a name that is not there. Empty: nothing is shown. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Puck UI** | picture | The page, for the Table. |

**Try this (F1):** Press More. The other page comes. Press Back to return.

Also found by: page, menu.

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

## Outputs

Where it is seen.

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

Also found by: output, touch.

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

Also found by: output, projector, wall.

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

Also found by: output, light, dmx, led, film, sample, ambilight.

### Preview

Shows a picture on the canvas before it goes to a screen. The picture goes on unchanged.

| Input | Takes | Starts at | Meaning |
| --- | --- | --- | --- |
| **Picture** | picture | nothing | The picture to look at. |

| Output | Gives | Meaning |
| --- | --- | --- |
| **Picture** | picture | The same picture, for the next node. |

**Try this (F1):** Remove the wire to the Wall. The screen is black, and the Preview still shows the film.

Also found by: window, viewer, monitor, see, texture, look.

## Channels

Values with a name, for everybody.

### New channel

A value with a name, that anything can read. It opens in the list of channels.

**Try this (F1):** Pull the knob around the puck. Both strips follow, and no wire goes from the puck to them.

## Help

Words on the canvas.

### Note

Words on the canvas, for you and for whoever reads the patch. The visitor never sees them. An empty line begins a new paragraph.

| Setting | Kind | Starts at | Limits or choices | Meaning |
| --- | --- | --- | --- | --- |
| **Text** | text | empty |  | The words on the canvas. |
| **Width** | number | 260 | 120 to 900 | How wide the note is. |

**Try this (F1):** Double-click this text and write something. The light goes on as before.

Also found by: comment, text, words, explain, write.

<!-- /generated:interactive-nodes -->
