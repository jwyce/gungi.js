import { describe, expect, it } from 'vitest';
import type { HandPiece, Move } from '../src/gungi/utils';
import {
	ADVANCED_POSITION,
	BEGINNER_POSITION,
	Gungi,
	INTERMEDIATE_POSITION,
	INTRO_POSITION,
	SQUARES,
	validateFen,
} from '../src/gungi/gungi';

const LAST_PLACEMENT = '9/9/9/9/9/9/9/9/9 M1/m1 w 3 wb 1';
const CAPTURE = '4m4/9/9/9/4d4/4D4/9/9/4M4 -/- w 3 - 1';
const TWINS = '4m4/9/9/3|d:d|5/4|W:T|4/9/9/9/4M4 D2/- w 3 - 1';
const DROP = '4m4/9/9/9/4|d:W|4/9/9/9/4M4 T1D1/- w 3 - 1';
const DRAFT = '4m4/9/9/9/9/9/9/9/4M4 D1/d1 w 3 wb 2';
// Tacticians on both sides next to towers they can betray, and full hands.
const MELEE =
	'4m4/9/9/3|d:d||s:d||D:t|3/3|W:T||D:T||d:S|3/3|D:S||d:W||n:N|3/9/9/4M4 D4S2N2T2/d4s2n2t2 w 3 - 1';

const verbose = (
	gungi: Gungi,
	filter: { square?: string; arata?: HandPiece } = {}
) => gungi.moves({ ...filter, verbose: true }) as Move[];

const sansOf = (moves: Move[]) => moves.map((m) => m.san);

const copies: [string, (m: Move) => Move][] = [
	['original', (m) => m],
	['structuredClone', (m) => structuredClone(m)],
	['JSON', (m) => JSON.parse(JSON.stringify(m))],
];

describe('move(object)', () => {
	it.each([
		['route', CAPTURE, '帥(9-5-1)(9-4-1)'],
		['capture', CAPTURE, '兵(6-5-1)取(5-5-1)'],
		['tsuke', TWINS, '謀(5-5-2)(4-6-3)付'],
		['arata', TWINS, '新兵(9-1-1)'],
		['onboard betrayal', TWINS, '謀(5-5-2)(4-6-3)返兵兵'],
		['partial betrayal, tier 1', TWINS, '謀(5-5-2)(4-6-3)返兵1'],
		['partial betrayal, tier 2', TWINS, '謀(5-5-2)(4-6-3)返兵2'],
		['arata betrayal', DROP, '新謀(5-5-3)返兵'],
		['draft placement', DRAFT.replace('D1/', 'D2/'), '新兵(9-1-1)'],
		['final draft placement', LAST_PLACEMENT, '新帥(7-1-1)終'],
	])('accepts a %s and its copies', (_, fen, san) => {
		const move = verbose(new Gungi(fen)).find((m) => m.san === san)!;
		expect(move).toBeDefined();
		for (const [name, copy] of copies) {
			const played = new Gungi(fen).move(copy(move));
			expect(played.after, name).toBe(move.after);
		}
	});

	it('ignores the order and IDs of captured pieces', () => {
		const move = verbose(new Gungi(TWINS)).find((m) =>
			m.san.endsWith('返兵兵')
		)!;
		const captured = move
			.captured!.map((p) => ({ ...p, id: 'whatever' }))
			.reverse();
		expect(new Gungi(TWINS).move({ ...move, captured }).after).toBe(move.after);
	});

	it('needs nothing but the fields that identify the move', () => {
		const gungi = new Gungi(INTRO_POSITION);
		gungi.move({ piece: '兵', from: '7-1-1', to: '6-1-1', type: 'route' });
		expect(gungi.history()).toStrictEqual(['兵(7-1-1)(6-1-1)']);
	});

	it('rejects captured pieces that do not match', () => {
		const move = verbose(new Gungi(CAPTURE)).find((m) => m.captured?.length)!;
		const piece = move.captured![0];
		for (const captured of [
			undefined,
			[],
			[piece, piece],
			[{ ...piece, tier: 2 }],
			[{ ...piece, type: '忍' as const }],
			[{ ...piece, color: 'w' as const }],
			[{ ...piece, square: '5-4' }],
		]) {
			expect(() => new Gungi(CAPTURE).move({ ...move, captured })).toThrow(
				`Illegal move: ${move.san}`
			);
		}
	});

	it('distinguishes finishing the draft from continuing it', () => {
		const fen = DRAFT.replace('D1/', 'D2/');
		const [on, done] = verbose(new Gungi(fen)).filter((m) => m.to === '9-1-1');
		expect(new Gungi(fen).move(structuredClone(on)).after).toBe(on.after);
		expect(new Gungi(fen).move(structuredClone(done)).after).toBe(done.after);
		expect(on.after).not.toBe(done.after);
	});
});

