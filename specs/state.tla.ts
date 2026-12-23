import type { Move } from '../src/gungi/utils';
import {
	ADVANCED_POSITION,
	Gungi,
	INTRO_POSITION,
} from '../src/gungi/gungi.js';

const capture = '4m4/9/9/9/4d4/4D4/9/9/4M4 D1/- w 3 - 1';
const take = '兵(6-5-1)取(5-5-1)';
const snapshot = (g: Gungi) =>
	JSON.stringify([
		g.fen(),
		g.board().flat(2).filter(Boolean),
		g.hand(),
		g.getDraftingRights(),
		g.history({ verbose: true }),
		g.captured(),
		g.getComments(),
	]);

let action = '';
let isolated = true;
let reset = true;
let preserved = true;
let atomic = true;
let ids = true;

export const mutateCopies = () => {
	if (action) return;
	action = 'mutate';
	const g = new Gungi(capture);
	const played = g.move(take);
	g.setComment('old');
	const before = snapshot(g);
	g.board()[4][4][0]!.color = 'b';
	g.get('5-5')!.pop();
	g.getTop('5-5')!.type = '帥';
	g.hand('w')[0].count++;
	g.hand().pop();
	const rights = g.getDraftingRights() as Record<string, boolean>;
	rights.w = true;
	g.history().pop();
	const history = g.history({ verbose: true }) as Move[];
	history[0].captured![0].color = 'w';
	history.pop();
	played.san = 'changed';
	g.captured()[0].count++;
	g.getComments()[0].comment = 'changed';
	isolated =
		snapshot(g) === before && g.undo()?.san === take && g.fen() === capture;
};

export const replace = (via: 'load' | 'loadPgn' | 'clear') => {
	if (action) return;
	action = via;
	const g = new Gungi(capture);
	g.move(take);
	g.setComment('discard');
	if (via === 'load') g.load(ADVANCED_POSITION);
	else if (via === 'loadPgn') g.loadPgn('', ADVANCED_POSITION);
	else g.clear();
	reset =
		g.fen() === ADVANCED_POSITION &&
		!g.history().length &&
		!g.captured().length &&
		!g.getComments().length &&
		!g.pgn() &&
		g.undo() === null;
};

export const switchMode = (via: 'load' | 'loadPgn' | 'clear' | 'reset') => {
	if (action) return;
	action = 'mode ' + via;
	const g = new Gungi(INTRO_POSITION);
	if (via === 'load') g.load(ADVANCED_POSITION);
	else if (via === 'loadPgn') g.loadPgn('', ADVANCED_POSITION);
	else g.clear();
	if (via === 'reset') g.reset();
	const prefix = via === 'reset' ? '0-' : '3-';
	const pieces = [...g.board().flat(2), ...g.hand()].filter((p) => p !== null);
	ids = pieces.length > 0 && pieces.every((p) => p.id?.startsWith(prefix));
};

export const dropUndo = (count: 1 | 2) => {
	if (action) return;
	action = 'drop ' + count;
	const g = new Gungi('4m4/9/9/9/9/9/9/9/4M4 D' + count + '/- w 3 - 1');
	const before = snapshot(g);
	g.move('新兵(9-1-1)');
	ids = !!g.undo() && snapshot(g) === before;
};

export const comment = (text: 'good' | 'score 3.5' | 'move  2...') => {
	if (action) return;
	action = text;
	const fen = '9/9/9/9/9/9/9/9/9 M1/m1 w 3 wb 1';
	const g = new Gungi(fen);
	g.move('新帥(9-5-1)終');
	g.setComment(text);
	const after = g.fen();
	g.loadPgn(g.pgn({ withComments: true }), fen);
	preserved = g.fen() === after && g.getComment() === text;
};

export const failAfterCommit = () => {
	if (action) return;
	action = 'rollback';
	const g = new Gungi(capture);
	const before = snapshot(g);
	const original = g.isCheckmate;
	// Allow the legal-move query, but fail once the board has changed.
	g.isCheckmate = () => {
		if (g.fen() !== capture) throw new Error('post-commit');
		return false;
	};
	atomic = false;
	try {
		g.move(take);
	} catch (error) {
		if (!(error instanceof Error && error.message === 'post-commit'))
			throw error;
		atomic = snapshot(g) === before && g.undo() === null;
	}
	g.isCheckmate = original;
};

export const gettersDetached = () => isolated;
export const newGameIsClean = () => reset;
export const commentsSurvivePgn = () => preserved;
export const idsFollowPosition = () => ids;
export const moveRollsBack = () => atomic;
