# ArtLux Interactive: people on a floor — sensors

A projector shines on the floor, and the piece answers to whoever walks there. A sensor at the side of the floor, a
*LiDAR*, sees them. This page is about building such a piece: it can be built and tried without the sensor.

The first steps with the node **People** are in [People on the floor](INTERACTIVE-START.md#people-on-the-floor). The
lesson *A floor that answers*, in **Learn**, builds a small one with your own hands.

## The sensor

**People** and the other [nodes for a floor and a wall](#ready-to-use) hear a tracking program on this PC that sends by OSC
to port 10000, the way ArtLux Show is fed. Simulated
people come first: while one is on the page **Controls**, the sensor is not heard. **All away** gives the floor back to it.

Such a program names its surfaces: `SOL` is the floor, `MUR` is the wall
([hands on a wall](#a-wall-one-can-touch)). A piece without areas takes the floor, and lays
it over the whole first screen. To choose another port or a network card, and to lay the floor exactly, see
[Set the sensor up](#set-the-sensor-up).

On Windows, when ArtLux Show is open on the same PC, it keeps the port. **People** then says why it hears nothing.

## What you need

| | |
| --- | --- |
| A PC with the app | no table and no puck: a project with only screens is enough |
| Projectors | one or two. Two of 1920 x 1080 are a floor and a wall, or one long floor |
| A place to try | the page **Controls**, button **People** |

## Try it without a sensor

1. Open **Controls** and press **People**.
2. Click on the floor there: somebody stands. Pull them: they walk. Pull them over the edge: they are gone.
3. Or set **Walk about** to a number, and that many people come and go by themselves.
4. **Like a real sensor** stays on. Places tremble, and sometimes somebody is lost for a second and comes back with
   another number.
5. **Sensor off** shows what happens when the sensor is silent: after a second nobody is there.
6. **All away** empties the floor. Look at the piece now: it has to find its way back by itself.

Try with nobody, with one person, and with thirty.

## Ready to use

In the node search and in **Library**, five nodes are made for a floor and a wall:

| Node | What it gives |
| --- | --- |
| **People** | everybody at once: where they stand, how many, how long, their numbers |
| **Hands** | where hands are on a wall |
| **Person** | one visitor, who stays yours while others come and go |
| **TriggerZone** | one place: is somebody there, how many, how long? |
| **TrackingPicture** | a finished picture of who the sensor sees |

### Which one do I take?

| I want to … | Take |
| --- | --- |
| see who is there, with no drawing of my own | **TrackingPicture** |
| put a light at each hand | **Hands** |
| press with a hand | **Touches**, **Touchable** or a button block |
| give one visitor one light | **Person** |
| start a film when somebody is at a place | **TriggerZone** |
| have many places in a row | **HitZone** |
| make my own look | **People** (or **Hands**), into a drawing such as **Circle** |
| use the places in a shader | **People** (or **Hands**), into a list of a **Shader** |

**TrackingPicture** draws a dot in a colour of their own for each one, a tail, and an arrow while they walk. Wire
*Picture* to a screen or a **LEDStrip**. It needs no **People**. *Where* takes another floor or wall; on a wall for
hands each hand is a dot without an arrow. *Radius* is the size of a dot, *Seconds* the length of the tail (0: none).
Switch *Numbers* on to see who is who. *Behind* puts a picture under the dots; with nothing wired one sees through.

**TriggerZone** needs no wire. With *Where* empty it listens to the first floor; name a wall to use hands. Sizes are
picture units (1000 high). *Inside* comes after *In After* and goes after *Out After*. *Stays* and *Long Empty* are for
arrows. With *Enabled* off all is off. An arrow that "becomes true" does not count who is there already: after a film,
put the condition on the arrow that ends the film, or tick "also if already true".

**Person.** *Choose* **Place**: 0 is the first free place, 1 the next; who comes keeps theirs until they go.
**Number**: the number from *Ids* of **People**. **Nearest**: whoever is closest to *At*, within *Reach* (0: however
far); it changes only when another one is clearly nearer. When they have gone, *Here* is off and *At* stays, so a light
can fade out there. A visitor the sensor loses and finds again is a new one.

**Hands** gives *Points*, *Ids*, *Count*, *Comes* and *Goes*; under *More*, *Duration* and *Running*. It takes 10 hands
at most (*Most*). Nothing is joined: each dot is one hand. Without a sensor, press on the picture of the wall in
**Controls** ▸ **Touch**.

**People** also has *Transforms*, under *More*: the place of each one, turned the way they walk. Wire it into *Transform*
of a shape, a model or a **Group**, with the tip upwards. One who stands still keeps the last way.

Two blocks are ready too. Each says *people on a floor*, or *touch*, under its name. **Try** puts a **People** beside
it.

| Block | What it does |
| --- | --- |
| *How Many Are Here* | the number, and a word for few, some and many |
| *Large Buttons for a Wall* | up to four large buttons, pressed by a finger or by standing |

F1 on **People**, **HitZone**, **Circle** and other nodes shows small patches too: a colour for each person, an arrow
for the way somebody walks, the nearest person, things that step aside, a strip of lamps that lights where somebody
stands, people in a *Shader* or in your own *ThreeJS* code.

**People or hands in a shader.** A *Shader* reads the places themselves. Wire *Points* of **People** into a list of its
code, `uniform vec2 People[32];`, and every pixel knows how far each person or hand is. It is the same for a floor and for
a wall: *Where* of **People** says which. See [a list in a Shader](INTERACTIVE-YOUR-NODES.md#a-list-people-hands-or-many-points).

## Two projectors

**A floor and a wall.** Two screens, two pictures. The floor shows what happens under the feet. The wall gets its own
picture: words, a film, or a drawing that reads *Points* or *Count* of the same **People**.

**Side by side on one floor.** Use *Spread* to cut one picture over two screens: [slices](INTERACTIVE-SLICES.md). On the
page **People** set *Width* to 12.8 and *Height* to 3.6: that fills a picture of 3840 x 1080. Wire the picture to both
screens.

## Set the sensor up

Open **Outputs** and press **Sensor**. Here you connect the tracking program, watch what it sends, and lay the floor into the picture.

### Connect it

Set the **Port** that the tracking program sends to. **From** says where it sends from: **This PC**, or a network card by its name. The page shows the address and port to type into the tracking program. When you choose a card, Windows may ask if ArtLux Interactive may receive from the network. Allow it for private networks. Under **More**, **Only from** takes messages from one address only.

Port and card belong to this PC, not to the project.

The page says whether the sensor is heard and how many messages arrive a second. If ArtLux Show on the same PC holds the port, the page says so.

**Surfaces** has one line for each surface that sends: its size, how many dots make how many people or hands, and the nearest two dots. On the floor, two legs are two dots and one person. If one person counts as two, set **Joined below** higher than the nearest pair. On the wall, each dot is a hand and nothing is joined.

**Messages** lists every address that arrives, with its last value and how often it comes. Filter, pause or clear it.

### Areas

An area says which surface lies on which screen, and whether it is a floor for people or a wall for hands. A room without one is not adjusted: press **Two pictures**, behind *Floor and wall*. The floor (SOL) goes to the first screen and the wall (MUR) to the second, in the size that the sensor tells. One undo takes both away. With one screen you get only the floor.

For each area, set the **Surface**, the **Screens** (one, or all screens of one picture), **Smooth** (against trembling) and **Ahead** (against the delay of the room). Write **Width**, **Height**, **Middle x**, **Middle y**, **Turn** and **Mirror** to say where the picture lies. For a floor, **More** says how far outside the picture somebody still counts.

### Floor and wall as one picture

Some tracking programs also send `SOL_MUR`: floor and wall as one surface. Then one picture can begin on the floor and go on up the wall, and somebody who walks to the wall does not jump. Press **One picture, folded**. The wall gets the upper half, on the second screen, and the floor the lower half, on the first. One area, *Floor and wall*, lies on both. One undo takes it all back. If your program does not send it, the page says so: take **Two pictures**.

- Wire the same picture into both screens. Set *Size* of a drawing to *As the screen*, or it is stretched.
- The top edge of the floor's half lies at the wall. If a projector throws it another way, turn the picture in the window of that screen. *Turn* of the area turns both halves.
- The whole area sees people, or it sees hands: choose at **It sees**. One picture cannot be both.
- Areas *Floor* and *Wall* from before were laid for one screen each. Remove them, or choose *Floor and wall* at *Where*.
- What was cut into slices on these two screens is replaced. The corners of a screen with one slice stay.
- Nobody can stand on a mark on the wall, so this area is laid by its numbers.

### Look at it

The view from above shows the surface, the picture on it, the dots, and the people with their numbers and directions. On a wall it shows the hands too: a filled ring with **pressed** presses the picture, an empty one is beside it. It also shows the zones of the **TriggerZone** and **HitZone** nodes that this area feeds. A **TriggerZone** is filled while somebody is inside, and **+ Zone** adds one. Pull a zone to move it, or pull its edge to size it. One undo takes one pull back. A zone that a wire gives is shown dashed and is not pulled; point at it to see which node gives it.

**Grid** throws lines on every metre of the floor over the piece. It goes away when you leave the page or click elsewhere.

### Walk the marks

For a floor, this is faster and more exact than writing numbers.

1. Press **Walk the marks**. The floor goes dark and shows mark 1.
2. Stand on it, alone, and keep still for two seconds. A tick appears and the next mark comes. The floor says what to do, so one person can do this without a mouse.
3. After four marks, stand in the middle. The floor says how many centimetres off the result is.
4. Press **Keep**, or **Again**. Until **Keep**, the old values stay. **Back** repeats the last mark, **Stop** ends.

If somebody moves the corners, slices or calibration of a screen later, the page says: *"The picture was moved after the marks. Walk them again."*

Nothing is thrown on the floor while a show plays. The marks are walked on a floor only: a wall is laid by its numbers.

### Takes

A *take* is a recording of what the sensor said. Record one in the room, and play it at the desk instead of the sensor. **Takes** is on the page **Sensor**, below the areas. Save the project first: a take is kept in it.

- **Record**, then **Stop** to keep it, or **Throw away**. While it records, the page and the top bar show a red dot and the time. You can leave the page. It stops by itself after 30 minutes or at 50 MB, and keeps what it has. Nothing is recorded unless you press.
- **Play** stands in for the sensor, over and over: the same dots, so the same people, hands and taps, with the areas and settings you have now. The sensor is not heard meanwhile, and the page says so. Pull the line to jump. **Stop** is on the page and in the top bar.
- Somebody on the simulated floor keeps a take away, as they do the sensor: **All away**.
- **A take is never played on stage**: when a show starts, it ends.
- Change a name by writing over it. **×** puts a take into the bin of the PC. The curve shows how much was there, over its time.
- **Bring in…**, or drop a file on **Takes**: a take of ArtLux Show or of another project (`.lblob`, up to 50 MB). A take made here opens in ArtLux Show too.

A take holds dots: places on the floor and the wall, and their numbers. No names, no pictures, no sound. It is a file in `assets/tracking` of the project, so it goes along when the project folder is copied.

### Simulated people

When the room has a floor area, the simulated floor on **Controls ▸ People** is as large as it, and a simulated person stands at the same place in the picture as a real one would.

A hand on a wall is tried with the mouse. In a room without a table, open **Controls**, press **Touch**, and press on the picture of the wall's screen (a touch screen's own glass works too). While no sensor is heard, it is a finger for the touch nodes and a hand for **People** with **Where** = *Wall*.

## A wall one can touch

A LiDAR that looks flat along a wall sees hands as dots. With an area of the kind for hands (**Two pictures** makes *Wall*), each dot is one hand, and the same hands do two things.

**They press, as fingers on a touch screen.** Buttons and touch blocks such as *Large Buttons for a Wall*, **Touches**, **Touchable**, **TouchGesture** work without a change. A tap is a hand that comes and goes within half a second and stays within 6 cm. A hand is lifted when its dot goes; when the sensor falls silent, it is taken back and presses nothing. At most 10 hands at once.

**They are points for the piece.** **People** with **Where** = *Wall* gives them: *Points* in the picture of the wall, *Ids*, *Count*, *Speed*, *Direction*, *Duration*, *Entered* and *Left*. **Hands** gives the same points and needs no *Where*. So **HitZone**, **Circle** and **ThreeJS** work with hands. A hand lost for a moment keeps its number; a point stays 0.7 s after its hand has gone. With **Where** empty, *People* takes the floor, never the wall.

Build it for what a sensor can do:

- Mount it flat along the wall, a few centimetres from it, looking along the surface.
- Make buttons large: 15 cm and more. Nobody sees *pressing*: a sleeve or a bag near the wall is a hand too.
- Do not hang anything that cannot be undone on one touch.
- Keep fixed things, such as a sign or a frame, out of the sensor's view: they are a hand that never lifts, and it can hold a show in its visit.

## Zones that do not flicker

For one place take a **TriggerZone**: it has the waits built in. Somebody at the edge of a place comes and goes many times in a second, and a real sensor
makes that worse.

With many places, in a **HitZone**:

| Set | So that |
| --- | --- |
| *Ids* of **People** to *Ids* of **HitZone** | the zone knows who is who, when somebody is lost for a moment |
| **In After**, 0.2 to 0.5 s | somebody who only walks past does not count |
| **Out After**, 0.5 to 2 s | a person lost for a moment has not left |
| **Margin**, under *More* | a step over the edge and back changes nothing |
| *Count* of **HitZone** into a **Threshold** | "three or more" is one value |

Make a zone large: 1 m or more on the floor. On the floor of 6.4 m that is a *Width* of about 300. Do not ask for one exact person: numbers change when somebody is lost.

To go back when nobody is there, take *Long Empty* of a **TriggerZone** as large as the floor. Or wire *Count* of **People** into a **Threshold** (*Limit* 0.5), and its *Above* into
**Somebody** of **Idle**. Without it, *Idle* says nobody while the floor is full.

## When nothing happens

| What you see | Why | What to do |
| --- | --- | --- |
| *Count* stays 0 | nobody is on the simulated floor, and no sensor is heard | **Controls** › **People**: click on the floor, or raise **Walk about** |
| **Controls** has no *People* | the room has a table or touch screens, and no node that hears the sensor | add a **People** or a **TriggerZone** |
| The picture stays black | no wire to a **Screen**, or the *Screen* has no output | wire it, and choose **Output** |
| A light stays where nobody is | **Feedback** keeps what was there | set **Stay** lower |
| A zone flickers | no *Ids*, or **Out After** is 0 | see the table above |
| *Idle* says nobody while somebody walks | *Idle* does not hear people by itself | wire **Somebody**, as above |

## What a sensor cannot do

Keep this in mind before you design, since the simulation is kinder than a room.

- **It does not count exactly.** Two people close together may be one. A child behind an adult may be hidden.
- **It does not know who somebody is.** A number is not a face: lost and found again, a person gets a new one.
- **It does not see the whole body.** It sees at one height. Hands up, a jump or a gesture are not seen.
- **Black clothes and shining floors** may make holes in what it sees.

So build on *how many*, *where* and *for how long*, and not on one exact person.
