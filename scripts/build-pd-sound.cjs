// Builds native/pd-sound, the program that plays the Pure Data patches of ArtLux Interactive, with CMake: npm run build:pd-sound.
// JUCE, libpd and libspatialaudio are fetched. ARTLUX_SOUND_DEPS: a folder with sources that are here already (juce-src, spatialaudio-src, libpd-src).
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process');
const base = path.join(__dirname, '..', 'native', 'pd-sound'), build = path.join(base, 'build'), exe = process.platform === 'win32' ? 'artlux-sound.exe' : 'artlux-sound', deps = process.env.ARTLUX_SOUND_DEPS;
/** On the PATH, or the one that Visual Studio brings along. */
function cmake() {
  if (process.env.CMAKE) return process.env.CMAKE; if (process.platform !== 'win32' || !spawnSync('cmake', ['--version']).error) return 'cmake';
  const w = spawnSync(path.join(process.env['ProgramFiles(x86)'] ?? 'C:/Program Files (x86)', 'Microsoft Visual Studio/Installer/vswhere.exe'), ['-products', '*', '-property', 'installationPath'], { encoding: 'utf8' });
  return (w.stdout ?? '').split(/\r?\n/).filter(Boolean).map(d => path.join(d, 'Common7/IDE/CommonExtensions/Microsoft/CMake/CMake/bin/cmake.exe')).find(f => fs.existsSync(f)) ?? 'cmake';
}
const tool = cmake();
const run = args => { const r = spawnSync(tool, args, { stdio: 'inherit' }); if (r.error || r.status) { console.error(`artlux-sound was not built${r.error ? `: ${r.error.message}` : ''}. PdSound stays silent without it.`); process.exit(1); } };
const have = Object.entries({ JUCE: 'juce-src', SPATIALAUDIO: 'spatialaudio-src', LIBPD: 'libpd-src' }).map(([k, d]) => [k, deps && path.join(deps, d)]).filter(([, d]) => d && fs.existsSync(d)).map(([k, d]) => `-DFETCHCONTENT_SOURCE_DIR_${k}=${d.replaceAll('\\', '/')}`);
run(['-S', base, '-B', build, '-DCMAKE_BUILD_TYPE=Release', ...have]);
run(['--build', build, '--config', 'Release', '--target', 'artlux-sound', '--parallel']);
const made = [path.join(build, 'Release', exe), path.join(build, exe)].find(f => fs.existsSync(f)); if (!made) { console.error('artlux-sound was built, but is not where it should be.'); process.exit(1); }
fs.copyFileSync(made, path.join(base, exe)); console.log(`artlux-sound: ${path.join(base, exe)}`);
