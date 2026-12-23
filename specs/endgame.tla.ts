import { Gungi } from '../src/gungi/gungi.js';

const positions = {
	mate: '8m/7|D:G||D:G|/9/9/9/9/9/9/M8 -/- b 3 - 1',
	stalemate: '8m/9/7DD/8C/9/9/9/9/M8 -/- w 3 - 1',
	bare: 'm8/9/9/9/9/9/9/9/8M -/- w 3 - 1',
	adjacent: 'mM7/9/9/9/9/9/9/9/9 -/- w 3 - 1',
	reserve: '4m4/9/9/9/9/9/9/9/4M4 D1/- w 3 - 1',
	escape: '8m/7|D:G||D:G|/9/9/9/9/9/8d/8M -/- b 3 - 1',
};

let position = '';
let check = false;
let mate = false;
let stale = false;
let insufficient = false;
let draw = false;
let over = false;
let empty = false;
let marked = false;
let canCapture = false;

function observe(g: Gungi) {
	check = g.inCheck();
	mate = g.isCheckmate();
	stale = g.isStalemate();
	insufficient = g.isInsufficientMaterial();
	draw = g.isDraw();
	over = g.isGameOver();
	empty = !g.moves().length;
}

const escape = '兵(8-1-1)取(9-1-1)#';

export const inspect = (
	kind: 'mate' | 'stalemate' | 'bare' | 'adjacent' | 'reserve' | 'escape'
) => {
	if (position) return;
	position = kind;
	const game = new Gungi(positions[kind]);
	if (kind === 'stalemate')
		marked = game.move('砲(4-1-1)(4-2-1)').san.endsWith('#');
	if (kind === 'escape') {
		canCapture = (game.moves() as string[]).includes(escape);
	}
	observe(game);
};

// Capturing the opposing marshal ends the game even while under attack.
export const captureMarshal = () => {
	if (position !== 'escape') return;
	const game = new Gungi(positions.escape);
	game.move(escape);
	position = 'captured';
	observe(game);
};

export const checksAndEscapes = () =>
	check === ['mate', 'adjacent', 'escape'].includes(position) &&
	(position !== 'escape' || canCapture) &&
	mate === (position === 'mate');
export const stalemateLoses = () =>
	stale === (position === 'stalemate') && marked === stale;
export const materialDraw = () =>
	insufficient === (position === 'bare') && draw === insufficient;
export const terminalHasNoMoves = () =>
	empty === over && over === (mate || stale || draw || position === 'captured');
