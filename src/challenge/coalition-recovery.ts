/**
 * Challenge game: recruit a coalition of hospitals and recover the count of a hospital outside it.
 *
 * Every game draws five new enrollment counts and a new victim, and shares every count with
 * the lab's own Shamir code (`generate_shares` in the Rust core, threshold 3 of 5). The
 * student's program sees only what the hospitals it recruits have received in the protocol.
 * The answer is a whole number. It wins only when the coalition reached the threshold and the
 * number is the victim's count. Below the threshold every count fits the shares equally well,
 * so a right number there can only be a guess, and it does not count.
 */

import {
  createBudgetedGame,
  type KitJudgement,
  type StudentGame,
  type WireValue,
} from 'crypto-lab-hidden-bit/experiments';

import { add, evalPoly } from '../../src-ts/field.js';
import { N_PARTIES, P, THRESHOLD } from '../../src-ts/types.js';
import { initWasm, wasm } from '../../src-ts/wasm.js';

/** The number of hospitals in the protocol. */
export const HOSPITALS = N_PARTIES;
/** Counted calls: oracle.recruit() may add at most this many hospitals to the coalition. */
export const RECRUIT_LIMIT = 3;
/** oracle.info() is free, but one game allows at most this many calls. */
export const INFO_LIMIT = 8;
/** An enrollment count is a whole number in this range, as in Exhibit 2. */
export const COUNT_MIN = 1;
export const COUNT_MAX = 9999;

/** One game's secrets. Index i - 1 belongs to Hospital i. */
export interface Sharing {
  /** counts[i - 1] is the enrollment count of Hospital i. */
  readonly counts: readonly number[];
  /** The hospital whose count the coalition attacks. */
  readonly victim: number;
  /** coefficients[i - 1] = [a1, a2] of f_i(x) = count + a1·x + a2·x² over GF(p). */
  readonly coefficients: readonly (readonly bigint[])[];
  /** shares[i - 1][j - 1] = f_i(j), the share that Hospital i sent to Hospital j. */
  readonly shares: readonly (readonly bigint[])[];
}

export interface RecoveryEvaluation {
  /** The recruited hospitals, in the order of recruitment. */
  readonly coalition: readonly number[];
  /** The coalition held at least t = 3 shares of the victim's polynomial. */
  readonly thresholdReached: boolean;
  /** The returned number is the victim's count. */
  readonly countRight: boolean;
  readonly won: boolean;
}

/** A uniform whole number from 0 to limit - 1, from crypto randomness with rejection. */
function randomBelow(limit: number): number {
  const range = 2 ** 32;
  const usable = range - (range % limit);
  const word = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(word);
    if (word[0]! < usable) return word[0]! % limit;
  }
}

export function randomCount(): number {
  return COUNT_MIN + randomBelow(COUNT_MAX - COUNT_MIN + 1);
}

export function randomVictim(): number {
  return 1 + randomBelow(HOSPITALS);
}

/** Every hospital's count shared with the lab's own Rust code, as Exhibit 3 does it. */
export async function dealSharing(): Promise<Sharing> {
  await initWasm();
  const counts = Array.from({ length: HOSPITALS }, () => randomCount());
  const coefficients: bigint[][] = [];
  const shares: bigint[][] = [];
  for (const count of counts) {
    const dealt = wasm.generate_shares(BigInt(count), THRESHOLD, HOSPITALS);
    coefficients.push(Array.from(dealt.slice(0, THRESHOLD - 1)));
    shares.push(Array.from(dealt.slice(THRESHOLD - 1)));
  }
  return { counts, victim: randomVictim(), coefficients, shares };
}

/** A fixed sharing for tests: the same polynomials, evaluated with the lab's field code. */
export function sharingFrom(counts: readonly number[], victim: number, coefficients: readonly (readonly bigint[])[]): Sharing {
  const shares = counts.map((count, index) =>
    Array.from({ length: HOSPITALS }, (_, column) => evalPoly(BigInt(count), [...coefficients[index]!], BigInt(column + 1))));
  return { counts: [...counts], victim, coefficients: coefficients.map((row) => [...row]), shares };
}

/** T_j: the sum of the five shares that Hospital j received. */
export function localSum(sharing: Sharing, hospital: number): bigint {
  return sharing.shares.reduce((sum, row) => add(sum, row[hospital - 1]!), 0n);
}

/** Everything that Hospital h knows after the sharing step. */
export function hospitalView(sharing: Sharing, hospital: number): WireValue {
  return {
    hospital,
    count: sharing.counts[hospital - 1]!,
    received: sharing.shares.map((row) => row[hospital - 1]!.toString()),
    local_sum: localSum(sharing, hospital).toString(),
  };
}

/** The public facts of one game. Nothing here is secret. */
export function publicInfo(sharing: Sharing): WireValue {
  return {
    victim: sharing.victim,
    hospitals: HOSPITALS,
    threshold: THRESHOLD,
    recruit_limit: RECRUIT_LIMIT,
    prime: P.toString(),
  };
}

/** State each part of the win rule separately. */
export function evaluateRecovery(answer: number, sharing: Sharing, coalition: readonly number[]): RecoveryEvaluation {
  const thresholdReached = coalition.length >= THRESHOLD;
  const countRight = answer === sharing.counts[sharing.victim - 1];
  return { coalition: [...coalition], thresholdReached, countRight, won: thresholdReached && countRight };
}

function hospitalList(members: readonly number[]): string {
  if (members.length === 0) return 'no hospital';
  if (members.length === 1) return `Hospital ${members[0]}`;
  return `Hospitals ${members.slice(0, -1).join(', ')} and ${members[members.length - 1]}`;
}

