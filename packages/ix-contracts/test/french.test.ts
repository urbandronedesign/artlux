import assert from 'node:assert/strict';
import test from 'node:test';
import { begunInFrench, frenchWords, inEnglish, knows, LIBRARY, simple } from '../src/index.ts';

const nodes = Object.values(LIBRARY), known = knows(nodes), en = (t: string) => inEnglish(t, known).text;
const parts = (t: string) => simple(t.replace(/([a-z])([A-Z])/g, '$1 $2')).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2);

test('each node is found by at least one French word: a new node needs one in french.ts', () => {
  const back = new Set(frenchWords().flatMap(([, e]) => parts(e)));
  assert.deepEqual(nodes.filter(n => ![n.name, ...n.tags].some(t => parts(t).some(w => back.has(w)))).map(n => n.name), []);
});
test('one French word has one meaning', () => {
  const by = new Map<string, string>(), twice: string[] = []; for (const [f, e] of frenchWords()) { if (by.has(f) && by.get(f) !== e) twice.push(`${f}: ${by.get(f)}, ${e}`); by.set(f, e); }
  assert.deepEqual(twice, []);
});
test('what is written in English comes out letter for letter', () => {
  for (const t of new Set(nodes.flatMap(n => [n.name, ...n.tags]))) assert.equal(en(t), t);
  for (const t of ['a slow movement of the sea', 'Text on the wall', 'smooth', 'coin', 'or', 'artlux/sea-3d@1', 'scene rules', 'timer 10 seconds', '"Mer"', '']) assert.equal(en(t), t);
});
test('French: accents or none, many, forms of a verb, a typing mistake, several words that are one thing', () => {
  for (const [f, e] of [['eau', 'water'], ['la mer', 'sea'], ['montagnes', 'mountain'], ['lumière', 'light'], ['lumiere', 'light'], ['tourner le palet', 'turn puck'], ['un poisson qui tourne', 'fish turn'], ['banc de poissons', 'shoal of fish'], ['jour et nuit', 'day and night'], ['récif de corail', 'coral reef'], ['bruit du vent', 'sound of wind'], ['machine à états', 'state machine'], ['bouttons', 'button'], ["coin de l'écran", 'corner screen'], ['fondu entre deux images', 'fade in image']] as const) assert.equal(en(f), e, f);
  assert.match(en('mets un blur sur la vidéo'), /^blur /);
});
test('the beginning of a French word', () => { assert.ok(begunInFrench('mont').includes('mountain')); assert.deepEqual(begunInFrench('mo'), []); assert.deepEqual(begunInFrench('zzz'), []); });
test('an English word that looks like a French one stays, alone and in a sentence', () => {
  for (const t of ['house', 'a little house', 'balloon', 'chair', 'these', 'farmer', 'colder', 'cart', 'carry', 'pour water', 'sans serif font', 'house on a hill', 'puck turned rotation angle value read']) assert.equal(en(t), t);
});
test('French that was read wrongly once', () => {
  for (const [f, e] of [['une porte', 'porte'], ['un renard', 'renard'], ['une montange', 'mountain'], ['une montagen', 'mountain'], ['monter le son', 'volume'], ["quand personne n'est là", 'nobody'], ["il n'y a personne", 'nobody'], ['le jour se lève', 'morning'], ['lumière'.normalize('NFD'), 'light']] as const) assert.ok(en(f).split(' ').includes(e), `${f}: ${en(f)}`);
});
