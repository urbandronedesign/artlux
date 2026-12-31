# The LiDAR room: the same as Show, two Full HD outputs, no table

Plan of 2026-12-31, for ArtLux Interactive. It builds on [lidar.md](lidar.md) and does not repeat it. What was
decided there in §14 stands. Where the code has moved on, §8 of this page corrects it.

**In short**

- Show has 41 things around LiDAR (§1). Interactive has the shared code for tracking, and most of the drawing. Missing are the door for the network, the place of the sensor in the picture, the page to watch it, zones that wait, and takes.
- A room without a table mostly works in the code. It is wrong in nine places (§2). The worst: **a show, *Idle* and the assistant do not notice people. They know only fingers and pucks.**
- How the two projectors hang changes the set-up, not the code (§3).
- 13 steps (§5). R1 to R4 do not need the node *People* and can start now, with one split in R4.

Read in the code at `e3f8a2ad`. Nothing was run for this plan: numbers marked *measured* come from lidar.md.
*People* with simulated people was not in the tree yet. It is taken as described in lidar.md §5.1.

---

## 1. What Show has, and where it goes

`LT` = `plugins/lidar-tracking/src`, `RC` = `src/renderer/components`, `S3` = `src/renderer/contexts/panels/scene3d.tsx`.
**In** = in Interactive already. **Node** = existing nodes do it. **Rn** = a step of §5. **No** = not needed, with the reason.

### The network and the settings

| # | Show | Where | Interactive |
|---|---|---|---|
| 1 | Receives OSC over UDP, on a chosen port | `src/main/transport/oscManager.ts:25-53`, `RC/Preferences.tsx:787-830` | **R1**. `OSCReceiver` exists, but takes 2,000 messages a second for each device; 30 people send 36,800 |
| 2 | Chosen network card, list of the cards of this PC, a word when the address is gone | `oscManager.ts:39,56`, `Preferences.tsx:787-830` | **R1** (rules), **R6** (page) |
| 3 | Reads areas (`specs`) and dots (`blobs`), and forgets silent ones after 1.2 s | `LT/plugin.renderer.ts:180-187`, `packages/tracking/src/blobs.ts:59,60,107` | **In** (the code), **R1** (used) |
| 4 | OSC control of the app `/artlux/…`, named senders, OSC out on the timeline | `src/renderer/services/oscController.ts`, `smOscInbox.ts`, `oscManager.ts:111` | **Node**: `OSCReceiver`, `OSCSender`. Not part of LiDAR |
| 5 | Status of the tracking plugin at the start | `LT/plugin.renderer.ts:201` | **No**: the state is on the page and on the node (R5, R6) |

### From dots to people

| # | Show | Where | Interactive |
|---|---|---|---|
| 6 | Joins the two dots of one person; the radius can be set (0.8 m) | `packages/tracking/src/people.ts:26`, `LT/people.ts:57-94`, `S3:1073-1076` | **In** (code), **R2** (kept with the area), **R6** (page) |
| 7 | For each area: "a dot is" a person or a hand | `shared/protocol.ts:1334-1346`, `LT/ZonePanel.tsx:446` | **R2** `kind`; hands work in **R12** |
| 8 | Steady numbers although the sender changes them all the time | `packages/tracking/src/people.ts:51-` | **In** (code), **R5** |
| 9 | Says "4 dots → 2 people" and the nearest pair, to find the right radius | `LT/people.ts:118-133`, `ZonePanel.tsx:278` | **R6** |
| 10 | Smoothing (0.6) and look-ahead (50 ms) | `shared/protocol.ts:1331-1333,1391-1393`, `S3:1060-1062` | **In** (code), **R2** + **R6** |
| 11 | Turn, mirror left-right, mirror up-down | `LT/trackingRenderer.ts:30-39` | **R2** (numbers), **R6** (four marks do it without thinking) |

### Zones that fire things

