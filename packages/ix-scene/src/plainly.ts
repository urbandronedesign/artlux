// The words of JavaScript and of three.js for the mistakes that people make here, and what to do. The first words stay as they are: they can be looked up. Pure.
import { nearest } from './file.ts';

/** Which function gives each word: they are often used where nobody gave them. */
const GIVEN_BY: Record<string, string> = { inputs: 'update', out: 'update', pucks: 'update', t: 'update', since: 'update', dt: 'update', random: 'layer', seed: 'layer', THREE: 'make', stage: 'make', table: 'make', assets: 'make', noise: 'make', clouds: 'make', cells: 'make', orbit: 'make', roundedBox: 'make', mergeShapes: 'make', textShape: 'make' };
const TYPES = 'If the code is TypeScript: only JavaScript runs here, so take the types away, such as ": number".';
const KNOWN: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^(\w+) is not defined/, m => Object.hasOwn(GIVEN_BY, m[1]!) ? `Ask for it: ${GIVEN_BY[m[1]!]}({ …, ${m[1]} }).` : m[1] === 'emit' ? 'Ask for it: update({ …, emit }), or tap(hit, emit).' : /^(document|window|requestAnimationFrame|renderer)$/.test(m[1]!) ? 'The app has the page, the renderer and the loop: leave it out.' : ''],
  [/^Class constructor (\w+) cannot be invoked without 'new'/, m => `Write "new" before it: new THREE.${m[1]}(…).`],
  [/^Cannot assign to read only property '(position|rotation|quaternion|scale)'/, m => m[1] === 'scale' ? 'It cannot be exchanged, only changed: scale.set(x, y, z), or scale.setScalar(2).' : m[1] === 'quaternion' ? 'It cannot be exchanged, only changed: quaternion.copy(…).' : `It cannot be exchanged, only changed: ${m[1]}.set(x, y, z), or ${m[1]}.x = 1.`],
  [/\.addAttribute is not a function/, () => 'It is called setAttribute now.'],
  [/^Cannot (?:read|set) properties of (?:undefined|null) \((?:reading|setting) '(.+)'\)/, m => `What stands before ".${m[1]}" is not there: perhaps a name is written wrong, or nothing is wired to this input yet.`],
  [/^await is only valid|^Unexpected reserved word/, () => 'Is it "await"? It may stand only in make(), and then: export default async function make({ … }).'],
  [/^Missing initializer in const declaration|^Unexpected strict mode reserved word|^Unexpected identifier 'as'|^Unexpected token ':'/, () => TYPES],
];
/** `gap`: what was looked for in THREE just before, and is not there. */
export function plainly(text: string, gap = ''): string {
  if (gap && /is not a (constructor|function)|of undefined|undefined \(/.test(text)) return `${text.replace(/\.$/, '')}. ${gap}`;
  for (const [re, say] of KNOWN) { const m = re.exec(text), more = m && say(m); if (more) return `${text.replace(/\.$/, '')}. ${more}`; }
  return text;
}

const COLOUR = 'It is called colorSpace now: texture.colorSpace = THREE.SRGBColorSpace.';
const GONE: Record<string, string> = { Math: 'It is called THREE.MathUtils now.', Geometry: 'Take THREE.BufferGeometry.', Face3: 'Take THREE.BufferGeometry, with setIndex(…).', sRGBEncoding: COLOUR, LinearEncoding: COLOUR, ImageUtils: "Write in make(): await assets.texture('name.jpg')." };
/** Why THREE has no such name. */
export function lacksThree(k: string, names: readonly string[]): string {
  const old = /^(\w+)BufferGeometry$/.exec(k)?.[1], near = nearest(k, names);
  const why = Object.hasOwn(GONE, k) ? GONE[k]! : old && names.includes(`${old}Geometry`) ? `It is called THREE.${old}Geometry now.`
    : /^GLTFLoader$|^DRACOLoader$/.test(k) ? "It is an addon, and there are none here. Write in make(): await assets.gltf('name.glb')."
    : k === 'OrbitControls' ? 'Ask for orbit: make({ THREE, orbit }). Then in layer(): camera: orbit({ distance: 5 }).'
    : k === 'RoundedBoxGeometry' ? 'Ask for roundedBox: make({ THREE, roundedBox }). Then: roundedBox(width, height, depth, radius).'
    : k === 'TextGeometry' || k === 'FontLoader' || k === 'Font' ? "Ask for textShape: make({ THREE, textShape }). Then: textShape('Hello', { size: 1 })."
    : /^(BufferGeometryUtils|mergeGeometries|mergeBufferGeometries)$/.test(k) ? 'Ask for mergeShapes: make({ THREE, mergeShapes }). Then: mergeShapes([shape, shape]).'
    : /^(EffectComposer|RenderPass|UnrealBloomPass|BloomPass)$/.test(k) ? 'There are no steps after the picture here. For glow give it back beside the group: return { group, glow: 0.5 }.'
    : /Controls$/.test(k) ? 'It is an addon, and there are none here. orbit() is a camera that the fingers turn; or move yours in update().'
    : /(Loader|Pass|Composer|Utils|Helper)$/.test(k) && !near ? 'It is an addon, and there are none here.' : near ? `Did you mean THREE.${near}?` : '';
  return `There is no THREE.${k}. ${why}`.trim();
}
/** Those that ask for an address: here there is none, and they say nothing. */
const LOADERS: Record<string, string> = { TextureLoader: "await assets.texture('name.jpg')", ImageLoader: "await assets.texture('name.jpg')", ImageBitmapLoader: "await assets.texture('name.jpg')", FileLoader: "await assets.text('name.txt')", CubeTextureLoader: "await assets.texture('name.jpg')" };
/** THREE for an author at work: what it has not is said, never refused, because code may ask whether something is there. */
export function askedThree<T extends object>(three: T, say: (text: string, gone: boolean) => void): T {
  const names = Object.keys(three);
  return new Proxy(three, { get(x, k) {
    if (typeof k === 'string' && k !== 'then' && k !== 'toJSON' && k !== 'default') if (!(k in x)) say(lacksThree(k, names), true); else if (Object.hasOwn(LOADERS, k)) say(`THREE.${k} finds no file here. Write in make(): ${LOADERS[k]}.`, false);
    return Reflect.get(x, k);
  } });
}

/** What somebody gave, in a few letters. */
export function shortly(v: unknown): string {
  if (typeof v === 'string') return `the text "${v.length > 30 ? `${v.slice(0, 29)}…` : v}"`;
  if (v === undefined || v === null || typeof v !== 'object' && typeof v !== 'function') return String(v);
  return typeof v === 'function' ? 'a function' : Array.isArray(v) ? 'a list' : `a ${(v as { constructor?: { name?: string } }).constructor?.name ?? 'thing'}`;
}

/** An author hears once that the images of a layer take too long: only when many in a row do, because any one of them may be late for another reason. */
export const SLOW_MS = 25, SLOW_ROW = 12;
export class Slow {
  private row = 0;
  /** The words, in the one image where it is sure. */
  took(ms: number): string | null { this.row = ms > SLOW_MS ? this.row + 1 : 0; return this.row === SLOW_ROW ? `Its update() takes ${Math.round(ms)} ms, and the whole image has 16. Everything stutters. Compute less in each image, or once in layer().` : null; }
}
