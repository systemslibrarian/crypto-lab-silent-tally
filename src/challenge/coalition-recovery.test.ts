import { readFileSync } from 'node:fs';
import type { StudentGame } from 'crypto-lab-hidden-bit/experiments';
import { describe, expect, it } from 'vitest';

import { initSync } from '../../pkg/silent_tally.js';
import { evalPoly, lagrangeBasisAtZero } from '../../src-ts/field.js';
import { N_PARTIES, P, THRESHOLD } from '../../src-ts/types.js';
import { wasm } from '../../src-ts/wasm.js';
import {
  COUNT_MAX,
  COUNT_MIN,
  HOSPITALS,
  INFO_LIMIT,
  RECRUIT_LIMIT,
  createCoalitionChallenge,
  dealSharing,
  evaluateRecovery,
  explainRecovery,
  localSum,
  sharingFrom,
  type Sharing,
} from './coalition-recovery.js';

// The page loads the Rust core with fetch. Node reads the same file from disk.
initSync({ module: readFileSync(new URL('../../pkg/silent_tally_bg.wasm', import.meta.url)) });

/** Values computed by a separate Python script with exact rational Lagrange interpolation. */
const fixture = JSON.parse(
  readFileSync(new URL('../../python/fixtures/coalition-recovery.json', import.meta.url), 'utf8'),
) as {
  prime: string;
  counts: number[];
  coefficients: string[][];
  shares: string[][];
  local_sums: string[];
  total: number;
  victim: number;
  coalition: number[];
  lagrange_at_zero: string[];
  recovered: number;
  every_coalition_of_three: Record<string, number>;
  below_threshold_coalition: number[];
  below_threshold_line_at_zero: string;
  hand_example: { points: number[][]; f0: number };
};

const fixtureSharing = (victim = fixture.victim): Sharing =>
  sharingFrom(fixture.counts, victim, fixture.coefficients.map((row) => row.map(BigInt)));

type Info = { victim: number; hospitals: number; threshold: number; recruit_limit: number; prime: string };
type View = { hospital: number; count: number; received: string[]; local_sum: string };
const info = async (game: StudentGame<number>): Promise<Info> => await game.oracles.info(null) as unknown as Info;
const recruit = async (game: StudentGame<number>, hospital: unknown): Promise<View> =>
  await game.oracles.recruit(hospital) as unknown as View;

/** f(0) through the points, with the lab's own Rust interpolation. */
const interpolate = (points: readonly (readonly [number, bigint])[]): bigint =>
  wasm.lagrange_interpolate(
    new BigUint64Array(points.map(([x]) => BigInt(x))),
    new BigUint64Array(points.map(([, y]) => y)),
  );

/** The worked attack: three hospitals other than the victim, and their shares of the victim's polynomial. */
async function attack(game: StudentGame<number>, use: 'victim column' | 'local sums' = 'victim column'): Promise<number> {
  const { victim } = await info(game);
  const coalition = [1, 2, 3, 4, 5].filter((hospital) => hospital !== victim).slice(0, THRESHOLD);
  const points: [number, bigint][] = [];
  for (const hospital of coalition) {
    const view = await recruit(game, hospital);
    points.push([hospital, BigInt(use === 'victim column' ? view.received[victim - 1]! : view.local_sum)]);
  }
  return Number(interpolate(points));
}

