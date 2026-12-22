"""The Silent Tally game: five hospitals share their counts, and you build a coalition.

Every game invents five enrollment counts and picks one hospital as the victim. Each hospital
shares its count with Shamir's scheme over GF(p), p = 2**61 - 1, with threshold 3 of 5: it picks
a polynomial f(x) = count + a1*x + a2*x**2 with two random coefficients and sends f(j) to
Hospital j. Your program recruits hospitals, reads what they received, and returns the
victim's count.

This file is a separate Python version of the game on the page. It uses only the Python
standard library.
"""

import secrets
from collections import namedtuple

EXERCISES = ("coalition",)
PRIME = 2**61 - 1
HOSPITALS = 5
THRESHOLD = 3
RECRUIT_LIMIT = 3
INFO_LIMIT = 8
COUNT_MIN = 1
COUNT_MAX = 9999
SAFE_INTEGER = 2**53 - 1

Sharing = namedtuple("Sharing", "counts victim coefficients shares")
Result = namedtuple("Result", "won title detail record")


def evaluate(count, coefficients, x):
    """f(x) = count + a1*x + a2*x**2 + ... modulo the prime."""
    value, power = count % PRIME, 1
    for coefficient in coefficients:
        power = power * x % PRIME
        value = (value + coefficient * power) % PRIME
    return value


def sharing_from(counts, victim, coefficients):
    """The shares of fixed counts and polynomials. shares[i - 1][j - 1] is what Hospital i sent to Hospital j."""
    shares = [[evaluate(count, row, x) for x in range(1, HOSPITALS + 1)] for count, row in zip(counts, coefficients)]
    return Sharing(list(counts), victim, [list(row) for row in coefficients], shares)


def deal():
    """New counts, a new victim and new random polynomials."""
    counts = [COUNT_MIN + secrets.randbelow(COUNT_MAX - COUNT_MIN + 1) for _ in range(HOSPITALS)]
    coefficients = [[secrets.randbelow(PRIME) for _ in range(THRESHOLD - 1)] for _ in range(HOSPITALS)]
    return sharing_from(counts, 1 + secrets.randbelow(HOSPITALS), coefficients)


def local_sum(sharing, hospital):
    """T_j: the sum of the five shares that Hospital j received."""
    return sum(row[hospital - 1] for row in sharing.shares) % PRIME


def hospital_view(sharing, hospital):
    """Everything that Hospital h knows after the sharing step. Field elements are strings of digits."""
    return {
        "hospital": hospital,
        "count": sharing.counts[hospital - 1],
        "received": [str(row[hospital - 1]) for row in sharing.shares],
        "local_sum": str(local_sum(sharing, hospital)),
    }


def _hospital_list(members):
    if not members:
        return "no hospital"
    if len(members) == 1:
        return f"Hospital {members[0]}"
    return f"Hospitals {', '.join(map(str, members[:-1]))} and {members[-1]}"


def judge(answer, sharing, coalition):
    """Check one answer and name the first part of the win rule that failed."""
    victim = sharing.victim
    real = sharing.counts[victim - 1]
    enrolled = f"Hospital {victim} enrolled {real}."
    threshold_reached = len(coalition) >= THRESHOLD
    count_right = answer == real
    record = {
        "exercise": "coalition",
        "victim": victim,
        "coalition": list(coalition),
        "threshold": THRESHOLD,
        "returned_count": answer,
        "victim_count": real,
        "threshold_reached": threshold_reached,
        "count_is_right": count_right,
    }

    def result(won, title, detail):
        return Result(won, title, detail, record)

    if threshold_reached and count_right:
        return result(True, "Count recovered", (
            f"Your coalition of {_hospital_list(coalition)} held {len(coalition)} shares of Hospital {victim}’s polynomial. "
            f"That is enough to fix a polynomial of degree at most 2, so its value at x = 0 is the count: {enrolled}"))
    if not threshold_reached:
        ending = ("Your number is right, but from these shares it can only be a guess, so it does not count."
                  if count_right else enrolled)
        return result(False, "Below the threshold", (
            f"Your coalition had {_hospital_list(coalition)}. With fewer than {THRESHOLD} shares of Hospital {victim}’s "
            f"polynomial, every count from {COUNT_MIN} to 9,999 fits the shares equally well, so no program can recover "
            f"the count. {ending}"))
    if answer == sum(sharing.counts):
        return result(False, "You returned the trial total", (
            f"{answer} is the total of all five counts. The local sums are shares of the summed polynomial, so they give "
            f"the total. To get one hospital’s count, use the shares of that hospital’s own polynomial. {enrolled}"))
    other = next((index + 1 for index, count in enumerate(sharing.counts) if count == answer and index != victim - 1), 0)
    if other and other in coalition:
        return result(False, "That is the count of a coalition member", (
            f"{answer} is the count of Hospital {other}, which is in your coalition. You need the count of Hospital "
            f"{victim}, which is outside it. {enrolled}"))
    if other:
        return result(False, "You recovered the wrong hospital", (
            f"{answer} is the count of Hospital {other}. The victim is Hospital {victim}: use the shares that Hospital "
            f"{victim} sent to your coalition. {enrolled}"))
    if not COUNT_MIN <= answer <= COUNT_MAX:
        return result(False, "Not a possible count", (
            f"A count is a whole number from {COUNT_MIN} to 9,999, but you returned {answer}. Check that you used Hospital "
            f"{victim}’s shares, the right x for each share (the number of the hospital that received it) and arithmetic "
            f"modulo p. {enrolled}"))
    return result(False, "Wrong count", f"You returned {answer}. {enrolled}")


