# Roadmap

Blunderless helps a player under about 1500 stop losing to the same mistakes. One loop, in fifteen minutes a day: import your games, let Stockfish and Knox find what costs you, practise exactly that, and see whether your real games improve.

## Principles

- **Local-first.** No accounts, no backend, no API keys. Knox's coaching is rule-based and runs on the device.
- **Your games steer everything.** Puzzles, the daily plan and the Climb follow what your reviewed games say.
- **Habits over theory.** Below 1500 the wins come from not hanging pieces, seeing tactics and finishing won games, so those come first.

## Next

1. **Your own repertoire.** Import a PGN or build lines in Explore; store them beside the bundled ones with stable line ids.
2. **Free Stuff from your own games.** Mix positions from your reviewed games into the blunder-check drill.
3. **Move-level scheduling.** Schedule the specific move you keep missing, not the whole line.
4. **More endgames on spaced repetition.** Thirty to fifty must-know positions.
5. **Automatic backups** to a file through the File System Access API, so the backup nudge can go away.
6. **A command palette** to jump to an opening, a game or the next task.

## Not planned

- Accounts, sync, leagues or social features: they need a backend and don't make one player better.
- An LLM chat coach: Knox stays local and free.
- Opening explorer statistics: the Lichess explorer now needs a login token, which a no-backend app can't hold.
