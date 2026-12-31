# 2026-12-31: nodes, speed, review

For the owner and for Claude. Branch `feat/interactive`, on top of `3acee174`. Pushed up to `daa8f5ac` on 2026-12-31; **nothing is released.**
The installed 0.40.0-rc.3 has none of this.

## In one minute

- **Node times:** point at a wire, and every node shows how long it takes, on the processor and on the graphics card.
- **Twelve categories** for the nodes, the same in the node browser, the Library, the pages and the assistant.
- **New nodes:** *Formula* (beside the single maths nodes, which all stay), *Sort*, *Drag*, *QRCode*, *TableFile* (CSV),
  *PictureFolder*. *Sum*, *Damper*, *Animator*, *LFO*, *LocalTime* and *Text* can do more.
- **New blocks:** *Quiz from a table*, *Pairs*, *Into the right place*, *Scores*.
- **Three faults in blocks that are already out** (0.40.0-rc.3): see below. Projects need *Update* on these blocks.
- **Speed:** values outside the view or too small to read are not written; LED bytes five times faster; large photos go to
  the card in pieces.
- **The code was read** and cleaned, and tests that failed only on a busy PC are steady.
- **MCP and skills** were tried with Haiku and Sonnet, and their words refined.

## Faults found in blocks that are out

| Block | What happened | Now |
|---|---|---|
| *Quiz* | a finger on the letters of an answer counted as a wrong answer, also on the right one | version 3 |
| *Attract* | a tap that began on the words or on a moving dot, and slipped a little, could be lost | version 3 |
| *Story* | the same between the arrow and its half of the page | version 2 |

The cause was one and the same: *Touchable* counts each thing in it, so words on a card are things of their own. Now only a
plate that nobody sees is in it. `tests/interactive/app-touchable-plates.test.ts` asks this of every block and help patch.
**In a project:** select the block, *See what changes*, *Update*.

## Where things are

| What | Where |
|---|---|
| Plans, with what was built and measured | `plans/artlux-interactive/`: `node-timings.md`, `performance.md`, `node-categories.md`, `node-libraries.md`, `mcp-skills-test.md`, `code-review-2026-12-31.md` |
| The categories | `packages/ix-contracts/src/shelves.ts` |
| CSV reader, *TableFile* | `packages/ix-contracts/src/csv.ts`, `table-file.ts`, `ix-graph/src/table-file.ts` |
| Large photos | `packages/ix-scene/src/photo.ts` |
| New games | `packages/ix-blocks/src/from-table.ts`, `pairs.ts`, `into-place.ts`, `scores.ts` |
| The games played in the real app | `tests/interactive/play-blocks.cjs` |
| Trying the tools with any model, without a key | `tests/interactive/chat-goal/solver/`; wish sets `maths`, `wave1`, `wave1b` |

## The models

Solvers were subagents of Claude. No local model was asked (the owner: the farm is not for tests).
"Right" means that the piece itself was checked, not that the solver said so.

| Round of today | Haiku | Sonnet |
|---|---|---|
| first | 19 of 24 | 8 of 8 |
| after the words were refined, partly other wishes | 7 of 12 | 4 of 4 |

- The two rows cannot be compared: other wishes, and one run for each. They do **not** show that the new words helped.
- Haiku stops or builds by hand when a ready block is exactly the wish: `Building blocks: propose them in words, add them
  after a yes`. One quiz by hand took 37,000 letters of edits, the block 1,300. The owner keeps the rule.
- Haiku still fails at pulling words to a place when it does not take the block.
- **Nothing here says that Qwen or another small model can do it.**

## Checked at the end

- `tests/interactive/all.cjs`, 39 walks through the real app, hidden, on a quiet PC: all pass. The help: 196 of 196 pages.
- `lights-app` needs `native/output-engine/output-engine.node`, which git does not keep. A new folder has none: build it
  (`npm run build:native`), or copy it from a folder of the same source.
- `av` and `maker-app` read values on a canvas that was zoomed out. Nothing writes them there any more, so the walks now go near first.
- On a PC under heavy load the app ends a table page that is silent for too long, and starts it again. The log now says that it was the app.
- `npm run ix`: 3631 pass, 0 fail, 0 skipped.

## Not proven

- A CSV file that a real LibreOffice, or an Excel in English, saved. Excel 16 in French is proven (a test holds its files). Its two
  old kinds, CSV (Macintosh) and CSV (MS-DOS), lose their accents: the page says CSV UTF-8.
- Phones that read the QR code from a screen or from a projector.
- The games with people at a table. Several fingers were false ones.
- Real photos of a phone. Some images still take 50 ms or more while large photos come; the reason is not known.
- 3D *Touchable*: read, not tested. The time of the graphics card on a second window.
- macOS and Linux.
- One odd shader count of the SDF test, and a last step of `library.cjs` that failed 2 of 8 times once: both never came
  back. The test now says where the lost press went.

## Open

1. **Decided (owner, 2026-12-31):** the assistant asks first, also when a ready block is exactly the wish. The rule stays.
2. **Decided (owner, 2026-12-31), wave 2** ([node-libraries.md](artlux-interactive/node-libraries.md), section 6): phones of visitors yes; hands and
   bodies by camera not now. *People* (simulated) and *KeyIn* come first.
3. After a pull, each PC needs `npm install`: *QRCode* brought the package `uqr` (MIT).
4. *Quiz from a table* no longer says that *Why* or *C* is spelled wrongly in the file: it counts as missing.
5. `simulate` in a folder cannot touch flat *Touchables*; `look` inside a block shows its words, not those set on it.
6. The computed sounds wait for real recordings (week of 2027-01-04). No release before that.
