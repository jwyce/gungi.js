import type { ParsedFEN } from './fen';
import type { Board, Color, HandPiece, Move, Piece, PieceType } from './utils';
import { encodeFEN } from './fen';
import {
	get,
	getTop,
	piece as pieceType,
	topAt,
	towerAt,
	updateHand,
} from './utils';

/**
 * A legal move without the positions around it. Encoding the resulting FEN is
 * the expensive part of a move, so it's left to `completeMove` for the moves
 * that are actually returned or played.
 */
export type Candidate = Omit<Move, 'before' | 'after'>;

type Coordinates = [rank: number, file: number];

const LEAP_PIECES: PieceType[] = [
	pieceType.cannon,
	pieceType.musketeer,
	pieceType.archer,
];

export const dirs = [
	[-1, 1],
	[-1, 0],
	[-1, -1],
	[0, 1],
	[0, -1],
	[1, 1],
	[1, 0],
	[1, -1],
];

export const pieceProbes: Record<PieceType, (number[] | number)[]> = {
	帥: [1, 1, 1, 1, 1, 1, 1, 1],
	大: [1, Infinity, 1, Infinity, Infinity, 1, Infinity, 1],
	中: [Infinity, 1, Infinity, 1, 1, Infinity, 1, Infinity],
	小: [1, 1, 1, 1, 1, 0, 1, 0],
	侍: [1, 1, 1, 0, 0, 0, 1, 0],
	槍: [1, [1, 2], 1, 0, 0, 0, 1, 0],
	馬: [0, [1, 2], 0, 1, 1, 0, [1, 2], 0],
	忍: [[1, 2], 0, [1, 2], 0, 0, [1, 2], 0, [1, 2]],
	砦: [0, 1, 0, 1, 1, 1, 0, 1],
	兵: [0, 1, 0, 0, 0, 0, 1, 0],
	砲: [0, 3, 0, 1, 1, 0, 1, 0],
	弓: [2, 2, 2, 0, 0, 0, 1, 0],
	筒: [0, 2, 0, 0, 0, 1, 0, 1],
	謀: [1, 0, 1, 0, 0, 0, 1, 0],
};

function getAvailableSquares(
	dir: [number, number],
	start: Coordinates,
	origin: Coordinates,
	originPiece: Piece,
	length: number,
	board: Board
) {
	const [y, x] = start;
	const [py, px] = origin;
	const [dy, dx] = dir;
	const isDiagonalArcher =
		originPiece.type === pieceType.archer &&
		Math.abs(dy) === 1 &&
		Math.abs(dx) === 1;

	if (isDiagonalArcher) {
		const wing = topAt(py + dy, px + dx, board);
		if (wing && wing.tier > originPiece.tier) {
			return [];
		}
	}

	const availableSquares: Coordinates[] = [];

	// first probe in the reverse direction until origin is reached to see if there are any pieces in the way
	const reverse = { x, y };
	const side = originPiece.color === 'b' ? -1 : 1;
	while (reverse.x !== px || reverse.y !== py) {
		reverse.x -= dx;
		reverse.y -= dy;
		const piece = topAt(reverse.y, reverse.x, board);
		if (piece && piece.tier > originPiece.tier) {
			return [];
		}

		if (reverse.y + side === py && reverse.x === px) break;
	}

	// then probe in the forward direction to see if there are any pieces in the way
	const forward = { x, y };
	let step = 0;
	while (step < length) {
		if (forward.x < 1 || forward.x > 9 || forward.y < 1 || forward.y > 9) break;

		// the straight line to a diagonal archer target also crosses the square
		// diagonally behind it, e.g. (±2,2) on the way to (±2,3)
		if (isDiagonalArcher) {
			const crossed = topAt(forward.y - dy, forward.x, board);
			if (crossed && crossed.tier > originPiece.tier) break;
		}

		const piece = topAt(forward.y, forward.x, board);
		if (piece && piece.tier > originPiece.tier) break;

		availableSquares.push([forward.y, forward.x]);

		if (piece) {
			if (!LEAP_PIECES.includes(originPiece.type)) break;

			const movingForward = originPiece.color === 'w' ? dy < 0 : dy > 0;
			if (!movingForward) break;
		}

		forward.x += dx;
		forward.y += dy;
		step++;
	}

	return availableSquares;
}

