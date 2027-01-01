import { Chess, h, NAMES } from './ui.js';

const SVG = 'http://www.w3.org/2000/svg';
const sprite = new URL('../vendor/pieces.svg', import.meta.url).href;

export function pieceIcon(code) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 40 40');
  svg.setAttribute('class', 'piece');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `${sprite}#${code}`);
  svg.append(use);
  return svg;
}

/**
 * An interactive board. onMove({from, to, promotion}) is called for legal moves only,
 * and only while the board is unlocked.
 */
export class Board {
  constructor({ onMove, onSquare } = {}) {
    this.onMove = onMove;
    this.onSquare = onSquare;
    this.fen = new Chess().fen();
    this.flipped = false;
    this.locked = !onMove && !onSquare;
    this.selected = null;
    this.marks = {};
    this.arrows = [];
    this.grid = h('div', { class: 'squares', role: 'grid', 'aria-label': 'Chess board' });
    this.overlay = document.createElementNS(SVG, 'svg');
    this.overlay.setAttribute('viewBox', '0 0 8 8');
    this.overlay.setAttribute('class', 'arrows');
    this.picker = h('div', { class: 'picker', hidden: true });
    this.el = h('div', { class: 'board' }, this.grid, this.overlay, this.picker);
    this.grid.addEventListener('pointerdown', (e) => this.down(e));
    this.grid.addEventListener('click', (e) => { if (e.detail === 0) this.choose(e.target.closest('[data-s]')?.dataset.s); });
    this.render();
  }

  set(fen, { lastMove = null, marks = {}, arrows = [], flipped = this.flipped } = {}) {
    Object.assign(this, { fen, lastMove, marks, arrows, flipped, selected: null });
    this.picker.hidden = true;
    this.render();
    return this;
  }

  targets(from) {
    return new Chess(this.fen, { skipValidation: true }).moves({ verbose: true }).filter((m) => m.from === from);
  }

  render() {
    const chess = new Chess(this.fen, { skipValidation: true });
    const targets = this.selected ? this.targets(this.selected).map((m) => m.to) : [];
    const check = chess.inCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null;
    const focused = this.grid.contains(document.activeElement) ? document.activeElement.dataset.s : null;
    this.grid.textContent = '';
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const f = this.flipped ? 7 - col : col, r = this.flipped ? row : 7 - row;
        const s = 'abcdefgh'[f] + (r + 1);
        const piece = chess.get(s);
        const cls = ['sq', (f + r) % 2 ? 'light' : 'dark'];
        if (s === this.selected) cls.push('selected');
        if (this.lastMove && (s === this.lastMove.from || s === this.lastMove.to)) cls.push('last');
        if (s === check) cls.push('check');
        if (targets.includes(s)) cls.push(piece ? 'capture' : 'target');
        if (this.marks[s]) cls.push(this.marks[s]);
        const label = piece ? `${s} ${piece.color === 'w' ? 'white' : 'black'} ${NAMES[piece.type]}` : s;
        const cell = h('button', { type: 'button', class: cls.join(' '), 'data-s': s, 'aria-label': label });
        if (piece) cell.append(pieceIcon(piece.color + piece.type));
        if (col === 0) cell.append(h('span', { class: 'rank' }, String(r + 1)));
        if (row === 7) cell.append(h('span', { class: 'file' }, 'abcdefgh'[f]));
        this.grid.append(cell);
      }
    }
    if (focused) this.grid.querySelector(`[data-s="${focused}"]`)?.focus();
    this.drawArrows();
  }

  drawArrows() {
    const at = (s) => {
      const f = s.charCodeAt(0) - 97, r = Number(s[1]) - 1;
      return this.flipped ? [7.5 - f, r + 0.5] : [f + 0.5, 7.5 - r];
    };
    this.overlay.innerHTML = this.arrows.map(([from, to, color = 'good']) => {
      const [x1, y1] = at(from), [x2, y2] = at(to);
      const a = Math.atan2(y2 - y1, x2 - x1), len = 0.42;
      const bx = x2 - len * Math.cos(a), by = y2 - len * Math.sin(a);
      const wing = (side) => `${bx + side * 0.24 * Math.sin(a)},${by - side * 0.24 * Math.cos(a)}`;
      return `<g class="arrow ${color}"><line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}"/><polygon points="${x2},${y2} ${wing(1)} ${wing(-1)}"/></g>`;
    }).join('');
  }

  movable(s) {
    const chess = new Chess(this.fen, { skipValidation: true });
    return chess.get(s)?.color === chess.turn();
  }

  // Click-to-move and drag share this handler.
  down(event) {
    const cell = event.target.closest('[data-s]');
    if (!cell || this.locked) return;
    const s = cell.dataset.s;
    const wasSelected = this.selected === s;
    this.choose(s);
    if (this.onSquare || this.selected !== s) return;
    event.preventDefault();
    const start = [event.clientX, event.clientY];
    let ghost = null;
    const move = (e) => {
      if (!ghost && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6) {
        const size = this.grid.clientWidth / 8;
        const source = this.grid.querySelector(`[data-s="${s}"] .piece`);
        ghost = source.cloneNode(true);
        ghost.classList.add('ghost');
        ghost.style.width = ghost.style.height = `${size}px`;
        document.body.append(ghost);
      }
      if (ghost) { ghost.style.left = `${e.clientX}px`; ghost.style.top = `${e.clientY}px`; }
    };
    const up = (e) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      if (ghost) {
        ghost.remove();
        const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-s]');
        if (over && this.grid.contains(over) && over.dataset.s !== s) this.choose(over.dataset.s);
      } else if (wasSelected) { this.selected = null; this.render(); }
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  }

  choose(s) {
    if (!s || this.locked) return;
    if (this.onSquare) return this.onSquare(s);
    const options = this.selected ? this.targets(this.selected).filter((m) => m.to === s) : [];
    if (options.length) {
      const from = this.selected;
      this.selected = null;
      if (options[0].promotion) return this.promote(from, s, options[0].color);
      this.render();
      return this.onMove({ from, to: s });
    }
    this.selected = this.movable(s) ? s : null;
    this.render();
  }

  promote(from, to, color) {
    this.picker.textContent = '';
    for (const p of ['q', 'r', 'b', 'n']) {
      this.picker.append(h('button', {
        type: 'button', 'aria-label': `Promote to ${NAMES[p]}`,
        onclick: () => { this.picker.hidden = true; this.onMove({ from, to, promotion: p }); },
      }, pieceIcon(color + p)));
    }
    this.picker.hidden = false;
    this.render();
  }
}

/** The usual layout: board on the left, a panel on the right. */
export function layout(board, ...panel) {
  return h('div', { class: 'stage' }, h('div', { class: 'boardwrap' }, board.el), h('div', { class: 'panel' }, panel));
}