| # | Show | Where | Interactive |
|---|---|---|---|
| 12 | Zones on the floor, several, with a name | `LT/zones.ts:188`, `ZonePanel.tsx:514-530` | **Node** `HitZone`: the node is the zone, its name is the name |
| 13 | Draw, move and resize a zone with the mouse | `ZonePanel.tsx:331-377` | **Partly.** `Zone At`, `Width`, `Height` are numbers or lists today. **R6** adds handles on the live view |
| 14 | A person must stay 0.2 s to come in, 0.5 s away to go out; a value for all and one for each zone | `zones.ts:61-62`, `S3:1067-1068`, `ZonePanel.tsx:593` | **R3** `In After`, `Out After`. One value for all: one IOBox wired to all |
| 15 | People needed before it counts | `ZonePanel.tsx:566`, `zones.ts:114` | **Node**: `HitZone.Count` → `Threshold` |
| 16 | A zone is only on in some scenes | `zones.ts` `activeZoneIds`, `ZonePanel.tsx:505` | **Node**: a zone in a region lives as long as its state; or `HitZone.Here` |
| 17 | Triggers: comes in, goes out, occupied for, empty for, at least so many | `LT/zoneTriggers.ts:33-205` | **Node** + **R3**: `Goes In`, `Goes Out`, `Time`, `Count`. *Empty for*: `NOT` → `MonoFlop`; R9 has the patch |
| 18 | All, any, not | `zoneTriggers.ts:55` | **Node**: `AND`, `OR`, `NOT` |
| 19 | Hold a trigger until its moment comes | `zoneTriggers.ts:146` | **Node**: a transition of the state machine asks a condition as long as the state plays |
| 20 | A zone moves the show to another scene, or fires a cue | `LT/plugin.renderer.ts:169-175`, `ZoneTriggerInspector.tsx` | **Node**: the pins of `HitZone` in the condition of a transition |
| 21 | Zones by parts of the body, seen by a camera | `ZonePanel.tsx:546-553`, `plugins/mediapipe` | **No**: a camera, not LiDAR; the owner said not now |

### Pictures that follow people

| # | Show | Where | Interactive |
|---|---|---|---|
| 22 | A ready picture with a dot for each person; size, picture behind it | `LT/plugin.renderer.ts:69-76`, `src/renderer/types.ts:514-527`, `RC/ContentEditor.tsx:253-432` | **Node**: `Circle` with a list → `Renderer`. **R9** has the block |
| 23 | A colour for each number | `trackingRenderer.ts:55` | **Node**: `Ids` → colour. **R9** patch |
| 24 | A triangle for the direction | `trackingRenderer.ts:62` | **Node**: `People.Direction` + `ForEach`. **R9** patch |
| 25 | A tail like a comet, with its length in seconds | `trackingRenderer.ts:87` | **Node**: `Circle` → `Feedback`. **R9** patch |
| 26 | Numbers and grid over the picture, to adjust it | `trackingRenderer.ts:129-155` | **R6**: live view, and the grid as a test picture |
| 27 | Floor, wall or both as the source of one picture | `types.ts:514` | **R2**: an area for each; two *People* nodes into one picture |
| 28 | Shaders know the people: place, direction, speed, number, age | `plugins/shader/src/nodeCatalog.ts:826-834`, `glslLib.ts:184-268` | **Node, another way.** A `Shader` input cannot be a list. A `ThreeJS` input can: all lists of *People* go in. For a `Shader`: draw soft circles and give it that picture. **R9** has both patches |
| 29 | Lamps and LED strips light up where people are | `LT/trackingDrawable.ts:120-134` (surface is sampled) | **Node**: `LEDStrip` reads a line of a picture; `DMXLight` takes numbers |

### Several projectors

| # | Show | Where | Interactive |
|---|---|---|---|
| 30 | The windows of all projectors get the same people | `LT/plugin.renderer.ts:93-110`, `trackingProjector.ts:28-50` | **In**: Interactive sends finished pictures, not people. Nothing to do |
| 31 | One picture over two projectors, with soft edges | `src/renderer/projector`, `docs/CALIBRATION.md` | **In**: *Spread* (`packages/ix-map/src/cut.ts:199`), slices, `.mpcdi` |
| 32 | A person walks from one projector to the other | follows from 30, 31 | **R2** + **R5**: one area may have several screens |
| 33 | Find the shape of the wall with a camera | `plugins/calibration` | **No**: a program of its own; its file is read already |

