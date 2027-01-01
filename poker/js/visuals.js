// Pictures for the two lessons that are easier to see than to read.
import { h, cardsEl } from './ui.js';
import { card } from './cards.js';

const people = n => h('div', { class: 'people', role: 'img', 'aria-label': `${n} opponents` },
  Array.from({ length: 5 }, (_, i) => h('span', { class: i < n ? 'in' : '' })));
const tenth = n => h('div', { class: 'tens', role: 'img', 'aria-label': `about ${n} in 10` },
  Array.from({ length: 10 }, (_, i) => h('span', { class: i < n ? 'in' : '' })));

export function raiseOrCall() {
  const side = (cls, title, opponents, wins, points) => h('div', { class: `side ${cls}` },
    h('strong', {}, title),
    h('p', {}, 'Who stays against you'), people(opponents),
    h('p', {}, `You end up with the best hand about ${wins} in 10 times`), tenth(wins),
    h('ul', {}, points.map(p => h('li', {}, p))));
  return h('div', {},
    h('p', {}, 'Say you have ', cardsEl([card('As'), card('Kd')]), ' and nobody has bet yet.'),
    h('div', { class: 'sides' },
      side('bad', '✗ Just call 2 chips', 4, 3, ['Cheap, so lots of players come along', 'You can’t win yet: the cards must be dealt']),
      side('good', '✓ Raise to 6 chips', 1, 6, ['Weak hands give up', 'Everyone might fold and you win straight away'])),
    h('p', { class: 'muted' }, 'A picture of a typical case. The real number of players who stay changes from hand to hand.'));
}

const DRAWS = [['Four of one suit', 9, 'Ah 7h', 'Kh 2h 9c'], ['Four in a row', 8, '9s 8d', '7h 6c 2s'], ['Gap in the middle', 4, '9s 8d', '6h 5c 2s']];
const BETS = [['Small bet', 25], ['Half the pot', 50], ['Same as the pot', 100]];

// "Play the same hand over and over": money out against money back.
const money = (out, back) => h('div', { class: `note ${back >= out ? 'good' : 'mistake'}` },
  h('div', {}, `You pay out: ${out}`), h('div', {}, `You get back: ${back}`),
  h('strong', {}, back >= out ? `${back - out} UP → call` : `${out - back} DOWN → fold`));

function fiveTimes(bet) {
  const back = 100 + bet * 2;
  return h('div', {},
    h('h3', {}, `They bet ${bet}. You pay ${bet} each time.`),
    h('div', { class: 'five' }, [1, 2, 3, 4, 5].map(n => h('div', { class: n === 5 ? 'won' : '' },
      h('small', {}, `Try ${n}`), h('b', {}, n === 5 ? '✓' : '✗'), h('small', {}, n === 5 ? `win ${back}` : `−${bet}`)))),
    money(bet * 5, back));
}

export function hundredTimes(bet, final, chance) {
  const wins = Math.round(chance * 100);
  return h('div', {},
    h('p', {}, `Imagine playing this exact spot 100 times. You win about ${wins} of them (green).`),
    h('div', { class: 'hundred', role: 'img', 'aria-label': `${wins} wins in 100` },
      Array.from({ length: 100 }, (_, i) => h('span', { class: i < wins ? 'in' : '' }))),
    h('p', { class: 'muted' }, `Pay ${bet} × 100 times. Collect ${final} × ${wins} wins.`),
    money(bet * 100, final * wins));
}

function cheatSheet() {
  const row = (bet, coins, call) => h('tr', { class: call ? 'good' : 'bad' },
    h('td', {}, bet), h('td', {}, '🪙'.repeat(coins)), h('td', {}, call ? '✓ Call' : '✗ Fold'));
  return h('div', {},
    h('h3', {}, 'At the table'),
    h('p', {}, 'Waiting on the very last card, with four of one suit, or four in a row that is open at both ends:'),
    h('table', {}, h('tr', {}, h('th', {}, 'Their bet'), h('th', {}), h('th', {}, 'Do this')),
      row('A quarter of the pot', 1, true), row('Half the pot', 2, false), row('The whole pot', 4, false)),
    h('p', { class: 'muted' }, 'A starting rule. If you expect them to pay you a lot more when you hit, you can call a bit more often.'));
}

