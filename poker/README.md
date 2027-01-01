# Poker Trainer

A Texas Hold'em trainer for intermediate players, written in plain English. No build step, no server
code: play a six-seat table with a coach, run quick drills and read short lessons.

Run it from this folder with `python3 -m http.server`, then open http://localhost:8000.
If the repository root is published (for example on Netlify), the app is at `/poker/`.

Tests: `node --test poker/test/test.mjs` from the repository root.

The coach is a guide, not a solver: it uses standard starting-hand charts, then estimates your
winning chance against a guess at what opponents hold. Progress is kept in the browser's local storage.

The drills' "Ask the coach" box asks Claude, so it only appears when the app runs as a Claude artifact
with the `sample` capability. Elsewhere it stays hidden.

## Layout

- `js/cards.js` – deck and hand ranking
- `js/odds.js` – starting-hand charts, winning chances, draw counting
- `js/game.js` – table rules, betting and split pots
- `js/coach.js` – advice and computer opponents
- `js/play.js`, `js/drills.js`, `js/learn.js`, `js/visuals.js`, `js/words.js`, `js/chat.js` – screens and lessons
