# Tools for any experience

Tools that one interactive piece needed, written so that the next piece can use them too. The subject is never in the tool: it is in a table, a list or a file.

**Which form?** A *node* when it needs memory from frame to frame, or a rule that nobody wants to wire. A *library block* when the nodes are there and only the wiring is work: one can open it and change it. A *tool of the app* when it is done once, before the show.

| Tool | Form | State |
| --- | --- | --- |
| 1 Ring of things and actions | widgets made larger, and the block *Things and actions* | **built** |
| 2 Table of relations | node *Relations* | **built** |
| 2b From a name to its place | node *LookUp* | **built** |
| 3 Pointer from the puck to a moving thing | block *Point at it* | **built** |
| 4 Way through scales | block *Way through scales* | **built** |
| 5 Day and night as one value | block *Day and night* | **built** |
| 6 An actor that goes, does and returns | node *Actor*; for a group, *Flock* does most of it | **built** |
| 7 Portraits from models | tool of the app, also for the MCP | to build |

Left: 7. Found on the way and built: *Decompose* (the numbers inside a Transform) and *Separate* (a text into a list). The pins as built stand in `docs/INTERACTIVE-NODES.md` and on the blocks; the sections below are the plan as it was.

## 1. Ring of things and actions (built)

Turn the puck: who? Tap: what does it do with the others?

- **Pins, block:** in `Table`, `Actions` (`action = sign`), `Pictures` (`name = file`), `When`, `There`, and under More `Words`, `Choose`, `Seconds`. Out `Thing`, `Action`, `Partners`, `From`, `To`, `Class`, `Now`, `Puck UI`.
- **Pins, widgets:** *ButtonRing* and *RadialMenu* got `Possible`; *ButtonRing* also `Things`, `Icons`, `Tapped`; *Carousel* got `Things`, `Pictures`, `Choose`, `Chosen Number`, `Changed`, `Tapped` and the look *Round*.
- **States:** nothing chosen (at the start) · a thing in front · an action lit · an action faint, not possible for this thing · nobody there for some seconds: the action ends.
- **Rules:** an empty text at `Possible` asks for nothing, so all are possible; an empty list means none. When the list changes while the puck stands, the thing in front stays if it is still there. With empty new pins an old page looks and acts as before.
- **Limits and cost:** 60 things, 8 actions. Only the pictures that are seen are loaded.
- **Why this form:** ring and cards were there. A second ring widget would have been the same code twice.
- **For:** trades of a village · instruments and who plays with whom · planets, moons and probes.

## 2. Table of relations (built)

- **Pins:** in `Table`, `Who`, `Action`, `When`, `There`. Out `Partners`, `Way`, `From`, `To`, `Does`, `Class`, `Now`, `Count`, `Actions`, `Things`. Settings `Not Now` (left out, or keep the place) and `Side`.
- **A line:** `who | action / its name from the other side | whom | class | when`. `Name |` alone is a thing without relations, `#` begins a remark. Rows pasted from a spreadsheet (tabs or `;`) work.
- **States:** a table that is read · an error with the number of the line · nothing found: empty lists.
- **Rules:** the order is that of the table. With *Keep the place* a list stays as long when only `When` changes, so a stream does not jump to another partner.
- **Limits and cost:** 2000 lines, read once for each text.
- **Why this form:** a question to a table is a rule, not a drawing. In wires it would be a page full of nodes.
- **For:** who sells to whom · which court belongs to which king · what a medicine must not be taken with.

**`Things` does not depend on `Who`, but the graph sees a loop.** One wants to put `Things` into the ring, and the choice of the ring back into `Who` of the same node. Two ways were weighed:

| Way | For | Against |
| --- | --- | --- |
| The refused wire says: use a second Relations with the same Table | nothing new to learn | two nodes with the same table |
| A small node *Things of a table* | one clear name | one more node in the list, and one still meets the loop first |

**Chosen: the sentence.** The mistake is met at the wire, so the help stands there. The block hides it.

**Later:** a table from a CSV file. No text file goes into a patch yet; when one does, only the way into `Table` is new.

## 2b. From a name to its place (built)

Relations gives names. A stream, a ring or a label needs places.

- **Pins:** in `Keys`, `Values`, `Look For`. Out `Value`, `Index`, `Found`. Setting `Kind`: transform, point, number, text, colour, switch.
- **States:** found · not found: `Found` 0, and the place in the list stays · fewer things than names: it is said.
- **Not found gives** 0, an empty text, or a transform of size 0, so that a thing on it is not seen. A stream is faded with `Found`.
- **Cost:** names are compared only when they change. Things that move cost one step in a list for each name.
- **Why this form:** a dictionary is a rule. *GetSlice* takes a number, not a name.
- **For:** stations and their place on a map · players and their colour · words and their translation.

## 3. Pointer from the puck to a moving thing

A thread from the puck to the real thing in the picture, a ring around it and its name.

