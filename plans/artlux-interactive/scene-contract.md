# The contract between the app and a three.js scene

> **[scene-host.md](scene-host.md) wins over this page** (2026-12-24): a scene is a module in one common 3D space, not a web page in a frame.
> **Status:** PROPOSAL, 2026-12-24. Nothing is built. Part of [ArtLux Interactive](../artlux-interactive.md) (§4.6).
> **For** whoever writes a scene, and whoever builds the app. If both respect this page, they can work apart and meet at the end.
> **Drawing:** [Who gets a touch](schematics.html#touch).

## 1. In short

- A scene is **a folder with a web page**. The app shows it on the whole table, under the panels.
- The app tells it **everything that happens**: pucks, fingers, values, the story. The scene draws.
- The scene tells the app **what the visitor did inside it**. The app decides what follows.
- **The same values must give the same scene.** (Not to the pixel: a decoration may restart elsewhere.) That is what lets a scene crash, reopen and continue.
- A scene can be written and tested **without ArtLux**, with a mouse, in a browser (§9).

## 2. The folder

```
assets/web/my-scene/
   index.html       the page
   scene.json       what it offers (§3)
   preview.jpg      the stand-in, shown while it loads or if it fails
   lib/             three.js and the rest, so it works offline
   models/ textures/ …
```

- Nothing is loaded from the Internet, unless the project allows it by name.
- The whole folder travels with the project.
- three.js is the usual choice, not an obligation: any web page that respects the contract works.

## 3. What it offers: `scene.json`

```json
{
  "contract": 1,
  "name": "My scene",
  "parameters": {
    "time":   { "type": "number", "min": 0, "max": 24, "default": 12, "loops": true, "for": "table" },
    "zoom":   { "type": "number", "min": 0, "max": 1,  "default": 0,  "for": "table" },
    "choice": { "type": "choice", "values": ["a", "b", "c"], "default": "a", "for": "puck" },
    "option": { "type": "switch", "default": false, "for": "puck" }
  },
  "events": {
    "objectTapped": { "name": "text" },
    "done": {}
  },
  "quality": 3
}
```

| Field | Meaning |
|---|---|
| `contract` | the version of this page the scene was written for. The app refuses a version it does not know, and says so. |
| `type` | `number`, `choice`, `switch`, `text`, or `list` of names or numbers (things already seen) |
| `loops` | going past the maximum returns to the minimum, like hours or an angle |
| `for` | **`table`**: one value for everybody. **`puck`**: one value per puck. |
| `events` | what the scene can send, and what comes with it |
| `quality` | how many quality levels it has (§8) |

The app reads this list, so an artist links a slider to "zoom" **by its name, without code**. A name that disappears from a new version of the scene is reported when the project opens, never ignored.

## 4. What the app sends

### Once, at the start: everything

The scene receives the complete situation in one message: every value, the pucks on the table, the current block, the size of the table, the language of each puck, the quality level, **the table's clock and seed** (so waves, chance and movements continue where they were), the time left in the block,
and what the scene asked to keep (§7).
**It must be able to draw the right picture from this message alone**, without having seen what came before.

### Then, each change

| Message | Contains | Notes |
|---|---|---|
| `puck` | number, state, x, y, angle, turns, side faced, language | §5 |
| `finger` | number, `down` / `move` / `up` / `cancel`, x, y | §6 |
| `value` | name, value, puck number if it is a puck value, who changed it | the scene's own proposals come back this way too (§7) |
| `block` | name, kind (film or live), how long the fade is | |
| `film` | which one, the puck that asked for it, time in seconds, length, playing or not | every frame while a film plays |
| `sound` | level: whole, bass, middle, treble; beat | only if the scene asks for it |
| `soundEnded` | which one | |
| `quality` | the level wanted | §8 |
| `newVisit` | | the visitors have changed: clear traces, put moved things back ([states.md §6](states.md)) |
| `state` | name of the node, its state, puck number, seconds in it | the state of a *States* node is held by the app |
| `hide`, `show` | | hidden: stop drawing, keep everything in memory |

- **Texts:** the scene also receives the texts of the content table that it uses, in every language.
- **Units:** millimetres from the top left corner of the table. Angles in degrees, clockwise, 0 towards the top edge. `turns` counts whole turns, so a dial can go past 360°. Never pixels: the same scene then works on another table.
- **Values and positions** are grouped: at most one message per frame, with the latest. **Events are never grouped or dropped**, and arrive in order.

## 5. A puck, seen by the scene

| State | What happened | What the scene does |
|---|---|---|
| `placed` | recognised, about 0.12 s after its feet touch | opens what belongs to it |
| `active` | moves, turns | follows at once |
| `lost` | its feet have vanished, perhaps under a forearm | **keeps everything**, dims a little |
| `lifted` | still absent after the wait (3 s in the demo) | closes |
| `false` | it was a hand, noticed within 2 s | removes everything quickly, without ceremony |

`false` is the one everybody forgets. Three fingers can look like a puck for a moment. So **nothing that cannot be undone may happen on `placed`**, in the scene as in the story.

## 6. A finger, seen by the scene

One place decides who receives each touch, always in this order. The first that wants it gets it, **and keeps it until it lifts**:

1. **a puck**, if the touch is one of its feet, or might be;
2. **a panel element**: button, slider, card;
3. **nobody**, in the clear band around a puck, where the hand that holds it rests;
4. **the scene**.

- A finger that starts on a slider and slides over the scene stays with the slider. A finger that starts in the scene never presses a button.
- **`cancel` means: forget this finger, do nothing.** The first foot of a puck often lands a moment before the two others, and looks like a finger until they arrive. So a scene acts on a tap **when the finger lifts**, not when it lands. It may *show* something at once, such as a ripple.
- The scene can receive as many fingers as the table has points left: four, with two pucks on a 10-point table.
- The code of a *ThreeJS* that draws a picture (spaces 2D and 3D) hears `tap` and `finger` too, in the pixels of its own picture, wherever that picture is shown on a screen ([code-node.md](code-node.md)).
- A flat picture on *Background* of the table comes after the scene: it is the lowest thing that can want a finger.

**Three fingers or a puck.** The rule is written once, in `packages/ix-table/src/index.ts`, and everything that hears fingers stands behind it:

1. Feet of pucks that are there come first.
2. Three new points are a puck only when they landed within 300 ms (`TOGETHER_MS`), fit the triangle of a puck of this project that is not on the table, and keep it. Until then they are undecided and nobody hears them.
3. No fit, or no longer rigid (2.4 mm after smoothing, or 10 mm moved, `BEGUN_MM`): fingers, told with the place and time where they landed.
4. Who has begun keeps it. A finger that was told as one is never a foot afterwards, unless it still rests young where it came down.
5. A puck that was a hand is taken back with the event for a false puck. Its fingers pan nothing until they are up.
6. Three fingers move something only after all three have moved 3 mm.
7. Fingers belong together only within *Reach*, and one gesture at a time holds a thing.
8. The points of the glass are limited: 6 stay free for two pucks, the rest are for fingers.

An undecided point is told at the latest after 250 ms (`DECIDE_MS`; measured 283 ms with one image more). One or two fingers do not wait at all.

## 7. What the scene sends

| Message | When | What the app does |
|---|---|---|
| `ready` | its first picture is drawn | replaces the stand-in |
| `event` | the visitor did something inside: an object tapped, a place reached | runs the rules that wait for it; writes it in the Events log |
| `propose` | the scene wants to change a value | applies it **unless a hand holds that value**, then sends it back as `value` |
| `output` | a live value under a name: a lamp, a list of colours or a place on a strip, a sound's volume, a point for the other screen | sends it to the lights, the sound or the other scene. At most once per frame. It can be **asleep**: the next in line then takes over. |
| `move` | a *States* node received something: which event | handles it like any word that is asked, writes it in the log, answers with `state` |
| `play` | start, change or stop a sound or a note, under a number | plays it through the room's mixer |
| `keep` | a small state worth keeping: where words were moved, items in flight | stores it with the visit, up to a small size, and gives it back after a restart. Rules cannot read it. |
| `alive` | every second, with the frame rate | knows that it runs, and how well |
| `problem` | something is missing or failed | writes it in the log, for the operator |

- **The scene proposes, the app decides.** It never changes one of the shared values by itself: it draws the value that comes back. Otherwise the slider and the picture end up disagreeing.
- **What the story needs is a variable.** If a rule must know that three objects were found, the scene sends three events and the app counts. The scene may count too, for its own drawing, from the values it receives.
- **Chance** is allowed for decoration. If the visitor could notice the difference after a restart, take it from a value.
- **Sound:** send `play`, or an event that a rule turns into a sound, and let the app play it. The app's sound goes through the room's mixer and speakers; the page's own sound goes to the computer's default output.

## 8. Speed

| Rule | Why |
|---|---|
| 60 images per second, using **half of each frame at most** (about 8 ms) | the same graphics card also plays the films |
| Everything is loaded before `ready` | loading during a visit causes a visible jerk |
| Up to **three quality levels** | the app asks for a lower one if films or table slow down, and never goes back up in the middle of a visit |
| Same memory after 1,000 visits | it runs all day, for months |

The exact budget comes from trial A1, on the real machine.

## 9. Working without the app

A small **test page** comes with the contract. It opens any scene folder in a normal browser, and gives:

- pucks to move and turn with the mouse, and fingers;
- one control per parameter, built from `scene.json`;
- buttons for the difficult moments: *puck lost*, *false puck*, *finger cancelled*, *film starts*, *reload now*;
- a list of all messages in both directions;
- frame rate and memory.

It is the POC's simulator with a new job. **It can be made before the app**, so a scene can start early. The app's own simulator then uses the same code.

## 10. When it fails

| Problem | What the visitor sees | What the app does |
|---|---|---|
| Late at the start | the stand-in | waits 20 s, then reloads |
| No `alive` for 5 s | the picture frozen, then the stand-in | reloads and sends everything again |
| Third reload in ten minutes | the stand-in, with the panels still working | stops trying, warns the operator; the story goes on |
| An event nobody expects | nothing | writes it in the log |

The panels must survive a frozen scene. This needs the scene to run apart from them, in the same window. **To prove in step A4**; if it fails, the whole table page is reloaded instead, which is slower but works.

## 11. What it may not do

- Read or write files, open windows, reach the network or the camera, unless the project allows it by name.
- Read the project, the venue or the other scenes.
- Draw controls that the story depends on. Those are panels, made in the app.

## 12. Is a scene finished?

- [ ] *Reload now*, at any moment: the same picture is back within 5 s.
- [ ] *False puck*: nothing stays on the table, and no event was sent.
- [ ] *Puck lost* then found: nothing restarted.
- [ ] *Finger cancelled*: nothing was triggered.
- [ ] Both pucks at the same time, close together, and each near a corner.
- [ ] Network cable out: everything is there.
- [ ] The graphics card is lost and comes back: `problem` is sent and the page reloads.
- [ ] One hour of the simulator playing by itself: same memory, same frame rate.

## 13. Open

1. **A scene on a projector** uses the same contract, without pucks or fingers. If the same scene is on the table *and* on a projector, they are two copies that share only the values. Is that enough? *(proposed: yes)*
2. **More than one scene per project**, for example one per chapter: each costs memory. *(proposed: allowed, with only the next one prepared)*
