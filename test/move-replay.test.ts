import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Move } from '../src/gungi/utils';
import * as fenModule from '../src/gungi/fen';
import {
	ADVANCED_POSITION,
	BEGINNER_POSITION,
	FEN_CODES,
	Gungi,
	INTERMEDIATE_POSITION,
	INTRO_POSITION,
	MARSHAL,
	SQUARES,
} from '../src/gungi/gungi';

// The real implementation, wrapped to count how many positions are encoded.
vi.mock('../src/gungi/fen', async (importOriginal) => {
	const original = await importOriginal<typeof fenModule>();
	return { ...original, encodeFEN: vi.fn(original.encodeFEN) };
});

/** A recorded Advanced game (plies 1-70) with a random legal continuation. */
const GAME = `
1. 新帥(9-9-1)終 新帥(3-5-1) 新忍(2-4-1)終 2. 新馬(9-4-1) 新馬(3-7-1) 3. 帥(9-9-1)(8-9-1)
帥(3-5-1)(2-4-2)付 4. 新小(8-2-1) 新大(1-9-1) 5. 新兵(9-3-1) 新砦(3-8-1) 6. 新忍(9-2-1)
新馬(1-9-2)付 7. 新弓(8-6-1) 新弓(1-2-1) 8. 新馬(9-8-1) 新筒(2-9-1) 9. 新小(9-2-2)付
新謀(3-5-1) 10. 新槍(8-8-1) 新侍(3-6-1) 11. 新大(9-6-1) 新弓(1-6-1) 12. 新中(9-9-1)
新中(1-6-2)付 13. 新砲(8-5-1) 帥(2-4-2)(2-6-1) 14. 新筒(8-6-2)付 新槍(2-8-1) 15. 新弓(9-4-2)付
砦(3-8-1)(4-8-1) 16. 新砦(9-5-1) 砦(4-8-1)(4-7-1) 17. 中(9-9-1)(8-8-2)付 槍(2-8-1)(3-9-1) 18. 新兵(8-7-1)
新砲(4-8-1) 19. 新謀(8-3-1) 槍(3-9-1)(4-9-1) 20. 新忍(9-1-1) 新兵(2-7-1) 21. 新兵(8-3-2)付
新槍(1-5-1) 22. 筒(8-6-2)(5-6-1) 新槍(2-4-2)付 23. 新侍(5-9-1) 馬(3-7-1)(3-8-1) 24. 馬(9-8-1)(9-9-1)
新忍(3-8-2)付 25. 砲(8-5-1)(5-5-1) 新砦(4-6-1) 26. 新侍(9-3-2)付 侍(3-6-1)(4-5-1) 27. 新砦(7-4-1)
中(1-6-2)(2-7-2)付 28. 新兵(6-3-1) 砦(4-7-1)(4-6-2)付 29. 大(9-6-1)(9-7-1) 新兵(2-9-2)付 30. 弓(9-4-2)(7-4-2)付
槍(4-9-1)(5-8-1) 31. 砦(9-5-1)(9-6-1) 新小(3-6-1) 32. 新槍(5-1-1) 新兵(5-7-1) 33. 砦(9-6-1)(8-6-2)付
新兵(2-9-3)付 34. 小(8-2-1)(7-3-1) 新小(1-9-3)付 35. 砦(8-6-2)(7-6-1) 帥(2-6-1)(3-6-2)付 36. 中(8-8-2)(9-9-2)付
砦(4-6-2)(4-5-2)付 37. 新槍(9-9-3)付 小(1-9-3)(1-6-2)付 38. 弓(7-4-2)(9-4-2)付 新侍(2-5-1) 39. 弓(8-6-1)(6-7-1)
馬(1-9-2)(1-7-1) 40. 槍(9-9-3)(8-8-2)付 中(2-7-2)(3-7-1) 41. 小(7-3-1)(7-4-2)付 帥(3-6-2)(4-6-2)付 42. 侍(9-3-2)(8-4-1)
兵(2-9-3)(4-9-1) 43. 忍(9-1-1)(8-2-1) 砦(4-5-2)(4-3-1) 44. 小(7-4-2)(5-6-2)付 砲(4-8-1)(4-7-1) 45. 槍(8-8-2)(6-6-1)
兵(2-9-2)(4-9-2)付 46. 砲(5-5-1)(2-5-2)付 馬(1-7-1)(1-8-1) 47. 兵(6-3-1)(7-3-1) 小(1-6-2)(2-7-2)付 48. 忍(8-2-1)(9-3-2)付
小(3-6-1)(2-6-1) 49. 砦(7-4-1)(6-4-1) 小(2-7-2)(1-7-1) 50. 大(9-7-1)(9-8-1) 槍(5-8-1)(6-8-1) 51. 槍(5-1-1)(4-1-1)
槍(2-4-2)(3-3-1) 52. 小(9-2-2)(9-3-3)付 忍(3-8-2)(4-7-2)付 53. 槍(8-8-1)(7-8-1) 中(3-7-1)(5-9-2)付 54. 忍(9-2-1)(8-1-1)
`;

