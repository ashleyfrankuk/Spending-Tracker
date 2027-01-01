import { Board, layout } from './board.js';
import { h, button, store, save, today, markDone, Chess } from './ui.js';

function streak() {
  const days = new Set(store.days);
  const d = new Date();
  let n = 0;
  if (!days.has(today())) d.setDate(d.getDate() - 1);
  while (days.has(d.toLocaleDateString('en-CA'))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

const card = (href, title, text, stat) => h('a', { class: 'card', href }, h('h3', {}, title), h('p', {}, text), stat && h('p', { class: 'stat' }, stat));

export function homeView(root) {
  const done = (prefix) => Object.keys(store.done).filter((k) => k.startsWith(prefix)).length;
  const { w, l, d } = store.games;
  const s = streak();
  root.append(
    h('h2', {}, 'Your training plan'),
    h('p', {}, 'Built for a 900-rated Chess.com player. At this level most games are decided by hanging pieces and missed tactics, so that comes first.'),
    h('p', { class: 'streak' }, s ? `🔥 ${s}-day streak` : 'Do one exercise today to start a streak.'),
    h('ol', { class: 'plan' },
      h('li', {}, h('a', { href: '#tactics' }, 'Tactics'), ': 10 minutes, every day.'),
      h('li', {}, h('a', { href: '#play' }, 'Play'), ': one slow game with the coach on, then review it.'),
      h('li', {}, h('a', { href: '#endgames' }, 'Endgames'), ' or ', h('a', { href: '#openings' }, 'Openings'), ': one drill, alternating days.'),
      h('li', {}, 'Weekly: ', h('a', { href: '#review' }, 'review'), ' your Chess.com games and redo your mistakes.')),
    h('div', { class: 'cards' },
      card('#tactics', 'Tactics', 'Forks, free pieces and checkmates.', `${done('puz-')} puzzles solved`),
      card('#play', 'Play', 'Six opponent levels, with a coach.', `Won ${w} · Lost ${l} · Drew ${d}`),
      card('#endgames', 'Endgames', 'Checkmates, pawn and rook endings.', `${done('end-')} drills completed`),
      card('#openings', 'Openings', 'A simple repertoire and the traps to avoid.', `${done('open-')} lines learned`),
      card('#strategy', 'Strategy', 'The ideas behind good moves.', `${done('str-')} lessons done`),
      card('#review', 'Game review', 'Turn your own mistakes into puzzles.', `${store.mistakes.length} saved to practise`),
      card('#vision', 'Board vision', 'Learn the square names at speed.', `Best: ${store.vision}`)),
    h('p', { class: 'muted credits' }, 'Progress is saved in this browser only. Piece graphics by Cburnett (CC BY-SA 3.0); rules by chess.js (BSD).'));
}

export function visionView(root) {
  let target, score = 0, timer = null, left = 0, flipped = false;
  const board = new Board({ onSquare: pick });
  board.locked = true;
  const big = h('p', { class: 'big', 'aria-live': 'polite' });
  const status = h('p', { class: 'status' });
  const side = h('input', { type: 'checkbox', id: 'flip', onchange: () => { flipped = side.checked; show(); } });
  root.append(layout(board,
    h('h2', {}, 'Board vision'),
    h('p', {}, 'Click the named square. How many can you find in 30 seconds?'),
    h('label', { class: 'check' }, side, ' View from Black’s side'),
    h('div', { class: 'row' }, button('Start', go, 'primary')), big, status));

  function show(marks = {}) {
    const locked = board.locked;
    board.set('8/8/8/8/8/8/8/8 w - - 0 1', { flipped, marks });
    board.locked = locked;
  }
  const nextTarget = () => {
    let s;
    do s = 'abcdefgh'[Math.random() * 8 | 0] + ((Math.random() * 8 | 0) + 1); while (s === target);
    target = s; big.textContent = s;
  };
  function go() {
    clearInterval(timer);
    score = 0; left = 30; board.locked = false; show(); nextTarget();
    status.textContent = '30s · score 0';
    timer = setInterval(() => {
      if (--left <= 0) {
        clearInterval(timer); board.locked = true; big.textContent = '';
        if (score > store.vision) { store.vision = score; save(); }
        markDone('vision');
        status.textContent = `Time! You found ${score}. Best: ${store.vision}.`;
      } else status.textContent = `${left}s · score ${score}`;
    }, 1000);
  }
  function pick(s) {
    const right = s === target;
    if (right) score++;
    show({ [s]: right ? 'good' : 'wrong' });
    status.textContent = `${left}s · score ${score}`;
    if (right) nextTarget();
  }
  show();
  return () => clearInterval(timer);
}
