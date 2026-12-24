# Silent Tally Python kit

This kit plays the same game as the
[Challenge on the page](https://systemslibrarian.github.io/crypto-lab-silent-tally/#challenge),
on your own computer. You need Python 3.10 or newer. There is nothing to install.

## Start here

1. Open `starters/coalition.py` and read it. It prints the public facts of the game.
2. Run it. It recruits nobody and returns 0, so it wins no games yet.

   ```sh
   python3 run_game.py starters/coalition.py
   ```

3. Change the program until it wins every game.

On Windows, type `py` instead of `python3`.

## The game

Five invented hospitals, Hospital 1 to Hospital 5, add up their enrollment counts with the
lab's protocol. Every count is a whole number from 1 to 9,999. Each hospital shares its count
with Shamir's scheme over GF(p): the whole numbers from 0 to p - 1, with arithmetic modulo
p = 2^61 - 1 = 2305843009213693951.

- It picks a polynomial f(x) = count + a1·x + a2·x² with two random coefficients a1 and a2,
  so f(0) is its count.
- It sends the value f(j) to Hospital j, for j = 1 to 5. That value is Hospital j's share.

Each hospital then adds up the 5 shares it received, modulo p. This is its local sum, as in Exhibit 5
on the page.

Any 3 shares of one polynomial give its count. This number, t = 3, is the threshold.

One hospital is the victim. Your program builds a coalition of other hospitals and returns
the victim's count.

| Call | What it does |
| --- | --- |
| `oracle.info()` | Free, at most 8 calls per game. Returns a dictionary with `"victim"` (the victim's number), `"hospitals"` (5), `"threshold"` (3), `"recruit_limit"` (3) and `"prime"` (p as a string of digits). |
| `oracle.recruit(h)` | Adds Hospital h to your coalition and returns everything Hospital h received: a dictionary with `"hospital"` (h), `"count"` (Hospital h's own count), `"received"` (a list of 5 strings of digits: `received[i - 1]` is the share that Hospital i sent to Hospital h, which is f_i(h)) and `"local_sum"` (the sum of those 5 shares modulo p, also a string of digits). |

A share can be as large as p - 1. The page cannot send a number that large, so on the page and in this kit
every share arrives as a string of digits. Turn it into a number with `int(...)`.

Rules:

- You may call `oracle.recruit(h)` at most 3 times per game. `h` is a whole number from 1 to 5.
- The victim never joins your coalition, and each hospital joins only once.
- A broken rule ends the game as an error, also when your program catches the error. An error is
  never a win.

## How to win

`def recover(oracle) -> int:` returns the victim's count as a whole number (int). You win a game when

1. your coalition has at least 3 hospitals (the threshold), and
2. the number you return is the victim's count.

With fewer than 3 hospitals, every count from 1 to 9,999 fits your shares equally well, so a right
number can only be a guess. It does not count.

A program without the idea wins at most about 1 game in 5,000. The worked answer wins every game.

`run_game.py` prints what happened in each game, then your success rate with a 95% interval.
Add `--trials 20` to play more games.

As on the page, your program runs in its own Python process and gets only the methods of the oracle.
The secret values stay in the other process. Your program may use 4 seconds for each game. An error, a
broken rule or more time than that ends the whole run, and the stopped game is not a win and not a loss.

## What is in the kit

- `starters/coalition.py`: the program for you to finish.
- `solutions/coalition.py`: one worked answer. Try it yourself first.
- `oracle.py`: the hospitals, the sharing and the rules of the game.
- `run_game.py`: plays the games and counts the wins.
- `labkit/separate_process.py`: runs your program in its own process.
- `labkit/`: small helper functions. You do not need to read it.
- `tests/` and `fixtures/`: checks for the kit itself. Run them with
  `python3 -m unittest discover -s tests`.

The hospitals and their counts are invented. The game shows what a coalition of 3 hospitals can
learn in this lab's protocol. It says nothing about any real hospital or real system.