### Watching

| # | Show | Where | Interactive |
|---|---|---|---|
| 34 | State, messages a second, addresses, size of each area, active dots | `LT/OscMonitor.tsx:55-255` | **R6** |
| 35 | Raw list with filter, pause, clear; for each address how often and the last value | `OscMonitor.tsx:55-255` | **R6** |
| 36 | A window of its own for the monitor and for the zones | `src/main/menu.ts:148,150`, `LT/ui.ts:27-28` | **R6**: a page of the canvas, which can be docked or stand alone |
| 37 | People, zones and numbers in the 3D view of the room | `LT/TrackingViz.tsx:27-357`, `S3:1057` | **R6**, flat and from above. **No** 3D: Interactive has no 3D view of the room |

### Takes

| # | Show | Where | Interactive |
|---|---|---|---|
| 38 | Record, stop, throw away; a shortcut and a red light | `LT/trackingRecorder.ts:22-55`, `src/renderer/services/takeRecorder.ts:185-257`, `src/renderer/shortcuts/registry.ts:63`, `RC/StatusBar.tsx:144-169` | **R8** |
| 39 | List of takes: rename, delete, how full they are over time; finds lost files | `src/renderer/contexts/panels/takes.tsx:294-328`, `src/renderer/services/orphanTakes.ts:29-40` | **R8** |
| 40 | Play a take instead of the sensor; takes lie in the project | `LT/trackingPlayback.ts:23-39`, `trackingStore.ts:19-73`, `src/main/projectFolder.ts:168,511-594` | **R8** |
| 41 | A take as a clip on the timeline; zones and takes copied to another project | `LT/plugin.renderer.ts:82-87`, `src/renderer/services/projectImport.ts:305,382,533,640` | **No** clip: a take is a tool for the desk, and in a show real people come. If wanted later, *People* gets a setting for it. Copying: zones are nodes, they go along |

**Beside LiDAR**

| Show | Where | Interactive |
|---|---|---|
| Augmenta: people from another tracker, over OSC | `plugins/augmenta/src/augmentaStore.ts:13-17,90,122` | **R13**, a second reader behind the same door. Not needed for the first room |
| Emitter for tests, a walking visitor, an example take | `scripts/lidar-emitter.cjs`, `examples/interactive-show/visitor.cjs`, `examples/lidar-tracking` | **In**: same files. R1, R8 and R11 use them |

---

## 2. A room without a table

### What works today

- No table in the room: no table window opens (`src/interactive/main/outputs.ts:118`), and a show does not wait for one (`main/stage.ts:78`).
- The size of a new picture comes from the screens first (`packages/ix-graph/src/size.ts:55`).
- Touch on a screen works without a table (`ix-contracts/src/touch.ts`).
- Films, slides, titles, light, sound, lamps, devices, sequences of states: none asks for a table.

### What still assumes one

| # | Where | What happens | Step |
|---|---|---|---|
| 1 | `main/projects.ts:19-20` | a new project always has a table and two screens | R4 |
| 2 | `ix-canvas/src/outputs.tsx:254`, `windows.tsx:102` | a table cannot be removed; nor can one be added | R4 |
| 3 | `renderer/app.tsx:87-88`, `ix-canvas/src/puck.tsx:23` | the page *Table* is open at the start and is always offered | R4 |
| 4 | `ix-canvas/src/controls.tsx:12,27-34,47` | *Controls* opens with pucks, on a table of 1660 x 930 that is not there | R4b |
| 5 | `renderer/start.tsx:42`, `starts.ts:13` | "Make pieces for a touch table"; a ready beginning wires to `table` and fails without it | R4 |
| 6 | **`renderer/presence.ts`, `renderer/stage.ts:41`** | **a show never sees a visitor. `after: visits` waits for ever, and the polite change of project cuts people off** | R7 |
| 7 | **`ix-graph/src/library.ts:266-292`** | ***Idle* says "nobody" while the floor is full** | R7 |
| 8 | `ix-contracts/src/blocks.ts:15-16` | a block cannot say that it needs people | R9 |
| 9 | `ix-mcp/src/skills.ts`, `packages/ix-code/skill/node-scenes/experience.md`, `rest.ts`, `simulate.ts:160-305`, `rehearse.ts:254-264`, `edit.ts:256-258` | the assistant thinks of pucks, looks for a way home by puck, and **makes a table when there is none** for a puck page | R10 |

