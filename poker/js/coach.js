// Advice and computer opponents. Both see only their own cards and what is public.
import { CATEGORIES, categoryOf, evaluate, rankOf } from './cards.js';
import { OPEN, RERAISE, CALL_RAISE, BB_DEFEND, SEATS, handName, inTop, draws, equity } from './odds.js';
import { options, seatName, BIG } from './game.js';

const pct = x => `${Math.round(x * 100)}%`;

// Guess how strong each remaining opponent's cards are from what they have done.
export function readOpponents(t, me) {
  return t.players.map((p, i) => i).filter(i => i !== me && !t.players[i].folded).map(i => {
    let top = 1, mustConnect = false, bluff = 0.25, raises = 0;
    for (const h of t.history) {
      if (h.street === 0) {
        if (h.type === 'raise') { raises++; if (h.seat === i) top = Math.min(top, raises > 1 ? 0.06 : 0.18); }
        else if (h.seat === i && h.type === 'call') top = Math.min(top, raises ? 0.28 : 0.55);
      } else if (h.seat === i) {
        if (h.type === 'raise') { mustConnect = true; bluff = Math.min(bluff, 0.18); }
        if (h.type === 'call') mustConnect = true;
      }
    }
    return { seat: i, top, mustConnect, bluff };
  });
}

function preflopAdvice(t, me) {
  const p = t.players[me], o = options(t), seat = seatName(t, me), name = handName(p.cards);
  const raises = t.history.filter(h => h.type === 'raise').length;
  const limpers = t.history.filter(h => h.type === 'call').length;
  const where = SEATS[seat];
  if (raises === 0) {
    const size = BIG * 3 + limpers * BIG;
    if (seat === 'BB') {
      return OPEN.MP.has(name)
        ? { best: 'raise', ok: ['check'], size, why: `${name} is strong. Raise to build the pot while you're likely ahead.` }
        : { best: 'check', ok: [], why: `You're the big blind and nobody raised, so you can see the next cards for free.` };
    }
    if (OPEN[seat].has(name)) {
      return { best: 'raise', ok: [], size,
        why: `${name} is good enough to raise from this seat (${where}). Raising can win the blinds right away, and takes charge of the hand if someone calls.` };
    }
    return { best: 'fold', ok: [],
      why: `${name} is too weak to play from this seat (${where}). The earlier you speak, the more players can still have something better.` };
  }
  if (raises >= 2) {
    if (['AA', 'KK', 'AKs', 'AKo'].includes(name) || name === 'QQ') {
      return { best: 'raise', ok: ['call'], size: t.currentBet * 2.5,
        why: `There have been two raises, and ${name} is one of the few hands strong enough to keep going hard.` };
    }
    if (['JJ', 'TT', 'AQs'].includes(name)) return { best: 'call', ok: ['fold'], why: `${name} is good, but two raises show real strength. Calling is fine; don't push further.` };
    return { best: 'fold', ok: [], why: `Two raises usually mean very big hands. ${name} is likely behind.` };
  }
  if (RERAISE.has(name)) {
    return { best: 'raise', ok: ['call'], size: t.currentBet * 3,
      why: `${name} is strong enough to raise again over the raise ("3-bet").` };
  }
  const callers = seat === 'BB' ? BB_DEFEND : CALL_RAISE;
  if (callers.has(name) && o.toCall <= 12) {
    return { best: 'call', ok: [], why: seat === 'BB'
      ? `You've already paid part of the price as big blind, so ${name} is worth a call.`
      : `${name} plays well against a raise, but isn't strong enough to raise again. Call and see the next cards.` };
  }
  return { best: 'fold', ok: [], why: `Someone raised, which narrows them to good cards. ${name} isn't strong enough to continue.` };
}

function postflopAdvice(t, me, rng) {
  const p = t.players[me], o = options(t);
  const opps = readOpponents(t, me);
  const eq = equity(p.cards, t.board, opps, 1200, rng);
  const fair = 1 / (opps.length + 1);
  const d = draws(p.cards, t.board);
  const drawing = d.outs.length >= 8;
  const made = categoryOf(evaluate([...p.cards, ...t.board]));
  const have = CATEGORIES[made].toLowerCase();
  const against = opps.length === 1 ? '1 opponent' : `${opps.length} opponents`;
  const drawNote = d.outs.length ? ` You also have ${d.outs.length} cards that would give you a straight or flush.` : '';
  const head = `You have ${have}, and win about ${pct(eq)} of the time against ${against}.${drawNote}`;
  const strong = eq > Math.min(0.75, fair + 0.22);
  if (o.canCheck) {
    const size = Math.round(o.pot * 2 / 3);
    if (strong) return { best: 'raise', ok: [], size, eq,
      why: `${head} That's well ahead, so bet: weaker hands will pay you.` };
    if (eq > fair + 0.08 || drawing) return { best: drawing ? 'raise' : 'check', ok: ['raise', 'check'], size, eq,
      why: `${head} ${drawing ? 'A bet can win right now, and you can still improve if called.' : 'A medium hand: checking keeps the pot small, and a bet is also reasonable.'}` };
    return { best: 'check', ok: [], eq, why: `${head} Not strong enough to bet. Check and see a free card.` };
  }
  const need = o.toCall / (o.pot + o.toCall);
  const price = `It costs ${o.toCall} to win a pot of ${o.pot}, so you need to win at least ${pct(need)} of the time.`;
  const size = t.currentBet * 3;
  if (strong && eq > need + 0.2) return { best: 'raise', ok: ['call'], size, eq, need,
    why: `${head} ${price} You're far ahead, so raise to get more chips in.` };
  // A draw can win extra chips later, so it can be called slightly below the price.
  const bonus = drawing && t.street < 3 ? 0.06 : 0;
  if (eq + bonus >= need) {
    const close = Math.abs(eq - need) < 0.06;
    return { best: 'call', ok: close ? ['fold'] : [], eq, need,
      why: `${head} ${price} ${close ? "It's close, but calling is just about worth it." : 'Calling makes money over time.'}` };
  }
  return { best: 'fold', ok: need - eq < 0.05 ? ['call'] : [], eq, need,
    why: `${head} ${price} You don't win often enough, so let it go.` };
}

