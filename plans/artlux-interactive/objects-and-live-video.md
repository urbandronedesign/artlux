# Objects on the table, and live video in and out

> **Status:** 2026-12-28. Step 1 (NDI output of a screen) is built. For objects nothing is built: a trial with rendered pictures is done (§5), one with a real camera is next. **Asked for by the owner:** *recognise an object placed on the table and track it; NDI input and output; a webcam or camera input; Spout; most of this is already in ArtLux Show, so be smart*.
> Part of [ArtLux Interactive](../artlux-interactive.md). Beside it: [lidar.md](lidar.md) (people), [room.md](room.md) (outputs), [platforms.md](platforms.md).
> Signs: **[code]** read in the code for this plan · **[web]** read on the page of the maker · **[reckoned]** calculated, not measured · **[to check]** nobody has proven it · **[rendered]** measured on pictures made by the computer from real 3D scans, never with a camera.

## 1. In short

- **Camera, NDI input and Spout input are already in Interactive.** Nothing to build there but small comforts (§6).
- **NDI output of a screen is built** (28 December, step 1): a tick in Outputs, Windows only. Seen working by the owner on 28 December.
- **Spout output is missing in Show too.** It is new, and small.
- **Objects: known by their look, with no marker (way C), is what the owner wants most, so it comes first.** The best solution found: the glass says *where*, the table shows a calm disc under the thing for a moment, a webcam above takes two pictures, and the app compares them with pictures it was taught.
- **It looks good on paper:** 10 things known, 93 of 100 right, 0.3 wrong, the rest "I do not know" [rendered]. **A trial of one hour with a real webcam decides** (§5.7).
- **Two other ways stay as a net:** *feet* under the object (no camera, exact) and *a printed marker* on top.

## 2. What exists

| | In Interactive | In Show |
|---|---|---|
| Camera | node *VideoIn*, camera chosen by name; Windows, macOS, Linux | yes |
| NDI in | node *NDIReceiver*, list of senders in **Content**; Windows, macOS | yes |
| Spout in | node *SpoutReceiver*; Windows | yes |
| NDI out | **a tick on a Screen**, Windows (step 1) | yes: a tick on each output. Engine: `NdiSend`, `ndi: {name, maxW, maxH}` of an output [code: `engine/…/ndi.rs`, `runtime.rs:1018`] |
| Spout out | **no** | **no**. Only a test sender in the engine [code: `spout.rs:58`] |
| Find a marker | no | yes, for calibration: `detect_aruco` (OpenCV) [code: `native/calib/src/lib.rs`] |
| Four corners of a camera picture to a flat area | the maths is behind the door of `ix-map` | yes |
| Learn the look of a thing | no | MediaPipe is there for bodies; the same library also compares pictures (*ImageEmbedder*, Apache-2.0) [code] |
| Know a thing by three feet | **yes: the pucks** (`ix-table`), ten printed shapes | no |

## 3. Objects: the ways

| | **A. Three feet** | **B. Marker and camera** | **C. By its look** |
|---|---|---|---|
| What one does | print a small plate with three feet, put the object on it | stick a printed square on top | show the object to the camera from several sides |
| Camera | none | above the table | above the table |
| Place | about 1 mm, as a puck | some mm [reckoned] | from the glass |
| Angle | exact, all the time | exact, all the time | when it is placed, for things with a front: 0.8 degrees in the middle, 7 of 100 the wrong way round [rendered]. **Turned on the spot later: not followed** (§5.4) |
| How fast | as a puck | one or two camera pictures later [to check] | about half a second, once for each placing [reckoned] |
| How many | few: each takes 3 points of the glass | many: 50 different ones in the smallest set | 10 is comfortable, 30 possible if they do not look alike from above [rendered] |
| Light | no matter | needs light on the marker | **needs two soft lamps.** In a dim room only 3 of 10 are named [rendered] |
| How sure | proven with the pucks | a known method | it says "I do not know" far more often than a wrong name [rendered] |
| New code | little | middle | most |

**Advice: C first, because it is what is wanted, but the trial with a real camera before any code.** The node, the list of objects and the simulated table (§4) are the same for all three ways, so nothing is lost if one of them fails. **Take A for an object whose turning must steer something.**

### 3.1 What decides

