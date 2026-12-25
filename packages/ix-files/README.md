# ix-files

Reads and writes project folders and libraries of blocks on the disk. It knows nothing of what the files mean: that is `ix-project`. Node only, so it lives in the main process.

## Libraries of building blocks (`src/library.ts`)

```
library.json                     { format: 1, id, name }
<block>/block.json               the card (BlockCard)
<block>/patches/<part>.json      a part each, as in a project. Only the main part can be a puck UI
<block>/look.webp | look.png     optional
<block>/examples/…               small files, 3 folders deep at most
<block>/old/<version>/…          the five versions before
```

| Function | What |
|---|---|
| `readLibrary(dir, ms = 5000, soon = ms)` | `{ id, name, blocks: [{ folder, files, look?, examples, seen }], broken: [{ folder, why }], reading?, away? }`. Never throws, and answers after `soon` at the latest. `reading: { done, all }`: a slow folder, so far; it goes on, ask again. `away`: a sentence, when nothing at all was answered for `ms`, or nothing can be read; `blocks` are then those that were seen last. What was read is remembered while the program runs: ask every few seconds, only what changed is opened. `seen` is another text when a block changed |
| `newLibrary(dir, id, name)` | Makes `library.json`. The id: letters, digits, `-`, `_` |
| `writeBlock(dir, folder, { files, look?, examples? }, was)` | `{ ok: true }` or `{ ok: false, why }`. `was`: the version it replaces, null for a new one, or `{ version, is }` to repair a damaged one: `is` looks at its files once more, under the lock. `look` and `examples` that are absent stay as they were; `look: null` and `examples: {}` take them away. A file is bytes or `{ from: path }`; the path comes from the main process, never from the window |
| `oldVersions(dir, folder)`, `readOldBlock(dir, folder, version)` | For *Put it back* |
| `removeBlock(dir, folder)` | For good, with its old versions. Refused when there is one file in it that this app did not write |

A disk that fails is thrown: `why(e)` makes a sentence of it. A write waits up to 20 s for another writer.

### The way through (main process)

```ts
const disk = await readLibrary(dir);                                               // ix-files
const { view, folders } = openLibrary(disk, { kind: 'team', canWrite: true, last, look: (folder, file) => address });   // ix-project
// `view` goes to the window (LibraryView). `folders` stays here: the folder of a block by its id.

// Take, in the window or here: ordinary edits, one step of undo.
const t = takeBlock(project, block, view.id, { graph: 'root', at });              // or { state: { graph, node }, at }
// Keep:
const k = keepBlock(project, 'block:quiz', { about, shelf, was: oldCard, taken: ids, library: view.id });
// show k.missing and k.lines, then
await writeBlock(dir, folders[k.block.card.id] ?? k.block.card.id, { files: saveBlock(k.block) }, oldCard?.version ?? null);
// and only when that is { ok: true }: { do: 'setOrigin', as: 'block', id: 'quiz', from: k.origin }
// Put back: an older version comes from old/.
const old = openBlock((await readOldBlock(dir, folder, part.from.version))!.files);
```

- `kind: 'artlux'` is never written: `openLibrary` says `canWrite: false`.
- Run `openLibrary` in the main process. The window never gives a folder or a path, only ids.
- Two folders with one block: the higher version is taken, then the folder named as the block. The other one is in `broken`.
- One library never takes all the hands of the disk (`UV_THREADPOOL_SIZE`, 4 by default): two stay free for the others.
- `last`: the id and the name as they were known, so that a team folder that is away keeps its name in the panel.
