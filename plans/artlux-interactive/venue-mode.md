# Venue mode: one app, locked, that starts and repairs itself

> Plan only, nothing is built. Written 2026-12-26 after the owner's question: *"for venue do you think it's better to compile an app or have the same broadcast system we have in ArtLux Show?"*
> Part of [ArtLux Interactive](../artlux-interactive.md). It continues [show-control.md](show-control.md) (step S7, *start with the computer*) and [project-and-venue.md](project-and-venue.md) (§6, *Before opening the doors*). Show's own way: [docs/WATCHDOG.md](../../docs/WATCHDOG.md).

## 1. The answer

**The app is installed once on the PC of the venue. A piece is a folder that it plays.** No program is compiled for each piece.

| | A program for each piece | One app with a venue mode |
|---|---|---|
| Change one sentence | build, sign, install, test again | send the new file |
| A bug in ArtLux is repaired | every old program keeps it | one update repairs all pieces |
| Windows, macOS, Linux | three builds for each piece | none |
| Table, mapping, pucks set in the room | lost or built in | stay on the PC |
| A student hands in a piece | needs the build tools | one file |

A compiled program has two real advantages: one double-click, and nobody changes the work by accident. §5 and §6 give both.

## 2. What is there, and what is missing

Read in the code on 2026-12-26.

| Need | Today | Missing |
|---|---|---|
| Several projects, hours, phone and tablet | there ([docs](../../docs/INTERACTIVE-SHOW.md)) | |
| What should play now | there: worked out from the schedule and the clock | in venue mode, nothing beside it (§3): today the app also keeps *it plays* and *stopped by a person* |
| Goes on after an accident | there, but **only when somebody starts the app** | start by itself |
| A page of the app dies | it is loaded again (`wake.ts`, `table.ts`, `studio.ts`, `browser-output.ts`) | |
| The table hangs but does not die | nothing looks at the pictures of the table while a show plays **[to check in detail, V2]** | a pulse for each output |
| The whole app dies | nothing starts it | a guard outside the app |
| Too many accidents | dark after 3 times in 10 minutes, with the reason | one rule for both guards |
| The PC or the screen goes to sleep | **nothing prevents it**: no `powerSaveBlocker` in the repo, in Show neither | V1 |
| Questions in a window ("does not answer: Close it / Wait") | they wait for a person, behind the picture | in venue mode no window ever asks |
| Leaving the picture | `Esc` uncovers the app, for everyone | a code |
| Bring a piece to the venue | copy the folder of the show by hand | one file |
| Is the room ready? | faults stand in different places | one list |

## 3. One source of truth: the schedule

Owner, 2026-12-26: *"normally there is a scheduling so we should have only one source of truth"*.

**What the room does at a moment is worked out from two things only: the schedule of the show and the clock.** `lastHour(file, now)` in `packages/ix-show/src/hours.ts` does this already, with first and last days, closed days and turns. In venue mode nothing else may say whether the show plays.

| The schedule says | The room | The PC |
|---|---|---|
| a project, or several in turns | they play | awake, watched |
| black, or a closed day | dark, no project runs | the screens may sleep, the PC stays on; the moment for a fresh start and for a new version |
| no hours at all | the list plays from the moment the PC is on | awake, watched |

**So these are not kept anywhere:** "the show was running", "the show was stopped", "start again after an accident", an hour for the night, a mark for the guards. After an accident, a power cut or a weekend, the app asks the schedule and does what it says. Without venue mode, on the author's desk, *Start* and *Stop* stay as they are today.

**A hand is an exception with an end.** *Blackout*, *Pause*, *Go to* and *Stop* on the phone hold **until the next hour of the schedule**; then the schedule holds again. The phone always says it: *"Stopped by hand until 10:00 tomorrow"*. The exception is kept with its end, so a restart in between does not undo it.

| Somebody wants | They do |
|---|---|
| dark now, tomorrow as usual | *Stop*: ends by itself at the next hour |
| dark from Monday to Wednesday | write *Closed* into the schedule |
| to work on the PC | go in with the code: the schedule waits until they leave, and the phone says so |
| no show on this PC any more | switch venue mode off |

A show without hours has no next hour. There a stop holds until somebody presses *Start* or the PC is switched on the next time, and the phone says that too.

