# LlmOnLan: adding ArtLux Interactive

> **For** whoever changes LlmOnLan, a person or a coding assistant. You know that repo; you need not know ArtLux.
> **Written against LlmOnLan commit `ca60394`**, read on 2026-12-25. Line numbers are of that commit. Nothing was changed there.
> The excerpts were written for this page and checked against the files by reading. They were **not compiled**.

**In one sentence:** ArtLux Interactive has an MCP server on the same PC; add it as Twinmotion and the Unreal Editor were added, plus **one thing they do not have: a key**.

## 1. What our server is

ArtLux Interactive is a desktop app in which one designs an interactive piece (a touch table, screens, light strips) by wiring nodes. Its server lets a model read the piece that is open, and **propose** changes. The person accepts or refuses each one in our app.

| | |
|---|---|
| Address | `http://127.0.0.1:41870/mcp`. The port can be changed in our app, by hand only: it never moves by itself |
| Transport | Streamable HTTP, `POST` only, JSON answers (no event stream) |
| Key | `Authorization: Bearer <key>`: 43 letters, digits, `-` and `_`. Made once; it stays the same after a restart of either app, until the person clicks *New key* |
| Protocol | `2026-07-28` (no handshake), `2025-11-25`, `2025-06-18` |
| Sessions | none. A new connection for each chat message is fine |
| Several programs | one proposal waits at a time. While that of another program waits, `edit` and `write_code` answer with an error that says so: pass it on, and try again when the author has decided. Send your own `clientInfo.name`, always the same: `mcp` says nothing. Two programs with the same name and the same `User-Agent` count as one program |
| Refused | any request with an `Origin` header; any `Host` other than `127.0.0.1:<port>`, so also **`localhost`** |
| Size | 2 MB for a request, about 14,000 letters for an answer, 32 requests at once |
| On | **off at each start of our app**, unless the person has chosen *Open with the app* |

**What is answered when it cannot work**

| Situation | Answer |
|---|---|
| our app is closed, or its switch is off | nothing listens: connection refused |
| key missing or wrong | HTTP 401, `The key is missing or wrong. In ArtLux Interactive: Assistant, Key, Copy` |
| no piece is open | the connection works; each tool answers with an error that says *ask the author to open one* |
| wrong path / not `POST` | 404 / 405 |

### The tools

| Tool | Does | Only reads |
|---|---|---|
| `look` | the piece in short, or some places of it in full | yes |
| `find` | which node does a thing, with its pins; ready recipes; how code is written | yes |
| `edit` | **proposes** nodes, wires, states | no |
| `try_code` | runs three.js or GLSL code in a closed page; gives a small picture, or the fault | yes |
| `write_code` | **proposes** a node with that code | no |
| `check` | errors and warnings of the piece | yes |
| `simulate` | plays a visit on a copy | yes |
| `now` | the state of the piece that runs | yes |

- `try_code` is there only in versions of our app that have the test page. Do not write code that counts the tools. It and `write_code` can take up to 20 seconds.
- All together they are about 13,000 letters, some 3,500 tokens. The server also sends `instructions` (1,700 letters); Open WebUI puts them in the system prompt.
- A new proposal takes the place of one that waits. If it changes what that one makes, the two become one.
- **It cannot:** save, touch files, move a lamp or a projector, or change where something is sent.

## 2. What to change

The Unreal Editor's integration is the pattern. For each step: do what stands there for `unreal`, once more for `artlux`.

### 2.1 Settings

`shell/src/main/types.ts` (144-147) and the defaults in `shell/src/main/store.ts` (35-38):

```ts
artluxMcp: boolean;    // default false
artluxPort: number;    // default 41870
```

**Not the key.** Settings are plain text; the key goes in a sealed file (2.3).

### 2.2 The row for Open WebUI

`shell/src/main/configBridge.ts`, after `unrealUrl` (265-270):

