// Exact solutions for King + Queen/Rook/Pawn against a lone King, by retrograde analysis.
// The stronger side is always White here; callers mirror the board when it is Black.
// Squares are 0..63 with a1 = 0.
const W = 0, B = 1;
const idx = (wk, p, bk, stm) => ((wk * 64 + p) * 64 + bk) * 2 + stm;
const SIZE = 64 * 64 * 64 * 2;
const ILLEGAL = 255, DRAW = 0; // otherwise value = plies to mate + 1

const file = (s) => s & 7, rank = (s) => s >> 3;
const adjacent = (a, b) => Math.abs(file(a) - file(b)) <= 1 && Math.abs(rank(a) - rank(b)) <= 1;
const KING = Array.from({ length: 64 }, (_, s) => [...Array(64).keys()].filter((t) => t !== s && adjacent(s, t)));
const rays = (dirs) => Array.from({ length: 64 }, (_, s) => dirs.map(([df, dr]) => {
  const ray = [];
  for (let f = file(s) + df, r = rank(s) + dr; f >= 0 && f < 8 && r >= 0 && r < 8; f += df, r += dr) ray.push(r * 8 + f);
  return ray;
}));
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const RAYS = { r: rays(ORTHO), q: rays([...ORTHO, [1, 1], [1, -1], [-1, 1], [-1, -1]]) };

// Does the white piece on p attack square t, with the white king possibly blocking?
function attacks(type, p, wk, t) {
  if (type === 'p') return rank(t) === rank(p) + 1 && Math.abs(file(t) - file(p)) === 1;
  for (const ray of RAYS[type][p]) {
    for (const s of ray) {
      if (s === t) return true;
      if (s === wk) break;
    }
  }
  return false;
}

function legal(type, wk, p, bk, stm) {
  if (wk === p || wk === bk || p === bk || adjacent(wk, bk)) return false;
  if (type === 'p' && (rank(p) === 0 || rank(p) === 7)) return false;
  return !(stm === W && attacks(type, p, wk, bk));
}

function blackMoves(type, wk, p, bk) {
  const moves = [];
  for (const t of KING[bk]) {
    if (adjacent(t, wk)) continue;
    if (t !== p && attacks(type, p, wk, t)) continue;
    moves.push(t);
  }
  return moves;
}

function whiteMoves(type, wk, p, bk) {
  const moves = [];
  for (const t of KING[wk]) if (t !== p && !adjacent(t, bk)) moves.push({ piece: 'k', from: wk, to: t });
  if (type === 'p') {
    const one = p + 8;
    if (one !== wk && one !== bk) {
      if (rank(one) === 7) for (const promo of ['q', 'r']) moves.push({ piece: 'p', from: p, to: one, promo });
      else {
        moves.push({ piece: 'p', from: p, to: one });
        if (rank(p) === 1 && one + 8 !== wk && one + 8 !== bk) moves.push({ piece: 'p', from: p, to: one + 8 });
      }
    }
  } else {
    for (const ray of RAYS[type][p]) {
      for (const t of ray) {
        if (t === wk || t === bk) break;
        moves.push({ piece: type, from: p, to: t });
      }
    }
  }
  return moves;
}

function solve(type, promoted) {
  const table = new Uint8Array(SIZE);
  const left = new Uint8Array(SIZE / 2); // black moves not yet known to lose
  let frontier = [];
  const queued = []; // white wins found through promotion, by ply
  for (let wk = 0; wk < 64; wk++) for (let p = 0; p < 64; p++) for (let bk = 0; bk < 64; bk++) {
    for (const stm of [W, B]) if (!legal(type, wk, p, bk, stm)) table[idx(wk, p, bk, stm)] = ILLEGAL;
    if (table[idx(wk, p, bk, B)] !== ILLEGAL) {
      const moves = blackMoves(type, wk, p, bk);
      left[idx(wk, p, bk, B) >> 1] = moves.length;
      if (!moves.length && attacks(type, p, wk, bk)) {
        table[idx(wk, p, bk, B)] = 1;
        frontier.push(idx(wk, p, bk, B));
      }
    }
    if (type === 'p' && rank(p) === 6 && table[idx(wk, p, bk, W)] !== ILLEGAL) {
      const to = p + 8;
      if (to !== wk && to !== bk) {
        for (const promo of ['q', 'r']) {
          const v = promoted[promo][idx(wk, to, bk, B)];
          if (v !== DRAW && v !== ILLEGAL) (queued[v] ||= []).push(idx(wk, p, bk, W));
        }
      }
    }
  }
  // Ply n: positions mated in n. Even n are black-to-move losses, odd n white-to-move wins.
  for (let n = 1; n < 120; n++) {
    const next = [];
    for (const i of queued[n] || []) if (table[i] === DRAW) { table[i] = n + 1; next.push(i); }
    for (const i of frontier) {
      const stm = i & 1, bk = (i >> 1) & 63, p = (i >> 7) & 63, wk = i >> 13;
      if (stm === B) {
        // Every white position that can move here is a win for White.
        const mark = (j) => { if (table[j] === DRAW) { table[j] = n + 1; next.push(j); } };
        for (const s of KING[wk]) if (s !== p && s !== bk) mark(idx(s, p, bk, W));
        if (type === 'p') {
          const s = p - 8;
          if (rank(p) > 1 && s !== wk && s !== bk) mark(idx(wk, s, bk, W));
          if (rank(p) === 3 && s !== wk && s !== bk && p - 16 !== wk && p - 16 !== bk) mark(idx(wk, p - 16, bk, W));
        } else {
          for (const ray of RAYS[type][p]) for (const s of ray) {
            if (s === wk || s === bk) break;
            mark(idx(wk, s, bk, W));
          }
        }
      } else {
        // A black position is lost once all of its moves lead to white wins.
        for (const s of KING[bk]) {
          const j = idx(wk, p, s, B);
          if (table[j] !== DRAW || s === p) continue;
          if (--left[j >> 1] === 0) { table[j] = n + 1; next.push(j); }
        }
      }
    }
    frontier = next;
    if (!frontier.length && !queued.slice(n + 1).some(Boolean)) break;
  }
  return table;
}

