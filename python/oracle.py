"""The Tropical Exchange game: listen to one key exchange and recover the shared key.

Tropical (min-plus) algebra keeps the integers and changes the two operations:

    a (+) b = min(a, b)        a (x) b = a + b
    (X (x) Y)[i][j] = min over k of X[i][k] + Y[k][j]

Public: two 10 x 10 matrices A and B. Alice picks two secret polynomials p1, p2 and sends
U = p1(A) (x) p2(B). Bob picks q1, q2 and sends V = q1(A) (x) q2(B). Both then compute the same
key K = p1(A) (x) V (x) p2(B) = q1(A) (x) U (x) q2(B).

Every game runs a new exchange. Your program sees A, B, U and V, and returns three matrices:
the key, and the two matrices X and Y that produced it. You win when X (x) Y = U, X commutes
with A, Y commutes with B, and your key equals the key that Alice and Bob share.

This file is a separate Python version of the game on the page. It uses only the Python
standard library.
"""

import math
import secrets
from collections import namedtuple

EXERCISES = ("heuristic", "general")
INFO_LIMIT = 8
ENTRY_LIMIT = 10**15
INF = math.inf

Preset = namedtuple("Preset", "label n matrix_lo matrix_hi coefficient_lo coefficient_hi degree_lo degree_hi")

# The two parameter sets of the lab that the exercises use.
PRESETS = {
    "heuristic": Preset("Designers' parameters", 10, -10**10, 10**10, -1000, 1000, 1, 10),
    "general": Preset("Non-negative entries", 10, 0, 10**10, 0, 10**10, 1, 10),
}

Session = namedtuple("Session", "preset a b u v key p1 p2 q1 q2")
Evaluation = namedtuple(
    "Evaluation",
    "gave_up product_is_u x_commutes_with_a y_commutes_with_b key_matches won "
    "product_cells_wrong x_cells_wrong y_cells_wrong key_cells_wrong product_offset cells",
)
Result = namedtuple("Result", "won title detail")


# ---------- Tropical matrices ----------

def tropical_mul(x, y):
    """(x (x) y)[i][j] = min over k of x[i][k] + y[k][j]."""
    n = len(x)
    return [[min(x[i][k] + y[k][j] for k in range(n)) for j in range(n)] for i in range(n)]


def identity(n):
    """The tropical identity: 0 on the diagonal, +infinity elsewhere."""
    return [[0 if i == j else INF for j in range(n)] for i in range(n)]


def evaluate_poly(coefficients, m):
    """p(m) = min over i of coefficients[i] + m^i, with m^0 the identity (lowest degree first)."""
    n = len(m)
    result = [[INF] * n for _ in range(n)]
    power = identity(n)
    for index, c in enumerate(coefficients):
        if index > 0:
            power = tropical_mul(power, m)
        result = [[min(result[i][j], c + power[i][j]) for j in range(n)] for i in range(n)]
    return result


def cells_wrong(x, y):
    return sum(1 for row_x, row_y in zip(x, y) for a, b in zip(row_x, row_y) if a != b)


# ---------- One exchange ----------

def _uniform(lo, hi):
    return lo + secrets.randbelow(hi - lo + 1)


def _matrix(preset):
    return [[_uniform(preset.matrix_lo, preset.matrix_hi) for _ in range(preset.n)] for _ in range(preset.n)]


def _poly(preset):
    degree = _uniform(preset.degree_lo, preset.degree_hi)
    return [_uniform(preset.coefficient_lo, preset.coefficient_hi) for _ in range(degree + 1)]


def run_exchange(preset, a, b, p1, p2, q1, q2):
    """Both parties' messages and keys. Each key is computed the way its owner computes it."""
    if tropical_mul(a, b) == tropical_mul(b, a):
        raise ValueError("A and B commute, so this pair cannot be used")
    p1a, p2b = evaluate_poly(p1, a), evaluate_poly(p2, b)
    q1a, q2b = evaluate_poly(q1, a), evaluate_poly(q2, b)
    u, v = tropical_mul(p1a, p2b), tropical_mul(q1a, q2b)
    alice_key = tropical_mul(tropical_mul(p1a, v), p2b)
    bob_key = tropical_mul(tropical_mul(q1a, u), q2b)
    if alice_key != bob_key:
        raise ValueError("the two parties computed different keys")
    return Session(preset, a, b, u, v, alice_key, p1, p2, q1, q2)


def new_session(exercise):
    """A new exchange: new A and B that do not commute, and four new secret polynomials."""
    preset = PRESETS[exercise]
    for _ in range(100):
        a, b = _matrix(preset), _matrix(preset)
        if tropical_mul(a, b) != tropical_mul(b, a):
            return run_exchange(preset, a, b, _poly(preset), _poly(preset), _poly(preset), _poly(preset))
    raise RuntimeError("100 draws of A and B all commuted")


# ---------- Reading and judging one answer ----------

def describe(value):
    """A few plain words for a value of the wrong type. The page uses the same words."""
    if value is None:
        return "nothing"
    if isinstance(value, bool):
        return "True" if value else "False"
    if isinstance(value, (list, tuple)):
        return f"a list of {len(value)} {'item' if len(value) == 1 else 'items'}"
    if isinstance(value, (bytes, bytearray)):
        return "bytes"
    if isinstance(value, str):
        return "text"
    if isinstance(value, int):
        return "a whole number"
    if isinstance(value, float):
        return "a whole number" if value.is_integer() else "a number with a fractional part"
    return "a dictionary"


def _whole(value):
    """The page receives 3.0 as 3, so a float with a whole value counts as that whole number."""
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return None


