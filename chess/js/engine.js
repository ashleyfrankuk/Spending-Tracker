// A small chess engine: 0x88 move generation, tapered evaluation, alpha-beta search.
export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
export const MATE = 100000;
const WHITE = 0, BLACK = 1;
const LETTERS = ' pnbrqk';
const STEPS = {
  [KNIGHT]: [-33, -31, -18, -14, 14, 18, 31, 33],
  [BISHOP]: [-17, -15, 15, 17],
  [ROOK]: [-16, -1, 1, 16],
  [QUEEN]: [-17, -16, -15, -1, 1, 15, 16, 17],
  [KING]: [-17, -16, -15, -1, 1, 15, 16, 17],
};
// castling rights bits: 1 = K, 2 = Q, 4 = k, 8 = q
const CASTLE_MASK = new Array(128).fill(15);
CASTLE_MASK[0] = 13; CASTLE_MASK[7] = 14; CASTLE_MASK[4] = 12;
CASTLE_MASK[112] = 7; CASTLE_MASK[119] = 11; CASTLE_MASK[116] = 3;

// Squares are 0x88 with a1 = 0. Pieces are type | (color << 3).
export const sqName = (s) => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
export const sqIndex = (n) => (n.charCodeAt(0) - 97) + 16 * (Number(n[1]) - 1);

let seed = 2463534242;
const rand32 = () => {
  seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0;
  return seed | 0;
};
const Z = Array.from({ length: 16 * 128 }, () => [rand32(), rand32()]);
const ZSIDE = [rand32(), rand32()];
const ZCASTLE = Array.from({ length: 16 }, () => [rand32(), rand32()]);
const ZEP = Array.from({ length: 128 }, () => [rand32(), rand32()]);

export class Position {
  constructor(fen) {
    const [placement, turn, castling, ep, half] = fen.split(/\s+/);
    this.board = new Int8Array(128);
    this.kings = [0, 0];
    this.h1 = 0; this.h2 = 0;
    this.history = [];
    let rank = 7, file = 0;
    for (const c of placement) {
      if (c === '/') { rank--; file = 0; }
      else if (c >= '1' && c <= '8') file += Number(c);
      else {
        const type = LETTERS.indexOf(c.toLowerCase());
        const color = c === c.toLowerCase() ? BLACK : WHITE;
        const s = rank * 16 + file++;
        this.put(s, type | (color << 3));
        if (type === KING) this.kings[color] = s;
      }
    }
    this.turn = turn === 'b' ? BLACK : WHITE;
    this.castling = 0;
    for (const [i, c] of [...'KQkq'].entries()) if ((castling || '').includes(c)) this.castling |= 1 << i;
    this.ep = ep && ep !== '-' ? sqIndex(ep) : -1;
    this.half = Number(half) || 0;
    if (this.turn === BLACK) this.xor(ZSIDE);
    this.xor(ZCASTLE[this.castling]);
    if (this.ep >= 0) this.xor(ZEP[this.ep]);
  }

  xor(z) { this.h1 ^= z[0]; this.h2 ^= z[1]; }
  put(s, p) { this.board[s] = p; this.xor(Z[p * 128 + s]); }
  take(s) { const p = this.board[s]; this.board[s] = 0; this.xor(Z[p * 128 + s]); return p; }

  attacked(s, by) {
    const b = this.board;
    const pawn = PAWN | (by << 3);
    const back = by === WHITE ? -16 : 16;
    if (!((s + back - 1) & 0x88) && b[s + back - 1] === pawn) return true;
    if (!((s + back + 1) & 0x88) && b[s + back + 1] === pawn) return true;
    for (const d of STEPS[KNIGHT]) if (!((s + d) & 0x88) && b[s + d] === (KNIGHT | (by << 3))) return true;
    for (const d of STEPS[KING]) {
      let t = s + d;
      if (t & 0x88) continue;
      if (b[t] === (KING | (by << 3))) return true;
      while (!(t & 0x88) && !b[t]) t += d;
      if (t & 0x88 || (b[t] >> 3) !== by) continue;
      const type = b[t] & 7;
      const diagonal = Math.abs(d) === 15 || Math.abs(d) === 17;
      if (type === QUEEN || type === (diagonal ? BISHOP : ROOK)) return true;
    }
    return false;
  }

  inCheck() { return this.attacked(this.kings[this.turn], this.turn ^ 1); }

