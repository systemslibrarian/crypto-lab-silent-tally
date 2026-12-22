"""Checks for the take-home kit. Run from this folder's parent: python3 -m unittest discover -s tests"""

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

FIXTURE = json.loads((ROOT / "fixtures" / "coalition-recovery.json").read_text(encoding="utf-8"))
SOLUTION = (ROOT / "solutions" / "coalition.py").read_text(encoding="utf-8")
CONTROL = SOLUTION.replace('int(view["received"][victim - 1])', 'int(view["local_sum"])')


def fixture_sharing(victim=FIXTURE["victim"]):
    coefficients = [[int(value) for value in row] for row in FIXTURE["coefficients"]]
    return oracle.sharing_from(FIXTURE["counts"], victim, coefficients)


def program(source):
    """Compile a program the way run_game.py does and return its recover function."""
    namespace = {"__name__": "__student__"}
    exec(compile(source, "<program>", "exec"), namespace)
    return namespace["recover"]


def play(source, sharing=None):
    game = oracle.Game("coalition", sharing)
    handle, errors = run_game.open_oracle(game)
    answer = program(source)(handle)
    if errors:
        raise errors[0]
    return game.finish(run_game.as_sent(answer))


class FixtureTests(unittest.TestCase):
    def test_the_independent_fixture_is_reproduced(self):
        sharing = fixture_sharing()
        self.assertEqual(oracle.PRIME, int(FIXTURE["prime"]))
        self.assertEqual([[str(share) for share in row] for row in sharing.shares], FIXTURE["shares"])
        self.assertEqual([str(oracle.local_sum(sharing, h)) for h in range(1, 6)], FIXTURE["local_sums"])
        for h in FIXTURE["coalition"]:
            self.assertEqual(oracle.hospital_view(sharing, h), {
                "hospital": h,
                "count": FIXTURE["counts"][h - 1],
                "received": [row[h - 1] for row in FIXTURE["shares"]],
                "local_sum": FIXTURE["local_sums"][h - 1],
            })

    def test_the_worked_interpolation_matches_the_fixture(self):
        value_at_zero = {}
        exec(compile(SOLUTION, "<solution>", "exec"), value_at_zero)
        value_at_zero = value_at_zero["value_at_zero"]
        p, victim = oracle.PRIME, FIXTURE["victim"]

        def column(members):
            return [(x, int(FIXTURE["shares"][victim - 1][x - 1])) for x in members]

        self.assertEqual(value_at_zero(column(FIXTURE["coalition"]), p), FIXTURE["recovered"])
        for members, count in FIXTURE["every_coalition_of_three"].items():
            self.assertEqual(value_at_zero(column([int(m) for m in members]), p), count)
        self.assertEqual(str(value_at_zero(column(FIXTURE["below_threshold_coalition"]), p)), FIXTURE["below_threshold_line_at_zero"])
        self.assertEqual(value_at_zero([tuple(point) for point in FIXTURE["hand_example"]["points"]], p), FIXTURE["hand_example"]["f0"])
        sums = [(x, int(FIXTURE["local_sums"][x - 1])) for x in FIXTURE["coalition"]]
        self.assertEqual(value_at_zero(sums, p), FIXTURE["total"])


