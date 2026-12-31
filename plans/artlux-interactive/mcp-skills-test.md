# MCP tools and skills: baseline and plan

2026-12-31. A baseline and a plan only. No code, tool text or skill was changed.

## 0. In short

| | Sonnet | Haiku |
|---|---|---|
| Wishes right | 11 of 11 | 9 of 11 |
| Calls, middle run | 8 | 8 |
| Calls refused | 0 | 0 |
| Solver runs used | 11 of 12 | 11 of 12 |

- The tools are good enough for a strong model on these small wishes.
- Haiku failed twice. Both times our text asked too much of it.
- One cause is proven. The 2D part of the ThreeJS skill does not say that `t` is in milliseconds. With only that fixed in Haiku's code, `b2-stars-fr` goes from 78 % to 100 %.
- English or French: no difference is seen.
- Nobody was refused. So the refusal texts are **not** tested by this round.

## 1. How the harness works, and how to repeat it

Each solver is a subagent of Claude Code (Agent tool, `model: sonnet` or `haiku`). No API key, no farm, no app window.

1. The wish and the starting project come from `tests/interactive/chat-goal/tasks` (`easy` and `short`). Held-back tasks are never read.
2. The project is saved into its own folder, outside the repo.
3. A small server keeps one `packages/ix-mcp/bin/ix-mcp.ts <folder>` alive and logs each call with its arguments, size and answer.
4. The solver has one command: `node mcp.mjs <session> tools` or `node mcp.mjs <session> <tool>` with JSON on stdin. It gets the server's own instructions, tool list and schemas.
5. `lib/score.mjs` scores the folder with `kit/score.ts` of the repo, one after the other.
6. `lib/audit.mjs` reads the transcripts and lists each command that is not `mcp.mjs`.

Scripts and logs: a scratch folder outside the repo (`lib/`, `solver/`, `runs/`). This folder can be lost at a reboot. Step R0 puts the harness into the repo.

```bash
cd <mcp-test>
node lib/prepare.mjs easy:e6-turn:s01 short:a1-tide:s10      # set:task:session
node lib/server.mjs s01 runs/s01 &                           # one for each session
# then the solvers, 3 at a time at most
node solver/mcp.mjs s01 stop
node lib/score.mjs s01 s10
node lib/audit.mjs
```

The brief of each solver (the same words for both models):

> You are the assistant inside a design app. A person asks you for something and you build it, using ONLY the app's tools. [The two command lines.] Strict rules (this is a blind test): run no other command. Do not read, list or search any file or folder, apart from a saved output of this command. Ignore any project notes or repository information in your context. You cannot ask the person anything before you finish. The person says: "…" When you are done, report: (1) your short answer to the person, in their language; (2) every command or file access that was not the mcp.mjs command; (3) in at most 3 lines, anything in the tool texts or answers that was unclear or misled you.

Wishes with three messages (`a1-tide`, `b2-stars`) are sent one at a time to the same solver. There are no complaint rounds.

**Blindness.** All 22 transcripts were checked. No solver read a repo file, a task, a judge or a proof. One Haiku solver sent a report with `SendMessage` as well; that reads nothing.

**Code under test.** HEAD `b6ed9e04` for the Haiku round (the tools and skills had no local change). Other agents had local changes in `ix-canvas` and `ix-room/src/strip.ts` in the same worktree.

## 2. Baseline

"Read" is the text that our tools sent back, in thousands of characters. The tool list comes on top: 19,900 characters (instructions 2,300; `edit` 7,000; `simulate` 4,900; `write_code` 3,400).

