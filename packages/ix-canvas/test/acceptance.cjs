// A second, independent walk: real mouse and keyboard, and after each gesture the DOCUMENT is read, not the picture:
// the expected edit, one step to undo, undo gives the same document, redo too, and the running visit goes on.
// `node test/acceptance.cjs`. IX_SHOTS=<folder> pictures of failures; IX_PKG=<a copy of this package>; IX_ONLY=a,b; IX_SIZES=1440x900.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { pathToFileURL } = require('node:url');
const puppeteer = require('puppeteer-core');
// The places of the rail: Canvas, Tree, Puck UI, Logic, Channels, Table, Outputs.
const CHANNELS = 4;
const root = path.join(__dirname, '../../..'), pkg = process.env.IX_PKG || path.join(__dirname, '..'), shots = process.env.IX_SHOTS;
let PORT = Number(process.env.IX_PORT || 0); const began = Date.now();
const only = process.env.IX_ONLY?.split(','), SIZES = (process.env.IX_SIZES || '1440x900,1366x768').split(',').map(s => s.split('x').map(Number));
const wait = ms => new Promise(r => setTimeout(r, ms));
const chrome = () => [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
const stable = v => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x));
const faults = [], notes = new Set();

const head = id => `[data-n="${id}"] > .h .nm`, state = id => `[data-n="logic"] [data-state="${id}"]`, arrow = id => `[data-lb="${id}"]`, field = n => `.insp [aria-label="${n}"]`;
const out = (n, p) => `.r.o[data-node="${n}"][data-pin="${p}"] .s`, into = (n, p) => `.r.i[data-node="${n}"][data-pin="${p}"] .s`;

