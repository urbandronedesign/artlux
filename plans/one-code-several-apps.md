# One code, several apps

A plan so that ArtLux Show, the Calibrator and ArtLux Interactive solve the same problem once.

**State, 2026-12-28: kept for the week of 4 January 2027 (owner). Nothing in it has been done.** Until then all work on
Interactive continues on `feat/interactive`. It becomes work only with the owner's yes, part by part.

**Before part A: the second PC.** The work was done on two PCs. The first one was compared with GitHub on 28 December: nothing
was missing. The second one was not looked at. Check it for commits, changed files and set-aside work that were never pushed,
and save them on a branch of their own **before** anything is joined. Measure the numbers below again: they are of 28 December.

---

## 1. In short

| Part | What | What it changes for a user |
|---|---|---|
| **A** | One working branch, `dev`, for all the apps | nothing |
| **B** | A guard: no new copies, and the checks of both apps run together | nothing |
| **C** | The shared code moves into common packages, one at a time | nothing: the same results, proven each time |
| **D** | The repairs reach the Show that is installed | a new release of Show, decided apart |

The order matters. A makes one place to work. B stops the problem from growing. C removes what is there already.
C can wait, or stop after any package, and everything still works.

---

## 2. Why it happens: what was measured

### Two branches

| | |
|---|---|
| `dev` has, and Interactive's branch does not | **0 commits** |
| Interactive's branch has, and `dev` does not | **28 commits** |
| Joining them today | no conflict is possible: `dev` only moves forward |

It has cost us twice already:

- **The OSC fault.** One broken OSC message can freeze the app. It was repaired on 28 December, in the code both apps use,
  but only on Interactive's branch. It is still in Show 0.38.0, rc.8 (installed here) and rc.10.
- **Show 0.39.0-rc.10 was cut from Interactive's branch.** `dev` still says rc.9. So the branch that should be the
  source of Show does not contain Show's newest test build.

### Code shared in four ways

| Way | Where | The risk |
|---|---|---|
| A common package | `packages/tracking`: OSC, blobs, people, recorded takes | none: this is the model to follow |
| Interactive reaches into Show's folders | warp, corner pin, blending, test pictures, MPCDI, frame format, schedule rules, QR, credits, colours | a change for Show changes Interactive without anybody noticing |
| A script copies Show's code | `show-lights.js` (442 lines), `show-gdtf.js` (399 lines) | a check says when a copy is old, but only on a branch that has both |
| The same thing written again by hand | the easing curves of the timeline; what the engine is told about a projector | a test compares them; two texts to maintain |

### What GitHub does not check

A push to `dev` packages Show on three systems, with its source guards. It does **not** run Show's type check, its
documentation check or its colour test. Those run only when somebody types `npm run verify`. With several people or
agents on one branch, that is not enough.

---

## 3. What we want at the end

```
        ArtLux Show          ArtLux Calibrator          ArtLux Interactive
             \                       |                        /
              \______________________|_______________________/
                                     |
                 common packages: no window, no memory of their own
        tracking · remote · lamps · formats · mapping · wire · look
                                     |
                       the native engine and the addons
```

Four rules:

1. **An app never reaches into another app's folder.** Both use a package.
2. **A package holds rules and calculations.** The memory (what is playing, who is selected) stays in each app.
3. **A repair in a package is tested with both apps before it is accepted.**
4. **Each app keeps its own release.** `v…` for Show and the Calibrator, `interactive-v…` for Interactive. A tag of one
   never publishes the other. That already works today.

---

## 4. Part A: one working branch

**Goal:** all work on `dev`; `main` stays the stable version for shows.

### What Show receives

Everything below is on Interactive's branch today and would be new for `dev`.

| What | Size | Already in Show rc.10? |
|---|---|---|
| The native engine: several objects on one projector, live feeds and drawn pictures as sources, fingers on its windows | 30 files, about 3,400 lines | most of it |
| Tracking moved into `packages/tracking`; the LiDAR plugin uses it | 4 files of the plugin | no |
| The OSC repair | 2 files | no |
| GDTF import: all the functions of a channel | 1 file, about 190 lines | no |
| Interactive's pages kept out of Show's help | 1 file | yes |

