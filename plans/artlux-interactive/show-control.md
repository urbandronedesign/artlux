# Show control: several projects, one after the other

Owner, 2026-12-25: *"we also need the show control in order to sequence multiple projects, we have it in artlux show"* and *"the projects must be portable, all assets etc. in the project folder like in artlux show"* and *"we should access it on our phones and tablets"*.
Drawing: [show-control.html](show-control.html). Show's own: [docs/SHOW-CONTROL.md](../../docs/SHOW-CONTROL.md).

## 1. What it is

**A show** is a list of projects, and a rule for when each one gives way to the next. It has three parts, as in ArtLux Show:

| Part | What the operator does |
|---|---|
| **List** | puts projects in an order, and says how long each one stays |
| **Hours** | *every day at 9:00*, *Mondays*, *once on 20 June*: which project starts, or black |
| **Remote** | the same on a phone or a tablet: what plays, Next, Back, Pause, Blackout, the list and the hours |

## 2. What is the same as in Show, and what is not

| | ArtLux Show | ArtLux Interactive |
|---|---|---|
| Hours | daily, weekly, once | **the same code** (`recurrence.ts`), so "every Monday" means one thing |
| Remote | web page over the local network, 4-digit PIN, QR code, lock, kick | the same code for pairing and QR; a page of our own, for phone and tablet |
| Finding projects | looks through a folder and those below it | the same |
| Changing project | the whole app restarts | **no restart**: the screens fade out and in, and their windows stay. After a failure the app does restart, on the right project |
| Order without hours | no: only by time of day | **yes**: this is what a sequence is |
| Visitors | nobody touches it | **it waits for them**: no change while somebody uses the table |
| Where the list is | on the PC, with full paths | **in a folder, with its projects**, so the whole show is carried in one piece |

## 3. The folder

```
My show/
  show.json          the list, the hours, the rules. Only paths below this folder
  projects/
    Night by the sea/   a whole project, as always
    Autumn table/
```

- A project from elsewhere is **copied in**, as a film is copied into a project. The app says so, and *Edit* opens that copy.
- A project that already lies in the folder is not copied.
- Which monitor, the PIN and the paired phones stay on the PC.

## 4. When does a project give way?

One choice for each row:

| Stays | Means |
|---|---|
| **For** 20 min | a time |
| **For** 3 visits | counted when a visit ends |
| **Until it says so** | the project sends *Next* itself, from a node |
| **Until I press Next** | by hand, or at the next hour |

**Polite change** (on at first): when the time has come and somebody uses the table, it waits until the visit ends, for 5 minutes at most. The operator sees *"waits for the visitor"*. The pages say nothing to the visitor. *Next* pressed by hand does not wait.

**After the last row:** begin again, stay, or black.

**Hours win over the order.** An hour starts its row, and the order goes on from there. An hour that has passed while the PC was off is made good at the start, as in Show.

### Who takes turns, first and last days, closed days

Owner, 2026-12-25: *"the mcp is supposed to do all the scheduling if we provide a list"*. A public place asks for more than one list for every day. Four small things, all optional; a file without them means what it always meant.

| In the tab | In `show.json` | Means |
|---|---|---|
| **10:00 start** Autumn table, *then* Night | hour: `"do": {"start": "a", "turns": [{"row": "a"}, {"row": "b"}]}` | from this hour on only these take turns, in this order |
| *(each)* for 10 min | `{"row": "a", "stays": {"for": "minutes", "n": 10}}` | how long it stays **in these turns**; without it, as in the list |
| **from** 1 June **to** 31 August | hour: `"first": "2026-06-01", "last": "2026-08-31"` | the hour comes only on these days |
| **Closed** 24 to 26 December | show: `"closed": [{"first": "2026-12-24", "last": "2026-12-26"}]` | dark at 0:00 of the first day; no hour comes on these days |

The rules, for whoever reads the file or writes the player:

- **Turns belong to the hour.** They count until the next hour comes. An hour without turns, as today: the whole list, from its project on. `start` is always the first of the turns, and a project is in them once.
- *After the last row* counts for the last of the turns. One project alone just stays.
- *Next* and *Back* go through the turns. *Go* can start any project of the list; afterwards the turns begin with their first.
- A project of the turns that cannot play is skipped. If none of them can, what plays goes on.
- "At 12 only Night until 12:30, then as before" is two hours: 12:00 with Night, and 12:30 with the turns of before. They begin again with the first.
- **After its last day** an hour is as if it were not there: from 0:00 on, what the other hours say holds. If no other hour holds, it is dark. **Before the first day** too, when nothing else holds.
- **After closed days** it stays dark until the next hour. Only a show to which no hour comes any more goes on at 0:00 with its list.
- A closed day ends at 24:00 and begins at 0:00: an evening that goes over midnight into a closed day ends at midnight.
- A restart, or a PC that was off, finds the same as if it had been on: which hour holds is worked out from the file and the clock alone.
- A single date (*once*) holds until the next hour comes, however long that is. ArtLux Show forgets it after 8 days; here a restart in the second week would then show something else.
- No holidays are built in: they are not the same everywhere. The person types the dates.
- Not possible: every second week, the first Monday of a month. Each date is an hour of its own (*once*).

## 5. The change itself

1. The next project is read and checked **before** its turn. If it cannot be opened, it is skipped, the operator is told, and what plays goes on. Never an empty screen.
2. Screens fade to black (1 s; 0 to 10), the lamps too. The windows stay open.
3. The new project starts in its first state: a new visit, no puck facts, no channels of the one before.
4. It fades in when its films and pictures are ready, after 10 s at the latest.