- **Pins:** in `Places` (3D places, one for each thing), `Names`, `Thing` (which one), `Camera`, `Puck` (1 to 3), `Colour`, `Reach`. Out `Layer`, `At`, `Seen`.
- **States:** no puck: nothing · seen: thread, ring, name · outside the picture: the thread ends at the edge in its direction, the name is faint · another thing chosen: the thread glides over.
- **Cost:** small: one point through the camera, one line, one text.
- **Why this form:** *WorldToScreen*, *Puck*, *Damper*, *Line* and *Text* do it already. That a thing is hidden behind another one is not known to them; the first version does not say it.
- **For:** one actor on a stage model · one ship in a harbour · one bone in a body.

## 4. Way through scales

One value from far to near, such as town, house, ant, without a cut.

- **Pins:** in `Part` (0 to 1), `Stops` (distance of the eye at each scale), `Target`, `Words` (such as `100 m`). Out `Camera`, `Scale` (1, 2, 3), `Seen` (for each scale 0 to 1), `Word`.
- **States:** resting at a scale · between two · a scale outside its range is not drawn at all.
- **Cost:** the way itself nothing. The scenes cost: two at a time at most, and only while they change over.
- **Why this form:** *Keys* with `Zoom` on gives an even way through large factors, and *Camera* takes it. What must be right is the wiring, so that the unseen scale is really off.
- **For:** from the galaxy to the planet · from the painting to the grain of paint · from the city to the brick.

## 5. Day and night as one value

- **Pins:** in `Hour` (0 to 24), `Rise`, `Set`, `Day Colour`, `Night Colour`, `Night Light`, `Who When` (`name = day`, `night`, `dusk` or `always`). Out `Lights`, `Background`, `Day` (0 to 1), `Word` (`day`, `night`, `dusk`), `Presence` (the names that are there now).
- **States:** night · dawn · day · dusk.
- **Cost:** one sun with shadow and one soft light.
- **Why this form:** *Keys*, *Lerp*, *DirectionalLight*, *AmbientLight* and *SkyboxLight* are there. As a node the look would be fixed. A block one opens, and paints another evening.
- **With the others:** `Word` into `When` of Relations, `Presence` into `There`. So light, table and ring say the same.
- **For:** a street with its shops · a garden with its flowers · a theatre before and during the show.

## 6. An actor that goes, does and returns

- **Pins:** in `Home`, `To` (a place that may move), `Go` (switch), `Speed`, `Stay` (seconds), `Keep Away`. Out `Transform`, `Doing` (0 to 1), `Phase` (a number for the state), `Arrived`, `Back`.
- **States:** at home · on the way · doing · on the way back. `Go` off in the middle of the way: it turns round in a curve, it never jumps. The place goes away: it returns.
- **Cost:** expected small, on the processor; to be measured. The model is the cost: copies in one call as before.
- **Why this form:** it needs memory of place, speed and direction for each copy. With wires each actor would need an Automata. A group that comes and flees is there: *Flock* with `Come To`, `Come`, `Arrived`. First see how far that goes; the node is for one actor with a job.
- **For:** a waiter and the tables · a crane that loads ships · a bee and its flowers.

## 7. Portraits from models

- **It does:** each chosen model once, from the same side, in the same light, square, without background, and writes `assets/portraits/<name>.png`. Then it gives the lines for `Pictures`.
- **Settings:** side, light, size, colour of the ground or none.
- **States:** to do · done · older than its model: make it again.
- **Cost:** once, while one works. In the show it is a small picture, not a model.
- **Why this form:** a live model in each round of the ring would cost a picture for each, all the time, for something that does not move. A node would do the same work at each start.
- **For:** the pieces of a museum · the parts of a machine · the cast of a puppet play.

## 8. Several scenes in one project

Built: `makeScene` and `bringProject` (packages/ix-project/src/scenes.ts), as edits of the MCP and in the chat of the app. `during` on a puck UI ("While" in its details). Recipe "Several scenes in one project".

- **Next step, a button in the app:** Library, "Bring in a project…": choose a folder, then the same card as for a proposal of the chat (what comes, what gets another name, which files are copied), then *Accept*. The reading (`given.other` in main) and the copying are there. What is missing: the dialog, the button, and a proposal that comes from the person and not from an assistant.
- **Next step, ready by itself:** what the arrows of the present scene lead to could be loaded beforehand by the player. Today the author keeps the large models in a store that is switched off. Measured in the software renderer (packages/ix-draw/test/ahead-real.cjs): with the store the next scene is whole in its first image, without it a small model came after 6 images.
- **Next step, names that make room:** *Light on the partners* sets each name under its ring. Things that stand close together have names that lie over each other. The scene that this came from has a patch that looks for a free place for each name; as a node it would be of use for every label in 3D.
- **Next step, a block that sleeps and stays prepared:** a scene that is not seen is not drawn, but its values are still calculated (one large scene: about 1.5 to 2 ms for each image). A state that plays the block would stop that, but then its prepared models are let go. Wanted: a switch on the block that stops its calculation and keeps what is loaded.
- **For:** a tour through a building · the chapters of a story · from the city to the workshop.
