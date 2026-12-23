import { describe, expect, it, vi } from 'vitest';
import type { Move } from '../src/gungi/utils';
import {
	ADVANCED_POSITION,
	BEGINNER_POSITION,
	Gungi,
	INTERMEDIATE_POSITION,
	INTRO_POSITION,
} from '../src/gungi/gungi';
import * as pieceIds from '../src/gungi/piece-ids';

// The real implementation, wrapped so that a test can make it fail once.
vi.mock('../src/gungi/piece-ids', async (importOriginal) => {
	const original = await importOriginal<typeof pieceIds>();
	return {
		...original,
		assignPieceIdsWithState: vi.fn(original.assignPieceIdsWithState),
	};
});

const CAPTURE = '4m4/9/9/9/4d4/4D4/9/9/4M4 D1/- w 3 - 1';
const TAKE = '兵(6-5-1)取(5-5-1)';

describe('load()', () => {
	it('starts a new game', () => {
		const gungi = new Gungi(CAPTURE);
		gungi.move(TAKE);
		gungi.setComment('old');
		gungi.load(ADVANCED_POSITION);

		expect(gungi.fen()).toBe(ADVANCED_POSITION);
		expect(gungi.history()).toStrictEqual([]);
		expect(gungi.captured()).toStrictEqual([]);
		expect(gungi.getComments()).toStrictEqual([]);
		expect(gungi.pgn()).toBe('');
		expect(gungi.undo()).toBeNull();
		expect(gungi.fen()).toBe(ADVANCED_POSITION);
	});

	it('does not count positions of the previous game as repetitions', () => {
		const start = 'm8/9/8d/9/9/9/J8/9/M8 -/- w 3 - 1';
		const cycle = [
			'小(7-9-1)(7-8-1)',
			'兵(3-1-1)(4-1-1)',
			'小(7-8-1)(7-9-1)',
			'兵(4-1-1)(3-1-1)',
		];
		const gungi = new Gungi(start);
		for (let i = 0; i < 9; i++) gungi.move(cycle[i % 4]);
		gungi.load(start);

		expect(gungi.isFourfoldRepetition()).toBe(false);
		expect(gungi.isDraw()).toBe(false);
		expect(gungi.isGameOver()).toBe(false);
		expect(gungi.moves().length).toBeGreaterThan(0);

		// the new game still counts its own
		for (let i = 0; i < 11; i++) gungi.move(cycle[i % 4]);
		expect(gungi.isFourfoldRepetition()).toBe(false);
		gungi.move(cycle[3]);
		expect(gungi.isFourfoldRepetition()).toBe(true);
	});

	it('leaves the game alone when the FEN is invalid', () => {
		const gungi = new Gungi(CAPTURE);
		gungi.move(TAKE);
		gungi.setComment('kept');
		const fen = gungi.fen();

		expect(() => gungi.load('nonsense')).toThrow('Invalid FEN');
		expect(gungi.fen()).toBe(fen);
		expect(gungi.history()).toStrictEqual([TAKE]);
		expect(gungi.getComment()).toBe('kept');
	});
});

