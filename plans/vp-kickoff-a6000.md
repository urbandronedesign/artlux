# VP kickoff — Monday morning on the RTX A6000 machine (for the owner and for Claude)

**What this is.** The hand-over from the planning session of 2026-12-04 to the first working session on virtual
production. It is written for **both of us**:
- the owner, who brings the hardware and makes the calls;
- Claude, which starts the next session with no memory of this one except this page, the plan and the memory index.

The plan itself, with the *why* behind every part, is [virtual-production.md](virtual-production.md). This page is the
*what happens on Monday*: one checklist per person, in order.

## 1. Where we are

| | |
|---|---|
| Plan | [plans/virtual-production.md](virtual-production.md), with the owner's decisions recorded (commit 06dd3dee) |
| Branch | **`feat/vp`**, created 2026-12-04 from `feat/e0-engine` (VP needs the native engine) |
| Built so far | **VP0 tools only:** `scripts/lib/freed.cjs` (FreeD codec), `scripts/vp-freed-logger.cjs` (listen + record + summarise), `scripts/vp-freed-send.cjs` (synthetic camera / replay). Round-trip tested on the dev PC. Nothing in the app yet. |
| First phase | **VP0: hardware survey** (§4 below), then **VP1: tracking input** |
| First target | **Projection VP** (owner, 2026-12-04) |
| Hardware | VIVE Mars + **1 Rover**, **RTX A6000** machine, **DeckLink** SDI card, **genlock generator**. No FIZTrack, no LED wall, no NVIDIA Sync card. |
| AI | ComfyUI farm behind **ComfyQ**, dispatched by ArtLux (plan §9.0). Not before VP6. |

### Branch rules (proposed, for the owner to confirm on Monday)
- `feat/vp` is a **feature branch off the dev line**. It merges **into `feat/e0-engine`**, never directly into `main`.
  It reaches stable the way the engine does ([docs/BRANCHES.md](../docs/BRANCHES.md)).
- Keep it current with `git merge feat/e0-engine` when the engine moves. The owner runs merges: the deny rules block
  `git merge` for Claude. Claude prepares them and reports conflicts.
- **To confirm:** may Claude commit and push each *verified* VP step on `feat/vp` without asking, as on the engine plan?
  Until the owner says yes, Claude commits and asks before pushing.
- Same identity as everywhere: `urbandronedesign <urbandrone@gmail.com>` + the Claude co-author line.

## 2. The machine: what an RTX A6000 means for VP

- **Ampere (GA102), 48 GB ECC, 4× DisplayPort 1.4a, professional driver.** It has 2nd-generation RT cores, so the
  engine's ray-traced paths (R4 bounce, RIS shadows, T glass, splat shadows) run on it.
- **It is roughly a 3090-class card**, slower than the RTX 5090 test box, so it is the **conservative reference** for VP
  budgets. If the inner frustum fits 8 ms here, it fits anywhere we care about. Record every timing with the GPU name.
- **It can do frame lock:** swap groups/barriers, Mosaic, and **Quadro Sync II** support. We **have no Sync card**, so
  on Monday we can test swap groups across the A6000's own outputs but **not** studio genlock of scanout (plan §5.1).
  Borrowing a Quadro Sync II (it fits Ampere pro cards) is what unlocks that.
- **ECC is on by default** on the A6000. That costs a little memory bandwidth. Leave it on and note it, because it is
  what the studio machine will run.
