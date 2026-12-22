/**
 * Challenge game: recover the shared key of one tropical exchange from the public messages alone.
 *
 * Every game runs the lab's own `runExchange` at one of the lab's own 10 × 10 presets, with
 * fresh matrices A, B and fresh secret polynomials for Alice and Bob. The student's program is
 * the eavesdropper: it receives A, B, U and V, and nothing else.
 *
 * The answer is three matrices: the key, and the two matrices X and Y that produced it. The
 * lab's own `checkBreakConditions` decides whether X ⊗ Y = U, X ⊗ A = A ⊗ X and Y ⊗ B = B ⊗ Y,
 * and the lab's own `matEq` compares the key with the key both parties computed. The three
 * conditions are part of the rule because the key alone can sometimes be reached without any
 * idea: on these presets U ⊗ V is the shared key in a few games out of a hundred.
 */

import {
  createBudgetedGame,
  type KitJudgement,
  type StudentGame,
  type WireValue,
} from 'crypto-lab-hidden-bit/experiments';

import { checkBreakConditions } from '../tropical/heuristic.js';
import { presetById, publicView, runExchange, type PresetId, type Session } from '../tropical/protocol.js';
import type { RandomSource } from '../tropical/random.js';
import { diffCells, matEq, matMul, type Matrix } from '../tropical/tropical.js';

/** The two exercises: the scan at the designers' parameters, the general attack at non-negative ones. */
export type KeyExercise = 'heuristic' | 'general';

/** Which of the lab's presets each exercise plays. */
export const EXERCISE_PRESET: Readonly<Record<KeyExercise, PresetId>> = {
  heuristic: 'designers',
  general: 'non-negative',
};

/** `oracle.info()` is free and returns the same values every time within one game. */
export const INFO_LIMIT = 8;

/**
 * The largest size an entry of the answer may have. Every true value here is below 10^12 in size.
 * The bound keeps every sum the judge forms (at most three entries) below 2^53, so the page's
 * numbers stay exact integers, as they are in the Python kit.
 */
export const ENTRY_LIMIT = 10 ** 15;

/** How each returned matrix is named in a sentence and in an index such as key[2][5]. */
const NAMES = [
  { title: 'The key', ref: 'key' },
  { title: 'X', ref: 'X' },
  { title: 'Y', ref: 'Y' },
] as const;

/** The three returned matrices, or a program that says it found nothing. */
export type KeyAnswer =
  | { readonly gaveUp: true }
  | { readonly gaveUp: false; readonly key: Matrix; readonly x: Matrix; readonly y: Matrix };

export interface KeyEvaluation {
  readonly gaveUp: boolean;
  /** X ⊗ Y equals U in every cell. */
  readonly productIsU: boolean;
  /** X ⊗ A equals A ⊗ X. */
  readonly xCommutesWithA: boolean;
  /** Y ⊗ B equals B ⊗ Y. */
  readonly yCommutesWithB: boolean;
  /** The returned key equals, entry by entry, the key Alice and Bob share. */
  readonly keyMatches: boolean;
  readonly won: boolean;
  /** Cells where each check failed, out of n². */
  readonly productCellsWrong: number;
  readonly xCellsWrong: number;
  readonly yCellsWrong: number;
  readonly keyCellsWrong: number;
  /** When X ⊗ Y − U is the same number in every cell, that number. */
  readonly productOffset: number | null;
  readonly cells: number;
}

/** A new exchange at the exercise's preset, with every value drawn fresh. */
export function createKeySession(exercise: KeyExercise, source?: RandomSource): Session {
  const session = runExchange({ preset: presetById(EXERCISE_PRESET[exercise]), source });
  if (!session.keysAgree) throw new Error('The two parties computed different keys. This exchange cannot be played.');
  return session;
}

