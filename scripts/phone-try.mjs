// Step P0 of plans/artlux-interactive/phone.md: can real phones reach a page on this PC, and do they stay? A page for phones and one for this PC, outside the app.
//   node scripts/phone-try.mjs            opens the page of this PC, with the codes to scan. Ctrl+C ends it; it ends by itself after two hours.
//   --port=8790  --no-open  --local (this PC only, for a test)
// What it measures goes into a text file whose place it says at the end of the page: kind of phone, times, no address and no name.
import { spawn } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocketServer } from 'ws';
import { toSvg } from '../packages/ix-remote/src/show.js';
import { adapters, near } from '../packages/ix-remote/src/where.ts';

const arg = n => process.argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3), has = n => process.argv.includes(`--${n}`);
const PORT = Number(arg('port') ?? 8790), LOCAL = has('local'), FILE = arg('report') ?? join(tmpdir(), 'artlux-phone-try.txt');
const KEY = randomBytes(9).toString('base64url'), PHONES = 30, SILENT = 5000, began = Date.now();
const phones = new Map(), log = [];
let last = 0;

const now = () => performance.now(), secs = ms => `${(ms / 1000).toFixed(1)} s`;
const note = text => { log.push(`${new Date().toTimeString().slice(0, 8)}  ${text}`); if (log.length > 400) log.shift(); save(); };
/** Only the kind: enough to say "Android 15, Chrome". */
const kindOf = (ua = '') => {
  const ios = /(iPhone|iPad).*? OS (\d+)/.exec(ua), and = /Android (\d+)/.exec(ua);
  const by = /SamsungBrowser/.test(ua) ? 'Samsung browser' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /EdgA?|EdgiOS/.test(ua) ? 'Edge' : /CriOS|Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'another browser';
  return `${ios ? `${ios[1]} (iOS ${ios[2]})` : and ? `Android ${and[1]}` : 'not a phone'}, ${by}`;
};
const middle = l => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
const facts = p => ({ id: p.id, kind: p.kind, here: p.here, held: p.held, slider: p.slider, choice: p.choice, pad: p.pad, presses: p.presses, delay: middle(p.delays), worst: p.delays.length ? Math.max(...p.delays) : null, lost: p.lost, longest: p.longest, stay: (p.here ? now() : p.seen) - p.first });
function report() {
  const lines = [...phones.values()].map(facts).map(p => `Phone ${p.id}: ${p.kind}. There for ${secs(p.stay)}. Answer after ${p.delay === null ? '?' : Math.round(p.delay)} ms, at worst ${p.worst === null ? '?' : Math.round(p.worst)} ms. Presses ${p.presses}. Lost ${p.lost} times, longest gap ${secs(p.longest)}.`);
  return [`Try with phones, ${new Date(began).toLocaleString('sv').slice(0, 16)}`, '', ...lines, '', ...log, ''].join('\n');
}
function save() { try { writeFileSync(FILE, report()); } catch { /* the page shows it all the same */ } }

