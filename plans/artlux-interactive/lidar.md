# People on the floor, hands on the wall: LiDAR in ArtLux Interactive

> **2026-12-31:** the owner asked for the room with two Full HD outputs and no table. [lidar-room.md](lidar-room.md) has the steps now, and corrects this page in its section 8.
>
> **Status:** 2026-12-26. Step 1 (§12) is built; the rest is a plan. **Asked for by the owner:** *"in artlux show we have the lidar implementation, it can also fit in artlux interactive, can you start a plan in order to build a set of nodes"*.
> Part of [ArtLux Interactive](../artlux-interactive.md). It joins [node-gaps.md](node-gaps.md) no. 37 (`OSCReceiver`), [regions.md](regions.md) (`ForEach`), [controls.md](controls.md) and [project-and-venue.md](project-and-venue.md).
> **Drawing:** from the sensor to the picture, the nodes on the canvas and the page of the venue: made for the hand-over, outside the repo.
> Signs: **[measured]** a small trial for this plan, on one Windows PC · **[code]** read in the code · **[record]** from an earlier session · **[to check]** nobody has proven it here.

## 1. In short

- **Show reads no LiDAR.** It hears finished places of people from another program, over OSC. Interactive does the same.
- **One new node: *People*.** It gives places, ids, speed, direction, and says who came and who left.
- **Zones are the *HitZone* that exists**, with three small additions. Nearest, trail and heat map are help patches, not nodes.
- **A sensor along a wall makes fingers.** They arrive in *Touches*, so buttons and blocks work without a change.
- **Where the sensor's floor lies is set once for the venue**, by walking to four marks in the projected picture. No tape measure.
- **It works without a sensor:** simulated people, and the takes that Show has recorded.
- **The best code of Show, its tracker, moves into one package that both apps use.** Show keeps its behaviour, and that is proven with numbers.

## 2. What Show has

### 2.1 What arrives

A LiDAR measures distances, many times a second. **Another program**, the tracker, turns them into places and sends those. Show starts there.

| | |
|---|---|
| Transport | OSC 1.0 over UDP; one value in each message [code: `oscManager.ts:28`, `:60`, `:123`] |
| Port, address | the user's choice; at first off, port 10000, all network cards [code: `App.tsx:328`] |
| Size of the area | `/<area>/specs/Scalex` and `Scaley`: metres [code: `trackingStore.ts:80`] |
| Each place | `/<area>/blobs/blob<n>/` + `id`, `tx`, `ty`, `u`, `v` [code: `trackingStore.ts:81`] |
| Units | `tx`, `ty`: metres from the middle. `u`, `v`: 0 to 1, from the bottom left, up is up |
| Rate | about 61 a second |
| Somebody leaves | `id` becomes 0. Or nothing is heard for 1.2 s [code: `trackingStore.ts:134`] |
| Not in it | no size, no sign of life, no picture number, no "this image is complete" |

So one image can mix two images of the sender. That is harmless for places, but nothing may count on it.

**Specific to this one sender:** the address names, one value per message, `id` 0 for an empty place, about two dots for one person. **Not specific:** everything after that.

### 2.2 What Show does itself

| Part | What it does | File |
|---|---|---|
| **Merge** | dots nearer than 0.8 m become one person; off at first | `blobClustering.ts:26`, `people.ts:36` |
| **Tracker** | guesses where each person will be, joins the new dot to them, bridges gaps of 0.7 s, counts nobody before 4 images | `blobClustering.ts:78`–`:103` |
| **Direction** | from 0.4 m of walking, not from one image to the next | `blobClustering.ts:96` |
| **Smooth** | One-Euro filter, looks 50 ms ahead | `blobMotion.ts:38` |
| **Zones** | rectangles; 0.2 s to go in, 0.5 s to go out | `zones.ts:61` |
| **Rules** | came in, went out, there for…, empty for…, at least so many | `zoneTriggers.ts` |
| **Takes** | records the raw dots and plays them again | `trackingTake.ts:41`, `:54` |
| **Place in the room** | flip, turn, and the corners of the projector. **No calibration of the floor itself** | `trackingRenderer.ts` |

