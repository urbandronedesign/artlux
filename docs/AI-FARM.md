# AI Farm — generating assets on other machines

The AI farm sends ComfyUI workflows to other computers on the production network and saves what they
return into the project. ArtLux sends the jobs and saves the results. The farm machines do all of the
computing, and the show PC does none. Generation is a **preparation** tool: results arrive as files in
`assets/`, and nothing generated reaches the wall while the show runs. This is phase VP6-2 of
[plans/virtual-production.md](../plans/virtual-production.md) §9.0. See also
[VIRTUAL-PRODUCTION.md](VIRTUAL-PRODUCTION.md).

A chat program that reads the project is something else: see [ASSISTANT.md](ASSISTANT.md).

The farm is in the combined ArtLux app only. ArtLux Show plays shows and does not have it.

## What a farm machine is

A farm machine is a computer running **ComfyQ** (github.com/b2renger/ComfyQ), the booking and queue
front-end for ComfyUI. ComfyQ runs one ComfyUI process per workflow it serves (a *lane*). ArtLux does not
change ComfyQ and does not use its job queue. It sends work straight to the ComfyUI of the lane that
serves the workflow.

A plain ComfyUI with no ComfyQ also works. Add it by address (below), and ArtLux treats it as serving
any workflow.

## Finding and accepting machines

Open **Preferences ▸ AI Farm**.

- **Found automatically.** ComfyQ announces itself on the network every 5 s, and each machine that
  announces itself appears in the list with a `!` and *waiting for you*. **It receives nothing until you
  press Accept.** ComfyUI has no password, so this one click is all that stops project media going to an
  unknown computer.
