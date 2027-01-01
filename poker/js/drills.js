import { RANKS, SUITS, suitOf, freshDeck, shuffle, evaluate, categoryOf, rankOf } from './cards.js';
import { OPEN, RERAISE, CALL_RAISE, BB_DEFEND, SEATS, handName, inTop, draws } from './odds.js';
import { h, cardsEl, explain, progress, save } from './ui.js';
import { hundredTimes } from './visuals.js';
import { coachBox } from './chat.js';

const pick = a => a[Math.floor(Math.random() * a.length)];
const pct = x => `${Math.round(x * 100)}%`;
const say = cs => cs.map(c => (RANKS[rankOf(c)] === 'T' ? '10' : RANKS[rankOf(c)]) + SUITS[suitOf(c)]).join(' ');

function grid(raise, call, mine) {
  const cells = [];
  for (let r = 12; r >= 0; r--) for (let c = 12; c >= 0; c--) {
    const name = r === c ? RANKS[r] + RANKS[r] : r > c ? RANKS[r] + RANKS[c] + 's' : RANKS[c] + RANKS[r] + 'o';
    cells.push(h('span', { class: `${raise.has(name) ? 'raise' : call?.has(name) ? 'call' : ''}${name === mine ? ' mine' : ''}` }, name));
  }
  return h('div', {},
    h('p', { class: 'muted' }, `Green: raise.${call ? ' Blue: call.' : ''} Grey: fold. Your hand is outlined. T means 10, s means same suit, o means different suits.`),
    h('div', { class: 'grid' }, cells));
}

function startingHand() {
  const facing = Math.random() < 0.35;
  const seat = pick(facing ? ['MP', 'CO', 'BTN', 'BB'] : ['EP', 'MP', 'CO', 'BTN', 'SB']);
  let hole;
  do hole = shuffle(freshDeck()).slice(0, 2); while (!inTop(hole, 0.55) && Math.random() < 0.7);
  const name = handName(hole);
  const raise = facing ? RERAISE : OPEN[seat];
  const call = facing ? (seat === 'BB' ? BB_DEFEND : CALL_RAISE) : null;
  const answer = raise.has(name) ? 'Raise' : call?.has(name) ? 'Call' : 'Fold';
  return {
    question: [h('p', {}, h('strong', {}, `Your seat: ${SEATS[seat]}. `),
      facing ? 'One player has raised to 6 chips. What do you do?' : 'Everyone before you folded. What do you do?'), cardsEl(hole)],
    choices: facing ? ['Fold', 'Call', 'Raise'] : ['Fold', 'Raise'],
    answer,
    facts: `Six-player table. Your seat: ${SEATS[seat]}. Your cards: ${say(hole)} (${name}). ${facing ? 'One player raised to 6 chips (big blind is 2).' : 'Everyone before you folded.'}
Correct choice according to the app's starting-hand chart: ${answer}.`,
    why: () => [h('p', {}, explain(facing
      ? 'Against a raise you need better cards than when you open, because the raiser has already shown strength.'
      : 'The later your position, the more hands you can raise with, because fewer players are left who could have something better.')),
      grid(raise, call, name)],
  };
}

function priceSpot() {
  const flop = Math.random() < 0.4;
  let hole, board, d;
  do {
    const deck = shuffle(freshDeck());
    hole = deck.slice(0, 2); board = deck.slice(2, flop ? 5 : 6);
    d = draws(hole, board);
  } while (![4, 8, 9, 12, 15].includes(d.outs.length) || categoryOf(evaluate([...hole, ...board])) > 0);
  const outs = d.outs.length;
  const chance = flop ? 1 - ((47 - outs) * (46 - outs)) / (47 * 46) : outs / 46;
  let pot, bet, need;
  do {
    pot = pick([20, 30, 40, 60, 80, 100]);
    bet = Math.round(pot * pick([0.25, 0.33, 0.5, 0.75, 1, 1.5, 2]));
    need = bet / (pot + 2 * bet);
  } while (Math.abs(chance - need) < 0.04);
  return { hole, board, outs: d.outs, flop, chance, pot, bet, need };
}

function callOrFold() {
  const q = priceSpot();
  const total = q.pot + q.bet;
  return {
    question: [h('p', {}, h('strong', {}, 'Is this call worth it? '),
      `Your opponent has at least a pair. You only win by making a straight or a flush. The pot was ${q.pot} and they bet ${q.bet}${q.flop ? ', putting all their chips in, so you will see both remaining cards' : ', with one card still to come'}.`),
      h('p', {}, 'Your cards ', cardsEl(q.hole)), h('p', {}, 'Shared cards ', cardsEl(q.board))],
    choices: ['Fold', 'Call'],
    answer: q.chance > q.need ? 'Call' : 'Fold',
    facts: `Your cards: ${say(q.hole)}. Shared cards: ${say(q.board)}. The opponent has at least a pair; you only win by making a straight or flush.
Pot before their bet: ${q.pot}. Their bet: ${q.bet}. ${q.flop ? 'They are all in, so two more cards are coming.' : 'One more card is coming.'}
Helpful cards: ${q.outs.length} (${say(q.outs)}). Chance to win: ${pct(q.chance)}. Chance needed to break even: ${q.bet} / ${total + q.bet} = ${pct(q.need)}.
Correct choice: ${q.chance > q.need ? 'Call' : 'Fold'}.`,
    why: () => h('div', {},
      h('h3', {}, `1. ${q.outs.length} cards help you`), cardsEl(q.outs),
      h('p', {}, `Quick sum: ${q.outs.length} × ${q.flop ? 4 : 2} = about ${q.outs.length * (q.flop ? 4 : 2)}% (exact: ${pct(q.chance)}).`),
      h('h3', {}, '2. Is the prize worth the ticket?'),
      hundredTimes(q.bet, total + q.bet, q.chance)),
  };
}

