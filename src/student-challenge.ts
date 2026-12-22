import 'crypto-lab-hidden-bit/experiments/style.css';
import {
  mountStudentWorkspace,
  type StudentExercise,
  type StudentWorkspace,
} from 'crypto-lab-hidden-bit/experiments';

import coalitionSolution from '../python/solutions/coalition.py?raw';
import coalitionStarter from '../python/starters/coalition.py?raw';
import {
  HOSPITALS,
  INFO_LIMIT,
  RECRUIT_LIMIT,
  createCoalitionChallenge,
} from './challenge/coalition-recovery.js';
import { THRESHOLD } from '../src-ts/types.js';

/** The shared panel can also run JavaScript. This lab offers Python only, so this is never shown. */
const UNUSED_JAVASCRIPT = 'async function attack() { return 0; }';

const SUCCESS = `Success is the fraction of fresh games that you won. A game counts as won only when your coalition had at least ${THRESHOLD} hospitals and the number you returned is the victim’s count. A program without the idea wins at most about 1 game in 5,000. The result is about this lab’s invented hospitals and its ${THRESHOLD}-of-${HOSPITALS} sharing. It says nothing about a real hospital or a real system.`;

const API_HINT = `def recover(oracle) -> int. oracle.info() returns a dictionary with "victim" (the victim’s hospital number), "hospitals", "threshold", "recruit_limit" and "prime" (p as a string of digits). oracle.recruit(h) adds Hospital h to your coalition and returns a dictionary with "hospital" (h), "count" (Hospital h’s own count), "received" and "local_sum". "received" is a list of ${HOSPITALS} strings of digits: received[i - 1] is the share that Hospital i sent to Hospital h. "local_sum" is the sum of these ${HOSPITALS} shares modulo p, also a string of digits.`;

const QUICK_REFERENCE =
  'Keep the name <code>recover</code> and its parameter <code>oracle</code>. <code>recover(oracle)</code> returns the victim’s count as a whole number (<code>int</code>), not as bytes.';

export const coalitionExercise: StudentExercise<number> = {
  id: 'tally-coalition',
  label: 'Recover a count with a coalition of three',
  description:
    'Every hospital holds one share of every hospital’s polynomial, its own included. A coalition of hospitals can put its shares together.',
  inputHint: 'Return the victim’s count as a whole number (int) from 1 to 9,999, such as 1247. Do not return a share or a string.',
  apiHint: API_HINT,
  metric: { kind: 'recovery', explanation: SUCCESS },
  card: {
    construction: `The lab’s own sharing from Exhibit 3, with ${HOSPITALS} hospitals. Each hospital picks f(x) = count + a1·x + a2·x² over GF(p): the whole numbers from 0 to p − 1, with arithmetic modulo p = 2⁶¹ − 1. The two coefficients a1 and a2 are random. It sends the share f(j) to Hospital j, for j = 1 to ${HOSPITALS}. Any ${THRESHOLD} shares of one polynomial fix it. Fewer than ${THRESHOLD} fit every count equally well.`,
    game: 'oracle.info() names the victim. Recruit hospitals other than the victim, read the shares of the victim’s polynomial that they received, and return the victim’s count.',
    budget: `oracle.info() is free, up to ${INFO_LIMIT} calls per game. oracle.recruit(h) may run at most ${RECRUIT_LIMIT} times per game, never for the victim and once per hospital. You give one answer per game.`,
    predict: `Before you run anything, predict how often a coalition of ${THRESHOLD} hospitals can win, and how often a coalition of ${THRESHOLD - 1} can win.`,
    notes: [
      'Every count is a whole number from 1 to 9,999. A share can be as large as p − 1, which is too large for the page to send as a number, so every share arrives as a string of digits. Turn it into a number with int(...).',
    ],
    links: [
      {
        href: 'https://doi.org/10.1145/359168.359176',
        label: 'Shamir, “How to share a secret” (1979). Its abstract states the rule: any k pieces give the secret, and k − 1 pieces give no information about it.',
      },
    ],
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: coalitionStarter, apiHint: API_HINT },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: coalitionSolution,
    title: 'Put three shares of the victim’s polynomial together',
    prediction: 'Every fresh game is won: 100% success.',
    explanation: `Hospital j received the value of the victim’s polynomial at x = j. So ${THRESHOLD} hospitals other than the victim hold ${THRESHOLD} points of that polynomial, and ${THRESHOLD} points fix a polynomial of degree at most 2. Lagrange interpolation at x = 0 gives f(0), and f(0) is the count. The protocol did not fail: it keeps a count private only while fewer than ${THRESHOLD} hospitals work together. With ${THRESHOLD - 1} hospitals, the same calculation draws a line instead of the polynomial, and the line meets x = 0 at a random number from 0 to p − 1. No better calculation exists: for every possible count, exactly one polynomial of degree at most 2 goes through the ${THRESHOLD - 1} shares. The local sums are shares too, but of the summed polynomial, so they give only the trial total.`,
  },
  createGame: () => createCoalitionChallenge(),
};

