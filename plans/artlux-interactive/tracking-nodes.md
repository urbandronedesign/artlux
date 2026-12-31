# The node library *Tracking*

Plan of 2026-12-31 for ArtLux Interactive. It continues [lidar-room.md](lidar-room.md): what is ready to use in ArtLux Show
for people on the floor and hands on the wall shall be a **ready node** in Interactive, in a category of its own.
Read in the code at `dda43b00`. Nothing was run. R12 (hands), R15 (lists in a *Shader*) and R11 (example *Pond*) were being
built at that time; all steps here begin after they are merged.

**In short**

- One new category, **Tracking**, with five nodes: *People* (there already), and new *Hands*, *Person*, *TriggerZone*, *TrackingPicture*.
- The new ones need **no wire to the sensor**. One setting `Where` says floor or wall, as in Show. Put it down, and it works.
- Four candidates do not become nodes, because something already does it: nearest person, person space, all / any / not, floor and wall as one. §3 says what does it, and what it gets for it.
- Six steps. The first is small and goes alone. Then four can be built side by side.

`LT` = `plugins/lidar-tracking/src`, `SH` = `plugins/shader/src`.

---

## 1. The category

It stands right behind *Input*. A category says what one wants to do; *Tracking* is the word of Show.

| Group | Nodes | |
|---|---|---|
| **Who is there** | *People* · *Hands* · *Person* | the places, as lists or one by one |
| **What they do** | *TriggerZone* | is somebody here, for how long, how many |
| **To see** | *TrackingPicture* | a finished picture of all of them |

- **About:** "Who walks there, and whose hand is on the wall".
- **Found by** (in the search, also in French): tracking, lidar, sensor, floor, wall, visitor, crowd, blob · suivi, capteur, sol, mur, visiteur, foule, main, zone.
- *People* moves here from *Input ▸ People*. That group goes, for it would be empty.
- *HitZone* **stays** in *Input ▸ Touch*: it works with every kind of point, also pucks and fingers. *Idle* stays too. Every node stands in one group only; the search finds them by the same words.
- Today 12 categories are the most (`ix-contracts/src/shelves.ts:12`), and [node-categories.md](node-categories.md) says that a 13th needs the owner's yes. The owner asked for this library on 2026-12-31, and that is taken as the yes. The limit becomes 13. Reason: a room with a sensor is a kind of piece of its own, and in *Input* its nodes would stand among pucks and boards.

---

## 2. The nodes

**The same in all of them**

- `Where` (setting): the name of an area of the room, chosen from a list. Empty: the first floor; for *Hands* the first wall.
- Places are units of the picture: from the middle, 1000 high, y down. So every drawing fits without a sum.
- The sensor is silent: nobody is there. In the studio the node says why. On stage never a word.
- First image: quiet. Who is there at the start fires nothing.
- Works with the simulated people and hands of the page *Controls*.

### 2.1 *People* · exists · S for one more output

> Tells where people are on a floor.

As it is ([lidar.md](lidar.md) §5.1), plus one output under More:

| Output | | |
|---|---|---|
| `Transforms` | list of transforms | the place of each one, turned the way they walk. For *Transform* of a shape, a model or a Group |

A transform is the same thing in 2D and in 3D here (a sheet lies on the ground: `ix-contracts/src/values.ts:16`). So one output does both: a drawing whose tip points up, or a model that looks away from the camera, walks with the person. **It stands for** Show's *Person space* outside of shaders (`SH/nodeCatalog.ts:885`).
With a `Where` that names a wall it goes on to work, as R12 makes it.

### 2.2 *Hands* · new · S

> Tells where hands are on a wall that a sensor watches.

| | Pins |
|---|---|
| Settings | `Where`; More: `Units` (Picture), `Most` (10, at most 100) |
| Outputs | `Count` · `Points` · `Ids` · `Comes` (event, with the place) · `Goes` (event, with the last place); More: `Duration` (s) · `Running` |

- **It stands for** Show's "a blob is a hand" (`LT/people.ts:57-94`, `ZonePanel.tsx:446`): nothing is joined.
- **Why a node and not only *People* with `Where`:** who looks for hands types "hands", and a hand has no direction and no walk. The code is that of *People*; only the source and the pins differ.
- **Not the same as *Touches*:** *Touches* is for pressing (down, tap, hold, together with real fingers). *Hands* is for "where are they": a light at each hand, a shader. Both texts name the other.

### 2.3 *Person* · new · M

> One person who keeps their place while others come and go. Or the nearest one.

| | Pins |
|---|---|
| Settings | `Where` · `Choose`: **Place**, Number, Nearest |
| Inputs | with *Place*: `Place` (0; a list gives several) · with *Number*: `Number` (1; or a list, such as `Ids`) · with *Nearest*: `At` (point or list, 0, 0) and `Reach` (0 = however far) |
| Outputs | `Here` (switch) · `At` (point) · `Transform` · `Comes` · `Goes`; More: `Direction` · `Speed` (m/s) · `Duration` (s) · `Number` · `Distance` (only *Nearest*, else 0) |