Not a fault: the fallback 1660 x 930 in `renderer/visit.ts:77` and `look/main.ts:77-90`. It only gives simulated fingers a size, and nobody sees it once 3 and 4 are done.

### Blocks

- **Need a puck or a table, and say so:** Dial, Language, Things, Menu, Pointer, RoomFor, Quiz with pucks.
- **Work on a wall one can touch:** the touch blocks (after R12 also by LiDAR).
- **Work anywhere:** films, slides, titles, living picture, glow, daylight.
- **New for people:** R9.

---

## 3. Three ways to hang two projectors: one code

**One idea carries all three: an *area* has one picture, and that picture may lie on one or several screens.** The nodes see only the picture. They know no projector.

| | (a) Floor and wall | (b) Side by side, one floor | (c) Two places |
|---|---|---|---|
| Screens | 2 x 1920 x 1080 | 2 x 1920 x 1080, *Spread* | 2 x 1920 x 1080 |
| Areas | two: `Floor` (people) and `Wall` (hands, R12) | **one, with both screens** | two |
| Picture | two | one: with 10 % overlap 3648 x 1080 | two |
| *People* nodes | one | one | two, each with its own `Where` |
| At the seam | – | nothing happens: same number, same place, light stays even | – |
| From one to the other | – | the person keeps the number | the person gets a new number. The two do not know each other |

- **In (b) both screens must get the same picture**: one picture wired to both *Screen* nodes. That is how *Spread* works today. `check` warns if an area names two screens that show different pictures (R2).
- **One picture in (b) may also be higher than wide**, if the projectors hang one behind the other. *Spread* only does side by side today. Then: two slices by hand, no change of code.
- **The first room is (a)**, and its sizes are known from ArtLux Show: floor `SOL` and wall `MUR`, both 5.825 x 3.125 m, two outputs of 1920 x 1080. On the floor a person is about two dots, joined below 0.80 m. On the wall a dot is one hand and nothing is joined. The surfaces are a little wider than 16:9 (1.864 to 1.778): laid over the whole picture, a round thing is about 5 % wider than high on the floor. The four marks measure it as it is. Tests cover all three ways.

---

## 4. From the sensor to the picture

```
tracker program ──OSC/UDP──► hears (a process of its own)
   1 message = 1 number         port, card, limits
                                dots of each sender surface (metres from its middle)
                                join dots → people, steady numbers (@artlux/tracking)
                                smooth + look ahead
                                area: metres → place in the picture (four marks)
                                edge: who is outside is not there
                                      │ at most 60 lists a second, only the newest
                                      ▼
                          the visit: PlayIn.people → node People → HitZone, Circle, …
                                      │ one picture, in its own units
                                      ▼
                          each output: slice → corners / warp / .mpcdi → soft edge → projector
```

**Places.** In the picture: from the middle, 1000 high, y down, as for every drawing. The four marks are walked in the *projected* picture, so everything between picture and floor is already in them. If somebody moves a slice later, picture and marks move apart: the page says *"The picture was moved after the marks. Walk them again."*

**Order of the sums.** Join, track and smooth in metres, then into the picture. A radius of 0.8 m is then 0.8 m also in a slanted picture. `u` and `v` of the sender are not used: nobody has ever checked where their zero is. Smoothing runs on `tx / width + 0.5` and `ty / height + 0.5`, so its strength is the same as in Show.

