# How a node looks and behaves

> **Status:** PROPOSAL, 2026-12-24. Nothing is built, and nobody has tried it. Part of [ArtLux Interactive](../artlux-interactive.md); completes [tools-and-templates.md](tools-and-templates.md) §3.
> **Drawings, at real size:** [node-design.html](node-design.html). **Which nodes:** [nodes.md](nodes.md). **Rules for authors:** [node-standard.md](node-standard.md).
> Colours, type and sizes are the tokens of [DESIGN-SYSTEM.md](../../docs/DESIGN-SYSTEM.md). Sizes are a first guess, to correct in step S3.

> **Confirmed on 2026-12-24 (owner):** wires go **from left to right**, as drawn here. From top to bottom was tried and refused. The latest canvas is [ui-nodes.html](ui-nodes.html); all logic is in the node *Automata* ([parts.md §2](parts.md)).

## 1. In short

- **One frame for every node.** Same width, same rows, same sockets, whoever made it.
- **Colour means selection or status, nothing else.** Kinds of wire are told by shape and line; families by a small mark.
- **A value is written where it leaves a node.** You read a patch without opening anything.
- **A node always says what is wrong, in its foot:** what, where, what to do.
- **The author describes, the app draws.** So every library looks like one system.

### What is needed first

| Step | Needed |
|---|---|
| **S2** (no canvas) | only the words: names, labels, units, families, "what it waits for", messages |
| **S3, first 10 to 15 nodes** | the frame · 4 sockets, 4 wires · number, switch, choice, colour, point, text, file · rest, pointed at, selected, waiting, error, asleep · refused wire · browser · note |
| **With *States*** ([version 1](nodes.md)) | the look of states and arrows (§6) |
| **After students have tried** | previews · off · slow · zoom levels 2 and 3 · frame · "for each puck" look · projected view · foot of library nodes |
| **When a piece asks** | newer version · "remembers" mark · table · making wires from the keyboard |

## 2. What we take from the shader editor

Read in the code on 2026-12-24, in `plugins/shader/src/ShaderNodePanel.tsx` (lines in brackets).

| Today | We |
|---|---|
| React Flow canvas, dots every 16 px, wheel zoom, box selection, `Ctrl+G`, Delete (1263–1303) | **keep** |
| Node: `surface-2`, `line-2` border, title bar on `surface-3`, inputs left, choice, outputs right (125–175) | **keep** |
| A number field on inputs that are not wired; a wire hides it (136–147) | **keep**, and show the value that arrives |
| A *choice* sits in the node, other settings in the side panel (152–167) | **keep**, and add *file* |
| Selected = accent border; a selected wire is accent and thicker (128, 717) | **keep**; the border becomes a ring outside, so an error border stays visible |
| Browser at the cursor, families, search in names, other words and descriptions, "takes / makes" after a dropped wire (199–379, `nodeSuggest.ts`) | **keep**; add the description in the row, levels, F1 |
| Side panel, 208 px (1348) | **keep**; 256 px, for units and French |
| **One colour per type of port** (53–56), five of the six not even tokens | **change**: against the owner's rule. Shape and line instead. |
| Text of 9 px in fields (79, 160) | **change**: 10 px is the floor of the design system |
| Wire in `line-2` (717): 1.7 to 1 on the canvas | **change** to `text-3`: 5.6 to 1 |
| Width from 148 px, 9 px sockets | **change** to 208 px and 10 px, with a 24 px target |
| Compatible inputs are not shown while dragging; a refusal is silent (793–797) | **change** (§4) |
| One message line for the whole canvas (1340) | **change**: the message is in the node. The line stays for tips. |
| No live value, preview, time, error per node | **new** |

## 3. Anatomy

