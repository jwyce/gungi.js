import { describe, expect, it } from 'vitest';
import type { Move } from '../src/gungi/utils';
import {
	ADVANCED_POSITION,
	BEGINNER_POSITION,
	Gungi,
	INTERMEDIATE_POSITION,
	INTRO_POSITION,
} from '../src/gungi/gungi';

// White tactician on 6-5 next to a tower on 5-4 holding two enemy soldiers.
const TWO_SOLDIERS = '4m4/9/9/9/5|d:d|3/4|D:T|4/9/9/4M4 D2/- w 3 - 1';

const verbose = (g: Gungi, opts = {}) =>
	g.moves({ verbose: true, ...opts }) as Move[];

/** Small deterministic generator, so a failure can be replayed. */
function random(seed: number) {
	return () => {
		seed = (seed * 1664525 + 1013904223) >>> 0;
		return seed / 2 ** 32;
	};
}

describe('betraying one of several identical pieces', () => {
	it('gives every betrayal its own SAN', () => {
		const moves = verbose(new Gungi(TWO_SOLDIERS)).filter(
			(m) => m.type === 'betray'
		);
		expect(moves.map((m) => m.san)).toEqual([
			'謀(6-5-2)(5-4-3)返兵1',
			'謀(6-5-2)(5-4-3)返兵兵',
			'謀(6-5-2)(5-4-3)返兵2',
		]);
	});

	it('converts the piece the SAN names', () => {
		for (const tier of [1, 2]) {
			const g = new Gungi(TWO_SOLDIERS);
			g.move(`謀(6-5-2)(5-4-3)返兵${tier}`);
			expect(g.get('5-4')!.map((p) => p.color)).toEqual(
				tier === 1 ? ['w', 'b', 'w'] : ['b', 'w', 'w']
			);
		}
	});

	it('still replays the old ambiguous SAN as the bottom piece', () => {
		const g = new Gungi(TWO_SOLDIERS);
		g.move('謀(6-5-2)(5-4-3)返兵');
		expect(g.get('5-4')!.map((p) => p.color)).toEqual(['w', 'b', 'w']);
	});

	it('keeps the choice through a PGN round trip', () => {
		const g = new Gungi(TWO_SOLDIERS);
		g.move('謀(6-5-2)(5-4-3)返兵2');
		const copy = new Gungi(TWO_SOLDIERS);
		copy.loadPgn(g.pgn(), TWO_SOLDIERS);
		expect(copy.fen()).toBe(g.fen());
	});
});

describe('filtered moves', () => {
	it('offers no board moves during the draft', () => {
		const g = new Gungi(ADVANCED_POSITION);
		g.move('新帥(9-5-1)');
		g.move('新帥(1-5-1)');
		expect(g.moves({ square: '9-5' })).toEqual([]);
	});

	it('offers no drops for a piece that is not in hand', () => {
		const g = new Gungi(TWO_SOLDIERS);
		expect(g.moves({ arata: { type: '大', color: 'w', count: 1 } })).toEqual(
			[]
		);
	});
});

describe('any position reached by random play', () => {
	const starts = {
		INTRO_POSITION,
		BEGINNER_POSITION,
		INTERMEDIATE_POSITION,
		ADVANCED_POSITION,
		TWO_SOLDIERS,
	};

	for (const [name, start] of Object.entries(starts)) {
		it(`${name}: moves are unique, playable as objects, and consistent`, () => {
			for (let seed = 1; seed <= 2; seed++) {
				const next = random(seed);
				const g = new Gungi(start);
				for (let ply = 0; ply < 25 && !g.isGameOver(); ply++) {
					const before = g.fen();
					const moves = verbose(g);
					const sans = moves.map((m) => m.san);
					expect(new Set(sans).size).toBe(sans.length);

					const squares = new Set(
						g
							.board()
							.flat(2)
							.flatMap((p) => (p ? [p.square] : []))
					);
					const filtered = [
						...[...squares].flatMap((square) => verbose(g, { square })),
						...g.hand().flatMap((arata) => verbose(g, { arata })),
					].map((m) => m.san);
					expect(filtered.sort()).toEqual([...sans].sort());

					const move = moves[Math.floor(next() * moves.length)];
					// A move that went through JSON, as it would over a socket.
					g.move(JSON.parse(JSON.stringify(move)));
					expect(g.fen()).toBe(move.after);
					g.undo();
					expect(g.fen()).toBe(before);
					g.move(move.san);
					expect(g.fen()).toBe(move.after);
				}
				const copy = new Gungi(start);
				copy.loadPgn(g.pgn(), start);
				expect(copy.fen()).toBe(g.fen());
			}
		});
	}
});