- **DLSS:** the card supports it, but VP is measured **without DLSS** because stable ships without it
  ([engine-release-to-main decision](../docs/BRANCHES.md#before-the-engine-reaches-main--stable-without-dlss-and-the-stable-rehearsal)).
  `scripts/build-engine.cjs` builds without DLSS automatically when `NGX_SDK_DIR` is not set, which is what we want on
  this machine anyway.
- **NVAPI trap:** this machine has *real* NVAPI warp/framelock. Any test that touches hardware warp sets
  `ARTLUX_NVWARP_PRETEND`, or a display gets warped invisibly. That happened before on the GeForce box.

## 3. Before Monday / first hour: setting up the A6000 machine (owner, Claude helps)

Follow [docs/DEVELOPMENT.md](../docs/DEVELOPMENT.md) for the toolchain, with these specifics:
1. **NVIDIA driver:** the current *RTX Enterprise / Production Branch* driver. Write the version down in the session
   record.
2. **Toolchain:** Node (the version in `.nvmrc`/DEVELOPMENT.md), Rust stable via rustup, MSVC Build Tools, Git.
   `cargo` is not on PATH in Git Bash, so prepend `~/.cargo/bin` (the same trap as on the dev PC).
3. **Code:**
   - `git clone https://github.com/urbandronedesign/artlux` (or a worktree);
   - `git switch feat/vp`;
   - `npm install`;
   - `npm run build:native`;
   - `npm run fetch:dxc`;
   - `node scripts/build-engine.cjs` (no NGX → no DLSS, as intended);
   - `npm run verify`.
4. **First run:** `npm run dev`, open a project with the 3D view and check that the engine starts (the Preferences
   switch shows "Running now"). Note the 3D view's frame time on this card.
5. **DeckLink:** install Blackmagic **Desktop Video** and update the card's firmware with its updater. Then check that
   Blackmagic **Media Express** shows the camera's SDI signal and that the card says it is **locked to reference**. The
   **DeckLink SDK** download is only needed at VP5; get it now if convenient and note the version.
6. **Network:**
   - A dedicated NIC (or a VLAN) for tracking.
   - **Static IPs:** for example Mars `10.0.0.10`, render PC `10.0.0.20`.
   - Windows Firewall: allow **UDP in on 40000** (the FreeD port we choose) for Node and, later, for `artlux-engine.exe`.
7. **Scratch profile for any test run** (`--user-data-dir` to a temp folder). Never test in the owner's profile, and
   kill only the processes the test started.

## 4. VP0: the hardware survey (Monday morning, both of us)

**Goal:** replace every "verify (VP0)" in plan §2 with a measured fact, and leave with **recordings** that let VP1 be
built without the hardware in the room.

### 4.1 Physical setup (owner)
- **Base stations 2.0:** at least 2, high up and covering the camera's working area, as the Mars guide says. Run the
  Mars room setup / origin in its web console.
- **Rover on the camera rig**, rigid to the camera body. Measure and note the tracker→sensor offset by tape as a
  sanity value for the nodal calibration.
- **Sync:** the **genlock generator** feeds the **Mars REF (BNC)**, the **camera's genlock in**, and the **DeckLink's
  reference in**. If the generator has **LTC**, it goes to the **Mars TC 3.5 mm** input. Choose the project rate now
  (e.g. 25p or 50p, as for Europe) and use it everywhere.
- **Camera SDI out → DeckLink in.**
- **A projector + a screen** (projection first). Calibrate it with ArtLux's calibration plugin the usual way, on the
  UV grid (the owner's habit). VP3 will need that screen in the 3D scene.
- In the Mars console, set **FreeD output** for the Rover with destination **render PC IP : 40000**. Note every option
  the console offers next to it: axis convention, units, rate, Live Link, and any timecode or lens option. Those options
  *are* survey data, so take screenshots.

### 4.2 Measurements (Claude runs the tools, the owner moves the camera)
Run each one with a recording, so the files go into the session record folder. The working folder is
`E:\zaki\vp-recordings\` (outside the repo, because recordings can be large and they contain stage geometry).

| # | What | How | Answers plan §… |
|---|---|---|---|
| 1 | **Static noise** | camera still on its stand, 60 s: `node scripts/vp-freed-logger.cjs --port 40000 --record 01-static.freed.jsonl --seconds 60` | jitter of a still tracker (min..max of each field) |
| 2 | **Rate, genlocked vs free** | 30 s with the reference connected, then 30 s with it unplugged (02a/02b) | §2.2: is the stream locked to the reference? (look at gap p1..p99) |
| 3 | **Axes and units** | move **+X 1 m** by tape, then +Y, then +Z, then pan right 90°, tilt up 30°, roll right (one recording each, 03a–03f) | §2.1: the axis table row for `axes: 'mars'`, and scale (1 m ≈ 1000 mm?) |
| 4 | **Zoom/focus without encoders** | turn the lens by hand (04) | whether zoom/focus are constant (expected with no FIZTrack) or come from somewhere |
| 5 | **Mars lens calibration effect** | run Mars's Camera Calibration Tool with the chessboard, then repeat #1 and #3a (05) | whether calibration changes FreeD (nodal applied on the wire? calibrated values?) |
| 6 | **User bytes** | watch `user` across all of the above | §2.1: does Mars use bytes 26–27 at all? |
| 7 | **Timecode over the network** | look in the console for TC on any network output; check Live Link options | §2.2: whether we need our own LTC reader (plan §5.3) |
| 8 | **Export Mars's calibration** | whatever file the Calibration Tool saves (lens + nodal) | §4.2: the import format for VP2 |
| 9 | **Rough latency feel** | whip-pan with the camera on the DeckLink monitor + the logger's live line | sanity only; the real measurement is VP4 |
| 10 | **Long run** | 10 min while doing other work (10) | dropped packets, drift, checksum errors, IP changes |

Before leaving the room, run `node scripts/vp-freed-send.cjs --replay 03a.freed.jsonl --to 127.0.0.1:40001` against a
second logger, to prove the recordings replay.

### 4.3 What VP0 must produce (Claude)
- **Plan §2 rewritten from facts:** the FreeD table with Mars's real behaviour, the axis convention, the rate and the
  lens/TC answers.
- **A session record** `plans/2026-12-07-vp0-session-record.md` in the style of the earlier session records: the
  machine (GPU, driver), the setup, every measurement with numbers, surprises and the decisions taken.
- **The recordings** listed in the record with their meaning, plus a small subset (static, axis moves, a 60 s
  move) **committed as test fixtures** under `scripts/fixtures/freed/`, once the owner agrees they contain nothing
  private. They only hold tracker numbers, but check.
- Memory updated: the VP memory entry plus a "VP test machine" entry for the A6000 recipes, as was done for the RTX box.

## 5. VP1 right after (Claude builds, the owner judges): tracking input

The detail is in plan §3 and §10. The order of work is:
1. **Engine `trackin.rs`:**
   - binds the UDP port(s) from the document;
   - parses FreeD (port `scripts/lib/freed.cjs` exactly; a Rust unit test decodes the committed fixtures and compares
     with the JS decode);
   - stamps each packet with QPC, keeps a 2 s ring buffer per camera, and applies the axis table → ArtLux Y-up, delay,
     one-euro filter and prediction.
   - Later: an OpenTrackIO reader into the same struct.
2. **Types:** `TrackedCamera` (plan §3.1) in `shared/protocol.ts`, optional and additive, with no migration.
3. **The `plugins/virtual-production` plugin** (`/main` + `/renderer` barrels, `sideEffects: false`). It contains:
   - a **Virtual Production** context;
   - a camera list with live numbers (throttled 30 Hz from the engine);
   - the **tracked camera + frustum drawn in the 3D view** (editor *and* engine view).
4. **Tests:**
   - `scripts/test-freed.cjs`: synthetic and replayed FreeD → the engine camera pose within 0.1 mm / 0.01°;
   - the axis-table test;
   - a new `verify:invariants` check that no FreeD parsing happens outside the engine on the show path.
5. **Docs:** `docs/VIRTUAL-PRODUCTION.md` (setup + "connect a Mars" first), in the manifest. The doc rule applies from
   VP1 on.

**Done when:** the owner moves the real camera and the camera in ArtLux's 3D view moves the same way, with the same
axes, at the same scale, with no visible lag in the editor. And the same works from a replayed recording with no Mars
connected.

## 6. Who brings what on Monday

**Owner:**
- the camera with its SDI out, and the lens (prime, or a zoom taped at one focal length);
- the Mars kit: box, Rover, tracker, base stations, the **calibration chessboard** and the PoE switch;
- the genlock generator and its cables (BNC to Mars REF, camera, DeckLink; LTC cable to Mars TC);
- a projector + a screen for the projection target;
- a tape measure and a level;
- the A6000 machine on the network, with the toolchain installed if possible (§3).

**Claude:**
- reads this page, [virtual-production.md](virtual-production.md), the memory index, and the last session records
  first;
- runs the tools, writes the record, and asks before anything that touches the owner's running apps;
- reads the logs before theorising when something is silent.

## 7. Open on Monday (decide in the room)

- Commit/push autonomy on `feat/vp` (§1).
- The project frame rate (25/50 or 24/48), fixed for the whole test.
- Whether the recordings may be committed as fixtures (§4.3).
- Whether we try to **borrow a Quadro Sync II** for VP4 (it is needed for scanout genlock, and for LED walls later).
- Which **ComfyQ machines** exist on the network, with their names and workflows (for VP6, just to list them).
