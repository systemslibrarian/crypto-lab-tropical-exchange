/**
 * student-challenge.ts — The words and settings of the Challenge panel.
 *
 * The panel itself is a shared component. The game and its rules are in challenge/tropical-key.ts.
 */

import 'crypto-lab-hidden-bit/experiments/style.css';
import {
  mountStudentWorkspace,
  type StudentExercise,
  type StudentWorkspace,
} from 'crypto-lab-hidden-bit/experiments';

import generalSolution from '../python/solutions/general.py?raw';
import heuristicSolution from '../python/solutions/heuristic.py?raw';
import generalStarter from '../python/starters/general.py?raw';
import heuristicStarter from '../python/starters/heuristic.py?raw';
import { INFO_LIMIT, createTropicalKeyChallenge, type KeyAnswer } from './challenge/tropical-key.js';

/** The shared panel can also run JavaScript. This lab offers Python only, so this is never shown. */
const UNUSED_JAVASCRIPT = 'async function attack() { return []; }';

const INPUT_HINT =
  'Return three 10 × 10 matrices: return key, X, Y. A matrix is a list of 10 rows, and a row is a list of 10 whole numbers. Return () when your program finds nothing in a game.';

const API_HINT =
  'def recover(oracle) -> tuple[list, list, list]. Call oracle.info() with nothing between the parentheses. It returns a dictionary with "A", "B", "U" and "V", each a list of 10 rows of 10 whole numbers, and "max_degree", the largest degree a secret polynomial can have (10).';

const SUCCESS =
  'Success is the share of fresh games you won. A game counts as won only when X ⊗ Y = U, X commutes with A, Y commutes with B, and your key equals the key that Alice and Bob share in all 100 cells. The result is about this lab’s 10 × 10 exchange at one set of parameters.';

const BUDGET = `Reading the public values is free, and you may do it up to ${INFO_LIMIT} times. You get one answer per game, and your program has 4 seconds per game.`;

const PRODUCT =
  'X ⊗ Y is the tropical product: cell [i][j] is the minimum over k of X[i][k] + Y[k][j]. The function mul(X, Y) in the starter computes it. X commutes with A when X ⊗ A = A ⊗ X.';

const POWERS =
  'A^i is the tropical power A ⊗ A ⊗ … ⊗ A with i factors; the other tabs write it A^⊗ⁱ. For a number c, c ⊗ A^i adds c to every entry of A^i.';

const SHORTCUTS =
  'Two shortcuts also win some games here. In about 5 exchanges in 100, U itself commutes with A, so X = U and Y = the identity (with 10**15 in place of infinity) already work. In about 5 others, U commutes with B, so X = the identity and Y = U work. A program that tries only these two and the scan wins about 1 game in 10.';

const NO_INFINITY =
  'The game does not accept infinity. Where a matrix you return needs the tropical infinity, write a large number such as 10**15.';

const READING = [
  {
    href: 'https://doi.org/10.1515/jmc-2016-0064',
    label: 'Kotov and Ushakov (2018): the analysis that published both attacks',
  },
  {
    href: 'https://doi.org/10.1080/00927872.2013.766827',
    label: 'Grigoriev and Shpilrain (2014): the exchange and its proposed parameters',
  },
];

const QUICK_REFERENCE =
  'In this lab, recover(oracle) returns three matrices, for example return key, X, Y. A matrix is a list of rows, and a row is a list of whole numbers: A[2][5] is row 2, column 5. return () gives up the game, which counts as lost.';

