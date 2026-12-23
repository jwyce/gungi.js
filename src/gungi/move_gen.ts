import type { Board, Color, HandPiece, Move, Piece, PieceType } from './utils';
import { encodeFEN, parseFEN } from './fen';
import {
	convert,
	get,
	getTop,
	piece as pieceType,
	put,
	remove,
	removeTop,
	SQUARES,
	updateHand,
} from './utils';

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
	start: [number, number],
	origin: [number, number],
	length: number,
	board: (Piece | null)[][][]
) {
	const [y, x] = start;
	const [py, px] = origin;
	const [dy, dx] = dir;
	const originPiece = getTop(`${py}-${px}`, board)!;

	if (
		originPiece.type === pieceType.archer &&
		Math.abs(dy) === 1 &&
		Math.abs(dx) === 1
	) {
		const wing = getTop(`${py + dy}-${px + dx}`, board);
		if (wing && wing.tier > originPiece.tier) {
			return [];
		}
	}

	const availableSquares: string[] = [];

	// first probe in the reverse direction until origin is reached to see if there are any pieces in the way
	const reverse = { x, y };
	while (reverse.x !== px || reverse.y !== py) {
		reverse.x -= dx;
		reverse.y -= dy;
		const piece = getTop(`${reverse.y}-${reverse.x}`, board);
		if (piece && piece.tier > originPiece.tier) {
			return [];
		}

		const side = originPiece.color === 'b' ? -1 : 1;
		const below = getTop(`${reverse.y + side}-${reverse.x}`, board);

		if (below && below.square === `${py}-${px}`) break;
	}

	// then probe in the forward direction to see if there are any pieces in the way
	const forward = { x, y };
	let step = 0;
	while (step < length) {
		if (forward.x < 1 || forward.x > 9 || forward.y < 1 || forward.y > 9) break;

		// the straight line to a diagonal archer target also crosses the square
		// diagonally behind it, e.g. (±2,2) on the way to (±2,3)
		if (
			originPiece.type === pieceType.archer &&
			Math.abs(dy) === 1 &&
			Math.abs(dx) === 1
		) {
			const crossed = getTop(`${forward.y - dy}-${forward.x}`, board);
			if (crossed && crossed.tier > originPiece.tier) break;
		}

		const piece = getTop(`${forward.y}-${forward.x}`, board);
		if (piece && piece.tier > originPiece.tier) break;

		availableSquares.push(`${forward.y}-${forward.x}`);

		const leapPieces = [
			pieceType.cannon,
			pieceType.musketeer,
			pieceType.archer,
		];
		if (piece) {
			if (!leapPieces.includes(originPiece.type)) break;

			const movingForward = originPiece.color === 'w' ? dy < 0 : dy > 0;
			if (!movingForward) break;
		}

		forward.x += dx;
		forward.y += dy;
		step++;
	}

	return availableSquares;
}

export function generateMovesForSquare(square: string, fen: string) {
	const { board, turn, mode, hand } = parseFEN(fen);
	const piece = getTop(square, board);
	if (!piece || turn !== piece.color) return [];

	const [py, px] = square.split('-').map(Number);

	const probes = pieceProbes[piece.type];
	const squares = probes.flatMap((probe, i) => {
		const pval = typeof probe === 'number' ? probe : probe[0];
		const pcarry = typeof probe === 'number' ? 1 : probe[1];
		if (pval < 1) return [];

		let [dy, dx] = dirs[i];
		if (piece.color === 'b') {
			dy *= -1;
			dx *= -1;
		}

		const [y, x] =
			pval === Infinity ? [py + dy, px + dx] : [py + pval * dy, px + dx];
		const length = pval === Infinity ? Infinity : piece.tier + pcarry - 1;

		return getAvailableSquares([dy, dx], [y, x], [py, px], length, board);
	});

	return squares.reduce((acc, s) => {
		const p = getTop(s, board);
		const t = get(s, board);

		const maxTier = mode === 'advanced' ? 3 : 2;
		const marshalCanStack = ['advanced', 'intermediate'].includes(mode);

		if (!p || !t) {
			acc.push(createMove(piece, `${s}-1`, fen, 'route'));
		} else {
			// tsuke
			if (p.tier < maxTier && p.type !== pieceType.marshal) {
				if (piece.type !== pieceType.marshal || marshalCanStack) {
					acc.push(createMove(piece, `${s}-${p.tier + 1}`, fen, 'tsuke'));
				}

				// betrayal
				if (
					piece.type === pieceType.tactician &&
					t.some((towerPiece) => towerPiece.color !== piece.color)
				) {
					const combos = getBetrayalCombos(t, hand, piece.color);
					acc.push(
						...combos.map((combo) =>
							createMove(
								piece,
								`${s}-${p.tier + 1}`,
								fen,
								'betray',
								combo,
								undefined,
								t
							)
						)
					);
				}
			}

			// capture
			if (p.color !== piece.color) {
				const newTier = t.filter((p) => p.color === piece.color).length + 1;
				const captured = t.filter((p) => p.color !== piece.color);
				acc.push(
					createMove(piece, `${s}-${newTier}`, fen, 'capture', captured)
				);
			}
		}

		return acc;
	}, [] as Move[]);
}

