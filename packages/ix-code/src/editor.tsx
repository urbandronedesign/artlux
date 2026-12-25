// The text field: CodeMirror, with what it knows of this node: its pins, THREE, and what the app gives. It decides nothing; the page does.
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab, redo, undo } from '@codemirror/commands';
import { javascriptLanguage, localCompletionSource } from '@codemirror/lang-javascript';
import { cppLanguage } from '@codemirror/lang-cpp';
import { bracketMatching, foldGutter, foldKeymap, HighlightStyle, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { lintGutter, setDiagnostics } from '@codemirror/lint';
import type { Diagnostic } from '@codemirror/lint';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import { Annotation, Compartment, EditorSelection, EditorState, Prec, StateEffect, StateField } from '@codemirror/state';
import { Decoration, drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, hoverTooltip, keymap, lineNumbers, ViewPlugin } from '@codemirror/view';
import type { DecorationSet, ViewUpdate } from '@codemirror/view';
import { tags as T } from '@lezer/highlight';
import { change } from './sync.ts';
import { completions, SHADER_WORDS, shaderWords } from './words.ts';
import type { Knows } from './words.ts';

export interface Asks { typed: (text: string) => void; now: () => void; undo: (back: boolean) => boolean; /** True: the page has put it in itself. */ pasted: (text: string) => boolean }
export interface Mark { from: number; to: number; lost: boolean }

// Grey on grey: here colour says a fault or a choice. Weight and slope tell the words apart, and the names of the pins stand on a ground of their own.
const LOOK = HighlightStyle.define([
  { tag: T.comment, color: 'var(--text-3)', fontStyle: 'italic' }, { tag: [T.keyword, T.modifier, T.operatorKeyword], color: 'var(--text-2)', fontWeight: '600' },
  { tag: [T.punctuation, T.bracket, T.operator], color: 'var(--text-2)' }, { tag: [T.string, T.special(T.string), T.regexp, T.number, T.bool, T.null], color: 'var(--text-1)' }, { tag: T.string, fontStyle: 'italic' },
  { tag: [T.function(T.definition(T.variableName)), T.function(T.definition(T.propertyName)), T.definition(T.className)], fontWeight: '600' },
]);
const THEME = EditorView.theme({
  '&': { height: '100%', fontSize: '12.5px', color: 'var(--text-1)', backgroundColor: 'transparent' }, '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: "'IBM Plex Mono', ui-monospace, Consolas, monospace", lineHeight: '1.6', overflow: 'auto' }, '.cm-content': { caretColor: 'var(--text-1)', padding: '6px 0 40px' }, '.cm-line': { padding: '0 12px 0 6px' },
  '.cm-gutters': { backgroundColor: 'transparent', border: 'none', color: 'var(--text-3)' }, '.cm-lineNumbers .cm-gutterElement': { padding: '0 4px 0 6px', minWidth: '28px' }, '.cm-foldGutter .cm-gutterElement': { width: '12px', cursor: 'pointer', color: 'var(--text-3)' }, '.cm-foldGutter .cm-gutterElement [title="Fold line"]': { opacity: '0.35' }, '.cm-gutters:hover .cm-foldGutter .cm-gutterElement [title]': { opacity: '1' }, '.cm-gutter-lint': { width: '12px' }, '.cm-gutter-lint .cm-gutterElement': { padding: '0' },
  '.cm-lint-marker': { width: '8px', height: '8px', margin: '6px 2px' }, '.cm-lint-marker-error': { content: 'none', borderRadius: '9px', background: 'var(--danger)' }, '.cm-lint-marker-warning': { content: 'none', borderRadius: '9px', background: 'var(--warn)' },
  '.cm-activeLine': { backgroundColor: 'rgb(255 255 255 / 0.03)' }, '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--text-1)' },
  '.cm-cursor': { borderLeftColor: 'var(--text-1)', borderLeftWidth: '1.5px' }, '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { background: 'color-mix(in srgb, var(--accent) 32%, transparent)' }, '.cm-selectionMatch': { backgroundColor: 'rgb(255 255 255 / 0.1)' },
  '&.cm-focused .cm-matchingBracket': { backgroundColor: 'transparent', outline: '1px solid var(--text-3)' }, '&.cm-focused .cm-nonmatchingBracket': { backgroundColor: 'transparent', outline: '1px solid var(--danger)' },
  '.cm-pin': { backgroundColor: 'var(--surface-3)', borderRadius: '3px', padding: '1px 0' }, '.cm-nopin': { textDecoration: 'underline dashed var(--warn)', textUnderlineOffset: '4px' },
  '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy var(--danger)', textUnderlineOffset: '3px' }, '.cm-lintRange-warning': { backgroundImage: 'none' }, '.cm-lintPoint:after': { borderBottomColor: 'var(--danger)' },
  '.cm-foldPlaceholder': { background: 'var(--surface-3)', border: 'none', color: 'var(--text-2)', padding: '0 5px' },
  '.cm-tooltip': { background: 'var(--surface-2)', border: '1px solid var(--line-2)', borderRadius: 'var(--r-md)', boxShadow: 'var(--e-2)', color: 'var(--text-1)', overflow: 'hidden' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'inherit', fontSize: '12px', maxHeight: '190px' }, '.cm-tooltip-autocomplete > ul > li': { padding: '3px 10px !important', display: 'flex', gap: '14px' }, '.cm-tooltip-autocomplete > ul > li[aria-selected]': { background: 'var(--surface-3) !important', color: 'var(--text-1) !important', boxShadow: 'inset 2px 0 0 var(--accent)' },
  '.cm-completionLabel': { flex: '1' }, '.cm-completionMatchedText': { textDecoration: 'none', fontWeight: '600' }, '.cm-completionDetail': { color: 'var(--text-2)', fontStyle: 'normal', margin: '0' }, '.cm-completionInfo': { padding: '6px 10px', maxWidth: '240px' },
  '.cm-diagnostic': { padding: '6px 10px', borderLeft: '2px solid var(--danger)', font: "400 12px/1.4 'IBM Plex Sans', system-ui, sans-serif" }, '.cm-diagnostic-warning': { borderLeftColor: 'var(--warn)' }, '.cm-diagnosticAction': { margin: '6px 6px 0 0', padding: '3px 9px', background: 'var(--surface-3)', border: '1px solid var(--line-2)', borderRadius: 'var(--r-md)', color: 'var(--text-1)', font: 'inherit', cursor: 'pointer' },
  '.cm-panels': { background: 'var(--surface-1)', color: 'var(--text-1)' }, '.cm-panels.cm-panels-top': { borderBottom: '1px solid var(--line-1)' },
  '.cm-panel.cm-search': { padding: '5px 26px 5px 8px', display: 'flex', flexWrap: 'wrap', gap: '4px 6px', alignItems: 'center', font: "400 12px/1.35 'IBM Plex Sans', system-ui, sans-serif" }, '.cm-panel.cm-search br': { display: 'none' }, '.cm-panel.cm-search::after': { content: '""', order: '1', flexBasis: '100%' }, '.cm-panel.cm-search [name^=replace]': { order: '2' }, '.cm-panel.cm-search label': { display: 'inline-flex', alignItems: 'center', gap: '4px', margin: '0', fontSize: '12px', color: 'var(--text-2)' }, '.cm-panel.cm-search input[type=checkbox]': { accentColor: 'var(--accent)', margin: '0' },
  '.cm-panel.cm-search [name=close]': { top: '6px', right: '8px', color: 'var(--text-2)', fontSize: '16px' }, '.cm-textfield': { height: '24px', flex: '0 1 180px', minWidth: '0', margin: '0', padding: '0 7px', background: 'var(--surface-0)', border: '1px solid var(--line-2)', borderRadius: 'var(--r-sm)', color: 'var(--text-1)', fontSize: '12px' }, '.cm-button': { height: '24px', margin: '0', padding: '0 8px', background: 'var(--surface-2)', backgroundImage: 'none', border: '1px solid var(--line-2)', borderRadius: 'var(--r-md)', color: 'var(--text-1)', fontSize: '12px' },
  '.cm-searchMatch': { backgroundColor: 'rgb(255 255 255 / 0.14)' }, '.cm-searchMatch-selected': { backgroundColor: 'color-mix(in srgb, var(--accent) 45%, transparent)' },
}, { dark: true });

