// The rules for the code of a node, given when somebody is about to write one. They are the skills of ix-code, in parts: a small model loses the thread in all of it at once.
import { SKILLS } from './skills.ts';

const FIRST = 7000;
interface Part { title: string; text: string }
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** The parts under each heading. What stands before the first one, and how to answer in a chat, is not for somebody with tools. */
function parts(skill: string): Part[] {
  // A # inside of code is no heading.
  const out: Part[] = []; let code = false;
  for (const l of skill.split('\n')) { if (/^\s*```/.test(l)) code = !code; const h = code ? null : /^##+ (.+)/.exec(l); if (h) out.push({ title: h[1]!, text: l }); else if (out.length) out.at(-1)!.text += `\n${l}`; }
  return out.filter(p => plain(p.title) !== 'what to answer').map(p => ({ ...p, text: p.text.trim() }));
}
/** Somebody says that it is not smooth, in their own words. "smooth" and "slow" alone are a Damper. */
const SLOW = /^(?:(?:make |run |runs |is )?(?:(?:it|this|the|a|my|3d|scene|piece) )*(?:is |run |runs )?(?:too slow|too heavy|smoother|faster|lighter|stutters|lags)|(?:too many )?draw(?:ings| calls?)|performance|optimi[sz]e(?: (?:the|this|a|scene|piece))*|fps|frame ?rate)$/, COPIES = /^(?:(?:gpu )?instanc(?:ing|es)|instanced mesh|lod|levels? of detail|light and full models?)$/;
/** The node that these words mean, beside the advice: one asks for copies and gets both. */
export const nodeFor = (words: string): string | null => (COPIES.test(plain(words)) ? 'copy to points' : /^\S+$/.test(words.trim()) ? words : null);
/** How a scene is built from nodes: the rules, and the rest part by part. Only for these words: "3D scene" is a recipe, "scene light" a search. */
function scene(w: string, text: string | undefined): string | null {
  w = SLOW.test(w) ? 'scene too heavy' : COPIES.test(w) ? 'scene many copies' : w;
  const m = /^(?:how (?:to|do i) (?:build|make) (?:a |an )?)?(?:node )?scenes?(?: rules?| ideas?)?(?: (.+))?$/.exec(w); if (!m || !text || w === 'scene' || w === 'scenes') return null;
  const all = parts(text), named = all.filter(p => plain(p.title) === m[1]), hit = m[1] ? named : all.slice(0, 1); if (!hit.length) return null;
  const more = all.filter(p => !hit.includes(p)).map(p => `"scene ${plain(p.title)}"`);
  return `${hit.map(p => p.text).join('\n\n')}\n\nMore, with find: ${more.join(', ')}. Pins and values of a node: find with its name.`;
}
/** A piece for people who come and go. All of it at once: whoever reads only how it is built has no plan. */
const PEOPLE = /^(?:how (?:to|do i) )?(?:(?:plan|build|make|design|try|tell) )?(?:an? |the |our |interactive )*(?:experiences?|visitors?|visitor journey|visits?|several (?:people|visitors|persons|users)|(?:many|more|multiple) (?:people|visitors|users)|multi ?users?|stor(?:y|ies)|storytelling|narrati(?:on|ve)|invitations?|invite|exhibits?|scenario|together|everybody|everyone|crowd)(?: for (?:several|many|two|more) (?:people|visitors|persons))?$/;
function experience(w: string, text: string | undefined): string | null {
  if (!text || !PEOPLE.test(w)) return null;
  return `${text.slice(text.indexOf('\n') + 1).trim()}\n\nRecipes, with find: "Several people do one thing together", "Everybody answers a question", "A story with answers and points", "Back to rest when nobody is there".`;
}
/** How a piece is cut into parts. "subpatch" and "makeParts" alone are the edit. */
const READ = /^(?:how (?:to|do i) )?(?:(?:make|plan|build|write|keep|clean up|tidy) )?(?:an? |the |my |this )*(?:(?:readable|clear|clean|tidy|legible) (?:(?:sub)?patch(?:es)?|pages?|canvas|graphs?|pieces?|projects?|nodes)|(?:(?:sub)?patch(?:es)?|canvas|piece|project|page|nodes) (?:readable|clear|tidy|clean)|readable|readability|hard to read|too many nodes|plan (?:the )?parts|dead wires?)$/;
function readable(w: string, text: string | undefined): string | null { return text && READ.test(w) ? text.slice(text.indexOf('\n') + 1).replace(/^\*\*In a script:\*\*.*\n?/m, '').trim() : null; }
/** Maths: when one line, when single nodes, and what can stand in the line. */
const MATHS = /\b(?:formulas?|formules?|maths?|expressions?|calculations?)\b/, BESIDE = /^(?:(?:formulas?|formules?|maths?|expressions?|calculations?|artlux|1|how|to|do|i|write|use|make|an?|the|une?|nodes?|syntax|language|functions?|words?|signs?|operators?|examples?|rules?|help|skill|guide|reference|in|one|line|or|and|with|of|for|numbers?|values?|several|steps?|if|floor|min|max|round|calculate|expr)(?: |$))+$/;
function formula(w: string, text: string | undefined): string | null { return text && MATHS.test(w) && BESIDE.test(w) ? text.slice(text.indexOf('\n') + 1).trim() : null; }
/** `words`: the name of the node, and what of it is asked. Null: no skill is meant. `next`: the tool that takes the code. */
export function skill(words: string, next: string, skills: Record<string, string> = SKILLS): string | null {
  // "three objects" is a number, "three" alone is the node.
  const w = plain(words), m = /^(artlux )?(three ?js|threejs node|three(?=(?: node| code| 1)*$)|shader ?material|shader|glsl)( node| code| 1)*(?= |$)/.exec(w);
  if (!m) return experience(w, skills.experience) ?? readable(w, skills.readable) ?? formula(w, skills.formula) ?? scene(w, skills['node-scenes']);
  const three = m[2]!.startsWith('three'), name = three ? 'ThreeJS' : /material/.test(m[2]!) ? 'ShaderMaterial' : 'Shader', text = skills[three ? 'threejs-node' : 'shader-node'];
  if (!text) return null;
  const all = parts(text), asked = w.slice(m[0].length).trim(), rest = asked.split(' ').filter(x => x.length > 1 && !/^(in|an|the|or|and|for|from|with|of|how|to|when)$/.test(x)), own = all.filter(p => plain(p.title) === asked), hit = own.length ? own : rest.length ? all.filter(p => rest.some(x => plain(p.title).split(' ').includes(x))) : [];
  if (rest.length && !hit.length) return null;
  // The two shaders share one text: the part of the one that is asked for comes first, and that of the other is only named.
  const mine = `a ${name}`.toLowerCase(), other = name === 'Shader' ? 'a shadermaterial' : name === 'ShaderMaterial' ? 'a shader' : '';
  all.sort((a, b) => Number(plain(b.title) === mine) - Number(plain(a.title) === mine));
  const last = all.at(-1);
  let size = last?.text.length ?? 0;
  const shown = hit.length ? hit : all.filter((p, i) => p === last || plain(p.title) !== other && (size += p.text.length) < FIRST || i === 0), more = all.filter(p => !shown.includes(p));
  return `The code of a ${name}. Give the whole code to ${next}${three ? ', with the comment /* pins … */ in it: the pins are made from it' : ''}.\n\n${shown.map(p => p.text).join('\n\n')}${more.length ? `\n\nMore, with find: ${more.map(p => `"${name} ${p.title}"`).join(', ')}.` : ''}\nNow call ${next} with your code and "as": "${name}".`;
}
