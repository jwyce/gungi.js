import { Gungi, validateFen } from '../src/gungi/gungi.js';

let fen = '';
let expected = false;
let accepted = false;
let loaded = false;

function inspect(position: string, valid: boolean) {
	fen = position;
	expected = valid;
	accepted = validateFen(fen).ok;
	try {
		const game = new Gungi(fen);
		loaded = true;
		if (game.fen() !== fen) throw new Error('FEN did not round trip');
	} catch (error) {
		if (!(error instanceof Error && error.message.startsWith('Invalid FEN')))
			throw error;
	}
}

const board = '4m4/9/9/9/9/9/9/9/4M4';

export const hand = (pieces: 'D0' | 'D1D1' | 'D1S0' | 'D1') => {
	if (fen) return;
	inspect(board + ' ' + pieces + '/- w 3 - 1', pieces === 'D1');
};

export const tower = (tiers: ':D' | 'D:' | 'D::D' | 'dd:D' | 'M:D' | 'D:M') => {
	if (fen) return;
	inspect('4m4/9/9/9/9/9/9/9/4|' + tiers + '|4 -/- w 3 - 1', tiers === 'D:M');
};

export const draft = (
	turn: 'w' | 'b',
	rights: 'wb' | 'b',
	hands: 'D1/d1' | '-/d1' | 'D1/-'
) => {
	if (fen) return;
	const active = rights.includes(turn);
	const stocked = hands !== 'D1/-' && (rights === 'b' || hands !== '-/d1');
	inspect(
		board + ' ' + hands + ' ' + turn + ' 3 ' + rights + ' 1',
		active && stocked
	);
};

export const validationMatchesRules = () => accepted === expected;
export const constructorAgrees = () => loaded === accepted;
