// Every step of every lesson, done in the viewer by the names in its text, and what the text promises is looked for. Nobody sees a window.
//   node tests/interactive/help-walk.cjs [lesson or help …] [--size=1280x720] [--shots=<folder>]
// Why it is here: the lessons once passed all tests of @artlux/ix-help, and none of them could be done as it was written. A step is found by its WORDS: whoever changes a text
// has to change the hand that does it too, and a lesson with a step that nobody does here is a fault.
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const { start, open } = require('../../packages/ix-canvas/test/browser.cjs');
const H = s => `.helpbox ${s}`, words = process.argv.slice(2), only = words.filter(w => !w.startsWith('--')), shots = words.find(w => w.startsWith('--shots='))?.slice(8), [W, HIGH] = (words.find(w => w.startsWith('--size='))?.slice(7) ?? '1440x900').split('x').map(Number);

/** The hands and the eyes of a student: names, never ids, wherever there is a name to see. */
function student(a) {
  const { page } = a, k = page.keyboard;
  const until = async (what, f, ms = 4000) => { const end = Date.now() + ms; let last; for (;;) { last = await f(); if (last) return last; if (Date.now() > end) throw new Error(`not seen: ${what}${a.last ? ` (${JSON.stringify(a.last)})` : ''}`); await a.wait(60); } };
  /** The id of a node by what stands on it: its name, or else its kind. `nth` when there are two. */
  const id = async (name, nth = 0) => { const l = await page.evaluate(n => [...document.querySelectorAll('.helpbox .world > .n')].filter(e => [...e.querySelectorAll(':scope > .h *')].some(x => x.children.length === 0 && x.textContent.trim() === n)).map(e => e.dataset.n), name); assert.ok(l[nth], `no node is called ${name}`); return l[nth]; };
  const s = {
    ...a, until, id,
    click: async name => a.click(H(`.n[data-n="${await id(name)}"] > .h .nm`)),
    enter: async name => { await a.twice(H(`.n[data-n="${await id(name)}"] > .h .nm`)); await a.wait(250); },
    press: name => a.button(name, '.helpbox'),
    /** A number in the Details, as one types it. Gives what is shown then. */
    set: async (label, v) => { const f = H(`.insp [role=spinbutton][aria-label="${label}"]`); await a.twice(f); await k.type(String(v)); await k.press('Enter'); await a.wait(120); return a.text(f); },
    toggle: async label => { await a.click(H(`.insp [role=switch][aria-label="${label}"]`)); },
    /** A list: by the words one reads in it. */
    choose: async (label, said) => {
      const f = H(`.insp select[aria-label^="${label}"]`), v = await page.evaluate((f, t) => { const e = document.querySelector(f); return e && [...e.options].find(o => o.textContent.trim() === t || o.textContent.trim().endsWith(`/${t}`))?.value; }, f, said);
      assert.ok(v !== undefined && v !== null, `no list ${label} with ${said} in it`); await a.choose(f, v); await a.wait(150);
    },
    /** The list of files opens at the button beside File. */
    file: async name => {
      await a.click(H('.insp button[aria-label="File"]')); const has = () => page.evaluate(n => { const e = [...document.querySelectorAll('.helpbox .files [role=option]')].find(e => e.querySelector('span')?.textContent.trim() === n); e?.scrollIntoView({ block: 'nearest' }); const r = e?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2]; }, name);
      await a.click(await until(`${name} in the list of File`, has)); await a.wait(150);
    },
    colour: async (label, hex) => { await page.evaluate((f, v) => { const e = document.querySelector(f); if (!e) throw new Error(`no colour field ${f}`); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); }, H(`.insp input[type=color][aria-label="${label}"]`), hex); await a.wait(120); },
    /** What a row of a node shows now, without its name. */
    shows: async (name, pin, nth) => page.evaluate((n, p) => { const e = document.querySelector(`.helpbox .n[data-n="${n}"] [data-pin="${p}"]`); if (!e) return null; return e.querySelector('.now, .num, .v, .sw')?.textContent ?? e.textContent.replace(p, '').trim(); }, await id(name, nth), pin),
    /** All that this row shows for a while. */
    during: async (name, pin, ms) => { const l = [], end = Date.now() + ms; while (Date.now() < end) { l.push(await s.shows(name, pin)); await a.wait(50); } return l; },
    colours: async (name, ms) => new Set((await s.during(name, 'Colour', ms))),
    /** The middle of a wire that one can click, by the two names it goes between. */
    wire: async (from, to, pin) => {
      const f = await id(from), t = await id(to);
      const p = await page.evaluate((f, t, pin) => { for (const e of document.querySelectorAll('.helpbox .hit[data-wire]')) { const w = JSON.parse(e.dataset.wire); if (w[0][0] !== f || w[1][0] !== t || pin && w[1][1] !== pin) continue; const l = e.getTotalLength(), m = e.getScreenCTM(); for (const k of [0.5, 0.4, 0.6, 0.3, 0.7, 0.8, 0.2]) { const q = e.getPointAtLength(l * k), x = q.x * m.a + m.e, y = q.y * m.d + m.f; if (document.elementFromPoint(x, y) === e) return [x, y]; } } return null; }, f, t, pin);
      assert.ok(p, `no wire from ${from} to ${to} that one can click`); return p;
    },
    pin: async (name, pin, side) => { const n = await id(name), f = H(`.n[data-n="${n}"] [data-side="${side}"][data-pin="${pin}"] .s`); if (!await a.has(f)) { await a.move(H(`.n[data-n="${n}"] > .h`)); await a.rest(); } assert.ok(await a.has(f), `${name} has no ${pin}`); return f; },
    free: async (inside = '.cv') => { const p = await page.evaluate(i => { const c = document.querySelector(`.helpbox ${i}`), r = c.getBoundingClientRect(); for (let y = r.bottom - 50; y > r.top + 30; y -= 14) for (let x = r.left + 60; x < r.right - 200; x += 14) { const all = [[0, 0], [30, 0], [0, 30], [0, -20]].map(d => document.elementFromPoint(x + d[0], y + d[1])); if (all.every(e => e && c.contains(e) && !e.closest('.n .h, .r, button, [data-state], .hit, .note') && (i !== '.cv' || !e.closest('.n')))) return [x, y]; } return null; }, inside); assert.ok(p, `no empty place in ${inside}`); return p; },
    says: () => a.text(H('.toast')),
    // The table.
    button: async () => { await a.click(H('.ixp .thing.button')); await a.wait(80); },
    things: () => a.count(H('.ixp .thing')),
    /** Which state is lit. */
    lit: () => page.evaluate(() => document.querySelector('.helpbox [data-state].act b')?.firstChild?.textContent ?? null),
    strips: () => page.evaluate(() => document.querySelector('.helpbox .outs, .helpbox .outputs, .helpbox .desk')?.textContent ?? document.querySelector('.helpbox')?.textContent ?? ''),
  };
  s.sec = async name => Number(String(await s.shows(name, 'Position')).replace(/[^\d.]/g, ''));
  return s;
}
const part = hex => [1, 3, 5].map(i => parseInt(String(hex).slice(i, i + 2), 16));
const far = (a, b) => { const p = part(a), q = part(b); return Math.max(...p.map((x, i) => Math.abs(x - q[i]))); };
/** Is this colour shown, near enough? */
const near = (a, b) => /^#/.test(String(a)) && far(a, b) < 12;