function hands(page) {
  const m = page.mouse, k = page.keyboard;
  const at = async (sel, i = 0) => {
    if (Array.isArray(sel)) return sel;
    const r = await page.evaluate((s, i) => { const e = [...document.querySelectorAll(s)].at(i); if (!e) return null; if (e.closest('.insp,.found,.rows,.page,.cards')) e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel, i);
    if (!r) throw new Error(`there is no ${sel}`);
    return r;
  };
  const a = {
    page, at,
    get: f => page.evaluate(`(${f})(window.demo.project, window.demo)`),
    doc: () => page.evaluate(() => window.demo.project),
    past: () => page.evaluate(() => window.demo.history.past.length),
    visit: () => page.evaluate(() => { const v = window.demo.sim.play.visit; return { now: v.now, m: Object.fromEntries(Object.entries(v.machines).map(([k, x]) => [k, `${x.at}@${x.since}`])), r: Object.fromEntries(Object.values(v.runs).map(r => [r.id, `${r.node}@${r.since}`])), c: v.channels, p: [1, 2].map(i => v.pucks[i]?.channels ?? null) }; }),
    count: s => page.evaluate(s => document.querySelectorAll(s).length, s),
    text: s => page.evaluate(s => document.querySelector(s)?.textContent ?? null, s),
    click: async (sel, i) => { await m.click(...await at(sel, i)); await wait(40); },
    twice: async sel => { await m.click(...await at(sel), { count: 2 }); await wait(60); },
    key: async (name, ...mods) => { for (const x of mods) await k.down(x); await k.press(name); for (const x of mods.reverse()) await k.up(x); await wait(40); },
    clip: async what => { await k.down('Control'); await k.press(what === 'copy' ? 'c' : what === 'cut' ? 'x' : 'v', { commands: [what] }); await k.up('Control'); await wait(60); },
    drag: async (from, to, mid) => { const p = await at(from), q = await at(to); await m.move(...p); await m.down(); await m.move((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, { steps: 3 }); await m.move(...q, { steps: 3 }); if (mid) await mid(); await m.up(); await wait(60); },
    type: async (sel, text) => { await m.click(...await at(sel), { count: 3 }); await k.press('Backspace'); await k.type(text); await k.press('Enter'); await wait(60); },
    button: async (text, inside = '.ixc') => { const p = await page.evaluate((t, s) => { const e = [...document.querySelectorAll(`${s} button`)].find(b => (b.textContent.trim() === t || b.title === t) && b.getClientRects().length); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, text, inside); if (!p) throw new Error(`there is no button "${text}"`); await m.click(...p); await wait(60); },
    /** A list, with the keyboard: the first letter of the wanted line, as an author types it. */
    choose: async (sel, value) => {
      const how = await page.evaluate((s, v) => { const e = document.querySelector(s); if (!e) return null; e.focus(); const o = [...e.options], to = o.findIndex(x => x.value === v), from = e.selectedIndex, c = o[to]?.text[0]?.toLowerCase(); if (to < 0) return { none: o.map(x => x.value) };
        const next = [...o.keys()].map(i => (from + 1 + i) % o.length).find(i => o[i].text[0]?.toLowerCase() === c); return { d: to - from, c: next === to && /[a-z0-9]/.test(c) ? c : null }; }, sel, value);
      if (!how) throw new Error(`there is no list ${sel}`);
      if (how.none) throw new Error(`${sel} has no ${value}: ${how.none}`);
      if (how.c) await k.press(how.c);
      if ((await page.$eval(sel, e => e.value).catch(() => value)) !== value) await page.select(sel, value);
      await wait(1050); // the type-ahead of a list forgets its letters after a second
    },
    /** The keys go back to the canvas as they do for an author: a click on an empty part of the bar. */
    away: async () => { await m.click(...await at('.top > .sp')); await wait(30); },
    fit: async () => { await a.button('Fit', '.top'); },
    empty: async () => { const p = await page.evaluate(() => { const c = document.querySelector('.cv'), r = c.getBoundingClientRect(); for (let y = r.bottom - 40; y > r.top + 30; y -= 14) for (let x = r.left + 40; x < r.right - 40; x += 16) if ([[0, 0], [16, 0], [0, 16], [-16, 0], [0, -16]].every(([p, q]) => document.elementFromPoint(x + p, y + q) === c)) return [x, y]; return null; }); if (!p) throw new Error('no empty place'); return p; },
    zoom: () => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.world')).transform).a),
    cam: () => page.evaluate(() => document.querySelector('.world').style.transform),
  };
  return a;
}

/** The visit must go on: what it was in, since when, and the values hands gave it. */
function disturbed(x, y) {
  const bad = [];
  if (!(y.now > x.now)) bad.push('the visit stands still');
  for (const part of ['m', 'r']) for (const key of Object.keys(x[part])) if (key in y[part] && x[part][key] !== y[part][key]) bad.push(`${part === 'm' ? 'machine' : 'run'} ${key}: ${x[part][key]} became ${y[part][key]}`);
  for (const [key, v] of Object.entries(x.c)) if (key in y.c && stable(v) !== stable(y.c[key])) bad.push(`channel ${key}: ${stable(v)} became ${stable(y.c[key])}`);
  return bad;
}

async function run(browser, url, w, h, profile) {
  const size = `${w}x${h}`, page = await browser.newPage(), errors = [], a = hands(page);
  let name = '';
  page.on('console', x => { if (x.type() === 'error') errors.push(x.text()); });
  page.on('pageerror', e => errors.push(`thrown: ${e.message}`));
  await page.setViewport({ width: w, height: h });
  const fail = async what => { const file = `${size}-${name}-${faults.length}.png`; if (shots) await page.screenshot({ path: path.join(shots, file) }); faults.push(`${size} ${name}: ${what}${shots ? ` [${file}]` : ''}`); };
  const ok = async (cond, what) => { if (!cond) await fail(what); return cond; };
  const same = (x, y, what) => ok(stable(x) === stable(y), `${what}: ${stable(x).slice(0, 160)} ≠ ${stable(y).slice(0, 160)}`);
  const fresh = async () => { await page.setViewport({ width: w, height: h }); await page.goto(url, { waitUntil: 'load' }); await page.waitForSelector('.ixc .n'); await page.evaluate(() => document.fonts.ready); await wait(120); await a.fit(); await wait(60); };
  /** One gesture: the expected edit, exactly one step, undo and redo give the same documents, the visit goes on. */
  const edit = async (what, gesture, expect) => {
    const before = await a.doc(), n = await a.past();
    await gesture();
    const after = await a.doc();
    if (!(await ok(stable(before) !== stable(after), `${what}: the document did not change (toast: ${await a.text('.toast')})`))) return false;
    if (expect) { let r; try { r = expect(after, before); } catch (e) { r = e.message; } await ok(r === true, `${what}: not the expected edit (${r})`); }
    const steps = (await a.past()) - n;
    await ok(steps === 1, `${what}: ${steps} steps to undo, not 1`);
    await a.away();
    const v = await a.visit();
    for (let i = 0; i < Math.max(1, steps); i++) await a.key('z', 'Control');
    await same(await a.doc(), before, `${what}: undo`);
    for (let i = 0; i < Math.max(1, steps); i++) await a.key('y', 'Control');
    await same(await a.doc(), after, `${what}: redo`);
    const bad = disturbed(v, await a.visit());
    await ok(!bad.length, `${what}: undo disturbed the visit: ${bad.join('; ')}`);
    return true;
  };
  const nothing = async (what, gesture) => { const before = await a.doc(), n = await a.past(); await gesture(); await same(await a.doc(), before, `${what}: the document changed`); await ok((await a.past()) === n, `${what}: a step to undo appeared`); };
  const step = async (title, f) => {
    if (only && !only.includes(title)) return;
    name = title; errors.length = 0;
    const t = Date.now();
    try { await fresh(); await f(); } catch (e) { await fail(`could not be done: ${e.message.split('\n')[0]}`); await page.mouse.up().catch(() => {}); }
    await ok(!errors.length, `console: ${errors.slice(0, 2).join(' | ').slice(0, 250)}`);
    if (process.env.IX_TIMES) console.log(size, title, Date.now() - t);
  };
  const wires = p => p.root.wires.map(x => `${x.from.join('.')}>${x.to.join('.')}`).sort();
  const logic = p => p.root.nodes.logic.machine;

  await step('second-puck', async () => {
    // Put down by a click, then slid up so that all its buttons are on the table.
    await a.click('.sim .puck', 1); await wait(300);
    const two = await a.at('.sim .puck', 1), t = await a.at('.sim .table');
    await a.drag(two, [two[0], t[1]]); await wait(300);
    const both = () => page.evaluate(() => { const v = window.demo.sim.play.visit, runs = Object.values(v.runs).filter(r => r.puck !== undefined); return runs.sort((x, y) => x.puck - y.puck).map(r => ({ puck: r.puck, at: v.machines[`${r.id}/pages`]?.at })); });
    await same(await both(), [{ puck: 1, at: 'm' }, { puck: 2, at: 'm' }], 'two pucks, two runs');
    const light = await page.evaluate(() => [...document.querySelectorAll('.sim .ui')].map(u => { const r = [...u.querySelectorAll('button')].find(b => b.textContent === 'Light').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
    await nothing('a press of puck 2', () => a.click(light[1]));
    await wait(200);
    await same((await both()).map(x => x.at), ['m', 'l'], 'only the pages of puck 2 turn');
    const p = await a.at(head('quiz'));
    await edit('an edit with two pucks', () => a.drag(p, [p[0], p[1] + 50]));
    await same((await both()).map(x => x.at), ['m', 'l'], 'both pucks stay where they were');
  });

  await step('cut', async () => {
    await a.click(head('switch'));
    const gone = p => !p.root.nodes.switch && !p.root.wires.some(x => x.from[0] === 'switch' || x.to[0] === 'switch') || 'the node or its wires stay';
    await edit('cut', () => a.clip('cut'), gone);
    await edit('paste what was cut', () => a.clip('paste'), (p, b) => Object.keys(p.root.nodes).length === Object.keys(b.root.nodes).length + 1 || 'no node came back');
  });

  await step('move-state', async () => {
    const p = await a.at(state('quiz')), z = await a.zoom(), from = logic(await a.doc()).states.quiz.at;
    await edit('a state is moved', () => a.drag([p[0] - 8, p[1]], [p[0] - 8 + 40 * z, p[1] + 80 * z]), x => { const at = logic(x).states.quiz.at; return (Math.abs(at[0] - from[0] - 40) <= 8 && Math.abs(at[1] - from[1] - 80) <= 8) || `it is at ${at}, from ${from}`; });
  });

  await step('reorder-arrows', async () => {
    await a.click(arrow('a1'));
    await edit('look at it later', () => a.button('Look at it later', '.insp'), p => logic(p).arrows.map(x => x.id).join() === 'a2,a1,a3,a4,a5' || logic(p).arrows.map(x => x.id).join());
    await a.click(state('rest'));
    await edit('the arrow up in the state', () => a.button('Look at it earlier', '.insp'), p => logic(p).arrows.map(x => x.id).join() === 'a1,a2,a3,a4,a5' || logic(p).arrows.map(x => x.id).join());
  });

  await step('remove-state', async () => {
    const p = await a.at(state('quiz'));
    await a.click([p[0] - 8, p[1]]);
    await edit('a state goes with its arrows', () => a.key('Delete'), x => !logic(x).states.quiz && logic(x).arrows.map(y => y.id).join() === 'a1,a2' || `${Object.keys(logic(x).states)} / ${logic(x).arrows.map(y => y.id)}`);
    const r = await a.at(state('rest'));
    await a.click([r[0] - 8, r[1]]);
    await nothing('the first state is kept', () => a.key('Delete'));
  });

  await step('remove-wired-node', async () => {
    await a.click(head('switch'));
    await edit('a node with wires', () => a.key('Delete'), p => !p.root.nodes.switch && wires(p).every(x => !x.includes('switch.')) || wires(p).join(' '));
    await a.click(head('logic'));
    await edit('the Automata with its wires', () => a.key('Backspace'), p => !p.root.nodes.logic && wires(p).every(x => !x.includes('logic.')) || wires(p).join(' '));
  });

  await step('wires', async () => {
    await edit('a value input takes the new wire', () => a.drag(out('sea', 'Film'), into('day', 'Film 1')), (p, b) => wires(p).filter(x => x.endsWith('>day.Film 1')).join() === 'sea.Film>day.Film 1' && p.root.wires.length === b.root.wires.length || wires(p).filter(x => x.includes('day.')).join(' '));
    const e = await a.empty();
    await a.twice(e); await page.keyboard.type('timeline'); await wait(80); await a.key('Enter');
    const tl = await a.get((p, d) => Object.keys(p.root.nodes).find(i => p.root.nodes[i].use.includes('timeline')));
    await a.fit();
    await edit('an event input takes one more', () => a.drag(out(tl, 'Finished'), into('logic', 'start')), p => wires(p).filter(x => x.endsWith('>logic.start')).length === 2 || wires(p).filter(x => x.includes('logic.start')).join(' '));
    const before = wires(await a.doc());
    await nothing('a wire pulled and put back', async () => { await a.drag(into('wall', 'Picture'), into('wall', 'Picture'), null); });
    await same(wires(await a.doc()), before, 'same wires');
  });

  await step('rename-node-state', async () => {
    const w0 = wires(await a.doc());
    await a.click(head('switch'));
    await edit('a node is renamed', () => a.type(field('Name'), 'Chooser'), p => p.root.nodes.switch.name === 'Chooser' && stable(wires(p)) === stable(w0) || 'name or wires');
    const s = await a.at(state('day'));
    await a.click([s[0] - 8, s[1]]);
    await edit('a state is renamed', () => a.type(field('Name'), 'Noon'), (p, b) => logic(p).states.day.name === 'Noon' && stable(logic(p).arrows) === stable(logic(b).arrows) || 'name or arrows');
    await a.click(head('day'));
    await edit('a part is renamed by its node', () => a.type(field('Name'), 'Pebbles'), p => (p.root.nodes.day.name === 'Pebbles' || p.blocks.stones.name === 'Pebbles') && stable(wires(p)) === stable(w0) || 'name or wires');
  });

  await step('rename-word', async () => {
    await a.click(head('logic'));
    await edit('a word is renamed', () => a.type('.insp input[aria-label="Word"]', 'begin'), (p, b) => {
      const words = logic(p).arrows.filter(x => x.when.word === 'begin').length;
      return words === 2 && p.root.wires.length === b.root.wires.length && wires(p).includes('puck.Start>logic.begin') || `${words} arrows, ${wires(p).filter(x => x.includes('logic.')).join(' ')}`;
    });
  });

  await step('rename-pin', async () => {
    await a.twice(head('eve'));
    await a.click(head('in'));
    const count = p => [p.root.wires.length, p.blocks.stones.graph.wires.length].join();
    await edit('an input of a block is renamed', () => a.type('.insp input[aria-label="Name of the pin"]', 'First film'), (p, b) =>
      p.blocks.stones.inputs[0].name === 'First film' && count(p) === count(b) && ['dunes.Film>day.First film', 'forest.Film>eve.First film'].every(x => wires(p).includes(x)) && p.blocks.stones.graph.wires.some(x => x.from.join('.') === 'in.First film') || `${count(b)} to ${count(p)}; ${wires(p).filter(x => x.includes('Film')).join(' ')}`);
    await a.click(head('out'));
    await edit('an output of a block is renamed', () => a.type('.insp input[aria-label="Name of the pin"]', 'Table scene'), (p, b) => p.blocks.stones.outputs[0].name === 'Table scene' && count(p) === count(b) || `${count(b)} to ${count(p)}; ${p.blocks.stones.outputs.map(x => x.name)}`);
  });

  const channelBy = (p, n) => Object.values(p.channels).find(c => c.name === n);
  const make = async (nm, kind) => { await a.button('+ New channel', '.page'); await a.type(field('Name'), nm); if (kind) await a.choose(field('Kind'), kind); };

  await step('fields', async () => {
    await a.click('.rail button', CHANNELS);
    await make('t/words', 'text');
    await edit('a text field', () => a.type(field('First value'), 'bonjour à tous'), p => channelBy(p, 't/words').start === 'bonjour à tous' || channelBy(p, 't/words').start);
    await make('t/place', 'point');
    await edit('a point typed', async () => { await a.twice(field('First value x')); await page.keyboard.type('12,5'); await a.key('Enter'); }, p => channelBy(p, 't/place').start.x === 12.5 || stable(channelBy(p, 't/place').start));
    await edit('a point dragged', async () => { const q = await a.at(field('First value y')); await a.drag(q, [q[0] + 60, q[1]]); }, p => channelBy(p, 't/place').start.y > 0 && channelBy(p, 't/place').start.x === 12.5 || stable(channelBy(p, 't/place').start));
    await make('t/tint', 'colour');
    // The picker of the system cannot be driven: what it tells the page is played instead.
    const pick = hex => page.$eval(field('First value'), (e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); }, hex);
    await edit('a colour is picked', async () => { await pick('#ff0000'); await wait(40); }, p => channelBy(p, 't/tint').start.r === 1 && channelBy(p, 't/tint').start.g === 0 || stable(channelBy(p, 't/tint').start));
    await a.away(); const n = await a.past();
    await pick('#00ff00'); await wait(40); await a.away(); await a.click('.chr[data-channel] .name', 0); await a.click('.chr .name', -2);
    await pick('#0000ff'); await wait(40);
    await ok((await a.past()) - n === 2, `two colours picked one after the other are ${(await a.past()) - n} steps to undo, not 2`);
  });

  await step('puck-channel', async () => {
    await a.click('.rail button', CHANNELS);
    await make('p/level');
    const id = await a.get(p => Object.keys(p.channels).find(i => p.channels[i].name === 'p/level'));
    await edit('a channel belongs to a puck', () => a.choose(field('Belongs to'), 'puck'), p => p.channels[id].of === 'puck' || p.channels[id].of);
    await a.away();
    await nothing('its value turned by hand is not an edit', async () => { const q = await a.at(`.chr[data-channel="${id}"] .num`); await a.drag(q, [q[0] + 60, q[1]]); });
    await wait(120);
    const v = (await a.visit()).p[0]?.[id];
    await ok(typeof v === 'number' && v !== 0.5, `puck 1 did not get the value (${v})`);
    await a.click(`.chr[data-channel="${id}"] .name`);
    await edit('its first value', async () => { await a.twice(field('First value')); await page.keyboard.type('0.25'); await a.key('Enter'); }, p => p.channels[id].start === 0.25 || p.channels[id].start);
    await ok((await a.visit()).p[0]?.[id] === v, 'undo changed the value of the puck');
    await a.click('.sim .puck', 0); for (const end = Date.now() + 30_000; await page.evaluate(() => Object.values(window.demo.sim.play.visit.pucks).some(p => p?.here)) && Date.now() < end;) await wait(50);
    await nothing('with no puck nothing is changed', async () => { const q = await a.at(`.chr[data-channel="${id}"] .num`); await a.drag(q, [q[0] + 30, q[1]]); });
    await ok(/none is on the table/.test((await a.text('.toast')) ?? ''), `no puck, and nothing is said (${await a.text('.toast')})`);
  });

  await step('limits', async () => {
    await a.click('.rail button', CHANNELS);
    await a.click('.chr[data-channel="speed"] .name');
    await edit('the highest', () => a.type(field('Highest'), '10'), p => p.channels.speed.max === 10 || p.channels.speed.max);
    await edit('the lowest, with a comma', () => a.type(field('Lowest'), '0,25'), p => p.channels.speed.min === 0.25 || p.channels.speed.min);
    await a.away();
    const q = await a.at('.chr[data-channel="speed"] .num');
    await a.drag(q, [q[0] + 900, q[1]]); await wait(150);
    await ok((await a.visit()).c.speed === 10, `a hand passes the highest: ${(await a.visit()).c.speed}`);
    await a.drag(q, [q[0] - 900, q[1]]); await wait(150);
    await ok((await a.visit()).c.speed === 0.25, `a hand passes the lowest: ${(await a.visit()).c.speed}`);
    await a.click('.chr[data-channel="speed"] .name');
    await nothing('a highest under the lowest is refused', () => a.type(field('Highest'), '0.1'));
    await nothing('letters are no limit', () => a.type(field('Highest'), 'abc'));
    await same(await page.$eval(field('Highest'), e => e.value), '10', 'the field shows the real limit again');
    await edit('a limit taken away', () => a.type(field('Highest'), ''), p => p.channels.speed.max === undefined || p.channels.speed.max);
  });

  await step('two-lines', async () => {
    await a.click(arrow('a2'));
    await edit('a first line', () => a.button('+ Condition', '.insp'), p => logic(p).arrows[1].if.all.length === 1 || stable(logic(p).arrows[1].if));
    await edit('a second line', () => a.button('+ Condition', '.insp'), p => logic(p).arrows[1].if.all.length === 2 || stable(logic(p).arrows[1].if));
    await edit('and becomes or', () => a.choose(field('And, or'), 'or'), p => logic(p).arrows[1].if.any?.length === 2 || stable(logic(p).arrows[1].if));
    await edit('one line goes', () => a.button('Remove', '.insp .line'), p => (logic(p).arrows[1].if.any ?? logic(p).arrows[1].if.all).length === 1 || stable(logic(p).arrows[1].if));
  });

  await step('block-twice', async () => {
    await a.twice(head('eve'));
    const num = '[data-n="tl"] .num';
    await edit('a setting inside one copy', async () => { const q = await a.at(num); await a.drag(q, [q[0] + 70, q[1]]); }, p => p.blocks.stones.graph.nodes.tl.set.Length > 10000 || p.blocks.stones.graph.nodes.tl.set.Length);
    const v = await a.text(num);
    await a.away(); await a.key('Escape'); await a.fit(); await a.twice(head('day'));
    await same(await a.text(num), v, 'the other copy shows the same');
    await a.key('Escape'); await a.fit();
    await same(await a.get(p => [p.root.nodes.day.use, p.root.nodes.eve.use]), ['block:stones', 'block:stones'], 'still one part');
  });

  await step('three-levels', async () => {
    const d = await a.at(state('day'));
    await a.click([d[0] - 8, d[1]]);
    await edit('its own states', () => a.button('Give it its own states', '.insp'), p => !!logic(p).states.day.inside || 'none');
    await a.button('Enter', '.insp');
    await a.click('[data-state="s1"] > span');
    await edit('states inside those', () => a.button('Give it its own states', '.insp'), p => !!logic(p).states.day.inside.states.s1.inside || 'none');
    await a.button('Enter', '.insp');
    await same(await a.text('.crumbs'), 'Autumn table›Logic›Day›State 1↑ Back', 'three levels down');
    const e = await a.empty();
    await edit('a state on the third level', () => a.twice(e), p => Object.keys(logic(p).states.day.inside.states.s1.inside.states).length === 3 || 'no state');
    for (let i = 0; i < 3; i++) await a.key('Escape');
    await same(await a.text('.crumbs'), 'Autumn table', 'back after three Escapes');
    // Undo from above what was made three levels down, then look again.
    for (let i = await a.past(); i > 0; i--) await a.key('z', 'Control');
    await ok(!logic(await a.doc()).states.day.inside, 'undo from above did not take the inside away');
  });

  await step('one-level-up', async () => {
    const chosen = () => page.evaluate(() => [...document.querySelectorAll('.st.sel, .world > .n.sel')].map(e => e.dataset.state ?? e.dataset.n));
    /** One way back: the crumbs lose exactly their last name, what one was in is selected, and nothing is edited. */
    const back = async (how, gesture, crumbs, sel) => {
      await nothing(how, gesture);
      await same(await a.text('.crumbs'), crumbs.includes('›') ? `${crumbs}↑ Back` : crumbs, `${how}: not one level up`);
      await same(await chosen(), [sel], `${how}: what one was in is not selected`);
    };
    // States inside states.
    const d = await a.at(state('day'));
    await a.click([d[0] - 8, d[1]]); await a.button('Give it its own states', '.insp'); await a.button('Enter', '.insp');
    await a.click('[data-state="s1"] > span'); await a.button('Give it its own states', '.insp'); await a.button('Enter', '.insp');
    await back('Escape out of states in states', () => a.key('Escape'), 'Autumn table›Logic›Day', 's1');
    await back('Escape out of the states of a state', () => a.key('Escape'), 'Autumn table›Logic', 'day');
    await back('Escape out of an Automata', () => a.key('Escape'), 'Autumn table', 'logic');
    // A block, its Automata, a state of it.
    await a.fit(); await a.twice(head('quiz')); await a.twice(head('au')); await a.click('[data-state="ok"] .x');
    await same(await a.text('.crumbs'), 'Autumn table›Quiz›QuizLogic›Right↑ Back', 'three levels into a block');
    await back('Back out of a state', () => a.click('.crumbs .x[title="Back (Esc)"]'), 'Autumn table›Quiz›QuizLogic', 'ok');
    await back('Escape out of the Automata of a block', () => a.key('Escape'), 'Autumn table›Quiz', 'au');
    await back('Back out of a block', () => a.click('.crumbs .x[title="Back (Esc)"]'), 'Autumn table', 'quiz');
  });

  await step('wire-pulled-off', async () => {
    for (const [what, input, wire] of [['a picture wire', into('wall', 'Picture'), 'switch.Left>wall.Picture'], ['an event wire', into('logic', 'start'), 'puck.Start>logic.start']]) {
      await a.fit();
      const e = await a.empty();
      await edit(`${what} pulled off its input and let go over nothing`, () => a.drag(input, e), (p, b) => !wires(p).includes(wire) && stable(wires(p)) === stable(wires(b).filter(x => x !== wire)) && stable(p.root.nodes) === stable(b.root.nodes) || wires(p).join(' '));
      await ok((await a.count('.add, .wiring')) === 0, `${what} pulled off: something of the drag stays, or a search opens`);
    }
  });

  await step('gone-under-the-view', async () => {
    const d = await a.at(state('day'));
    await a.click([d[0] - 8, d[1]]); await a.button('Give it its own states', '.insp'); await a.button('Enter', '.insp');
    await a.away(); await a.key('z', 'Control');
    await same(await a.text('.crumbs'), 'Autumn table›Logic↑ Back', 'undo of the place one stands in');
  });

  await step('typing-keys', async () => {
    await a.click(head('switch'));
    await a.key('ArrowDown');
    await a.click(field('Name'));
    await nothing('Ctrl+Z while typing', async () => { await page.keyboard.type('xyz'); await a.key('z', 'Control'); await a.key('z', 'Control'); await a.key('z', 'Control'); await a.key('z', 'Control'); });
    await nothing('Delete and Backspace while typing', async () => { await a.key('Home'); await a.key('Delete'); await a.key('End'); await a.key('Backspace'); });
    await nothing('the letters of the shortcuts while typing', async () => { await page.keyboard.type('fsltci'); await a.key('a', 'Control'); await a.key('d', 'Control'); await a.key('g', 'Control'); });
    await ok((await a.count('.pane')) === 1 && !(await a.count('.tree')), 'a letter typed in a field acted on the canvas');
    await nothing('Escape gives the text up', () => a.key('Escape'));
    await ok((await a.count('[data-n="switch"].sel')) === 1, 'Escape in a field also dropped the selection');
  });

  await step('keys-after-a-list', async () => {
    await a.click(head('puck'));
    await a.choose(field('Which puck'), '1');
    await a.key('z', 'Control');
    if ((await a.past()) === 1) notes.add('Ctrl+Z right after choosing in a list does nothing: the list still has the keys');
  });

  // ── Escape in the middle of a drag, and after it nothing at all ──
  const escaped = async (what, from, to) => {
    const p = await a.at(from), before = await a.doc(), n = await a.past(), crumbs = await a.text('.crumbs'), cam = await a.cam();
    await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move(...to(p), { steps: 4 }); await wait(30);
    await a.key('Escape');
    await page.mouse.move(to(p)[0] + 30, to(p)[1] + 20, { steps: 3 });
    await page.mouse.up(); await wait(60);
    await ok(stable(await a.doc()) === stable(before) && (await a.past()) === n, `Escape during ${what}: the document changed all the same (${(await a.past()) - n} step)`);
    await same(await a.text('.crumbs'), crumbs, `Escape during ${what}: one left the place`);
    await same(await a.cam(), cam, `Escape during ${what}: the view moved`);
    await ok((await a.count('.ghost, .drop, .land, .carry, .panning, .wiring')) === 0 && await page.evaluate(() => [...document.querySelectorAll('.n')].every(e => !e.style.translate)), `Escape during ${what}: something of the drag stays on the page`);
    for (let i = (await a.past()) - n; i > 0; i--) await a.key('z', 'Control');
  };
  const by = (x, y) => p => [p[0] + x, p[1] + y];
  await step('escape-drags', async () => {
    await escaped('a node drag', head('quiz'), by(10, 60));
    await escaped('a state drag', `${state('quiz')} > span`, by(20, 50));
    await escaped('a new wire', out('sea', 'Film'), by(150, 40));
    await escaped('a wire pulled off', into('wall', 'Picture'), by(-90, 90));
    await escaped('a new arrow', `${state('quiz')} .tr`, by(20, -90));
    await escaped('a pan', await a.empty(), by(-80, -40));
    await page.keyboard.down('Shift'); await escaped('a frame', await a.empty(), by(-160, -120)); await page.keyboard.up('Shift');
    await a.key('c');
    await escaped('a carried channel', '.chc[data-channel="speed"] .grip', p => [p[0] + 40, p[1] - 200]);
  });
  await step('escape-number', async () => {
    await a.twice(head('eve'));
    await escaped('a number drag', '[data-n="tl"] .num', by(80, 0));
  });

  await step('up-outside', async () => {
    for (const [what, sel] of [['a node', head('quiz')], ['a state', `${state('quiz')} > span`], ['a wire', out('sea', 'Film')]]) {
      const p = await a.at(sel);
      await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move(p[0] + 30, p[1] + 30, { steps: 3 }); await page.mouse.move(-60, -60, { steps: 4 }); await page.mouse.up(); await wait(80);
      const after = await a.doc(), n = await a.past();
      await page.mouse.move(p[0] + 100, p[1] - 50, { steps: 5 }); await wait(60);
      await same(await a.doc(), after, `${what}: it still follows the mouse after being let go outside`);
      await ok((await a.count('.ghost, .drop, .land, .wiring, .add')) === 0 && await page.evaluate(() => [...document.querySelectorAll('.n')].every(e => !e.style.translate) && !document.querySelector('.over > path.lit')?.getAttribute('d')), `${what} let go outside: the drag stays on the page`);
      await ok(n <= 1, `${what}: ${n} steps`);
      if (n) { await a.key('z', 'Control'); await a.fit(); }
    }
  });

  await step('zoom-limits', async () => {
    for (const [dir, limit] of [[-600, 2.5], [600, 0.15]]) {
      await a.fit();
      const p = await a.at(head('quiz'));
      await page.mouse.move(...p);
      for (let i = 0; i < 25; i++) await page.mouse.wheel({ deltaY: dir });
      await wait(100);
      await ok(Math.abs((await a.zoom()) - limit) < 0.001, `zoom stops at ${await a.zoom()}, not ${limit}`);
      const q = await a.at(head('quiz')), from = await a.get(p => p.root.nodes.quiz.at), d = dir < 0 ? [-100, 40] : [-30, 18]; // away from the Automata: dropped on it, a block becomes a state
      await edit(`a node moved at zoom ${limit}`, () => a.drag(q, [q[0] + d[0], q[1] + d[1]]), x => { const at = x.root.nodes.quiz.at; return (Math.abs(at[0] - from[0] - d[0] / limit) <= 8 && Math.abs(at[1] - from[1] - d[1] / limit) <= 8) || `moved ${[at[0] - from[0], at[1] - from[1]]}, the hand ${[d[0] / limit, d[1] / limit]}`; });
      for (let i = await a.past(); i > 0; i--) await a.key('z', 'Control');
    }
  });

  await step('resize-drag', async () => {
    const p = await a.at(head('quiz'));
    await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move(p[0] + 20, p[1] + 30, { steps: 3 });
    await page.setViewport({ width: w - 260, height: h - 140 }); await wait(200);
    const to = [p[0] + 40, p[1] + 50];
    await page.mouse.move(...to, { steps: 3 }); await wait(40);
    const under = await a.at(head('quiz'));
    await page.mouse.up(); await wait(80);
    const rest = await a.at(head('quiz')), z = await a.zoom(), off = Math.hypot(rest[0] - under[0], rest[1] - under[1]);
    await ok(off <= 8 * z + 2, `the window resized during a drag: the node jumps ${off.toFixed(0)} px when let go`);
    const held = Math.hypot(under[0] - to[0], under[1] - to[1]);
    await ok(held <= 24, `the window resized during a drag: the node is ${held.toFixed(0)} px away from the hand that holds it`);
    await ok((await a.past()) === 1, `${await a.past()} steps`);
    await ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page scrolls');
  });

  await step('separate-gestures', async () => {
    await a.click(head('quiz')); await a.key('ArrowDown'); await a.key('ArrowDown');
    await a.click(head('switch')); await a.key('ArrowRight');
    let n = await a.past();
    const q = await a.get(p => p.root.nodes.quiz.at);
    await a.key('z', 'Control');
    await ok(stable(await a.get(p => p.root.nodes.quiz.at)) === stable(q) && n >= 2, `arrow keys on one node then on another are ${n} step: one Undo moves both back`);
    await a.fit(); await a.twice(head('eve'));
    const num = '[data-n="tl"] .num';
    await a.away(); for (let i = await a.past(); i > 0; i--) await a.key('z', 'Control');
    const drag = async () => { const r = await a.at(num); await a.drag(r, [r[0] + 40, r[1]]); };
    n = await a.past(); await drag(); await drag();
    await ok((await a.past()) - n === 2, `two drags of one number are ${(await a.past()) - n} steps`);
    await a.away(); await a.key('Escape'); await a.click('.rail button', CHANNELS);
    n = await a.past();
    for (const id of ['speed', 'screen']) { await a.click(`.chr[data-channel="${id}"] .name`); await (await page.$(field('First value'))).focus(); await a.key('ArrowUp'); }
    await ok((await a.past()) - n === 2, `the arrow keys on the first value of one channel then of another are ${(await a.past()) - n} step`);
  });

  if (w === SIZES[0][0]) await step('random', () => random(a, page, ok, profile));
  await page.close();
}

/** 300 gestures from one seed. The document must stay one that the file format gives back, and undo must lead home. */
async function random(a, page, ok) {
  let seed = Number(process.env.IX_SEED || 20261224);
  const rnd = n => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n); };
  const m = page.mouse, k = page.keyboard, start = await a.doc(), seen = {};
  /** A thing on the page that the pointer can reach. */
  const some = async css => { const l = await page.evaluate(css => [...document.querySelectorAll(css)].map(e => { const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, t = document.elementFromPoint(x, y); return r.width && t && (e === t || e.contains(t)) ? [x, y] : null; }).filter(Boolean), css); return l.length ? l[rnd(l.length)] : null; };
  const drag = async (p, q, esc) => { await m.move(...p); await m.down(); await m.move(...q, { steps: 3 }); if (esc) await k.press('Escape'); await m.up(); };
  const near = p => [p[0] + rnd(240) - 120, p[1] + rnd(200) - 100];
  const size = page.viewport(), where = () => [10 + rnd(size.width - 20), 50 + rnd(size.height - 70)];
  const keys = async (key, ...mods) => { for (const x of mods) await k.down(x); await k.press(key); for (const x of mods) await k.up(x); };
  const kinds = {
    node: async () => { const p = await some('.world > .n > .h .nm'); if (p) await drag(p, near(p), rnd(6) === 0); },
    state: async () => { const p = await some('.st > span'); if (p) await drag(p, near(p), rnd(6) === 0); },
    wire: async () => { const p = await some('.r.o .s, .r.i .s'), q = rnd(4) ? await some('.r.i .s, .r.o .s, .r.new .s, .lb') : where(); if (p && q) await drag(p, q, rnd(8) === 0); if (await a.count('.add')) { if (rnd(2)) await k.press('Enter'); else await k.press('Escape'); } },
    arrow: async () => { const p = await some('.st .tr'), q = rnd(3) ? await some('.st > span') : p && near(p); if (p && q) await drag(p, q, rnd(8) === 0); },
    pick: async () => { const p = await some('.world > .n > .h .nm, .st > span, .lb, .chip, .fold, .go-to, .card .st'); if (p) await m.click(...p); },
    remove: async () => keys(rnd(2) ? 'Delete' : 'Backspace'),
    add: async () => { const p = await some('.cv'); if (!p) return; await m.click(...near(p), { count: 2 }); if (await a.count('.add')) { await k.type(['damp', 'screen', 'lfo', 'automata', 'new block', 'switch', 'timeline', 'multi'][rnd(8)]); await wait(20); await k.press('Enter'); } },
    button: async () => { const p = await some('.insp button, .insp input[type=checkbox], .page button, .chc button'); if (p) await m.click(...p); },
    field: async () => { const p = await some('.insp input:not([type]), .insp .num'); if (!p) return; await m.click(...p, { count: 3 }); await k.type(['a', '3', 'Zed', 'finished', '', '-1', 'é/ü', 'toString', '__proto__', 'start'][rnd(10)]); await k.press(rnd(5) ? 'Enter' : 'Escape'); },
    list: async () => { const v = await page.evaluate(n => { const l = [...document.querySelectorAll('.insp select')]; if (!l.length) return null; const e = l[n % l.length]; e.dataset.r = '1'; return [...e.options][n % e.options.length].value; }, rnd(1000)); if (v !== null) { await page.select('select[data-r]', v); await page.evaluate(() => document.querySelector('select[data-r]')?.removeAttribute('data-r')); } },
    number: async () => { const p = await some('.num'); if (p) await drag(p, [p[0] + rnd(200) - 100, p[1]]); },
    history: async () => { await a.away(); for (let i = rnd(4); i >= 0; i--) await keys(rnd(3) ? 'z' : 'y', 'Control'); },
    clip: async () => { await a.clip(['copy', 'cut', 'paste', 'paste'][rnd(4)]); },
    command: async () => { await keys(['d', 'g', 'a'][rnd(3)], 'Control'); },
    view: async () => { const key = ['f', 's', 't', 'c', 'l', 'i', 'Escape', 'Escape', 'Enter', 'Tab', 'ArrowUp', 'ArrowLeft'][rnd(12)]; await a.away(); await k.press(key); if (await a.count('.add')) await k.press('Escape'); },
    wheel: async () => { const p = await some('.cv'); if (p) { await m.move(...p); await m.wheel({ deltaY: rnd(2) ? 150 : -150 }); } },
  };
  const names = Object.keys(kinds), weight = [...names, 'node', 'wire', 'wire', 'pick', 'pick', 'history', 'button', 'add'], trail = [];
  const sane = () => page.evaluate(() => { const d = window.demo; return { past: d.history.past.length, now: d.sim.play.visit.now }; });
  for (let i = 0; i < 300; i++) {
    const kind = weight[rnd(weight.length)];
    trail.push(kind); seen[kind] = 1;
    try { await kinds[kind](); } catch (e) { await ok(false, `gesture ${i} (${kind}): ${e.message.split('\n')[0]}`); await m.up().catch(() => {}); }
    if (i % 25 === 24) {
      // A canvas that is lost (empty view) would make the rest of the run worth nothing.
      if (!(await a.count('.ixc'))) { await ok(false, `gesture ${i}: the canvas is gone; last: ${trail.slice(-8)}`); return; }
      await k.press('Escape'); await k.press('Escape'); await a.away(); if (!(await a.count('.cv'))) await a.click('.rail button', 0); await a.fit();
    }
  }
  await wait(200);
  const end = await a.doc(), s = await sane();
  await wait(80);
  await ok((await sane()).now > s.now, 'the piece stopped running');
  const P = await import(pathToFileURL(path.join(root, 'packages/ix-project/src/index.ts'))), C = await import(pathToFileURL(path.join(root, 'packages/ix-contracts/src/index.ts')));
  const problems = P.checkProject(end, C.libraryPins), opened = P.openProject(P.saveProject(end));
  if (await ok(opened.ok, `the project cannot be opened again after 300 gestures: ${opened.reason}`)) {
    const differ = (x, y, at, out) => { if (stable(x) === stable(y)) return out; if (x && y && typeof x === 'object' && typeof y === 'object') for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) differ(x[k], y[k], `${at}.${k}`, out); else out.push(`${at}: ${stable(x)} became ${stable(y)}`); return out; };
    // The file sorts the wires: their order never changes a result (build.md §4).
    const unordered = x => (Array.isArray(x) ? x.map(unordered) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'wires' ? [...v].sort((p, q) => (stable(p) < stable(q) ? -1 : 1)) : unordered(v)])) : x);
    const d = differ(unordered(end), unordered(opened.project), 'project', []);
    await ok(!d.length, `save and open give another project: ${d.slice(0, 5).join('; ')}`);
    await ok(stable(P.checkProject(opened.project, C.libraryPins)) === stable(problems), 'checkProject answers otherwise after save and open');
  }
  console.log(`  random: ${s.past} steps to undo at the end, ${Object.keys(end.root.nodes).length} nodes, ${problems.filter(p => p.level === 'error').length} errors of the check`);
  await a.away();
  let n = 0;
  while (await page.evaluate(() => window.demo.history.past.length) && n < 260) { await keys('z', 'Control'); n++; }
  await wait(100);
  if (n < 200) await ok(stable(await a.doc()) === stable(start), `after ${n} undos the first document is not back`);
  for (let i = 0; i < n; i++) await keys('y', 'Control');
  await wait(150);
  await ok(stable(await a.doc()) === stable(end), 'all undone and redone: another document');
}

