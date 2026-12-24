# Tropical Exchange

**Min-plus matrices · Stickel-style key exchange · broken twice**

An interactive, browser-only lab for the tropical (min-plus) matrix key exchange of Grigoriev and Shpilrain. Run the protocol at the parameters its designers proposed, then run the two published attacks that recover the shared key from the public messages alone — the one-line heuristic, and the general cover-and-inequalities attack — with every recovered key compared against the honest one, entry by entry.

> **Not production cryptography — a teaching demo.** This scheme was never deployed, and the exhibits below are why it should not be. Secrets are printed on screen on purpose. Everything runs in the browser; nothing is stored or transmitted.

## What It Is

Tropical algebra keeps the ordinary integers and swaps the two operations:

```
a ⊕ b = min(a, b)          a ⊗ b = a + b
(X ⊗ Y)[i][j] = min over k of X[i][k] + Y[k][j]
```

With min-plus addition, `5 ⊕ 3 = 3`. Every `x ≥ 5` gives `5 ⊕ x = 5`, so that result leaves the second input undetermined. Min-plus forms a semiring, and the design paper proposes it as an alternative to ordinary matrix algebra.

**The protocol**, as restated in Kotov and Ushakov section 1.2 (which attributes it to section 2 of the design paper). Public `n × n` tropical matrices `A`, `B` with `A ⊗ B ≠ B ⊗ A`. Alice picks polynomials `p₁`, `p₂` and sends `U = p₁(A) ⊗ p₂(B)`. Bob picks `q₁`, `q₂` and sends `V = q₁(A) ⊗ q₂(B)`. Alice computes `p₁(A) ⊗ V ⊗ p₂(B)`, Bob computes `q₁(A) ⊗ U ⊗ q₂(B)`, and the two agree — because a polynomial in `A` commutes with any other polynomial in `A`.

**The designers' key generation**, as that paper restates it: `n = 10`; entries of `A` and `B` uniform in `[-10¹⁰, 10¹⁰]`; each polynomial's degree uniform in `1..10`; coefficients uniform in `[-1000, 1000]`.

**The security model and the later analysis.** Section 2 of the design paper proposes tropical matrices as a way to avoid the ordinary linear-algebra attacks on Stickel’s exchange. Shared-key recovery is the criterion in the subsequent analysis. The heuristic depends on a dominant term for an instance from the specified generator. Kotov and Ushakov report the observed success rates for their parameter sets and samples. Their general method considers particular feasible representations of the public message. These are results about the proposed exchange and tested instances.

A **Challenge** tab then asks you to write both attacks yourself in Python, inside the page, and to measure how often they recover the shared key in fresh exchanges at the lab's own 10 × 10 parameters.

The whole algebra is hand-rolled in [`src/tropical/tropical.ts`](src/tropical/tropical.ts), with the protocol in [`protocol.ts`](src/tropical/protocol.ts) and the two attacks in [`heuristic.ts`](src/tropical/heuristic.ts) and [`general.ts`](src/tropical/general.ts). There is no cryptographic library here and there could not be: the algebra *is* the teaching subject, so every operation is meant to be opened and read.

## Exhibits