const marks = StateEffect.define<Mark[]>();
const PINS = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(d, tr) { d = d.map(tr.changes); for (const e of tr.effects) if (e.is(marks)) d = Decoration.set(e.value.filter(m => m.to > m.from && m.to <= tr.newDoc.length).map(m => Decoration.mark({ class: m.lost ? 'cm-nopin' : 'cm-pin' }).range(m.from, m.to)), true); return d; },
  provide: f => EditorView.decorations.from(f),
});

/** A long line that is broken goes on a little further in than it began: so the steps of the code stay visible in a narrow place. */
const HANG = ViewPlugin.fromClass(class {
  deco: DecorationSet;
  constructor(v: EditorView) { this.deco = this.make(v); }
  update(u: ViewUpdate) { if (u.docChanged || u.viewportChanged) this.deco = this.make(u.view); }
  make(v: EditorView): DecorationSet {
    const l = [];
    for (const { from, to } of v.visibleRanges) for (let at = from; at <= to;) { const line = v.state.doc.lineAt(at), n = Math.min(16, /^ */.exec(line.text)![0].length) + 2; l.push(Decoration.line({ attributes: { style: `padding-left: calc(6px + ${n}ch); text-indent: -${n}ch` } }).range(line.from)); at = line.to + 1; }
    return Decoration.set(l, true);
  }
}, { decorations: x => x.deco });

