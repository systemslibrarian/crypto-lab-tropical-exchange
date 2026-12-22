INF = float("inf")


def mul(X, Y):
    """Tropical product: (X ⊗ Y)[i][j] = min over k of X[i][k] + Y[k][j]."""
    columns = list(zip(*Y))
    return [[min(a + b for a, b in zip(row, column)) for column in columns] for row in X]


def powers(M, D):
    """[M^0, M^1, ..., M^D]. M^0 is the tropical identity: 0 on the diagonal, infinity elsewhere."""
    n = len(M)
    result = [[[0 if r == s else INF for s in range(n)] for r in range(n)]]
    for _ in range(D):
        result.append(mul(result[-1], M))
    return result


def poly(coefficients, pows):
    """The tropical polynomial: the minimum over i of coefficients[i] + pows[i], cell by cell."""
    n = len(pows[0])
    return [[min(c + P[r][s] for c, P in zip(coefficients, pows)) for s in range(n)] for r in range(n)]


def recover(oracle) -> tuple[list, list, list]:
    info = oracle.info()
    A, B, U, V = info["A"], info["B"], info["U"], info["V"]
    D = info["max_degree"]
    A_pow, B_pow = powers(A, D), powers(B, D)
    print(f"A, B, U and V are {len(A)} x {len(A)}. Each secret polynomial has degree 1 to {D}.")

    # TODO: find numbers x[0..D] and y[0..D] so that X = poly(x, A_pow) and Y = poly(y, B_pow)
    # give X ⊗ Y = U. Such an X commutes with A and such a Y commutes with B.
    # These numbers give X = A and Y = B: they commute, but A ⊗ B is not U, so this wins no game.
    x = [INF, 0] + [INF] * (D - 1)
    y = [INF, 0] + [INF] * (D - 1)
    X, Y = poly(x, A_pow), poly(y, B_pow)

    # A matrix is a list of rows, and a row is a list of whole numbers.
    # Return () instead when your program finds nothing for this exchange.
    key = mul(mul(X, V), Y)
    return key, X, Y
