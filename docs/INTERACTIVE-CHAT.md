# ArtLux Interactive: the chat

Say what you want in your own words. A model proposes it, you look at it, and you say yes or no. **Nothing changes in
your piece before you press Accept.**

## The first time

Press **Chat** in the bar at the top. The chat opens beside your piece and looks for a machine called **A6000 PRO** in
your network. If it is there, the chat connects by itself, and the top of the chat says *Connected to …*.

The app listens for these machines only while the chat is open. Windows may ask then if the app may use the network: say
yes for a private network. If the machine goes away, the chat says so, and connects again when it is back.

If there is no such machine, or you want another model, press **Change**:

| Who | What you need | What it costs |
| --- | --- | --- |
| **A machine in this network** | A farm of LlmOnLan. All that are found stand in the list: press **Use**. | Nothing |
| **A model on this PC** | A program such as Ollama that is running. **Look for it** finds it. | Nothing |
| **Claude** | The internet, and your own key from platform.claude.com. | A little for each message |
| **Another address** | Any program that speaks the chat API of OpenAI. Write its address, such as `127.0.0.1:4000`. | It depends |

Before the first word goes to a machine or a company, the app shows **What leaves this PC**. Read it, and press
**OK, begin**. You see it once for each of them. It comes again when a machine has another address or another name, or
when its password comes or goes: it may be another machine. Then it gets nothing of what you said before.

**Turn the chat off** is also under **Change**. Then the app listens to nothing, and connects to nobody, until you press
**Turn it on**.

## Ask for something

Write one wish, and press **Enter**. **Shift+Enter** makes a new line. Use your own language: it answers in the same one.

Good first wishes:

- *What does this piece do?*
- *Add a quiz at the end*
- *Call the title of the film "The sea at night"*
- *If nobody touches anything for one minute, go back to the start*

You can begin with an empty project. One wish at a time works best, but a large one is allowed too: it is built part by
part, and that can take some minutes. Say what a visitor sees or does. You do not need the names of the nodes.

**Stop** ends the answer at once.

## Yes, no, or try it

A proposal comes as a card with a few short lines.

| Button | What it does |
| --- | --- |
| **Try it** | Plays your piece with the change, only to look. Your piece and the room stay as they are. Press **Stop** to go back. |
| **Accept** | Puts the change into your piece. It is one step: **Ctrl+Z** takes it back. |
| **No** | Throws it away. |
| **Change it** | Write what should be other: *"larger"*, *"only on the wall"*. The new proposal takes the place of the old one. |

Before you see a proposal, the app has tried it: it plays a short visit, presses the buttons and looks at the screens. If
something does not work, or things lie on each other, the model hears it and must repair it. That is why a large wish
takes longer. **Details**, under an answer, shows the technical side. You never need it.

If the model stops before all is done, the card holds the part that works. Take it, and ask for the rest.

### Pucks

Say which puck, and what one can do there:

- *Put three buttons around the first puck: Sea, Forest, City*
- *Give the second puck a round slider for the light*
- *Make the buttons larger*
- *Let me change the light by turning the puck itself*

Each puck can have its own interface. The model hears the size of everything in millimetres, and if two things lie on each
other. *Larger* is one step of about a quarter: ask again for more. Look at it yourself too, on the page **Table**: put
the pucks down with **Puck 1** and **Puck 2**, press the buttons with the mouse, and turn a puck with the wheel.

### Which project plays when

If a show is open, you can also write a list: *"The sea in the morning from 10, the quiz from 14, closed on Mondays"*. The
card shows the days, line by line. A line with **Look** says what is special, or what of your wish is not in it. **Accept**
changes the list of the show, and **Undo** in the tab **Show** takes it back. It never starts or stops a show.

**New chat** begins again with nothing said, and a proposal that still waits goes away. Your piece stays as it is. The chat stays with your project until you close
the app. It is not saved.

## What it cannot do

- It cannot save, and it cannot open, change or delete your files.
- It cannot send anything to the lamps or the projectors, or press *Send to the room*.
- It cannot change where something is sent: an address, a port, a display.
- It cannot start, stop or darken a show. While a show plays, the chat is not on the screen.

A model makes mistakes. Read the lines of the card, and try it before you accept.

## Your key and your texts

- The key is sealed by the system of this PC. It is never in your project, and nobody can read it in the app again. If
  the system cannot seal it, the app forgets it when it ends. **Forget the key** removes it.
- What is sent: your words, and the texts, names and settings of the open piece. The files of your films and pictures, and
  your keys, are not sent. But the model may look at small pictures of your screens and your table, with the proposal in
  them, and what these show is sent: your films and photos can be seen in them. A live camera, an NDI or Spout picture, your desktop and other windows are never in
  them.
- A model in your network or on your PC gets the same, but it stays on your network.
- Anybody in a network can call a machine *A6000 PRO*. In a network you do not know, do not press **OK, begin**: turn the
  chat off, or choose the model yourself. A password goes only to the machine for which you wrote it.

## If it does not work

| What you see | What to do |
| --- | --- |
| **Looks for a machine in this network…** for a long time | Is LlmOnLan open on that machine, and is this PC on the same network? Or press **Change** and write the address under **Another address**. |
| **… is not there now** | Wait: the chat connects again by itself. Or press **Change** and take another model. |
| **… cannot be reached** | Start the program of the model, or connect to the network. |
| **… does not answer** | A model that has just started can need a minute. Try again. |
| **This address is on the internet** | Write it with `https://`. The app uses `http://` only inside your network. |
| **The key is wrong, or it is missing** | Click the name at the top of the chat, and write the key again. |
| **It cannot use tools** | This model can only talk. Choose another one. |
| **I have tried many things and stopped** | Say the wish in smaller steps. |
| **This chat has become too long** | Press **New chat**. |
| **It forgets what you said, or answers nonsense** | See the next part. |

### A model with Ollama

Ollama gives a model only a small memory at first, and cuts what is too long without a word. Then the model does not know
its tools any more. Set the context length to **32000** or more: in the settings of Ollama, or with
`OLLAMA_CONTEXT_LENGTH=32000` before you start it. This needs more memory on the graphics card.

Small models do simple changes. For larger ones, take a larger model.
