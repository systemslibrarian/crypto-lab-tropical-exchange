def mul(X, Y):
    """Tropical product: (X ⊗ Y)[i][j] = min over k of X[i][k] + Y[k][j]."""
    columns = list(zip(*Y))
    return [[min(a + b for a, b in zip(row, column)) for column in columns] for row in X]


def recover(oracle) -> tuple[list, list, list]:
    info = oracle.info()
    A, B, U, V = info["A"], info["B"], info["U"], info["V"]
    D = info["max_degree"]
    print(f"A, B, U and V are {len(A)} x {len(A)}. Each secret polynomial has degree 1 to {D}.")

    # TODO: find X that commutes with A and Y that commutes with B, with X ⊗ Y = U.
    # X = A and Y = B commute with A and B, but A ⊗ B is not U, so this wins no game.
    X, Y = A, B

    # A matrix is a list of rows, and a row is a list of whole numbers.
    # Return () instead when your program finds nothing for this exchange.
    key = mul(mul(X, V), Y)
    return key, X, Y
