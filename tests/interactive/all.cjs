// The walks through the real app at the same time: each has its own build, profile and folders. node tests/interactive/all.cjs
const { spawn } = require('node:child_process'), path = require('node:path');
const run = name => new Promise(res => {
  let text = '';
  const p = spawn(process.execPath, [path.join(__dirname, `${name}.cjs`), ...process.argv.slice(2)], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { text += d; });
  p.on('exit', code => { console.log(`── ${name}\n${text}`); res(code ?? 1); });
});
Promise.all(['app', 'app-table', 'author', 'claude'].map(run)).then(codes => process.exit(Math.max(...codes)));
