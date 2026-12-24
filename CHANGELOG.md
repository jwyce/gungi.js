# gungi.js

## 3.6.1

### Patch Changes

- baf4125: Make `move()`, `loadPgn()` and `moves()` much faster. Rules, SANs, FENs and piece IDs are unchanged.

  - `move()` only generates the moves of the piece being played instead of every legal move in the position, so replaying a 108-ply Advanced game is roughly 15 to 30 times faster.
  - `moves()` reads the position once instead of parsing a FEN for every square and every move.
  - The search for a legal reply that decides checkmate and stalemate stops at the first one it finds, and runs once per position.

## 3.6.0

### Minor Changes

- 4b6dbf9: Fix the bugs found by formally verifying the engine, and settle the betrayal rule.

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

## 3.5.0

### Minor Changes

- 838214f: Score stalemate as a loss for the side to move instead of a draw.

  - `isDraw()` no longer returns true for stalemate; it now covers only fourfold repetition and insufficient material.
  - A move that delivers stalemate is suffixed with `#` instead of `=`.
  - `isStalemate()` and `isGameOver()` are unchanged. Callers that scored stalemate as a draw should score it as a loss for `turn()`.

### Patch Changes

- 04830b1: Block archer diagonal jumps on every square the straight line to the target crosses.

  - A tier-2/3 archer's diagonal jump to (±2,3) / (±3,4) is now also blocked by a higher tower on (±2,2) / (±3,3), the square diagonally behind the target. This applies to move generation and to check detection.

- cfbdf03: Fix 新謀 betrayal counting the dropped tactician itself toward the hand pieces needed to betray an enemy 謀.
- 31bf397: Stop offering tactician (謀) drop betrayal (`新謀…返`) during the draft phase, where players only place pieces.
- beb5ac9: Fix fourfold repetition comparing only the board.

  - `isFourfoldRepetition()` now compares the full position: the board, both hands and the side to move (the first three FEN fields). The same board with the other side to move, or with different hands, no longer counts as a repeat, so games are no longer drawn too early.

## 3.4.12

### Patch Changes

- 53f1152: Fix false checkmate when the checked side can capture the checking side's marshal.

  - `isCheckmate()` / `isStalemate()` now treat a move that captures the enemy marshal as an escape, since it ends the game.

## 3.4.11

### Patch Changes

- 8aae510: Allow tactician betrayal move generation when moving onto a friendly-topped tower with enemy pieces underneath.

  - Generate `謀(... )返X` for onboard tactician stacks with convertible enemy pieces below a friendly top piece.
  - Preserve existing arata betrayal behavior.
  - Add regression coverage for onboard betray generation and execution.

## 3.4.10

### Patch Changes

- 941567b: Fix tactician arata betrayal generation when stacking onto a friendly-topped tower.

  - Allow `新謀(... )返X` move generation for this niche arata case.
  - Apply betrayal conversion and hand consumption correctly for arata betrayal moves.
  - Add regression coverage for both white and black variants.

## 3.4.9

### Patch Changes

- 30ed821: Restrict leap-over behavior for jumping pieces to forward movement only.

  - Cannon, archer, and musketeer can no longer jump over blockers when moving sideways or backward.
  - Added movement regression tests that verify forward leaps remain legal and non-forward leaps are blocked.

## 3.4.8

### Patch Changes

- 1c85b94: Fix two core rules in move generation and draft flow.

  - End draft as soon as black selects `終`; white selecting `終` only ends white drafting rights.
  - Correct archer diagonals so a higher tower on either side wing blocks that full diagonal.

## 3.4.7

### Patch Changes

- 4d1554c: Fix draft phase softlock when player has only 1 piece left in hand

## 3.4.6

### Patch Changes

- cd851e5: Fix checkmate and stalemate detection to follow Gungi-specific rules

  - **Checkmate**: Now correctly detects when a player is in check AND has no move that would escape check. In Gungi, players CAN move while in check (unlike chess), but checkmate occurs when no move escapes.
  - **Stalemate**: Now correctly detects when a player is NOT in check but ALL possible moves would result in being in check. This is a draw condition.
  - **Insufficient Material**: Added detection for draw when only two non-adjacent marshals remain on the board (no other pieces in play or in hand).
  - **`isGameOver()`**: Updated to include stalemate and insufficient material as game-ending conditions alongside marshal capture, checkmate, and fourfold repetition.
  - **`isDraw()`**: Now returns true for stalemate, fourfold repetition, or insufficient material.

- cd851e5: Append "=" suffix to SAN notation for insufficient material draws

  Previously, the `move()` function only appended "=" for stalemate and fourfold repetition draws. Now it also appends "=" when a move results in insufficient material (only two non-adjacent marshals remaining).

## 3.4.5

### Patch Changes

- bf7a793: Fix checkmate and stalemate detection to follow Gungi-specific rules

  - **Checkmate**: Now correctly detects when a player is in check AND has no move that would escape check. In Gungi, players CAN move while in check (unlike chess), but checkmate occurs when no move escapes.
  - **Stalemate**: Now correctly detects when a player is NOT in check but ALL possible moves would result in being in check. This is a draw condition.
  - **Insufficient Material**: Added detection for draw when only two non-adjacent marshals remain on the board (no other pieces in play or in hand).
  - **`isGameOver()`**: Updated to include stalemate and insufficient material as game-ending conditions alongside marshal capture, checkmate, and fourfold repetition.
  - **`isDraw()`**: Now returns true for stalemate, fourfold repetition, or insufficient material.

