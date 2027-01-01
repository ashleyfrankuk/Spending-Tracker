import { RANKS, SUITS, rankOf, suitOf } from './cards.js';
import { WORDS } from './words.js';

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter(k => k != null && k !== false));
  return el;
}

export function cardEl(c) {
  if (c == null) return h('span', { class: 'card back', role: 'img', 'aria-label': 'face-down card' });
  const r = RANKS[rankOf(c)] === 'T' ? '10' : RANKS[rankOf(c)], s = suitOf(c);
  const name = ['spades', 'hearts', 'diamonds', 'clubs'][s];
  return h('span', { class: `card s${s}`, role: 'img', 'aria-label': `${r} of ${name}` },
    h('b', {}, r), h('i', {}, SUITS[s]));
}
export const cardsEl = cs => h('span', { class: 'cards' }, cs.map(cardEl));

// Text with poker words made tappable for a plain-English meaning.
const pattern = new RegExp(`\\b(${Object.keys(WORDS).sort((a, b) => b.length - a.length).join('|')})\\b`, 'gi');
export function explain(text) {
  const seen = new Set();
  return text.split(pattern).map((part, i) => {
    const key = part.toLowerCase();
    if (i % 2 === 0 || seen.has(key)) return part;
    seen.add(key);
    return h('button', { type: 'button', class: 'term', onclick: e => {
      const pop = document.getElementById('pop');
      pop.replaceChildren(h('strong', {}, part), ` — ${WORDS[key]} `,
        h('button', { type: 'button', onclick: () => { pop.hidden = true; } }, 'Got it'));
      pop.hidden = false;
      e.stopPropagation();
    } }, part);
  });
}

const KEY = 'poker-trainer';
const blank = () => ({ hands: 0, net: 0, good: 0, fine: 0, mistake: 0, leaks: {}, drills: {} });
export let progress = blank();
try { progress = { ...blank(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch {}
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch {}
}
export function reset() { Object.assign(progress, blank()); save(); }
