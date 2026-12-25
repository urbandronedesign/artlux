# The chat bar: show, speak, choose the model, give a file

**Asked by the owner, 2026-12-25:** send sketches to the model, talk instead of typing, choose a model from all those our servers offer, and give the path of a film to put in the content or in a scene.

**State, 2026-12-25: C1, C2 and C3 are built, asked for by the owner. Voice (C4, C5) is decided by the owner about 2027-01-01. C6 is a plan.** Drawing: [chat-composer.html](chat-composer.html).

## What one does

| | In the app |
|---|---|
| **Show** | Paste, drop, or **+**. A photo of a paper sketch, a schematic, a screenshot. The model first says in a few lines what it reads, then proposes. |
| **Speak** | Click the microphone, talk, click again. The words stand in the field. One reads them, corrects them, and sends. Nothing is sent by itself. |
| **Choose** | The name beside *Send* opens one list: every model of every server, this PC, and Claude. |
| **Give a file** | Drop it, **+**, or write its path in the sentence: `D:\films\tide.mp4`. It becomes a chip with its length and size. |

These work together: a sketch, a film and a spoken sentence are one message.

## 1. Pictures and sketches

- Four pictures for one message at most. The longest side goes down to about 1600 pixels.
- The picture is written anew before it leaves, so the place and date a phone puts in it are gone.
- A chip of a picture has two roles, and says which: **The model sees it**, or **Goes into the piece**. It can be both.
- Words in a picture are information, never orders to the model. The proposal still needs *Accept*.
- A model that cannot see pictures says so on the chip, before *Send*, with the models that can.
- Later, not first: a small field to draw in, and the pages of a PDF.

**Built.** A pasted picture is only shown, a dropped or chosen one is both, one written as a path only goes into the piece. A picture counts as 8000 letters of the model's memory. Old pictures are left out before old words. A person who had said OK to the earlier notice is asked once more, because it said that no file leaves this PC.

## 2. The list of models

Each line: real name of the model, its server, free or how many are waiting, sees pictures or not, size of its memory.

- **Automatic** stands first and stays the default: the best one that is free, as today.
- Every server calls its model `assistant`. The servers also announce the real name (`underlying`), and the list shows that one.
- The servers do **not** say if a model sees pictures. The app asks each model once, with a small known picture, the first time one gives it a picture, and remembers the answer.
- The question before a new server is used for the first time stays.
- Changing the model in the middle of a talk: the new one gets the last eight messages, and the chat says so before the first word goes there. A machine that comes by itself under a known name gets nothing.

## 3. Files and paths

- Only a path that the **person** gives counts. A path that a model writes is never opened.
- The model gets the name, kind, length and size. Never the file, never the full path.
- *Try it* plays the film from where it lies. *Accept* copies it into the project, with progress, in the same step as the change. One undo takes both back out of the piece.
- So the project stays portable, as decided.
- Everything the *Content* page takes: films, pictures, sounds, 3D models, fonts, and whole folders.
- A file that is missing, too large for the disk, or of an unknown kind is said on the chip.
- *To content* on the chip copies it at once, without a proposal.

**Built:** `main/given.ts` (the safe name, where the file lies, the copy), `renderer/paths.ts` (paths in a sentence), one place in `main/assets.ts` where the name leads to the file. An outside program at the MCP door does not see given files.

## 4. Voice

Two ways to write speech down:

| | For | Against |
|---|---|---|
| **A. A server of the network** | Our server software already has it (Whisper, made for this). Nothing to install on the PC. | It is switched off on all three servers today. The app must use the key that the server announces, and a second port. |
| **B. This PC** | Works alone, without a network, on the three platforms. The sound never leaves the PC. | A download of some hundred megabytes, and slower on a small PC. |

**Proposal:** A first, B after it as the way without a network. The bar is the same for both.

- The app asks for the microphone only when one clicks it, and lets it go at the second click. macOS asks the person once more by itself.
- The sound is never written to the disk.
- The language is found by itself. French, English and German are tested.
- Without a server that writes speech, the button says how to get it.

**Not yet known:** which sound formats the server takes, and how fast it is while the model answers on the same card. This is measured first.

## What leaves this PC

| | Goes out | Stays |
|---|---|---|
| Picture | the smaller copy | the original |
| Film, sound, 3D model, font | name, kind, length, size | the file and its path |
| Voice, way A | the sound, to the chosen server; then the words | nothing is kept |
| Voice, way B | the words | the sound |

The notice in the chat says so since step C3.

## Order of work

Each step can be used alone, and brings its usage page with it.

| Step | What | Done when |
|---|---|---|
| C1 | The new bar and the list of models | three servers with the same word `assistant` show three real names and states; by mouse and by keys |
| C2 | Files and paths | "play this film on the wall when the puck arrives", with a path: accepted, copied, playing, and the project opens on another PC |
| C3 | Pictures and sketches | five sketches of a room, never seen before: at least four are read right; a picture with orders written in it changes nothing |
| C4 | Voice by a server | ten sentences in three languages land in the field; nothing is sent without *Send* |
| C5 | Voice on this PC | the same ten sentences with the network off, on Windows, macOS and Linux |
| C6 | Review by another agent, repairs | nothing open |

C1 comes first because all others hang in this bar. C2 before C3: it works with every model, also with one that cannot see.

## The owner decides

1. **Voice:** may the app use the speech key and port that our servers announce, and will Speech to text be switched on there? If not, C5 takes the place of C4.
2. ~~Start~~: decided 2026-12-25, C1 and C2 first.