**The room.** Each project has a mapping of its own. In one room that would mean aligning the projectors once for each project. So a show can have **its own room**: outputs with the same name and kind take the mapping, calibration and lamps from it. Aligned once, right for all. An output that a project lacks stays black. The mapping is a saved one, and `putMapping` of `ix-project` puts it on each room (see [slices.md](slices.md)).

**As built** (2026-12-25, `main/stage.ts`, `main/show.ts`, `renderer/stage.ts`):

- The table window holds two pages, and there are two hidden pages for the pictures. The next project gets ready on the second ones, at its first image, 10 s after a change or 60 s before its time. A prepared project takes graphics memory beside the one that plays.
- By hand and by itself it waits up to 40 s for the next one, less its fades, while the old one still plays. Then black, for 10 s at most, and then it is shown without what is missing.
- Black by an hour also empties the table: no project plays then. *Blackout* leaves the table on.
- The page of a project that goes ends with its process: what its scenes kept in the memory goes with it.
- Reading a project repairs a save that was cut off (`readFolder`). That is the only thing a show may write into a project.
- After a crash of the app or the PC the show goes on by itself with what is due, 10 s after the window says so. A person can stop that. Stopped or closed by a person it stays stopped. After 3 times in 10 minutes the room stays dark, with the reason. A folder that is not there yet is looked for every 5 s.
- A project whose page (window, table or pictures) stops 3 times in 5 minutes is skipped with the reason, and tried again at the next round or when it is saved anew.
- A page that ended is not always told by Electron on Windows (`main/unseen.ts`): the engine, started in the same moment, can hold its pipe. So the process itself is looked at.

## 6. Editing and playing are two things

- The show plays only after **Start the show**. It then plays what is **saved**, and never writes into a project.
- With something unsaved it asks first: save, or cancel.
- **Stop the show** gives the editor back, with the project that was open.
- *Start with the computer* (a switch, off at first): the PC starts, the show plays. After a crash, or a page that hangs, the app returns to the row that is due now.

## 7. In the patch

One node, **Show [System]**: inputs *Next*, *Back*, *Go To* (a name) and *Go*; outputs *Name*, *Row*, *Time Left*, *Playing* and *On Start*. While one edits it only says what it would do. An object on the table can so choose the next project.

## 8. Where it is in the app

- Today: a tab **Show** in the dock, beside Outputs, Timeline and Channels.
- In the new interface ([ui-two-ways.md](ui-two-ways.md)): in the place *Room*, for Full. Guided shows only the list and **Start the show**.

## 9. On phones and tablets

- **Nothing to install.** Scan the QR code in the tab *Show*, and the page opens in the browser of the phone (iPhone, iPad, Android). It can be put on the home screen.
- **The same network.** The phone and the PC are on the same Wi-Fi or router; the internet is not needed. One QR code for each network of the PC, with its name; VPNs come last, as in Show.
- **Three pages: Now, List, Hours.** On a phone one at a time, with the three names at the bottom. On a tablet *Now* stays at the left, and *List* or *Hours* is at the right.
- **What one can do:** Next, Back, Pause, Blackout; start any project of the list; change the order, how long each stays, and the hours; start and stop the show. To add a project one needs the PC, because its files must be there.
- **Several at once:** all phones show the same, within a second. The last press counts.
- **Lost connection:** the page says so and comes back by itself. A press that did not arrive is said, never repeated later by itself.
- **Big enough:** buttons of 48 px or more; *Blackout* and *Stop the show* need a long press, so that a pocket does not do it.
- **On the PC itself:** *Open on this computer* opens the same page in its browser, with the same PIN. The server then listens on 127.0.0.1 only, so Windows asks nothing, and at the next start it is shut.
- **A port that is taken** (also by this app itself, just after a crash) is tried again every 5 s by main/show.ts, until it works or the phones are switched off.
- **Windows asks once** if the app may use the network. The tab says so before, and says what to do if the phone cannot reach the PC.

### Security


Off at first. It listens on the local network only when it is switched on; PIN, a limited number of tries, a token for each phone, *Lock*. It can do what its page shows and nothing else: it reads no files and changes no project. It is not the door of the assistant.

## 10. Steps

| | What | Done when |
|---|---|---|
| **S1** | the rules as pure code: list, stays, hours, polite, what is due now (`packages/ix-show`) | a year of days in a test with a false clock; the hours equal Show's for the same entries |
| **S2** | the folder: read, save, copy in, find projects | carried to another place, nothing missing |
| **S3** | the change without a restart: check before, fade, ready, skip | 200 changes in the hidden app: memory does not grow, no window closes, no wrong picture |
| **S4** | the tab **Show** and the node | the walk builds a show with the mouse and plays it |
| **S5** | phones and tablets, beside S4 | paired, locked, kicked; the page at phone and tablet size, upright and lying; two at once; then a real iPhone or iPad and an Android |
| **S6** | the show's own room | one projector aligned once, three projects right |
| **S7** | back after a crash (built 2026-12-25), usage page; start with the computer: not begun | the app killed in the middle comes back on the right row |

S1 to S5 give a sequence that works, also from a phone. Each step is reviewed by somebody who did not write it.

## 11. Decided here, to be corrected by the owner if wrong

- No restart between projects, unlike Show.
- Projects are copied into the folder of the show.
- It waits for the visitor, 5 minutes at most.
- The phone can change the list and the hours, but it cannot add a project or edit one.
