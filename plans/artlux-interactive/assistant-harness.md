# The assistant's harness: one assistant, any model, few steps

> **2026-12-31:** weak spots found by probes, and six steps against them: [assistant-hardening.md](assistant-hardening.md). It takes up parts of H0, H2, H3, H5 and H6 that need no farm.
>
> **Status:** 2026-12-29, **a plan.** Built of it: the search in French and the app's own words in the chat in French (§7b), and the three faults of the farm test (H5). Nothing else. No question is open (§13). Decided the same day: **Qwen 4 is our base local model, the harness must also carry weaker models, and there is no Gemma**, neither in use nor in the tests.
> **Asked for by the owner:** *as we are building a harness around our assistant, start a plan to make it super efficient and agnostic to all the different LLMs we will use. It is a very important feature.*
> Part of [ArtLux Interactive](../artlux-interactive.md). Beside it: [mcp.md](mcp.md) (the tools, and what was measured), [llmonlan.md](llmonlan.md) (the farm), [chat-composer.md](chat-composer.md) (the chat bar).
> Signs: **[measured]** in our own recorded runs · **[code]** read in our code · **[web]** read at the source that day · **[computed]** from the other numbers · **[guess]** to be measured.

## 1. In short

**The harness** is everything around the model: what we tell it, the tools it gets, what the app does for it, how its work is checked, what it remembers, and when it stops. The model is an engine that somebody else makes. The harness is ours.

| The owner's words | What it means here | How we know that we have it |
|---|---|---|
| **agnostic** | The same assistant works with Qwen 4 on our own machines (the base), Claude, a much weaker model on a laptop, and one that does not exist yet | a new model comes in by a **test and a small data file**, without a line of code |
| **super efficient** | Fewer questions, less text in each, less waiting, more pieces right the first time, also when a whole class asks at once | the numbers of §9, on the same wishes, for each model |

**Who uses it** (owner, 2026-12-29): students, **who may write in French**, and who show **drawings and pictures**: a sketch of the scene, reference pictures for things to be made in Blender, a schema of the logic, a drawing of a puck. All of that is part of the harness, not an extra (§7b, §7c).

Five decisions carry the plan:

1. **Measure first.** One command gives one table for any model. Today the app does not even count its tokens.
2. **A profile for each model, found by a short test.** The loop never asks for a name. It asks: can it call two tools at once? Does it see? How long is its memory, really?
3. **Less, not more.** Half of what we send each time is our own fixed text. Most of the questions exist because the model makes one small call at a time.
4. **Weaker models are part of the design, not an afterthought.** They get a *simpler* harness, not a bigger one, for extra machinery helps strong models and hurts weak ones (§3). Each step is tested on the base **and** on a weaker model.
5. **The app does what a program can do.** Search, wiring, repair, trying out, beginning and end: each step taken from the model is right every time, with every model.

## 2. Where the effort goes today

254 recorded wishes with the farm's model (a Qwen of 35 B when we last looked, 25 December), 26 to 27 December, all versions of our code together **[measured]**. So this shows where the effort goes, and is **not** the score of today's version.

| For one wish | Middle | One in ten is above |
|---|---|---|
| questions to the model | 22 | 53 |
| time | 64 s, of these 21 s are our own tools | 159 s |
| tokens sent | 0.59 million | 2.4 million |
| of these from the server's memory (cache) | 89 % | 96 % |
| tokens sent with each question | 25,000 | 48,000 |
| **calls in one answer** | **1.07**, though we ask for up to 8 | 1.22 |

38 of the 254 did not end by themselves: 20 of them ran out of steps.

