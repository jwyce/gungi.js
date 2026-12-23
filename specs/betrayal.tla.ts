import type { Move } from '../src/gungi/utils';
import { Gungi } from '../src/gungi/gungi.js';

let position = '';
let offered = '';
let expected = '';
let selected = '';
let replayed = false;
let spent = false;
let sameIds = false;
let restored = false;

// Option A requires enough replacements for every enemy in the tower.
// Once eligible, each nonempty subset is legal.
export const onboard = (
	tower: 'd:d' | 'd:s' | 'd:W' | 't:W',
	hand: '-' | 'D1' | 'D2' | 'D1S1' | 'T1'
) => {
	if (position) return;
	position =
		'4m4/9/9/3|' + tower + '|5/4|W:T|4/9/9/9/4M4 ' + hand + '/- w 3 - 1';
	const moves = new Gungi(position).moves({ square: '5-5' }) as string[];
	offered = moves
		.filter((s) => s.includes('返'))
		.map((s) => s.split('返')[1])
		.sort()
		.join(',');
	if (tower === 'd:d' && hand === 'D2') expected = '兵1,兵2,兵兵';
	if (tower === 'd:s' && hand === 'D1S1') expected = '兵,兵忍,忍';
	if (tower === 'd:W' && hand.startsWith('D')) expected = '兵';
	if (tower === 't:W' && hand === 'T1') expected = '謀';
};

// The tactician being dropped is no longer available for conversion.
export const arata = (tower: 'd:W' | 't:W', hand: 'T1' | 'T1D1' | 'T2') => {
	if (position) return;
	position = '4m4/9/9/9/4|' + tower + '|4/9/9/9/4M4 ' + hand + '/- w 3 - 1';
	const moves = new Gungi(position).moves({
		arata: { type: '謀', color: 'w', count: 1 },
	}) as string[];
	offered = moves.filter((s) => s.includes('返')).join(',');
	if (tower === 'd:W' && hand === 'T1D1') expected = '新謀(5-5-3)返兵';
	if (tower === 't:W' && hand === 'T2') expected = '新謀(5-5-3)返謀';
};

export const wholeTowerCovered = () => offered === expected;

const pieces = (g: Gungi) =>
	JSON.stringify([g.board().flat(2).filter(Boolean), g.hand()]);

// Compare the move path to same-mode load(after), which infers ID changes
// without a move. Also verify the tiers that neither path should touch.
export const play = (
	choice: '兵1' | '兵2' | '兵兵' | 'legacy' | 'dropWarrior' | 'dropSoldier'
) => {
	if (position) return;
	selected = choice;
	const drop = choice.startsWith('drop');
	const square = drop ? '5-5' : '4-6';
	position = drop
		? '4m4/9/9/9/4|d:' +
			(choice === 'dropWarrior' ? 'W' : 'D') +
			'|4/9/9/9/4M4 T2D2/- w 3 - 1'
		: '4m4/9/9/3|d:d|5/4|W:T|4/9/9/9/4M4 D2/- w 3 - 1';
	const g = new Gungi(position);
	const before = pieces(g);
	const tower = g.get(square)!;
	const prefix = '謀(5-5-2)(4-6-3)返';
	const san = drop
		? '新謀(5-5-3)返兵'
		: prefix + (choice === 'legacy' ? '兵1' : choice);
	const generated = (g.moves({ verbose: true }) as Move[]).find(
		(m) => m.san === san
	)!;
	const move = g.move(choice === 'legacy' ? prefix + '兵' : generated.san);
	const after = g.get(square)!;
	const tiers = choice === '兵兵' ? '12' : choice === '兵2' ? '2' : '1';
	const colors =
		drop || choice === '兵兵' ? 'www' : choice === '兵2' ? 'bww' : 'wbw';
	replayed =
		move.san === san &&
		move.after === generated.after &&
		g.fen() === generated.after &&
		move.captured?.map((p) => p.tier).join('') === tiers &&
		after.map((p) => p.color).join('') === colors;
	// A partial betrayal pays only for the converted tier. Arata also pays
	// for the tactician that was placed.
	const hand = g.fen().split(' ')[1];
	spent = hand === (drop ? 'T1D1/-' : choice === '兵兵' ? '-/-' : 'D1/-');
	const loaded = new Gungi(position);
	loaded.load(move.after);
	sameIds =
		pieces(g) === pieces(loaded) &&
		tower.every(
			(p, i) =>
				!!p.id && (tiers.includes(String(p.tier)) || p.id === after[i].id)
		);
	g.undo();
	restored = g.fen() === position && pieces(g) === before;
};

export const sanNamesExactTiers = () => !selected || replayed;
export const onlyConvertedPiecesSpent = () => !selected || spent;
export const unchangedTiersKeepIds = () => !selected || sameIds;
export const undoRestoresIds = () => !selected || restored;