const TWINS = '4m4/9/9/3|d:d|5/4|W:T|4/9/9/9/4M4 D2/- w 3 - 1';
const DROP = '4m4/9/9/9/4|d:W|4/9/9/9/4M4 T1D1/- w 3 - 1';
const MIXED = '4m4/9/9/3|d:s|5/4|W:T|4/9/9/9/4M4 D1S1/- w 3 - 1';
const MELEE =
	'4m4/9/9/3|d:d||s:d||D:t|3/3|W:T||D:T||d:S|3/3|D:S||d:W||n:N|3/9/9/4M4 D4S2N2T2/d4s2n2t2 w 3 - 1';
const IN_CHECK =
	'3img3/1ra1N1as1/d1fw2f1d/4dw3/9/9/D1FWDWF1D/1SA3AR1/3GMI3 J2N2S1R1D1/j2n2s1r1d1 b 1 - 3';
const MIDGAME =
	'grjan2a1/k1dj|w:C|s3/1r2t1n2/|d:d|1|c:s||f:m|w1f1N/|W:i|1d|K:J|5/1nAN1F3/1N1F2D2/M1D2W|T:D|1S/|R:I|G3|R:A||D:S:J|2 -/- b 3 - 54';
const DRAFT_BOTH = '4m4/9/9/9/9/9/9/9/4M4 D2/d2 w 3 wb 2';
const DRAFT_WHITE = '4m4/9/9/9/9/9/9/9/4M4 D2/d1 w 3 w 2';
const DRAFT_BLACK = '4m4/9/9/9/9/9/9/9/4M4 D1/d2 b 3 b 2';
const LAST_PLACEMENT = '9/9/9/9/9/9/9/9/9 M1/m1 w 3 wb 1';
const MATE_IN_ONE = 'm8/9/1G7/9/9/9/9/9/G7M -/- w 3 - 1';
const STALEMATE_IN_ONE = '8m/9/7DD/8C/9/9/9/9/M8 -/- w 3 - 1';
const LAST_PIECE = 'm8/9/9/9/9/4d4/4M4/9/9 -/- w 3 - 1';
const MARSHAL_HANGS = '4m4/4G4/9/9/9/9/9/9/4M4 -/- w 3 - 1';

const verbose = (gungi: Gungi) => gungi.moves({ verbose: true }) as Move[];

const snapshot = (gungi: Gungi) => ({
	fen: gungi.fen(),
	board: gungi.board(),
	hand: gungi.hand(),
	rights: gungi.getDraftingRights(),
	history: gungi.history({ verbose: true }),
});

const digest = (value: unknown) =>
	createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

