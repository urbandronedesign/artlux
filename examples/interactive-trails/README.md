# Trails: light that follows everybody

A trail of glowing particles behind each person on the floor and each hand on the wall, each with a colour of its own,
on a night that is nearly black. No table and no puck.

| | |
|---|---|
| **Project** | this folder: open it with **ArtLux Interactive** (**Open…**, then choose this folder) |
| **Room** | two screens of 1920 x 1080, *Floor* and *Wall*. Two areas of 5.825 x 3.125 m: *Floor* (people, from `SOL`), *Wall* (touch, from `MUR`) |
| **Media** | none: the light is drawn by the code of one node, which `make-project.mts` puts in from `trails.mjs` |

## What to click

1. **Controls ▸ People**: set **Walk about** to 5. Or click on the floor and pull somebody along.
2. **Controls ▸ Touch**: press on the picture of *Wall* and move: your mouse is a hand. The people stay on the floor.
3. Stand still: a soft glow. **All away**: the trails live to their end and fade.

## The nodes

*People on the floor* and *Hands on the wall* (**Where** *Wall*: one point for each hand) each go into the same block,
**Trails**, and each block gives the picture of its screen.

*ParticleSystem* would give its colours by chance, and one for each person ends at once when somebody leaves. So one
*ThreeJS* node in the block draws everybody: a light is written once, when it is born, and the graphics card moves it.

A colour comes from the lasting number of a person, not from their place in the list. So it stays when others leave.

## What to change

On each *Trails*: **Amount** of light, **Life** in seconds, **Size**, **Spread** (how far it drifts), **Brightness**,
and **Shift**, which moves the colours on. The floor has 0 and the wall 1, so floor and wall never share a colour.

## With a real sensor

1. **Outputs ▸ Sensor**: set the **Port** of the tracking program. The areas are set already (`SOL`, `MUR`).
2. Lay the floor exactly with **Walk the marks**.
3. **All away** on **Controls ▸ People**, or the sensor is not heard.
4. Two people who are close count as one, with one trail: lower **Joined below** of the floor.

## Not tried

No real sensor, no projector and no room. With many people at once, two of the colours can come close.