| Part | Size | Look |
|---|---|---|
| Grid | 8 px; dots every 16 px | canvas `surface-0`, dots `line-1` |
| Width | **208 px**, always | `surface-2`, border 1 px `line-2`, radius `r-md` |
| Header | 24 px | `surface-3`; family mark 12 px; name 12 px, weight 600, `text-1`; time and sign on the right |
| Row | 24 px, one per input, output or setting | label 11 px `text-2`; value 11 px Plex Mono `text-1`; unit 10 px `text-2` |
| Control | 72 × 20 px, right side | `surface-0`, border `line-2` |
| Preview | 64 px high + 8 px | `surface-0` |
| Foot | 24 px or more, three lines at most | 11 px `text-2`: a message, or who made the node |

- **Order:** choice or file, inputs, outputs, preview, foot. Main input and main output first, as in the standard.
- **Four inputs and four outputs are shown**, plus every one that is wired or changed. The rest is behind "5 more". The app does it; the author only orders them.
- **Family marks:** In (arrow to a bar), Values (wave), States and events (line to a diamond), Lists (nine dots), Things (cube), Out (bar to an arrow). One colour, `text-2`.
- **Time** appears only while a wire is pointed at, then on every node ([node-timings.md](node-timings.md)); below 0.1 ms it says so.
- Nodes snap to 8 px and rows are 24 px, so two sockets can always be aligned.

**Zoom.** From 60 %: everything. From 25 to 60 %: the name, large, with sockets, wires and state. Under 25 %: the family mark, the state, names of frames. Nothing moves when you zoom, and wires keep their thickness.

## 4. Sockets and wires

| Kind | Socket | Wire (`text-3`) |
|---|---|---|
| **Value** | circle | 1.5 px |
| **Event** | diamond | 1.5 px, dashed 6–4 |
| **List** | double circle | double: two lines, 5 px in all |
| **Thing** | square | 4 px |

- Full = wired, hollow = free. Drawn 10 px; the target is 24 px.
- An input that takes *one value or a list* shows a circle, and takes the shape of what is wired to it.
- **Several wires** (lists, things): one numbered row per wire, and a last row "add". Drag a row to change the order.
- **Which picture, which light?** Things are not all alike. The type is in the tooltip and the side panel; dragging a wire shows what fits.
- **While dragging:** places that fit get an accent ring; the others dim. "+ 1 node" marks a place that needs a converter. Dropping there asks: *"A value cannot go into an event. Put a **Threshold** between them?"*
- **Live value:** always at the output, and at the wired input ("12, repeated" for a short list). Pointing at a wire shows its value and its last 5 seconds. An event shows how long ago it came.
- **Asleep:** the wire keeps its shape and fades to `line-2`; a moon and the word "asleep" replace the value.
- **Broken** (the input no longer exists): `danger`, a cross at its end, and the old name of the input.

## 5. States

| State | Look | Words |
|---|---|---|
| Rest | border `line-2` | |
| Pointed at | border `text-3`, the app's 5 % white film | tooltip |
| **Selected** | 2 px `accent` ring, outside | |
| Off (bypassed) | name struck, no values | "Off" |
| Asleep | moon on the rows concerned, not on the node | "asleep" |
| Waiting | sign ⊙ with three dots, no colour: normal for a new node | "No points yet. Wire a list to **Points**…" |
| **Error** | `danger` border and cross; values "held" | what, where, what to do |
| **Slow** | `warn` triangle, the time | "3.1 ms of the 8 there are. Try fewer points." |
| Missing node | "?" sign, its id as name; wires and values kept | "Not in the project. **Find its library**" |
| Newer version | small tag "v2 ↑" | in the side panel |
| Remembers | small clock | the side panel says what, with *Forget now* |

- **One sign and one message.** The worst wins: missing, error, waiting, slow, newer version. "1 more" opens the others.
- **Selected and pointed at combine with everything**, because the ring is outside.
- **Off** wins over waiting, error and slow: the node does not run. Its main output gives its first input if both have the same type; if not, a thing is not drawn and a value is asleep.
- **Slow** = over 2 ms, the limit of *heavy* in the standard.

### Contrast, computed (WCAG)

