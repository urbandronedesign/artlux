// The reference of the nodes of ArtLux Interactive (docs/INTERACTIVE-NODES.md), made from the library itself, as the page of the shader nodes is.
//
// Every fact comes from where the app takes it: pins and texts from ix-contracts (`nodeSheet`, which the part *Read* of the help shows too), the order from
// the node browser, "Try this" from the help patches, and what may be wired into what by ASKING the functions that decide it in the app. Nothing is told twice.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), esbuild = require('esbuild');
const ROOT = path.join(__dirname, '..'), pk = (p) => JSON.stringify(path.join(ROOT, 'packages', p).replace(/\\/g, '/'));

let app;
function load() {
  if (app) return app;
  const out = path.join(os.tmpdir(), `artlux-interactive-nodes-${process.pid}.cjs`);
  esbuild.buildSync({ stdin: { resolveDir: ROOT, loader: 'ts', contents: `
      export * from ${pk('ix-contracts/src/index.ts')};
      export { HELP } from ${pk('ix-help/src/index.ts')};
      export { canWire, wayOut } from ${pk('ix-project/src/core.ts')};
      export { convert } from ${pk('ix-graph/src/convert.ts')};
      export { shelves } from ${pk('ix-canvas/src/search.ts')};
      export { helpKey } from ${pk('ix-canvas/src/helps.ts')};` }, outfile: out, bundle: true, platform: 'node', format: 'cjs', logLevel: 'silent', alias: Object.fromEntries(fs.readdirSync(path.join(ROOT, 'packages')).filter((d) => d.startsWith('ix-')).flatMap((d) => { const own = path.join(ROOT, 'packages', d), { exports: e } = JSON.parse(fs.readFileSync(path.join(own, 'package.json'), 'utf8')), more = e && typeof e === 'object' ? Object.entries(e).filter(([k, f]) => k !== '.' && !k.includes('*') && typeof f === 'string') : []; return [...more.map(([k, f]) => [`@artlux/${d}${k.slice(1)}`, path.join(own, f)]), [`@artlux/${d}`, path.join(own, 'src', 'index.ts')]]; }).filter(([, f]) => fs.existsSync(f))) });
  try { return (app = require(out)); } finally { fs.rmSync(out, { force: true }); }
}

