# ♞ blunderless

**Elo up. Ego down.**

A local-first chess trainer for players on the way to 1500, coached by **Knox**: a cocky knight in sunglasses who is, unfortunately, usually right. It runs entirely in the browser: no accounts, no backend, nothing to sign up for.

Below about 1500, games are not decided by theory. They are lost to hanging pieces, missed forks and the clock. Knox reads your games, finds those leaks, and drills them out of you in about fifteen minutes a day.

## What's in it

**Today.** Knox's take on your day from your own numbers, an ordered plan of up to five small targets (due lines, a spar of a focus opening, puzzles, your latest game, an endgame), quick links, what your games say about you, and a streak.

**Train**
- **Free Stuff.** Sixty seconds of real positions: tap every piece that can be won for free, theirs (Loot) or yours (Blunder check), or say nothing is. A piece counts when it can be legally captured and is undefended or attacked by something cheaper. Bests are kept per mode.
- **Puzzles.** Every mistake from your reviewed games becomes a spaced-repetition puzzle; any move about as good as the engine's also solves it. Themed sets (forks, pins, mates, free pieces and more) come from the Lichess puzzle database with an adaptive rating.
- **Openings.** A small explained repertoire (130 lines). Learn with think-first, Explore the whole tree, Spar it from memory, and drill it with spaced repetition (FSRS). Each opening shows how it holds up in your real games.
- **Endgames.** Thirteen must-know endings played out against full-strength Stockfish.
- **The Climb.** Seven habits between you and 1500, in the order they win games, each scored from what the app already measures; the first one that isn't solid is where you are.

**Play.** Stockfish at six levels (about 400 to 2000), timed or untimed, with hints, undo, a game that survives leaving the page, Knox grading every move live, guard rails that stop you hanging a piece, and an optional Checks/Captures/Threats habit. Finished games go straight to review.

**Games and review.** Imports Chess.com and Lichess games (1 to 12 months, then only new ones). Stockfish 19 reviews every move in a background queue. The review shows accuracy for both sides, per-phase accuracy, an eval graph, key moments, clock use, a plain-language explanation of every mistake, and lets you retry any mistake or explore any position.

**You.** Your numbers, your climb, the roast level, the full report (trends, results by opening, colour and time control, what costs you games, puzzle motifs), settings, and **Install the app**.

## Knox

- **Three roast levels.** Gentle, Cheeky (default) or Savage, chosen on the welcome screen and changeable any time. The advice never changes; only the delivery does.
- **Everywhere it matters.** The daily headline, what to train next, live move grades, the game review, and every drill and puzzle answer. Four moods (smug, impressed, disappointed, shocked) that animate when they change.
- Every word is in `src/copy.ts`.

## Feel

Ten piece sets, six board colours (a flat, chess.com-style Green by default), a resizable board, light and dark themes with an animated switch, premoves, a promotion picker, and two synthesized sound sets (Studio and Wood) made with Web Audio, so nothing is downloaded. It's an installable PWA that works offline.

## Architecture

- **App.** React 19, TypeScript and Vite. No server: all data lives in the browser's IndexedDB (Dexie, database `blunderless`) plus a few localStorage keys (`prefs`, `theme`, `play-game`, `confettiDay`). The app asks for persistent storage and nudges you to save a backup file.
- **Engine.** Stockfish 19 lite (WASM) in a Web Worker, multi-threaded when the page is cross-origin isolated (`src/engine/`). Game reviews run in a background queue (`src/games/queue.ts`).
- **Coach.** `src/coach/` turns reviewed games, puzzle attempts and drill history into a weakness profile, trends, puzzle recommendations, the daily plan and the Climb. Pure functions with tests.
- **Imports.** Chess.com's public API and Lichess's game export (`src/chesscom.ts`, `src/lichess.ts`, with polite retrying in `src/net.ts`). Responses are validated before use.
- **Repertoire.** Plain PGN in `src/repertoire/pgn/`, compiled into lines at load. The tests replay every move and fail on an illegal move or on a position that asks for two different moves.
- **Offline.** `src/sw.js` is emitted with a per-build cache name, caches the shell, engine, puzzle packs, pieces and openings, and keeps the previous build's cache so an open tab survives a deploy.
- **Design.** See [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). What's next: [ROADMAP.md](ROADMAP.md).

### Repertoire files

| File | Side | Covers |
|---|---|---|
| `white-italian.pgn` | White | Giuoco Pianissimo, Two Knights (4.d3), Blackburne Shilling, Philidor, Petroff, Damiano |
| `white-anti.pgn` | White | Alapin vs Sicilian, Advance vs French and Caro-Kann, Scandinavian, Pirc/Modern, Alekhine, odd first moves |
| `black-caro.pgn` | Black | Caro-Kann: Advance, Exchange/Panov, Classical, Two Knights and sidelines |
| `black-slav.pgn` | Black | Slav vs 2.c4, the ...c6/...Bf5 setup vs the London, flank openings |

Edit them in any chess GUI or by hand. Editing a line changes its id, so its drill progress starts over.

## Develop

Node 24 or later.

```bash
npm install
npm run dev        # copies the engine into public/engine, then starts Vite
npm test
npm run typecheck
npm run build
npm run puzzles    # optional: rebuild public/puzzles from the Lichess database
npm run openings   # optional: rebuild public/openings.json
node scripts/fetch-pieces.mjs   # optional: refresh the piece sets and src/pieces.css
```

`npm run puzzles` streams the Lichess puzzle CSV until each theme has 400 puzzles spread over 100-point bands from 500 to 2200. The output is committed, so builds never need the network.

## Deploy

Cloudflare Pages, building from `main`:

- Build command: `npm run build`
- Build output: `dist`
- Environment variable: `NODE_VERSION=24`

`public/_headers` sets a strict CSP with no inline scripts or styles (`connect-src` allows only the app, `api.chess.com`, `lichess.org` and Cloudflare Web Analytics), COOP/COEP for threaded Stockfish, HSTS, `nosniff`, `no-referrer` and a locked-down Permissions-Policy. With no `404.html`, Pages falls back to the app's `index.html`.

## Licence

GPL-3.0-or-later, because chessground and Stockfish are GPL-3; Stockfish's licence ships at `/engine/COPYING.txt`. Piece sets: see `public/pieces/LICENSES.md`. The puzzles come from the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0).
