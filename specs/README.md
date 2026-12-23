# Bounded engine verification

Run `pnpm verify:tla` from the project root. No release build is required.
The runner discovers every `*.tla.ts` here, bundles the current engine with
tsup, and runs TLA-ts with one worker per spec. It omits terminal styling
because the checker cannot initialize picocolors. Scratch files live in
`node_modules/.cache` and are removed after the run.

The models cover finite domains. A passing run verifies the explored states,
not every Gungi position. The betrayal, endgame, FEN, moves, and state specs
call the engine directly in the checker. Their action parameters enumerate
cases, and their invariants check the resulting observations.

Two models explore graphs extracted by `traces.ts` from the same source on
each run. The draft model branches on continuing or finishing at every turn
in modes 2 and 3, with a marshal and three soldiers per side. It follows one
placement per choice and checks the available placements at each node. The
repetition model follows three cycles of a four-ply line, including undo,
PGN replay, and a fresh load at each prefix.

Keep finite action parameter domains explicit. The runner fails on skipped
exports, parse errors, checker errors, and searches that never leave the
initial state. On failure it prints the checker output and counterexample.