export function priceOfCalling() {
  let draw = 0, bet = 1;
  const out = h('div', { 'aria-live': 'polite' });
  const bar = (label, share, cls) => h('div', { class: 'meter' },
    h('span', {}, `${label}: ${share}%`), h('div', {}, h('i', { class: cls, style: `width:${share}%` })));
  const picker = (items, get, set) => {
    const buttons = items.map(([label], i) => h('button', { type: 'button', class: 'small', onclick: () => { set(i); draw_(); } }, label));
    return { el: h('div', { class: 'row' }, buttons), mark: () => buttons.forEach((b, i) => {
      b.className = i === get() ? 'small primary' : 'small'; b.setAttribute('aria-pressed', i === get()); }) };
  };
  const drawPick = picker(DRAWS, () => draw, i => { draw = i; });
  const betPick = picker(BETS, () => bet, i => { bet = i; });

  function draw_() {
    drawPick.mark(); betPick.mark();
    const [, outs, mine, shared] = DRAWS[draw], size = BETS[bet][1];
    const total = 100 + size * 2;
    const need = Math.round(size / total * 100), win = Math.round(outs / 46 * 100);
    const close = Math.abs(size / total - outs / 46) < 0.02;
    const part = (chips, label, cls) => h('span', { class: cls, style: `flex:${chips}` }, h('b', {}, String(chips)), label);
    out.replaceChildren(
      h('p', {}, 'You ', cardsEl(mine.split(' ').map(card)), ' Table ', cardsEl(shared.split(' ').map(card))),
      h('h3', {}, '1. The price: how big is your slice?'),
      h('div', { class: 'potbar' }, part(100, 'pot', 'old'), part(size, 'their bet', 'theirs'), part(size, 'you', 'you')),
      h('p', {}, `You put in ${size} of a ${total} pot. That slice is ${need}%.`),
      h('h3', {}, '2. Your chance: how many cards help?'),
      h('div', { class: 'dots', role: 'img', 'aria-label': `${outs} of 46 unseen cards help you` },
        Array.from({ length: 46 }, (_, i) => h('span', { class: i < outs ? 'in' : '' }))),
      h('p', {}, `${outs} of the 46 cards you haven’t seen help you (green). Quick sum: ${outs} × 2 = about ${outs * 2}%.`),
      h('h3', {}, '3. Compare'),
      bar('Your chance of winning', win, 'you'), bar('Chance you need', need, 'theirs'),
      h('div', { class: `note ${close ? 'fine' : win > need ? 'good' : 'mistake'}` }, h('strong', {}, close
        ? '~ Too close to matter. Calling or folding is fine.'
        : win > need ? '✓ Call. Your chance is bigger than your slice.' : '✗ Fold. Your slice is bigger than your chance.')));
  }
  draw_();
  return h('div', {},
    h('p', {}, h('strong', {}, 'Think of it like a raffle ticket: is the prize big enough for what the ticket costs?')),
    h('p', {}, 'You have four hearts and need one more, with one card to come. You’ll get it about 1 time in 5. The pot is 100. So play it 5 times:'),
    fiveTimes(50), fiveTimes(25),
    h('p', {}, h('strong', {}, 'Same cards, different price, different answer.')),
    cheatSheet(),
    h('h3', {}, 'Try other bets and hands'),
    h('p', { class: 'muted' }, 'The pot is 100 and one card is still to come.'),
    h('p', {}, 'What you’re hoping for'), drawPick.el,
    h('p', {}, 'How much they bet'), betPick.el, out,
    h('p', {}, h('a', { href: '#drills-price' }, 'Practise it: “Is the call worth it?” →')));
}
