# An experience for several people

Read this first when the wish has more than one step or more than one visitor: a story, a quiz, a game, an exhibit. Plan in words, then build. It needs the app (MCP): a pasted scene cannot hold states. What stands under the headings at the end is for a room that has it.

## Plan an experience

Nine lines. When the person said nothing about one, take the last column.

| Line | Choose | If the person said nothing |
|---|---|---|
| **Rest:** what does the room show with nobody there? | a living picture, and one sign that says what to do | the first picture, slower and darker. *Table:* a ring where a puck goes · *Floor:* one line that says "step in" · *Wall:* one large thing that asks for a hand |
| **First act:** what does one person do in the first 5 seconds? | *Table:* put a puck down, tap, turn · *Floor:* walk in, stop on a place · *Wall:* touch, wipe | *Table:* put a puck down · *Floor:* walk in · *Wall:* touch. Something large answers within 1 second |
| **Own:** what belongs to one person? | a choice, an answer, a light | the choice and its text |
| **Shared:** what belongs to all? | the large picture, the light | the large picture |
| **Who changes the shared thing?** | anyone, at once · all who are here · all who are here, or after 20 s | **together, or 20 s:** small effects at once for anyone; the story goes on when everybody there has acted, or after 20 s |
| **Alone:** what does one person get? | the same, at once | the same: nothing waits for a second person |
| **Late or leaving** | joins now · joins at the next step | joins at the next step, and is told so; one who leaves stops nobody |
| **Turning point and end** | what is different because of what they did? | after 3 shared acts the picture changes for good; 10 to 15 s to look; then on |
| **Back to rest** | after how long? | 60 s with nobody (`idle`); a film or a long text that is open holds it with `Busy` |

Do not ask about these lines: take the last column, and tell the person in one sentence what you took. Rest and home are one edit, `{"do":"makeRest","text":"…"}`, its words in the language of the person: seen while nobody is there, and after 60 s all goes back. The chat adds it to a new piece; to an old one only when the person asks.

Every act shows twice: small where it was done, at once, and large where the others look. A watcher must see who did it.

- **Memory:** a channel that a state adds to; `rest` sets it back.
- **The way home:** `idle.Goes Idle` to the word `nobody`, with an arrow to `rest` from **every** other state; `idle.Goes Active` leads out of `rest`. `makeRest` adds what is missing. Own code needs an input `Rest` for it (switch).
- **A new step rests:** nothing important in the first second; no text shorter than its reading time (1 second for 2 words).
- **Nothing is dead:** hide what cannot be done now, or say why.

**The room:** find "sensor", "real lamp", "live picture". Only the person adds devices, lamps, senders. A button box or a barcode reader: find "button box".

`check` with `{"visits": true}` plays the visits of the room. Repair its faults. What it lists as NOT TRIED you say to the person. Then `see` at rest, at the first act, and at the turning point: does one read at rest what to do?

### With a table

**At most 2 pucks lie on the table at once. People stand south, west and east, never north:** each text upright for them.

- **Who sees what:** around the puck, what one person reads and does, at most 25 words at once. Table or wall: what all did together, large, few words, seen from 3 metres. Light and sound: only the shared moments, if the room has them.
- **One page for both pucks:** `makePuck` without `"puck"`. `"puck": 1` only when the person speaks of one puck, another page for puck 2 only when the roles differ. A puck without a page is dead. A node Puck looks at one puck: add one with `"Which": "2"`.
- **Own values:** `"of": "puck"` beside the thing in `makePuck`. Without it two people pull at the same value.
- **Together:** an arrow with `"who": "every"`, which means all pucks that lie there now. Beside it always one with `{"after": 20000}`, or one person who does nothing holds the others.
- **Answers:** never let the first tap go to the next question: the second tap would answer what nobody has read. Each answer goes into the channel of its puck; then `every`, or the time, leads on.
- **Hide** with `"while": ["logic/quiz"]` in `makePuck`. A puck that was left lying keeps its page dead for the next visitor without `idle.Goes Active`.

Recipes, with find: "Several people do one thing together", "Everybody answers a question", "A story with answers and points" (one puck decides), "Two people: it waits until both pucks are there".

**Example.** *"A garden at night on the wall. Visitors light lamps together, and a tree blooms."* Rest: a dark garden, "Put down a puck". Own: one lamp for each puck. Shared: the tree. Late: lights a lamp in the next round. Turning point: the third bloom wakes the whole garden.

### On a floor

- People are many and come and go. Never wait for exactly two, and never build on one person: a sensor loses people.
- A place is at least 1 m wide. It counts after 0.3 s and ends 0.5 s after the last one left.
- No small words on a floor: one line of large letters, or the words on the wall.
- Something answers at the first step, before anybody understands the rule.

`trigger-zone` is one place: `In After` 0.3, `Out After` 0.5, and `Empty For` with `Long Empty` for "nobody for so long". Recipes, with find: "People on the floor: light under each one, and words when somebody comes", "A place on the floor that answers: stand here".

### At a wall

- A button is 15 cm or more. A sleeve is a hand too: nothing that cannot be undone hangs on one touch.

Recipes, with find: "Hands on a wall wipe a picture clear". For buttons there is a ready block, "Large Buttons for a Wall": ask before you add it.