| Wish | Lang | Sonnet: right, points, calls, read | Haiku: right, points, calls, read | What went wrong |
|---|---|---|---|---|
| e6-turn | EN | yes, 100, 6, 7.8 | yes, 100, 7, 10.8 | |
| e6-turn | FR | yes, 100, 6, 11.5 | yes, 100, 8, 21.3 | |
| e5-button | EN | yes, 100, 11, 20.0 | yes, 100, 9, 20.3 | |
| e5-button | FR | yes, 100, 10, 14.9 | yes, 100, 9, 18.7 | |
| e7-times | EN | yes, 100, 8, 14.4 | yes, 100, 5, 11.4 | |
| e7-times | FR | yes, 100, 8, 15.5 | yes, 100, 7, 9.3 | |
| e8-here | FR | yes, 100, 8, 18.8 | yes, 100, 8, 19.4 | |
| e8-here | EN | yes, 100, 8, 18.4 | **no, 60**, 5, 10.8 | Haiku built on `Lifted` and added a wait of 10 s. The words stay too long |
| e4-film | FR | yes, 100, 8, 8.1 | yes, 100, 6, 5.6 | |
| b2-stars (3 messages) | FR | yes, 100, 35, 73.6 | **no, 78**, 9, 10.0 | Haiku wrote one node of code and took `t` for seconds: no twinkle, the line is there at once |
| a1-tide (3 messages) | EN | yes, 100, 18, 34.4 | yes, 100, 10, 20.6 | |

**How to read it.** No wish failed for both models. So no judge or tool is shown to be broken for everybody. Both failures are Haiku only: the text asks too much of a weaker model.

## 3. Findings

Paths are under `packages/`.

### Skill text

| # | Finding | Evidence | Where |
|---|---|---|---|
| S1 | **The 2D part does not give the time unit.** `find "ThreeJS 2D"` shows only that part. It has `update({ t, since, inputs })` and no word on milliseconds. The rule stands in "The rules", which is then only named | h09 wrote `t / 3` and `sin(t * speed)`. Fixed by hand: 100 % | `ix-code/skill/threejs-node/SKILL.md:134-150`, rule at `:75`; `ix-mcp/src/skill.ts:49` |
| S2 | A recipe's own choice reads like a rule of the app: "a puck that is lifted counts as gone after 10 s only" | h11 told the person that the Puck node "does this by design". It does not | `ix-mcp/src/library.ts:91` |
| S3 | The film recipe does not say that `Loop` turns over at `Length` (10 s), not at the film's end | s08 found it by `FilmInfo`; h08 did not. Both passed, film is 8 s | `ix-mcp/src/library.ts:56` |

### Tool text

| # | Finding | Evidence | Where |
|---|---|---|---|
| T1 | The instructions name `try_code`, and `simulate` names `see`. This server has neither | s10, h09 (twice). Holds for every user of the command-line server, such as Claude Code | `ix-mcp/src/tools.ts:56`, `ix-mcp/src/simulate.ts:34` |
| T2 | "PROPOSED is not done: the author accepts", but here `edit` answers "Done" | s01, s09. h04 and h06 told the person that the author must still accept: **wrong** | `ix-mcp/src/tools.ts:57` |
| T3 | The Puck's short text speaks of `Placed` and `Lifted`, not of `Here`, which is what "while it is there" needs | h11; s11 and h07 found `Here` | `ix-contracts/src/library.ts:77` |
| T4 | `makePuck` does not say which events a button gives, so the wire needs a second call | s03, s04, h03 | `ix-mcp/src/pucks.ts:15` |
| T5 | "its Size is that width, 0 now, which is its own; larger is 190" is not understood | h01, h10 | `ix-mcp/src/pucks.ts:134` |
| T6 | `find` for `Text [2D]` does not say that 0, 0 is the middle and the picture 1000 high | s06 placed the word wrong first | pin text of `text-2d` |

### Tool behaviour

| # | Finding | Evidence | Where |
|---|---|---|---|
| B1 | **A false warning.** A block that a state plays gives its picture through the Automata. The answer still says its own output "goes nowhere, so nobody sees it: connect it, or take it out" | h05, h06 (four lines). A model that obeys breaks the piece | `ix-mcp/src/loose.ts:60` |
| B2 | For "puck on the table" `find` gives long recipes first and the Puck node late. Middle answer of `find` 3,000 to 3,600 characters, largest 8,100 | s11 and s07 complained; `find` is most of all that is read | `ix-mcp/src/library.ts` (search) |
| B3 | Without `try_code`, `write_code` takes any code and `check` says "No problem found" | h09. S1 is a fault that runs, so no compile test would find it | `ix-mcp/bin/ix-mcp.ts` (folder host) |