**The edge.** Somebody is there from 0.3 m outside the picture on, and is gone at 0.5 m. Without the difference a person at the edge would come and go all the time. Both can be set (More).

**Delay**

| | ms |
|---|---|
| Sensor and its tracker program | 25–100 |
| Network, door, wait for the next image | about 20 |
| Smoothing | 20–60 |
| Image and graphics card | 16–33 |
| Projector | 15–50 |
| Look-ahead | −50 |
| **Together** | **about 50–210** |

A new person comes about 100 ms later still: the tracker first wants to see them more than once. These are estimates; only R14 measures. What we can do about it: large soft shapes around people, no thin line at the foot, look-ahead not over 100 ms (it shoots past when somebody stops).

---

## 5. The steps

Order of use for the first room. S: under 300 lines, M: up to 900, L: more, tests included. Each step leaves the tree whole, with docs and tests in the same change. Each step also has a brief for the agent that builds it; those are handed over apart.

| | Step | Depends on | Size | Main files |
|---|---|---|---|---|
| **R1** | **The door**: process, port, card, limits | – | M | new `src/interactive/main/hears.ts`, `hears.worker.ts`; `packages/tracking`; `keep.ts` |
| **R2** | **The area** as data and sums | – | M | new `ix-contracts/src/area.ts`; `edits.ts`, `document.ts`; `ix-project` |
| **R3** | ***HitZone* waits and knows who** | – | S | `ix-graph/src/zone.ts`, `ix-contracts/src/small.ts`, `says.ts` |
| **R4** | **A room without a table** (b: page *Controls*) | – (b: *People*) | M | `main/projects.ts`, `renderer/app.tsx`, `start.tsx`, `starts.ts`; `ix-canvas` |
| **R5** | **Real people in the piece**: door → area → *People* | R1, R2, *People* | M | `hears.worker.ts`, `renderer/visit.ts`, `preload` |
| **R6** | **The page *Sensor***: watch, adjust, four marks | R5 | L | new `ix-canvas/src/sensor.tsx`; `ix-map/src/tests.tsx` |
| **R7** | **People count as visitors**: show, *Idle* | *People* | S | `renderer/presence.ts`, `stage.ts`; `ix-graph/src/library.ts` |
| **R8** | **Takes**: record, play, bring in | R5, R6 | M | new `main/takes.ts`; `ix-canvas/src/sensor.tsx` |
| **R9** | **Blocks, help patches, lesson, page of the guide** | *People*, R3 | M | `ix-blocks`, `ix-help`, `docs/INTERACTIVE-SENSORS.md` |
| **R10** | **The assistant knows people** | *People*, R7, R9, T1–T4 | M | `ix-mcp` |
| **R11** | **The example** (§6) | *People*, R3, R4, R7 | S | `examples/interactive-floor/` |
| **R12** | **A wall one can touch.** Hands are fingers of the screen, and also plain points: *People* with `Where` = Wall gives them to *HitZone*, *Shader* and all others | R5, R6 | M | `main/touch.ts`, `hears.worker.ts` |
| ~~R13~~ | **Dropped 2026-12-31: the owner does not need it.** Augmenta as a second reader | R5 | S | `packages/tracking/src/augmenta.ts` |
| **R14** | **A day with the sensor** (§7) | R1–R8, R11, R12 | – | – |
| **R15** | **A Shader reads positions**: people on the floor and hands on the wall go into a shader as a list of points, as in ArtLux Show | *People* | M | `ix-code`, `ix-draw/src/shaders` |
| **T0–T6** | **The node library *Tracking***: what is ready to use in ArtLux Show is a ready node here. Its plan: [tracking-nodes.md](tracking-nodes.md) | R11, R12, R15 | L | see there |

TUIO 1.1 (lidar.md step 8) stays there as a later step. Show does not have it.

### What can run at the same time