### 2.3 What is proven, and with what

| | Proven with |
|---|---|
| Address names, units and rate | **a real installation** [record: `docs/TRACKING_SYNC.md`] |
| Two dots for one person; the ids of the sender live **0.13 s** (median); a standing person jumps by up to about 1 m | **a real recording** of 34 s with 3 to 4 people [record: `plans/trigger-zone-rules.md`] |
| With the tracker: 23 ids instead of 152, and they live 3.6 s (median) | the same recording, played again |
| Zones count people, not dots | five recordings from a venue, played through the real code |
| 12 changes of state in 60 s | **the emitter only.** Both test records list the real sensor as "on site", still open |
| Direction | a made-up walk only |
| Is `v` = 0 really at the bottom? | **nobody has checked it** in a corner of a real room |
| Augmenta | **no real box, ever** |
| Camera zones, a sibling of this | not with a real visitor's hand |

**The most important lesson for Interactive: ids do not last.** An id is good for seconds, never for a whole visit. A person who stands behind another one, or leaves and returns, is a new number. No piece may be built on "person 7 has already seen this".

## 3. Other senders

| Sender | What it needs | When |
|---|---|---|
| The tracker that Show hears | a reader for the messages of §2.1 | first |
| **TUIO 1.1** | a reader for `/tuio/2Dcur` (dots) and `/tuio/2Dblb` (with size). UDP, port 3333. It has ids, speed, and says who is alive in each image: a better format than ours. [Specification](https://www.tuio.org/?specification) | second: many trackers can send it |
| Pharus | it has TUIO among its outputs ([a client that reads it](https://github.com/Playful-Interactive-Environments/UnityTrackingClient)) | comes with TUIO [to check] |
| Augmenta | Show reads `/au/…`. The maker's text also names `/object/enter`, `/object/update`, `/object/leave`. The full list of arguments was not found, so **Show's reader may be wrong for a new box** | when there is a box, or its text |
| **A raw LiDAR** (Hokuyo, RPLIDAR…) | a tracker of our own: learn the empty room, take it away, find legs or hands, join several sensors. Another plug and another language for each maker | **not in this plan** |

Why not raw: it is a product of its own. Finding people is the small part; the empty room, sunlight, and several sensors that see one person are the large part. The door of §6 stays open for it: a raw reader would give the same dots.

**Several sensors:** the tracker joins them, as at the real installation. In Interactive several *areas* can be used at once, each with its own sender. Two senders for one area: not now.

## 4. What is reused

| What | How |
|---|---|
| Merge, tracker, direction, smoothing | **move** into a new package `packages/tracking` (`@artlux/tracking`), used by both apps. Today it keeps its memory in the file (`blobClustering.ts:74`). There it gets the memory handed in and gives it back. Show keeps `blobClustering.ts` and `blobMotion.ts` as thin files with the same names, which hold that memory |
| Reading OSC | **move** `decodeMessage` and `decodePacket` there. The limits of §6 are an extra argument that Show does not pass |
| Reading a take | **move** `parse`, `serialize`, `frameAt`, `buildDensity` |
| Reading the messages of §2.1 | **move** the two patterns and `ingest`, with the memory handed in |
| Four corners to a rectangle | the maths is there: `squareToQuad`, `applyH`, already behind the door of ix-map (`packages/ix-map/src/show.js`). `validateQuad` with its clear sentences moves too |
| Zones | **not taken.** *HitZone* does it, on the canvas |
| Rules | **not taken.** They are wires: *MonoFlop*, *AND*, the Automata |
| Drawing, 3D view, projector channel | **not taken.** Here the nodes draw |
| The socket | **new**, with limits. Show's stays as it is |
| Augmenta's reader | **later**, once it is checked against a real one |

- **How we know that Show has not changed:** before the move, all recorded takes and the demo take go through the old code, and every number is kept. After it, the same numbers must come out, bit by bit. Also `npm run test:people` and `test:zone:take`.
- **Borders:** Interactive's packages reach the shared one only through a door file, as `packages/ix-show/src/show.js` does. `scripts/ix-check.cjs` gets one line for it. The rule in `verify-invariants.cjs:6718` (one caller per image) stays true for Show.
- **One thing must become time.** "4 images before somebody counts" is 50 ms at 60 a second and **300 ms at 10 a second** [measured]. Interactive gives it a time (100 ms, at least 2 images). Show keeps 4 images.

## 5. Nodes

**One new node.** The rest is a setting, a help patch or a Library block.

| Idea | Becomes | Why |
|---|---|---|
| Source | **node *People*** | nothing else can give it |
| Zone, door, step | ***HitZone*** + three additions | two nodes for one thing would only raise the question which one to take |
| Occupied? How long? | *HitZone*: `Inside`, and new `Time` | |
| Nearest person | help patch: *Distance* with a list → *MinMax* (gaps no. 29) | |
| Trail in light | help patch: *Circle* → *Feedback* | *Feedback* exists |
| Trail as a line | help patch: *Queue* (gaps no. 31) → *Line*, in a *ForEach* with `Key` = `Ids` | waits for both |
| Heat map | help patch: *Circle* with *Soft* → *Feedback* → *MapColour* | all exist. It forgets when the piece starts again; a map of a whole day is another thing |
| Things that step aside | *MovePoints* with a list of places | another agent builds it now |
| One drawing for each person | *Circle* with a list; later *ForEach* | |
| Nobody is there | *Idle*: new More input `Somebody` (switch) | today it hears only hands on the table |
| Calibrated place | the *area* of the venue (§7), not a node | an author in a studio cannot know it |
| Any other sensor | *OSCReceiver*, gaps no. 37 | the same door (§6) |

### 5.1 *People*

> The people on a floor, as a sensor sees them. Without a sensor, use the simulated ones on the page Controls.

| Pin | Kind | |
|---|---|---|
| `Where` (setting) | text | which area. At first: the first one |
| `Units` (setting, More) | choice | *Picture* (at first): from the middle, 1000 high, y down, as every drawing. *Millimetres*: from the middle of the area |
| `Most` (setting, More) | number | 30 at first, 100 at most. The oldest stay |
| **`Count`** | number | how many are there |
| **`Points`** | list of points | where they are |
| **`Ids`** | list of numbers | a number for each, in the order of `Points`. For the `Key` of a *ForEach* |
| **`Entered`** | event | somebody new; carries the place |
| **`Left`** | event | somebody has gone; carries the last place |
| `Speed` (More) | list | metres a second, whatever the picture |
| `Direction` (More) | list | degrees, 0 is up, clockwise, as in *Distance*. Standing: the last one |
| `Duration` (More) | list | seconds since they came |
| `Size` (More) | list | how wide, in the same unit as `Points`. A sender that does not tell: 0 |
| `Running` (More) | switch | is the sensor heard? |

**Rules**

1. **Order: who came first is first.** When somebody leaves, the others move up. All lists have the same order and length.
2. **The number stays with the person as long as the tracker holds them.** Numbers begin at 1 in each visit and are never used twice in it.
3. **Nobody there:** empty lists, `Count` 0. **Nothing heard for 1.2 s:** the same, `Running` off, and `Left` fires for each. No picture may hang on a dead sensor.
4. **The first image is quiet:** who is there at the start fires no `Entered`, as for everything else.
5. **People are no pucks and no hands.** They start nothing by themselves.
6. **Missing sensor:** in the studio a sign on the node, in words. On stage never a word.

### 5.2 *HitZone*: three additions, all in More

| Pin | Why |
|---|---|
| `Ids` (list) | the margin remembers a person **by their place in the list** (`packages/ix-graph/src/zone.ts`). When the first person leaves, all move up, and the margin holds the wrong one. With `Ids` it follows the person. Without a wire: as today |
| `In After`, `Out After` (s, 0 at first) | a sensor flickers. Show uses 0.2 s and 0.5 s |
| `Time` (list, s) | how long the zone has had somebody in it |

At 0 and without a wire every old project gives the same numbers. The test is that the present tests of *HitZone* pass unchanged. Its words say "a puck or a finger on the table"; "or people on a floor" is added.

## 6. The door for messages

One listener for *People*, for areas with touch, and for *OSCReceiver*. It is a process of its own, like the one for live pictures (`src/interactive/main/feeds.ts`): a flood can then slow down itself, not the picture.

| Rule | |
|---|---|
| **Closed** until a running piece needs it, and closed again after | as camera and microphone |
| **Where it listens** | `This PC` at first (127.0.0.1). Another network card is chosen by its name. "All cards" is not offered |
| **Kept where** | card and port belong to this PC, never to the project |
| **It never sends** | there is no code for it in this process |
| **From whom** | More: only from this address |
| **Limits** | a packet up to 8 KB; bundles in bundles up to 4; 60,000 messages a second, then it drops them and says so; 16 areas; 256 dots in each; only addresses that somebody asked for |
| **Values** | not a number, or farther than 1.5 times the area: dropped. A size of the area under 0.1 m or over 100 m: dropped |
| **It stops** | started again after 1, 2, 5 s…; `Running` is off meanwhile |

**Is 60,000 enough?** The format of §2.1 is wordy [measured, emitter to 127.0.0.1]:

| | Messages a second | Processor, of one core |
|---|---|---|
| 2 dots in each of 2 areas | 1,450 | 1.5 % |
| 4 people as two dots, 2 areas | 5,060 | 1.9 % |
| 30 people as two dots, 2 areas | 36,800 | 9.4 % |

### Two apps on one port: a trap

Show and Interactive on the same PC, same port [measured on Windows]:

| First app | Second app | What happens |
|---|---|---|
| shares the port (Show does) | shares it too | **both open without an error, the first gets everything, the second nothing** |
| all cards (Show, at first) | one card, even when it does not share | **the second takes everything. Show goes silent, without a word** |
| one card | the same card, does not share | a clear error |

So Interactive never shares. **Before it opens, it tries the port on all cards for a moment**, then opens the chosen card. In the trial this finds both kinds of Show. Then it says: *"Another program on this PC already listens on port 10000. Close it there, or let the sensor send to another port."*

The short try on all cards may itself bring up the firewall question, even for `This PC` [to check, step 3]. If so, the try is left out for `This PC` and the page says what to look for.

What is left: when Show opens **after** Interactive, Show gets nothing and does not know. We cannot fix that without changing Show, so the usage page says it: *one port for each app; let the tracker send twice.*

### Firewall

Listening on `This PC` should ask nothing. For a network card Windows asks once, at the first start, and **behind a full-screen picture nobody sees that question** [to check on a clean PC, step 3]. So the port is opened first from the page of the venue, never first on stage. macOS and Linux: the same code; to be tried there.

## 7. Where the places are: the *area*

An **area** is a part of the real room that a sensor looks at. It has a name, such as *Floor*.

| | Belongs to | File |
|---|---|---|
| *People* listens to the area `Floor` | the project | the graph |
| name, size, four corners, on which screen it lies, people or touch | **the venue** | `room.json`, new list `areas`; kept with a saved mapping |
| card, port, only from | **this PC** | the app's own settings |
| people of one visit | nobody | memory only |

**Units.** The sensor speaks in metres. A drawing speaks in units of its picture: 1000 high, from the middle, y down. **The area changes one into the other, so the author never sees a metre.** `Points` go straight into a *Circle*. The table stays in mm; *HitZone* only wants the same unit on both sides.

### Setting it up: four marks

1. Choose the screen that the floor projector shows. The app shows four marks **in that picture**, so through its mapping, corners and slices.
2. One person stands on mark 1 for two seconds. The app takes the middle of what it saw. Then marks 2, 3 and 4.
3. The page says how good it is: *"Walk around. The ring should be under your feet."* A ring follows.

This gives origin, turn, mirror, size and a slanted sensor at once. Nobody measures anything, and it does not matter how the projector is mapped, because the marks go the same way as the picture.

**How exact** [measured: calculated, a floor of 6 × 4 m, 500 tries each]:

| Each mark missed by | Marks in the corners: worst place on the floor | Marks 1 m inside |
|---|---|---|
| 5 cm | 5 cm (rarely over 8) | 11 cm (rarely over 16) |
| 10 cm | 11 cm (rarely over 16) | 22 cm (rarely over 35) |
| 20 cm | 23 cm (rarely over 32) | 46 cm (rarely over 82) |

So **the marks lie as near to the corners as one can stand**. Bad corners (crossed, in one line, too small) are refused in words.

**Without a projector on it**, or from a plan: write width, height, turn, mirror. Same page, second tab.

**The projector moves:** the marks were walked in the picture, so they are walked again. The page says so when the mapping is newer than the area.

**Shadow:** a projector from the front throws the visitor's shadow on their own feet. The guide says: draw ahead of them or around them, not under them.

## 8. A wall one can touch

A LiDAR that looks flat along a wall, or over a table without touch, sees hands as dots. **An area can be *People* or *Touch*.** *Touch* goes the way of real fingers:

> dots → four marks → `ScreenFinger` (`packages/ix-contracts/src/table.ts`) → *Touches*, *Touchable*, *TouchGesture*, every block

`src/interactive/main/touch.ts` gives each finger a number that is used once, and exactly one `up` or `cancel`. That stays the only place that does it.

| | Pucks and fingers of the table | Hands of a sensor |
|---|---|---|
| Who decides what it is | `ix-table`, by the feet of the puck | nobody: **every dot is a hand, never a puck** |
| Where they arrive | *Touches*, `Where` = Table | *Touches*, `Where` = that screen |
| Lost by the sensor | the hand is `cancel` | the same: **`cancel`, not `up`**, unless it was clearly lifted |

**Three things differ from glass, and must be built:**

1. **Another tracker setting.** For people a gap of 0.7 s is bridged. With that a tap of 0.2 s would last 0.9 s, and a tap must be shorter than 0.5 s: **no button would ever fire.** For hands: no merging, seen after 2 images, gone after 0.1 s.
2. **A larger tremble.** A tap may move 10 mm on the table. One common LiDAR is given with [±40 mm](https://store.clearpathrobotics.com/products/hokuyo-ust-10lx). The area knows its real size, so a tap there may move 60 mm.
3. **Nobody sees pressing.** The sensor sees a hand near the wall, a sleeve, a bag. Buttons on such a wall are large (15 cm and more), and nothing that cannot be undone hangs on one touch.

**Two sensors on one PC:** a floor with people and a wall with touch are two areas. That works from the start. One sensor that sends both in one plane: two areas, each with its part of it.

**Not now:** hands of a sensor over a table that also has pucks. There a puck and the hand that holds it are one dot.

## 9. Without a sensor

| | |
|---|---|
| **Simulated people** | page Controls, third kind beside Pucks and Touch: ***People***. Click: a person. Pull: they walk. `Walk about`: 1 to 30 go by themselves. `Like a real sensor`: tremble, gaps, new ids. **This switch matters most:** without it everything works on the desk and fails on site |
| **A take from Show** | `.lblob` holds the raw dots, so it goes through the same tracker. File → bring in, then play it on that page. It is read as a foreign file: size limit 50 MB, every number checked |
| **A visit that is recorded** | gets one more kind of entry, `{ t, people }`, beside touch and screens (`packages/ix-puck/src/sim.ts`). It holds the people **after** tracker and marks, so it plays the same on any PC. Old recordings open as before |
| **A take made here** | not at first. Show can do it |

**Where the people enter the visit:** `PlayIn` (`packages/ix-contracts/src/play.ts`) gets `people?`, beside `screens` and `av`. A node never asks a sensor. The tracker runs in the process of the door, so a visit that is played again needs no tracker.

## 10. When it goes wrong

| | What happens |
|---|---|
| 0 people | empty lists; blocks show their quiet state |
| 1 person | as two dots: merged. The tracker keeps one number |
| 30 people | *People* stops at `Most`. Close together they melt: **30 people on 8 × 5 m were counted as 23** [measured, made-up walk, merging at 0.8 m]. A crowd meter says "about" |
| Somebody stands still | they stay. The place trembles; smoothing and `Margin` hold it. The tracker of the sender may take them for furniture after some time: a setting there |
| The dot jumps by 1 m | faster than 4 m/s is cut off. In the picture they glide |
| New id for the same person | inside 0.7 s and 1.5 m the tracker joins them. After that: `Left`, then `Entered`. **`Entered` never starts something that must run once in a visit** |
| Two people cross | they may swap their numbers. A trail may jump over |
| Suitcase, pram, dog | a person |
| Sensor off | §5.1 rule 3 |

Time for the tracker itself: 30 people take **0.02 ms** an image, 0.06 ms in the slowest hundredth [measured].

### Delay, from foot to light

| | ms | |
|---|---|---|
| The sensor turns | 25–100 | 40 to 10 turns a second, by model ([one](https://www.hokuyo-aut.jp/search/single.php?serial=167), [another](https://www.slamtec.com/en/Lidar/S2)) |
| Its tracker and the network | about 20 | estimate |
| Our smoothing | 20–60 | estimate; can be set |
| One image, then the card | 16–33 | |
| The projector | 15–50 | estimate; "game mode" helps |
| **Together** | **about 100–260** | at a walk that is 10 to 35 cm behind the foot |
| Looking ahead | −50 | as Show does; more makes it swing at each turn |

So: a soft light around a person is fine, a sharp ring under a foot will always lag. **Somebody new waits another 100 ms** until they count.

### Privacy

Only places on a floor, no picture, no face. The numbers are not kept from one visit to the next. Nothing is written to disk unless somebody presses Record. The summary of a day says how many, never who, and never a path.

## 11. Blocks, help, assistant

| | |
|---|---|
| **Library blocks** | ***Steps on the Floor***: the floor answers around each person · ***Somebody at the Door***: starts a film when somebody comes, and is quiet for some time · ***How Many Are Here***: a crowd meter with 3 levels · ***Large Buttons for a Wall*** |
| **Help patches** | *People* · places as circles · nearest person · trail of light · heat map · people push the grass aside · a zone with `In After` |
| **Lesson** | "The floor follows you": circles, then a zone, then a film. With simulated people only |
| **Docs** | new page `docs/INTERACTIVE-SENSORS.md` (usage) with the setup on site; `docs/INTERACTIVE-NODES.md` is generated |
| **Search words** | lidar, laser, radar, tracking, tracker, blob, floor, people, person, visitor, crowd, body, presence, footsteps, augmenta, tuio, pharus, hokuyo, rplidar → *People*. *Touches* gets: lidar wall, wall touch. Augmenta is found with a sentence that says it is not read yet |
| **Assistant** | `simulate` and `see` learn: *walk in, walk to, stand, leave*, with a name for each. `check` warns: `Entered` starts something that must run once; a *HitZone* gets *People* without `Ids`; a drawing needs more than `Most` |
| **Blocks need** | `NEEDS` in `packages/ix-contracts/src/blocks.ts` gets `people` |

The assistant never opens a port and never sees an address. Those are of this PC, not of the project.

## 12. Build steps

After each step the tree is whole, and docs and tests are in the same change.

| | Step | Where | Size | Proof |
|---|---|---|---|---|
| 1 | **The shared package.** Merge, tracker, smoothing, OSC, takes; Show's files become thin | new `packages/tracking`; `plugins/lidar-tracking`; `src/main/transport/oscManager.ts`; `ix-check.cjs` | **M** | the numbers of all takes before and after are the same (the venue's recordings are not in the repo: they must be on the PC that does it); `test:people`, `test:zone:take`, `npm run verify` |
| 2 | ***People* with simulated people.** Node, facts, page Controls, recording, words, help | `ix-contracts` (new `people.ts`, `play.ts`), `ix-graph`, `ix-play`, `ix-puck`, `ix-canvas`, `ix-help`, `ix-mcp` | **L** | order and ids; 0, 1, 30, 100; first image quiet; a recorded visit plays the same; old saves open |
| 3 | **The door.** Process, limits, card and port, signs in words | `src/interactive/main` (new `hears.ts`, `hears.worker.ts`), app settings | **M** | emitter on 127.0.0.1, free port; flood, broken packets, bundles in bundles, port taken in all three ways, process killed. By hand: the firewall question on a clean PC |
| 4 | **The area.** `room.json`, four marks, numbers, saved with the mapping | `ix-contracts/document.ts`, `ix-project`, `ix-room`, `ix-canvas` (page Outputs), `src/interactive` | **L** | turned, mirrored, slanted, bad corners; marks through corners and slices; an old room opens |
| 5 | ***HitZone* and *Idle* additions, blocks, lesson** | `ix-contracts/small.ts`, `ix-graph/zone.ts`, `ix-blocks`, `ix-help` | **M** | all old tests unchanged; the first person leaves and the margin holds the right one |
| 6 | **Takes from Show** | `ix-files`, page Controls | **S** | demo take; a damaged one; one of 51 MB |
| 7 | **A wall one can touch** | `src/interactive/main/touch.ts`, the door, the area | **M** | tap, hold, swipe with tremble and gaps; exactly one `up` or `cancel`; blocks without a change |
| 8 | **TUIO 1.1** | `packages/tracking` | **S** | messages of the specification; lost packets; a repeated one |
| 9 | **A day with a real sensor** | — | — | corners, `v`, ids, delay with a camera, a standing person, a crowd, the firewall |

**The first useful moment is after step 2:** one can build and show a floor piece on the desk. Steps 1 to 5 make a floor in a venue. 6, 7 and 8 can go in any order.

### Step 1 as it was built (2026-12-26)

`packages/tracking` (`@artlux/tracking`): pure, no memory of its own, no clock. **The caller makes the state and hands it in, with `now` in ms.** Show's files keep their names and exports, and hold Show's state.

| File | What step 2 and later call | Was in |
|---|---|---|
| `blobs.ts` | `newBlobStore()`, `ingest(store, address, value, now)`, `isTrackingAddress(address)`, `snapshot(store, now)`, `applySnapshot(store, snap, now)`, `getActiveBlobs(store, surface?)`, `getActiveEntries(store)`, `screenUV(blob)` | `trackingStore.ts` |
| `people.ts` | `newPeopleState()`, `clusterAndTrack(state, snap, radiusM, now)`, `resetPeopleTracking(state)`, `clusterBlobs(blobs, radiusM)`, `clusterSnapshot(snap, radiusM)` | `blobClustering.ts` |
| `motion.ts` | `newMotionState()`, `configureMotion(state, { smoothing, predictMs, ttl })`, `ingestMotion(state, entries, now)`, `tickMotion(state, now)`, `resetMotion(state)` | `blobMotion.ts` |
| `take.ts` | `parse(bytes)`, `serialize(take)`, `frameAt(take, seconds)`, `buildDensity(frames, bins?)` | `trackingTake.ts` |
| `osc.ts` | `decodePacket(buffer, out)`, `decodeMessage(buffer)` | `oscManager.ts` |

**For simulated people (step 2):** make a `TrackingSnapshot` of the dots in each image → `clusterAndTrack` with a state of the visit's own → `id`, `tx`, `ty`, `vx`, `vy`, `heading` (radians, 0 is right, counter-clockwise), `headingValid`, `bornAt`. One call for each image and state. A new visit: a new state, so numbers begin at 1.

**Proof.** `npm run test:tracking` runs Show's own files and compares every number bit by bit with `packages/tracking/test/numbers.json`, which the old code wrote before the move: 81 runs, 111 million numbers (the one take of the repo; 18 made-up walks in 4 settings; 914 packets, most of them broken). Also part of `npm run ix`; exact on x64 processors only.
**Not proven: the recordings of the real venue.** They are not on this PC. Where they are, `node packages/tracking/test/numbers.ts --old <take.lblob> …` puts the old code (out of git) beside today's; nothing of them is written. **To do before Show is released with this.**

**Left for the step that needs it**, because step 1 changes nothing:

| | Step |
|---|---|
| "100 ms, at least 2 images" instead of 4 images; the settings for hands (§8) | 2, 7: an argument that Show does not pass |
| The limits of §6 for `decodePacket` and `ingest` | 3: the same |
| `validateQuad` (`plugins/mediapipe/src/poseAreaMath.ts`) | 4 |
| The door file and its line in `DOORS` of `scripts/ix-check.cjs`; until then no TypeScript of an `ix-*` package may import `@artlux/tracking`. `src/interactive` is not looked at by that check | 2 |

### Step 2 as it was built (2026-12-31)

*People* (`ix-contracts/src/people.ts`, `ix-graph/src/people.ts`) with simulated people (`ix-puck/src/floor.ts`) on the page *Controls*, third kind *People*.
A floor of 6.4 by 3.6 m at first, to be set on the page: 12.8 by 3.6 for two projectors. The six rules of §5.1 hold. No table and no puck is needed.

- **The door** is `ix-puck/src/track.js`: merge, tracker and smoothing of `packages/tracking`. `clusterAndTrack` takes one more argument that Show does not pass: a person after 2 images and 100 ms.
- **The visit gives the numbers** (`ix-play/src/people.ts`), not the tracker: 1, 2, 3 in each visit, the same for all nodes, and a restart goes on after the last one. So a sensor only has to say who is the same.
- **The entry** is `ix-puck/src/seen.ts`: a `PeopleSource` is asked once for each image and gives `{ snap: TrackingSnapshot | null }`, the snapshot of `packages/tracking`: raw dots, areas by name. `createSim({ sensor })` takes one; the simulated floor (`sim.floor.look`) is another. `snap: null` is a silent sensor, an area without dots is an empty room, `undefined` is no sensor. The merging distance, the smoothing and the look ahead may come with it.
- **`PlayIn.people`** holds areas by name. Empty: this room has no sensor, and the node says so. Absent: nobody can tell. Step 3 only gives `sensor` to `createSim`.
- **Rule 4, one word more:** nobody *Entered* either when a sensor is heard for the first time after the start.
- A script of the assistant says `{"person": "ana", "at": […]}` and `{"take": "ana"}`, and a rehearsal lets two people come.

**Left out, for the step that needs it:** the setting `Where` (there is one area until step 4) and the output `Size` (nobody tells it before step 3). *HitZone* and *Idle* are step 5.
**Seen while it was built:** when a person who stands still is lost, the tracker lets them walk on for up to 0.7 s, once by 0.9 m. Show does the same.
**Large recordings:** 30 people make a kept visit larger by 3.6 MB each minute. Before long takes are made with a real sensor, that must get smaller.

**What waits for others**

| | |
|---|---|
| The touch work that runs now | step 7 changes the same files: only after it is finished. Step 2 changes `ix-contracts` and the page Controls: begin when they are quiet |
| *MovePoints* with places | the help patch "people push the grass" |
| *ForEach* | trail as a line, one block for each person. **Nothing in steps 1 to 5 waits for it** |
| *MinMax*, *Queue* | nearest person, trail as a line |
| *OSCReceiver* | can come right after step 3; it is then small |

## 13. Risks

| Risk | How bad | What we do |
|---|---|---|
| It works with the simulator and not in the room | **high** | `Like a real sensor` is on in every test; real takes; step 9 before anybody promises a date |
| Show changes by accident in step 1 | high | numbers first, then the move. A difference stops the step |
| Pieces that trust an id for a whole visit | high | the text of `Ids` says it; `check` warns |
| Touch on a wall feels bad: delay, sleeves | medium | after the floor; large buttons; said in the guide |
| Only one sender is known for real | medium | the readers are small and apart |
| Two apps on one port | medium | §6; one half stays and is written in the guide |
| Real people are fewer in the count than in the room | medium | said in the block; the radius can be set in the area |
| macOS, Linux | low | nothing here is only for Windows; not tried |

## 14. Decided by the owner, 2026-12-26

1. **Sender first:** the tracker program that Show already hears. No date yet for a day with a real sensor (step 9); steps 1 to 6 need none.
2. **Receiving from the network: yes, limited** as in §6: off until a node needs it, one card, one port, never sending.
3. **Show's tracking code moves into one package for both apps.** Show must give the same numbers on all takes before and after; a difference stops the step.
4. **Floor first, then the wall.** Building starts when the touch work is finished.
