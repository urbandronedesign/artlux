// Writes src/show-lights.js: the pure files of ArtLux Show that turn a light into DMX, as one file. Node runs our packages as they are, and it cannot follow the imports
// between the files of Show, so they are joined here. Never change the result by hand: change Show, and run this again.
//   node packages/ix-contracts/scripts/show-lights.cjs          writes it
//   node packages/ix-contracts/scripts/show-lights.cjs --check  says if it is old
const path = require('node:path'), fs = require('node:fs');
const root = path.resolve(__dirname, '../../..'), to = path.join(__dirname, '../src/show-lights.js');
const { buildSync } = require(require.resolve('esbuild', { paths: [root] }));
const from = 'src/renderer/services', entry = `
export { modeOf, modeChannels, packProfiled, physicalValue, selectedRange, valueForRange, valueFromPhysical } from './profilePack';
export { colorCapability, realiseColor } from './colorEngine';
export { resolveFixture } from './fixtureSignal';`;
const out = buildSync({ stdin: { contents: entry, resolveDir: path.join(root, from), loader: 'ts' }, absWorkingDir: root, bundle: true, write: false, format: 'esm', target: 'es2022', charset: 'utf8', treeShaking: true, legalComments: 'none' });
const text = `// Made by packages/ix-contracts/scripts/show-lights.cjs from ${from}/{profilePack,colorEngine,fixtureSignal}.ts of ArtLux Show. Do not change it here.\n${out.outputFiles[0].text}`;
if (process.argv.includes('--check')) { if (fs.readFileSync(to, 'utf8').replace(/\r\n/g, '\n') !== text) { console.error('src/show-lights.js is not what ArtLux Show has now. Run: node packages/ix-contracts/scripts/show-lights.cjs'); process.exit(1); } } else fs.writeFileSync(to, text);
