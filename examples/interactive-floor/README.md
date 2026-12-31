# Pond: a room without a table

Water on the floor, a view across the pond on the wall. Koi swim aside, a ring and a tail follow each walker,
and three stones choose what the wall shows. No table and no puck.

| | |
|---|---|
| **Project** | this folder: open it with **ArtLux Interactive** (**Open…**, then choose this folder) |
| **Room** | two screens of 1920 x 1080, *Floor* and *Wall*. Two areas of 5.825 x 3.125 m: *Floor* (people, from `SOL`), *Wall* (touch, from `MUR`) |
| **Media** | a koi and a stone drawn by us (`assets/`), and two shaders, which need a graphics card; `make-project.mts` writes all of it again |

## What to click

1. **Controls ▸ People**: click on the floor, somebody stands there. Drag them and they walk. Set **Walk about** for a crowd.
2. Stand on a stone for half a second: it lights, and the wall changes. Rose: water lilies. Gold: the moon. Jade: fireflies.
3. Put one person on each stone: the wall shows them all.
4. **All away**: after 20 seconds the wall is quiet again.
5. **Controls ▸ Touch**: press on the picture of *Wall*. Rings open there, and a koi comes. A touch screen on the wall does the same.

## The nodes

The first page is read from top to bottom, and each group has a note: people and stones, fish, where one walks,
the floor, which picture, a hand on the wall, the wall. The pictures of the wall are one state machine,
**Wall pictures**: each state writes its number into a channel, and **Soft change** fades to it.

## Other rooms

- **One floor, side by side:** on **Mapping**, **Slices ▸ Spread…** over both screens. Wire the picture of **Floor picture**
  to *Wall* too, in place of the wall's. On **Outputs ▸ Sensor** let the area *Floor* lie on both screens, and set its width.
- **Two places:** on **Outputs ▸ Sensor** add a second area for people on the other screen, and put a second **People**
  whose **Where** names it. Feed that picture from it.

## With a real sensor

1. **Outputs ▸ Sensor**: set the **Port** of the tracking program, and see that it is heard.
2. The floor sends as `SOL`, the wall as `MUR`: both areas are set already.
3. Lay the floor exactly with **Walk the marks**; the wall is laid by numbers.
4. Take everybody off **Controls ▸ People** (**All away**), or the sensor is not heard.
5. A person counted twice: raise **Joined below** of the floor.
6. Hands on the wall come as fingers of the screen *Wall*: nothing in the piece changes.