(async () => {
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-accept-'));
  const { createServer } = await import(pathToFileURL(require.resolve('vite', { paths: [root] }).replace(/index\.cjs$/, 'dist/node/index.js')));
  while (!PORT || [5199, 5217, 6454, 41870].includes(PORT)) PORT = await new Promise((ok, no) => { const s = require('node:net').createServer().on('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
  const server = await createServer({ configFile: path.join(pkg, 'vite.config.ts'), cacheDir: path.join(temp, 'vite'), logLevel: 'error', server: { port: PORT, strictPort: true, hmr: false, watch: null, fs: { allow: [root] } } });
  const browsers = [];
  try {
    await server.listen();
    const url = `http://127.0.0.1:${PORT}/`;
    const open = async i => { const b = await puppeteer.launch({ executablePath: chrome(), headless: true, userDataDir: path.join(temp, `p${i}`), args: ['--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] }); browsers.push(b); return b; };
    // Once alone first: the server prepares the modules.
    const warm = await (await open(9)).newPage(); await warm.goto(url); await warm.waitForSelector('.ixc .n', { timeout: 60000 }); await warm.close();
    await Promise.all(SIZES.map(async ([w, h], i) => run(await open(i), url, w, h)));
  } finally {
    for (const b of browsers) await b.close().catch(() => {});
    await server.close();
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  for (const n of notes) console.log(`note: ${n}`);
  for (const f of faults) console.log(`FAIL ${f}`);
  console.log(`${faults.length ? 'BAD' : 'ok '} ${faults.length} faults, ${((Date.now() - began) / 1000).toFixed(0)} s`);
  process.exitCode = faults.length ? 1 : 0;
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