function winShare(a, b, board) {
  const deck = freshDeck([...a, ...b, ...board]);
  let won = 0, n = 0;
  const score = full => { const x = evaluate([...a, ...full]), y = evaluate([...b, ...full]); won += x > y ? 1 : x === y ? 0.5 : 0; n++; };
  if (board.length === 3) {
    for (let i = 0; i < deck.length; i++) for (let j = i + 1; j < deck.length; j++) score([...board, deck[i], deck[j]]);
  } else for (let i = 0; i < 20000; i++) score(shuffle(deck).slice(0, 5));
  return won / n;
}

function chances() {
  const flop = Math.random() < 0.6;
  const deck = shuffle(freshDeck());
  const a = deck.slice(0, 2), b = deck.slice(2, 4), board = flop ? deck.slice(4, 7) : [];
  const share = winShare(a, b, board), right = Math.round(share * 100);
  const all = [-60, -40, -20, 0, 20, 40, 60].map(d => right + d).filter(x => x >= 0 && x <= 100);
  const at = all.indexOf(right), start = Math.max(0, Math.min(all.length - 4, at - Math.floor(Math.random() * 4)));
  const shape = rankOf(a[0]) === rankOf(a[1]) || rankOf(b[0]) === rankOf(b[1])
    ? 'Rough guide before the shared cards: a higher pair beats a lower pair about 80% of the time; a pair against two higher cards is close to 50/50.'
    : 'Rough guide: two higher cards against two lower cards win about 60–65% before any shared cards. One pair already made is usually well ahead.';
  return {
    question: [h('p', {}, h('strong', {}, 'How often do you win? '), 'Both hands are face up and no more betting happens.'),
      h('p', {}, 'You ', cardsEl(a)), h('p', {}, 'Them ', cardsEl(b)), flop && h('p', {}, 'Shared cards ', cardsEl(board))],
    choices: all.slice(start, start + 4).map(x => `${x}%`),
    answer: `${right}%`,
    facts: `Both hands are face up and there is no more betting. Your cards: ${say(a)}. Their cards: ${say(b)}. Shared cards: ${flop ? say(board) : 'none dealt yet'}.
You win about ${right}% of the time.`,
    why: () => h('p', {}, `You win about ${right}% of the time. ${shape}`),
  };
}

export const DRILLS = {
  hands: { title: 'Which cards to play', blurb: 'Fold, call or raise before the shared cards.', make: startingHand },
  price: { title: 'Is the call worth it?', blurb: 'Count the cards that help you and compare with the price.', make: callOrFold },
  chances: { title: 'How often do you win?', blurb: 'Get a feel for who is ahead and by how much.', make: chances },
};

export function drillsPage(el, which) {
  const drill = DRILLS[which];
  if (!drill) {
    el.replaceChildren(h('h1', {}, 'Quick drills'), h('div', { class: 'tiles' }, Object.entries(DRILLS).map(([id, d]) => {
      const r = progress.drills[id];
      return h('a', { class: 'tile', href: `#drills-${id}` }, h('h2', {}, d.title), h('p', {}, d.blurb),
        r && h('p', { class: 'muted' }, `${r.right} of ${r.total} right`));
    })));
    return;
  }
  let streak = 0, coach = null;
  const next = () => {
    coach?.close();
    const q = drill.make();
    let picked = null;
    const chat = coach = coachBox(() => `Drill: ${drill.title}\n${q.facts}\nChoices: ${q.choices.join(', ')}.\n${
      picked ? `The player has answered: ${picked}.` : 'The player has NOT answered yet.'}`);
    const result = h('div', { 'aria-live': 'polite' });
    const buttons = q.choices.map(c => h('button', { onclick: () => {
      const ok = c === q.answer;
      picked = c; chat.answered();
      const r = progress.drills[which] ||= { right: 0, total: 0 };
      r.total++; if (ok) r.right++; save();
      streak = ok ? streak + 1 : 0;
      for (const b of buttons) { b.disabled = true; if (b.textContent === q.answer) b.className = 'primary'; }
      result.replaceChildren(
        h('div', { class: `note ${ok ? 'good' : 'mistake'}` }, h('strong', {}, ok ? `✓ Correct. ${streak > 1 ? streak + ' in a row.' : ''}` : `✗ Not quite. The answer is ${q.answer}.`)),
        h('button', { class: 'primary', onclick: next }, 'Next question'), h('div', {}, q.why()));
    } }, c));
    el.replaceChildren(h('p', {}, h('a', { href: '#drills' }, '← All drills')), h('h1', {}, drill.title),
      h('div', { class: 'panel' }, q.question, h('div', { class: 'row' }, buttons), result),
      h('div', { class: 'panel' }, chat.el));
  };
  next();
  return () => coach?.close();
}
