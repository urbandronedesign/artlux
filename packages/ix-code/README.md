# ix-code

The page where an author writes the code of a node: three.js for *ThreeJS*, GLSL for *Shader* and *ShaderMaterial*. Editor, pins, picture and problems in one component, from 480 × 260 (or 300 wide) to a full screen. It holds no project: whole settings come in, whole settings go out.

## Mount it

```tsx
import { CodePage, codeSettings, flushCode, settingEdits } from '@artlux/ix-code';
import '@artlux/ix-code/code.css';

const was = codeSettings(node.settings);
<CodePage
  id={`${projectKey} ${node.id}`}
  code={was.Code} pins={was.Pins} space={was.Space} width={was.Width} height={was.Height}
  onChange={(set, how) => {
    const edits = settingEdits(graphId, node.id, was, set);
    if (how.renamed) edits.push(...wiresOf(node.id, how.renamed)); // the host's own: moves the wires from `from` to `to`
    const no = change(edits, how.merge);                           // one step to undo
    return no ? { reason: no } : undefined;
  }}
  problems={problems} values={live} picture={canvasOrDrawer}
  onUndo={undo} onRedo={redo} autoFocus
/>
```

Give its parent a size; it fills it, and changes its layout by its own size. It uses the colours of the canvas (`--surface-0` …).

| prop | |
|---|---|
| `id` | The node, in its project, on this PC. A draft is kept under it. Another `id` is another page. |
| `language` | `three` (default), `shader`, `material` |
| `onChange(set, how)` | All five settings as they are to be. `how.merge`: the same words again are the same undo step. `how.changed`: which ones differ. `how.renamed`: `{ side, from, to }`; **the wires must move in the same step**. Return `{ reason }` to refuse: it is shown, and the text stays a draft. |
| `wired(side, name)` | Does something arrive at this input, or leave this output or event? Then a pasted answer that takes the pin away waits and asks. For another Space it is asked for the output `Picture` or `Entity`. **Without it wires are cut in silence.** With *Yes, move the wire* `how.moved` is a list of `{ side, from, to }`: move the wires of each in the same step. |
| `typed(name)` | What was typed into this input of the node, over its start value; else undefined. It goes with the pin, so the question names it: *Size 3 is lost*. `how.moved` then moves the value. |
| `problems` | `{ message, line?, column?, level? }[]`, lines from 1 in the author's own text |
| `values()` | `{ inputs, outputs, fired }` by pin name, asked ten times a second; `fired` is a number that differs for each firing. `null`: nothing runs. |
| `picture` | An element that is put in, or `(ctx, width, height) => void` for each image. `noPicture` says why there is none. |
| `onUndo`, `onRedo` | Ctrl+Z when the editor has nothing of its own left to take back |
| `readOnly`, `autoFocus` | |
| `drafts` | Where drafts wait, if not in `localStorage` |

**Call `flushCode()` before saving, playing or leaving.** Text is used half a second after the last key; this uses it now. A page that is taken away does it by itself.

## GLSL

The uniforms are the pins, so only `Code` and the size ever change; `pins` and `space` stay out. The rest comes from ix-draw, as props:

```tsx
<CodePage language="shader" starts={SHADER_EXAMPLES.filter(e => e.for === 'shader')}
  words={LIBRARY} check={text => check(text, 'shader')} … />
```

Keep `starts` and `check` the same between renders (`useMemo`). A rename is told as for three.js: the wires must go with it.

## What it holds back

Text that surely cannot run (it does not parse, is a whole web page, gives out no function, is too long, or `check` finds a fault) is **not** given to the project. The last code that ran plays on. The text is a draft: in the page, and in `localStorage` (`artlux.ix.code.drafts`, the last 30), so it outlives a reload. A draft that waited is shown and is never used by itself. When the code changed elsewhere meanwhile, the author chooses. *Use it anyway* gives it to the project as it is.

A fault that only shows while the code runs comes from the host, through `problems`.

## Code from an assistant

*Copy for an assistant* puts on the clipboard: the rules (`skill/*/SKILL.md`), the present code with its pins as the comment `/* pins {…} */`, its problems, and *What I want:*. The answer is pasted as it comes, with the sentences and fences around it: code, Pins, Space and size go to the project as **one** `onChange`, and pins of the same name keep their wires. Such a comment that was typed, or came from elsewhere, waits for *Take them*. Pins that cannot be read are said with their line, and the text stays a draft until it is mended and *Use it* is pressed. A list that the comment leaves out (`outputs`) stays as it is; an empty one is empty. Pins in two parts (inputs here, outputs there) are put together.

One whole code that cuts no wire is used at once. **Everything else waits, and nothing is changed:** several codes, one that is perhaps shortened (`// ... the rest as before`, a diff, no `layer`), or one that takes away a wired pin, a typed value or the output of the Space. It stands in the editor to be read; the person chooses the version and what happens to the wires, then *Use it* does all in one step and *Leave it* throws it away. *Edit it*, for a shortened or faulty one, makes a draft of it. *Use it* counts from the node as it is at that moment, and changes only what the answer gives; when something else would be lost than was said, it says so first. Whether a code is shortened is a guess from its notes (`LEFT_OUT` in `src/answer.ts`), so it is only marked: a wrong guess costs one click.

There is **one door into the node**, `door()` in `src/page.tsx`: paste, *Use it*, *Use mine*, Ctrl+Enter, *Make it fit*, Space, *New from*, and the pins all go through it. It counts by itself which wires and typed values would go, and asks about each one that the author was not told of; own text that is not in use is put aside. A new button must use it too. `test/random.cjs [seeds] [steps] [first seed]` tries any order of all this. *Edit it* on one of several versions leaves the others waiting beside it, until *Use it* or *Leave it*. A new answer is put beside those that wait.

A draft that waited, was brought back, or came from an answer goes to the project only with *Use it* (or Ctrl+Enter); typing on is no yes. What waits is kept with the drafts. To take another version later: undo, or paste again.

| | |
|---|---|
| `@artlux/ix-code/skills` | `SKILLS`, `NODE_SCENES`, `NODE_SCENES_SHORT`: the texts, through `?raw`, so only in what Vite builds. Elsewhere read `@artlux/ix-code/skill/*`. |
| `@artlux/ix-code/note` | `pinsIn(code)`: code and pins apart. Pure. |

After a change of a skill: `node packages/ix-mcp/bin/skills.ts`, `node packages/ix-code/test/skill.cjs` (every example in the real page), `node --test tests/interactive/skills.test.ts` (its words against the contracts). After a change of `docs/INTERACTIVE-YOUR-NODES.md`, or of a message it names: `node packages/ix-code/test/your-nodes.cjs` and `node --test tests/interactive/your-nodes.test.ts`. `node test/trial.cjs <folder> --out <pictures>` runs code that a model wrote, in the closed page only.

## Work on it

`npm run ix code` for borders, types and tests. `npm run demo` for a page with a stand-in runner (`?start=Lines`, `?glsl=shader`, `?w=480&h=260`). `node test/walk.cjs [folder for pictures]` walks it in a hidden browser, about two minutes.