1. **How many points the glass sees at once.** Many see 10. Two pucks take 6, one object 3: one finger is left. With 20 or more, A carries several objects. The app already shows this number (`glassWords`).
2. **Whether a camera can hang over the table**, high enough to see all of it (§5.5).

### 3.2 A trap that must be solved first

**Anything on an infrared table is a touch.** A plain object without feet taps the buttons under it. So an object that is known takes its touches away from the fingers, as the feet of a puck do today. For B and C: touches under a known object are not fingers, with a margin around it.

### 3.3 The size of a marker

A camera of 1920 x 1080 over a table of 1660 mm sees about 1.1 pixels for each mm. A marker has 6 squares on a side, and each needs about 5 pixels: **a marker of 35 to 40 mm** [reckoned]. A smaller one needs a 4K camera, or a camera that sees only a part.

### 3.4 Light

The table shines, the room is dark, and the picture under the object moves. For B that is fair, because the marker is on top. **An infrared lamp and a camera with an infrared filter** would see the objects and little of the picture. Others have done this over tables of screens ([LambdaTable](https://www.evl.uic.edu/research/1905)) [web]. But the touch frame works with infrared too, and the two may disturb each other: **to try on the real table before anybody buys**.

## 4. Objects: how it is built

### 4.1 One new node: *TableObject*

> A thing on the table that is no puck: a model, a stone, a cup.

| Pin | Kind | |
|---|---|---|
| `Object` (setting) | which one | from the list of the project: **Outputs**, below the table |
| **`Here`** | switch | it stands on the table |
| **`Placed`**, **`Lifted`** | event | for the Automata |
| **`At`**, **`Angle`** | point, number | in the units of the table, as of a puck |
| `Turns` (More) | number | since it was placed, over several turns |
| `Moving` (More) | switch | |
| `Near` (More) | switch | a finger is close to it |

- **Objects start events and states, as pucks do.** They drive no timeline.
- **The rule of two pucks stays.** An object is not a puck and does not count.
- **An object can hold a UI around it** as a puck does: later (§8, step 7). The page and its rules exist; what is missing is that a page may belong to something that is not puck 1, 2 or 3.
- *While* and the assistant learn it in the same step as the node.

### 4.2 Where an object is described

In the project, so that it goes along: name, picture for the list, and one or more of: **three feet** (in mm), **marker number and size**, **the taught pictures** (§5.3). Also its size and its height. The camera, its place and its lamp belong to **this PC**, as a monitor does.

- **Teach by placing:** *Add an object*, put it on the table, keep it still for two seconds. The app reads the three feet, and says when they are too much like a puck or another object (`checkShapes` does this already).
- **Print:** the app makes a sheet with markers in the right size, and says which plates are safe. A file for a 3D printer: as for the pucks, later.

### 4.3 The camera

- **One camera, several uses.** The pool that *VideoIn* uses opens a camera once for all [code: `capture.ts`].
- **Reading runs in a worker of its own**, never in the page that draws. A slow reading drops camera pictures, not pictures on the table.
- **Library: `js-aruco2`** (MIT [web], JavaScript, Windows, macOS and Linux alike, reads the markers of OpenCV from a list). **Not** Show's OpenCV: that is a 65 MB file, built for Windows. Show's `detect_aruco` stays the judge: both read the same pictures, and the results are compared.
- **Fit the camera once:** the table shows four markers in its corners for some seconds. The app finds them, and knows where each camera pixel lies. No tape measure, no clicking of corners. Shown again when somebody has bumped the camera.
- **Height:** the marker is on top of the object, so a camera that looks slantwise sees it beside its place. The height of the object corrects it.
- **Hidden by a hand:** the object stays for a moment, as a lost puck does (`keepMs`). It does not flicker off.

### 4.4 Without the table

The simulated table gets objects beside its pucks: drag, turn, lift. The recordings, the rehearsal of the chat and all tests work with them, with no camera and no glass.

## 5. Way C: known by its look

**All results here are [rendered]:** 42 real things, scanned by others, seen by a pretended webcam above a pretended table, about 4,300 pictures with noise, blur and wrong colours. A real camera will do worse. How much worse is what §5.7 finds out.

### 5.1 The solution

The hard part is not the name but **cutting the thing out** of a shining, moving picture. Over a running film even a good network that was told the place cut badly in 29 of 100 pictures. So the table helps:

| | What happens | Who |
|---|---|---|
| **1. Where** | something stands still, and no finger is near | the glass |
| **2. Cut out** | a calm disc under it, **light, then dark**. What does not change between the two pictures is the thing | table and webcam |
| **3. Which** | the dark picture becomes a row of numbers, and is compared with those of the taught pictures. Size and colour count too | a worker |
| **4. Sure?** | like enough, **and** clearly more than the second one: its name. If not: "I do not know" | a worker |
| **5. Not sure** | the piece may say *turn it a little*, and it looks once more. Then the operator can choose from the list | the piece |
| **6. After that** | the glass follows it. The camera rests. Lifted: forgotten | the glass |

- **Which network:** **DINOv2 small, 8 bit** (Apache-2.0, 24 MB), with `onnxruntime-web`, **on the processor**: 56 ms with four threads on this PC. The graphics card stays free for the piece. Nothing goes to the internet.
- **Not chosen:** DINOv3 (92 against 87 right, but its own licence with bans and a duty to show its name), MobileCLIP (its maker allows research only), YOLO (AGPL). **RF-DETR** (Apache-2.0) would find and name in one step, also over a film, but it must be trained again, on a graphics card, for each new thing. Good for a fixed show, not for a class. Judged on paper only.

### 5.2 How good

Limits set once for all rows; ten taught pictures; one picture asked. *Right / wrong* of 100, the rest is "I do not know".

| | 5 things | 10 things | 30 things, some alike |
|---|---|---|---|
| **Disc, two soft lamps (170 lux)** | 94 / 0.2 | **93 / 0.3** | 87 / 0.7 |
| Disc, dim room without lamps | 29 / 0.1 | 29 / 0.1 | 27 / 0.4 |
| Running film, no disc, a good polariser (§5.6) | 61 / 0.2 | 61 / 0.3 | 58 / 0.9 |
| Running film, no disc | 38 / 0.1 | 39 / 0.2 | 36 / 0.5 |
| A hand still on it | 3 / 0 | 3 / 0 | 3 / 0 |

- **Light counts more than the network.**
- **Nearly all wrong first choices were things that look the same from above**: bottles with the same white cap, boxes of one series. No camera solves that.
- **A thing never taught** was named in 0 of 120 placings: so less than about 2.5 in 100, not "never". But one that truly looks like a taught thing gets its name in 10 of 100.
- **Fallen on its side:** not known, unless taught so.

### 5.3 Teaching

**Table ▸ Objects ▸ Add ▸ By its look.** Put it down, wait for the disc, turn it a little, put it somewhere else: **ten times, on five places** (middle and corners). About two minutes for each thing [reckoned].

- **Several places matter more than many pictures:** ten on one spot gave 71 of 100 right, ten on five places 87. From the edge the camera sees the side of a thing.
- **The app says at once** when two things are too alike, and when a thing has no front, so that an angle means nothing.
- The taught pictures belong to the project. The camera, its settings and the two limits belong to this PC. **Teach again when lamps or camera change.**

### 5.4 What it cannot do

- **Turned on the spot:** the glass gives no angle for a plain thing. Its angle is known when it is put down, and again when it is lifted and placed, or when the piece shows the disc once more. **If turning must steer something: three feet (way A), or a puck.**
- Clear glass, mirrors, thin things that stand, two things that touch.
- Pieces without half a second of calm under the thing.

### 5.5 The sheet for the scenographer

| | |
|---|---|
| **Camera, place** | exactly above the middle of the table, looking straight down. **At least 1.40 m above the glass; 1.90 to 2.00 m is better**, and out of reach of heads |
| **It must see** | **1900 x 1070 mm** at the glass (the table is 1660 x 930). Tall things at the edge lean outwards in the picture |
| **Lens, across** | **68 degrees at 1.40 m, 53 degrees at 1.90 m** [reckoned]. None of 90 degrees or more |
| **Picture** | 1920 x 1080 at 30 a second is enough. 4K named no better, but leaves reserve |
| **By hand and fixed** | focus, exposure (1/50 or 1/100 s), gain, white balance. **Everything automatic off** |
| **Held by** | a stiff bar or the ceiling. Not the table, not a stand that people touch |
| **Cable** | USB, 5 m without a booster; longer: an active cable |
| **Light** | **two long, soft, white LED lamps, one beside each long side**, 150 to 300 lux on the glass, CRI 90 or more, *flicker-free*. At the height of the camera they hang **0.65 m or more outside the edge**, or the glass mirrors them [reckoned] |

**An ordinary colour webcam will do.** Two examples, prices of 28 December [web]:
- [OBSBOT Meet 2](https://www.obsbot.com/store/products/meet-2), 149 EUR, for about 1.40 m. The easy one: a finished webcam, its settings can be fixed by hand.
- [Waveshare IMX577 (B)](https://www.waveshare.com/imx577-12mp-usb-camera-b.htm), about 60 USD, with a 6 mm lens for about 1.90 m. A bare board: lens and box extra, and ask whether its settings can be fixed.

Still to try before buying more than one: that our app can fix these settings itself [to check].

**Please not:** anything between camera and table · a spot above the table · halogen, sun or a window beside it (infrared disturbs infrared touch glass) · show light that sweeps over the table · other lamps after teaching · cloth, foil or a second glass on the table · things that differ only on their side. **Best things:** 5 to 20 cm, matt, coloured, different from above.

### 5.6 The other eyes

- **A polarising film before the lens** (about 16 USD): a flat screen sends polarised light, so the film can make the table **black for the camera** while things stay visible. Known since [2007](https://fukuchi.org/research/tabletop/transparent-2007.pdf) [web]. **Then no disc is needed, and even turning could be followed while the film runs.** Rendered it named less (61 of 100), because the light of the film still colours the thing. *How black our table gets, only the table shows.* It is one or the other: a camera that sees no screen sees no disc. **Worth ten minutes of the trial.**
- **A depth camera** says that something is there, not what. **An infrared camera** loses the colours, and its lamp may disturb the glass. Neither.

### 5.7 The real trial: one hour, then we know

**Have:** the table and its PC; any webcam with 1920 x 1080; something to hold it 1.3 to 1.5 m above the glass; two lamps with white shades; **5 to 10 real things, and 3 more that are never taught**; a piece of polarising film; five printed markers.

1. **10 min.** Hang the camera above the middle, the lamps outside the long sides. No lamp may be seen in the black glass. Switch off everything automatic.
2. **20 min, teaching.** The table shows the page of the trial. One film for each thing, ten placings on five places, hand away each time.
3. **15 min, testing.** One film for each, ten times on other places. The three strangers too.
4. **10 min, spoiling it.** Lamps off; a hand left on it.
5. **5 min, the polariser and the markers**, with the film running.

At each thing, note what the page *Table* says: one touch, several, or none.

| Of 100 placings | Then |
|---|---|
| wrong 0 or 1, "I do not know" below 15 | **build it** |
| wrong 0 or 1, "I do not know" 15 to 40 | look at the cut-outs: light, reflections or the limit. Mend, and film again |
| wrong 2 or more | things that look alike? Take others. If not: **do not build it**, way A or B |
| the table is black with the polariser, also at the edge | plan the version without a disc |

The page for the table, the program that reads the films and the full report are kept on the owner's PC, not in git (the scans show brand names).

## 6. Live video in: what is still worth doing

1. **Choose, not type: done.** *NDIReceiver* and *SpoutReceiver* have a list of who sends now, *VideoIn* had one already. A name can still be written.
2. **One word for *Running*.** *VideoIn* has it, NDI and Spout do not. Wired, it lets a piece show something else when the sender is off. It needs a second receiver that stays open for the logic, so it comes with step 2.
3. **Syphon on macOS:** Show has it, Interactive not. Only if somebody needs it.

## 7. Live video out

**Two nodes: *NDISender* and *SpoutSender*.** One input `Picture`, a setting `Name`, and `Width`, `Height`. They stand beside *Screen*, and in **Outputs** as a row. What one can wire into a *Screen* can go there.

- **Also a tick *Send as NDI* on a Screen**, as in Show, for what a projector shows. It uses what the engine does already.
- **Only while *Send to the room* is on**, as for lamps. That switch is off at each opening, and its question names every screen that goes to the network. A second question once per PC would ask the same again, so there is none. Spout stays on this PC: no question.
- **The table:** its picture can be sent. The pages around the pucks are drawn on top by the table window and are not in it at first.
- **The assistant** may wire a sender that exists. It never adds one.

**Built** 2026-12-28. The size and the name stand on the output, not on the node. The engine draws only what is in a window [checked], so senders have a page of their own on every system: a second one of the page that draws the outputs on macOS and Linux (`packages/ix-browser`). It reads each picture back from the card and gives it to a process of its own (`src/interactive/main/feeds.worker.ts`), which sends it. The hidden page of the scenes gives its sheet to both. Counted on one PC with an RTX card, sent and received again: 1920 x 1080 gives 55 pictures a second by Spout and 30 by NDI (its limit), 3840 x 2160 about 22 to 24 by either. NDI was counted with a stand-in: the real one was not tried from this node yet.

| | Way | |
|---|---|---|
| NDI of a Screen, Windows | the engine, as in Show | **built**: at most 30 pictures a second, as large as the screen up to 1920 x 1080. It needs an open window. Still to measure: the cost with a heavy scene |
| *NDISender* without a window | the process for live pictures sends it (`native/ndi`) | **built** |
| Spout | the same process; our own small `native/spout-preview` gets a sender. Its library has one [code] | the picture goes through memory once; measured before we promise a size |
| macOS | NDI by the same process; Spout does not exist there | |
| Linux | neither, as today | |

**The engine's own code is not touched before both apps are one code** ([the plan for January](../one-code-several-apps.md)). A Spout sender in the engine, without the way through memory, comes after that.

## 8. Steps

Each one is useful alone, and comes with its page, help patch, skill and tests.

| | Step | Proven by |
|---|---|---|
| **1, built** | **NDI out by a tick on a Screen**, and the lists of §6 | tests up to what the engine is told, and **a real picture, by the owner** (28 December). Still to measure: a heavy scene, and a second PC on the network |
| **2, built** | ***NDISender*, *SpoutSender***, and *Running* on the two receivers | `tests/interactive/senders-app.cjs`: sent and received again on one PC, and every picture counted |
| **3** | **The trial with a real webcam** (§5.7), one hour, before any code. Five printed markers go along in the same films, so way B is judged too | the table of §5.7. **Stop way C here if it is bad** |
| **4** | ***TableObject*, the list of objects, objects on the simulated table** (§4): the same for all ways. **Built** 2026-12-28; a real table does not see objects before step 5 or 6 | the tests of the pucks, with objects added |
| **5** | **By its look** (way C): fit the camera, teach, name, "turn it a little", the operator's list | the films of step 3, played again by every test; then the real table |
| **6** | **Feet** (way A), teach by placing. **Markers** (way B) only if C fails or things look alike | the tests of the pucks; the films of step 3 |
| **7** | **A UI around an object** | as for the pucks |

**Order:** 2, 3 and 4 do not touch each other. 5 only after 3 and 4.

## 9. What can go wrong

| | |
|---|---|
| The glass gives an object one large touch, not three | way A fails for this glass. The pucks work there, so plates with the same feet should too [to check] |
| A plain thing gives the glass a ring, several points or none | step 3 shows it: note what the page *Table* says for each thing |
| Visitors do not like the disc | make it a part of the piece (a ring of light that greets the thing), or try the polariser (§5.6) |
| Too few points | the app says it before the evening, with the number of the glass |
| A hand looks like a plate | each new shape is measured against hands, as the ten pucks were (`HAND` in `printed.ts`) |
| The camera is moved | the four corner markers can be shown again; *TableObject* says when the camera is off |
| People in the picture | camera pictures are read and thrown away. Nothing is kept or sent, and the page says so. Recordings for tests hold hands and objects only |
| NDI fills the network | one stream of 1920 x 1080 needs a cable, not Wi-Fi. The row in Outputs says how much goes out |
| Licences | NDI's own library is free but not ours to change: as in Show. `js-aruco2` is MIT: its notice goes along. DINOv2 is Apache-2.0: the same. The ONNX copy we tried names no licence on its page: make our own from the original |

## 10. Decided by the owner, 2026-12-28

1. **1 to 3 objects at once, very different from each other.** They must still differ **from above**: the camera sees the lid, not the side.
2. **Turning an object steers nothing.** Which one it is and where it stands is enough. So way C needs no angle; *Angle* and *Turns* stay for the simulated table, and for feet or markers.
3. **A webcam and lamps may hang above the table** (§5.5).

Still open:

- **How many points does the glass see?** The app shows it on the page *Table*.
