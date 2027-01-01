#!/usr/bin/env node
// A STILL PICTURE ON A PROJECTOR IS UPLOADED ONCE — AND NOTHING THAT CHANGES IS EVER TAKEN FOR STILL. A wrong "yes"
// here freezes an output on an old picture, so each way a picture can change is a case below: a reload, another image,
// another type and back, a slice's rect, and the repaint inputs that are not the picture (checked against the source
// of the draw loop, which cannot run without a window).
//   node scripts/test-still-generation.cjs      (no Electron, no app)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const esbuild = require('esbuild');

const W = fs.mkdtempSync(path.join(os.tmpdir(), 'artlux-still-gen-'));
let failures = 0;
const check = (name, ok, detail = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `\n        ${detail}`}`); if (!ok) failures++; };
const out = path.join(W, 'still.cjs');
esbuild.buildSync({ entryPoints: [path.join(ROOT, 'src/renderer/projector/stillGeneration.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: out, logLevel: 'error' });
const { stillVersion, createStillGenerations } = require(out);

const gens = createStillGenerations();
const base = { surfaceType: 'IMAGE', sourceType: 'IMAGE', isBitmap: true, isCanvas: false, generation: 1, width: 1920, height: 1080 };
const slice = { ...base, surfaceType: 'SLICE', isBitmap: false, isCanvas: true, sliceRect: { x: 0, y: 0, w: 0.5, h: 1 }, width: 960 };
const gen = (drawable, input) => { const v = stillVersion(input); return v === null ? undefined : gens(drawable, v); };

console.log('\n=== What is a finished still ===');
{
  const a = {};
  check('a decoded image has a generation', gen(a, base) !== undefined);
  check('and keeps it', gen(a, base) === gen(a, base));
  check('it is negative, so never a pushed frame counter', gen(a, base) < 0);
  check('still loading (no generation): none', stillVersion({ ...base, generation: undefined }) === null);
  check('a live bake over it (no generation): none', stillVersion({ ...base, generation: undefined, isBitmap: false, isCanvas: true }) === null);
  check('a canvas or a codec frame on an image surface: none', stillVersion({ ...base, isBitmap: false, isCanvas: true }) === null);
  check('a closed bitmap (0x0): none', stillVersion({ ...base, width: 0, height: 0 }) === null);
  for (const t of ['EFFECT', 'SHADER', 'TEXT', 'VIDEO', 'LAYER', 'TRACKING']) {
    check(`${t}: none`, stillVersion({ ...base, surfaceType: t, sourceType: t }) === null);
    check(`a slice of ${t}: none`, stillVersion({ ...slice, sourceType: t }) === null);
  }
}

console.log('\n=== What makes a new generation ===');
{
  const a = {}, b = {};
  const first = gen(a, base);
  check('another image (another bitmap)', gen(b, { ...base, generation: 2 }) !== first);
  check('a reload: a new bitmap of the same file and size', gen({}, { ...base, generation: 3 }) !== first);
  check('the same object reloaded', gen(a, { ...base, generation: 4 }) !== first);
  check('back to the first picture after another: not the number the other one had', gen(a, base) !== gen(b, { ...base, generation: 2 }));
  const two = {}, three = {};
  check('two drawables of one version do not share a number', gen(two, base) !== gen(three, base));
}

console.log('\n=== Slices: one canvas, redrawn in place ===');
{
  const c = {};
  const s = gen(c, slice);
  check('unchanged: the same number', gen(c, slice) === s);
  check('the rect moves', gen(c, { ...slice, sliceRect: { x: 0.5, y: 0, w: 0.5, h: 1 } }) !== s);
  const t = gen(c, slice);
  check('the source picture changes', gen(c, { ...slice, generation: 9 }) !== t);
  const u = gen(c, slice);
  check('the crop is resized', gen(c, { ...slice, width: 961 }) !== u);
  check('two slices of one image have their own numbers', gen({}, slice) !== gen({}, { ...slice, sliceRect: { x: 0.5, y: 0, w: 0.5, h: 1 } }));
}

console.log('\n=== The draw loop (source checks) ===');
{
  const app = fs.readFileSync(path.join(ROOT, 'src/renderer/projector/ProjectorApp.tsx'), 'utf8');
  check('the generation is handed to both GL draws', /drawBaked\([^\n]*, opts, srcGen\)/.test(app) && /gl\.draw\(src as TexImageSource \| null, opts, srcGen\)/.test(app));
  check('a dragged or nudged handle repaints at once', /const setPin = [^\n]*paintDirtyRef\.current\+\+/.test(app) && /const setWarp = [^\n]*paintDirtyRef\.current\+\+/.test(app));
  check('a resized drawing buffer repaints (not only a CSS resize)', /const vw = canvas\.width, vh = canvas\.height;/.test(app));
  check('boot, calibration, producer lost and plugin draws forget what was painted', (app.match(/paintedRef\.current\.gen = undefined;/g) || []).length >= 4);
  check('the backstop repaint is still there', /now - paintedRef\.current\.at < REPAINT_MS/.test(app));
}

fs.rmSync(W, { recursive: true, force: true });
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