/** A few plain words for a value that has the wrong type. The Python kit uses the same words. */
function describeValue(value: unknown): string {
  if (value === null || value === undefined) return 'nothing';
  if (Array.isArray(value)) return `a list of ${value.length} ${value.length === 1 ? 'item' : 'items'}`;
  if (value instanceof Uint8Array) return 'bytes';
  if (typeof value === 'string') return 'text';
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'number') return Number.isInteger(value) ? 'a whole number' : 'a number with a fractional part';
  return 'a dictionary';
}

function readMatrix(raw: unknown, name: (typeof NAMES)[number], n: number): Matrix {
  if (!Array.isArray(raw) || raw.length !== n) {
    throw new Error(`${name.title} must be a list of ${n} rows, each a list of ${n} whole numbers, but it is ${describeValue(raw)}.`);
  }
  return raw.map((row: unknown, r) => {
    if (!Array.isArray(row) || row.length !== n) {
      throw new Error(`Row ${r} of ${name.ref} must be a list of ${n} whole numbers, but it is ${describeValue(row)}.`);
    }
    return row.map((entry: unknown, s) => {
      if (typeof entry !== 'number' || !Number.isInteger(entry)) {
        throw new Error(`${name.ref}[${r}][${s}] must be a whole number, but it is ${describeValue(entry)}.`);
      }
      if (Math.abs(entry) > ENTRY_LIMIT) {
        throw new Error(`${name.ref}[${r}][${s}] is too large. Every entry must lie between -10**15 and 10**15.`);
      }
      return entry;
    });
  });
}

/** Strictly read the program's answer: `key, X, Y`, or `()` when it found nothing. */
export function readKeyAnswer(raw: unknown, n: number): KeyAnswer {
  if (Array.isArray(raw) && raw.length === 0) return { gaveUp: true };
  if (!Array.isArray(raw) || raw.length !== 3) {
    throw new Error(`recover(oracle) must return three matrices, as in return key, X, Y (or return () when it finds nothing), but it returned ${describeValue(raw)}.`);
  }
  const [key, x, y] = raw.map((matrix, index) => readMatrix(matrix, NAMES[index]!, n));
  return { gaveUp: false, key: key!, x: x!, y: y! };
}

/** Run the lab's checks on one answer and state each win condition separately. */
export function evaluateKeyRecovery(answer: KeyAnswer, session: Session): KeyEvaluation {
  const transcript = publicView(session);
  const cells = transcript.u.length * transcript.u.length;
  if (answer.gaveUp) {
    return {
      gaveUp: true,
      productIsU: false,
      xCommutesWithA: false,
      yCommutesWithB: false,
      keyMatches: false,
      won: false,
      productCellsWrong: cells,
      xCellsWrong: cells,
      yCellsWrong: cells,
      keyCellsWrong: cells,
      productOffset: null,
      cells,
    };
  }
  const { x, y, key } = answer;
  const conditions = checkBreakConditions(transcript, x, y);
  const product = matMul(x, y);
  const offsets = new Set(product.flatMap((row, r) => row.map((value, s) => value - transcript.u[r]![s]!)));
  const keyMatches = matEq(key, session.aliceKey) && matEq(key, session.bobKey);
  return {
    gaveUp: false,
    productIsU: conditions.productEqualsU,
    xCommutesWithA: conditions.xCommutesWithA,
    yCommutesWithB: conditions.yCommutesWithB,
    keyMatches,
    won: conditions.productEqualsU && conditions.xCommutesWithA && conditions.yCommutesWithB && keyMatches,
    productCellsWrong: diffCells(product, transcript.u).length,
    xCellsWrong: diffCells(matMul(x, transcript.a), matMul(transcript.a, x)).length,
    yCellsWrong: diffCells(matMul(y, transcript.b), matMul(transcript.b, y)).length,
    keyCellsWrong: diffCells(key, session.aliceKey).length,
    productOffset: !conditions.productEqualsU && offsets.size === 1 ? [...offsets][0]! : null,
    cells,
  };
}