The Launcher (0.1.7, published) comes too.

### The actions

| # | Action | Why | If it fails |
|---|---|---|---|
| A1 | Read the state of the three folders and of GitHub. Write down the exact commit of `dev` (today `42b68236`) and of Interactive (`f3eae36f`) | to be able to say what was there before | stop if a folder holds unsaved work, and ask whose it is |
| A2 | On Interactive's branch: change the rules in `docs/BRANCHES.md`, `docs/LAUNCHER.md`, `CLAUDE.md`, `platforms.md`, `status.md` | the text must be true on the day of the change | – |
| A3 | `interactive.yml`: builds follow `dev` and no longer `feat/interactive` | that branch ends here | a guard in `verify:invariants` reads this file and says so |
| A4 | Run Show's checks: `npm run verify`, `verify:plugins`, build, a trial package | Show must be healthy **before** the branches join | repair on Interactive's branch; `dev` is not touched |
| A5 | Run the engine's own tests | it is the biggest change Show receives | the same |
| A6 | Run Interactive's checks: `npm run ix`, alone | a speed test fails on a busy PC | the same |
| A7 | Start the packaged Show, hidden, with a trial profile; see that it runs, then close only that one | a build that passes can still not start | the same |
| A8 | Commit A2 and A3 | | |
| A9 | In the folder `artlux-dev`: move `dev` forward to that commit (`git merge --ff-only`) | this form refuses to do anything if `dev` has changed in the meantime | nothing happens; look at what is new on `dev` first |
| A10 | Push `dev` | starts the builds of Show, Interactive and the engine **as checks**. Nothing is uploaded, nothing is published | repair with a new commit on `dev` |
| A11 | Wait for GitHub and report. The Mac may find no free machine, as in the run of 28 December | Windows and Linux passed there; the Mac never started | `gh run rerun <id> --failed` |
| A12 | In `artlux-dev`: `npm install`, then rebuild the engine and the addons that changed | compiled parts are not in git; without this the folder has new code and an old engine | – |
| A13 | In `artlux-interactive`: leave `feat/interactive` and start a short branch from `dev` | git does not allow `dev` in two folders | – |
| A14 | Freeze `feat/interactive`: it stays on GitHub as history, no more commits. Update my notes | two living branches are how this began | – |

### How we work afterwards

- **Two folders stay**, so that two people or agents can work side by side. `artlux-dev` holds `dev`.
  `artlux-interactive` holds a short branch. The private scenario folder stays where it is, only on this PC.
- **A short branch lives for days, not weeks.** It begins at `dev`, does one thing and goes back into `dev`.
- **Before it goes back:** take what is new on `dev`, run the checks of both apps, then join.
- **A release is cut from `dev`** (a test build) or from `main` (a stable version). Never from a short branch.

### How to go back

Until A10 nothing has left this PC, and `dev` can be set back to `42b68236`. After A10 a fault is repaired by a new commit, or
by one that undoes the old one. History on GitHub is never rewritten.

### Done when

`dev` contains everything, GitHub is green on Windows and Linux, the Mac is green or known to have had no machine, and
the pages say how we work.

### What only a person can try

The checks do not replace this list. To do with a trial build of Show, before its next release:

- LiDAR: people appear, keep their number, and start a trigger zone; play one recorded take
- one real lamp and one moving head
- the import of one GDTF file of a manufacturer
- a projector with a warp and a soft edge, live, and one from a calibration file
- OSC in and out with the devices of a real show
- one existing show from beginning to end, on the PC with the big graphics card

---

## 5. Part B: the guard

**Goal:** the list of section 2 can only get shorter. This comes before the packages, because it is small and works at once.