| Wave | Together | Watch out |
|---|---|---|
| **1, now** | **R1, R2, R3, R4a** | they share no source file except the generated pages, see below. R3 and the *People* patch both write in `says.ts` and `small.ts` (other lines): merge *People* first, or R3 last |
| **2, when *People* is in** | **R5, R7, R4b, R9** | R4b changes `controls.tsx`, which *People* changes too: strictly after it. R7 changes `renderer/stage.ts`, R5 `renderer/visit.ts` |
| **3** | **R6, R11, R10** | R10 after R9 |
| **4** | **R12 first** (the wall is part of the first room), then R8 | R8 and R6 share `sensor.tsx`. R12 and R13 share `hears.worker.ts`: one after the other |

**Generated files** (`docs/INTERACTIVE-NODES.md`, the node table, the skills) will clash in every wave. Do not merge them by hand: take either side, then run the generators again.

**One place for each hand-over**, so that steps meet without talking: the message of the door is a type in `src/interactive/preload/hears.ts` (R1 writes it), the area is a type in `ix-contracts/src/area.ts` (R2 writes it), the people of an image are `PlayIn.people` (*People* writes it).

**What the steps need from *People***

1. `PlayIn.people` holds, for each area name: is it heard, and a list of `{ id, at, speed, direction, size }` in units of the picture. If the patch runs the tracker inside the visit instead, R5 moves that call into the door and keeps the type.
2. Numbers for the pins are given by the visit, from 1. The numbers of the door are only keys.
3. A recorded visit keeps `people` for each image.
4. *Simulated* and *real* are never mixed: while the page simulates, the door is not heard, and the page says so.

### Small decisions, made here

| | |
|---|---|
| **An area is part of the room**, `room.json` → `areas`, as devices are. Port and card belong to this PC, by folder | as lidar.md §6, §7 |
| **No area made yet?** Then *People* takes the first surface that sends, laid over the whole first screen | something moves in the first minute; the page says "not adjusted" |
| **Two areas may read the same surface of the sender.** Each has its own tracker | one sensor for two pictures |
| **The page is called *Sensor***, behind *Outputs ▸ Sensor*, as *Devices* is | it is used when setting up, not when playing |
| **Recording takes is built after all.** lidar.md §9 left it out | the owner wants what Show has. Only on a press, a take has no names and no pictures, only dots |

---

## 6. The example: a room without a table

`examples/interactive-floor/`, name **Pond**. Neutral subject: water with rings and fish. It plays at a desk with simulated people.

| | |
|---|---|
| **Outputs** | `Floor` 1920 x 1080 and `Wall` 1920 x 1080. No table, no puck |
| **Areas** | `Floor`, kind people, from `SOL`, on the screen *Floor*. `Wall`, kind touch, from `MUR`, on the screen *Wall*. Both 5.825 x 3.125 m |
| **On the floor** | water. A ring opens where somebody walks; the tail fades in 2 s. Fish swim aside (`MovePoints`, `PushAway`) |
| **Three stones** | each a `HitZone` with `In After` 0.5 s. Whoever stands on a stone lights it, and the wall shows the picture of that stone |
| **All three at once** | needs three people: the wall shows a fourth picture |
| **A hand on the wall** | the picture there answers where it is touched (with R12; until then with a touch screen) |
| **Nobody there for 20 s** | `Idle` with `Somebody`: the wall goes back to its quiet picture |
| **Media** | made by us, under 2 MB; pictures drawn by nodes where possible |
| **README** | what to click in *Controls* to walk; how to change it to (b) and (c); what to do with a real sensor, in 6 lines |

It proves: no table anywhere, zones, more than one person, a tail, a way home, two outputs. It opens with 0 warnings of `check`.

---

## 7. What only the room can prove

Made-up people come in the same format, but they are our idea of people.

| | Only there |
|---|---|
| 1 | Is the real accuracy good enough for a zone of 1 m? |
| 2 | Is the delay all right for a visitor? Film it with a phone at 240 images a second |
| 3 | Do numbers hold when two people pass close by, or one stands still for a minute? |
| 4 | Bags, wheelchairs, children, groups: what do they become? |
| 5 | Does Windows ask about the firewall, and is the question visible? |
| 6 | Do black clothes or a shining floor make holes? |