  // Pseudo-legal moves. A move is {from, to, piece, captured, promo, flag}.
  moves(capturesOnly = false) {
    const out = [];
    const b = this.board, us = this.turn;
    const add = (from, to, piece, captured, flag = 0) => {
      if ((piece & 7) === PAWN && (to >> 4 === 7 || to >> 4 === 0)) {
        for (const promo of [QUEEN, KNIGHT, ROOK, BISHOP]) out.push({ from, to, piece, captured, promo, flag });
      } else out.push({ from, to, piece, captured, promo: 0, flag });
    };
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = b[s];
      if (!p || (p >> 3) !== us) continue;
      const type = p & 7;
      if (type === PAWN) {
        const fwd = us === WHITE ? 16 : -16;
        const one = s + fwd;
        const promoting = (one >> 4) === 0 || (one >> 4) === 7;
        if (!b[one] && (!capturesOnly || promoting)) {
          add(s, one, p, 0);
          if ((s >> 4) === (us === WHITE ? 1 : 6) && !b[one + fwd]) add(s, one + fwd, p, 0, 1);
        }
        for (const t of [one - 1, one + 1]) {
          if (t & 0x88) continue;
          if (b[t] && (b[t] >> 3) !== us) add(s, t, p, b[t]);
          else if (t === this.ep) add(s, t, p, PAWN | ((us ^ 1) << 3), 2);
        }
        continue;
      }
      const slide = type === BISHOP || type === ROOK || type === QUEEN;
      for (const d of STEPS[type]) {
        for (let t = s + d; !(t & 0x88); t += d) {
          if (b[t]) { if ((b[t] >> 3) !== us) add(s, t, p, b[t]); break; }
          if (!capturesOnly) add(s, t, p, 0);
          if (!slide) break;
        }
      }
      if (type === KING && !capturesOnly) {
        const home = us === WHITE ? 4 : 116;
        const rights = us === WHITE ? this.castling : this.castling >> 2;
        if (s === home && rights & 3 && !this.attacked(home, us ^ 1)) {
          if (rights & 1 && !b[home + 1] && !b[home + 2] && b[home + 3] === (ROOK | (us << 3))
              && !this.attacked(home + 1, us ^ 1)) add(s, home + 2, p, 0, 3);
          if (rights & 2 && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === (ROOK | (us << 3))
              && !this.attacked(home - 1, us ^ 1)) add(s, home - 2, p, 0, 4);
        }
      }
    }
    return out;
  }

  // Plays a pseudo-legal move; returns false (and undoes it) if it leaves the king in check.
  make(m) {
    const us = this.turn;
    this.history.push({ castling: this.castling, ep: this.ep, half: this.half, h1: this.h1, h2: this.h2 });
    if (this.ep >= 0) this.xor(ZEP[this.ep]);
    this.ep = -1;
    this.half = (m.piece & 7) === PAWN || m.captured ? 0 : this.half + 1;
    if (m.flag === 2) this.take(m.to + (us === WHITE ? -16 : 16));
    else if (m.captured) this.take(m.to);
    this.take(m.from);
    this.put(m.to, m.promo ? m.promo | (us << 3) : m.piece);
    if (m.flag === 1) { this.ep = (m.from + m.to) >> 1; this.xor(ZEP[this.ep]); }
    if (m.flag === 3) this.put(m.to - 1, this.take(m.to + 1));
    if (m.flag === 4) this.put(m.to + 1, this.take(m.to - 2));
    if ((m.piece & 7) === KING) this.kings[us] = m.to;
    this.xor(ZCASTLE[this.castling]);
    this.castling &= CASTLE_MASK[m.from] & CASTLE_MASK[m.to];
    this.xor(ZCASTLE[this.castling]);
    this.turn ^= 1;
    this.xor(ZSIDE);
    if (this.attacked(this.kings[us], us ^ 1)) { this.unmake(m); return false; }
    return true;
  }

  unmake(m) {
    const h = this.history.pop();
    this.turn ^= 1;
    const us = this.turn;
    this.board[m.to] = 0;
    this.board[m.from] = m.piece;
    if (m.flag === 2) this.board[m.to + (us === WHITE ? -16 : 16)] = m.captured;
    else if (m.captured) this.board[m.to] = m.captured;
    if (m.flag === 3) { this.board[m.to + 1] = this.board[m.to - 1]; this.board[m.to - 1] = 0; }
    if (m.flag === 4) { this.board[m.to - 2] = this.board[m.to + 1]; this.board[m.to + 1] = 0; }
    if ((m.piece & 7) === KING) this.kings[us] = m.from;
    Object.assign(this, h);
  }

  legalMoves() {
    return this.moves().filter((m) => {
      if (!this.make(m)) return false;
      this.unmake(m);
      return true;
    });
  }
}