| Pair | Ratio | Needed |
|---|---|---|
| `text-1` on `surface-2` / `surface-3` | 13.6 / 11.7 | 4.5 |
| `text-2` on `surface-0` / `surface-2` / `surface-3` | 6.9 / 5.9 / 5.1 | 4.5 |
| `text-3` on `surface-2` | 4.8 | 4.5 |
| `text-3` on `surface-3` | **4.2: not for text.** The time in the header is therefore `text-2`. | 4.5 |
| wire `text-3` on `surface-0` | 5.6 | 3 |
| `accent` ring on `surface-0` | 7.9 | 3 |
| `danger` on `surface-0` / `surface-2` / `surface-3` | 5.0 / 4.3 / 3.7: border and sign only, never the message | 3 |
| `warn` on `surface-3` | 7.4 | 3 |
| `state-active` on `surface-2` | 8.2 | 3 |
| `line-2` on `surface-0` (node border, asleep wire) | 1.7: never the only sign | |

## 6. Kinds of node

| Kind | Difference |
|---|---|
| Ordinary | none; the app's own nodes have no foot |
| Group | foot "Group · 6 nodes" |
| For each puck | a second edge behind, a tag "×2" (copies running now) |
| Shader | foot "Shader Nodes inside" |
| Yours | foot "Yours · nodes/swarm.js" |
| Library | foot "Library · Motion 1.2.0"; read only, *Duplicate and edit* |
| Note | text 13 px on `surface-1`, no sockets |
| Frame | a border and a title of 14 px; moving it moves what it holds |

A message takes the place of the foot. Double-click opens any node. A path at the top (*Patch › Breathing field*) says where you are, and `Esc` goes back up.

### The States node (proposed)

What it does is in [states.md §7](states.md). Here, only its look.

- **Closed:** an ordinary node, one row per state. The row *is* the output 0 to 1. The active row has an amber bar (`state-active`, as in Show), a full dot, a bold name and its seconds. *State*, *Seconds*, *Entered*, *Left* and *Restart* follow, the rare ones behind "4 more". "Each puck" adds the second edge and "×2".
- **Open:** boxes of 128 × 48 px and arrows. An arrow says **when** (event, condition, or after N seconds) and **if**.
- **Active state:** 3 px amber border, dot, seconds. **Last arrow taken:** amber, 3 px, "taken 12 s ago". **Refused move:** a bar across the arrow, and "refused 4 s ago: **Ready** is off". No colour, because a refusal is not a fault.
- **Not a group:** a group shows its number of nodes and opens on nodes and wires. States shows its states and opens on boxes and arrows. **A wire never has an arrowhead; a move always has one.**
- **The story uses the same look:** blocks are boxes, exits are arrows, with the same signs for active, taken and refused. One difference: a tap is never written on an exit, only its name, "asked: *Film*". In the story view a film block is as wide as it is long.

## 7. Controls

| Type | In the node | Gesture |
|---|---|---|
| Number | value and unit; grey fill = place between its limits | drag sideways, `Shift` = fine; double-click to type |
| Switch | position **and** "on" / "off" | click |
| Choice | full width, or beside a label | click |
| Colour, palette | a swatch of the value itself | click |
| Point | "centre" or "120, 40 mm" | type, or move it on the table |
| Text | one line; longer ones in the panel | click |
| File | its name | click, or drop a file |
| Table | "12 rows · 4 col."; opens in the panel | click |
| Event | *Send*, to test | click |
| Thing, list | what happens when empty: "automatic", "needed" | wire it |

- **In the node:** inputs that are not wired, one choice, one file. **In the side panel:** everything, with the sentence about each input, limits, "reset" and what the node remembers.
- A number is kept only if it is valid, as today (`ShaderNodePanel.tsx`, 71–85). Out of its limits, it is brought back and the limit is shown.

## 8. Browser, messages, empty canvas

