import { Board, layout } from './board.js';
import { Chess, h, button, store, markDone, analyse, probe, san, toMove, wait } from './ui.js';

// goal: 'mate' | 'queen' | 'draw'. exact: solved perfectly, so every move is checked.
export const ENDGAMES = [
  { id: 'kqk', group: 'Basic checkmates', name: 'Queen checkmate', goal: 'mate', exact: true, fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1',
    tips: ['Keep your queen a knight’s move from the enemy king. It shrinks the box without checking.', 'When the king is trapped on the edge, bring your own king up.', 'Beware stalemate: always leave a legal move until you give mate.'] },
  { id: 'ladder', group: 'Basic checkmates', name: 'Two rooks (the ladder)', goal: 'mate', fen: '8/8/8/4k3/8/8/8/R3K2R w - - 0 1',
    tips: ['One rook cuts off a rank, the other checks on the next one.', 'If the king attacks a rook, slide it far to the other side.'] },
  { id: 'krk', group: 'Basic checkmates', name: 'Rook checkmate', goal: 'mate', exact: true, fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
    tips: ['Use the rook to cut the king off.', 'March your king to face theirs (two squares apart), then check to push it back.', 'If the kings are not facing, make a waiting rook move.'] },
  { id: 'kp-front', group: 'King and pawn', name: 'King leads the pawn', goal: 'queen', exact: true, fen: '4k3/8/8/8/4K3/8/4P3/8 w - - 0 1',
    tips: ['Get your king IN FRONT of the pawn before pushing.', 'Take the opposition: face their king with one square between, and make them move.', 'Push the pawn only when it helps.'] },
  { id: 'kp-sixth', group: 'King and pawn', name: 'King on the sixth', goal: 'queen', exact: true, fen: '4k3/8/4K3/8/4P3/8/8/8 w - - 0 1',
    tips: ['With your king on the 6th rank ahead of the pawn, it always wins.', 'Step to one side, then advance the pawn behind your king. Watch for stalemate.'] },
  { id: 'kp-hold', group: 'King and pawn', name: 'Defend with the king', goal: 'draw', exact: true, fen: '4k3/8/8/3KP3/8/8/8/8 b - - 0 1',
    tips: ['Stay in front of the pawn.', 'When their king steps forward, take the opposition.', 'When you must retreat, go straight back.'] },
  { id: 'square', group: 'King and pawn', name: 'Race the king (rule of the square)', goal: 'queen', exact: true, fen: '8/8/8/6k1/P7/8/8/7K w - - 0 1',
    tips: ['Imagine a square from the pawn to the promotion rank. If their king cannot step into it, just run.'] },
  { id: 'breakthrough', group: 'Pawn play', name: 'The three-pawn breakthrough', goal: 'queen', fen: '7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1',
    tips: ['A famous trick: push the MIDDLE pawn first.', 'Whichever way they capture, push the pawn on the other side to deflect the last defender.'] },
  { id: 'outside', group: 'Pawn play', name: 'Use the outside passed pawn', goal: 'queen', fen: '8/5ppp/4k3/8/P7/4K3/5PPP/8 w - - 0 1',
    tips: ['Your far-away a-pawn drags their king to the other side.', 'While they chase it, your king eats their pawns.'] },
  { id: 'lucena', group: 'Rook endings', name: 'Lucena: build a bridge', goal: 'queen', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
    tips: ['Step 1: check their king further from your pawn (Rd1+).', 'Step 2: put your rook on the 4th rank (Rd4). That is the bridge.', 'Step 3: walk your king out and block the checks with the rook.'] },
  { id: 'philidor', group: 'Rook endings', name: 'Philidor: hold the draw', goal: 'draw', fen: '4k3/7R/r7/3KP3/8/8/8/8 b - - 0 1',
    tips: ['Keep your rook on the 6th rank so their king cannot advance.', 'Once the pawn steps to the 6th, drop your rook to the far end and check from behind.'] },
];

const HOLD = 20; // moves to survive in a draw drill the engine cannot prove

