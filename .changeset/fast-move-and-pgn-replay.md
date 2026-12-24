---
'gungi.js': patch
---

Make `move()`, `loadPgn()` and `moves()` much faster. Rules, SANs, FENs and piece IDs are unchanged.

- `move()` only generates the moves of the piece being played instead of every legal move in the position, so replaying a 108-ply Advanced game is roughly 15 to 30 times faster.
- `moves()` reads the position once instead of parsing a FEN for every square and every move.
- The search for a legal reply that decides checkmate and stalemate stops at the first one it finds, and runs once per position.
