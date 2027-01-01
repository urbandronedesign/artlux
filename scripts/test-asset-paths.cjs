#!/usr/bin/env node
// EVERY FILE A PROJECT NAMES, IN EVERY PLACE THAT ASKS. One list (shared/assetPaths.ts) decides where a file is named;
// Collect Assets, the "used N×" count, and the import from another project must all see each of them. Each once had its own
// list, and a font, the .blend a model is edited from and an HDRI fell out of some of them: nothing said so, and the show
// was short of a file at the venue.
//   npm run test:asset-paths      (real files in a temporary folder; no Electron, no app)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const esbuild = require('esbuild');

const W = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-asset-paths-'));
let failures = 0;
const check = (name, ok, detail = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `\n        ${detail}`}`); if (!ok) failures++; };
const load = (contents) => {
  const out = path.join(W, `b${Math.abs(contents.length)}.cjs`);
  esbuild.buildSync({ stdin: { contents, resolveDir: ROOT, loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', outfile: out, logLevel: 'error',
    alias: { '@artlux/sdk': path.join(ROOT, 'packages/sdk/src/index.ts'), electron: path.join(W, 'electron.js') } });
  return require(out);
};

(async () => {
  fs.writeFileSync(path.join(W, 'electron.js'), 'module.exports = { dialog: {} };');
  const M = load(`export { collectAssets, importAssetPaths, collectAssetPaths, scanAssets } from './src/main/projectFolder';`);
  const R = load(`export { usageIndex, normPath } from './src/renderer/services/assetLibrary'; export { planImport, applyAssetRemap } from './src/renderer/services/projectImport'; export { mapSurfaces, mapScene } from './shared/assetPaths';`);

  const from = path.join(W, 'elsewhere');
  const put = (name, body = name) => { const p = path.join(from, name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, body); return p; };
  const f = {
    film: put('wall.mp4'), image: put('logo.png'), font: put('Title.ttf'), clipFont: put('Sub.otf'), glb: put('hall.glb'), blend: put('hall.blend'),
    hdri: put('sky.hdr'), exr: put('dusk.exr'), scan: put('scan.ply'), lcc: put('Venue/meta.lcc', '{}'), take: put('walk.lblob'), sound: put('bed.wav'),
  };
  put('Venue/data.bin', 'the points of the scan');
  const model = (id, p, source) => ({ id, name: id, kind: 'mesh', path: p, ...(source ? { source } : {}), position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1, visible: true });
  const surface = (id, content) => ({ id, name: id, x: 0, y: 0, width: 1, height: 1, rotation: 0, zIndex: 0, content });
  const project = () => ({
    surfaces: [surface('S1', { type: 'VIDEO', url: f.film }), surface('S2', { type: 'TEXT', textBody: 'a', textFontAsset: f.font }), surface('S3', { type: 'CAMERA', url: 'https://example.org/x.mp4' })],
    fixtures: [], groups: [], lightingPoses: [], cueBanks: [], fixtureProfiles: [],
    scene3D: { models: [], trackingZones: [] },
    timeline: { layers: [], clips: [] },
    stateMachine: { enabled: false, initialStateId: null, regions: [], transitions: [], states: [{ id: 'st', name: 'One', x: 0, y: 0, sceneId: 'A', entry: [] }] },
    scenes: [{
      id: 'A', name: 'Alpha', globalBrightness: 1, fixtures: [],
      surfaces: [surface('S1', { type: 'IMAGE', url: f.image }), surface('S2', { type: 'TEXT', textBody: 'a', textFontAsset: f.font })],
      scene3D: { models: [model('M1', f.glb, f.blend), model('M2', f.scan), model('M3', f.lcc)], environmentMap: { path: f.hdri, intensity: 2 } },
      timeline: {
        layers: [{ id: 'L', name: 'T', enabled: true }],
        clips: [{ id: 'c1', layerId: 'L', name: 'text', path: '', start: 0, duration: 1, inPoint: 0, content: { type: 'TEXT', textBody: 'b', textFontAsset: f.clipFont } }],
        trackingTakes: [{ id: 't1', name: 'Walk', path: f.take, duration: 1 }],
        audio: { tracks: [{ id: 'at', name: 'A' }], clips: [{ id: 'ac', trackId: 'at', name: 'Bed', path: f.sound, start: 0, duration: 1, inPoint: 0 }] },
      },
    }],
  });
  const all = Object.values(f).filter((p) => p !== f.exr);
  const under = (root, paths) => paths.filter((p) => !path.normalize(p).startsWith(path.normalize(root + path.sep)));

  console.log('\n=== Collect Assets ===');
  {
    const root = path.join(W, 'collected'); fs.mkdirSync(root);
    const data = project(); data.scene3D.environmentMap = { path: f.exr };
    const r = await M.collectAssets(path.join(root, 'project.artlux'), data);
    const now = M.collectAssetPaths(r.data);
    check('every file is now inside the project', under(path.join(root, 'assets'), now).length === 0, under(path.join(root, 'assets'), now).join(', '));
    check('and every one of them is there', now.every((p) => fs.existsSync(p)), now.filter((p) => !fs.existsSync(p)).join(', '));
    check('both kinds of HDRI are in assets/environments', ['sky.hdr', 'dusk.exr'].every((n) => fs.existsSync(path.join(root, 'assets/environments', n))));
    check('an HDRI, a scan and a take make no library entry', !(r.data.assets ?? []).some((a) => !a.type || /\.(hdr|exr|ply|lcc|lblob)$/i.test(a.path)), JSON.stringify(r.data.assets));
    check('a web address is left alone', r.data.surfaces[2].content.url === 'https://example.org/x.mp4' && r.missing.length === 0);
    check('the remap names every source, and the new rows are reported', all.filter((p) => p !== f.hdri).every((p) => r.remap[p]) && r.added.length > 0 && r.added.every((e) => r.data.assets.some((a) => a.id === e.id)));
  }

  console.log('\n=== Collect while the app keeps running ===');
  const fsp = require('node:fs/promises');
  const leftovers = (root) => fs.readdirSync(root, { recursive: true }).map(String).filter((n) => n.endsWith('.part'));
  const inProjectFolder = (name) => { const root = path.join(W, name); fs.mkdirSync(root); return { root, file: path.join(root, 'project.artlux'), videos: path.join(root, 'assets', 'video') }; };
  const only = (...urls) => ({ ...project(), surfaces: urls.map((u, i) => surface(`S${i}`, { type: 'VIDEO', url: u })), scene3D: { models: [] }, scenes: [] });
  {
    const big = put('big/long.mp4', Buffer.alloc(8 << 20, 7));
    const P = inProjectFolder('running');
    let turns = 0, done = false;
    const tick = () => { if (!done) { turns++; setImmediate(tick); } };
    setImmediate(tick);
    await M.collectAssets(P.file, only(big));
    done = true;
    check('the event loop keeps turning during a copy', turns > 0, `${turns} turns`);
    turns = 0; done = false; setImmediate(tick);
    const again = await M.collectAssets(P.file, only(big));
    done = true;
    check('and during the byte compare of a file already there', turns > 2 && again.copied === 0, `${turns} turns, ${again.copied} copied`);
    check('no temporary file remains', leftovers(P.root).length === 0, leftovers(P.root).join(', '));
    fs.writeFileSync(path.join(P.videos, '.left-by-a-crash.part'), 'x');
    fs.mkdirSync(path.join(P.root, 'assets/splats/.gone.part'), { recursive: true });
    fs.writeFileSync(path.join(P.root, 'assets/splats/.gone.part/a.png'), 'x');
    check('a temporary a killed app left is not adopted by the scan', M.scanAssets(P.file, []).every((e) => !e.path.includes('.part')));
  }
  {
    const P = inProjectFolder('failing');
    const realCopy = fsp.copyFile, realCp = fsp.cp;
    fsp.copyFile = async (_s, to) => { fs.writeFileSync(to, 'half'); throw new Error('the disk is full (test)'); };
    fsp.cp = async (_s, to) => { fs.mkdirSync(to, { recursive: true }); fs.writeFileSync(path.join(to, 'meta.lcc'), 'half'); throw new Error('the disk is full (test)'); };
    const error = console.error; console.error = () => {};
    const d = only(f.film); d.scene3D.models = [model('M3', f.lcc)];
    let r;
    try { r = await M.collectAssets(P.file, d); } finally { fsp.copyFile = realCopy; fsp.cp = realCp; console.error = error; }
    check('a failed copy leaves nothing under the final name', !fs.existsSync(path.join(P.videos, 'wall.mp4')) && !fs.existsSync(path.join(P.root, 'assets/splats/Venue')));
    check('and no temporary either, and the reference stays outside', leftovers(P.root).length === 0 && r.remap[f.film] === f.film && r.remap[f.lcc] === f.lcc && r.copied === 0, JSON.stringify(r.remap));
    const after = await M.collectAssets(P.file, d);
    check('so the next run copies under the same name', after.remap[f.film] === path.join(P.videos, 'wall.mp4') && after.copied === 2, JSON.stringify(after.remap));
  }
  {
    const P = inProjectFolder('twice');
    const [a, b] = await Promise.all([M.collectAssets(P.file, only(f.film)), M.collectAssets(P.file, only(f.film))]);
    check('two collects at once copy one file once', fs.readdirSync(P.videos).join() === 'wall.mp4' && a.copied + b.copied === 1, `${fs.readdirSync(P.videos)} copied ${a.copied}+${b.copied}`);
    const one = put('x/same.mp4', 'first'), two = put('y/same.mp4', 'second');
    const [c1, c2] = await Promise.all([M.collectAssets(P.file, only(one)), M.importAssetPaths(P.file, [two])]);
    check('a collect and an import at once keep two files of one name apart', fs.readFileSync(c1.remap[one], 'utf8') === 'first' && fs.readFileSync(c2.remap[two], 'utf8') === 'second', JSON.stringify([c1.remap, c2.remap]));
  }
  {
    // What the editor does with the result: the document was edited while the files were copied.
    const P = inProjectFolder('edited');
    const sent = project();
    const r = await M.collectAssets(P.file, sent);
    const now = structuredClone(sent);
    now.surfaces[0].name = 'renamed while copying';
    now.scenes[0].name = 'Beta';
    now.surfaces.push(surface('S9', { type: 'VIDEO', url: f.film }));
    const at = (p) => r.remap[p] ?? p;
    const out = { surfaces: R.mapSurfaces(now.surfaces, at), scenes: now.scenes.map((s) => R.mapScene(s, at)) };
    check('the edit is kept', out.surfaces[0].name === 'renamed while copying' && out.scenes[0].name === 'Beta' && out.surfaces.length === 4);
    check('and the paths are the copies, on what was added meanwhile too', [out.surfaces[0], out.surfaces[3]].every((s) => s.content.url === r.remap[f.film]) && out.scenes[0].scene3D.models[0].path === r.remap[f.glb]);
  }

  console.log('\n=== "Used N×" ===');
  {
    const d = project();
    const u = R.usageIndex({ surfaces: [...d.surfaces, ...d.scenes[0].surfaces], scene3D: [d.scene3D, d.scenes[0].scene3D], timelines: [d.timeline, d.scenes[0].timeline], audioClips: [] });
    const of = (p) => u.get(R.normPath(p));
    check('a font on a surface is in use, once, although a scene has the surface too', of(f.font)?.surfaceIds.join() === 'S2' && of(f.font).count === 1, JSON.stringify(of(f.font)));
    check('a font on a timeline clip is in use', of(f.clipFont)?.clipIds.join() === 'c1');
    check('a model counts for its .glb and for its .blend', of(f.glb)?.modelIds.join() === 'M1' && of(f.blend)?.modelIds.join() === 'M1');
    check('film, picture and sound still count', of(f.film)?.count === 1 && of(f.image)?.count === 1 && of(f.sound)?.audioClipIds.join() === 'ac');
    check('an unplaced take is not a use of itself', !of(f.take));
  }

  console.log('\n=== Import from another project ===');
  {
    const root = path.join(W, 'imported'); fs.mkdirSync(root);
    const dest = { scenes: [], surfaces: [], fixtures: [], groups: [], lightingPoses: [], cueBanks: [], fixtureProfiles: [] };
    let n = 0;
    const plan = R.planImport(project(), dest, { stateMachine: true }, { mint: () => `m${++n}` });
    const needed = all.filter((p) => p !== f.film); // S1's own film: no carried fixture or look needs that surface's live content
    check('the plan names every file the show needs', needed.every((p) => plan.assetPaths.includes(p)), needed.filter((p) => !plan.assetPaths.includes(p)).join(', '));
    const r = await M.importAssetPaths(path.join(root, 'project.artlux'), plan.assetPaths);
    check('every one is copied', r.missing.length === 0 && r.external.length === 0, JSON.stringify({ missing: r.missing, external: r.external }));
    check('a scan of several files comes as its whole folder', fs.existsSync(path.join(root, 'assets/splats/Venue/data.bin')));
    check('library entries have a type, and none is made for a scan, a take or an HDRI', r.entries.every((e) => e.type) && !r.entries.some((e) => /\.(hdr|exr|ply|lcc|lblob)$/i.test(e.path)), JSON.stringify(r.entries.map((e) => [e.type, path.basename(e.path)])));
    const patch = R.applyAssetRemap(plan.patch, r.remap);
    const now = M.collectAssetPaths(patch);
    check('the imported show points at the copies only', now.length >= needed.length && under(path.join(root, 'assets'), now).length === 0, under(path.join(root, 'assets'), now).join(', '));
    const again = await M.importAssetPaths(path.join(root, 'project.artlux'), plan.assetPaths);
    check('a second import copies nothing again', again.copied === 0 || Object.values(again.remap).every((p) => Object.values(r.remap).includes(p)), JSON.stringify(again.remap));
  }
})().catch((e) => { console.error(e); failures++; }).finally(() => {
  fs.rmSync(W, { recursive: true, force: true });
  console.log(failures ? `\n${failures} failed` : '\nall passed');
  process.exit(failures ? 1 : 0);
});