describe('filtered moves', () => {
	it('offers no board moves during the draft', () => {
		expect(new Gungi(DRAFT).moves({ square: '9-5' })).toStrictEqual([]);

		const gungi = new Gungi(ADVANCED_POSITION);
		gungi.move('新帥(9-5-1)終');
		gungi.move('新帥(1-5-1)');
		// black drafts alone
		expect(gungi.moves({ square: '1-5' })).toStrictEqual([]);
	});

	it('offers board moves once the draft is over', () => {
		const gungi = new Gungi(DRAFT.replace('wb', '-'));
		expect(gungi.moves({ square: '9-5' })).toHaveLength(5);
	});

	it('offers no drops for a piece that is not in hand', () => {
		const gungi = new Gungi(DROP);
		const drops = (type: HandPiece['type'], color: HandPiece['color']) =>
			gungi.moves({ arata: { type, color, count: 1 } });
		expect(drops('大', 'w')).toStrictEqual([]);
		expect(drops('兵', 'b')).toStrictEqual([]);
		expect(drops('兵', 'w').length).toBeGreaterThan(0);
	});

	it('offers no drops for a stale hand piece', () => {
		const gungi = new Gungi(DROP);
		const soldier = gungi.hand('w').find((hp) => hp.type === '兵')!;
		gungi.move('新兵(9-1-1)');
		gungi.move('帥(1-5-1)(1-4-1)');
		expect(gungi.moves({ arata: soldier })).toStrictEqual([]);
	});

	it("offers no drops for the opponent's hand", () => {
		const gungi = new Gungi(BEGINNER_POSITION);
		expect(gungi.moves({ arata: gungi.hand('b')[0] })).toStrictEqual([]);
	});
});

describe('every generated move', () => {
	it.each([LAST_PLACEMENT, CAPTURE, TWINS, DROP, DRAFT, MELEE, INTRO_POSITION])(
		'reproduces its own `after` from %s',
		(fen) => {
			for (const move of verbose(new Gungi(fen))) {
				for (const input of [move.san, structuredClone(move)]) {
					const gungi = new Gungi(fen);
					gungi.move(input);
					expect(gungi.fen(), move.san).toBe(move.after);
					gungi.undo();
					expect(gungi.fen(), move.san).toBe(fen);
				}
			}
		}
	);
});

/** Deterministic, so that a failure can be replayed from its seed. */
function random(seed: number) {
	return () => {
		seed = (seed * 1664525 + 1013904223) >>> 0;
		return seed / 2 ** 32;
	};
}

const snapshot = (gungi: Gungi) => ({
	fen: gungi.fen(),
	board: gungi.board(),
	hand: gungi.hand(),
	rights: gungi.getDraftingRights(),
	history: gungi.history({ verbose: true }),
});

// Raise for a deeper run, e.g. `RANDOM_GAMES=20 pnpm test`.
const GAMES = Number(process.env.RANDOM_GAMES ?? 1);

describe('random games', () => {
	const starts = {
		INTRO_POSITION,
		BEGINNER_POSITION,
		INTERMEDIATE_POSITION,
		ADVANCED_POSITION,
		MELEE,
	};

	it.each(Object.entries(starts))('hold the invariants from %s', (_, start) => {
		for (let seed = 1; seed <= GAMES; seed++) {
			const next = random(seed);
			const pick = <T>(items: T[]) => items[Math.floor(next() * items.length)];
			const gungi = new Gungi(start);
			const trail: ReturnType<typeof snapshot>[] = [];

			for (let ply = 0; ply < 16 && !gungi.isGameOver(); ply++) {
				const at = `seed ${seed}, ply ${ply}, ${gungi.fen()}`;
				const moves = verbose(gungi);
				const sans = sansOf(moves);

				// SANs are unique, and legal moves lead to valid positions
				expect(new Set(sans).size, at).toBe(sans.length);
				for (const m of moves) expect(validateFen(m.after).ok, at).toBe(true);

				// the filters partition the full list
				const filtered = [
					...SQUARES.flatMap((square) => verbose(gungi, { square })),
					...gungi.hand().flatMap((arata) => verbose(gungi, { arata })),
				];
				expect(sansOf(filtered).sort(), at).toStrictEqual([...sans].sort());

				// prefer betrayals, which random play would rarely reach
				const betrayals = moves.filter((m) => m.san.includes('返'));
				const move = pick(betrayals.length && next() < 0.5 ? betrayals : moves);

				// it works the same as a SAN and as a deserialized object, and
				// undoing it restores everything
				const before = snapshot(gungi);
				gungi.move(move.san);
				expect(gungi.fen(), `${at}, ${move.san}`).toBe(move.after);
				gungi.undo();
				expect(snapshot(gungi), `${at}, ${move.san}`).toStrictEqual(before);

				trail.push(before);
				gungi.move(JSON.parse(JSON.stringify(move)));
				expect(gungi.fen(), `${at}, ${move.san}`).toBe(move.after);
				gungi.setComment(`ply ${ply}.  {move ${ply}...`);
			}

			const copy = new Gungi();
			copy.loadPgn(gungi.pgn({ withComments: true }), start);
			expect(copy.fen()).toBe(gungi.fen());
			expect(copy.history()).toStrictEqual(gungi.history());
			expect(copy.getComments()).toStrictEqual(gungi.getComments());

			for (const before of trail.reverse()) {
				gungi.undo();
				expect(snapshot(gungi)).toStrictEqual(before);
			}
			expect(gungi.undo()).toBeNull();
		}
	});
});
