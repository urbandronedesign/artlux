// Attract, Film and Slides: what a wall tells.
import { automata, block, comes, gives, machine, MORE, n, number, part, rgb, to, tracks, uses, words, yes } from './make.ts';
import { accent, backdrop, card, comesAndGoes, fades, filmLength, fit, ground, notUsed, ring, patience, steps, titles, wait, waits, wide } from './patches.ts';

export const wall = gives('Wall', 'picture', 'For the screen.'), over = gives('finished', 'event', 'It is over: go on.');
export const sheet = () => n('renderer-2d', { Transparent: false }, { set: { Size: 'As the screen' } });

// ── Attract ─────────────────────────────────────────────────────────
const call = part('call', 'Call', [words('Text', 'Touch to begin', 'What one should do.'), accent(), wide], [gives('Layer', 'layer', 'A card that breathes.')], {
  columns: [{ breath: n('lfo', { Speed: 0.22 }, { name: 'Breath' }), fit: uses(fit) }, { full: to('Full', 0.9, 1), size: n('multiply', { B: 28 }, { name: 'Size' }), width: n('multiply', { B: 560 }, { name: 'Width' }), high: n('multiply', { B: 92 }, { name: 'Height' }) }, { card: uses(card, { At: { x: 0, y: 325 } }) }],
  wires: 'breath.Wave > full.Input; in.Wide > fit.Wide; fit.Scale > size.A; fit.Scale > width.A; fit.Scale > high.A; in.Text > card.Text; full.Output > card.Fill; in.Colour > card.Colour; width.Result > card.Width; high.Result > card.Height; high.Result > card.Round; size.Result > card.Size; card.Layer > out.Layer' });
const attract = part('attract', 'Attract',
  [comes('Picture', 'picture', 'What moves behind the words: an image, or the Picture of a Timeline with a film. Without one there are clouds.'), words('Title', 'Come closer', 'The large words.'), words('Call', 'Touch to begin', 'What one should do.'), accent(),
    words('Words', '', 'One more line, below the title.', MORE), ground],
  [wall, gives('Start', 'event', 'Somebody touched the picture.')], {
    notes: ['Zone is a sheet that nobody sees, behind all the rest. Only it is in the Touchable: so a touch anywhere says Start, on the words and on the moving dots too.'],
    columns: [{ none: n('fill-paint', { Opacity: 0 }, { name: 'Not seen' }), fit: uses(fit) }, { zone: n('rectangle', { Width: 6000, Height: 2400 }, { name: 'Zone' }), radius: n('multiply', { B: 425 }, { name: 'Radius' }) }, { touch: n('touch-2d'), behind: uses(backdrop, { Shade: 0.45 }), ring: uses(ring), title: uses(fades, { Size: 80, Place: -50 }), small: uses(fades, { Size: 32, Place: 165, After: 0.9 }), call: uses(call) }, { sheet: sheet() }],
    wires: `sheet.Width > fit.Wide; fit.Scale > radius.A; radius.Result > ring.Radius; in.Picture > behind.Picture; in.Colour > behind.Colour; in.Ground > behind.Ground; fit.Wide > behind.Wide; in.Colour > ring.Colour; in.Title > title.Text; fit.Wide > title.Wide; in.Words > small.Text; fit.Wide > small.Wide;
      in.Call > call.Text; in.Colour > call.Colour; fit.Wide > call.Wide; none.Paint > zone.Paint; zone.Layer > touch.Layers; touch.Layer > sheet.Layers; behind.Layer > sheet.Layers; ring.Layer > sheet.Layers; title.Layer > sheet.Layers; small.Layer > sheet.Layers; call.Layer > sheet.Layers; sheet.Picture > out.Wall; touch.Tapped > out.Start` });

