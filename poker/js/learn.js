import { h, explain } from './ui.js';
import { WORDS } from './words.js';
import { CATEGORIES } from './cards.js';

const LESSONS = [
  ['Play fewer hands, but play them firmly', [
    'Most lost chips come from playing weak cards. If a hand is worth playing and nobody has entered yet, raise. Avoid the limp.',
    'Raise to about 3 times the big blind, plus 1 big blind for each player who has already limped.']],
  ['Where you sit matters', [
    'Your position decides how many hands are worth playing. In the first seat, play only strong ones. In the dealer seat you can play about three times as many.',
    'Acting last after the flop means you see what everyone does before you decide.']],
  ['The price of calling', [
    'Work out your pot odds: divide what you must pay by what the pot will be after you pay. Facing a half-pot bet you need to win 25% of the time. Facing a full-pot bet, 33%.',
    'Count your outs. With one card to come, multiply by 2 for your rough percentage. With two cards to come and no more betting, multiply by 4.',
    'A flush draw has 9 outs. A straight draw open at both ends has 8. A straight needing one middle card has 4.']],
  ['Bet for a reason', [
    'A value bet wants a worse hand to call. A bluff wants a better hand to fold. If neither can happen, check.',
    'A semi-bluff is the friendliest bluff: you can win straight away, or improve if called.',
    'If you raised before the flop, a c-bet of about half the pot often takes it down, especially against one opponent.']],
  ['Adjust to the person', [
    'Against someone who calls too much, stop bluffing and bet good hands bigger.',
    'Against a cautious player, take small pots often and fold when they suddenly bet big.',
    'Against an aggressive player, be willing to call with medium hands and let them do the betting.']],
];
const EXAMPLES = ['A K 9 7 2, nothing matching', 'Two of a rank', 'Two different pairs', 'Three of a rank', 'Five in a row', 'Five of one suit', 'Three of a rank plus a pair', 'All four of a rank', 'Five in a row, all one suit'];

export function learnPage(el) {
  el.replaceChildren(
    h('h1', {}, 'Lessons'),
    ...LESSONS.map(([title, paras], i) => h('details', { class: 'panel', open: i === 0 }, h('summary', {}, title), paras.map(p => h('p', {}, explain(p))))),
    h('h2', {}, 'What beats what (weakest first)'),
    h('ol', {}, CATEGORIES.map((c, i) => h('li', {}, h('strong', {}, c), ` — ${EXAMPLES[i]}`))),
    h('h2', {}, 'Word list'),
    h('dl', {}, ...Object.entries(WORDS).map(([w, m]) => [h('dt', {}, w), h('dd', {}, m)])));
}