/** Say what happened in plain words, naming the first condition that failed. */
export function explainKeyRecovery(result: KeyEvaluation): { readonly title: string; readonly detail: string } {
  const { cells } = result;
  if (result.won) {
    return {
      title: 'Shared key recovered',
      detail: `Your key equals the key that Alice and Bob share in all ${cells} cells. X commutes with A, Y commutes with B and X ⊗ Y = U, so X ⊗ V ⊗ Y is their key.`,
    };
  }
  if (result.gaveUp) {
    return {
      title: 'No answer for this game',
      detail: 'Your program returned () because it found nothing. This game counts as lost.',
    };
  }
  if (!result.productIsU) {
    const offset = result.productOffset === null
      ? ''
      : ` Every cell of X ⊗ Y is off by the same number, ${result.productOffset}, so one constant is missing.`;
    return {
      title: 'X ⊗ Y is not U',
      detail: `X ⊗ Y differs from U in ${result.productCellsWrong} of ${cells} cells.${offset}`,
    };
  }
  if (!result.xCommutesWithA) {
    return {
      title: 'X does not commute with A',
      detail: `X ⊗ A and A ⊗ X differ in ${result.xCellsWrong} of ${cells} cells. A matrix built only from powers of A, such as a tropical polynomial in A, always commutes with A.`,
    };
  }
  if (!result.yCommutesWithB) {
    return {
      title: 'Y does not commute with B',
      detail: `Y ⊗ B and B ⊗ Y differ in ${result.yCellsWrong} of ${cells} cells. A matrix built only from powers of B always commutes with B.`,
    };
  }
  return {
    title: 'X and Y are right, the key is not',
    detail: `X and Y meet all three conditions, so X ⊗ V ⊗ Y is the shared key. Your key differs from it in ${result.keyCellsWrong} of ${cells} cells. Multiply in this order: X, then V, then Y.`,
  };
}

const copyMatrix = (m: Matrix): number[][] => m.map((row) => [...row]);

export interface TropicalKeyOptions {
  /** A fixed exchange for tests. Real games always run a new one. */
  readonly session?: Session;
}

/** One fresh game for the browser Challenge. */
export function createTropicalKeyChallenge(
  exercise: KeyExercise,
  options: TropicalKeyOptions = {},
): StudentGame<KeyAnswer> {
  const session = options.session ?? createKeySession(exercise);
  const transcript = publicView(session);
  const n = transcript.u.length;
  const maxDegree = presetById(session.preset).degreeHi;
  const info: WireValue = {
    A: copyMatrix(transcript.a),
    B: copyMatrix(transcript.b),
    U: copyMatrix(transcript.u),
    V: copyMatrix(transcript.v),
    max_degree: maxDegree,
  };

  return createBudgetedGame<KeyAnswer>({
    budget: 0,
    publicLimit: INFO_LIMIT,
    methods: {
      info: {
        counted: false,
        run(argument: unknown): WireValue {
          const empty = argument === null || argument === undefined || (Array.isArray(argument) && argument.length === 0);
          if (!empty) throw new Error('Call oracle.info() with nothing between the parentheses.');
          return info;
        },
      },
    },
    parseResult: (raw) => readKeyAnswer(raw, n),
    judge(answer: KeyAnswer): KitJudgement {
      const result = evaluateKeyRecovery(answer, session);
      return {
        won: result.won,
        ...explainKeyRecovery(result),
        record: {
          exercise,
          parameters: presetById(session.preset).label,
          gave_up: result.gaveUp,
          product_equals_u: result.productIsU,
          x_commutes_with_a: result.xCommutesWithA,
          y_commutes_with_b: result.yCommutesWithB,
          key_matches: result.keyMatches,
          key_cells_wrong: result.keyCellsWrong,
          alice_degrees: [session.alice.first.length - 1, session.alice.second.length - 1],
          bob_degrees: [session.bob.first.length - 1, session.bob.second.length - 1],
        },
      };
    },
  });
}
