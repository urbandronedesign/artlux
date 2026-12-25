// Any order of paste, buttons, typing and changes from elsewhere, on a node with wires. Two things must never happen, whatever comes next:
// a wire or a typed value goes and no question on the page has named it; a text goes that nobody has left on purpose.
// `node test/random.cjs [seeds] [steps] [first seed]`. A failure says the seed and the last steps.
const { start, open, wait } = require('./browser.cjs');

/** Runs inside the page. */
async function play({ seed, steps, glsl }) {
  let x = seed * 7919 + 1; const rnd = n => { x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff; return Math.floor(x / 65536) % n; }, any = l => l[rnd(l.length)], sleep = ms => new Promise(f => setTimeout(f, ms));
  const d = window.demo, $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)], F = '```', log = [], count = {}; let token = 0;
  const NAMES = ['Size', 'Scale', 'Tint', 'Far', 'Turn'], some = () => NAMES.filter(() => rnd(3) === 0), S = c => (glsl ? { Code: c } : c);
  const code = tag => { const has = some(); if (glsl) return `${has.map(n => `uniform float ${n}; // 1, 0 to 9\n`).join('')}// ${tag}\nvoid main() { fragColour = vec4(${['0.5', ...has].join(' * ')}); }\n`; const outs = some().map(n => `O${n}`); return `/* pins ${JSON.stringify({ ...(rnd(4) === 0 && { space: any(['3D', '2D', 'Table']) }), inputs: has.map(name => ({ name, kind: 'number', value: 1 })), ...(rnd(2) && { outputs: outs.map(name => ({ name, kind: 'number' })) }) })} */\nexport default function make({ THREE }) {\n  // ${tag}\n  return { layer() { return { group: new THREE.Group() }; } };\n}\n`; };
  const lang = glsl ? 'glsl' : 'js', bare = c => c.replace(/^\/\* pins.*\n/, ''), hurt = c => c.replace(glsl ? '0.5' : 'Group()', glsl ? '(0.5' : 'Group('), short = c => c.replace(glsl ? 'void main() {' : 'return {', m => `// ... the rest as before\n${m}`);
  const WEB = tag => `import * as THREE from 'three';\nconst scene = new THREE.Scene(); // ${tag}\nconst camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);\nconst renderer = new THREE.WebGLRenderer();\ndocument.body.appendChild(renderer.domElement);\nfunction animate() {\n  requestAnimationFrame(animate);\n  renderer.render(scene, camera);\n}\nanimate();\n`;
  /** The pins that the node has, as ends of wires. */
  const ends = s => { if (glsl) return [...s.Code.matchAll(/^\s*uniform\s+\w+\s+(\w+)\s*;/gm)].map(m => `input ${m[1]}`); const j = s.Pins ? JSON.parse(s.Pins) : {}; return [...(j.inputs ?? []).map(p => `input ${p.name}`), ...(j.outputs ?? []).map(p => `output ${p.name}`), ...(j.events ?? []).map(n => `output ${n}`), s.Space === 'Table' ? 'output Entity' : 'output Picture']; };
  const view = () => $('.cm-content')?.cmTile?.view, text = () => view()?.state.doc.toString() ?? '', click = b => { b.click(); return true; }, button = (t, q = '.ixk') => $$(`${q} button`).filter(b => !b.disabled && t.test(b.textContent.trim()));
  /** D: written by the author. E: written into an answer. A: from an answer or from elsewhere. */
  const mark = own => `${own ? ($('.k-open') ? 'E' : 'D') : 'A'}${++token}x`;
  const paste = t => { const c = new DataTransfer(); c.setData('text/plain', t); $('.cm-content').dispatchEvent(new ClipboardEvent('paste', { clipboardData: c, bubbles: true, cancelable: true })); };
  const elsewhere = c => { d.outside(c); }, key = (k, o) => $('.cm-content').dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k === 'Enter' ? 'Enter' : '', keyCode: k === 'Enter' ? 13 : 0, bubbles: true, cancelable: true, ...o }));
  const acts = {
    pasteOne: () => paste(`Here:\n${F}${lang}\n${code(mark())}${F}\n`), pasteHurt: () => paste(`${F}${lang}\n${hurt(code(mark()))}${F}\n`), pasteShort: () => paste(`${F}${lang}\n${short(code(mark()))}${F}\n`),
    pasteMore: () => paste(`Before:\n${F}${lang}\n${code(mark())}${F}\nAfter:\n${F}${lang}\n${(rnd(2) ? short : c => c)(code(mark()))}${F}\n`), pasteWeb: () => (glsl ? false : paste(WEB(mark()))), pastePart: () => paste(`const a${mark()} = 1;\n`),
    type: () => { const v = view(); if (!v || v.state.readOnly) return false; const n = v.state.doc.line(1 + rnd(v.state.doc.lines)); v.dispatch({ changes: { from: n.to, insert: `${rnd(4) ? '' : ' ('} // ${mark(true)}` }, userEvent: 'input.type' }); },
    rename: () => { const v = view(); if (!v || v.state.readOnly) return false; const m = /uniform float (\w+)|"name":"(\w+)"/.exec(text()); if (!m) return false; const at = m.index + m[0].length - (m[2] ? 1 : 0); v.dispatch({ changes: { from: at, insert: 'z' }, userEvent: 'input.type' }); },
    mend: () => { const v = view(); if (!v || v.state.readOnly) return false; const t = text(), i = t.search(/ \( \/\/|Group\(,|Group\( }/); const j = t.indexOf('Group('), k = i >= 0 && t[i + 1] === '(' ? [i, i + 2, ''] : j >= 0 && t[j + 6] !== ')' ? [j + 6, j + 6, ')'] : t.includes('((0.5') ? [t.indexOf('((0.5'), t.indexOf('((0.5') + 2, '('] : null; if (!k) return false; v.dispatch({ changes: { from: k[0], to: k[1], insert: k[2] }, userEvent: 'input.type' }); },
    press: () => { const l = button(/^(Use it|Use it anyway|Use mine|Take them|Make it fit|Edit it|Leave it|Show the other|Show what is in use|Bring mine back|Yes, move.*|Keep .*|Go on without|Leave it as it is|Replace)$/); return l.length ? click(any(l)) : false; },
    use: () => { const l = button(/^(Use it|Use it anyway|Use mine|Take them|Go on without|Replace|Edit it)$/); return l.length ? click(any(l)) : false; },
    version: () => { const s = $('.k-say select'); if (!s) return false; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, String(rnd(s.options.length))); s.dispatchEvent(new Event('change', { bubbles: true })); },
    space: () => { const l = $$('[aria-label=Space] button').filter(b => !b.disabled); return l.length ? click(any(l)) : false; }, newFrom: async () => { const m = $('.k-bar [aria-haspopup=menu]'); if (m.disabled) return false; if (!$('.k-new')) click(m); await sleep(20); const l = $$('.k-new button'); return l.length ? click(any(l)) : false; },
    ctrlEnter: () => { key('Enter', { ctrlKey: true }); }, flush: () => { d.flush(); }, blur: () => { $('.cm-content').focus(); $('.cm-content').blur(); }, rest: () => sleep(560),
    come: async () => { d.hide(true); await sleep(30); d.hide(false); await sleep(60); }, look: () => { d.look = !d.look; d.outside({}); }, comeLooking: async () => { d.hide(true); await sleep(30); d.look = true; d.hide(false); await sleep(60); d.look = false; d.outside({}); },
    refuse: () => { d.refuse = d.refuse ? '' : 'Not now'; }, undo: () => { d.undo(); },
    outCode: () => { const c = code(mark()); elsewhere({ Code: glsl || rnd(3) === 0 ? c : bare(c) }); }, outPins: () => { if (glsl) return false; const j = JSON.parse(d.set().Pins || '{"inputs":[],"outputs":[],"events":[]}'), n = any(NAMES); if (!j.inputs.some(p => p.name === n)) j.inputs.push({ name: n, kind: 'number', value: 1 }); elsewhere({ Pins: JSON.stringify(j) }); }, outWire: () => { d.wired = both(ends(d.set()).filter(() => rnd(3) > 0)); d.typed = Object.fromEntries(NAMES.filter(() => rnd(4) === 0).map(n => [n, 3])); },
    delPin: async () => { const l = $$('.k-pins [aria-label^="More of"]').filter(b => !b.disabled && b.getClientRects().length); if (!l.length) return false; click(any(l)); await sleep(20); const b = button(/^Delete$/); return b.length ? click(b[0]) : false; },
  };
  /** An event leaves the node where an output does. */
  const both = l => [...l, ...l.filter(e => e.startsWith('output ')).map(e => e.replace('output', 'event'))];
  const names = [...Object.keys(acts), 'press', 'press', 'use', 'use', 'use', 'type', 'pasteOne', 'pasteMore', 'version', 'rest', 'outWire'], alive = new Map(), used = new Set();
  /** All that somebody could still get back. */
  const kept = () => [text(), localStorage.getItem('artlux.ix.code.drafts') ?? '', JSON.stringify([d.past, d.now, d.future])].join('\n'), asked = () => $$('.k-gone > span, .k-ask').map(e => e.textContent).join(' ');
  d.wired = both(ends(d.set())); if (d.typed) d.typed = {};
  /** With one version in use the others have had their time. What the author wrote has not. */
  const ends_ = a => /\[(Use it|Use it anyway)\]$/.test(a);
  // The question is answered by a click: what counts is what stood there before.
  let how = d.how.length, was = d.set();
  for (let n = 0; n < steps; n++) {
    let act = d.look && rnd(2) ? 'look' : d.refuse && rnd(2) ? 'refuse' : any(names), said = asked(), shown = !!$('.k-wait'), seen = d.wired.slice(), typed = { ...d.typed }, left = '';
    // Delete takes the line of a uniform, and what was written behind it.
    const watch = e => { const b = e.target.closest?.('button'), t = b?.textContent.trim() || b?.getAttribute('aria-label'); if (/^(Leave it|Close|Delete)$/.test(t ?? '')) left = t; act += ` [${t}]`; };
    addEventListener('click', watch, true); const did = await acts[act](); await sleep(any([0, 15, 40])); removeEventListener('click', watch, true); await sleep(15);
    if (did === false && !act.includes('[')) continue;
    log.push(act); count[act.split(' ')[0]] = (count[act.split(' ')[0]] ?? 0) + 1; const bad = why => ({ seed, glsl, n, why, said, log: log.slice(-25), code: d.set(), text: text() });
    // What the page did, step by step. Changes from elsewhere and undo are not its doing.
    const page = /^(out|undo|look|comeLooking)/.test(act), moved = d.how.slice(how).flatMap(h => [...(h.moved ?? []), ...(h.renamed ? [h.renamed] : [])]); if (d.how.length > how || !page) {
      const has = new Set(ends(d.set())), saved = new Set(moved.map(m => `${m.side === 'input' ? 'input' : 'output'} ${m.from}`));
      if (d.how.length > how) for (const e of ends(was)) if (!has.has(e) && !saved.has(e)) { const name = e.split(' ')[1]; if ((seen.includes(e) || (e.startsWith('input') && typed[name] !== undefined)) && !new RegExp(`\\b${name}\\b`).test(said)) return bad(`the wire or value of ${e} went without a word`); }
      d.wired = d.wired.map(e => { const m = moved.find(m => `${m.side === 'input' ? 'input' : 'output'} ${m.from}` === e); return m ? `${e.split(' ')[0]} ${m.to}` : e; }); d.wired = both(d.wired.filter(e => !e.startsWith('event ')));
    }
    how = d.how.length; was = d.set();
    for (const m of `${text()}`.matchAll(/\b([DEA])\d+x\b/g)) alive.set(m[0], m[1]);
    const all = kept(); for (const m of all.matchAll(/\b([DEA])\d+x\b/g)) alive.set(m[0], m[1]);
    // What was in use once belongs to the undo of the project.
    for (const m of d.set().Code.matchAll(/\b[DEA]\d+x\b/g)) used.add(m[0]);
    for (const t of used) alive.delete(t);
    for (const [t, by] of [...alive]) if (!all.includes(t)) { if (left === 'Leave it' && by === 'D' && shown) return bad(`${t}: Leave it took an own text with it`); if (!left && !(by === 'A' && ends_(act)) && !(by !== 'D' && act.includes('[Replace]') && /thrown away/.test(said))) return bad(`the text ${t} is lost`); alive.delete(t); }
    if ($$('.k-gone').length && !$('.k-wait')) return bad('a question without an answer');
  }
  return { ok: true, count, uses: d.how.length };
}
async function random(b, seeds, steps, first = 1, say = () => {}) {
  for (let seed = first; seed < first + seeds; seed++) for (const glsl of [false, true]) {
    const p = await open(b, 1000, 640, glsl ? '?glsl=shader' : '?start=3D'); await wait(300);
    const r = await p.page.evaluate(play, { seed, steps, glsl }), thrown = p.errors.filter(e => /thrown/.test(e)); await p.page.close();
    if (!r.ok || thrown.length) throw new Error(`${thrown.join('\n')}\n${JSON.stringify(r, null, 1)}`);
    say(`seed ${seed} ${glsl ? 'shader' : 'three'}: ${r.uses} changes`, r.count);
  }
}
module.exports = { random };
if (require.main === module) (async () => { const b = await start(); try { await random(b, +(process.argv[2] ?? 4), +(process.argv[3] ?? 400), +(process.argv[4] ?? 1), (t, c) => console.log(t, process.argv[5] ? JSON.stringify(c) : '')); console.log('holds'); } finally { await b.stop(); } })().catch(e => { console.error(e.message.slice(0, 5000)); process.exit(1); });
