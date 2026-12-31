# ArtLux Interactive: code review, 2026-12-31 (plan only)

No code was changed. This is what I found, and the steps to fix it.

## In short

The code is in good shape. Files, network input and saving are well guarded. I found no way to lose work
on save, and no path that leaves the project folder. What is left is one real bug in the new Pure Data
sound, a gap before release, a few small faults, and very little dead code.

A second reading of the parts most open to outside input (phone page, chat, preload, devices, GPU freeing)
found no new bug in the app. It found one hole in the checks (finding 12).

Checked and green: types (`tsconfig.interactive.json` and `src/interactive/tsconfig.json`), `verify:docs`,
`verify:invariants`. Not run: the tests, the app, and the other package `tsconfig` files.

CONFIRMED = I followed it in the code. SUSPECTED = likely, not proven.

## Findings

### Bugs and risks

**1. A patch player that crashes is started again without limit.** CONFIRMED.
`src/interactive/main/pd-sound.ts:31` and `:52`.
`ended` waits longer after each crash and gives up after 5. But `orders()` calls `begin()` whenever a patch
is live, and `begin()` only checks `child` and `over`. So the wait and the limit do not hold.
*When it hurts:* a patch makes `artlux-sound` crash while a visitor turns a puck. The window sends a batch
with each change, so a new program starts up to every image. Each one loads all patches again. The message
"ends again and again" is cleared by the next `ready` line (`:35`), then comes back.
*Fix:* keep a "waiting" or "given up" state that `begin()` respects. Clear it when a new patch text comes,
when the sound output changes, or on a new visit.
*Risk:* low. *Size:* small.

**2. PdSound is announced but is not in any installer.** CONFIRMED. Already known (commit `056e79eb`), listed
here as a release gate.
`scripts/package-interactive.cjs:72-85` has no `artlux-sound`; `.github/workflows/interactive.yml` does not
build it; `src/interactive/main/index.ts:126` looks in `resources`.
*When it hurts:* a tag is cut today. In the installed app every PdSound node says that the part is not on
this PC. `docs/INTERACTIVE-START.md:173` and `:200` promise it, and do not say "not in the installers yet".
*Fix:* before any release, either build and pack it for Windows and add the licence notices (libpd, JUCE and
what else is linked in), or say in the pages that it is not in the installers yet.
*Risk:* packing is medium (CI, licences). The sentence is none. *Size:* sentence small, packing medium.

**3. A table page that cannot load writes to the log for ever.** CONFIRMED. It was only suspected on 12-28.
`src/interactive/main/table.ts:82` retries each second and logs each time. `:83` and below logs each death.
*When it hurts:* a venue PC runs unattended with a broken page. After a weekend the log holds hundreds of
thousands of equal lines, and the real first cause is buried.
*Fix:* keep the retry. Log the first time, then one line a minute with the count.
*Risk:* low. *Size:* small.

**4. *Try* takes an `.m4v` example for a picture.** CONFIRMED in the code, effect not tried.
`packages/ix-canvas/src/try-block.ts:10` knows `mp4|mov|webm`. The app accepts `mp4, m4v, mov` as films
(`src/interactive/preload/bridge.ts:68`).
*When it hurts:* a block of one's own has `clip.m4v` as its example. *Try* makes an Image File node for it,
and the preview stays empty.
*Fix:* add `m4v`. *Risk:* none. *Size:* tiny.

### Tests and checks

**12. The test of the real lamp output is skipped in CI.** CONFIRMED.
`tests/interactive/app-lights.test.ts:82-83` needs `native/output-engine/output-engine.node` and skips
without it. The `test` job of `interactive.yml` compiles nothing, and that file is not committed.
*When it hurts:* a change breaks the Art-Net or sACN packet of Mac and Linux (a strip and lamps on one
universe). The tests are green and the release goes out.
*Fix:* in the `package` job, off Windows, after "Build the addons" (which puts the file where the test looks),
run `node --test tests/interactive/app-lights.test.ts`. *Risk:* low. *Size:* tiny.

**5. The doc and invariant guards do not run on this branch.** CONFIRMED.
`interactive.yml` runs `npm run ix` only. `build.yml` runs on `dev` and on `v*` tags.
*When it hurts:* a node is changed and its generated page is not made again, or Show's DMX code moves and
`show-lights.js` is stale. Both guards exist and pass today, but only if somebody remembers to run them.
*Fix:* in the `test` job of `interactive.yml`, add `npm run verify:docs`, `verify:invariants`,
`verify:plugins`. Run all three once by hand first (`verify:plugins` was not run here).
*Risk:* low. *Size:* tiny.