/** Every square that `piece`, on top of the tower at `origin`, can reach. */
function getReachableSquares(piece: Piece, origin: Coordinates, board: Board) {
	const [py, px] = origin;

	return pieceProbes[piece.type].flatMap((probe, i) => {
		const pval = typeof probe === 'number' ? probe : probe[0];
		const pcarry = typeof probe === 'number' ? 1 : probe[1];
		if (pval < 1) return [];

		let [dy, dx] = dirs[i];
		if (piece.color === 'b') {
			dy *= -1;
			dx *= -1;
		}

		const start: Coordinates =
			pval === Infinity ? [py + dy, px + dx] : [py + pval * dy, px + dx];
		const length = pval === Infinity ? Infinity : piece.tier + pcarry - 1;

		return getAvailableSquares([dy, dx], start, origin, piece, length, board);
	});
}

export function generateMovesForSquare(
	square: string,
	{ board, turn, mode, hand }: ParsedFEN
): Candidate[] {
	const piece = getTop(square, board);
	if (!piece || turn !== piece.color) return [];

	const [py, px] = square.split('-').map(Number);
	const maxTier = mode === 'advanced' ? 3 : 2;
	const marshalCanStack = ['advanced', 'intermediate'].includes(mode);

	const acc: Candidate[] = [];
	for (const [rank, file] of getReachableSquares(piece, [py, px], board)) {
		const s = `${rank}-${file}`;
		const t = towerAt(rank, file, board);
		const p = t?.at(-1);

		if (!p || !t) {
			acc.push(createCandidate(piece, `${s}-1`, 'route'));
		} else {
			// tsuke
			if (p.tier < maxTier && p.type !== pieceType.marshal) {
				if (piece.type !== pieceType.marshal || marshalCanStack) {
					acc.push(createCandidate(piece, `${s}-${p.tier + 1}`, 'tsuke'));
				}

				// betrayal
				if (
					piece.type === pieceType.tactician &&
					t.some((towerPiece) => towerPiece.color !== piece.color)
				) {
					const combos = getBetrayalCombos(t, hand, piece.color);
					acc.push(
						...combos.map((combo) =>
							createCandidate(piece, `${s}-${p.tier + 1}`, 'betray', combo, {
								tower: t,
							})
						)
					);
				}
			}

			// capture
			if (p.color !== piece.color) {
				const newTier = t.filter((p) => p.color === piece.color).length + 1;
				const captured = t.filter((p) => p.color !== piece.color);
				acc.push(
					createCandidate(piece, `${s}-${newTier}`, 'capture', captured)
				);
			}
		}
	}

	return acc;
}

export function generateArata(
	piece: HandPiece,
	{ board, turn, mode, hand, drafting }: ParsedFEN
): Candidate[] {
	if (!piece || turn !== piece.color) return [];
	const isMarshalPlaced = !hand.some(
		(p) => p.type === pieceType.marshal && p.color === piece.color
	);
	if (!isMarshalPlaced && piece.type !== pieceType.marshal) return [];

	const isDraft = drafting.b || drafting.w;
	const maxTier = mode === 'advanced' ? 3 : 2;
	let ranks: number[] = [];
	let maybe: number[] = [];

	// if in draft can only place within your first 3 ranks, otherwise can placed as far as your deepest piece
	if (isDraft) {
		ranks = piece.color === 'w' ? [7, 8, 9] : [1, 2, 3];
	} else {
		const start = piece.color === 'b' ? 1 : 9;
		const end = piece.color === 'b' ? 9 : 1;
		const step = piece.color === 'b' ? 1 : -1;
		for (
			let rank = start;
			piece.color === 'b' ? rank <= end : rank >= end;
			rank += step
		) {
			// the tower's top piece decides who holds it
			if (board[rank - 1].some((t) => t.at(-1)?.color === piece.color)) {
				ranks.push(...maybe, rank);
				maybe = [];
			} else {
				maybe.push(rank);
			}
		}
	}

	const squares = ranks.flatMap((rank) =>
		Array.from({ length: 9 }, (_, i) => `${rank}-${i + 1}`)
	);

	// the dropped tactician leaves the hand before betrayal is paid for
	const handAfterDrop = hand.map((h) =>
		h.type === piece.type && h.color === piece.color
			? { ...h, count: h.count - 1 }
			: h
	);
	const playerHandCount = hand
		.filter((h) => h.color === piece.color)
		.reduce((sum, h) => sum + h.count, 0);
	const isLastPiece = playerHandCount === 1;

	return squares.reduce((acc, s) => {
		const tower = get(s, board);
		const p = tower?.at(-1);
		const arata = {
			type: piece.type,
			color: piece.color,
			square: s,
			tier: 0,
		};

		// you can arata an empty square or a tower with your own piece on top
		if (
			!p ||
			(p.color === arata.color &&
				p.tier < maxTier &&
				p.type !== pieceType.marshal)
		) {
			const t = (p?.tier ?? 0) + 1;
			// betrayal is a main-game action; the draft only places pieces
			const betrayalCombos =
				piece.type === pieceType.tactician && tower && !isDraft
					? getBetrayalCombos(tower, handAfterDrop, piece.color)
					: [];

			if (drafting[piece.color]) {
				// If only 1 piece left, must end draft - no option to continue
				if (!isLastPiece) {
					acc.push(createCandidate(arata, `${s}-${t}`, 'arata'));
				}
				acc.push(
					createCandidate(arata, `${s}-${t}`, 'arata', [], {
						draftFinished: true,
					})
				);
			} else {
				acc.push(createCandidate(arata, `${s}-${t}`, 'arata'));
				acc.push(
					...betrayalCombos.map((combo) =>
						createCandidate(arata, `${s}-${t}`, 'arata', combo, { tower })
					)
				);
			}
		}

		return acc;
	}, [] as Candidate[]);
}