export const heuristic: StudentExercise<KeyAnswer> = {
  id: 'tropical-heuristic',
  label: 'The scan at the designers’ parameters',
  description:
    'At the parameters that the designers proposed, one term of each secret polynomial is usually the smallest in every cell, so the other terms do not change the result. Then U = c ⊗ A^i ⊗ B^j for one pair (i, j) and one number c.',
  inputHint: INPUT_HINT,
  apiHint: API_HINT,
  metric: { kind: 'recovery', explanation: SUCCESS },
  card: {
    construction:
      'A and B are public 10 × 10 matrices with entries from −10^10 to 10^10. Alice sends U = p1(A) ⊗ p2(B) and Bob sends V = q1(A) ⊗ q2(B). Each secret polynomial has a degree from 1 to 10 and coefficients from −1000 to 1000, as the designers proposed. Both parties then compute the same key.',
    game:
      'You receive A, B, U and V. Find X that commutes with A and Y that commutes with B, with X ⊗ Y = U. Then X ⊗ V ⊗ Y is the shared key. Return the key, X and Y.',
    budget: BUDGET,
    predict:
      'Before you run anything, predict your success rate. The lab lists 97% from the paper for this attack, and its own trials measured 96.9%. Can a program that looks for one single term reach 100%?',
    notes: [
      PRODUCT,
      POWERS,
      'A tropical polynomial is p(A) = min over i of (cᵢ + A^i), cell by cell, with A^0 the identity: 0 on the diagonal and infinity elsewhere. Any such matrix commutes with A.',
      NO_INFINITY,
    ],
    links: READING,
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: heuristicStarter, apiHint: API_HINT },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: heuristicSolution,
    title: 'Scan for a constant difference',
    prediction: 'About 97 games in 100. In 10 games, expect 9 or 10 wins.',
    explanation:
      'The program tries each pair (i, j) and subtracts A^i ⊗ B^j from U. When the difference is the same number c in every cell, U = c ⊗ A^i ⊗ B^j exactly. X = c ⊗ A^i is built from A alone, so it commutes with A, and Y = B^j commutes with B. Then X ⊗ V ⊗ Y = q1(A) ⊗ X ⊗ Y ⊗ q2(B) = q1(A) ⊗ U ⊗ q2(B), which is the key that Bob computes. The scan fails when no single term is the smallest everywhere, mostly when a secret polynomial has degree 1. Then it returns () and loses that game. This exchange has no fixed version: the second exercise changes the parameters, which stops this scan but not the general attack.',
  },
  createGame: () => createTropicalKeyChallenge('heuristic'),
};

export const general: StudentExercise<KeyAnswer> = {
  id: 'tropical-general',
  label: 'The general attack at non-negative entries',
  description:
    'With every entry and every coefficient non-negative, no single term is the smallest everywhere, and the scan almost never finds anything. The general attack solves for all the coefficients of X and Y at once.',
  inputHint: INPUT_HINT,
  apiHint: API_HINT,
  metric: { kind: 'recovery', explanation: SUCCESS },
  card: {
    construction:
      'The same exchange, but every entry of A and B and every coefficient is from 0 to 10^10. This looks like a repair: the scan from the first exercise finds the key in only about 2 exchanges in 100 here.',
    game:
      'You receive A, B, U and V. Look for X = min over i of (xᵢ + A^i) and Y = min over j of (yⱼ + B^j), with i and j from 0 to 10. Such an X commutes with A and such a Y commutes with B, so only X ⊗ Y = U is left to solve. Return the key, X and Y.',
    budget: BUDGET,
    predict:
      'Before you run anything, decide whether non-negative parameters make this exchange safe. How often should a program that solves X ⊗ Y = U in this form win?',
    notes: [
      SHORTCUTS,
      PRODUCT,
      POWERS,
      'Cell by cell, X ⊗ Y = U says that the minimum over (i, j) of xᵢ + yⱼ + Tᵢⱼ is 0, where Tᵢⱼ = A^i ⊗ B^j − U. Let mᵢⱼ be the smallest entry of Tᵢⱼ. The rule holds when xᵢ + yⱼ ≥ −mᵢⱼ for every pair (i, j), and xᵢ + yⱼ = −mᵢⱼ for a set of pairs, called a cover: the cells where these Tᵢⱼ equal their mᵢⱼ must together include all 100 cells.',
      'With wⱼ = −yⱼ, each of these rules says that one unknown minus another is at most a number. The Bellman–Ford shortest-path method decides whether such rules have a solution, and the distances it computes are one solution. The tab “The General Attack” shows this on one exchange.',
      NO_INFINITY,
    ],
    links: READING,
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: generalStarter, apiHint: API_HINT },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: generalSolution,
    title: 'Solve for every coefficient at once',
    prediction: 'Every game: 100% success. The lab’s trials found the key in 200 of 200 exchanges at every parameter set.',
    explanation:
      'The program looks for X and Y as tropical polynomials in A and B, so they commute with A and B by construction. X ⊗ Y = U then becomes rules on the unknown coefficients. The program chooses the pairs that must be equal one at a time, always for the cell with the fewest choices left, and asks Bellman–Ford whether the rules still have a solution. When they do not, it goes back and tries another pair. Alice’s own coefficients are one solution, so a solution always exists, and any solution gives the shared key. Non-negative parameters stop the scan, but not this attack. The two shortcuts on the card win only in the few exchanges where U itself commutes with A or with B.',
  },
  createGame: () => createTropicalKeyChallenge('general'),
};

