// The page Code: the editor of `@artlux/ix-code` for the node that was opened, or that is chosen. Its picture is the live one, its faults are those of the node.
/// <reference path="./env.d.ts" />
import { createContext, memo, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CodePage as Page, codeSettings, settingEdits } from '@artlux/ix-code';
import type { CodeHow, CodeProblem, CodeSettings, Drafts, LiveValues } from '@artlux/ix-code';
import { AS_SCREEN, OWN_SIZE } from '@artlux/ix-contracts';
import type { Edit, Id, Problem, Project, Value } from '@artlux/ix-contracts';
import { pinsOfNode } from '@artlux/ix-project';
import { useApi, useStore } from './api.ts';
import { codeNodes, isWired, languageOf, movePins, takeKeys } from './code.ts';
import type { CodeNode } from './code.ts';
import { Look } from './fields.tsx';
import { LooksContext, LookView } from './look.tsx';
import { hasCode } from './looks.ts';
import { useRun } from './machine.tsx';
import { graphAt, own, resolve, trailTo } from './model.ts';
import { inputNow, outputNow } from './values.ts';

/** What is known of shaders: the canvas draws none, so whoever draws them says it. Without it the page has the first codes only, and faults show when it is drawn. Always the same object. */
export interface CoderSide {
  starts: readonly { name: string; about: string; code: string; for: 'shader' | 'material' }[];
  /** The ready functions. */ words: readonly { name: string; sign: string; about: string }[];
  /** Where a text waits that cannot run yet. Without it: the store of the window, which the host may empty. */ drafts?: Drafts;
  /** A fault that can be told without drawing. */ check(code: string, of: 'shader' | 'material'): { text: string; line?: number } | null;
}
export const CoderContext = createContext<CoderSide | undefined>(undefined);
/** Lines of the author's own text, from 1. Who runs the code may know them. */
export type LinedProblem = Problem & { line?: number; column?: number };
export const TroublesContext = createContext<readonly Problem[]>([]);
/** The help is a copy that goes: its drafts are not kept beside those of real pieces. */
const passing = (): Drafts => { const all = new Map<string, NonNullable<ReturnType<Drafts['get']>>>(); return { get: id => all.get(id) ?? null, put: (id, d) => { if (d) all.set(id, d); else all.delete(id); } }; }, HELP = passing();
const NOWHERE: Id[] = ['?'];

/** Which one it shows: the one that was opened or chosen last, else the first. */
function useWhich(project: Project): { cur: CodeNode | undefined; all: CodeNode[]; trail: Id[] | undefined } {
  const api = useApi(), at = useStore(api.view, v => v.code), all = useMemo(() => codeNodes(project), [project]), cur = (at && all.find(x => x.path === at.path && x.node === at.node)) ?? all[0];
  return { cur, all, trail: at && cur && cur.path === at.path && cur.node === at.node ? at.trail : undefined };
}
/** Its name, and the others to go to. In the bar of whoever holds the page. */
export function CodeName({ project }: { project: Project }) {
  const api = useApi(), { cur, all } = useWhich(project), key = (x: CodeNode) => `${x.path} ${x.node}`;
  if (!cur) return null;
  // Not one of the fields that are closed while one only looks: another code may be read.
  return all.length < 2 ? <span className="code-name">{cur.name}</span> : <select className="code-name" aria-label="Which code" title="Which code" value={key(cur)} onChange={e => { const x = all.find(x => key(x) === e.currentTarget.value)!; api.show(x.path, x.node); api.view.set({ code: { path: x.path, node: x.node, trail: trailTo(api.project, x.path) ?? [] } }); }}>{all.map(x => <option key={key(x)} value={key(x)}>{x.name}</option>)}</select>;
}
export const CodeArea = memo(function CodeArea({ project }: { project: Project }) {
  const api = useApi(), at = useStore(api.view, v => v.code), sel = useStore(api.now, n => n.sel), { cur, trail: given } = useWhich(project), root = useRef<HTMLDivElement>(null), path = cur?.path ?? 'root';
  // It follows what is chosen on the canvas.
  useEffect(() => {
    if (sel?.is !== 'nodes' || sel.ids.length !== 1) return;
    const n = own(graphAt(api.project, sel.path)?.nodes, sel.ids[0]!), old = api.view.get().code;
    if (n && hasCode(n.use) && !(old?.path === sel.path && old.node === sel.ids[0] && old.trail.join('/') === sel.trail.join('/'))) api.view.set({ code: { path: sel.path, node: sel.ids[0]!, trail: sel.trail } });
  }, [sel]);
  useEffect(() => { if (takeKeys()) root.current?.querySelector<HTMLElement>('.cm-content')?.focus(); }, [at]);
  const trail = useMemo(() => { if (path === 'root') return []; const h = given && resolve(project, { at: 'graph', trail: given }); return h && h.path === path && h.trail.length === given!.length ? given! : trailTo(project, path) ?? NOWHERE; }, [project, path, given]), way = trail.join('/'), same = useMemo(() => trail, [way]);
  return <div ref={root} className="code-area">{cur ? <One key={`${cur.path} ${cur.node}`} project={project} path={cur.path} node={cur.node} trail={same} /> : <p className="mute">No code yet: add a ThreeJS or a Shader on the canvas.</p>}</div>;
});