- **Added by address.** Type `host:port` and press **Add** (ComfyQ's port is `3000` by default, a bare
  ComfyUI's is `8188`, and an address with no port means `3000`). Typing an address counts as accepting
  it. Use this on networks that block broadcast.
- **Exclude** keeps a machine out for good, even when it announces itself again. **Forget** removes your
  decision either way, and a machine that is still announcing itself comes back as *waiting for you*.

Each row shows the machine's address (always shown, so you know where media goes), its GPU, each lane's
workflow and port, and whether it is **online**. A machine that has not been heard from for **30 s** is
**gone**. A lane that ComfyQ reports as busy with someone else's job, or a machine booked behind a ComfyQ
access password, gets no work from ArtLux.

Your accept and exclude decisions are saved **on this computer** (`userData/ai-farm.json`), not in the
project. A project taken to another venue does not bring permission to send media to that venue's
machines.

## Workflows: the folder format

Each workflow is a folder, in the same layout ComfyQ uses, so one folder can serve both:

```
workflows/
  depth_layers/
    depth_layers.api.json     ← the ComfyUI graph, saved with "Export (API)"
    depth_layers.meta.json    ← its inputs (and, optionally, which outputs to keep)
```

ArtLux looks for workflow folders in two places, and the first one found wins:

1. `<project folder>/workflows/`
2. `userData/ai-workflows/` (this computer's own library)

The meta file is ComfyQ's. ArtLux reads these fields:

| Field | Meaning |
|---|---|
| `id` | the folder name, and the workflow id that farm machines advertise |
| `workflowFile` | the graph's file name. Default: `<id>.api.json` |
| `exposedParameters[]` | one entry per input: `key` (the name used when submitting), `nodeId`, `field` (the node input to fill), `type`, `label`, `default` |
| `license` | the model's terms URL, copied into every result's provenance file |
| `artlux.outputs` | *ArtLux only, optional.* The node ids whose files are kept. With no list, every file the run saved is kept, and previews are dropped |

The parameter `type` decides how a value is filled in:

- `image` · `mask` · `video` · `audio` · `model3d`: the local file is uploaded to the machine first.
- `text` · `textarea` · `select`: the text is used as given.
- `number` · `checkbox`: the value is used as given.
- `seed`, or a `number` whose field name contains *seed*: if you leave it empty or set it to `-1`, a
  new seed is drawn for each job and written into the provenance file.

No example workflow ships with ArtLux, because every useful graph needs model files on the farm
machines. Copy a folder from a ComfyQ machine's `workflows/` folder instead.

## Sending work

A job is one run of one workflow. A **batch** is a set of jobs (12 layers to inpaint, say). It is split
across every accepted machine that serves the workflow. Each job goes to the least-loaded machine, and
ArtLux runs one job at a time per lane. If a machine drops out while it is running a job (it stops
answering, or its connection closes), that job goes back in the queue and runs somewhere else. A job is
tried **at most 3 times** (the first try and 2 retries). A job that ComfyUI itself rejects (a bad graph
or a missing model) fails at once and is not retried, because it would fail on any machine.

Progress and results are listed under **Jobs** in Preferences ▸ AI Farm. **Cancel** stops a running job
on its machine, and **Clear finished** tidies the list without touching any file.

Results are saved to `<project folder>/assets/generated/`, named `<workflow>_<job>_<n>.<ext>`. The
project must have been saved first, because an unsaved project has no folder to save results into.

## Show safety

**No job is sent while the show is playing.** While the transport plays, new submissions are refused
with a message, and queued jobs wait. They start by themselves when the transport stops. A job already
running on a farm machine finishes there, and its file arrives in `assets/`. The computing is not done
on this PC, and the file only appears on the wall if you put it there.

An ArtLux started with `--broadcast` (an unattended show) never sends jobs.

## Privacy and provenance

- Nothing is sent to a machine you have not accepted or typed in.
- The machine log records workflow ids, job ids, machine ids and timings. It never records prompt text
  or parameter values.
- **Every result has a provenance file** beside it, `<file>.gen.json`. It records the workflow (id, name,
  and the sha256 of the exact graph file), the model files the graph names, the licence URL, the machine
  (id, name, address, port, GPU), every parameter value as it was sent (the prompt included), the
  seeds that were drawn, each input file's sha256, the output's own sha256, and the date. That is what
  answers a production's AI-use questions later ([plan §9.6](../plans/virtual-production.md)).
- **Keep the farm on the production network.** ComfyUI has no password and ComfyQ is classroom-trust.
  Never expose either to the internet.

<!-- audience:contributor -->
## Implementation

`plugins/ai-farm` is a cross-process plugin (`/main`, `/renderer`, `/ui`). It is suite-only, from the
host list in `src/main/host/plugins.ts`, and the renderer and UI halves check `__ARTLUX_APP__` themselves.

| File | Role |
|---|---|
| `src/farm.ts` | the dispatcher: beacon listener, `/federation/self` probe, consent, packs, pick and run, retries, sidecars. **Pure Node, with no `electron` import**: `npm run test:ai-farm` compiles it alone |
| `src/plugin.main.ts` | the Electron glue: prefs in `userData/ai-farm.json`, the IPC handles, the `--broadcast` hold |
| `src/plugin.renderer.ts` | sends `aifarm:show-active` (from `host.show.getStatus().playing`) and `aifarm:project` (from `host.project.path()`) to main |
| `src/ui.ts` · `src/AiFarmSettings.tsx` | the Preferences section |

**The ComfyQ protocol ArtLux uses** (read from ComfyQ 2026-12-04, with no code copied: the repo has no
licence):

- The beacon is a UDP JSON datagram, sent every `intervalSec` (default 5 s) to multicast
  `239.255.42.99:41999`, to each interface's directed broadcast, and to `255.255.255.255`
  (`server/federation/beacon.js`).
- Its payload is exactly what `GET /federation/self` returns (`server/federation/statusSnapshot.js`
  `buildSnapshot`, `server/routes/federation.js`): `{ v, id, name, hostname, ips[], apiPort,
  comfy{running,port}, servedWorkflows[{id, port, busy, …}], accessLocked, jobs, ts }`.
- The workflow meta is `exposedParameters[{key,nodeId,field,type,…}]` (`workflows/*/*.meta.json`,
  `server/workflows/workflowParser.js`).

**The ComfyUI API ArtLux uses:** `POST /upload/image` (multipart `image`, `overwrite`), `POST /prompt
{prompt, client_id}`, `WS /ws?clientId=` (`progress`, `executing` with `node:null` meaning done,
`execution_success`, `execution_error`, `execution_interrupted`), `GET /history/{id}`,
`GET /view?filename&subfolder&type`, `POST /interrupt {prompt_id}`, `POST /queue {delete}`. Main uses
Node's global `fetch`/`WebSocket`/`FormData` (Electron 42), so there is no extra dependency.

**IPC** (`plugin:` prefix added by the host): handles `aifarm:state`, `aifarm:machines`,
`aifarm:workflows`, `aifarm:jobs`, `aifarm:add`, `aifarm:accept`, `aifarm:exclude`, `aifarm:forget`,
`aifarm:submit` (`SubmitRequest`), `aifarm:submit-batch` (`SubmitRequest[]`), `aifarm:cancel`,
`aifarm:clear`. Main receives `aifarm:show-active` and `aifarm:project`, and sends
`aifarm:changed ('machines'|'jobs')`, coalesced to 4 Hz.

**Guarded** by `verify:invariants`: `plugins/ai-farm` never imports the engine. Its renderer side
never imports `farm.ts`, and `farm.ts` never imports `electron`. `submitBatch` refuses, and `pump`
returns, *first* when `isShowActive()`, and the renderer's show-active push still reaches
`setShowActive`. `verify:plugins` checks that the dispatcher is one module in main.

### Open items

- **No main-side "playing" signal.** Main holds no copy of the transport state, so the guard depends on
  the renderer's push every 500 ms (re-sent every 2 s). A renderer that hangs leaves its last value in
  place.
- **No machine-log door for main plugins.** The farm writes to the console as `[ai-farm] <event>`, and
  `src/main/logger.ts` does not capture those lines.
- **ComfyQ reservations are not made.** ArtLux honours `busy` and `accessLocked`, but it does not book
  a lane through ComfyQ, because that API is undocumented (plan §9.0 asks for that only when it can be
  done without guessing).
- **No "Generate" dialog yet** (VP6-3). Jobs are submitted over IPC (`aifarm:submit`). The Preferences
  section only lists them.
- Not walked on real GPUs yet. `test:ai-farm` runs against mock machines.