```ts
let artluxTools: { url: string; key: string } | null = null;
export function setArtluxTools(conn: { url: string; key: string } | null): void { artluxTools = conn; }
/** 127.0.0.1, never localhost: the app refuses any other Host. PURE. */
export const artluxUrl = (port: number) => `http://127.0.0.1:${Math.max(1, Math.min(65535, Math.floor(Number(port)) || 41870))}/mcp`;
```

`toolServerConnections` (279) gets a fifth parameter, `artlux: { url: string; key: string } | null = null`, and before its `return`:

```ts
if (artlux) list.push({
    type: 'mcp', url: artlux.url, auth_type: 'bearer', key: artlux.key,
    config: { enable: true },
    info: { id: 'lol-artlux', name: 'ArtLux Interactive', description: 'Design the interactive piece that is open in ArtLux Interactive on this computer: nodes, 3D and 2D scenes, shaders, logic. It only proposes; you accept or refuse in the app.' },
});
```

Its call in `buildSidecarEnv` (614) becomes:

```ts
const tools = toolServerConnections(computerMcp, blenderTools, twinmotionTools, unrealTools, artluxTools);
```

This ends in `TOOL_SERVER_CONNECTIONS`, as for the others. Open WebUI then shows the tools as `lol-artlux_look`, `lol-artlux_find`, and so on.

### 2.3 The key

`shell/src/main/index.ts` already keeps the Home Assistant token sealed by the OS (`seal` and `unseal`, 66-73; the file, 74-95). Do the same:

```ts
const artluxFile = () => path.join(app.getPath('userData'), 'artlux-interactive.json');
let artluxKey = '';   // read once, after 'ready'
async function loadArtluxKey(): Promise<void> {
    try { artluxKey = await unseal(String(JSON.parse(fs.readFileSync(artluxFile(), 'utf8')).key)); } catch { artluxKey = ''; }
}
/** false: it could not be kept (no OS encryption, or the folder cannot be written). An empty key forgets it. */
async function saveArtluxKey(key: string): Promise<boolean> {
    try {
        if (!key) fs.rmSync(artluxFile(), { force: true });
        else {
            const sealed = await seal(key);
            if (!sealed) return false;
            fs.writeFileSync(artluxFile(), JSON.stringify({ key: sealed }));
        }
        artluxKey = key;
        return true;
    } catch { return false; }
}
```

- The settings page is never given the key back, only `artluxKeySet: true`. The git tokens work that way too (949).
- Never write it in a log or in an error.
- **It does reach the environment of Open WebUI**, inside `TOOL_SERVER_CONNECTIONS`, as the Computer's token does today.

### 2.4 Before Open WebUI starts

In `setAppTools` (506):

```ts
setArtluxTools(s.artluxMcp && artluxKey ? { url: artluxUrl(s.artluxPort), key: artluxKey } : null);
```

`setAppTools` is not async, and reading a sealed key is. So at start (1581) the key is read first:

```ts
await loadArtluxKey();
setAppTools();
```

Without this line all works until the next start, and then the tool is missing.

Add `setArtluxTools, artluxUrl` to the import from `./configBridge` (35).

### 2.5 The calls from the settings page

Beside `set-unreal-…` (1113-1127):

```ts
ipcMain.handle('set-artlux-enabled', (_e, on: boolean) => { updateSettings({ artluxMcp: !!on }); syncAppTools(); return !!on; });
ipcMain.handle('set-artlux-port', (_e, port: number) => {
    const p = Math.max(1, Math.min(65535, Math.floor(Number(port)) || 41870));
    updateSettings({ artluxPort: p });
    syncAppTools();
    return p;
});
ipcMain.handle('set-artlux-key', async (_e, key: unknown) => {
    const k = String(key ?? '').trim();
    if (k && !/^[\w-]{20,200}$/.test(k)) return { ok: false, why: 'this is not a key of ArtLux Interactive' };
    if (!(await saveArtluxKey(k))) return { ok: false, why: 'the key could not be kept on this computer' };
    syncAppTools();
    return { ok: true, set: !!k };
});
ipcMain.handle('test-artlux-connection', async () => { const url = artluxUrl(loadSettings().artluxPort); return { url, ...(await probeMcp(url, 2500, artluxKey)) }; });
```

- `syncAppTools` restarts Open WebUI (10 to 30 s) when the environment has changed.
- In the answer of `get-prefs` (about 1240): `artluxMcp: s.artluxMcp, artluxPort: s.artluxPort, artluxKeySet: !!artluxKey`.
- `shell/src/preload/index.ts` (after 80): `setArtluxEnabled`, `setArtluxPort`, `setArtluxKey`, `testArtluxConnection`.

### 2.6 Test connection must send the key

`probeMcp` in `shell/src/main/util.ts` (100) sends none, so a right setup would look broken. A third, optional parameter leaves the two others as they are:

```ts
export async function probeMcp(url: string, timeoutMs = 2500, key = ''): …
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(key && { authorization: `Bearer ${key}` }) },
```

and before the last `return`:

```ts
if (r.status === 401) return { ok: false, why: key ? 'the key is wrong' : 'it wants a key' };
```

It asks for `2025-06-18`, which our server speaks. A right answer has the name `artlux-interactive`.

### 2.7 The rows in Preferences

`shell/renderer/index.html`, after the Unreal rows (150-162): switch `pref-artlux`, button `pref-artlux-test`, text `pref-artlux-status`, number `pref-artlux-port`, and new:

```html
<div class="pref-row">
  <label class="pref-label" for="pref-artlux-key">ArtLux key</label>
  <input id="pref-artlux-key" type="password" autocomplete="off" spellcheck="false" />
  <span class="pref-hint">In ArtLux Interactive: <strong>Assistant</strong> ▸ <strong>Key</strong> ▸ <strong>Copy</strong>.</span>