export const advise = (t, me, rng = Math.random) =>
  t.street === 0 ? preflopAdvice(t, me) : postflopAdvice(t, me, rng);

const LABEL = { fold: 'fold', check: 'check', call: 'call', raise: 'bet or raise' };

// Compare what you did with the advice.
export function judge(advice, type, t) {
  const grade = type === advice.best ? 'good' : advice.ok.includes(type) ? 'fine' : 'mistake';
  let leak = '';
  if (grade === 'mistake') {
    if (advice.best === 'fold') leak = t.street === 0 ? 'loose' : 'paying';
    else if (type === 'fold') leak = 'folding';
    else if (advice.best === 'raise') leak = 'passive';
    else leak = 'overbet';
  }
  return { grade, leak, why: advice.why, best: LABEL[advice.best], you: LABEL[type] };
}

export const LEAKS = {
  loose: ['Playing too many weak starting hands', 'Practise the "Which cards to play" drill.'],
  paying: ['Calling when the price is too high', 'Practise the "Is the call worth it?" drill.'],
  folding: ['Folding hands that were worth continuing with', 'Compare the price of calling with your chance of winning.'],
  passive: ['Checking or calling when you should bet or raise', 'With a strong hand, make others pay to see more cards.'],
  overbet: ['Betting or raising with hands that are too weak', 'Ask yourself what worse hand would call you.'],
};

export const STYLES = {
  solid: { label: 'Solid', tip: 'Plays sensibly. Respect the raises.', loose: 0.22, raise: 0.15, bluff: 0.1, sticky: 0 },
  tight: { label: 'Cautious', tip: 'Only plays good cards. Fold to big bets; steal small pots.', loose: 0.14, raise: 0.08, bluff: 0.03, sticky: -0.05 },
  caller: { label: 'Calls too much', tip: "Don't bluff. Bet your good hands bigger.", loose: 0.5, raise: 0.05, bluff: 0.04, sticky: 0.14 },
  wild: { label: 'Aggressive', tip: 'Bets with almost anything. Call more with decent hands.', loose: 0.42, raise: 0.25, bluff: 0.3, sticky: 0.05 },
};

export function botMove(t, rng = Math.random) {
  const i = t.toAct, p = t.players[i], o = options(t), s = STYLES[p.style];
  const seat = seatName(t, i);
  const late = seat === 'BTN' || seat === 'CO' ? 1.4 : seat === 'EP' ? 0.7 : 1;
  if (t.street === 0) {
    const raises = t.history.filter(h => h.type === 'raise').length;
    if (inTop(p.cards, raises ? s.raise * 0.25 : s.raise * late))
      return { type: 'raise', to: raises ? t.currentBet * 3 : BIG * 3 };
    const share = raises === 0 ? s.loose * late * (s === STYLES.caller ? 1 : 0.8)
      : raises === 1 ? s.loose * (seat === 'BB' ? 1.2 : 0.7) : s.raise * 0.5;
    const pocket = rankOf(p.cards[0]) === rankOf(p.cards[1]);
    if (inTop(p.cards, share) || (pocket && raises < 2)) return { type: 'call' };
    return { type: 'fold' };
  }
  const opps = readOpponents(t, i);
  const eq = equity(p.cards, t.board, opps, 150, rng);
  const fair = 1 / (opps.length + 1);
  const bet = share => ({ type: 'raise', to: t.currentBet + Math.round(o.pot * share) });
  if (o.canCheck) {
    if (eq > fair + 0.2 || rng() < s.bluff) return bet(0.4 + rng() * 0.4);
    return { type: 'check' };
  }
  const need = o.toCall / (o.pot + o.toCall);
  if (eq > Math.max(0.7, fair + 0.3) || rng() < s.bluff * 0.2) return bet(0.8);
  return { type: eq + s.sticky >= need ? 'call' : 'fold' };
}