1. **Min-Plus Arithmetic** — Two small matrices with `⊕` and `⊗` computed cell by cell, with the minimising index shown for whichever cell you pick and every tied minimum reported. Then the paper's own printed matrix and its powers, so you can watch the entries go negative and fall roughly linearly — the observation the first attack is built on.
2. **The Exchange** — Generate `A`, `B` and four polynomials, see `U` and `V`, and watch both parties compute a key independently. The two keys are compared entry by entry and the verdict is that comparison's result. Four presets: the three parameter rows the paper measured, plus a `3×3` instance small enough to check by hand, with an editor for typing your own.
3. **The Heuristic Attack** — The eavesdropper's view only. Step the scan through each `(i, j)`, watch the difference matrix `U − A^⊗ⁱ ⊗ B^⊗ʲ` redraw, and see one of them come out as the same number in every cell. Build `X` and `Y` from it, compute `X ⊗ V ⊗ Y`, and compare with the real key. A disclosure shows what happens when the attacker is handed a *different* Alice's message: the scan still fires and still returns a well-formed matrix, and that matrix is not the key.
4. **Where It Stops Working** — The chosen nonnegative preset illustrates a failed heuristic scan. Min-plus products of nonnegative matrices remain nonnegative. The particular entry trends in the exhibit depend on the chosen matrices.
5. **The General Attack** — The same instance, solved properly: the chosen cover drawn on the grid of cells, the solved `x` and `y`, `X ⊗ Y` checked against `U`, the recovered key compared with the real one, and a side-by-side showing that `X` is not Alice's `p₁(A)`.
6. **Many Trials** — N fresh instances per parameter set, run in a Web Worker and cancellable, with the measured success counts shown beside the published percentages and N on screen. Every number is counted, never extrapolated.
7. **Challenge** — write the scan and the general attack yourself in Python, run them in the page against fresh exchanges, and compare your measured success rate with the lab's and the paper's. See [Challenge: recover the shared key](#challenge-recover-the-shared-key).

Several exhibits end with an optional quick check — one prediction, one immediate explanation. The lab is fully usable whether or not you answer them.

## Challenge: recover the shared key

The last tab is a student exercise in Python (kind *Recover*, level *Advanced*). It runs in the page with Pyodide, and the same games run on your own computer with the take-home kit.

- **What your program receives.** Every game runs a new exchange with the lab's own `runExchange`: new `A`, `B` (redrawn until they do not commute) and four new secret polynomials. `oracle.info()` is free, up to 8 calls per game, and returns `A`, `B`, `U`, `V` (10 × 10 lists of whole numbers) and `max_degree` (10). Nothing secret is sent.
- **What it returns.** `def recover(oracle) -> tuple[list, list, list]` returns `key, X, Y`: three 10 × 10 matrices of whole numbers between −10¹⁵ and 10¹⁵ (10¹⁵ stands in for the tropical infinity). `return ()` gives the game up, which counts as lost.
- **How a game is won.** All four, checked by the lab's own `checkBreakConditions` and `matEq`: `X ⊗ Y = U`; `X ⊗ A = A ⊗ X`; `Y ⊗ B = B ⊗ Y`; and the key equals, cell by cell, the key Alice and Bob computed. The three break conditions are part of the rule because the key alone can be reached without any idea: in an independent measurement `U ⊗ V` was the shared key in 31 of 3,000 exchanges at the designers' parameters and in 85 of 300 at non-negative entries.
- **Exercise 1, the scan, at the designers' parameters.** Predicted: about 97 games in 100 (the paper's 97%, this lab's 96.9%). The scan fails, and the worked program returns `()`, mostly when a secret polynomial has degree 1. The starter (`X = A`, `Y = B`) wins none, and a control that splits `U` as `U ⊗ I` instead of scanning wins none, because `U` does not commute with `A`.
- **Exercise 2, the general attack, at non-negative entries.** The scan wins about 2 games in 100 here. Two shortcuts win a few more: in about 5 exchanges in 100 `U` itself commutes with `A` (so `X = U`, `Y = I` is a true split), and in about 5 others `U` commutes with `B`. A program that tries only these and the scan wins about 1 game in 10 (an independent measurement: 163 of 1,500 exchanges). The worked program solves for all coefficients of `X` and `Y` at once with a cover search and Bellman–Ford over difference constraints. Predicted: every game, because Alice's own coefficients are a solution and any solution gives the key. A control without the cover's equalities wins none.
- **The kit.** The page offers `tropical-exchange-python-kit.zip`, built from [`python/`](python/): `oracle.py` (an independent Python version of the exchange and the rules, standard library only), `run_game.py`, two starters, two worked solutions, a fixture made by a separate script ([`python/fixtures/tropical-key.json`](python/fixtures/tropical-key.json)) and the kit's own tests. Run `python3 run_game.py starters/heuristic.py` inside the folder.

## When to Use It

- **Use** this to see what "no known algorithm" is worth as a security argument when a key generator only ever produces a narrow slice of the problem space.
- **Use** it as a worked example of a published break: both attacks are the paper's, and the lab reproduces its measured success rates rather than asserting them.
- **Do NOT** read this page as a verdict on tropical cryptography generally. It shows one protocol at one set of proposed parameters. Later constructions over tropical semirings — modified exchanges, signature schemes — are out of scope here, were not implemented, and nothing on this page is evidence about them.
- **Do NOT** treat the general attack as proven efficient. Enumerating minimal covers is set cover, which is NP-complete; the paper reports it was easy on every random instance it tried, and so is this lab's experience, but that is an observation about these instances and not a complexity result.
- **Do NOT** use any of this code to protect anything.

## Live Demo

**https://systemslibrarian.github.io/crypto-lab-tropical-exchange/**

Run the exchange, step the scan until it fires, watch a stranger derive your shared key from two public matrices, then switch to the parameters where that trick fails and watch the second attack work anyway.

## What Can Go Wrong

This is the lesson of the lab, and it is not really about tropical algebra.

- **The generator determines which instances the protocol uses.** The design paper discusses the feasibility of specific tropical matrix equations. The later analysis found structure in the instances produced by this generator. Those results concern the proposed exchange.
- **Dominant terms in the sampled instances.** With matrix entries in `[-10¹⁰, 10¹⁰]` and coefficients in `[-1000, 1000]`, a single term dominated in many sampled instances. The measured rate belongs to that generator, parameter set and sample.
- **One failed attack read as evidence of security.** Exhibit 4 exists for this. The heuristic drops to about 2% on non-negative parameters, which looks like a fix and is not — the general attack recovers the key on exactly those instances.
- **"The attack returned something" mistaken for "the attack succeeded."** Exhibit 3's disclosure is the fixture for this. Given the wrong message, the heuristic produces a well-formed matrix satisfying every condition it checks, and that matrix is not the session key. Every verdict in this lab is the result of comparing against the true key, never a self-report.

## Real-World Usage

**None.** This protocol was published in 2014 and broken in 2015; it was never deployed in any system. It is here because the *reason* it broke is a mistake that is still available to make.

## How to Run Locally

```bash
npm install
npm run dev          # http://localhost:5173/crypto-lab-tropical-exchange/
npm run build        # maintenance controls + typecheck + production build
npm test             # the Python kit tests, then the unit suite, incl. the paper's printed powers
npm run test:slow    # 1,000 instances per preset, measured against the published rates
npm run test:a11y    # WCAG 2.1 AA axe gate + the claims suite (builds first)
npm run test:mutation # applies each recorded mutation and judges whether it was killed
npm run test:challenge-mutations # the Challenge's deliberate mistakes, each caught by its named test
```

## Build & Verify

- **129 unit tests** (Vitest, colocated under `src/**/*.test.ts`), run in CI on every push and before every merge. Eleven of them are the Challenge's game rules in [`src/challenge/tropical-key.test.ts`](src/challenge/tropical-key.test.ts).
- **The Challenge** — 22 Python kit tests (`npm run test:python`, part of `npm test`), 18 browser tests in [`e2e/challenge.spec.ts`](e2e/challenge.spec.ts) (their own Playwright project, run by `npx playwright test`), and 39 deliberate mistakes in [`scripts/challenge-mutations.mjs`](scripts/challenge-mutations.mjs), each of which a named unit test must catch (`npm run test:challenge-mutations`).
- **Spec known-answer vectors** — [`src/tropical/fixtures.ts`](src/tropical/fixtures.ts) carries the `3×3` matrix printed in Kotov and Ushakov section 2 together with its four printed tropical powers `A^⊗2` … `A^⊗5`, and [`tropical.test.ts`](src/tropical/tropical.test.ts) reproduces all four. Those values came from the publication, not from this code.
- **Two worked instances, derived independently of this implementation** — every expected matrix for both (`A ⊗ B`, `B ⊗ A`, `p₁(A)`, `p₂(B)`, `U`, `V`, `K`, and the heuristic's `(i, j, c)`) is asserted in [`protocol.test.ts`](src/tropical/protocol.test.ts) and [`attacks.test.ts`](src/tropical/attacks.test.ts). One is where the heuristic succeeds; the other is where it finds nothing and the general attack succeeds.
- **The constant term, pinned both ways** — the paper's polynomial sums run from `i = 0`. One test asserts that dropping it changes `U`, `V` and `K` on the second instance, and another asserts it changes *nothing* on the first — which is why one worked example cannot settle the question, and why the mutation that drops it is recorded against the second.
- **Measured success rates** — [`rates.slow.test.ts`](src/tropical/rates.slow.test.ts) runs 1,000 fresh instances per parameter set, compares every recovered key with the honest key entry by entry, and asserts the measured rate lands in a band around the published figure. These are measurements of a random process, so they move from run to run; what is *asserted* is the band, and the bands are wide enough that a passing run means something rather than being a coincidence. One recorded run, 15 November 2026:

  | parameter set | measured | paper |
  |---|---|---|
  | Designers' | 96.9% (969/1000) | 97% |
  | Wide coefficients | 73.4% (734/1000) | 71% |
  | Non-negative | 2.3% (23/1000) | 2% |

  The general attack recovered the key in **200 of 200** instances at every parameter set, where the paper reports 100%. The heuristic has never returned a wrong key: it finds the key or it finds nothing, and the counter that would say otherwise is asserted at zero on every run.
- **Fail-closed paths, each a named test** — a commuting `A`, `B` pair; a degree outside the preset's range; a non-integer or non-square input; a forged `X`, `Y` whose product is not `U`; an entry beyond 2⁵³; a hand-edited `U` with no solution; and the attack functions' signatures, which take a transcript carrying only `A`, `B`, `U`, `V` and have no parameter a secret could arrive through.
- **Mutation discipline** — [`e2e/verdict-mutations.json`](e2e/verdict-mutations.json) records eight mutations as concrete patches, each naming the test and the exact claim that kills it. `npm run test:mutation` applies each one in an isolated tree archived from HEAD, confirms the patch changed the file, confirms the built bundle hash moved, and accepts a kill only when the named assertion fails and the unmutated baseline passed in the same run. A patch that does not compile is reported as DOES NOT BUILD and is never counted as a kill.
- **Accessibility gate** — `@axe-core/playwright` scans the production build for **zero** WCAG 2.1 A/AA violations across roughly thirty driven states at desktop and phone width ([`e2e/a11y.spec.ts`](e2e/a11y.spec.ts)), with arithmetic contrast measurement, a ratcheted non-text-contrast oracle, and reflow and scroll-region checks axe has no rules for.
- **Claims suite** — [`e2e/claims.spec.ts`](e2e/claims.spec.ts) recomputes the page's headline claims from the values it renders, by a different route than the source takes.
- **Gated CI and deployment** — one workflow ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)) runs the maintenance controls, typecheck, unit tests, the rate suite, the build, the accessibility gate and the claims suite **before merge**. Pull requests receive no Pages credentials and publish no artifact; `main` stamps its exact source revision, deploys only after the same gate, and then verifies the served bytes carry that revision.

