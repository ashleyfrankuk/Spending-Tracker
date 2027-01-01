import { h, progress, reset } from './ui.js';
import { playPage, restore } from './play.js';
import { drillsPage, DRILLS } from './drills.js';
import { learnPage } from './learn.js';
import { LEAKS } from './coach.js';

const main = document.querySelector('main');
const TABS = [['home', 'Home'], ['play', 'Play'], ['drills', 'Drills'], ['learn', 'Learn']];
let leave = null;

function homePage(el) {
  const total = progress.good + progress.fine + progress.mistake;
  const leaks = Object.entries(progress.leaks).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const stat = (n, label) => h('div', { class: 'stat' }, h('b', {}, String(n)), label);
  el.replaceChildren(
    h('h1', {}, 'Get better at Texas Hold’em'),
    h('p', {}, 'Plain English, no jargon needed. Underlined words can be tapped for their meaning.'),
    h('div', { class: 'tiles' },
      h('a', { class: 'tile', href: '#play' }, h('h2', {}, 'Play with a coach'), h('p', {}, 'A six-seat practice table. Every decision you make gets feedback.')),
      h('a', { class: 'tile', href: '#drills' }, h('h2', {}, 'Quick drills'), h('p', {}, Object.values(DRILLS).map(d => d.title).join(' · '))),
      h('a', { class: 'tile', href: '#learn' }, h('h2', {}, 'Lessons and word list'), h('p', {}, 'Five short ideas that matter most.'))),
    h('h2', {}, 'Your progress'),
    h('div', { class: 'stats' },
      stat(progress.hands, 'hands played'),
      stat(total ? `${Math.round((progress.good + progress.fine) / total * 100)}%` : '–', 'sound decisions'),
      stat(progress.net > 0 ? `+${progress.net}` : progress.net, 'chips won or lost')),
    h('h2', {}, 'What to work on'),
    leaks.length ? h('ul', {}, leaks.map(([k, n]) => h('li', {}, h('strong', {}, `${LEAKS[k][0]} (${n}×). `), LEAKS[k][1])))
      : h('p', { class: 'muted' }, 'Play some hands and your most common mistakes will show up here.'),
    (progress.hands > 0 || Object.keys(progress.drills).length > 0) &&
      h('button', { class: 'link', onclick: e => {
        if (e.target.dataset.sure) { reset(); homePage(el); }
        else { e.target.dataset.sure = 1; e.target.textContent = 'Tap again to erase all progress'; }
      } }, 'Reset progress') || '');
}

function route() {
  leave?.(); leave = null;
  document.getElementById('pop').hidden = true;
  const [tab, sub] = (location.hash.slice(1) || 'home').split('-');
  const page = { home: homePage, play: playPage, drills: drillsPage, learn: learnPage }[tab] || homePage;
  document.querySelector('nav').replaceChildren(...TABS.map(([id, label]) =>
    h('a', { href: `#${id}`, 'aria-current': id === tab ? 'page' : false }, label)));
  leave = page(main, sub) || null;
}

function start(data) {
  restore(data);
  addEventListener('hashchange', route);
  route();
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
