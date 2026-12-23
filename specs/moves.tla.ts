import type { Move } from '../src/gungi/utils';
import { Gungi, validateFen } from '../src/gungi/gungi.js';

const capture = '4m4/9/9/9/4d4/4D4/9/9/4M4 -/- w 3 - 1';
const twins = '4m4/9/9/3|d:d|5/4|W:T|4/9/9/9/4M4 D2/- w 3 - 1';
const draft = '4m4/9/9/9/9/9/9/9/4M4 D2/d1 w 3 wb 2';

const examples = {
	route: [capture, '帥(9-5-1)(9-4-1)'],
	capture: [capture, '兵(6-5-1)取(5-5-1)'],
	stack: [twins, '謀(5-5-2)(4-6-3)付'],
	both: [twins, '謀(5-5-2)(4-6-3)返兵兵'],
	partial: [twins, '謀(5-5-2)(4-6-3)返兵2'],
	drop: ['4m4/9/9/9/4|d:W|4/9/9/9/4M4 T1D1/- w 3 - 1', '新謀(5-5-3)返兵'],
	placement: [draft, '新兵(9-1-1)'],
	finish: [draft, '新兵(9-1-1)終'],
};
let scenario = '';
let matches = true;
let restored = true;
let rejected = true;
let subset = true;
let available = true;

export const submit = (
	kind:
		| 'route'
		| 'capture'
		| 'stack'
		| 'both'
		| 'partial'
		| 'drop'
		| 'placement'
		| 'finish',
	json: boolean
) => {
	if (scenario) return;
	scenario = kind + (json ? ' JSON' : ' original');
	const [fen, san] = examples[kind];
	const game = new Gungi(fen);
	const move = (game.moves({ verbose: true }) as Move[]).find(
		(m) => m.san === san
	)!;
	const input = json ? JSON.parse(JSON.stringify(move)) : move;
	const result = game.move(input);
	matches =
		result.san === san &&
		game.fen() === move.after &&
		validateFen(move.after).ok;
	restored =
		game.undo()?.san === san && game.fen() === fen && !game.history().length;
};

export const forge = () => {
	if (scenario) return;
	scenario = 'forged capture';
	const game = new Gungi(twins);
	const both = (game.moves({ verbose: true }) as Move[]).find(
		(m) => m.san === examples.both[1]
	)!;
	// One malformed square would serialize as two captures with a delimiter join.
	const captured = [
		{ ...both.captured![0], square: '4-6,1|兵,b,4-6', tier: 2 },
	];
	rejected = false;
	try {
		game.move({ ...both, captured });
	} catch (error) {
		if (!(error instanceof Error && error.message.startsWith('Illegal move')))
			throw error;
		rejected = game.fen() === twins && game.undo() === null;
	}
};

export const filter = (phase: 'draft' | 'solo' | 'play') => {
	if (scenario) return;
	scenario = phase;
	const solo = phase === 'solo';
	const game = new Gungi(
		solo
			? draft.replace('w 3 wb', 'b 3 b')
			: phase === 'play'
				? draft.replace('wb', '-')
				: draft
	);
	const all = game.moves() as string[];
	const board = game.moves({ square: solo ? '1-5' : '9-5' }) as string[];
	const held = game.moves({ arata: game.hand(game.turn())[0] }) as string[];
	const absent = game.moves({
		arata: { color: game.turn(), type: '謀', count: 1 },
	}) as string[];
	const opponent = game.moves({
		arata: game.hand(solo ? 'w' : 'b')[0],
	}) as string[];
	subset = [...board, ...held, ...absent, ...opponent].every((san) =>
		all.includes(san)
	);
	// These positions have exactly one marshal and one hand type per side.
	available =
		(phase === 'play' ? board.length > 0 : board.length === 0) &&
		held.length > 0 &&
		absent.length === 0 &&
		opponent.length === 0 &&
		[...board, ...held].sort().join(' ') === all.sort().join(' ');
};

export const objectIdentifiesMove = () => matches && restored;
export const forgedCaptureRejected = () => rejected;
export const filtersPartitionMoves = () => subset && available;