- **Browser:** double-click or `Tab`. Families first, in the order of the flow, then *Yours* and libraries. Each row: mark, name, one sentence. 320 px wide.
- **Levels:** *First day*, *First week*, *All*. They filter browsing only. **Search always finds everything**, in English and French, and shows the level if it is higher. F1 opens the help patch of the row.
- "count" or "score" answers: *this is a variable*, and offers to create it.
- **Message:** what, where, what to do; two sentences; names in bold are links. The program's own text is behind "details".
- **Empty canvas:** *Scene out* is already there and says what it waits for. Beside it: "Double-click to add a node", and three starting patches.

## 9. What an author controls

| The author chooses | The app decides |
|---|---|
| name, family, labels, units, limits, order | colours, type, sizes, width |
| the sentence, other words to search | sockets, wires, family marks |
| what an empty input says (`empty`) | states, signs, place of messages |
| **which output** is shown as a preview | how a preview is drawn |
| the text of a problem | |

**No drawing by the author inside a node, and no own icon.** A preview is chosen by naming an output; the app draws it by type: number = trace, list of points = dots, colour = swatch, picture = thumbnail. It costs little and stays alike.

**Proposed for [node-standard.md](node-standard.md)** (not added there):

- *37. A node does not draw itself. `preview: 'name of an output'`, or nothing.* MUST, check: yes.
- *38. A name has 26 characters at most, a label 20, in each language.* SHOULD, check: yes.
- *39. An input that may stay empty says what then happens: `empty: 'automatic'`, 12 characters at most.* SHOULD, check: yes.
- *Names and labels may be given per language: `label: { en: 'Soft edge', fr: 'Bord doux' }`. A plain text is used for all.*

Measured in Plex Sans: 174 px are free for a name, 110 px for a label. "Couleur d'après une valeur" (26) takes 149 px, "Secondes par vague" (18) 99 px. A longer text is cut, with the whole in the tooltip. The time gives way before the name.

## 10. A readable patch

- Left to right, in columns. **Tidy** leaves 80 px between columns and 24 px between nodes; 48 px is the least.
- The main chain runs straight. No wire goes back to the left, except to *One frame later*.
- **One frame per idea**, eight nodes at most, with a title that is a sentence: "The field grows when the puck turns". Above fifty nodes, the check warns.
- Use a second *Puck* rather than a wire across the whole patch.

**Keyboard.** As in the shader editor: `Tab`, `Ctrl+C/V/D/G`, `Delete`, `Esc`. Added: arrows follow the wires, `Alt`+arrows move by 8 px, `Enter` opens, `B` off/on, `F` fit, `F1` help. Later: `W` starts a wire and lists the places that fit.

**Projected view**, one switch: nodes, side panel and messages at 150 %, wires twice as thick, every wire shows its value. At 1920 px, about five columns fit.

## 11. Automatic check

1. No raw colour or size in the code of the canvas: tokens only (as `verify:invariants` does today).
2. Contrast of the pairs in §5, computed from `tokens.css`.
3. Every node of the catalogue drawn once in each language: nothing cut, nothing outside 208 px.
4. One page with all the states, compared as a picture at each release.

A person judges the rest: is it readable from 4 metres, on a projector?

## 12. To decide

1. **Values at the output, trace on pointing**, instead of a trace on every wire as in tools §3.3? *(proposed: yes. Forty moving traces hide the patch. The projected view shows all values.)*
2. **Does the shader editor lose its port colours too?** *(proposed: yes, when its canvas is separated from Show; not before)*
3. **Authors have no icon and no drawing in the node.** *(proposed: yes; look again if students ask)*
4. **The foot says who made the node**, although tools §4.1 says "from outside you cannot tell". *(proposed: yes. The frame is the same; one line tells you what you may edit.)*
5. **Amber for the active state**, beside teal for the selected one? *(proposed: yes. It is a status, Show already uses it, and a dot and the seconds say it too.)*
6. **Fixed width of 208 px.** *(proposed: yes, until a node really cannot fit)*
7. **`B` for off, and what off does.** *(proposed: as in §5; to try in S3)*