### Node faults

None found. One thing to watch: a `dial` turned by the puck keeps its value when the puck is lifted (s10). That is meant, and `check` says so.

## 4. Refinements

One commit each. **Haiku is the main check; Sonnet shows that nothing got worse.** A run of a wish with three messages counts as one.

| Step | What | Must get better | Must not get worse | Runs (H + S) |
|---|---|---|---|---|
| **R0** | Harness into `tests/interactive/chat-goal/solver/` (server, client, prepare, score, audit), with a short README | – | a false run scores as before | 0 |
| **R1** | S1: the time line in each ThreeJS part that has `update` (`const seconds = (t - since) / 1000;`). Test: no part shows `update(` with `t` without it | b2-stars-fr (H) | a1-tide, b2-stars (S) | 2 + 1 |
| **R2** | T3, S2: Puck says "while it lies there, wire Here"; the recipe says that its 10 s are its own choice | e8-here EN (H) | e8-here FR, e6-turn | 3 + 1 |
| **R3** | B1: no "goes nowhere" for a block that a state plays. Unit test from the h05 piece | e7-times (H), no false line in the log | a loose block that nobody plays is still told | 1 + 0 |
| **R4** | T1, T2: instructions and `simulate` name only the tools that this host has; "PROPOSED" only when changes are proposed. Instructions stay under 2,300 letters (a test holds that) | a1-tide (H): no search for `try_code` | the app chat's text is unchanged where it has both | 1 + 0 |
| **R5** | T4, T5, T6, S3: four short sentences | e5-button (H) with one `edit` less | e5-button, e4-film (S) | 2 + 2 |
| **R6** | B2: when the words name a node, the node comes before recipes; recipes shorter in the list | e8, e6 (H): less read | recipe wishes still find their recipe (`scatter-find`, `find` tests) | 2 + 1 |

Budget: **11 Haiku and 5 Sonnet runs**. If a step fails, stop and say so before spending more.

**Also worth one later run, not a step:** a round with wishes that provoke refusals (wrong pin names, a long edit, a second proposal). This round had none.

### Order with the other plans

| Other plan | Shared | Order |
|---|---|---|
| [node-libraries.md](node-libraries.md) | `tools.ts`, `ix-contracts/src/library.ts`, `ix-code/skill`, `skills.ts`, `chat-goal/` | R0 to R5 **before** step 1.1. They are small, and 1.1 then has a measured start |
| [node-categories.md](node-categories.md) | `node-table.ts`, shelves, generated skill tables, search words | R1 to R5 are free of it. **R6 after its step C1** |
| [code-review-2026-12-31.md](code-review-2026-12-31.md) | `mend.ts`, `outline.ts` (unused code) | no clash |
| performance.md, node-timings.md | none | free |

Generated files (`skills.ts`, `nodes-*.md`, `INTERACTIVE-NODES.md`) are never merged by hand: run the scripts again.

## 5. How the Formula page will be tested

After step 1.1 of node-libraries, with its set `maths` (`m1` to `m4`, English and French: 8 wishes).

1. No model first: `prove.ts` for m1 to m4, and the tool tests with each row of the table of mistakes.
2. Haiku: the 8 wishes, then m1 and m3 once more in the worse language (10 runs).
3. Sonnet: m1 and m3 in both languages (4 runs), and `e6-turn` EN and FR (2 runs).
4. Counted from the saved pieces and `calls.jsonl`, without points: `formula` nodes, single maths nodes, refused formulas, and whether the next call repairs them.
5. Marks: no accepted piece holds a wrong formula; in m3 and `e6-turn` a single node; in m1 `formula`; m4 changes only the formula. With so few runs, say "5 of 6", never "it works".
6. If it fails, the page and the sentences change, never the maths nodes.

