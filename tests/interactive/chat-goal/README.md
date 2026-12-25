# Can the chat build a complete experience?

40 conversations of a beginner with the chat of ArtLux Interactive, and judges in code that play the finished piece and look at it.

| Group | What is asked |
|---|---|
| A | nodes of one's own: made of nodes, as three.js code, as a shader, with pins that are wired and used |
| B | scenes in 2D and 3D |
| C | logic: states, times, counting, several machines at once, what is forgotten when a state is left |
| D | whole experiences from an empty project: table, both pucks, screens, lights, a schedule |

20 tasks are open (`tasks/a.ts` to `d.ts`). 20 are **held back** (`tasks/held-back.ts`): only for the final score. Do not read, try or repair the chat with them. What was tuned on a task is no longer measured by it.

## Run

Node 24 or later. A Chrome or Edge on the PC; it opens no window. All pictures are drawn by the processor.

```bash
node tests/interactive/chat-goal/run.ts --list
node tests/interactive/chat-goal/run.ts --agent <module> [task or group …] [-- what the module wants]
node tests/interactive/chat-goal/run.ts --agent tests/interactive/chat-goal/agents/false.ts c1 -- late    # asks nobody
```

| Option | |
|---|---|
| `--held-back` | the other 20 |
| `--rounds 2` | how often the person says what is still missing, in their own words, three things at the most |
| `--parts 2` | how many tasks at the same time |
| `--minutes 20` | for one task, with everything |
| `--out <folder>` | where the JSON goes (`results/`, not in git) |
| `--pictures` | keeps what the judges saw |

It writes a table, and one JSON for each run: every wish, every answer, the finished project, and for each point what the judge saw.
Columns: `right` = every point after the last wish of the talk. `+2 rounds` = also after the complaints. `points` = the mean share of points at first, `at the end` = after the complaints.

## Try another chat

A module exports `createAgent(args)`, see `Agent` and `Session` in `kit/types.ts`:

- `open(start)` gets the project, its files, and the show if there is one
- `say(wish, signal)` gives back the words, the proposals, and how it ended
- `accept(proposal)` is the yes of the person
- `look()` gives the project, and the show, as they are now

`agents/ix-chat.ts` is the chat of the app. `agents/false.ts` gives made-up answers: `right`, `nothing`, `half`, `late` (wrong first, right after a complaint), `deaf`.

## Are the judges good?

```bash
node tests/interactive/chat-goal/prove.ts [task or group …] [--held-back] [--parts 4] [--pictures <folder>]
```

For each task there is at least one right solution, which must have every point, and several wrong ones, which must miss **exactly** the points that are named for them: an empty project, the untouched beginning, and pieces that look right and do nothing. Run it after every change in a judge, in `kit/`, or in how the app plays a piece.

## How a judge works

- `kit/world.ts` plays the project with the player of the app, a false clock, false pucks and false fingers. In Node it is quick and nothing is drawn. In the *eye* (`kit/eye.ts`, `page/`) the same class runs in a browser, and own code and shaders are really drawn.
- A judge never compares with a solution. It asks what a visitor sees: words, films, pictures, colours of lights, places of things, and what happens after a touch.
- Each point has a sentence of a beginner that says what is missing. `needs`: a point counts only together with others. `sound` is in every task: the app shows no error.

## What they cannot judge

- If it is beautiful, and if the words are good.
- How the page around a puck looks: only what is on it, and what a touch does.
- If a word inside own code is really drawn: it is read from the code.
- How heavy a shader is on a real graphics card.
- Sound.
- How it feels: false fingers always hit.
