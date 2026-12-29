# ArtLux Interactive: a living 3D scene, the tools

A 3D scene that only stands there is a picture. This page is about what makes it live: snow, streams between two things,
somebody who walks to a place and comes home, a name that stays on its thing, a day that ends.

You need no code. For each tool you find what it is for, the smallest patch that shows something, what you should see,
what people often do wrong, and what the tool cannot do. At the end, all of them together make
[one village](#one-village-step-by-step).

| I want to … | → take … |
| --- | --- |
| let it snow, or fill the light with dust | [ParticleSystem](#snow-dust-and-streams) |
| show that something goes from one thing to another | [ParticleSystem](#snow-dust-and-streams) with *From* and *To* |
| put a word or a ring on a thing that moves | [WorldToScreen](#a-word-that-stays-on-its-thing), or the block [Point at it](#point-at-it) |
| get the place of a thing from its name | [LookUp](#from-a-name-to-its-place) |
| know on which thing a puck or a finger is | [Nearest](#on-which-thing-the-puck-stands) |
| write down who has to do with whom | [Relations](#who-has-to-do-with-whom), or the block [Things and actions](#things-and-actions) |
| show streams between names, without wiring it yourself | the block [Streams between names](INTERACTIVE-START.md#a-3d-scene-that-tells-something) |
| light up those who belong together | the block [Light on the partners](INTERACTIVE-START.md#a-3d-scene-that-tells-something) |
| choose a thing by a tap on it | the block [Tap a thing](INTERACTIVE-START.md#a-3d-scene-that-tells-something) |
| put names or sentences beside things, and none over another | the block [Words that make room](INTERACTIVE-START.md#a-3d-scene-that-tells-something) |
| see the thing that lies under the puck | the block [Room for the puck](INTERACTIVE-START.md#a-3d-scene-that-tells-something) |
| go on with the same thing in the next scale | the block [Who comes next](INTERACTIVE-START.md#a-3d-scene-that-tells-something) |
| let somebody go to a place and come home | [Actor](#somebody-who-goes-and-comes-back) |
| use only one number of a place, such as its height | [Decompose](#the-numbers-in-a-place) |
| make many texts from one | [Separate](#one-text-many-words) |
| have a group of birds or fish | [Flock](#birds-fish-and-one-fly) |
| have water, and a boat on it | [Sea](#water-and-the-sky) |
| keep a clear thing sharp in front of a soft background | [Blur Clear](#a-clear-thing-that-stays-sharp) in *Effects* |
| go through a whole day | the block [Day and night](#day-and-night) |
| fly from the large to the small | the block [Way through scales](#way-through-scales) |
| make a slow scene quick again | [Make it fit](#when-files-are-heavy) |
| let shapes melt, open or grow | [shapes that melt](INTERACTIVE-SHAPES.md) |
| have mountains, islands and snow around it all | [a land without an edge](INTERACTIVE-WORLDS.md) |

## How to read the patches

Each patch on this page is written like this:

```text
Name: Node   Input value, Input value

Name.Output → Name.Input
```

- **Above** are the nodes. *Name* is a name that we give the node, so that you find it in the wires. Double-click an empty
  place of the canvas, write the name of the node, and press Enter. A word in brackets says which one, when two nodes
  have the same name: *Text [2D]* is flat, *Text [3D]* stands in the scene.
- Behind it are the values that you change. All others stay as they are. If you do not see one on the node, click the node
  and look in *Details*, under *More*.
- **Below** are the wires. An input that has a wire already takes the new one instead. Only a few inputs take several, such
  as *Scene* and *Layers*.
- *(block)* means: it is not a node, it lies in the Library. Press **B** and drag it onto the canvas.

**The size of a scene.** Things here are about 100 to 200 units large, and the camera stands 1400 away. Then a picture
is about 1200 units high. **X** goes to the right, **Y** up, and **Z** towards you.

### The stage

Every small patch below stands on this one. Make it once, in a **New project**, and keep it:

```text
View: OrbitCamera       Distance 1400, Pitch 0.08
Sun: DirectionalLight   Intensity 2.5
Air: AmbientLight
Space: Renderer [3D]    Background #33414f
Wall: Screen            Output Wall

View.Camera → Space.Camera
Sun.Entity → Space.Scene
Air.Entity → Space.Scene
Space.Picture → Wall.Picture
```

You see an empty blue-grey picture. That is right: there are lights and an eye, and nothing to look at yet.

### The sheet

Words, rings and lines are flat. They lie on a sheet in front of the scene. When a patch says **with the sheet**, add
this:

```text
Behind: DrawPicture    Height 1000
Sheet: Renderer [2D]

Space.Picture → Behind.Picture
Behind.Layer → Sheet.Layers
Sheet.Picture → Wall.Picture
```

![The scene goes into a sheet, and words lie in front of it](images/living-scenes/sheet.svg)

> **What stands higher on the canvas lies behind.** With several wires in *Layers*, the order of the nodes on the canvas
> counts, from top to bottom. If your words are gone, *Behind* stands below them: pull it up. The same rule holds for all
> inputs that take several wires in an order, such as *Input* of *Cons*.

## Snow, dust and streams

**ParticleSystem** makes many small things that are born, drift and go. For example: snow over a town, dust in the light
of a window, pollen from one flower to another, letters on their way from a sender to a reader.

**Snow.** On the stage:

```text
Snow: ParticleSystem   Count 2000, Size 12, Drift Y -90, Size X 2400, Size Y 1300

Snow.Entity → Space.Scene
```

*You see* white flakes that sink slowly through the whole picture. *Size* is one flake; *Size X*, *Size Y* and *Size Z*
are the box in which it snows.

**A stream.** On the stage, without the snow:

```text
Here: Transform (SRT) [3D]    Translate X -480
There: Transform (SRT) [3D]   Translate X 480, Translate Y 60
Small: Sphere [3D]            Radius 60
Large: Sphere [3D]            Radius 100
Stream: ParticleSystem        Count 700, Life 4, Size 16, Width 28, Bow 0.3

Here.Transform → Small.Transform
There.Transform → Large.Transform
Here.Transform → Stream.From
There.Transform → Stream.To
Small.Entity → Space.Scene
Large.Entity → Space.Scene
Stream.Entity → Space.Scene
```

*You see* a bow of dots that goes from the small ball to the large one. Move *There*: the stream goes with it.

![A stream goes from From to To](images/living-scenes/stream.svg)

- **To let it come and go,** change *Density* between 0 and 1. *Count* does it too, but slowly.
- **For many streams,** wire a list into *From* and one into *To*. The first goes to the first, the second to the second.

**What often goes wrong**

- **It becomes nearly invisible on a light background.** Dots are white at the beginning. Give *Colour* another colour.
- **With From alone nothing seems to move.** The dots leave with *Speed* 10, which is slow. Give *Speed* or *Drift* more.
- **The stream ends in the middle of the thing.** It goes to its centre. That is hidden when the thing is solid.

**What it cannot do.** Lamps do not light the dots, they throw no shadow, and you do not see them through glass. They do
not feel your models: *Obstacles* are balls and poles, 16 at most. For things with a shape, wire *Points* into a
**CopyToPoints** instead of *Entity*, and your own small models drift.

More: [Dust, snow and streams](INTERACTIVE-NODES.md#dust-snow-and-streams).

## A word that stays on its thing

**WorldToScreen** says where a place of the scene is in the flat picture. For example: the name of a planet that goes
round, the price above a chair, a ring round the bird that everybody should look at.

On the stage, with the sheet:

```text
Round: LFO                    Speed 0.05
Place: Transform (SRT) [3D]   Translate X 300, Translate Y 100
Ball: Sphere [3D]             Radius 80
Where: WorldToScreen
Word: Text [2D]               Text "The ball", Size 50

Round.Phase → View.Yaw
Place.Transform → Ball.Transform
Ball.Entity → Space.Scene
Place.Transform → Where.Points
View.Camera → Where.Camera
Where.At → Word.At
Word.Layer → Sheet.Layers
```

*You see* the ball go round, because the camera goes round it, and the word stays on it.

**What often goes wrong**

- **The word stands beside the thing.** *Where* and the Renderer must have the **same** *Camera*.
- **It is right in the middle and wrong at the sides.** *Ratio* is not that of your picture. It is the width divided by
  the height: 1.778 for 16:9, 0.5625 for a screen that stands upright.
- **All is smaller than it should be.** *Height* of the *DrawPicture* must be 1000, the whole height of the sheet.

**What it cannot do.** It does not know whether something stands in front: the word is seen through a wall. *Seen* only
says that the place is inside the picture. When you turn the scene with the mouse on the node, the word does not follow;
that is your own view and not that of the *Camera*.

## From a name to its place

**LookUp** is a small dictionary. You give it names and one thing for each name, and you ask for one of them. For
example: from a city to its place on a map, from a word to its translation, from an instrument to its colour.

On the stage:

```text
Names: IOBox                   Kind List, List "Church, Bridge, Mill"
Church: Transform (SRT) [3D]   Translate X -450
Bridge: Transform (SRT) [3D]   Translate X 0
Mill: Transform (SRT) [3D]     Translate X 450
Places: Cons
Houses: Box [3D]               Size X 150, Size Y 150, Size Z 150
Find: LookUp                   Look For Bridge
Ring: Torus [3D]               Radius 170, Thickness 14

Church.Transform → Places.Input
Bridge.Transform → Places.Input
Mill.Transform → Places.Input
Places.List → Houses.Transform
Houses.Entity → Space.Scene
Names.Output → Find.Keys
Places.List → Find.Values
Find.Value → Ring.Transform
Ring.Entity → Space.Scene
```

*You see* three boxes and a ring round the one in the middle. Write *Mill* in *Look For*: the ring is at the right.

![Names and places are two lists in the same order](images/living-scenes/names.svg)

**Names and places are two lists in the same order.** Nearly everything on this page hangs on them, so make them once,
and wire them to all who ask.

**What often goes wrong**

- **The wrong thing is found.** The order is not the same. *Cons* takes its wires in the order in which the nodes stand on
  the canvas, from top to bottom: the first name belongs to the highest node.
- **Nothing is found.** One letter is different. Large and small letters do not matter, all others do. The node says which
  name is not there.
- **A colour or a text does not come out.** Say in the setting **Kind** what *Values* holds.

**What it cannot do.** It finds whole names only, not a part of one. What is not found is not an error for the thing
behind it: it gets the size 0 and is not seen.

## On which thing the puck stands

**Nearest** gets the place of a puck and the places of your things. It says which thing is the closest, with its name.
For example: the puck lies on a town of a map, and the name of the town appears.

On the stage of a [2D] Renderer that goes into *Background* of the table:

```text
Puck: Puck                     Units Picture
Names: IOBox                   Kind List, List "Harbour, Market, Station"
Towns: CircularSpread          Count 3, Radius 300
Near: Nearest                  Reach 120
Dots: Circle                   Radius 60
Says: Text [2D]                Size 60

Puck.At → Near.At
Puck.Here → Near.Enabled
Towns.Points → Near.Places
Names.Output → Near.Names
Towns.Points → Dots.At
Near.Name → Says.Text
Dots.Layer → Sheet.Layers
Says.Layer → Sheet.Layers
```

*You see* three dots. Put the puck on one of them: its name stands in the middle. Lift the puck: the name is gone.

*Reach* is how near the puck must be. 0 means: the closest thing always counts, however far it is. *Found* is 1 while
there is one. For the fingers, wire *Points* of a *Touches* into *At*: then you get one name for each finger.

**What often goes wrong**

- **Always the same thing, or none.** *At* and *Places* must count in the same way. For a picture that is made of nodes, set
  *Units* of the Puck to *Picture*.
- **The wrong name.** The names stand in the same order as the places, and there are as many of them. The node says it when
  the numbers are not the same.

**What it cannot do.** It looks at the middle of each thing, not at its shape. For a long river or a large hall, give it
several places with the same name.

The name goes on into *Look For* of a *LookUp*, for a sentence, or into *Who* of *Relations*, for its partners. The
chat has all of it ready: ask for *things on the table with lines and words between them*.

## Who has to do with whom

**Relations** holds a table: who does what to whom. You ask for one name, and it gives the partners. For example: who
trades with whom, which machine feeds which, who writes to whom in a novel, what eats what.

One line is one relation: `who | action / as the other one calls it | whom | class | when`. The last two may be missing.

On the stage, three houses and their people:

```text
Names: IOBox                   Kind List, List "Farmer, Miller, Baker"
Farm: Transform (SRT) [3D]     Translate X -450
Mill: Transform (SRT) [3D]     Translate X 0
Bakery: Transform (SRT) [3D]   Translate X 450
Places: Cons
Houses: Box [3D]               Size X 150, Size Y 150, Size Z 150
Who: Relations                 Who Miller, Action "sells to"
Find: LookUp
Mark: Transform (SRT) [3D]     Translate Y 160
Sign: Sphere [3D]              Radius 40

Farm.Transform → Places.Input
Mill.Transform → Places.Input
Bakery.Transform → Places.Input
Places.List → Houses.Transform
Houses.Entity → Space.Scene
Names.Output → Find.Keys
Places.List → Find.Values
Who.Partners → Find.Look For
Find.Value → Mark.Transform In
Mark.Transform → Sign.Transform
Sign.Entity → Space.Scene
```

*You see* a small ball over the house of the Baker, because the Miller sells to the Baker. Empty *Action*: now there is
one over the farm too, because the Miller also buys there.

The table that you see in a new *Relations* is an example. Write your own over it.

**What often goes wrong**

- **Who is empty.** Then the lists are empty, and nothing is shown. That is on purpose: nobody has asked.
- **A partner has no house.** The names in the table and those in *Names* must be the same word.
- **With When everything stays.** An empty *When* means that every line counts. Only a word there, such as `night`, takes out the
  lines that need another one.

**What it cannot do.** It answers for one name at a time, and it goes one step: not from the Farmer over the Miller to
the Baker. It draws nothing by itself. For lines between them, wire *From* and *To* to two *LookUp* and these to a
*ParticleSystem*, as in [the village](#one-village-step-by-step).

## Somebody who goes and comes back

**Actor** goes to a place, stays, and comes home. It turns first, starts and stops softly, and never slides sideways.
For example: a cat to its bowl, a robot to a shelf, a boat to an island, a visitor to the next picture.

On the stage:

```text
Home: Transform (SRT) [3D]   Translate X -450
Goal: Transform (SRT) [3D]   Translate X 350, Translate Z -200
Go: LFO                      Shape Square, Speed 0.08
Walker: Actor                Speed 300, Stop Short 160
Cart: Box [3D]               Size X 80, Size Y 80, Size Z 180
Tree: Cylinder [3D]          Radius 80, Top 0, Height 300

Home.Transform → Walker.From
Goal.Transform → Walker.To
Goal.Transform → Tree.Transform
Go.Wave → Walker.Go
Walker.Transform → Cart.Transform
Cart.Entity → Space.Scene
Tree.Entity → Space.Scene
```

*You see* the box turn to the cone, go there, stop before it, and come home after some seconds. In your piece, take a
button, a *Toggle* or *Here* of a *Puck* for *Go* instead of the *LFO*.

- ***There*** is on while it stands at the goal. Wire it to what happens there: a sound, a light, a word.
- **A list makes many.** With a list in *From* everyone gets a way of its own. *Rhythm* lets them start one after the other.

**What often goes wrong**

- **It walks backwards or sideways.** The setting **Looks** says which side of your model is its face. A crab is right with
  *Left* or *Right*.
- **It stands inside the thing.** *Stop Short* is how far before it stops: half the goal and half of itself, and a little more.
- **It sinks into the ground on its way.** *From* and *To* have different heights. Give both the height of the ground, put your
  thing into a *Group* so that it stands on 0 there, and move the *Group*. The village below does it so.
- **It never leaves.** *Go* is off, or nothing is wired to *To*.

**What it cannot do.** It walks in a straight line and goes through walls. Two of them do not step aside for each other,
and it does not move its legs: *On The Way* says when a model with its own movement should play it.

## The numbers in a place

A *Transform* is one thing: where, how turned, how large. **Decompose** takes it apart. For example: a shadow that stays
on the ground, a light that is stronger the higher something flies, a word that shows the height of a balloon.

On the stage:

```text
Wave: LFO                     Speed 0.2
High: Map (Range)             Out Min 60, Out Max 400
Place: Transform (SRT) [3D]   Translate X 150
Ball: Sphere [3D]             Radius 60
Parts: Decompose
Flat: Transform (SRT) [3D]    Translate Y -100
Shadow: Cylinder [3D]         Radius 60, Top 60, Height 4

Wave.Wave → High.Input
High.Output → Place.Translate Y
Place.Transform → Ball.Transform
Ball.Entity → Space.Scene
Place.Transform → Parts.Transform
Parts.X → Flat.Translate X
Parts.Z → Flat.Translate Z
Flat.Transform → Shadow.Transform
Shadow.Entity → Space.Scene
```

*You see* the ball go up and down, and a disc under it that stays low. Change *Translate X* of *Place*: both go.

**What often goes wrong**

- ***Point* is not X and Y.** It is the place seen from above: X and Z. It is made for a flat map.
- **The numbers are those of one Transform only.** If the thing lies in a *Group* that is moved, add the *Transform* of the group.

**What it cannot do.** It only reads. To change a number, wire it into a new *Transform (SRT)*.

## One text, many words

**Separate** cuts a text into a list. For example: a poem into its lines, "red, green, blue" from a channel into three
words, the lines of a table that somebody pasted.

On the stage, with the sheet:

```text
Poem: IOBox        Kind Text, Text "rain, wind, sun, snow"
Cut: Separate      Separator ","
Row: GridSpread    Columns 4, Rows 1, Width 1600
Words: Text [2D]   Size 60

Poem.Output → Cut.Text
Cut.Parts → Words.Text
Row.Points → Words.At
Words.Layer → Sheet.Layers
```

*You see* four words side by side. Empty *Separator*: now it is one long text, written four times.

**What often goes wrong**

- **It does not cut.** An empty *Separator* cuts at the end of each line, not at a comma.
- **You do not need it.** *Keys* and *Look For* of *LookUp*, *Table* of *Relations* and *Names* of the blocks take one name on
  each line as it is.

**What it cannot do.** It cuts at one kind of sign only, and the pieces are texts.

## Birds, fish and one fly

**Flock** is a group that stays together: birds, fish, a crowd of drones. **Wanderer** is one thing that moves by itself
without a goal: a fly, a lamp in the wind. An *Actor* knows where it goes, these two do not.

On the stage:

```text
Birds: Flock                Count 60, Length 50, Speed 220, Size X 1600
Bird: Cylinder [3D]         Radius 12, Top 0, Height 50, Detail 8
Many: CopyToPoints          On Foot off
Lie: Transform (SRT) [3D]   Rotate Z -90

Birds.Points → Many.Points
Lie.Transform → Bird.Transform
Bird.Entity → Many.Entities
Many.Entity → Space.Scene
```

*You see* sixty small cones that fly as one group, their points in front.

**What often goes wrong:** a model flies sideways. Its nose must look to the right, along X. The cone above stands
upright, so *Lie* turns it by a quarter.

**What it cannot do.** They do not land and do not sit. To bring them to a place, wire it into *Come To*; they go round
it.

## Water and the sky

**Sea** is water that you see from above, from below, and at the line between. For example: a harbour, a lake with
boats, a flooded street.

On the stage:

```text
Clock: Stopwatch
Boat: Transform (SRT) [3D]   Translate X 100, Translate Y 10, Translate Z -120
Hull: Box [3D]               Size X 220, Size Y 60, Size Z 90
Water: Sea                   Wave Height 40, Scale 500

Clock.Time → Water.Time
Boat.Transform → Water.Places
Water.Afloat → Hull.Transform
Water.Entity → Space.Scene
Hull.Entity → Space.Scene
```

*You see* the water, cut open in front like an aquarium, and the box rides on the waves.

**The sky.** Water mirrors what is around it. Without a sky it looks like plastic. Give the scene a **SkyboxLight** with
a panorama as a `.hdr` file: [a scene that looks like a photo](INTERACTIVE-START.md#a-scene-that-looks-like-a-photo)
says how. Until then, *Sky* of the *Sea* is one plain colour in the water.

**White water.** Three nodes lay foam on a *Sea*. Each goes into the same *Scene* as the *Sea*, or into a *Group* there:

| Node | For | Give it |
|---|---|---|
| **FoamRing** | what stands in the water: a pile, a rock, a wind turbine | the same places as the thing, and how wide it is at the water (*Radius*) |
| **Wake** | the track of a boat | the same *Afloat* as the boat; *Amount* 0 when it lies still |
| **FoamPatch** | foam that floats | a place, or a list of places |

```text
Clock: Stopwatch
Stand: Transform (SRT) [3D]  Translate X -150, Translate Z -250
Water: Sea                   Wave Height 30, Scale 400
Pile: Cylinder [3D]          Radius 45, Top 45, Height 500
Foam: FoamRing               Radius 45, Width 40, Streak 200

Clock.Time → Water.Time
Stand.Transform → Pile.Transform
Stand.Transform → Foam.Transform
Water.Entity → Space.Scene
Pile.Entity → Space.Scene
Foam.Entity → Space.Scene
```

*You see* white water around the pile, and a streak that drifts away the way the waves go. The height of a place does not
matter: foam lies on the water by itself. With a list on *Translate X* there are many piles, each with its foam, and still the
same nodes.

**What often goes wrong**

- **No foam from above.** Something wide hides it, such as a platform on the pile. Make *Width* larger than what hides it.
- **It stands still.** Nothing is wired to *Time*.
- **The boat looks like a toy.** The waves are too large. *Scale* is the longest wave in units of your scene: set this first.
- **The boat lies too deep.** *Translate Y* of a place in *Places* counts from the water, not from the ground.

**What it cannot do**

- There is **one Sea** in a scene.
- **See-through things vanish in the water** where nothing solid stands behind them: glass, a fin with soft edges. Take a picture
  with hard edges there.
- **It does not flow.** No rivers, no waterfall, no wave that breaks on a beach. A boat makes no waves: *Wake* is foam only, and always straight.

How to set the size, cut it and dive: [A sea that is cut open](INTERACTIVE-START.md#a-sea-that-is-cut-open).

## A clear thing that stays sharp

With *Blur* in **Effects**, only what is at the *Focus* is sharp. A see-through thing is a difficult one: you look at it
and through it. Without help it is as soft as what lies behind it. **Blur Clear** makes it count as a thing of its own.
For example: a jellyfish, a ghost, a leaf with soft edges cut out of a picture.

On the stage:

```text
Clear: PBRMaterial          Colour #9fdfe6, Opacity 0.45
Drop: Sphere [3D]           Radius 160
Far: Transform (SRT) [3D]   Translate X -160, Translate Y 100, Translate Z -1200
Colours: PBRMaterial        Colour #e08a3c
Post: Box [3D]              Size X 160, Size Y 1400, Size Z 160
Lens: Effects               Blur 0.8, Blur Clear on

Clear.Material → Drop.Material
Drop.Entity → Space.Scene
Far.Transform → Post.Transform
Colours.Material → Post.Material
Post.Entity → Space.Scene
Lens.Effects → Space.Effects
```

*You see* a clear ball with a sharp edge before a soft post. Switch *Blur Clear* off: the ball gets as soft as the post.

**What often goes wrong**

- **Everything is sharp.** *Blur* is 0 in a new *Effects*.
- **Everything is soft.** *Focus* 0 is the target of the camera, and your thing does not stand there.
- **The switch changes nothing.** The thing has a **GlassMaterial**. Glass does not need it: it always counts as a thing of its own.

**What it cannot do.** What you see through the thing becomes as sharp as the thing. When a large see-through pane
stands before all others, leave it off, or the whole blur is gone.

## Things and actions

This block is a ring round the puck. One turns it to a thing and taps what it does, and the piece gets the names of the
partners. For example: the people of a village, the parts of an engine, the instruments of an orchestra.

```text
Ring: Things and actions (block)
Glass: Table                       Output Table

Ring.Puck UI → Glass.Puck UI
```

*You see* it in the tab **Table**: press **Puck 1** to put the puck down. The names of four people stand round it. Turn
the puck: another one comes to the front, and below stands what this one can do. Tap it, and *Partners* has the names.

It needs no stage. What it gives are **names**, and *LookUp* makes places of them.

**What often goes wrong**

- **Nothing is chosen at the beginning.** *Thing* is empty until somebody turns or taps. So show something for this moment too.
- **An action has a small clock.** It is possible at another time, as *When* says. A tap on it still shows the partners.
- **An action is not there.** The one in front cannot do it, by the table. So no button is dead.
- **A Text shows nothing, or Point at it finds nobody.** Choose *puck 1* in *Details*. With *every puck*, *Thing* and *Action*
  have one entry for each puck. *Partners*, *From* and *To* are one list for all pucks, and work either way.

**A sentence for each action.** Write a second table, *thing | action | sentence*, into a **Relations** and set its *Side* to
*Who does it*. *Thing* goes into *Who*, *Action* into *Action*, and *Partners* gives the sentence. While no action is chosen,
*Who* must be empty, or all sentences of the thing come at once: a **Switch** does that. The block *Words that make room*
puts the sentence beside its thing.

The table, pictures and signs: [Things, and what they do with the
others](INTERACTIVE-START.md#things-and-what-they-do-with-the-others).

**What it cannot do.** It has no picture of its own of the scene, and it moves nothing there. Eight actions are the
most.

## Point at it

This block draws a ring round one thing, its name, and a thread from the puck to it. For example: the bone that is
explained, the house of a story, the star with this name.

On the stage, with the sheet. *Names*, *Places* and *Houses* are those of [LookUp](#from-a-name-to-its-place):

```text
Names: IOBox                   Kind List, List "Church, Bridge, Mill"
Church: Transform (SRT) [3D]   Translate X -450
Bridge: Transform (SRT) [3D]   Translate X 0
Mill: Transform (SRT) [3D]     Translate X 450
Places: Cons
Houses: Box [3D]               Size X 150, Size Y 150, Size Z 150
Puck: Puck                     Units Picture
Point: Point at it (block)     Thing Mill

Church.Transform → Places.Input
Bridge.Transform → Places.Input
Mill.Transform → Places.Input
Places.List → Houses.Transform
Houses.Entity → Space.Scene
Names.Output → Point.Names
Places.List → Point.Places
View.Camera → Point.Camera
Puck.At → Point.Puck At
Point.Layer → Sheet.Layers
```

*You see* a ring round the box at the right, the word *Mill*, and a thread from the puck. Write *Church* in *Thing*: the
ring goes there softly. Empty it: the ring fades away.

**What often goes wrong**

- **You see the ring and no scene,** or the scene and no ring. Both must go into *Layers* of the same sheet, *Behind* above the block.
- **The thread begins at a wrong place.** *Units* of the *Puck* must be *Picture*. Millimetres are for the table.
- **The ring is too small or too large.** *Size* is the size of the thing in units of the scene.

**What it cannot do.** It shows one thing at a time. Like every flat sign, it lies in front of everything.

## Day and night

This block moves the sun and the moon with one number, the hour, and the light and the sky go with it. For example: a
street that goes to sleep, a sundial, a garden in the evening.

On the stage. Take *Sun* and *Air* away first: this block brings its own light.

```text
Clock: IOBox                   Value 19
Soft: Glide                    Seconds 4
Light: Day and night (block)
Glow: PBRMaterial              Glow #ffb45a
Lamp: Sphere [3D]              Radius 90
Low: Transform (SRT) [3D]      Translate Y -110
Ground: Cylinder [3D]          Radius 700, Top 700, Height 20

Clock.Output → Soft.Target
Soft.Value → Light.Hour
Light.Lights → Space.Scene
Light.Sky → Space.Background
Light.Night → Glow.Glow Amount
Glow.Material → Lamp.Material
Lamp.Entity → Space.Scene
Low.Transform → Ground.Transform
Ground.Entity → Space.Scene
```

*You see* a ball on a disc in the warm light of the evening. Write 23 in *Clock*: it gets dark in four seconds, and the
ball begins to glow.

![One hour moves the sun and the moon](images/living-scenes/day.svg)

**What often goes wrong**

- **The night is as bright as the day.** There is another light in the scene. This block must be the only one.
- **From 22 to 2 it runs backwards through the whole day.** 2 is smaller than 22. Write 26: that is 2 at night, and the evening goes on.
- **It jumps.** Without a *Glide* the hour changes at once.

**What it cannot do.** The sky is one colour: no clouds, no stars, no disc of the sun. The hour of the real clock comes
from the node *LocalTime*. It does not know the seasons; set *Sunrise* and *Sunset* yourself.

## Way through scales

This block is a camera that goes from the large to the small, stop by stop. For example: from a town to a house, a door
and its lock; from a tree to a leaf; from an orchestra to one string.

On the stage:

```text
Far: Transform (SRT) [3D]         Translate X 0
Near: Transform (SRT) [3D]        Translate X 300
Tiny: Transform (SRT) [3D]        Translate X 300, Translate Y 53
Stops: Cons
Widths: IOBox                     Kind List, List "2600, 260, 12"
Field: Box [3D]                   Size X 1400, Size Y 10, Size Z 800
Stone: Box [3D]                   Size X 100, Size Y 100, Size Z 100
Seed: Sphere [3D]                 Radius 3
Way: Way through scales (block)

Far.Transform → Stops.Input
Near.Transform → Stops.Input
Tiny.Transform → Stops.Input
Stops.List → Way.Places
Widths.Output → Way.Widths
Way.Camera → Space.Camera
Near.Transform → Stone.Transform
Tiny.Transform → Seed.Transform
Field.Entity → Space.Scene
Stone.Entity → Space.Scene
Seed.Entity → Space.Scene
```

*You see* the whole field. Write 1 in *Stop*: the camera goes to the stone. Write 2: it goes on to a seed on top of it,
which you did not see before. In your piece, wire a *StepRing* or a puck to *Stop*.

**What often goes wrong**

- **It goes nowhere.** *Places* has only one stop, or *Widths* is one number. Both are lists in the same order.
- **The camera is inside a thing.** The width of the stop is smaller than the thing in its middle.
- **The first stop is 0,** not 1.

**What it cannot do.** It does not make the small things for you: at each stop there must be something that is worth
looking at. The step from one width to the next should not be larger than about 20 times, or one loses the way.

## When files are heavy

A living scene has many pictures: skies, models, small portraits. If it begins to stutter, look there first. In
**Content** a picture or a `.glb` that is larger than needed has a button **Make it fit…**. The app writes a light file
beside the original, and you can go back. How it goes, and for which files it is not possible yet: [Make a heavy file
light](INTERACTIVE-START.md#make-a-heavy-file-light).

## One village, step by step

A farmer, a miller, a baker and a smith live round a square. A puck asks who has to do with whom. Streams show it, a
messenger goes to the one who is asked, and evening comes. You begin with an empty project, and after each step there is
something new to see.

![Everything in the village hangs on two lists: names and places](images/living-scenes/village.svg)

### 1. The place

**New project**, and then:

```text
View: OrbitCamera              Distance 1700, Pitch 0.1, Target Y 40
Light: Day and night (block)   Hour 11
Space: Renderer [3D]
Wall: Screen                   Output Wall
Grass: PBRMaterial             Colour #5f7a48, Roughness 1
Low: Transform (SRT) [3D]      Translate Y -10
Ground: Cylinder [3D]          Radius 800, Top 800, Height 20

View.Camera → Space.Camera
Light.Lights → Space.Scene
Light.Sky → Space.Background
Low.Transform → Ground.Transform
Grass.Material → Ground.Material
Ground.Entity → Space.Scene
Space.Picture → Wall.Picture
```

*You see* a green disc under a blue sky.

### 2. Four houses

Four places, one below the other on the canvas, in this order:

```text
Farm: Transform (SRT) [3D]     Translate X -520, Translate Z 60
Mill: Transform (SRT) [3D]     Translate X -190, Translate Z -400
Bakery: Transform (SRT) [3D]   Translate X 260, Translate Z -380
Forge: Transform (SRT) [3D]    Translate X 520, Translate Z 100
Places: Cons
Up: Transform (SRT) [3D]       Translate Y 60
Top: Transform (SRT) [3D]      Translate Y 165, Rotate Y 45
Wood: PBRMaterial              Colour #d8c3a0
Tiles: PBRMaterial             Colour #9c4a34
Walls: Box [3D]                Size X 150, Size Y 120, Size Z 150
Roofs: Cylinder [3D]           Radius 135, Top 0, Height 90, Detail 4

Farm.Transform → Places.Input
Mill.Transform → Places.Input
Bakery.Transform → Places.Input
Forge.Transform → Places.Input
Places.List → Up.Transform In
Places.List → Top.Transform In
Up.Transform → Walls.Transform
Top.Transform → Roofs.Transform
Wood.Material → Walls.Material
Tiles.Material → Roofs.Material
Walls.Entity → Space.Scene
Roofs.Entity → Space.Scene
```

*You see* four houses with red roofs. There is one box and one roof: the list makes four of each. *Up* and *Top* are
carried by the places, so when you move *Farm*, its walls and its roof go with it.

### 3. The names

```text
Names: IOBox                 Kind List, List "Farmer, Miller, Baker, Smith"
Behind: DrawPicture          Height 1000
Sheet: Renderer [2D]
Point: Point at it (block)   Size 260, Thing Miller

Space.Picture → Behind.Picture
Behind.Layer → Sheet.Layers
Sheet.Picture → Wall.Picture
Names.Output → Point.Names
Places.List → Point.Places
View.Camera → Point.Camera
Point.Layer → Sheet.Layers
```

*You see* a ring round the mill and the word *Miller*. If the ring is at another house, the four places do not stand in
the order of the names.

### 4. The puck asks

```text
Puck: Puck                         Units Picture
Ring: Things and actions (block)
Glass: Table                       Output Table

Ring.Puck UI → Glass.Puck UI
Ring.Thing → Point.Thing
Puck.At → Point.Puck At
```

Click *Ring* and choose **puck 1** in *Details*. Its table has our four people already.

*You see* no ring at first: nobody has asked. Open the tab **Table**, press **Puck 1**, and turn it. Now the ring goes
from house to house, and a thread comes from the puck.

### 5. The streams

The same table goes to a *Relations*, and its answer becomes places:

```text
Village: IOBox          Kind Text
Who: Relations
Sends: LookUp
Gets: LookUp
Goods: ParticleSystem   Count 900, Life 4, Size 20, Width 24, Bow 0.45, Colour #ffd27a

Village.Output → Ring.Table
Village.Output → Who.Table
Ring.Thing → Who.Who
Ring.Action → Who.Action
Names.Output → Sends.Keys
Names.Output → Gets.Keys
Places.List → Sends.Values
Places.List → Gets.Values
Who.From → Sends.Look For
Who.To → Gets.Look For
Sends.Value → Goods.From
Gets.Value → Goods.To
Goods.Entity → Space.Scene
```

Write this into the *Text* of *Village*:

```text
Village.Text =
Farmer | sells to / buys from | Miller
Miller | sells to / buys from | Baker
Baker | sells to / buys from | Smith | | day
Smith | helps / asks | Farmer
Smith | helps / asks | Miller | | night
```

*You see* the streams of the one who is in front: at the Miller one comes from the farm, one goes to the bakery, and one
comes from the smith. Tap *sells to* at the puck: only the one to the bakery stays.

A stream needs about four seconds until it is whole: that is *Life*, the way of one dot. Nobody asks: no stream.

### 6. The messenger

```text
Square: Transform (SRT) [3D]   Translate Z 60
Walker: Actor                  Speed 260, Stop Short 170
Coat: PBRMaterial              Colour #2f5d8a
High: Transform (SRT) [3D]     Translate Y 55
Arms: Transform (SRT) [3D]     Translate Y 60, Translate Z 40
Body: Cylinder [3D]            Radius 34, Top 14, Height 110
Bag: Box [3D]                  Size X 36, Size Y 30, Size Z 60
Person: Group [3D]

Square.Transform → Walker.From
Point.Place → Walker.To
Point.Shown → Walker.Go
High.Transform → Body.Transform
Arms.Transform → Bag.Transform
Coat.Material → Body.Material
Body.Entity → Person.Entities
Bag.Entity → Person.Entities
Walker.Transform → Person.Transform
Person.Entity → Space.Scene
```

*You see* somebody with a bag in the middle of the square. Ask for a house: the messenger turns and goes there. Ask for
another one: it goes on to that one from where it is. Take the puck away: after a moment it comes home.

It begins in the middle for a reason. An *Actor* goes in a straight line, and from there no house stands in its way to
another one.

### 7. Evening

```text
Clock: IOBox                  Value 11
Soft: Glide                   Seconds 5
Front: Transform (SRT) [3D]   Translate Y 55, Translate Z 76
Lamps: PBRMaterial            Colour #3a3f46, Glow #ffc46b
Windows: Box [3D]             Size X 60, Size Y 46, Size Z 4

Clock.Output → Soft.Target
Soft.Value → Light.Hour
Light.When → Ring.When
Light.When → Who.When
Light.Night → Lamps.Glow Amount
Places.List → Front.Transform In
Front.Transform → Windows.Transform
Lamps.Material → Windows.Material
Windows.Entity → Space.Scene
```

*You see* the same village. Now write 22 in *Clock*: the sun goes down, the windows light up, and the table counts too.
By day the Baker sells to the Smith. At night this line sleeps, and the Smith helps the Miller.

### Try it yourself

- **Break the order.** Pull *Forge* above *Farm* on the canvas. All names stand on wrong houses. Pull it back.
- **Break a name.** Write *Millar* in *Names*. The node *LookUp* says which name is missing, and the stream to the mill is gone.
- **Let it snow** at night: a second *ParticleSystem*, with *Night* of *Light* into its *Density*.
- **Hear it.** *Arrived* of the *Walker* into *Play* of an **AudioPlayer**: a knock at the door.
- **Go closer.** Put *Way through scales* in the place of *View*: from the square to a house, to its window.

### When people come and go

A village that only answers may stay as the last visitor left it. When it tells a story, it needs a way home. Use the node
**Idle**: *Goes Idle* says that nobody has touched anything for a while, and leads each state of your Automata back to the
first one. *Goes Active* says that somebody is there again, also when the puck was never lifted. Wire it to the word that
begins the story. Then try it with both pucks: let one of them do nothing, and lift the other in the middle.

Is this one part of a larger piece, with an intro and an end? Then make it a block, and
[let an Automata play it](INTERACTIVE-YOUR-NODES.md#blocks-that-are-ready).

➡ Next: [Make your own node](INTERACTIVE-YOUR-NODES.md), when no tool does what you want.