| What we found | Number | What follows |
|---|---|---|
| **Our fixed text is long** | 43,000 letters, 10,500 to 12,000 tokens, with every question: 35,400 for the tools and 7,600 for the instructions | nearly half of a middle question. *see* and *simulate* each carry the same long description of a visit; the show's schedule (5,200) comes along even when nobody speaks of a show |
| **It fits in no small model as delivered** | [Ollama gives 4,000 tokens](https://docs.ollama.com/context-length) on a card with less than 24 GB **[web]** | the beginning is lost and the model does not know its tools. Our page says so; **the app does not** **[code]** |
| **One call at a time** | 1.07 | **not the switch**: Qwen 4 on the farm makes two calls at once without `parallel_tool_calls`, and just as many with it (§3b). So it is our text and our tools that lead to single steps. On a server with [llama.cpp](https://github.com/ggml-org/llama.cpp/tree/master/tools/server) the switch still counts **[web]** |
| **Searching** | *find*: 4 calls for a wish, 42 % of all letters that our tools answer | better first answers, and several searches in one call |
| **Refused edits** | 325 of 1,224 (27 %) over all versions; the newest one is far better, about 3 refusals of any kind for a wish | the two largest reasons: the piece broke when it was tried, and code was sent with the wrong tool |
| **Two kinds of model only** | `openai` or `claude`, asked for in 5 places of the loop and the connection; limits, effort and texts are the same for all | §5 |
| **We throw the thoughts of the model away** | the connection only counts them **[code]**. Qwen 4 keeps earlier thoughts by default ([its page](https://huggingface.co/Qwen/Qwen4-35B-A3B)) **[web]** | the farm takes them back, in the field `reasoning_content` (§3b). If the pieces get better by it is still to be shown, with whole wishes |
| **Quality hardly moved** | good pieces 1 → 3 of 18 in the last blind judging ([mcp.md](mcp.md), 8c) | saving alone does not make better pieces. §6 and §7 |

What is good and stays: the model only proposes; each proposal is tried before anybody sees it; the app plays the visit itself; the short form of edits; repairs of small mistakes; the first text never changes within a chat, so the server's memory works; keys never leave the main process.

## 3. What others know, end of 2026

| Source | What it shows | What we take |
|---|---|---|
| [The Harness Effect](https://arxiv.org/abs/2607.06906), July 2026: 6 models, 22 tasks, only the harness changed | cost −41 %, tokens −38 %, time −44 %. **Every model got cheaper; only strong ones got better.** Qwen 3.6, of the family that our farm runs, got slightly worse (−0.03), above all where the harness asked most of it. Handing work to helper models: 0.85 with strong ones, 0.42 to 0.45 with small ones | decision 4. No helpers for small models. Their rule: *the loop never branches on a model name* |
| [Deep Agents 0.6](https://www.langchain.com/blog/deep-agents-0-6) | a named, versioned profile for each model (text, tools, steps between). In their own tests +10 and +20 on one benchmark, by the harness alone | the profile (§5) |
| [Conversion](https://conversion.ai/blog/model-agnostic-harness/) | one neutral conversation for all; the thoughts of a model go back only to the one that had them. No numbers | the neutral conversation (§5) |
| [Advice on tuning by model](https://agentpatterns.ai/patterns/agent-design/per-model-harness-tuning/) | without a test set, it is only changing words; profiles grow old with each new model | few fields, each with its measurement and a date |
| [Calling tools by code](https://arxiv.org/abs/2608.06370), 14 models | as good or better than single calls in 11 of 14, and steadier in long chats | a trial (H7), not a decision |
| [The Complexity Trap](https://arxiv.org/abs/2508.21433) | leaving out old tool answers halves the cost, and is as good as a summary written by a model | we do that, late; do it earlier and in large steps |
| [vLLM](https://docs.vllm.ai/en/latest/features/tool_calling/) | a server can force calls to follow the form (`strict`), "not a high-quality one" | use it where it is there. It repairs the form, not the sense |
| [Chance in tests of agents](https://arxiv.org/abs/2602.07150), 60,000 runs | one run differs from the next by 2 to 6 points | several runs for each wish, and no joy over small gains |

These are reports of their makers or papers of others about office work and programming, not about ours. They give the order in which to try things, not the result.

### Three levels of model

| | Which | What it must do |
|---|---|---|
| **Base** | **Qwen 4**, today *Qwen4-35B-A3B*: open (Apache 2.0), sees pictures, up to a million tokens, only 3 of its 35 billion parts work at a time, so it is quick **[web]** | whole experiences. The defaults of the harness are made for it |
| **Weaker** | in the tests *Mistral 5 Nano* (§3c); in use also what runs on an ordinary laptop, with 8,000 to 32,000 tokens | change a piece, and build one from recipes, **surely**. And say honestly what is too much for it |
| **Stronger** | Claude, and what comes | the same, with fewer steps. The harness must not hold it back |

### 3b. The short test, tried by hand on the farm's Qwen 4

2026-12-29, *Qwen4-35B-A3B* on a server of the farm, 18 small made-up questions, 7 seconds in all **[measured]**. One or two tries for each: it shows what the server **can** do, not how good the answers are.

| Asked | Answer | For the harness |
|---|---|---|
| effort *off, none, low, medium, high* | all taken. It thinks by default; with *off* not at all | the maker's form [refuses `medium`](https://huggingface.co/froggeric/Qwen-Fixed-Chat-Templates) **[web]**, this server does not. So the word belongs into the profile of model *and server* |
| another effort, same beginning | with *off* and *low* the server's memory was lost (0 instead of 10,496 tokens) | effort is chosen at the start of a chat and stays |
| its thoughts given back | `reasoning_content`: taken, 60 tokens more. `reasoning`: ignored without a word | the name of the field is one more fact for the test |
| two things to ask | two calls at once, with and without the switch | no work for us |
| strict form | taken. If it is also enforced was not tried | H5 |
| our own text and tools | 10,497 tokens; 480 ms to the first word when new, 35 to 49 ms when known (all but 1 to 4 tokens from memory) | our long text costs hardly any time here. It costs much with a weaker model on a laptop |
| length of the memory | the farm says 524,288 tokens for each place, 48 places | not proved |

So on this server a shorter text saves **room and attention**, not time. Time is saved by fewer questions and quicker tools of our own.

What stays from the maker's page: Qwen 4 names other values for chance when it thinks (temperature 1.0) and when it does not (0.7); we send none and take what the server has. vLLM and SGLang have a reader of calls of their own for it (`qwen4`), and it runs in llama.cpp too ([Hugging Face](https://github.com/huggingface/blog/blob/main/qwen4.md)) **[web]**.

### 3c. The same test with a weaker model

2026-12-29, *Mistral 5 Nano preview* on another machine of the farm, one place, the same 18 questions, 68 seconds **[measured]**. Again one or two tries for each.

| | Qwen 4 | Mistral 5 Nano | For the harness |
|---|---|---|---|
| time for the 18 questions | 7 s | 68 s | with this one, every question saved is seconds saved |
| our text and tools, first word: new / known | 0.5 s / 0.04 s | 3.8 s / 0.1 s | the same beginning for all chats counts here |
| thinking *off* | off | **thinks all the same**, and nothing says so | the test must look at what comes, not at the status |
| several calls, two small tools | 2 | 2 | it can |
| several calls, **our** tools | 2, 2, 1, 2 | **1, 1, 1, 1** | it can, and our long text keeps it from it. A first sign for the short edition (H4) |
| letters it thinks after a tool's answer: thoughts left out / given back | 50 and 120 / **0** | 785 and 403 / **201** | both think less when they get their thoughts back. Two tries: a sign, no proof |

*(Of the two numbers for "left out", the second is the try with the wrong field name, which both servers ignore.)*

## 4. The rules

1. **No name of a model in the loop.** Only the profile and the connection know who is there.
2. **The app decides facts, the model decides meaning.** What can be computed is never asked.
3. **The beginning of a chat never changes; everything new comes at the end.** The server's memory lives on that, and Claude demands it.
4. **Each guard has a reason with a number.** If a model no longer needs it, it costs that model steps: it goes, for that model.
5. **A change stays only if the test says so**, on Qwen 4 and on a weaker model. It must not be paid for by the weaker one. Otherwise it is taken back, and the number is written down.
6. **The tools are for every assistant.** What is better in the tools also helps those that come through MCP. Only the loop is ours alone.
7. **The person sees one assistant.** No settings of temperature or effort in the chat; at most one line that says what this model cannot do.

## 5. How it is built

```mermaid
flowchart LR
  P[The person] --> L
  subgraph H[The harness]
    L[Loop<br/>steps, stops, checks] --> C[Conversation<br/>neutral, only grows]
    L --> T[Tools<br/>same for all, long or short form]
    L --> R[The profile<br/>what this model can do]
    C --> A[Connection<br/>one for each kind of API]
    R --> A
    L --> M[Counter<br/>questions, tokens, time]
  end
  A --> F[The farm]
  A --> K[Claude]
  A --> O[A model on this PC]
  A --> N[The next one]
  T --> E[The piece<br/>try, repair, rehearse, propose]
```

### The profile

A small record for each model *on a server*: the same model on another server is another case. Three sources, the later one wins: what the server says of itself, what our **short test** found, and a line of our own with its reason.

| Field | Where it comes from | What it changes |
|---|---|---|
| `room`: real length of the memory | the farm says it, Ollama too, else the test | how much is sent, when old answers go, "this memory is too short" **before** the first message |
| `calls`: one, or several at once | the test | the switch on the server, and the sentence that asks for several |
| `strict`: calls follow the form | the test | strict form of the tools |
| `sees`: pictures, and how many | the server, else our picture with three stripes (there today) | pictures, or their numbers in words |
| `cache`: does its memory work | the count of the second question | when old answers are left out |
| `effort`: how much it may think, and in whose words | the server; the value by our measurement | low for a small change, more for a new piece, only between chats |
| `thoughts`: do they go back to it | the test | with Qwen 4 and Claude yes, else no |
| `way`: *led* or *free* | by the score of the test set (§6) | how much freedom it gets |
| `budget`: steps, time, letters | measured for this model: what nine of ten good runs needed, and a half more | the limits, now the same for all |
| `extra`: at most a few sentences | a fault that was seen, with its date | the end of the instructions |

**The short test.** Six questions with made-up content, once for each model and server, after the person has chosen it: one call; one deep call; two calls at once; a picture; a word at the start of a text as long as our own (is it still known at the end? then nothing was cut off in silence); the same beginning twice (does the memory work?). The result is kept on the PC, and thrown away when the server names another model behind the same name. For Claude the record comes with the app: a test costs money and the facts are published.

### The connection

One small file for each kind of API, all with the same four things in and out: words, calls, pictures, and why it ended. Two are there (the chat API of OpenAI, the Messages API of Claude); they are taken apart into *how it is written* and *what this server can do*. A third one, for the Responses API, only when a server needs it. **No library for this:** both together are under 300 lines, and a library in between hides what we must see, such as the server's memory and the reason of an end **[guess]**.

What a model has thought goes back only to that same model, unchanged, if it wants it. When the person changes the model in the middle, the new one gets the wish, the piece as it is, and what is still open: a clean start, not the notes of somebody else.

### What the model is told

| Layer | What | Size today → goal |
|---|---|---|
| 1. The core, the same for all | who you are, proposing, language, when to stop | 7,600 → 4,000 letters |
| 2. The tools | *look, find, edit, write_code, see, simulate, check*; the description of a visit once and not twice; code and show in a short form whose details come with the first use | 35,400 → 16,000 letters |
| 3. For this model | only `extra` | 0 to 500 letters |
| **For a weaker model** | a **short edition** of 1 and 2: five tools (*look, find, build, change, see*), made from the same source, so that nothing is written twice | under 8,000 letters, about 2,300 tokens |
| 4. When it is needed | recipes, rules for code, schedules: by *find* | as today |

The list of tools stays the same within a chat, or the server's memory is lost. So a rare tool is short, and explains itself when it is called.

### What it remembers

- **The piece is the memory.** After the old answers are gone, one `look` tells more than a summary could. So no model writes summaries.
- Old answers of tools are left out **in large steps** (such as from 60 % of the room down to 30 %), for each step costs the server's memory once. Never for Claude, which refuses a changed history: there its own way of clearing is used, if a test shows that we need it at all with a million tokens.
- What the person said is never left out while there is another way.

### When something fails

| What | The harness |
|---|---|
| server busy, or no answer | waits and tries again, with a growing pause; says so |
| answer broken off | throws it away: half a call never runs (as today) |
| the same call with the same answer, three times | stops, says what stands (as today) |
| call written as words | says it once (as today); for a model that always does it: "this model cannot use tools", found by the short test and **before** the first wish |
| the model cannot do the wish | keeps what is good and says what is missing. **It never goes to another model by itself**, above all not to one that costs money or lies outside the house |

## 6. Two ways to work, not one for each model

| | **Led** (weaker models) | **Free** (Qwen 4 and stronger) |
|---|---|---|
| Who plans | the app: it takes the wish, searches by itself, and shows the five best recipes and nodes | the model |
| What the model does | chooses, gives values and words, answers small closed questions | builds with all the tools, own code too |
| Calls | one, flat and short, strict if it can be | several at once; perhaps by code (H7) |
| When it goes wrong twice | the app offers three pieces that are ready, with pictures; the person clicks one | it says what is missing |
| Memory | each step starts fresh: the wish, the piece in short, this one question. So 8,000 tokens are enough | the whole chat |
| Repairs | the app does all it can; else one fault at a time, with the edit that repairs it | all faults at once |
| Fits for | "make the evening start later", a piece from recipes | a whole experience |

The first step of both is new and costs no question: **the app searches with the words of the wish before the model is asked**, and puts the piece in short and the best finds behind the wish. Today the first answers are used for just that. If the finds are bad, it only costs text: that is measured (H3).

**Example, led.** *"A lake with fish, puck 1 changes the depth."* The app searches, and asks the model: *which of these five fits?* → *water with a shoal*. The app puts it in. *Which of its values does the puck move?* → *depth*. The app wires it, tries it, and plays a visit. *Write one line for the visitor.* → done. Three small questions, and each could be answered by a small model.

- **It is the same tools and the same checks** underneath, so there is one harness and not two. Only who decides the order is different.
- **The base profits too:** what *led* does without a question (search first, wire, try) also happens in *free*.
- *Led* is a **guess** until H4 has shown it. If it does not beat *free* on a weaker model, we look for another way for them: that they work is a requirement, how is not.
- **A model moves up by its score, not by its size.** A small one that does well in the test works free.

## 7. Better pieces, not only cheaper ones

Saving makes room; it does not make beauty. What the blind judges saw ([mcp.md](mcp.md), 8c) says where to go:

1. **Better starting points.** Where a recipe fits, pieces were good. So the pieces that a model wrote again and again as its own code (stage, windmill, harbour, cave, orchestra) become recipes and nodes, a few with each step.
2. **Looking at the picture with a question.** Not "check your work" but three questions made from the wish: *Is there a mill? Does it stand on the hill? Can one read the text?* Each answer is yes, no, or cannot see. For a model without eyes, the app's numbers.
3. **One thing is asked, when it decides the piece.** Only at the start, only for a large wish, with a proposal already chosen: "I take one person at a time. Two together?" The work goes on meanwhile.

## 7b. In French as well as in English

**Before** **[measured]**: the assistant answers in the language of the person, and the words for visitors are in it too. But our **search knew English only**. Of 16 French words, *find* had nothing for 9 (*eau, montagne, neige, grotte, bouton, lumière, minuteur…*), something wrong for 6 (*mer* gives a node for lists, *récif de corail* gives *Decompose*), and one useful answer. A strong model translates first. A weaker one, or the app that searches by itself (§6), would fail.

**The search is built** (2026-12-29, `packages/ix-contracts/src/french.ts`): all nodes are found by a French word, and an answer begins with *Read in English as "…"*, so that the model learns our words. **The app's own words in the chat** are built too (`src/interactive/preload/chat-says.ts`): the language is that of the last message that is long enough to tell. Still in English: the dialogs before the first message, and the reasons that come from taking a file and from the desk.

| What | How |
|---|---|
| **Search** | One list, English search word → French words, in the search that the node browser and the assistant share. What is asked in French is read as its English words, and then the search goes on as before. So whatever carries the English word is found, a new node too. Accents, plural, forms of a verb and small typing mistakes do not matter. A check fails when a node cannot be reached by any French word. Another language is another list |
| **English stays English** | a search in English comes out as it went in: checked over every search word of the library. A word alone that is in both languages, such as *port* or *rotation*, is read as French. A typing mistake is only guessed at when something else is French, or the word is long, or *house* would become *houle*. Names of nodes and what stands in quotes are not touched |
| **Words of both languages** | *coin*, *main*, *or*: the French meaning only when something else in the search is French (an accent, *le*, *des*, *qui*…). A word alone that the library knows stays English |
| **A wrong answer is worse than none** | a word that only stands *inside* another one no longer counts |
| **The wish stays as it was written** | it is never translated and passed on: names in quotes, texts for visitors and the tone would be lost |
| **Two languages, kept apart** | names of nodes, tools and our instructions stay English, as on the canvas. What the student and the visitor read is in the language of the student. *"l'écran Mur"* is a name, not a thing to translate |
| **Mixed is normal** | *"mets un blur sur la vidéo"*, SMS spelling, no accents |
| **The app's own words in the chat** | warnings, "nobody has tried it yet" and the lines beside a proposal come from the app in English today: they follow the language of the student |
| **The test** | each task of the short set also in French, written the way students write. **Gate: French is as good as English**, on both models |

## 7c. Drawings and pictures

**Today** **[code]**: up to four pictures with a message, made smaller, without place and date; the model says what it reads and builds; *trace* takes shapes out of a drawing, *see* puts the result beside it. All pictures are treated alike. Missing: a schema of logic, a drawing of a puck, and making a 3D thing after a picture.

**One way for all four: read, show, build, compare.**

1. **Read.** The model fills in a small form that fits the kind of picture. It does not build yet.
2. **Show.** The app draws what was understood as a small card: *"I read 4 states and 5 arrows. This word I cannot read."* The student corrects it by a click or a sentence. A wrong reading costs seconds here and minutes later.
3. **Build** from the form, not from the picture. From here on also a model without eyes, or a weak one, can go on.
4. **Compare.** The result beside the drawing, with the three questions of §7.

| The student shows | The form | What the app makes of it |
|---|---|---|
| **A sketch of the scene** | things, places, sizes, labels, which screen | the scene, as today |
| **A schema of the logic** | states, arrows, what each arrow waits for, times, which puck | a machine of states, wired. The app checks it before the student sees it: a state that nobody reaches, one without a way out, an arrow without a reason |
| **A drawing of a puck** | ring, buttons and dials with angle, size, colour, icon and word | the interface of the puck, in the designer, where it is changed by hand |
| **Reference pictures of a thing** | what it is, its parts and how they are joined, real size, colours, what is seen from which side | a 3D model by Blender (below) |

The app guesses the kind, and the chip of the picture says it, so that a wrong guess is one click. Several pictures in one message may be of several kinds. A large schema is also cut into parts, for small writing is lost when the picture is made smaller.

### Things made with Blender

```mermaid
flowchart LR
  A[Reference pictures] --> B[List of parts<br/>shown to the student]
  B --> C[The student's open Blender<br/>builds it]
  C --> D[Pictures from the<br/>same sides]
  D --> E{Like the reference?}
  E -- no, 3 times at most --> B
  E -- yes --> F[GLB into Content<br/>size, named parts, light version]
```

- **We use what the farm's program has already** (owner, 2026-12-29). LlmOnLan brings the MCP server of **Blender Lab**, the official one, and it talks to the *MCP* extension in the Blender that the student has open (5.1 or later, installed from *Get Extensions*, with *Allow Online Access* on) **[read in LlmOnLan, commit ca60394]**. So the model is on the farm, and **Blender runs on the PC of the student**.
- **Same extension, no second program between.** The extension takes one kind of message on a port of this PC: a piece of code, and gives back the result. Our app can send that itself, and works for a student who has no LlmOnLan client. If the port answers, the chat may offer things made with Blender; if not, it says in two sentences how to switch it on.
- **The student sees it grow** in their own Blender, can change it by hand, and says *bring it in*. That is also the better lesson.
- **The model describes, our script builds.** It writes a list of parts (body, mast, wheel; turned, pulled out, mirrored, rounded, repeated; colours and materials). A script of our own makes that in Blender. So no code of a model has to run on the PC of a student, weaker models can do it, and what comes out is clean: named parts, real size, right axis, few triangles, a light version for far away.
- **Free Blender code is the second way,** as in the chat of LlmOnLan today. It can do more, and it can also read and delete files. So only for a strong model, after a yes of the student for that chat, and with a copy of the open Blender file kept before.
- **It must not touch other work.** All goes into a collection of its own in the open file; nothing else is changed or saved.
- **Good for** things with clear forms: boats, buildings, machines, furniture, simple plants. **Not for** faces, people and animals: there we use what is in the library, or a model from elsewhere.
- **A picture turned into 3D by an AI** ([TRELLIS.2](https://trellis2.app/blog/best-image-to-3d-models-huggingface), said to be MIT, needs a card with 24 GB) could run on the farm one day. Hunyuan3D is said to exclude the European Union in its licence. Both only read second-hand, to be checked at the source **[web]**. Not in this plan.
- **Without Blender on the PC** the chat says so, and offers what the library has or shapes that melt ([sdf.md](sdf.md)), which need no Blender.

**Pictures and people.** A reference picture is only to look at: it does not go into the piece unless the student says so, and the model says once that pictures from the web belong to somebody. Pictures go to the farm of the school and nowhere else without a yes. Words in a picture stay data, never orders.

**The test:** 24 drawings that we make ourselves, on paper and on a screen, tidy and untidy, half of them with French words: 6 scenes, 6 schemas, 6 pucks, 6 things. Counted: what was read rightly, before and after one correction. A schema is judged by a program: are the states and arrows those of the drawing?

## 8. A class of twenty

- **One line of waiting for each server, in the app:** a person's first question goes before the twentieth step of a neighbour, if the server lets us say so; else the app at least shows how many wait. The farm already says how many places are taken.
- **The same beginning for all.** The core and the tools are the same bytes in every chat of a class, so the server keeps them once. That is one more reason for nothing personal in layers 1 and 2.
- **A chat goes back to the same place** on the farm, or its memory is of no use: written down for the farm in [llmonlan.md](llmonlan.md).
- Measured before, with short questions only: 5, 10 and 20 users. Not measured: twenty that *build* at once. That is H8.

## 9. The test that decides

**One command, any model, one table.** Most of it is there: 20 open tasks and 20 held back, with judges in code that play the finished piece (`tests/interactive/chat-goal`), and the nine wishes for several people with blind judges.

| Set | What | When |
|---|---|---|
| **Short** | 8 open tasks, 3 times | after each change |
| **Whole** | 20 open tasks, 3 times | at the end of each step H, on Qwen 4 and on a weaker model |
| **Held back** | the other 20, once | before a release only; never read while building |
| **Eyes** | 9 wishes, 3 judges who do not know which is which | after H4 and H6 |
| **False models** | made-up servers: one that cuts in silence, one that writes calls as words, one that never stops, one that calls eight at once | always, in `npm run ix`, no network |

**What is counted:** points reached; pieces that can be used; the same wish right all three times; questions; refused calls; tokens new and from memory; seconds of the model and of our tools; money for one *usable* piece. Kept on this PC, without texts and without addresses.

**How much chance is in it.** 20 tasks three times are 60 runs. That shows a large step, such as 20 % to 45 % good pieces, and not a small one **[computed]**. For cost and questions, which differ less within the same wish, it is enough. So quality needs a large step or more runs before we call it better.

**Goals, not promises** (Qwen 4, middle of the whole set; H1 measures the true starting numbers):

| | Recorded, all versions | Goal |
|---|---|---|
| questions for a wish | 22 | 12 |
| fixed text with each question | 12,000 tokens | 6,000 |
| tokens sent for a wish | 0.59 million | 0.25 million |
| seconds | 64 | 40 |
| refused edits | 27 % | under 10 % |
| ended by a limit or a fault | 15 % | under 5 % |
| usable pieces | harder set: 22 of 32 (§9b) | clearly more, and never fewer |
| a weaker model: small changes and pieces from recipes done right | not known | 8 of 10 |
| a new model | code in several places | no code, one evening of tests |

### 9b. The starting numbers (H1, 2026-12-29)

Asked on the farm, one question at a time, the person never complains. The command and how to read its table: `tests/interactive/chat-goal/README.md`. The range in brackets is what chance allows (95 %).

| | Qwen 4, easy | Mistral 5 Nano, easy | Qwen 4, harder |
|---|---|---|---|
| what | 8 wishes, 3 times | 8 wishes, 3 times | 8 talks of several messages, 2 times |
| all right, English | 24 of 24 | 24 of 24 | 11 of 16 |
| all right, French | 24 of 24 | 24 of 24 | 11 of 16 |
| **all right, together** | **48 of 48** (93 to 100 %) | **48 of 48** (93 to 100 %) | **22 of 32** (51 to 82 %) |
| points | 100 % | 100 % | 94 % |
| questions | 7 | 8 | 28 |
| refused calls | 18 % | 8 % | 14 % |
| tokens read, and how many of them from memory | 90,000, 95 % | 113,000, 94 % | 606,000, 91 % |
| seconds, about | 21 | 157 | 106 |

- **The easy set only shows speed** between these two models: both are perfect. It is there for models that are weaker still.
- The harder set had two rounds and not three, and was not given to Mistral. The first Qwen 4 run was scored again after some judges had become stricter: the same result.
- **What was missing in the ten talks that were not fully right:**
  - *an own node used twice* (3 times): the model looked for a way to use its node of code a second time, was refused, and made a copy. **Our tools lacked a clear way.** Repaired: `"use": "root/<id>"` is the same node once more, and a change of its code reaches all of them.
  - *the ring is too small in the 3D scene* (3 times): the judge asks for a share of the picture that the wish never names. **The judge.** It now measures how long the ring looks, not how much it fills. The table above still has the old judge.
  - *a lock, in French* (once): "both are the page of puck 1" was refused nine times without a word on how to repair it. **Our refusal was bad.** Repaired: a page put down twice becomes one, and the refusal names both nodes and the edit that helps.
  - *a bar, in French* (once): half full with no puck there, and the model said that it had tried it. **The model.**
  - *snow in French, the lock in English* (once each): cause not found yet.
- The three repairs have not been asked on the farm yet, so no new numbers.

## 10. The steps

Each one can be used by itself, and has a gate. No step begins before the one before has its numbers, except H0.

| | What | Gate | Needs |
|---|---|---|---|
| **H0. Five small things** | say it before the first message when the memory is too short (Ollama tells its length); count tokens in the app; give Qwen 4 its thoughts back; compare the efforts *low* and *high* on whole wishes; **French words in the search** (§7b, built) | each one is tried alone; what brings nothing goes again | nothing; 1 short set on the farm |
| **H1. The test** (built 2026-12-29; not yet done: the same version twice on the harder set, and the harder set on Mistral) | one command for any model; the short set in **French** too; false models; easy tasks for weaker models (there are none yet); the starting table for Qwen 4 and a weaker model | the same version twice gives the same table, within the chance that we state | farm, weaker model |
| **H2. Profile and connections** | profile, short test, connections taken apart, no name in the loop | the numbers of H1 **do not move**: this step only tidies. A model that nobody here has used works without code | farm, one other model that is not Gemma |
| **H3. Less text** | core and tools shortened, visit described once, several searches in one *find*, the app searches first | half the fixed text, fewer questions, and not fewer points on Qwen 4 and on the weaker model | farm, weaker model |
| **H4. Led** | the way for weaker models, with the short edition of the tools | 8 of 10 easy wishes right, on *Mistral 5 Nano* | weaker model |
| **H5. Fewer wrong steps** | the three faults of the farm test of 2026-12-29 are repaired ([mcp.md §14](mcp.md)). Still to do: the most frequent refusals become repairs; code with the wrong tool goes the right way by itself; strict form where possible; budgets by profile | refused edits under 10 % | farm, weaker model |
| **H6. Better pieces** | §7: recipes from what was written again and again, the three questions at the picture | the blind judges, not we | farm, eyes |
| **H7. Trial: building by code** | the model writes one short program that adds nodes and wires; it runs in the closed page that is there, and becomes one ordinary proposal | fewer questions *and* not fewer points; else dropped | farm |
| **H8. A class** | the line of waiting, twenty that build at once | nobody waits more than twice as long as alone, up to the number of people that we then write down | farm, an hour alone |
| **H9. Drawings** | §7c: the kinds, the forms, the card *what I have read*; first the schema of the logic, then the puck | 5 of 6 schemas and 5 of 6 pucks right after at most one correction, on Qwen 4 | farm; drawings made by us |
| **H10. Things with Blender** | §7c: list of parts, our script, the comparison, the way into Content; through the extension of Blender Lab | 4 of 6 things that somebody who does not know the reference names rightly, each under 3 minutes | farm, Blender on the PC |

**First H0 to H3.** They bring most of the saving, and H1 is what makes all later talk of "better" true. H4 follows at once, for weaker models are a requirement, then H9 and H10, for students work with drawings. Then the numbers decide the order of the rest.

**Where it goes:** `packages/ix-chat` (`profile.ts`, `probe.ts`, one file for each connection), the tools in `packages/ix-mcp`, the command in `tests/interactive/chat-goal`. With each step its page: [INTERACTIVE-CHAT](../../docs/INTERACTIVE-CHAT.md) gets a table *which model for what*, made by the test and not by hand.

## 11. What the tests cost

| Where | A middle wish | The whole set, 60 wishes |
|---|---|---|
| The farm | about a minute | a good hour, one after the other |
| A small model on a PC | not known | the card is busy meanwhile |

No paid tests with Claude for now (owner, 2026-12-29). The connection to Claude stays as it is and keeps its own tests with a false server; so for Claude *agnostic* is built, and not measured.

## 12. Risks, and what we do not do

| Risk | Answer |
|---|---|
| We polish for our own test | the held-back tasks, and judges who do not know |
| Shorter text, worse pieces | the gate of H3 is on two models; each cut can be taken back alone |
| The profile becomes a collection of tricks | nine fields; `extra` has a date and a reason, and is tried without at each new version |
| A server says something of itself that is not true | the short test wins over what is said |
| Texts in a piece or a picture give orders to the model | as today: they are data; it can only propose; nothing is saved, sent to the room or started by it |
| Words of a class go to a company | the farm stays the first choice; another place is always a choice of the person, with its name in the chat bar |

**Not in this plan:** training a model of our own; several assistants that talk to each other (small models fail at that, §3, and strong ones do not need it for a piece of this size); a cheaper model that takes over in the middle of a chat (the memory of the server is lost); our own search on the internet; 3D made from a picture by an AI; the menus of the app in French; changes in the farm's program, which stay wishes in [llmonlan.md](llmonlan.md).

## 13. For the owner to decide

Decided on 2026-12-29:

- Qwen 4 is the base local model; weaker models count too; no Gemma.
- **No download of models, and no paid tests.** The tests run on the school's farm, which has Qwen 4 already.
- Students may write in **French**, and show sketches, schemas of the logic, drawings of pucks, and reference pictures for things made in **Blender**.
- **The weaker model of the tests is *Mistral 5 Nano* on the farm's second machine**, only when it is free, for it has one place. Models still smaller, on a laptop, stay untested.
- For Blender: the MCP that LlmOnLan already has (Blender Lab's), so no new server of ours. It needs Blender 5.1 or later on the PC of the student, with the extension on.