describe('move() plays exactly what moves() lists', () => {
	it.each(
		Object.entries({
			INTRO_POSITION,
			BEGINNER_POSITION,
			INTERMEDIATE_POSITION,
			ADVANCED_POSITION,
			TWINS,
			DROP,
			MIXED,
			MELEE,
			IN_CHECK,
			MIDGAME,
			DRAFT_BOTH,
			DRAFT_WHITE,
			DRAFT_BLACK,
			LAST_PLACEMENT,
			MATE_IN_ONE,
			STALEMATE_IN_ONE,
			LAST_PIECE,
			MARSHAL_HANGS,
		})
	)('from %s, as a SAN and as an object', (_, fen) => {
		const moves = verbose(new Gungi(fen));
		expect(moves.length).toBeGreaterThan(0);

		for (const move of moves) {
			const bySan = new Gungi(fen);
			const byObject = new Gungi(fen);
			const played = bySan.move(move.san);
			expect(byObject.move(structuredClone(move))).toStrictEqual(played);
			expect(snapshot(byObject), move.san).toStrictEqual(snapshot(bySan));

			// only the end-of-game mark can be new
			const ended = bySan.isDraw()
				? '='
				: bySan.isGameOver() && !move.san.endsWith('#')
					? '#'
					: '';
			expect(played).toStrictEqual({ ...move, san: move.san + ended });
		}
	});
});

describe('v3.6.0 behavior', () => {
	// recorded with 3.6.0, over every field of every move, in order
	it.each([
		['intro', INTRO_POSITION, 154, '9fb61ea29ef270a7'],
		['beginner', BEGINNER_POSITION, 187, '9da86193a226285c'],
		['intermediate', INTERMEDIATE_POSITION, 54, 'b0b1be8f384527bd'],
		['advanced', ADVANCED_POSITION, 54, '0512c600c5e11852'],
		['betrayals', MELEE, 232, 'f9409570aec9dd96'],
		['in check', IN_CHECK, 228, '28eb613bfae18ad9'],
		['midgame', MIDGAME, 90, '40bc58afe7b7a20d'],
	])('moves() is unchanged: %s', (_, fen, count, expected) => {
		const moves = verbose(new Gungi(fen));
		expect(moves).toHaveLength(count);
		expect(digest(moves)).toBe(expected);
	});

	it('loadPgn() yields the same history, board, hands and piece IDs', () => {
		const gungi = new Gungi();
		gungi.loadPgn(GAME);
		expect(gungi.history()).toHaveLength(108);
		expect(
			digest([gungi.history({ verbose: true }), gungi.board(), gungi.hand()])
		).toBe('28fde3d368cc1cc6');
	});
});

