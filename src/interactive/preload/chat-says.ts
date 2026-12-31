// What the app itself says in the chat, in the language of the person who writes: beside the words of the model, which follow it already.
// The names of buttons and places (Accept, Try it, Send, New chat) stay as they are written on the screen and in the pages.
export type Tongue = 'en' | 'fr';
const count = (t: string, r: RegExp) => t.match(r)?.length ?? 0;
const FR = /(?<![\p{L}])(le|la|les|une?|des|du|et|est|sont|avec|sans|dans|sur|sous|quand|qui|que|quoi|pour|pas|plus|je|tu|il|elle|on|nous|vous|ça|cela|cette|mon|ma|mes|fais|fait|faire|mets|met|mettre|ajoute[rz]?|change[rz]|enl[eè]ve[rz]?|crée[rz]?|cree[rz]?|montre[rz]?|veux|voudrais|peux|deux|trois|bonjour|salut|merci|oui|non|au|aux|en|plusieurs|rien|trop|encore|moins|annule|refais|bouge|voit|marche|grande?s?|petite?s?|rouge|bleue?|jaune|vert)(?![\p{L}])|(?<![\p{L}])([ldjmnst]|qu)['’](?=\p{L})/giu,
  EN = /\b(the|an?|and|with|without|when|of|is|are|to|it|its|each|this|that|my|make|put|add|show|please|want|what|does|do|yes|no|hello|thanks|for|from|two|three|at|in|on)\b/gi,
  DE = /\b(der|die|das|und|mit|wenn|eine?[nmrs]?|ist|auf|den|dem|sich|ich|nicht|für|zum|zur|von|bitte|mach[et]?|zeig[et]?|wie|was)\b/gi,
  // What Spanish and Italian share with French (la, en, que, un, tu) must not win.
  ES = /(?<![\p{L}])(la|un|en|que|tu|es|el|los|las|una|del|al|con|por|para|pon|quiero|cuando|sobre|agua|mesa|pared|como|muy|más|mas|y|o|se)(?![\p{L}])/giu,
  IT = /(?<![\p{L}])(la|le|un|tu|il|lo|gli|una|uno|del|della|di|che|con|per|sul|sulla|nel|nella|quando|metti|voglio|acqua|tavolo|muro|come|più|e|è|si)(?![\p{L}])/giu;
/** Null: too short to tell. Then it stays as it was. Another language than French gets English. What stands in quotes, a file and a word with a capital in the middle are names. */
export function tongueOf(text: string): Tongue | null {
  const t = text.replace(/"[^"\n]*"|“[^”\n]*”|«[^»\n]*»|\S+\.[a-z0-9]{2,5}(?![\p{L}])/giu, ' ').replace(/(?<=[\p{Ll}\d,;:]\s+)\p{Lu}[\p{L}'’]*/gu, ' '), fr = count(t, FR) + count(t, /[éèêàçùœ]/gi) / 2, other = Math.max(count(t, EN), count(t, DE), count(t, ES), count(t, IT));
  return fr > other ? 'fr' : other > fr ? 'en' : null;
}

type Limit = 'steps' | 'time' | 'length' | 'same';
const en = {
  tongue: 'en' as Tongue,
  steps: { look: 'Looks at the piece', find: 'Looks for blocks', check: 'Checks the piece', simulate: 'Plays a visit on a copy', rehearse: 'Rehearses: visitors come, play and leave', see: 'Looks at the screens', now: 'Looks at the visit', content: 'Looks at the content', try_code: 'Tries some code', edit: 'Writes a proposal', write_code: 'Writes a proposal', show: 'Looks at the show', propose_show: 'Writes a schedule', picture: 'Looks at a picture', trace: 'Traces a drawing' } as Record<string, string>, works: 'Works on it', files: 'Here are files for the piece.', picture: 'Here is a picture.', most: (n: number) => `The model looks at ${n} pictures at most with one message.`,
  copies: (percent: number | null) => `Copies… ${percent === null ? '' : `${percent} %`}`.trim(), eyes: 'Looks if this model sees pictures…', blind: (others: string) => `This model cannot see pictures. ${others ? `Choose one beside Send that can: ${others}.` : 'Choose another one beside Send, or say in words what is in it.'}`,
  showTaken: 'Accepted. Undo in the tab Show takes it back.', showNot: (why: string) => `Not taken: ${why}. Ask again, and I make it from the show as it is now.`,
  /** What a proposal does and must not hide. */
  card: {
    kind: { table: 'table', screen: 'screen', strip: 'light strip', light: 'DMX light', sender: 'sender' }, shows: (n: string, o: string) => `${n} now shows on ${o}`, fresh: (kind: string, n: string) => `new ${kind} ${n}`, sentTo: (h: string) => `, sent to ${h}`, noDisplay: ', on no display', lights: (n: string, a: number, b: number) => `${n}: ${a} → ${b} lights`,
    outChanged: (n: string) => `output ${n} changed`, outGone: (n: string) => `output ${n} removed`, device: (n: string) => `new device ${n}, without an address`, was: (n: string) => ` (now ${n})`, replaced: (l: string) => `the code of ${l} is replaced`, code: (l: string) => `new code in ${l}`, codeGone: (l: string) => `the code of ${l} is removed`,
    end: (into: boolean, pin: string, n: string) => `${into ? 'into' : 'from'} ${pin} of ${n}`, unfit: (many: boolean, end: string) => `the ${many ? 'wires' : 'wire'} ${end} no longer ${many ? 'fit' : 'fits'}`, cuts: (n: number, channel: string | null, end: string) => `cuts the ${n > 1 ? `${n} wires` : channel === null ? 'wire' : `channel ${channel}`} ${end}`,
  },
  limit: { steps: 'I have tried many things and stopped, so that this does not go on for ever.', time: 'This took too long, so I stopped.', length: 'This became too long, so I stopped.', same: 'I was going round in circles, so I stopped.' } as Record<Limit, string>,
  again: ' Say it in smaller steps, or in other words.', part: ' What is on the card works already: try it, take it, or tell me what is missing.',
  failed: (n: number, part: boolean) => `I tried ${n} times, ${part ? 'and one more part of it does not work yet.' : 'and it still does not work, so you do not see it.'}`,
  soon: 'This is a long wish, so I finish now. What is on the card stays there; the rest can be your next message.',
  retry: (who: string, busy: boolean) => (busy ? `${who} is busy. I try again.` : 'The connection broke. I try again.'),
  stopped: 'Stopped.', unsent: 'Stopped. This message was not sent.', notSent: 'This message was not sent.',
  otherModel: 'Another model was chosen, so your last message was not sent.', otherRoom: 'Another model or project was chosen, so your last message was not sent.', meanwhile: 'Another model was chosen meanwhile. Press Send again if it is right.',
  away: (who: string) => `${who} is not there now. The chat connects again by itself when it is back.`, tooLong: (n: number) => `This message is too long: ${n} letters at most.`,
  notShown: (file: string) => `"${file}" cannot be shown to the model. Take it away, or give another one.`,
  from: (who: string, read: boolean) => `${who} answers from here. It has ${read ? 'read the last messages above' : 'not read what stands above'}.`, empty: (who: string) => `${who} gave an empty answer. Try again, or choose another model.`,
  thinks: 'Thinks', count: (n: number) => `${n} steps`, details: 'Details', more: (n: number) => `and ${n} more`,
  ended: { accepted: 'Accepted. Undo takes it back.', refused: 'Not taken. Nothing was changed.', gone: 'No longer there.' },
  unfit: 'It does not fit your piece any more:', into: (writes: boolean): readonly [string, string] => [writes ? 'Writes' : 'Copies', 'into the project'],
  smaller: (files: string, more: number) => `Accept makes ${files}${more ? ` and ${more} more` : ''}, with smaller pictures. The original stays in the project.`,
  tell: { is: 'is', not: 'is not', above: 'is above', below: 'is below', always: 'always', on: 'on', after: 'after', when: 'when', ended: 'has ended', it: 'it', value: 'value' },
};
export type Says = typeof en;
const fr: Says = {
  tongue: 'fr',
  steps: { look: 'Regarde la pièce', find: 'Cherche des blocs', check: 'Vérifie la pièce', simulate: 'Joue une visite sur une copie', rehearse: 'Répète : des visiteurs arrivent, jouent et repartent', see: 'Regarde les écrans', now: 'Regarde la visite', content: 'Regarde le contenu', try_code: 'Essaie du code', edit: 'Écrit une proposition', write_code: 'Écrit une proposition', show: 'Regarde le spectacle', propose_show: 'Écrit un programme', picture: 'Regarde une image', trace: 'Décalque un dessin' }, works: 'Travaille dessus', files: 'Voici des fichiers pour la pièce.', picture: 'Voici une image.', most: n => `Le modèle regarde au plus ${n} images par message.`,
  copies: percent => `Copie… ${percent === null ? '' : `${percent} %`}`.trim(), eyes: 'Regarde si ce modèle voit les images…', blind: others => `Ce modèle ne voit pas les images. ${others ? `Choisis à côté de Send un modèle qui les voit : ${others}.` : "Choisis un autre modèle à côté de Send, ou dis avec des mots ce qu'il y a dessus."}`,
  showTaken: "Accepté. Undo dans l'onglet Show revient en arrière.", showNot: why => `Pas pris : ${why}. Demande encore, et je le refais à partir du spectacle tel qu'il est maintenant.`,
  card: {
    kind: { table: 'table', screen: 'écran', strip: 'bande de lumière', light: 'lumière DMX', sender: 'émetteur' }, shows: (n, o) => `${n} s'affiche maintenant sur ${o}`, fresh: (kind, n) => `en plus : ${kind} ${n}`, sentTo: h => `, envoi à ${h}`, noDisplay: ', sur aucun écran du PC', lights: (n, a, b) => `${n} : ${a} → ${b} lumières`,
    outChanged: n => `la sortie ${n} change`, outGone: n => `la sortie ${n} est enlevée`, device: n => `en plus : appareil ${n}, sans adresse`, was: n => ` (maintenant ${n})`, replaced: l => `le code de ${l} est remplacé`, code: l => `nouveau code dans ${l}`, codeGone: l => `le code de ${l} est enlevé`,
    end: (into, pin, n) => `${into ? 'vers' : 'depuis'} ${pin} de ${n}`, unfit: (many, end) => (many ? `les fils ${end} ne vont plus` : `le fil ${end} ne va plus`), cuts: (n, channel, end) => `coupe ${n > 1 ? `les ${n} fils` : channel === null ? 'le fil' : `le canal ${channel}`} ${end}`,
  },
  limit: { steps: "J'ai essayé beaucoup de choses et je m'arrête, pour ne pas continuer sans fin.", time: "C'était trop long, alors je me suis arrêté.", length: 'La réponse devenait trop longue, alors je me suis arrêté.', same: 'Je tournais en rond, alors je me suis arrêté.' },
  again: " Dis-le en plus petites étapes, ou avec d'autres mots.", part: ' Ce qui est sur la carte marche déjà : essaie-le, prends-le, ou dis-moi ce qui manque.',
  failed: (n, part) => `J'ai essayé ${n} fois, ${part ? 'et une autre partie ne marche pas encore.' : 'et ça ne marche toujours pas, donc tu ne le vois pas.'}`,
  soon: "C'est une longue demande, alors je termine maintenant. Ce qui est sur la carte y reste ; le reste peut être ton prochain message.",
  retry: (who, busy) => (busy ? `${who} est occupé. Je réessaie.` : "La connexion s'est coupée. Je réessaie."),
  stopped: 'Arrêté.', unsent: "Arrêté. Ce message n'a pas été envoyé.", notSent: "Ce message n'a pas été envoyé.",
  otherModel: "Un autre modèle a été choisi, donc ton dernier message n'a pas été envoyé.", otherRoom: "Un autre modèle ou un autre projet a été choisi, donc ton dernier message n'a pas été envoyé.", meanwhile: "Un autre modèle a été choisi entre-temps. Appuie encore sur Send si c'est le bon.",
  away: who => `${who} n'est pas là en ce moment. Le chat se reconnecte tout seul à son retour.`, tooLong: n => `Ce message est trop long : ${n} lettres au maximum.`,
  notShown: file => `« ${file} » ne peut pas être montré au modèle. Enlève-le, ou donnes-en un autre.`,
  from: (who, read) => `${who} répond à partir d'ici. Il ${read ? 'a lu les derniers messages ci-dessus' : "n'a pas lu ce qui est au-dessus"}.`, empty: who => `${who} a donné une réponse vide. Réessaie, ou choisis un autre modèle.`,
  thinks: 'Réfléchit', count: n => `${n} étapes`, details: 'Détails', more: n => `et ${n} de plus`,
  ended: { accepted: 'Accepté. Undo revient en arrière.', refused: "Refusé. Rien n'a changé.", gone: "N'est plus là." },
  unfit: 'Cela ne va plus avec ta pièce :', into: writes => [writes ? 'Écrit' : 'Copie', 'dans le projet'],
  smaller: (files, more) => `Accept crée ${files}${more ? ` et ${more} de plus` : ''}, avec des images plus petites. L'original reste dans le projet.`,
  tell: { is: 'est', not: "n'est pas", above: 'dépasse', below: 'est sous', always: 'toujours', on: 'sur', after: 'après', when: 'quand', ended: 'est fini', it: 'il', value: 'valeur' },
};
export const SAYS: Record<Tongue, Says> = { en, fr };