// ── Film ────────────────────────────────────────────────────────────
const veil = part('veil', 'Veil', [number('Light', 1, 0, 1, '0: all is black. 1: all can be seen.')], [gives('Layer', 'layer', 'Black, and less of it the more light there is.')], {
  columns: [{ dark: to('Dark', 1, 0) }, { black: n('fill-paint', { Colour: rgb('000000') }) }, { veil: n('rectangle', { Width: 6000, Height: 1000 }) }],
  wires: 'in.Light > dark.Input; dark.Output > black.Opacity; black.Paint > veil.Paint; veil.Layer > out.Layer' });
const HOUR = 3_600_000;
const film = part('film', 'Film',
  [comes('Film', 'content', 'The film: from a VideoFile.'), words('Title', '', 'Shown for a while when the film begins.'), number('Seconds', 0, 0, 3600, 'How long it plays. 0: as long as the film is.', { unit: 's' }), comes('Next', 'event', 'Stops it before its end.'),
    words('Words', '', 'Smaller, below the title.', MORE), number('Title for', 6, 0, 60, 'So many seconds the title is there.', { ...MORE, unit: 's' }), accent(MORE), ground],
  [wall, over], {
    notes: ['The film itself goes straight into the Timeline, so it keeps its full quality. Only the title and the dark are drawn over it.'],
    columns: [{ long: uses(filmLength) }, { wait: uses(wait) }, { light: uses(comesAndGoes, { Fade: 1.2 }, 'Light'), there: uses(comesAndGoes, { Fade: 1.2 }, 'Title is there') }, { titles: uses(titles), veil: uses(veil), behind: uses(backdrop, { Shade: 0 }) }, { front: n('renderer-2d', {}, { name: 'In front', set: { Size: 'As the screen' } }), back: sheet() }, { play: n('timeline', {}, { set: tracks(HOUR, 'Front', 'Film', 'Behind') }) }],
    wires: `in.Film > long.Film; in.Seconds > long.Seconds; long.Seconds > wait.Seconds; in.Next > wait.Again; wait.finished > wait.Again; wait.Since > light.Since; long.Seconds > light.Seconds; wait.Since > there.Since; in.Title for > there.Seconds; in.Title > titles.Title; in.Words > titles.Words; there.Amount > titles.Show; in.Colour > titles.Colour; in.Ground > titles.Ground; front.Width > titles.Wide;
      light.Amount > veil.Light; titles.Layer > front.Layers; veil.Layer > front.Layers; in.Colour > behind.Colour; in.Ground > behind.Ground; back.Width > behind.Wide; behind.Layer > back.Layers; front.Picture > play.Front; in.Film > play.Film; back.Picture > play.Behind; in.start > play.Start; in.Next > play.Start; wait.finished > play.Start; play.Picture > out.Wall; wait.finished > out.finished; in.Next > out.finished` });

// ── Slides ──────────────────────────────────────────────────────────
const slide = part('slide', 'Slide',
  [comes('Picture', 'picture', 'The picture of this slide.'), words('Title', '', 'Its words.'), number('Number', 1, 1, 20, 'Which slide this is.'), number('Count', 4, 1, 20, 'How many slides there are.'), number('Seconds', 8, 0, 3600, 'So long it stays.'), yes('By itself', true, 'Off: it stays until somebody says Next.'), accent()],
  [wall, over], {
    columns: [{ behind: uses(backdrop, { Shade: 0.06 }), titles: uses(titles), dots: uses(steps, { Place: 462 }) }, { sheet: sheet(), wait: uses(wait), skip: uses(notUsed) }],
    wires: `in.Picture > behind.Picture; in.Colour > behind.Colour; sheet.Width > behind.Wide; in.Title > titles.Title; in.Colour > titles.Colour; sheet.Width > titles.Wide; in.Count > dots.Count; in.Number > dots.Now; in.Colour > dots.Colour; in.Seconds > wait.Seconds; in.By itself > wait.By itself; in.Number > skip.Number; in.Count > skip.Count;
      behind.Layer > sheet.Layers; titles.Layer > sheet.Layers; dots.Layer > sheet.Layers; sheet.Picture > out.Wall; wait.finished > out.finished; skip.finished > out.finished` });
