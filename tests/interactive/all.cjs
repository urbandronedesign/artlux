// The walks through the real app: each has its own build, profile and folders. node tests/interactive/all.cjs
const { spawn } = require('node:child_process'), path = require('node:path');
const run = name => new Promise(res => {
  let text = '';
  const p = spawn(process.execPath, [path.join(__dirname, `${name}.cjs`), ...process.argv.slice(2)], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { text += d; });
  p.on('exit', code => { console.log(`── ${name}\n${text}`); res(code ?? 1); });
});
// One after the other: the processor draws them all (IX_CARD in app-driver.cjs).
(async () => { let worst = 0; for (const n of ['app', 'app-table', 'canvas-seen', 'author', 'no-table', 'assistant', 'timeline', 'content', 'table-file', 'picture-folder', 'play-blocks', 'library', 'carry', 'studio', 'slices-app', 'slices-help', 'lay', 'show', 'wake', 'av', 'sound-page', 'maker-page', 'maker-app', 'capture-page', 'topics-app', 'fit-app', 'talk', 'key-in', 'objects-app', 'senders-app', 'chat-files', 'code-on-table', 'film-sound-page', 'hap-app', 'lamps-app', 'lights-app', 'output-app', 'saved-maps', 'shapes-app', 'touch-app', 'touch-blocks', 'people-room', 'sensor', 'folded', 'tracking-person', 'tracking-hands', 'tracking-zone', 'tracking-picture', 'takes', 'floor-blocks', 'floor-example', 'trails-example']) worst = Math.max(worst, await run(n)); process.exit(worst); })();
