// Which files of the project a closed test may have: things to look at, by what is IN them and never by their name. Code that nobody has accepted can paint what it reads into its picture, and a model sees that picture: so a text is never given.
export type Given = 'picture' | 'drawing' | 'film' | 'font' | 'model' | 'sky';
export const short = (f: string) => f.slice(f.lastIndexOf('/') + 1).slice(0, 80);
/** Null: it is not given. */
export function kindOf(file: string, b: Uint8Array): Given | null {
  const s = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to)), head = s(0, 4), hex = [...b.subarray(0, 4)].map(x => x.toString(16).padStart(2, '0')).join('');
  if (hex === '89504e47' || hex.startsWith('ffd8ff') || head === 'GIF8' || head === 'RIFF' && s(8, 12) === 'WEBP' || s(4, 8) === 'ftyp' && /^avi[fs]$/.test(s(8, 12))) return 'picture';
  // These begin with a word, and a text may begin with the same one. The real ones have a zero close behind it or before it.
  if (hex === '1a45dfa3') return 'film';
  const zero = b.subarray(0, 16).includes(0);
  if (zero && b[0]! < 0x20 && /^(ftyp|moov|mdat|wide)$/.test(s(4, 8))) return 'film';
  if (hex === '00010000' || zero && /^(OTTO|true|ttcf|wOFF|wOF2)$/.test(head)) return 'font';
  if (zero && head === 'glTF') return 'model';
  // The light of a panorama begins with some lines of text: the first row of pixels must follow them.
  if (head.startsWith('#?')) { const m = /\n\n-Y \d+ \+X \d+\n/.exec(s(0, 4096)); return m && b[m.index + m[0].length] === 2 && b[m.index + m[0].length + 1] === 2 ? 'sky' : null; }
  // It is text, so the page that asks for it makes pixels of it first.
  return /\.svg$/i.test(file) && /<svg[\s>]/.test(new TextDecoder().decode(b.subarray(0, 4096))) ? 'drawing' : null;
}
/** In one test: so much is read from the disk, and so much goes into its frames. A file of the app has 512 MB at most. */
export const READ_MOST = 600e6, GIVE_MOST = 1e9;
export const TOO_MUCH = 'This test has read too much: more than a test may have. Take smaller files, and read each one once.';
export const NOT_GIVEN = (file: string) => `"${short(file)}" is not given to a test: only pictures, films, fonts, skies (.hdr) and models (.glb) are, never a text or a file with code.`;