class GameTests(unittest.TestCase):
    def test_info_gives_public_values_only(self):
        facts = oracle.Game("coalition", fixture_sharing()).info()
        self.assertEqual(facts, {"victim": 2, "hospitals": 5, "threshold": 3, "recruit_limit": 3, "prime": FIXTURE["prime"]})
        for count in FIXTURE["counts"]:
            self.assertNotIn(str(count), json.dumps(facts))
        self.assertEqual((oracle.RECRUIT_LIMIT, oracle.THRESHOLD, oracle.INFO_LIMIT), (3, 3, 8))
        self.assertEqual((oracle.COUNT_MIN, oracle.COUNT_MAX), (1, 9999))

    def test_every_game_deals_new_counts_a_new_victim_and_new_polynomials(self):
        dealt = [oracle.deal() for _ in range(200)]
        counts = [count for sharing in dealt for count in sharing.counts]
        self.assertTrue(all(1 <= count <= 9999 for count in counts))
        self.assertGreater(max(counts), 9000)
        self.assertLess(min(counts), 1000)
        self.assertEqual({sharing.victim for sharing in dealt}, {1, 2, 3, 4, 5})
        coefficients = [a for sharing in dealt for row in sharing.coefficients for a in row]
        self.assertEqual(len(set(coefficients)), len(coefficients))
        self.assertTrue(all(0 <= a < oracle.PRIME for a in coefficients))
        for sharing in dealt[:20]:
            for count, row, shares in zip(sharing.counts, sharing.coefficients, sharing.shares):
                self.assertEqual(len(row), 2)
                self.assertEqual(shares, [oracle.evaluate(count, row, x) for x in range(1, 6)])

    def test_each_part_of_the_win_rule_matters_on_its_own(self):
        sharing = fixture_sharing()

        def title(answer, coalition):
            return oracle.judge(answer, sharing, coalition).title

        self.assertEqual(title(983, [1, 4, 5]), "Count recovered")
        self.assertEqual(title(983, [1, 3, 4, 5]), "Count recovered")
        self.assertEqual(title(983, [1, 4]), "Below the threshold")
        self.assertEqual(title(983, []), "Below the threshold")
        self.assertEqual(title(984, [1, 4, 5]), "Wrong count")
        self.assertEqual(title(6684, [1, 4, 5]), "You returned the trial total")
        self.assertEqual(title(761, [1, 4, 5]), "That is the count of a coalition member")
        self.assertEqual(title(2104, [1, 4, 5]), "You recovered the wrong hospital")
        for impossible in (0, -983, 10000, 2**52):
            self.assertEqual(title(impossible, [1, 4, 5]), "Not a possible count")
        below = oracle.judge(983, sharing, [1, 4])
        self.assertIn("it can only be a guess", below.detail)
        self.assertEqual(below.record["threshold_reached"], False)
        self.assertEqual(below.record["count_is_right"], True)

    def test_the_page_and_the_kit_say_the_same(self):
        sharing = fixture_sharing()
        self.assertEqual(oracle.judge(983, sharing, [1, 4, 5]).detail, (
            "Your coalition of Hospitals 1, 4 and 5 held 3 shares of Hospital 2’s polynomial. That is enough to fix a "
            "polynomial of degree at most 2, so its value at x = 0 is the count: Hospital 2 enrolled 983."))
        self.assertEqual(oracle.judge(5, sharing, [3]).detail, (
            "Your coalition had Hospital 3. With fewer than 3 shares of Hospital 2’s polynomial, every count from 1 to "
            "9,999 fits the shares equally well, so no program can recover the count. Hospital 2 enrolled 983."))
        self.assertEqual(oracle.judge(9999, sharing, [1, 4, 5]).detail, "You returned 9999. Hospital 2 enrolled 983.")

    def test_wrong_answers_wrong_arguments_and_extra_calls_stop_the_game(self):
        game = oracle.Game("coalition", fixture_sharing())
        self.assertEqual(oracle.read_count(983), 983)
        self.assertEqual(oracle.read_count(983.0), 983)
        for wrong, says in ((True, "True or False"), ("983", "returned text"), (983.5, "one whole number"),
                            (None, "one whole number"), ([983], "one whole number"), (2.0**53, "one whole number"),
                            (b"\x03", "one whole number")):
            with self.assertRaisesRegex(TypeError, says):
                game.finish(wrong)

        def refused(arguments, says, before=()):
            one = oracle.Game("coalition", fixture_sharing())
            for hospital in before:
                one.recruit(hospital)
            with self.assertRaisesRegex((ValueError, RuntimeError), says):
                one.recruit(*arguments)

        refused((2,), "Hospital 2 is the victim")
        refused((4,), "Hospital 4 is already in your coalition", (4,))
        for wrong in (("1",), (True,), (1.5,), ([1],), ([],), (None,), (), (1, 3)):
            refused(wrong, r"Call oracle\.recruit\(h\) with one hospital number h")
        for outside in (0, 6, -1, 7.0):
            refused((outside,), f"There is no Hospital {int(outside)}. Hospital numbers go from 1 to 5")
        # The page writes very large numbers as 1e+300, and so does the kit.
        refused((1e300,), r"There is no Hospital 1e\+300\. Hospital numbers go from 1 to 5")
        refused((-0.0,), r"There is no Hospital 0\. Hospital numbers go from 1 to 5")
        refused((5,), r"Over budget: this game allows 3 oracle calls, and your program made call number 4 \(oracle\.recruit\)", (1, 3, 4))
        self.assertEqual(oracle.Game("coalition", fixture_sharing()).recruit(4.0)["hospital"], 4)

        with self.assertRaisesRegex(ValueError, "nothing between the parentheses"):
            oracle.Game("coalition", fixture_sharing()).info("victim")
        busy = oracle.Game("coalition", fixture_sharing())
        for empty in ((), (None,), ([],), ((),), (), (), (), ()):
            busy.info(*empty)
        with self.assertRaisesRegex(RuntimeError, "at most 8 calls"):
            busy.info()


class ProgramTests(unittest.TestCase):
    def test_the_solution_wins_fresh_games_and_the_control_and_starter_do_not(self):
        self.assertNotEqual(CONTROL, SOLUTION)
        starter = (ROOT / "starters" / "coalition.py").read_text(encoding="utf-8")
        for _ in range(3):
            self.assertEqual(play(SOLUTION).title, "Count recovered")
            self.assertEqual(play(CONTROL).title, "You returned the trial total")
            self.assertEqual(play(starter).title, "Below the threshold")
        self.assertTrue(play(SOLUTION, fixture_sharing()).won)

    def test_a_coalition_of_two_never_wins(self):
        # f(0) of a line through two shares is a random field element. Even cut down to a
        # number below 10,000 it is only a guess, and the judge refuses it before it looks.
        two = SOLUTION.replace('coalition = others[:info["threshold"]]', "coalition = others[:2]")
        two = two.replace("return value_at_zero(points, p)", "return value_at_zero(points, p) % 10000")
        self.assertEqual(two.count("others[:2]") + two.count("% 10000"), 2)
        for _ in range(3):
            self.assertEqual(play(two).title, "Below the threshold")
        # Not only the rule: the line through two shares meets x = 0 at a uniform field element.
        namespace = {}
        exec(compile(SOLUTION, "<solution>", "exec"), namespace)
        for _ in range(50):
            sharing = oracle.deal()
            first, second = [h for h in range(1, 6) if h != sharing.victim][:2]
            row = sharing.shares[sharing.victim - 1]
            line = namespace["value_at_zero"]([(first, row[first - 1]), (second, row[second - 1])], oracle.PRIME)
            self.assertNotEqual(line, sharing.counts[sharing.victim - 1])

    def test_the_command_line_picks_the_exercise_and_counts(self):
        for folder, line in (("solutions", "coalition: 2/2 wins"), ("starters", "coalition: 0/2 wins")):
            command = [sys.executable, "-B", str(ROOT / "run_game.py"), str(ROOT / folder / "coalition.py"), "--trials", "2"]
            done = subprocess.run(command, capture_output=True, text=True, check=True)
            self.assertIn(line, done.stdout)


if __name__ == "__main__":
    unittest.main()