const cache = {};
function tableFor(type) {
  if (!cache[type]) {
    cache[type] = type === 'p' ? solve('p', { q: tableFor('q'), r: tableFor('r') }) : solve(type);
  }
  return cache[type];
}

const to64 = (name) => name.charCodeAt(0) - 97 + 8 * (Number(name[1]) - 1);
const name64 = (s) => 'abcdefgh'[file(s)] + (rank(s) + 1);

function parse(fen) {
  const [placement, turn] = fen.split(' ');
  const pieces = [];
  placement.split('/').forEach((row, i) => {
    let f = 0;
    for (const c of row) {
      if (c >= '1' && c <= '8') f += Number(c);
      else pieces.push({ c, s: (7 - i) * 8 + f++ });
    }
  });
  if (pieces.length !== 3) return null;
  const extra = pieces.find((x) => !'kK'.includes(x.c));
  if (!extra || !'qrp'.includes(extra.c.toLowerCase())) return null;
  const white = extra.c === extra.c.toUpperCase();
  const flip = (s) => (white ? s : s ^ 56);
  return {
    type: extra.c.toLowerCase(),
    flip,
    wk: flip(pieces.find((x) => x.c === (white ? 'K' : 'k')).s),
    bk: flip(pieces.find((x) => x.c === (white ? 'k' : 'K')).s),
    p: flip(extra.s),
    stm: (turn === 'w') === white ? W : B,
  };
}

const outcome = (value) => (value === DRAW ? { win: false, plies: 0 } : { win: true, plies: value - 1 });

/**
 * Exact verdict for a position, or null if it is not one of these endgames.
 * { strongToMove, win, plies, moves: [{ uci, win, plies }] } with the best move first.
 */
export function probe(fen) {
  const q = parse(fen);
  if (!q) return null;
  const { type, wk, p, bk, stm, flip } = q;
  const table = tableFor(type);
  const uci = (from, to, promo = '') => name64(flip(from)) + name64(flip(to)) + promo;
  let moves;
  if (stm === W) {
    moves = whiteMoves(type, wk, p, bk).map((m) => {
      const wk2 = m.piece === 'k' ? m.to : wk, p2 = m.piece === 'k' ? p : m.to;
      const v = m.promo ? tableFor(m.promo)[idx(wk2, p2, bk, B)] : table[idx(wk2, p2, bk, B)];
      const result = { uci: uci(m.from, m.to, m.promo), ...outcome(v === ILLEGAL ? DRAW : v), traps: 0 };
      // For drawn positions: how often would a careless reply lose?
      if (!result.win && !m.promo) {
        const replies = blackMoves(type, wk2, p2, bk);
        const losing = replies.filter((t) => t !== p2 && table[idx(wk2, p2, t, W)] !== DRAW).length;
        result.traps = replies.length ? losing / replies.length : 0;
      }
      return result;
    });
    // Promoting to a piece that only stalemates is a draw; quickest mate first.
    moves.sort((a, b) => (b.win - a.win) || (a.plies - b.plies) || (b.traps - a.traps));
  } else {
    moves = blackMoves(type, wk, p, bk).map((t) => {
      const v = t === p ? DRAW : table[idx(wk, p, t, W)];
      return { uci: uci(bk, t), ...outcome(v), takes: t === p };
    });
    // The defender wants a draw, otherwise the longest resistance.
    moves.sort((a, b) => (a.win - b.win) || (b.takes - a.takes) || (b.plies - a.plies));
  }
  const here = outcome(table[idx(wk, p, bk, stm)]);
  return { strongToMove: stm === W, ...here, moves };
}