**Check list for the day** (about in this order; each line is one yes or no)

1. Show and other programs that listen on the port are closed. Or the tracker sends to a port of its own.
2. Page *Sensor*: port and card chosen, *before* anything is full screen. Firewall question answered.
3. Messages come. The areas have the size that you measure with a tape.
4. Nobody in the room: 0 people for 2 minutes.
5. One person: "2 dots → 1 person", standing and walking. If not: the radius.
6. Both projectors adjusted: corners, slices, soft edge. **Only then** the four marks.
7. Four marks walked. Stand on a fifth point: how many cm off? Write it down.
8. Walk over the seam, if there is one: the ring stays whole and the number stays.
9. Two people cross, hug, part. Five people. All that are there.
10. Each zone: in, out, along the edge. Nothing flickers.
11. Pull the network cable: people disappear after about a second, the piece goes on. Put it back: they return.
12. Film the delay.
13. Record three takes: empty, one person, a crowd. Take them home: they are the best test we can have.
14. Start again as on every day: PC on, show runs, nobody touches a mouse.
15. One hour without a hand on it. Look at the log.

---

## 8. Corrections to lidar.md

| lidar.md | Today |
|---|---|
| §6: one listener for *People*, touch **and** *OSCReceiver* | *OSCReceiver* has been built on its own (`src/interactive/main/talk.ts`): in the main process, at most 2,000 messages a second for each device, and on all cards once it is allowed. It stays as it is. The door is only for sensors. Both must notice when they want the same port |
| §5: nearest person waits for *MinMax* | *Nearest* exists |
| §5: *Circle* with *Soft* | *Circle* has no such pin; the node *Soft* does it |
| §5: *MovePoints* is being built, *ForEach* waits | both exist. *Queue* does not: a tail as a line waits, a tail of light does not |
| §7: `validateQuad` moves out of the camera plugin | two new small functions in `ix-contracts` instead. Show's file is not touched, and the order of its corners is another one |
| §9: no recording of takes | built in R8 |
| §12: step 3 | R1 · step 4: R2, R5, R6 · step 5: R3, R7, R9 · step 6: R8 · step 7: R12 · step 9: R14 |
| nowhere | a show and the assistant do not notice people (R7, R10); a room without a table (R4) |

---

## 9. Risks

| Risk | How bad | What we do |
|---|---|---|
| Good at the desk, bad in the room | **high** | *Like a real sensor* on in all tests; takes from Show; R14 before a date is promised |
| Several agents change the same files | high | the waves of §5; generated files are made again, never merged |
| *People* comes with another shape of `PlayIn.people` | medium | R5 is the only step that knows both sides |
| Interactive takes the port from Show on the same PC | medium | R1 looks before it opens; the other way round only the guide helps |
| Marks walked before the projectors are adjusted | medium | the page asks for the order, and warns when a slice moved later |
| Two Full HD outputs and the page *Sensor* on one graphics card | medium | the page draws at most 20 times a second, on a flat canvas |
| A person in (c) is counted in both places while crossing | low | two areas are two counts; the guide says it |
| A flood on the network | low | limits of R1, in a process of its own |
| Radius 0.8 m makes two close friends one person | low, sure to happen | said in the block and in the guide; nothing that needs an exact count |

---

## 10. Questions for the owner

Building does not wait for the answers.

| | Question | Recommended, and taken until then |
|---|---|---|
| 1 | **How do the two projectors hang**: floor and wall, side by side on one floor, or two places? | **Answered 2026-12-31: floor and wall**, sizes as in ArtLux Show (§3) |
| 2 | **Shall the wall react to hands in the first room?** | **Yes: ArtLux Show has tracking for the floor and the wall already** (2026-12-31). R12 comes before the day with the sensor |
| 3 | **Does the tracker program run on the same PC as Interactive, and is Show open there too?** | **Same PC, without Show, port 10000.** Another PC works as well: choose the network card on the page *Sensor* |
