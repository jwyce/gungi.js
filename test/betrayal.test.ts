import { describe, expect, it } from 'vitest';
import type { Move } from '../src/gungi/utils';
import { Gungi } from '../src/gungi/gungi';

/** White tactician on top of a warrior on 5-5, next to `tower` on 4-6. */
const onboard = (tower: string, hand: string) =>
	`4m4/9/9/3|${tower}|5/4|W:T|4/9/9/9/4M4 ${hand}/- w 3 - 1`;

/** `tower` on 5-5, for a tactician dropped from hand. */
const arata = (tower: string, hand: string) =>
	`4m4/9/9/9/4|${tower}|4/9/9/9/4M4 ${hand}/- w 3 - 1`;

const betrayals = (fen: string) =>
	(new Gungi(fen).moves({ verbose: true }) as Move[]).filter((m) =>
		m.san.includes('返')
	);

const suffixes = (fen: string) =>
	betrayals(fen).map((m) => m.san.slice(m.san.indexOf('返')));

const colors = (gungi: Gungi, square: string) =>
	gungi
		.get(square)
		?.map((p) => p.color)
		.join('');

describe('Whole-tower betrayal eligibility', () => {
	it.each([
		['d:d', '-', []],
		['d:d', 'D1', []],
		['d:d', 'D2', ['返兵1', '返兵兵', '返兵2']],
		['d:d', 'D3', ['返兵1', '返兵兵', '返兵2']],
		['d:s', 'D1', []],
		['d:s', 'S1', []],
		['d:s', 'D2', []],
		['d:s', 'D1S1', ['返兵', '返兵忍', '返忍']],
		['d:W', '-', []],
		['d:W', 'D1', ['返兵']],
		['W:d', 'D1', ['返兵']],
		['t:W', '-', []],
		['t:W', 'T1', ['返謀']],
		['W:W', 'D1', []],
	])('onboard 謀 onto %s holding %s', (tower, hand, expected) => {
		expect(suffixes(onboard(tower, hand))).toStrictEqual(expected);
	});

	it.each([
		['d:W', 'T1', []],
		['d:W', 'T1D1', ['返兵']],
		['t:W', 'T1', []],
		['t:W', 'T2', ['返謀']],
	])('arata 謀 onto %s holding %s', (tower, hand, expected) => {
		expect(suffixes(arata(tower, hand))).toStrictEqual(expected);
	});

	it('applies to a single enemy piece', () => {
		const fen = (hand: string) =>
			`4m4/9/9/3d5/4|W:T|4/9/9/9/4M4 ${hand}/- w 3 - 1`;
		expect(suffixes(fen('-'))).toStrictEqual([]);
		expect(suffixes(fen('D1'))).toStrictEqual(['返兵']);
	});

	it('applies to black', () => {
		const fen = (hand: string) =>
			`4m4/9/9/9/4|w:t|4/3|D:S|5/9/9/4M4 -/${hand} b 3 - 1`;
		expect(suffixes(fen('d1'))).toStrictEqual([]);
		expect(suffixes(fen('d1s1'))).toStrictEqual(['返兵', '返兵忍', '返忍']);
	});

	it("does not count the opponent's hand", () => {
		const fen = '4m4/9/9/3|d:d|5/4|W:T|4/9/9/9/4M4 D1/d4 w 3 - 1';
		expect(suffixes(fen)).toStrictEqual([]);
	});

	it('still allows stacking without a betrayal, and capturing', () => {
		const sans = new Gungi(onboard('d:s', 'D1')).moves();
		expect(sans).toContain('謀(5-5-2)(4-6-3)付');
		expect(sans).toContain('謀(5-5-2)取(4-6-1)');
	});

	it('only spends the pieces that were converted', () => {
		const gungi = new Gungi(onboard('d:s', 'D1S1'));
		gungi.move('謀(5-5-2)(4-6-3)返忍');
		expect(colors(gungi, '4-6')).toBe('bww');
		expect(gungi.fen().split(' ')[1]).toBe('D1/-');
	});
});

describe('Partial betrayal of identical pieces', () => {
	const twins = onboard('d:d', 'D2');

	it.each([
		['返兵1', 'wbw', 'D1/-'],
		['返兵2', 'bww', 'D1/-'],
		['返兵兵', 'www', '-/-'],
	])('%s converts the pieces it names', (suffix, tower, hand) => {
		const gungi = new Gungi(twins);
		gungi.move(`謀(5-5-2)(4-6-3)${suffix}`);
		expect(colors(gungi, '4-6')).toBe(tower);
		expect(gungi.fen().split(' ')[1]).toBe(hand);
	});

	it('names the exact tiers in `captured`', () => {
		expect(
			betrayals(twins).map((m) => m.captured?.map((p) => p.tier))
		).toStrictEqual([[1], [1, 2], [2]]);
	});

	it('leaves the tier out when only one piece could be meant', () => {
		// the friendly soldier is not a candidate for betrayal
		expect(suffixes(onboard('d:D', 'D1'))).toStrictEqual(['返兵']);
	});

	it('replays a SAN without a tier as the lowest match', () => {
		const gungi = new Gungi(twins);
		const move = gungi.move('謀(5-5-2)(4-6-3)返兵');
		expect(colors(gungi, '4-6')).toBe('wbw');
		expect(move.san).toBe('謀(5-5-2)(4-6-3)返兵1');
	});

	it('replays a PGN without tiers, with or without an end-of-game mark', () => {
		for (const mark of ['', '#', '=']) {
			const gungi = new Gungi();
			gungi.loadPgn(`1. 謀(5-5-2)(4-6-3)返兵${mark}`, twins);
			expect(colors(gungi, '4-6')).toBe('wbw');
		}
	});

	it('rejects a tier that does not exist', () => {
		const gungi = new Gungi(twins);
		expect(() => gungi.move('謀(5-5-2)(4-6-3)返兵3')).toThrow('Illegal move');
		expect(() => gungi.move('謀(5-5-2)(4-6-3)返忍')).toThrow('Illegal move');
	});

	it.each(['返兵1', '返兵2', '返兵兵'])(
		'keeps %s through a PGN round trip',
		(suffix) => {
			const gungi = new Gungi(twins);
			gungi.move(`謀(5-5-2)(4-6-3)${suffix}`);
			const copy = new Gungi();
			copy.loadPgn(gungi.pgn(), twins);
			expect(copy.fen()).toBe(gungi.fen());
		}
	);

	it('can be reached from the standard start', () => {
		const line =
			'新帥(9-5-1) 新帥(1-5-1) 新兵(9-9-1) 新兵(1-9-1) 新兵(8-9-1) 新兵(2-9-1) 新侍(7-5-1) 新兵(3-6-1)終 侍(7-5-1)(6-5-1) 兵(3-6-1)(4-6-1) 侍(6-5-1)(5-5-1) 新兵(4-6-2)付 新謀(5-5-2)付 帥(1-5-1)(1-4-1)';
		const gungi = new Gungi();
		gungi.loadPgn(line);
		gungi.move('謀(5-5-2)(4-6-3)返兵2');
		expect(colors(gungi, '4-6')).toBe('bww');
	});
});
