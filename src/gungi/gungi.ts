import pc from 'picocolors';
import type { ParsedFEN } from './fen';
import type { Candidate } from './move_gen';
import type { PGNOptions } from './pgn';
import type {
	Board,
	Color,
	HandPiece,
	Move,
	MoveInput,
	Piece,
	PieceType,
} from './utils';
import {
	ADVANCED_POSITION,
	BEGINNER_POSITION,
	encodeFEN,
	INTERMEDIATE_POSITION,
	INTRO_POSITION,
	validateFen,
} from './fen';
import {
	inCheck as checkDetection,
	completeMove,
	generateArata,
	generateMovesForSquare,
	isEscape,
	isSquareAttacked,
} from './move_gen';
import { encodePGN, parsePGN } from './pgn';
import { assignPieceIdsWithState } from './piece-ids';
import {
	ARATA,
	ARCHER,
	BETRAY,
	BLACK,
	CANNON,
	CANONICAL_NAMES,
	cloneBoard,
	cloneMove,
	ENGLISH_NAMES,
	FEN_CODES,
	FORTRESS,
	GENERAL,
	get,
	getTop,
	isGameOver,
	LANCER,
	LIEUTENANT_GENERAL,
	MAJOR_GENERAL,
	MARSHAL,
	MUSKETEER,
	piece,
	pieceToFenCode,
	RIDER,
	SOLDIER,
	SPY,
	SQUARES,
	symbolToName,
	TACTICIAN,
	TAKE,
	TSUKE,
	WARRIOR,
	WHITE,
} from './utils';

export {
	WHITE,
	BLACK,
	MARSHAL,
	GENERAL,
	LIEUTENANT_GENERAL,
	MAJOR_GENERAL,
	WARRIOR,
	LANCER,
	RIDER,
	SPY,
	FORTRESS,
	SOLDIER,
	CANNON,
	ARCHER,
	MUSKETEER,
	TACTICIAN,
	TSUKE,
	TAKE,
	BETRAY,
	ARATA,
	INTRO_POSITION,
	BEGINNER_POSITION,
	INTERMEDIATE_POSITION,
	ADVANCED_POSITION,
	SQUARES,
	CANONICAL_NAMES,
	ENGLISH_NAMES,
	FEN_CODES,
	validateFen,
	isSquareAttacked,
};

/** Private snapshot of the 81 board squares, immune to caller mutation of `SQUARES`. */
const BOARD_SQUARES: readonly string[] = [...SQUARES];

/**
 * Finds a move by its SAN, with or without the end-of-game mark. Before v3.6 a
 * partial betrayal of identical pieces didn't name a tier and always converted
 * the lowest match, so a SAN without tiers still means that one.
 */