/** A text of the app is no markdown: `*` is the name of a node. */
const md = (s) => String(s).replace(/([*_`<|])/g, '\\$1').replace(/\n/g, ' ');
/** Without a column that would be empty in every row. */
function table(heads, rows) {
  const keep = heads.map((_, i) => i === 0 || rows.some((r) => r[i])), line = (r) => `| ${r.filter((_, i) => keep[i]).join(' | ')} |`;
  return [line(heads), line(heads.map(() => '---')), ...rows.map(line), ''];
}
const pinName = (p) => `**${md(p.name)}**${p.seldom ? ' (More)' : ''}`;

function kinds() {
  const { KIND_SAYS, canWire, convert, wayOut, hexOf, MAX_COPIES } = load(), all = Object.keys(KIND_SAYS), out = [];
  out.push(...table(['Kind', 'What it is'], all.map((k) => [k, KIND_SAYS[k]])));
  out.push('**A wire goes from an output to an input of the same kind.** These wires go too:', '');
  const tell = { number: [0.4, 0.7], switch: [false, true] }, say = (v) => (typeof v === 'boolean' ? (v ? 'on' : 'off') : typeof v === 'number' ? String(v) : hexOf(v)), rows = [];
  for (const from of all) for (const to of all) if (from !== to && to !== 'list' && canWire(from, to)) {
    if (!tell[from]) throw new Error(`gen-interactive-docs: no example for a wire from ${from} to ${to}`);
    rows.push([from, to, tell[from].map((v) => `${say(v)} becomes ${say(convert(v, { name: 'A', kind: to }))}`).join('; ')]);
  }
  const lists = all.filter((k) => k !== 'list' && canWire(k, 'list')), never = all.filter((k) => k !== 'list' && !canWire(k, 'list'));
  rows.push([`every kind but ${never.join(' and ')}`, 'list', 'it becomes a list with one value in it']);
  if (lists.length + never.length !== all.length - 1) throw new Error('gen-interactive-docs: the kinds do not add up');
  out.push(...table(['From', 'To', 'What happens'], rows));
  out.push('Where the table of an input names a second kind, that kind goes there too. All other wires are refused. Often one node between the two helps, and the app says which one:', '');
  const ways = new Map();
  for (const from of all) for (const to of all) { const w = !canWire(from, to) && wayOut(from, { name: 'A', kind: to }).replace(/^\. /, ''); if (w) ways.set(w, [...(ways.get(w) ?? []), [from, to]]); }
  out.push(...table(['From', 'To', 'The way'], [...ways].map(([w, l]) => [[...new Set(l.map((x) => x[0]))].join(', '), [...new Set(l.map((x) => x[1]))].join(', '), w])));
  out.push(`A list may make ${MAX_COPIES.toLocaleString('en-US')} copies at most. What comes after is not drawn, and the node says so.`);
  return out.join('\n').trimEnd();
}

const STANDS = { root: 'It stands on the first page of the project, not inside a block.', puck: 'It stands only inside a puck UI.' };
function node(f, seen) {
  const { nodeSheet, HELP, helpKey, LIBRARY } = load(), s = nodeSheet(f.key), out = [`### ${md(f.name)}${f.bracket ? ` [${f.bracket}]` : ''}`, '', md(s ? s.about : f.about), ''];
  if (s) {
    if (s.place) out.push(STANDS[s.place], '');
    if (s.in.length) out.push(...table(['Input', 'Takes', 'Starts at', 'Limits or choices', 'Meaning'], s.in.map((p) => [pinName(p), p.takes, md(p.start), md(p.limits), md(p.about)])));
    if (s.set.length) out.push(...table(['Setting', 'Kind', 'Starts at', 'Limits or choices', 'Meaning'], s.set.map((p) => [pinName(p), p.takes, md(p.start), md(p.limits), md(p.about)])));
    if (s.out.length) out.push(...table(['Output', 'Gives', 'Limits', 'Meaning'], s.out.map((p) => [pinName(p), p.takes, md(p.limits), md(p.about)])));
    if (s.changes) out.push('Its inputs and outputs change with its settings or its code. Above are those of a new one.', '');
  }
  const key = helpKey(f.key), h = HELP[key];
  if (!h) throw new Error(`gen-interactive-docs: ${f.key} has no help patch`);
  // One help for a part, wherever it stands on a shelf: told at the first.
  if (!seen.has(key)) {
    seen.add(key); out.push(`**Try this (F1):** ${md(h.tryThis)}`, '');
    // More patches about the same node, as `own:film`: they have no shelf, and say in `use` whose they are.
    const more = Object.keys(HELP).filter((k) => k.includes(':') && HELP[k].use === key);
    for (const k of more) seen.add(k);
    if (more.length) out.push(...table(['More help patches', 'Try this'], more.map((k) => [`**${md(HELP[k].title)}**`, md(HELP[k].tryThis)])));
  }
  if (s) out.push(`Also found by: ${LIBRARY[f.key].tags.map(md).join(', ')}.`, '');
  return out;
}
function nodes() {
  const { shelves, LIBRARY, HELP } = load(), empty = { format: 1, name: '', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } }, out = [], seen = new Set();
  // As the browser shows them, but in the order that is written: there, what cannot stand on the open page goes to the end.
  const { SHELVES } = load(), found = new Map(shelves(empty, 'root', LIBRARY).flatMap((s) => s.groups.flatMap((g) => g.items.map((i) => [i.key, i]))));
  out.push(`**The categories:** ${SHELVES.map((s) => `[${s.name}](#${s.name.toLowerCase()})`).join(' · ')}`, '');
  for (const s of SHELVES) {
    const groups = s.groups.map((g) => ({ ...g, items: g.uses.map((u) => found.get(u) ?? (() => { throw new Error(`gen-interactive-docs: ${u} is not in the node browser`); })()) }));
    out.push(`## ${s.name}`, '', `${s.about}.`, '');
    if (groups.some((g) => g.name)) { for (const g of groups) out.push(`- ${g.name ? `**${g.name}:** ` : ''}${g.items.map((i) => md(i.name)).join(', ')}`); out.push(''); }
    for (const g of groups) for (const i of g.items) out.push(...node(i, seen));
  }
  const lost = Object.keys(HELP).filter((k) => !seen.has(k));
  if (lost.length) throw new Error(`gen-interactive-docs: no node for the help of ${lost.join(', ')}`);
  return out.join('\n').trimEnd();
}
module.exports = { kinds, nodes, load };
if (require.main === module) process.stdout.write(`${kinds()}\n\n${nodes()}\n`);
