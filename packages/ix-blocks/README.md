# ix-blocks

The building blocks that come with ArtLux Interactive, and small patches for the inside of a block.

| Shelf | Blocks | Written in |
|---|---|---|
| Welcome | Attract, Title, Somebody at the Door | `tell.ts`, `pages.ts`, `floor.ts` |
| Tell | Film, Slides, Story | `tell.ts`, `pages.ts` |
| Explore | Object, Model Viewer, Before and after, Through time, Point at it, Way through scales, Streams between names, Light on the partners, Tap a thing, Words that make room, Room for the puck, Who comes next, Steps on the Floor | `explore.ts`, `viewer.ts`, `compare.ts`, `years.ts`, `scene.ts`, `links.ts`, `floor.ts` |
| Play | Quiz, Quiz from a table, Pairs, Into the right place, Scores, Find them all | `play.ts`, `from-table.ts`, `pairs.ts`, `into-place.ts`, `scores.ts`, `find.ts` |
| Mood | Living pattern, Light mood, Day and night, How Many Are Here | `mood.ts`, `scene.ts`, `floor.ts` |
| Controls | Menu, Dial, Language, Things and actions, Large Buttons for a Wall | `controls.ts`, `around.ts`, `floor.ts` |
| Patches | the small ones | `patches.ts`, `around.ts` |

- `src/` is where they are written, as readable text. `library/` is what the app reads. Never edit `library/*/patches` by hand.
- `node packages/ix-blocks/bin/write.ts` makes `library/` from `src/`. A test fails when they differ. Files in `examples/` stay as they are.
- `node packages/ix-blocks/test/look.mts <folder> [word]` draws them in a hidden window, on the processor, at 1920 × 1080 and upright. Look at the pictures: no test can say if they are beautiful. Where a shot names touches, a finger is put on the drawn picture, and the right node must hear it.
- `npm run ix blocks` plays them.

Rules of `src/`:

- Layers lie on each other by their place on the canvas: the higher node is further behind. The layout keeps the order in which the wires are written, and stops when it cannot.
- No block asks how wide its screen is. Its Renderers have Size `As the screen`, and what must follow the screen is wired to their Width: `sheet.Width > title.Wide`, or once into *Fit the screen* and from there to many.
- Nothing is a file, and no code nodes. A table comes in by an input `Table`, a folder of pictures by an input `Folder` (kind `content`): these names give the right list in *Details*. Wire them to `Other File` of a *TableFile* or `Other Folder` of a *PictureFolder*. Only *Dial* uses a channel, because its ring needs one: `block(…, channels)` puts it on the card, and each copy in a project gets its own.
- `LinearSpread` leaves half a step free at both ends. For places from end to end, make its Width n / (n - 1) times as wide.
- What one moves with a finger or a puck is `touch-across` and `value-one-moves` in `compare.ts`. A picture on which places are marked is `still-picture` in `find.ts`: it is never cut, so no place is lost on an upright screen.
- Time comes from a Stopwatch, an LFO phase or a Timeline of the run itself, so a block that is played again begins again.
- A new version of a block: change `src/`, count up its version in `src/make.ts`, write, look, test.

## A puck UI wires itself

Each one, so also *Dial* and *Language*, goes to the Table when nothing has its page yet. The first is for every puck, the second for puck 2; a third gets none, and *things to do* says so.

Placed with `takeBlock`, before or after the others, a puck UI with an input `Page` joins the Logic (`packages/ix-project/src/join.ts`, `test/joins.test.ts`). It gets the State, a state for the page of its choices, a free choice with the name of each block, and arrows there and back. Its events go to the inputs of the same name. It only adds: a wire, an arrow or a value that is there stays, and *things to do* says what it did not find. A played block with a free number input `Turn` (`FIT.turns`) gets the Turns of the Puck node, which is added when there is none: turning the puck turns the thing. Not so when turning already means something on that page, as with a Dial. So keep the names `Turn`, `Page`, `Start`, `Back`, `Next`, `Choice n`, `Answer n` and `Puck UI`.