export function generateArata(piece: HandPiece, fen: string) {
	const { board, turn, mode, hand, drafting } = parseFEN(fen);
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
			const tops = Array.from({ length: 9 }).map((_, i) =>
				getTop(`${rank}-${i + 1}`, board)
			);
			if (tops.some((p) => p && p.color === piece.color)) {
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

	return squares.reduce((acc, s) => {
		const p = getTop(s, board);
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
			const tower = get(s, board);
			// the dropped tactician leaves the hand before betrayal is paid for
			const handAfterDrop = hand.map((h) =>
				h.type === piece.type && h.color === piece.color
					? { ...h, count: h.count - 1 }
					: h
			);
			// betrayal is a main-game action; the draft only places pieces
			const betrayalCombos =
				piece.type === pieceType.tactician && tower && !isDraft
					? getBetrayalCombos(tower, handAfterDrop, piece.color)
					: [];
			const playerHandCount = hand
				.filter((h) => h.color === piece.color)
				.reduce((sum, h) => sum + h.count, 0);
			const isLastPiece = playerHandCount === 1;

			if (drafting[piece.color]) {
				// If only 1 piece left, must end draft - no option to continue
				if (!isLastPiece) {
					acc.push(createMove(arata, `${s}-${t}`, fen, 'arata'));
					acc.push(
						...betrayalCombos.map((combo) =>
							createMove(
								arata,
								`${s}-${t}`,
								fen,
								'arata',
								combo,
								undefined,
								tower
							)
						)
					);
				}
				acc.push(createMove(arata, `${s}-${t}`, fen, 'arata', [], true));
				acc.push(
					...betrayalCombos.map((combo) =>
						createMove(arata, `${s}-${t}`, fen, 'arata', combo, true, tower)
					)
				);
			} else {
				acc.push(createMove(arata, `${s}-${t}`, fen, 'arata'));
				acc.push(
					...betrayalCombos.map((combo) =>
						createMove(
							arata,
							`${s}-${t}`,
							fen,
							'arata',
							combo,
							undefined,
							tower
						)
					)
				);
			}
		}

		return acc;
	}, [] as Move[]);
}

/**
 * Names the betrayed pieces. When the tower holds another enemy piece of the same type that
 * stays loyal, the type alone is ambiguous, so its tier is added: 返兵2.
 */
function betrayedPieces(betrayed: Piece[], tower: Piece[]) {
	return betrayed
		.map((p) => {
			const isTwin = (o: Piece) => o.type === p.type && o.color === p.color;
			const isAmbiguous =
				tower.filter(isTwin).length > betrayed.filter(isTwin).length;
			return isAmbiguous ? `${p.type}${p.tier}` : p.type;
		})
		.join('');
}

