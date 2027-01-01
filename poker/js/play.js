import { newTable, newHand, act, options, seatName, BIG } from './game.js';
import { advise, judge, botMove, STYLES } from './coach.js';
import { SEATS } from './odds.js';
import { h, cardEl, cardsEl, explain, progress, save } from './ui.js';

const NAMES = [['You', 'solid'], ['Priya', 'solid'], ['Carl', 'tight'], ['Mo', 'caller'], ['Ava', 'wild'], ['Sam', 'solid']];
const SHORT = { BTN: 'Dealer', SB: 'Small blind', BB: 'Big blind', EP: 'Early', MP: 'Middle', CO: 'Late' };

let s = { table: null, notes: [], last: null, hint: false };
let advice = null, timer = null, root = null, amount = 0;

window.claude?.hot?.snapshot(() => s);
export const restore = data => { if (data?.table?.players) s = data; };

export function playPage(el) {
  root = el;
  if (!s.table) s.table = newTable(NAMES);
  render();
  run();
  return () => { clearTimeout(timer); root = null; };
}

function run() {
  clearTimeout(timer);
  const t = s.table;
  if (!root || t.over || t.toAct === 0) return;
  timer = setTimeout(() => {
    const m = botMove(t);
    act(t, m.type, m.to);
    after();
  }, 650);
}

function after() {
  const t = s.table;
  if (t.over) { progress.hands++; progress.net += t.results.net[0]; save(); }
  render();
  run();
}

function deal() {
  newHand(s.table);
  Object.assign(s, { notes: [], last: null, hint: false });
  advice = null; amount = 0;
  after();
}

const getAdvice = () => {
  const key = `${s.table.handNo}:${s.table.history.length}`;
  if (advice?.key !== key) advice = { key, ...advise(s.table, 0) };
  return advice;
};

function move(type, to) {
  const t = s.table;
  const v = judge(getAdvice(), type, t);
  v.street = t.street;
  progress[v.grade]++;
  if (v.leak) progress.leaks[v.leak] = (progress.leaks[v.leak] || 0) + 1;
  save();
  s.notes.push(v); s.last = v; s.hint = false; amount = 0;
  act(t, type, to);
  after();
}

const GRADE = { good: '✓ Good', fine: '~ Reasonable', mistake: '✗ Mistake' };
const STREET = ['Before the shared cards', 'After 3 shared cards', 'After 4 shared cards', 'After all 5'];
const note = (v, withStreet) => h('div', { class: `note ${v.grade}` },
  h('strong', {}, `${withStreet ? STREET[v.street] + ': ' : ''}${GRADE[v.grade]}. `),
  v.grade === 'good' ? `You chose to ${v.you}. ` : `You chose to ${v.you}; the coach prefers to ${v.best}. `,
  explain(v.why));

function seat(i) {
  const t = s.table, p = t.players[i], dealt = !!p.cards;
  const show = i === 0 || (t.over && t.results?.shown && !p.folded);
  return h('div', { class: `seat p${i}${p.folded ? ' folded' : ''}${!t.over && t.toAct === i ? ' acting' : ''}${t.results?.won[i] && t.results.net[i] > 0 ? ' winner' : ''}` },
    dealt && cardsEl(show ? p.cards : [null, null]),
    h('div', { class: 'plate' },
      h('strong', {}, p.name), ` ${p.stack}`,
      h('small', {}, dealt ? `${SHORT[seatName(t, i)]}${p.last && !p.last.endsWith('blind') ? ' · ' + p.last : ''}` : i ? STYLES[p.style].label : ''),
      t.over && t.results?.shown && !p.folded && h('small', {}, t.results.names[i])),
    !t.over && p.bet > 0 && h('span', { class: 'chip' }, String(p.bet)));
}