/**
 * Names the betrayed pieces. If an identical enemy piece in the tower is left
 * alone, the type doesn't say which one was picked, so its tier is added: 返兵2.
 */
function betrayedPieces(betrayed: Piece[], tower: Piece[] = []) {
	const countTwins = (pieces: Piece[], p: Piece) =>
		pieces.filter((o) => o.type === p.type && o.color === p.color).length;

	return betrayed
		.map((p) =>
			countTwins(tower, p) > countTwins(betrayed, p)
				? `${p.type}${p.tier}`
				: p.type
		)
		.join('');
}

function createCandidate(
	piece: Piece,
	to: string,
	type: Move['type'],
	captured?: Piece[],
	{ draftFinished, tower }: { draftFinished?: boolean; tower?: Piece[] } = {}
): Candidate {
	const from = piece.tier !== 0 ? `(${piece.square}-${piece.tier})` : '';
	const toTier = +(to.split('-').at(-1) ?? 0);
	const arata = type === 'arata' ? '新' : '';
	const capture = type === 'capture' ? '取' : '';
	const tsuke =
		type === 'tsuke' || (toTier !== 1 && toTier - piece.tier > 0) ? '付' : '';
	const betray =
		type === 'betray' || (type === 'arata' && captured && captured.length > 0)
			? `返${betrayedPieces(captured ?? [], tower)}`
			: '';
	const draftDone = draftFinished ? '終' : '';
	const gameOver = capturesMarshal(captured) ? '#' : '';

	return {
		piece: piece.type,
		color: piece.color,
		from: from.slice(1, -1),
		to,
		type,
		san: `${arata}${piece.type}${from}${capture}(${to})${betray || tsuke}${draftDone}${gameOver}`,
		draftFinished,
		captured,
	};
}

const capturesMarshal = (captured?: Piece[]) =>
	captured?.some((p) => p.type === pieceType.marshal) ?? false;

/** Adds the FENs before and after the move. `before` must encode `state`. */
export function completeMove(
	candidate: Candidate,
	state: ParsedFEN,
	before: string
): Move {
	return {
		piece: candidate.piece,
		color: candidate.color,
		from: candidate.from,
		to: candidate.to,
		type: candidate.type,
		san: candidate.san,
		before,
		after: encodeFEN(stateAfter(candidate, state)),
		draftFinished: candidate.draftFinished,
		// detached from the state, whose pieces also carry IDs
		captured: candidate.captured?.map(({ square, tier, type, color }) => ({
			square,
			tier,
			type,
			color,
		})),
	};
}

/** Plays a move on a copy of the board. Only the changed towers are new. */
function boardAfter(move: Candidate, board: Board): Board {
	const next = board.map((rank) => [...rank]);

	if (move.from) {
		const [rank, file] = move.from.split('-').map(Number);
		const left = next[rank - 1][9 - file].slice(0, -1);
		next[rank - 1][9 - file] = left.length > 0 ? left : [null];
	}

	const [rank, file, tier] = move.to.split('-').map(Number);
	const isCaptured = (p: Piece) =>
		move.captured?.some((c) => c.tier === p.tier) ?? false;
	const tower = towerAt(rank, file, next) ?? [];
	// a capture removes the pieces, a betrayal converts them
	const below =
		move.type === 'capture'
			? tower.filter((p) => !isCaptured(p))
			: tower.map((p) => (isCaptured(p) ? { ...p, color: move.color } : p));

	next[rank - 1][9 - file] = [
		...below,
		{ square: `${rank}-${file}`, tier, type: move.piece, color: move.color },
	];
	return next;
}