export function mountSilentTallyChallenge(panel: HTMLElement): StudentWorkspace {
  panel.classList.add('student-workspace');
  return mountStudentWorkspace(panel, {
    exercises: [coalitionExercise],
    kind: 'Recover',
    level: 'Advanced',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Recruit a coalition of hospitals and recover the enrollment count of a hospital outside it.',
    intro:
      `In Exhibit 6, a coalition put its shares of another hospital’s polynomial together. Now you write this attack yourself in Python and measure how often it works. Your program chooses which hospitals join the coalition, reads the shares they received, and works out the victim’s count. The protocol hides a count only while fewer than ${THRESHOLD} hospitals work together.`,
    rules:
      `Every game invents ${HOSPITALS} new counts from 1 to 9,999, picks one hospital as the victim, and shares every count with new random polynomials. You may recruit at most ${RECRUIT_LIMIT} hospitals, never the victim, and each one only once. You win a game when your coalition has at least ${THRESHOLD} hospitals and you return the victim’s count. A right number from a smaller coalition can only be a guess, so it does not count. An exception, a wrong return type, a broken rule or a timeout stops the run as an error. It is never counted as a win.`,
    runtimeHint:
      'Every game starts your program again from the beginning, with new counts, a new victim and new polynomials. Your Python runs inside this page, in a separate worker. A program that needs more than 4 seconds is stopped, and the next run starts clean.',
    traceHint:
      'This shows the calls that your program made in the last game and what each call returned. Your program never sees the coefficients of a polynomial or the victim’s count.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'In Exhibit 6, build a coalition of two hospitals, then of three. Write down what changes.',
        `Predict how often a coalition of ${THRESHOLD} wins, and how often a coalition of ${THRESHOLD - 1} wins.`,
        'Run the starter. Then write the attack with three hospitals and measure it.',
        'Let your program use the local sums instead of the victim’s shares. Explain the number it returns.',
        'Let your program recruit only two hospitals. Print the value at x = 0, but return 0, because that value is usually too large to return. Explain why the printed number is not a count.',
      ],
      handIn:
        'Hand in your program, the file that “Export experiment JSON” saves after your last run, and two sentences: why three shares are enough, and why two are not.',
    },
    defaultTrials: 10,
    maxTrials: 20,
    pythonKit: { href: 'silent-tally-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'silent-tally-challenge.json',
    onMount: (mounted) => {
      // The shared quick reference says that recover() returns bytes. In this lab it returns a whole number.
      for (const item of mounted.querySelectorAll('#student-python-reference li')) {
        const text = item.textContent ?? '';
        if (text.includes('returns bytes')) item.innerHTML = QUICK_REFERENCE;
        else if (text.includes('byte format on the card')) item.remove();
      }
    },
  });
}
