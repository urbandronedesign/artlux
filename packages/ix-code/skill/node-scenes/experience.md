# An experience for several people

Read this first when the wish has more than one step or more than one visitor: a story, a quiz, a game, an exhibit. Plan in words, then build. **At most 2 pucks lie on the table at once. People stand south, west and east, never north.** It needs the app (MCP): a pasted scene cannot hold states or the pages around a puck.

## Plan an experience

Nine lines. When the person said nothing about one, take the last column.

| Line | Choose | If the person said nothing |
|---|---|---|
| **Rest:** what does the room show with nobody there? | a living picture, and one sign that says what to do | the first picture, slower and darker; a ring where a puck goes |
| **First act:** what does one person do in the first 5 seconds? | put a puck down, tap, turn | put a puck down; something large answers within 1 second |
| **Own:** what belongs to one puck? | a choice, an answer, a lamp, a page | the choice and its text |
| **Shared:** what belongs to all? | the scene, the wall, the light | the large picture |
| **Who changes the shared thing?** | anyone, at once · all who are here · all who are here, or after 20 s | **together, or 20 s:** small effects at once for anyone; the story goes on when everybody there has acted, or after 20 s |
| **Alone:** what does one person get? | the same, at once | the same: `every` means all pucks that lie there now |
| **Late or leaving** | joins now · joins at the next step | joins at the next step, and reads so on their page; one who leaves stops nobody |
| **Turning point and end** | what is different because of what they did? | after 3 shared acts the picture changes for good; 10 to 15 s to look; then on |
| **Back to rest** | after how long? | 60 s with nobody (`idle`); a film or a long text that is open holds it with `Busy` |

Do not ask about these lines: take the last column, and tell the person in one sentence what you took. Rest and home are one edit, `{"do":"makeRest","text":"Put a puck on the table"}`, in the language of the person: words while nobody is there, and after 60 s all goes back. The chat adds it to a new piece; to an old one only when the person asks.

**Who sees what**

- **Around the puck:** what one person reads and does. At most 25 words at once.
- **Table or wall:** what all did together. Large, few words, seen from 3 metres.
- **Light and sound:** only the shared moments, if the room has them.
- Every act shows twice: small at the puck at once, and large where the others look. A watcher must see who did it.

## Build an experience

Begin from a recipe, then put your pictures in place of its words: "Several people do one thing together", "Everybody answers a question", "A story with answers and points" (one puck decides), "Two people: it waits until both pucks are there" (a game that needs two).

- **One page for both pucks:** `makePuck` without `"puck"`. `"puck": 1` only when the person speaks of one puck, another page for puck 2 only when the roles differ. A puck without a page is dead: whoever puts it down sees nothing. A node Puck looks at one puck: add one with `"Which": "2"`.
- **Own values:** `"of": "puck"` beside the thing in `makePuck`. Without it two people pull at the same value.
- **Together:** an arrow with `"who": "every"`. Beside it always one with `{"after": 20000}`, or one person who does nothing holds the others.
- **Answers:** never let the first tap go to the next question: the second tap would answer what nobody has read. Each answer goes into the channel of its puck; then `every`, or the time, leads on.
- **Memory:** a channel of the table that a state adds to, and that `rest` sets back.
- **The way home:** `idle.Goes Idle` to the word `nobody`, with an arrow to `rest` from **every** other state. `idle.Goes Active` leads out of `rest`, or a puck that was left lying there stays dead for the next visitor. `makeRest` adds what is missing. Own code needs an input `Rest` for it (switch).
- **A new step rests:** nothing important in the first second; no text shorter than its reading time (1 second for 2 words).
- **Nothing is dead:** what cannot be done now is hidden, or says why.

**Boards, programs:** only the person adds a device (Outputs, Devices). None there? Say so.

## Try an experience

`check` with `{"visits": true}` plays the visits: each button and thing, one person alone, two together, one who is silent, one who comes late, one who leaves, and everybody gone. Repair its faults. What it lists as NOT TRIED you say to the person. Then `see` at rest, at the first act, and at the turning point: does one read at rest what to do? Is each text upright for somebody in the south, west or east?

**Example.** *"A garden at night on the wall. Visitors light lamps together, and a tree blooms."* Rest: a dark garden, "Put down a puck". Own: one lamp for each puck. Shared: the tree. Alone: one lamp is enough. Late: lights a lamp in the next round. Turning point: the third bloom wakes the whole garden. Home: 60 s.
