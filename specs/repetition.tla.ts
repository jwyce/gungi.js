import { cycle } from './traces.js';

let ply = 0;
let restored = true;

export const advance = () => {
	if (ply < 12) ply++;
};

export const undo = () => {
	if (!ply) return;
	const result = cycle[ply].undo;
	ply--;
	restored =
		result.fen === cycle[ply].fen &&
		result.history === ply &&
		!result.repeated &&
		!result.over;
};

export const fourthVisitEndsPlay = () => {
	const state = cycle[ply];
	const key = state.fen.split(' ').slice(0, 3).join(' ');
	const visits = cycle
		.slice(0, ply + 1)
		.filter((row) => row.fen.split(' ').slice(0, 3).join(' ') === key).length;
	const fourth = visits === 4;
	return (
		fourth === (ply === 12) &&
		state.history === ply &&
		state.repeated === fourth &&
		state.draw === fourth &&
		state.over === fourth &&
		state.empty === fourth
	);
};

export const historyRestored = () => {
	const state = cycle[ply];
	return (
		restored &&
		state.replay.fen === state.fen &&
		state.replay.repeated === state.repeated &&
		state.replay.history === ply
	);
};

export const loadStartsFresh = () => {
	const fresh = cycle[ply].reload;
	return (
		fresh.fen === cycle[0].fen &&
		fresh.history === 0 &&
		!fresh.repeated &&
		!fresh.draw &&
		!fresh.over &&
		!fresh.empty
	);
};
