import { readFileSync } from 'node:fs';
import type { StudentGame } from 'crypto-lab-hidden-bit/experiments';
import { describe, expect, it } from 'vitest';

import { generalAttack } from '../tropical/general.js';
import { heuristicAttack, keyFrom } from '../tropical/heuristic.js';
import { presetById, publicView, runExchange, type PresetId, type Session } from '../tropical/protocol.js';
import { diffCells, matEq, matMul, matPow, scalarMul, type Matrix } from '../tropical/tropical.js';
import {
  ENTRY_LIMIT,
  EXERCISE_PRESET,
  INFO_LIMIT,
  createKeySession,
  createTropicalKeyChallenge,
  evaluateKeyRecovery,
  explainKeyRecovery,
  readKeyAnswer,
  type KeyAnswer,
  type KeyExercise,
} from './tropical-key.js';

/** Exchanges and expected values made by a separate min-plus script, not by this code. */
interface FixtureInstance {
  readonly A: Matrix;
  readonly B: Matrix;
  readonly p1: number[];
  readonly p2: number[];
  readonly q1: number[];
  readonly q2: number[];
  readonly U: Matrix;
  readonly V: Matrix;
  readonly key: Matrix;
  readonly scan: { i: number; j: number; c: number } | null;
  readonly u_times_v_is_key: boolean;
  readonly u_commutes_with_a: boolean;
  readonly general?: { x: number[]; y: number[] };
}
const fixture = JSON.parse(
  readFileSync(new URL('../../python/fixtures/tropical-key.json', import.meta.url), 'utf8'),
) as {
  identity_stand_in: number;
  paper_a: Matrix;
  paper_a_powers: Record<'2' | '3' | '4' | '5', Matrix>;
  designers: FixtureInstance;
  designers_uv_is_key: FixtureInstance;
  non_negative: FixtureInstance;
  non_negative_u_commutes_with_a: FixtureInstance;
};

const sessionOf = (instance: FixtureInstance, preset: PresetId): Session =>
  runExchange({
    preset: presetById(preset),
    a: instance.A,
    b: instance.B,
    p1: instance.p1,
    p2: instance.p2,
    q1: instance.q1,
    q2: instance.q2,
  });

const designers = (): Session => sessionOf(fixture.designers, 'designers');
const nonNegative = (): Session => sessionOf(fixture.non_negative, 'non-negative');

/** 0 on the diagonal and a number far above every real entry elsewhere: the tropical identity, sendable. */
const standIn = (n: number): number[][] =>
  Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, s) => (r === s ? 0 : fixture.identity_stand_in)));

/** The tropical polynomial min over i of coefficient_i + M^i. */
const poly = (coefficients: readonly number[], m: Matrix): Matrix =>
  coefficients
    .map((c, i) => scalarMul(c, matPow(m, i)))
    .reduce((acc, term) => acc.map((row, r) => row.map((v, s) => Math.min(v, term[r]![s]!))));

type Answered = Extract<KeyAnswer, { gaveUp: false }>;
const answer = (key: Matrix, x: Matrix, y: Matrix): Answered => ({ gaveUp: false, key, x, y });

/** The worked attacks, written with the lab's own attack functions. */
function solve(session: Session): KeyAnswer {
  const transcript = publicView(session);
  const degree = presetById(session.preset).degreeHi;
  if (session.preset === 'designers') {
    const found = heuristicAttack(transcript, degree, { collectSteps: false }).found;
    return found ? answer(keyFrom(found.x, transcript.v, found.y), found.x, found.y) : { gaveUp: true };
  }
  const general = generalAttack(transcript, degree);
  return general.xMatrix && general.yMatrix
    ? answer(keyFrom(general.xMatrix, transcript.v, general.yMatrix), general.xMatrix, general.yMatrix)
    : { gaveUp: true };
}

/** The control: no split at all. U = U ⊗ I, and the key U ⊗ V. */
function trivialSplit(session: Session): KeyAnswer {
  const { u, v } = publicView(session);
  return answer(matMul(u, v), u, standIn(u.length));
}

type Info = { A: Matrix; B: Matrix; U: Matrix; V: Matrix; max_degree: number };
const info = async (game: StudentGame<KeyAnswer>): Promise<Info> => (await game.oracles.info!(null)) as unknown as Info;
const play = async (game: StudentGame<KeyAnswer>, raw: unknown) => game.finish(game.parseResult(raw));
const wire = (a: KeyAnswer): unknown => (a.gaveUp ? [] : [a.key, a.x, a.y]);
const EXERCISES: readonly KeyExercise[] = ['heuristic', 'general'];

