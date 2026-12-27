# 2026-12-27: living scenes, the chat for several visitors, and the first release of its own

For the owner and for Claude. Branch `feat/interactive`, 0.40.0-rc.1 is commit `f822709b`. This page came in with the commit of 0.40.0-rc.2.

## In one minute

- **ArtLux Interactive 0.40.0-rc.1 is published** as a test build for Windows, macOS and Linux, and installed on the owner's PC.
- **Living 3D scenes work**: particles, characters, links between named things, water, day and night, several scenes in one project.
- **The chat makes fewer pieces that nobody can use, and still hardly a good one.** Whole experiences from the chat are the goal, and are not reached.
- **0.40.0-rc.2** follows in the same night: the dark About window, a beginning and an end for new pieces of the chat, and a repair. The owner said yes to commit, push and publish.

## Done today

| What | Where to read |
|---|---|
| Particles, actors, relations, water; blocks for scenes with named things | [living scenes](../docs/INTERACTIVE-LIVING-SCENES.md), [every node](../docs/INTERACTIVE-NODES.md) |
| Scenes of several projects joined in one | [the chat](../docs/INTERACTIVE-CHAT.md), [mcp.md](artlux-interactive/mcp.md) |
| Shorter stops when a scene arrives; what the camera does not see is not drawn | [detail.md](artlux-interactive/detail.md) |
| *Make it fit*: heavy pictures and models made smaller in *Content* | the app, page *Content* |
| **Automatic resolution**: a slow card gets a smaller 3D picture, enlarged with sharp edges | *Resolution* on the 3D *Renderer*; `packages/ix-draw/src/core/fit.ts` |
| The chat rehearses a piece with one person, two, one who leaves, and nobody | [mcp.md](artlux-interactive/mcp.md), 5b and 8c |
| NVIDIA DLSS in the Windows package of test builds. It changes no picture yet: Interactive does not use the 3D window of the native engine | [own-release.md](artlux-interactive/own-release.md) |

## Numbers

**Automatic resolution**, large scene at 4K on an RTX 5090: 6.9, 6.3, 5.7 and 4.9 ms for one image at full size, 85, 70 and 50 %. With a card made three times slower on purpose: 46 to 49 images a second instead of 32.

**The chat, judged blind on nine wishes** (second judging, one round each, so a direction and no proof):

| What a visitor gets | Before | 0.40.0-rc.1 |
|---|---|---|
| good | 0 | 1 |
| works in part | 5 | 7 |
| not usable | 4 | 1 |
| seconds for one wish | 90 | 129 |

**Checks at the release:** 3,090 tests, the three type checks, 12 checks of the docs, 461 rules, the plugins; on GitHub Windows, Linux and macOS.

## In 0.40.0-rc.2

1. **The About window** (*Help ▸ About*): dark, inside the app; icon, version, the two authors, the licence on two lines. The NVIDIA line stays while DLSS is in the package, because their licence asks for it. Code: `src/interactive/renderer/about.tsx`, opened from `main/menu.ts`. Tried in the hidden app: Esc, a click beside it and *Close* close it. rc.1 still has the old white one.
2. **The chat: a beginning and an end** (finished in the night). A new piece says at rest what to do, in the language of the wish, and goes back to its start after a minute with nobody there. Buttons are there for both pucks unless the wish says *the puck*. One edit makes it, `makeRest` (`packages/ix-mcp/src/rest.ts`); it only adds, and never changes an existing piece by itself. For the author: [the chat](../docs/INTERACTIVE-CHAT.md).

**Third blind judging**, nine wishes, two rounds each, three judges:

| What a visitor gets | 0.40.0-rc.1 (18) | With the improvements (18) |
|---|---|---|
| good | 1 | 3 |
| works in part | 14 | 11 |
| not usable | 3 | 4 |
| says at rest what to do | 8 | 13 |
| goes back to its start when all have gone | 6 | 9 |
| the second puck gets something at once | 10 | 10 |
| questions / seconds for each wish | 40 / 131 | 29 / 122 |

**The pieces are not proven better:** 3 good against 1 can be chance. Clearer in the numbers: less work for each wish, and more pieces with a beginning and an end. Repairs after the judging were seen by no judge and did not run on the farm. The new step works in the real app, hidden, with a made-up model (`tests/interactive/chat.cjs`, 15 steps). All limits: [mcp.md](artlux-interactive/mcp.md), 8c.

3. **A fault of 0.40.0-rc.1, repaired:** after a larger wish the chat showed its last answer twice, before and after the rehearsal (`src/interactive/main/chat.ts`; a test in `app-chat.test.ts` guards it).

**The next step for the chat:** the worst pieces fail in code that the model writes itself, and in stories that never end. So: tested recipes for the shapes that keep coming back (a thing that two people build together, a hunt with a light, a quiz with a sure end), before more checks.

## How to make the next release

1. The new number in `src/interactive/version.json`, and its lines at the top of `CHANGELOG.md`.
2. `npm run ix` **alone** (a speed test fails on a busy PC), the three type checks, `verify:docs`, `verify:invariants`, `verify:plugins`.
3. Look through the staged changes for private names, addresses and keys: this repository is public.
4. Commit, push, then the tag `interactive-v<number>`. The tag alone builds and publishes, always as a pre-release.
5. If the Mac part is missing: `gh run rerun <id> --failed`.

## Decided by the owner today

- A shared picture moves on when everybody there has acted, or after 20 seconds.
- Where no recipe fits, the chat writes one node of code, for now. More recipes and blocks follow.
- One message to the chat has room for 60 steps.
- DLSS belongs in the test builds.
- The touch table is compatible: no more work on that.
- Projects are also there to find general tools: in every scene, the tool is kept apart from the subject.

## Not proven

- A real table, pucks, projector and lamps; the automatic resolution on a real card with 8 GB.
- Any Mac or Linux PC by hand, and the *About* item in the Mac menu.
- `packages/ix-scene/test/try.cjs` and `two-d-real` have old failures that nobody has repaired.

## Open, no date

Automatic detail of models and the rest of the copies in one call ([detail.md](artlux-interactive/detail.md)); a canvas that stays readable after the chat has built on it; venue mode ([venue-mode.md](artlux-interactive/venue-mode.md)); LiDAR ([lidar.md](artlux-interactive/lidar.md)); voice in the chat (the owner decides about 2027-01-01).
