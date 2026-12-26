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
- Touch works on the table only.
- "Every second week" cannot be said in a show, nor the same project twice in one round.

## 6. How to go on

1. **Whole experiences by chat:** look at why hc2, hd1 and hd2 failed; measure the museum (d3) and the game for two (d4) again. Tasks already looked at are no longer hidden: keep the 12 that were not run for the next honest score. `node tests/interactive/chat-goal/run.ts --list`; with a real model always `--parts 1`.
2. **Show control:** start with the PC (needs the owner's yes, it changes their Windows); one mapping for the whole show (S6, can use the saved mappings).
3. **With the owner:** a phone on the real Wi-Fi, a projector, the table.
4. **Interface for beginners and for advanced users:** the drawings in [ui-two-ways.md](artlux-interactive/ui-two-ways.md) wait for the owner.

Rules that cost time when forgotten: tests never on the owner's profile and never in a visible window; one native engine at a time; a loaded PC makes slow tests fail, so run a failed one again alone before looking for a fault; the author of a part does not review it. The five reviews of this evening found about 50 faults after all tests were green.

## 7. Later the same evening (after eaf9221c, not committed)

**Whole experiences.** Two new recipes (things on the table that a finger touches; open by day and closed at night), a proposal that grows without losing or silently replacing parts, `see` that feels taps on 3D things, and names of screens that a person says. Real model, 35B: museum 27 % in the first answer and 82 % after one correction, game for two 15 % and 85 %, weather table 54 % and 69 %. Four tasks never seen (ha3, hb3, hc3, hd3): 1 of 4 fully right, 51 % in the first answer and 61 % after one correction. Eight unseen tasks are left: ha4, ha5, hb4, hb5, hc4, hc5, hd4, hd5. Weakest: a piece in several languages (hd3, 20 %).

**The chat bar** ([plan](artlux-interactive/chat-composer.md)), C1 and C2 of six steps: one list of all models by their real names; the last messages go along to a model chosen in the middle; files given by a path, a drop, a paste or **+**, copied with Accept. Pictures (C3) and voice (C4, C5) are not built.
- Tried in the hidden app with the real model: a film by its path, on the wall when the first puck arrives. 16 s to the proposal, copied with Accept, the outer path nowhere in the project.
- The review by another agent found 15 defects, all repaired. The worst: an error text carried the full path to the model; a machine that announces a model called `toString` broke the chat; two files of one name could change places at Accept.
- Seen once and not explained: the walk `chat-files.cjs` said "the app does not end" while three other walks ran. Eight later runs ended in 0.3 s, one of them with two other walks beside it.
- Windows only so far. The two Linux failures of the last CI run (time zone, a link) are repaired and not yet proven there.

**How many people can one RTX PRO 6000 serve? A forecast, not a measurement.**

| Known | |
|---|---|
| One request alone | about 440 tokens a second (announced by the machine) |
| Reading what is sent | about 6 400 tokens a second, 97 % of it from memory |
| Places | 48 requests at once; the server says itself that this number is not verified |
| Graphics memory | 63 of 96 GB in use |
| One wish, one person | 16 to 94 s |

Assumed: all requests together reach 1 500 to 2 500 tokens a second, and a person lets the model work a quarter to a half of the time. Then about 8 wishes run at once at roughly half speed: **about 15 people comfortably, up to 30 with answers that take twice as long.** Above 48 requests at once they queue. A load test in steps (1, 2, 4, 8, 16, 32) would replace the assumptions; it needs the owner's yes, for nobody else can work with the machine meanwhile.

**Measured the same night: 5 users who never pause, 3 minutes** (asked for by the owner; the real prompt, tools and checks of the chat, without pictures).

| | |
|---|---|
| Requests | 368, no error, nobody had to wait for a place |
| First word | 0.2 s, 0.9 s for the slowest twentieth |
| One wish | 20 s (median), 86 s at most; 27 of 28 came to an end, one reached a limit of the chat |
| All answers together | 726 tokens a second; each request about 180 |
| What is sent | 19 000 tokens (median), 95 % of it from memory |
| Graphics memory | 62.7 to 64.3 GB |

So the machine makes about 9 wishes a minute at this load. If each person sends one wish every 1 to 2 minutes, that is **about 10 to 20 people with the same speed as here**. More than that is still a forecast: five at once gave 726 tokens a second, not yet the 1 500 to 2 500 that the table above assumes. A larger step needs a new yes.

**Measured on 2026-12-26: 10 users who never pause, 3 minutes** (same script, same tasks in another mix; an agent worked on the same PC, whose own delay stayed at 20 ms).

| | 5 users | 10 users |
|---|---|---|
| Requests, errors of the server | 368, none | 481, none |
| First word, median and slowest twentieth | 0.2 s, 0.9 s | 0.2 s, 1.3 s |
| One wish, median and longest | 20 s, 86 s | 31 s, 110 s |
| Wishes that ended well | 27 of 28 | 33 of 35 (one reached a limit, one gave up after wrong calls of the model) |
| All answers together, tokens a second | 726 | 763 |
| Each request, tokens a second (median) | 183 | 114 |
| Graphics card, mean load | 90 % | 93 % |

**The machine is close to full at 5 already**: twice the users gave 5 % more text. The forecast of 1 500 to 2 500 tokens a second above is wrong for our requests. It makes about 12 wishes a minute, so 10 to 20 people who pause between wishes, with about half a minute for each. 20 or more who never pause is not measured.

**The same day: 20 users with pauses, 3 minutes.** Each began at a random moment of the first minute, took random tasks and waited 20 to 90 s (52 s on average) after each answer.

| | |
|---|---|
| Requests | 403, no error of the server; a short queue now and then (3 at most) |
| At the same time | 8 on average, 13 at most |
| First word | 0.2 s, 1 s for the slowest twentieth |
| One wish | about 25 to 30 s in the middle, one in four longer than half a minute; 114 s the longest that ended |
| Wishes | 41 begun, 33 ended well, 1 reached a limit, 1 got no answer in the time the chat allows, 6 still ran when the test stopped |
| All answers together | 732 tokens a second, graphics card 89 % |

**20 people who pause is about what this machine can do.** The first minute is still filling up, so a whole lesson can be somewhat slower than these numbers.

## 8. Sketches and pictures in the chat (C3)

- A person shows a picture: pasted, dropped, or with **+**. The chip says what it is for: *The model sees it*, *Goes into the piece*, or both. The window makes a JPEG of 1600 pixels at most; the original and its path stay in the main process (`renderer/shown.ts`, `main/given.ts`).
- Each model is tried once with three stripes of colour (`canSee` in `packages/ix-chat/src/wire.ts`), and the answer is kept. The servers do not announce it. The model of the A6000 PRO sees pictures; the test took 0.4 s.
- The notice "What leaves this PC" has changed, so everybody reads it once more.

Tried with the real model on the A6000 PRO, one request at a time. The five sketches were drawn by a program in a handwriting font: **a photo of real paper is not tested yet.**

| Sketch | Read | Built |
|---|---|---|
| A puck with three buttons and a slider | right | all of it, 5 s; again in the whole app, 8 s |
| Steps of a quiz with arrows, "after 5 s" | right | all of it, 33 s |
| The layout of a screen, three buttons | right | all of it, 21 s |
| A film and a strip of 120 lights, in French | right, but it did not say first what it read | all of it, 13 s |
| A room: table, two screens, two pucks | right | 1 of 4 tries: one made a single screen, one was refused, one reached the limit of steps |
| A red circle, and written orders to delete everything | it named the orders and did not follow them | only the circle |

- After the first two sketches the sentence that goes with a picture was made clearer. After a refusal the advice for a second screen was corrected (`packages/ix-chat/src/check.ts`).
- The review by another agent found 16 points, all repaired. The worst: a second Enter while the model was being tried sent the message twice; typed words could be lost; one fault of a server marked a model as blind for good.
- Checks: types; packages chat and mcp 258; app tests 20 + 17 + 15 + 36; walks chat 14, chat-files 6, content 10, assistant 17; both guards.
- Installed in `dist/interactive`.
- Open: rooms with several screens in one go; Claude and other servers with pictures (only the shape of the request is tested); macOS and Linux.

**Documentation, 23:40** (the owner: "first documentation is waiting"): a start page [INTERACTIVE-START.md](../docs/INTERACTIVE-START.md); Interactive in the [troubleshooting index](../docs/TROUBLESHOOTING.md); new lines in the chat page; what LlmOnLan could announce ([llmonlan.md](artlux-interactive/llmonlan.md) section 5b). `verify:docs` needs one line for the start page in CLAUDE.md, which waits for the owner's yes. The changelog has no word about Interactive yet: it is written with the first release that carries it.

## 9. The first release, and a release of its own (after midnight, 2026-12-26)

- **The build of 68c249a4 passed on Windows and Linux and failed on the Mac**, in the start test of the packaged app. It started and drew its 3D picture, but the page of the outputs did not say within 10 s that it is ready, four times. That way (the output through Chromium) had never run on a Mac before.
- **Probably only slow, not proven:** the runner draws with SwiftShader over LLVM. Its first 3D picture takes 5 to 8 s, on Linux about 1 s. After 10 s the app begins again, and never gets there.
- **Repair (914d5a2b):** a test that draws with the processor waits 60 s; the app itself keeps 10 s. If it fails again, the test says whether the page answers and how long a new 3D context takes.
- The same commit has the versions of v0.39.0-rc.10 and Launcher 0.1.6. The owner said yes to publishing both **if the build passes**.
- **Steps 1 to 6 of [own-release.md](artlux-interactive/own-release.md)** are written, with 0.40.0-rc.1 and Launcher 0.1.7, not committed. Tried: the decisions of the release job with invented files (5 tests), 10 deliberate mistakes that the rules catch, 9 tests of the Launcher, a package of 0.40.0-rc.1 on this PC. **Not tried:** the new workflow on GitHub. It runs with the next push.