const STYLE = `:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;font:18px/1.4 system-ui,sans-serif;background:#141414;color:#eee}button{font:inherit;color:inherit;background:#333;border:2px solid #555;border-radius:12px}button[aria-pressed=true],button.down{background:#eee;color:#111}`;
const PHONE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Try</title><style>${STYLE}
body{padding:16px;max-width:560px;margin:auto;-webkit-user-select:none;user-select:none}h2{font-size:18px;margin:22px 0 8px}#is{padding:10px 14px;border-radius:10px;background:#333}#is.good{background:#1d4d2b}#is.bad{background:#6b1f1f}.row{display:flex;gap:10px}.row button{flex:1;min-height:72px;touch-action:none}input{width:100%;height:48px}#pad{height:220px;border:2px solid #555;border-radius:12px;position:relative;touch-action:none;background:#222}#dot{position:absolute;width:34px;height:34px;margin:-17px;border-radius:50%;background:#eee;left:50%;top:50%;pointer-events:none}</style>
<div id="is" role="status">Connecting …</div>
<h2>Hold a button</h2><div class="row" id="hold"><button>One</button><button>Two</button></div>
<h2>Slider</h2><input id="slider" type="range" min="0" max="1000" value="0" aria-label="Slider">
<h2>Choose</h2><div class="row" id="choose"><button aria-pressed="false">Red</button><button aria-pressed="false">Green</button><button aria-pressed="false">Blue</button></div>
<h2>Move the point</h2><div id="pad"><div id="dot"></div></div>
<script src="/phone.js"></script></html>`;
const PHONE_JS = `const $=s=>document.querySelector(s),is=$('#is'),key=location.hash.slice(1);let ws,id=null,tries=0,heard=0,wait=null,own=0;try{id=sessionStorage.getItem('id')}catch{}
const say=(t,c)=>{is.textContent=t;is.className=c||''},send=o=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify(o))};
function go(){clearTimeout(wait);const me=++own;const s=ws=new WebSocket('ws://'+location.host+'/ws?k='+encodeURIComponent(key)+(id?'&id='+encodeURIComponent(id):''));
heard=performance.now();
s.onmessage=e=>{if(me!==own)return;heard=performance.now();const m=JSON.parse(e.data);if(m.id){id=m.id;tries=0;try{sessionStorage.setItem('id',id)}catch{}say('Connected. You are phone '+m.n+'.','good')}if(m.t!==undefined)send({rtt:performance.now()-m.t})};
s.onclose=e=>{if(me!==own)return;if(e.code===4003){say('This code is old. Scan the new one.','bad');return}if(e.code===4004){say('It is full.','bad');return}say('Connection lost. Trying again …','bad');wait=setTimeout(go,Math.min(3000,300*2**tries++))}}
if(key)go();else say('Scan the code on the PC.','bad');
setInterval(()=>{if(!key||!ws)return;if(ws.readyState===1&&performance.now()-heard>4000){say('Connection lost. Trying again …','bad');const s=ws;go();s.close();return}send({t:performance.now()})},1000);
document.addEventListener('visibilitychange',()=>{send({dark:document.hidden});if(!document.hidden&&key&&ws&&ws.readyState>1){tries=0;go()}});
document.querySelectorAll('#hold button').forEach((b,i)=>{const up=()=>{if(b.classList.contains('down')){b.classList.remove('down');send({hold:-1})}};b.onpointerdown=()=>{b.classList.add('down');send({hold:i})};b.onpointerup=b.onpointercancel=b.onlostpointercapture=up;b.oncontextmenu=e=>e.preventDefault()});
let late=null,full=0;const soon=o=>{late={...late,...o};if(full)return;full=setTimeout(()=>{full=0;send(late);late=null},50)};
$('#slider').oninput=e=>soon({slider:e.target.value/1000});
document.querySelectorAll('#choose button').forEach((b,i,all)=>b.onclick=()=>{all.forEach(x=>x.setAttribute('aria-pressed',x===b));send({choice:i})});
const pad=$('#pad'),dot=$('#dot'),move=e=>{const r=pad.getBoundingClientRect(),c=v=>Math.max(0,Math.min(1,v)),x=c((e.clientX-r.left)/r.width),y=c((e.clientY-r.top)/r.height);dot.style.left=x*100+'%';dot.style.top=y*100+'%';soon({pad:[x,y]})};
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);move(e)};pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))move(e)};`;
const DESK = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Try with phones</title><style>${STYLE}
body{padding:24px;max-width:1100px;margin:auto}#codes{display:flex;gap:24px;flex-wrap:wrap}.code{background:#222;border-radius:12px;padding:16px;width:260px}.code svg{width:100%;height:auto;background:#fff;border-radius:6px}.code small{overflow-wrap:anywhere}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:6px 10px;border-bottom:1px solid #444}#wall{position:relative;height:260px;background:#222;border-radius:12px;margin:16px 0}.dot{position:absolute;width:36px;height:36px;margin:-18px;border-radius:50%;background:#eee;color:#111;text-align:center;line-height:36px}li{margin:6px 0}pre{white-space:pre-wrap;background:#222;padding:12px;border-radius:12px;max-height:300px;overflow:auto;font-size:14px}</style>
<h1>Try with phones</h1><p>Scan the code of the network that the phone is on.</p><div id="codes"></div>
<h2>Phones</h2><div id="wall"></div><table><thead><tr><th>Phone<th>Kind<th>Now<th>Button<th>Slider<th>Choice<th>Answer after<th>Lost</thead><tbody id="list"></tbody></table>
<h2>What to try, with an iPhone and an Android phone</h2><ol><li>Scan, then press, slide, choose, and move the point. Does it follow?<li>Lock the phone for ten seconds, then open it. Does it come back by itself?<li>Go to another app for a minute, then come back.<li>Leave the page open for five minutes without touching it.<li><b>The important one:</b> pull the internet cable out of the router, leave the Wi-Fi on. Forget the Wi-Fi on the phone, join it again and scan. Does the phone ask something? Does the page open? Does it stay?<li>The same with mobile data switched off.</ol>
<p>Does a phone find nothing? Windows may have asked whether this program may use the network: choose Allow. A guest Wi-Fi often keeps phones away from the PC.</p>
<h2>Notes</h2><p>Also kept in <span id="file"></span></p><pre id="notes"></pre><script src="/desk.js"></script></html>`;
const DESK_JS = `const $=s=>document.querySelector(s),el=(t,x,c)=>{const e=document.createElement(t);if(x!==undefined)e.textContent=x;if(c)e.className=c;return e};let were='';
async function look(){let s;try{s=await(await fetch('/state')).json()}catch{$('#notes').textContent='The try has ended.';return}
const c=JSON.stringify(s.codes);if(c!==were){were=c;$('#codes').replaceChildren(...s.codes.map(a=>{const d=el('div',undefined,'code');d.append(el('b',a.name));const q=el('div');q.innerHTML=a.qr;d.append(q,el('small',a.url));return d}));if(!s.codes.length)$('#codes').append(el('p','This PC is on no network.'))}
$('#file').textContent=s.file;$('#notes').textContent=s.report;
$('#wall').replaceChildren(...s.phones.filter(p=>p.here&&p.pad).map(p=>{const d=el('div',p.id,'dot');d.style.left=p.pad[0]*100+'%';d.style.top=p.pad[1]*100+'%';return d}));
$('#list').replaceChildren(...s.phones.map(p=>{const r=el('tr');for(const x of[p.id,p.kind,p.here?'here':'gone',p.held<0?'':['One','Two'][p.held],p.slider.toFixed(2),p.choice<0?'':['Red','Green','Blue'][p.choice],p.delay===null?'':Math.round(p.delay)+' ms',p.lost])r.append(el('td',x));return r}))}
look();setInterval(look,300);`;