def _read_matrix(raw, title, ref, n):
    if not isinstance(raw, (list, tuple)) or len(raw) != n:
        raise TypeError(f"{title} must be a list of {n} rows, each a list of {n} whole numbers, but it is {describe(raw)}.")
    matrix = []
    for r, row in enumerate(raw):
        if not isinstance(row, (list, tuple)) or len(row) != n:
            raise TypeError(f"Row {r} of {ref} must be a list of {n} whole numbers, but it is {describe(row)}.")
        out = []
        for s, entry in enumerate(row):
            value = _whole(entry)
            if value is None:
                raise TypeError(f"{ref}[{r}][{s}] must be a whole number, but it is {describe(entry)}.")
            if abs(value) > ENTRY_LIMIT:
                raise ValueError(f"{ref}[{r}][{s}] is too large. Every entry must lie between -10**15 and 10**15.")
            out.append(value)
        matrix.append(out)
    return matrix


def read_answer(raw, n):
    """key, X, Y as three n x n matrices, or None when the program returned () because it found nothing."""
    if isinstance(raw, (list, tuple)) and len(raw) == 0:
        return None
    if not isinstance(raw, (list, tuple)) or len(raw) != 3:
        raise TypeError(
            "recover(oracle) must return three matrices, as in return key, X, Y "
            f"(or return () when it finds nothing), but it returned {describe(raw)}."
        )
    names = (("The key", "key"), ("X", "X"), ("Y", "Y"))
    return tuple(_read_matrix(matrix, title, ref, n) for matrix, (title, ref) in zip(raw, names))


def evaluate(answer, session):
    """Check one answer. Each of the four conditions is reported on its own."""
    cells = len(session.u) ** 2
    if answer is None:
        return Evaluation(True, False, False, False, False, False, cells, cells, cells, cells, None, cells)
    key, x, y = answer
    a, b, u = session.a, session.b, session.u
    product = tropical_mul(x, y)
    product_is_u = product == u
    x_commutes = tropical_mul(x, a) == tropical_mul(a, x)
    y_commutes = tropical_mul(y, b) == tropical_mul(b, y)
    key_matches = key == session.key
    offsets = {p - q for row_p, row_q in zip(product, u) for p, q in zip(row_p, row_q)}
    return Evaluation(
        gave_up=False,
        product_is_u=product_is_u,
        x_commutes_with_a=x_commutes,
        y_commutes_with_b=y_commutes,
        key_matches=key_matches,
        won=product_is_u and x_commutes and y_commutes and key_matches,
        product_cells_wrong=cells_wrong(product, u),
        x_cells_wrong=cells_wrong(tropical_mul(x, a), tropical_mul(a, x)),
        y_cells_wrong=cells_wrong(tropical_mul(y, b), tropical_mul(b, y)),
        key_cells_wrong=cells_wrong(key, session.key),
        product_offset=offsets.pop() if not product_is_u and len(offsets) == 1 else None,
        cells=cells,
    )


def explain(result):
    """The first condition that failed, in plain words."""
    cells = result.cells
    if result.won:
        return Result(
            True,
            "Shared key recovered",
            f"Your key equals the key that Alice and Bob share in all {cells} cells. X commutes with A, "
            "Y commutes with B and X ⊗ Y = U, so X ⊗ V ⊗ Y is their key.",
        )
    if result.gave_up:
        return Result(False, "No answer for this game", "Your program returned () because it found nothing. This game counts as lost.")
    if not result.product_is_u:
        offset = ""
        if result.product_offset is not None:
            offset = f" Every cell of X ⊗ Y is off by the same number, {result.product_offset}, so one constant is missing."
        return Result(False, "X ⊗ Y is not U", f"X ⊗ Y differs from U in {result.product_cells_wrong} of {cells} cells.{offset}")
    if not result.x_commutes_with_a:
        return Result(
            False,
            "X does not commute with A",
            f"X ⊗ A and A ⊗ X differ in {result.x_cells_wrong} of {cells} cells. A matrix built only from "
            "powers of A, such as a tropical polynomial in A, always commutes with A.",
        )
    if not result.y_commutes_with_b:
        return Result(
            False,
            "Y does not commute with B",
            f"Y ⊗ B and B ⊗ Y differ in {result.y_cells_wrong} of {cells} cells. A matrix built only from "
            "powers of B always commutes with B.",
        )
    return Result(
        False,
        "X and Y are right, the key is not",
        f"X and Y meet all three conditions, so X ⊗ V ⊗ Y is the shared key. Your key differs from it in "
        f"{result.key_cells_wrong} of {cells} cells. Multiply in this order: X, then V, then Y.",
    )


class Game:
    """One fresh game. Your program receives this object as `oracle`."""

    def __init__(self, exercise, session=None):
        if exercise not in EXERCISES:
            raise ValueError(f"choose one of: {', '.join(EXERCISES)}")
        self._session = session or new_session(exercise)
        self._calls = 0

    def info(self, *arguments):
        """The public values: A, B, U, V and the largest degree a secret polynomial can have."""
        self._calls += 1
        if self._calls > INFO_LIMIT:
            raise RuntimeError(f"This game allows at most {INFO_LIMIT} calls to its public helper oracles.")
        empty = not arguments or (len(arguments) == 1 and (arguments[0] is None or arguments[0] in ([], ())))
        if not empty:
            raise TypeError("Call oracle.info() with nothing between the parentheses.")
        session = self._session
        return {
            "A": [list(row) for row in session.a],
            "B": [list(row) for row in session.b],
            "U": [list(row) for row in session.u],
            "V": [list(row) for row in session.v],
            "max_degree": session.preset.degree_hi,
        }

    def finish(self, answer):
        return explain(evaluate(read_answer(answer, len(self._session.u)), self._session))


def create_game(exercise):
    return Game(exercise)
