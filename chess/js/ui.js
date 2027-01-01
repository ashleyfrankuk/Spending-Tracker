import { Chess } from '../vendor/chess.js';

export { Chess };

/** h('div', {class: 'x', onclick}, child, 'text') */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}
export const button = (label, onclick, cls = '') => h('button', { type: 'button', class: cls, onclick }, label);

// ---- Saved progress -------------------------------------------------------
const KEY = 'chess-trainer-v1';
const blank = () => ({ done: {}, days: [], mistakes: [], games: { w: 0, l: 0, d: 0 }, vision: 0, level: 2, coach: true, username: '' });
let state = blank();
try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* storage unavailable */ }
export const store = state;
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
}
export const today = () => new Date().toLocaleDateString('en-CA');
export function markDone(id) {
  state.done[id] = (state.done[id] || 0) + 1;
  if (!state.days.includes(today())) state.days = [...state.days, today()].slice(-400);
  save();
}

// ---- Engine in a worker ---------------------------------------------------
let worker, nextId = 0;
const waiting = new Map();
function call(kind, fen, options) {
  if (!worker) {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data.result); waiting.delete(data.id); };
  }
  return new Promise((resolve) => {
    waiting.set(++nextId, resolve);
    worker.postMessage({ id: nextId, kind, fen, options });
  });
}
export const analyse = (fen, options) => call('analyse', fen, options);
export const probe = (fen) => call('probe', fen);

export const toMove = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
export function san(fen, uci) {
  try { return new Chess(fen).move(toMove(uci)).san; } catch { return uci; }
}
export const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