function stateAfter(move: Candidate, state: ParsedFEN): ParsedFEN {
	let { turn, moveNumber } = state;
	const hand = state.hand.map((hp) => ({ ...hp }));
	const drafting = { ...state.drafting };

	if (move.type === 'arata') {
		updateHand([{ type: move.piece, color: move.color }], hand);
		if (move.draftFinished) {
			drafting[move.color] = false;
			if (move.color === 'b') drafting.w = false;
		}
	}
	// converted pieces are paid for from the player's hand
	if (move.type !== 'capture' && move.captured) {
		updateHand(
			move.captured.map(({ type }) => ({ type, color: move.color })),
			hand
		);
	}

	if (turn === 'b' && (drafting.w || !drafting.b)) moveNumber++;
	if (turn === 'w' && !drafting.b && !drafting.w && move.draftFinished)
		moveNumber++;

	if (drafting.w === drafting.b) {
		if (!move.draftFinished || turn !== 'w') {
			turn = turn === 'b' ? 'w' : 'b';
		}
	} else {
		if (!drafting.b && turn === 'b') {
			turn = 'w';
		} else if (!drafting.w && turn === 'w') {
			turn = 'b';
		}
	}

	return {
		board: boardAfter(move, state.board),
		hand,
		mode: state.mode,
		turn,
		drafting,
		moveNumber,
	};
}

function generateCombinations<T>(items: T[]): T[][] {
	const result: T[][] = [];

	function helper(start: number, currentCombination: T[]) {
		if (currentCombination.length > 0) {
			result.push([...currentCombination]);
		}

		for (let i = start; i < items.length; i++) {
			currentCombination.push(items[i]);
			helper(i + 1, currentCombination);
			currentCombination.pop(); // Backtrack
		}
	}

	helper(0, []);

	return result;
}

/**
 * A tower can only be betrayed if the player could replace every enemy piece in
 * it. Given that, they may convert any of them, not necessarily all.
 */
function getBetrayalCombos(
	tower: Piece[],
	hand: HandPiece[],
	color: Color
): Piece[][] {
	const enemies = tower.filter((p) => p.color !== color);
	if (enemies.length === 0) return [];

	const playerHand = hand.filter((p) => p.color === color);
	const enemyCountMap = enemies.reduce((acc, e) => {
		acc.set(e.type, (acc.get(e.type) ?? 0) + 1);
		return acc;
	}, new Map<PieceType, number>());

	const canReplaceAll = Array.from(enemyCountMap.entries()).every(
		([type, count]) =>
			playerHand.some((p) => p.type === type && p.count >= count)
	);

	return canReplaceAll ? generateCombinations(enemies) : [];
}

export function isSquareAttacked(
	square: string,
	byColor: Color,
	board: Board
): boolean {
	const [targetRank, targetFile] = square.split('-').map(Number);

	for (let rank = 1; rank <= 9; rank++) {
		for (let file = 9; file >= 1; file--) {
			const piece = topAt(rank, file, board);
			if (!piece || piece.color !== byColor) continue;

			const attacked = getReachableSquares(piece, [rank, file], board);
			if (attacked.some(([r, f]) => r === targetRank && f === targetFile)) {
				return true;
			}
		}
	}

	return false;
}

export function inCheck(color: Color, board: Board): boolean {
	const oppositeColor = color === 'w' ? 'b' : 'w';

	// Find marshal position
	for (let rank = 1; rank <= 9; rank++) {
		for (let file = 9; file >= 1; file--) {
			const piece = topAt(rank, file, board);
			if (piece?.type === pieceType.marshal && piece.color === color) {
				return isSquareAttacked(`${rank}-${file}`, oppositeColor, board);
			}
		}
	}

	return false; // Marshal not found (already captured)
}

/** Whether the player who makes this move isn't in check afterwards. */
export function isEscape(move: Candidate, board: Board): boolean {
	// capturing the enemy marshal ends the game, so it always escapes
	return (
		capturesMarshal(move.captured) ||
		!inCheck(move.color, boardAfter(move, board))
	);
}
