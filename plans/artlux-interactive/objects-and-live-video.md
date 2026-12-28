# Objects on the table, and live video in and out

> **Status:** 2026-12-28. A plan, nothing is built. **Asked for by the owner:** *recognise an object placed on the table and track it; NDI input and output; a webcam or camera input; Spout; most of this is already in ArtLux Show, so be smart*.
> Part of [ArtLux Interactive](../artlux-interactive.md). Beside it: [lidar.md](lidar.md) (people), [room.md](room.md) (outputs), [platforms.md](platforms.md).
> Signs: **[code]** read in the code for this plan · **[web]** read on the page of the maker · **[reckoned]** calculated, not measured · **[to check]** nobody has proven it.

## 1. In short

- **Camera, NDI input and Spout input are already in Interactive.** Nothing to build there but small comforts (§5).
- **NDI output is half there.** The engine that Interactive ships can send a screen as NDI. Interactive never asks it to.
- **Spout output is missing in Show too.** It is new, and small.
- **Objects: two ways that work together.** *Feet* under the object, seen by the glass: no camera, exact. *A printed marker* on top, seen by a camera above: many objects at once.
- **Without any marker ("it knows the thing by its look") comes last**, because it is the least sure.

## 2. What exists

| | In Interactive | In Show |
|---|---|---|
| Camera | node *VideoIn*, camera chosen by name; Windows, macOS, Linux | yes |
| NDI in | node *NDIReceiver*, list of senders in **Content**; Windows, macOS | yes |
| Spout in | node *SpoutReceiver*; Windows | yes |
| NDI out | **no** | yes: a tick on each output. Engine: `NdiSend`, `ndi: {name, maxW, maxH}` of an output [code: `engine/…/ndi.rs`, `runtime.rs:1018`] |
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
| How exact | about 1 mm, as a puck | some mm [reckoned] | a cm or so; the angle is a guess |
| How fast | as a puck | one or two camera pictures later [to check] | the same |
| How many | few: each takes 3 points of the glass | many: 50 different ones in the smallest set | a handful that look unlike |
| Dark room | no matter | needs light on the marker | needs light, and suffers most |
| How sure | proven with the pucks | a known method | **often wrong** when two things look alike, or the picture under them changes |
| New code | little | middle | most |

**Advice: A first, then B. C only after a trial with the real objects.**

**A and B together are the best:** the camera says *which* object it is, the glass says *where* it stands. The camera may then be slow or shaken, and the picture still sits right.

### 3.1 What decides

1. **How many points the glass sees at once.** Many see 10. Two pucks take 6, one object 3: one finger is left. With 20 or more, A carries several objects. The app already shows this number (`glassWords`).
2. **Whether a camera can hang over the table**, high enough to see all of it.

### 3.2 A trap that must be solved first

**Anything on an infrared table is a touch.** A plain object without feet taps the buttons under it. So an object that is known takes its touches away from the fingers, as the feet of a puck do today. For B: touches under a known object are not fingers, with a margin around it.

### 3.3 The size of a marker

A camera of 1920 x 1080 over a table of 1660 mm sees about 1.1 pixels for each mm. A marker has 6 squares on a side, and each needs about 5 pixels: **a marker of 35 to 40 mm** [reckoned]. A smaller one needs a 4K camera, or a camera that sees only a part.

### 3.4 Light

