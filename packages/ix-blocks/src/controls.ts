// Menu: what stands around the puck.
import { block, comes, gives, n, part, rgb, words } from './make.ts';
import { ACCENT } from './patches.ts';

const four = [1, 2, 3, 4], on = (page: string, more = {}) => ({ set: { 'On Page': page, ...more } });
const button = (text: string, page: string) => n('button', { Text: text }, { name: text, ...on(page, { Colour: rgb(ACCENT) }) });
const says = (name: string, about: string) => comes(name, 'event', about);
const menu = part('menu', 'Menu',
  [words('Page', 'Attract', 'Which buttons are there: Attract, Menu, Film, Slides, Object or Quiz; Film 2 is Film too, and any other name has Back and Next. Wire the State of your Logic to it.'), ...four.map(k => words(`Choice ${k}`, `Choice ${k}`, `The words of choice ${k}, on the page Menu. Empty: not shown.`))],
  [says('Start', 'The button Start.'), ...four.map(k => says(`Choice ${k}`, `Choice ${k} on the page Menu.`)), says('Back', 'The button Back.'), says('Next', 'The button Next.'), ...four.map(k => says(`Answer ${k}`, `Answer ${k} of a question.`)), gives('Puck UI', 'picture', 'For the Table.')], {
    notes: ['On Page says where a button is seen. The names of the pages are the names of the states in your Logic: Film 2 shows the page Film too. A state with another name shows Back and Next.'],
    columns: [{
      start: button('Start', 'Attract'), ...Object.fromEntries(four.map(k => [`choice${k}`, n('button', {}, { name: `Choice ${k}`, ...on('Menu', { Colour: rgb(ACCENT) }) })])),
      filmBack: button('Back', 'Film'), filmNext: button('Next', 'Film'), slideBack: button('Back', 'Slides'), slideNext: button('Next', 'Slides'), objectBack: button('Back', 'Object'),
      answers: n('button-ring', { Colour: rgb(ACCENT) }, { name: 'Answers', ...on('Quiz', { Items: '1\n2\n3\n4' }) }), quizNext: button('Next', 'Quiz'),
    }, { page: n('puck-page', {}, { set: { Otherwise: 'Film' } }) }],
    wires: `in.Page > page.Page; ${four.map(k => `in.Choice ${k} > choice${k}.Text; choice${k}.Pressed > out.Choice ${k}; answers.${k} > out.Answer ${k}`).join('; ')}; start.Pressed > out.Start; filmBack.Pressed > out.Back; filmNext.Pressed > out.Next; slideBack.Pressed > out.Back; slideNext.Pressed > out.Next; objectBack.Pressed > out.Back; quizNext.Pressed > out.Next; page.Puck UI > out.Puck UI` }, 'puck');
export const CONTROLS = [block(menu, { about: 'Buttons around the puck that change with what is on the wall: Start, Next, Back, four choices, four answers.', tags: ['puck', 'buttons', 'remote', 'choose', 'navigation'], shelf: 'Controls', needs: ['puck', 'table'] }, { 'Choice 1': 'Film', 'Choice 2': 'Slides', 'Choice 3': 'Object', 'Choice 4': 'Quiz' }, 'puck')];