def read_count(answer):
    """The answer must be one whole number. The page cannot tell 983 from 983.0, so both are 983."""
    if isinstance(answer, bool):
        raise TypeError("recover(oracle) returned True or False. Return the count as a whole number (int), such as 1247.")
    if isinstance(answer, str):
        raise TypeError("recover(oracle) must return the count as a whole number (int), but it returned text. Turn text into a number with int(...).")
    if isinstance(answer, int):
        return answer
    if isinstance(answer, float) and answer.is_integer() and abs(answer) <= SAFE_INTEGER:
        return int(answer)
    raise TypeError("recover(oracle) must return the count as one whole number (int), such as 1247.")


def _empty(arguments):
    """No argument at all. As on the page, None or an empty list counts as nothing."""
    return not arguments or (len(arguments) == 1 and (arguments[0] is None or arguments[0] in ([], ())))


def _hospital(arguments):
    """One hospital number. The page cannot tell 2 from 2.0, so both mean Hospital 2."""
    value = arguments[0] if len(arguments) == 1 else None
    shown = None
    if isinstance(value, float) and value.is_integer():
        # The page writes a whole number from 1e21 on as 1e+21, as Python's repr() does.
        shown = repr(value) if abs(value) >= 1e21 else None
        value = int(value)
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"Call oracle.recruit(h) with one hospital number h, a whole number from 1 to {HOSPITALS}.")
    if not 1 <= value <= HOSPITALS:
        raise ValueError(f"There is no Hospital {shown or value}. Hospital numbers go from 1 to {HOSPITALS}.")
    return value


class Game:
    """One fresh game. Your program receives this object as `oracle`."""

    def __init__(self, exercise="coalition", sharing=None):
        if exercise not in EXERCISES:
            raise ValueError(f"choose one of: {', '.join(EXERCISES)}")
        self._sharing = sharing or deal()
        self._coalition = []
        self._recruit_calls = 0
        self._info_calls = 0

    def info(self, *arguments):
        """The public facts: the victim's number, the sizes of the protocol and the prime."""
        self._info_calls += 1
        if self._info_calls > INFO_LIMIT:
            raise RuntimeError(f"This game allows at most {INFO_LIMIT} calls to its public helper oracles.")
        if not _empty(arguments):
            raise ValueError("Call oracle.info() with nothing between the parentheses.")
        return {
            "victim": self._sharing.victim,
            "hospitals": HOSPITALS,
            "threshold": THRESHOLD,
            "recruit_limit": RECRUIT_LIMIT,
            "prime": str(PRIME),
        }

    def recruit(self, *arguments):
        """Add Hospital h to your coalition and return everything it received."""
        self._recruit_calls += 1
        if self._recruit_calls > RECRUIT_LIMIT:
            raise RuntimeError(
                f"Over budget: this game allows {RECRUIT_LIMIT} oracle calls, and your program made call number "
                f"{self._recruit_calls} (oracle.recruit). The game ends as an error, never a win.")
        hospital = _hospital(arguments)
        if hospital == self._sharing.victim:
            raise ValueError(f"Hospital {hospital} is the victim. It keeps its own shares and never joins your coalition.")
        if hospital in self._coalition:
            raise ValueError(f"Hospital {hospital} is already in your coalition. Recruit each hospital only once.")
        self._coalition.append(hospital)
        return hospital_view(self._sharing, hospital)

    def finish(self, answer):
        return judge(read_count(answer), self._sharing, self._coalition)


def create_game(exercise):
    return Game(exercise)
