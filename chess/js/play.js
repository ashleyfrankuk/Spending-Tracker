import { Board, layout } from './board.js';
import { Chess, h, button, store, save, analyse, san, toMove, markDone, NAMES } from './ui.js';
import { reviewButton } from './review.js';

// noise: random error added to each move's score (centipawns). slip: chance of an unplanned weak move.
export const LEVELS = [
  { name: 'Novice', depth: 1, noise: 260, slip: 0.3, time: 300 },
  { name: 'Casual', depth: 2, noise: 170, slip: 0.18, time: 500 },
  { name: 'Your level', depth: 3, noise: 110, slip: 0.1, time: 700 },
  { name: 'Stretch', depth: 3, noise: 60, slip: 0.04, time: 900 },
  { name: 'Tough', depth: 5, noise: 20, slip: 0, time: 1200 },
  { name: 'Maximum', depth: 20, noise: 0, slip: 0, time: 2500 },
];

export async function botMove(fen, level, previous = []) {
  const { depth, noise, slip, time } = LEVELS[level];
  const { moves } = await analyse(fen, { depth, time, exact: noise > 0, previous });
  if (!moves.length) return null;
  if (Math.random() < slip) return moves[Math.floor(Math.random() * Math.min(moves.length, 8))].uci;
  const noisy = moves.map((m) => ({ ...m, n: m.score + (Math.random() * 2 - 1) * noise }));
  return noisy.sort((a, b) => b.n - a.n)[0].uci;
}

const BLUNDER = 150;
const OPEN = { time: 900, depth: 5, exact: true };

export function playView(root, startFen) {
  let game, human = 'w', busy = false, token = 0, pending = null, previous = [], counted = false;
  const board = new Board({ onMove: userMove });
  const status = h('p', { class: 'status', 'aria-live': 'polite' });
  const coach = h('div', { class: 'coach', hidden: true });
  const moves = h('ol', { class: 'movelist' });
  const extra = h('div');

  const level = h('select', { id: 'level', onchange: () => { store.level = Number(level.value); save(); } },
    LEVELS.map((l, i) => h('option', { value: i, selected: i === store.level }, l.name)));
  const colour = h('select', { id: 'colour' }, h('option', { value: 'w' }, 'White'), h('option', { value: 'b' }, 'Black'));
  const coachBox = h('input', { type: 'checkbox', id: 'coachon', checked: store.coach, onchange: () => { store.coach = coachBox.checked; save(); } });

  root.append(layout(board,
    h('h2', {}, 'Play the computer'),
    h('div', { class: 'row' },
      h('label', {}, 'Opponent ', level), h('label', {}, 'You play ', colour)),
    h('label', { class: 'check' }, coachBox, ' Coach: warn me before a blunder stands'),
    h('div', { class: 'row' }, button('New game', newGame, 'primary'), button('Take back', takeBack), button('Hint', hint),
      button('Resign', () => { if (!game.isGameOver()) finish('You resigned.', 'l'); })),
    status, coach, extra, moves));

  function newGame() {
    human = colour.value;
    game = new Chess(startFen);
    if (startFen) human = game.turn();
    previous = []; token++; busy = false; counted = false;
    coach.hidden = true; extra.textContent = '';
    show();
    if (game.turn() !== human) reply();
  }

  function show(marks = {}, arrows = []) {
    const history = game.history({ verbose: true });
    board.set(game.fen(), { flipped: human === 'b', lastMove: history.at(-1), marks, arrows });
    board.locked = busy || counted || game.turn() !== human;
    moves.textContent = '';
    for (let i = 0; i < history.length; i += 2) moves.append(h('li', {}, `${history[i].san} ${history[i + 1]?.san || ''}`));
    moves.scrollTop = moves.scrollHeight;
    if (!counted) status.textContent = busy ? 'Thinking…' : game.inCheck() ? 'Check! Your move.' : 'Your move.';
  }

  function gameOver() {
    if (!game.isGameOver()) return false;
    if (game.isCheckmate()) {
      const won = game.turn() !== human;
      finish(won ? 'Checkmate, you win! 🎉' : 'Checkmate. The computer wins.', won ? 'w' : 'l');
    } else finish(game.isStalemate() ? 'Stalemate: a draw.' : 'Draw.', 'd');
    return true;
  }

  function finish(text, result) {
    if (counted) return;
    counted = true; token++; busy = false;
    coach.hidden = true;
    if (!startFen) store.games[result]++;
    markDone('game');
    show();
    status.textContent = text;
    extra.textContent = '';
    extra.append(reviewButton(game.pgn(), human));
  }

  // Checks the move just played against the engine's best, and offers to take it back.
  async function userMove(move) {
    const before = game.fen();
    const played = game.move(move);
    const uci = played.from + played.to + (played.promotion || '');
    previous.push(before);
    busy = true; coach.hidden = true;
    show();
    const mine = ++token;
    if (store.coach && !game.isGameOver()) {
      status.textContent = 'Coach is checking…';
      const { moves: ranked } = await analyse(before, OPEN);
      if (mine !== token) return;
      const best = ranked[0], yours = ranked.find((m) => m.uci === uci);
      const loss = best.score - yours.score;
      // Still clearly winning or long since lost: no point nagging.
      if (loss >= BLUNDER && yours.score < 500 && best.score > -600) return warn(before, played, best, mine);
    }
    if (!gameOver()) reply();
  }

  async function warn(before, played, best, mine) {
    const after = game.fen();
    const { moves: theirs } = await analyse(after, { time: 700, depth: 6 });
    if (mine !== token) return;
    const punish = theirs[0] && new Chess(after).move(toMove(theirs[0].uci));
    const why = theirs[0].score > 90000 ? `${punish.san} starts a forced checkmate.`
      : punish.captured ? `${punish.san} takes your ${NAMES[punish.captured]}.`
      : `${punish.san} is a strong reply.`;
    status.textContent = 'Hold on.';
    coach.textContent = '';
    coach.append(
      h('p', {}, h('strong', {}, `${played.san} looks like a mistake. `), why),
      h('div', { class: 'row' },
        button('Take it back', () => { takeBack(); }, 'primary'),
        button('Play it anyway', () => { coach.hidden = true; if (!gameOver()) reply(); }),
        button('Show a better move', () => {
          takeBack();
          show({}, [[best.uci.slice(0, 2), best.uci.slice(2, 4)]]);
          status.textContent = `Better was ${san(before, best.uci)}.`;
        })));
    coach.hidden = false;
    show({}, [[punish.from, punish.to, 'bad']]);
    board.locked = true;
    status.textContent = 'Hold on.';
  }

  async function reply() {
    busy = true; show();
    const mine = ++token;
    const uci = await botMove(game.fen(), store.level, previous.slice(-12));
    if (mine !== token) return;
    previous.push(game.fen());
    game.move(toMove(uci));
    busy = false;
    show();
    gameOver();
  }

  function takeBack() {
    if (counted || !game.history().length) return;
    token++; busy = false; coach.hidden = true;
    do { game.undo(); previous.pop(); } while (game.history().length && game.turn() !== human);
    show();
    if (game.turn() !== human) reply();
  }

  async function hint() {
    if (board.locked) return;
    const fen = game.fen();
    status.textContent = 'Looking…';
    const { moves: ranked } = await analyse(fen, { time: 1200, depth: 8 });
    if (game.fen() !== fen) return;
    const uci = ranked[0].uci;
    show({}, [[uci.slice(0, 2), uci.slice(2, 4)]]);
    status.textContent = `Try ${san(fen, uci)}.`;
  }

  newGame();
  return () => { token++; };
}
