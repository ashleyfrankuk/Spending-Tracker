import { Board, layout } from './board.js';
import { Chess, h, button, store, markDone, wait } from './ui.js';

// Each move is [SAN, why]. "you" is the side you train.
export const OPENINGS = [
  { id: 'italian', group: 'As White', you: 'w', name: 'Italian Game',
    idea: 'Your main weapon: a centre pawn, quick development, castle early. Aim the bishop at f7.',
    moves: [['e4', 'Take the centre and open lines for the queen and bishop.'], ['e5'], ['Nf3', 'Develop and attack the e5 pawn.'], ['Nc6'],
      ['Bc4', 'The Italian bishop eyes f7, the weakest square near Black’s king.'], ['Bc5'], ['c3', 'Prepare d4 to build a big centre.'], ['Nf6'],
      ['d3', 'Solid: protects e4. No need to rush.'], ['d6'], ['O-O', 'King safe, rook joins in.'], ['O-O'], ['Re1', 'Supports e4 and frees f1 for the knight.'], ['a6'], ['Bb3', 'Keeps your good bishop away from ...Na5 or ...b5.']] },
  { id: 'twoknights', group: 'As White', you: 'w', name: 'Italian vs 3...Nf6',
    idea: 'Black attacks e4 instead of developing the bishop. Keep it calm and solid.',
    moves: [['e4'], ['e5'], ['Nf3'], ['Nc6'], ['Bc4'], ['Nf6'], ['d3', 'Defend e4 and keep control. Ng5 is sharper but needs more study.'], ['Bc5'],
      ['c3', 'A home for your bishop on c2, and d4 later.'], ['d6'], ['O-O', 'Castle before starting anything.']] },
  { id: 'shilling', group: 'As White', you: 'w', name: 'Beat the 3...Nd4 trap',
    idea: 'Black hopes you grab e5 with the knight and walk into ...Qg5. Don’t!',
    moves: [['e4'], ['e5'], ['Nf3'], ['Nc6'], ['Bc4'], ['Nd4'], ['Nxd4', 'Just trade. Taking on e5 instead runs into ...Qg5, hitting the knight and g2.'], ['exd4'],
      ['O-O', 'You are ahead in development and Black has a pawn stuck on d4.']] },
  { id: 'sicilian', group: 'As White', you: 'w', name: 'Against the Sicilian (c3)',
    idea: 'One simple system against 1...c5: support d4 with c3.',
    moves: [['e4'], ['c5'], ['c3', 'Prepare d4 so you can recapture with a pawn.'], ['d5'], ['exd5', 'Take, so Black’s queen comes out early.'], ['Qxd5'],
      ['d4', 'Claim the centre.'], ['Nf6'], ['Nf3', 'Develop. Nc3 is not possible, your own pawn is on c3.'], ['e6'], ['Be2', 'Quiet and safe; castle next.'], ['Nc6'], ['O-O']] },
  { id: 'french', group: 'As White', you: 'w', name: 'Against the French (e5)',
    idea: 'Push past with e5 for space, then hold the pawn chain.',
    moves: [['e4'], ['e6'], ['d4', 'Two pawns in the centre.'], ['d5'], ['e5', 'Gain space and cramp the f6 square.'], ['c5'],
      ['c3', 'Support d4, the base of your chain.'], ['Nc6'], ['Nf3', 'One more defender for d4.'], ['Qb6'], ['a3', 'Stops ...Bb4+ and prepares b4.']] },
  { id: 'caro', group: 'As White', you: 'w', name: 'Against the Caro-Kann (e5)',
    idea: 'Same idea as against the French: space, then simple development.',
    moves: [['e4'], ['c6'], ['d4'], ['d5'], ['e5', 'Take space.'], ['Bf5'], ['Nf3', 'Develop calmly.'], ['e6'], ['Be2', 'Get ready to castle.'], ['c5'], ['O-O', 'King first.']] },
  { id: 'black-italian', group: 'As Black vs 1.e4', you: 'b', name: 'Meeting the Italian',
    idea: 'Mirror White’s sensible development: knight, bishop, knight, castle.',
    moves: [['e4'], ['e5', 'Claim your share of the centre.'], ['Nf3'], ['Nc6', 'Defend e5 while developing.'], ['Bc4'], ['Bc5', 'Aim at f2.'], ['c3'], ['Nf6', 'Attack e4.'], ['d3'], ['d6', 'Support e5 and open your other bishop.'], ['O-O'], ['O-O', 'Safe king.']] },
  { id: 'scholar', group: 'As Black vs 1.e4', you: 'b', name: 'Stop Scholar’s mate',
    idea: 'Very common at your level. Block the queen, then gain time chasing it.',
    moves: [['e4'], ['e5'], ['Bc4'], ['Nc6', 'Develop and guard e5.'], ['Qh5'], ['g6', 'Blocks the mate threat on f7. (Nf6?? allows Qxf7 mate.)'], ['Qf3'], ['Nf6', 'Blocks the queen again and develops.'], ['Ne2'], ['Bg7', 'You are ahead: White’s queen has moved twice.']] },
  { id: 'friedliver', group: 'As Black vs 1.e4', you: 'b', name: 'Stop the Fried Liver',
    idea: 'After 4.Ng5 you must play ...d5, and then NOT recapture with the knight.',
    moves: [['e4'], ['e5'], ['Nf3'], ['Nc6'], ['Bc4'], ['Nf6'], ['Ng5'], ['d5', 'The only good way to protect f7.'], ['exd5'], ['Na5', 'Hit the bishop. ...Nxd5 invites Nxf7.'],
      ['Bb5+'], ['c6', 'Block and gain time.'], ['dxc6'], ['bxc6'], ['Be2'], ['h6', 'Kick the knight. Your activity is worth the pawn.']] },
  { id: 'ruy', group: 'As Black vs 1.e4', you: 'b', name: 'Meeting the Ruy Lopez',
    idea: 'Ask the bishop what it wants with ...a6.',
    moves: [['e4'], ['e5'], ['Nf3'], ['Nc6'], ['Bb5'], ['a6', 'Question the bishop.'], ['Ba4'], ['Nf6', 'Attack e4.'], ['O-O'], ['Be7', 'Block the e-file and prepare to castle.'], ['Re1'], ['b5', 'Now break the pin on your knight.'], ['Bb3'], ['d6']] },
  { id: 'scotch', group: 'As Black vs 1.e4', you: 'b', name: 'Meeting the Scotch',
    idea: 'Trade in the centre and hit e4.',
    moves: [['e4'], ['e5'], ['Nf3'], ['Nc6'], ['d4'], ['exd4', 'Take the pawn.'], ['Nxd4'], ['Nf6', 'Attack e4 right away.'], ['Nxc6'], ['bxc6', 'Toward the centre, opening the b-file.']] },
  { id: 'qgd', group: 'As Black vs 1.d4', you: 'b', name: 'Queen’s Gambit Declined',
    idea: 'A rock-solid setup: pawns on d5 and e6, develop, castle.',
    moves: [['d4'], ['d5', 'Stop e4.'], ['c4'], ['e6', 'Hold the d5 point with a pawn.'], ['Nc3'], ['Nf6', 'Develop and guard d5.'], ['Bg5'], ['Be7', 'Break the pin.'], ['e3'], ['O-O', 'Safe.'], ['Nf3'], ['h6', 'Ask the bishop to decide.'], ['Bh4'], ['b6', 'Your last problem piece goes to b7.']] },
  { id: 'london', group: 'As Black vs 1.d4', you: 'b', name: 'Meeting the London',
    idea: 'Hit back at d4 with ...c5 while you develop.',
    moves: [['d4'], ['d5'], ['Bf4'], ['Nf6'], ['e3'], ['c5', 'Challenge d4.'], ['c3'], ['Nc6', 'More pressure on d4.'], ['Nd2'], ['e6', 'Open your dark-squared bishop.'], ['Ngf3'], ['Bd6', 'Offer to trade White’s best bishop.']] },
];