describe('returned values are detached', () => {
	const mutations: [string, (gungi: Gungi, played: Move) => void][] = [
		['board() piece', (g) => (g.board()[4][4][0]!.color = 'b')],
		['board() tower', (g) => g.board()[4][4].pop()],
		['board() rank', (g) => g.board().pop()],
		['get() piece', (g) => (g.get('5-5')![0].color = 'b')],
		['get() tower', (g) => g.get('5-5')!.pop()],
		['getTop()', (g) => (g.getTop('5-5')!.type = '帥')],
		['hand() piece', (g) => g.hand()[0].count++],
		['hand() list', (g) => g.hand().pop()],
		['hand(color)', (g) => g.hand('w')[0].count++],
		['getDraftingRights()', (g) => (g.getDraftingRights().w = true)],
		['verbose history list', (g) => g.history({ verbose: true }).pop()],
		[
			'verbose history move',
			(g) => ((g.history({ verbose: true })[0] as Move).san = 'altered'),
		],
		[
			'verbose history captured piece',
			(g) => {
				const [move] = g.history({ verbose: true }) as Move[];
				move.captured![0].color = 'w';
				move.captured!.push(move.captured![0]);
			},
		],
		[
			'move() result',
			(_, played) => {
				played.san = 'altered';
				played.before = 'altered';
				played.captured!.pop();
			},
		],
		[
			'moves()',
			(g) => {
				for (const m of g.moves({ verbose: true }) as Move[]) {
					m.san = m.after = 'altered';
					m.captured?.pop();
				}
			},
		],
	];

	it.each(mutations)('%s', (_, mutate) => {
		const read = (g: Gungi) => ({
			fen: g.fen(),
			board: g.board(),
			hand: g.hand(),
			rights: g.getDraftingRights(),
			history: g.history({ verbose: true }),
			captured: g.captured(),
			moves: g.moves({ verbose: true }),
			pgn: g.pgn(),
		});
		const gungi = new Gungi(CAPTURE);
		const played = gungi.move(TAKE);
		const before = structuredClone(read(gungi));

		mutate(gungi, played);

		expect(read(gungi)).toStrictEqual(before);
		expect(gungi.undo()?.san).toBe(TAKE);
		expect(gungi.fen()).toBe(CAPTURE);
	});

	it('moves passed to move() are not kept', () => {
		const gungi = new Gungi(CAPTURE);
		const move = (gungi.moves({ verbose: true }) as Move[]).find(
			(m) => m.san === TAKE
		)!;
		gungi.move(move);
		move.san = 'altered';
		move.captured!.pop();
		expect(gungi.history()).toStrictEqual([TAKE]);
		expect(gungi.captured()).toHaveLength(1);
	});
});

describe('move() that fails', () => {
	it('records nothing when the resulting state is rejected', () => {
		const gungi = new Gungi(CAPTURE);
		vi.mocked(pieceIds.assignPieceIdsWithState).mockImplementationOnce(() => {
			throw new Error('Invalid FEN: injected');
		});

		expect(() => gungi.move(TAKE)).toThrow('injected');
		expect(gungi.history()).toStrictEqual([]);
		expect(gungi.captured()).toStrictEqual([]);
		expect(gungi.fen()).toBe(CAPTURE);
		expect(gungi.undo()).toBeNull();

		gungi.move(TAKE);
		expect(gungi.history()).toStrictEqual([TAKE]);
	});

	it('records nothing when the move is illegal', () => {
		const gungi = new Gungi(CAPTURE);
		expect(() => gungi.move('大(1-1-1)(2-2-1)')).toThrow('Illegal move');
		expect(gungi.history()).toStrictEqual([]);
		expect(gungi.fen()).toBe(CAPTURE);
	});

	it('rolls back state and history if terminal evaluation throws after commit', () => {
		const gungi = new Gungi(CAPTURE);
		const beforeFen = gungi.fen();
		const beforeBoard = gungi.board();
		const beforeHand = gungi.hand();
		const originalCheckmate = gungi.isCheckmate.bind(gungi);
		let calls = 0;
		const spy = vi.spyOn(gungi, 'isCheckmate').mockImplementation(() => {
			calls += 1;
			if (calls === 2) {
				// First call is inside moves() -> isGameOver(); second is post-commit.
				expect(gungi.fen()).not.toBe(beforeFen);
				throw new Error('injected post-commit checkmate failure');
			}
			return originalCheckmate();
		});
		expect(() => gungi.move(TAKE)).toThrow(
			'injected post-commit checkmate failure'
		);
		expect(calls).toBe(2);
		spy.mockRestore();
		expect(gungi.fen()).toBe(beforeFen);
		expect(gungi.board()).toStrictEqual(beforeBoard);
		expect(gungi.hand()).toStrictEqual(beforeHand);
		expect(gungi.history()).toStrictEqual([]);
		expect(gungi.undo()).toBeNull();
	});

	it('rejects malformed delimiter-injected captured piece objects', () => {
		const fen = '4m4/9/9/3|d:d|5/4|W:T|4/9/9/9/4M4 D2/- w 3 - 1';
		const gungi = new Gungi(fen);
		const both = (gungi.moves({ verbose: true }) as Move[]).find(
			(m) => m.type === 'betray' && m.captured?.length === 2
		)!;
		const forged = {
			...both,
			captured: [
				{
					...both.captured![0],
					square: '4-6,1|兵,b,4-6',
					tier: 2,
				},
			],
		};
		expect(() => gungi.move(forged)).toThrow('Illegal move');
	});
});

