#!/usr/bin/env node
/*
 * What interactive.yml decides before it publishes ArtLux Interactive. Here and not in the workflow, so that it can be tried without GitHub
 * (tests/interactive/app-release.test.ts).
 *   tag <name>            the tag is `interactive-v` and the version in src/interactive/version.json
 *   files <from> <to>     from the artifacts of all jobs: what may be published, in <to>/versioned and <to>/fixed, with the texts
 *   newest <tag> <file>   ends with 0 when no tag in the file (one a line, also as refs/tags/…) is newer
 */
const fs = require('node:fs'), path = require('node:path');
const PREFIX = 'interactive-v', { version } = require('../src/interactive/version.json');

/** Numbers as numbers, and a finished version above its own test builds. */
function parts(v) { const m = /^(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?$/.exec(v); return m && [+m[1], +m[2], +m[3], m[4] === undefined ? Infinity : +m[4]]; }
function newer(a, b) { const x = parts(a), y = parts(b); if (!x || !y) return !!x; for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; }
const isNewest = (tag, tags) => !tags.map(t => t.trim().replace(/^refs\/tags\//, '')).filter(t => t.startsWith(PREFIX)).some(t => newer(t.slice(PREFIX.length), tag.slice(PREFIX.length)));

const SYSTEMS = [
  { name: 'Windows', tested: 'tested-Windows', files: v => [`ArtLux-Interactive-${v}-x64.exe`, 'interactive.yml'], fixed: 'ArtLux-Interactive-Setup-x64.exe' },
  { name: 'Linux', tested: 'tested-Linux', files: v => [`ArtLux-Interactive-${v}-x86_64.AppImage`], fixed: 'ArtLux-Interactive-x86_64.AppImage' },
  { name: 'macOS', tested: 'tested-macOS', files: v => [`ArtLux-Interactive-${v}-arm64.dmg`], fixed: 'ArtLux-Interactive-arm64.dmg', later: true },
];
/** `found`: the names of all files that the jobs gave. */
function choose(found, v = version) {
  const publish = [], errors = [], warnings = [];
  for (const s of SYSTEMS) {
    const missing = s.files(v).filter(f => !found.includes(f)); if (!found.includes(s.tested)) missing.push('its tests');
    if (!missing.length) publish.push(s); else (s.later ? warnings : errors).push(`${s.name} is not complete: ${missing.join(', ')}`);
  }
  return { publish, errors, warnings };
}
const texts = (v, mac) => {
  const rc = v.includes('-rc.'), first = 'The installers are not signed. Windows: **More info → Run anyway**. macOS and Linux: `docs/INSTALL.md`.';
  const later = mac ? '' : '\n\nThe Mac version of this build comes later.';
  return {
    notes: `**ArtLux Interactive ${v}**${rc ? ', a test build' : ''}: pieces for a touch table, with pucks, films, 3D scenes and lights.\n\nOn Windows the ArtLux Launcher installs it${rc ? ', with *Test builds* chosen' : ''}. Start with \`docs/INTERACTIVE-START.md\`.\n\n${first}${later}\n\nGitHub marks it as a pre-release, so that ArtLux Show does not take it for its own update.\n`,
    latest: `Always the newest **ArtLux Interactive**, now **${v}** (\`${PREFIX}${v}\`). These links never change.${mac ? '' : '\n\nThe Mac file may still be that of an earlier version.'}\n\n${first}\n`,
  };
};

module.exports = { newer, isNewest, choose, texts };
if (require.main === module) {
  const [what, a, b] = process.argv.slice(2), stop = why => { console.error(`::error::${why}`); process.exit(1); };
  if (what === 'tag') {
    if (!parts(version)) stop(`src/interactive/version.json: ${version} is no version like 0.40.0 or 0.40.0-rc.1`);
    if (a !== PREFIX + version) stop(`the tag is ${a}, but src/interactive/version.json says ${version}: ${PREFIX}${version}`);
  } else if (what === 'newest') {
    if (!isNewest(a, fs.readFileSync(b, 'utf8').split('\n'))) { console.log(`::notice::a newer version than ${a} is there: the links stay with it`); process.exit(1); }
  } else if (what === 'files') {
    const at = new Map(fs.readdirSync(a, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => [e.name, path.join(e.parentPath, e.name)])), { publish, errors, warnings } = choose([...at.keys()]);
    for (const w of warnings) console.log(`::warning::${w}. Later: gh run rerun <id> --failed`);
    if (errors.length) stop(errors.join('; '));
    fs.rmSync(b, { recursive: true, force: true }); for (const d of ['versioned', 'fixed']) fs.mkdirSync(path.join(b, d), { recursive: true });
    for (const s of publish) { const all = s.files(version); for (const f of all) fs.copyFileSync(at.get(f), path.join(b, 'versioned', f)); fs.copyFileSync(at.get(all[0]), path.join(b, 'fixed', s.fixed)); }
    const t = texts(version, publish.some(s => s.later)); fs.writeFileSync(path.join(b, 'notes.md'), t.notes); fs.writeFileSync(path.join(b, 'latest.md'), t.latest);
    console.log(`to be published: ${fs.readdirSync(path.join(b, 'versioned')).join(', ')}`);
  } else stop('usage: interactive-release.cjs tag <name> | files <from> <to> | newest <tag> <file>');
}