function findBySan(moves: Candidate[], input: string) {
	const unmarked = (san: string) => san.replace(/[=#]$/, '');
	const withoutTiers = (san: string) =>
		unmarked(san).replace(/返.*$/, (betrayal) => betrayal.replace(/\d/g, ''));

	const san = unmarked(input);
	return (
		moves.find((m) => unmarked(m.san) === san) ??
		moves.find((m) => withoutTiers(m.san) === san)
	);
}

function comparePieces(a: Piece, b: Piece) {
	if (a.type !== b.type) return a.type < b.type ? -1 : 1;
	if (a.color !== b.color) return a.color < b.color ? -1 : 1;
	if (a.square !== b.square) return a.square < b.square ? -1 : 1;
	return a.tier - b.tier;
}

function sameCaptured(a: Piece[] | undefined, b: Piece[] | undefined) {
	const left = a ?? [];
	const right = b ?? [];
	if (left.length !== right.length) return false;
	if (left.length === 0) return true;
	const sortedLeft = [...left].sort(comparePieces);
	const sortedRight = [...right].sort(comparePieces);
	return sortedLeft.every((p, i) => {
		const q = sortedRight[i];
		return (
			p.type === q.type &&
			p.color === q.color &&
			p.square === q.square &&
			p.tier === q.tier
		);
	});
}

/** Compares by value, so copied or deserialized moves match too. */
function isSameMove(a: MoveInput, b: MoveInput) {
	return (
		a.piece === b.piece &&
		a.type === b.type &&
		(a.from ?? '') === (b.from ?? '') &&
		a.to === b.to &&
		Boolean(a.draftFinished) === Boolean(b.draftFinished) &&
		sameCaptured(a.captured, b.captured)
	);
}

type MoveFilter = {
	square?: string;
	arata?: Pick<HandPiece, 'type' | 'color'>;
};

/**
 * Where a move comes from: a square, or a piece in hand. Both SANs and move
 * objects always say so, which spares `move()` from generating the moves of
 * every other piece. Returns null if no move can match the input.
 */
function getOrigin(input: string | MoveInput, turn: Color): MoveFilter | null {
	const isSan = typeof input === 'string';
	const drop = isSan
		? /^新(.)/.exec(input)?.[1]
		: input.type === 'arata' && input.piece;
	if (drop) return { arata: { type: drop as PieceType, color: turn } };

	const from = isSan
		? /^.\((\d-\d)-\d\)/.exec(input)
		: /^(\d-\d)-\d$/.exec(input.from ?? '');
	return from && { square: from[1] };
}

export class Gungi {
	#board!: Board;
	#hand!: HandPiece[];
	#turn!: Color;
	#moveNumber!: number;
	#drafting!: Record<Color, boolean>;

	#history: Move[] = [];
	// the state before each move in #history, so undo restores piece IDs exactly
	#undoStates: ParsedFEN[] = [];
	#state: ParsedFEN | null = null;
	// derived from #state, which is only ever replaced, never changed in place
	#fen: string | null = null;
	#canEscape: boolean | null = null;
	#comments: Map<string, string> = new Map();

	#initPosition: string;

	#setState(state: ParsedFEN) {
		this.#board = state.board;
		this.#hand = state.hand;
		this.#turn = state.turn;
		this.#moveNumber = state.moveNumber;
		this.#drafting = state.drafting;
		this.#state = state;
		this.#fen = null;
		this.#canEscape = null;
	}

	/** Starts a new game from the FEN. An invalid FEN leaves the game as it was. */
	#startFrom(fen: string) {
		// Assign IDs using the current state, so pieces that stay put keep theirs
		this.#setState(assignPieceIdsWithState(fen, this.#state));
		this.#history = [];
		this.#undoStates = [];
		this.#comments.clear();
	}

	constructor(fen?: string) {
		this.#initPosition = fen ?? INTRO_POSITION;
		this.#startFrom(this.#initPosition);
	}

	ascii(opts?: { english?: boolean }) {
		const tierToColor = {
			1: pc.yellow,
			2: pc.blue,
			3: pc.green,
		} as const;

		let s = `　９８７６５４３２１　\n`;
		s += `＋ーーーーーーーーー＋\n`;
		for (let rank = 1; rank <= 9; rank++) {
			s += `｜`;
			for (let file = 9; file > 0; file--) {
				const square = this.getTop(`${rank}-${file}`);
				if (!square) {
					s += '・';
					continue;
				}

				const code = pieceToFenCode[symbolToName[square.type]];
				const en = square.color === 'w' ? code.toUpperCase() : code;

				const coloredPiece = tierToColor[square.tier as 1 | 2 | 3](
					opts?.english
						? String.fromCharCode(en.charCodeAt(0) + 0xfee0)
						: square.type
				);

				s += square.color === 'w' ? coloredPiece : pc.dim(coloredPiece);
			}
			s += `｜${String.fromCharCode(rank - 1 + '１'.charCodeAt(0))}\n`;
		}
		s += `＋ーーーーーーーーー＋\n`;
		return s;
	}

	board() {
		return cloneBoard(this.#board);
	}

	captured(color?: Color) {
		const allCaptured = this.#history.flatMap((move) => move.captured ?? []);
		const capturedCounts = allCaptured.reduce((acc, p) => {
			const c = acc.find((a) => a.type === p.type && a.color === p.color);
			if (c) {
				c.count++;
			} else {
				acc.push({ type: p.type, color: p.color, count: 1 });
			}
			return acc;
		}, [] as HandPiece[]);

		return color
			? capturedCounts.filter((p) => p.color === color)
			: capturedCounts;
	}

	clear() {
		this.#startFrom(ADVANCED_POSITION);
	}

	fen() {
		return (this.#fen ??= encodeFEN(this.#state!));
	}

	get(square: string) {
		return get(square, this.#board)?.map((p) => ({ ...p }));
	}

	getDraftingRights(color?: Color) {
		return color ? this.#drafting[color] : { ...this.#drafting };
	}

	getTop(square: string) {
		const top = getTop(square, this.#board);
		return top && { ...top };
	}

	hand(color?: Color) {
		return this.#hand
			.filter((piece) => !color || piece.color === color)
			.map((piece) => ({ ...piece }));
	}

	history(opts?: { verbose?: boolean }) {
		return opts?.verbose
			? this.#history.map(cloneMove)
			: this.#history.map((move) => move.san);
	}

	inDraft() {
		return this.#drafting.b || this.#drafting.w;
	}

	isFourfoldRepetition() {
		// A position is the board, both hands and the side to move (the first
		// three FEN fields), counted over the position before every move plus
		// the current one. Hands only shrink, so draft positions never recur.
		// No move can follow a fourth occurrence, so only the current position
		// can be one.
		const position = this.fen().split(' ', 3).join(' ') + ' ';
		let count = 1;
		for (const move of this.#history) {
			if (move.before.startsWith(position)) count++;
		}
		return count >= 4;
	}

	/** Without one it's checkmate or stalemate, depending on `inCheck()`. */
	#hasEscapingMove(): boolean {
		return (this.#canEscape ??= this.#findEscapingMove());
	}

	#findEscapingMove(): boolean {
		const state = this.#state!;
		const escapes = (move: Candidate) => isEscape(move, state.board);
		return (
			SQUARES.some((sq) => generateMovesForSquare(sq, state).some(escapes)) ||
			state.hand.some((hp) => generateArata(hp, state).some(escapes))
		);
	}

	inCheck(color?: Color): boolean {
		const c = color ?? this.turn();
		return checkDetection(c, this.#board);
	}

	isCheckmate(): boolean {
		if (this.inDraft()) return false;
		if (isGameOver(this.#board)) return false;
		return !this.#hasEscapingMove() && this.inCheck();
	}

	isStalemate(): boolean {
		if (this.inDraft()) return false;
		if (isGameOver(this.#board)) return false;
		return !this.#hasEscapingMove() && !this.inCheck();
	}

	isInsufficientMaterial(): boolean {
		if (this.inDraft()) return false;

		if (this.#hand.some((p) => p.type !== piece.marshal)) return false;

		const pieces = this.#board
			.flat()
			.flat()
			.filter((p) => p !== null) as Piece[];
		const nonMarshals = pieces.filter((p) => p.type !== piece.marshal);
		if (nonMarshals.length > 0) return false;

		const marshals = pieces.filter((p) => p.type === piece.marshal);
		if (marshals.length !== 2) return false;

		const [m1, m2] = marshals;
		const [r1, f1] = m1.square.split('-').map(Number);
		const [r2, f2] = m2.square.split('-').map(Number);

		const rankDiff = Math.abs(r1 - r2);
		const fileDiff = Math.abs(f1 - f2);

		const isAdjacent = rankDiff <= 1 && fileDiff <= 1;

		return !isAdjacent;
	}

	isDraw(): boolean {
		// Stalemate is not a draw: the side to move must expose its marshal and loses.
		return this.isFourfoldRepetition() || this.isInsufficientMaterial();
	}

	isGameOver() {
		if (this.inDraft()) return false;
		if (isGameOver(this.#board)) return true; // marshal captured
		if (this.isFourfoldRepetition()) return true;
		if (this.isInsufficientMaterial()) return true;
		return this.isCheckmate() || this.isStalemate();
	}

	load(fen: string) {
		this.#startFrom(fen);
	}

	loadPgn(
		pgn: string,
		fen = ADVANCED_POSITION,
		opts?: Pick<PGNOptions, 'newline'>
	) {
		this.#startFrom(fen);

		const parsed = parsePGN(pgn, opts);
		parsed.moves.forEach((move, i) => {
			this.move(move);
			const comment = parsed.comments.get(i);
			if (comment) {
				this.setComment(comment);
			}
		});
	}

	move(move: string | MoveInput) {
		const origin = this.isGameOver() ? null : getOrigin(move, this.#turn);
		const candidates = origin ? this.#generateMoves(origin) : [];
		const candidate =
			typeof move === 'string'
				? findBySan(candidates, move)
				: candidates.find((m) => isSameMove(m, move));
		if (!candidate) {
			const input =
				typeof move === 'string' ? move : (move.san ?? JSON.stringify(move));
			throw new Error(`Illegal move: ${input}`);
		}

		const before = this.#state!;
		const found = completeMove(candidate, before, this.fen());
		// throws if the resulting position is invalid, before anything is recorded
		this.#setState(assignPieceIdsWithState(found.after, before, found));
		this.#history.push(found);
		this.#undoStates.push(before);

		try {
			// Append game state symbols to SAN
			if (this.isCheckmate() || this.isStalemate()) {
				found.san += '#';
			} else if (this.isFourfoldRepetition() || this.isInsufficientMaterial()) {
				found.san += '=';
			}
		} catch (error) {
			this.#setState(before);
			this.#history.pop();
			this.#undoStates.pop();
			throw error;
		}

		return cloneMove(found);
	}

	moves(opts?: { square?: string; arata?: HandPiece; verbose?: boolean }) {
		const moves = this.isGameOver() ? [] : this.#generateMoves(opts);
		return opts?.verbose
			? moves.map((move) => completeMove(move, this.#state!, this.fen()))
			: moves.map((move) => move.san);
	}

	/** A filter only ever narrows down the full list of legal moves. */
	#generateMoves(filter?: MoveFilter): Candidate[] {
		const state = this.#state!;
		const { square, arata } = filter ?? {};

		if (square) {
			// the draft only places pieces
			return this.inDraft() ? [] : generateMovesForSquare(square, state);
		}

		if (arata) {
			const held = this.#hand.find(
				(hp) =>
					hp.type === arata.type && hp.color === arata.color && hp.count > 0
			);
			return held ? generateArata(held, state) : [];
		}

		return [
			...(this.inDraft()
				? []
				: BOARD_SQUARES.flatMap((square) =>
						generateMovesForSquare(square, state)
					)),
			...this.#hand.flatMap((hp) => generateArata(hp, state)),
		];
	}

	moveNumber() {
		return this.#moveNumber;
	}

	pgn(opts?: PGNOptions) {
		return encodePGN(this.#history, { ...opts, comments: this.#comments });
	}

	print(opts?: { english?: boolean }) {
		console.log(this.ascii(opts));
	}

	reset() {
		this.#startFrom(this.#initPosition);
	}

	turn() {
		return this.#turn;
	}

	undo() {
		const lastMove = this.#history.pop();
		if (lastMove) {
			this.#setState(this.#undoStates.pop()!);
			return lastMove;
		}

		return null;
	}

	setComment(comment: string) {
		this.#comments.set(this.fen(), comment);
	}

	getComment() {
		return this.#comments.get(this.fen());
	}

	removeComment() {
		const fen = this.fen();
		const comment = this.#comments.get(fen);
		this.#comments.delete(fen);
		return comment;
	}

	getComments() {
		const result: { fen: string; comment: string }[] = [];
		for (const [fen, comment] of this.#comments) {
			result.push({ fen, comment });
		}
		return result;
	}

	removeComments() {
		const comments = this.getComments();
		this.#comments.clear();
		return comments;
	}

	validateFen(fen: string) {
		return validateFen(fen);
	}
}
