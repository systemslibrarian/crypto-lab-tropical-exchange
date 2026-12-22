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
    D, n = info["max_degree"], len(U)
    A_pow, B_pow = powers(A, D), powers(B, D)

    # We look for X = min over i of (x_i + A^i) and Y = min over j of (y_j + B^j).
    # They commute with A and B by construction, so only X ⊗ Y = U is left to solve.
    # Cell by cell, X ⊗ Y = U says: min over (i, j) of x_i + y_j + T_ij = 0, where T_ij = A^i ⊗ B^j - U.
    # For each pair keep m, the smallest entry of T_ij, and the cells where T_ij equals m.
    terms = []
    for i in range(D + 1):
        for j in range(D + 1):
            P = mul(A_pow[i], B_pow[j])
            T = [P[r][s] - U[r][s] for r in range(n) for s in range(n)]
            m = min(T)
            terms.append((i, j, m, frozenset(k for k in range(n * n) if T[k] == m)))

    # This holds exactly when x_i + y_j >= -m for every pair, and x_i + y_j = -m for a set of
    # pairs (a "cover") whose cells together are all n * n cells. With w_j = -y_j, each rule says
    # "one unknown minus another is at most a number". Bellman-Ford decides such a system: it has
    # a solution when the graph has no negative cycle, and the distances are a solution.
    nodes = 2 * (D + 1)  # node i is x_i, node D + 1 + j is w_j

    def solve(cover):
        edges = [(i, D + 1 + j, m) for i, j, m, _ in terms]  # w_j - x_i <= m
        edges += [(D + 1 + j, i, -m) for i, j, m, _ in cover]  # x_i - w_j <= -m
        dist = [0] * nodes
        for _ in range(nodes):
            changed = False
            for a, b, weight in edges:
                if dist[a] + weight < dist[b]:
                    dist[b] = dist[a] + weight
                    changed = True
            if not changed:
                return dist
        return None  # a negative cycle: these equalities contradict the inequalities

    # Build a cover one pair at a time, starting each step with the uncovered cell that has the
    # fewest pairs left to choose from. Go back when the rules contradict each other.
    def search(cover, covered, tried):
        missing = [k for k in range(n * n) if k not in covered]
        if not missing:
            return solve(cover)
        choices = {k: [t for t in terms if k in t[3] and t not in tried] for k in missing}
        cell = min(missing, key=lambda k: len(choices[k]))
        tried = set(tried)
        for term in choices[cell]:
            cover.append(term)
            if solve(cover):  # a list of distances, or None when the rules contradict each other
                found = search(cover, covered | term[3], tried)
                if found:
                    return found
            cover.pop()
            tried.add(term)  # every cover that adds this pair here has failed
        return None

    dist = search([], frozenset(), set())
    if not dist:
        return ()
    X = poly(dist[:D + 1], A_pow)
    Y = poly([-w for w in dist[D + 1:]], B_pow)
    return mul(mul(X, V), Y), X, Y