export const uci = (m) => sqName(m.from) + sqName(m.to) + (m.promo ? LETTERS[m.promo] : '');

// ---- Evaluation -----------------------------------------------------------
const VALUE_MG = [0, 90, 320, 330, 500, 900, 0];
const VALUE_EG = [0, 120, 300, 320, 520, 920, 0];
const PHASE = [0, 0, 1, 1, 2, 4, 0];
// Tables are written from White's side, rank 8 first.
const table = (rows) => rows.trim().split(/\s+/).map(Number);
const PST_MG = [null,
  table(`0 0 0 0 0 0 0 0  50 50 50 50 50 50 50 50  10 10 20 30 30 20 10 10  5 5 10 27 27 10 5 5
         0 0 0 25 25 0 0 0  5 -5 -8 2 2 -8 -5 5  5 10 10 -22 -22 10 10 5  0 0 0 0 0 0 0 0`),
  table(`-50 -40 -30 -30 -30 -30 -40 -50  -40 -20 0 0 0 0 -20 -40  -30 0 10 15 15 10 0 -30  -30 5 15 20 20 15 5 -30
         -30 0 15 20 20 15 0 -30  -30 5 12 15 15 12 5 -30  -40 -20 0 5 5 0 -20 -40  -50 -35 -30 -30 -30 -30 -35 -50`),
  table(`-20 -10 -10 -10 -10 -10 -10 -20  -10 0 0 0 0 0 0 -10  -10 0 5 10 10 5 0 -10  -10 5 5 10 10 5 5 -10
         -10 0 10 10 10 10 0 -10  -10 10 10 10 10 10 10 -10  -10 5 0 0 0 0 5 -10  -20 -10 -14 -10 -10 -14 -10 -20`),
  table(`0 0 0 0 0 0 0 0  5 10 10 10 10 10 10 5  -5 0 0 0 0 0 0 -5  -5 0 0 0 0 0 0 -5
         -5 0 0 0 0 0 0 -5  -5 0 0 0 0 0 0 -5  -5 0 0 0 0 0 0 -5  0 0 0 5 5 0 0 0`),
  table(`-20 -10 -10 -5 -5 -10 -10 -20  -10 0 0 0 0 0 0 -10  -10 0 5 5 5 5 0 -10  -5 0 5 5 5 5 0 -5
         0 0 5 5 5 5 0 -5  -10 5 5 5 5 5 0 -10  -10 0 5 0 0 0 0 -10  -20 -10 -10 -5 -5 -10 -10 -20`),
  table(`-30 -40 -40 -50 -50 -40 -40 -30  -30 -40 -40 -50 -50 -40 -40 -30  -30 -40 -40 -50 -50 -40 -40 -30
         -30 -40 -40 -50 -50 -40 -40 -30  -20 -30 -30 -40 -40 -30 -30 -20  -10 -20 -20 -20 -20 -20 -20 -10
         20 20 -5 -10 -10 -5 20 20  20 35 10 0 0 10 35 20`),
];
const PAWN_EG = table(`0 0 0 0 0 0 0 0  80 80 80 80 80 80 80 80  50 50 50 50 50 50 50 50  30 30 30 30 30 30 30 30
  15 15 15 15 15 15 15 15  5 5 5 5 5 5 5 5  0 0 0 0 0 0 0 0  0 0 0 0 0 0 0 0`);
const KING_EG = table(`-50 -40 -30 -20 -20 -30 -40 -50  -30 -20 -10 0 0 -10 -20 -30  -30 -10 20 30 30 20 -10 -30
  -30 -10 30 40 40 30 -10 -30  -30 -10 30 40 40 30 -10 -30  -30 -10 20 30 30 20 -10 -30
  -30 -30 0 0 0 0 -30 -30  -50 -30 -30 -30 -30 -30 -30 -50`);

const centreDistance = (s) => Math.max(3 - (s & 7), (s & 7) - 4) + Math.max(3 - (s >> 4), (s >> 4) - 4);
const distance = (a, b) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 4) - (b >> 4)));

