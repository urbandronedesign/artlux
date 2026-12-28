# ix-help: the help patches and the first lessons

F1 on a node opens a small patch that runs and shows what the node does. It is a whole project, so a person may change everything in it, and copy out of it.

- **`HELP`**: one patch for each node, by its `use`. What is not in the library is called `automata`, `block`, `puck` and `channel`; `helpOf(use)` gives the key. `own:…` are more patches about *ThreeJS*, the node one writes oneself (`src/own.ts`): the viewer shows them as one row. `screen:slices` stands beside *Screen* in the same way; `node tests/interactive/slices-help.cjs` does its steps in the real app.
- **`how:…`** (`src/how.ts`): how to make what no node does alone, such as snow, a chart, a score or a colour picker. Each belongs to a node (`use`) and stands behind it in *Learn*. Its `words` are what a person types who looks for it: the node browser then says *How it is made*, and the field in *Learn* finds it too.
- **`LESSONS`**: small pieces, each one idea after the one before, with steps for one's own hands.
- **`TEMPLATES`**: whole pictures for the start page, as edits for an open piece.
- **Files**: `assets/`. In a patch `assets/waves.mp4` means the one of this package. All are drawn by `scripts/make-assets.ts` (`widgets-*` and `tree.svg` apart: small drawings too), and the tests read their length, so nothing in them belongs to anybody else.

## How it opens

| `show` | Beside the canvas | Puck 1 |
|---|---|---|
| `outputs` | the screens and strips of the patch | not there |
| `table` | the simulated table, and the screens and strips | in the middle of the table, from the start |
| `puck` | the puck UI, in the designer | the same |

The first graph is the one that holds the node; for `block`, `puck`, `channel`, `automata` and the lessons it is the root.

## Adding a node to the library

The test stops until the node has a shelf (`SHELVES` in ix-contracts) and a patch here. In `src/patches.ts`, or in `src/draw.ts` for what draws:

1. **One idea.** 3 to 8 nodes; the node in the middle. `columns` are read from left to right, and the places come by themselves.
2. **It is seen.** A lamp, a screen or the table answers, and where a value changes, the value before it has a lamp too.
3. **It moves by itself, or by the hand that `tryThis` names.** Then write that hand in `NEEDS` of the test.
4. **Few words.** 1 to 3 Notes of 140 letters, sentences of 18 words at most. Many who read them learn English too. Say *why*, and one number to try.
5. **Words as one sees them.** The name on the node ("click Letters"), the number in the unit that is shown (a Length is in seconds, though the file keeps thousandths), "in the list of File". Never name a node after its file. The tests read the texts for this, and `test/words.test.ts` stops at a name that is not on the screen, such as the old name of a node.
6. **Not under the puck.** What one must see or tap lies at `ASIDE`.

## The lessons are really done

`node tests/interactive/help-walk.cjs [lesson …] [--size=1280x720] [--shots=<folder>]` opens the demo of ix-canvas in a browser that nobody sees, does every step of every lesson by the names in its text, and looks for what the text promises. It stops when a step has other words than those it does: so whoever changes a step changes its hand there too. Run it after a change of a text, and after a change of the viewer. `TRY` has the hand for a help whose `tryThis` asks for more than to look, and `search` finds snow in the node browser.

## The pictures

`node tests/interactive/help-look.mts <folder> [word …]` draws all patches, lessons and templates with a *Renderer* or a shader in a hidden window and lays them on sheets. Look at them after a change: no test sees that a thing is outside the picture. It draws with the software renderer, a few pictures of each film only, and leaves a *ThreeJS* out. A patch without a drawing, such as *Slideshow*, is not on the sheets either.

`node tests/interactive/own-nodes.cjs [word …] [--out=<folder>]` does it for the *ThreeJS* nodes: it plays their patches in the real pages that draw code, with a film and with a finger on the table, fails on any problem and on a picture that stands still, and keeps the pictures to look at.
