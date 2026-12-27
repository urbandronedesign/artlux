# ix-table

Touch points in, pucks and fingers out: `stepTable(settings, state, frame)`. No clock, no chance, no page; the contract is `ix-contracts/src/table.ts`.

## What it accepts to get wrong

- **A tap of three fingers in exactly the shape of a puck is lost.** For its first 120 ms such a tap looks the same as a puck that only touches the glass, or bounces. A puck must never tap, so nothing is told. Three fingers that stay are fingers as soon as the shape is gone. A tap of one or two of them, while the others stay, is told, about 100 ms later than usual.
- **Fingers that rest just at the limit of a puck's shape are told late**: half of them within 250 ms, the slowest after 1.9 s. While noise makes them a puck now and then, they wait.
- **Three fingers that keep the shape of a puck for 120 ms are that puck.** When the hand opens within two seconds, the puck is lifted and the fingers go on as fingers.
- **Quick taps on one spot, 50 to 150 ms apart, beside two or three fingers that came down less than a second ago**: 0.5 to 2.4 % of them are lost. When the spot completes the shape of a puck, 42 to 46 %.
- **Beside a puck of which only one foot is on the glass** (over the edge of the table), a finger exactly as far from that foot as another foot would be is taken for that foot, and is not told.
- **Two pucks that change places side by side** can be read wrongly when two feet of one and a foot of the other make exactly a puck: within 50 ms (6 of 1,600 runs with the pairs most alike), and also with longer gaps (11 of 7,200 runs over 11 pairs). It stays so until both are lifted; lifting one is not always enough.

## Three to choose from, two at once

With `atOnce` in the settings, the table knows more pucks than play. One too many is in `waiting`: no event for it, and its feet are no fingers. When one of the others is lifted, it is placed. When one of the others has no foot on the glass and a new one is recognised, the new one comes at once, for that is a quick swap. After a restart, those that played (second argument of `startTable`) have their places kept for `keepMs`.

- **A swap with two hands**, where the new puck lies there before the old one is lifted, takes the usual second: until then the old one could be a puck that the glass has lost.
- **An arm that hides all three feet of a puck just while a third one is put down** gives its place to the third one.
- **While one waits, a glass of 10 points has 1 left for fingers.** An eleventh point is not seen, or pushes another one out; the two that play stay where they are (`test/third.test.ts`).

The best three of the ten for a new project are 3, 8 and 10: 6.3 mm unlike, and a relaxed hand is taken for one of them in 0.7 of 100 (200,000 made-up hands). Beside 1 and 2, the best third one is 10.

The rule for three fingers against a puck, with its numbers, is in [scene-contract.md §6](../../plans/artlux-interactive/scene-contract.md). How often a hand is taken for a puck, before and after it (2,000 made-up hands of three fingers for each number, at 60 and at 120 Hz):

| Pucks in the project | Tap | Rest | Pull, before | Pull, now |
|---|---|---|---|---|
| 1 and 2 | 0.05, 0 % | 0.05 % | 0.30, 0.40 % | 0 % |
| 1 and 10 | | | 0.20, 0.05 % | 0 % |
| 4 and 7 (the most like a hand) | 0.10 % | 0.65, 0.70 % | 1.15, 1.45 % | 0.50, 0.65 % |

The latest finger was told after up to 862 ms, and now after 283 ms. A single tap waits no longer than before.

The ten printed pucks, and several of the rules here, come from Puck-table-POC (MIT, see `LICENSE-puck-table-poc.txt` and `src/printed.ts`).
