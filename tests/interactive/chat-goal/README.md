# Can the chat build a complete experience?

40 conversations of a beginner with the chat of ArtLux Interactive, and judges in code that play the finished piece and look at it.

| Group | What is asked |
|---|---|
| A | nodes of one's own: made of nodes, as three.js code, as a shader, with pins that are wired and used |
| B | scenes in 2D and 3D |
| C | logic: states, times, counting, several machines at once, what is forgotten when a state is left |
| D | whole experiences from an empty project: table, both pucks, screens, lights, a schedule |

20 tasks are open (`tasks/a.ts` to `d.ts`). 20 are **held back** (`tasks/held-back.ts`): only for the final score. Do not read, try or repair the chat with them. What was tuned on a task is no longer measured by it.

## The sets

| Set | What | For |
|---|---|---|
| `--set easy` | 8 small wishes of one message, each in English and in French (`tasks/easy.ts`). No complaint afterwards: right or not | a weaker model, and a quick look at any |
| `--set short` | 8 of the open tasks, each in English and in French (`tasks/short.ts`) | after each change |
| `--set maths` | 4 small wishes with some maths, each in English and in French (`tasks/maths.ts`). Two want several steps, one a single node, one a repair | a change of *Formula*, of its page or its sentences |
| `--set wave1` | 6 wishes for the nodes of wave 1, each in English and in French (`tasks/wave1.ts`): order, average, a slow change, the last button, a ring, a second wish | a change of those nodes, or of the texts about them |
| `--set wave1b` | 6 whole things made with them, each in English and in French (`tasks/wave1b.ts`): a chart and a quiz of 20 from a CSV file, things to pull where they belong, a spring, a typewriter, pictures by puck. The judges put another content into the file, pull with a finger, and play the quiz to its end | the same |
| nothing | the 20 open tasks | the end of a larger step |
| `--held-back` | the other 20 | before a release only |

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
| `--set easy` | another set, see above |
| `--times 3` | each task several times: one right answer can be luck |
| `--rounds 2` | how often the person says what is still missing, in their own words, three things at the most |
| `--parts 2` | how many tasks at the same time |
| `--minutes 20` | for one task, with everything |
| `--out <folder>` | where the JSON goes (`results/`, not in git) |
| `--pictures` | keeps what the judges saw |

It writes a table, and one JSON for each run: every wish, every answer, the finished project, and for each point what the judge saw.

| Column | |
|---|---|
| `right` | every point after the last wish of the talk |
| `95 % range` | where the true share lies, 95 of 100 times. 8 of 8 right means "68 % or more", not "always" |
| `+ rounds` | right at the latest after the complaints |
| `points` | the mean share of points, before a complaint |
| `questions`, `read`, `written`, `s model`, `s tools` | the middle task: how often the model was asked, tokens to it and from it, seconds of the model and of our tools |
| `refused` | share of its calls that a tool gave back |
| `kept` | share of the tokens read that the server still had in memory |
| `cut off` | ended by a limit, a fault or the clock |

A task that failed because of the server, the line or this kit is left out and named: it says nothing about the model.

## Compare

```bash
node tests/interactive/chat-goal/table.ts <run.json> [more.json …]              # several runs of one model together
node tests/interactive/chat-goal/table.ts --compare <before.json> <after.json>  # better, worse, or only chance
node tests/interactive/chat-goal/table.ts --again <run.json>                    # after a repair of a judge: scores the saved pieces again, asks nobody
```

It compares only the tasks that both runs have. *Worse* ends with 1. Chance is large: with 48 answers on each side, only a change of about 20 points of 100 or more shows.

## Try another chat

A module exports `createAgent(args)`, see `Agent` and `Session` in `kit/types.ts`:

- `open(start)` gets the project, its files, and the show if there is one
- `say(wish, signal)` gives back the words, the proposals, and how it ended
- `accept(proposal)` is the yes of the person
- `look()` gives the project, and the show, as they are now

`agents/ix-chat.ts` is the chat of the app, with its tools, checks and limits, for any address (`-- <host:port> --model <name>`).

`agents/farm.ts` is the same chat with a model of a LlmOnLan in this network:

```bash
node tests/interactive/chat-goal/run.ts --agent tests/interactive/chat-goal/agents/farm.ts --set easy --times 3 --rounds 0 --parts 1 -- --serves "<a part of the model's name>"
```

Other people work on such a machine. So it asks one question at a time, begins a wish only when nobody else works there, and waits up to ten minutes. The address is heard in the network and never written. A question with something of this PC in it (user, name of the PC, its folders) is not sent. Ask the owner of the machine first.

 `agents/false.ts` gives made-up answers: `right`, `nothing`, `half`, `late` (wrong first, right after a complaint), `deaf`.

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
- The length of a film: here the chat is not told it, in the app it is.
