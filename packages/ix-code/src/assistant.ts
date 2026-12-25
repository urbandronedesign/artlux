// The text for *Copy for an assistant*: how such code is written, the code as it is, its problems, and room for the wish. Pure.
import { NOW, WISH } from './answer.ts';
import type { CodeSettings } from './edits.ts';
import { note } from './note.ts';
import { readPins } from './pins.ts';

export interface Trouble { line?: number | undefined; text: string }
/** The note that the page reads back (answer.ts). */
export function pinsNote(set: Pick<CodeSettings, 'Pins' | 'Space' | 'Width' | 'Height'>): string {
  const { pins } = readPins(set.Pins), list = (l: unknown[]) => (l.length ? `[\n${l.map(x => `    ${JSON.stringify(x)}`).join(',\n')} ]` : '[]');
  const body = `{ "space": "${set.Space}",${set.Space === 'Table' ? '' : ` "width": ${set.Width}, "height": ${set.Height},`}\n  "inputs": ${list(pins.inputs)},\n  "outputs": ${list(pins.outputs)},\n  "events": ${JSON.stringify(pins.events)} }`;
  // A text on a pin may hold the end of a note.
  return `/* pins\n${body.replaceAll('*/', '*\\/')}\n*/`;
}
export function forAssistant(o: { skill: string; language: 'three' | 'shader' | 'material'; set: CodeSettings; code: string; troubles: readonly Trouble[] }): string {
  const lines = o.code.split('\n'), three = o.language === 'three', text = `${three && !note(o.code) ? `${pinsNote(o.set)}\n` : ''}${o.code.trimEnd()}\n`, fence = '`'.repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map(m => m[0].length + 1)));
  // The line in its own words: models count badly, and the note above moves all numbers.
  const say = (t: Trouble) => { const l = t.line === undefined ? '' : (lines[t.line - 1] ?? '').trim().slice(0, 160); return `- ${l ? `In the line \`${l}\`: ` : ''}${t.text}`; };
  return `${o.skill.replace(/\r\n?/g, '\n').replace(/^---\n[^]*?\n---\n/, '').trim()}\n\n---\n\n${NOW}\n\n${o.code.trim() ? `${fence}${three ? 'js' : 'glsl'}\n${text}${fence}` : 'It is empty.'}\n${three ? '' : `\nIt is a *${o.language === 'shader' ? 'Shader' : 'ShaderMaterial'}*.${o.language === 'shader' ? ` Its picture is ${o.set.Width} × ${o.set.Height} pixels.` : ''}\n`}${o.troubles.length ? `\n# Its problems now\n\n${o.troubles.slice(0, 12).map(say).join('\n')}\n` : ''}\n${WISH}\n\n`;
}
