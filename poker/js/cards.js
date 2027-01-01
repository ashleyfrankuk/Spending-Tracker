// Cards are 0..51: rank = c >> 2 (0 is a two, 12 an ace), suit = c & 3.
export const RANKS = '23456789TJQKA';
export const SUITS = ['♠', '♥', '♦', '♣'];
export const rankOf = c => c >> 2;
export const suitOf = c => c & 3;
export const card = s => RANKS.indexOf(s[0]) * 4 + 'shdc'.indexOf(s[1]);

export function shuffle(a, rng = Math.random) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const freshDeck = (without = []) => [...Array(52).keys()].filter(c => !without.includes(c));

export const CATEGORIES = ['High card', 'One pair', 'Two pair', 'Three of a kind', 'Straight',
  'Flush', 'Full house', 'Four of a kind', 'Straight flush'];

function straightHigh(mask) {
  for (let hi = 12; hi >= 4; hi--) if (((mask >> (hi - 4)) & 31) === 31) return hi;
  return (mask & 0b1000000001111) === 0b1000000001111 ? 3 : -1; // ace-to-five
}
const pack = (cat, ks) => {
  let v = cat;
  for (let i = 0; i < 5; i++) v = v * 13 + (ks[i] ?? 0);
  return v;
};
export const categoryOf = score => Math.floor(score / 13 ** 5);

// Best five-card score from up to seven cards. Higher wins, equal ties.
export function evaluate(cards) {
  const count = new Array(13).fill(0), suits = [0, 0, 0, 0], suitMask = [0, 0, 0, 0];
  let mask = 0;
  for (const c of cards) {
    const r = c >> 2, s = c & 3;
    count[r]++; suits[s]++; suitMask[s] |= 1 << r; mask |= 1 << r;
  }
  const flush = suits.findIndex(n => n >= 5);
  if (flush >= 0) {
    const sf = straightHigh(suitMask[flush]);
    if (sf >= 0) return pack(8, [sf]);
  }
  const groups = [[], [], [], [], []];
  for (let r = 12; r >= 0; r--) if (count[r]) groups[count[r]].push(r);
  const [, ones, pairs, trips, quads] = groups;
  const best = (used, n) => {
    const out = [];
    for (let r = 12; r >= 0 && out.length < n; r--) if (count[r] && !used.includes(r)) out.push(r);
    return out;
  };
  if (quads.length) return pack(7, [quads[0], ...best([quads[0]], 1)]);
  if (trips.length && (pairs.length || trips.length > 1))
    return pack(6, [trips[0], Math.max(trips[1] ?? -1, pairs[0] ?? -1)]);
  if (flush >= 0) {
    const ks = [];
    for (let r = 12; r >= 0 && ks.length < 5; r--) if (suitMask[flush] & (1 << r)) ks.push(r);
    return pack(5, ks);
  }
  const st = straightHigh(mask);
  if (st >= 0) return pack(4, [st]);
  if (trips.length) return pack(3, [trips[0], ...best([trips[0]], 2)]);
  if (pairs.length > 1) return pack(2, [pairs[0], pairs[1], ...best([pairs[0], pairs[1]], 1)]);
  if (pairs.length) return pack(1, [pairs[0], ...best([pairs[0]], 3)]);
  return pack(0, ones.slice(0, 5));
}