export function endgamesView(root) {
  let item, game, token = 0, over = false, last = null, userMoves = 0;
  const board = new Board({ onMove: userMove });
  const title = h('h3');
  const goal = h('p', { class: 'goal' });
  const tips = h('ul', { class: 'tips' });
  const status = h('p', { class: 'status', 'aria-live': 'polite' });
  const list = h('div', { class: 'picklist' });

  root.append(layout(board,
    h('h2', {}, 'Endgame practice'), title, goal, tips,
    h('div', { class: 'row' }, button('Restart', () => start(item), 'primary'), button('Hint', hint)),
    status, list));

  let group;
  for (const e of ENDGAMES) {
    if (e.group !== group) { group = e.group; list.append(h('h4', {}, group)); }
    e.button = button(e.name, () => start(e));
    list.append(e.button);
  }

  const label = () => {
    for (const e of ENDGAMES) {
      e.button.textContent = (store.done[`end-${e.id}`] ? '✓ ' : '') + e.name;
      e.button.classList.toggle('on', e === item);
    }
  };

  function start(e) {
    item = e; token++; over = false; last = null; userMoves = 0;
    game = new Chess(e.fen);
    title.textContent = e.name;
    const side = game.turn() === 'w' ? 'White' : 'Black';
    goal.textContent = { mate: `You are ${side}. Give checkmate.`, queen: `You are ${side}. Promote a pawn and keep it.`, draw: `You are ${side}. Hold the draw.` }[e.goal];
    tips.replaceChildren(...e.tips.map((t) => h('li', {}, t)));
    status.textContent = 'Your move.';
    label();
    show();
  }

  function show(extra = {}) {
    board.set(game.fen(), { flipped: item.fen.split(' ')[1] === 'b', lastMove: last, ...extra });
    board.locked = over || game.turn() !== item.fen.split(' ')[1];
  }

  function end(text, success) {
    over = true;
    show();
    status.textContent = text;
    if (success) { markDone(`end-${item.id}`); label(); }
  }

  async function userMove(move) {
    const mine = token;
    const before = game.fen();
    last = game.move(move);
    userMoves++;
    show();
    board.locked = true;
    if (game.isCheckmate()) return end('Checkmate! Well done. 🎉', true);
    if (item.goal === 'draw' && game.isDraw()) return end('Draw held. Excellent! 🎉', true);
    if (game.isStalemate()) return end('Stalemate: only a draw. Restart and leave them a move.', false);

    let replyUci;
    if (item.exact) {
      // After promoting to a queen or rook against a lone king the table still applies.
      const verdict = await probe(game.fen());
      if (mine !== token) return;
      if (item.goal === 'draw' && verdict?.win) return blunder('That lets White win. Take it back and try again.');
      if (item.goal !== 'draw' && !verdict?.win) return blunder('That throws away the win. Take it back and try again.');
      if (item.goal === 'queen' && last.promotion) return end('Promoted, and it is a win. 🎉', true);
      replyUci = verdict.moves[0].uci;
    } else {
      status.textContent = 'Thinking…';
      const { moves } = await analyse(game.fen(), { time: 1200, depth: 14 });
      if (mine !== token) return;
      if (!moves.length) return end('Draw.', item.goal === 'draw');
      replyUci = moves[0].uci;
    }
    await wait(250);
    if (mine !== token) return;
    const promoted = last.promotion && last.to;
    last = game.move(toMove(replyUci));
    show();
    if (game.isCheckmate()) return end('You have been checkmated. Restart and try again.', false);
    if (item.goal === 'queen' && promoted && last.to !== promoted) return end('Your new piece survives. Well done! 🎉', true);
    if (game.isDraw()) return end(item.goal === 'draw' ? 'Draw held. Excellent! 🎉' : 'Only a draw this time. Restart and try again.', item.goal === 'draw');
    if (item.goal === 'draw') {
      if (last.promotion) return end('The pawn got through. Restart and try again.', false);
      if (!game.findPiece({ type: 'r', color: item.fen.split(' ')[1] }).length && !item.exact) return end('You lost your rook. Restart and try again.', false);
      if (userMoves >= HOLD) return end(`You held out for ${HOLD} moves. That is a draw! 🎉`, true);
    }
    status.textContent = game.inCheck() ? 'Check. Your move.' : 'Your move.';

    function blunder(text) {
      game.undo(); last = null; userMoves--;
      show();
      status.textContent = text;
      return before;
    }
  }

  async function hint() {
    if (over || board.locked) return;
    const fen = game.fen(), mine = token;
    status.textContent = 'Looking…';
    let uci;
    if (item.exact) uci = (await probe(fen))?.moves[0].uci;
    if (!uci) uci = (await analyse(fen, { time: 2000, depth: 16 })).moves[0].uci;
    if (mine !== token || game.fen() !== fen) return;
    show({ arrows: [[uci.slice(0, 2), uci.slice(2, 4)]] });
    status.textContent = `Try ${san(fen, uci)}.`;
  }

  start(ENDGAMES[0]);
  return () => { token++; };
}