- **It stands for** Show's *Person* (`SH/nodeCatalog.ts:807`): "a person keeps the same index, so index 0 does not jump to somebody else when another visitor leaves".
- **That is what *People* cannot do.** There, all move up when somebody leaves. *GetSlice* on `Points` then jumps to another person.
- The place is given once for the visit and not by each node: the lowest one that is free. So *Person* 0 and *Person* 1 are never the same visitor, also when one of the nodes starts later.
- Somebody has gone: `Here` is off, all else stays at the last value, so that a light can fade out where they stood.
- *Nearest* does not hop between two who are equally near: another one must be 10 % nearer.
- `Where` may be a wall: then it is one hand, and `Direction` is 0.

### 2.4 *TriggerZone* · new · M

> A place on the floor or the wall: is somebody there, how many, and for how long?

| | Pins |
|---|---|
| Settings | `Where` · `Shape`: **Rectangle**, Circle |
| Inputs | `At` (0, 0) · `Width` (400) · `Height` (400, only Rectangle) · `Stay For` (5 s) · `Empty For` (5 s); More: `People Needed` (1) · `In After` (0.2 s) · `Out After` (0.5 s) · `Enabled` (on) |
| Outputs | `Inside` (switch) · `Count` · `Comes` (event) · `Goes` (event) · `Stays` (switch: occupied for *Stay For*) · `Long Empty` (switch: empty for *Empty For*); More: `Empty` (switch) · `Time` (s occupied) · `Empty Time` (s) |

**It stands for** all five questions of Show, on one node (`LT/zoneTriggers.ts:35`, `zones.ts:61-62,188`):

| Show asks | Here |
|---|---|
| somebody enters | `Inside`, `Comes` |
| everybody leaves | `Empty`, `Goes` |
| occupied for … s | `Stays` |
| empty for … s | `Long Empty` |
| at least … people | `People Needed` for the whole zone, or `Count` |
| only in some scenes | `Enabled`, or the zone stands in a block that a state plays |

- **As in Show:** one wait for the whole zone. Two people who hand over do not interrupt it. A zone is empty from the moment it is watched, not only after a first visitor (`zones.ts:203-210`). **Off is not empty:** with `Enabled` off all switches are off, also `Empty` and `Long Empty`, so nothing fires for a zone that nobody asks.
- **`Stays` and `Long Empty` are states, not moments.** In a state machine they go into the condition of an arrow, by a *Channel*. "Becomes true" there already means: who stood there before does not count, which is Show's rule "arm and hold" (`zoneTriggers.ts:131-146`).
- **Pulled with the mouse** on the page *Sensor*, as in Show, and drawn there with its name.
- **The same as *HitZone*?** No. *HitZone* takes any points and up to 1000 places in one node, and stays the small tool below. *TriggerZone* is one place with a name, needs no wire, and answers what a show asks. Many equal places in a row: *HitZone*.

### 2.5 *TrackingPicture* · new · L

> A finished picture of everybody: a dot for each, in a colour of its own, with a tail and an arrow for the way.

| | Pins |
|---|---|
| Settings | `Where` · `Colours`: **One for each**, One for all · `Numbers` (off) · `Arrow` (on) · size of the picture as in every source (`As the screen`) |
| Inputs | `Behind` (picture) · `Size` (40: from the middle to the edge) · `Seconds` (1.2 s of tail; 0: none) · `Colour` (white, only *One for all*); More: `Opacity` (1) · `Enabled` |
| Outputs | `Picture` |

- **It stands for** the content *Tracking* of a surface: `LT/trackingRenderer.ts`, `blobPass.ts`, `src/renderer/components/ContentEditor.tsx:377-425`. Start values as there: size 4 % of the height, tail 1.2 s.
- As there: colour by number (hue = number x 47), white arrow that shows only while somebody walks, tail that gets thin and pale.
- `Behind` takes any picture, also a film. Nothing wired: transparent, so it also lies over others.
- **Left out:** turn, mirror and the grid. In Interactive they belong to the area and to the page *Sensor*, once for all nodes.
- It is for the first minute, for a test in the room, and for LED strips. Who wants another look takes *Circle*, *Feedback* or a *Shader*.

---

## 3. What does not become a node

| Candidate | Decision | Reason |
|---|---|---|
| **NearestPerson** | *Person* with `Choose` = Nearest | same outputs, one name less. For places that are not people *Nearest* stays. For each pixel: `nearest()` in a *Shader* (R15) |
| **PersonSpace** | `Transforms` of *People*, `Transform` of *Person* | *Transform (SRT)* already moves and turns; it only lacked the place and the way in one wire. "50 ahead of them" = *Transform (SRT)* with `Transform In` from here. In a *Shader*: `local()` (R15) |
| **All / any / not over zones** | *AND*, *OR*, *NOT* | they take any number of wires already. The zone gives the "not" itself (`Empty`, `Long Empty`), so *NOT* is hardly needed. They get the search words "zones, all zones, any zone" and a help patch |
| **Floor and wall as one** (`SOL_MUR`) | an area, not a node (step T5) | it is a third surface that the tracking program sends (`LT/TrackingViz.tsx:55`): lower half floor, upper half wall. What it needs is one picture over two screens, folded at the edge. All nodes then hear it by `Where` |
| **A take as a source** | not a node now; step R8 plays it at the desk, for all nodes at once | it must stand in for the sensor, or each node would need a second input. See §9 |
| **Bodies and hands by camera** | not now | decided by the owner |
| **Augmenta** | dropped | decided by the owner |
| **Shader nodes** *Person, People count, Nearest person, Person space* | R15 | lists as inputs, and the functions `nearest`, `field`, `local`, `toward` |