export function openingsView(root) {
  let line, ply = 0, learn = true, token = 0;
  const board = new Board({ onMove: userMove });
  const title = h('h3');
  const idea = h('p', { class: 'muted' });
  const note = h('p', { class: 'note', 'aria-live': 'polite' });
  const status = h('p', { class: 'status', 'aria-live': 'polite' });
  const list = h('div', { class: 'picklist' });
  const learnBox = h('input', { type: 'checkbox', id: 'learn', checked: true, onchange: () => { learn = learnBox.checked; show(); } });

  root.append(layout(board,
    h('h2', {}, 'Opening trainer'), title, idea,
    h('label', { class: 'check' }, learnBox, ' Show me the move (untick to test yourself)'),
    h('div', { class: 'row' }, button('Restart line', () => start(line)), button('Show move', () => show(true))),
    status, note, list));

  let last = null;
  let group;
  for (const o of OPENINGS) {
    if (o.group !== group) { group = o.group; list.append(h('h4', {}, group)); }
    o.button = button(o.name, () => start(o));
    list.append(o.button);
  }

  async function start(o) {
    line = o; ply = 0; last = null; game = new Chess();
    const mine = ++token;
    for (const x of OPENINGS) {
      x.button.classList.toggle('on', x === o);
      x.button.textContent = (store.done[`open-${x.id}`] ? '✓ ' : '') + x.name;
    }
    title.textContent = o.name; idea.textContent = o.idea; note.textContent = '';
    show();
    await opponent(mine);
  }

  let game;
  function show(reveal = learn) {
    const yours = game.turn() === line.you && ply < line.moves.length;
    let arrows = [];
    if (yours && reveal) {
      const m = new Chess(game.fen()).move(line.moves[ply][0]);
      arrows = [[m.from, m.to]];
      note.textContent = line.moves[ply][1] || '';
    }
    board.set(game.fen(), { flipped: line.you === 'b', lastMove: last, arrows });
    board.locked = !yours;
    if (yours) status.textContent = reveal ? `Play ${new Chess(game.fen()).move(line.moves[ply][0]).san}.` : 'What is the move?';
  }

  async function opponent(mine) {
    if (ply < line.moves.length && game.turn() !== line.you) {
      board.locked = true;
      await wait(450);
      if (mine !== token) return;
      last = game.move(line.moves[ply++][0]);
    }
    show();
    if (ply >= line.moves.length) {
      board.locked = true;
      status.textContent = 'Line complete! Run it again with “Show me the move” unticked.';
      markDone(`open-${line.id}`);
      line.button.textContent = `✓ ${line.name}`;
    }
  }

  function userMove(move) {
    const [expected, why] = line.moves[ply];
    const m = game.move(move);
    if (m.san !== expected) {
      game.undo();
      show(false);
      status.textContent = `${m.san} is not the move in this line. Try again.`;
      return;
    }
    last = m; ply++;
    note.textContent = why ? `${m.san}: ${why}` : '';
    status.textContent = 'Good.';
    board.set(game.fen(), { lastMove: m });
    opponent(token);
  }

  start(OPENINGS[0]);
  return () => { token++; };
}
