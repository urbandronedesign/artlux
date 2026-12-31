# 2026-12-31: the LiDAR room and the assistant for it

Branch `feat/interactive`, from `0564db03` on. Before this: [nodes, speed, review](2026-12-31-interactive-nodes-speed-review-session-record.md).
The plans: [the room](artlux-interactive/lidar-room.md), [the nodes](artlux-interactive/tracking-nodes.md),
[the assistant](artlux-interactive/assistant-hardening.md). For the first day with a sensor: [check list](artlux-interactive/sensor-day.md).

## In one minute

The features that ArtLux Show has for a tracked room are now in ArtLux Interactive: a floor and a wall, two Full HD outputs, no table.
**Everything was tried with made-up dots only. No real sensor, no projector, no recording from a real room.**

| Part | What there is |
|---|---|
| The door | OSC from the tracking program, in a process of its own. Port and network card belong to the PC |
| The page *Sensor* | what is heard, areas, the view from above, zones to pull, a grid, four marks to walk, takes |
| Floor and wall | two pictures (`SOL`, `MUR`), or one folded picture when the program sends `SOL_MUR` |
| Hands on the wall | fingers that press **and** points for zones, drawings and shaders |
| Category *Tracking* | *People*, *Hands*, *Person*, *TriggerZone*, *TrackingPicture* |
| Examples | *Pond* and *Trails* |
| The assistant | knows a room without a table, walks people and hands through it, refuses with the right way in the sentence |

## Decided by the owner

- Floor and wall are both tracked, 5.825 x 3.125 m each. A person on the floor is about two dots, joined below 0.80 m. On the wall one dot is one hand.
- No Augmenta in Interactive.
- What is ready in Show becomes a **ready node** here, not a recipe.
- The assistant asks before it adds a ready block. This stays.

## Taken as defaults, to be looked at

- A take is played at the desk only, never in a show.
- The tracking program and the app may run on one PC when ArtLux Show is closed (one port, one listener).
- A room with a sensor and no table has no page for a puck: it is refused, with the way to add a table.
- *Steps on the Floor* and *Somebody at the Door* left the Library: *TrackingPicture* and *TriggerZone* do it. Old projects keep them.
- Folding replaces the slices of the two screens. The corners of a screen with one slice stay.

## Faults found on the way

- **ArtLux Show:** a broken OSC packet of twenty bytes stopped the reader for seconds. Repaired in `ef70f286`. **It has to go to `dev` too.**
- A hand that rested on the wall when the sensor started was lost. Repaired, with a test.
- In the text of a scene, *Colours* was taken for *Colour*. The whole name now wins.
- A visit of the assistant took the size of one screen for a picture over two. Repaired.
- When "no hand yet" was made quiet, real faults of the sensor became quiet too. Seen in the review and repaired before the commit.

## The full test run (2026-12-31, after step A7 of the assistant)

| Check | Result |
|---|---|
| `npm run ix`, alone | 3957 tests, 0 failed |
| All walks through the app and the walk through the help, hidden, three at a time | 46 of 52 the first time. Five more when played alone. One was a fault of the test (below) |
| *Pond* and *Trails* on the graphics card | both pass. Without the card *Pond* is skipped, and counts as nothing |
| Guards of docs and invariants, types of Show | pass |
| Plugins of ArtLux Show, on a new build | pass |

- **The walk of the computed sounds** took a node away and brought it back at once. With the processor drawing, seconds lie between
  two pictures, so the sound never stopped and no new one began. The walk now waits for the end of the old one. The app was right.
- The five others fail only when three walks share the processor. Run all of them one after the other when the result must count.

## Only the room can prove

Accuracy, delay, who counts as two, bags and children, black clothes, a hand near the wall, the firewall question, an hour
without a mouse. All of it is in the [check list](artlux-interactive/sensor-day.md). **The best thing to bring back is a take.**