describe('Coalition recovery Challenge', () => {
  it('pins the limits, the count range and what info() discloses', async () => {
    expect([HOSPITALS, THRESHOLD, RECRUIT_LIMIT, INFO_LIMIT]).toEqual([5, 3, 3, 8]);
    expect(RECRUIT_LIMIT).toBe(THRESHOLD);
    expect([COUNT_MIN, COUNT_MAX]).toEqual([1, 9999]);
    const given = await info(await createCoalitionChallenge({ sharing: fixtureSharing() }));
    expect(given).toEqual({ victim: 2, hospitals: 5, threshold: 3, recruit_limit: 3, prime: fixture.prime });
    expect(BigInt(given.prime)).toBe(P);
    for (const count of fixture.counts) expect(JSON.stringify(given)).not.toContain(String(count));
  });

  it('reproduces the independent fixture with the lab’s own field code', async () => {
    const sharing = fixtureSharing();
    expect(sharing.shares.map((row) => row.map(String))).toEqual(fixture.shares);
    expect([1, 2, 3, 4, 5].map((hospital) => String(localSum(sharing, hospital)))).toEqual(fixture.local_sums);
    expect(lagrangeBasisAtZero(fixture.coalition.map(BigInt)).map(String)).toEqual(fixture.lagrange_at_zero);
    const column = (hospitals: number[]): [number, bigint][] =>
      hospitals.map((x) => [x, BigInt(fixture.shares[fixture.victim - 1]![x - 1]!)]);
    expect(Number(interpolate(column(fixture.coalition)))).toBe(fixture.recovered);
    for (const [members, count] of Object.entries(fixture.every_coalition_of_three)) {
      expect(Number(interpolate(column([...members].map(Number))))).toBe(count);
    }
    expect(String(interpolate(column(fixture.below_threshold_coalition)))).toBe(fixture.below_threshold_line_at_zero);
    expect(Number(interpolate(fixture.hand_example.points.map(([x, y]) => [x!, BigInt(y!)] as const)))).toBe(fixture.hand_example.f0);

    // What a recruited hospital receives is its column of the share matrix, as on the page.
    const game = await createCoalitionChallenge({ sharing });
    for (const hospital of fixture.coalition) {
      expect(await recruit(game, hospital)).toEqual({
        hospital,
        count: fixture.counts[hospital - 1],
        received: fixture.shares.map((row) => row[hospital - 1]),
        local_sum: fixture.local_sums[hospital - 1],
      });
    }
    expect(await game.finish(game.parseResult(fixture.recovered))).toMatchObject({ won: true, title: 'Count recovered' });
  });

  it('is won by the worked attack in fresh games and never by the local sums or by an empty coalition', async () => {
    for (let trial = 0; trial < 4; trial += 1) {
      const game = await createCoalitionChallenge();
      expect(await game.finish(game.parseResult(await attack(game)))).toMatchObject({ won: true, title: 'Count recovered' });

      const control = await createCoalitionChallenge();
      expect(await control.finish(control.parseResult(await attack(control, 'local sums'))))
        .toMatchObject({ won: false, title: 'You returned the trial total' });

      const starter = await createCoalitionChallenge();
      await info(starter);
      expect(await starter.finish(starter.parseResult(0))).toMatchObject({ won: false, title: 'Below the threshold' });
    }
  });

  it('deals new counts, a new victim and new polynomials with the lab’s Rust code in every game', async () => {
    const dealt = await Promise.all(Array.from({ length: 200 }, () => dealSharing()));
    const counts = dealt.flatMap((sharing) => sharing.counts);
    expect(counts.every((count) => Number.isInteger(count) && count >= 1 && count <= 9999)).toBe(true);
    // Uniform counts: a draw above 9,000 and one below 1,000 are certain in 1,000 draws (missing one: about 1e-46).
    expect(Math.max(...counts)).toBeGreaterThan(9000);
    expect(Math.min(...counts)).toBeLessThan(1000);
    expect(new Set(counts).size).toBeGreaterThan(900);
    expect(new Set(dealt.map((sharing) => sharing.victim))).toEqual(new Set([1, 2, 3, 4, 5]));
    const coefficients = dealt.flatMap((sharing) => sharing.coefficients.flat());
    expect(new Set(coefficients).size).toBe(coefficients.length);
    for (const sharing of dealt.slice(0, 20)) {
      sharing.counts.forEach((count, index) => {
        const row = sharing.shares[index]!;
        expect(row).toEqual([1n, 2n, 3n, 4n, 5n].map((x) => evalPoly(BigInt(count), [...sharing.coefficients[index]!], x)));
        expect(row.every((share) => share >= 0n && share < P)).toBe(true);
        expect(Number(interpolate([[2, row[1]!], [3, row[2]!], [5, row[4]!]]))).toBe(count);
      });
    }
  });

  it('gives a number that is not the count from two shares, in fresh games', async () => {
    // Not only the rule: a line through two shares of the victim's polynomial meets x = 0 at
    // count - a2·h1·h2, a uniform field element. It equals the count with chance 1/p per game.
    for (let trial = 0; trial < 50; trial += 1) {
      const sharing = await dealSharing();
      const row = sharing.shares[sharing.victim - 1]!;
      const [a, b] = [1, 2, 3, 4, 5].filter((hospital) => hospital !== sharing.victim) as [number, number];
      expect(interpolate([[a, row[a - 1]!], [b, row[b - 1]!]])).not.toBe(BigInt(sharing.counts[sharing.victim - 1]!));
    }
  });

  it('needs the threshold and the right count, each on its own', () => {
    const sharing = fixtureSharing();
    const parts = (answer: number, coalition: number[]): unknown => {
      const { thresholdReached, countRight, won } = evaluateRecovery(answer, sharing, coalition);
      return { thresholdReached, countRight, won };
    };
    expect(parts(983, [1, 4, 5])).toEqual({ thresholdReached: true, countRight: true, won: true });
    expect(parts(983, [1, 3, 4, 5])).toEqual({ thresholdReached: true, countRight: true, won: true });
    expect(parts(983, [1, 4])).toEqual({ thresholdReached: false, countRight: true, won: false });
    expect(parts(983, [])).toEqual({ thresholdReached: false, countRight: true, won: false });
    expect(parts(984, [1, 4, 5])).toEqual({ thresholdReached: true, countRight: false, won: false });
    expect(parts(1247, [3, 4, 5])).toEqual({ thresholdReached: true, countRight: false, won: false });
  });

  it('names the first thing that went wrong in plain words', () => {
    const sharing = fixtureSharing();
    const explain = (answer: number, coalition: number[]): string => {
      const { title, detail } = explainRecovery(evaluateRecovery(answer, sharing, coalition), sharing, answer);
      return `${title}: ${detail}`;
    };
    expect(explain(983, [1, 4, 5])).toBe('Count recovered: Your coalition of Hospitals 1, 4 and 5 held 3 shares of Hospital 2’s polynomial. That is enough to fix a polynomial of degree at most 2, so its value at x = 0 is the count: Hospital 2 enrolled 983.');
    expect(explain(983, [1, 4])).toBe('Below the threshold: Your coalition had Hospitals 1 and 4. With fewer than 3 shares of Hospital 2’s polynomial, every count from 1 to 9,999 fits the shares equally well, so no program can recover the count. Your number is right, but from these shares it can only be a guess, so it does not count.');
    expect(explain(5, [3])).toBe('Below the threshold: Your coalition had Hospital 3. With fewer than 3 shares of Hospital 2’s polynomial, every count from 1 to 9,999 fits the shares equally well, so no program can recover the count. Hospital 2 enrolled 983.');
    expect(explain(0, [])).toContain('Your coalition had no hospital.');
    expect(explain(6684, [1, 4, 5])).toBe('You returned the trial total: 6684 is the total of all five counts. The local sums are shares of the summed polynomial, so they give the total. To get one hospital’s count, use the shares of that hospital’s own polynomial. Hospital 2 enrolled 983.');
    expect(explain(761, [1, 4, 5])).toBe('That is the count of a coalition member: 761 is the count of Hospital 4, which is in your coalition. You need the count of Hospital 2, which is outside it. Hospital 2 enrolled 983.');
    expect(explain(2104, [1, 4, 5])).toBe('You recovered the wrong hospital: 2104 is the count of Hospital 3. The victim is Hospital 2: use the shares that Hospital 2 sent to your coalition. Hospital 2 enrolled 983.');
    for (const impossible of [0, -983, 10000, 2 ** 52]) {
      expect(explain(impossible, [1, 4, 5])).toBe(`Not a possible count: A count is a whole number from 1 to 9,999, but you returned ${impossible}. Check that you used Hospital 2’s shares, the right x for each share (the number of the hospital that received it) and arithmetic modulo p. Hospital 2 enrolled 983.`);
    }
    expect(explain(9999, [1, 4, 5])).toBe('Wrong count: You returned 9999. Hospital 2 enrolled 983.');
    expect(explain(1, [1, 4, 5])).toBe('Wrong count: You returned 1. Hospital 2 enrolled 983.');
  });

  it('stops the game on a wrong return type, a wrong argument or too many calls', async () => {
    const fresh = (): Promise<StudentGame<number>> => createCoalitionChallenge({ sharing: fixtureSharing() });
    const game = await fresh();
    expect(game.parseResult(983)).toBe(983);
    expect(game.parseResult(-7)).toBe(-7);
    expect(() => game.parseResult(true)).toThrow(/returned True or False/);
    expect(() => game.parseResult('983')).toThrow(/it returned text\. Turn text into a number with int\(\.\.\.\)/);
    for (const wrong of [983.5, null, undefined, [983], { count: 983 }, 2 ** 53, new Uint8Array([3])]) {
      expect(() => game.parseResult(wrong)).toThrow(/one whole number \(int\), such as 1247/);
    }

    const refused = async (argument: unknown, says: RegExp, before: unknown[] = []): Promise<void> => {
      const one = await fresh();
      for (const hospital of before) await recruit(one, hospital);
      await expect(recruit(one, argument)).rejects.toThrow(says);
      await expect(info(one)).rejects.toThrow(/This game has ended/);
    };
    await refused(2, /Hospital 2 is the victim\. It keeps its own shares and never joins your coalition/);
    await refused(4, /Hospital 4 is already in your coalition/, [4]);
    for (const wrong of ['1', true, 1.5, [1], [], null, { hospital: 1 }]) {
      await refused(wrong, /Call oracle\.recruit\(h\) with one hospital number h, a whole number from 1 to 5/);
    }
    for (const outside of [0, 6, -1]) await refused(outside, new RegExp(`There is no Hospital ${outside}\\. Hospital numbers go from 1 to 5`));
    // -0.0 and 1e300 from Python arrive as numbers; the kit words them the same way.
    await refused(-0, /There is no Hospital 0\. Hospital numbers go from 1 to 5/);
    await refused(1e300, /There is no Hospital 1e\+300\. Hospital numbers go from 1 to 5/);
    await refused(5, /Over budget: this game allows 3 oracle calls, and your program made call number 4 \(oracle\.recruit\)/, [1, 3, 4]);

    // 4.0 from Python arrives as the number 4, so it is Hospital 4.
    expect((await recruit(await fresh(), 4.0)).hospital).toBe(4);

    const asking = await fresh();
    await expect(asking.oracles.info('victim')).rejects.toThrow(/nothing between the parentheses/);
    const busy = await fresh();
    for (let call = 0; call < INFO_LIMIT; call += 1) await busy.oracles.info([]);
    await expect(busy.oracles.info(null)).rejects.toThrow(/at most 8 calls/);
  });

  it('records the coalition and both parts of the win rule after the game', async () => {
    const game = await createCoalitionChallenge({ sharing: fixtureSharing() });
    for (const hospital of [5, 1]) await recruit(game, hospital);
    const outcome = await game.finish(game.parseResult(983));
    expect(outcome).toMatchObject({ won: false, title: 'Below the threshold' });
    expect(outcome.record).toEqual({
      exercise: 'coalition',
      victim: 2,
      coalition: [5, 1],
      threshold: 3,
      returned_count: 983,
      victim_count: 983,
      threshold_reached: false,
      count_is_right: true,
    });
    expect(outcome.queries.map((query) => query.method)).toEqual(['recruit', 'recruit']);
    expect(N_PARTIES).toBe(HOSPITALS);
  });
});
