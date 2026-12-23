---
'gungi.js': minor
---

Fix the bugs found by formally verifying the engine, and settle the betrayal rule.

**Rules**

- A tactician (謀) can only betray a tower if the player holds a matching piece for **every** enemy piece in it. They may still convert only some of them. Before, each piece type was checked on its own, so a tower of 兵 and 忍 could be betrayed with only a 兵 in hand. Recorded games with such a move no longer replay past it.

**Behavior changes to check when upgrading**

- `load()` starts a new game: it clears the history, captures, comments and repetition count. If you used it to show an earlier position of the current game, keep your own copy of `history({ verbose: true })` or use a second `Gungi` instance for the preview.
- `board()`, `get()`, `getTop()`, `hand()`, `getDraftingRights()`, `history({ verbose: true })` and `move()` return copies. Changing them no longer changes the game, and two calls no longer return the same reference.
- `validateFen()` rejects positions that can't occur: hand counts of zero, a piece listed twice in a hand, empty tower tiers, a marshal under another piece, a draft where the player to move can't draft, and a drafting player with an empty hand.

**Moves**

- If a tower holds identical enemy pieces and only some are betrayed, the SAN names their tiers (`謀(5-5-2)(4-6-3)返兵2`). Before, both choices had the same SAN and `move()` always converted the lower piece. All other SANs are unchanged, and old SANs without a tier still replay as the lower piece.
- `move()` compares move objects by value, so moves from `moves({ verbose: true })` and copies of them are accepted for every type of move.
- `moves({ square })` returns nothing during the draft, and `moves({ arata })` returns nothing for a piece that isn't in hand.
- `move()` leaves the game untouched if it throws, and the "Illegal move" error describes a rejected move object instead of printing `[object Object]`.

**PGN and piece IDs**

- Comments survive `pgn()` and `loadPgn()` exactly as written. Text such as `score 3.5` used to lose its numbers.
- Piece IDs are reassigned when the setup mode changes, and `undo()` restores the exact IDs from before the move.
