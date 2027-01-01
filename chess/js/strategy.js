import { Board, layout } from './board.js';
import { Chess, h, button, store, markDone, san } from './ui.js';

// setup: moves from the start position, or fen. answers: accepted moves in SAN.
export const LESSONS = [
  { id: 'develop', name: 'Develop your pieces', setup: 'e4 e5 Nf3 Nc6',
    text: 'In the opening, bring out a new piece with almost every move. Knights and bishops first, aimed at the centre. Avoid moving the same piece twice and don’t bring the queen out early.',
    task: 'Find a developing move.', answers: ['Bc4', 'Bb5', 'Nc3'], why: 'A new piece joins the game and you are closer to castling.' },
  { id: 'centre', name: 'Fight for the centre', setup: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 d6',
    text: 'Whoever controls d4, e4, d5 and e5 has more room and moves pieces across the board faster. Once your pieces are ready, challenge the centre with a pawn.',
    task: 'Strike in the centre.', answers: ['d4'], why: 'c3 prepared it: if they take on d4, your c-pawn takes back.' },
  { id: 'castle', name: 'King safety first', setup: 'e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6',
    text: 'An uncastled king in an open centre loses games fast. Castle within your first ten moves unless you have a concrete reason not to. Afterwards, think twice before pushing the pawns in front of your king.',
    task: 'Make your king safe.', answers: ['O-O'], why: 'The king leaves the centre and your rook comes towards it.' },
  { id: 'threats', name: 'What does their move threaten?', setup: 'e4 e5 Bc4 Nc6 Qh5',
    text: 'The biggest improvement at 900: before every move, ask “What did that move attack?” Then before you let go of your own piece, ask “Can they take it, or check me?”',
    task: 'White just played Qh5. Stop the threat.', answers: ['g6', 'Qe7'], why: 'The threat was Qxf7 mate. It is covered now.' },
  { id: 'hanging', name: 'Count attackers and defenders', setup: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5',
    text: 'Before capturing, count how many pieces attack the square and how many defend it, and what each is worth. Here two white pieces hit f7 but only the king defends it.',
    task: 'White to move. Cash in.', answers: ['Bxf7+', 'Nxf7'], why: 'f7 was attacked twice and defended once. Both captures win material.' },
  { id: 'openfile', name: 'Rooks belong on open files', fen: '6k1/pp3ppp/2p5/8/8/2P5/PP3PPP/R5K1 w - - 0 1',
    text: 'A file with no pawns is a highway for your rook. Take it first, and you can reach the seventh rank or their back rank.',
    task: 'Put your rook on an open file.', answers: ['Rd1', 'Re1'], why: 'The rook now controls the whole file.' },
  { id: 'seventh', name: 'Rook on the seventh', fen: '5rk1/pp3ppp/8/8/8/8/PP3PPP/3R2K1 w - - 0 1',
    text: 'A rook on the seventh rank (second rank for Black) attacks unmoved pawns from the side and boxes in the king.',
    task: 'Invade.', answers: ['Rd7'], why: 'b7 and a7 are both in trouble.' },
  { id: 'outpost', name: 'Knight outposts', fen: 'r2q1rk1/pp1nbppp/3p4/4p3/4P3/2N1B3/PPP2PPP/R2Q1RK1 w - - 0 1',
    text: 'An outpost is a square in their half that no enemy pawn can ever attack. A knight there is worth as much as a rook. Here the d5 square can no longer be covered by a c- or e-pawn.',
    task: 'Head for the outpost.', answers: ['Nd5'], why: 'No pawn can ever chase the knight from d5.' },
  { id: 'passed', name: 'Passed pawns must be pushed', fen: '7k/5ppp/8/3P4/8/8/5PPP/6K1 w - - 0 1',
    text: 'A passed pawn has no enemy pawn that can stop it. In endings it is often decisive: push it while their king is far away.',
    task: 'Start running.', answers: ['d6'], why: 'Their king is one step too slow.' },
  { id: 'trade', name: 'Ahead in material? Trade pieces', fen: '3r2k1/5pp1/7p/8/8/2N5/5PPP/3R2K1 w - - 0 1',
    text: 'When you are a piece up, every trade makes the win simpler. Trade PIECES when ahead; trade PAWNS when you are behind and hoping to draw.',
    task: 'You are a knight up. Simplify.', answers: ['Rxd8+'], why: 'With the rooks gone, your extra knight has nothing to fear.' },
  { id: 'kingactive', name: 'Use your king in the endgame', fen: '8/5ppp/4k3/8/8/8/5PPP/6K1 w - - 0 1',
    text: 'Once the queens and most pieces are gone, the king is a strong attacking piece. March it to the centre.',
    task: 'Bring your king towards the middle.', answers: ['Kf1'], why: 'The king starts its walk to the centre.' },
];

export function lessonPosition(lesson) {
  if (lesson.fen) return new Chess(lesson.fen);
  const game = new Chess();
  for (const m of lesson.setup.split(' ')) game.move(m);
  return game;
}

export function strategyView(root) {
  let lesson, game, done = false;
  const board = new Board({ onMove: userMove });
  const title = h('h3'), text = h('p'), task = h('p', { class: 'goal' });
  const status = h('p', { class: 'status', 'aria-live': 'polite' });
  const list = h('div', { class: 'picklist' });
  const nextButton = button('Next lesson', () => start(LESSONS[(LESSONS.indexOf(lesson) + 1) % LESSONS.length]), 'primary');

  root.append(layout(board,
    h('h2', {}, 'Strategy'), title, text, task, status,
    h('div', { class: 'row' }, button('Show answer', answer), button('Reset', () => start(lesson)), nextButton),
    list));

  for (const l of LESSONS) { l.button = button(l.name, () => start(l)); list.append(l.button); }
  const label = () => LESSONS.forEach((l) => {
    l.button.textContent = (store.done[`str-${l.id}`] ? '✓ ' : '') + l.name;
    l.button.classList.toggle('on', l === lesson);
  });

  function start(l) {
    lesson = l; done = false; game = lessonPosition(l);
    title.textContent = l.name; text.textContent = l.text; task.textContent = l.task; status.textContent = '';
    label();
    show();
  }
  function show(extra = {}) {
    board.set(game.fen(), { flipped: lessonPosition(lesson).turn() === 'b', ...extra });
    board.locked = done;
  }
  function userMove(move) {
    const m = game.move(move);
    if (!lesson.answers.includes(m.san)) {
      game.undo(); show();
      status.textContent = `${m.san} misses the idea. Try again.`;
      return;
    }
    done = true;
    show({ lastMove: m });
    status.textContent = `Yes! ${lesson.why}`;
    markDone(`str-${lesson.id}`);
    label();
  }
  function answer() {
    const m = new Chess(game.fen()).move(lesson.answers[0]);
    if (done) return;
    show({ arrows: [[m.from, m.to]] });
    status.textContent = `Play ${m.san}.`;
  }

  start(LESSONS.find((l) => !store.done[`str-${l.id}`]) || LESSONS[0]);
}