export function evaluate(pos) {
  const b = pos.board;
  let mg = 0, eg = 0, phase = 0;
  const bishops = [0, 0], material = [0, 0], pawns = [[], []], rooks = [[], []];
  for (let s = 0; s < 120; s++) {
    if (s & 0x88) { s += 7; continue; }
    const p = b[s];
    if (!p) continue;
    const type = p & 7, color = p >> 3, sign = color ? -1 : 1;
    const i = color ? (s >> 4) * 8 + (s & 7) : (7 - (s >> 4)) * 8 + (s & 7);
    mg += sign * (VALUE_MG[type] + PST_MG[type][i]);
    eg += sign * (VALUE_EG[type] + (type === PAWN ? PAWN_EG[i] : type === KING ? KING_EG[i] : PST_MG[type][i] >> 1));
    phase += PHASE[type];
    if (type !== KING) material[color] += VALUE_EG[type];
    if (type === BISHOP) bishops[color]++;
    if (type === PAWN) pawns[color].push(s);
    if (type === ROOK) rooks[color].push(s);
  }
  for (const color of [WHITE, BLACK]) {
    const sign = color ? -1 : 1, them = color ^ 1;
    if (bishops[color] >= 2) { mg += sign * 30; eg += sign * 45; }
    const files = new Array(8).fill(0);
    for (const s of pawns[color]) files[s & 7]++;
    for (const s of pawns[color]) {
      const f = s & 7, r = s >> 4;
      if (files[f] > 1) { mg -= sign * 8; eg -= sign * 12; }
      if (!files[f - 1] && !files[f + 1]) { mg -= sign * 10; eg -= sign * 12; }
      const passed = !pawns[them].some((t) => Math.abs((t & 7) - f) <= 1 && (color ? (t >> 4) < r : (t >> 4) > r));
      if (passed) {
        const advance = color ? 7 - r : r;
        const ahead = s + (color ? -16 : 16);
        mg += sign * advance * advance;
        eg += sign * (advance * advance * 2 + (distance(pos.kings[them], ahead) - distance(pos.kings[color], ahead)) * advance);
      }
    }
    for (const s of rooks[color]) {
      if (!files[s & 7]) mg += sign * (pawns[them].some((t) => (t & 7) === (s & 7)) ? 10 : 22);
    }
    // Keep the king behind its pawns while there are pieces to attack it.
    const k = pos.kings[color], up = color ? -16 : 16;
    for (const d of [up - 1, up, up + 1]) {
      if (!((k + d) & 0x88) && b[k + d] === (PAWN | (color << 3))) mg += sign * 10;
    }
    // Drive a lone king to the edge when winning.
    if (!pawns[them].length && material[them] <= 330 && material[color] - material[them] >= 400) {
      eg += sign * (centreDistance(pos.kings[them]) * 20 + (14 - 2 * distance(pos.kings[0], pos.kings[1])) * 8);
    }
  }
  if (!pawns[0].length && !pawns[1].length && material[0] < 400 && material[1] < 400) return 0;
  phase = Math.min(phase, 24);
  const score = Math.round((mg * phase + eg * (24 - phase)) / 24);
  return (pos.turn ? -score : score) + 10;
}

// ---- Search ---------------------------------------------------------------
const STOP = Symbol('stop');

export class Searcher {
  constructor() { this.tt = new Map(); }

  order(pos, moves, ttMove, ply) {
    for (const m of moves) {
      const key = m.from * 128 + m.to;
      m.order = ttMove === key + m.promo * 16384 ? 1e7
        : m.captured ? 1e6 + VALUE_MG[m.captured & 7] * 10 - VALUE_MG[m.piece & 7] / 10
        : m.promo ? 9e5 + m.promo
        : this.killers[ply] === key ? 8e5
        : this.quiet[key] || 0;
    }
    return moves.sort((a, b) => b.order - a.order);
  }

  tick() {
    if ((++this.nodes & 2047) === 0 && Date.now() > this.deadline) throw STOP;
  }

