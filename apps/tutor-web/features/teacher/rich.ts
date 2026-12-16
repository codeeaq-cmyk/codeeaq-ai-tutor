import { plain } from "../board/plain";
import { pieces, type Piece } from "../board/writing";

// Board text as the teacher's board writes it: a piece at a time (a word, a
// formula, or the space between), at the pace worked out in writing.ts, with
// its ==marked== words under the highlighter and its $maths$ in plain
// characters (I = Q/t), as a teacher would write them.

/** The pieces a line is written in, each with its moment (see writing.ts). */
export const piecesOf = (text: string): Piece[] => pieces(text);

/** What a piece says on the board: a formula in plain characters. */
export const wordsOf = (piece: Piece): string => (piece.kind === "math" ? plain(`$${piece.text}$`) : piece.text);

/** A line as plain words: its maths in plain characters and no highlighter marks. */
export const plainText = (text: string): string => pieces(text).map(wordsOf).join("");