function createMove(
	piece: Piece,
	to: string,
	fen: string,
	type: Move['type'],
	captured?: Piece[],
	draftFinished?: boolean,
	tower: Piece[] = []
) {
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

	const move: Move = {
		piece: piece.type,
		color: piece.color,
		from: from.slice(1, -1),
		to,
		type,
		san: `${arata}${piece.type}${from}${capture}(${to})${betray || tsuke}${draftDone}`,
		before: fen,
		after: '',
		draftFinished,
		captured,
	};

	const { after, gameOverSAN } = makeMove(move, move.before);
	move.after = after;
	move.san += gameOverSAN;

	return move;
}

function makeMove(move: Move, fen: string) {
	let { board, hand, mode, turn, drafting, moveNumber } = parseFEN(fen);
	const [rank, file, tier] = move.to.split('-');
	const to = {
		type: move.piece,
		color: move.color,
		square: `${rank}-${file}`,
		tier: +tier,
	};

	if (move.type === 'route' || move.type === 'tsuke') {
		removeTop(move.from!, board);
	} else if (move.type === 'capture') {
		removeTop(move.from!, board);
		remove(`${rank}-${file}`, move.captured!, board);
	} else if (move.type === 'betray') {
		removeTop(move.from!, board);
		convert(`${rank}-${file}`, move.captured!, board);
		updateHand(move.captured!, hand, true);
	} else if (move.type === 'arata') {
		updateHand([to], hand);
		if (move.captured?.length) {
			convert(`${rank}-${file}`, move.captured, board);
			updateHand(move.captured, hand, true);
		}
		if (move.draftFinished) {
			drafting[move.color] = false;
			if (move.color === 'b') drafting.w = false;
		}
	}

	put(to, board);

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

	let gameOverSAN = '';
	if (move.captured?.some((p) => p.type === pieceType.marshal))
		gameOverSAN = '#';

	return {
		after: encodeFEN({ board, hand, mode, turn, drafting, moveNumber }),
		gameOverSAN,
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

	const betrayalOptions = Array.from(enemyCountMap.entries())
		.filter(([type, count]) =>
			playerHand.some((p) => p.type === type && p.count >= count)
		)
		.flatMap(([type]) => enemies.filter((e) => e.type === type));

	return generateCombinations(betrayalOptions);
}

function getAttackedSquares(square: string, board: Board): string[] {
	const piece = getTop(square, board);
	if (!piece) return [];

	const [py, px] = square.split('-').map(Number);
	const probes = pieceProbes[piece.type];

	return probes.flatMap((probe, i) => {
		const pval = typeof probe === 'number' ? probe : probe[0];
		const pcarry = typeof probe === 'number' ? 1 : probe[1];
		if (pval < 1) return [];

		let [dy, dx] = dirs[i];
		if (piece.color === 'b') {
			dy *= -1;
			dx *= -1;
		}

		const [y, x] =
			pval === Infinity ? [py + dy, px + dx] : [py + pval * dy, px + dx];
		const length = pval === Infinity ? Infinity : piece.tier + pcarry - 1;

		return getAvailableSquares([dy, dx], [y, x], [py, px], length, board);
	});
}

export function isSquareAttacked(
	square: string,
	byColor: Color,
	board: Board
): boolean {
	const [targetRank, targetFile] = square.split('-').map(Number);
	const targetSquare = `${targetRank}-${targetFile}`;

	for (const sq of SQUARES) {
		const piece = getTop(sq, board);
		if (!piece || piece.color !== byColor) continue;

		const attackedSquares = getAttackedSquares(sq, board);
		if (attackedSquares.some((s) => s.startsWith(targetSquare))) {
			return true;
		}
	}

	return false;
}

export function inCheck(color: Color, fen: string): boolean {
	const { board } = parseFEN(fen);
	const oppositeColor = color === 'w' ? 'b' : 'w';

	// Find marshal position
	for (const sq of SQUARES) {
		const piece = getTop(sq, board);
		if (piece?.type === pieceType.marshal && piece.color === color) {
			return isSquareAttacked(sq, oppositeColor, board);
		}
	}

	return false; // Marshal not found (already captured)
}

export function wouldBeInCheckAfterMove(move: Move): boolean {
	return inCheck(move.color, move.after);
}
