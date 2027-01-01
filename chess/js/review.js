import { Board, layout } from './board.js';
import { Chess, h, button, store, save, analyse, san, toMove, markDone } from './ui.js';

let queued = null;
/** A button that opens a finished game in the review screen. */
export function reviewButton(pgn, colour) {
  return button('Review this game', () => { queued = { pgn, colour }; location.hash = '#review'; }, 'primary');
}

// Logistic estimate of winning chances (0-100) from a centipawn score.
const chances = (cp) => 100 / (1 + Math.exp(-0.004 * Math.max(-2000, Math.min(2000, cp))));

export function reviewView(root) {
  let token = 0;
  const board = new Board();
  const pgnBox = h('textarea', { id: 'pgn', rows: 5, placeholder: 'Paste a game (PGN) here' });
  const userBox = h('input', { id: 'username', type: 'text', value: store.username, placeholder: 'Chess.com username', autocapitalize: 'off', spellcheck: 'false' });
  const side = h('select', { id: 'side' }, h('option', { value: 'w' }, 'White'), h('option', { value: 'b' }, 'Black'));
  const gamesList = h('ul', { class: 'gamelist' });
  const status = h('p', { class: 'status', 'aria-live': 'polite' });
  const report = h('div');

  root.append(layout(board,
    h('h2', {}, 'Review your games'),
    h('p', {}, 'Every serious mistake you made is saved as a puzzle, so you practise exactly what you get wrong.'),
    h('div', { class: 'row' }, h('label', {}, 'Username ', userBox), button('Load recent games', load)),
    gamesList,
    h('details', {}, h('summary', {}, 'Or paste a PGN'),
      h('p', { class: 'muted' }, 'On Chess.com open a finished game, choose Share, then PGN, and copy it.'),
      pgnBox,
      h('div', { class: 'row' }, h('label', {}, 'I played ', side), button('Review', () => run(pgnBox.value, side.value), 'primary'))),
    status, report));

  async function load() {
    const name = userBox.value.trim().toLowerCase();
    if (!name) { status.textContent = 'Type your Chess.com username first.'; return; }
    store.username = name; save();
    gamesList.textContent = '';
    status.textContent = 'Loading games…';
    try {
      const get = async (url) => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.status === 404 ? 'missing' : 'failed');
        return res.json();
      };
      const { archives } = await get(`https://api.chess.com/pub/player/${encodeURIComponent(name)}/games/archives`);
      let games = [];
      for (const url of archives.slice(-3).reverse()) {
        games = games.concat((await get(url)).games.reverse());
        if (games.length >= 10) break;
      }
      games = games.filter((g) => g.rules === 'chess' && g.pgn).slice(0, 10);
      status.textContent = games.length ? 'Pick a game.' : 'No recent games found.';
      for (const g of games) {
        const mine = g.white.username.toLowerCase() === name ? 'white' : 'black';
        const other = g[mine === 'white' ? 'black' : 'white'];
        const result = g[mine].result === 'win' ? 'Won' : other.result === 'win' ? 'Lost' : 'Drew';
        gamesList.append(h('li', {}, button(
          `${result} vs ${other.username} (${other.rating}) · ${g.time_class} · ${new Date(g.end_time * 1000).toLocaleDateString()}`,
          () => run(g.pgn, mine[0]))));
      }
    } catch (e) {
      status.textContent = e.message === 'missing' ? 'Chess.com has no player with that name.'
        : 'Could not reach Chess.com from this copy of the app. Open “Or paste a PGN” below instead.';
    }
  }

  async function run(pgn, colour) {
    const mine = ++token;
    const game = new Chess();
    try { game.loadPgn(pgn.trim()); } catch { status.textContent = 'That does not look like a PGN.'; return; }
    const history = game.history({ verbose: true });
    if (!history.length) { status.textContent = 'There are no moves in that game.'; return; }
    report.textContent = '';
    gamesList.textContent = '';
    board.set(history[0].before, { flipped: colour === 'b' });
    const found = [];
    const own = history.map((m, i) => ({ m, i })).filter(({ m }) => m.color === colour);
    for (const [n, { m, i }] of own.entries()) {
      status.textContent = `Analysing move ${n + 1} of ${own.length}…`;
      board.set(m.after, { flipped: colour === 'b', lastMove: m });
      const uci = m.from + m.to + (m.promotion || '');
      const { moves: ranked } = await analyse(m.before, { time: 700, depth: 5, exact: true });
      if (mine !== token) return;
      const best = ranked[0], yours = ranked.find((r) => r.uci === uci);
      const drop = chances(best.score) - chances(yours.score);
      if (drop >= 10) {
        found.push({ m, ply: i, best: best.uci, kind: drop >= 20 ? 'Blunder' : 'Mistake', drop });
      }
    }
    markDone('review');
    for (const f of found) {
      if (!store.mistakes.some((x) => x.fen === f.m.before)) {
        store.mistakes = [...store.mistakes, { fen: f.m.before, best: f.best, played: f.m.san }].slice(-60);
      }
    }
    save();
    const blunders = found.filter((f) => f.kind === 'Blunder').length;
    status.textContent = found.length
      ? `${blunders} blunder(s) and ${found.length - blunders} mistake(s). Tap one to see it.`
      : 'No serious mistakes found. Nice game!';
    const list = h('ul', { class: 'gamelist' });
    for (const f of found) {
      list.append(h('li', {}, button(`${Math.floor(f.ply / 2) + 1}${f.m.color === 'w' ? '.' : '…'} ${f.m.san} · ${f.kind}`, () => {
        board.set(f.m.before, {
          flipped: colour === 'b',
          arrows: [[f.m.from, f.m.to, 'bad'], [f.best.slice(0, 2), f.best.slice(2, 4), 'good']],
        });
        status.textContent = `You played ${f.m.san} (red). Better was ${san(f.m.before, f.best)} (green).`;
      })));
    }
    report.append(list);
    if (found.length) report.append(h('a', { class: 'btn', href: '#tactics' }, 'Practise these in Tactics'));
  }

  if (queued) { const q = queued; queued = null; side.value = q.colour; run(q.pgn, q.colour); }
  return () => { token++; };
}
