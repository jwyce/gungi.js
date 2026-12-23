// Extract bounded transition graphs from the current engine in Node. Replaying
// every prefix in the checker would repeat thousands of move generations.
import type { Color, Move } from '../src/gungi/utils';
import { Gungi } from '../src/gungi/gungi.js';

const count = (game: Gungi, color: Color) =>
	game.hand(color).reduce((sum, p) => sum + p.count, 0);

function draftState(game: Gungi, parent: number, moves: Move[]) {
	const regular = moves.filter((m) => !m.draftFinished);
	const finish = moves.filter((m) => m.draftFinished);
	return {
		parent,
		turn: game.turn(),
		white: game.getDraftingRights('w'),
		black: game.getDraftingRights('b'),
		w: count(game, 'w'),
		b: count(game, 'b'),
		number: game.moveNumber(),
		over: game.isGameOver(),
		placements: moves.every(
			(m) =>
				m.type === 'arata' &&
				m.color === game.turn() &&
				!m.captured?.length &&
				m.san.endsWith('終') === !!m.draftFinished
		),
		paired:
			regular.length === finish.length &&
			regular.every((m) => finish.some((f) => f.san === m.san + '終')),
		next: [-1, -1],
		restored: true,
	};
}

export const drafts: ReturnType<typeof draftState>[] = [];

// One representative square per choice. Explore both finishing and continuing
// on every turn, through exhaustion of M1D3 on either side.
function visit(game: Gungi, parent = -1): number {
	const index = drafts.length;
	const moves = game.inDraft() ? (game.moves({ verbose: true }) as Move[]) : [];
	const state = draftState(game, parent, moves);
	drafts.push(state);
	if (!game.inDraft()) return index;
	const before = game.fen();
	if (game.history().length >= 8) throw new Error('Draft exceeded both hands');
	for (const finish of [false, true]) {
		const move = moves.find((m) => !!m.draftFinished === finish);
		if (!move) continue;
		game.move(move.san);
		const child = visit(game, index);
		state.next[Number(finish)] = child;
		drafts[child].restored =
			game.undo()?.before === before && game.fen() === before;
	}
	return index;
}

export const roots = [2, 3].map((mode) =>
	visit(new Gungi('9/9/9/9/9/9/9/9/9 M1D3/m1d3 w ' + mode + ' wb 1'))
);

const start = 'm8/9/8d/9/9/9/J8/9/M8 -/- w 3 - 1';
const loop = [
	'小(7-9-1)(7-8-1)',
	'兵(3-1-1)(4-1-1)',
	'小(7-8-1)(7-9-1)',
	'兵(4-1-1)(3-1-1)',
];

function observe(game: Gungi) {
	return {
		fen: game.fen(),
		history: game.history().length,
		repeated: game.isFourfoldRepetition(),
		draw: game.isDraw(),
		over: game.isGameOver(),
		empty: game.moves().length === 0,
	};
}

const game = new Gungi(start);
export const cycle = Array.from({ length: 13 }, (_, ply) => {
	if (ply) game.move(loop[(ply - 1) % 4]);
	const copy = new Gungi();
	copy.loadPgn(game.pgn(), start);
	const replay = observe(copy);
	copy.load(start);
	return {
		...observe(game),
		replay,
		reload: observe(copy),
		undo: observe(game),
	};
});
for (let ply = 12; ply > 0; ply--) {
	game.undo();
	cycle[ply].undo = observe(game);
}
