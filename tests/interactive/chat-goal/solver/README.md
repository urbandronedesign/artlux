# Solver harness: the MCP tools tried by another model

A model gets a wish of a task and **only** the tools of `packages/ix-mcp` on a copy of the starting piece. The judges score what it built. It shows what our tool texts and skills make a model do.

The model is whoever you start with `brief.txt`: here, a subagent of Claude Code (`model: haiku` or `sonnet`). The harness itself asks no model. It needs no key and reaches no network: a pipe of this PC, files, and the judges' browser without a window.

```bash
cd tests/interactive/chat-goal/solver
node prepare.ts easy:e6-turn:s01 short:a1-tide:s10   # set:task:session; prints where each brief is
node server.ts s01 &                                 # one for each session
# give brief.txt to one solver each, 3 at a time at most; send further wishes to the same one
node score.ts s01 s10
node "$TMPDIR/ix-solver/mcp.mjs" s01 stop            # or wherever prepare says
node audit.ts <folder with the subagents' transcripts>
```

`--work <folder>` (for `prepare`, `server` and `score`) takes another work folder. It must be outside the repo: pieces and logs never go into git. The held-back tasks cannot be asked for.

**Blindness** rests on the brief and on `audit.ts`, which reads each transcript. A solver that read a source, a task or a judge does not count.

**What it cannot show.** It is not the chat of the app: nothing is proposed, nothing is added at the end, and there is no `try_code` or `see`. A strong model that passes says nothing about a small local one.
