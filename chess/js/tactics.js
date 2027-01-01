import { Board, layout } from './board.js';
import { Chess, h, button, store, save, markDone, analyse, san, toMove, wait } from './ui.js';

const THEMES = [
  ['mate1', 'Mate in 1'], ['free', 'Free piece'], ['fork', 'Forks'], ['mate2', 'Mate in 2'], ['win', 'Win material'], ['mate3', 'Mate in 3'], ['mine', 'My mistakes'],
];
const HINTS = {
  mate1: 'There is a checkmate right now.', mate2: 'Force mate in two. Look at every check.', mate3: 'Force mate in three. Checks first.',
  free: 'Something is undefended.', fork: 'One piece can attack two things.', win: 'Check every check, capture and threat.',
  mine: 'You went wrong here in a real game. Find something better.',
};

export function tacticsView(root) {
  let puzzles = [], theme = 'mate1', current, game, step = 0, token = 0, failed = false, last = null;
  const board = new Board({ onMove: userMove });
  const chips = h('div', { class: 'chips' });
  const task = h('p', { class: 'goal' });
  const status = h('p', { class: 'status', 'aria-live': 'polite' });
  const count = h('p', { class: 'muted' });

  root.append(layout(board,
    h('h2', {}, 'Tactics'), chips, count, task, status,
    h('div', { class: 'row' }, button('Hint', () => help(false)), button('Show answer', () => help(true)), button('Next puzzle', next, 'primary'))));

  const pool = () => theme === 'mine'
    ? store.mistakes.map((m) => ({ id: `mine:${m.fen}`, theme: 'mine', fen: m.fen, line: [m.best] }))
    : puzzles.filter((p) => p.theme === theme);
  const solved = (p) => store.done[`puz-${p.id}`];

  function choose(t) {
    theme = t; current = null;
    chips.replaceChildren(...THEMES.map(([key, name]) => button(name, () => choose(key), key === theme ? 'on' : '')));
    next();
  }

  function next() {
    const all = pool();
    token++;
    if (!all.length) {
      current = null; board.locked = true;
      task.textContent = theme === 'mine' ? 'No saved mistakes yet. Review one of your games and they will appear here.' : 'No puzzles here yet.';
      status.textContent = count.textContent = '';
      return;
    }
    // Unsolved first, in order; afterwards repeat the least practised.
    const others = all.filter((p) => p.id !== current?.id);
    current = (others.length ? others : all).sort((a, b) => (solved(a) || 0) - (solved(b) || 0))[0];
    game = new Chess(current.fen);
    step = 0; failed = false; last = null;
    count.textContent = `${all.filter(solved).length} of ${all.length} solved`;
    task.textContent = `${game.turn() === 'w' ? 'White' : 'Black'} to move. ${HINTS[theme]}`;
    status.textContent = '';
    show();
  }

  function show(extra = {}) {
    board.set(game.fen(), { flipped: current.fen.split(' ')[1] === 'b', lastMove: last, ...extra });
    board.locked = step >= current.line.length;
  }

  async function userMove(move) {
    const mine = token;
    const before = game.fen();
    const m = game.move(move);
    const uci = m.from + m.to + (m.promotion || '');
    let right = uci === current.line[step] || game.isCheckmate();
    if (!right && theme === 'mine') {
      // Any move nearly as good as the best one counts.
      board.locked = true;
      status.textContent = 'Checking…';
      const { moves } = await analyse(before, { time: 900, depth: 5, exact: true });
      if (mine !== token) return;
      right = moves[0].score - (moves.find((x) => x.uci === uci)?.score ?? -1e6) < 40;
    }
    if (!right) {
      game.undo(); failed = true; show();
      status.textContent = `${m.san} is not it. Try again.`;
      return;
    }
    last = m; step++;
    if (game.isCheckmate() || step >= current.line.length) {
      step = current.line.length;
      show();
      status.textContent = failed ? 'Solved.' : 'Correct, first try! 🎉';
      markDone(`puz-${current.id}`);
      if (theme === 'mine' && !failed && store.done[`puz-${current.id}`] >= 3) {
        store.mistakes = store.mistakes.filter((x) => `mine:${x.fen}` !== current.id);
        save();
      }
      return;
    }
    show(); board.locked = true;
    status.textContent = 'Good. Keep going.';
    await wait(450);
    if (mine !== token) return;
    last = game.move(toMove(current.line[step++]));
    show();
  }

  function help(answer) {
    if (!current || step >= current.line.length) return;
    const uci = current.line[step];
    failed = true;
    if (answer) {
      show({ arrows: [[uci.slice(0, 2), uci.slice(2, 4)]] });
      status.textContent = `The move is ${san(game.fen(), uci)}. Play it.`;
    } else {
      show({ marks: { [uci.slice(0, 2)]: 'hint' } });
      status.textContent = 'Move the highlighted piece.';
    }
  }

  choose(theme);
  fetch(new URL('./puzzles.json', import.meta.url)).then((r) => r.json()).then((p) => { puzzles = p; choose(theme); })
    .catch(() => { status.textContent = 'Could not load the puzzles.'; });
  return () => { token++; };
}
