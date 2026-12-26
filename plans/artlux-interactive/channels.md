# Channels: values that everything can share

> **Status:** 2026-12-24. **Asked for by the owner:** *"we also need a similar way of vvvv public channels"*. Channels, their browser and, since 2026-12-26, the node *Channel* are built. The rules that the node really follows are in [part 9](#9-the-node-channel-as-built).
> Part of [ArtLux Interactive](../artlux-interactive.md). Wins over [tools-and-templates.md §3.3 and §3.5](tools-and-templates.md) where they differ.

## 1. In short

- **A channel is a value with a name**, such as `light/warmth`. No cable is needed to reach it.
- **A block, a puck UI, the logic, a node of code: all can read it and change it**, in both directions.
- **It replaces the *variables*.** One system, not two.
- **A cable for what is near, a channel for what is far** or used in many places.

## 2. What vvvv does, and what we take

Read in vvvv's articles on [public channels](https://vvvv.org/blog/2025/introducing-public-channels) and [bindings](https://vvvv.org/blog/2025/introducing-channel-bindings), 2025. Its help pages were not read.

| vvvv | Ours |
|---|---|
| a node *PublicChannel* with a path and a type; same path, same channel | the same: node ***Channel*** |
| `/` in the name makes folders | the same |
| read and write from any place | the same, with a lock when you want one (§4) |
| a browser of all channels, values live, right-click to jump to the uses | the same, more visual (§5) |
| kept as long as a node uses it; *remove unused* | the same |
| definitions saved in their own readable file | the same: `channels.json` |
| links to OSC, MIDI, Redis… by a tick | OSC and MIDI, later |
| presets: store and recall values | later |

## 3. What a channel is

| | |
|---|---|
| **Name** | a path: `light/warmth`, `game/found` |
| **Kind** | number, switch, colour, point, text, choice, list, **content** (a film, a picture, a sound) |
| **Belongs to** | **the table**: one value · **each puck**: one value per puck, read as *this puck* or *the other one* |
| **At the start** | its first value, back at each new visit. *Keep between visits* for a language or a total. |
| **Limits, unit** | optional: 0–24 h |

**Some channels are given by the app, to read only:** `story/block`, `story/time`, `puck/here`, `puck/turn`, `puck/page`, and the state of each *States*.

**Example.** One dial, three places, no cable between them:

```
 puck UI: dial  ◀──▶  time of day  ───▶  block "Explore": the sun
                          │
                          └──────────▶  logic: Film allowed if time ≥ 6
```

The dial turns by itself when something else changes the channel, because it reads it too.

## 4. Who may change it

In a large piece, a value that everybody changes is hard to repair. So:

- **Everybody may** *(default)*, as in vvvv.
- **Only the logic**: a lock, for what the visitor would miss: objects found, an answer, a score.
- **All changes go through the app, in order**, and each one keeps its author: *time = 7.2, by the dial of puck 1*.
- **Two at the same moment:** a hand wins over a node. Between two hands, or two nodes, the last one wins. The channel shows a mark when two writers fight.
- **A node that reads and writes the same channel** gets the value of the image before. So no endless loop.
- **After a crash of the 3D scene**, the app still has the values.

**What this changes:** the old rule said that *a patch never changes a variable*. It now may, unless the channel is locked. A patch still never moves the story: it changes a channel, and **the logic decides**.

**Events are not channels.** A tap is not a value. It stays an event, which triggers a state or a block. And a channel **never moves a timeline** (owner, 2026-12-24); a *Timeline* may write into one.

## 5. Seeing them

An invisible link is comfortable to make and hard to find. So it is never really hidden:

- **Hover a channel**: thin dashed lines appear to all that read it and all that change it, on the canvas and in the [tree](parts.md), with the value moving.
- **The channel browser**, one key: folders, a small live curve or colour for each, who changes it now. Drag one onto the canvas, onto a node or onto a dial to link it.
- **Turn a value by hand** in the browser to try something. It is a test value, cleared by *New visit*.
- **Click a use** to go there.
- **Rename** it once, and every use follows.

## 6. Channels and independent parts

A block that needs `light/warmth` must still work alone and elsewhere:

- **Its channels appear at its edge**, like its inputs, but dashed. So you see what it depends on before you enter it.
- **In another project**, a channel of the same name and kind connects by itself. If there is none, the project creates it, or you choose another one: *light/warmth is here room/colour*. The block does not change.
- **Tried alone**, the block shows a slider for each of its channels.
- **Inside a block, use cables.** The check warns when a channel has one writer and one reader in the same block.

**Content too:** the film of a block can come from a channel, `content/film`. Changing the channel changes the film, and the path stays [outside the block](parts.md).

## 7. When

| Step | |
|---|---|
| **S2** | the node *Channel*, and `channels.json`. The state trial already receives values from outside; locks, fights and channel names are not tried. |
| **S3** | browser, hover, drag onto a node |
| **A3** | the app holds them, for the logic and the puck UIs |
| **A5** | linking a block from another project |
| **Later** | OSC and MIDI, presets |

*Channel* takes the place of the node *Variable*: version 1 stays at 28 nodes.

## 8. To decide

| Question | Proposal |
|---|---|
| Channels replace variables? | **Yes** |
| Everybody may change a channel? | **Yes**, with a lock for the logic |
| OSC and MIDI in the first version? | **No**, but the format leaves room |

## 9. The node Channel, as built

Built 2026-12-26. "A node may write into a channel" was decided by the owner the same day. Every line has a test in `ix-play/test/channel.test.ts` or `ix-project/test/channel-node.test.ts`.

| Case | What happens |
|---|---|
| nothing on *Value* | it only reads |
| a wire on *Value*, none on *Write* | it writes when the value that arrives changes |
| a wire on *Write* too | it writes only at that moment |
| **a loop**: channel, some nodes, the same channel | it reads the value of the image before. One step per image, no hang |
| **a hand or the *Automata* wrote** | that value stays until the node has a new one |
| **the *Automata* writes in the same image** | the *Automata* has the last word |
| **two nodes write in the same image** | the last one wins, in a fixed order. The other one says so on the node, and both names are in the message |
| two nodes of one patch that always write | the check says it before the start |
| **a new visit** | the channel goes back to its first value, then the node writes again |
| a value outside the limits | it is brought to the limit, and the node says so |
| a locked channel, a channel of each puck, the wrong kind, no name | nothing is written, and the node says why |
| **the channel gets another name** | nothing to do: the node holds its id |

**Who writes it** is in the channel page: each use says *reads it* or *writes what arrives*.
