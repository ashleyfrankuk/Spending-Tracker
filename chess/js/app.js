import { h } from './ui.js';
import { homeView, visionView } from './home.js';
import { playView } from './play.js';
import { endgamesView } from './endgames.js';
import { openingsView } from './openings.js';
import { tacticsView } from './tactics.js';
import { strategyView } from './strategy.js';
import { reviewView } from './review.js';

const VIEWS = {
  home: ['Home', homeView], play: ['Play', playView], tactics: ['Tactics', tacticsView], endgames: ['Endgames', endgamesView],
  openings: ['Openings', openingsView], strategy: ['Strategy', strategyView], review: ['Review', reviewView], vision: ['Vision', visionView],
};

const nav = document.querySelector('nav');
const main = document.querySelector('main');
let cleanup;

function route() {
  const key = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'home';
  cleanup?.();
  main.textContent = '';
  nav.replaceChildren(...Object.entries(VIEWS).map(([k, [name]]) =>
    h('a', { href: `#${k}`, 'aria-current': k === key ? 'page' : false }, name)));
  cleanup = VIEWS[key][1](main);
  scrollTo(0, 0);
}
addEventListener('hashchange', route);
route();
