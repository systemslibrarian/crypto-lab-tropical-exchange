/**
 * One deliberate mistake per entry, in the code that decides who wins the Challenge.
 * check-challenge-mutations.mjs applies them one at a time and requires the named test to fail.
 */
export const sourceFile = 'src/challenge/tropical-key.ts';
export const testFile = 'src/challenge/tropical-key.test.ts';

const contract = 'pins the presets, the free calls, the entry bound and exactly what info() discloses';
const fixtureAnswers = 'accepts the fixture’s own answers: the scan split and the general attack’s coefficients';
const fresh = 'is won by the worked attacks in fresh games and never by the trivial split';
const newGame = 'draws new matrices and new secrets for every game';
const conditions = 'needs X ⊗ Y = U, X commuting with A, Y commuting with B and the shared key, each on its own';
const uvIsKey = 'does not count U ⊗ V as a recovered key, even in an exchange where it equals the key';
const explain = 'names the first thing that went wrong in plain words';
const errors = 'reads key, X and Y strictly and stops the game on a wrong type, a bad entry or misuse of info()';
const record = 'records what was checked, the parameters and the secret degrees after the game';
const shortcut = 'counts the trivial split as a win when U itself commutes with A, as the card says';

const WON = 'won: conditions.productEqualsU && conditions.xCommutesWithA && conditions.yCommutesWithB && keyMatches,';