export function mountTropicalExchangeChallenge(panel: HTMLElement): StudentWorkspace {
  panel.classList.add('student-workspace');
  return mountStudentWorkspace(panel, {
    exercises: [heuristic, general],
    kind: 'Recover',
    level: 'Advanced',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Recover the shared key of a tropical key exchange from the public messages alone.',
    intro:
      'The tabs before this one run the two published attacks for you. Now you write them yourself in Python and measure how often they work. Your program is an eavesdropper, someone who only listens: it sees A, B and the two messages U and V. It returns the key, together with two matrices X and Y that show why the key is right.',
    rules:
      'Every game runs a new exchange: new matrices A and B, and new secret polynomials for Alice and Bob. You win a game when X ⊗ Y = U, X commutes with A (X ⊗ A = A ⊗ X), Y commutes with B (Y ⊗ B = B ⊗ Y), and your key equals the key that Alice and Bob share in all 100 cells. A program that returns () gives up the game, which counts as lost. An exception, a wrong return type or a timeout stops the run as an error. It is never counted as a win.',
    runtimeHint:
      'Every game starts your program again from the beginning, with a new exchange. Your Python runs inside this page, in a separate worker. A program that needs more than 4 seconds is stopped, and the next run starts clean.',
    traceHint:
      'This shows the calls your program made and what the game decided. The secret polynomials of Alice and Bob are never sent to your program.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Before you run anything, write down the success rate you expect for each exercise.',
        'Run the first starter without changing it. X = A and Y = B commute with A and B. Explain why the starter still wins no game.',
        'Write the scan. Run 20 games and compare your success rate with the 97% from the paper and the lab’s own 96.9%.',
        'Run your scan on the second exercise. Then write the general attack and run it there.',
        'Explain in two sentences why non-negative parameters did not make the exchange safe.',
      ],
      handIn: 'Hand in your two programs, the exported results of each exercise and your two sentences.',
    },
    defaultTrials: 10,
    maxTrials: 20,
    pythonKit: { href: 'tropical-exchange-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'tropical-exchange-challenge.json',
    onMount: (mounted) => {
      // The shared quick reference says that recover() returns bytes. In this lab it returns three matrices.
      for (const item of mounted.querySelectorAll('#student-python-reference li')) {
        const text = item.textContent ?? '';
        if (text.includes('recover returns bytes')) item.replaceChildren(QUICK_REFERENCE);
        else if (text.includes('byte format on the card')) item.remove();
      }
      // The printed-output box and its section carry the same name; give the box its own.
      const output = mounted.querySelector('#student-output');
      output?.removeAttribute('aria-labelledby');
      output?.setAttribute('aria-label', 'Printed text of the last game');
    },
  });
}
