// Every step of every lesson, done in the viewer by the names in its text, and what the text promises is looked for. Nobody sees a window.
//   node tests/interactive/help-walk.cjs [lesson or help …] [--size=1280x720] [--shots=<folder>]
// Why it is here: the lessons once passed all tests of @artlux/ix-help, and none of them could be done as it was written. A step is found by its WORDS: whoever changes a text
// has to change the hand that does it too, and a lesson with a step that nobody does here is a fault.
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const { start, open } = require('../../packages/ix-canvas/test/browser.cjs');
const H = s => `.helpbox ${s}`, words = process.argv.slice(2), only = words.filter(w => !w.startsWith('--')), shots = words.find(w => w.startsWith('--shots='))?.slice(8), [W, HIGH] = (words.find(w => w.startsWith('--size='))?.slice(7) ?? '1440x900').split('x').map(Number);

if (shots) fs.mkdirSync(shots, { recursive: true });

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
    /** Zoomed out the values are hidden and nothing writes them: the wheel is turned over the node first, as one does to read it. */
    shows: async (name, pin, nth) => {
      const n = await id(name, nth);
      for (let i = 0; i < 12 && await a.has(H('.cv.less')); i++) { await page.mouse.move(...await a.at(H(`.n[data-n="${n}"] > .h`))); await page.mouse.wheel({ deltaY: -120 }); await a.wait(60); }
      return page.evaluate((n, p) => { const e = document.querySelector(`.helpbox .n[data-n="${n}"] [data-pin="${p}"]`); if (!e) return null; return e.querySelector('.now, .num, .v, .sw')?.textContent ?? e.textContent.replace(p, '').trim(); }, n, pin);
    },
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
const wires = s => s.count(H('.hit[data-wire]'));
/** In the list that is open: a shelf, and what stands on it. */
const pick = async (s, shelf, name) => { await s.press(shelf); const p = await s.page.evaluate(n => { const e = [...document.querySelectorAll('.helpbox .add *')].find(e => e.children.length === 0 && e.textContent.trim() === n && e.getClientRects().length); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, name); assert.ok(p, `no ${name} in the list`); await s.a.click(p); await s.wait(200); };
const onEmpty = async (s, node, pin, shelf, name) => { const n = await s.count(H('.world > .n')); await s.drag(await s.pin(node, pin, 'out'), await s.free()); await s.until('the list', () => s.has(H('.add'))); await pick(s, shelf, name); assert.equal(await s.count(H('.world > .n')), n + 1); };
/** In the page Code: these words are found, and others written over them. */
const write = async (s, old, now) => { await s.until('the code', () => s.has(H('.ixk .cm-content'))); assert.ok(await s.page.evaluate(o => { const v = document.querySelector('.helpbox .cm-content').cmTile.view, i = v.state.doc.toString().indexOf(o); if (i < 0) return false; v.dispatch({ selection: { anchor: i, head: i + o.length }, scrollIntoView: true }); v.focus(); return true; }, old), `no ${old} in the code`); await s.page.keyboard.type(now); };
const used = s => s.until('it is in use', async () => { const t = await s.text(H('.k-state')); return /[Ii]n use/.test(t ?? '') && !/[Nn]ot in use/.test(t); });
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
    ['Press A: the page Content opens. Pull count.mp4 onto Film 2 of the Timeline. It plays after the sea.', async s => { await s.key('a'); await s.until('the page Content', () => s.has(H('[data-key="file:assets/count.mp4"]'))); await carry(s, '[data-key="file:assets/count.mp4"]', await s.pin('Timeline', 'Film 2', 'in')); for (const f of ['waves', 'count', 'waves']) await s.until(`${f} on the wall`, async () => (await s.shows('Wall', 'Picture')).includes(f), 9000); assert.equal(await s.count(H('.world > .n[data-n]')), 6); }],
  ],
  lights: [
    ['Click the VideoFile. Choose waves.mp4 in the list of File. The lamps change too.', async s => { await s.click('VideoFile'); await s.file('waves.mp4'); for (const n of ['Left', 'Right', 'Wall']) await s.until(`waves on ${n}`, async () => /waves/.test(await s.shows(n, 'Picture'))); }],
    ['Click the strip Left. Set Width to 0.5: each lamp reads more of the film, and the light is calm.', async s => { await s.click('Left'); const band = () => s.page.evaluate(() => { const e = document.querySelector('.helpbox .insp .reads, .helpbox .insp [aria-label="First light"]')?.parentElement; return e?.innerHTML; }), was = await band(); assert.match(await s.set('Width', 0.5), /^0\.5/); assert.notEqual(await band(), was, 'the small picture does not show it'); }],
    ['Press Turn round, the button with two arrows. The strip Left is now upside down.', async s => { const y = n => s.page.evaluate(n => document.querySelector(`.helpbox .insp [aria-label="${n}"]`).style.top, n), a = [await y('First light'), await y('Last light')]; await s.a.click(H('.insp button[aria-label="Turn round"]')); await s.wait(150); assert.deepEqual([await y('Last light'), await y('First light')], a); assert.notEqual(a[0], a[1]); }],
    ['Pull a wire from Picture of the Timeline to an empty place. In Outputs choose LEDStrip.', async s => { const n = await s.count(H('.world > .n')); await s.drag(await s.pin('Timeline', 'Picture', 'out'), await s.free()); await s.until('the list', () => s.has(H('.add'))); await s.press('Outputs'); const p = await s.page.evaluate(() => { const e = [...document.querySelectorAll('.helpbox .add *')].find(e => e.children.length === 0 && e.textContent.trim() === 'LEDStrip' && e.getClientRects().length); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); assert.ok(p, 'no LEDStrip in the list'); await s.a.click(p); await s.wait(200); assert.equal(await s.count(H('.world > .n')), n + 1); assert.match(await s.shows('LEDStrip', 'Picture'), /waves/); }],
    ['The new strip has no output yet. In Output choose "+ new strip…": a third strip appears, with light.', async s => { const seen = await strips(s); await s.choose('Output', '+ new strip…'); await s.until('one strip more in the room', async () => await strips(s) === seen + 1); assert.equal(await s.count(H('.insp .problem')), 0); }],
  ],
  tracks: [
    ['Double-click the Timeline: its tracks open below. Click 6 on the ruler: the wall and the lamps go there.', async s => { await s.enter('Timeline'); assert.deepEqual(await s.page.evaluate(() => [...document.querySelectorAll('.helpbox .tl .lane-h b')].map(e => e.textContent)), ['Front', 'Back', 'Light']); await s.a.click(await ruler(s, 6)); await s.until('the head at 6', async () => { const x = await s.sec('Timeline'); return x > 5.9 && x < 7; }, 600); assert.match(await s.shows('Wall', 'Picture'), /count/); assert.ok(far(await s.shows('Lamps', 'Colour'), '#ff8a1f') > 40, 'the lamps do not go there'); }],
    ['Pull the image to the left, to 1 on the ruler. It comes earlier now.', async s => { const c = await clipAt(s, 'hills'), x = await ruler(s, 1), was = await ruler(s, 3); await s.drag([c.x + c.w / 2, c.y], [c.x + c.w / 2 + x[0] - was[0], c.y]); await s.until('the image at 1', async () => Math.abs((await clipAt(s, 'hills')).x - x[0]) < 3); await s.a.click(await ruler(s, 2)); await s.until('the image', async () => /hills/.test(await s.shows('Wall', 'Picture')), 600); }],
    ['Click the image. Set Length to 4 and Fade in to 2: it stays longer, and comes slowly.', async s => { const c = await clipAt(s, 'hills'); await s.a.click([c.x + c.w / 2, c.y]); assert.match(await s.set('Length', 4), /^4( s)?$/); assert.match(await s.set('Fade in', 2), /^2( s)?$/); assert.ok(Math.abs((await clipAt(s, 'hills')).w - 2 * c.w) < 4); await s.a.click(await ruler(s, 4)); await s.until('the image at 4', async () => /hills/.test(await s.shows('Wall', 'Picture')), 600); }],
    ['Click the key in the middle of the track Light and choose another Colour. The lamps show it.', async s => { const k = await s.page.evaluate(() => { const l = [...document.querySelectorAll('.helpbox .tl .lane.colour .key')].map(e => e.getBoundingClientRect()).sort((a, b) => a.x - b.x), r = l[1]; return [r.x + r.width / 2, r.y + r.height / 2]; }); await s.a.click(k); await s.colour('Colour', '#00ff00'); await s.a.click(await ruler(s, 4)); await s.until('green lamps', async () => far(await s.shows('Lamps', 'Colour'), '#00ff00') < 60, 600); }],
    ['Click 6 on the ruler. Press + Clip, then Image, then arrow.png. The arrow comes where the head was.', async s => { const n = await s.count(H('.tl .clip')); await s.a.click(await ruler(s, 6)); await s.press('+ Clip'); const x = await s.sec('Timeline'), pop = name => s.until(name, () => s.page.evaluate(t => { const e = [...document.querySelectorAll('.helpbox .pop button')].find(e => (e.querySelector('span') ?? e).textContent.trim() === t); const r = e?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2]; }, name)); await s.a.click(await pop('Image')); await s.a.click(await pop('arrow.png')); await s.until('one clip more', async () => await s.count(H('.tl .clip')) === n + 1); const c = await clipAt(s, 'arrow'), a = await ruler(s, 0), b = await ruler(s, 1); assert.ok(Math.abs((c.x - a[0]) / (b[0] - a[0]) - x) < 0.3, `at ${(c.x - a[0]) / (b[0] - a[0])}, the head at ${x}`); await s.until('the arrow on the wall', async () => /arrow/.test(await s.shows('Wall', 'Picture')), 9000); if (shots) await s.a.shot(path.join(shots, 'tracks-end.png')); assert.equal(await s.count(H('.insp .problem')), 0); }],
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
  scene3d: [
    ['Click the Box and set Size Y to 500. It is a tower now.', async s => { await s.click('Box'); assert.match(await s.set('Size Y', 500), /^500/); assert.match(await s.shows('Box', 'Size Y'), /500/); }],
    ['Click DirectionalLight and set X to -600. The shadow falls to the other side.', async s => { await s.click('DirectionalLight'); assert.match(await s.set('X', -600), /^[-−]600/); }],
    ['Click OrbitCamera and set Distance to 2500. You go away from it: the box is small.', async s => { await s.click('OrbitCamera'); assert.match(await s.set('Distance', 2500), /^2\D?500/); }],
    ['Pull a wire from Picture of the Renderer to an empty place. In Outputs choose Screen.', async s => { await onEmpty(s, 'Renderer', 'Picture', 'Outputs', 'Screen'); await s.id('Screen'); }],
    ['The new Screen has no output yet. In Output choose "+ new screen…": your scene is on a wall.', async s => { await s.choose('Output', '+ new screen…'); await s.until('no problem', async () => await s.count(H('.insp .problem')) === 0); }],
  ],
  many: [
    ['Click Shifts and set Width to 6. There are more hills in the wave.', async s => { await s.click('Shifts'); assert.match(await s.set('Width', 6), /^6/); }],
    ['Set Width to 0. No dot is later than the others: all go up and down together.', async s => { assert.match(await s.set('Width', 0), /^0/); }],
    ['Set Width to 2 again. Then click the LFO and set Speed to 1.', async s => { assert.match(await s.set('Width', 2), /^2/); await s.click('LFO'); assert.match(await s.set('Speed', 1), /^1/); }],
    ['Click Points. Set Size to 60, and set Shape to Square.', async s => { await s.click('Points'); assert.match(await s.set('Size', 60), /^60/); await s.choose('Shape', 'Square'); }],
    ['Pull a wire from Output of High to Size of Points. The dots that are low are large now.', async s => { const n = await wires(s); await s.drag(await s.pin('High', 'Output', 'out'), await s.pin('Points', 'Size', 'in')); await s.until('the wire', async () => await wires(s) === n + 1); assert.equal(await s.count(H('.insp .problem')), 0); }],
  ],
  each: [
    ['Hold Shift and click Soft, Place and Dot. Press Ctrl+Shift+G: now the frame ForEach is around them.', async s => { await s.click('Soft'); await s.page.keyboard.down('Shift'); for (const n of ['Place', 'Dot']) await s.click(n); await s.page.keyboard.up('Shift'); await s.key('G', 'Control', 'Shift'); await s.until('the frame', () => s.has(H('.n.fr'))); assert.equal(await s.count(H('.n.fr .n')), 3); await s.until('a run for each lane', async () => /^1 of 20/.test(await s.text(H('.runs .of')))); }],
    ['Pull a wire from Values of Goals to Input of ForEach. Each dot has its own goal now, and its own Damper.', async s => { const n = await wires(s); await s.drag(await s.pin('Goals', 'Values', 'out'), H('.n.fr > .r[data-pin="Input"] .s')); await s.until('the wire of Goals in the place of the other', async () => await wires(s) === n); assert.match(await s.says() ?? '', /one item for each run/); assert.equal(await s.count(H('.insp .problem')), 0); }],
    ['Press the arrow behind 1 of 20, in the head of the frame. The wires show the next dot.', async s => { await s.a.click(H('.runs [aria-label="The next run"]')); await s.until('the second run', async () => /^2 of 20/.test(await s.text(H('.runs .of')))); }],
    ['Click Soft and set Time to 3. You see one Damper here, but all twenty of them are slow now.', async s => { await s.a.click(H('.n.fr .n[data-n="soft"] > .h .nm')); assert.match(await s.set('Time', 3), /^3/); }],
    ['Click Lanes and set Count to 40. The longest list says how many runs there are.', async s => { await s.click('Lanes'); assert.match(await s.set('Count', 40), /^40/); await s.until('40 runs', async () => /of 40/.test(await s.text(H('.runs .of')))); }],
  ],
  points: [
    ['Click Scatter and set Count to 400. More trees come, and the old ones stay where they are.', async s => { await s.click('Scatter'); assert.match(await s.set('Count', 400), /^400/); }],
    ['Set Distance to 60. Now nothing stands too near to another thing.', async s => { assert.match(await s.set('Distance', 60), /^60/); }],
    ['Click CopyToPoints and set Random Size to 0.6. There are small ones and large ones.', async s => { await s.click('CopyToPoints'); assert.match(await s.set('Random Size', 0.6), /^0\.6/); }],
    ['Click Scatter and set Slope to 60. Only the top of the planet has trees.', async s => { await s.click('Scatter'); assert.match(await s.set('Slope', 60), /^60/); }],
    ['Click the Planet and set Radius to 350. Its points go with it.', async s => { await s.click('Planet'); assert.match(await s.set('Radius', 350), /^350/); assert.equal(await s.count(H('.insp .problem')), 0); }],
  ],
  swarm: [
    ['Click MovePoints and set Amount to 250. They fly farther away from their places.', async s => { await s.click('MovePoints'); assert.match(await s.set('Amount', 250), /^250/); }],
    ['Set Scale to 1500. Now those beside each other fly together, like birds.', async s => { assert.match(await s.set('Scale', 1500), /^1\D?500/); }],
    ['Set Speed to 3. They are quicker, and none of them jumps.', async s => { assert.match(await s.set('Speed', 3), /^3/); }],
    ['Set Move to Swirl. Each one goes around its own place.', async s => { await s.choose('Move', 'Swirl'); }],
    ['Click Scatter and set Count to 20000. It still runs well, because the graphics card moves them.', async s => { await s.click('Scatter'); assert.match(await s.set('Count', 20000), /^20\D?000/); assert.equal(await s.count(H('.insp .problem')), 0); }],
  ],
  shoal: [
    ['Click Flock and set Together to 0. Each one goes alone. Then set it to 1.', async s => { await s.click('Flock'); assert.match(await s.set('Together', 0), /^0/); assert.match(await s.set('Together', 1), /^1/); }],
    ['Set Same Way to 1. Now they turn like one body.', async s => { assert.match(await s.set('Same Way', 1), /^1/); }],
    ['Set Speed to 30. They nearly stand still, as fish do in the evening.', async s => { assert.match(await s.set('Speed', 30), /^30/); }],
    ['Set Speed to 400, and Length to 40. Now they hurry.', async s => { assert.match(await s.set('Speed', 400), /^400/); assert.match(await s.set('Length', 40), /^40/); }],
    ['Click the wire from TouchPlaces to Flock. Pull its end to Come To: they come to your finger.', async s => { const n = await wires(s), at = H(`.n[data-n="${await s.id('Flock')}"]`), ends = () => s.page.evaluate(() => [...document.querySelectorAll('.helpbox .hit[data-wire]')].map(e => JSON.parse(e.dataset.wire)).filter(w => w[0][0] === 'places').map(w => w[1][1]).join()); assert.equal(await ends(), 'Flee From'); await s.a.click(await s.wire('TouchPlaces', 'Flock')); await s.drag(await s.pin('Flock', 'Flee From', 'in'), `${at} > .h`, async () => { await s.rest(); await s.move(`${at} [data-side="in"][data-pin="Come To"] .s`); }); await s.until('the wire at Come To', async () => await ends() === 'Come To'); assert.equal(await wires(s), n); assert.equal(await s.count(H('.insp .problem')), 0); }],
  ],
  meadow: [
    ['Click MovePoints and set Return to 4. The way of your finger stays longer.', async s => { await s.click('MovePoints'); assert.match(await s.set('Return', 4), /^4/); }],
    ['Set Reach to 250. The finger makes more room.', async s => { assert.match(await s.set('Reach', 250), /^250/); }],
    ['Choose Push Away in Move, and set Amount to 100. Now the blades go to the side.', async s => { await s.choose('Move', 'Push Away'); assert.match(await s.set('Amount', 100), /^100/); }],
    ['Set Strength to -1. The blades come to the finger, as to a magnet.', async s => { assert.match(await s.set('Strength', -1), /^[-−]1/); }],
    ['Pull a wire from Angle of the Puck to Reach of Puck Push. Turn the puck: the ring grows.', async s => { const n = await wires(s); const at = H(`.n[data-n="${await s.id('Puck Push')}"]`); await s.drag(await s.pin('Puck', 'Angle', 'out'), `${at} > .h`, async () => { await s.rest(); await s.move(`${at} [data-side="in"][data-pin="Reach"] .s`); }); await s.until('the wire', async () => await wires(s) === n + 1); assert.equal(await s.count(H('.insp .problem')), 0); }],
  ],
  sheet: [
    ['Click the Text and write another word.', async s => { await s.click('Text'); await s.type(H('.insp [aria-label="Text"]'), 'MOON'); await s.click('Text'); await s.until('MOON', async () => /MOON/.test(await s.shows('Text', 'Text'))); }],
    ['Click GradientPaint and choose another To. The lower side of the sun has this colour.', async s => { await s.click('GradientPaint'); await s.colour('To', '#00ff00'); await s.until('green', async () => near(await s.shows('GradientPaint', 'To'), '#00ff00')); }],
    ['Click the Circle and set Radius to 400.', async s => { await s.click('Circle'); assert.match(await s.set('Radius', 400), /^400/); }],
    ['Pull a wire from Layer of the Text to Layers of the Renderer. Now the word is there two times.', async s => { const n = await wires(s); await s.drag(await s.pin('Text', 'Layer', 'out'), await s.pin('Renderer', 'Layers', 'in')); await s.until('the wire', async () => await wires(s) === n + 1); }],
    ['Click the wire from the Text to the Group and press Delete. The word stands still, the sun goes on.', async s => { const n = await wires(s); await s.a.click(await s.wire('Text', 'Group')); await s.key('Delete'); await s.until('one wire less', async () => await wires(s) === n - 1); }],
  ],
  chain: [
    ['Click Displace. Set X to 0, and set Y to 0: the rings are clean now. Then set both to 200.', async s => { await s.click('Displace'); for (const v of [0, 200]) for (const k of ['X', 'Y']) assert.equal(parseFloat(await s.set(k, v)), v); }],
    ['Click Blend and set Mode to Screen. Then set Fader to 1.', async s => { await s.click('Blend'); await s.choose('Mode', 'Screen'); assert.match(await s.set('Fader', 1), /^1/); }],
    ['Click the wire from Displace to Blend and press Delete. Pull a wire from Displace to an empty place above.', async s => { const n = await wires(s); await s.a.click(await s.wire('Displace', 'Blend')); await s.key('Delete'); await s.until('one wire less', async () => await wires(s) === n - 1); const box = await s.page.evaluate(n => { const r = document.querySelector(`.helpbox .n[data-n="${n}"]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y, r.width / 168]; }, await s.id('Blend')); await s.drag(await s.pin('Displace', 'Picture', 'out'), [box[0], box[1] - 260 * box[2]]); await s.until('the list', () => s.has(H('.add'))); }],
    ['In Pictures choose Kaleidoscope. Pull a wire from its Picture to Picture of Blend.', async s => { await pick(s, 'Pictures', 'Kaleidoscope'); const n = await wires(s); await s.drag(await s.pin('Kaleidoscope', 'Picture', 'out'), await s.pin('Blend', 'Picture', 'in')); await s.until('the wire', async () => await wires(s) === n + 1); }],
    ['Double-click the Shader: its code opens. Write 12.0 in the place of 6.0: there are more rings.', async s => { await s.enter('Shader'); await write(s, '6.0', '12.0'); await used(s); }],
  ],
  code: [
    ['Double-click ThreeJS. The page Code opens, with the picture beside it.', async s => { await s.enter('ThreeJS'); await s.until('the code', () => s.has(H('.ixk .cm-content'))); }],
    ['Find 0.8 in the code and write 1.6. The box goes higher.', async s => { await write(s, '0.8', '1.6'); await used(s); }],
    ['Press + beside Inputs, write High and press Enter. ThreeJS has a new input now.', async s => { await s.a.click(H('.ixk [aria-label="Add an input"]')); await s.page.keyboard.type('High'); await s.key('Enter'); await s.until('the pin', async () => await s.shows('ThreeJS', 'High') !== null); }],
    ['In the code, write inputs.High in the place of 1.6. The box stays in the middle: High is 0.', async s => { await write(s, '1.6', 'inputs.High'); await used(s); }],
    ['Click ThreeJS and set High to 1.2. The box goes up and down again.', async s => { await s.click('ThreeJS'); assert.match(await s.set('High', 1.2), /^1\.2/); assert.equal(await s.count(H('.insp .problem')), 0); }],
  ],
  // What the flower does then is seen in own-nodes.cjs: the demo runs no code.
  own: [
    ['Double-click ThreeJS. Press + beside Inputs, write Open and press Enter.', async s => { await s.enter('ThreeJS'); await s.until('the code', () => s.has(H('.ixk .cm-content'))); await s.a.click(H('.ixk [aria-label="Add an input"]')); await s.page.keyboard.type('Open'); await s.key('Enter'); await s.until('the pin', async () => await s.shows('ThreeJS', 'Open') !== null); }],
    ['In the code find open = 0.3 and write inputs.Open in the place of 0.3. The flower closes.', async s => { await write(s, 'open = 0.3', 'open = inputs.Open'); await used(s); }],
    ['Press Fit: you see all nodes. Pull a wire from Wave of the LFO to Open of ThreeJS. The flower opens and closes.', async s => { await s.press('Fit'); await s.wait(300); const n = await wires(s); await s.drag(await s.pin('LFO', 'Wave', 'out'), await s.pin('ThreeJS', 'Open', 'in')); await s.until('the wire', async () => await wires(s) === n + 1); const a = await s.shows('ThreeJS', 'Open'); await s.until('it moves', async () => await s.shows('ThreeJS', 'Open') !== a); }],
    ['Press + beside Outputs, write Light and press Enter. In the code, delete the // before out.', async s => { await s.a.click(H('.ixk [aria-label="Add an output"]')); await s.page.keyboard.type('Light'); await s.key('Enter'); await s.until('the output', () => s.pin('ThreeJS', 'Light', 'out').then(p => !!p, () => false)); await write(s, "// out('Light'", "out('Light'"); await used(s); }],
    ['Pull a wire from Light to Colour of the strip Answer. The flower makes its own light.', async s => { const n = await wires(s); await s.drag(await s.pin('ThreeJS', 'Light', 'out'), await s.pin('Answer', 'Colour', 'in')); await s.until('the wire', async () => await wires(s) === n + 1); }],
    ['Click ThreeJS and press Ctrl+G. It is a block now: you can use it again in other places.', async s => { const w = await wires(s); await s.click('ThreeJS'); await s.page.keyboard.down('Control'); await s.key('g'); await s.page.keyboard.up('Control'); await s.until('the block, with its wires', async () => await s.id('NewBlock').then(x => !!x, () => false) && await wires(s) === w); }],
  ],
  floor: [
    ['Click the wire to the Floor and press Delete. Pull a new one from Picture of TrackingPicture to the Floor.', async s => { const n = await wires(s); await s.a.click(await s.wire('TrackingPicture', 'Floor')); await s.key('Delete'); await s.until('one wire less', async () => await wires(s) === n - 1); await s.drag(await s.pin('TrackingPicture', 'Picture', 'out'), await s.pin('Floor', 'Picture', 'in')); await s.until('the wire again', async () => await wires(s) === n); }],
    ['Press on the small floor: one more person walks there, with a dot of their own.', async s => { await s.until('three walk about', async () => await bodies(s) === 3, 8000); const [x, y, w, h] = await onFloor(s); await s.page.mouse.click(x + w / 2, y + h * 0.9); await s.until('one more', async () => await bodies(s) >= 4); }],
    ['Click Left and set Width to 900. This side notices more now.', async s => { await s.click('Left'); assert.match(await s.set('Width', 900), /^900/); }],
    ['Pull the canvas left with the right mouse button. In the Story click the state Left. Choose another colour for "light".', async s => { { const c = await s.page.evaluate(() => { const r = document.querySelector('.helpbox .cv').getBoundingClientRect(); return [r.right - 30, r.top + 30]; }); await s.page.mouse.move(...c); await s.page.mouse.down({ button: 'right' }); await s.page.mouse.move(c[0] - 380, c[1], { steps: 5 }); await s.page.mouse.up({ button: 'right' }); await s.wait(200); } await state(s, 'Left'); await s.colour('light', '#00ff00'); const [x, y, w, h] = await onFloor(s); await s.page.mouse.click(x + w * 0.2, y + h * 0.5); await s.until('Left', async () => await s.lit() === 'Left', 12000); }],
    ['Press All away: after a few seconds the floor is empty, and the Story is in Nobody.', async s => { await s.page.evaluate(() => [...document.querySelectorAll('.helpbox .floor-tools button')].at(-1).scrollIntoView({ block: 'nearest' })); await s.press('All away'); await s.until('Nobody', async () => await s.lit() === 'Nobody', 12000); }],
    ['For a drawing of your own, add People. Pull its Points to a new Circle, and the Layer of that to the Renderer.', async s => { const n = await s.count(H('.world > .n')); await s.twice([140, 180]); await s.until('the list to add from', () => s.has(H('.add'))); await s.page.keyboard.type('People'); await s.key('Enter'); await s.until('People is there', async () => await s.count(H('.world > .n')) === n + 1); await s.drag(await s.pin('People', 'Points', 'out'), [280, 330]); await s.until('the list from the wire', () => s.has(H('.add'))); await pick(s, '2D', 'Circle'); await s.until('the Circle', async () => await s.count(H('.world > .n')) === n + 2); const w = await wires(s); await s.drag(await s.pin('Circle', 'Layer', 'out'), await s.pin('Renderer', 'Layers', 'in')); await s.until('the ring is in the picture', async () => await wires(s) === w + 1); }],
  ],
};
const back = async s => { const t = await s.page.evaluate(() => [...document.querySelectorAll('.helpbox button')].find(b => /^\W*Back$/.test(b.textContent.trim()))?.textContent.trim()); assert.ok(t, 'no button Back'); await s.press(t); await s.wait(200); };
const stateId = (s, name) => s.page.evaluate(n => [...document.querySelectorAll('.helpbox [data-state]')].find(e => e.querySelector('b')?.firstChild?.textContent === n)?.dataset.state, name);
/** How many stand on that floor. */
const bodies = s => s.count(H('.floor circle.body'));
/** Where the small floor of the page Controls is: x, y, width, height. */
const onFloor = s => s.page.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }, H('.floor'));
const state = async (s, name) => { const id = await stateId(s, name); assert.ok(id, `no state ${name}`); await s.a.click(H(`[data-state="${id}"] b`)); };
const arrow = async (s, text) => { const id = await s.page.evaluate(t => [...document.querySelectorAll('.helpbox [data-lb]')].find(e => e.textContent.trim().startsWith(t))?.dataset.lb, text); assert.ok(id, `no arrow "${text}"`); await s.a.click(H(`[data-lb="${id}"]`)); await s.wait(100); };
/** As a hand does: a tile of Content is taken, carried to a place that is in sight, and let go. The browser gives no drag of its own to a page that nobody sees. */
const carry = async (s, tile, to) => { const p = await s.at(to); assert.ok(await s.page.evaluate((from, to, p) => { const e = document.querySelector(`.helpbox ${from}`), t = document.elementFromPoint(...p), d = new DataTransfer(), ev = k => new DragEvent(k, { bubbles: true, cancelable: true, clientX: p[0], clientY: p[1], dataTransfer: d }); if (!t?.closest('.r')?.contains(document.querySelector(to))) return false; e.dispatchEvent(ev('dragstart')); t.dispatchEvent(ev('dragenter')); t.dispatchEvent(ev('dragover')); document.elementFromPoint(...p).dispatchEvent(ev('drop')); e.dispatchEvent(ev('dragend')); return true; }, tile, to, p), 'the place is not in sight'); await s.wait(200); };
/** On the ruler of the open Timeline, at this second. */
const ruler = async (s, sec) => { const p = await s.page.evaluate(n => { const e = [...document.querySelectorAll('.helpbox .tl-ruler i')].find(e => { const t = e.textContent.trim().replace(/ ?s$/, ''); return t.includes(':') ? t.split(':').reduce((a, b) => a * 60 + Number(b), 0) === n : Number(t) === n; }), r = e?.getBoundingClientRect(), y = document.querySelector('.helpbox .tl-ruler').getBoundingClientRect(); return r && [r.x, y.y + y.height / 2]; }, sec); assert.ok(p, `no ${sec} on the ruler: ${await s.page.evaluate(() => [...document.querySelectorAll('.helpbox .tl-ruler i')].map(e => e.textContent).join())}`); return p; };
/** A clip, by the words on it. `y`: where a hand takes it. */
const clipAt = async (s, name) => { const p = await s.page.evaluate(n => { const r = [...document.querySelectorAll('.helpbox .tl .clip')].find(e => e.title.includes(n))?.getBoundingClientRect(); return r && { x: r.x, y: r.y + r.height / 2, w: r.width }; }, name); assert.ok(p, `no clip ${name}`); return p; };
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

/** The table, and a finger that taps it where no puck lies. */
const glass = s => s.page.evaluate(() => { const r = document.querySelector('.helpbox .glass').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
const tap = async s => { const [x, y, w, h] = await glass(s); await s.page.mouse.click(x + w * 0.2, y + h * 0.25, { delay: 60 }); await s.wait(250); };
/** `tryThis` of a help, where it asks for more than to look or to use the puck. */
const TRY = {
  foreach: async s => { await s.click('Goals'); assert.match(await s.set('Width', 600), /^600/); await s.until('the runs', async () => /^1 of 20/.test(await s.text(H('.runs .of')))); },
  repeat: async s => { await s.click('Tail'); await s.set('Count', 20); await s.until('20 rounds', async () => /of 20/.test(await s.text(H('.runs .of')))); },
  'own:drawing': async s => { await s.click('Flower'); await s.choose('Shape', 'Line'); await s.until('Line', async () => /Line/.test(await s.shows('Flower', 'Shape') ?? '')); await s.enter('Flower'); await write(s, 'LEAVES = 14', 'LEAVES = 5'); await used(s); },
  'own:film': async s => { await s.click('VideoFile'); await s.file('embers.mp4'); await s.until('embers', async () => /embers/.test(await s.shows('Cards', 'Film') ?? '')); },
  'own:many': async s => { await s.click('Shifts'); assert.match(await s.set('Width', -4), /4/); },
  'own:block': async s => { await s.enter('Gold'); await s.click('Star'); assert.match(await s.set('Inside', 0.9), /^0\.9/); await back(s); },
  block: async s => { await s.enter('Slow'); await s.click('ValueToColour'); await s.colour('Colour 1', '#00ff00'); await back(s); for (const n of ['Left', 'Right']) await s.until(`green on ${n}`, async () => far(await s.shows(n, 'Colour') ?? '#000000', '#00ff00') < 60, 8000); },
  // ── how to make what no node does alone ──
  'how:chart': async s => { await s.click('Data'); await s.type(H('.insp [aria-label="List"]'), '9, 1, 9, 1'); await s.click('Data'); await s.until('four bars', async () => /4 items|9, 1, 9/.test(await s.shows('Data', 'Output'))); },
  // Both read where the walkers are straight from People. Nothing wrong is said by the node while they walk.
  'how:people-shader': async s => { await s.until('three walk about', async () => await s.shows('People', 'Count') === '3', 8000); await s.click('Shader'); assert.match(await s.set('Rings', 12), /^12/); },
  'how:people-shader-nearest': async s => { await s.until('three walk about', async () => await s.shows('People', 'Count') === '3', 8000); await s.click('Shader'); assert.match(await s.set('Radius', 200), /^200/); },
  'how:snow': async s => { await s.click('Across'); assert.match(await s.set('Count', 400), /^400/); },
  'how:slides': async s => { await s.enter('Timeline'); const c = await clipAt(s, 'arrow'); await s.drag([c.x + c.w / 2, c.y], [c.x + c.w, c.y]); await s.until('the arrow later', async () => (await clipAt(s, 'arrow')).x > c.x + 10); },
  'how:score': async s => { const said = () => s.shows('FormatText', 'Result'), sky = () => s.shows('Renderer', 'Background'), was = await sky(); for (let i = 1; i <= 5; i++) { await tap(s); await s.until(`${i} of 5`, async () => await said() === `${i} of 5`, 4000); } await s.until('warm', async () => await sky() !== was, 4000); await s.until('from the start', async () => await said() === '0 of 5' && await sky() === was, 6500); },
  'how:chance': async s => { const seen = new Set(); for (let i = 0; i < 12; i++) { await tap(s); await s.wait(350); seen.add(await s.shows('Fill', 'Colour')); } assert.equal(seen.size, 2, [...seen].join()); },
  'how:colour': async s => { const now = () => s.shows('FromHSL', 'Colour'), seen = new Set([await now()]), c = await s.page.evaluate(() => { const r = document.querySelector('.helpbox .ixp .puck.last').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), k = await knobAt(s), R = Math.hypot(k[0] - c[0], k[1] - c[1]), w = Math.atan2(k[1] - c[1], k[0] - c[0]), m = s.page.mouse; await m.move(...k); await m.down(); for (let i = 1; i < 40; i++) { await m.move(c[0] + R * Math.cos(w - i * 0.05), c[1] + R * Math.sin(w - i * 0.05)); await s.wait(25); seen.add(await now()); } await m.up(); assert.ok(seen.size > 10, [...seen].join()); await s.until('the lamps too', async () => near(await s.shows('Lamps', 'Colour'), await now())); },
  'how:land': async s => { await s.click('Land'); assert.match(await s.set('Height', 600), /^600/); },
  'artlux/scatter@1': async s => { await s.click('Scatter'); assert.match(await s.set('Count', 1000), /^1\D?000/); },
  'artlux/move-points@1': async s => { await s.click('MovePoints'); assert.match(await s.set('Amount', 70), /^70/); },
  // Nothing is drawn in the demo, so no hill is hit there: packages/ix-draw/test/crowd-real.cjs looks at that.
  'artlux/touch-places@1': async s => { await s.click('TouchPlaces'); await s.a.click(H('.insp details > summary')); await s.toggle('Enabled'); await s.until('it is off', () => s.has(H('.insp [role=switch][aria-label="Enabled"][aria-checked="false"]'))); },
  'artlux/copy-to-points@1': async s => { await s.click('CopyToPoints'); await s.toggle('Upright'); await s.until('it is on', () => s.has(H('.insp [role=switch][aria-label="Upright"][aria-checked="true"]'))); },
  // ── the small nodes ──
  'artlux/push-away@1': async s => { await s.click('PushAway'); const near = async () => await s.shows('PushAway', 'Points'); assert.match(await near(), /325|items/); assert.match(await s.set('Strength', -1), /^[-−]1/); },
  'artlux/sample-path@1': async s => { const l = new Set(await s.during('SamplePath', 'Angle', 1500)); assert.ok(l.size > 5, [...l].join()); await s.click('LFO'); assert.match(await s.set('Speed', 0.05), /^0\.05/); },
  'artlux/heading@1': async s => { await s.click('Heading'); await s.a.click(H('.insp details > summary')).catch(() => {}); assert.match(await s.set('Smooth', 1), /^1/); },
  'artlux/card@1': async s => { const title = () => s.page.evaluate(() => document.querySelector('.helpbox .ixp .thing.card')?.textContent ?? ''); await s.until('the card', async () => /hill/.test(await title())); await s.a.click(H('.ixp .thing.toggle')); await s.until('its other title', async () => /colline/.test(await title())); },
  'how:room': async s => { const at = () => s.shows('Puck', 'At'); assert.match(await at(), /^0, 0/, 'in the middle of the picture'); await s.wait(400); const [x, y, w, h] = await glass(s); /* Below its middle: so small, the handle that turns it lies over the rest. */ await s.drag([x + w / 2, y + h / 2 + 5], [x + w / 4, y + h / 2 + 5]); await s.until('it is elsewhere', async () => /^-4\d\d/.test(await at())); },
  'artlux/random@1': async s => { const seen = new Set(); for (let i = 0; i < 5; i++) { await tap(s); seen.add(await s.shows('FromHSL', 'Colour')); } assert.ok(seen.size >= 4, [...seen].join()); },
  'artlux/random-item@1': async s => { const l = []; for (let i = 0; i < 9; i++) { await tap(s); l.push(await s.shows('RandomItem', 'Value')); } assert.equal(new Set(l.slice(4, 9)).size, 5, `all five before one comes again: ${l}`); },
  'artlux/randomizer@1': async s => { const now = () => s.page.evaluate(() => document.querySelector('.helpbox .n[data-n="cards"] .r.o[data-pin="Index"]').textContent), node = await s.id('Randomizer'); assert.ok(node); await tap(s); assert.match(await now(), /5 items/); },
  'artlux/and@1': async s => { for (let i = 0; i < 2; i++) await tap(s); assert.equal(await s.shows('AND', 'Output'), 'off'); await tap(s); await s.until('on', async () => await s.shows('AND', 'Output') === 'on'); },
  'artlux/counter@1': async s => { for (let i = 0; i < 5; i++) await tap(s); assert.equal(await s.shows('Counter', 'Value'), '4'); await s.click('Counter'); await s.choose('Mode', 'Wrap'); await tap(s); await s.until('from the start', async () => await s.shows('Counter', 'Value') === '0'); },
  'artlux/mono-flop@1': async s => { await tap(s); assert.equal(await s.shows('MonoFlop', 'On'), 'on'); await s.until('off', async () => await s.shows('MonoFlop', 'On') === 'off', 3000); await s.click('MonoFlop'); assert.match(await s.set('Seconds', 0.5), /^0\.5/); },
  'artlux/sample-hold@1': async s => { const was = await s.shows('S+H', 'Output'); await s.wait(700); await tap(s); const is = await s.shows('S+H', 'Output'); assert.notEqual(is, was); await s.wait(500); assert.equal(await s.shows('S+H', 'Output'), is); },
  'artlux/format-text@1': async s => { await tap(s); assert.equal(await s.shows('FormatText', 'Result'), '1 of 7 found'); await s.click('FormatText'); await s.type(H('.insp [aria-label="Text"]'), '{A} stones'); await s.until('other words', async () => await s.shows('FormatText', 'Result') === '1 stones'); },
  'artlux/people@1': async s => { await s.until('three walk about', async () => await s.shows('People', 'Count') === '3', 8000); const r = await s.page.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }, H('.floor')), [x, y] = [r[0] + r[2] / 2, r[1] + r[3] * 0.9]; await s.page.mouse.click(x, y); await s.until('one more', async () => /^[45]$/.test(await s.shows('People', 'Count') ?? '')); await s.page.mouse.move(x, y); await s.page.mouse.down(); await s.page.mouse.move(x - r[2] / 4, y, { steps: 5 }); await s.page.mouse.up(); await new Promise(r => setTimeout(r, 1500)); },
  'artlux/drag@1': async s => { const [x, y, w, h] = await glass(s), m = s.page.mouse, at = (a, b) => [x + w / 2 + a * h / 1000, y + h / 2 + b * h / 1000]; await m.move(...at(-560, 0)); await m.down(); await s.until('taken', async () => await s.shows('Drag', 'Which') === '1'); await m.move(...at(-30, -20), { steps: 8 }); await m.up();
    // It clicked in: 85, 40 is on a disc in the middle of the ring, and beside one that lies where the finger left it. Another disc first, or Which would say nothing.
    await s.wait(100); await m.move(...at(-560, -280)); await m.down(); await s.until('the first disc', async () => await s.shows('Drag', 'Which') === '0'); await m.up(); await s.wait(100); await m.move(...at(85, 40)); await m.down(); await s.until('in the ring', async () => await s.shows('Drag', 'Which') === '1'); await m.up(); },
  'artlux/qr-code@1': async s => { const seen = await s.during('QRCode', 'Text', 11000); for (const w of ['map', 'music']) assert.ok(seen.some(x => x?.endsWith(`/${w}`) || x?.includes(w)), `${w}: ${[...new Set(seen)]}`); },
  'artlux/table-file@1': async s => { await s.click('Planets'); await s.type(H('.insp [aria-label="Sort By"]'), 'Diameter'); const seen = (await s.during('Planets', 'Diameter', 11000)).map(v => Number(String(v).replace(/[^\d.]/g, ''))), l = seen.filter((x, i) => x !== seen[i - 1]), low = l.indexOf(Math.min(...l)); assert.ok(l.length >= 8, `each planet: ${l}`); assert.ok(l.slice(low, low + 8).every((x, i, a) => !i || x > a[i - 1]) || l.slice(0, low).every((x, i, a) => !i || x > a[i - 1]), `they grow: ${l}`); },
  'artlux/local-time@1': async s => { const d = new Date(), two = n => String(n).padStart(2, '0'); await s.until('the day of today', async () => (await s.shows('LocalTime', 'Date'))?.includes(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`)); },
  'artlux/picture-folder@1': async s => { const seen = new Set(await s.during('Day', 'Name', 11000)); for (const w of ['1 night', '3 noon', '5 rain']) assert.ok([...seen].some(x => x?.includes(w)), `${w}: ${[...seen]}`); await s.click('Day'); await s.type(H('.insp [aria-label="By Name"]'), '4 evening'); await s.wait(300); const l = new Set(await s.during('Day', 'Name', 3000)); assert.ok(l.size === 1 && [...l][0]?.includes('4 evening'), `it stays: ${[...l]}`); },
  'artlux/hit-zone@1': async s => { const [x, y, w, h] = await glass(s), m = s.page.mouse; await m.move(x + w * 400 / 1660, y + h / 2); await m.down(); await s.until('inside', async () => await s.shows('HitZone', 'Inside') === 'on'); await m.move(x + w * 0.75, y + h * 0.8, { steps: 6 }); await s.until('outside', async () => await s.shows('HitZone', 'Inside') === 'off'); await m.up(); },
  'artlux/choose@1': async s => { const seen = await s.during('Wall', 'Picture', 9000), l = seen.filter((x, i) => x !== seen[i - 1]); assert.ok(l.length >= 3, `another film at each turn: ${l}`); },
  'artlux/lerp@1': async s => { await s.click('Lerp'); await s.colour('B', '#00ff00'); await s.until('green', async () => far(await s.shows('Lerp', 'Result'), '#00ff00') < 60, 6000); },
  'artlux/round@1': async s => { await s.click('Round'); await s.set('Step', 90); assert.ok((await s.during('Round', 'Output', 1500)).every(v => Number(v) % 90 === 0)); },
  'artlux/glide@1': async s => { await s.click('Glide'); await s.set('Seconds', 4); const seen = (await s.during('Glide', 'Value', 6000)).map(Number); assert.ok(new Set(seen).size > 5 && seen.every((x, i) => !i || Math.abs(x - seen[i - 1]) < 900), `no jump: ${seen}`); },
  'artlux/keys@1': async s => { const low = async () => Math.min(...(await s.during('Height', 'Value', 3500)).map(Number)); assert.ok(await low() < -250); await s.click('Height'); await s.type(H('.insp [aria-label="Values"]'), '0, 60, -200, 0, 0'); /* What was read just before is still the old jump. */ await s.during('Height', 'Value', 600); const now = await low(); assert.ok(now >= -200, `${now}`); },
  'artlux/wanderer@1': async s => { await s.click('Wanderer'); await s.set('Count', 60); await s.until('many', async () => /^60/.test(await s.shows('Wanderer', 'Points'))); },
  'artlux/io-box@1': async s => { const f = H('.n[data-n="speed"] .io .num'), p = await s.at(f); await s.drag(p, [p[0] + 60, p[1]]); await s.until('faster', async () => Number(await s.shows('Speed', 'Output')) > 0.3); assert.match(await s.shows('Look', 'Input'), /^[01]/); },
  'artlux/channel@1': async s => { await s.a.click(await s.wire('LFO', 'Channel')); await s.page.keyboard.press('Delete'); await s.wait(300); const v = await s.shows('Near', 'Colour'); assert.notEqual(v, '–'); await s.wait(500); assert.equal(await s.shows('Near', 'Colour'), v); assert.equal(await s.shows('Far', 'Colour'), v); },
  'artlux/threshold@1': async s => { await s.click('Threshold'); assert.match(await s.set('Limit', 0.8), /^0\.8/); },
  'artlux/timeline@1': async s => { await s.enter('Timeline'); const c = await clipAt(s, 'hills'); await s.drag([c.x + c.w / 2, c.y], [c.x + c.w / 2 - c.w, c.y]); await s.until('the image earlier', async () => (await clipAt(s, 'hills')).x < c.x - c.w / 2); await s.a.click(await ruler(s, 2)); await s.until('the image on the wall', async () => /hills/.test(await s.shows('Wall', 'Picture')), 600); },
  // Nobody sends in the demo: the film below is seen, and a name that is not there leaves it so.
  'artlux/ndi-receiver@1': async s => { const lit = async () => Number(await s.shows('Lamps', 'Colour')) > 0.9 || near(await s.shows('Lamps', 'Colour'), '#ffffff'); await s.until('the turn of the live clip', lit, 9000); assert.match(await s.shows('Wall', 'Picture'), /waves/); await s.click('NDIReceiver'); await s.type(H('.insp [aria-label="Source"]'), 'STAGE (Camera 1)'); await s.until('it is named', async () => /STAGE/.test(await s.shows('NDIReceiver', 'Picture'))); },
  'artlux/spout-receiver@1': async s => { assert.match(await s.shows('Wall', 'Picture'), /embers/); await s.click('SpoutReceiver'); await s.type(H('.insp [aria-label="Source"]'), 'vvvv'); await s.until('it is named', async () => /vvvv/.test(await s.shows('SpoutReceiver', 'Picture'))); },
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
    const show = async (what, sel) => { await fresh(); await a.click('.rail .learn'); await a.page.evaluate(x => document.querySelector(x)?.scrollIntoView({ block: 'nearest' }), sel); await a.click(sel); await a.wait(600); assert.ok(await a.has(H('.insp')), `${what}: the Details are not open`); };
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
    for (const [use, f] of Object.entries(TRY)) { if (only.length && !only.includes(use)) continue; await one(`help of ${use}`, async () => { await show(use, `[data-help="${use}"]`); await f(s); if (shots) await a.shot(path.join(shots, `${use.replace(/\W+/g, '-')}.png`)); }); }
    // Snow is no node, but whoever looks for it finds how it is made: in the node browser, and in Learn.
    if (!only.length || only.includes('search')) await one('search', async () => {
      await fresh(); await a.key('Tab'); if (!await a.has('.add')) { const [x, y] = await a.page.evaluate(() => { const c = document.querySelector('.cv'), r = c.getBoundingClientRect(); for (let y = r.bottom - 40; y > r.top; y -= 20) for (let x = r.left + 30; x < r.right; x += 20) if (document.elementFromPoint(x, y) === c) return [x, y]; return [r.x + 20, r.y + 20]; }); await a.page.mouse.click(x, y, { clickCount: 2 }); }
      await s.until('the node browser', () => a.has('.add input')); await a.page.keyboard.type('snow'); await s.until('Snow', () => a.has('.add [data-how="how:snow"]')); if (shots) await a.shot(path.join(shots, 'search-snow.png'));
      await a.click('.add [data-how="how:snow"]'); await s.until('its help', async () => /Help: Snow/.test(await a.text('.help-head b'))); assert.equal(await a.has('.add'), false); if (shots) { await a.wait(800); await a.shot(path.join(shots, 'help-snow.png')); }
      await a.button('All help', '.helpbox'); await a.click('.help-head input'); await a.page.keyboard.type('chart'); await s.until('only what fits', async () => await a.count('[data-help]') < 5 && await a.has('[data-help="how:chart"]')); if (shots) await a.shot(path.join(shots, 'learn-chart.png'));
      await a.key('Escape'); assert.ok(await a.count('[data-help]') > 100, 'all again'); await a.key('Escape'); assert.equal(await a.has('.helpbox'), false);
    });
  } finally { await b.stop(); }
  console.log(`${done} done, ${bad.length} not`); process.exitCode = bad.length ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