/** Say what happened in plain words, naming the first part of the win rule that failed. */
export function explainRecovery(
  result: RecoveryEvaluation,
  sharing: Sharing,
  answer: number,
): { readonly title: string; readonly detail: string } {
  const victim = sharing.victim;
  const real = sharing.counts[victim - 1]!;
  const total = sharing.counts.reduce((sum, count) => sum + count, 0);
  const enrolled = `Hospital ${victim} enrolled ${real}.`;
  if (result.won) {
    return {
      title: 'Count recovered',
      detail: `Your coalition of ${hospitalList(result.coalition)} held ${result.coalition.length} shares of Hospital ${victim}’s polynomial. That is enough to fix a polynomial of degree at most 2, so its value at x = 0 is the count: ${enrolled}`,
    };
  }
  if (!result.thresholdReached) {
    return {
      title: 'Below the threshold',
      detail: `Your coalition had ${hospitalList(result.coalition)}. With fewer than ${THRESHOLD} shares of Hospital ${victim}’s polynomial, every count from ${COUNT_MIN} to 9,999 fits the shares equally well, so no program can recover the count. ${result.countRight ? 'Your number is right, but from these shares it can only be a guess, so it does not count.' : enrolled}`,
    };
  }
  if (answer === total) {
    return {
      title: 'You returned the trial total',
      detail: `${answer} is the total of all five counts. The local sums are shares of the summed polynomial, so they give the total. To get one hospital’s count, use the shares of that hospital’s own polynomial. ${enrolled}`,
    };
  }
  const other = sharing.counts.findIndex((count, index) => count === answer && index !== victim - 1) + 1;
  if (other > 0 && result.coalition.includes(other)) {
    return {
      title: 'That is the count of a coalition member',
      detail: `${answer} is the count of Hospital ${other}, which is in your coalition. You need the count of Hospital ${victim}, which is outside it. ${enrolled}`,
    };
  }
  if (other > 0) {
    return {
      title: 'You recovered the wrong hospital',
      detail: `${answer} is the count of Hospital ${other}. The victim is Hospital ${victim}: use the shares that Hospital ${victim} sent to your coalition. ${enrolled}`,
    };
  }
  if (answer < COUNT_MIN || answer > COUNT_MAX) {
    return {
      title: 'Not a possible count',
      detail: `A count is a whole number from ${COUNT_MIN} to 9,999, but you returned ${answer}. Check that you used Hospital ${victim}’s shares, the right x for each share (the number of the hospital that received it) and arithmetic modulo p. ${enrolled}`,
    };
  }
  return { title: 'Wrong count', detail: `You returned ${answer}. ${enrolled}` };
}

/** The answer must be one whole number. Text, True or False and fractions are errors. */
export function readCount(raw: unknown): number {
  if (typeof raw === 'boolean') {
    throw new Error('recover(oracle) returned True or False. Return the count as a whole number (int), such as 1247.');
  }
  if (typeof raw === 'string') {
    throw new Error('recover(oracle) must return the count as a whole number (int), but it returned text. Turn text into a number with int(...).');
  }
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw)) {
    throw new Error('recover(oracle) must return the count as one whole number (int), such as 1247.');
  }
  return raw;
}

const isEmpty = (argument: unknown): boolean =>
  argument === null || argument === undefined || (Array.isArray(argument) && argument.length === 0);

/** One hospital number. The page cannot tell 2 from 2.0, so both mean Hospital 2. */
function readHospital(argument: unknown): number {
  if (typeof argument !== 'number' || !Number.isInteger(argument)) {
    throw new Error(`Call oracle.recruit(h) with one hospital number h, a whole number from 1 to ${HOSPITALS}.`);
  }
  if (argument < 1 || argument > HOSPITALS) {
    throw new Error(`There is no Hospital ${argument}. Hospital numbers go from 1 to ${HOSPITALS}.`);
  }
  return argument;
}

export interface CoalitionOptions {
  /** A fixed sharing for tests. Real games always deal a new one. */
  readonly sharing?: Sharing;
}

/** One fresh game for the browser Challenge. */
export async function createCoalitionChallenge(options: CoalitionOptions = {}): Promise<StudentGame<number>> {
  const sharing = options.sharing ?? await dealSharing();
  const coalition: number[] = [];

  return createBudgetedGame<number>({
    budget: RECRUIT_LIMIT,
    publicLimit: INFO_LIMIT,
    methods: {
      info: {
        counted: false,
        run(argument: unknown): WireValue {
          if (!isEmpty(argument)) throw new Error('Call oracle.info() with nothing between the parentheses.');
          return publicInfo(sharing);
        },
      },
      recruit: {
        counted: true,
        run(argument: unknown): WireValue {
          const hospital = readHospital(argument);
          if (hospital === sharing.victim) {
            throw new Error(`Hospital ${hospital} is the victim. It keeps its own shares and never joins your coalition.`);
          }
          if (coalition.includes(hospital)) {
            throw new Error(`Hospital ${hospital} is already in your coalition. Recruit each hospital only once.`);
          }
          coalition.push(hospital);
          return hospitalView(sharing, hospital);
        },
      },
    },
    parseResult: readCount,
    judge(answer: number): KitJudgement {
      const result = evaluateRecovery(answer, sharing, coalition);
      return {
        won: result.won,
        ...explainRecovery(result, sharing, answer),
        record: {
          exercise: 'coalition',
          victim: sharing.victim,
          coalition: [...result.coalition],
          threshold: THRESHOLD,
          returned_count: answer,
          victim_count: sharing.counts[sharing.victim - 1]!,
          threshold_reached: result.thresholdReached,
          count_is_right: result.countRight,
        },
      };
    },
  });
}
