# ArtLux Interactive: start here

ArtLux Interactive makes pieces for a touch table. Visitors move pucks and press buttons; films, 3D scenes and lights
answer. It is an app of its own, beside ArtLux Show and the Calibrator.

It comes only as a test build so far. [How to install it](INSTALL.md).

## The first ten minutes

1. Start the app and press **Open the example**. It is a small piece that runs.
2. Look at the tab **Table** on the right. Press **Puck 1** to put a puck down, and press its buttons with the mouse. You
   need no real table for this.
3. Open the tab **Outputs**. There you see what each screen and each strip of lights gets.
4. Press **Learn**, at the bottom left. The lessons go step by step, and each one is a piece that already works.
5. Click any node and press **F1**. You see what it does, and a small patch that shows it.

Now make your own: **New project**, or one of the pieces under **Begin with**.

## Two ways to work

| | For whom | Read |
| --- | --- | --- |
| **Say it in the chat** | You have an idea and do not know the nodes. Write it, or show a sketch. | [The chat](INTERACTIVE-CHAT.md) |
| **Connect nodes** | You want to decide everything yourself. | [All the nodes](INTERACTIVE-NODES.md), then [make your own](INTERACTIVE-YOUR-NODES.md) |

You can mix them. What the chat makes are ordinary nodes, and you can change each one by hand.

## The words

| Word | What it is |
| --- | --- |
| **Project** | One piece, in one folder. Films, pictures and fonts lie in it too, so you can carry the folder to another PC. |
| **Canvas** | The page with the nodes. |
| **Node** | One small tool: a film, a colour, a screen. A wire carries its result to the next one. |
| **Block** | Some nodes in one box, with inputs and outputs of its own. |
| **Puck** | A thing that lies on the table. Each of the two can have its own buttons and sliders around it. |
| **Channel** | A value with a name that every part of the piece can read. |
| **Output** | A place in the room: the table, a screen, a strip of lights. |
| **Show** | Several projects, one after the other. |

## From the desk to the room

1. Save the project first. A new project has no folder before that, and files are copied into its folder.
2. Set each screen and strip in **Outputs**.
3. If a projector lights several things, or stands at an angle, open **Mapping**: [slices](INTERACTIVE-SLICES.md).
4. Switch on **Send to the room**. The screens go full screen on their displays, and the strips light up. Before that,
   nothing goes to the lamps.
5. **Blackout** makes the screens and the lamps black at once. The table stays on.

For several projects in one day: [a show](INTERACTIVE-SHOW.md), and [a schedule from a list](INTERACTIVE-SCHEDULE.md).

## If something goes wrong

| What you see | What to do |
| --- | --- |
| **The app did not close normally** | Press **Recover it**. What was not saved is kept. |
| You pressed **Do not recover it** by mistake | Open the project, then **File ▸ Bring back what was not saved**. |
| Something changed that you did not want | **Ctrl+Z**. A change of the chat is one step too. |
| The lamps stay dark | Is **Send to the room** on, and **Blackout** off? |
| The chat does not connect, or gives an error | [The chat ▸ If it does not work](INTERACTIVE-CHAT.md#if-it-does-not-work) |
| The show stopped, or does not go on | [A show ▸ When the app or the PC stops by accident](INTERACTIVE-SHOW.md#when-the-app-or-the-pc-stops-by-accident) |

## What is not tested yet

Nobody has used it yet with a real touch table, real pucks, a projector or lamps, or on a Mac or a Linux PC. Try it in
your room well before the day you need it.
