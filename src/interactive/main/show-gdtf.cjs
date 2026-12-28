// Writes show-gdtf.js: the GDTF import of ArtLux Show (src/main/gdtf.ts), as one file that touches no disk. Show reads a file by its path, unpacks all of it and keeps the
// models; here those three doors are closed: it is given the one text that own-lamps.ts took out of the zip, within its limits. Never change the result by hand: change Show, and run this again.
//   node src/interactive/main/show-gdtf.cjs          writes it
//   node src/interactive/main/show-gdtf.cjs --check  says if it is old
const path = require('node:path'), fs = require('node:fs');
const root = path.resolve(__dirname, '../../..'), to = path.join(__dirname, 'show-gdtf.js'), { build } = require(require.resolve('esbuild', { paths: [root] }));
const DOORS = {
  'node:fs/promises': 'export const readFile = async given => given; export const writeFile = async () => {}; export const mkdir = async () => {};',
  'node:path': "export const join = (...p) => p.join('/');",
  './mpcdi': 'export const zipRead = given => given;',
  './fixtureLibrary': "export const ensureUserDir = async () => ''; export const invalidateUserProfiles = () => {};",
};
(async () => {
  const out = await build({ entryPoints: [path.join(root, 'src/main/gdtf.ts')], absWorkingDir: root, bundle: true, write: false, format: 'esm', target: 'es2022', charset: 'utf8', legalComments: 'none',
    plugins: [{ name: 'doors', setup(b) { b.onResolve({ filter: /.*/ }, a => (a.kind === 'entry-point' ? undefined : Object.hasOwn(DOORS, a.path) ? { path: a.path, namespace: 'door' } : { errors: [{ text: `gdtf.ts of Show needs ${a.path} now: say here what stands in its place` }] })); b.onLoad({ filter: /.*/, namespace: 'door' }, a => ({ contents: DOORS[a.path], loader: 'js' })); } }] });
  const text = `// Made by src/interactive/main/show-gdtf.cjs from src/main/gdtf.ts of ArtLux Show. Do not change it here.\n${out.outputFiles[0].text}`;
  if (process.argv.includes('--check')) { if (fs.readFileSync(to, 'utf8').replace(/\r\n/g, '\n') !== text) throw new Error('src/interactive/main/show-gdtf.js is not what ArtLux Show has now. Run: node src/interactive/main/show-gdtf.cjs'); } else fs.writeFileSync(to, text);
})().catch(e => { console.error(e.message); process.exitCode = 1; });
