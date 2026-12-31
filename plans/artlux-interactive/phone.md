# Phone: visitors take part with their own phone

> **Status:** plan of 2026-12-31. From [node-libraries.md](node-libraries.md), wave 2, row 2.4. The owner has answered (section 6). The page of P0 is made and waits for real phones; nothing else is built.
> **First to prove:** an iPhone and an Android phone on a Wi-Fi without internet. This comes before the rest is built.

## In short

A visitor scans a code on the wall. A page opens in the browser of the phone: no app, no account, no internet. What they press goes to one node,
*Phone* (`artlux/phone@1`), in **Input > Devices**. As with [KeyIn](key-in.md) the node gets facts and never touches the network, so a visit can be
played again, and the assistant can try a piece with made-up phones. No new dependency: `ws` and the node *QRCode* are there.

**It is not the page of the operator** ([show-control.md](show-control.md), section 9). That one steers the show and lets in a few people by PIN.
This one is for strangers. It gets its own server and its own port, and knows nothing of the show. Only the small helpers of
`ix-remote` are shared (which networks there are, who is near, the headers).

## 1. The node

| | Name | What |
|---|---|---|
| set | Page | *Buttons*, *Slider*, *Choices*, *Pad*: a field where a finger moves one's own point |
| set | Width | only for *Pad*: how wide the field is in the picture, in its units. It is 1000 high, and 1000 wide at first |
| in | Title | one line at the top of the page |
| in | Words | a list: the buttons or the choices, six at most; for *Slider* the words at its two ends |
| in | Enabled | off: the phones show "Look at the wall" |
| in | Reset | an event: all votes are gone |
| out | Address | what the code must hold. It goes into *QRCode* |
| out | Count, Ids | how many phones, and a small number for each: 1, 2, 3 … |
| out | Value | a list, one for each phone: the button that is down, or the choice, from 0, and -1 for none; the slider from 0 to 1, 0.5 until it is moved; *Pad*: 1 while the finger is down, else 0 |
| out | Points | only for *Pad*: a list of places, as from *People* in units of the picture. A phone that has not touched the field stands in the middle |
| out | Pressed, Who, Which | an event, and which phone and which button it was |
| out | Votes | a list, one for each word: how many phones have chosen it, or hold it down |
| out | Running | on when phones can come in |

- **Vote:** *QRCode* beside *Phone* (Choices), `Votes` into a *Gauge* or bars. A phone has one vote, and may change it until `Enabled` goes off.
- **Several *Phone* nodes:** the phones show the first one that is on. So an *Automata* leads the visitors from page to page.
- `Ids`: a phone's number is its own for the whole visit, and no other phone ever gets it. So each phone can have its own colour or its own thing on the wall.
- All lists have the same length and order: by number, the lowest first. `Votes` has one entry for each word, also at zero.

**What goes in and out of a picture**
- The graph never touches the network. In each image it is told `PhoneFacts`: running, address, `wrong` in words, the phones that are here
  (`id`, `held`, `slider`, `choice`, `pad`), and the taps since the last image, oldest first, so a tap between two images is not lost.
- The picture gives back the page that all phones show (`PhoneShown`): a key for the node (its run and its id, so a *Phone* in a block that is
  used twice has two), the page, the title, at most six words, and a `round`. It is the first *Phone* that is on: of the lowest run, then the
  first in its graph. None is on: null, and the phones show "Look at the wall".
- What a phone does carries the key and the round of the page it was done on. What was done on another page or in an older round does not
  count, so a late tap never lands on the next question. A node that is not shown hears nothing: nothing held, no events. The votes it has stay.
  It hears from the image after the one that first showed its page.
- `round` goes up with *Reset*. That is how the phones learn that their choice is gone.
- The votes are the memory of the node, by the number of the phone. The app counts the numbers; after a restart it goes on from the next free one
  (`Play.phones`).

## 2. Rules

**Who comes in**
1. **Closed at first.** The port opens only when the project has a *Phone*, a person at this PC has said yes for this project (in *Room*, as for devices), and
   the piece runs on its screens, in a show, or under *Try phones*. The yes stays on this PC and never travels with the project.
2. **One network.** The person chooses which one. The server listens on that address only, not on all of them.
3. **The code ends with the visit.** The address holds a random key. A new visit has a new key, and the phones of the old one read "Thank you. Scan again to go on."
   Whoever took a picture of the code cannot join from home, nor the next day.
4. **Visitors never reach the page of the operator.** Today that page listens on every network of the PC. A visitor could not come in, but 50 wrong PINs
   close the door for new phones of the staff. So it must refuse the network that is chosen for visitors.
   Devices that send by WebSocket or OSC get the same rule.

**What a phone can do**

5. **Only what the page offers:** the number of a button or a choice, a place on the slider or in the field. All else is thrown away and that phone is cut off. A phone reads no files,
   sees no names of nodes, and gets nothing but its own page.
6. **Limits:** 100 phones, 20 messages a second for each, 1 KB for each message, two connections for each phone. The 101st reads "It is full. Try again in a moment."
   Many phones may share one address behind a router, so no limit counts by address alone.