</div>
```

`shell/renderer/app.js`: the elements (69), the first values (108-110), the listeners (323-343). For the key:

- on `change`: call `setArtluxKey`, then **empty the field**, and set its `placeholder` to *kept* or *none*;
- an empty field must not forget the key by accident. Give *Forget* its own button, as Home Assistant has;
- switched on without a key: say *paste the key first*, because no row is sent without one.

Text for a failed test: *Open ArtLux Interactive and switch on Assistant.*

### 2.8 Tests and docs

| File | What |
|---|---|
| `shell/test/chat/unit/shell-main.test.mjs` 190-224, 269-286 | the same checks for `lol-artlux`: absent when off or without a key; `bearer` with its key; port limits. One test there holds the **exact text of `setAppTools`**, and one wants `syncAppTools()` within 400 letters of each `set-…` handler. `set-artlux-key` above fits; keep it short |
| the same, 288-312 (`probeMcp`) | the key is sent when given and not otherwise; 401 with and without a key |
| `docs/context/client.md`, `owui-contract.md`, `status.md` | the new row, and that it has a key |
| `docs/context/privacy.md` 48-51 | the key is kept sealed; what the tools answer (names and texts of the piece, code, a small picture) goes to the farm's model |
| `docs/DEVLOG.md`, `docs/HUMAN_TESTS.md` | as usual there. Steps: §4 below |

Run `npm run build` and `npm run test:chat`.

## 3. Small models

All eight tools fit a model of 12B to 26B. For a smaller one, `config` can carry a shorter list. Open WebUI reads it; `!name` leaves one out:

```ts
config: { enable: true, function_name_filter_list: '!now,!check' },
```

Never leave out `look`, `find`, `edit`: the others are of little use without them.

**System prompt:** none is needed; ours comes from the server. If a model answers without calling anything, one line helps:

> To change the piece in ArtLux Interactive, call its tools: first look, then find, then edit. Never say that a change is done: it is proposed, and I accept it in the app.

**A context of 16,000 tokens at least**, better 32,000. With Ollama, set it: its own default may be smaller than the list of tools and one answer.

### For people who are not connected

Students also ask a plain chat for code or nodes and paste the answer into the app. The rules for this are texts for a model, in our repo under `packages/ix-code/skill/`: `threejs-node/SKILL.md`, `shader-node/SKILL.md` and `node-scenes/SKILL.md`. In Open WebUI:

- *Workspace ▸ Skills* or *Workspace ▸ Prompts*: make one from the whole text;
- or a model of its own, *ThreeJS for ArtLux*, with the text as its system prompt.

With the tools connected this is not needed: `find` gives the same rules for code, and `edit` makes the nodes.

## 4. Does it work?

1. In ArtLux Interactive open a piece, click **Assistant**, switch it on. At *LlmOnLan*, or beside *Key*, click **Copy**.
2. In LlmOnLan, *Preferences*: paste the key, switch on **ArtLux Interactive**. The chat restarts.
3. **Test connection** says that `artlux-interactive` answers.
4. New chat, a model that calls tools, switch on **ArtLux Interactive** in the tools. Ask: *What is in my piece?* You see a call of `look`; in our app the button says that somebody is connected.
5. Ask: *Put a row of seven orange cubes on the wall.* Our app shows a line over the canvas with *Show · Accept · Refuse*. Accept: the nodes are there, and one Ctrl+Z takes them away.
6. **Close LlmOnLan and open it again.** Step 4 must work without pasting the key. This finds a missing `await` in 2.4.
7. Switch *Assistant* off and ask again. The chat says *Failed to connect to MCP server 'lol-artlux'* and answers without the tools.
8. In our app click **New key**: the test says *the key is wrong*. Paste the new one.

## 5. Today, without any change

In Open WebUI, as its admin (in LlmOnLan the one local user is): *Settings ▸ Integrations ▸ Add Connection*.

| Field | Value |
|---|---|
| Type | MCP (Streamable HTTP) |
| URL | `http://127.0.0.1:41870/mcp` |
| ID / Name | `artlux` / `ArtLux Interactive` |
| Auth | Bearer, and the key |