function One({ project, path, node, trail }: { project: Project; path: string; node: Id; trail: Id[] }) {
  const api = useApi(), look = useContext(Look), looks = useContext(LooksContext), coder = useContext(CoderContext), troubles = useContext(TroublesContext), run = useRun(trail), n = graphAt(project, path)!.nodes[node]!, language = languageOf(n.use), was = codeSettings(n.set), of = language === 'three' ? null : language;
  const shader = useMemo(() => (coder && of ? { starts: coder.starts.filter(s => s.for === of), words: coder.words, check: (t: string) => coder.check(t, of) } : null), [coder, of]);
  const problems = useMemo(() => troubles.filter(x => (x.part ?? 'root') === path && x.node === node).map((x: LinedProblem): CodeProblem => ({ message: x.text, level: x.level, ...(x.line !== undefined && { line: x.line }), ...(x.column !== undefined && { column: x.column }) })), [troubles, path, node]);
  // Whoever writes a size wants that one, and not that of the screen.
  const sizeEdits = (old: Record<string, Value> | undefined, set: CodeSettings): Edit[] => { const w = codeSettings(old); return old?.Size === AS_SCREEN && (w.Width !== set.Width || w.Height !== set.Height) ? [{ do: 'setSetting', graph: path, id: node, name: 'Size', value: OWN_SIZE }] : []; };
  const change = (set: CodeSettings, how: CodeHow): void | { reason: string } => {
    const p = api.project, now = own(graphAt(p, path)?.nodes, node);
    if (!now || !hasCode(now.use)) return { reason: 'This node is not in the project any more' };
    const no = api.write([...sizeEdits(now.set, set), ...settingEdits(path, node, codeSettings(now.set), set), ...movePins(p, path, node, [...(how.renamed ? [how.renamed] : []), ...(how.moved ?? [])])], how.merge);
    return no === null ? undefined : { reason: no };
  };
  const values = (): LiveValues | null => {
    const r = run(), f = api.painter.now, p = api.project, spec = pinsOfNode(p, path, node, api.pins);
    if (r === undefined || !spec) return null;
    return { inputs: Object.fromEntries(spec.in.map(i => [i.name, inputNow(p, f, path, r, node, i)])), outputs: Object.fromEntries(spec.out.filter(o => o.kind !== 'event').map(o => [o.name, outputNow(f, r, node, o.name)])), fired: Object.fromEntries(spec.out.filter(o => o.kind === 'event').map(o => [o.name, api.painter.fired.get(`${r}/${node}.${o.name}`) ?? -1])) };
  };
  // A thing for the table is seen there. A material is drawn alone, on a ball.
  const pin = language === 'material' ? 'Material' : was.Space === 'Table' && language === 'three' ? null : 'Picture', [box] = useState(() => Object.assign(document.createElement('div'), { className: 'code-look' }));
  return <><Page id={`${api.view.get().origin} ${path} ${node}`} language={language} code={was.Code} pins={was.Pins} space={was.Space} width={was.Width} height={was.Height} asScreen={n.set?.Size === AS_SCREEN} onChange={change} wired={(side, name) => isWired(api.project, path, node, side, name)} typed={name => { const v = own(own(graphAt(api.project, path)?.nodes, node)?.in, name); return v && 'value' in v ? v.value : undefined; }} problems={problems} values={values} picture={looks && pin ? box : null} readOnly={look} {...(shader ?? {})} {...(api.small ? { drafts: HELP } : coder?.drafts && { drafts: coder.drafts })} onUndo={() => api.history?.undo()} onRedo={() => api.history?.redo()} />
    {looks && pin && createPortal(<LookView trail={trail} node={node} pin={pin} most={60} />, box)}</>;
}
