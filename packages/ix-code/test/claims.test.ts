// What the skills say the app can or cannot do, held one sentence at a time. A sentence that is new, or that changed, fails here until somebody has
// looked at it: with what holds it (a constant, a node that is or is not there, a refusal) or with why nothing can. A wrong "cannot" costs the author a wish.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LIBRARY, MAX_COPIES, OFFICE, PUCKS_AT_ONCE, readFormula, TABLE_OBJECT } from '@artlux/ix-contracts';

const SKILLS = new URL('../skill/', import.meta.url);
/** Other packages are not imported: their words are read, so a refusal or a number that goes fails here. */
const says = (file: string, words: string) => () => assert.ok(readFileSync(new URL(`../../../${file}`, import.meta.url), 'utf8').includes(words), `${file} no longer says: ${words}`);
const node = (name: string) => LIBRARY[`artlux/${name}@1`], there = (l: unknown[]) => () => l.forEach(x => assert.ok(x));
/** Why nothing in the source can hold it. */
const opinion = (why: string) => ({ opinion: why });

const CLAIMS: [file: string, sentence: string, held: (() => void) | { opinion: string }][] = [
  ['node-scenes/assets.md', 'At most 2,000 triangles.', opinion('advice in the words that the author sends to whoever makes the model')],
  ['node-scenes/assets.md', 'Elsewhere only the author can do it, so never say it is done.', says('packages/ix-mcp/src/tools.ts', 'makeFit works only in the app ArtLux Interactive')],
  ['node-scenes/experience.md', 'It needs the app (MCP): a pasted scene cannot hold states.', there([!node('automata')])],
  ['node-scenes/experience.md', 'Nothing is dead: hide what cannot be done now, or say why.', opinion('advice on design')],
  ['node-scenes/experience.md', 'At most 2 pucks lie on the table at once.', () => assert.equal(PUCKS_AT_ONCE, 2)],
  ['node-scenes/experience.md', 'Who sees what: around the puck, what one person reads and does, at most 25 words at once.', opinion('how much a person reads')],
  ['node-scenes/experience.md', 'A sleeve is a hand too: nothing that cannot be undone hangs on one touch.', opinion('advice for a wall that a sensor watches')],
  ['node-scenes/formula.md', 'A formula that cannot be read is refused, and the answer says why.', () => { assert.ok(readFormula('A +').wrong); says('packages/ix-mcp/src/edit.ts', 'cannot be read.')(); }],
  ['node-scenes/from-picture.md', 'all around one puck is at most 420 mm wide: `Button Size` 40, `Size` of the card 155, `Side` "Below"', opinion('a layout that was measured by eye')],
  ['node-scenes/more.md', 'A real table does not see it yet: say so.', there([node('table-object')!.about.includes('Until the real table knows objects')])],
  ['node-scenes/more.md', 'The JSON that is pasted cannot make these two: the person makes them on the canvas (choose the nodes, then *ForEach around them*).', there([!node('foreach'), !node('repeat')])],
  ['node-scenes/more.md', 'The person chooses the film in the node `film`: you cannot know their files.', opinion('a model that answers in a chat has no files')],
  ['node-scenes/ready-blocks.md', 'An action that is not possible now is never dead.', says('packages/ix-blocks/src/around.ts', 'Other Time')],
  ['node-scenes/ready-blocks.md', 'What the thing cannot do at all is left out of the ring.', says('packages/ix-blocks/src/around.ts', "'Not Possible': 'Left out'")],
  ['node-scenes/ready-blocks.md', 'The inputs of a block are one source: they cannot stand before and after another node in one list.', opinion('follows from the order by place on the canvas, which the words before it say')],
  ['node-scenes/readable.md', 'What goes from one to the next: at most about 6 values for each part.', opinion('advice on how to cut a scene into parts, nothing refuses more')],
  ['node-scenes/recipes-meadow.md', 'So each part has as many copies as there are places, and a list on `Colour` gives each its own: that is what a `group-3d` or `copy-to-points` cannot do.', there([![...node('group-3d')!.in, ...node('copy-to-points')!.in].some(p => p.name === 'Colour')])],
  ['node-scenes/recipes-particles.md', 'At most 16 places on each of the three.', says('packages/ix-draw/src/three-d/particles.ts', 'MOST_PLACES = 16')],
  ['node-scenes/recipes-puck.md', 'All of it is at most 420 mm wide, so that two people have room: a card of 155 beside a ring.', opinion('a layout that was measured by eye')],
  ['node-scenes/recipes-puck.md', 'An action that the thing cannot do is not there; one for another time has a small clock.', says('packages/ix-blocks/src/around.ts', "'Not Possible': 'Left out'")],
  ['node-scenes/recipes-room.md', 'A real table does not see such things yet, only the simulated one: say so.', there([node('table-object')!.about.includes('Until the real table knows objects')])],
  ['node-scenes/recipes-sound.md', 'You cannot hear it: say so, and ask the person how it sounds.', opinion('no tool gives a model the sound')],
  ['node-scenes/recipes-sound.md', 'At most 32 sound at once.', says('src/interactive/renderer/sound.ts', 'MOST_VOICES = 32')],
  ['node-scenes/recipes-sound.md', 'They cannot stand in a ForEach.', says('packages/ix-project/src/region-of.ts', 'Sounds stand outside, once')],
  ['node-scenes/recipes-table.md', 'An Excel file cannot be read.', there([OFFICE.includes('xlsx')])],
  ['node-scenes/SKILL.md', 'At most 10000 copies.', () => assert.equal(MAX_COPIES, 10_000)],
  ['node-scenes/SKILL.md', 'Words must fit: a bold capital is nearly as wide as `Size`, so take `Size` at most 1600 divided by the number of letters.', opinion('how wide letters are, about')],
  ['node-scenes/SKILL.md', 'In a scene that is pasted, at most about 25 nodes; one that stands for a thing gets a `"name"`.', says('packages/ix-mcp/src/parts.ts', 'IN_PART = 25')],
  ['node-scenes/SKILL.md', 'You cannot read files?', opinion('a question to the model')],
  ['node-scenes/SKILL.md', 'A pasted scene cannot bring them.', there([!Object.values(LIBRARY).some(l => l.name === 'Tap a thing')])],
  ['shader-node/SKILL.md', 'A picture weighs width x height x 5.3 bytes on the graphics card, however small the file is: not larger than it is seen, 512 for 300 px, at most 2048 for a wall in HD.', opinion('advice on weight')],
];