export const mutations = [
  // The four win conditions, each dropped from the rule on its own.
  { name: 'X ⊗ Y need not equal U', owner: conditions,
    before: WON, after: 'won: conditions.xCommutesWithA && conditions.yCommutesWithB && keyMatches,' },
  { name: 'X need not commute with A', owner: conditions,
    before: WON, after: 'won: conditions.productEqualsU && conditions.yCommutesWithB && keyMatches,' },
  { name: 'Y need not commute with B', owner: conditions,
    before: WON, after: 'won: conditions.productEqualsU && conditions.xCommutesWithA && keyMatches,' },
  { name: 'the key need not match', owner: conditions,
    before: WON, after: 'won: conditions.productEqualsU && conditions.xCommutesWithA && conditions.yCommutesWithB,' },
  { name: 'a matrix equal to U is never accepted as X', owner: shortcut,
    before: 'const conditions = checkBreakConditions(transcript, x, y);',
    after: 'const conditions = matEq(x, transcript.u) ? { ...checkBreakConditions(transcript, x, y), xCommutesWithA: false } : checkBreakConditions(transcript, x, y);' },
  { name: 'only the key is checked', owner: uvIsKey,
    before: WON, after: 'won: keyMatches,' },
  { name: 'the key is compared with U instead of the shared key', owner: fixtureAnswers,
    before: 'const keyMatches = matEq(key, session.aliceKey) && matEq(key, session.bobKey);',
    after: 'const keyMatches = matEq(key, publicView(session).u);' },
  { name: 'giving up counts as a win', owner: conditions,
    before: "      keyMatches: false,\n      won: false,",
    after: "      keyMatches: false,\n      won: true," },

  // Reading the answer.
  { name: 'an empty answer is not read as giving up', owner: errors,
    before: 'if (Array.isArray(raw) && raw.length === 0) return { gaveUp: true };',
    after: '' },
  { name: 'a fourth matrix is accepted', owner: errors,
    before: 'if (!Array.isArray(raw) || raw.length !== 3) {',
    after: 'if (!Array.isArray(raw) || raw.length < 3) {' },
  { name: 'a matrix may have too few rows', owner: errors,
    before: 'if (!Array.isArray(raw) || raw.length !== n) {',
    after: 'if (!Array.isArray(raw) || raw.length > n) {' },
  { name: 'a row may be too long', owner: errors,
    before: 'if (!Array.isArray(row) || row.length !== n) {',
    after: 'if (!Array.isArray(row) || row.length < n) {' },
  { name: 'a matrix may have too many rows', owner: errors,
    before: 'if (!Array.isArray(raw) || raw.length !== n) {',
    after: 'if (!Array.isArray(raw) || raw.length < n) {' },
  { name: 'a row may be too short', owner: errors,
    before: 'if (!Array.isArray(row) || row.length !== n) {',
    after: 'if (!Array.isArray(row) || row.length > n) {' },
  { name: 'X and Y are swapped when the answer is read', owner: errors,
    before: 'const [key, x, y] = raw.map((matrix, index) => readMatrix(matrix, NAMES[index]!, n));',
    after: 'const [key, y, x] = raw.map((matrix, index) => readMatrix(matrix, NAMES[index]!, n));' },
  { name: 'entries may be fractions', owner: errors,
    before: "if (typeof entry !== 'number' || !Number.isInteger(entry)) {",
    after: "if (typeof entry !== 'number') {" },
  { name: 'entries may be text or True', owner: errors,
    before: "if (typeof entry !== 'number' || !Number.isInteger(entry)) {",
    after: "if (typeof entry === 'number' && !Number.isInteger(entry)) {" },
  { name: 'the entry bound is not checked', owner: errors,
    before: 'if (Math.abs(entry) > ENTRY_LIMIT) {',
    after: 'if (Number.isNaN(entry)) {' },
  { name: 'the entry bound is wider than the page says', owner: contract,
    before: 'export const ENTRY_LIMIT = 10 ** 15;',
    after: 'export const ENTRY_LIMIT = 10 ** 16;' },
  { name: 'info() accepts an argument', owner: errors,
    before: 'const empty = argument === null || argument === undefined || (Array.isArray(argument) && argument.length === 0);',
    after: 'const empty = true;' },
  { name: 'more free calls than the page says', owner: contract,
    before: 'export const INFO_LIMIT = 8;',
    after: 'export const INFO_LIMIT = 9;' },
  { name: 'the game allows one free call more than its limit', owner: errors,
    before: 'publicLimit: INFO_LIMIT,',
    after: 'publicLimit: INFO_LIMIT + 1,' },

  // What info() discloses.
  { name: 'info() gives B in place of A', owner: contract,
    before: 'A: copyMatrix(transcript.a),',
    after: 'A: copyMatrix(transcript.b),' },
  { name: 'info() gives U in place of V', owner: contract,
    before: 'V: copyMatrix(transcript.v),',
    after: 'V: copyMatrix(transcript.u),' },
  { name: 'info() hides the degree bound', owner: contract,
    before: 'max_degree: maxDegree,',
    after: 'max_degree: 0,' },
  { name: 'info() also hands out the key', owner: contract,
    before: 'max_degree: maxDegree,',
    after: 'max_degree: maxDegree,\n    key: copyMatrix(session.aliceKey),' },

  // What each game draws.
  { name: 'the general exercise plays the designers’ parameters', owner: newGame,
    before: "  general: 'non-negative',",
    after: "  general: 'designers'," },
  { name: 'the scan exercise plays the non-negative parameters', owner: newGame,
    before: "  heuristic: 'designers',",
    after: "  heuristic: 'non-negative'," },
  { name: 'every game replays the first exchange', owner: newGame,
    before: 'const session = runExchange({ preset: presetById(EXERCISE_PRESET[exercise]), source });',
    after: 'const session = (((globalThis as unknown as { __games?: Record<string, Session> }).__games ??= {})[exercise] ??= runExchange({ preset: presetById(EXERCISE_PRESET[exercise]), source }));' },

  // What the student is told after a game.
  { name: 'the missing constant is reported with the wrong sign', owner: explain,
    before: 'row.map((value, s) => value - transcript.u[r]![s]!)',
    after: 'row.map((value, s) => transcript.u[r]![s]! - value)' },
  { name: 'a constant is reported when the cells are off by different amounts', owner: explain,
    before: 'productOffset: !conditions.productEqualsU && offsets.size === 1',
    after: 'productOffset: !conditions.productEqualsU && offsets.size >= 1' },
  { name: 'the product is reported wrong in every cell', owner: explain,
    before: 'productCellsWrong: diffCells(product, transcript.u).length,',
    after: 'productCellsWrong: cells,' },
  { name: 'the count for X compares X with B', owner: explain,
    before: 'xCellsWrong: diffCells(matMul(x, transcript.a), matMul(transcript.a, x)).length,',
    after: 'xCellsWrong: diffCells(matMul(x, transcript.b), matMul(transcript.b, x)).length,' },
  { name: 'the count for Y compares Y with A', owner: explain,
    before: 'yCellsWrong: diffCells(matMul(y, transcript.b), matMul(transcript.b, y)).length,',
    after: 'yCellsWrong: diffCells(matMul(y, transcript.a), matMul(transcript.a, y)).length,' },
  { name: 'the cell count is wrong', owner: explain,
    before: 'const cells = transcript.u.length * transcript.u.length;',
    after: 'const cells = transcript.u.length;' },
  { name: 'the key message names the wrong order', owner: explain,
    before: 'Multiply in this order: X, then V, then Y.',
    after: 'Multiply in this order: X, then Y, then V.' },
  { name: 'the record swaps Alice’s degrees', owner: record,
    before: 'alice_degrees: [session.alice.first.length - 1, session.alice.second.length - 1],',
    after: 'alice_degrees: [session.alice.second.length - 1, session.alice.first.length - 1],' },
  { name: 'the record names the parameters by their id', owner: record,
    before: 'parameters: presetById(session.preset).label,',
    after: 'parameters: session.preset,' },
  { name: 'a lost game is reported as recovered', owner: explain,
    before: "      title: 'No answer for this game',",
    after: "      title: 'Shared key recovered'," },
];
