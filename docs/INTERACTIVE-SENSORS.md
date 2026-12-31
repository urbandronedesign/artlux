# ArtLux Interactive: people on a floor — sensors

A projector shines on the floor, and the piece answers to whoever walks there. A sensor at the side of the floor, a
*LiDAR*, sees them. This page is about building such a piece: it can be built and tried without the sensor.

The first steps with the node **People** are in [People on the floor](INTERACTIVE-START.md#people-on-the-floor). The
lesson *A floor that answers*, in **Learn**, builds a small one with your own hands.

## The sensor

**People** hears a tracking program on this PC that sends by OSC to port 10000, the way ArtLux Show is fed. Simulated
people come first: while one is on the page **Controls**, the sensor is not heard. **All away** gives the floor back to it.

Such a program names its surfaces: `SOL` is the floor, `MUR` is the wall. A piece without areas takes the floor, and lays
it over the whole first screen.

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

In **Library**, these blocks are made for a floor. Each says *people on a floor*, or *touch*, under its name. **Try**
puts a **People** beside it.

| Block | What it does |
| --- | --- |
| *Steps on the Floor* | a ring where somebody walks, with a tail |
| *Somebody at the Door* | one place that waits a moment, then says: comes, goes, empty for so long |
| *How Many Are Here* | the number, and a word for few, some and many |
| *Large Buttons for a Wall* | up to four large buttons, pressed by a finger or by standing |

F1 on **People**, **HitZone**, **Circle** and other nodes shows small patches too: a colour for each person, an arrow
for the way somebody walks, the nearest person, things that step aside, a strip of lamps that lights where somebody
stands, people in a *Shader* or in your own *ThreeJS* code.

## Two projectors

**A floor and a wall.** Two screens, two pictures. The floor shows what happens under the feet. The wall gets its own
picture: words, a film, or a drawing that reads *Points* or *Count* of the same **People**.

**Side by side on one floor.** Use *Spread* to cut one picture over two screens: [slices](INTERACTIVE-SLICES.md). On the
page **People** set *Width* to 12.8 and *Height* to 3.6: that fills a picture of 3840 x 1080. Wire the picture to both
screens.

## Zones that do not flicker

A **HitZone** is a place on the floor. Somebody at its edge comes and goes many times in a second, and a real sensor
makes that worse.

| Set | So that |
| --- | --- |
| *Ids* of **People** to *Ids* of **HitZone** | the zone knows who is who, when somebody is lost for a moment |
| **In After**, 0.2 to 0.5 s | somebody who only walks past does not count |
| **Out After**, 0.5 to 2 s | a person lost for a moment has not left |
| **Margin**, under *More* | a step over the edge and back changes nothing |
| *Count* of **HitZone** into a **Threshold** | "three or more" is one value |

Make a zone large: 1 m or more on the floor. On the floor of 6.4 m that is a *Width* of about 300. Do not ask for one exact person: numbers change when somebody is lost.

To go back when nobody is there, wire *Count* of **People** into a **Threshold** (*Limit* 0.5), and its *Above* into
**Somebody** of **Idle**. Without it, *Idle* says nobody while the floor is full.

## When nothing happens

| What you see | Why | What to do |
| --- | --- | --- |
| *Count* stays 0 | nobody is on the simulated floor, and no sensor is heard | **Controls** › **People**: click on the floor, or raise **Walk about** |
| **Controls** has no *People* | the room has a table or touch screens, and no **People** in the project | add a **People** |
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
