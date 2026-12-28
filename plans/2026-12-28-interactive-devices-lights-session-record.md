# 2026-12-28: devices, DMX lights, maintenance

For the owner and for Claude. Branch `feat/interactive`, on top of `9e5f5c5a` (0.40.0-rc.2).

## In one minute

- **0.40.0-rc.2 is published** for Windows, macOS and Linux, after two reruns: a test of ours waited only 4 s on a slow Linux machine, and no Mac was free. Show's latest is still v0.38.0.
- **New nodes:** *OSCReceiver*, *OSCSender*, *WebSocketReceiver*, *WebSocketSender*, *DMXLight*. Each with help patch, pin sentences, skills, tests.
- **Lamps:** the library of ArtLux Show (521), the person's own lamps from Show, and GDTF import.
- **Maintenance and documentation:** old failing tests repaired, pages brought up to date.

## Where things are

| What | Where |
|---|---|
| Devices, for the author | [devices](../docs/INTERACTIVE-DEVICES.md), sketches in `examples/interactive-devices` |
| Devices, code | `packages/ix-contracts/src/talk.ts`, `ix-graph/src/talk.ts`, `ix-canvas/src/devices.tsx`, `src/interactive/main/talk.ts` |
| Lights, for the author | [lights](../docs/INTERACTIVE-LIGHTS.md) |
| Lights, code | `packages/ix-contracts/src/light.ts`, `ix-canvas/src/light.tsx`, `src/interactive/main/{lights,own-lamps}.ts` |
| Show's rules, joined into one file | `show-lights.js` (made by `packages/ix-contracts/scripts/show-lights.cjs`), `show-gdtf.js` (by `src/interactive/main/show-gdtf.cjs`). Never by hand; `verify:invariants` fails when they differ from Show |
| Pictures and models of the help | `packages/ix-help/scripts/make-*.ts` write over tracked files: never start them as tests |

## Rules that were built in

- An address or a port belongs to the room, never to a node. The assistant uses what is there, and never adds or changes one.
- What arrives is given to the graph; what is sent goes out only while *Send to the room* is on.
- A port opens to the network only after a yes on this PC. The yes ends with its device, and does not count for another project in the same folder.
- The USB port of a DMX box belongs to the PC, not to the project.
- A light goes dark where it stands. In a fade, a channel that chooses a function is held, not scaled.

## Changes in the code of ArtLux Show

1. **OSC reader** (`packages/tracking/src/osc.ts`): one damaged packet could stop the app for 0.7 s and take 580 MB. Repaired. The writer moved there from `oscManager.ts`, unchanged.
2. **GDTF import** (`src/main/gdtf.ts`): reads all functions of a channel. Lamps imported before stay as they are until the file is imported again.

Both are only on this branch. They still have to reach `dev`.

## Checked

3,204 tests, three type checks, 12 checks of the docs, 463 rules, the plugins. Hidden app: devices, lights, own lamps, chat, help. A trial package for Windows starts and has the library and the licences.

## Review of the whole code, the same evening

Five agents (Sonnet) read one part each and repaired what they could show with a test; Opus read every change. What a person would notice is in `CHANGELOG.md`. Also:

- `ws` 8.23.4 (a known memory fault). One copy of the file helpers now: `packages/ix-files/src/copy.ts`.
- New tests: every node with strange values (`ix-graph/test/strange.test.ts`), what the assistant may touch (`ix-mcp/test/border.test.ts`), HAP films that end their reader (`tests/interactive/hap-app.cjs`; needs ffmpeg, `output-engine.node` and `hap.node`).
- Checked at the end: 3,240 tests, three type checks, 12 + 463 + plugin checks, and six hidden walks on a fresh build (app 46 steps, chat 15, devices, lights, own lamps, HAP).
- **Not read line by line:** `ix-mcp` rehearse, schedule and library; `ix-puck` widgets and simulator; parts of the shaders in `ix-draw`.
- **Suspected, not shown:** a simulated finger may stay down when its page closes; the zoom of the timeline may not be remembered; a table page that dies again and again writes endless log lines; shadows of moving models may be cut.
- Decided by the owner, and built: the assistant refuses to remove a fitted screen, or a lamp or strip with an address (`sending` in `ix-mcp/src/border.ts`). Puck pages of a scene in a new block: solved below.
- A damaged HAP film would probably close ArtLux Show (read in `native/hap/src/mov.rs`, not tried): in [the plan for one code](one-code-several-apps.md).

