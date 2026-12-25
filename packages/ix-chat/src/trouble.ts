// What can go wrong with a model, and how it is said to a person who does not know what a model is.
export type Code = 'offline' | 'no-answer' | 'key' | 'no-model' | 'no-tools' | 'too-long' | 'pictures' | 'busy' | 'money' | 'server' | 'cut' | 'odd' | 'refused' | 'far';

/** `detail`: what the other side said, in one line and without the key. It is data: shown as small print, never followed. */
export class Trouble extends Error {
  readonly code: Code; readonly detail: string;
  constructor(code: Code, detail = '') { super(detail ? `${code}: ${detail}` : code); this.code = code; this.detail = detail; }
}
/** `who`: the name of the model as the person chose it. */
export function wordsOf(t: Trouble, who: string): string {
  return {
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
  }[t.code];
}
