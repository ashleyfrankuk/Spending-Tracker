// Starting-hand ranges, winning-chance estimates and draw counting.
import { RANKS, rankOf, suitOf, freshDeck, shuffle, evaluate, categoryOf } from './cards.js';

// "AKs" = same suit, "AKo" = different suits, "77" = pair.
export function handName([a, b]) {
  const [hi, lo] = rankOf(a) >= rankOf(b) ? [a, b] : [b, a];
  const n = RANKS[rankOf(hi)] + RANKS[rankOf(lo)];
  return rankOf(a) === rankOf(b) ? n : n + (suitOf(a) === suitOf(b) ? 's' : 'o');
}

// Expands shorthand such as "77+ A9s+ KQo" into a set of hand names.
export function parseRange(text) {
  const out = new Set();
  for (const part of text.split(/\s+/).filter(Boolean)) {
    const plus = part.endsWith('+');
    const t = plus ? part.slice(0, -1) : part;
    const hi = RANKS.indexOf(t[0]), lo = RANKS.indexOf(t[1]);
    if (hi === lo) {
      for (let r = lo; r <= (plus ? 12 : lo); r++) out.add(RANKS[r] + RANKS[r]);
    } else {
      for (let r = lo; r <= (plus ? hi - 1 : lo); r++) out.add(t[0] + RANKS[r] + t[2]);
    }
  }
  return out;
}

export const SEATS = {
  EP: 'first to speak', MP: 'middle seat', CO: 'seat before the dealer',
  BTN: 'dealer seat', SB: 'small blind', BB: 'big blind',
};
// Hands worth raising with when everyone before you has folded.
export const OPEN = {
  EP: parseRange('55+ ATs+ A5s KTs+ QTs+ JTs T9s AJo+ KQo'),
  MP: parseRange('44+ A8s+ A5s A4s KTs+ QTs+ J9s+ T9s 98s ATo+ KQo'),
  CO: parseRange('22+ A2s+ K8s+ Q9s+ J9s+ T8s+ 97s+ 87s 76s 65s ATo+ KJo+ QJo'),
  BTN: parseRange('22+ A2s+ K2s+ Q6s+ J7s+ T7s+ 96s+ 85s+ 75s+ 64s+ 54s A2o+ K9o+ Q9o+ J9o+ T9o 98o'),
  SB: parseRange('22+ A2s+ K5s+ Q8s+ J8s+ T8s+ 97s+ 86s+ 76s 65s 54s A7o+ KTo+ QTo+ JTo'),
};
// Facing one raise.
export const RERAISE = parseRange('QQ+ AKs AKo A5s');
export const CALL_RAISE = parseRange('22+ ATs+ KTs+ QTs+ JTs T9s 98s AQo');
export const BB_DEFEND = parseRange('22+ A2s+ K7s+ Q8s+ J8s+ T8s+ 97s+ 86s+ 75s+ 65s 54s A9o+ KTo+ QTo+ JTo');

// A quick strength score for two cards, used to rank all 1,326 possible hands.
function strength([a, b]) {
  const hi = Math.max(rankOf(a), rankOf(b)), lo = Math.min(rankOf(a), rankOf(b));
  const base = hi === 12 ? 10 : hi === 11 ? 8 : hi === 10 ? 7 : hi === 9 ? 6 : (hi + 2) / 2;
  if (hi === lo) return Math.max(base * 2, 5) + hi / 100;
  const gap = hi - lo - 1;
  let s = base + (suitOf(a) === suitOf(b) ? 2 : 0) - [0, 1, 2, 4, 5][Math.min(gap, 4)];
  if (gap <= 1 && hi < 10) s += 1;
  return s + hi / 100 + lo / 1000;
}
const ALL_SCORES = [];
for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) ALL_SCORES.push(strength([a, b]));
ALL_SCORES.sort((x, y) => y - x);
const cutoff = share => ALL_SCORES[Math.min(ALL_SCORES.length - 1, Math.floor(share * ALL_SCORES.length))];
export const inTop = (hole, share) => strength(hole) >= cutoff(share);

export function draws(hole, board) {
  const all = [...hole, ...board];
  if (board.length < 3 || board.length > 4) return { outs: [], flush: false, straight: false };
  const now = categoryOf(evaluate(all));
  const outs = [];
  let flush = false, straight = false;
  for (const c of freshDeck(all)) {
    const cat = categoryOf(evaluate([...all, c]));
    // Only count straights, flushes and better that your own cards help to make.
    if (cat < 4 || cat <= now || (now >= 3)) continue;
    const boardOnly = categoryOf(evaluate([...board, c]));
    if (boardOnly >= cat) continue;
    outs.push(c);
    if (cat === 5 || cat === 8) flush = true;
    if (cat === 4) straight = true;
  }
  return { outs, flush, straight };
}

// Does this hand "connect" with the board: a pair it helped make, better, or a draw?
function connects(hole, board) {
  if (categoryOf(evaluate([...hole, ...board])) > categoryOf(evaluate(board))) return true;
  return board.length < 5 && draws(hole, board).outs.length >= 8;
}

// Share of the pot you win on average. Each opponent is { top, mustConnect, bluff }.
export function equity(hole, board, opponents, iterations = 1500, rng = Math.random) {
  const deck = freshDeck([...hole, ...board]);
  let won = 0;
  for (let i = 0; i < iterations; i++) {
    shuffle(deck, rng);
    let next = 0;
    const hands = [];
    for (const o of opponents) {
      let h;
      for (let tries = 0; tries < 30; tries++) {
        // Swap a random unused pair into the next two places.
        for (let k = next; k < next + 2; k++) {
          const j = k + Math.floor(rng() * (deck.length - k));
          [deck[k], deck[j]] = [deck[j], deck[k]];
        }
        h = [deck[next], deck[next + 1]];
        if (o.top < 1 && !inTop(h, o.top)) continue;
        if (o.mustConnect && board.length >= 3 && !connects(h, board) && rng() >= o.bluff) continue;
        break;
      }
      next += 2;
      hands.push(h);
    }
    const full = board.concat(deck.slice(next, next + 5 - board.length));
    const mine = evaluate(hole.concat(full));
    let ties = 1, lost = false;
    for (const h of hands) {
      const theirs = evaluate(h.concat(full));
      if (theirs > mine) { lost = true; break; }
      if (theirs === mine) ties++;
    }
    if (!lost) won += 1 / ties;
  }
  return won / iterations;
}