**One schedule, in one place.** It is in `show.json` on the PC of the venue. The tab *Show*, the phones and the chat all change this same file. The show that this PC plays is chosen once, with venue mode.

## 4. What it is for the three people

- **The author** presses *Export for a venue*. One file.
- **The technician** installs the app, opens the file, sets the screens and the mapping, reads one list, presses *This PC is a venue*.
- **The operator** switches the PC on in the morning. After that: a phone, or nothing.

**Venue mode is a setting of the PC, never of the project.** So the same folder opens normally on the author's desk.

## 5. Locked

When venue mode is on, the app opens straight into what the schedule says. No editor, no chat, no MCP server, no menus, no *Open recent*.

- **Out with a code:** hold a finger for 5 seconds in one corner of the table, or press `Esc`; then type the code (4 to 8 digits, set by the technician). After five wrong codes: one minute of waiting. Nothing of it is visible to visitors. If nobody types, it closes after 15 seconds and the piece has never stopped.
- **From the phone too:** a paired phone may restart the app, start the check, or let the technician in for ten minutes. *Lock* on the phone page stays as it is.
- **The code is forgotten:** starting the app with a keyboard and `--studio` opens the editor without the show. Whoever has the keyboard and the Windows account has the PC; the app does not pretend otherwise.
- **No window asks anything.** Each question of the app gets a fixed answer in venue mode, written to the log. A list of all of them is the first work of V3.

**What it does not do.** It protects from visitors' hands, not from an attacker. The app cannot stop `Ctrl+Alt+Del`, the Windows key, or updates. The list in §7 says what to set in Windows: a Windows account only for the show, no keyboard at the table, edge gestures off, hours for updates.

## 6. One file for the venue

*Export for a venue* packs the folder of the show into one file, working name `.artluxshow`. Double-click opens it.

**Inside:** all projects with their assets, the list and the hours, the version of the app it was made with, and a sum for each file, so that a half copied file is noticed.
**Never inside:** sketches and references for the chat, conversations, keys, PINs, paired phones, the paths of the author's PC.

**A new version must not destroy the work done in the room.** That is the most important rule here:

| Belongs to the piece: replaced | Belongs to the PC: kept |
|---|---|
| projects and their assets | **the schedule: list, hours, closed days**; mapping, which output is which screen, size and place of the table, taught pucks, sound output, code, phones |

If the piece has a new output that the PC does not know, the check says so before the change.

**The schedule in the file is a proposal.** The first time it is taken. Later the one of the venue counts, because its opening hours were set there. If the two differ, both are shown side by side, and the technician keeps theirs (the start value) or takes the new one, whole. They are never mixed. A new project that no hour knows is named: *"Night garden is new and is not in your schedule."*

1. The file is unpacked beside the old version, never over it.
2. Every sum is right, no name leads out of the folder, there is room on the disk.
3. It is checked (§7). With something red, the old version goes on.
4. The change happens when the schedule says black, or at once if the technician says so.
5. The last version stays. *Back to the version before* is one press, on the phone too.

A file made with a **newer** app is refused in plain words, with the version that is needed.

## 7. The check before opening

One page, one line for each thing: **right**, **look at this**, **stops the opening**. It runs when a file is brought in, at each start, and when the phone asks.

| Stops the opening | Look at this |
|---|---|
| the screen of the table is missing | another screen, strip or lamp is missing |
| a file of a project is missing or damaged | less than 10 % of the disk is free |
| the table gives no touch | a puck of the piece was never seen on this table |
| a project cannot be opened | the sound output has changed |
| the app is older than the file | the PC may go to sleep; Windows edge gestures are on; an update waits |
| another ArtLux app holds the outputs | the graphics card is not the one of last time |

*Try the room* goes through it with a person: each screen says its name, one sound, each puck once, ten fingers.

**With a red line the visitors see a stand-in picture**, one for each show, black if there is none. The reason goes to the phone and the log, never to the table.

## 8. It starts and repairs itself

**Start with the PC.** At sign-in, after 20 seconds, so that screens and network are there. Signing in to Windows without a password is a decision of the venue; the list explains it, the app does not change it.

**Stay awake.** While the schedule says that something plays, neither the PC nor its screens sleep. This is useful without venue mode too.

