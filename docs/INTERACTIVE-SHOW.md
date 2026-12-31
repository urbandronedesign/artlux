# ArtLux Interactive: a show of several projects

A show plays several projects in one room, one after the other. The screens and the table stay open in between.

## Make a show

1. Press **Show…** on the start page, or open the tab **Show** beside your project.
2. Press **Make a show** and choose a name and a place. A show is a folder. **Open a show** takes one that you have.
3. Press **Add a project** for each one. A project from elsewhere is copied into the folder of the show.
4. Say for each row how long it stays: some minutes, some visits, until it says so, or until you press Next.
5. Press **Start the show**.

You can carry the folder to another PC: everything is in it. How each screen stands is set on each PC, in *Outputs*.

*Until it says so*: the project itself goes on, with the node **Show**. Wire an event to *Next*.

## Settings of the list

| Setting | What it does | In a new show |
| --- | --- | --- |
| **After the last** | *Begin again*, *Stay there* or *Black* | *Begin again* |
| **Wait for visitors** | When a change is due while somebody plays, it waits so long at most: 1 to 30 minutes, or *No* | 5 min |
| **Fade** | How softly one project gives way to the next: 0 to 10 s. Each row can have a number of its own | 1 s |

**Who is a visitor.** A finger on the table or on a screen, a puck, and, with the node *People*, somebody on the floor.
A visit begins when the first one comes and ends when nobody has been there for 20 seconds. Somebody who has not moved
0.3 m for 10 minutes does not count any more: a sensor may take a chair for a person, and the chair would hold up the
show for ever.

To change the order, pull a row, or use the arrow keys on its handle. The button **…** of a row has: **Play it now** (or
**Start the show here**), **Edit**, **Leave it out**, **Once more in the list** and **Remove from the list**.

## While it plays

- **A show plays what is saved.** With something unsaved the app asks before. If you do not save, your work waits until you stop the show. When a phone or an hour starts the show nobody is asked, and your work waits too.
- **You cannot edit meanwhile.** *Stop the show* gives your project back, with its Undo and the places of its outputs. A question that was open when the show started is closed, and nothing is done.
- **Next, Back, Pause.** *Pause* keeps the project that plays now.
- **Blackout** makes the screens and the lamps black, and all sound silent. The table stays on. The piece goes on, so the sound comes back in the middle, not at its beginning.
- After *Stop the show* nothing goes to the lamps until you press *Send to the room* again.

Between two projects the room is black and silent for a moment. The next one gets ready before that, while the old one still plays.
Each project begins as new: nothing of the visitors before is left in it.

A project that cannot be opened is skipped. What plays goes on, and the reason stands in the list.
The same happens when the page of a project stops again and again. It is tried again in the next round, or when you save it.
A screen that the next project does not have stays black.

## When the app or the PC stops by accident

Start the app. The show goes on by itself after 10 seconds, with the project that is due now.

- Press **Do not start** if you do not want that. It then waits for *Start the show*.
- If the folder of the show is not there yet, the app says so and tries again every few seconds.
- If the app stopped 3 times in 10 minutes, the room stays dark and the tab *Show* says why. Press **Start the show**, or **Back to the projects**.

If you closed the app yourself, the show does not go on by itself. The app does not start together with the PC.

## Hours

Press **Add an hour** to start a project, or to make all black, at a time of the day. Each hour counts *Every day*, on
*Some days* or *Once*. With **Then…** you say which projects take turns from that hour on. **Closed days** are days on which
it is dark all day.
You can also give a list to the chat: [a schedule from a list](INTERACTIVE-SCHEDULE.md).

## On a phone or a tablet

1. In the tab Show, press **Remote** and switch on *They can control this show*.
2. Windows may ask if the app can use the network. Choose *Allow*.
3. Scan the code with the phone. It must be on the same Wi-Fi as the PC.

The phone shows what plays, the list and the hours. *Blackout* and *Stop the show* need a long press.
*Lock* lets the phones look, but not press. *Remove* sends one away and makes a new PIN, so that it cannot come back with the old one. The other phones stay.

## On this computer

Press **Remote**, then **Open on this computer**. The same page opens in your browser.
It needs no phone, no Wi-Fi and no question from Windows, and no other device can reach it. *Close it* ends it.

## When something is wrong

| You see | Do this |
|---|---|
| A phone cannot reach the PC | Same Wi-Fi? Not one for guests? Then open *A phone cannot reach this PC?* in the tab |
| *No connection* on the phone | Wait: it comes back by itself. Press again, nothing is sent later |
| *Another program uses the port* | It is tried again every few seconds. If it stays, close the other program |
| *Too many wrong PINs* | Press *New PIN*. The paired phones go on |
| *It is skipped* in the list | Read the reason, open the project with *Edit*, repair it and save. The app looks at it again each minute |
| After *Next* the old picture stays for a while | The next project is heavy and still gets ready. It comes after about 40 seconds at the latest |
| *The show was stopped by accident and cannot go on yet* | Plug in the disk with the show, or press *Do not wait* |