type To = Parameters<typeof machine>[1][number];
const four = [1, 2, 3, 4], id = (k: number) => `slide${k}`, FADE = 900;
const slides = part('slides', 'Slides',
  [...four.map(k => comes(`Picture ${k}`, 'picture', `The picture of slide ${k}: from an ImageFile.`)), number('Seconds', 8, 1, 3600, 'So long each one stays.', { unit: 's' }),
    ...four.map(k => words(`Words ${k}`, '', `The words of slide ${k}.`, MORE)), number('How many', 4, 1, 4, 'So many slides are shown.', MORE), yes('By itself', true, 'Off: only Next and Back move them.', MORE), comes('Next', 'event', 'To the next slide.', MORE), comes('Back', 'event', 'To the slide before.', MORE), patience, accent(MORE)],
  [wall, over], {
    notes: ['Each state plays one slide. After the last one it says finished, and begins again: whoever hears it goes on, else it goes round.', 'Wait only counts when By itself is off.'],
    columns: [{ byHand: to('Only by hand', 60, 0) }, { nobody: uses(wait, {}, 'Nobody there') }, Object.fromEntries(four.map(k => [id(k), uses(slide, { Number: k }, `Slide ${k}`)])), { logic: automata('Logic', machine({ ...Object.fromEntries(four.map(k => [`s${k}`, { name: `Slide ${k}`, play: id(k) }])), end: { name: 'End', end: true, at: [800, 0] } }, [
      ...four.flatMap(k => { const next = k < 4 ? `s${k + 1}` : 'end', fade = k < 4 ? FADE : undefined; return [[`s${k}`, next, { block: 'finished' }, fade], [`s${k}`, next, { word: 'Next' }, fade]] as To[]; }),
      ...[2, 3, 4].map((k): To => [`s${k}`, `s${k - 1}`, { word: 'Back' }, FADE]), ...four.map((k): To => [`s${k}`, 'end', { word: 'Left' }]), ['end', 's1', { word: 'Again' }, FADE]])) }],
    wires: `${four.map(k => `in.Picture ${k} > ${id(k)}.Picture; in.Words ${k} > ${id(k)}.Title; in.How many > ${id(k)}.Count; in.Seconds > ${id(k)}.Seconds; in.By itself > ${id(k)}.By itself; in.Colour > ${id(k)}.Colour`).join('; ')};
      in.By itself > byHand.Input; in.Wait > byHand.Out Min; ${waits('byHand.Output', 'nobody')}; in.Next > nobody.Again; in.Back > nobody.Again; logic.finished > nobody.Again; nobody.finished > logic.Left; in.Next > logic.Next; in.Back > logic.Back; logic.finished > logic.Again; logic.Wall > out.Wall; logic.finished > out.finished` });

export const TELL = [
  block(attract, { about: 'A moving picture and a few words that call people. For the time when nobody is there.', tags: ['welcome', 'idle', 'start', 'screensaver', 'title', 'waiting'], shelf: 'Welcome', needs: ['picture', 'touch'] }, { Picture: 'hills.jpg', Title: 'Come closer', Call: 'Touch to begin' }),
  block(film, { about: 'A film with a title. It comes from the dark and goes back to it, and then it says finished.', tags: ['video', 'movie', 'clip', 'play', 'mp4'], shelf: 'Tell', needs: ['film'] }, { Film: 'waves.mp4', Title: 'The sea at night' }),
  block(slides, { about: 'Up to four pictures with words, one after the other.', tags: ['images', 'photos', 'gallery', 'slideshow', 'story'], shelf: 'Tell', needs: ['picture'] }, { 'Picture 1': 'hills.jpg', 'Words 1': 'The hills', 'Picture 2': 'sea.png', 'Words 2': 'The sea', 'Picture 3': 'moon.png', 'Words 3': 'The moon', 'How many': 3 }),
];