**Three guards, each for what the one before cannot see:**

| Guard | Sees | Does |
|---|---|---|
| **1. The page** (there today) | a page has died | loads it again |
| **2. The app** (new) | no picture from the table or a needed output for 10 s, though the schedule says that something plays | loads that page; if it does not help, starts the whole app again |
| **3. The system** (new) | the app is not running | starts it, within a minute |

- **A pulse, not a guess.** Each page says once a second how many pictures it has really shown. *Pause*, *Blackout* and the change of projects (up to about 40 s for a heavy one) are known and are not faults.
- **On the wire too:** if a show should send to lamps and nothing leaves for 15 s, that is a fault, as in Show.
- **One brake for all:** 3 starts in 10 minutes or 6 in an hour. Then the stand-in picture, the reason on the phone, and no more tries until a person presses.
- **No guard decides anything.** Guard 3 knows one rule: in venue mode the app runs. It never knows if the room is dark; the app asks the schedule. So Show's mark *stopped on purpose* is not taken over, and nobody finds a dark table in the morning because of a mark from the evening. While somebody works with the code, guard 3 waits.
- **A fresh start**, if a long run shows that it is needed: at the first black of the schedule after 24 hours, never at an hour of its own. A show that is never black gets one hour of black written into its schedule, visible for all.

**Guard 3 on each system.** Windows: a scheduled task as in Show, with its own name and marks, so that Show and Interactive on one PC do not start each other. macOS: a `launchd` agent. Linux: a `systemd` user service. Only one ArtLux app may hold the outputs, so guard 3 waits while Show or the Calibrator runs.

**Taken from Show:** the rules and the names of the faults (`src/main/watchdog.ts`), the script of the task. The code is tied to Show's own settings and pages, so the rules go into a small shared package and each app brings its own ears. **Show's behaviour must not change.**

## 9. What was it, last night?

One file of plain lines for each day, 60 days kept: starts, faults with their reason, changes of projects, versions brought in, the check of the morning. No visitors, no names. The phone shows the last ten, and *Save the log* makes one file to send to us.

## 10. Steps

Each step is useful alone and ends with its usage page.

| Step | Contents | Done when |
|---|---|---|
| **V1** | the schedule alone decides (§3); stay awake; start with the PC | the PC is switched off and on at ten moments of a week with hours, turns and a closed day: each time the room shows what the schedule says, also after a stop by hand |
| **V2** | the pulse; guard 2; guard 3 on Windows; one brake; the log | killed, frozen and crashed on purpose, each comes back; a fault that stays ends in the stand-in picture |
| **V3** | locked, the code, no window that asks | someone who does not know the code tries for 10 minutes with ten fingers and does not get out |
| **V4** | the check, *Try the room*, the stand-in picture | each line of §7 is made wrong once, and is found |
| **V5** | export, bring in, change, back | mapping and pucks are the same after an update; a damaged file changes nothing |
| **V6** | guard 3 on macOS and Linux | the same trials there |
| **Later** | the small player: this app without editor, chat and MCP, for people who have no ArtLux. One player for all pieces | |

**Order:** V1 and V2 first, because a dark table is worse than an unlocked one. V3 before the first public opening. V4 and V5 before the first piece of a student goes to a venue.

**Trials that need the real room or the owner's yes:** the lock on the real table; a power cut; a start with the projectors still cold; the long run of 8 hours (postponed by the owner).

## 11. To decide

| | Proposed |
|---|---|
| 1. Way out | a corner held for 5 s and a code, and the phone |
| 2. ~~Stopped on purpose, and the next day?~~ | **decided by the owner: the schedule says it** (§3) |
| 3. A stop by hand | holds until the next hour of the schedule, not longer |
| 4. Something needed is missing | the stand-in picture, not a half piece |
| 5. A new version brings another schedule | the one of the venue stays, unless the technician takes the new one |
| 6. First to build | V1 and V2 |

## 12. Not proven

- That the table's page can hang without being noticed: read in the code, not tried.
- A scheduled task without administrator rights; the start before the screens are awake; `launchd` and `systemd` with our packages.
- How large an export becomes, and how long it takes on a slow stick. With films it may be several GB.
- Whether Windows still shows something over a full screen in this mode (updates, touch keyboard, notifications).
