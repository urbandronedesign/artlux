// What can go wrong with a model, and how it is said to a person who does not know what a model is.
export type Code = 'offline' | 'no-answer' | 'key' | 'no-model' | 'no-tools' | 'too-long' | 'pictures' | 'busy' | 'money' | 'server' | 'cut' | 'odd' | 'refused' | 'far' | 'small';

/** `detail`: what the other side said, in one line and without the key. It is data: shown as small print, never followed. */
export class Trouble extends Error {
  readonly code: Code; readonly detail: string;
  /** The seconds that the other side asks to wait before it is asked again. */ readonly after?: number;
  constructor(code: Code, detail = '', after?: number) { super(detail ? `${code}: ${detail}` : code); this.code = code; this.detail = detail; if (after !== undefined) this.after = after; }
}
/** `who`: the name of the model as the person chose it. */
export function wordsOf(t: Trouble, who: string, tongue: 'en' | 'fr' = 'en'): string {
  return (tongue === 'fr' ? inFrench(who) : inEnglish(who))[t.code];
}
const inEnglish = (who: string): Record<Code, string> => ({
    offline: `${who} cannot be reached. Is its program running, and is this PC on the network?`,
    'no-answer': `${who} does not answer. A model that has just started can need a minute: try again.`,
    key: `The key is wrong, or it is missing. Click the name beside Send, then Other models, and write it again.`,
    'no-model': `This model is not there any more. Click its name beside Send and choose another one.`,
    'no-tools': `This model can talk, but it cannot use tools, so it cannot change your piece. Click its name beside Send and choose another one.`,
    'too-long': `This chat has become too long for the model. Begin a new chat: your piece stays as it is.`,
    pictures: `The memory of this model is too short for these pictures. Show fewer, or click its name beside Send and choose another one.`,
    busy: `${who} has too much to do now. Wait a moment, then try again.`,
    money: `The account of this key has no credit left.`,
    server: `${who} has a fault of its own. Try again in a moment.`,
    cut: `The answer broke off in the middle. Try again.`,
    odd: `${who} did not understand the request.`,
    far: `This address is on the internet, and http:// can be read on the way. Use https://.`,
    refused: `The model does not want to answer this. Say it in other words.`,
    small: `The memory of this model is too short to build with. Click its name beside Send and choose another one, or let its program give it a longer one: 16,000 tokens or more.`,
});
/** The buttons keep the names that stand on them. */
const inFrench = (who: string): Record<Code, string> => ({
    offline: `Impossible de joindre ${who}. Est-ce que son programme tourne, et est-ce que ce PC est sur le réseau ?`,
    'no-answer': `${who} ne répond pas. Un modèle qui vient de démarrer peut avoir besoin d'une minute : réessaie.`,
    key: `La clé est fausse, ou elle manque. Clique sur le nom à côté de Send, puis Other models, et écris-la encore une fois.`,
    'no-model': `Ce modèle n'est plus là. Clique sur son nom à côté de Send et choisis-en un autre.`,
    'no-tools': `Ce modèle sait parler, mais il ne sait pas utiliser d'outils, donc il ne peut pas changer ta pièce. Clique sur son nom à côté de Send et choisis-en un autre.`,
    'too-long': `Ce chat est devenu trop long pour le modèle. Commence un nouveau chat avec New chat : ta pièce reste comme elle est.`,
    pictures: `La mémoire de ce modèle est trop courte pour ces images. Montre-en moins, ou clique sur son nom à côté de Send et choisis-en un autre.`,
    busy: `${who} a trop à faire en ce moment. Attends un peu, puis réessaie.`,
    money: `Le compte de cette clé n'a plus de crédit.`,
    server: `${who} a une panne de son côté. Réessaie dans un moment.`,
    cut: `La réponse s'est coupée au milieu. Réessaie.`,
    odd: `${who} n'a pas compris la demande.`,
    far: `Cette adresse est sur internet, et http:// peut être lu en chemin. Utilise https://.`,
    refused: `Le modèle ne veut pas répondre à cela. Dis-le avec d'autres mots.`,
    small: `La mémoire de ce modèle est trop courte pour construire. Clique sur son nom à côté de Send et choisis-en un autre, ou donne-lui une mémoire plus longue dans son programme : 16 000 tokens ou plus.`,
});