**6. Twelve walks through the app are run by nothing.** CONFIRMED (name search over tests, scripts, configs).
In `tests/interactive/`: `chat-files`, `code-on-table`, `film-sound-page`, `hap-app`, `help-walk`,
`lamps-app`, `lights-app`, `output-app`, `saved-maps`, `shapes-app`, `touch-app`, `touch-blocks` (all `.cjs`).
None is in the list in `all.cjs`. `all.cjs` itself is run by hand only.
*When it hurts:* lamps, lights and the browser output of Mac and Linux can break with every check green.
*Fix:* run each once. Add those that pass to `all.cjs`. Repair or delete the rest, one commit each.
*Risk:* none for the app. It opens hidden windows, so it is not for a time when speed is measured.
*Size:* small, unless some have rotted.

**7. Tight speed limits run beside all other tests.** SUSPECTED flaky.
`packages/ix-draw/test/crowd.test.ts:91` (< 3 ms), `packages/ix-draw/test/seen.test.ts:121`.
`scripts/ix-check.cjs` runs every file in parallel, also on shared CI machines.
*When it hurts:* a red release run for no fault. CLAUDE.md already says to run `npm run ix` alone.
*Fix:* if the performance work keeps these limits, run the speed files after the others, one at a time, or
widen the limit when `CI` is set. *Risk:* low. *Size:* small. Leave this to after the performance plan.

### Dead code (each proven by a search over the whole repo, strings included)

**8.** `SDF_SLICE` (`packages/ix-contracts/src/sdf.ts:16`) has no user. The same text is written out by hand
at `packages/ix-draw/src/sdf/nodes.ts:186`. Use the constant there. Tiny, no risk.

**9.** Unused import `TABLE_OBJECT` (`packages/ix-mcp/src/mend.ts:3`). Unused parameters:
`packages/ix-mcp/src/outline.ts:96`, `packages/ix-mcp/src/people.ts:14`, `packages/ix-project/src/apply.ts:350`.
Found with `tsc --noUnusedLocals --noUnusedParameters`. Tiny, no risk.

**10.** Dependencies with no import in the package: `@artlux/ix-contracts` in
`packages/ix-browser/package.json:9`, `@artlux/ix-help` in `packages/ix-chat/package.json:12`.
`package-lock.json` changes too. `ix-check.cjs` may still allow the import, which is fine. Tiny, low risk.

**11.** Wrong, nothing to remove: `.s4` and `.s5` (`packages/ix-puck/src/widgets/palette.css:8`) are used.
`spots()` and `slices()` in `widgets/signs.tsx` build the class name (`s0`, `s1` …): the button ring has six
spots and the radial menu five slices.

Nothing else of weight. Many exports are used only in their own file; that is not dead code.
`main/feeds.worker.ts` looks unused but is a build entry.

## Looked at and found sound

- **Phone and browser page** (`ix-remote`, `main/show.ts`, `ix-show` `check.ts` and `folder.ts`): Host and
  Origin checks, private network only, PIN with waits and a close after 50, hashed token in a strict cookie,
  size, time and connection limits, a phone cannot name a path or add a project, links refused, closed on
  quit. Plain HTTP on the local network is by design.
- **Chat and assistant** (`ix-chat` wire, loop, address, farm, check; `main/chat.ts`; `proposal.ts`,
  `assistant.tsx`, `talk.ts`, `coder.ts`; `ix-mcp` server and worker parts; the closed *Try* window): a
  proposal is worked out again from the project as it is now, cancel is checked, a simulation that loops is
  ended, only the command-line folder part of `ix-mcp` touches files.
- **Preload and main handlers:** every `ipcMain` handler checks who sends; only the main frame gets the preload;
  file paths come from the system's own file object; what is brought in is checked.