describe('piece IDs', () => {
	const allIds = (gungi: Gungi) =>
		[...gungi.board().flat(2), ...gungi.hand()].flatMap((p) => p?.id ?? []);

	const positions = {
		0: INTRO_POSITION,
		1: BEGINNER_POSITION,
		2: INTERMEDIATE_POSITION,
		3: ADVANCED_POSITION,
	};
	const switches: [string, (gungi: Gungi, fen: string) => void][] = [
		['load()', (g, fen) => g.load(fen)],
		['loadPgn()', (g, fen) => g.loadPgn('', fen)],
	];

	it.each(switches)('%s uses the prefix of the new mode', (_, change) => {
		for (const from of Object.values(positions)) {
			for (const [mode, to] of Object.entries(positions)) {
				const gungi = new Gungi(from);
				change(gungi, to);
				const ids = allIds(gungi);
				expect(ids.length).toBeGreaterThan(0);
				expect(ids.every((id) => id.startsWith(`${mode}-`))).toBe(true);
				expect(ids).toStrictEqual(allIds(new Gungi(to)));
			}
		}
	});

	it('clear() and reset() use the prefix of the new mode', () => {
		const gungi = new Gungi(INTRO_POSITION);
		gungi.clear();
		expect(gungi.hand('w')[0].id).toBe('3-w-帥-1');
		expect(allIds(gungi)).toStrictEqual(allIds(new Gungi(ADVANCED_POSITION)));
		gungi.reset();
		expect(allIds(gungi)).toStrictEqual(allIds(new Gungi(INTRO_POSITION)));
	});

	it.each([
		['4m4/9/9/9/9/9/9/9/4M4 D2/- w 3 - 1', '新兵(9-1-1)'],
		['4m4/9/9/9/9/9/9/9/4M4 D1/- w 3 - 1', '新兵(9-1-1)'],
		['4m4/9/9/3|d:d|5/4|W:T|4/9/9/9/4M4 D3/- w 3 - 1', '謀(5-5-2)(4-6-3)返兵2'],
		['4m4/9/9/9/4|d:W|4/9/9/9/4M4 T2D2/- w 3 - 1', '新謀(5-5-3)返兵'],
		[CAPTURE, TAKE],
	])('undo() restores every ID (%s %s)', (fen, san) => {
		const gungi = new Gungi(fen);
		const before = { board: gungi.board(), hand: gungi.hand() };
		// repeated, since IDs used to drift further each time
		for (let i = 0; i < 3; i++) {
			gungi.move(san);
			gungi.undo();
			expect({ board: gungi.board(), hand: gungi.hand() }).toStrictEqual(
				before
			);
		}
	});

	it.each([
		['4m4/9/9/3|d:d|5/4|W:T|4/9/9/9/4M4 D2/- w 3 - 1', '謀(5-5-2)(4-6-3)返兵2'],
		['4m4/9/9/9/4|d:W|4/9/9/9/4M4 T2D2/- w 3 - 1', '新謀(5-5-3)返兵'],
		['4m4/9/9/9/4|d:D|4/9/9/9/4M4 T2D2/- w 3 - 1', '新謀(5-5-3)返兵'],
	])(
		'assigns identical IDs for betrayal via move() and same-mode load(after) (%s)',
		(fen, san) => {
			const viaMove = new Gungi(fen);
			const played = viaMove.move(san);

			const viaLoad = new Gungi(fen);
			viaLoad.load(played.after);

			expect(viaMove.board()).toStrictEqual(viaLoad.board());
			expect(viaMove.hand()).toStrictEqual(viaLoad.hand());
		}
	);
});
