def mul(X, Y):
    """Tropical product: (X ⊗ Y)[i][j] = min over k of X[i][k] + Y[k][j]."""
    columns = list(zip(*Y))
    return [[min(a + b for a, b in zip(row, column)) for column in columns] for row in X]


def recover(oracle) -> tuple[list, list, list]:
    info = oracle.info()
    A, B, U, V = info["A"], info["B"], info["U"], info["V"]
    D = info["max_degree"]

    # The powers A^1 ... A^D and B^1 ... B^D. A_pow[i - 1] is A^i.
    A_pow, B_pow = [A], [B]
    for _ in range(D - 1):
        A_pow.append(mul(A_pow[-1], A))
        B_pow.append(mul(B_pow[-1], B))

    # The entries of A^i fall fast as i grows, so one term of each secret polynomial is
    # usually the smallest in every cell. Then U = c ⊗ A^i ⊗ B^j for one pair (i, j) and one
    # number c, and U - A^i ⊗ B^j is the same number c in every cell. Look for that pair.
    for i in range(1, D + 1):
        for j in range(1, D + 1):
            P = mul(A_pow[i - 1], B_pow[j - 1])
            differences = {u - p for u_row, p_row in zip(U, P) for u, p in zip(u_row, p_row)}
            if len(differences) == 1:
                c = differences.pop()
                # Split U in two. X = c ⊗ A^i is built from A alone, so it commutes with A.
                # Y = B^j commutes with B. And X ⊗ Y = U.
                X = [[c + value for value in row] for row in A_pow[i - 1]]
                Y = B_pow[j - 1]
                # Then X ⊗ V ⊗ Y = q1(A) ⊗ X ⊗ Y ⊗ q2(B) = q1(A) ⊗ U ⊗ q2(B): Bob's own key.
                return mul(mul(X, V), Y), X, Y

    # No pair gave a constant difference: the scan finds nothing in this exchange.
    return ()
