// Plain three.js code from the web: with its own renderer, its own loop, its own page. It is recognised, and rewritten only when nothing is left to doubt.
import type { SyntaxNode } from '@lezer/common';
import { kids, lineOf, parse, read } from './read.ts';

export type Fit = { ok: true; code: string; /** What is not as it was. */ said: string[] } | { ok: false; change: string[] };
/** The script of a pasted page, or the text itself. */
function script(text: string): string {
  if (!/<script[\s>]/i.test(text)) return text;
  const l = [...text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m => !/importmap|json/i.test(m[1]!)).map(m => m[2]!);
  return l.sort((a, b) => b.length - a.length)[0] ?? text;
}
/** Why it will not run as it is, in one sentence. Null: it is no such code. */
export function web(text: string): string | null {
  const code = script(text);
  if (code === text && /\bexport\s+default\b/.test(code)) return null;
  const draws = /\bnew\s+(?:\w+\.)?WebG[LP]U?Renderer\b/.test(code), loops = /\brequestAnimationFrame\b|\.setAnimationLoop\b/.test(code), three = /\bfrom\s*['"][^'"]*three|\bnew\s+(?:THREE\.)?Scene\b/.test(code);
  if (!draws && !(three && loops) && !(code !== text && three)) return null;
  return `This is a whole web page${draws ? ' with its own renderer' : ''}${loops ? `${draws ? ' and' : ' with'} its own loop` : ''}. Here the app draws, so it will not run as it is.`;
}

/** What has no place here, and what to do instead. The first that fits is said. */
const NOT: [RegExp, string][] = [
  [/^(GUI|dat|lil|Stats|Pane)$/, 'it has a panel of its own. Make inputs instead'],
  [/^(gsap|TWEEN|anime)$/, 'it moves things with a library that is not here. Count from seconds instead'],
  [/Loader$/, 'it loads a file. Bring the file into the project, wire it to an input of the kind picture, and use inputs.Film, if that is its name'],
  [/^(fetch|XMLHttpRequest|WebSocket|Image|Audio|AudioContext)$/, 'it asks for a file or the network. There is no network here'],
  [/^(setTimeout|setInterval)$/, 'it has a timer of its own. Count from seconds in update instead'],
  [/^(Date|performance)$/, 'it looks at the clock. Use t from update instead'],
  [/^(addEventListener|onmousemove|onclick|onkeydown)$/, 'it listens to the mouse or the keys. Make inputs, or use tap and finger'],
  [/^(document|window|navigator|location|localStorage|alert|screen|innerWidth|innerHeight|requestAnimationFrame|cancelAnimationFrame)$/, 'it uses the page around it. There is none here'],
];
const FREE: Record<string, string[]> = { t: ['t', 'now', 'tNow'], since: ['since', 'begin', 'sinceStart'], dt: ['dt', 'step', 'dtNow'], seconds: ['seconds', 'elapsed', 'secondsNow'], random: ['random', 'chance', 'randomNow'], stage: ['stage', 'sheet', 'stageHere'], back: ['back', 'behind', 'backHere'] };

export function fit(text: string): Fit {
  const code = script(text), top = parse(code).topNode, r = read(code);
  if (r.fault) return { ok: false, change: [`Line ${r.fault.line}: ${r.fault.text}.`] };
  const s = (n: SyntaxNode) => code.slice(n.from, n.to), doubt = new Set<string>(), said = new Set<string>();
  const no = (n: { from: number }, why: string) => { doubt.add(`Line ${lineOf(code, n.from)}: ${why}.`); };
  const all: SyntaxNode[] = [];
  top.cursor().iterate(c => { all.push(c.node); });
  const cuts: { from: number; to: number; put: string }[] = [], cut = (n: { from: number; to: number }, put = '') => { if (!gone(n)) cuts.push({ from: n.from, to: n.to, put }); }, gone = (n: { from: number; to: number }) => cuts.some(c => c.from <= n.from && c.to >= n.to);
  const word = (n: SyntaxNode) => n.name === 'VariableName' || n.name === 'VariableDefinition' || (n.name === 'PropertyDefinition' && n.parent!.name === 'Property' && !n.nextSibling), ids = new Set(all.filter(word).map(s));
  /** Where a name is still used, its declaration aside. */
  const refs = (name: string) => all.filter(n => word(n) && n.name !== 'VariableDefinition' && s(n) === name && !gone(n));
  const names: Record<string, string> = {}, need = (k: string) => (names[k] ??= FREE[k]!.find(x => !ids.has(x)) ?? `${k}_1`);
  const root = (n: SyntaxNode | null): string => { while (n && (n.name === 'MemberExpression' || n.name === 'CallExpression')) n = n.firstChild; return n?.name === 'VariableName' ? s(n) : ''; };
  const bare = (n: SyntaxNode) => s(n).replace(/^window\s*\.\s*/, '');
  const isStatement = (n: SyntaxNode) => n.name === 'ExpressionStatement';
  const drop = (n: SyntaxNode) => cut(n, /^(Block|Script|FunctionBody)$/.test(n.parent!.name) ? '' : '{}');
  const args = (call: SyntaxNode) => { const a = call.getChild('ArgList'); return a ? kids(a).filter(x => !['(', ')', ','].includes(x.name)) : []; };

  // ── what comes from three.js, and what does not ──
  const heads: string[] = [];
  let orbit: string | null = null;
  const group: [string, string][] = [];
  for (const n of all.filter(n => n.name === 'ImportDeclaration')) {
    const from = s(n.getChild('String')!).slice(1, -1), g = n.getChild('ImportGroup'), core = /(^|\/|@)three(@[\d.]+)?$|three\.(module|core|webgpu)[\w.]*js$/.test(from.replace(/\?.*$/, '')), whole = kids(n).find(x => x.name === 'VariableDefinition'), list: [string, string][] = [];
    if (g) { let was = ''; for (const x of kids(g)) { if (x.name === 'VariableName') was = s(x); if (x.name === 'VariableDefinition') { list.push([was || s(x), s(x)]); was = ''; } } }
    if (core) { if (whole && s(whole) !== 'THREE') heads.push(`const ${s(whole)} = THREE;`); group.push(...list); }
    else for (const [a, b] of whole ? [...list, [s(whole), s(whole)] as [string, string]] : list) { if (/^(Orbit|Trackball|Map|Fly|FirstPerson|PointerLock)Controls$/.test(a)) orbit = b; else no(n, NOT.find(([re]) => re.test(a) && !/^(document|window)$/.test(a))?.[1] ?? `it needs "${a}" from ${from}, which is not here`); }
    cut(n);
  }
  const real = new Map(group.map(([a, b]) => [b, a]));
  const kindOf = (n: SyntaxNode): string => { const c = kids(n)[1]; if (!c) return ''; if (c.name === 'MemberExpression') { const l = kids(c); return s(l.at(-1)!); } return real.get(s(c)) ?? s(c); };

  // ── where it all stands: the file, or one function that is called once ──
  let scope = kids(top), base = top;
  const left = scope.filter(n => n.name !== 'ImportDeclaration' && n.name !== ';'), one = left.length === 2 && left[0]!.name === 'FunctionDeclaration' && left[1]!.name === 'ExpressionStatement' ? left[0]! : null;
  if (one && !one.getChild('async') && s(left[1]!).replace(/[\s;]/g, '') === `${s(one.getChild('VariableDefinition')!)}()` && kids(one.getChild('ParamList')!).length === 2) { base = one.getChild('Block')!; scope = kids(base).slice(1, -1); }
  const here = (name: string) => scope.some(n => n.name === 'VariableDeclaration' && kids(n).some(x => x.name === 'VariableDefinition' && s(x) === name));
  for (const n of all) { if (n.name === 'AwaitExpression' || n.name === 'await') no(n, 'it waits for something (await). Loading belongs into make'); if (n.name === 'ExportDeclaration') no(n, 'it exports something'); if (n.name === 'JSXElement') no(n, 'it is not plain JavaScript'); }

  /** One `a = …` out of `const a = …, b = …`. */
  const undeclare = (d: SyntaxNode, name: string) => {
    const l = kids(d).filter(x => x.name !== ';'), parts: SyntaxNode[][] = [[]];
    for (const x of l.slice(1)) if (x.name === ',') parts.push([]); else parts.at(-1)!.push(x);
    if (parts.length === 1) return drop(d);
    const i = parts.findIndex(p => p[0]?.name === 'VariableDefinition' && s(p[0]) === name), p = parts[i];
    if (!p) return;
    // All of them may go, one after the other: then the word before them goes too.
    if (parts.every((q, j) => j === i || gone({ from: q[0]!.from, to: q.at(-1)!.to }))) { for (let k = cuts.length; k--;) if (cuts[k]!.from >= d.from && cuts[k]!.to <= d.to) cuts.splice(k, 1); return drop(d); }
    cut(i ? { from: parts[i - 1]!.at(-1)!.to, to: p.at(-1)!.to } : { from: p[0]!.from, to: parts[1]![0]!.from });
  };
  /** The name a new thing gets, or null. */
  const nameOf = (n: SyntaxNode): string | null => { const p = n.parent!, before = n.prevSibling?.prevSibling; return (p.name === 'VariableDeclaration' && before?.name === 'VariableDefinition') || (p.name === 'AssignmentExpression' && before?.name === 'VariableName' && isStatement(p.parent!)) ? s(before) : null; };
  const made = (what: RegExp) => all.filter(n => n.name === 'NewExpression' && what.test(kindOf(n)));
  /** Takes a thing away with every statement that only speaks to it. False: something else needs it. */
  const forget = (name: string): boolean => {
    for (const n of all) {
      if (isStatement(n)) { const e = n.firstChild!; const to = e.name === 'AssignmentExpression' ? e.firstChild! : e; if (root(to) === name || (to.name === 'VariableName' && s(to) === name)) drop(n); }
      if (n.name === 'VariableDeclaration' && kids(n).some(x => x.name === 'VariableDefinition' && s(x) === name)) undeclare(n, name);
    }
    return !refs(name).length;
  };

  const scenes = made(/^Scene$/), cameras = made(/^(Perspective|Orthographic)Camera$/), scene = scenes.length === 1 ? nameOf(scenes[0]!) : null, camera = cameras.length === 1 ? nameOf(cameras[0]!) : null;
  if (!scene || !here(scene)) doubt.add(scenes.length > 1 ? 'It has more than one scene. Only one can be the group of a layer.' : 'No single scene was found. layer() must give a group with all that is seen.');
  if (!camera || !here(camera)) doubt.add(cameras.length > 1 ? 'It has more than one camera. layer() gives one.' : 'No single camera was found. layer() may give one.');
  if (scenes[0]) cut(scenes[0], 'new THREE.Group()');

  // ── the loop ──
  const loops = new Set<SyntaxNode>(), called = new Set<string>();
  for (const n of all.filter(n => n.name === 'CallExpression')) {
    const f = bare(n.firstChild!), a = args(n)[0];
    if (f !== 'requestAnimationFrame' && !/\.setAnimationLoop$/.test(f)) continue;
    if (!a || !isStatement(n.parent!)) { no(n, 'its loop is not one that is known here. Put what it does for each image into update'); continue; }
    if (a.name === 'VariableName') called.add(s(a)); else if (/^(ArrowFunction|FunctionExpression)$/.test(a.name)) loops.add(a); else if (s(a) !== 'null') no(n, 'its loop is not one that is known here. Put what it does for each image into update');
    drop(n.parent!);
  }
  for (const name of called) {
    const d = scope.find(n => n.name === 'FunctionDeclaration' && n.getChild('VariableDefinition') && s(n.getChild('VariableDefinition')!) === name) ?? scope.filter(n => n.name === 'VariableDeclaration' && kids(n).filter(x => x.name === ',').length === 0).map(n => kids(n)).find(l => l[1] && s(l[1]) === name && /^(ArrowFunction|FunctionExpression)$/.test(l[3]?.name ?? ''))?.[3];
    if (d) loops.add(d); else doubt.add(`The loop "${name}" was not found beside the scene.`);
  }
  const loop = [...loops][0], body = loop?.getChild('Block') ?? null, inLoop = (n: { from: number; to: number }) => !!body && n.from >= body.from && n.to <= body.to;
  if (loops.size > 1) doubt.add('It has more than one loop. update() is the only one here.');
  if (loop && (!body || loop.getChild('async'))) no(loop, 'its loop is not one that is known here. Put what it does for each image into update');
  for (const name of called) for (const n of all) if (isStatement(n) && s(n).replace(/[\s;]/g, '').replace(/\(.*\)$/, '') === name && n.firstChild!.name === 'CallExpression') drop(n);
  const lines: string[] = [];
  if (loop) { const p = kids(loop.getChild('ParamList') ?? loop).filter(x => x.name === 'VariableDefinition')[0]; if (p && refs(s(p)).some(inLoop)) lines.push(`let ${s(p)} = ${need('t')} - ${need('since')};`); }
  /** The words of the loop go into update, so the function itself goes. */
  const shell = loop ? (loop.name === 'FunctionDeclaration' ? loop : loop.parent!.name === 'VariableDeclaration' ? loop.parent! : null) : null;

  // ── the renderer, the page, the mouse ──
  let behind: string | null = null;
  const renderers = made(/^WebG[LP]U?Renderer$/), pen = renderers[0] ? nameOf(renderers[0]) : null;
  if (renderers.length > 1 || (renderers.length && !pen)) doubt.add('Its renderer is not one that is known here.');
  for (const n of all) {
    if (!isStatement(n) || gone(n)) continue;
    const e = n.firstChild!, t = s(n);
    if (e.name === 'CallExpression') {
      const f = bare(e.firstChild!), a = args(e);
      if (/(^|\.)append(Child)?$/.test(f) && a.length === 1 && /^document\b|^\w+\.append/.test(f) && a.every(x => root(x) === pen || !!pen && s(x).startsWith(`${pen}.`))) drop(n);
      else if (/^(document\.)?addEventListener$/.test(f) && a[0] && /^['"](resize|orientationchange)['"]$/.test(s(a[0]))) {
        drop(n);
        const h = a[1]?.name === 'VariableName' ? s(a[1]) : '', d = h && scope.find(x => x.name === 'FunctionDeclaration' && s(x.getChild('VariableDefinition')!) === h);
        if (d && !refs(h).length) drop(d);
      } else if (pen && f === `${pen}.render` && !(a.length === 2 && s(a[0]!) === scene && s(a[1]!) === camera)) no(n, 'it draws in several steps. Here one scene is drawn once');
      else if (pen && f === `${pen}.setClearColor` && a[0]) behind = s(a[0]);
    } else if (e.name === 'AssignmentExpression' && /^(window\.)?onresize\b/.test(t)) drop(n);
    else if (e.name === 'AssignmentExpression' && scene) {
      const to = s(e.firstChild!), v = e.lastChild!;
      if (to === `${scene}.background`) { if (v.name === 'NewExpression' && kindOf(v) === 'Color' && args(v).length && !inLoop(n)) { behind = args(v).length === 1 ? s(args(v)[0]!) : s(v); drop(n); } else said.add('The picture behind the scene is not shown.'); }
      if (to === `${scene}.fog`) said.add('Its fog is not shown.');
      if (to === `${scene}.environment`) said.add('The light that comes from its surroundings is not there.');
    }
    if (pen && new RegExp(`^${pen.replace(/\$/g, '\\$')}\\.(toneMapping|toneMappingExposure|outputColorSpace|outputEncoding)\\b`).test(t)) said.add('Its renderer changed the colours (tone mapping). Here they are as they are.');
  }
  if (behind && [...all].some(n => n.name === 'VariableName' && s(n) === behind)) { said.add('The colour behind the scene is not shown.'); behind = null; }
  if (orbit) { const c = made(new RegExp(`^${orbit}$|Controls$`)).map(nameOf); if (c.every(x => x && forget(x))) said.add('Nothing turns the camera now. Write orbit into make({ THREE, orbit }), and const camera = orbit({ distance: 5 }): then a finger turns it.'); else doubt.add('The camera is moved with the mouse. Take orbit({ distance: 5 }) from make({ THREE, orbit }) as the camera instead.'); }
  if (pen && !forget(pen)) for (const n of refs(pen).slice(0, 3)) no(n, 'it needs its renderer. Here there is none to speak to');

  // ── sizes, clocks, chance ──
  const clocks = made(/^Clock$/).map(nameOf);
  for (const n of all) {
    if (gone(n)) continue;
    const t = s(n);
    if ((n.name === 'MemberExpression' && /^window\s*\.\s*inner(Width|Height)$/.test(t)) || (n.name === 'VariableName' && /^inner(Width|Height)$/.test(t))) cut(n, `${need('stage')}.${/Width/.test(t) ? 'width' : 'height'}`);
    else if ((n.name === 'MemberExpression' && /^window\s*\.\s*devicePixelRatio$/.test(t)) || (n.name === 'VariableName' && t === 'devicePixelRatio')) cut(n, '1');
    else if (n.name === 'CallExpression' && /^(performance|Date)\s*\.\s*now\s*\(\s*\)$/.test(t)) { if (inLoop(n)) cut(n, `(${need('t')} - ${need('since')})`); else { let p = n.parent; while (p && p.from > base.from && !/Function|Method/.test(p.name)) p = p.parent; if (!p || p.from <= base.from) cut(n, '0'); } }
    else if (n.name === 'MemberExpression' && t === 'Math.random') { cut(n, need('random')); if (inLoop(n)) said.add('It takes chance in each image, so after a reload the picture is not the same.'); }
    else if (n.name === 'MemberExpression' && /\.(randFloat|randFloatSpread|randInt)$/.test(t)) said.add('It takes chance from three.js, so after a reload the picture is not the same. Use random of layer instead.');
    else if (n.name === 'CallExpression' && clocks.some(c => c && t.replace(/\s/g, '') === `${c}.getElapsedTime()`)) { if (inLoop(n)) cut(n, need('seconds')); }
    else if (n.name === 'CallExpression' && clocks.some(c => c && t.replace(/\s/g, '') === `${c}.getDelta()`)) { if (inLoop(n)) { if (isStatement(n.parent!)) drop(n.parent!); else cut(n, `(${need('dt')} / 1000)`); } }
    else if (n.name === 'MemberExpression' && clocks.some(c => c && t === `${c}.elapsedTime`) && inLoop(n)) cut(n, need('seconds'));
  }
  for (const c of clocks) if (!c) doubt.add('Its clock is not one that is known here. Use t from update.'); else for (const n of all) { if (n.name === 'VariableDeclaration' && kids(n).some(x => x.name === 'VariableDefinition' && s(x) === c)) undeclare(n, c); if (isStatement(n) && s(n).replace(/[\s;]/g, '') === `${c}.start()`) drop(n); }
  for (const c of clocks) if (c) for (const n of refs(c)) no(n, 'it asks its clock where it cannot be answered. Use t in update');

  // ── adding a little for each image: counted from the time instead, where the start is known ──
  let adds = false;
  if (body) for (const n of all) {
    if (n.name === 'PostfixExpression' && inLoop(n) && !gone(n)) adds = true;
    if (n.name !== 'AssignmentExpression' || !inLoop(n) || gone(n)) continue;
    const l = kids(n), op = l[1] ? s(l[1]) : '', to = l[0]!, num = l[2]?.name === 'Number' ? Number(s(l[2])) : NaN;
    if (op !== '+=' && op !== '-=') continue;
    const k = +((op === '-=' ? -num : num) * 60).toPrecision(6), path = s(to), turn = /^([\w$.]+\.rotation)\.[xyz]$/.exec(path)?.[1];
    let start: string | null = null;
    if (Number.isFinite(k) && isStatement(n.parent!) && n.parent!.parent!.from === body.from) {
      if (turn) { if (all.filter(x => x.name === 'MemberExpression' && s(x) === turn).length === all.filter(x => x.name === 'AssignmentExpression' && inLoop(x) && s(x).startsWith(`${turn}.`) && /^[+-]=$/.test(s(kids(x)[1]!))).length && all.filter(x => x.name === 'MemberExpression' && s(x) === path).length === 1 && !all.some(x => x.name === 'CallExpression' && /\.(lookAt|copy|clone|applyMatrix4|rotate[XYZ]|rotateOnAxis)$/.test(s(x.firstChild!)) && root(x.firstChild) === root(to))) start = ''; }
      else if (to.name === 'VariableName') { const d = scope.flatMap(x => (x.name === 'VariableDeclaration' ? [kids(x)] : [])).find(x => x.some(y => y.name === 'VariableDefinition' && s(y) === path)), i = d?.findIndex(y => s(y) === path) ?? -1, first = d?.[i + 2], writes = all.filter(x => (x.name === 'AssignmentExpression' && s(x.firstChild!) === path) || (x.name === 'PostfixExpression' && s(x.firstChild!) === path)).length; if (first?.name === 'Number' && writes === 1 && all.filter(x => x.name === 'VariableDefinition' && s(x) === path).length === 1) start = Number(s(first)) ? `${s(first)} + ` : ''; }
    }
    if (start === null) adds = true; else cut(n, `${path} = ${start && k < 0 ? start.replace('+', '-') : start || (k < 0 ? '-' : '')}${need('seconds')} * ${Math.abs(k)}`);
  }
  if (adds) said.add('It still adds a little in each image, so it begins again after a reload. Better: count from seconds.');

  // ── what nobody needs any more, such as the canvas of the page ──
  for (let again = true; again;) { again = false; for (const n of scope) if (n.name === 'VariableDeclaration' && !gone(n)) for (const x of kids(n)) if (x.name === 'VariableDefinition' && !gone(x) && /\b(document|window)\b/.test(s(n)) && x.nextSibling?.name === 'Equals' && /^(document|window)\b/.test(s(x.nextSibling.nextSibling!)) && !refs(s(x)).length) { undeclare(n, s(x)); again = true; } }
  for (const n of all) if (n.name === 'VariableName' && !gone(n)) { const t = s(n), why = !all.some(d => d.name === 'VariableDefinition' && s(d) === t) && NOT.find(([re]) => re.test(real.get(t) ?? t))?.[1]; if (why) no(n, n.parent?.name === 'MemberExpression' && /addEventListener/.test(s(n.parent)) ? NOT[6]![1] : why); } else if (n.name === 'NewExpression' && !gone(n) && /Loader$/.test(kindOf(n))) no(n, NOT[2]![1]);
  if (doubt.size) return { ok: false, change: [...doubt] };

  // ── put together ──
  const inText = all.filter(n => n.name === 'TemplateString');
  /** A part of the code with its cuts, moved to its new depth. */
  const piece = (from: number, to: number, skip: { from: number; to: number } | null, depth: number): string => {
    const mine = cuts.filter(c => c.from >= from && c.to <= to && !(skip && c.from >= skip.from && c.to <= skip.to) && !cuts.some(d => d !== c && d.from <= c.from && d.to >= c.to && d.to - d.from > c.to - c.from));
    if (skip) mine.push({ from: skip.from, to: skip.to, put: '' });
    let out = '', at = from;
    for (const c of mine.sort((a, b) => a.from - b.from)) { out += marked(at, c.from); at = c.to; if (c.put) out += c.put; else { out += '\u0001'; if (/^;/.test(code.slice(at))) at++; } }
    out += marked(at, to);
    const rows = out.split('\n').flatMap(l => { const t = l.replaceAll('\u0001', ''); return l !== t && /^\s*(\/\/.*)?$/.test(t.replaceAll('\u0002', '')) ? [] : [t.trimEnd()]; });
    const deep = Math.min(...rows.filter(l => l.trim() && !l.startsWith('\u0002')).map(l => /^[ \t]*/.exec(l)![0].length), 99);
    return rows.map(l => (l.startsWith('\u0002') ? l.slice(1) : l.trim() ? ' '.repeat(depth) + l.slice(deep) : '')).join('\n').replace(/^\s*\n/, '').replace(/\n{3,}/g, '\n\n').trimEnd();
  };
  /** A line that begins inside a text of several lines stays as it is. */
  const marked = (from: number, to: number): string => { let o = ''; for (let i = from; i < to; i++) { o += code[i]; if (code[i] === '\n' && inText.some(t => t.from <= i && t.to > i + 1)) o += '\u0002'; } return o; };
  const whole = base === top ? [0, code.length] as const : [base.from + 1, base.to - 1] as const;
  let layer = piece(whole[0], whole[1], shell, 6);
  const update = body ? piece(body.from + 1, body.to - 1, null, 10) : '';
  if (names.seconds) { need('t'); need('since'); }
  if (behind) {
    const b = need('back');
    layer += `\n\n      // The colour behind everything: a ball around the camera.\n      const ${b} = new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.MeshBasicMaterial({ color: ${behind}, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false }));\n      ${b}.renderOrder = -1000;\n      ${scene}.add(${b});`;
    lines.push(`${b}.position.copy(${camera}.position);`, `${b}.scale.setScalar(${camera}.far / 2);`);
  }
  if (names.seconds) lines.unshift(`const ${names.seconds} = (${names.t} - ${names.since}) / 1000;`);
  const given = (keys: string[]) => keys.filter(k => names[k]).map(k => (names[k] === k ? k : `${k}: ${names[k]}`)), at = (l: string[]) => (l.length ? `{ ${l.join(', ')} }` : '');
  const used = group.filter(([, b]) => new RegExp(`(?<![\\w$.])${b.replace(/\$/g, '\\$')}(?![\\w$])`).test(layer + update));
  if (used.length) heads.push(`const { ${used.map(([a, b]) => (a === b ? a : `${a}: ${b}`)).join(', ')} } = THREE;`);
  const result = `// From a web page. The app draws it, and gives the time.
export default function make(${at(['THREE', ...given(['stage'])])}) {
${heads.map(h => `  ${h}\n`).join('')}  return {
    layer(${at(given(['random']))}) {
${layer}

      return {
        group: ${scene},
        ${camera === 'camera' ? 'camera' : `camera: ${camera}`},
        update(${at(given(['t', 'since', 'dt']))}) {
${[...lines.map(l => `          ${l}`), ...(update ? [update] : [])].join('\n')}
        },
      };
    },
  };
}
`;
  const bad = read(result).fault;
  return bad ? { ok: false, change: ['It could not be rewritten safely. Start from New from, and copy the parts that make the things into layer().'] } : { ok: true, code: result, said: [...said] };
}