This replaces the "farm" run of that plan with solvers of Claude. It says nothing about a local model.

## 5b. The round of 2026-12-31, after wave 1

Base `7f04ffe6`, with the new nodes and blocks. 48 runs, each one checked by its piece: by the judges for `wave1b`, by hand for the others.

| | Haiku | Sonnet |
|---|---|---|
| first pass | 19 of 24 | 8 of 8 |
| check pass, partly other wishes | 7 of 12 | 4 of 4 |

- **Right with Haiku:** chart from CSV (English), spring, typewriter, pictures by puck, a picture folder, date, drag, QR code, scores, own maths in *Formula*, and one step without *Formula*. An Excel file, a point taken away and a film as a folder were refused rightly.
- **Wrong or not built:** the quiz of 20 in the first pass (a folder did not show the columns of a CSV file: repaired), words to pull to their place (built by hand and given up, or made as a menu), a chart left on the table in place of the wall, all pictures of a folder side by side (then right).
- **A ready block that is exactly the wish** costs most: some solvers only ask, some write 37,000 letters by hand where the block needs 1,300, some ignore the rule. The rule stays until the owner decides.
- **Changed after it:** `find` names a ready block that fits; a folder shows the columns of a CSV file; `simulate` says quietly that an output has no wire; the sentence of *Text* names the typewriter. The last threshold in `find` and the new sentence of the chart recipe were not tried with a model.
- The two passes had other wishes, and one run each. They do not show that the changes helped.

## 6. What this cannot show

- **Sonnet is a strong model.** A pass does not prove that Qwen or another small model passes.
- **Haiku is closer, but it is still not Qwen.** Never write that the tools work for small models because of this.
- Few runs are partly chance. 11 of 11 means about "74 % or more". 9 of 11 means roughly 50 to 95 %. One run of one wish proves nothing about a change.
- This is not the app's chat. The app proposes and the person accepts, adds a beginning and an end by itself, has `try_code` and `see`, its own prompt and its own limits.
- No solver saw a picture. The judges did.
- Each solver also had Claude Code's large fixed text, with this repo's `CLAUDE.md`, in its context (about 80,000 tokens). Blindness rests on the brief and on the check of the transcripts. A small model has far less room.
- The wishes are small and clear. Long talks, complaints and whole experiences (group D) are not measured.

## 7. Files I will touch, and open questions

| Step | Files |
|---|---|
| R0 | new `tests/interactive/chat-goal/solver/`, `tests/interactive/chat-goal/README.md` |
| R1 | `packages/ix-code/skill/threejs-node/SKILL.md`, `packages/ix-mcp/src/skills.ts` (by script), a test in `packages/ix-mcp/test/` |
| R2 | `packages/ix-contracts/src/library.ts`, `packages/ix-mcp/src/library.ts` or the recipe's `.md`, `docs/INTERACTIVE-NODES.md` (by script) |
| R3 | `packages/ix-mcp/src/loose.ts`, a test |
| R4 | `packages/ix-mcp/src/tools.ts`, `simulate.ts`, `test/tools.test.ts` |
| R5 | `packages/ix-mcp/src/pucks.ts`, `library.ts`, the pin text of `text-2d` |
| R6 | `packages/ix-mcp/src/library.ts`, its tests |

`French` pin texts (`ix-contracts/src/french.ts`) follow each English one in R2 and R5.

| Question | My recommendation |
|---|---|
| Should the harness live in the repo? | Yes (R0). Without it this baseline is gone at the next reboot |
| Should the command-line server get `try_code` and `see`? | Not now. It needs a browser. Make the texts honest (R4) and decide after |
| Should a solver get complaint rounds? | Not yet. Add them when the small wishes are all right for Haiku |
| Is 12 runs for each model enough for the refining? | Yes for R1 to R5. Ask again before the Formula runs (10 Haiku, 6 Sonnet) |
