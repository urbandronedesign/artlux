# Two ways to work: Guided and Full

> **Status:** PROPOSAL, 2026-12-25. The owner has not accepted the drawings yet. The chat is built now as a panel in the interface of today (owner: *"i don't see the chat"*).
> **Drawings:** [ui-two-ways.html](ui-two-ways.html), six sheets.
> The owner asked: *"2 type of users, beginner and advanced; for beginners a chat is needed in order to use the mcp; for advanced we have access to all the features"*.
> **Changes an earlier rule:** [building-blocks.md](building-blocks.md) §1 said *no student mode*. What stays true of it: one file, one set of blocks, one gesture to go deeper.

## 1. The audit

Measured in the app of 2026-12-25, window 1440 × 900, a finished piece of 20 nodes just opened. "Small": less than 24 points high or wide.

| Seen | Controls | Small | Words | Canvas |
|---|---|---|---|---|
| Opening a piece | 57 | 19 | 242 | **24 %** |
| The same, Library closed | 41 | 7 | 113 | 41 % |
| Controls (puck designer) | 79 | 9 | 137 | |
| Logic | 56 | 23 | 141 | |
| Timeline | 58 | 17 | 117 | |
| Inside the block Quiz, tree open | 76 | 42 | 252 | 27 % |

| # | What stands in the way | For whom | Weight |
|---|---|---|---|
| 1 | A piece opens with nodes too small to read, in a quarter of the window | both | high |
| 2 | 11 entries at the left without an order; places, panels and help are mixed | both | high |
| 3 | Five of them stand a second time as tabs at the right | both | high |
| 4 | The assistant is an address, a port, a key and four programs. No chat | beginner | high |
| 5 | The first page offers *3D scene*, *2D poster*, *Shader chain*: techniques, not pieces | beginner | high |
| 6 | The table keeps a third of the window, also when nothing stands on it | both | middle |
| 7 | A column of details that is empty until something is selected | both | middle |
| 8 | *New visit*, used all the time, is a small sign; what plays now is said only in *Logic* | both | middle |
| 9 | Some warnings speak to a programmer, and no button goes to the place | beginner | middle |

**Good, and kept:** the nodes and their names, the Library with moving pictures, the windows of *Outputs*, the puck designer, *Learn*, a reason on what is refused.

**Not known:** nobody but the owner has used the app. The counts say how much there is, not where a person stops. §5 tests that.

## 2. The proposal

**One piece, one file, one switch at the top: Guided · Full.** At any moment, nothing is converted. The app remembers the choice on this PC. The first start is Guided.

### Guided
- **First page:** *What do you want to make?* One field, three examples, three pieces that run.
- **Left, the chat.** It answers with words and one **proposal**: what changes, in at most four lines; *Accept*, *Try it*, *No*. The new part is dashed in the piece until then. *Try it* plays it on a copy.
- **Middle, above: the piece that plays**, table, wall and lights together. **Play**: the mouse is a visitor. **Change**: a click on a button, a text or a picture opens its details.
- **Middle, below: its blocks and what comes after what.** It is the *Logic* of the piece, with *+ Block* from the Library.
- **Right, only when something is chosen:** its words, film and colour. At most five fields. *See how it is made* goes to Full, at this block, with *Back to Guided*.
- **Not shown, never in secret:** if the piece holds something that Guided does not show, one line says it: *2 things more in Full*.

### Full
- **Four places, in the order of the work:** Blocks · Controls · Logic · Room. *Room* is *Table* and *Outputs* of today in one.
- **Left, one panel** with three tabs: Library, Content, Tree. **Below, one drawer:** Timeline, Channels, Code, Events. **Right:** Details, Chat. Each opens and closes with one key, and stays as one left it.
- **A live picture** floats on the canvas: choose table or screen, move it, make it large, close it.
- **At the top:** New visit, what plays now, what is to look at (a click goes there), Send to the room.
- **All of today stays:** split view, docking of Channels, code, slices, F1. Only the doors change.

| Canvas in Full, 1440 × 900 | |
|---|---|
| left panel and details open, drawer closed | 54 % |
| all open, as drawn | 43 % |
| all closed | 90 % |

A piece opens at the size where names can be read, on the block that plays. *Fit* still shows all.

## 3. The chat

- **In the app, with the tools we have.** The eight tools of [mcp.md](mcp.md) are called inside the app: no address, no key to copy. The door for other programs stays as it is, in Settings.
- **The model is chosen once.** All three speak the same language (chat messages with tools):
  1. **LlmOnLan** of the class: it announces itself on the network. Proposed first, no account.
  2. **Claude**, with one's own key, kept sealed by the system.
  3. Another address and key, such as a model on this PC.
- **It proposes, the person decides.** As decided before. What the app checks: the edits fit, no new error, a visit plays to its end. If not, the reason goes back to the model, at most three times.
- **It builds with blocks first**, nodes second, code last. Small models do this well enough, or not: §5 measures it before the interface is built.
- **Without a model, Guided works:** ready pieces, *+ Block*, details.
- **Said before the first message:** what leaves this PC and where it goes.
- **Never:** files, lights, projectors, saving, sending to the room.
- Off while the public is there.

**Built 2026-12-25** as a panel in the interface of today; the new layout takes the same panel. A block that is not in the piece yet comes with one edit, `addBlock`. Trial U2 is ready, not run: `packages/ix-chat/bin/trial.ts`.

## 4. Order of work

| Step | What | Done when |
|---|---|---|
| **U0** | The owner accepts or changes the drawings | |
| **U1** | A drawing one can click, Guided and Full, with the real words | the owner has done the ten tasks of §5 in it |
| **U2** | Trial of the chat without an interface: twenty wishes of beginners, on the model of LlmOnLan and on Claude | we know how many proposals are right at the first and at the third attempt |
| **U3** | Full: four places, one panel, one drawer, top bar. The largest gain for today's user, and no new risk | all walks of today pass; nothing has lost its door |
| **U4** | Guided without chat: first page, piece that plays, blocks, details | a piece from nothing to playing in five minutes |
| **U5** | The chat, in both ways | the twenty wishes, in the app |
| **U6** | Trial with three beginners and two who know, repairs, help pages | |

U2 can run beside U1. If small models fail in U2, the chat is offered with larger ones only, and Guided leans on ready pieces.

## 5. How we will know

Ten tasks, timed, today against the new one: open and play · change a title · put one's own film · add a quiz at the end · one button more on puck 1 · find why a button does nothing · another order of two blocks · open a block and change a node · bend a picture on the wall · send to the room.

**Aims:** a beginner does the first five without help, in fifteen minutes. In Full, at most 30 controls at the opening instead of 57, and never two doors to the same thing.

## 6. To decide

| Question | Proposal |
|---|---|
| The names *Guided* and *Full* | yes |
| Which model first | LlmOnLan |
| First step in code | Full (U3) and the trial of the chat (U2), side by side |