describe('Tropical key-recovery Challenge', () => {
  it('pins the presets, the free calls, the entry bound and exactly what info() discloses', async () => {
    expect(EXERCISE_PRESET).toEqual({ heuristic: 'designers', general: 'non-negative' });
    expect(INFO_LIMIT).toBe(8);
    expect(ENTRY_LIMIT).toBe(1e15);
    expect(fixture.identity_stand_in).toBe(ENTRY_LIMIT);
    const session = designers();
    const given = await info(createTropicalKeyChallenge('heuristic', { session }));
    expect(given).toEqual({ A: fixture.designers.A, B: fixture.designers.B, U: fixture.designers.U, V: fixture.designers.V, max_degree: 10 });
    const text = JSON.stringify(given);
    expect(text).not.toContain(JSON.stringify(fixture.designers.key));
    expect(text).not.toContain(JSON.stringify(fixture.designers.p1));
    expect((await info(createTropicalKeyChallenge('general', { session: nonNegative() }))).max_degree).toBe(10);
  });

  it('reproduces the fixture: the paper’s printed powers, every message, every key and the scan hit', () => {
    for (const k of ['2', '3', '4', '5'] as const) expect(matPow(fixture.paper_a, Number(k))).toEqual(fixture.paper_a_powers[k]);
    for (const [instance, preset] of [
      [fixture.designers, 'designers'],
      [fixture.designers_uv_is_key, 'designers'],
      [fixture.non_negative, 'non-negative'],
      [fixture.non_negative_u_commutes_with_a, 'non-negative'],
    ] as const) {
      const session = sessionOf(instance, preset);
      expect(session.transcript.u).toEqual(instance.U);
      expect(session.transcript.v).toEqual(instance.V);
      expect(session.aliceKey).toEqual(instance.key);
      expect(session.keysAgree).toBe(true);
      const found = heuristicAttack(publicView(session), 10, { collectSteps: false }).found;
      expect(found && { i: found.i, j: found.j, c: found.c }).toEqual(instance.scan);
      expect(matEq(matMul(instance.U, instance.V), instance.key)).toBe(instance.u_times_v_is_key);
      expect(matEq(matMul(instance.U, instance.A), matMul(instance.A, instance.U))).toBe(instance.u_commutes_with_a);
    }
  });

  it('accepts the fixture’s own answers: the scan split and the general attack’s coefficients', () => {
    const scan = fixture.designers.scan!;
    const x = scalarMul(scan.c, matPow(fixture.designers.A, scan.i));
    const y = matPow(fixture.designers.B, scan.j);
    expect(evaluateKeyRecovery(answer(fixture.designers.key, x, y), designers()).won).toBe(true);

    const { x: xs, y: ys } = fixture.non_negative.general!;
    const general = answer(fixture.non_negative.key, poly(xs, fixture.non_negative.A), poly(ys, fixture.non_negative.B));
    expect(evaluateKeyRecovery(general, nonNegative()).won).toBe(true);
    // Not Alice's own secret, and still a winning answer.
    expect(general.x).not.toEqual(nonNegative().alice.firstEvaluated);
  });

  it('is won by the worked attacks in fresh games and never by the trivial split', async () => {
    let scanned = 0;
    for (let trial = 0; trial < 4; trial += 1) {
      for (const exercise of EXERCISES) {
        const session = createKeySession(exercise);
        const game = createTropicalKeyChallenge(exercise, { session });
        const attack = solve(session);
        const outcome = await play(game, wire(attack));
        if (attack.gaveUp) {
          expect(exercise).toBe('heuristic');
          expect(outcome).toMatchObject({ won: false, title: 'No answer for this game' });
        } else {
          expect(outcome).toMatchObject({ won: true, title: 'Shared key recovered' });
          if (exercise === 'heuristic') scanned += 1;
        }
      }
      const control = createKeySession('heuristic');
      const lost = await play(createTropicalKeyChallenge('heuristic', { session: control }), wire(trivialSplit(control)));
      expect(lost).toMatchObject({ won: false, title: 'X does not commute with A' });
    }
    // The scan finds the split in about 97 games of 100, so at least one of four is all but certain.
    expect(scanned).toBeGreaterThan(0);
  });

  it('draws new matrices and new secrets for every game', async () => {
    for (const exercise of EXERCISES) {
      const [first, second] = [createKeySession(exercise), createKeySession(exercise)];
      expect(first.transcript.a).not.toEqual(second.transcript.a);
      expect(first.transcript.b).not.toEqual(second.transcript.b);
      expect(first.aliceKey).not.toEqual(second.aliceKey);
      expect(first.preset).toBe(EXERCISE_PRESET[exercise]);
      expect(first.transcript.a).toHaveLength(10);
      // The general exercise draws every entry from 0 to 10^10, the scan's exercise from −10^10 to 10^10.
      const entries = [...first.transcript.a.flat(), ...first.transcript.b.flat()];
      expect(Math.min(...entries) < 0).toBe(exercise === 'heuristic');
      expect(Math.max(...entries.map(Math.abs))).toBeLessThanOrEqual(1e10);
      const given = await info(createTropicalKeyChallenge(exercise));
      const other = await info(createTropicalKeyChallenge(exercise));
      expect(given.U).not.toEqual(other.U);
    }
    // An answer from one game says nothing about the next one.
    const old = designers();
    const fresh = createKeySession('heuristic');
    expect(evaluateKeyRecovery(solve(old), fresh).won).toBe(false);
  });

  it('needs X ⊗ Y = U, X commuting with A, Y commuting with B and the shared key, each on its own', () => {
    const session = designers();
    const { A, B, U, V, key } = fixture.designers;
    const scan = fixture.designers.scan!;
    const x = scalarMul(scan.c, matPow(A, scan.i));
    const y = matPow(B, scan.j);
    const flags = (a: KeyAnswer) => {
      const { productIsU, xCommutesWithA, yCommutesWithB, keyMatches, won } = evaluateKeyRecovery(a, session);
      return { productIsU, xCommutesWithA, yCommutesWithB, keyMatches, won };
    };
    const all = { productIsU: true, xCommutesWithA: true, yCommutesWithB: true, keyMatches: true, won: true };
    expect(flags(answer(key, x, y))).toEqual(all);
    // X = A^i without its constant c: still commutes, but X ⊗ Y misses U by c everywhere.
    expect(flags(answer(key, matPow(A, scan.i), y))).toEqual({ ...all, productIsU: false, won: false });
    // The trivial split U = U ⊗ I: the product is right, but U does not commute with A.
    expect(flags(answer(key, U, standIn(10)))).toEqual({ ...all, xCommutesWithA: false, won: false });
    // The other trivial split U = I ⊗ U: U does not commute with B.
    expect(flags(answer(key, standIn(10), U))).toEqual({ ...all, yCommutesWithB: false, won: false });
    // Right X and Y, key multiplied in the wrong order.
    expect(flags(answer(matMul(matMul(x, y), V), x, y))).toEqual({ ...all, keyMatches: false, won: false });
    // A key that differs from the shared key in a single cell.
    const nearly = key.map((row, r) => row.map((v, s) => (r === 9 && s === 9 ? v + 1 : v)));
    expect(flags(answer(nearly, x, y))).toEqual({ ...all, keyMatches: false, won: false });
    // Giving up fails everything.
    expect(flags({ gaveUp: true })).toEqual({ productIsU: false, xCommutesWithA: false, yCommutesWithB: false, keyMatches: false, won: false });
  });

  it('does not count U ⊗ V as a recovered key, even in an exchange where it equals the key', () => {
    const instance = fixture.designers_uv_is_key;
    const session = sessionOf(instance, 'designers');
    const uv = matMul(instance.U, instance.V);
    expect(uv).toEqual(instance.key);
    const result = evaluateKeyRecovery(answer(uv, instance.U, standIn(10)), session);
    expect(result).toMatchObject({ keyMatches: true, productIsU: true, xCommutesWithA: false, won: false });
    expect(explainKeyRecovery(result).title).toBe('X does not commute with A');
  });

  it('counts the trivial split as a win when U itself commutes with A, as the card says', async () => {
    const session = sessionOf(fixture.non_negative_u_commutes_with_a, 'non-negative');
    const outcome = await play(createTropicalKeyChallenge('general', { session }), wire(trivialSplit(session)));
    expect(outcome).toMatchObject({ won: true, title: 'Shared key recovered' });
  });

  it('names the first thing that went wrong in plain words', () => {
    const session = designers();
    const { A, B, U, V, key } = fixture.designers;
    const scan = fixture.designers.scan!;
    const x = scalarMul(scan.c, matPow(A, scan.i));
    const y = matPow(B, scan.j);
    const say = (a: KeyAnswer): string => {
      const { title, detail } = explainKeyRecovery(evaluateKeyRecovery(a, session));
      return `${title}: ${detail}`;
    };
    expect(say(answer(key, x, y))).toBe(
      'Shared key recovered: Your key equals the key that Alice and Bob share in all 100 cells. X commutes with A, Y commutes with B and X ⊗ Y = U, so X ⊗ V ⊗ Y is their key.',
    );
    expect(say({ gaveUp: true })).toBe('No answer for this game: Your program returned () because it found nothing. This game counts as lost.');
    expect(say(answer(key, matPow(A, scan.i), y))).toBe(
      `X ⊗ Y is not U: X ⊗ Y differs from U in 100 of 100 cells. Every cell of X ⊗ Y is off by the same number, ${-scan.c}, so one constant is missing.`,
    );
    expect(say(answer(key, A, B))).toBe(`X ⊗ Y is not U: X ⊗ Y differs from U in ${diffCells(matMul(A, B), U).length} of 100 cells.`);
    // One entry of X made much smaller changes X ⊗ Y in one row only.
    const lowered = x.map((row, r) => row.map((v, s) => (r === 0 && s === 0 ? v - 1e12 : v)));
    const changed = diffCells(matMul(lowered, y), U).length;
    expect(changed).toBeGreaterThan(0);
    expect(changed).toBeLessThanOrEqual(10);
    expect(say(answer(key, lowered, y))).toBe(`X ⊗ Y is not U: X ⊗ Y differs from U in ${changed} of 100 cells.`);
    const xWrong = diffCells(matMul(U, A), matMul(A, U)).length;
    const yWrong = diffCells(matMul(U, B), matMul(B, U)).length;
    expect(xWrong).not.toBe(diffCells(matMul(U, B), matMul(B, U)).length);
    expect(say(answer(key, U, standIn(10)))).toBe(
      `X does not commute with A: X ⊗ A and A ⊗ X differ in ${xWrong} of 100 cells. A matrix built only from powers of A, such as a tropical polynomial in A, always commutes with A.`,
    );
    expect(yWrong).not.toBe(diffCells(matMul(U, A), matMul(A, U)).length);
    expect(say(answer(key, standIn(10), U))).toBe(
      `Y does not commute with B: Y ⊗ B and B ⊗ Y differ in ${yWrong} of 100 cells. A matrix built only from powers of B always commutes with B.`,
    );
    const nearly = key.map((row, r) => row.map((v, s) => (r === 9 && s === 9 ? v + 1 : v)));
    expect(say(answer(nearly, x, y))).toBe(
      'X and Y are right, the key is not: X and Y meet all three conditions, so X ⊗ V ⊗ Y is the shared key. Your key differs from it in 1 of 100 cells. Multiply in this order: X, then V, then Y.',
    );
    expect(matMul(matMul(x, V), y)).toEqual(key);
  });

  it('reads key, X and Y strictly and stops the game on a wrong type, a bad entry or misuse of info()', async () => {
    const { key, U } = fixture.designers;
    const good = [key, U, standIn(10)];
    expect(readKeyAnswer(good, 10)).toEqual({ gaveUp: false, key, x: U, y: standIn(10) });
    expect(readKeyAnswer([], 10)).toEqual({ gaveUp: true });
    const refused = (raw: unknown): string => {
      try {
        readKeyAnswer(raw, 10);
      } catch (error) {
        return (error as Error).message;
      }
      return 'accepted';
    };
    const three = 'recover(oracle) must return three matrices, as in return key, X, Y (or return () when it finds nothing), but it returned';
    expect(refused(key)).toBe(`${three} a list of 10 items.`);
    expect(refused([key, U])).toBe(`${three} a list of 2 items.`);
    expect(refused([key, U, U, U])).toBe(`${three} a list of 4 items.`);
    expect(refused({ key, x: U, y: U })).toBe(`${three} a dictionary.`);
    expect(refused(null)).toBe(`${three} nothing.`);
    expect(refused(7)).toBe(`${three} a whole number.`);
    expect(refused('key')).toBe(`${three} text.`);
    expect(refused(new Uint8Array(3))).toBe(`${three} bytes.`);
    expect(refused([key.slice(1), U, U])).toBe('The key must be a list of 10 rows, each a list of 10 whole numbers, but it is a list of 9 items.');
    expect(refused([key, [...U, U[0]], U])).toBe('X must be a list of 10 rows, each a list of 10 whole numbers, but it is a list of 11 items.');
    expect(refused([key, [...U.slice(0, 9), U[9]!.slice(1)], U])).toBe('Row 9 of X must be a list of 10 whole numbers, but it is a list of 9 items.');
    expect(refused([key, 5, U])).toBe('X must be a list of 10 rows, each a list of 10 whole numbers, but it is a whole number.');
    expect(refused([key, U, [...U.slice(0, 9), [...U[9]!, 0]]])).toBe('Row 9 of Y must be a list of 10 whole numbers, but it is a list of 11 items.');
    const withEntry = (value: unknown) => [key.map((row, r) => row.map((v, s) => (r === 2 && s === 5 ? value : v))), U, U];
    expect(refused(withEntry(2.5))).toBe('key[2][5] must be a whole number, but it is a number with a fractional part.');
    expect(refused(withEntry(true))).toBe('key[2][5] must be a whole number, but it is True.');
    expect(refused(withEntry('12'))).toBe('key[2][5] must be a whole number, but it is text.');
    expect(refused(withEntry(null))).toBe('key[2][5] must be a whole number, but it is nothing.');
    expect(refused(withEntry(ENTRY_LIMIT + 1))).toBe('key[2][5] is too large. Every entry must lie between -10**15 and 10**15.');
    expect(refused(withEntry(-ENTRY_LIMIT - 1))).toBe('key[2][5] is too large. Every entry must lie between -10**15 and 10**15.');
    expect(refused(withEntry(1e300))).toBe('key[2][5] is too large. Every entry must lie between -10**15 and 10**15.');
    expect(refused(withEntry(ENTRY_LIMIT))).toBe('accepted');
    expect(refused(withEntry(-ENTRY_LIMIT))).toBe('accepted');

    const game = createTropicalKeyChallenge('heuristic', { session: designers() });
    expect(() => game.parseResult([key, U])).toThrow(/three matrices/);
    await expect(game.oracles.info!('please')).rejects.toThrow(/nothing between the parentheses/);
    await expect(game.oracles.info!(null)).rejects.toThrow(/ended/);

    for (const empty of [undefined, null, []]) await expect(createTropicalKeyChallenge('general', { session: nonNegative() }).oracles.info!(empty)).resolves.toBeTruthy();
    const busy = createTropicalKeyChallenge('general', { session: nonNegative() });
    for (let call = 0; call < INFO_LIMIT; call += 1) await busy.oracles.info!(null);
    await expect(busy.oracles.info!(null)).rejects.toThrow(/at most 8 calls/);
    expect(Object.keys(busy.oracles)).toEqual(['info']);
  });

  it('records what was checked, the parameters and the secret degrees after the game', async () => {
    const session = designers();
    const scan = fixture.designers.scan!;
    const x = scalarMul(scan.c, matPow(fixture.designers.A, scan.i));
    const y = matPow(fixture.designers.B, scan.j);
    const outcome = await play(createTropicalKeyChallenge('heuristic', { session }), [fixture.designers.key, x, y]);
    expect(outcome.won).toBe(true);
    expect(outcome.record).toEqual({
      exercise: 'heuristic',
      parameters: "Designers' parameters",
      gave_up: false,
      product_equals_u: true,
      x_commutes_with_a: true,
      y_commutes_with_b: true,
      key_matches: true,
      key_cells_wrong: 0,
      alice_degrees: [fixture.designers.p1.length - 1, fixture.designers.p2.length - 1],
      bob_degrees: [fixture.designers.q1.length - 1, fixture.designers.q2.length - 1],
    });
    const lost = await play(createTropicalKeyChallenge('general', { session: nonNegative() }), []);
    expect(lost.record).toMatchObject({ exercise: 'general', parameters: 'Non-negative entries', gave_up: true, key_matches: false, key_cells_wrong: 100 });
  });
});

