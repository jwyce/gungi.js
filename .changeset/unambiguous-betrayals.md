---
'gungi.js': minor
---

Make every move unambiguous, so a player always gets the move they picked.

- When a tactician can betray one of two identical enemy pieces in a tower, the SAN now names the piece's tier (`謀(6-5-2)(5-4-3)返兵2`). Before, both choices had the same SAN and `move()` always converted the lower piece. SANs of all other moves are unchanged, and old games that used the ambiguous form replay as they did before.
- `move()` compares move objects by value, so an arata or betrayal that was copied or sent over a network is accepted.
- `moves({ square })` returns nothing during the draft, where players only place pieces.
- `moves({ arata })` returns nothing for a piece that isn't in hand.
- The "Illegal move" error for a move object shows its SAN instead of `[object Object]`.