describe('endings', () => {
	const REPEAT = [
		'小(7-9-1)(7-8-1)',
		'兵(3-1-1)(4-1-1)',
		'小(7-8-1)(7-9-1)',
		'兵(4-1-1)(3-1-1)',
	];

	it.each([
		['checkmate', MATE_IN_ONE, ['大(3-8-1)(2-7-1)'], '#'],
		['stalemate', STALEMATE_IN_ONE, ['砲(4-1-1)(4-2-1)'], '#'],
		['marshal capture', MARSHAL_HANGS, ['大(2-5-1)取(1-5-1)'], '#'],
		['insufficient material', LAST_PIECE, ['帥(7-5-1)取(6-5-1)'], '='],
		[
			'fourfold repetition',
			'm8/9/8d/9/9/9/J8/9/M8 -/- w 3 - 1',
			[...REPEAT, ...REPEAT, ...REPEAT],
			'=',
		],
	])('%s marks the move and rejects any other', (_, fen, line, mark) => {
		const gungi = new Gungi(fen);
		line.slice(0, -1).forEach((san) => gungi.move(san));
		const before = snapshot(gungi);
		const last = verbose(gungi).find(
			(m) => m.san.replace('#', '') === line.at(-1)
		)!;

		for (const input of [last.san, structuredClone(last)]) {
			expect(gungi.move(input).san).toBe(line.at(-1) + mark);
			expect(gungi.isGameOver()).toBe(true);
			expect(gungi.moves()).toStrictEqual([]);

			// moves that would be legal if the game went on
			const over = snapshot(gungi);
			for (const p of gungi.board().flat(2)) {
				if (p?.color !== gungi.turn()) continue;
				const [rank, file] = p.square.split('-').map(Number);
				for (const to of [`${rank + 1}-${file}-1`, `${rank - 1}-${file}-1`]) {
					const from = `${p.square}-${p.tier}`;
					expect(() => gungi.move(`${p.type}(${from})(${to})`)).toThrow(
						'Illegal move'
					);
					expect(() =>
						gungi.move({ piece: p.type, from, to, type: 'route' })
					).toThrow('Illegal move');
				}
			}
			expect(snapshot(gungi)).toStrictEqual(over);

			// taking it back revives the game
			gungi.undo();
			expect(snapshot(gungi)).toStrictEqual(before);
			expect(gungi.isGameOver()).toBe(false);
			expect(gungi.moves().length).toBeGreaterThan(0);
		}
	});

	it('judges a newly loaded position on its own', () => {
		const gungi = new Gungi(MATE_IN_ONE);
		gungi.move('大(3-8-1)(2-7-1)');
		expect(gungi.isCheckmate()).toBe(true);
		gungi.load(INTRO_POSITION);
		expect(gungi.isCheckmate()).toBe(false);
		expect(gungi.moves()).toHaveLength(154);
	});
});

describe('illegal moves', () => {
	it.each([
		['empty input', INTRO_POSITION, ''],
		['no origin', INTRO_POSITION, '兵(6-1-1)'],
		['unfinished drop', INTRO_POSITION, '新'],
		['leading text', INTRO_POSITION, ' 兵(7-1-1)(6-1-1)'],
		['trailing text', INTRO_POSITION, '兵(7-1-1)(6-1-1)!'],
		['two end marks', INTRO_POSITION, '兵(7-1-1)(6-1-1)##'],
		['unreachable square', INTRO_POSITION, '兵(7-1-1)(5-1-1)'],
		['wrong tier of origin', INTRO_POSITION, '兵(7-1-2)(6-1-1)'],
		['wrong piece', INTRO_POSITION, '侍(7-1-1)(6-1-1)'],
		['empty origin', INTRO_POSITION, '兵(5-5-1)(4-5-1)'],
		['origin off the board', INTRO_POSITION, '兵(0-1-1)(1-1-1)'],
		['piece of the opponent', INTRO_POSITION, '兵(3-1-1)(4-1-1)'],
		['missing 付', TWINS, '謀(5-5-2)(4-6-3)'],
		['unknown tier', TWINS, '謀(5-5-2)(4-6-3)返兵3'],
		['piece not in hand', DROP, '新大(9-1-1)'],
		['drop beyond the front', INTRO_POSITION, '新兵(1-1-1)'],
		['drop on an enemy', INTRO_POSITION, '新兵(3-1-2)付'],
		['betrayal that cannot be paid', DROP.replace('D1', ''), '新謀(5-5-3)返兵'],
		['board move in the draft', DRAFT_BOTH, '帥(9-5-1)(8-5-1)'],
		['draft beyond three ranks', DRAFT_BOTH, '新兵(6-1-1)'],
		['終 outside the draft', INTRO_POSITION, '新兵(6-1-1)終'],
		['missing 終', LAST_PLACEMENT, '新帥(9-5-1)'],
	])('%s', (_, fen, san) => {
		const gungi = new Gungi(fen);
		const before = snapshot(gungi);
		expect(() => gungi.move(san)).toThrow(`Illegal move: ${san}`);
		expect(snapshot(gungi)).toStrictEqual(before);
		expect(gungi.undo()).toBeNull();
	});

	it('any identifying field of an object that does not match', () => {
		const move = verbose(new Gungi(INTRO_POSITION)).find(
			(m) => m.san === '兵(7-1-1)(6-1-1)'
		)!;
		const changes: Partial<Move>[] = [
			{ piece: '侍' },
			{ from: undefined },
			{ from: '' },
			{ from: '7-1' },
			{ from: '7-1-2' },
			{ from: '7-3-1' },
			{ from: '3-1-1' },
			{ to: '5-1-1' },
			{ type: 'capture' },
			{ type: 'arata' },
			{ draftFinished: true },
		];
		for (const change of changes) {
			const gungi = new Gungi(INTRO_POSITION);
			expect(
				() => gungi.move({ ...move, ...change }),
				JSON.stringify(change)
			).toThrow(`Illegal move: ${move.san}`);
			expect(gungi.history()).toStrictEqual([]);
		}
	});
});