**It is lost when LlmOnLan starts again**, because LlmOnLan writes this list at each start. With an Open WebUI of your own it stays. If that runs in Docker, `127.0.0.1` is the container and not your PC: that does not work.

## 5b. What the chat of our app would like to hear

Seen on 2026-12-25 with the chat of ArtLux Interactive, which finds the servers by their own announcement. All of it works today without a change; each line would remove a guess.

| Now | Better | Why |
|---|---|---|
| Nothing says if a model sees pictures | Announce it for each model, such as `vision: true` | the app asks each model once, with a small test picture |
| Nothing says how many pictures fit in one question | Announce the limit | the app learns it from the error, after a refused question |
| Every model is called `assistant`; the real name stands in `underlying` | Keep `underlying` always filled in | the list of models shows it, and the app remembers by it who sees pictures |
| The number of places (48) is announced as not verified | Verify it | measured with 5 users only: no queue, 726 tokens a second together |
| Speech to text is switched off | The owner decides about 2027-01-01 | the microphone in the chat (C4) |

### Requests after the test with a real model on the farm (2026-12-27)

One approved machine, one question at a time, made-up projects only. Our chat built whole pieces through the MCP server. The results are in [mcp.md](mcp.md#8c-a-model-of-the-farm). **Nothing on the farm was changed**; these are wishes, the most useful first.

| Request | Why, as measured |
|---|---|
| **Keep the prompt cache on**, and keep one conversation on the same machine | One wish needs 6 to 45 questions, and each sends the whole conversation again: 50,000 to 1.8 million tokens in all. In the runs where we counted it, 69 to 97 % of them came from the cache |
| **Keep the room at 524,288 tokens**, and announce the real number | No conversation came to the end of it. A smaller room would cut the long ones |
| Keep `cached_tokens` in the answer (`usage.prompt_tokens_details`) | Without it nobody sees when the cache stops to work |
| **Tool calls that follow our schema** (guided or strict decoding), where the server can do it | The model invents fields (`input` on `setPuck`, `state` for `change`). Our server corrects many of them, and each other one costs a question |
| Take `seed` and `temperature` from a request, or announce the values in use | The same wish took 7 calls once and 30 another time. Without a seed nobody can repeat a run |
| Announce for each model whether it sees pictures | See the table above: the app still has to try |

## 6. What is proven, and what is not

**Proven**, with the client file of Open WebUI 0.14.3 (`utils/mcp/client.py`) and the Python package `mcp` 2.3.0, against our server without its window: connect, list, every tool, two chats at once, our server restarted between two calls, switched off and on, a wrong key and no key.

**Tried with one very small local model** (`gemma4:latest` in Ollama, 32,000 tokens): see [mcp.md](mcp.md#8b-a-small-local-model).

**Not proven**

- The changes of §2: nobody has made them.
- LlmOnLan and Open WebUI as whole programs with our app. Only the client file was used, so §4 and §5 were not walked through on a screen.
- Models of 12B to 26B, and more than one model of the farm: one was tried, through our chat and not through Open WebUI ([mcp.md](mcp.md#8c-a-model-of-the-farm)).
- Pictures: `try_code` gives one. If a chat shows it to the model depends on the model and on Open WebUI.