The table shines, the room is dark, and the picture under the object moves. For B that is fair, because the marker is on top. **An infrared lamp and a camera with an infrared filter** would see the objects and little of the picture. Others have done this over tables of screens ([LambdaTable](https://www.evl.uic.edu/research/1905)) [web]. But the touch frame works with infrared too, and the two may disturb each other: **to try on the real table before anybody buys**.

## 4. Objects: how it is built

### 4.1 One new node: *TableObject*

> A thing on the table that is no puck: a model, a stone, a cup.

| Pin | Kind | |
|---|---|---|
| `Object` (setting) | which one | from the list of the project: **Table ▸ Objects** |
| **`Here`** | switch | it stands on the table |
| **`Placed`**, **`Lifted`** | event | for the Automata |
| **`At`**, **`Angle`** | point, number | in the units of the table, as of a puck |
| `Turned` (More) | number | since it was placed, over several turns |
| `Moving` (More) | switch | |
| `Near` (More) | switch | a finger is close to it |

- **Objects start events and states, as pucks do.** They drive no timeline.
- **The rule of two pucks stays.** An object is not a puck and does not count.
- **An object can hold a UI around it** as a puck does: later (§7, step 6). The page and its rules exist; what is missing is that a page may belong to something that is not puck 1, 2 or 3.
- *While* and the assistant learn it in the same step as the node.

### 4.2 Where an object is described

In the project, so that it goes along: name, picture for the list, and one or both of: **three feet** (in mm) or **marker number and size**. Also its size and its height. The camera, its place and its lamp belong to **this PC**, as a monitor does.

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

## 5. Live video in: what is still worth doing

1. **Choose, not type.** The nodes *NDIReceiver*, *SpoutReceiver* and *VideoIn* get a list of what is there now, in their details. The app has these lists; the text field stays for a sender that is off today.
2. **One word for *Running*.** *VideoIn* has it, NDI and Spout do not. Wired, it lets a piece show something else when the sender is off.
3. **Syphon on macOS:** Show has it, Interactive not. Only if somebody needs it.

## 6. Live video out

**Two nodes: *NDISender* and *SpoutSender*.** One input `Picture`, a setting `Name`, and `Width`, `Height`. They stand beside *Screen*, and in **Outputs** as a row. What one can wire into a *Screen* can go there.

- **Also a tick *Send as NDI* on a Screen**, as in Show, for what a projector shows. It uses what the engine does already.
- **Only while *Send to the room* is on**, as for lamps. NDI is seen by everybody in the network, so it is asked **once for each project on each PC**, as for devices. Spout stays on this PC: no question.
- **The table:** its picture can be sent. The pages around the pucks are drawn on top by the table window and are not in it at first.
- **The assistant** may wire a sender that exists. It never adds one.

| | Way | |
|---|---|---|
| NDI of a Screen, Windows | the engine, as in Show | there; at most 30 pictures a second, 1280 wide unless we ask for more [code: `outputs.rs`]. Both to be measured at 1920 x 1080, 60 a second |
| *NDISender* without a window | the engine can draw only into a window today [to check]. If so: the process for live pictures sends it (`native/ndi`: `send_create`, `send_frame` exist) | |
| Spout | the same process; our own small `native/spout-preview` gets a sender. Its library has one [code] | the picture goes through memory once; measured before we promise a size |
| macOS | NDI by the same process; Spout does not exist there | |
| Linux | neither, as today | |

**The engine's own code is not touched before both apps are one code** ([the plan for January](../one-code-several-apps.md)). A Spout sender in the engine, without the way through memory, comes after that.

## 7. Steps

Each one is useful alone, and comes with its page, help patch, skill and tests.

| | Step | Proven by |
|---|---|---|
| **1** | **NDI out by a tick on a Screen**, and the lists of §5 | a pretend NDI in the tests; then NDI Studio Monitor on another PC, by hand |
| **2** | ***NDISender*, *SpoutSender*** | sent and received again on one PC, and every picture counted |
| **3** | ***TableObject* with feet** (way A), teach by placing, objects on the simulated table | the tests of the pucks, with objects added; then **the real table** |
| **4** | **A trial of the camera, before any interface:** one camera, five markers, half an hour. Dark and light, with a film under the objects, still and moved by hand | a table of numbers: found in how many of 100 pictures, how far off, how late. **Stop here if it is bad** |
| **5** | **Markers in the app** (way B): the sheet to print, fitting the camera, both ways joined, touches under an object are no fingers | recorded camera pictures that every test plays again |
| **6** | **A UI around an object** | as for the pucks |
| **7** | **By its look** (way C): a trial with the real objects only. Learnt from 20 pictures of each | how often it says the wrong name. More than 1 in 100: we do not build it |

**Order:** 1 and 3 do not touch each other and can go side by side. 2 after 1. 5 only after 4.

## 8. What can go wrong

| | |
|---|---|
| The glass gives an object one large touch, not three | way A fails for this glass. The pucks work there, so plates with the same feet should too [to check] |
| Too few points | the app says it before the evening, with the number of the glass |
| A hand looks like a plate | each new shape is measured against hands, as the ten pucks were (`HAND` in `printed.ts`) |
| The camera is moved | the four corner markers can be shown again; *TableObject* says when the camera is off |
| People in the picture | camera pictures are read and thrown away. Nothing is kept or sent, and the page says so. Recordings for tests hold hands and objects only |
| NDI fills the network | one stream of 1920 x 1080 needs a cable, not Wi-Fi. The row in Outputs says how much goes out |
| Licences | NDI's own library is free but not ours to change: as in Show. `js-aruco2` is MIT: its notice goes along |

## 9. For the owner to decide

1. **What are the objects**, how many at once, and may a plate or a marker be stuck on them?
2. **Can a camera hang above the table?** How high?
3. **How many points does the glass see?** The app shows it on the page *Table*.
