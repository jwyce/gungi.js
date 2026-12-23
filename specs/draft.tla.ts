import { drafts, roots } from './traces.js';

let index = -1;
let transition = true;

export const start = (mode: 2 | 3) => {
	if (index !== -1) return;
	index = roots[mode - 2];
	const state = drafts[index];
	transition =
		state.turn === 'w' &&
		!!state.white &&
		!!state.black &&
		state.w === 4 &&
		state.b === 4;
};

export const place = (finish: boolean) => {
	if (index < 0) return;
	const current = drafts[index];
	const next = current.next[finish ? 1 : 0];
	if (next < 0) return;
	const child = drafts[next];
	const white = current.turn === 'w';
	// White may yield to Black. Black finishing always ends the draft.
	const solo = !white && !current.white && !finish;
	transition =
		child.white === (current.white && !finish) &&
		child.black === (current.black && (white || !finish)) &&
		child.turn === (white || solo ? 'b' : 'w') &&
		child.number === current.number + (!white && !solo ? 1 : 0) &&
		child.w === current.w - (white ? 1 : 0) &&
		child.b === current.b - (white ? 0 : 1);
	index = next;
};

export const undo = () => {
	if (index < 0 || drafts[index].parent < 0) return;
	transition = drafts[index].restored;
	index = drafts[index].parent;
};

export const turnAndRights = () => transition;

export const legalChoices = () => {
	if (index < 0) return true;
	const state = drafts[index];
	if (!state.white && !state.black)
		return state.turn === 'w' && state.next.every((i) => i < 0);
	const count = state.turn === 'w' ? state.w : state.b;
	return (
		!!(state.turn === 'w' ? state.white : state.black) &&
		!state.over &&
		state.placements &&
		count > 0 &&
		state.next[1] >= 0 &&
		(count === 1 ? state.next[0] < 0 : state.next[0] >= 0 && state.paired)
	);
};