  quiesce(pos, alpha, beta, ply) {
    this.tick();
    const stand = evaluate(pos);
    if (stand >= beta || ply > 40) return stand;
    if (stand > alpha) alpha = stand;
    let best = stand;
    for (const m of this.order(pos, pos.moves(true), 0, ply)) {
      if (!m.promo && stand + VALUE_EG[m.captured & 7] + 200 < alpha) continue;
      if (!pos.make(m)) continue;
      const score = -this.quiesce(pos, -beta, -alpha, ply + 1);
      pos.unmake(m);
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  search(pos, depth, alpha, beta, ply) {
    const check = pos.inCheck();
    if (check && ply < 30) depth++;
    if (depth <= 0) return this.quiesce(pos, alpha, beta, ply);
    this.tick();
    const key = (pos.h1 >>> 0) * 2097152 + (pos.h2 >>> 11);
    if (pos.half >= 100 || this.seen.has(key)) return 0;
    const hit = this.tt.get(key);
    if (hit && hit.depth >= depth && Math.abs(hit.score) < MATE - 1000) {
      if (hit.flag === 0 || (hit.flag > 0 && hit.score >= beta) || (hit.flag < 0 && hit.score <= alpha)) return hit.score;
    }
    // Null move: if passing still fails high, the position is good enough.
    if (!check && depth >= 3 && ply > 0 && beta < MATE - 1000 && pos.moves().some((m) => (m.piece & 7) > PAWN && (m.piece & 7) < KING)) {
      const ep = pos.ep, h1 = pos.h1, h2 = pos.h2;
      if (ep >= 0) pos.xor(ZEP[ep]);
      pos.ep = -1; pos.turn ^= 1; pos.xor(ZSIDE);
      const score = -this.search(pos, depth - 3, -beta, -beta + 1, ply + 1);
      pos.turn ^= 1; pos.ep = ep; pos.h1 = h1; pos.h2 = h2;
      if (score >= beta) return beta;
    }
    const start = alpha;
    let best = -Infinity, bestMove = 0, count = 0;
    this.seen.add(key);
    for (const m of this.order(pos, pos.moves(), hit?.move || 0, ply)) {
      if (!pos.make(m)) continue;
      count++;
      let score;
      if (count === 1) score = -this.search(pos, depth - 1, -beta, -alpha, ply + 1);
      else {
        const reduce = count > 4 && depth >= 3 && !m.captured && !m.promo && !check ? 1 : 0;
        score = -this.search(pos, depth - 1 - reduce, -alpha - 1, -alpha, ply + 1);
        if (score > alpha && (reduce || score < beta)) score = -this.search(pos, depth - 1, -beta, -alpha, ply + 1);
      }
      pos.unmake(m);
      if (score > best) { best = score; bestMove = m.from * 128 + m.to + m.promo * 16384; }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (!m.captured) {
          this.killers[ply] = m.from * 128 + m.to;
          this.quiet[m.from * 128 + m.to] = (this.quiet[m.from * 128 + m.to] || 0) + depth * depth;
        }
        break;
      }
    }
    this.seen.delete(key);
    if (!count) return check ? -MATE + ply : 0;
    if (this.tt.size > 400000) this.tt.clear();
    this.tt.set(key, { depth, score: best, move: bestMove, flag: best <= start ? -1 : best >= beta ? 1 : 0 });
    return best;
  }

  /**
   * Iterative deepening from the root.
   * Returns { moves: [{ uci, score }], depth } sorted best first, scores for the side to move.
   * exact: give every root move a true score (slower), needed for weak play and coaching.
   * previous: hashes of earlier game positions, so the engine sees repetitions.
   */
  analyse(fen, { depth = 6, time = 1000, exact = false, previous = [] } = {}) {
    const pos = new Position(fen);
    this.tt.clear();
    this.killers = []; this.quiet = []; this.nodes = 0;
    this.seen = new Set(previous.map((f) => { const p = new Position(f); return (p.h1 >>> 0) * 2097152 + (p.h2 >>> 11); }));
    const root = this.order(pos, pos.legalMoves(), 0, 0).map((m) => ({ m, uci: uci(m), score: 0 }));
    let result = { moves: root.map(({ uci, score }) => ({ uci, score })), depth: 0 };
    const started = Date.now();
    const seen = new Set(this.seen);
    for (let d = 1; d <= depth && root.length; d++) {
      // The first iteration always finishes so there is a sensible move.
      this.deadline = d === 1 ? Infinity : started + time;
      let alpha = -Infinity;
      try {
        for (const r of root) {
          pos.make(r.m);
          if (exact || alpha === -Infinity) r.next = -this.search(pos, d - 1, -Infinity, Infinity, 1);
          else {
            r.next = -this.search(pos, d - 1, -alpha - 1, -alpha, 1);
            if (r.next > alpha) r.next = -this.search(pos, d - 1, -Infinity, -alpha, 1);
            else r.next = Math.min(r.next, alpha - 1);
          }
          pos.unmake(r.m);
          if (r.next > alpha) alpha = r.next;
        }
      } catch (e) {
        if (e !== STOP) throw e;
        while (pos.history.length) pos.history.pop();
        this.seen = new Set(seen);
        break;
      }
      for (const r of root) r.score = r.next;
      root.sort((a, b) => b.score - a.score);
      result = { moves: root.map(({ uci, score }) => ({ uci, score })), depth: d };
      if (Math.abs(root[0].score) > MATE - 100 && d > 3) break;
      if (Date.now() - started > time) break;
    }
    return result;
  }
}