## Buttons and pages that wait for a state

The owner asked for it: *buttons should be enabled by states*. A puck page, one widget, or any switch can name states (`StateRef` in `ix-contracts/src/document.ts`; `states` on a `puck:` node and on an input).

- **Order for a puck page:** state, then scene (`during`), then always; a page for this puck before one for every puck (`ix-logic`).
- **No `graph` in a `StateRef`** means the graph where the asker stands, so a copy of a block asks its own states.
- **Links follow** on rename, copy, wrap, unwrap, import and update (`ix-project/src/state-refs.ts`, `clip.ts`). A scene that is put into a new block takes its puck pages' links along.
- **Changed on purpose:** the page of a deleted scene no longer becomes *always*. It waits, and the check says so.
- *Button* and *Dial* had no **Enabled**; the newer widgets did. Now they have it: pale, and a finger does nothing. Also for a button that lies on the table.
- **The assistant:** `states` in `makePuck` and `setPuck`, `while` beside a thing, `{"states": [...]}` as an input.
- Tests: `states.test.ts`, `while.test.ts`, `during.test.ts`, `join.test.ts`, and `node packages/ix-canvas/test/walk.cjs while`.

## Not proven

- A real ESP32, Wi-Fi, lamp, Art-Net or sACN box, USB-DMX box. The sketches were never compiled.
- A GDTF file of a real moving head from its maker.
- macOS and Linux with any of this.
- A USB box that is not plugged in still says *sending*: the engine knows, and does not tell.

- OSC to another PC: tests turn every outside address back to this PC.

## Decided by the owner today

1. The library of Show, the person's own Show lamps and GDTF import are in Interactive.
2. **One question before OSC goes to an address outside this PC.** A project that did so before stays silent until somebody ticks *Send to it* once on that PC. LED strips and lamps ask nothing.
3. **An unused moving head looks straight ahead, in Interactive only.** 211 modes rest otherwise than in Show; the parity test knows exactly this one difference.
4. 20 old folders in `dist` deleted; 0.40.0-rc.2 installed on the owner's PC; `CLAUDE.md` has a part about Interactive.

## Open

- **Cameo Auro Spot Z300** (2 modes) still rests at one end: its default in the library is 0.002, probably 128 of 8 bit divided by the 16 bit maximum. The repair belongs to the library data (`scripts/build-fixture-library.mjs`) and changes Show too.
- Show's part of today (OSC reader, `gdtf.ts`, the field `aim` in `shared/protocol.ts`) to `dev`.
- A try with a real board and a real lamp: 0.40.0-rc.3 goes out without one.
- Later: recipes for the chat.

## Later the same day: pictures out to other programs

- **`NDISender` and `SpoutSender`** (step 2 of [objects and live video](artlux-interactive/objects-and-live-video.md)): any picture of a piece goes to another program. New in Outputs: **+ Sender**. `NDIReceiver` and `SpoutReceiver` have **Running**.
- **How:** a second hidden drawing page draws only what is sent, and one small process for each sender hands it on. A crash of either does not stop the screens or the lamps. Blackout sends black; *Send to the room* off sends nothing.
- **Measured** (RTX card, one PC, small piece): 1920 x 1080 about 55 pictures a second by Spout and 30 by NDI (its limit); 3840 x 2160 about 24 and 22. NDI only with a stand-in.
- **Not proven:** real NDI out of the new node, a second PC, a heavy scene, macOS and Linux, the packaged app.

## Evening: water, foam, 0.40.0-rc.3

- **The Sea looks more real**, and *FoamRing*, *Wake* and *FoamPatch* lay foam on it: [water](artlux-interactive/water.md), last section.
- **0.40.0-rc.3**: the owner said yes to publish it and to install it on their PC. It has everything of this page.
- Repaired on the way: when the engine refused to start, its reason could be lost. This also failed a test on Linux now and then.
