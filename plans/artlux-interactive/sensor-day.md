# The day with the sensor: check list

For the first day in a room with a real sensor, a floor and a wall, two projectors and no table. Everything here was tried
only with made-up dots. Why each line matters: [lidar-room.md](lidar-room.md) §7. How the page works:
[INTERACTIVE-SENSORS.md](../../docs/INTERACTIVE-SENSORS.md).

Each line is a yes or a no. Write down the numbers. If a line fails, **record a take first**, then change settings.

## Bring along

- [ ] The app, packed and installed on the PC of the room. Started there once.
- [ ] Two projects: `examples/interactive-floor` and `examples/interactive-trails`, copied into a folder that can be written.
- [ ] An empty project: one screen for the floor, one for the wall. Takes go into it.
- [ ] A tape measure, tape for the floor, a phone that films at 240 images a second.
- [ ] `scripts/lidar-emitter.cjs`, to tell "the network" from "the sensor".

## 1. It is heard

- [ ] ArtLux Show is closed, or the tracking program sends to a port of its own. One port has one listener.
- [ ] **Outputs › Sensor**: port and card are chosen while the app is a window, not full screen.
- [ ] Windows asked about the firewall. The answer was *allow, private networks*.
- [ ] Messages arrive, for `SOL` and for `MUR`. Rate: ____ a second.
- [ ] Is there a third surface, `SOL_MUR`? Without it, *One picture, folded* cannot be used.
- [ ] **Two pictures** is pressed. The floor is on the floor and the wall is on the wall.
- [ ] The sizes are those of the tape measure. Floor: ____ x ____ m. Wall: ____ x ____ m.

## 2. An empty room is empty

- [ ] Nobody for 2 minutes: 0 people.
- [ ] Nobody at the wall for 2 minutes: 0 hands. A frame or a cable near the wall is a hand that never lifts.
- [ ] **Take: empty**, 1 minute.

## 3. The floor

- [ ] Projectors first: corners, slices, soft edge. **Only then** the marks.
- [ ] **Walk the marks**, all four, and *Keep*. In the middle it is off by ____ cm.
- [ ] One person stands: 1 person. Walks: still 1. If it says 2, raise **Joined below**. It works at ____ m.
- [ ] **Take: one person**, 1 minute: standing, walking slowly, walking fast.
- [ ] Two people cross, hug, part. What do the numbers do? ____
- [ ] One person stands still for a minute and keeps the number.
- [ ] A child, a bag, a wheelchair, black clothes: what do they become? ____

## 4. The wall

- [ ] A flat hand on the wall: 1 hand, at the place of the hand. Off by ____ cm at the left, ____ in the middle, ____ at the right.
- [ ] If it is off: change *Middle x*, *Middle y*, *Turn* or *Mirror* of the area. A wall has no marks.
- [ ] Two hands 20 cm apart: 2 hands.
- [ ] A tap on a large button: pressed once, not twice.
- [ ] A hand that rests for 10 seconds stays down.
- [ ] A sleeve, a shoulder, somebody who leans on the wall: what happens? ____
- [ ] Does somebody who stands close to the wall become a hand? ____
- [ ] **Take: hands**, 1 minute: taps, a long press, a wipe, two people.

## 5. The nodes

- [ ] **TrackingPicture** on the floor: the dot lies under the feet, the tail behind.
- [ ] **TrackingPicture** with *Where* = *Wall*: a dot at each hand.
- [ ] **TriggerZone**, 1 m wide: in, out, along the edge. Nothing flickers. *In After* ____ s, *Out After* ____ s.
- [ ] **TriggerZone** on the wall, for a hand.
- [ ] **Person**, *Nearest*: two people at the same distance, and the light does not jump.
- [ ] `Points` into a *Shader*, floor and wall at once: still smooth. Images a second: ____.
- [ ] Everybody who is there, at once. **Take: a crowd**, 1 minute.

## 6. Delay

- [ ] Film a foot and its dot. Images between the step and the light: ____. Divide by 240 for seconds.
- [ ] Set **Ahead** and film again. Too much, and the dot runs past somebody who stops.

## 7. It stays up

- [ ] Pull the network cable. After about a second nobody is there, no button is pressed, and the piece goes on.
- [ ] Put it back: people and hands return without a click.
- [ ] Switch the PC off and on. The show runs, and nobody touched a mouse.
- [ ] One hour without a hand on it. Then look at the log.

## Afterwards

- The takes go home. They are the best tests we can have. They stay **out of this repo**.
- The numbers go into [lidar-room.md](lidar-room.md), without the name of the place.
- Start values that were wrong (join, waits, smoothing) are changed in the code, each with a test that plays a take or
  dots like it.
