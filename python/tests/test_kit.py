"""Checks for the take-home kit. Run from this folder's parent: python3 -m unittest discover -s tests"""

import contextlib
import io
import json
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.dont_write_bytecode = True

import oracle  # noqa: E402
import run_game  # noqa: E402

FIXTURE = json.loads((ROOT / "fixtures" / "tropical-key.json").read_text(encoding="utf-8"))
FILES = {"heuristic": "heuristic.py", "general": "general.py"}
STAND_IN = FIXTURE["identity_stand_in"]


def session_of(name, exercise):
    case = FIXTURE[name]
    preset = oracle.PRESETS[exercise]
    return oracle.run_exchange(preset, case["A"], case["B"], case["p1"], case["p2"], case["q1"], case["q2"])


def stand_in(n=10):
    """0 on the diagonal and 10**15 elsewhere: the tropical identity in numbers the game accepts."""
    return [[0 if r == s else STAND_IN for s in range(n)] for r in range(n)]


def power(m, k):
    result = m
    for _ in range(k - 1):
        result = oracle.tropical_mul(result, m)
    return result


def shift(c, m):
    return [[c + v for v in row] for row in m]


def scan_answer():
    """The split that the scan finds in the fixture's designers' exchange."""
    case = FIXTURE["designers"]
    hit = case["scan"]
    return shift(hit["c"], power(case["A"], hit["i"])), power(case["B"], hit["j"])


def control_program(exercise):
    """The worked program with its key idea removed, exactly as the browser test builds it."""
    source = (ROOT / "solutions" / FILES[exercise]).read_text(encoding="utf-8")
    if exercise == "heuristic":
        changed = source.replace("if len(differences) == 1:", "if True:").replace(
            "X = [[c + value for value in row] for row in A_pow[i - 1]]\n                Y = B_pow[j - 1]",
            "X = U\n                Y = [[0 if r == s else 10**15 for s in range(len(U))] for r in range(len(U))]",
        )
        assert "if True:" in changed and "X = U\n" in changed, "both lines of the control must change"
    else:
        changed = source.replace(
            "edges += [(D + 1 + j, i, -m) for i, j, m, _ in cover]",
            "edges += []",
        )
    assert changed != source, "the control must change the worked program"
    namespace = {"__name__": "__student__"}
    exec(compile(changed, f"control_{exercise}.py", "exec"), namespace)
    return namespace["recover"]


def play_on(program, exercise, session):
    """Play one game on a fixed exchange, with the same oracle the command line gives your program."""
    game = oracle.Game(exercise, session)
    port, errors = run_game.open_oracle(game)
    with contextlib.redirect_stdout(io.StringIO()):
        answer = program(port)
    if errors:
        raise errors[0]
    return game.finish(run_game.as_sent(answer))


class FixtureTests(unittest.TestCase):
    def test_the_papers_printed_powers_are_reproduced(self):
        for k, expected in FIXTURE["paper_a_powers"].items():
            self.assertEqual(power(FIXTURE["paper_a"], int(k)), expected, k)

    def test_every_message_and_key_is_reproduced(self):
        for name, exercise in (
            ("designers", "heuristic"),
            ("designers_uv_is_key", "heuristic"),
            ("non_negative", "general"),
            ("non_negative_u_commutes_with_a", "general"),
        ):
            session = session_of(name, exercise)
            case = FIXTURE[name]
            self.assertEqual((session.u, session.v, session.key), (case["U"], case["V"], case["key"]), name)
            self.assertEqual(oracle.tropical_mul(case["U"], case["V"]) == case["key"], case["u_times_v_is_key"], name)
            u_commutes = oracle.tropical_mul(case["U"], case["A"]) == oracle.tropical_mul(case["A"], case["U"])
            self.assertEqual(u_commutes, case["u_commutes_with_a"], name)

    def test_the_fixtures_own_answers_win(self):
        x, y = scan_answer()
        self.assertTrue(oracle.evaluate((FIXTURE["designers"]["key"], x, y), session_of("designers", "heuristic")).won)
        case = FIXTURE["non_negative"]
        x = oracle.evaluate_poly(case["general"]["x"], case["A"])
        y = oracle.evaluate_poly(case["general"]["y"], case["B"])
        result = oracle.evaluate((case["key"], x, y), session_of("non_negative", "general"))
        self.assertTrue(result.won)


