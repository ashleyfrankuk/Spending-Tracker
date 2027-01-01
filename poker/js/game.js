// Six-player no-limit Texas Hold'em. State is plain JSON so it can be saved.
import { freshDeck, shuffle, evaluate, CATEGORIES, categoryOf } from './cards.js';

export const SMALL = 1, BIG = 2, STACK = 200;

export function newTable(names) {
  return {
    players: names.map(([name, style]) => ({ name, style, stack: STACK })),
    dealer: Math.floor(Math.random() * names.length),
    handNo: 0, over: true,
  };
}
const nextSeat = (t, i) => (i + 1) % t.players.length;

export function seatName(t, i) {
  const n = t.players.length;
  return ['BTN', 'SB', 'BB', 'EP', 'MP', 'CO'][(i - t.dealer + n) % n];
}

function put(p, amount) {
  const a = Math.min(amount, p.stack);
  p.stack -= a; p.bet += a; p.total += a;
  if (p.stack === 0) p.allIn = true;
  return a;
}

export function newHand(t, rng = Math.random) {
  t.handNo++;
  t.dealer = nextSeat(t, t.dealer);
  t.deck = shuffle(freshDeck(), rng);
  Object.assign(t, { board: [], street: 0, over: false, log: [], history: [], results: null });
  for (const p of t.players) {
    if (p.stack < STACK / 2) { p.stack = STACK; t.log.push(`${p.name} tops up to ${STACK} chips.`); }
    Object.assign(p, { bet: 0, total: 0, folded: false, allIn: false, acted: false,
      cards: [t.deck.pop(), t.deck.pop()], last: '' });
  }
  const sb = nextSeat(t, t.dealer), bb = nextSeat(t, sb);
  put(t.players[sb], SMALL); put(t.players[bb], BIG);
  t.players[sb].last = 'small blind'; t.players[bb].last = 'big blind';
  t.currentBet = BIG; t.minRaise = BIG;
  t.toAct = nextSeat(t, bb);
  return t;
}

export function options(t) {
  const p = t.players[t.toAct];
  const owed = t.currentBet - p.bet;
  const toCall = Math.min(owed, p.stack);
  const max = p.bet + p.stack;
  const othersCanAct = t.players.some((o, i) => i !== t.toAct && !o.folded && !o.allIn);
  const canRaise = !p.acted && p.stack > owed && othersCanAct;
  return {
    toCall, pot: t.players.reduce((s, x) => s + x.total, 0),
    canCheck: toCall === 0, canRaise,
    minTo: Math.min(t.currentBet + t.minRaise, max), maxTo: max,
  };
}

const needsAction = (t, p) => !p.folded && !p.allIn && (!p.acted || p.bet < t.currentBet);

export function act(t, type, to) {
  const i = t.toAct, p = t.players[i], o = options(t);
  if (type === 'fold' && o.canCheck) type = 'check';
  if (type === 'raise' && !o.canRaise) type = 'call';
  if (type === 'check' && !o.canCheck) throw new Error('cannot check');
  if (type === 'call' && o.canCheck) type = 'check';
  const opening = t.currentBet === 0;
  let text;
  if (type === 'fold') { p.folded = true; text = 'folds'; }
  else if (type === 'check') text = 'checks';
  else if (type === 'call') { put(p, o.toCall); text = `calls ${o.toCall}`; }
  else {
    to = Math.round(Math.max(o.minTo, Math.min(o.maxTo, to)));
    const size = to - t.currentBet;
    put(p, to - p.bet);
    if (size >= t.minRaise) { // a full raise reopens the betting
      t.minRaise = size;
      for (const x of t.players) x.acted = false;
    }
    t.currentBet = Math.max(t.currentBet, to);
    text = opening ? `bets ${to}` : `raises to ${to}`;
  }
  if (p.allIn) text += ' (all in)';
  p.acted = true; p.last = text;
  t.log.push(`${p.name} ${text}.`);
  t.history.push({ seat: i, type, street: t.street });
  advance(t, i);
  return t;
}

function advance(t, from) {
  const live = t.players.filter(p => !p.folded);
  if (live.length === 1) return finish(t);
  const able = live.filter(p => !p.allIn);
  const settled = able.length <= 1 && able.every(p => p.bet >= t.currentBet);
  if (!settled) {
    for (let k = 1; k <= t.players.length; k++) {
      const i = (from + k) % t.players.length;
      if (needsAction(t, t.players[i])) { t.toAct = i; return; }
    }
  }
  if (t.street === 3) return finish(t);
  t.street++;
  const n = t.street === 1 ? 3 : 1;
  for (let k = 0; k < n; k++) t.board.push(t.deck.pop());
  t.log.push(['', 'The first three shared cards are dealt.', 'The fourth shared card is dealt.',
    'The last shared card is dealt.'][t.street]);
  for (const p of t.players) { p.bet = 0; p.acted = false; if (!p.folded && !p.allIn) p.last = ''; }
  t.currentBet = 0; t.minRaise = BIG;
  if (t.players.filter(p => !p.folded && !p.allIn).length <= 1) return advance(t, from);
  advance(t, t.dealer);
}

function finish(t) {
  t.over = true;
  const live = t.players.map((p, i) => i).filter(i => !t.players[i].folded);
  const shown = live.length > 1;
  const score = shown ? t.players.map(p => evaluate([...p.cards, ...t.board])) : [];
  const won = t.players.map(() => 0);
  // Pay each layer of the pot to the best hand that paid into it.
  let paid = 0;
  for (const level of [...new Set(t.players.map(p => p.total))].sort((a, b) => a - b)) {
    if (level === 0) continue;
    const amount = t.players.reduce((s, p) => s + Math.max(0, Math.min(p.total, level) - paid), 0);
    let eligible = live.filter(i => t.players[i].total >= level);
    if (!eligible.length) eligible = live;
    const best = shown ? Math.max(...eligible.map(i => score[i])) : 0;
    const winners = eligible.filter(i => !shown || score[i] === best);
    winners.forEach((i, k) => {
      won[i] += Math.floor(amount / winners.length) + (k < amount % winners.length ? 1 : 0);
    });
    paid = level;
  }
  won.forEach((w, i) => { t.players[i].stack += w; });
  t.results = { shown, won, net: won.map((w, i) => w - t.players[i].total),
    names: shown ? score.map(s => CATEGORIES[categoryOf(s)]) : [] };
  t.players.forEach((p, i) => {
    if (t.results.net[i] > 0) t.log.push(`${p.name} wins ${won[i]}${shown ? ` with ${t.results.names[i].toLowerCase()}` : ''}.`);
  });
}