describe('betrayal SANs without tiers', () => {
	it.each(['', '#', '='])('name the lowest match, marked %j', (mark) => {
		const bare = new Gungi(TWINS);
		const exact = new Gungi(TWINS);
		expect(bare.move('謀(5-5-2)(4-6-3)返兵' + mark)).toStrictEqual(
			exact.move('謀(5-5-2)(4-6-3)返兵1')
		);
		expect(snapshot(bare)).toStrictEqual(snapshot(exact));
	});

	it('work next to other enemy pieces', () => {
		for (const san of ['返兵', '返忍', '返兵忍']) {
			const gungi = new Gungi(MIXED);
			expect(gungi.move('謀(5-5-2)(4-6-3)' + san).san).toBe(
				'謀(5-5-2)(4-6-3)' + san
			);
		}
	});
});

describe('replay cost', () => {
	const encodeFEN = vi.mocked(fenModule.encodeFEN);
	beforeEach(() => {
		encodeFEN.mockClear();
	});

	// counted rather than timed, so that it can't be flaky
	it('encodes a constant number of positions per move', () => {
		const gungi = new Gungi();
		gungi.loadPgn(GAME);
		// the position after each move, and the resulting state's own FEN
		expect(encodeFEN.mock.calls.length).toBeLessThanOrEqual(2 * 108 + 1);
	});

	it('encodes no positions to list SANs', () => {
		const gungi = new Gungi(MELEE);
		gungi.fen();
		encodeFEN.mockClear();
		expect(gungi.moves()).toHaveLength(232);
		expect(encodeFEN).not.toHaveBeenCalled();
	});
});

describe('isolation from mutated public constants', () => {
	it('ignores FEN_CODES mutation both before and after warming the FEN cache', () => {
		const original = FEN_CODES[MARSHAL];
		const expectedFen = new Gungi().fen();
		try {
			const warmed = new Gungi();
			expect(warmed.fen()).toBe(expectedFen);

			FEN_CODES[MARSHAL] = 'd';

			const fresh = new Gungi();
			expect(fresh.fen()).toBe(expectedFen);
			expect(warmed.fen()).toBe(expectedFen);

			const move = fresh.moves({ verbose: true })[0];
			expect(fresh.move(move.san).after).toBe(move.after);
			expect(fresh.fen()).toBe(move.after);
		} finally {
			FEN_CODES[MARSHAL] = original;
		}
	});

	it('keeps moves() and move() consistent if callers mutate SQUARES', () => {
		const originalSquares = [...SQUARES];
		try {
			const probe = new Gungi();
			const boardMove = probe.moves({ verbose: true }).find((m) => m.from);
			expect(boardMove).toBeDefined();

			const sq = boardMove!.from!.slice(0, 3);
			SQUARES.splice(SQUARES.indexOf(sq), 1);

			const game = new Gungi();
			expect(game.moves()).toContain(boardMove!.san);
			expect(game.move(boardMove!).san).toBe(boardMove!.san);
		} finally {
			SQUARES.splice(0, SQUARES.length, ...originalSquares);
		}
	});
});