## Performance

Every operation runs in the browser in milliseconds: at the designers' `10 × 10` parameters the heuristic averages about 1.2 ms per instance and the general attack about 2 ms, measured by the rate suite. Exhibit 6 runs its batches in a Web Worker so the page stays responsive and the run stays cancellable.

The paper's own timings — 0.5 to 2.5 seconds per instance — are **not** comparable with these: different hardware, a different language, and eleven years. The success *rates* are comparable, and those are what the lab puts side by side.

## Sources

- M. Kotov and A. Ushakov, *Analysis of a key exchange protocol based on tropical matrix algebra*, IACR ePrint [2015/852](https://eprint.iacr.org/2015/852). The protocol restatement, the designers' key generation, the heuristic (section 2, with the printed matrix and its powers reproduced here as test vectors) and the general attack (section 3).
- D. Grigoriev and V. Shpilrain, *Tropical cryptography*, Communications in Algebra 42(6), 2624–2632 (2014). [DOI](https://doi.org/10.1080/00927872.2013.766827) · [Author’s archived full text](https://shpilrain.ccny.cuny.edu/tropical.pdf). The build brief also records preprint 2013/012.

  The original build used Kotov and Ushakov’s analysis. On December 2, 2026, the publisher record confirmed the bibliographic details and the author’s archive confirmed the min-plus definition in §1 and the Stickel-style protocol and design motivation in §2. The implementation notes still identify the parameters as restated by Kotov and Ushakov.

The authors of the attack published their own GAP implementation alongside the paper. This lab does not use it and was not compared against it; the agreement reported above is between this implementation, the values printed in the paper, and the expected values derived independently for the build brief.

The constraint system here is decided by Bellman–Ford over difference constraints rather than by the simplex method the paper used. Substituting `wⱼ = −yⱼ` makes every constraint a difference constraint, so the system is a shortest-path problem on `2(D+1)` nodes — 22 at the protocol's own degree bound — feasible exactly when the graph has no negative cycle, and the distances are themselves an integer solution. No linear-programming library is involved.

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Original tropical construction.** Dima Grigoriev, Vladimir Shpilrain. Tropical Cryptography. Communications in Algebra 42(6), pp. 2624–2632, 2014. [doi:10.1080/00927872.2013.766827](https://doi.org/10.1080/00927872.2013.766827). The 2014 journal publication of the tropical-algebra cryptographic constructions.
- **Attack on the tropical exchange.** Matvei Kotov, Alexander Ushakov. Analysis of a key exchange protocol based on tropical matrix algebra. Journal of Mathematical Cryptology 12(3), pp. 137–141, 2018. [doi:10.1515/jmc-2016-0064](https://doi.org/10.1515/jmc-2016-0064). Shows that the exchange from section 2 of the design paper is not secure; its two attacks are the scan of Exhibits 3 and 4 and the cover attack of Exhibit 5, which Exhibit 6 and the Challenge measure again.
- **Attack without the covering problem.** Sulaiman Alhussaini, Sergeĭ Sergeev. Attacking Tropical Stickel Protocol by MILP and Heuristic Optimization Techniques. Journal of Cybersecurity and Privacy 5(4), article 82, 2025. [doi:10.3390/jcp5040082](https://doi.org/10.3390/jcp5040082). Attacks the tropical Stickel protocol as a mixed integer linear program and by heuristic global optimisation, avoiding the search over minimal covers whose worst-case time grows exponentially with the polynomial degree, the limit this lab notes for the cover search of Exhibit 5.
- **Modified protocols and the generalised attack.** Any Muanalifah, Sergeĭ Sergeev. Modifying the tropical version of Stickel's key exchange protocol. Applications of Mathematics 65(6), pp. 727–753, 2020. [doi:10.21136/am.2020.0325-19](https://doi.org/10.21136/am.2020.0325-19). Proposes modifications of the tropical Stickel protocol that use other commuting matrices, then generalises the Kotov–Ushakov attack and discusses applying it to each of them, a look past the one protocol this lab implements.
- **Linear-algebra attack on Stickel variants.** Ciarán Mullan. Cryptanalysing variants of Stickel's key agreement scheme. Journal of Mathematical Cryptology 4(4), pp. 365–373, 2011. [doi:10.1515/jmc.2011.003](https://doi.org/10.1515/jmc.2011.003). Shows that variants of Stickel's scheme on matrices over a finite field, with keys built from polynomials in matrices, fall to a linear-algebra attack, the kind of attack the design paper moved to tropical matrices to avoid.

<!-- END GENERATED FURTHER READING -->

The page and this list share `src/reading.json`, and the related demos below share `src/related.json`. Run `npm run reading:write` after editing either; the build runs `npm run reading:check`. [The verification record](docs/doi-verification.json) records bibliographic metadata and editions.

## Related demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [LLL Break](https://systemslibrarian.github.io/crypto-lab-lll-break/)
- [GGH Trapdoor](https://systemslibrarian.github.io/crypto-lab-ggh-trapdoor/)
- [Agreeing in Public](https://systemslibrarian.github.io/crypto-lab-agreeing-in-public/)
- [DH MITM](https://systemslibrarian.github.io/crypto-lab-diffie-hellman-mitm/)

<!-- END GENERATED RELATED DEMOS -->

---

*One of the browser demos in the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
