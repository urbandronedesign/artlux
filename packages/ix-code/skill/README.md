# Writing a ThreeJS node with an assistant

For students and teachers. `threejs-node/SKILL.md` tells a language model how the code of a *ThreeJS* node must look. Without it, a model writes a whole web page, and that does not run in the app.

For the nodes *Shader* and *ShaderMaterial* there is `shader-node/SKILL.md`, used in the same way.

## In four steps

1. In the app, place a node *ThreeJS* and double-click it. Click **Copy for an assistant**. This copies the skill, and the code and pins you have now.
2. Paste it into your assistant, and write below it what you want to see.
3. Copy the whole code it gives, and paste it over the code in the app. You may paste the whole answer, with its sentences: the app takes the code out of it and makes the pins from its first lines.
4. An error? Click **Copy for an assistant** again: the error goes with it. Paste, and ask to repair it.

## What to write

Say **what one sees**, **what moves**, and **what you want to change with a wire**.

> 300 paper birds that fly in a large circle, seen a little from above, in the evening. Inputs: how many, how high, the colour of the sky. An event each time the first bird has flown one round.

Weak: "make something cool with birds".

- Ask for one change at a time. It is easier to see what went wrong.
- Read the names of the inputs: they are the plugs you will wire.
- Say *2D*, *3D* or *Table*, or let the assistant choose. The app sets it from the code.
- Ask "explain this line to me". You are allowed to understand it.

## How to give the skill to an assistant

| Assistant | How |
|---|---|
| any chat | step 1 above, or drop `SKILL.md` into the chat |
| Open WebUI, LlmOnLan | make a *Prompt* or a *Skill* from the text of `SKILL.md`, or add it to a model as system prompt |
| Claude, Claude Code | copy the folders `threejs-node` and `shader-node` into the skills (`.claude/skills/` of a project) |
| an assistant connected to the app (MCP) | nothing: it already has these rules, and can test its code before it shows it to you |

Small models (12B and less) manage better with short wishes and one thing at a time.

## Scenes made of nodes

For a whole scene of ready nodes, without code: 3D, 2D and shaders, wired together. Say what you want to see, copy the answer and paste it on the canvas with Ctrl+V. What the app could not make of it, it says in plain words: give these words back to the assistant.

| Your assistant | Give it |
|---|---|
| a chat that reads no files | `node-scenes-in-one-file.md`: everything. *Copy for an assistant* in the app copies it, with your nodes |
| a small model on your own PC | only `node-scenes/SKILL.md`: the rules and the nodes that most scenes need, half as long. In the app: hold Shift and click *Copy for an assistant* |
| Claude Code, Open WebUI and others that read skills | the folder `node-scenes`. It reads `SKILL.md`, and the other files when it needs them |
| an assistant connected to the app (MCP) | nothing. It asks the app for each node with `find`, and for the rules with "scene rules" |

`SKILL.md` and `more.md` are written by hand. The table in `SKILL.md`, the files `nodes-….md` and the one file are made from the library and from these two: after a change of a node or of a text, run `node packages/ix-code/scripts/node-table.ts`, then `node packages/ix-mcp/bin/skills.ts`. A new node goes into the file of its shelf by itself. Into the short table comes only what stands in `MAIN` of that script.

## For whoever changes the app

The skill is a promise about how code runs. When `ix-scene` or the pins change, change it in the same commit. Two checks read the skills: `tests/interactive/skills.test.ts` compares the tables with the contracts and is part of `npm run ix`; `node packages/ix-code/test/skill.cjs` runs every example in the real page.