class RuleTests(unittest.TestCase):
    def flags(self, key, x, y, name="designers"):
        r = oracle.evaluate((key, x, y), session_of(name, "heuristic"))
        return r.product_is_u, r.x_commutes_with_a, r.y_commutes_with_b, r.key_matches, r.won

    def test_each_condition_matters_on_its_own(self):
        case = FIXTURE["designers"]
        key, u, v = case["key"], case["U"], case["V"]
        x, y = scan_answer()
        self.assertEqual(self.flags(key, x, y), (True, True, True, True, True))
        self.assertEqual(self.flags(key, power(case["A"], case["scan"]["i"]), y), (False, True, True, True, False))
        self.assertEqual(self.flags(key, u, stand_in()), (True, False, True, True, False))
        self.assertEqual(self.flags(key, stand_in(), u), (True, True, False, True, False))
        wrong_order = oracle.tropical_mul(oracle.tropical_mul(x, y), v)
        self.assertEqual(self.flags(wrong_order, x, y), (True, True, True, False, False))

    def test_u_times_v_is_not_a_recovered_key_even_when_it_equals_the_key(self):
        case = FIXTURE["designers_uv_is_key"]
        uv = oracle.tropical_mul(case["U"], case["V"])
        self.assertEqual(uv, case["key"])
        self.assertEqual(self.flags(uv, case["U"], stand_in(), "designers_uv_is_key"), (True, False, True, True, False))

    def test_the_trivial_split_wins_when_u_commutes_with_a_as_the_card_says(self):
        case = FIXTURE["non_negative_u_commutes_with_a"]
        session = session_of("non_negative_u_commutes_with_a", "general")
        result = oracle.evaluate((oracle.tropical_mul(case["U"], case["V"]), case["U"], stand_in()), session)
        self.assertTrue(result.won)

    def test_every_explanation(self):
        session = session_of("designers", "heuristic")
        case = FIXTURE["designers"]
        x, y = scan_answer()

        def say(answer):
            result = oracle.explain(oracle.evaluate(answer, session))
            return f"{result.title}: {result.detail}"

        self.assertEqual(
            say((case["key"], x, y)),
            "Shared key recovered: Your key equals the key that Alice and Bob share in all 100 cells. "
            "X commutes with A, Y commutes with B and X ⊗ Y = U, so X ⊗ V ⊗ Y is their key.",
        )
        self.assertEqual(say(None), "No answer for this game: Your program returned () because it found nothing. This game counts as lost.")
        self.assertEqual(
            say((case["key"], power(case["A"], case["scan"]["i"]), y)),
            "X ⊗ Y is not U: X ⊗ Y differs from U in 100 of 100 cells. Every cell of X ⊗ Y is off by the same "
            f"number, {-case['scan']['c']}, so one constant is missing.",
        )
        self.assertRegex(say((case["key"], case["A"], case["B"])), r"^X ⊗ Y is not U: X ⊗ Y differs from U in \d+ of 100 cells\.$")
        self.assertRegex(say((case["key"], case["U"], stand_in())), r"^X does not commute with A: X ⊗ A and A ⊗ X differ in \d+ of 100 cells\. A matrix built only from powers of A, such as a tropical polynomial in A, always commutes with A\.$")
        self.assertRegex(say((case["key"], stand_in(), case["U"])), r"^Y does not commute with B: Y ⊗ B and B ⊗ Y differ in \d+ of 100 cells\. A matrix built only from powers of B always commutes with B\.$")
        nearly = [row[:] for row in case["key"]]
        nearly[9][9] += 1
        self.assertEqual(
            say((nearly, x, y)),
            "X and Y are right, the key is not: X and Y meet all three conditions, so X ⊗ V ⊗ Y is the shared key. "
            "Your key differs from it in 1 of 100 cells. Multiply in this order: X, then V, then Y.",
        )

    def test_answers_are_read_as_on_the_page(self):
        case = FIXTURE["designers"]
        key, u = case["key"], case["U"]
        self.assertIsNone(oracle.read_answer((), 10))
        self.assertIsNone(oracle.read_answer([], 10))
        as_tuples = tuple(tuple(row) for row in key)
        floats = [[float(v) for v in row] for row in u]
        self.assertEqual(oracle.read_answer((as_tuples, floats, u), 10), (key, u, u))
        three = "recover(oracle) must return three matrices, as in return key, X, Y (or return () when it finds nothing), but it returned"

        def refused(raw):
            try:
                oracle.read_answer(raw, 10)
            except (TypeError, ValueError) as error:
                return str(error)
            return "accepted"

        self.assertEqual(refused(key), f"{three} a list of 10 items.")
        self.assertEqual(refused((key, u)), f"{three} a list of 2 items.")
        self.assertEqual(refused((key, u, u, u)), f"{three} a list of 4 items.")
        self.assertEqual(refused({"key": key}), f"{three} a dictionary.")
        self.assertEqual(refused(None), f"{three} nothing.")
        self.assertEqual(refused(7), f"{three} a whole number.")
        self.assertEqual(refused("key"), f"{three} text.")
        self.assertEqual(refused(b"abc"), f"{three} bytes.")
        self.assertEqual(refused((key[1:], u, u)), "The key must be a list of 10 rows, each a list of 10 whole numbers, but it is a list of 9 items.")
        self.assertEqual(refused((key, u + [u[0]], u)), "X must be a list of 10 rows, each a list of 10 whole numbers, but it is a list of 11 items.")
        self.assertEqual(refused((key, u[:9] + [u[9][1:]], u)), "Row 9 of X must be a list of 10 whole numbers, but it is a list of 9 items.")
        self.assertEqual(refused((key, 5, u)), "X must be a list of 10 rows, each a list of 10 whole numbers, but it is a whole number.")
        self.assertEqual(refused((key, u, u[:9] + [u[9] + [0]])), "Row 9 of Y must be a list of 10 whole numbers, but it is a list of 11 items.")

        def with_entry(value):
            changed = [row[:] for row in key]
            changed[2][5] = value
            return (changed, u, u)

        self.assertEqual(refused(with_entry(2.5)), "key[2][5] must be a whole number, but it is a number with a fractional part.")
        self.assertEqual(refused(with_entry(True)), "key[2][5] must be a whole number, but it is True.")
        self.assertEqual(refused(with_entry("12")), "key[2][5] must be a whole number, but it is text.")
        self.assertEqual(refused(with_entry(None)), "key[2][5] must be a whole number, but it is nothing.")
        too_large = "key[2][5] is too large. Every entry must lie between -10**15 and 10**15."
        for value in (10**15 + 1, -(10**15) - 1, 1e300):
            self.assertEqual(refused(with_entry(value)), too_large)
        for value in (10**15, -(10**15)):
            self.assertEqual(refused(with_entry(value)), "accepted")


