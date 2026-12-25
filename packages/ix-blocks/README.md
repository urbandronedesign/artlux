# ix-blocks

The building blocks that come with ArtLux Interactive: Attract, Film, Slides, Object, Quiz, Menu, and small patches for the inside of a block.

- `src/` is where they are written, as readable text. `library/` is what the app reads. Never edit `library/*/patches` by hand.
- `node packages/ix-blocks/bin/write.ts` makes `library/` from `src/`. A test fails when they differ. Files in `examples/` stay as they are.
- `node packages/ix-blocks/test/look.mts <folder> [word]` draws them in a hidden window, on the processor, at 1920 × 1080 and upright. Look at the pictures: no test can say if they are beautiful.
- `npm run ix blocks` plays them.

Rules of `src/`:

- Layers lie on each other by their place on the canvas: the higher node is further behind. The layout keeps the order in which the wires are written, and stops when it cannot.
- No block asks how wide its screen is. Its Renderers have Size `As the screen`, and what must follow the screen is wired to their Width: `sheet.Width > title.Wide`, or once into *Fit the screen* and from there to many.
- Nothing is a file, nothing uses a channel, and no code nodes.
- Time comes from a Stopwatch, an LFO phase or a Timeline of the run itself, so a block that is played again begins again.
- A new version of a block: change `src/`, count up its version in `src/make.ts`, write, look, test.

## The Menu wires itself

Placed with `takeBlock`, before or after the others, a puck UI with an input `Page` joins the Logic (`packages/ix-project/src/join.ts`, `test/joins.test.ts`). It gets the State, a state for the page of its choices, a free choice with the name of each block, arrows there and back, and its place on the table. Its events go to the inputs of the same name. It only adds: a wire, an arrow or a value that is there stays, and *things to do* says what it did not find. A played block with a free number input `Turn` (`FIT.turns`) gets the Turns of the Puck node, which is added when there is none: turning the puck turns the thing. So keep the names `Turn`, `Page`, `Start`, `Back`, `Next`, `Choice n`, `Answer n` and `Puck UI`.
