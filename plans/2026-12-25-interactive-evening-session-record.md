# ArtLux Interactive, evening of 2026-12-25

What was built this evening, what is proven, what is not, and how to go on. Branch `feat/interactive`. Start here, then [status.md](artlux-interactive/status.md).

## 1. What there is now

| Part | State | Usage page |
|---|---|---|
| **Mapping**: own context (key G), slices of any shape (rectangle, polygon, free, ellipse, cut along a line), holes, each bent on its own; mappings saved by name, exported and imported with their calibration file | built, reviewed twice, repaired | [slices](../docs/INTERACTIVE-SLICES.md) |
| **Show control**: several projects without a restart, hours, other projects on other days, first and last day, closed days; remote page for phones, tablets and the browser of the PC; goes on by itself after a crash | built, reviewed three times, repaired | [show](../docs/INTERACTIVE-SHOW.md) |
| **Chat**: finds the language model on the local network and connects by itself; proposals with *Accept* and one undo; sees pictures of what it made; designs pucks | built, reviewed, repaired | [chat](../docs/INTERACTIVE-CHAT.md) |
| **A schedule from a list**, by the chat or any MCP client | built; 13 of 13 lists right with the real model | [schedule](../docs/INTERACTIVE-SCHEDULE.md) |
| *Dial* turned by the puck (a choice on the node); a *Button* inside a block lies on the table and can be pressed | built, own tests, no review by a second person | [nodes](../docs/INTERACTIVE-NODES.md) |
| **40 big tasks** that measure whether a whole piece can be made by chat, with judges in code: `tests/interactive/chat-goal/` | built; each judge proven with right and wrong solutions | its README |

## 2. The goal of the chat, in the owner's words

*"learn and correct, the goal is to build a complete experience using the chat, new nodes, assemble complex 2D and 3D scenes, build complex logic etc."*

Measured with the real model (a Qwen of 35 B on an A6000 PRO), always one request at a time:

| Test | Result |
|---|---|
| Twenty small wishes on an example piece | 15 at the first try, 18 of 20 within three; 9 s on average |
| Five wishes from an empty project | 5 of 5, undo and save right |
| Round 1, 19 big tasks | 6 wholly right, mean 68 % |
| Round 2, the ten hardest | 7 of 10 (4 at the first answer); **whole experiences 0 of 3** |
| Museum, and the game for two, once more | 18 %; the game was not measured |
| Hidden tasks, never seen before, first answer only, 8 of 20 run | **2 of 8 right, mean 66 %**: new nodes 89 %, scenes 88 %, logic 67 %, whole experiences 19 % |

The hidden run stopped where its time ended, in an order fixed before. Not run: ha3 to ha5, hb3 to hb5, hc3 to hc5, hd3 to hd5. The page that shows the model its picture was repaired twice while the run went on, so hb2, hc2 and hd2 may have met a mix of versions. Its failures have not been looked at. With two tasks in each group, the averages are only a hint.

So: good for building step by step, **not yet for a whole experience in one go**.

What helped was never a longer instruction, but a better tool: a fault that says what is wrong and what would be right; the model sees its own picture; a recipe for each kind of logic; "one sees NOTHING" instead of a remark.

## 3. Decided this evening

- The show file differs from ArtLux Show in one point: a single date holds until the next hour comes, not for 8 days.
- *Remove* of a phone makes a new PIN; a printed code is then no longer valid.
- Black by an hour empties the table, *Blackout* leaves it on.
- A save removes only files that the open project really took in.
- *Turn* and *Flip* on a shape turn its outline too.
- The chat asks for one OK for each machine before the first wish, because pictures of the piece leave the PC. Connecting itself asks nothing.
- A machine is its address, its name, and whether it wants a password. If one of them changes, it is another machine.
- Code of a model runs in a closed frame of another origin, before and after *Accept*.

## 4. The last checks, on the state that was committed

- 21 of 21 walks through the app pass. Two of them (`app`, `studio`) failed first, while several ran at the same time, and passed alone.
- `npm run ix`: package borders and types are right. One test failed in the full run, `packages/ix-files/test/library.test.ts` ("they do not pile up", it counts on 50 ms); alone it passes, three times out of three. It needs a test that does not depend on the speed of the PC.
- `packages/ix-scene/test/try.cjs` passes in 95 s. The page that tries a scene now has 30 s to open instead of 10.
- `verify:invariants`, `verify:color`, `verify:docs` and the types of Show and Interactive pass.
- Copies of two real projects open without errors, and their project files stay as they were. One of them, with a heavy 3D scene, shows a black table when the processor draws (as in all hidden tests) and the right picture on the graphics card; the version before did the same. The black is without a message: worth a look.

## 4b. Not proven

- A real phone or tablet, Wi-Fi, the question of the Windows firewall, a locked screen. The remote was tested in a hidden browser against the real app.
- Real projectors, displays, lamps, table and pucks; the native engine in a show; a power cut.
- macOS and Linux beyond what CI does; a packaged app.
- The size and feel of puck interfaces designed by the chat.
- Whether what the chat makes is beautiful: the judges cannot tell.

## 5. Known limits

- Remote and chat speak plain http on the local network. Whoever listens on the Wi-Fi can copy a phone's access; a machine that copies address, name and password question still gets the password.
- A scene that uses a film, font or model gets the whole file, and can read what is stored in it, such as a place or a date.
- *Curve* with more than four pulled points: straight sides can bow by up to about 11 px of 1920.
- "Glitch" `glBlitFramebuffer: Blit feedback loop`: seen twice in tests, only on the software renderer. The one blit is `ProjectorGL.resolve`, shared with Show. Cause not found.
- Touch works on the table only. The chat cannot bring files into a project.
- "Every second week" cannot be said in a show, nor the same project twice in one round.

## 6. How to go on

1. **Whole experiences by chat:** look at why hc2, hd1 and hd2 failed; measure the museum (d3) and the game for two (d4) again. Tasks already looked at are no longer hidden: keep the 12 that were not run for the next honest score. `node tests/interactive/chat-goal/run.ts --list`; with a real model always `--parts 1`.
2. **Show control:** start with the PC (needs the owner's yes, it changes their Windows); one mapping for the whole show (S6, can use the saved mappings).
3. **With the owner:** a phone on the real Wi-Fi, a projector, the table.
4. **Interface for beginners and for advanced users:** the drawings in [ui-two-ways.md](artlux-interactive/ui-two-ways.md) wait for the owner.

Rules that cost time when forgotten: tests never on the owner's profile and never in a visible window; one native engine at a time; a loaded PC makes slow tests fail, so run a failed one again alone before looking for a fault; the author of a part does not review it. The five reviews of this evening found about 50 faults after all tests were green.