---

## 4. What the new nodes replace

| Block today | | |
|---|---|---|
| *Steps on the Floor* | **leaves the Library** | *TrackingPicture* |
| *Somebody at the Door* | **leaves the Library** | *TriggerZone* |
| *How Many Are Here* | stays | words and a design, no node does that |
| *Large Buttons for a Wall* | stays | the same |

Two of the help patches get shorter with the new nodes (*nobody for so long*, *three at once*). The old way stays as a second patch at *HitZone*, for all who like to build with small nodes. No small node goes away.

---

## 5. Old projects

- Moving *People* to another category changes only the list. A project keeps `artlux/people@1`; no pin is renamed or moved.
- An added output changes nothing that is wired.
- *People* with an empty `Where` takes the first floor. **If a room has only a wall, it still takes that**, as today.
- A project that uses one of the two blocks has its own copy of it, and goes on. T6 proves it with a project made before.
- A kept visit without the places of *Person* is read; the places are given again.
- An older app opens a project with the new nodes with the usual words "is not known here".

---

## 6. Steps

| | Step | Depends on | Size | Files of its own |
|---|---|---|---|---|
| **T0** | **The ground**: category, one place for "which nodes hear the sensor", `Where` as a list, French words | R11, R12, R15 merged | S | `shelves.ts`, `french.ts`, new `ix-contracts/src/tracking.ts`, new `ix-graph/src/tracking.ts` |
| **T1** | ***Hands*, and `Transforms` of *People*** | T0 | S | `people.ts` in both packages |
| **T2** | ***Person*** | T0 | M | new `person.ts` in both; `ix-play/src/people.ts` |
| **T3** | ***TriggerZone***, also on the page *Sensor* | T0 | M | new `trigger-zone.ts` in both; `ix-canvas/src/sensor.ts`, `sensor.tsx` |
| **T4** | ***TrackingPicture*** | T0 | L | new `tracking-picture.ts` in `ix-contracts`, `ix-graph`, `ix-draw/src/two-d` |
| **T5** | **Floor and wall as one picture** | T3 (same page) | M | `ix-map/src/cut.ts`, `sensor.ts`, `sensor.tsx` |
| **T6** | **Bring it together**: Library, lesson, guide, skills, assistant, *Pond* | T1–T4 | M | `ix-blocks/src/floor.ts`, `ix-help/src/lessons.ts`, `docs/`, `ix-code/skill`, `ix-mcp`, `examples/interactive-floor` |

**Order:** T0 alone → **T1, T2, T3, T4 side by side** → T5 and T6 side by side.

**Why T0 goes first.** Today eight files ask "is there a node *People*?" by its name: the door (`renderer/hears.ts:100`), *Controls* (`ix-canvas/src/touch.ts:51,57`, `people.tsx:25`), the page *Sensor*, `check`, blocks (`ix-project/src/blocks.ts:490`), the assistant. A project with only a *TriggerZone* would hear **no sensor at all**. After T0 they all ask one list, and a new node writes one line there.

**What T1 to T4 share, line by line:** one line each in `tracking.ts` (2 x), in the group of `shelves.ts`, a block of text in `says.ts`. T0 leaves a marked place for each. Generated pages: never merge, run the generators again.

---

## 7. Proof

| | How |
|---|---|
| Same as Show | *TriggerZone* and Show's `zones.ts` get the same made-up walks: same moments of in and out, to one image. *TrackingPicture*: same colours, sizes, length of the tail |
| Only one node | each new node alone in a project, with a made emitter on 127.0.0.1: it hears it |
| The room | floor `SOL` and wall `MUR`, both 5.825 x 3.125 m, two screens of 1920 x 1080 |
| Nobody, one, 30, 100 people | no error, under 1 ms together with 30 people and 10 zones |
| Old projects | those of the repo give the same pictures and numbers |

---

## 8. Risks

| Risk | What we do |
|---|---|
| Two zones and two ways to hear hands: which one to take? | the first sentence of each says it, and names the other |
| *Hands* and *Touches* both answer one hand | meant so: one draws, one presses. The guide shows both on one wall |
| Two people close together are one | said at *TriggerZone* ("at least 3") and in the guide |
| The tracking program does not send `SOL_MUR` | T5 says so on the page; two areas go on to work |
| Four agents in `says.ts` | own marked places; one agent merges |

---

## 9. Open question for the owner

| | Question | Taken until then |
|---|---|---|
| 1 | Shall a recorded take also play **in a show**, as a clip in Show does, or only at the desk? | **Only at the desk** (R8). In a show, real people come |