| # | Action | Why |
|---|---|---|
| B1 | A check with the list of today's crossings, file by file. A new one is refused, and one that is gone must leave the list | nobody has to remember the rule |
| B2 | The same check refuses that Show reaches into Interactive's folders | the rule holds in both directions |
| B3 | One command, `npm run check:all`: Show's checks, then Interactive's | today there are five commands to know |
| B4 | GitHub runs `npm run verify` for Show at each push to `dev` | closes the gap of section 2 |
| B5 | GitHub does not package Show when only Interactive's own folders changed, and the other way round. A change in a common package builds both | the machines for Mac are few; without this every push asks for two |
| B6 | Try the guard: add a forbidden import and a changed copy on purpose, see both refused, take them out | a guard that was never seen to refuse proves nothing |
| B7 | The rule in `CLAUDE.md` and `docs/BRANCHES.md` | for people and for agents |

**Done when** both trials of B6 are refused and `check:all` passes.

---

## 6. Part C: the common packages

### The order, easiest first

| # | Package | What moves | Lines | Files of Show that use it | Risk |
|---|---|---|---|---|---|
| C1 | `remote` | the rules of a repeating date; the QR code | 474 | 8 | low |
| C2 | `lamps` | what a lamp is; its channels; its colours; from a value to DMX | 1,225 | 14 for the most used file | medium |
| C3 | `formats` | reading a zip and a GDTF file | about 600 | 5 | medium |
| C4 | `mapping` | corner pin, warp, soft edge, the drawing of a projector, the test pictures; then MPCDI into `formats` | about 1,700 | 11 for the most used file | **high** |
| C5 | `wire` | the format of a DMX frame | 91 | 5 | low |
| C6 | `curves` | the easing curves of a timeline | about 100 | 3 | low |
| C7 | `look` | the colours and sizes of the interface; credits | 128 | 4 | low |

I first proposed the lamps as number one. The measurement changes that: `remote` needs nothing else from Show, so it
tries out the method where little can break.

After C3 the two copied files are gone. After C7 the list of the guard is empty.

### The same ten actions for each package

| # | Action | Why |
|---|---|---|
| 1 | **Write down today's answers.** Give the old code many inputs and keep the results in a file | the only honest proof that nothing changed |
| 2 | Move the files with `git mv` | their history stays readable |
| 3 | Leave a file of one line at the old place, which passes the package on | the other files of Show need no change |
| 4 | Make it independent: no window, no disk, no clock, no memory | then both apps and the tests can use it as it is |
| 5 | Tell both builds and both type checks where the package is | as was done for `tracking` |
| 6 | Interactive uses the package; its door or its copy is removed; the guard's list gets shorter | this is the gain |
| 7 | Let Show's source guards look at the new place | some read a file by its path; a guard that finds nothing must fail, not pass |
| 8 | Compare with the answers of action 1: identical, not "nearly" | |
| 9 | `npm run check:all`, a build of both apps, a hidden start of both. Another agent reviews the change without my opinion of it | |
| 10 | One commit for one package, with the page about it | it can be undone alone |

### What is difficult in each

**C1 `remote`.** Nothing. Only the code of the two remotes is shared; each app keeps its own page for the tablet.

**C2 `lamps`.**
- The files of Show know the complete *Fixture* of Show, with its place on the stage and its LEDs. The package may ask
  only for what it needs: the profile, the mode and the values.
- The types of a lamp profile stand in `shared/protocol.ts`, which 165 files read. They move, and `protocol.ts` passes them on
  under the same names. **No project file changes.**
- One difference is intended and stays in Interactive: an unused moving head looks straight ahead.
- Proof: every lamp and mode of the library gives the same bytes as before.

**C3 `formats`.**
- Show's GDTF importer reads the file, understands it, and saves the result in one go. Only the understanding moves.
  Reading and saving stay in Show.
- Interactive puts limits before it, because a damaged file can hold it for ever. Those limits move into the package, so
  that **Show gets them too**. That is the one change of behaviour in part C, and only for damaged files.

**C4 `mapping`.** The one to be careful with.
- It draws what a projector shows, live, in a show.
- The native engine has the same mathematics in Rust. That stays a second text on purpose; tests compare the pictures.
- Show's guards speak about these files more often than about any other.
- So it goes in three commits: the mathematics, then the drawing, then the test pictures and MPCDI.
- Proof: the same pictures, pixel by pixel. The comparison with the engine opens windows and uses the graphics card, so I
  ask for a moment when this PC is free. Then a try with a real projector **before** any release.