const CLAIMS_SOMETHING = /\b(yet|cannot|can not|no longer|only the app|only the author|not possible|at most (about )?[\d,]+)\b/i;
/** Sentences of the text, not of the code in it. The file of all in one is made of the others. */
function found(dir = ''): [string, string][] {
  return readdirSync(new URL(dir, SKILLS), { withFileTypes: true }).flatMap(e => {
    const name = `${dir}${e.name}`; if (e.isDirectory()) return found(`${name}/`);
    if (!name.endsWith('.md') || name.endsWith('in-one-file.md')) return [];
    const text = readFileSync(new URL(name, SKILLS), 'utf8').replace(/\r\n/g, '\n').replace(/```[^\n]*\n[^]*?```/g, '').replace(/\*\*/g, '');
    return text.split('\n').flatMap(l => l.split(/(?<=[.!?])\s+(?=[A-Z`*"(])|\s*\|\s*/)).filter(s => CLAIMS_SOMETHING.test(s)).map((s): [string, string] => [name, s.replace(/^[-*#\d. ]+(?=[A-Za-z`"*])/, '').trim()]);
  });
}

test('each sentence of the skills that says what can or cannot be is in the list', () => {
  const list = CLAIMS.map(([f, s]) => `${f}: ${s}`), all = found().map(([f, s]) => `${f}: ${s}`);
  assert.deepEqual(all.filter(x => !list.includes(x)), [], 'new or changed: look if it is true, then add it here with what holds it');
  assert.deepEqual(list.filter(x => !all.includes(x)), [], 'gone or changed: take it out here');
});

test('what holds each sentence still does', () => {
  for (const [file, sentence, held] of CLAIMS) if (typeof held === 'function') assert.doesNotThrow(held, `${file}: ${sentence}`); else assert.ok(held.opinion.length > 10, sentence);
});