- **Devices:** WebSocket and OSC cap size, rate and names, refuse browser pages, listen on this PC only until
  allowed, reconnect with a wait, and close on stop. NDI and Spout run apart and a hung one is ended. Serial
  port names are checked (the sending itself is Show's addon, not read).
- **Freeing GPU resources** (`drawer.ts`, `geometry.ts`, `stage.ts`, shapes, SDF, the studio page): removed
  nodes and closed projects free what they made. For particles, sea, foam, finish, land and 2D only the
  `dispose` lines were seen.
- **Tests:** a script skim of all test files found no empty assert, no `only`, no `todo`. One harmful skip
  (finding 12). The other skips are for one system or no network.
- No save that loses work. Lists of film endings exist in several places; only one has drifted (finding 4).

## Second round: the parts that were not read (on 2ea1b0b6)

Repaired, each shown first by a test that failed:

13. **A dark table after *Stop*.** A show is started over an open room with a table, and stopped while the first
    project (or the first black) still fades in. The room of the author was never replaced, so `stage.end` did
    not fade the table back, and its black stayed, also over pages loaded later, until the next show.
    CONFIRMED (`app-stage.test.ts`).
14. **The list of Content failed until a restart.** A `.hdr` that was renamed, or held by another program,
    between the walk of the folder and its reading made `skyOf` throw. That ended the one reading of all files,
    and every later list was refused. CONFIRMED (`app-content.test.ts`).

Not shown, not repaired:

- A second change of a show that takes over after the first has swapped, and then cannot read its project,
  would leave the room black (`stage.go`). The player sends it only after 60 s without an answer, and the waits
  of the stage add up to about 50 s, so it needs a very slow disk.
- `ix-scene` `host.ts` `open()`: if warming the card threw after a scene is installed, its assets would be
  disposed while it plays. No throw from there was found.

Looked at and found sound: `projects.ts`, `outputs.ts`, `browser-output.ts`, `wake.ts`, the content actions
(move, replace, remove), `player.ts`, `hours.ts`, `end.ts`; `ix-mcp` `tools.ts` and `schedule.ts` (read for
lost work and for what reaches the author unasked; their logic has its own tests); `chat.tsx`, `brief.ts`,
`trouble.ts`; loading and unloading of scenes in `host.ts`.

## Third round (on 9662b7c2)

Repaired, shown first by a test that failed:

15. **Any reader that threw stopped the list of Content.** The reading of the files is one for all. No reader
    throws for a file that is locked, renamed or gone (`modelOf`, `svgOf`, `fontOf`, `soundOf`, `tableOf`,
    `factsOf`, `probe`, `soundIn` catch that), but `modelOf` throws for a `.gltf` that is right JSON and no
    model. Now the loop catches, once, and of that file nothing is known. CONFIRMED (`app-content.test.ts`).

No other fault found. Read for this: the calls of the preload against the answers of `main/index.ts`; the puck
simulator's start and the listeners and timers of the puck pages; card warming (`ix-scene` `kiln.ts`, `heat`,
`bake`); the lost graphics card in `host.ts` and `drawer.ts`; the pool of pictures (`ix-draw` `targets.ts`);
in `ix-mcp` the order of the edits, `dead.ts`, and the loops (each has an end).

## Still not read, or only in part

Line by line: most of `ix-mcp` `edit`, `library`, `rehearse`, `mend`, `outline`, `parts` (they have their own
tests); the frame and layer code of `ix-scene` `host.ts`; the shader code, the SDF and land code and most of
`ix-draw` `drawer.ts` outside freeing; the puck widgets, designer and simulator in full; the content of most
tests.

Big files (`main/index.ts`, `drawer.ts`): no split proposed now. Outside the scope, still open from 12-28:
the Cameo lamp default is Show's library data.

## Local farm: no test may reach it (owner, 2026-12-31)

Read, not run.

- **Safe:** all `*.test.ts` (false models on 127.0.0.1; farm calls are made up and heard on 127.0.0.1 only).
- **Safe:** every walk that opens the whole app, `smoke.cjs` too. `app-driver.cjs:44` sets `ARTLUX_IX_HIDDEN=1`,
  and then the app hears 127.0.0.1 only and looks for no model on this PC (`main/index.ts:163-164`). The
  profile is new, so no farm is remembered. `chat.cjs` and `chat-files.cjs` use a false model.
- **Safe:** `chat-goal` with `agents/false.ts`, and the walks that draw one page without the app.
- **NEVER run:** `chat-goal/run.ts --agent …/agents/farm.ts` (it looks for a real machine).
- **Only with a false or agreed address:** `packages/ix-chat/bin/trial.ts` and `chat-goal/agents/ix-chat.ts`
  go wherever the command line says.