class GameTests(unittest.TestCase):
    def test_info_gives_public_values_only_and_every_game_is_new(self):
        game = oracle.Game("heuristic", session_of("designers", "heuristic"))
        case = FIXTURE["designers"]
        facts = game.info()
        self.assertEqual(facts, {"A": case["A"], "B": case["B"], "U": case["U"], "V": case["V"], "max_degree": 10})
        for exercise in oracle.EXERCISES:
            first, second = oracle.new_session(exercise), oracle.new_session(exercise)
            self.assertNotEqual(first.a, second.a)
            self.assertNotEqual(first.key, second.key)
            self.assertEqual(len(first.a), 10)
            self.assertEqual(first.preset, oracle.PRESETS[exercise])
            self.assertNotEqual(oracle.tropical_mul(first.a, first.b), oracle.tropical_mul(first.b, first.a))
            self.assertTrue(all(oracle.PRESETS[exercise].matrix_lo <= v <= oracle.PRESETS[exercise].matrix_hi for row in first.a for v in row))
        self.assertEqual(oracle.PRESETS["heuristic"].label, "Designers' parameters")
        self.assertEqual(oracle.PRESETS["general"].label, "Non-negative entries")

    def test_the_presets_are_the_labs_own(self):
        self.assertEqual(tuple(oracle.PRESETS["heuristic"]), ("Designers' parameters", 10, -10**10, 10**10, -1000, 1000, 1, 10))
        self.assertEqual(tuple(oracle.PRESETS["general"]), ("Non-negative entries", 10, 0, 10**10, 0, 10**10, 1, 10))
        for exercise in oracle.EXERCISES:
            preset = oracle.PRESETS[exercise]
            polynomials = [oracle._poly(preset) for _ in range(300)]
            # Degrees 1 to 10: a list of 2 to 11 coefficients. Each end has chance 1/10 per draw.
            self.assertEqual({len(c) for c in polynomials} - set(range(2, 12)), set())
            self.assertEqual((min(map(len, polynomials)), max(map(len, polynomials))), (2, 11))
            values = [v for c in polynomials for v in c]
            self.assertTrue(all(preset.coefficient_lo <= v <= preset.coefficient_hi for v in values))
            self.assertEqual(min(values) < 0, exercise == "heuristic")

    def test_a_commuting_pair_is_refused(self):
        case = FIXTURE["designers"]
        with self.assertRaisesRegex(ValueError, "commute"):
            oracle.run_exchange(oracle.PRESETS["heuristic"], case["A"], case["A"], case["p1"], case["p2"], case["q1"], case["q2"])

    def test_the_oracle_offers_info_only(self):
        port, _ = run_game.open_oracle(oracle.create_game("general"))
        self.assertEqual(repr(port), "<oracle: info>")

    def test_wrong_answers_and_extra_calls_stop_the_game(self):
        session = session_of("designers", "heuristic")
        for empty in ((), (None,), ([],), ((),)):
            self.assertEqual(oracle.Game("heuristic", session).info(*empty)["max_degree"], 10)
        for wrong in (("please",), (0,), (None, None), ({},)):
            with self.assertRaises(TypeError):
                oracle.Game("heuristic", session).info(*wrong)
        game = oracle.Game("heuristic", session)
        for _ in range(oracle.INFO_LIMIT):
            game.info()
        with self.assertRaisesRegex(RuntimeError, "at most 8 calls"):
            game.info()
        with self.assertRaises(TypeError):
            oracle.Game("heuristic", session).finish(FIXTURE["designers"]["key"])