function controls() {
  const t = s.table;
  if (t.over) return h('div', { class: 'controls' },
    h('button', { class: 'primary', onclick: deal }, t.handNo ? 'Next hand' : 'Deal the first hand'));
  if (t.toAct !== 0) return h('div', { class: 'controls' }, h('p', { class: 'muted' }, `${t.players[t.toAct].name} is thinking…`));
  const o = options(t), p = t.players[0];
  const sizeTo = f => Math.round(t.currentBet === 0 ? o.pot * f : t.currentBet + (o.pot + o.toCall) * f);
  const clamp = n => Math.max(o.minTo, Math.min(o.maxTo, n));
  amount = clamp(amount || (t.street === 0 && t.currentBet === BIG ? BIG * 3 : sizeTo(0.66)));
  const verb = t.currentBet === 0 ? 'Bet' : 'Raise to';
  const go = h('button', { class: 'primary', onclick: () => move('raise', amount) }, `${verb} ${amount}`);
  const slider = h('input', { type: 'range', id: 'size', min: o.minTo, max: o.maxTo, value: amount, 'aria-label': 'Bet size',
    oninput: e => { amount = +e.target.value; go.textContent = `${verb} ${amount}`; } });
  const preset = (label, n) => h('button', { class: 'small', onclick: () => {
    amount = clamp(n); slider.value = amount; go.textContent = `${verb} ${amount}`; } }, label);
  const need = o.toCall / (o.pot + o.toCall);
  return h('div', { class: 'controls' },
    h('p', {}, h('strong', {}, 'Your turn. '), `Pot: ${o.pot}. `,
      o.canCheck ? 'Nothing to pay to stay in.' : `Calling costs ${o.toCall}, so you need to win ${Math.round(need * 100)}% of the time to break even.`),
    h('div', { class: 'row' },
      !o.canCheck && h('button', { onclick: () => move('fold') }, 'Fold'),
      o.canCheck ? h('button', { onclick: () => move('check') }, 'Check')
        : h('button', { onclick: () => move('call') }, o.toCall >= p.stack ? `Call ${o.toCall} (all in)` : `Call ${o.toCall}`),
      o.canRaise && go),
    o.canRaise && h('div', { class: 'row sizes' },
      preset('Half pot', sizeTo(0.5)), preset('Pot', sizeTo(1)), preset('All in', o.maxTo), slider),
    s.hint ? h('div', { class: 'note' }, h('strong', {}, `Coach suggests: ${{ fold: 'fold', check: 'check', call: 'call', raise: 'bet or raise' }[getAdvice().best]}. `), explain(getAdvice().why))
      : h('button', { class: 'link', onclick: () => { s.hint = true; render(); } }, 'Stuck? Show a hint'));
}

function render() {
  if (!root) return;
  const t = s.table;
  const pot = t.players.reduce((n, p) => n + (p.total || 0), 0);
  root.replaceChildren(h('div', { class: 'play' },
    h('div', {},
      h('div', { class: 'felt' },
        h('div', { class: 'middle' },
          h('div', { class: 'board' }, (t.board || []).map(cardEl)),
          pot > 0 && h('div', {}, `Pot ${pot}`),
          t.over && t.results && h('div', { class: 'result' },
            t.results.net[0] > 0 ? `You won ${t.results.net[0]}` : t.results.net[0] < 0 ? `You lost ${-t.results.net[0]}` : 'You broke even')),
        t.players.map((_, i) => seat(i))),
      controls()),
    h('aside', {},
      t.over && s.notes.length
        ? [h('h2', {}, 'Your decisions this hand'), s.notes.map(v => note(v, true)),
           h('p', { class: 'muted' }, 'A good choice can still lose. Judge the decision, not the cards that came.')]
        : s.last && [h('h2', {}, 'Coach'), note(s.last)],
      !t.over && t.toAct === 0 && h('p', { class: 'muted' }, `Your seat: ${SEATS[seatName(t, 0)]}.`),
      h('h2', {}, 'Who you’re playing'),
      h('ul', { class: 'plain' }, t.players.slice(1).map(p =>
        h('li', {}, h('strong', {}, `${p.name} · ${STYLES[p.style].label}. `), STYLES[p.style].tip))),
      t.log?.length > 0 && h('details', {}, h('summary', {}, 'What happened this hand'),
        h('ol', { class: 'log' }, t.log.map(l => h('li', {}, l)))))));
}
