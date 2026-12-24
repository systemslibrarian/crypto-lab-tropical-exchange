# Tropical Exchange Python kit

This kit plays the same games as the
[Challenge on the page](https://systemslibrarian.github.io/crypto-lab-tropical-exchange/#challenge),
on your own computer. You need Python 3.10 or newer. There is nothing to install.

## Start here

1. Open `starters/heuristic.py` and read it. It already reads the public values and multiplies
   tropical matrices for you.
2. Run it. It returns X = A and Y = B, so it wins no games yet.

   ```sh
   python3 run_game.py starters/heuristic.py
   ```

3. Change the program until it wins. Then do the same with `starters/general.py`.

On Windows, type `py` instead of `python3`.

## The game

Tropical (min-plus) algebra keeps the whole numbers and changes the two operations:
`a ⊕ b = min(a, b)` and `a ⊗ b = a + b`. For matrices,
`(X ⊗ Y)[i][j]` is the minimum over `k` of `X[i][k] + Y[k][j]`.

A and B are public 10 × 10 matrices with A ⊗ B ≠ B ⊗ A. Alice picks two secret polynomials
p1 and p2 and sends U = p1(A) ⊗ p2(B). Bob picks q1 and q2 and sends V = q1(A) ⊗ q2(B). Both
then compute the same key, p1(A) ⊗ V ⊗ p2(B) = q1(A) ⊗ U ⊗ q2(B). A^i is the tropical power
A ⊗ A ⊗ ... ⊗ A with i factors, and for a number c, c ⊗ A^i adds c to every entry of A^i. A
tropical polynomial is p(A) = min over i of (c_i + A^i), cell by cell, where A^0 is the
identity (0 on the diagonal, infinity elsewhere). Each secret polynomial has a degree from 1 to 10.

Your program is the eavesdropper: it only listens. `oracle.info()` returns a dictionary with `"A"`, `"B"`, `"U"`
and `"V"` (each a list of 10 rows of 10 whole numbers) and `"max_degree"` (10). Call it with
nothing between the parentheses, at most 8 times per game. Nothing else is offered.

`recover(oracle)` returns three matrices: `return key, X, Y`. You win a game when all four hold:

1. X ⊗ Y = U in every cell;
2. X ⊗ A = A ⊗ X: X commutes with A;
3. Y ⊗ B = B ⊗ Y: Y commutes with B;
4. your key equals the key that Alice and Bob share, in every cell.

When 1 to 3 hold, X ⊗ V ⊗ Y is the shared key. Condition 4 asks you to compute it. Conditions
1 to 3 are there because U ⊗ V alone is sometimes the key: in about 1 exchange in 100 at the
designers' parameters, and in about 1 in 4 at non-negative entries. A key without X and Y does
not count.

Every entry must be a whole number between -10**15 and 10**15; the true values are all much
smaller. The game does not accept infinity (`float("inf")`), so where a matrix you return needs
the tropical infinity, write a large number such as 10**15 instead. If your program finds
nothing, `return ()`: the game counts as lost. An exception, a wrong return type or a timeout
ends the run as an error, never as a win.

## The two exercises

| File | Parameters | What to expect |
| --- | --- | --- |
| `heuristic.py` | the designers' own: entries of A and B from -10^10 to 10^10, coefficients from -1000 to 1000 | about 97 games in 100 for the scan in the worked solution |
| `general.py` | non-negative: entries and coefficients from 0 to 10^10 | every game for the general attack; the scan wins about 2 in 100 here, and the shortcuts below about 1 in 10 |

The lab lists the published rates: 97% and 2% for the scan at these two parameter sets, and
100% for the general attack. The lab's own trials measured 96.9% (969 of 1,000) and 2.3% for
the scan, and 200 of 200 for the general attack. Compare your own rate with these numbers.

At non-negative entries, two shortcuts also win some games. In about 5 exchanges in 100, U
itself commutes with A, so X = U and Y = the identity (with 10**15 in place of infinity)
already work. In about 5 others, U commutes with B, so X = the identity and Y = U work. A
program that tries only these two and the scan wins about 1 game in 10. The general attack
wins every game.

For the general attack, look for X = min over i of (x_i + A^i) and Y = min over j of (y_j + B^j),
with i and j from 0 to 10: such an X commutes with A and such a Y commutes with B, so only
X ⊗ Y = U is left. Cell by cell, X ⊗ Y = U says that the minimum over (i, j) of
x_i + y_j + T_ij is 0, where T_ij = A^i ⊗ B^j - U. With m_ij the smallest entry of T_ij, the rule
holds when x_i + y_j >= -m_ij for every pair (i, j), and x_i + y_j = -m_ij for a set of pairs,
called a cover: the cells where these T_ij equal their m_ij must together include all 100 cells.
With w_j = -y_j, each rule says that one unknown minus another is at most a number; the
Bellman-Ford shortest-path method decides whether such rules have a solution, and the distances
it computes are one solution.

`run_game.py` prints what happened in each game, then your success rate with a 95% interval.
Add `--trials 20` to play more games.

As on the page, your program runs in its own Python process and gets only the methods of the oracle.
The secret values stay in the other process. Your program may use 4 seconds for each game. An error, a
broken rule or more time than that ends the whole run, and the stopped game is not a win and not a loss.

## What is in the kit

- `starters/`: programs for you to finish.
- `solutions/`: one worked answer for each exercise. Try it yourself first.
- `oracle.py`: the exchange and the rules of the game.
- `run_game.py`: plays the games and counts the wins.
- `labkit/separate_process.py`: runs your program in its own process.
- `labkit/`: small helper functions. You do not need to read them.
- `tests/` and `fixtures/`: checks for the kit itself. Run them with
  `python3 -m unittest discover -s tests`.

This exchange is a teaching toy at the sizes the lab uses. Nothing here is a judgement on other
uses of tropical algebra in cryptography.