const HEAD = host => ({ 'Content-Security-Policy': `default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self' ws://${host}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' });
const isHere = req => /^(::ffff:)?127\./.test(req.socket.remoteAddress ?? '');
/** Only by a number that is this PC: a foreign page could let its own name point here. */
const ours = req => { const h = req.headers.host ?? '', here = (req.socket.localAddress ?? '').replace(/^::ffff:/, ''); return h === `${here}:${PORT}` ? h : null; };

const server = createServer({ maxHeaderSize: 8192, headersTimeout: 5000, requestTimeout: 10_000 }, (req, res) => {
  const host = ours(req), path = (req.url ?? '').split('?')[0], out = (type, body) => { res.writeHead(200, { ...HEAD(host), 'Content-Type': `${type}; charset=utf-8` }); res.end(body); };
  if (!host || req.method !== 'GET') { res.writeHead(404).end(); return; }
  if (path === '/') return out('text/html', PHONE);
  if (path === '/phone.js') return out('text/javascript', PHONE_JS);
  if (isHere(req)) { // Of this PC only: here are the codes.
    if (path === '/pc') return out('text/html', DESK);
    if (path === '/desk.js') return out('text/javascript', DESK_JS);
    if (path === '/state') { const nets = LOCAL ? [{ name: 'This PC', address: '127.0.0.1' }] : adapters(); return out('application/json', JSON.stringify({ file: FILE, report: report(), phones: [...phones.values()].map(facts), codes: nets.map(a => { const url = `http://${a.address}:${PORT}/#${KEY}`; return { name: a.name, url, qr: toSvg(url) }; }) })); }
  }
  res.writeHead(404).end();
});
server.maxConnections = 200; server.setTimeout(20_000);
server.on('connection', c => { c.on('error', () => {}); if (!near(c.remoteAddress ?? '', adapters())) c.destroy(); });

const wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false });
server.on('upgrade', (req, socket, head) => {
  const host = ours(req), url = new URL(req.url ?? '/', 'http://x'), key = Buffer.from(url.searchParams.get('k') ?? '');
  if (!host || url.pathname !== '/ws' || req.headers.origin !== `http://${host}`) { socket.destroy(); return; }
  socket.setTimeout(0);
  wss.handleUpgrade(req, socket, head, ws => {
    ws.on('error', () => {});
    if (key.length !== KEY.length || !timingSafeEqual(key, Buffer.from(KEY))) { ws.close(4003); return; }
    const token = url.searchParams.get('id'); let p = token ? phones.get(token) : undefined;
    if (!p) {
      if (phones.size >= PHONES) { ws.close(4004); return; }
      const fresh = randomBytes(12).toString('base64url');
      phones.set(fresh, p = { token: fresh, id: ++last, kind: kindOf(req.headers['user-agent']), here: true, held: -1, slider: 0, choice: -1, pad: null, presses: 0, delays: [], lost: 0, longest: 0, first: now(), seen: now(), many: 0, dark: false });
      note(`Phone ${p.id} came: ${p.kind}`);
    } else if (p.here) gone(p, 'came again on a new connection'); // What it held is let go: the word that the finger went up may be lost.
    const old = p.ws; p.ws = ws; old?.terminate(); hear(p); ws.send(JSON.stringify({ id: p.token, n: p.id }));
    ws.on('message', data => {
      if (p.ws !== ws) return;
      if (++p.many > 60) { note(`Phone ${p.id} sent too much`); ws.terminate(); return; }
      let m; try { m = JSON.parse(String(data)); } catch { ws.terminate(); return; }
      if (!m || typeof m !== 'object') { ws.terminate(); return; }
      hear(p); const one = v => typeof v === 'number' && v >= 0 && v <= 1, pick = (v, n) => Number.isInteger(v) && v >= -1 && v < n;
      if (typeof m.t === 'number') ws.send(JSON.stringify({ t: m.t }));
      if (typeof m.rtt === 'number' && m.rtt >= 0 && m.rtt < 60_000) { p.delays.push(m.rtt); if (p.delays.length > 600) p.delays.shift(); }
      if (pick(m.hold, 2)) { p.held = m.hold; if (m.hold >= 0) p.presses++; }
      if (pick(m.choice, 3)) p.choice = m.choice;
      if (one(m.slider)) p.slider = m.slider;
      if (Array.isArray(m.pad) && m.pad.length === 2 && m.pad.every(one)) p.pad = m.pad;
      if (typeof m.dark === 'boolean' && m.dark !== p.dark) { p.dark = m.dark; note(`Phone ${p.id}: the page is ${m.dark ? 'hidden (locked, or another app)' : 'in front again'}`); }
    });
    ws.on('close', () => { if (p.ws === ws) gone(p, 'closed the connection'); });
  });
});
function hear(p) { const t = now(), gap = t - p.seen; if (!p.here) { p.here = true; p.longest = Math.max(p.longest, gap); note(`Phone ${p.id} is back after ${secs(gap)}`); } p.seen = t; }
/** What it held is let go. */
function gone(p, how) { if (!p.here) return; p.here = false; p.held = -1; p.lost++; note(`Phone ${p.id} ${how}`); }
setInterval(() => { for (const p of phones.values()) { p.many = 0; if (p.here && now() - p.seen > SILENT) gone(p, `was silent for ${SILENT / 1000} s`); } save(); }, 1000);

const end = () => { save(); console.log(`\nWhat was measured: ${FILE}`); process.exit(0); };
process.on('SIGINT', end); process.on('SIGTERM', end); setTimeout(end, 2 * 3600_000);
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Another program uses the port ${PORT}. Try --port=8791` : e.message); process.exit(1); });
server.listen(PORT, LOCAL ? '127.0.0.1' : '0.0.0.0', () => {
  const at = `http://127.0.0.1:${PORT}/pc`; console.log(`Open on this PC: ${at}\nCtrl+C ends it.`);
  if (!has('no-open')) { const [cmd, args] = process.platform === 'win32' ? ['explorer.exe', [at]] : process.platform === 'darwin' ? ['open', [at]] : ['xdg-open', [at]]; spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); }
});