7. **The picture comes first.** Within one picture only the last place of a phone on its slider or in its field counts, but no press is lost. 100 phones must not cost the wall a picture: this is measured.

**Nothing sticks**

8. What a phone that is silent for 5 s held is let go; its slider, its point and its choice stay. So it is when it comes again on a new connection: the word that the finger went up may be lost.
   It keeps its number and its vote for the whole visit, for a screen that went dark comes back.
9. It stays in `Count` and `Ids` for 60 s after it went silent. After that only its vote still counts, until *Reset* or the end of the visit.
10. A press, a changed choice, a finger that comes down, and a slider or a point that moved count as somebody for *Idle* and for the presence of a show. A phone that is only connected, or
    holds, does not, or one forgotten in a pocket would hold up the show.

**Privacy**

11. No name, no e-mail, no kind of phone, no address of a phone, no cookie that stays. The key lives in the open tab and is forgotten with it.
    Nothing goes into a log. In the copy for a crash, and in a visit that somebody records, there are only small numbers and what was pressed.
    The address holds the key, so it is never kept: `savePlay` empties every word that holds it or the key, wherever a node has put it, and a recorded
    visit takes `keptPhones` of the facts, which names the fields it keeps. `isPhones` reads it back, and refuses one with an address.
12. **One vote for each phone is a courtesy, not a proof.** Whoever opens a private tab votes twice. The page of the node says so: not for real elections.

**The page**

13. Its fixed sentences are in French and English, by the language of the phone. Words of the piece come from the node.
14. Large buttons, readable in the dark and in the sun, usable with a screen reader. No pictures from the net, no fonts to load.
15. A press gives an answer on the phone at once. If the connection is lost, the page says so and comes back by itself.

## 3. The network: the hard part

- **A Wi-Fi of its own for visitors**, on a second network card of the PC, beside the net of the show (projectors, Art-Net). It needs no internet.
  In a guest Wi-Fi of a venue, phones are often kept away from the PC, and only the venue can change that.
- **A Wi-Fi without internet is a risk.** Some phones ask whether to stay, and some leave it by themselves for mobile data. Then the page does not open.
  P0 finds out how bad it is. If it is bad: give that Wi-Fi internet as well.
- **Two codes on the wall:** first the Wi-Fi, then the page. A code for a Wi-Fi is only text (`WIFI:T:WPA;S:name;P:password;;`), so *QRCode* can do it today. Its password then
  lies in the project, so it must be one that opens nothing else.
- **Write beside the code what will open.** People turn away from a code when they cannot tell.
- **Windows asks once** if the app may use the network. If the visitors' network is set to *Public* in Windows, the answer for *Private* does not cover it. The panel in *Room* says so when no phone has come yet.
- **Not possible without a certificate:** tilting or shaking the phone. Browsers give the motion sensors only to secure pages.

## 4. Steps

Each one with its tests, committed alone.

| | What | Proof |
|---|---|---|
| P0, **page made** | a bare page outside the app: `node scripts/phone-try.mjs` | **real phones, by the owner:** iPhone and Android, Wi-Fi with and without internet |
| P1, **built** | the contract, the node, the facts of a picture, *Idle* and presence | pure tests of rules 5 and 7 to 10 |
| P2 | the server for visitors: key, limits, one network; the page of the operator refuses that network | tests with made-up phones on 127.0.0.1; wrong keys, too much, too fast, a foreign page |
| P3 | the page: Buttons, Slider, Choices, Pad, in two languages | a hidden browser at the size of a phone |
| P4 | in the app: the yes in *Room*, the network, *Try phones*; the node appears with its help, its page and its skills | a walk through the hidden app; help walk; `verify:docs` |
| P5, **built, not offered yet** | the assistant's `simulate` can let phones join, press and leave: the moves are played, and nothing says so before P4 | its own tests |
| P6 | an example: a vote on the wall | a walk, and 100 made-up phones against the speed of the picture |

P1 and P2 can be built at the same time, then P3 and P5 beside P4. P0 can stop the plan, so it comes first.

## 5. Taken as defaults, to be looked at

- Port 8790, beside 8789 of the operator. Taken: tried again every 5 s, as there.
- 100 phones. 60 s until a silent phone leaves the lists; a number is not given back in a visit. Votes of 10,000 phones at most in one visit.
- One page at a time, not several nodes on one page.
- The phone gets no pictures and no sound from the piece.

## 6. Decided by the owner on 2026-12-31

1. **The network:** a Wi-Fi of its own for visitors, not that of the venue. The app works with both; this one is tested, and the page of the node tells people to set it up.
2. **What a visitor can do:** *Buttons*, *Slider*, *Choices* and *Pad*. `Points` works with the trails, zones and shaders that are there.
3. **Texts of visitors:** not in the first version. Later, and then only shown after a person has said yes to each one, on the PC or on the operator's phone.

## 7. Only a real thing can prove

Phones that leave a Wi-Fi without internet. A browser that warns about a page without `https`. The code read from a projected wall, at 2 m and at 5 m, with people in front of it. Twenty real phones at once on
one small router. A phone that goes dark and comes back.