/** What a ready word of a shader does, under the mouse. */
const hover = (knows: Knows) => hoverTooltip((v, pos) => {
  const w = v.state.wordAt(pos), name = w && v.state.sliceDoc(w.from, w.to), x = name && [...SHADER_WORDS[knows.shader!], ...knows.words()].find(x => x.name === name);
  return x ? { pos: w!.from, end: w!.to, above: true, create: () => { const dom = document.createElement('div'), sign = document.createElement('code'), about = document.createElement('p'); dom.className = 'k-word'; sign.textContent = x.sign; about.textContent = x.about; dom.append(sign, about); return { dom }; } } : null;
});

const OUTSIDE = Annotation.define<boolean>();
export class Editor {
  readonly view: EditorView;
  private readonly past = new Compartment(); private readonly look = new Compartment(); private readonly wrap = new Compartment();
  private wraps = false;
  constructor(parent: HTMLElement, text: string, readOnly: boolean, knows: Knows, asks: Asks) {
    const step = (back: boolean) => (v: EditorView) => (back ? undo : redo)(v) || asks.undo(back);
    this.view = new EditorView({ parent, state: EditorState.create({ doc: text, extensions: [
      Prec.highest(keymap.of([{ key: 'Mod-Enter', run: () => { asks.now(); return true; } }, { key: 'Mod-z', run: step(true) }, { key: 'Mod-y', run: step(false) }, { key: 'Mod-Shift-z', run: step(false) }])),
      this.past.of(history()), this.look.of(EditorState.readOnly.of(readOnly)), this.wrap.of([]),
      lineNumbers(), lintGutter(), foldGutter({ openText: '▾', closedText: '▸' }), highlightActiveLineGutter(), highlightActiveLine(), highlightSpecialChars(), drawSelection(), indentOnInput(), bracketMatching(), closeBrackets(), highlightSelectionMatches(), search({ top: true }), EditorState.phrases.of({ Find: 'Find', next: 'Next', previous: 'Previous', all: 'All', 'match case': 'Same case', regexp: 'Pattern', 'by word': 'Whole word', replace: 'Replace', 'replace all': 'Replace all', Replace: 'Replace with' }),
      EditorState.allowMultipleSelections.of(true), EditorState.tabSize.of(2), indentUnit.of('  '), EditorState.lineSeparator.of('\n'),
      EditorView.domEventHandlers({ paste: (e, v) => { const t = e.clipboardData?.getData('text/plain'); if (!t || !asks.pasted(t)) return false; e.preventDefault(); return true; } }),
      knows.shader ? [cppLanguage, hover(knows)] : javascriptLanguage, syntaxHighlighting(LOOK), autocompletion({ override: knows.shader ? [shaderWords(knows)] : [completions(knows), localCompletionSource], icons: false, maxRenderedOptions: 60 }), PINS, THEME,
      keymap.of([...closeBracketsKeymap, ...completionKeymap, ...searchKeymap, ...foldKeymap, ...historyKeymap.filter(k => !/^Mod-(y|z|Shift-z)$/.test(k.key ?? '')), ...defaultKeymap, indentWithTab]),
      EditorView.contentAttributes.of({ 'aria-label': 'Code', spellcheck: 'false' }),
      EditorView.updateListener.of(u => { if (u.docChanged && !u.transactions.some(t => t.annotation(OUTSIDE))) asks.typed(u.state.doc.toString()); }),
    ] }) });
  }
  get text(): string { return this.view.state.doc.toString(); }
  get line(): number { const s = this.view.state; return s.doc.lineAt(s.selection.main.head).number; }
  /** Text that did not come from this keyboard. The steps of the editor are forgotten: taken back over a text that changed under them, they would write words twice. */
  put(text: string): void {
    const c = change(this.text, text.replace(/\r\n?/g, '\n'));
    if (!c) return;
    this.view.dispatch({ changes: c, annotations: OUTSIDE.of(true) });
    this.view.dispatch({ effects: this.past.reconfigure([]) }); this.view.dispatch({ effects: this.past.reconfigure(history()) });
  }
  /** Another whole text, by the hand of the author: Ctrl+Z brings the old one back. */
  paste(text: string): void { this.view.dispatch({ changes: { from: 0, to: this.view.state.doc.length, insert: text }, selection: EditorSelection.cursor(0), scrollIntoView: true, userEvent: 'input.paste' }); }
  /** What the page writes for the author, as if they had typed it. */
  type(text: string): void { const s = this.view.state.selection.main; this.view.dispatch({ changes: { from: s.from, to: s.to, insert: text }, selection: { anchor: s.from + text.length }, userEvent: 'input' }); this.view.focus(); }
  show(list: Diagnostic[], pins: Mark[]): void { const n = this.view.state.doc.length, at = (x: number) => Math.min(n, Math.max(0, x)); this.view.dispatch(setDiagnostics(this.view.state, list.map(d => ({ ...d, from: at(d.from), to: at(d.to) }))), { effects: marks.of(pins) }); }
  go(line: number, column = 1): void { const d = this.view.state.doc, l = d.line(Math.min(d.lines, Math.max(1, line))), at = Math.min(l.to, l.from + column - 1); this.view.dispatch({ selection: EditorSelection.cursor(at), effects: EditorView.scrollIntoView(at, { y: 'center' }) }); this.view.focus(); }
  set readOnly(on: boolean) { this.view.dispatch({ effects: this.look.reconfigure(EditorState.readOnly.of(on)) }); }
  /** In a narrow place long lines are broken. */
  set narrow(on: boolean) { if (on === this.wraps) return; this.wraps = on; this.view.dispatch({ effects: this.wrap.reconfigure(on ? [EditorView.lineWrapping, HANG] : []) }); }
}
