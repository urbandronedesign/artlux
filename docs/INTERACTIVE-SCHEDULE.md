# ArtLux Interactive: a schedule from a list

You have a list of projects and times. Give it to the chat, and it makes the schedule of your show.
You do not have to tidy the list first. Your own assistant can do the same, over MCP.

First make or open a show in the tab Show. The projects must be in the folder of that show.

## Give the list

Paste it, or say it, in English or French:

- *Every day: Sea 10:00 to 12:00, Forest 12:00 to 14:00. Then dark.*
- *All of them, ten minutes each, from 10 to 18, dark after.*
- *Du mardi au vendredi, Forest de 9h30 à 12h. Le samedi, Sea de 10h à 18h.*
- *Weekdays from 10 to 18: Sea, then Night, 10 minutes each. Saturday only Night.*
- *From 1 June to 31 August. Closed on 14 July and from 3 to 5 August.*
- a table, copied from a mail or a spreadsheet

Then change it with a few words:

- *On Saturday start one hour later.*
- *On 20 June play Forest from 14:00 to 16:00.*
- *At 12 only Night until 12:30, then as before.*
- *From 1 to 14 June play Forest instead.*
- *Take Hills out.*

## Read the days

Nothing is changed yet. You get a proposal with the days in plain words:

```text
Monday to Friday: 09:30 to 12:00 "Sea"; 12:00 to 17:30 "Forest"; otherwise dark.
Saturday: 20:00 to 24:00 "Night by the sea"; otherwise dark.
Sunday: dark all day.
```

The app works these days out by playing your schedule with a clock of its own. They are not written by the assistant.

A line that begins with **Look** shows something you may not want: a dark hour between two projects, a project that is cut
before its minutes are over, a project that never plays, a show that is never dark.

A wish that a schedule cannot do is not dropped in silence: the proposal says **not in it**, with your own words.

Accept the proposal, or refuse it. After you accept, one Undo in the tab Show brings the old schedule back.

**The assistant cannot start or stop a show**, go to the next project, or make the room dark. Only you do that.

## When it asks you

It asks when a wrong guess would leave the room dark:

| In your list | It asks |
|---|---|
| a name that is not in the folder | Which project do you mean? |
| `6` | In the morning or in the evening? |
| `03/04` | 3 April or 4 March? |
| `Monday 20 June`, when that day is a Saturday | Which one is right? |
| two projects at the same time | Which one plays? |
| projects with no time and no minutes | How long does each one stay? |

These are clear, and it does not ask: `noon`, `9h30`, `9.30 pm`, `weekdays`, `samedi`, `every day except Monday`.
A date with no year is the next one that comes.

## What is stronger

A part of the year is stronger than the week, and a single date is stronger than both. When it is over, the week goes on as
before.

**First and last day.** Before the first day and after the last day the hour does not come. If nothing else is planned, it is dark.

**Closed days.** Type the dates; the app does not know the holidays of your country. It is dark from midnight to midnight, and
nothing starts. After a closed day it stays dark until the next hour. A night that goes on after midnight ends at midnight
before a closed day.

**Who takes turns.** An hour can say which projects take turns from then on, in which order, and how long each one stays. This
counts until the next hour.

## What a schedule cannot say

- **Every second week**, or the first Monday of a month. Give each date.
- **Holidays by their name.** Give the dates.
- **The same project twice in one round**, such as Sea, Forest, Sea, Hills.

The app compares the names of the projects in your list with the schedule. It cannot compare everything, so read the days before
you accept.
