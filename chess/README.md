# Chess Trainer

A chess training app with no build step and no server: play a computer opponent with a blunder
coach, solve tactics, drill openings and endgames, study strategy and review Chess.com games.

Run it locally from this folder with `python3 -m http.server`, then open http://localhost:8000.
(Opening `index.html` straight from disk will not work, because browsers block modules there.)
If the repository root is published (for example on Netlify), the app is at `/chess/`.

## Layout

- `js/engine.js` – computer opponent and analysis (runs in `js/worker.js`)
- `js/tablebase.js` – exact solutions for K+Q, K+R and K+P against a lone king
- `js/openings.js`, `js/endgames.js`, `js/strategy.js` – lesson content, at the top of each file
- `js/puzzles.json` – tactics puzzles, generated from engine games and checked with Stockfish
- `vendor/` – [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause) and the Cburnett piece
  set from [cm-chessboard](https://github.com/shaack/cm-chessboard) (CC BY-SA 3.0)

Progress is kept in the browser's local storage.