/** How many strips the room shows. */
const strips = s => s.page.evaluate(() => document.querySelectorAll('.helpbox canvas.lights').length - document.querySelectorAll('.helpbox .insp canvas.lights').length);
/** By lesson: the text of a step, and the hand for it. */
const DO = {
  colour: [
    ['Click the LFO. Set Speed to 0.1, then to 0.5.', async s => { const way = l => l.slice(1).reduce((n, c, i) => n + far(c, l[i]), 0); await s.click('LFO'); await s.set('Speed', 0.1); const slow = way(await s.during('Lamps', 'Colour', 2000)); await s.set('Speed', 0.5); const fast = way(await s.during('Lamps', 'Colour', 2000)); assert.ok(slow > 0 && fast > 2 * slow, `slow ${slow}, fast ${fast}`); }],
    ['Click ValueToColour. Choose another Colour 1.', async s => { await s.click('ValueToColour'); await s.colour('Colour 1', '#00ff00'); await s.until('green on the lamps', async () => near(await s.shows('Lamps', 'Colour'), '#00ff00')); }],
    ['Set Colours to 3, and choose a Colour 3. The lamps go through three colours.', async s => { await s.set('Colours', 3); await s.colour('Colour 3', '#ff00ff'); for (const c of ['#00ff00', '#ff8a1f', '#ff00ff']) await s.until(`${c} on the lamps`, async () => { const v = await s.shows('Lamps', 'Colour'); return /^#/.test(v) && far(v, c) < 40; }); }],
    ['Click the wire on the right and press Delete. The lamps go out.', async s => { await s.a.click(await s.wire('ValueToColour', 'Lamps')); await s.key('Delete'); await s.until('dark lamps', async () => near(await s.shows('Lamps', 'Colour'), '#000000')); }],
    ['Pull a new wire from Colour to the LEDStrip. The light is back.', async s => { await s.drag(await s.pin('ValueToColour', 'Colour', 'out'), await s.pin('Lamps', 'Colour', 'in')); await s.until('light', async () => (await s.colours('Lamps', 500)).size > 3); }],
  ],
  film: [
    ['Click the Timeline. Set Length to 4: the film begins again after 4.', async s => { await s.click('Timeline'); assert.match(await s.set('Length', 4), /^4( s)?$/); const l = (await s.during('Timeline', 'Position', 5000)).map(Number); assert.ok(Math.max(...l) > 3.5 && Math.max(...l) <= 4.01, `up to ${Math.max(...l)}`); assert.ok(l.some((x, i) => i && x < l[i - 1]), 'it does not begin again'); }],
    ['Set Length to 8, and switch Loop off. Wait for the end: the last picture stays.', async s => { assert.match(await s.set('Length', 8), /^8( s)?$/); await s.toggle('Loop'); await s.until('the end', async () => await s.sec('Timeline') >= 7.99, 9500); await s.wait(700); assert.ok(await s.sec('Timeline') >= 7.99); assert.match(await s.shows('Wall', 'Picture'), /count\.mp4/); }],
    ['Switch Loop on. The film runs again.', async s => { await s.toggle('Loop'); await s.wait(600); const x = await s.sec('Timeline'); await s.wait(700); assert.ok(x < 7.9 && await s.sec('Timeline') !== x, 'it does not run'); }],
    ['Click the VideoFile. Choose waves.mp4 in the list of File: now you see the sea, and no jump at the end.', async s => { await s.click('VideoFile'); await s.file('waves.mp4'); await s.until('waves on the wall', async () => /waves/.test(await s.shows('Wall', 'Picture'))); assert.equal(await s.has(H('.helpbox .problem')), false); assert.ok(!/count/.test(await s.text(H(`.n[data-n="${await s.id('VideoFile')}"]`))), 'the old name stays'); }],
  ],
  lights: [
    ['Click the VideoFile. Choose waves.mp4 in the list of File. The lamps change too.', async s => { await s.click('VideoFile'); await s.file('waves.mp4'); for (const n of ['Left', 'Right', 'Wall']) await s.until(`waves on ${n}`, async () => /waves/.test(await s.shows(n, 'Picture'))); }],
    ['Click the strip Left. Set Width to 0.5: each lamp reads more of the film, and the light is calm.', async s => { await s.click('Left'); const band = () => s.page.evaluate(() => { const e = document.querySelector('.helpbox .insp .reads, .helpbox .insp [aria-label="First light"]')?.parentElement; return e?.innerHTML; }), was = await band(); assert.match(await s.set('Width', 0.5), /^0\.5/); assert.notEqual(await band(), was, 'the small picture does not show it'); }],
    ['Press Turn round, the button with two arrows. The strip Left is now upside down.', async s => { const y = n => s.page.evaluate(n => document.querySelector(`.helpbox .insp [aria-label="${n}"]`).style.top, n), a = [await y('First light'), await y('Last light')]; await s.a.click(H('.insp button[aria-label="Turn round"]')); await s.wait(150); assert.deepEqual([await y('Last light'), await y('First light')], a); assert.notEqual(a[0], a[1]); }],
    ['Pull a wire from Picture of the Timeline to an empty place. In Outputs choose LEDStrip.', async s => { const n = await s.count(H('.world > .n')); await s.drag(await s.pin('Timeline', 'Picture', 'out'), await s.free()); await s.until('the list', () => s.has(H('.add'))); await s.press('Outputs'); const p = await s.page.evaluate(() => { const e = [...document.querySelectorAll('.helpbox .add *')].find(e => e.children.length === 0 && e.textContent.trim() === 'LEDStrip' && e.getClientRects().length); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); assert.ok(p, 'no LEDStrip in the list'); await s.a.click(p); await s.wait(200); assert.equal(await s.count(H('.world > .n')), n + 1); assert.match(await s.shows('LEDStrip', 'Picture'), /waves/); }],
    ['The new strip has no output yet. In Output choose "+ new strip…": a third strip appears, with light.', async s => { const seen = await strips(s); await s.choose('Output', '+ new strip…'); await s.until('one strip more in the room', async () => await strips(s) === seen + 1); assert.equal(await s.count(H('.insp .problem')), 0); }],
  ],
  puck: [
    ['Press Start, and press again before the light is cold. The movement begins again.', async s => { await s.button(); await s.until('warm', async () => Number(await s.shows('Animator', 'Value')) > 0.8); await s.wait(500); await s.button(); await s.until('it begins again', async () => Number(await s.shows('Animator', 'Value')) < 0.25, 600); await s.until('warm again', async () => near(await s.shows('Lamps', 'Colour'), '#ff8a1f') || Number(await s.shows('Animator', 'Value')) > 0.9); }],
    ['Double-click the node PuckUI. Inside are the button Start and the PuckPage.', async s => { await s.enter('PuckUI'); await s.id('Start'); await s.id('PuckPage'); }],
    ['Click the node Start and write another Name. The visitor reads this name beside the puck.', async s => { await s.click('Start'); await s.type(H('.insp [aria-label="Name"]'), 'Begin'); await s.until('Begin on the table', () => s.page.evaluate(() => /Begin/.test(document.querySelector('.helpbox .ixp').textContent))); }],
    ['Press Back. Click the Animator, set Seconds to 5, and press your button: the light is slower.', async s => { await back(s); await s.click('Animator'); assert.match(await s.set('Seconds', 5), /^5( s)?$/); await s.button(); await s.wait(1000); const v = Number(await s.shows('Animator', 'Value')); assert.ok(v > 0.2 && v < 0.65, `${v} after one second of five`); }],
    ['Double-click the puck to lift it. Its page goes away too. Double-click again: both are back.', async s => { const puck = H('.ixp .puck.last'), at = await s.at(puck); assert.ok(await s.things() > 0); await s.twice(at); await s.until('no page', async () => await s.things() === 0); await s.wait(300); await s.twice(at); await s.until('the page', async () => await s.things() > 0); }],
  ],
  start: [
    ['Press Start. Press it again in the middle of the film: the film begins again.', async s => { assert.ok(!/count/.test(await s.shows('Wall', 'Picture') ?? ''), 'it does not wait'); await s.button(); await s.until('the middle', async () => await s.sec('Timeline') > 2); await s.button(); await s.until('from the beginning', async () => await s.sec('Timeline') < 1, 700); }],
    ['Wait until the film ends. The last picture stays on the wall.', async s => { await s.until('the end', async () => await s.sec('Timeline') >= 7.99, 9500); await s.wait(500); assert.match(await s.shows('Wall', 'Picture'), /count/); }],
    ['Click the wire from Start to Start and press Delete. Press New visit: the film no longer waits.', async s => { await s.a.click(await s.wire('PuckUI', 'Timeline', 'Start')); await s.key('Delete'); await s.press('New visit'); await s.until('it runs by itself', async () => { const x = await s.sec('Timeline'); return x > 0.3 && x < 4; }); assert.match(await s.shows('Wall', 'Picture'), /count/); }],
    ['Pull the wire from Start to Start again. Press New visit: the wall is black and waits for you.', async s => { await s.drag(await s.pin('PuckUI', 'Start', 'out'), await s.pin('Timeline', 'Start', 'in')); await s.press('New visit'); await s.wait(900); assert.ok(!/count/.test(await s.shows('Wall', 'Picture')), 'the wall does not wait'); await s.button(); await s.until('the film', async () => /count/.test(await s.shows('Wall', 'Picture'))); }],
  ],
  channel: [
    ['Pull the knob to its end, and back. Both strips change.', async s => { const c = await s.shows('Colour', 'Colour'); await knob(s, 1); await s.until('the end', async () => Number(await s.shows('LFO', 'Speed')) > 0.95); assert.ok(far(await s.shows('Colour', 'Colour'), c) > 40); const l = (await s.during('Wave', 'Colour', 700)).map(Number); assert.ok(Math.max(...l) - Math.min(...l) > 0.3, 'the wave is not fast'); await knob(s, 0); await s.until('back', async () => Number(await s.shows('LFO', 'Speed')) < 0.1); }],
    ['Find the card "energy" in Channels, and change its value there. The knob moves too.', async s => { const f = H('.chc [role=spinbutton][aria-label="energy"]'); assert.ok(await s.has(f), 'Channels are not open'); const was = await knobAt(s); await s.twice(f); await s.page.keyboard.type('0.7'); await s.key('Enter'); await s.until('the colour', async () => Math.abs(Number(await s.shows('LFO', 'Speed')) - 0.7) < 0.02); assert.notDeepEqual(await knobAt(s), was, 'the knob stays'); }],
    ['Click ValueToColour. In the list beside Value choose "value". Pull the knob: only the wave follows.', async s => { await s.click('ValueToColour'); await s.choose('Value:', 'value'); const c = await s.shows('Colour', 'Colour'); await knob(s, 0.2); await s.wait(200); assert.ok(Number(await s.shows('LFO', 'Speed')) < 0.5, 'the wave does not follow'); assert.equal(await s.shows('Colour', 'Colour'), c); }],
    ['In the same list choose "energy". The colour follows the knob again.', async s => { const c = await s.shows('Colour', 'Colour'); await s.choose('Value:', 'energy'); await knob(s, 1); await s.until('the colour', async () => near(await s.shows('Colour', 'Colour'), '#ff8a1f')); assert.ok(far(await s.shows('Colour', 'Colour'), c) > 40); }],
  ],
  states: [
    ['Press Start: Party is lit. Press again: nothing happens, no arrow leaves Party with this word.', async s => { assert.equal(await s.lit(), 'Rest'); await s.button(); await s.until('Party', async () => await s.lit() === 'Party'); assert.ok(near(await s.shows('Lamps', 'Colour'), '#ff8a1f')); await s.wait(300); await s.button(); await s.wait(400); assert.equal(await s.lit(), 'Party'); await s.until('Rest after 5 s', async () => await s.lit() === 'Rest', 5500); }],
    ['Click the arrow "after 5 s" and set Seconds to 10. Press Start: Party is longer now.', async s => { await arrow(s, 'after 5 s'); assert.match(await s.set('Seconds', 10), /^10( s)?$/); await s.button(); await s.wait(6500); assert.equal(await s.lit(), 'Party'); }],
    ['Click the state Party and choose another colour for "light". Press Start to see it.', async s => { await state(s, 'Party'); await s.colour('light', '#00ff00'); await s.press('New visit'); await s.until('Rest', async () => await s.lit() === 'Rest'); await s.button(); await s.until('green lamps', async () => near(await s.shows('Lamps', 'Colour'), '#00ff00')); }],
    ['Pull the dot at the right of Party to an empty place. A new state comes, with an arrow to it.', async s => { const n = await s.count(H('[data-state]')), l = await s.count(H('[data-lb]')), id = await stateId(s, 'Party'); await s.drag(H(`[data-state="${id}"] .tr`), await s.free()); await s.wait(200); assert.equal(await s.count(H('[data-state]')), n + 1); assert.equal(await s.count(H('[data-lb]')), l + 1); }],
    ['Write start as the Word of this arrow. Press Start two times: the new state is lit.', async s => { await s.type(H('.insp [aria-label="Word"]'), 'start'); await s.press('New visit'); await s.until('Rest', async () => await s.lit() === 'Rest'); await s.button(); await s.until('Party', async () => await s.lit() === 'Party'); await s.button(); await s.until('the new state', async () => !['Rest', 'Party', null].includes(await s.lit())); }],
  ],
  block: [
    ['Double-click Sea to enter the block. Find the input Film on the left, and Finished on the right.', async s => { await s.enter('Sea'); const l = await s.page.evaluate(() => [...document.querySelectorAll('.helpbox .world > .n')].map(e => [e.getBoundingClientRect().x, e.textContent]).sort((a, b) => a[0] - b[0]).map(x => x[1])); const rest = l.filter(t => !/Automata that/.test(t)); assert.match(rest[0], /Film/); assert.match(rest.at(-1), /Finished/); }],
    ['Click the Timeline and set Length to 2. Press Back: both scenes are shorter.', async s => { await s.click('Timeline'); assert.match(await s.set('Length', 2), /^2( s)?$/); await back(s); const seen = [], end = Date.now() + 7000; while (Date.now() < end) { const x = await s.lit(); if (seen.at(-1)?.[0] !== x) seen.push([x, Date.now()]); await s.wait(40); } assert.ok(seen.length >= 3, JSON.stringify(seen)); for (let i = 2; i < seen.length - 1; i++) assert.ok(Math.abs(seen[i + 1][1] - seen[i][1] - 2000) < 500, JSON.stringify(seen)); }],
    ['Click EveningFilm. Choose count.mp4 in the list of File. Only the scene Evening changes.', async s => { await s.click('EveningFilm'); await s.file('count.mp4'); await s.until('the numbers in Evening', async () => await s.lit() === 'Evening' && /count/.test(await s.shows('Wall', 'Picture'))); await s.until('the sea in Sea', async () => await s.lit() === 'Sea' && /waves/.test(await s.shows('Wall', 'Picture')), 6000); }],
    ['Click an arrow of the Story and set Fade to 2. One film passes slowly into the other.', async s => { await arrow(s, 'finished'); assert.match(await s.set('Fade', 2), /^2( s)?$/); assert.equal(await s.count(H('.insp .problem')), 0); }],
  ],
};
const back = async s => { const t = await s.page.evaluate(() => [...document.querySelectorAll('.helpbox button')].find(b => /^\W*Back$/.test(b.textContent.trim()))?.textContent.trim()); assert.ok(t, 'no button Back'); await s.press(t); await s.wait(200); };
const stateId = (s, name) => s.page.evaluate(n => [...document.querySelectorAll('.helpbox [data-state]')].find(e => e.querySelector('b')?.firstChild?.textContent === n)?.dataset.state, name);
const state = async (s, name) => { const id = await stateId(s, name); assert.ok(id, `no state ${name}`); await s.a.click(H(`[data-state="${id}"] b`)); };
const arrow = async (s, text) => { const id = await s.page.evaluate(t => [...document.querySelectorAll('.helpbox [data-lb]')].find(e => e.textContent.trim().startsWith(t))?.dataset.lb, text); assert.ok(id, `no arrow "${text}"`); await s.a.click(H(`[data-lb="${id}"]`)); await s.wait(100); };
/** Where the knob of the first dial is. */
const knobAt = s => s.page.evaluate(() => { const e = document.querySelector('.helpbox .ixp .thing .knob') ?? document.querySelector('.helpbox .ixp .thing circle:last-of-type'); const r = e.getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; });
/** Pulls the knob round the puck until the value is there: by eye, as a person does. */
async function knob(s, to) {
  const c = await s.page.evaluate(() => { const r = document.querySelector('.helpbox .ixp .puck.last').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), k = await knobAt(s), R = Math.hypot(k[0] - c[0], k[1] - c[1]), m = s.page.mouse, now = async () => Number(await s.shows('LFO', 'Speed'));
  let w = Math.atan2(k[1] - c[1], k[0] - c[0]);
  const up = to > await now(); await m.move(...k); await m.down();
  for (let i = 0; i < 90; i++) { const v = await now(); if (up ? v >= to - 0.02 : v <= to + 0.02) break; w += up ? 0.07 : -0.07; await m.move(c[0] + R * Math.cos(w), c[1] + R * Math.sin(w)); await s.wait(25); }
  await m.up(); await s.wait(120);
}

/** `tryThis` of a help, where it asks for more than to look or to use the puck. */
const TRY = {
  block: async s => { await s.enter('Slow'); await s.click('ValueToColour'); await s.colour('Colour 1', '#00ff00'); await back(s); for (const n of ['Left', 'Right']) await s.until(`green on ${n}`, async () => far(await s.shows(n, 'Colour') ?? '#000000', '#00ff00') < 60, 8000); },
  'artlux/threshold@1': async s => { await s.click('Threshold'); assert.match(await s.set('Limit', 0.8), /^0\.8/); },
  'artlux/timeline@1': async s => { await s.click('Timeline'); await s.set('Length', 4); const l = [], end = Date.now() + 5000; while (Date.now() < end) { const x = await s.shows('Wall', 'Picture'); if (x !== l.at(-1)?.[0]) l.push([x, Date.now()]); await s.wait(30); } assert.ok(l.length >= 3 && Math.abs(l[2][1] - l[1][1] - 2000) < 400, JSON.stringify(l)); },
  'artlux/video-file@1': async s => { await s.click('VideoFile'); await s.file('embers.mp4'); await s.until('embers', async () => /embers/.test(await s.shows('Wall', 'Picture'))); },
  'artlux/image-file@1': async s => { await s.click('ImageFile'); await s.file('arrow.png'); await s.until('the arrow', async () => /arrow/.test(await s.text(H(`.n[data-n="${await s.id('ImageFile')}"]`)))); },
  'artlux/fill@1': async s => { await s.click('ValueToColour'); await s.colour('Colour 1', '#00ff00'); await s.until('green', async () => far(await s.shows('Fill', 'Colour'), '#00ff00') < 60, 6000); },
  'artlux/value-to-colour@1': async s => { await s.click('ValueToColour'); await s.set('Colours', 3); await s.colour('Colour 3', '#00ff00'); await s.until('green', async () => far(await s.shows('Colour', 'Colour'), '#00ff00') < 60, 6000); },
  'artlux/led-strip@1': async s => { await s.click('Film'); const y = () => s.page.evaluate(() => document.querySelector('.helpbox .insp [aria-label="First light"]').style.top), was = await y(), p = await s.at(H('.insp [aria-label="First light"]')); await s.drag(p, [p[0], p[1] - 40]); assert.notEqual(await y(), was); },
  'artlux/arc-label@1': async s => { await s.click('Says'); const at = () => s.page.evaluate(() => document.querySelector('.helpbox .ixp .thing').outerHTML.replace(/>[^<]+</g, '><')), was = await at(); await s.choose('Side', 'Bottom'); await s.until('the words below', async () => await at() !== was); },
  'artlux/gauge@1': async s => { await s.click('Ring'); // A ring goes round the puck, a round one stands beside it.
    const beside = () => s.page.evaluate(() => { const mid = e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, p = mid(document.querySelector('.helpbox .ixp circle.body')), l = [...document.querySelectorAll('.helpbox .ixp .thing.gauge .rail')].map(mid); return l.length > 0 && l.every(m => Math.hypot(m[0] - p[0], m[1] - p[1]) > 30); });
    assert.equal(await beside(), false); await s.choose('Look', 'Round'); await s.until('two round ones', beside); },
  'artlux/group@1': async s => { await s.click('Letters'); const at = () => s.page.evaluate(() => [...document.querySelectorAll('.helpbox .ixp .thing.button')].map(e => Math.round(e.getBoundingClientRect().x)).join()), was = await at(); await s.press('Stack'); await s.until('one above the other', async () => await at() !== was && new Set((await at()).split(',')).size === 1); },
};

(async () => {
  const b = await start(), bad = []; let done = 0;
  try {
    // A page of its own for each: what one of them leaves behind never stops the next.
    let a = await open(b, W, HIGH, '?help=all'), s = student(a);
    const fresh = async () => { await a.page.close(); a = await open(b, W, HIGH, '?help=all'); s = student(a); s.a = a; };
    const show = async (what, sel) => { await fresh(); await a.click('.rail .learn'); await a.click(sel); await a.wait(600); assert.ok(await a.has(H('.insp')), `${what}: the Details are not open`); };
    const lessons = await (async () => { await a.click('.rail .learn'); const l = await a.page.evaluate(() => [...document.querySelectorAll('[data-lesson]')].map(e => e.dataset.lesson)); await a.click('.help-head .x'); return l; })();
    assert.deepEqual(lessons, Object.keys(DO), 'a lesson that nobody does here');
    const one = async (name, f) => { try { await f(); assert.deepEqual(a.errors, []); done++; console.log(`ok   ${name}`); } catch (e) { bad.push(name); console.log(`BAD  ${name}\n     ${e.message.split('\n').slice(0, 6).join('\n     ')}`); if (shots) { fs.mkdirSync(shots, { recursive: true }); await a.shot(path.join(shots, `${name.replace(/\W+/g, '-').slice(0, 50)}.png`)); } } };
    for (const id of lessons) {
      if (only.length && !only.includes(id)) continue;
      await one(`${id}: it opens`, () => show(id, `[data-lesson="${id}"]`));
      const said = await a.page.evaluate(() => [...document.querySelectorAll('.helpbox .steps li')].map(e => e.textContent));
      await one(`${id}: the steps are those that are done here`, async () => assert.deepEqual(DO[id].map(x => x[0]), said));
      for (const [i, [text, f]] of DO[id].entries()) await one(`${id} ${i + 1}: ${text}`, () => f(s));
    }
    for (const [use, f] of Object.entries(TRY)) { if (only.length && !only.includes(use)) continue; await one(`help of ${use}`, async () => { await show(use, `[data-help="${use}"]`); await f(s); }); }
  } finally { await b.stop(); }
  console.log(`${done} done, ${bad.length} not`); process.exitCode = bad.length ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