- **Not safe:** an app opened by hand, without the driver (`npm run dev:interactive`, a packaged app). With the
  chat panel open it hears the network and may connect by itself (`main/farm-link.ts`, `chat.ts:275`).
- **One small hole:** the driver passes the shell's environment on. A left-over `ARTLUX_IX_EARS=network` would
  let a test app hear the real farm. Nothing in the repo sets that value. Step 0 closes it.

## Steps (one commit each)

Order: bugs, then checks, then dead code, then duplication. "Hot" means it shares a package with the wire
timing or performance work, so it can go last.

| # | Step | Finding | Proven by | Files I will touch | Hot |
|---|---|---|---|---|---|
| 0 | No test app hears the network: drop `ARTLUX_IX_EARS=network` in the driver | farm rule | Read the line; `node tests/interactive/smoke.cjs` still passes | `tests/interactive/app-driver.cjs:44` | no |
| 1 | Bound the restarts of the patch player | 1 | New `tests/interactive/app-pd-sound.test.ts`: a program that ends at once, many order batches, a fixed number of starts; a new patch tries again | `src/interactive/main/pd-sound.ts` (with a `start` option for the test), the new test | no |
| 2 | Say in the pages that PdSound is not in the installers yet | 2 | `npm run verify:docs` | `docs/INTERACTIVE-START.md`, `CHANGELOG.md` | no |
| 3 | One log line a minute for a table page that fails | 3 | A new test `tests/interactive/app-log-pace.test.ts` of the small counting helper; then `node tests/interactive/app-table.cjs` | `src/interactive/main/table.ts`, one new small test | no |
| 4 | Run the real lamp output test in CI (Mac, Linux) | 12 | The push run shows it as run, not skipped | `.github/workflows/interactive.yml` | no |
| 5 | `m4v` in *Try* | 4 | New case in the `try-block` test of `ix-canvas`, or a new one | `packages/ix-canvas/src/try-block.ts`, its test | package only |
| 6 | Run the three guards in the Interactive CI | 5 | The three commands pass here, then the run on a push | `.github/workflows/interactive.yml` | no |
| 7 | Remove the unused import and parameters | 9 | `npx tsc -p tsconfig.interactive.json`, the tests of `ix-mcp`, `ix-project`, `ix-puck` by path | `mend.ts`, `outline.ts`, `people.ts`, `apply.ts` | no |
| 8 | Remove the two unused dependencies | 10 | `npm run ix` (borders and types) | two `package.json`, `package-lock.json` | no |
| 9 | Use `SDF_SLICE` | 8 | the `ix-draw` SDF tests by path | `packages/ix-draw/src/sdf/nodes.ts` | yes |
| 10 | Run the twelve walks, add those that pass (all twelve are farm-safe, after step 0) | 6 | `node tests/interactive/all.cjs` | `tests/interactive/all.cjs`, walks that need a repair | run last |
| 11 | Steady the speed tests, only if still needed | 7 | `npm run ix` twice on a busy PC | `ix-draw` tests, `scripts/ix-check.cjs` | yes, last |

Packing `artlux-sound` for real is its own piece of work and is not in this table (question 1).

After steps 7 to 9, run the whole `npm run ix` once, alone.

## What I recommend NOT to do

- No moves or renames before the join with `dev` (week of 2027-01-04). No split of big files now.
- Do not remove "used only in its own file" exports in bulk. It is churn with no gain.
- Do not hand-edit `show-lights.js`, `show-gdtf.js`, `pd-ready.ts` or generated doc blocks.
- Do not remove the comments that explain why, and do not re-format the long dense lines.
- Do not merge all the lists of file endings into one. Some differ on purpose.

## Open questions

1. **PdSound in the next release: pack it, or say it is missing?** Recommended: say it is missing (step 2)
   until the sounds are judged right, then pack it with its licences in one piece of work.
2. **Should a crashed patch be left out, so the others play on?** Today one bad patch is started again with
   the rest. Recommended: not now. Step 1 is enough. Do it if a crash is ever seen.
3. **Is `.webm` a film here?** `ix-mcp/src/settle.ts:17` and *Try* say yes; the app's file list
   (`bridge.ts:68`) says no. Recommended: leave it as it is unless the owner wants `.webm`.
