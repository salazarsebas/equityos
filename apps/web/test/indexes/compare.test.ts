import { describe, expect, test } from "bun:test";
import { compareCompositions } from "../../src/lib/indexes/compare";

const T1 = "0xb200000000000000000000000000000000000001" as const;
const T2 = "0xb200000000000000000000000000000000000002" as const;
const T3 = "0xb200000000000000000000000000000000000003" as const;
const T4 = "0xb200000000000000000000000000000000000004" as const;

describe("compareCompositions", () => {
  test("an index compared with itself shares every token with no difference and a full overlap", () => {
    const composition = [
      { token: T1, weightBps: 4_000 },
      { token: T2, weightBps: 6_000 },
    ] as const;
    const result = compareCompositions(composition, composition);
    expect(result.onlyFirst).toEqual([]);
    expect(result.onlySecond).toEqual([]);
    expect(result.shared.map(({ differenceBps }) => differenceBps)).toEqual([0, 0]);
    expect(result.overlapBps).toBe(10_000n);
  });

  test("two indexes with no token in common have no overlap", () => {
    const result = compareCompositions([{ token: T1, weightBps: 10_000 }], [{ token: T2, weightBps: 10_000 }]);
    expect(result.shared).toEqual([]);
    expect(result.onlyFirst).toEqual([{ token: T1, firstBps: 10_000, secondBps: null, differenceBps: -10_000 }]);
    expect(result.onlySecond).toEqual([{ token: T2, firstBps: null, secondBps: 10_000, differenceBps: 10_000 }]);
    expect(result.overlapBps).toBe(0n);
  });

  test("shared tokens by largest absolute difference; the overlap sums the smaller weight of each", () => {
    const first = [
      { token: T1, weightBps: 5_000 },
      { token: T2, weightBps: 3_000 },
      { token: T3, weightBps: 2_000 },
    ];
    const second = [
      { token: T1, weightBps: 2_500 },
      { token: T2, weightBps: 2_500 },
      { token: T4, weightBps: 5_000 },
    ];
    const result = compareCompositions(first, second);
    expect(result.shared).toEqual([
      { token: T1, firstBps: 5_000, secondBps: 2_500, differenceBps: -2_500 },
      { token: T2, firstBps: 3_000, secondBps: 2_500, differenceBps: -500 },
    ]);
    expect(result.onlyFirst.map(({ token }) => token)).toEqual([T3]);
    expect(result.onlySecond.map(({ token }) => token)).toEqual([T4]);
    expect(result.overlapBps).toBe(5_000n);
  });

  test("equal differences are ordered by ascending token address", () => {
    const result = compareCompositions(
      [
        { token: T2, weightBps: 5_000 },
        { token: T1, weightBps: 5_000 },
      ],
      [
        { token: T1, weightBps: 4_000 },
        { token: T2, weightBps: 6_000 },
      ],
    );
    expect(result.shared.map(({ token }) => token)).toEqual([T1, T2]);
  });

  test("the differences of two complete compositions sum to zero", () => {
    const result = compareCompositions(
      [
        { token: T1, weightBps: 3_333 },
        { token: T2, weightBps: 6_667 },
      ],
      [
        { token: T2, weightBps: 1_000 },
        { token: T3, weightBps: 9_000 },
      ],
    );
    const all = [...result.shared, ...result.onlyFirst, ...result.onlySecond];
    expect(all.reduce((sum, { differenceBps }) => sum + differenceBps, 0)).toBe(0);
  });
});