class ProgramTests(unittest.TestCase):
    def test_the_solutions_win_and_the_controls_and_starters_do_not(self):
        heuristic = run_game.load_program(ROOT / "solutions" / "heuristic.py")
        general = run_game.load_program(ROOT / "solutions" / "general.py")
        self.assertTrue(play_on(heuristic(), "heuristic", session_of("designers", "heuristic")).won)
        self.assertTrue(play_on(general(), "general", session_of("non_negative", "general")).won)
        # The scan finds nothing at non-negative entries in this exchange, and says so.
        self.assertEqual(play_on(heuristic(), "general", session_of("non_negative", "general")).title, "No answer for this game")
        for _ in range(3):
            self.assertTrue(run_game.play(general(), "general").won)
            self.assertIn(run_game.play(heuristic(), "heuristic").title, ("Shared key recovered", "No answer for this game"))
            self.assertFalse(run_game.play(control_program("heuristic"), "heuristic").won)
        control = play_on(control_program("heuristic"), "heuristic", session_of("designers", "heuristic"))
        self.assertEqual((control.won, control.title), (False, "X does not commute with A"))
        control = play_on(control_program("general"), "general", session_of("non_negative", "general"))
        self.assertEqual((control.won, control.title), (False, "X ⊗ Y is not U"))
        for exercise, name in FILES.items():
            start = run_game.load_program(ROOT / "starters" / name)
            result = play_on(start(), exercise, session_of("designers" if exercise == "heuristic" else "non_negative", exercise))
            self.assertEqual((result.won, result.title), (False, "X ⊗ Y is not U"))

    def test_the_command_line_picks_the_exercise_and_counts(self):
        for folder, name, line in (
            ("solutions", "general.py", "general: 2/2 wins"),
            ("starters", "heuristic.py", "heuristic: 0/1 wins"),
            ("starters", "general.py", "general: 0/1 wins"),
        ):
            trials = "2" if folder == "solutions" else "1"
            command = [sys.executable, "-B", str(ROOT / "run_game.py"), str(ROOT / folder / name), "--trials", trials]
            done = subprocess.run(command, capture_output=True, text=True, check=True)
            self.assertIn(line, done.stdout)


if __name__ == "__main__":
    unittest.main()