**C5 to C7.** Small. For the colours, a picture of both apps before and after.

### What stays different, on purpose

| | Why it is not shared |
|---|---|
| The timeline | Show has one timeline for a show; Interactive has many small ones inside nodes |
| States | Show's graph over scenes and Interactive's Automata do different work |
| The project file | each app must be able to change its own |
| The interface | different users, different screens |
| The page of the tablet | different buttons; only the rules below are common |
| Starting the native engine | 1,073 lines in Show, 239 in Interactive, for different needs. **Look again after C4** |

Sharing these would tie the apps together and slow both down.

---

## 7. Part D: the repairs reach the Show in use

Parts A to C change no installed app. For the OSC fault there are two ways:

| Way | What | For | Against |
|---|---|---|---|
| **1. The next test build of Show** (recommended) | cut from `dev` after the list of section 4 was tried | nothing extra to do | stable Show 0.38.0 keeps the fault until the next stable version |
| 2. A small stable version, 0.38.1 | only the OSC repair, on `main` | shows in the field get it now | one more release to build, install and try |

The fault needs a **broken** OSC message, sent to the port of the PC. Normal devices do not send that. Way 2 is worth it if
a stable Show runs on a network where strangers can join.

---

### Found in the shared code on 28 December, to repair with this work

- **A damaged HAP film ends the reader** (`native/hap/src/mov.rs` trusts the counts in the file). Interactive reads films in a
  process of its own and now leaves out only that film. Show loads the same reader in its main process, so there the app
  itself would probably close. Read in the code, not tried in Show. The repair belongs into `mov.rs`: check each count, and
  answer with an error. Then both apps have it.
- **Electron** is behind within its own version (42.4.1, 42.11.18 is out), and three smaller libraries of Show or of the
  build have known faults (`js-yaml`, `semver` in the updater, `fflate` in the 3D view). To update with both apps tested.

---

## 8. What can go wrong

| Risk | How it is met |
|---|---|
| Show gets worse through the changes of the engine | A5 and A7 before joining; the list for a person before a release; stable `main` is not touched |
| Somebody works on `dev` at the same time | A9 refuses to join; take the new work first |
| A move changes a number nobody looks at | the answers written down before, compared exactly |
| A guard goes quiet because its file moved | action 7: it must fail when it finds nothing |
| Two copies of a package in one app, each with its own memory (it happened with the LiDAR plugin) | packages have no memory; `verify:plugins` counts the copies in the built app |
| Waiting for a Mac | B5; Windows and Linux decide, the Mac follows |
| We stop in the middle | each commit leaves both apps complete |

---

## 9. How long, and who

My own working time, as an estimate. The waiting is measured: `npm run ix` takes about 3.5 minutes, the last builds on GitHub
21 to 35 minutes.

| Part | Time | Agents |
|---|---|---|
| A | one to two hours, much of it waiting | me; one to review the changes for Show |
| B | about one hour, plus one build on GitHub | me; one to try to get past the guard |
| C1, C5, C6, C7 | half an hour to an hour each | one to build, one to review |
| C2, C3 | one to two hours each | the same |
| C4 | half a day, plus a try with a projector | the same, and one for the comparison of pictures |

Packages are done one after the other, never two at once: they change the same settings files.

---

## 10. When I ask, and when I do not

**I ask before:** each push; each release or tag; installing anything; the comparison that needs the graphics card; anything
that changes the behaviour of Show.

**I do not ask for:** tests, reviews, repairs inside a part that you have accepted.

**After each part** you get a short report: what was done, what was proven, and what was not.

---

## 11. Decisions for the owner

1. **Part A**: join, and push `dev`?
2. **Part B** directly after it?
3. **Part C**: all of it, or only until the lamps and GDTF (C1 to C3) and then look again? Recommended: until C3. That removes
   both copies and leaves the risky one for a quiet week.
4. **Part D**: way 1 or way 2?