## 3.4.4

### Patch Changes

- a5e7b1a: consistent last san notation (ensures # or =) on final move

## 3.4.3

### Patch Changes

- 66a2f4d: The fix adds arata detection to assignIdsWithPositionMatching - when stepping through moves without explicit move info

## 3.4.2

### Patch Changes

- 064b2fa: fix arata piece id assignment for accurate tracking (useful for animated presence)

## 3.4.1

### Patch Changes

- 1373374: loadPgn previously failed when parsing a pgn with comments

## 3.4.0

### Minor Changes

- 5d72347: add pgn comments

## 3.3.1

### Patch Changes

- ce21aae: fix fen null check, swap to falsy

## 3.3.0

### Minor Changes

- da96bcf: adds inCheck, checkmate, and stalemate detection

## 3.2.3

### Patch Changes

- aa2e600: 🆔 improved piece id tracking

## 3.2.2

### Patch Changes

- 3f91fdc: 🎯 optimize ID reassignment to minimize swaps

  Improves duplicate ID resolution by finding the closest available
  ID number instead of sequential assignment. This reduces unnecessary
  ID changes when pieces of the same type/color have duplicates.

  Key improvements:

  - Bidirectional search (±50 range) from original ID number
  - Stability-first sorting prioritizes board pieces over hand pieces
  - `ensureUniqueIdsLenient()` preserves existing IDs when possible

  Trade-offs:

  - Slightly more complex logic vs. simple sequential assignment
  - O(50) search per duplicate vs. O(1) sequential, but bounded
  - Better UX stability vs. marginal performance cost

## 3.2.1

### Patch Changes

- f8f09bd: 🔧 prevent duplicate piece IDs in state transitions

  Addresses race conditions in rapid `load()` calls where same piece
  type/color could receive identical IDs, breaking game state integrity.

  - `applyCanonicalToMissingIds` used flawed conflict detection
  - Arata moves assigned same ID to both board and hand pieces
  - Race conditions during rapid state transitions

  Fixed core ID assignment logic with `Set`-based conflict tracking
  rather than real-time array scanning. Balanced two requirements:

  **Stability**: Preserve IDs across close FEN states (critical for UX)
  **Uniqueness**: Ensure no duplicate IDs ever persist in system

  - `ensureUniqueIdsLenient()`: Minimal fixes, preserves stability
  - `ensureUniqueIds()`: Complete reassignment for canonical states
  - `checkForDuplicateIds()`: Detection without modification

  Arata moves now maintain hand piece ID stability while giving
  board pieces new IDs, eliminating the duplicate scenario without
  breaking expected behavior.

## 3.2.0

### Minor Changes

- 9e50c6e: 🆔 add stable piece ID tracking system

  Implements deterministic piece IDs to enable reliable piece tracking
  across moves without breaking the existing API.

  **State-based preservation over FEN parsing**: Initially used FEN strings
  to track previous state, but this caused ID corruption during moves.
  Switched to storing full `ParsedFEN` state with IDs to maintain stability.

  **Optional `id` field**: Added to `Piece` and `HandPiece` interfaces as
  optional to maintain backward compatibility. No existing code breaks.

  **Canonical assignment with move detection**: Uses position-based sorting
  for deterministic base IDs, then preserves moving piece identity through
  sophisticated move detection between game states.

  - **ID format**: `{color}-{pieceType}-{number}` (e.g., `w-兵-2`, `b-帥-1`)
  - **Move detection**: Analyzes board state changes to identify single moves
  - **Preservation logic**: Maintains IDs for non-moving pieces by position,
    assigns preserved ID to moving piece at destination
  - **Canonical fallback**: Complex state changes use position-based assignment

  **Memory**: Stores additional `#previousState` but enables perfect stability
  **Complexity**: Move detection adds logic but prevents ID drift entirely
  **Performance**: Minimal impact due to efficient piece matching algorithms

  The system provides deterministic, stable piece tracking while maintaining
  full API compatibility and adding comprehensive test coverage.

## 3.0.8

### Patch Changes

- 7c59cf7: technically a breaking change but fixes typo of constant BEGINNNER_POSTION to be BEGINNER_POSITION

## 3.0.7

### Patch Changes

- 4c8fe60: Marshals should not be able to stack in intro and beginner game modes

## 3.0.6

### Patch Changes

- 771f68b: load pgn was not filtering out empty moves when parsing pgn

## 3.0.5

### Patch Changes

- 818c674: prevent history for resetting when calling load(fen)

## 3.0.4

### Patch Changes

- c31dadc: when both players finished draft, arata range should be as far as your deepest piece into enemy territory. previously we were missing squares when checking if a piece of the same color is in the rank

## 3.0.3

### Patch Changes

- 177302d: fix square list order but actually this time

## 3.0.2

### Patch Changes

- 97d54b3: fix square list order

## 3.0.1

### Patch Changes

- dd87fbb: nothing's actually changing just bumping version

## 3.0.0

### Major Changes

- 4f5ced4: Overhaul everything, new logic, implement new offical rules
